/** Detailed models made in Blender (tools/models), loaded on demand and dressed with shared physically based materials. */
import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { canvasTex, decal } from './kit';
const URL_ = `${import.meta.env.BASE_URL}models/`, files = new Map<string, Promise<THREE.Group>>(), ready = new Map<string, THREE.Group>();
let loader: GLTFLoader | null = null;
const gl = () => { if (!loader) { const d = new DRACOLoader(); d.setDecoderPath(`${import.meta.env.BASE_URL}draco/`); loader = new GLTFLoader(); loader.setDRACOLoader(d); } return loader; };

/* ---- Micro surfaces: tiling normal maps drawn from small height fields ---- */
function micro(kind: 'grip' | 'grain' | 'mesh' | 'brush' | 'layers' | 'pei', size = 256) {
  const h = new Float32Array(size * size), at = (x: number, y: number) => h[((y + size) % size) * size + ((x + size) % size)];
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  if (kind === 'grip') for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { const cx = i * 16 + (j % 2) * 8 + 4, cy = j * 16 + 8, k = Math.floor(rnd() * 4); for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) { const r = k === 0 ? Math.abs(Math.hypot(x, y) - 3.6) - 1 : k === 1 ? Math.min(Math.abs(x - y), Math.abs(x + y)) * 0.7 - 1 : k === 2 ? Math.abs(Math.max(Math.abs(x), Math.abs(y)) - 3.4) - 1 : Math.abs(Math.max(y - 3, Math.abs(x) * 0.9 - (y + 4) * 0.5)) - 1; if (r < 0.6 && Math.hypot(x, y) < 6) h[((cy + y + size) % size) * size + ((cx + x + size) % size)] = Math.min(1, 0.6 - r); } }
  else if (kind === 'mesh') for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const a = (x % 16) - 8, b = (y % 16) - 8; h[y * size + x] = Math.hypot(a, b) < 5 ? 0 : 1; }
  else if (kind === 'brush') for (let y = 0; y < size; y++) { let v = rnd(); for (let x = 0; x < size; x++) { if (rnd() < 0.03) v = rnd(); h[y * size + x] = v * 0.5; } }
  else if (kind === 'layers') for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = Math.abs(Math.sin(y * Math.PI / 8)) * 0.9 + rnd() * 0.06;
  else { for (let i = 0; i < size * size; i++) h[i] = rnd(); for (let p = 0; p < (kind === 'pei' ? 1 : 2); p++) { const c = h.slice(); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { let q = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) q += c[((y + a + size) % size) * size + ((x + b + size) % size)]; h[y * size + x] = q / 9; } } }
  const d = new Uint8Array(size * size * 4), k = { grip: 1.5, grain: 5, mesh: 1.2, brush: 0.7, layers: 1.1, pei: 6 }[kind]; for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const nx = (at(x - 1, y) - at(x + 1, y)) * k, ny = (at(x, y - 1) - at(x, y + 1)) * k, l = Math.hypot(nx, ny, 1), i = (y * size + x) * 4; d[i] = (nx / l * 0.5 + 0.5) * 255; d[i + 1] = (ny / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
}
const micros = new Map<string, THREE.Texture>(); export const microTex = (k: Parameters<typeof micro>[0], rep = 1) => { const id = k + rep; let t = micros.get(id); if (!t) { t = micro(k); t.repeat.set(rep, rep); micros.set(id, t); } return t; };

