import { useMemo, useState } from 'react';
import { act, S } from '../../core/store';
import { SKUS } from '../../sim/catalog';
import { DEVICES } from '../../sim/devices';
import { count, money } from '../../sim/game';
import { manual, pkey, practised, startPractice } from '../../sim/manual';
import { engine } from '../../world/engine';
import { Icon } from '../icons';
import { Bar, Btn, say, useG } from '../kit';
const STAGE = { open: 'Open it', find: 'Find the fault', fix: 'Fix it', close: 'Close it', test: 'Test it' };
export function ManualApp({ arg }: { arg?: string }) {
  const g = useG(), [d, setD] = useState<string | null>(arg && arg in DEVICES ? arg : null), [f, setF] = useState<string | null>(null), [q, setQ] = useState(''), def = d ? DEVICES[d] : null;
  const list = useMemo(() => Object.values(DEVICES).filter(x => { const s = q.toLowerCase().trim(); return !s || x.name.toLowerCase().includes(s) || x.models.some(m => m.toLowerCase().includes(s)) || x.faults.some(y => `${y.name} ${y.symptoms.join(' ')}`.toLowerCase().includes(s)); }), [q]);
  if (!def) return <div className="appbody"><div className="body stack"><h2>Repair Manual</h2><p>Every device and every fault, step by step. Read how it is done, then practise on a training device. The first time you pass, you earn cash and experience.</p><label className="find"><Icon n="search" s={17} /><input type="search" placeholder="Device or problem, such as battery or no sound" aria-label="Search the manual" value={q} onChange={e => setQ(e.target.value)} /></label><div className="cards">{list.map(x => { const n = practised(g, x.id); return <button type="button" className="card" key={x.id} onClick={() => { setD(x.id); setF(null); }}><b>{x.name}</b><small>{x.faults.length} repairs</small><Bar v={n / x.faults.length} tone="good" label={`${x.name} practised`} /><small>{n === x.faults.length ? 'All practised' : `${n} practised`}</small></button>; })}</div>{!list.length && <p className="empty">Nothing matches. Try another word.</p>}</div></div>;
  const fd = def.faults.find(x => x.id === f) ?? def.faults[0], m = manual(def.id, fd.id), go = () => { const r = act(x => { const o = startPractice(x, def.id, fd.id); return typeof o === 'string' ? { e: o } : { id: o.id }; }); if ('e' in r) say(r.e!, 'info'); else { S().open(null); engine?.goBench(r.id); } };
  let n = 0; return <div className="split"><nav className="side" aria-label="Faults"><button type="button" onClick={() => setD(null)}><Icon n="back" s={18} />All devices</button><h4>{def.name}</h4>{def.faults.map(x => <button type="button" key={x.id} className={x.id === fd.id ? 'on' : ''} onClick={() => setF(x.id)}><Icon n={g.milestones[pkey(def.id, x.id)] ? 'check' : 'wrench'} s={18} />{x.name}</button>)}</nav>
    <div className="body"><div className="lesson manualpage" key={fd.id}><h2>{fd.name}</h2><p className="quote">{fd.symptoms[0]}</p><p>{m.why}</p><p><b>How to be sure:</b> {fd.hint}{fd.visual ? ` ${fd.visual}` : ''}</p>
      <div className="mfacts"><div><h4>Tools</h4><p>{m.tools.join(', ')}</p></div><div><h4>Spare parts</h4><p>{m.spare.length ? m.spare.map(s => `${SKUS[s].name} (${count(g, s)} in your drawer)`).join(', ') : 'None'}</p></div><div><h4>Difficulty</h4><p>{fd.diff} of 5</p></div></div>
      <div className="practice"><div><b>Practise this repair</b><p>A training {def.name.toLowerCase()} with this fault comes to your bench, with the spare parts. {g.milestones[pkey(def.id, fd.id)] ? 'You already passed it.' : `Reward: ${g.mode === 'career' ? `${money(6 + fd.diff * 4)} and ` : ''}${8 + fd.diff * 6} experience.`}</p></div><Btn kind="primary" onClick={go}>Practise now</Btn></div>
      {m.stages.map(s => <section key={s.stage}><h3>{STAGE[s.stage]}</h3><ol className="msteps">{s.steps.map((x, i) => <li key={i}><i>{++n}</i><div><b>{x.title}</b><p>{x.text}</p></div>{x.tool && <small>{x.tool}</small>}</li>)}</ol></section>)}<small>These steps are for the devices in this game. Real devices can hold dangerous voltages and are repaired differently.</small></div></div></div>;
}
