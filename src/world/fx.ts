/** Pooled particles for both the bench and the room: sparks, dust, smoke, glints, chips and confetti. One draw call per blend mode. */
import * as THREE from 'three';
import { S } from '../core/store';
const N = 420, VS = `attribute vec4 tint; attribute float size; varying vec4 c; uniform float px; void main(){ c = tint; vec4 m = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = clamp(size * px * projectionMatrix[1][1] / max(0.001, -m.z), 0.0, 420.0); }`;
const FS = `varying vec4 c; uniform float hard; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = mix(pow(max(0.0, 1.0 - d), 1.7), step(d, 0.86), hard); if (a * c.a < 0.004) discard; gl_FragColor = vec4(c.rgb, a * c.a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; s0: number; s1: number; r: number; g: number; b: number; a: number; grav: number; drag: number; floor: number }
class Pool {
  pts: THREE.Points; list: P[] = []; private pos = new Float32Array(N * 3); private tint = new Float32Array(N * 4); private size = new Float32Array(N); mat: THREE.ShaderMaterial;
  constructor(add: boolean, hard: number) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('tint', new THREE.BufferAttribute(this.tint, 4)); g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    this.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { px: { value: 400 }, hard: { value: hard } } }); this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.visible = false; this.pts.renderOrder = 5;
  }
  step(dt: number, px: number) {
    let n = 0; const L = this.list; for (let i = L.length - 1; i >= 0; i--) { const p = L[i]; p.t += dt; if (p.t >= p.life) { L[i] = L[L.length - 1]; L.pop(); continue; } const d = Math.exp(-p.drag * dt); p.vx *= d; p.vz *= d; p.vy = p.vy * d - p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < p.floor && p.grav > 0) { p.y = p.floor; p.vy *= -0.32; p.vx *= 0.6; p.vz *= 0.6; } }
    for (const p of L) { const k = p.t / p.life; this.pos.set([p.x, p.y, p.z], n * 3); this.tint.set([p.r, p.g, p.b, p.a * (1 - k) * Math.min(1, k * 12 + 0.15)], n * 4); this.size[n] = p.s0 + (p.s1 - p.s0) * k; n++; }
    const g = this.pts.geometry; this.pts.visible = n > 0; g.setDrawRange(0, n); this.mat.uniforms.px.value = px; for (const a of ['position', 'tint', 'size']) g.attributes[a].needsUpdate = true;
  }
}
export type Burst = 'spark' | 'dust' | 'smoke' | 'glint' | 'chips' | 'confetti' | 'steam' | 'air' | 'crumb' | 'magic';
const PAPER = ['#f2b632', '#5fb37a', '#7db3dc', '#e8705d', '#f0ede2'];
export class Fx {
  group = new THREE.Group(); private glow = new Pool(true, 0); private soft = new Pool(false, 0); private hard = new Pool(false, 1); private c = new THREE.Color();
  constructor() { this.group.add(this.glow.pts, this.soft.pts, this.hard.pts); }
  /** `u` is the size of one centimetre in scene units. */
  burst(kind: Burst, at: THREE.Vector3, u = 1, n?: number, color?: string, floor = -1e9) {
    if (!S().settings.effects && kind !== 'smoke') return; const K = { spark: [this.glow, 16], dust: [this.soft, 9], smoke: [this.soft, 1], glint: [this.glow, 7], chips: [this.hard, 9], confetti: [this.hard, 90], steam: [this.soft, 3], air: [this.glow, 1], crumb: [this.hard, 5], magic: [this.glow, 14] }[kind] as [Pool, number], m = Math.ceil((n ?? K[1]) * (S().settings.reduceMotion ? 0.35 : 1)), R = Math.random;
    for (let i = 0; i < m && K[0].list.length < N; i++) {
      const a = R() * 6.283, p: P = { x: at.x, y: at.y, z: at.z, vx: 0, vy: 0, vz: 0, t: 0, life: 1, s0: 1, s1: 1, r: 1, g: 1, b: 1, a: 1, grav: 0, drag: 1, floor }; let col = color ?? '#ffffff', v = 0, up = 0;
      switch (kind) {
        case 'spark': v = 9 + R() * 22; up = 8 + R() * 20; p.life = 0.25 + R() * 0.45; p.s0 = 0.32; p.s1 = 0.05; p.grav = 60; p.drag = 1.5; col = color ?? (R() > 0.4 ? '#ffb648' : '#fff0c0'); break;
        case 'dust': v = 2 + R() * 5; up = 1 + R() * 3; p.life = 0.6 + R() * 0.7; p.s0 = 0.7; p.s1 = 3.4; p.a = 0.16; p.drag = 3; col = color ?? '#cfc8b8'; break;
        case 'smoke': v = R() * 0.5; up = 2.6 + R() * 1.6; p.life = 1.5 + R() * 0.9; p.s0 = 0.4; p.s1 = 4.2; p.a = 0.26; p.drag = 0.35; col = color ?? '#dfe6e8'; break;
        case 'glint': v = 1.5 + R() * 3; up = 1 + R() * 3; p.life = 0.35 + R() * 0.35; p.s0 = 0.55; p.s1 = 0.1; p.drag = 3; col = color ?? '#fff3c8'; break;
        case 'chips': v = 5 + R() * 11; up = 8 + R() * 14; p.life = 0.7 + R() * 0.6; p.s0 = p.s1 = 0.1 + R() * 0.16; p.grav = 70; col = color ?? '#2a2f33'; break;
        case 'crumb': v = 2 + R() * 6; up = 2 + R() * 5; p.life = 0.5 + R() * 0.5; p.s0 = p.s1 = 0.07 + R() * 0.12; p.grav = 45; col = color ?? '#9a9a70'; break;
        case 'confetti': v = 20 + R() * 70; up = 90 + R() * 110; p.life = 1.8 + R() * 1.4; p.s0 = p.s1 = 1.1 + R() * 1.3; p.grav = 130; p.drag = 1.5; col = PAPER[Math.floor(R() * 5)]; break;
        case 'steam': v = R() * 1.2; up = 4 + R() * 2; p.life = 0.8 + R() * 0.5; p.s0 = 0.5; p.s1 = 3; p.a = 0.14; p.drag = 0.8; break;
        case 'air': v = 3 + R() * 7; up = 0.5; p.life = 0.3; p.s0 = 0.5; p.s1 = 2.2; p.a = 0.1; col = '#ff8a4a'; break;
        case 'magic': v = 4 + R() * 3; up = 3 + R() * 7; p.life = 0.6 + R() * 0.5; p.s0 = 0.5; p.s1 = 0.08; p.drag = 2.5; col = color ?? '#7fe0a0'; break;
      }
      this.c.set(col); p.r = this.c.r; p.g = this.c.g; p.b = this.c.b; p.vx = Math.cos(a) * v * u; p.vz = Math.sin(a) * v * u; p.vy = up * u; p.s0 *= u; p.s1 *= u; p.grav *= u; K[0].list.push(p);
    }
  }
  update(dt: number, viewH: number) { const px = viewH * 0.5; this.glow.step(dt, px); this.soft.step(dt, px); this.hard.step(dt, px); }
}
