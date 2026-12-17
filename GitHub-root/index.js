import { homedir } from 'node:os';
import { join } from 'node:path';
import { createMonitor } from './monitor.mjs';

export const inject=['credentials','webServer','tools'];
const record='clip-monitor/local';
const setupMessage='前往「插件 → CLIP Monitor → 本机连接」设置管理密钥。';
const route='/clip-monitor/v1/';
const validPort=p=>Number.isInteger(p)&&p>=1&&p<=65535;
const validInterval=n=>Number.isInteger(n)&&n>=30&&n<=3600;

function reply(res,code,value){
  res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  res.end(JSON.stringify(value));
}
async function input(req){
  const buffers=[];let length=0;
  for await(const chunk of req){length+=chunk.length;if(length>8192)throw Error();buffers.push(chunk)}
  return JSON.parse(Buffer.concat(buffers).toString('utf8'));
}
export async function apply(ctx){
  const read=async()=> (await ctx.credentials.readRecord(record))?.payload;
  const settings=async()=>{
    const saved=await read();
    return {port:saved?.port??8317,interval:saved?.interval??60,configured:!!saved?.key};
  };
  let active=true,changing=false,lastManual=0;
  function build({port,interval}){
    return createMonitor({baseUrl:`http://127.0.0.1:${port}`,intervalSeconds:interval,
      dir:join(homedir(),'.clip-monitor','dsh'),setupMessage,
      key:async()=>{const value=await read();return value?.port===port?value.key:null}});
  }
  let monitor=build(await settings());
  ctx.effect(()=>{monitor.start();return ()=>{active=false;return monitor.stop()}});
  async function snapshot(refresh){
    if(refresh&&Date.now()-lastManual>=5000){lastManual=Date.now();return monitor.refresh()}
    return monitor.get();
  }
  async function connect(data){
    if(changing)return {error:'连接设置正在保存，请稍后重试。'};
    changing=true;
    try{
      if(data?.clear===true){await ctx.credentials.deleteRecord(record)}
      else{
        const {port,interval,key}=data;
        if(!validPort(port)||!validInterval(interval))return {error:'端口范围 1–65535，刷新间隔范围 30–3600 秒。'};
        const old=await read();
        const secret=typeof key==='string'&&key.trim()?key.trim():old?.port===port?old.key:null;
        if(!secret||!/^[\x21-\x7e]{1,2048}$/.test(secret))return {error:'请输入管理密钥。首次设置或修改端口时不能留空。'};
        await ctx.credentials.modifyRecord(record,async()=>({kind:'grant',payload:{port,interval,key:secret}}));
      }
      const cfg=await settings();await monitor.stop();
      if(active){monitor=build(cfg);monitor.start();lastManual=0}
      return cfg;
    }finally{changing=false}
  }
  for(const action of ['snapshot','refresh','settings','connect']){
    ctx.effect(()=>ctx.webServer.register({kind:'exact',path:route+action,auth:'required',async handler(req,res,peer){
      const write=action==='connect'||action==='refresh';
      const origin=req.headers.origin;
      if(peer?.principal?.kind!=='owner'||req.headers['x-clip-monitor']!=='1'||req.method!==(write?'POST':'GET')||
         (origin&&origin!==ctx.webServer.getOrigin()&&origin!==`http://${req.headers.host}`&&origin!==`https://${req.headers.host}`))return reply(res,403,{error:'仅限已登录的本机 DSH 页面。'});
      try{
        const result=action==='connect'?await connect(await input(req)):action==='settings'?await settings():await snapshot(write);
        reply(res,result.error?400:200,result);
      }catch{reply(res,500,{error:'连接配置不可用，请检查 DSH 凭据存储。'})}
    }}));
  }
  ctx.effect(()=>ctx.tools.register({name:'clip_monitor_status',description:'查看本机 CLIP 额度、重置时间和预计续航；仅返回汇总和匿名异常，不返回凭据。',
    parameters:{type:'object',properties:{refresh:{type:'boolean',description:'立即刷新，默认读取缓存。'}},additionalProperties:false},
    output:{schema:{type:'string'},render:(_,value)=>[{type:'text',text:value}]},
    async execute(args){const {trend,alerts,...data}=await snapshot(args?.refresh===true);return JSON.stringify(data)}
  }));
}
