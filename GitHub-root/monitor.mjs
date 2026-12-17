// Only the local gateway sees the management key. No pass-through URLs or headers from UI.
import { createHash, randomUUID } from 'node:crypto';
import { request } from 'node:http';
import { mkdir, readFile, readdir, unlink, appendFile } from 'node:fs/promises';
import { join } from 'node:path';
import { analyze, thresholds } from './core.mjs';

const MIN=60000, DAY=1440*MIN, PREFIX='/v8/management/';
const idOf=s=>createHash('sha256').update(s).digest('hex').slice(0,16);
class Problem extends Error {
  constructor(message,status='error'){super(message);this.status=status}
}
export function localOrigin(base='http://127.0.0.1:8317') {
  if(!/^http:\/\/(?:127\.0\.0\.1|localhost)(?::[1-9]\d{0,4})?\/?$/i.test(base)) throw new Problem('仅支持本机 HTTP 地址和端口。','setup');
  let port;
  try{port=Number(new URL(base).port||80)}catch{throw new Problem('本机端口超出范围。','setup')}
  return `http://127.0.0.1:${port}`;
}
function json(text){try{return JSON.parse(text)}catch{throw new Problem('额度数据格式异常')}}
function gateway(base,key,path,payload,signal){
  const body=payload?JSON.stringify(payload):null;
  return new Promise((resolve,reject)=>{
    const timeout=AbortSignal.timeout(12000);
    const req=request(base+PREFIX+path,{
      agent:false,method:body?'POST':'GET',signal:AbortSignal.any([signal,timeout]),
      headers:{Authorization:`Bearer ${key}`,Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})}
    },res=>{
      const code=res.statusCode;
      if(code!==200){
        res.resume();
        return reject(code===401||code===403?new Problem('管理密钥无效或管理接口拒绝访问。','setup'):
          new Problem(code===404?'未找到 CLIP v8 管理接口。':`本机管理接口返回 HTTP ${code}`));
      }
      const chunks=[];let size=0;
      res.on('error',()=>reject(new Problem('本机响应中断','offline')));
      res.on('data',chunk=>{
        size+=chunk.length;
        if(size>8*1024*1024){reject(new Problem('管理接口响应过大'));res.destroy();return}
        chunks.push(chunk);
      });
      res.on('end',()=>{try{resolve(json(Buffer.concat(chunks).toString('utf8')))}catch(e){reject(e)}});
    });
    req.on('error',()=>reject(new Problem(timeout.aborted?'额度查询超时':'无法连接本机 CLIP，请检查服务和端口。','offline')));
    req.end(body);
  });
}
function number(value){
  if(typeof value!=='number' && !(typeof value==='string'&&value.trim()))return NaN;
  return Number(value);
}
export function windows(data,now){
  const limits=data?.rate_limit??data?.rateLimit;
  const out={five:null,week:null};
  for(const [index,w] of [limits?.primary_window??limits?.primaryWindow,limits?.secondary_window??limits?.secondaryWindow].entries()){
    if(!w)continue;
    const seconds=number(w.limit_window_seconds??w.limitWindowSeconds);
    const kind=seconds===18000?'five':seconds===604800?'week':!Number.isFinite(seconds)?(index?'week':'five'):null;
    if(!kind)continue; // Never present monthly or code-review limits as weekly.
    const used=number(w.used_percent??w.usedPercent);
    if(!Number.isFinite(used)||used<0||used>100)throw new Problem('额度百分比缺失或异常');
    let reset=number(w.reset_at??w.resetAt);
    if(reset>0&&reset<1e11)reset*=1000;
    const after=number(w.reset_after_seconds??w.resetAfterSeconds);
    if(!(reset>now)&&after>0)reset=now+after*1000;
    out[kind]={left:Math.round((100-used)*100)/100,reset:reset>now&&reset<now+9*DAY?Math.round(reset):null};
  }
  if(!out.five&&!out.week)throw new Problem('未返回 5 小时或周额度');
  return out;
}
function accounts(data){
  const list=Array.isArray(data)?data:data?.files??data?.credentials??data?.items;
  if(!Array.isArray(list))throw new Problem('无法识别 CLIP 账号列表');
  const rows=new Map();
  for(const item of list){
    if(!item||item.disabled===true||item.status==='disabled'||!/^codex(?:-|$)/i.test(item.type||item.provider||''))continue;
    const index=String(item.auth_index??item.authIndex??'').trim();
    const sources=[item,item.metadata,item.attributes].filter(Boolean);
    const account=sources.map(s=>s.chatgpt_account_id??s.chatgptAccountId??s.id_token?.chatgpt_account_id??s.id_token?.chatgptAccountId).find(x=>typeof x==='string'&&/^[\w.-]{1,160}$/.test(x));
    const id=idOf(String(account||index||item.name||item.id||rows.size));
    if(!rows.has(id))rows.set(id,{id,index,account});
  }
  return [...rows.values()].sort((a,b)=>a.id.localeCompare(b.id));
}
async function usage(row,call){
  if(!row.index)throw new Problem('账号索引缺失');
  // Official panel's fixed usage read. CLIP resolves the placeholder internally.
  const response=await call('requests/api-call',{
    authIndex:row.index,method:'GET',url:'https://chatgpt.com/backend-api/wham/usage',
    header:{Authorization:'Bearer $TOKEN$',Accept:'application/json',...(row.account?{'Chatgpt-Account-Id':row.account}:{})}
  });
  const code=Number(response?.status_code??response?.statusCode);
  if(code!==200)throw new Problem(code===401?'账号授权已失效':code===403?'账号访问受限':code===429?'查询过于频繁':`额度查询异常${Number.isInteger(code)?' · '+code:''}`);
  return windows(typeof response.body==='string'?json(response.body):response.body,Date.now());
}

