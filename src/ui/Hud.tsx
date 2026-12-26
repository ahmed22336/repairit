import { useState } from 'react';
import { S, useStore, type Panel } from '../core/store';
import { sfx } from '../core/audio';
import { xpFor } from '../sim/catalog';
import { clock, money } from '../sim/game';
import { daily, goalAt, goalPay } from '../sim/extras';
import { objective } from '../sim/guide';
import { held } from '../world/engine';
import { Bar, Btn, useG } from './kit';
import { Icon } from './icons';
/** Three small goals for the day; folds away with one click. */
function Goals() {
  const g = useG(), [open, setOpen] = useState(true); if (!g.goals || g.goals.day !== g.day || g.mode !== 'career') return null; const left = g.goals.list.filter(q => !q.done).length, p = goalPay(g);
  return <section className="dayline"><button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>Today {g.goals.list.length - left}/{g.goals.list.length}<small>{left ? `${money(p.cash)} each` : 'all done'}</small></button>{open && <ul>{g.goals.list.map((q, i) => <li key={q.id} className={q.done ? 'done' : ''} title={daily(q.id).how}><Icon n={q.done ? 'check' : 'target'} s={15} /><span>{daily(q.id).text(q.need)}</span>{!q.done && q.need > 1 && <b className="mono">{goalAt(g, i)}/{q.need}</b>}</li>)}</ul>}</section>;
}
/** The numbered row at the bottom. The same digits work on the keyboard. */
export const SLOTS: [string, string, Panel][] = [['laptop', 'Laptop', { id: 'laptop' }], ['folder', 'Orders', { id: 'orders' }], ['box', 'Parts', { id: 'inventory' }], ['store', 'Shop', { id: 'laptop', app: 'web' }], ['learn', 'Courses', { id: 'laptop', app: 'learn' }], ['pcb', 'Circuits', { id: 'laptop', app: 'pcb' }], ['wire', 'Projects', { id: 'projects' }], ['people', 'Friends', { id: 'room' }], ['help', 'Help', { id: 'help' }]];
export function Hud() {
  const g = useG(), prompt = useStore(s => s.prompt), locked = useStore(s => s.locked), set = useStore(s => s.settings), fps = useStore(s => s.fps), arrange = useStore(s => s.arrange), room = useStore(s => s.room), o = objective(g), car = held(g), mail = g.fab.mail.filter(m => !m.read).length, run = g.fab.jobs.filter(j => j.steps.some(s => s.status === 'run')).length, [fold, setFold] = useState(false), pr = g.print && ['printing', 'done', 'failed'].includes(g.print.status) ? g.print : null;
  return <div className="hud"><header className="topbar"><span className="lvl">{g.mode === 'career' ? <><b>Level {g.level}</b><Bar v={g.xp / xpFor(g.level)} tone="acc" label="Experience" /><span className="rep" title="Reputation"><Icon n="star" s={14} />{Math.round(g.rep)}</span></> : <b>Sandbox</b>}{set.fps && <span className="mono">{fps} fps</span>}</span><h1>{g.shop}</h1><span className="right"><span>Day {g.day}</span><b className="mono">{clock(g.min)}</b>{g.mode === 'career' && <b className={`mono cash ${g.cash < 0 ? 'bad' : ''}`}>{money(g.cash)}</b>}</span></header>
    <div className="leftcol"><section className={`nowline ${fold ? 'fold' : ''}`}><button type="button" aria-expanded={!fold} onClick={() => setFold(!fold)}>{o.step ? `Step ${o.step[0] + 1} of ${o.step[1]}` : 'Now'}</button><h4>{o.title}</h4>{!fold && <p>{o.text}</p>}{o.app && !locked && !fold && <Btn className="small" kind="primary" onClick={() => S().open({ id: 'laptop', app: o.app, arg: o.arg })}>Open on the laptop</Btn>}{pr && <div className="run"><Icon n="printer" s={16} /><span>{pr.name}</span><b>{pr.status === 'printing' ? `${Math.floor(pr.elapsed / pr.minutes * 100)}%${pr.paused ? ', paused' : ''}` : pr.status}</b></div>}{run > 0 && <div className="run"><Icon n="factory" s={16} /><span>Board production</span><b>{run} running</b></div>}</section>
    <Goals /></div>
    <div className="cross" />
    <div className="prompts">{prompt.map(p => <div key={p.key + p.text}>{p.key && <kbd>{p.key}</kbd>}{p.text}</div>)}</div>
    {!locked && <div className="lookhint">{arrange ? 'Drag to aim, E to place' : 'Click to look around, or hold and drag'}</div>}
    {car && <div className="carry"><Icon n="box" s={18} />Carrying {car.device.model}</div>}
    <nav className="hotbar" aria-label="Shortcuts">{SLOTS.map(([i, t, p], k) => { const n = t === 'Laptop' ? mail : t === 'Orders' ? g.queue.filter(q => q.kind !== 'pickup').length : t === 'Friends' ? room?.unread ?? 0 : 0; return <button type="button" key={t} onClick={() => { sfx('open'); S().open(p); }}><kbd>{k + 1}</kbd><Icon n={i} s={25} /><small>{t}</small>{n > 0 && <em>{n}</em>}</button>; })}</nav>
    <div className="hints"><span>Walk<kbd>W A S D</kbd></span><span>Use<kbd>E</kbd></span><span>Camera<kbd>V</kbd></span>{room && <span>Talk<kbd>Enter</kbd></span>}{g.mode === 'sandbox' && <span>Sandbox<kbd>G</kbd></span>}<span>Menu<kbd>Esc</kbd></span></div>
  </div>;
}
