import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const windows = process.platform === 'win32';
const modernVersion = '2026-07-28';
const legacyVersions = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const serverInfo = { name: 'clip-monitor', title: 'CLIP Monitor', version: '1.0.0' };
const capabilities = windows ? { tools: {} } : { tools: {}, resources: {} };
const resource = {
  uri: 'ui://clip-monitor/dashboard-v1.html', name: 'CLIP Monitor', mimeType: 'text/html;profile=mcp-app',
  _meta: { ui: { prefersBorder: false, csp: { connectDomains: [], resourceDomains: [] } } },
};
const numberOrNull = { type: ['number', 'null'] };
const fields = {
  status: { enum: ['ok', 'setup', 'offline', 'error'] }, message: { type: 'string' },
  at: numberOrNull, total: { type: 'integer' }, issueCount: { type: 'integer' },
  five: numberOrNull, week: numberOrNull, minutes: numberOrNull, rate: numberOrNull,
  reason: { type: 'string' },
  events: { type: 'array', items: {
    type: 'object', properties: { at: { type: 'number' }, gain: { type: 'number' } },
    required: ['at', 'gain'], additionalProperties: false,
  } },
};
const common = {
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  outputSchema: { type: 'object', properties: fields, required: Object.keys(fields), additionalProperties: false },
  annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
};
const tools = [
  windows ? {
    name: 'show_clip_monitor', title: '打开 CLIP 独立悬浮窗',
    description: '在 Windows 桌面打开或唤回 CLIP Monitor 独立置顶窗口，显示 5 小时和每周额度。无需浏览器。',
    inputSchema: common.inputSchema,
    annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
  } : {
    ...common, name: 'show_clip_monitor', title: 'CLIP Monitor',
    description: '打开本机 CLIP 额度面板，查看 5 小时及每周剩余百分比、预计续航、恢复时间和异常。',
    _meta: {
      ui: { resourceUri: resource.uri },
      'openai/ui': { entrypoints: [{ type: 'global' }, { type: 'thread' }] },
      'openai/outputTemplate': resource.uri,
    },
  },
  {
    ...common, name: 'get_clip_status', title: '查询 CLIP 额度',
    description: '读取最近采样，不打开面板。five/week 为剩余百分比，minutes 为预计续航分钟，rate 为 5 小时额度每小时消耗百分点，at 为时间戳（毫秒）。',
  },
  {
    ...common, name: 'refresh_clip_status', title: '刷新 CLIP 额度',
    description: '用户明确要求刷新时，重新查询本机 CLIP 并返回最新汇总，不打开面板。',
  },
];

// The desktop app owns its own sampler. Opening it must not start another
// sampling loop in the chat host. Nothing sensitive goes into arguments.
function openWindow() {
  return new Promise((resolve, reject) => {
    const child = spawn(fileURLToPath(new URL('./CLIPMonitor.exe', import.meta.url)), [], {
      cwd: fileURLToPath(new URL('.', import.meta.url)), detached: true, stdio: 'ignore',
    });
    child.once('error', reject);
    child.once('spawn', () => { child.unref(); resolve(); });
  });
}

async function loadHtml() {
  const scripts = await Promise.all(['widget.js', 'bridge.js'].map(name => readFile(new URL(name, import.meta.url), 'utf8')));
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
    <title>CLIP Monitor</title><style>body{margin:0;color-scheme:light dark;color:CanvasText;font:14px system-ui}
    main{--clip-monitor-height:560px}p{text-align:center;margin:20px}</style></head>
    <body><p role="status">正在连接 CLIP Monitor…</p><main></main>
    ${scripts.map(js => `<script>${js.replace(/<\/script/gi, '<\\/script')}</script>`).join('\n')}</body></html>`;
}

function options(env) {
  const url = env.CLIP_MONITOR_URL || 'http://127.0.0.1:8317';
  const port = /^http:\/\/127\.0\.0\.1:([1-9]\d{0,4})\/?$/.exec(url)?.[1];
  const valid = port && Number(port) <= 65535;
  // Invalid overrides must never silently send a key to another port.
  return {
    baseUrl: valid ? `http://127.0.0.1:${port}` : undefined,
    key: valid ? env.CLIP_MONITOR_KEY?.trim() : undefined,
    dir: join(homedir(), '.clip-monitor', 'codex'),
    intervalSeconds: Math.max(30, Math.min(3600, Math.round(Number(env.CLIP_MONITOR_INTERVAL) || 60))),
    setupMessage: valid ? '请在本机设置 CLIP_MONITOR_KEY 并重启桌面端，不要将密钥发给模型。'
      : 'CLIP_MONITOR_URL 仅允许 http://127.0.0.1:端口。',
  };
}

