// Dev-only: puts a device on the bench and drives real mouse events on it.
const S = () => window.__lab.S(), B = () => window.__lab.engine.bench, W = ms => new Promise(r => setTimeout(r, ms));
export async function start(name = 'Smartphone') { await W(2500); const b = await import('/tests/boot.js?' + Date.now()); await b.start('sandbox'); const L = await import('/tests/look.js?' + Date.now()); await L.show(name); await W(900); window.HO = { run, px, mv, ck, hold, up, tool, W, B, S }; return 'ready'; }
const run = (s, dt = 0.02) => { for (let t = 0; t < s; t += dt) window.__lab.engine.step(dt, false); };
const el = () => document.querySelector('canvas.world'), ev = (t, x, y, o = {}) => (t === 'mousemove' && o.btn === undefined ? window : t === 'mouseup' ? el() : el()).dispatchEvent(new MouseEvent(t, { clientX: x, clientY: y, button: 0, bubbles: true, ...o }));
const px = v => { const r = el().getBoundingClientRect(), p = v.clone().project(B().cam); return [r.left + ((p.x + 1) / 2) * r.width, r.top + ((1 - p.y) / 2) * r.height]; };
const at = (k, id) => { const o = k === 'tool' ? B().rack.items.get(id).hit : k === 'part' ? B().parts.get(id) : B().comps.get(id).body; return px(o.getWorldPosition(new (B().tgt.constructor)())); };
const mv = (k, id) => { const [x, y] = Array.isArray(k) ? k : at(k, id); el().dispatchEvent(new MouseEvent('mousemove', { clientX: x, clientY: y, bubbles: true })); return [x, y]; };
const ck = (k, id) => { const [x, y] = mv(k, id); ev('mousedown', x, y); ev('mouseup', x, y); return S().bench.tool; };
const hold = (k, id) => { const [x, y] = mv(k, id); ev('mousedown', x, y); }, up = () => ev('mouseup', 0, 0), tool = t => B().setTool(t);