/* ---- Materials by name ---- */
type Std = THREE.MeshStandardMaterial;
const std = (color: string, roughness: number, metalness = 0, x: Partial<THREE.MeshPhysicalMaterialParameters> = {}, n?: Parameters<typeof micro>[0], rep = 1, amt = 0.3): Std => { const phys = 'clearcoat' in x || 'transmission' in x || 'sheen' in x, m = phys ? new THREE.MeshPhysicalMaterial({ color, roughness, metalness, ...x }) : new THREE.MeshStandardMaterial({ color, roughness, metalness, ...x }); if (n) { m.normalMap = microTex(n, rep); m.normalScale.set(amt, amt); } return m; };
const DEF: Record<string, () => Std> = {
  grip: () => std('#dfe2e4', 0.62, 0, {}, 'grip', 1.1, 0.55), white: () => std('#e6e8ea', 0.42, 0, {}, 'grain', 2, 0.1), touch: () => std('#e9ebec', 0.5, 0, {}, 'grain', 3, 0.16), black: () => std('#15181a', 0.48, 0, {}, 'grain', 2, 0.14), blackgloss: () => std('#0c0e10', 0.2, 0, { clearcoat: 0.6, clearcoatRoughness: 0.15 }), gloss: () => std('#07090b', 0.08, 0, { clearcoat: 1, clearcoatRoughness: 0.03 }),
  dark: () => std('#24282c', 0.5, 0.25, {}, 'grain', 2, 0.12), grey: () => std('#575f64', 0.55, 0.1, {}, 'grain', 2, 0.1), frame: () => std('#565d62', 0.6, 0.05, {}, 'grain', 2, 0.12), rubber: () => std('#17191b', 0.93), key: () => std('#1b1d20', 0.62, 0, {}, 'grain', 3, 0.16), panel: () => std('#d3d6d2', 0.5, 0, {}, 'grain', 2, 0.1), beige: () => std('#cfc9b8', 0.55, 0, {}, 'grain', 2, 0.1),
  alu: () => std('#8e969b', 0.38, 0.88, {}, 'grain', 4, 0.14), steel: () => std('#b9c0c4', 0.26, 0.95, {}, 'brush', 1, 0.1), brass: () => std('#c9a04c', 0.28, 0.95), copper: () => std('#c27a48', 0.3, 0.95), pei: () => std('#b08a4a', 0.62, 0.35, {}, 'pei', 3, 0.5), granite: () => std('#3a3f43', 0.35, 0, {}, 'grain', 1, 0.2),
  orange: () => std('#e0692a', 0.48, 0, {}, 'grain', 2, 0.1), blue: () => std('#2f66a8', 0.45), green: () => std('#2f8f55', 0.5), red: () => std('#b93a2c', 0.48), yellow: () => std('#e0a92a', 0.5), backglass: () => std('#1c3044', 0.16, 0.3, { clearcoat: 1, clearcoatRoughness: 0.05 }), glass: () => std('#0a1018', 0.04, 0.2), pcb: () => std('#10181a', 0.4, 0.05), mesh: () => std('#0b0d0e', 0.8, 0.2, {}, 'mesh', 3, 0.8), filament: () => std('#e0793a', 0.4, 0, {}, 'grain', 2, 0.05), screen_bezel: () => std('#111416', 0.32), clear: () => std('#aeb6bc', 0.16, 0, { transparent: true, opacity: 0.62, clearcoat: 1 }), glassclear: () => std('#9fb4bd', 0.03, 0, { transparent: true, opacity: 0.16, depthWrite: false }), amber: () => std('#e08a1e', 0.1, 0, { transparent: true, opacity: 0.55 }), liquid: () => std('#3f7fa8', 0.05, 0, { transparent: true, opacity: 0.55 }), etchant: () => std('#7a5a1c', 0.06, 0, { transparent: true, opacity: 0.72 }),
  glow: () => std('#2b7bd0', 0.4, 0, { emissive: '#3b9bff', emissiveIntensity: 1.6 }), glow2: () => std('#fff4e0', 0.5, 0, { emissive: '#ffe9c8', emissiveIntensity: 1.2 }), uv: () => std('#7a4fe0', 0.4, 0, { emissive: '#7a4fff', emissiveIntensity: 1.8 }), screen: () => std('#0a1218', 0.2, 0, { emissive: '#2d6f8f', emissiveIntensity: 0.6 }), led: () => std('#4fd07a', 0.4, 0, { emissive: '#4fd07a', emissiveIntensity: 1.4 }),
};
const cache = new Map<string, Std>();
export const pbr = (n: string): Std => { let m = cache.get(n); if (!m) { m = (DEF[n] ?? DEF.dark)(); m.name = n; cache.set(n, m); } return m; };
/** Mirrored handles and curved edges need no extra tangents: three derives them from the uv layout. */
export function load(id: string): Promise<THREE.Group> {
  let p = files.get(id); if (p) return p;
  p = gl().loadAsync(`${URL_}${id}.glb`).then(g => { g.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.material = pbr((m.material as Std).name); m.userData.shared = true; const t = (m.material as Std).transparent; m.castShadow = !t; m.receiveShadow = !t; } }); ready.set(id, g.scene); return g.scene; }); p.catch(() => files.delete(id)); files.set(id, p); return p;
}
/** Shows `fallback` at once and swaps in the detailed model when it has loaded. `place` can move, hide or decorate its nodes. */
export function model(id: string, scale: number, fallback?: () => THREE.Object3D, place?: (g: THREE.Group) => void): THREE.Group {
  const g = new THREE.Group(), put = (src: THREE.Group) => { g.clear(); const c = src.clone(true); c.scale.setScalar(scale); g.add(c); place?.(c); g.userData.model = c; }, r = ready.get(id);
  if (r) put(r); else { if (fallback) g.add(fallback()); load(id).then(put, () => undefined); } return g;
}
export const node = (g: THREE.Object3D, n: string) => g.getObjectByName(n);
export const only = (g: THREE.Object3D, names: string[]) => { const kill: THREE.Object3D[] = []; g.traverse(o => { if ((o as THREE.Mesh).isMesh && !names.some(n => o.name === n || o.name.replace(/_\d+$/, '') === n)) kill.push(o); }); kill.forEach(o => o.removeFromParent()); };

