/** A small delivery robot that brings ordered parts to the reception. */
import * as THREE from 'three';
import { note } from '../core/audio';
import { boxGeo, Kit, M, mat } from './kit';
import * as P from './props';
export class Courier {
  root = new THREE.Group(); private body = new THREE.Group(); private lid = new THREE.Group(); private box: THREE.Object3D; private wheels: THREE.Object3D[] = []; private path: THREE.Vector3[] = []; private mode: 'off' | 'in' | 'open' | 'out' = 'off'; private t = 0; private back: THREE.Vector3[] = []; private lamp: THREE.Mesh;
  constructor() {
    const o = mat('#e0652a', 0.4, 0.05), w = mat('#efeae0', 0.45), k = new Kit(); k.box(o, 0.4, 0.2, 0.56, 0, 0.25, 0, 0, 0.06); k.box(w, 0.41, 0.05, 0.57, 0, 0.35, 0, 0, 0.02); k.box(M.black(), 0.3, 0.09, 0.02, 0, 0.27, 0.283, 0, 0.02); for (const x of [-0.075, 0.075]) k.cyl(mat('#bff3ff', 0.3, 0, '#8fe6ff'), 0.022, 0.022, 0.012, x, 0.275, 0.292, Math.PI / 2, 0, 20); k.box(M.dark(), 0.34, 0.06, 0.5, 0, 0.14, 0, 0, 0.02); k.cyl(M.steel(), 0.004, 0.004, 0.62, -0.17, 0.68, -0.24); k.face(mat('#f2b632', 0.8), 0.15, 0.1, -0.095, 0.93, -0.24, 0); k.face(mat('#f2b632', 0.8), 0.15, 0.1, -0.095, 0.93, -0.241, 0, Math.PI); for (const s of [-1, 1]) k.box(mat('#c02418', 0.4, 0, '#a01a10'), 0.05, 0.025, 0.012, s * 0.13, 0.27, -0.283); this.body.add(k.build());
    const l = new Kit(); l.box(w, 0.4, 0.06, 0.54, 0, 0.03, 0.27, 0, 0.028); l.box(o, 0.16, 0.012, 0.1, 0, 0.062, 0.27, 0, 0.004); this.lid.add(l.build()); this.lid.position.set(0, 0.375, -0.27); this.body.add(this.lid); for (const s of [-1, 1]) for (const z of [-0.19, 0, 0.19]) { const q = new Kit(); q.cyl(M.rubber(), 0.075, 0.075, 0.055, 0, 0, 0, 0, Math.PI / 2, 22); q.cyl(w, 0.036, 0.036, 0.06, 0, 0, 0, 0, Math.PI / 2, 6); const g = q.build(); g.position.set(s * 0.215, 0.075, z); this.wheels.push(g); this.root.add(g); }
    const c = new Kit(); P.crate(c, 0, 0, 0, 0.72); this.box = c.build(); this.lamp = new THREE.Mesh(boxGeo(0.02, 0.02, 0.02), new THREE.MeshBasicMaterial({ color: '#ffb52e' })); this.lamp.position.set(-0.17, 1.0, -0.24); this.body.add(this.lamp); this.root.add(this.body, this.box); this.root.visible = false;
  }
  get busy() { return this.mode !== 'off'; } get at() { return this.root.position; }
  /** Drives in along the points, unloads and goes back the same way. */
  go(path: THREE.Vector3[]) { if (this.busy || path.length < 2) return; this.root.position.copy(path[0]); this.path = path.slice(1); this.back = [...path].reverse().slice(1); this.mode = 'in'; this.t = 0; this.root.visible = true; this.box.visible = false; this.lid.rotation.x = 0; }
  update(dt: number, player: THREE.Vector3) {
    if (this.mode === 'off') return; this.t += dt; this.lamp.visible = Math.sin(this.t * 9) > -0.2;
    if (this.mode === 'open') { const k = this.t; this.lid.rotation.x = -1.9 * THREE.MathUtils.smoothstep(k, 0.2, 0.9) * (1 - THREE.MathUtils.smoothstep(k, 3.4, 4.1)); const u = THREE.MathUtils.smoothstep(k, 0.9, 1.7), v = THREE.MathUtils.smoothstep(k, 1.7, 2.6); this.box.visible = k > 0.5 && k < 3.4; this.box.position.set(v * 0.46, 0.2 + u * 0.34 - v * v * 0.54, 0); this.box.scale.setScalar(k > 2.9 ? Math.max(0.01, 1 - (k - 2.9) * 2.4) : 1); if (k > 4.2) { this.mode = 'out'; this.path = this.back; this.chirp(880, 660); } return; }
    const to = this.path[0]; if (!to) { if (this.mode === 'in') { this.mode = 'open'; this.t = 0; this.chirp(660, 990); } else { this.mode = 'off'; this.root.visible = false; } return; }
    const p = this.root.position, d = to.clone().sub(p).setY(0), L = d.length(), blocked = this.mode === 'in' && player.distanceTo(p) < 0.75 && player.clone().sub(p).dot(d) > 0, turn = Math.atan2(d.x, d.z), da = Math.atan2(Math.sin(turn - this.root.rotation.y), Math.cos(turn - this.root.rotation.y)); this.root.rotation.y += da * Math.min(1, dt * 5); if (blocked) return; const v = 1.15 * dt * Math.max(0.12, 1 - Math.abs(da) * 0.9); if (L <= Math.max(0.04, v)) { this.path.shift(); return; } p.addScaledVector(d.normalize(), v); this.wheels.forEach(w => (w.rotation.x += v / 0.075)); this.body.position.y = Math.sin(this.t * 21) * 0.0025; this.body.rotation.x = Math.sin(this.t * 6) * 0.008;
  }
  private chirp(a: number, b: number) { note(a, 0.09, 0.05, 'sine'); setTimeout(() => note(b, 0.13, 0.05, 'sine'), 110); }
}