// Append small, pseudonymous records. Restore only the forecast horizon, not a week into RAM.
function history(dir,base){
  const folder=dir&&join(dir,idOf(base));let lastDay='';
  const day=at=>new Date(at).toISOString().slice(0,10);
  async function prune(at){
    const today=day(at);if(lastDay===today)return;
    await mkdir(folder,{recursive:true,mode:0o700});
    for(const name of await readdir(folder)){
      if(/^\d{4}-\d{2}-\d{2}\.jsonl$/.test(name)&&name.slice(0,10)<day(at-6*DAY))await unlink(join(folder,name));
    }
    lastDay=today;
  }
  return {
    async load(at){
      if(!folder)return [];
      await prune(at);const result=[];
      for(const date of [day(at-DAY),day(at)]){
        const raw=await readFile(join(folder,date+'.jsonl'),'utf8').catch(e=>{if(e.code==='ENOENT')return '';throw e});
        for(const line of raw.split('\n')){
          if(!line)continue;
          try{
            const s=JSON.parse(line);
            if(s.at>=at-65*MIN&&s.at<=at&&Array.isArray(s.accounts))result.push(s);
          }catch{/* Ignore a truncated line after an interrupted write. */}
        }
      }
      return result.sort((a,b)=>a.at-b.at);
    },
    async save(sample){
      if(!folder)return;
      await prune(sample.at);
      await appendFile(join(folder,day(sample.at)+'.jsonl'),JSON.stringify(sample)+'\n',{mode:0o600});
    }
  };
}
function empty(status,message){return {status,message,at:null,total:0,issues:[],alerts:[],five:null,week:null,minutes:null,rate:null,trend:[],reason:message,events:[]}}
export function createMonitor({baseUrl,key,dir,intervalSeconds=60,setupMessage,notify}={}){
  const interval=Math.max(30,Math.min(3600,Math.round(Number(intervalSeconds)||60)))*1000;
  const setup=setupMessage||'请配置本机 CLIP 管理密钥。';
  let view=empty('setup',setup),samples=[],state={},alerts=[],timer,pending,stopped=false,store,loaded=false,storageIssue=false;
  const abort=new AbortController(),failures=new Map(),cache=new Map();
  async function collect(){
    const base=localOrigin(baseUrl);
    const secret=String((typeof key==='function'?await key():key)||'').trim();
    if(!secret){view=empty('setup',setup);return}
    if(!/^[\x21-\x7e]{1,2048}$/.test(secret))throw new Problem('管理密钥格式无效。','setup');
    const call=(path,payload)=>gateway(base,secret,path,payload,abort.signal);
    const rows=accounts(await call('credentials'));
    if(!rows.length){view=empty('error','没有已启用的 Codex 账号。');return}
    if(!loaded){
      store=history(dir,base);
      try{samples=await store.load(Date.now());state=samples.at(-1)?.state??{}}catch{storageIssue=true}
      loaded=true;
    }
    const results=[],issues=[];let cursor=0;
    const worker=async()=>{
      while(cursor<rows.length&&!abort.signal.aborted){
        const i=cursor++,row=rows[i],{id}=row;
        try{
          const windows=await usage(row,call);
          results[i]={id,...windows};cache.set(id,{windows,at:Date.now()});failures.delete(id);
        }catch(e){
          if(e.status==='setup')throw e;
          const msg=e instanceof Problem?e.message:'查询失败';
          const invalid=msg==='账号授权已失效'||msg==='账号访问受限';
          const count=(failures.get(id)||0)+1;failures.set(id,count);
          const old=cache.get(id),reuse=!invalid&&old&&Date.now()-old.at<3*interval&&count<3;
          results[i]={id,...(reuse?old.windows:{five:null,week:null}),stale:true,error:msg};
          if(invalid||count>=3)issues.push({label:`账号 ${id.slice(0,6)}`,message:msg});
        }
      }
    };
    const settled=await Promise.allSettled(Array.from({length:Math.min(rows.length,3)},worker));
    const rejected=settled.find(r=>r.status==='rejected');
    if(rejected)throw rejected.reason;
    if(stopped)return;
    const at=Date.now(),sample={at,accounts:results};
    const ids=new Set(rows.map(r=>r.id));
    for(const id of [...cache.keys(),...failures.keys()])if(!ids.has(id)){cache.delete(id);failures.delete(id)}
    // Never attribute an extended outage or sleep to normal consumption.
    if(at-samples.at(-1)?.at>Math.max(3*interval,5*MIN))samples=[];
    samples=samples.filter(s=>s.at>=at-Math.max(65*MIN,interval+MIN));samples.push(sample);
    const metrics=analyze(samples,at);
    const failed=results.filter(r=>r.stale).length;
    const triggered=failed?{state,alerts:[]}:thresholds(state,metrics);
    state=triggered.state;sample.state=state;
    alerts=alerts.filter(a=>a.at>=at-5*MIN&&metrics[a.kind]!=null&&metrics[a.kind]<20);
    for(const kind of triggered.alerts)alerts.push({kind,id:randomUUID(),at});
    try{await store.save(sample);storageIssue=false}catch{storageIssue=true}
    if(stopped)return;
    const message=[failed?`${failed}/${rows.length} 个账号数据不完整，部分数值为缓存或仅统计成功账号。`:'',storageIssue?'历史记录保存失败，当前仅在内存采样。':''].filter(Boolean).join(' ');
    view={...metrics,at,total:rows.length,issues,alerts:[...alerts],status:failed===rows.length?'error':'ok',message};
    if(triggered.alerts.length&&notify)try{await notify(triggered.alerts,view)}catch{/* UI alerts remain available */}
  }
  function refresh(){
    if(stopped)return Promise.resolve(view);
    if(!pending)pending=collect().catch(e=>{
      view=empty(e instanceof Problem?e.status:'error',e instanceof Problem?e.message:'读取失败，请检查本机管理配置。');
    }).then(()=>view).finally(()=>{pending=null});
    return pending;
  }
  return {
    get:()=>view,refresh,
    start(){if(timer||stopped)return;void refresh();timer=setInterval(refresh,interval);timer.unref?.()},
    stop(){stopped=true;clearInterval(timer);abort.abort();return pending}
  };
}
