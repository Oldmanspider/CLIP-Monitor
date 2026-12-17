const MIN = 60_000, HOUR = 60 * MIN;
const KEYS = ['five', 'week'];
const WINDOWS = [[15, 0.5], [30, 0.3], [60, 0.2]];
const valid = n => Number.isFinite(n) && n >= 0 && n <= 100;
const avg = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;

function healthy(account, at) {
  if (!account?.id || account.error || account.stale || !(account.five || account.week)) return false;
  return KEYS.every(key => {
    const q = account[key];
    return q === null || (valid(q?.left) &&
      (q.reset === null || (Number.isFinite(q.reset) && q.reset > at)));
  });
}

function recoveries(quotas) {
  const byMinute = new Map();
  for (const { reset, left } of quotas) {
    if (reset === null || left === 100) continue;
    const minute = Math.floor(reset / MIN);
    const event = byMinute.get(minute) ?? { at: reset, gain: 0 };
    event.at = Math.min(event.at, reset);
    event.gain += (100 - left) / quotas.length;
    byMinute.set(minute, event);
  }
  return [...byMinute.values()].sort((a, b) => a.at - b.at).slice(0, 3);
}

// Only compare adjacent, healthy observations of the same account and window.
// Interpolate a straddling interval at each cutoff rather than counting it in full.
function measure(samples, meters, count, now) {
  let previous = new Map(), start, total = 0;
  const trend = [];
  for (const { at, accounts } of samples) {
    const current = new Map(accounts.filter(a => healthy(a, at)).map(a => [a.id, a]));
    let comparable = false;
    if (at > start && at - start <= HOUR && at > now - HOUR) {
      for (const meter of meters) {
        const { id, key } = meter;
        const a = previous.get(id)?.[key], b = current.get(id)?.[key];
        if (!a || !b || b.left > a.left || (a.reset !== null && a.reset <= at)) continue;
        if (a.reset !== null && b.reset !== null && Math.abs(a.reset - b.reset) > MIN) continue;
        const slope = (a.left - b.left) / (at - start);
        meter.last = at;
        for (const bucket of meter.buckets) {
          const span = at - Math.max(start, bucket.since);
          if (span <= 0) continue;
          bucket.used += slope * span;
          bucket.time += span;
        }
        if (key === 'five') {
          comparable = true;
          total += slope * (at - Math.max(start, now - HOUR)) / count;
        }
      }
    }
    if (comparable) {
      if (!trend.length) trend.push(0);
      trend.push(total);
    }
    previous = current;
    start = at;
  }
  for (const meter of meters) {
    if (meter.last < now - 10 * MIN || meter.buckets.at(-1).time < 5 * MIN) continue;
    let sum = 0, weights = 0;
    for (const { time, used, weight } of meter.buckets) {
      if (!time) continue;
      sum += weight * used / time;
      weights += weight;
    }
    meter.rate = sum * HOUR / weights;
  }
  return trend;
}

// Advance directly to the next depletion or known reset. A blocked account's
// workload passes to available peers; never add five-hour and weekly balances.
function forecast(pool, meters) {
  const eps = 1e-9;
  let hours = 0;
  while (true) {
    const active = pool.filter(row => row.every(m => m.left > eps));
    if (!active.length) return { minutes: Math.ceil(hours * 60 - eps) || 0, reason: hours ? '预计耗尽' : '已耗尽' };
    if (!meters.some(m => m.rate > 0)) return { minutes: null, reason: '消耗不明显' };
    const running = new Set(active.flat());
    for (const key of KEYS) {
      const peers = [...running].filter(m => m.key === key);
      const load = meters.reduce((n, m) => n + (m.key === key && !running.has(m) ? m.rate : 0), 0);
      if (load && !peers.length) return { minutes: null, reason: '数据不全' };
      for (const m of peers) m.speed = m.rate + load / peers.length;
    }
    let next = Infinity;
    for (const m of meters) {
      next = Math.min(next, m.reset);
      if (running.has(m) && m.speed) next = Math.min(next, hours + m.left / m.speed);
    }
    if (next > 24 + eps) return { minutes: null, reason: '超过24小时' };
    for (const m of meters) {
      if (running.has(m)) m.left -= m.speed * (next - hours);
      if (m.reset <= next + eps) {
        m.left = 100;
        m.reset = Infinity; // Never invent a subsequent reset.
      }
    }
    hours = next;
  }
}

export function analyze(samples, now = Date.now()) {
  const latest = samples.at(-1);
  const accounts = latest?.accounts ?? [];
  const quotas = key => accounts.map(a => a?.[key]).filter(q => valid(q?.left));
  const five = quotas('five'), week = quotas('week');
  const view = {
    five: avg(five.map(q => q.left)), week: avg(week.map(q => q.left)), events: [],
    minutes: null, rate: null, reason: '数据不全', trend: [],
  };
  if (!accounts.length || !Number.isFinite(latest.at) || latest.at > now || now - latest.at > 10 * MIN ||
      accounts.some(a => !healthy(a, now)) || new Set(accounts.map(a => a.id)).size !== accounts.length) return view;

  view.events = recoveries(five);
  const pool = accounts.map(a => KEYS.filter(key => a[key]).map(key => ({
    id: a.id, key, left: a[key].left, rate: null,
    reset: a[key].reset === null ? Infinity : (a[key].reset - now) / HOUR,
    buckets: WINDOWS.map(([minutes, weight]) => ({ since: now - minutes * MIN, weight, time: 0, used: 0 })),
  })));
  const meters = pool.flat();
  const first = samples.findIndex(s => s.at > now - HOUR);
  view.trend = measure(samples.slice(Math.max(0, first - 1)), meters, five.length, now);
  const rates = meters.filter(m => m.key === 'five').map(m => m.rate);
  if (!rates.includes(null)) view.rate = avg(rates);
  if (pool.every(row => row.some(m => m.left === 0))) return { ...view, minutes: 0, reason: '已耗尽' };
  if (meters.some(m => m.rate === null)) return { ...view, reason: '学习中' };
  return { ...view, ...forecast(pool, meters) };
}

export function thresholds(previous, view) {
  const state = {}, alerts = [];
  for (const key of KEYS) {
    state[key] = previous?.[key] === true;
    const left = view[key];
    if (view.reason === '数据不全' || !valid(left)) continue;
    if (left >= 25) state[key] = false;
    if (left < 20 && !state[key]) {
      state[key] = true;
      alerts.push(key);
    }
  }
  return { state, alerts };
}
