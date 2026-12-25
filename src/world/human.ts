/** People: rigged characters built with the MPFB human generator for Blender (tools/build_people.py), dressed and animated here. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneRig } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { Look } from '../sim/types';
import { mat } from './kit';

/* ---- Files ---- */
const BASE = `${import.meta.env.BASE_URL}people/`;
interface Style { skin: string; tint?: string; brow: string; outfit: string; shoes: string; hair: string; eye: string; dye?: 'blue' | 'plain' | 'stripe'; tall: number }
const STYLES: Record<string, Style> = {
  m0: { skin: 'sk_cm', brow: 'eyebrow001', outfit: 'male_casualsuit02', shoes: 'shoes06', hair: 'short02', eye: 'blue', dye: 'blue', tall: 1.79 },
  m1: { skin: 'sk_am', brow: 'eyebrow002', outfit: 'male_casualsuit03', shoes: 'shoes01', hair: 'short04', eye: 'brown', dye: 'stripe', tall: 1.73 },
  m2: { skin: 'sk_bm', brow: 'eyebrow003', outfit: 'male_casualsuit06', shoes: 'shoes05', hair: 'afro01', eye: 'brown', dye: 'plain', tall: 1.83 },
  m3: { skin: 'sk_om', brow: 'eyebrow004', outfit: 'male_casualsuit05', shoes: 'shoes02', hair: 'short03', eye: 'green', tall: 1.76 },
  m4: { skin: 'sk_bm', brow: 'eyebrow006', outfit: 'male_elegantsuit01', shoes: 'shoes03', hair: 'short01', eye: 'brown', tall: 1.8 },
  m5: { skin: 'sk_cm2', tint: '#dcb898', brow: 'eyebrow005', outfit: 'male_casualsuit04', shoes: 'shoes04', hair: 'short01', eye: 'brownlight', dye: 'blue', tall: 1.78 },
  f0: { skin: 'sk_cf', brow: 'eyebrow009', outfit: 'female_casualsuit01', shoes: 'shoes05', hair: 'braid01', eye: 'blue', dye: 'blue', tall: 1.67 },
  f1: { skin: 'sk_af', brow: 'eyebrow010', outfit: 'female_elegantsuit01', shoes: 'shoes03', hair: 'long01', eye: 'brown', tall: 1.62 },
  f2: { skin: 'sk_bf', brow: 'eyebrow011', outfit: 'female_casualsuit01', shoes: 'shoes06', hair: 'afro01', eye: 'brown', dye: 'blue', tall: 1.69 },
  f3: { skin: 'sk_of', brow: 'eyebrow012', outfit: 'male_casualsuit03', shoes: 'shoes01', hair: 'short04', eye: 'green', dye: 'stripe', tall: 1.64 },
  f4: { skin: 'sk_cf2', tint: '#dfbc9c', brow: 'eyebrow008', outfit: 'male_casualsuit02', shoes: 'shoes05', hair: 'ponytail01', eye: 'brownlight', dye: 'blue', tall: 1.66 },
  w0: { skin: 'sk_cm2', tint: '#e3c2a4', brow: 'eyebrow001', outfit: 'male_worksuit01', shoes: 'shoes02', hair: 'short02', eye: 'brown', dye: 'plain', tall: 1.79 },
  w1: { skin: 'sk_cf2', tint: '#ecd3bd', brow: 'eyebrow009', outfit: 'male_worksuit01', shoes: 'shoes02', hair: 'ponytail01', eye: 'green', dye: 'plain', tall: 1.67 },
};
const SKINS = ['#f0c9a8', '#e0ac82', '#c68a5e', '#a06a42', '#7a4d2e', '#573521'];
/** Which generated person suits this look. */
export function modelFor(l: Look, worker: boolean): string {
  const f = (l.shape ?? 0) === 1; if (worker) return f ? 'w1' : 'w0';
  const i = Math.max(0, SKINS.indexOf(l.skin)), b = l.voice * 10 % 1 > 0.5, old = l.hair === '#7d7f82' || l.hair === '#d3b274' && b;
  if (i > 3) return f ? 'f2' : b ? 'm4' : 'm2'; if (i > 1) return f ? (b ? 'f4' : 'f1') : b ? 'm5' : 'm1'; return f ? (old || i === 1 && b ? 'f3' : 'f0') : old || i === 1 && b ? 'm3' : 'm0';
}
const loader = new GLTFLoader(), files = new Map<string, Promise<THREE.Group>>(), images = new Map<string, Promise<THREE.Texture>>(), mats = new Map<string, Promise<THREE.MeshStandardMaterial>>();
/** Shares one promise per key, and forgets it if it fails so the next visitor tries again. */
const share = <T>(m: Map<string, Promise<T>>, k: string, f: () => Promise<T>) => { let p = m.get(k); if (!p) { p = f(); p.catch(() => m.delete(k)); m.set(k, p); } return p; };
const wait = (ms: number) => new Promise<void>(ok => setTimeout(ok, ms));
/** A dropped connection must never cost a visitor their body: every file is asked for again, a little later each time. */
const again = async <T>(f: () => Promise<T>): Promise<T> => { for (let i = 0; ; i++) try { return await f(); } catch (e) { if (i > 4) throw e; await wait(350 * 2 ** i); } };
const file = (id: string) => share(files, id, () => again(() => loader.loadAsync(`${BASE}${id}.glb`)).then(g => { g.scene.traverse(o => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.computeBoundingBox(); }); return g.scene; }));
const image = (n: string, color = true) => share(images, n + color, () => again(() => new THREE.TextureLoader().loadAsync(`${BASE}tex/${n}.webp`)).then(t => { t.flipY = false; t.anisotropy = 4; if (color) t.colorSpace = THREE.SRGBColorSpace; return t; }));
/** Turns a texture into a neutral one that can be dyed: the average cloth or hair tone becomes `level`. */
const neutral = (n: string, pick: 'blue' | 'plain' | 'stripe' | 'hair') => share(images, `${n}:${pick}`, async () => {
  const im = (await image(n)).image as HTMLImageElement, c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, c.height), p = d.data; let sum = 0, k = 0;
  const lum = (i: number) => p[i] * 0.3 + p[i + 1] * 0.55 + p[i + 2] * 0.15; if (pick === 'blue' || pick === 'hair') for (let i = 0; i < p.length; i += 16) if (p[i + 3] > 150 && (pick === 'hair' || p[i + 2] > p[i] * 1.9)) { sum += lum(i); k++; }
  const gain = pick === 'stripe' ? 2.6 : pick === 'plain' || !k ? 1 : (pick === 'hair' ? 165 : 200) / (sum / k); for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = Math.min(255, pick === 'hair' ? 85 + lum(i) * gain * 0.5 : lum(i) * gain); x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
});
const material = (k: string, f: () => Promise<THREE.MeshStandardMaterialParameters>) => share(mats, k, async () => new THREE.MeshStandardMaterial({ roughness: 0.9, ...(await f()) }));
const hairTone = (h: string, dark: boolean) => { const c = new THREE.Color(dark && h !== '#7d7f82' ? '#241b17' : h); return c.multiplyScalar(1.9).addScalar(0.012); };
async function dress(l: Look, id: string): Promise<Record<string, THREE.MeshStandardMaterial>> {
  const s = STYLES[id], dark = s.skin.startsWith('sk_b'), hair = hairTone(l.hair, dark), cut = { alphaTest: 0.42, side: THREE.DoubleSide, alphaToCoverage: true } as const, h = l.hair + dark, n = s.outfit === 'male_elegantsuit01' ? undefined : image(s.outfit + '_n', false), nv = new THREE.Vector2(0.9, 0.9);
  const r: Record<string, Promise<THREE.MeshStandardMaterial>> = {
    skin: material(`skin${id}${l.beard}`, async () => ({ map: await image(s.skin), color: s.tint ?? '#ffffff', roughness: 0.56, vertexColors: true })),
    eyes: material('eye' + s.eye, async () => ({ map: await image('eye_' + s.eye), roughness: 0.12, alphaTest: 0.5, envMapIntensity: 1.6 })),
    teeth: material('teeth', async () => ({ map: await image('teeth'), roughness: 0.3 })),
    lashes: material('lashes', async () => ({ map: await image('lashes'), ...cut, alphaTest: 0.3 })),
    brows: material(`brow${s.brow}${h}`, async () => ({ map: await neutral(s.brow, 'hair'), color: hair.clone().multiplyScalar(0.55), ...cut, alphaTest: 0.25 })),
    hair: material(`hair${s.hair}${h}`, async () => ({ map: await neutral(s.hair, 'hair'), color: hair, roughness: 0.6, ...cut })),
    bottom: material(`low${s.outfit}`, async () => ({ map: await image(s.outfit), normalMap: await n, normalScale: nv, side: THREE.DoubleSide })),
    top: material(`top${s.outfit}${s.dye ? l.top : ''}`, async () => ({ map: await (s.dye ? neutral(s.outfit, s.dye) : image(s.outfit)), color: s.dye ? l.top : '#ffffff', normalMap: await n, normalScale: nv, side: THREE.DoubleSide })),
    shoes: material(s.shoes, async () => ({ map: await image(s.shoes), roughness: 0.6 })),
  };
  return Object.fromEntries(await Promise.all(Object.entries(r).map(async ([k, v]) => [k, await v])));
}
interface Outfit { src: THREE.Group; m: Record<string, THREE.MeshStandardMaterial>; id: string }
const outfit = (l: Look, id: string): Promise<Outfit> => Promise.all([file(id), dress(l, id)]).then(([src, m]) => { const o = { src, m, id }; if (!spares.some(x => x.id === id)) spares.push(o); return o; });
/** People who have already loaded. If somebody's own files stay away, they borrow one of these instead of turning up without a body. */
const spares: Outfit[] = [];
/** Loads a person ahead of time so nobody pops in. */
export const preload = (l: Look, worker = false) => outfit(l, modelFor(l, worker)).then(() => undefined, () => undefined);
/** Fetches everybody quietly in the background, one after another. */
export async function preloadAll() { for (const id of Object.keys(STYLES)) { try { await Promise.all([file(id), image(STYLES[id].skin), image(STYLES[id].outfit), image(STYLES[id].hair)]); } catch { /* asked for again when they visit */ } await wait(120); } }

