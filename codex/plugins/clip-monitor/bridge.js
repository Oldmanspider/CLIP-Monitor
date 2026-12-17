// MCP Apps sandbox: no direct gateway requests, credentials, or user-supplied tool names.
(() => {
  'use strict';
  const main = document.querySelector('main');
  const status = document.querySelector('p');
  const pending = new Map();
  let sequence = 0, disposed = false, unmount, latest, observer, origin, host;
  let context = {};

  function post(message) {
    parent.postMessage({ jsonrpc: '2.0', ...message }, origin && origin !== 'null' ? origin : '*');
  }

  function request(method, params) {
    return new Promise((resolve, reject) => {
      const id = ++sequence;
      const timer = setTimeout(() => { pending.delete(id); reject(); }, 60000);
      pending.set(id, { resolve, reject, timer });
      post({ id, method, params });
    });
  }

  function snapshot(result) {
    const summary = result?.structuredContent;
    if (!['ok', 'offline', 'setup', 'error'].includes(summary?.status)) return;
    return { ...summary, ...result._meta?.['clip-monitor/details'] };
  }

  async function read(manual) {
    if (!manual && (document.hidden || !host?.hostCapabilities?.serverTools)) return latest;
    const name = manual ? 'refresh_clip_status' : 'get_clip_status';
    const result = await request('tools/call', { name, arguments: {} });
    const next = snapshot(result);
    if (!next) throw new Error('监控数据不可用');
    latest = next;
    return latest;
  }

  function resize() {
    const inline = !context.displayMode || context.displayMode === 'inline';
    const island = main.shadowRoot?.getElementById('island');
    const folded = island && island.dataset.mode !== 'full';
    const height = Math.min(context.containerDimensions?.maxHeight || 560, folded ? 110 : 560);
    main.style.setProperty('--clip-monitor-height', inline ? `${height}px` : '100dvh');
    if (inline) post({ method: 'ui/notifications/size-changed', params: { height } });
  }

  function mount() {
    if (disposed || unmount || !host || !latest) return;
    status.hidden = true;
    resize();
    let initial = true;
    const root = main.attachShadow({ mode: 'open' });
    unmount = mountClipMonitor(root, {
      get: async () => {
        if (initial) { initial = false; return latest; }
        return read(false);
      },
      refresh: () => read(true),
    }, { embedded: true });
    observer = new MutationObserver(resize);
    observer.observe(root.getElementById('island'), { attributes: true, attributeFilter: ['data-mode'] });
  }

  function teardown() {
    disposed = true;
    observer?.disconnect();
    unmount?.();
    window.removeEventListener('message', onMessage);
    for (const job of pending.values()) { clearTimeout(job.timer); job.reject(); }
    pending.clear();
  }

  function onMessage(event) {
    const msg = event.data;
    if (event.source !== parent || msg?.jsonrpc !== '2.0' || (origin && origin !== event.origin)) return;
    if (msg.method === 'ui/resource-teardown') {
      teardown();
      post({ id: msg.id, result: {} });
    } else if (msg.method === 'ui/notifications/tool-result') {
      latest = snapshot(msg.params) || latest;
      mount();
    } else if (msg.method === 'ui/notifications/host-context-changed') {
      context = { ...context, ...msg.params };
      resize();
    } else if (!msg.method && pending.has(msg.id)) {
      origin = event.origin;
      const job = pending.get(msg.id);
      pending.delete(msg.id);
      clearTimeout(job.timer);
      if (msg.error) job.reject(); else job.resolve(msg.result);
    }
  }

  window.addEventListener('message', onMessage);
  window.addEventListener('pagehide', teardown, { once: true });
  request('ui/initialize', {
    protocolVersion: '2026-01-26', appInfo: { name: 'clip-monitor', version: '1.0.0' }, appCapabilities: {},
  }).then(result => {
    host = result;
    context = result.hostContext || {};
    post({ method: 'ui/notifications/initialized', params: {} });
    mount();
    // A global or thread entry point may open without a preceding tools/call.
    if (!latest && host.hostCapabilities?.serverTools) {
      read(false).then(mount).catch(() => {
        if (!unmount) status.textContent = '读取失败，请重新打开面板或使用 get_clip_status 查询。';
      });
    }
    setTimeout(() => {
      if (!disposed && !unmount) status.textContent = '未收到数据，请在本地会话中调用 show_clip_monitor。';
    }, 15000);
  }).catch(() => { status.textContent = '面板连接失败，请在本地会话中查询 CLIP 额度。'; });
})();
