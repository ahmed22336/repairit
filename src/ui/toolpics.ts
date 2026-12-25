/** Small pictures of the bench tools for the toolbar, photographed once from the real models. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { modelOf, tool3d } from '../bench/tools';
import type { ToolId } from '../sim/types';
let pics: Record<string, string> | null = null;
export function toolPics(): Record<string, string> {
  if (pics) return pics; pics = {}; try {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }), sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200), sun = new THREE.DirectionalLight('#fff4e2', 3), pm = new THREE.PMREMGenerator(r), env = pm.fromScene(new RoomEnvironment(), 0.04).texture; r.setSize(144, 112, false); r.toneMapping = THREE.ACESFilmicToneMapping; sc.environment = env; sc.environmentIntensity = 0.9; sun.position.set(-20, 30, 40); sc.add(sun); cam.position.set(0, 0, 80);
    for (const id of ['driver', 'spudger', 'microscope', 'meter', 'scope', 'iron', 'wick', 'hotair', 'place', 'brush', 'trace'] as ToolId[]) {
      const g = new THREE.Group(), t = tool3d(modelOf(id)!); t.position.y = -5.5; const s = new THREE.Group(); s.add(t); s.rotation.set(0.25, 0.5, -0.86); s.scale.setScalar(1); g.add(s); sc.add(g); const w = id === 'microscope' ? 6.4 : 5.2; cam.left = -w * 1.286; cam.right = w * 1.286; cam.top = w; cam.bottom = -w; cam.position.set(id === 'microscope' ? 3.4 : 1.4, id === 'microscope' ? 2.4 : 1.2, 80); cam.updateProjectionMatrix(); r.render(sc, cam); pics[id] = r.domElement.toDataURL('image/png'); sc.remove(g);
    } env.dispose(); pm.dispose(); r.dispose(); r.forceContextLoss();
  } catch { /* the names under the slots are enough */ } return pics;
}