/* ---- Skeleton helpers ---- */
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion();
interface Joint { b: THREE.Bone; rest: THREE.Quaternion; par: THREE.Quaternion; inv: THREE.Quaternion; pos: THREE.Vector3 }
const NAMES = ['spine_02', 'spine_03', 'neck_01', 'head', ...['l', 'r'].flatMap(s => ['upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot', 'index_01', 'index_02', 'index_03', 'middle_01', 'middle_02', 'middle_03', 'ring_01', 'ring_02', 'ring_03', 'pinky_01', 'pinky_02', 'pinky_03', 'thumb_02', 'thumb_03'].map(n => `${n}_${s}`))];
const bump = (v: number, s: number) => Math.exp(-(v * v) / (s * s));
/** Shares one vertex-coloured body per person: plain, or with a short beard worked into the skin. */
const bodies = new Map<string, THREE.BufferGeometry>();
function bodyGeo(g: THREE.BufferGeometry, key: string, beard: string | null, mouth: THREE.Vector3): THREE.BufferGeometry {
  const have = bodies.get(key); if (have) return have; const o = g.clone(), p = g.attributes.position, c = new Float32Array(p.count * 3).fill(1); if (beard) { const h = new THREE.Color(beard).multiplyScalar(1.5).addScalar(0.02); for (let i = 0; i < p.count; i++) { const x = Math.abs(p.getX(i)), y = p.getY(i) - mouth.y, z = p.getZ(i) - mouth.z; if (y > 0.05 || y < -0.12 || z < -0.1) continue; const side = 0.004 + Math.max(0, x - 0.03) * 1.1, low = THREE.MathUtils.smoothstep(y, -0.075 + z * 0.1, -0.05), jaw = THREE.MathUtils.smoothstep(side - y, 0, 0.014) * low, lip = bump(Math.hypot(x / 0.027, (y + 0.001) / 0.0105), 0.95) * (z > -0.01 ? 1 : 0), over = bump(y - 0.0165, 0.007) * bump(x, 0.028) * (z > 0 ? 1 : 0), w = Math.min(1, Math.max(jaw, over)) * (1 - lip) * 0.8 * THREE.MathUtils.smoothstep(z, -0.085, -0.055); c[i * 3] += (h.r - 1) * w; c[i * 3 + 1] += (h.g - 1) * w; c[i * 3 + 2] += (h.b - 1) * w; } } o.setAttribute('color', new THREE.BufferAttribute(c, 3)); bodies.set(key, o); return o;
}

