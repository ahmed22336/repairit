import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { machine } from '../../sim/fabdata';
import { machine3d } from '../../world/machines3d';
import { machineThumb } from '../../world/thumb';
import { partBody } from '../../pcb/board3d';
import { footprint, part } from '../../pcb/lib';
import { Kit } from '../../world/kit';
import { Stage3D } from './View3D';
/** A single component on a turntable. */
export function PartView({ id }: { id: string }) { const p = part(id)!, f = footprint(p.fps[0]); if (!f) return null; return <div className="partview"><Stage3D view="angle" dep={id} size={Math.max(6, Math.hypot(f.w, f.d, f.h) * 0.8)} bg="#cfd3cf" make={() => { const k = new Kit(); partBody(k, f, p.value, `${p.id.replace('sn-', '').toUpperCase()} ${p.value}`, false); const g = k.build(), r = new THREE.Group(); g.position.y = -f.h * 0.3; r.add(g); return r; }} /></div>; }
export function MachineImg({ id }: { id: string }) { const [u, setU] = useState(''); useEffect(() => { let on = true; void machineThumb(id).then(q => on && setU(q)); return () => { on = false; }; }, [id]); return u ? <img src={u} alt="" /> : <div className="noimg">Loading</div>; }
/** The real machine, running, on a turntable. */
export function Machine3D({ id }: { id: string }) { const s = machine(id)!.size; return <div className="partview"><Stage3D view="angle" dep={id} size={Math.hypot(...s) * 62} bg="#cfd3cf" make={() => { const m = machine3d(id), r = new THREE.Group(); m.group.scale.setScalar(70); m.group.position.y = -s[2] * 35; r.add(m.group); r.userData.run = m.run; return r; }} /></div>; }
