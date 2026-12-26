/** The other people in a room: their bodies, name tags and what they carry. */
import * as THREE from 'three';
import type { Player, Presence } from '../net/room';
import { Human } from './human';
import * as P from './props';
/** A name on a small coloured plate that always faces the camera. */
export function nameTag(name: string, color: string, size = 0.17) {
  const c = document.createElement('canvas'), x = c.getContext('2d')!, f = '600 52px "IBM Plex Sans", sans-serif'; x.font = f; const w = Math.ceil(x.measureText(name).width) + 86; c.width = w; c.height = 84; x.font = f; x.fillStyle = 'rgba(18,16,14,.86)'; x.beginPath(); x.roundRect(0, 0, w, 84, 20); x.fill(); x.fillStyle = color; x.beginPath(); x.arc(38, 42, 13, 0, 7); x.fill(); x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(name, 64, 45);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, toneMapped: false })); s.scale.set(size * w / 84, size, 1); s.renderOrder = 60; s.raycast = () => undefined; return s;
}
interface Body { h: Human; tag: THREE.Sprite; key: string; prop: THREE.Group | null; propKey: string; at: THREE.Vector3; v: number }
export class Friends {
  group = new THREE.Group(); private all = new Map<string, Body>();
  update(dt: number, list: Player[], self: string, where: Map<string, Presence>) {
    for (const [id, b] of this.all) if (!list.some(p => p.id === id)) this.drop(id, b);
    for (const p of list) {
      if (p.id === self) continue; const w = where.get(p.id); let b = this.all.get(p.id); const key = JSON.stringify([p.name, p.color, p.look]); if (b && b.key !== key) { this.drop(p.id, b); b = undefined; } if (!w) { if (b) b.h.root.visible = b.tag.visible = false; continue; }
      if (!b) { b = { h: new Human(p.look, true), tag: nameTag(p.name, p.color), key, prop: null, propKey: '', at: new THREE.Vector3(w.x, 0, w.z), v: 0 }; b.h.root.position.copy(b.at); b.h.root.rotation.y = w.r; this.group.add(b.h.root, b.tag); this.all.set(p.id, b); }
      const r = b.h.root, to = new THREE.Vector3(w.x, 0, w.z), far = r.position.distanceTo(to), k = 1 - Math.exp(-dt * 11); if (far > 3) r.position.copy(to); else r.position.lerp(to, k); b.v += ((far > 0.02 ? Math.max(w.v, 0.8) : 0) - b.v) * k; let a = w.r - r.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a)); r.rotation.y += a * k; r.visible = b.tag.visible = true;
      if ((w.c ?? '') !== b.propKey) { b.propKey = w.c ?? ''; if (b.prop) this.group.remove(b.prop); b.prop = null; try { b.prop = w.c ? P.deviceProp(w.c) : null; } catch { /* a device this version does not know */ } if (b.prop) this.group.add(b.prop); }
      b.h.carry = !!b.prop || !!w.w; b.h.update(dt, b.v); if (b.prop) { b.prop.position.set(r.position.x + Math.sin(r.rotation.y) * 0.42, 1.08, r.position.z + Math.cos(r.rotation.y) * 0.42); b.prop.rotation.y = r.rotation.y; } b.tag.position.set(r.position.x, 2.02 * p.look.height, r.position.z);
    }
  }
  get moving() { return [...this.all.values()].some(b => b.v > 0.05); }
  private drop(id: string, b: Body) { this.group.remove(b.h.root, b.tag); if (b.prop) this.group.remove(b.prop); b.h.dispose(); b.tag.material.map?.dispose(); b.tag.material.dispose(); this.all.delete(id); }
}
