/** Small pictures of machines for the catalogue, drawn from the real models one at a time. */
import * as THREE from 'three';
import { lit } from '../pcb/board3d';
import { disposeTree } from './kit';
import { machine3d } from './machines3d';
import { machine } from '../sim/fabdata';
const done = new Map<string, string>(), wait: [string, (u: string) => void][] = []; let r: THREE.WebGLRenderer | null = null, sc: THREE.Scene, cam: THREE.PerspectiveCamera, on = false;
function next() { const q = wait.shift(); if (!q) { on = false; r?.dispose(); r?.forceContextLoss(); r = null; return; } const [id, cb] = q; if (!done.has(id)) { if (!r) { r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(480, 360, false); r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true; sc = new THREE.Scene(); sc.background = new THREE.Color('#d9dcd8'); lit(sc, r); cam = new THREE.PerspectiveCamera(26, 4 / 3, 1, 4000); const f = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.ShadowMaterial({ opacity: 0.22 })); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; sc.add(f); } const m = machine3d(id), [w, d, h] = machine(id)!.size, g = m.group, S = 70; g.scale.setScalar(S); g.rotation.y = 0.45; sc.add(g); const R = Math.hypot(w, d, h) * S * 1.95; cam.position.set(R * 0.12, R * 0.42 + h * S * 0.4, R * 0.95); cam.lookAt(0, h * S * 0.52, 0); r.render(sc, cam); done.set(id, r.domElement.toDataURL('image/jpeg', 0.9)); sc.remove(g); disposeTree(g); } cb(done.get(id)!); setTimeout(next, 12); }
export const machineThumb = (id: string) => new Promise<string>(ok => { const h = done.get(id); if (h) { ok(h); return; } wait.push([id, ok]); if (!on) { on = true; setTimeout(next, 30); } });
