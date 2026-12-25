// Dev-only: makes most downloads of people fail at first and checks that nobody walks in before their body is there.
export async function flaky(rate = 0.6) {
  const real = window.fetch, F = window.F = { fails: 0, ok: 0, bare: 0, seen: 0, names: new Set() };
  window.fetch = (u, o) => { const s = String(u?.url ?? u); if (/people\//.test(s)) { if (Math.random() < rate) { F.fails++; return Promise.reject(new TypeError('test: no connection')); } F.ok++; } return real(u, o); };
  const im = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src'); Object.defineProperty(HTMLImageElement.prototype, 'src', { ...im, set(v) { if (/people\//.test(v) && Math.random() < rate) { F.fails++; im.set.call(this, '/none-' + Math.random() + '.png'); } else im.set.call(this, v); } });
}
/** Lets many visitors come and go; counts bodies that move or show with no real mesh, and any capsule. */
export async function visitors(n = 14) {
  const L = window.__lab, e = L.engine, S = L.S, G = await import('/src/sim/game.ts'), F = window.F ?? (window.F = { bare: 0, seen: 0, names: new Set() });
  for (let i = 0; i < n; i++) { L.act(g => { g.queue = []; G.spawnVisitor(g); }); for (let t = 0; t < 40; t++) { e.step(0.05, false); for (const p of e.shop.npcs.values()) { let skin = 0, cap = 0; p.h.root.traverse(o => { if (o.isSkinnedMesh) skin++; if (o.geometry?.type === 'CapsuleGeometry') cap++; }); F.seen++; if (cap || (!skin && p.h.loaded)) F.bare++; if (p.arrived && !skin) F.bare++; if (skin) F.names.add(p.key); } if (t % 5 === 0) await new Promise(r => setTimeout(r, 40)); } }
  return { ...F, names: F.names.size };
}
