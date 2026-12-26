import { useEffect, useMemo, useRef, useState } from 'react';
import { hush, sfx, speak } from '../core/audio';
import { mulberry } from '../core/rng';
import { act } from '../core/store';
import { DEVICES } from '../sim/devices';
import { faultDefs } from '../sim/bench';
import { abs, acceptWarranty, declineOrder, dequeue, fmtAbs, money, quoteOrder, settle, type Settlement } from '../sim/game';
import { greeting } from '../sim/people';
import { acceptProject, declineProject, deliverProject, project } from '../sim/projects';
import type { Customer, Order, ProjectState } from '../sim/types';
import { Bar, Btn, close, Slider, Stars, useG, Win } from './kit';
import { ReportView } from './Bench';
import { engine } from '../world/engine';
export function Talk({ id }: { id: string }) {
  const g = useG(), c = g.customers[id], [q] = useState(() => g.queue.find(x => x.customer === id)), hello = useMemo(() => greeting(c, mulberry(g.created + c.visits)), [id]); // eslint-disable-line
  const o = g.orders.find(x => x.id === q?.order), p = g.projects.find(x => x.id === q?.project), [line, setLine] = useState(''), [done, setDone] = useState<Settlement | null>(null), [end, setEnd] = useState(false);
  const tell = (t: string) => { setLine(t); speak(t, c.look.voice); };
  useEffect(() => { const t = q?.kind === 'order' ? `${hello} ${o!.symptom[0]}` : q?.kind === 'complaint' ? o!.symptom[0] : q?.kind === 'project' ? p!.idea ? project(p!.template).idea : project(p!.template).brief : 'Hello! Is it ready?'; tell(t); return hush; }, []); // eslint-disable-line
  /* In a room a friend may serve this person first. */ const here = g.queue.some(x => x.customer === id), acted = useRef(0), [taken, setTaken] = useState(false); useEffect(() => { if (!here && performance.now() - acted.current > 1500) setTaken(true); }, [here]);
  if (taken) return <Win side title={c.name}><div className="stack"><p>A friend is already helping {c.name}.</p><Btn kind="primary" onClick={close}>Close</Btn></div></Win>;
  const mood = c.patience > 0.6 ? 'Relaxed' : c.patience > 0.3 ? 'Getting impatient' : 'About to leave';
  return <Win side title={c.name} sub={`${c.student ? 'Student' : c.visits ? `Returning customer, visit ${c.visits + 1}` : 'New customer'}. ${c.personality[0].toUpperCase() + c.personality.slice(1)}.`}>
    <div className="stack" style={{ gap: '1.2rem' }} onClickCapture={() => { acted.current = performance.now(); }}><blockquote className="quote" aria-live="polite">{line}</blockquote>
      {!end && !done && <div className="row"><span className="dim">{mood}</span><div style={{ width: '9rem' }}><Bar v={c.patience} tone={c.patience > 0.5 ? 'good' : 'bad'} label="Patience" /></div></div>}
      {done ? <div className="stack"><div className="row gapl"><Stars n={done.stars} /><b className={`mono ${done.paid >= 0 ? 'good' : 'bad'}`}>{done.paid >= 0 ? '+' : ''}{money(done.paid)}</b></div><Btn kind="primary" onClick={close}>Goodbye</Btn></div> :
        end || !q ? <Btn kind="primary" onClick={close}>Goodbye</Btn> :
          q.kind === 'order' && o ? <OrderTalk o={o} c={c} tell={tell} end={() => setEnd(true)} /> :
            q.kind === 'complaint' && o ? <Complaint o={o} tell={tell} end={() => setEnd(true)} done={s => { setDone(s); tell(s.text); }} /> :
              q.kind === 'pickup' && o ? <Pickup o={o} done={s => { setDone(s); sfx(s.paid > 0 ? 'cash' : 'bad'); tell(s.text); }} later={() => { act(d => { const x = d.orders.find(y => y.id === o.id)!; x.attempts++; x.deadline = Math.max(x.deadline, abs(d) + 1440); x.device.tested = undefined; d.customers[c.id].patience = Math.max(0.1, d.customers[c.id].patience - 0.2); dequeue(d, c.id); }); setEnd(true); tell('All right, one more day. Please get it right this time.'); }} /> :
                p && q.kind === 'project' ? <ProjectTalk p={p} tell={tell} end={() => setEnd(true)} /> : p ? <div className="row"><Btn kind="primary" onClick={() => { const s = act(d => deliverProject(d, p.id)); setDone(s); sfx(s.paid > 0 ? 'cash' : 'bad'); tell(s.text); }}>Demonstrate and hand over</Btn><Btn onClick={() => { act(d => dequeue(d, c.id)); setEnd(true); tell('No problem, call me when it is done.'); }}>Not yet</Btn></div> : null}
      {c.history.length > 0 && <div><h3>History</h3>{c.history.slice(-4).map((h, i) => <small key={i}>Day {h.day}: {h.what}, {h.score}/100</small>)}</div>}
    </div></Win>;
}
const REQ = { data: 'Please keep my data safe.', component: 'I want the board repaired, not swapped.', standard: '', replacement: 'I would like a replacement.', refund: 'I would like my money back.' };
function OrderTalk({ o, c, tell, end }: { o: Order; c: Customer; tell: (t: string) => void; end: () => void }) {
  const g = useG(), d = DEVICES[o.device.def], sp = g.difficulty === 'pro' ? 0.25 : 0.12, lo = Math.round(o.fair * (1 - sp)), hi = Math.round(o.fair * (1 + sp)), [price, setPrice] = useState(o.inspected ? o.fair : d.labor), [counter, setCounter] = useState<number | null>(null), [taken, setTaken] = useState(false), f = faultDefs(o.device)[0];
  const quote = (v: number) => { const r = act(x => quoteOrder(x, o.id, v)); tell(r.text); if (r.result === 'counter') { setCounter(r.counter ?? null); sfx('bad'); } else { sfx(r.result === 'accept' ? 'good' : 'bad'); if (r.result === 'accept') setTaken(true); else end(); } };
  const start = () => { close(); engine?.goBench(o.id); };
  return <><div className="well"><h3>{o.device.model} <span className="dim">{d.name}</span></h3>{o.symptom.slice(1).map(s => <p key={s}>{s}</p>)}{REQ[o.request] && <p className="acc">{REQ[o.request]}</p>}<small>Wanted back by {fmtAbs(o.deadline)}{o.urgent ? ', urgent' : ''}</small></div>
    {taken ? <div className="row"><Btn kind="primary" className="big" onClick={start}>Start the repair</Btn><Btn onClick={end}>Later</Btn></div> : !o.inspected ? <><p>Look at it first, so you know what the work is worth.</p><div className="row"><Btn kind="primary" className="big" onClick={() => { act(x => { x.orders.find(y => y.id === o.id)!.inspected = true; }); setPrice(o.fair); sfx('open'); }}>Look at the device</Btn><Btn onClick={() => { act(x => declineOrder(x, o.id)); tell('Okay. I will look elsewhere.'); end(); }}>Decline</Btn></div></> : <>
      <div className="well"><h3>What you found</h3><p>{g.difficulty === 'learning' ? `${f.name}. ` : ''}Difficulty {'●'.repeat(o.diff)}{'○'.repeat(Math.max(0, 5 - o.diff))}. A normal price is {money(lo)} to {money(hi)}.</p></div>
      <div className="row">{counter !== null ? <Btn kind="primary" className="big" onClick={() => quote(counter)}>Take the job for {money(counter)}</Btn> : <Btn kind="primary" className="big" onClick={() => quote(price)}>Take the job for {money(price)}</Btn>}<Btn onClick={() => { act(x => declineOrder(x, o.id)); tell('Okay. I will look elsewhere.'); end(); }}>Decline</Btn></div>
      <details className="haggle"><summary>Change the price</summary><Slider label="Your price" value={price} min={5} max={Math.max(60, Math.round(o.fair * 2.4))} show={money(price)} onChange={v => { setPrice(v); setCounter(null); }} /><Btn disabled={o.explained} onClick={() => { act(x => { x.orders.find(y => y.id === o.id)!.explained = true; }); tell(c.personality === 'technical' ? 'That matches what I suspected. Go on.' : 'Ah, now I understand what I am paying for.'); }}>{o.explained ? 'You explained the cost' : 'Explain the cost first'}</Btn></details></>}</>;
}
function Complaint({ o, tell, end, done }: { o: Order; tell: (t: string) => void; end: () => void; done: (s: Settlement) => void }) {
  const cost = Math.round(DEVICES[o.device.def].value * 0.72);
  return <><div className="well"><h3>Warranty: {o.device.model}</h3><p>You repaired this for {money(o.quote)}. {REQ[o.request]}</p></div><div className="row"><Btn kind="primary" onClick={() => { act(x => acceptWarranty(x, o.id)); tell(o.request === 'standard' ? 'Thank you. I hope it lasts this time.' : 'I would have preferred something else, but fine. Fix it.'); end(); }}>Repair it again for free</Btn><Btn onClick={() => done(act(x => settle(x, o.id, 'refund')))}>Refund {money(o.quote)}</Btn><Btn onClick={() => done(act(x => settle(x, o.id, 'replace')))}>Replace the device, {money(cost)}</Btn></div></>;
}
function Pickup({ o, done, later }: { o: Order; done: (s: Settlement) => void; later: () => void }) {
  const t = o.device.tested, cost = Math.round(DEVICES[o.device.def].value * 0.72);
  return <>{t && <ReportView r={t} short />}{t && !t.pass && <p className="bad">This device fails inspection. Handing it over means no payment and compensation.</p>}<div className="row"><Btn kind={t?.pass ? 'primary' : 'danger'} onClick={() => done(act(x => settle(x, o.id, 'deliver')))}>Hand it over for {money(o.quote)}</Btn>{!t?.pass && <><Btn onClick={later}>Ask for one more day</Btn><Btn onClick={() => done(act(x => settle(x, o.id, 'refund')))}>Give up and compensate</Btn><Btn onClick={() => done(act(x => settle(x, o.id, 'replace')))}>Replace the device, {money(cost)}</Btn></>}</div></>;
}
function ProjectTalk({ p, tell, end }: { p: ProjectState; tell: (t: string) => void; end: () => void }) {
  const d = project(p.template), left = d.reqs.filter(r => !p.asked.includes(r.text));
  return <><div className="well"><h3>{p.idea ? 'A project idea' : d.name}</h3>{p.asked.length ? <ul style={{ margin: '.4rem 0', paddingLeft: '1.2rem' }}>{d.reqs.filter(r => p.asked.includes(r.text)).map(r => <li key={r.text}>{r.text}{r.optional && <span className="dim"> (nice to have)</span>}</li>)}</ul> : <p>Ask questions to turn the idea into requirements.</p>}{p.needBox && <p>Wants a 3D-printed enclosure{d.box ? `, inside at least ${d.box.join(' x ')} mm` : ''}.</p>}<small>Budget {money(p.budget)}. Due {fmtAbs(p.deadline)}.</small></div>
    {left.length > 0 && <div className="row">{left.map(r => <Btn key={r.text} onClick={() => { act(x => { x.projects.find(y => y.id === p.id)!.asked.push(r.text); }); tell(r.a); }}>{r.q}</Btn>)}</div>}
    <div className="row"><Btn kind="primary" onClick={() => { act(x => acceptProject(x, p.id)); sfx('good'); tell('Great! I cannot wait to see it working.'); end(); }}>Take on the project</Btn><Btn kind="danger" onClick={() => { act(x => declineProject(x, p.id)); tell('Oh. Okay, I will ask someone else.'); end(); }}>Decline</Btn>{left.length > 0 && <small>Unasked requirements stay hidden in your brief.</small>}</div></>;
}