/** Walks, idles, talks, blinks and shows its mood. The body arrives as soon as its files have loaded. */
export class Human {
  root = new THREE.Group(); head: THREE.Object3D = new THREE.Group(); mood = 0.7; talking = 0; carry = false; ready: Promise<void>; /** False until there is a body to show. */ loaded = false;
  private lift = new THREE.Group(); private j: Record<string, Joint> = {}; private down: THREE.Quaternion[][] = []; private faces: THREE.Mesh[] = []; private teeth: THREE.Mesh | null = null; private own: THREE.BufferGeometry[] = []; private skel: THREE.Skeleton | null = null; private phase = Math.random() * 6; private t = Math.random() * 9; private smile = 0.3; private dead = false;
  constructor(l: Look, worker = false) { this.root.add(this.lift); const id = modelFor(l, worker); this.ready = this.arrive(l, id); }
  /** Stays invisible until a real body is there; never shows a stand-in shape. */
  private async arrive(l: Look, id: string) {
    for (let n = 0; !this.dead; n++) { let o: Outfit | null = null; try { o = await Promise.race([outfit(l, id), wait(5000).then(() => null)]); } catch { await wait(800); } o ??= spares[(l.hairStyle + n) % Math.max(1, spares.length)] ?? null; if (o && !this.dead) { this.build(o.src, o.m, l, o.id); this.loaded = true; return; } }
  }
  private build(src: THREE.Group, m: Record<string, THREE.MeshStandardMaterial>, l: Look, id: string) {
    const g = cloneRig(src) as THREE.Group, meshes: THREE.SkinnedMesh[] = []; g.updateMatrixWorld(true); g.traverse(o => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh); });
    const by = (n: string) => meshes.find(o => (o.material as THREE.Material).name === n)!, box = (n: string) => by(n).geometry.boundingBox!, mouth = box('teeth').getCenter(new THREE.Vector3()); mouth.z = box('teeth').max.z; const e = box('eyes'), tall = box('skin').max.y; this.root.scale.setScalar((STYLES[id].tall / tall) * (1 + (l.height - 1) * 0.55));
    const outfit = by('bottom').geometry.attributes.position, tops = by('top').geometry.attributes.position; this.skel = meshes[0].skeleton;
    for (const o of meshes) { const n = (o.material as THREE.Material).name; if (n === 'skin') o.geometry = bodyGeo(o.geometry, id + l.beard + l.hair, l.beard && l.shape !== 1 ? l.hair : null, mouth); o.material = m[n] ?? m.bottom; o.frustumCulled = false; o.castShadow = n === 'skin' || n === 'top' || n === 'bottom' || n === 'shoes' || n === 'hair'; if (n === 'teeth') this.teeth = o; o.receiveShadow = n !== 'eyes' && n !== 'teeth'; if (o.morphTargetInfluences) this.faces.push(o); }
    for (const n of NAMES) { const b = g.getObjectByName(n) as THREE.Bone | undefined; if (!b) throw new Error('Missing bone ' + n); const par = b.parent!.getWorldQuaternion(new THREE.Quaternion()); this.j[n] = { b, rest: b.quaternion.clone(), par, inv: par.clone().invert(), pos: b.getWorldPosition(new THREE.Vector3()) }; }
    const dir = (a: string, b: string) => this.j[b].pos.clone().sub(this.j[a].pos).normalize();
    for (const [i, s] of ['l', 'r'].entries()) { const q = Math.sign(this.j['upperarm_' + s].pos.x), aim = new THREE.Vector3(q * 0.15, -1, 0.02).normalize(), aim2 = new THREE.Vector3(q * 0.05, -1, 0.06).normalize(), hand = dir('hand_' + s, 'middle_01_' + s), across = dir('pinky_01_' + s, 'index_01_' + s), B = new THREE.Quaternion().setFromAxisAngle(aim, q * 0.3).multiply(new THREE.Quaternion().setFromUnitVectors(dir('upperarm_' + s, 'lowerarm_' + s), aim)), f = dir('lowerarm_' + s, 'hand_' + s).applyQuaternion(B), L = new THREE.Quaternion().setFromUnitVectors(f, aim2).multiply(B), roll = new THREE.Quaternion().setFromAxisAngle(aim2, q * 0.4); L.premultiply(roll); this.turn('hand_' + s, q1.setFromAxisAngle(hand, q * 0.3)); this.down[i] = [B, B.clone().invert(), L];
      const palm = new THREE.Vector3().crossVectors(hand, across); if (palm.x * -q + palm.y * -1 < 0) palm.negate(); for (const [k, n] of ['index', 'middle', 'ring', 'pinky'].entries()) for (let v = 1; v < 4; v++) { const d = v < 3 ? dir(`${n}_0${v}_${s}`, `${n}_0${v + 1}_${s}`) : dir(`${n}_02_${s}`, `${n}_03_${s}`); this.turn(`${n}_0${v}_${s}`, q1.setFromAxisAngle(new THREE.Vector3().crossVectors(d, palm).normalize(), 0.16 + k * 0.05 + v * 0.04)); } }
    this.lift.add(g); this.head = this.j.head.b; const stick = (bone: string, o: THREE.Object3D) => { o.updateMatrix(); const b = this.j[bone].b, mw = b.matrixWorld.clone(); o.matrix.premultiply(new THREE.Matrix4().compose(this.j[bone].pos, this.j[bone].par.clone().multiply(this.j[bone].rest), new THREE.Vector3().setFromMatrixScale(mw)).invert()); o.matrix.decompose(o.position, o.quaternion, o.scale); b.add(o); }, solid = (geo: THREE.BufferGeometry, mt: THREE.Material, p: THREE.Object3D) => { const o = new THREE.Mesh(geo, mt); this.own.push(geo); p.add(o); return o; };
    if (l.glasses) { const r = (e.max.y - e.min.y) / 2, ex = e.max.x - r, ey = (e.max.y + e.min.y) / 2, ez = e.max.z + 0.011, fr = mat('#22262a', 0.3, 0.3), G = new THREE.Group(), tube = (pts: number[][], w: number) => solid(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...(p as [number, number, number])))), 20, w, 6), fr, G), w = ex * 0.72; for (const q of [-1, 1]) { const o = solid(new THREE.TorusGeometry(w, 0.0013, 8, 36), fr, G); o.scale.set(1, 0.82, 1); o.position.set(q * ex, ey - 0.002, ez); o.rotation.y = q * 0.1; const z = solid(new THREE.CircleGeometry(w, 30), lens(), G); z.scale.copy(o.scale); z.position.copy(o.position); z.rotation.copy(o.rotation); tube([[q * (ex + w), ey + 0.004, ez - 0.003], [q * (ex + w + 0.011), ey + 0.005, ez - 0.02], [q * (ex + w + 0.018), ey + 0.004, ez - 0.075], [q * (ex + w + 0.016), ey - 0.012, ez - 0.108]], 0.0014); } tube([[-(ex - w), ey + 0.002, ez + 0.0005], [0, ey + 0.005, ez + 0.004], [ex - w, ey + 0.002, ez + 0.0005]], 0.0013); stick('head', G); }
    if (l.backpack) { const G = new THREE.Group(), sh = this.j.upperarm_l.pos.y, face = (x: number, y: number, s: number) => { let z = -9; for (const p of [tops, outfit]) for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i) - x) < 0.035 && Math.abs(p.getY(i) - y) < 0.035) z = Math.max(z, p.getZ(i) * s); return z < -8 ? 0 : z * s; }, back = face(0, sh - 0.2, -1), cloth = mat('#33505c', 0.92), dark = mat('#22363f', 0.92), pad = (w: number, h: number, d: number, r: number, y: number, z: number, mt: THREE.Material) => { const s = new THREE.Shape(), a = w / 2 - r, b = h / 2 - r; s.absarc(a, b, r, 0, Math.PI / 2); s.absarc(-a, b, r, Math.PI / 2, Math.PI); s.absarc(-a, -b, r, Math.PI, Math.PI * 1.5); s.absarc(a, -b, r, Math.PI * 1.5, Math.PI * 2); const e = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 4, curveSegments: 8 }); const o = solid(e, mt, G); o.position.set(0, y, z - d - 0.02); o.castShadow = true; }; pad(0.24, 0.36, 0.085, 0.07, sh - 0.19, back, cloth); pad(0.19, 0.15, 0.03, 0.035, sh - 0.27, back - 0.115, dark);
      for (const q of [-1, 1]) { const pts = [[0.085, -0.02, -1], [0.095, 0.045, -1], [0.1, 0.045, 1], [0.105, -0.06, 1], [0.12, -0.2, 1], [0.15, -0.3, 1]].map(([x, y, s]) => new THREE.Vector3(q * x, sh + y + (y > 0 ? 0.012 : 0), y > 0 ? s * 0.035 - 0.01 : face(q * x, sh + y, s) + s * 0.008)); solid(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 36, 0.012, 7), dark, G); } stick('spine_03', G); }
    this.update(0, 0);
  }
  /** Rotates a bone in body space, starting from how it was modelled. */
  private turn(n: string, r: THREE.Quaternion) { const j = this.j[n]; j.b.quaternion.copy(j.inv).multiply(r).multiply(j.par).multiply(j.rest); }
  private bend(n: string, x: number, y = 0, z = 0) { this.turn(n, q0.setFromAxisAngle(Y, y).multiply(q1.setFromAxisAngle(X, x)).multiply(q1.setFromAxisAngle(Z, z))); }
  dispose() { this.dead = true; this.skel?.dispose(); this.own.forEach(g => g.dispose()); this.root.removeFromParent(); }
  update(dt: number, speed: number) {
    this.t += dt; this.phase += dt * speed * 5.2; this.talking = Math.max(0, this.talking - dt); if (!this.skel) return;
    const w = Math.min(1, speed / 0.8), s = Math.sin(this.phase), t = this.t, talk = this.talking > 0, idle = 1 - w, a = q1;
    ['l', 'r'].forEach((n, i) => {
      const k = i ? s : -s, q = i ? -1 : 1, up = -k * 0.48 * w, lo = Math.max(0, i ? Math.cos(this.phase) : -Math.cos(this.phase)) * 0.8 * w + 0.03; const side = this.j['thigh_' + n].pos.x > 0 ? 1 : -1, near = 0.075; this.bend('thigh_' + n, up, 0, -side * near); this.bend('calf_' + n, lo); this.bend('foot_' + n, -(up + lo) * 0.6, 0, side * near);
      const [B, Bi, L] = this.down[i], g = talk ? Math.sin(t * 3.1 + i * 2) * 0.13 - (i ? 0.3 : 0.12) : 0, sw = this.carry ? -0.62 : k * 0.4 * w + g + 0.03 * idle, el = this.carry ? -0.95 : -0.16 - w * 0.3 + (talk ? -(i ? 0.95 : 0.45) - Math.sin(t * 2.3 + i) * 0.2 : 0), out = Math.sin(t * 1.1 + i) * 0.008 + (this.carry ? -0.06 : 0); 
      this.turn('upperarm_' + n, q0.setFromAxisAngle(X, sw).multiply(a.setFromAxisAngle(Z, q * out)).multiply(B)); this.turn('lowerarm_' + n, q0.copy(Bi).multiply(a.setFromAxisAngle(X, el)).multiply(L));
    });
    this.lift.position.y = -Math.abs(s) * 0.022 * w; this.bend('spine_02', 0.012 + Math.sin(t * 1.6) * 0.006 + 0.03 * w, -s * 0.05 * w, Math.sin(t * 0.37) * 0.012 * idle); this.bend('spine_03', Math.sin(t * 1.6) * 0.006, -s * 0.05 * w); this.bend('neck_01', 0, Math.sin(t * 0.43) * 0.06 * idle + s * 0.05 * w); this.bend('head', talk ? Math.sin(t * 4) * 0.03 : 0.01, Math.sin(t * 0.43) * 0.08 * idle + s * 0.04 * w, Math.sin(t * 0.31) * 0.02 * idle);
    this.smile += (Math.max(-0.4, Math.min(0.9, this.mood * 1.6 - 0.75)) - this.smile) * (dt ? Math.min(1, dt * 3) : 1); const b = (t % 3.7) / 0.16, blink = b < 1 ? Math.sin(b * Math.PI) : 0, v: Record<string, number> = { smile: Math.max(0, this.smile), frown: Math.max(0, -this.smile * 2), blink, open: talk ? 0.08 + Math.abs(Math.sin(t * 9) * Math.sin(t * 3.7)) * 0.5 : 0, raise: talk ? Math.max(0, Math.sin(t * 1.9)) * 0.4 : 0 };
    if (this.teeth) this.teeth.visible = v.open > 0.02 || v.smile > 0.35; for (const f of this.faces) if (f.visible) for (const [k, i] of Object.entries(f.morphTargetDictionary!)) if (k in v) f.morphTargetInfluences![i] = v[k];
  }
}
let LENS: THREE.MeshStandardMaterial | null = null; const lens = () => (LENS ??= new THREE.MeshStandardMaterial({ color: '#dfeaee', transparent: true, opacity: 0.13, roughness: 0.03, envMapIntensity: 2 }));
