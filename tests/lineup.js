// Dev-only: stand every generated person in a row for inspection.
export async function lineup(from = 0, n = 5, look = {}) {
  const { Human } = await import('/src/world/human.ts'), e = window.__lab.engine, sc = e.shop.scene; (window.LU ?? []).forEach(h => h.dispose());
  const S = ['#f0c9a8', '#e0ac82', '#c68a5e', '#a06a42', '#7a4d2e', '#573521'], H = ['#1c1613', '#3a2618', '#6b4426', '#a9793f', '#7d7f82'], T = ['#46627f', '#8a3b36', '#4c6b4f', '#c69a3e', '#5b4c70'], L = [];
  for (const shape of [0, 1]) for (const i of [0, 1, 2, 3, 4, 5]) L.push([{ shape, skin: S[i], hair: H[(i * 2 + shape) % 5], hairStyle: 0, top: T[(i + shape) % 5], bottom: '#333', height: 1, build: 1, glasses: i === 3, beard: !shape && i % 2 === 0, backpack: i === 2, voice: i === 5 ? 0.78 : 0.72, ...look }, false]); L.push([{ ...L[0][0], voice: 0.2 }, true], [{ ...L[7][0], glasses: true }, true]);
  window.LU = L.slice(from, from + n).map(([l, w], i) => { const h = new Human(l, w); h.root.position.set((i - (n - 1) / 2) * 0.62, 0, 0); sc.add(h.root); return h; }); await Promise.all(window.LU.map(h => h.ready));
  if (!window.LT) window.LT = setInterval(() => window.LU.forEach(h => h.update(0.033, window.LS ?? 0)), 33); return window.LU.length;
}
