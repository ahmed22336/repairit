import { S, useStore } from '../core/store';
import { xpFor } from '../sim/catalog';
import { clock, money } from '../sim/game';
import { objective } from '../sim/guide';
import { Bar, Btn, Ticket, useG } from './kit';
import { Icon } from './icons';
export function Hud() {
  const g = useG(), prompt = useStore(s => s.prompt), locked = useStore(s => s.locked), set = useStore(s => s.settings), fps = useStore(s => s.fps), arrange = useStore(s => s.arrange), o = objective(g), car = g.orders.find(x => x.place === 'carried'), mail = g.fab.mail.filter(m => !m.read).length, run = g.fab.jobs.filter(j => j.steps.some(s => s.status === 'run')).length, Key = ({ k, i, t, n = 0 }: { k: string; i: string; t: string; n?: number }) => <span><kbd>{k}</kbd><Icon n={i} s={17} />{t}{n > 0 && <em>{n}</em>}</span>;
  return <div className="hud">
    <div className="status"><div><b>{clock(g.min)}</b><span>Day {g.day}</span></div>{g.mode === 'career' && <><div><b className={g.cash < 0 ? 'bad' : ''}>{money(g.cash)}</b><span>Cash</span></div><div><b>{Math.round(g.rep)}</b><span>Reputation</span></div><div style={{ minWidth: '6.5rem' }}><b>Level {g.level}</b><Bar v={g.xp / xpFor(g.level)} tone="acc" label="Experience" /></div></>}{set.fps && <div><b>{fps}</b><span>FPS</span></div>}</div>
    <div className="goal"><Ticket stub={o.step ? 'Getting started' : 'Now'} note={o.step ? `${o.step[0] + 1} of ${o.step[1]}` : g.mode === 'career' ? `Day ${g.day}` : undefined} title={o.title}><p>{o.text}</p>{o.step && <div className="dots">{Array.from({ length: o.step[1] }, (_, i) => <i key={i} className={i < o.step![0] ? 'done' : i === o.step![0] ? 'now' : ''} />)}</div>}{o.app && !locked && <Btn className="small stampbtn" onClick={() => S().open({ id: 'laptop', app: o.app, arg: o.arg })}>Open on the laptop</Btn>}</Ticket>{(g.print && ['printing', 'done', 'failed'].includes(g.print.status) || run > 0) && <div className="work">{g.print && ['printing', 'done', 'failed'].includes(g.print.status) && <div><Icon n="printer" s={17} /><span>{g.print.name}</span><b>{g.print.status === 'printing' ? `${Math.floor(g.print.elapsed / g.print.minutes * 100)}%${g.print.paused ? ', paused' : ''}` : g.print.status}</b></div>}{run > 0 && <div><Icon n="factory" s={17} /><span>Board production</span><b>{run} running</b></div>}</div>}</div>
    <div className="cross" />
    <div className="prompts">{prompt.map(p => <div key={p.key + p.text}>{p.key && <kbd>{p.key}</kbd>}{p.text}</div>)}</div>
    {!locked && <div className="lookhint">{arrange ? 'Drag to aim, E to place' : 'Click to look around, or hold and drag'}</div>}
    <div className="keys"><Key k="O" i="laptop" t="Laptop" n={mail} /><Key k="Tab" i="folder" t="Orders" /><Key k="H" i="help" t="Help" />{g.mode === 'sandbox' && <Key k="G" i="gear" t="Sandbox" />}<span><kbd>Esc</kbd>Menu</span></div>{car && <div className="carry"><Icon n="box" s={18} />Carrying {car.device.model}</div>}
  </div>;
}