const numeric = value => Number.isFinite(value) ? value : null;
function toolResult(view, key) {
  // Project both the model-facing summary and private UI metadata explicitly.
  const text = value => typeof value !== 'string' ? '' : key ? value.replaceAll(key, '***') : value;
  const { status, total, issues, events, trend, alerts } = view;
  const summary = {
    status, message: text(view.message), at: numeric(view.at), total, issueCount: issues.length,
    five: numeric(view.five), week: numeric(view.week), minutes: numeric(view.minutes), rate: numeric(view.rate),
    reason: text(view.reason), events: events.filter(e => Number.isFinite(e.at) && Number.isFinite(e.gain))
      .map(({ at, gain }) => ({ at, gain })),
  };
  const details = {
    issues: issues.map(i => ({ label: text(i.label), message: text(i.message) })),
    trend: trend.filter(Number.isFinite).slice(-240),
    alerts: alerts.map(a => ({ id: text(a.id), kind: a.kind === 'week' ? 'week' : 'five', at: numeric(a.at) })),
  };
  const pct = n => n === null ? '暂无数据' : `${n}%`;
  const next = summary.events[0];
  const lines = [
    `CLIP · ${status === 'ok' ? '正常' : status === 'offline' ? '离线' : status === 'setup' ? '待配置' : '读取异常'}`,
    summary.message,
  ];
  if (total) {
    lines.push(`账号 ${total} 个，异常提示 ${issues.length} 条。5 小时剩余 ${pct(summary.five)}，每周剩余 ${pct(summary.week)}。`);
    lines.push(summary.minutes === null ? summary.reason : `预计续航 ${summary.minutes} 分钟。`);
    if (summary.rate !== null) lines.push(`每小时消耗 ${summary.rate} 个百分点。`);
    if (next) lines.push(`下次预计恢复：${new Date(next.at).toLocaleString('zh-CN')}（本机时间），+${next.gain} 个百分点。`);
  }
  return { content: [{ type: 'text', text: lines.filter(Boolean).join('\n') }], structuredContent: summary,
    _meta: { 'clip-monitor/details': details } };
}

const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);
const error = (code, message, data) => ({ error: { code, message, data } });

export async function serve({ createMonitor, env, input, output, html = loadHtml, launch = openWindow }) {
  const config = options(env);
  let monitor;
  async function dispatch(method, params) {
    switch (method) {
      case 'server/discover': return { result: { supportedVersions: [modernVersion, ...legacyVersions], capabilities } };
      case 'initialize': return { result: { serverInfo, capabilities,
        protocolVersion: legacyVersions.includes(params.protocolVersion) ? params.protocolVersion : legacyVersions[0] } };
      case 'ping': return { result: {} };
      case 'resources/list': return { result: { resources: windows ? [] : [resource] } };
      case 'resources/templates/list': return { result: { resourceTemplates: [] } };
      case 'resources/read': {
        if (windows || params.uri !== resource.uri) return error(-32002, '找不到该资源');
        return { result: { contents: [{ ...resource, text: await html() }] } };
      }
      case 'tools/list': return { result: { tools } };
      case 'tools/call': {
        const { name, arguments: args = {} } = params;
        if (!tools.some(tool => tool.name === name)) return error(-32602, '未知工具');
        if (!isObject(args) || Object.keys(args).length) return error(-32602, '本工具不接收参数');
        if (windows && name === 'show_clip_monitor') {
          try { await launch(); }
          catch {
            return { result: { isError: true, content: [{ type: 'text', text: '无法启动 CLIPMonitor.exe，请检查本机插件安装。' }] } };
          }
          return { result: { content: [{ type: 'text', text: '已请求打开 Windows 桌面的 CLIP 额度悬浮窗。' }] } };
        }
        // Discovery alone must not access CLIP. The first read waits for the initial sample.
        const initial = !monitor;
        if (initial) {
          monitor = createMonitor(config);
          monitor.start();
        }
        const view = initial || name === 'refresh_clip_status' ? await monitor.refresh() : monitor.get();
        return { result: toolResult(view, config.key) };
      }
      default: return error(-32601, '方法不存在');
    }
  }

  async function respond(line) {
    let request;
    try { request = JSON.parse(line); } catch { return { id: null, ...error(-32700, 'JSON 解析失败') }; }
    if (!isObject(request) || request.jsonrpc !== '2.0' || typeof request.method !== 'string') {
      return { id: null, ...error(-32600, '请求无效') };
    }
    const { id, method, params = {} } = request;
    if (id === undefined) return; // Notifications have no reply and cannot invoke tools.
    if (typeof id !== 'string' && !Number.isSafeInteger(id)) return { id: null, ...error(-32600, '请求编号无效') };
    if (!isObject(params)) return { id, ...error(-32602, '参数无效') };
    const requested = params._meta?.['io.modelcontextprotocol/protocolVersion'];
    if (requested && requested !== modernVersion) {
      return { id, ...error(-32022, 'Unsupported protocol version', { supported: [modernVersion], requested }) };
    }
    try {
      const reply = await dispatch(method, params);
      if (reply.result && (requested || method === 'server/discover')) {
        reply.result.resultType = 'complete';
        reply.result._meta = { ...reply.result._meta, 'io.modelcontextprotocol/serverInfo': serverInfo };
      }
      return { id, ...reply };
    } catch { return { id, ...error(-32603, '本机监控服务暂不可用') }; }
  }

  const lines = createInterface({ input, crlfDelay: Infinity });
  try {
    for await (const line of lines) {
      const response = await respond(line);
      if (response) output.write(JSON.stringify({ jsonrpc: '2.0', ...response }) + '\n');
    }
  } finally { await monitor?.stop(); }
}
