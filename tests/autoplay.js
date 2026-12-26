// Dev-only: repairs the device on the bench with real mouse and keyboard events, following the in-game guide.
import { nextGuide } from '/src/bench/guide.ts';
import { owns } from '/src/sim/game.ts';
const L = () => window.__lab, B = () => L().engine.bench, S = () => L().S(), el = () => B().el;
const ev = (t, type, x, y, o = {}) => t.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, ...o }));
const key = (type, code, k = code) => window.dispatchEvent(new KeyboardEvent(type, { code, key: k, bubbles: true }));
const run = (sec, dt = 1 / 30) => { for (let i = 0; i < sec / dt; i++) L().engine.step(dt, false); };
const toPx = v => { B().cam.updateMatrixWorld(); const q = v.clone().project(B().cam), r = el().getBoundingClientRect(); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]; };
const free = (x, y) => document.elementFromPoint(x, y) === el();
function find(kind, id) {
  const r = el().getBoundingClientRect(), o = kind === 'part' ? (id === B().boardPart ? B().board : B().parts.get(id)) : B().comps.get(id).g; let covered = 0, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  B().scene.updateMatrixWorld(true); B().cam.updateMatrixWorld(); const v = B().cam.position.clone(); o.traverse(m => { if (!m.isMesh) return; m.geometry.computeBoundingBox(); const q = m.geometry.boundingBox; for (let i = 0; i < 8; i++) { v.set(i & 1 ? q.min.x : q.max.x, i & 2 ? q.min.y : q.max.y, i & 4 ? q.min.z : q.max.z).applyMatrix4(m.matrixWorld); const [x, y] = toPx(v); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } });
  x0 = Math.max(x0, r.left + 2); x1 = Math.min(x1, r.right - 2); y0 = Math.max(y0, r.top + 2); y1 = Math.min(y1, r.bottom - 2); if (x1 <= x0 || y1 <= y0) return null; const N = 14;
  const cells = []; for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) cells.push([Math.round(x0 + (x1 - x0) * i / N), Math.round(y0 + (y1 - y0) * j / N), Math.hypot(i - N / 2, j - N / 2)]); cells.sort((p, q) => p[2] - q[2]);
  for (const [x, y] of cells) { B().mouse.set((x - r.left) / r.width * 2 - 1, -((y - r.top) / r.height) * 2 + 1); const h = B().pick(); if (h && h.kind === kind && h.id === id) { if (free(x, y)) return [x, y]; covered++; } }
  return covered ? 'covered' : null;
}
function reach(kind, id, log) {
  let p = find(kind, id); if (Array.isArray(p)) return p; const why = p;
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC', key: 'c', bubbles: true })); run(1.5); p = find(kind, id); if (Array.isArray(p)) { log.push('pressed C'); return p; }
  for (const [a, q, z] of [[0, 0.1, 1], [0, 0.1, 1.5], [1.5, 0.5, 1.2], [3.1, 0.6, 1.3], [-1.5, 0.6, 1.3], [0.3, 0.7, 2]]) { B().focus(null); B().azTo = a; B().polTo = q; B().radTo *= z; run(1.2); p = find(kind, id); if (Array.isArray(p)) { log.push(`moved camera for ${kind} ${id} (${why})`); return p; } }
  return null;
}
const down = ([x, y]) => { ev(el(), 'mousemove', x, y); run(0.1); ev(el(), 'mousedown', x, y); }, up = ([x, y]) => { ev(el(), 'mouseup', x, y); run(0.1); };
const holdUntil = (p, done, max = 12) => { down(p); let t = 0; while (t < max && !done()) { run(0.1); t += 0.1; } up(p); return done() ? t : -1; };
/* Hidden tabs slow timers down to one a second, so timing runs on a message channel instead. */
const Q = [], ch = new MessageChannel(); let nid = 1e6; ch.port1.onmessage = () => { const now = performance.now(); for (const q of [...Q]) if (q.at <= now) { Q.splice(Q.indexOf(q), 1); q.f(); } if (Q.length) ch.port2.postMessage(0); };
export const quick = () => { window.setTimeout = (f, ms = 0, ...a) => { const id = nid++; if (!Q.length) ch.port2.postMessage(0); Q.push({ id, at: performance.now() + ms, f: () => f(...a) }); return id; }; const old = window.clearTimeout.bind(window); window.clearTimeout = id => { const i = Q.findIndex(q => q.id === id); i >= 0 ? Q.splice(i, 1) : old(id); }; };
const wait = ms => new Promise(r => window.setTimeout(r, ms));
/** Follows the card on screen: the tool must arrive by itself, so nothing here ever picks one. */
export async function repair(maxSteps = 90, stop = () => false) {
  const id = S().panel.order, log = [], times = {}, dev = () => S().g.orders.find(o => o.id === id).device; let last = '', same = 0;
  for (let n = 0; n < maxSteps; n++) {
    await wait(20); run(1.1); const d = dev(), s = nextGuide(d, x => owns(S().g, x)); if (stop(s)) return { log, stopped: s.title }; if (s.phase === 'return') return { log, done: true, score: d.tested.score, pass: d.tested.pass };
    const k = s.title + JSON.stringify([d.parts, d.comps, d.fw, d.found]).length + JSON.stringify(d.comps) + JSON.stringify(d.parts) + d.found; same = k === last ? same + 1 : 0; last = k; if (same > 3) return { log, stuck: s, tool: S().bench.tool, focus: S().bench.focus, hover: S().bench.hover, toast: S().g.toasts?.slice(-2).map(t => t.text) };
    if (log.at(-1) !== s.title) log.push(s.title); if (s.tool && S().bench.tool !== s.tool) log.push(`!tool ${S().bench.tool} instead of ${s.tool}`);
    if (s.button) { const b = document.querySelector('.nowcard .btn.primary'); if (!b) return { log, noButton: s }; b.click(); for (let i = 0; i < 25; i++) { await wait(100); if (!document.querySelector('.nowcard .btn.primary:disabled')) break; } continue; }
    const kind = s.part ? 'part' : 'comp', t = s.part ?? s.comp; if (!B().tag && !['iron', 'wick'].includes(s.tool)) log.push(`!no marker for ${t}`);
    const c = kind === 'comp' ? B().comps.get(t) : null, pos = o => toPx(o.getWorldPosition(B().cam.position.clone()));
    if (s.tool === 'iron' || s.tool === 'wick') { if (S().bench.focus !== s.comp) return { log, noFocus: s }; for (let i = 0; i < c.def.pins.length; i++) { if (B().padDone(i) >= 1) continue; const w = pos(c.pads[i]); if (!free(...w)) log.push(`!pad ${i} covered`); const q = holdUntil(w, () => B().padDone(i) >= 1 || !B().sim[i], 15); times[s.tool] = Math.max(times[s.tool] ?? 0, +q.toFixed(1)); if (q < 0) log.push(`!pad ${i} unfinished`); } }
    else if (s.tool === 'hotair') { const q = holdUntil(pos(c.g), () => s.air === 'remove' ? !dev().comps[t].present : !B().todo().length, 25); times.air = +q.toFixed(1); }
    else if (s.tool === 'brush') times.brush = +holdUntil(reach(kind, t, log), () => dev().comps[t].dirt === 0, 8).toFixed(1);
    else if (s.tool === 'trace') { const g = B().guides.filter(x => x.visible); if (g.length < 2) { const i = d.comps[t].joints.findIndex(j => j.damage > 0.35); holdUntil(pos(c.pads[i]), () => dev().comps[t].joints[i].damage < 0.2, 6); } else { const a = pos(g[0]), b = pos(g[1]); down(a); for (let i = 0; i <= 40; i++) { ev(el(), 'mousemove', a[0] + (b[0] - a[0]) * i / 40, a[1] + (b[1] - a[1]) * i / 40); run(0.034); } up(b); } }
    else if (kind === 'comp') { const p = reach(kind, t, log); if (!p) return { log, unreachable: s }; down(p); up(p); }
    else { const p = reach(kind, t, log); if (!p) return { log, unreachable: s }; const off = d.parts[t].off, q = holdUntil(p, () => dev().parts[t].off !== off, 4); times.part = Math.max(times.part ?? 0, +q.toFixed(1)); }
  }
  return { log, max: true };
}
export async function sweep(DEVICES, ids, out, only) { quick();
  const C = t => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.includes(t) && !x.disabled); b?.click(); return !!b; };
  for (const id of ids) for (const f of DEVICES[id].faults.filter(x => !only || only.includes(x.id))) { const t = performance.now(); let r; try {
    S().open(null); L().act(g => { g.orders = []; g.toasts = []; }); S().open({ id: 'sandbox' }); await wait(60); C(DEVICES[id].name); await wait(40); [...document.querySelectorAll('label.check')].find(l => l.querySelector('span').firstChild.textContent === f.name).querySelector('input').click(); await wait(40); C('Put it on the bench'); await wait(250);
    r = await repair(140); r.fails = S().g.orders[0].device.tested?.checks.filter(c => !c.ok).map(c => c.name + ':' + c.note); } catch (e) { r = { err: String(e.stack).slice(0, 400) }; }
    out.push({ id, f: f.id, ms: Math.round(performance.now() - t), ...r }); }
  out.done = true;
}
