/** Moves the tools on the bench. They fly from their stands to the work by themselves, with a little weight behind every motion. */
import * as THREE from 'three';
import { sfx } from '../core/audio';
import type { ToolId } from '../sim/types';
import type { Rack } from './rack';
const V = THREE.Vector3, Qt = THREE.Quaternion, E = THREE.Euler, UP = new V(0, 1, 0), clamp = THREE.MathUtils.clamp;
/** Slow start, quick middle, soft landing. */
const glide = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** Something being done to one spot: turning a screw, levering a clip, pressing a chip down. */
export interface Job { /** Live position of the thing being worked on. */ at: () => THREE.Vector3; upright?: boolean; /** Turns per second around the shaft, in radians. */ spin?: number; pry?: number; /** How far the job is, 0 to 1. */ k?: () => number }
interface Body { p: THREE.Vector3; q: THREE.Quaternion; v: THREE.Vector3; fly: { t: number; dur: number; p: THREE.Vector3; q: THREE.Quaternion } | null; out: boolean; spin: number }
export interface RigView { rack: Rack; want: ToolId; target: THREE.Vector3 | null; exact: boolean; cam: THREE.PerspectiveCamera; az: number; view: THREE.Vector3; rad: number; feed: boolean; press: boolean; still: boolean }
export class ToolRig {
  group = new THREE.Group(); cur: ToolId = 'hand'; private b = new Map<ToolId, Body>(); private job: Job | null = null; private once: (Job & { t: number; dur: number; done?: () => void }) | null = null; private shake = 0; private life = 0; private wire = new THREE.Group(); private feed = 0; private squash = 0; private side = 1;
  constructor() { const m = new THREE.MeshStandardMaterial({ color: '#d3d9dc', metalness: 0.9, roughness: 0.24 }), c = new THREE.CatmullRomCurve3([new V(0, 0, 0), new V(0, 5, 0), new V(-0.5, 9, 0.2), new V(-3, 13, 0), new V(-9, 15, -4), new V(-20, 13, -12)]); const w = new THREE.Mesh(new THREE.TubeGeometry(c, 60, 0.075, 10), m); w.castShadow = true; this.wire.add(w); this.wire.visible = false; this.group.add(this.wire); }
  /** Keeps the tool on a job for as long as the player holds the button. */
  work(j: Job | null) { this.job = j; }
  /** A short motion that finishes by itself. */
  play(j: Job & { dur: number; done?: () => void }) { this.once?.done?.(); this.once = { ...j, t: 0 }; }
  refuse() { this.shake = 0.35; }
  /** A small press into the surface, for probes and tweezers. */
  tap() { this.squash = 1; }
  get driving() { return !!this.job?.spin; }
  /** True once the chosen tool has reached the work. */
  get there() { const b = this.b.get(this.cur); return !b || !b.fly; }
  reset(want: ToolId, rack: Rack) { this.job = this.once = null; this.cur = want; this.b.clear(); for (const [id, i] of rack.items) { i.o.position.copy(i.p); i.o.quaternion.copy(i.q); i.o.scale.setScalar(rack.K); this.b.set(id, { p: i.p.clone(), q: i.q.clone(), v: new V(), fly: null, out: false, spin: 0 }); } }
  private lean(az: number, up: boolean) { return new Qt().setFromEuler(new E(0, az, 0)).multiply(new Qt().setFromEuler(up ? new E(-0.03, 0, -0.04) : new E(-0.1, 0, -0.62 * this.side))); }
  update(dt: number, x: RigView) {
    const { rack } = x, K = rack.K; this.life += dt; if (x.want !== this.cur) this.cur = x.want;
    for (const [id, i] of rack.items) {
      const b = this.b.get(id); if (!b) continue; const on = id === this.cur;
      if (on !== b.out) { b.out = on; b.fly = { t: 0, dur: x.still ? 0.12 : on ? 0.36 : 0.42, p: b.p.clone(), q: b.q.clone() }; sfx(on ? 'grab' : 'whoosh'); }
      if (!on) { if (b.fly) { b.fly.t += dt / b.fly.dur; const k = glide(Math.min(1, b.fly.t)); b.p.lerpVectors(b.fly.p, i.p, k); b.p.y += Math.sin(k * Math.PI) * 6 * K; b.q.copy(b.fly.q).slerp(i.q, k); if (b.fly.t >= 1) { b.fly = null; b.spin = 0; sfx('putdown'); } i.o.position.copy(b.p); i.o.quaternion.copy(b.q); } continue; }
      this.active(dt, x, b, id, K); i.o.position.copy(b.p); i.o.quaternion.copy(b.q).multiply(new Qt().setFromAxisAngle(UP, b.spin));
    }
    this.feed += ((x.feed ? 1 : 0) - this.feed) * Math.min(1, dt * 10); const b = this.b.get(this.cur); this.wire.visible = this.feed > 0.03 && !!b; if (this.wire.visible) { const away = new V(-9, 4, -2).multiplyScalar((1 - this.feed) * K).applyAxisAngle(UP, x.az); this.wire.position.copy(b!.p).add(new V(-0.1 * K, 0.06 * K, 0).applyAxisAngle(UP, x.az)).add(away); this.wire.position.y += Math.sin(this.life * 9) * 0.03 * K; this.wire.quaternion.setFromEuler(new E(0, x.az, 0)).multiply(new Qt().setFromEuler(new E(0.15, 0, 1.02))); this.wire.scale.setScalar(K); }
  }
  private active(dt: number, x: RigView, b: Body, id: ToolId, K: number) {
    const o = this.once, j = o ?? this.job; let up = id === 'driver', want: THREE.Vector3; const tilt = new Qt();
    if (o) { o.t += dt; if (o.t >= o.dur) { this.once = null; o.done?.(); } }
    if (j) {
      want = j.at().clone(); up = !!j.upright; if (j.spin && !b.fly) b.spin += dt * j.spin;
      if (j.pry) { const k = j.k?.() ?? 0.5, s = Math.sin(this.life * 13); tilt.setFromAxisAngle(new V(0, 0, 1), (0.16 + k * 0.42 + s * 0.05) * -this.side); want.y += j.pry * k; }
    } else if (x.target) { want = x.target.clone(); if (!x.exact) want.y += (x.press ? 0.12 : 0.9) * K; } else want = x.view.clone().add(new V(0.27 * x.rad, 0.05 * x.rad, 0.1 * x.rad).applyAxisAngle(UP, x.az));
    let q = this.lean(x.az, up).multiply(tilt);
    if (id === 'microscope') { const n = new V().subVectors(x.cam.position, want).normalize(); q = new Qt().copy(x.cam.quaternion).multiply(new Qt().setFromEuler(new E(0, 0, -2.2))); want = want.clone().addScaledVector(n, Math.min(2.2 * K, x.rad * 0.12)).sub(new V(0, 3.4 * K, 0).applyQuaternion(q)); }
    if (!x.still && !x.exact && !j) { want.y += Math.sin(this.life * 1.7) * 0.07 * K; q.multiply(new Qt().setFromEuler(new E(Math.sin(this.life * 1.3) * 0.014, 0, Math.sin(this.life * 1.9) * 0.014))); }
    if (this.squash > 0) { this.squash = Math.max(0, this.squash - dt * 5); want.y += Math.sin(this.squash * Math.PI) * 0.9 * K; }
    if (this.shake > 0) { this.shake -= dt; want.x += Math.sin(this.shake * 60) * 0.35 * K; }
    if (b.fly) { b.fly.t += dt / b.fly.dur; const k = glide(Math.min(1, b.fly.t)); b.p.lerpVectors(b.fly.p, want, k); b.p.y += Math.sin(k * Math.PI) * 5 * K; b.q.copy(b.fly.q).slerp(q, k); if (b.fly.t >= 1) { b.fly = null; b.v.set(0, 0, 0); } return; }
    const was = b.p.clone(); b.p.lerp(want, x.exact && !j ? 1 - Math.exp(-dt * 46) : 1 - Math.exp(-dt * (j ? 26 : 17)));
    /* The free end trails behind the tip, like something with weight. */
    if (dt > 0) b.v.lerp(b.p.clone().sub(was).divideScalar(dt), Math.min(1, dt * 9)); if (!x.still && id !== 'microscope') { const s = 0.011 / K, lag = new Qt().setFromEuler(new E(clamp(-b.v.z * s, -0.3, 0.3), 0, clamp(b.v.x * s, -0.3, 0.3))); q.premultiply(lag); }
    b.q.slerp(q, 1 - Math.exp(-dt * 13));
  }
}
