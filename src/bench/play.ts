/** The finished device on the bench, switched on: its screen shows a live program, and the controller answers to every key. */
import * as THREE from 'three';
import { DEVICES } from '../sim/devices';
import { disposeTree, Kit, M, mat } from '../world/kit';
import { model, node, padGlyphs } from '../world/models3d';
import { deviceProp } from '../world/props';
import type { Input, Show } from '../play/progs';
const S1 = 100;
/** Canvas size that suits the screen the program will appear on. */
export function screenSize(def: string, show: Show): [number, number] {
  const own = (): [number, number] => { const f = feat(def); if (f) return [f[3], f[4]]; return def === 'phone' ? [6.6, 14.5] : def === 'laptop' ? [16, 10] : [16, 9]; }, [a, b] = show === 'own' ? own() : show === 'phone' ? [6.6, 14.5] : [16, 9], k = Math.min(960 / a, 640 / b); return [Math.round(a * k), Math.round(b * k)];
}
const feat = (def: string) => { const l = DEVICES[def]?.look; return l ? (l.up ? l.lid : l.front).find(f => f[0] === 'screen') : undefined; };
/** Where the buttons are on the controller, seen from above: letters match the tester. */
const BTN: Record<string, [number, number, number]> = { y: [6.05, -2.67, 0.62], b: [6.97, -1.75, 0.62], a: [6.05, -0.83, 0.62], x: [5.13, -1.75, 0.62] };
export class PlayStage {
  root = new THREE.Group(); private tex: THREE.CanvasTexture; private face: THREE.Mesh | null = null; private ray = new THREE.Raycaster(); private sticks: THREE.Object3D[] = []; private rings = new Map<string, THREE.Mesh>(); private pad: THREE.Object3D | null = null; private t = 0; private glow = new THREE.PointLight('#bfe0ff', 0, 60, 1.8);
  tgt = new THREE.Vector3(); rad = 40; pol = 0.4; az = 0;
  constructor(def: string, show: Show, readonly canvas: HTMLCanvasElement) {
    this.tex = new THREE.CanvasTexture(canvas); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8; this.tex.generateMipmaps = false; this.tex.minFilter = THREE.LinearFilter; this.root.add(this.glow);
    if (show === 'pad') { this.controller(); return; }
    const own = show === 'own' ? def : show === 'tv' ? 'tv' : show, main = this.device(own, 0, 0, true); if (own !== def) { const l = DEVICES[def].look, side = own === 'phone' ? -1 : 1, d = this.device(def, 0, 0, false), b = new THREE.Box3().setFromObject(d), m = new THREE.Box3().setFromObject(main), w = b.max.x - b.min.x; if (own === 'phone') { d.position.x = m.min.x - w / 2 - 3 - (b.max.x + b.min.x) / 2; } else { const deep = b.max.z - b.min.z; d.position.set(0, 0, m.max.z + deep / 2 + 3); if (l?.w && l.w > 25 || def === 'desktop' || def === 'console') d.position.set(side * (m.max.x + w / 2 + 4), 0, 0); } this.wire(d, main); }
    this.root.updateMatrixWorld(true); const f = this.face!, p = f.getWorldPosition(new THREE.Vector3()), n = new THREE.Vector3(0, 0, 1).applyQuaternion(f.getWorldQuaternion(new THREE.Quaternion())), g = (f.geometry as THREE.PlaneGeometry); g.computeBoundingBox(); const s = g.boundingBox!.getSize(new THREE.Vector3()).multiplyScalar(f.getWorldScale(new THREE.Vector3()).x), up = n.y > 0.8, all = new THREE.Box3().setFromObject(main).getSize(new THREE.Vector3()), small = s.x < all.x * 0.7, W = Math.max(s.x * 1.12, up || small ? all.x * 1.04 : 0), H = Math.max(s.y * 1.36, up ? all.z * 1.1 : small ? all.y * 1.25 : 0); if (small && !up) p.x = (new THREE.Box3().setFromObject(main).getCenter(new THREE.Vector3())).x; this.pol = up ? 0.16 : 1.36; this.tgt.copy(p); if (!up) this.tgt.y -= s.y * 0.05; this.rad = Math.max(W / 1.12, H) / (up ? 0.66 : 0.72); this.glow.position.copy(p).addScaledVector(n, 14); this.glow.intensity = 90;
  }
  private device(id: string, x: number, z: number, lit: boolean): THREE.Group {
    const g = new THREE.Group(), p = deviceProp(id); p.scale.setScalar(S1); g.add(p); g.position.set(x, 0, z); this.root.add(g); if (!lit) return g; const m = new THREE.MeshBasicMaterial({ map: this.tex, color: '#e6e6e6' }), f = feat(id);
    if (f && p.userData.face) { const q = new THREE.Mesh(f[6] === 'watch' ? new THREE.CircleGeometry(f[3] / 2, 60) : new THREE.PlaneGeometry(f[3], f[4]), m); q.rotation.x = -Math.PI / 2; q.position.set(f[1], DEVICES[id].look!.h + 0.17, f[2]); (p.userData.face as THREE.Object3D).add(q); this.face = q; return g; }
    const [w, h, at, rot] = ({ phone: [6.6, 14.5, [0, 1.24, 0], true], monitor: [52.8, 29.7, [0, 27.85, 1.35], false], laptop: [30.4, 19, [0, 0.45, 12.05], true] } as Record<string, [number, number, [number, number, number], boolean]>)[id] ?? [30, 20, [0, 20, 0], false], q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); this.face = q;
    if (id === 'laptop') { q.rotation.set(-Math.PI / 2, 0, 0); const base = p.userData, wait = () => { const c = base.model as THREE.Object3D | undefined, lid = c && node(c, 'lid'); if (!lid) return false; lid.rotation.x = -1.9; lid.add(q); q.rotation.set(Math.PI / 2, 0, 0); q.position.set(at[0], -0.06, at[2]); return true; }; if (!wait()) { const v = new THREE.Group(); v.position.set(0, 12, -11); g.add(v); v.add(q); q.rotation.set(0, 0, 0); q.position.set(0, 2, 0); this.late = wait; } return g; }
    q.position.set(...at); if (rot) q.rotation.x = -Math.PI / 2; g.add(q); return g;
  }
  private late: (() => boolean) | null = null;
  private wire(a: THREE.Object3D, b: THREE.Object3D) { const p = new THREE.Box3().setFromObject(a), q = new THREE.Box3().setFromObject(b), A = p.getCenter(new THREE.Vector3()), B = q.getCenter(new THREE.Vector3()), k = new Kit(), z = Math.min(p.min.z, q.min.z) - 1; k.tube(M.black(), [[A.x, 0.6, p.min.z + 0.4], [A.x, 0.3, z - 2], [(A.x + B.x) / 2 + 3, 0.3, z - 4], [B.x + 2, 0.3, z - 1], [B.x + 2, 0.8, q.min.z + 0.6]], 0.26, 60); this.root.add(k.build()); }
  private controller() {
    const m = model('controller', 1, undefined, c => { c.rotation.z = Math.PI; const g = padGlyphs(); g.position.y = -0.09; g.scale.x = -1; c.add(g); this.sticks = ['stickL', 'stickR'].map(n => node(c, n)).filter((o): o is THREE.Object3D => !!o); }); m.position.y = 3.4; this.pad = m; this.root.add(m); for (const [id, [x, z, r]] of Object.entries(BTN)) this.ring(id, x, -z, r); for (const [id, x, z] of [['du', -6.05, -2.55], ['dd', -6.05, -0.95], ['dl', -6.85, -1.75], ['dr', -5.25, -1.75]] as const) this.ring(id, x, -z, 0.42); for (const [id, x] of [['lb', -5.9], ['rb', 5.9]] as const) this.ring(id, x, 4.6, 0.9);
    const k = new Kit(); k.tube(mat('#17191c', 0.7), [[0, 2.4, -4.2], [0, 1.6, -8], [1.4, 0.4, -14], [-3, 0.4, -24], [2, 0.4, -40]], 0.24, 60); k.box(M.black(), 0.9, 0.5, 1.7, 0, 2.5, -4.9, 0, 0.12); this.root.add(k.build()); this.tgt.set(0, 3, 0.6); this.pol = 0.1; this.rad = 23;
  }
  private ring(id: string, x: number, z: number, r: number) { const m = new THREE.Mesh(new THREE.RingGeometry(r * 0.94, r * 1.22, 40), new THREE.MeshBasicMaterial({ color: '#ffb52e', transparent: true, opacity: 0, depthTest: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.position.set(x, 4.8, -z); m.renderOrder = 8; this.root.add(m); this.rings.set(id, m); }
  /** Position on the screen from 0 to 1, or null beside it. */
  hit(mouse: THREE.Vector2, camera: THREE.Camera): { x: number; y: number } | null { if (!this.face) return null; this.ray.setFromCamera(mouse, camera); const h = this.ray.intersectObject(this.face)[0]; return h?.uv ? { x: h.uv.x, y: 1 - h.uv.y } : null; }
  update(dt: number, pad: PadState | null) {
    this.t += dt; this.tex.needsUpdate = true; if (this.late?.()) this.late = null; if (!pad || !this.pad) return; const e = 1 - Math.exp(-dt * 18); this.sticks.forEach((s, i) => { const [x, y] = i ? pad.r : pad.l; s.rotation.x += (-y * 0.34 - s.rotation.x) * e; s.rotation.z += (-x * 0.34 - s.rotation.z) * e; }); for (const [id, m] of this.rings) { const o = m.material as THREE.MeshBasicMaterial; o.opacity += ((pad.on.has(id) ? 0.95 : 0) - o.opacity) * e; }
    const v = pad.shake > 0 ? pad.shake : 0; this.pad.position.x = Math.sin(this.t * 90) * 0.07 * v; this.pad.rotation.y = Math.sin(this.t * 77) * 0.012 * v;
  }
  dispose() { this.root.removeFromParent(); this.tex.dispose(); this.face?.geometry.dispose(); disposeTree(this.root); }
}
export interface PadState { l: [number, number]; r: [number, number]; on: Set<string>; shake: number }
export type { Input };
