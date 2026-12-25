// Dev-only: which parts sit off screen or under a panel in the default bench view?
export function layout(DEVICES) {
  const B = window.__lab.engine.bench, r = B.el.getBoundingClientRect(), d = B.def, bad = []; for (const p of d.parts) for (const k of ['pos', 'out']) { if (p.req.includes('__never')) continue; const v = B.cam.position.clone().set(...p[k]).project(B.cam), x = r.left + (v.x + 1) / 2 * r.width, y = r.top + (1 - v.y) / 2 * r.height; const e = document.elementFromPoint(x, y); if (e !== B.el) bad.push([p.id, k, Math.round(x), Math.round(y), e ? e.className || e.tagName : 'offscreen', p[k]]); } return bad;
}
