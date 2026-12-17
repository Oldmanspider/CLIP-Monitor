import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Readable, Writable } from 'node:stream';
import { serve } from '../plugins/clip-monitor/mcp.mjs';

const invoke = (name, args = {}) => ['tools/call', { name, arguments: args }];
async function run(requests, broken = false) {
  const responses = [], calls = [];
  const input = Readable.from(requests.map(([method, params = {}], id) =>
    JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'));
  const output = new Writable({ write(chunk, enc, done) { responses.push(JSON.parse(chunk)); done(); } });
  const view = { status: 'ok', message: '', at: Date.now(), total: 7, five: 62, week: 39,
    issues: [], events: [], alerts: [], trend: [0, 1], minutes: 65, reason: '' };
  await serve({ input, output, env: {},
    launch: async () => { calls.push('open'); if (broken) throw Error('mock'); },
    createMonitor() {
      calls.push('create');
      const hit = k => () => { calls.push(k); return view; };
      return { start: hit('start'), refresh: hit('refresh'), get: hit('get'), stop: hit('stop') };
    }
  });
  return { responses, calls };
}

test('Windows discovery has no browser panel and does not read the gateway', { skip: process.platform !== 'win32' }, async () => {
  const { responses: [tools, list, ui], calls } = await run([['tools/list'], ['resources/list'],
    ['resources/read',{uri:'ui://clip-monitor/dashboard-v1.html'}]]);
  const show = tools.result.tools.find(t => t.name === 'show_clip_monitor');
  assert.ok(show && !show._meta && !show.outputSchema);
  assert.deepEqual(list.result.resources, []);
  assert.equal(ui.error.code, -32002);
  assert.deepEqual(calls, []);
});
test('show opens only the desktop app, ignores no extra parameters, surfaces launch errors', { skip: process.platform !== 'win32' }, async () => {
  const show = invoke('show_clip_monitor');
  const { responses, calls } = await run([invoke('show_clip_monitor',{bad:1}), show]);
  assert.deepEqual(calls, ['open']);
  assert.equal(responses[0].error.code, -32602);
  assert.match(responses[1].result.content[0].text, /Windows/);
  assert.ok((await run([show], true)).responses[0].result.isError);
});
test('status and refresh remain read-only, with UI details and a single sampler', async () => {
  const { responses, calls } = await run([invoke('get_clip_status'),invoke('get_clip_status'),invoke('refresh_clip_status')]);
  assert.deepEqual(calls, ['create','start','refresh','get','refresh','stop']);
  assert.equal(responses[1].result.structuredContent.five, 62);
  assert.deepEqual(responses[2].result._meta['clip-monitor/details'].trend,[0,1]);
});