/* ---- Printing on the models ---- */
const glyphs = () => decal('padglyph', 256, 256, (c, w) => { c.strokeStyle = 'rgba(40,46,52,.75)'; c.lineWidth = 11; c.lineCap = c.lineJoin = 'round'; const q = w / 4; c.beginPath(); c.moveTo(q * 0.55, q * 1.3); c.lineTo(q, q * 0.75); c.lineTo(q * 1.45, q * 1.3); c.stroke(); c.beginPath(); c.arc(q * 3, q, q * 0.38, 0, 7); c.stroke(); c.beginPath(); c.moveTo(q * 0.6, q * 3); c.lineTo(q * 1.4, q * 3); c.moveTo(q, q * 2.6); c.lineTo(q, q * 3.4); c.stroke(); c.strokeRect(q * 2.65, q * 2.65, q * 0.7, q * 0.7); });
export function padGlyphs(): THREE.Group { const g = new THREE.Group(), m = glyphs(); [[0, -0.92, 0, 0.5], [0.92, 0, 0.5, 0.5], [0, 0.92, 0, 0], [-0.92, 0, 0.5, 0]].forEach(([x, z, u, v]) => { const p = new THREE.PlaneGeometry(0.62, 0.62), a = p.attributes.uv; for (let i = 0; i < 4; i++) a.setXY(i, u + a.getX(i) * 0.5, v + a.getY(i) * 0.5); const q = new THREE.Mesh(p, m); q.rotation.x = Math.PI / 2; q.position.set(6.05 + x, 0, -1.75 + z); g.add(q); }); return g; }
export const KEYROWS: [number, string][][] = [
  [['esc'], ['F1'], ['F2'], ['F3'], ['F4'], ['F5'], ['F6'], ['F7'], ['F8'], ['F9'], ['F10'], ['F11'], ['F12'], ['del', 2]], [['`'], ['1'], ['2'], ['3'], ['4'], ['5'], ['6'], ['7'], ['8'], ['9'], ['0'], ['-'], ['='], ['back', 2]], [['tab', 1.5], ...'QWERTYUIOP[]'.split('').map(x => [x]), ['\\', 1.5]], [['caps', 1.75], ...'ASDFGHJKL;\''.split('').map(x => [x]), ['enter', 2.25]], [['shift', 2.25], ...'ZXCVBNM,./'.split('').map(x => [x]), ['shift', 2.75]], [['ctrl', 1.25], ['fn'], ['sys'], ['alt', 1.25], ['', 5.5], ['alt', 1.25], ['ctrl', 1.25], ['◂'], ['▴▾'], ['▸', 1.5]],
].map(r => (r as [string, number?][]).map(([t, w]) => [w ?? 1, t] as [number, string]));
export function keyLegends(): THREE.Mesh {
  const W = 30.6, D = 10.7, px = 64, m = decal('keys', Math.round(W * px), Math.round(D * px), (c, w, h) => { const RH = [1.15, 1.84, 1.84, 1.84, 1.84, 1.84]; let y = 0.1; c.fillStyle = 'rgba(232,240,246,.92)'; c.textBaseline = 'middle'; c.textAlign = 'center'; KEYROWS.forEach((r, j) => { const sum = r.reduce((s, k) => s + k[0], 0); let x = 0.15; for (const [u, t] of r) { const kw = u * (W - 0.3) / sum; c.font = `500 ${t.length > 1 ? 24 : 40}px "IBM Plex Sans", sans-serif`; c.fillText(t, (x + kw / 2) * px, (y + RH[j] / 2) * px); x += kw; } y += RH[j]; }); void w; void h; }, true);
  const p = new THREE.Mesh(new THREE.PlaneGeometry(W, D), m); p.rotation.x = -Math.PI / 2; p.position.y = 0.09; return p;
}
/** Draws a small picture for a device screen. */
export const screenMat = (key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, k = 0.9) => { let m = cache.get(`scr${key}`); if (!m) { const map = canvasTex(w, c => draw(c, w, h), [1, 1], true, h); m = new THREE.MeshPhysicalMaterial({ color: '#000', emissive: '#fff', emissiveMap: map, emissiveIntensity: k, roughness: 0.5, clearcoat: 0.18, clearcoatRoughness: 0.12 }); cache.set(`scr${key}`, m); } return m; };
