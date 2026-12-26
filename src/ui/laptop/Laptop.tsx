import { lazy, Suspense, useEffect, useState } from 'react';
import { act } from '../../core/store';
import { clock, money } from '../../sim/game';
import { journey } from '../../sim/courses';
import { sfx } from '../../core/audio';
import { Btn, close, Embedded, useG } from '../kit';
import { Icon } from '../icons';
import { PrinterPanel } from '../Printer';
import { GamesApp } from '../Play';
import { AppCtx, APPS, type AppId } from './apps';
import { Help, INTRO } from './Help';
import { LearnApp } from './Learn';
import { ManualApp } from './Manual';
import { WiringApp } from './Wiring';
import { PcbApp } from './PcbApp';
import { CodeApp, FilesApp, MailApp, WebApp } from './SmallApps';
import { StoreApp } from './StoreApp';
import { WorkApp } from './WorkApp';
const CadApp = lazy(() => import('./CadApp').then(m => ({ default: m.CadApp })));
let last: { app: AppId | null; open: AppId[] } = { app: null, open: [] }, closed = 0;
export function Laptop({ start, arg }: { start?: string; arg?: string }) {
  const g = useG(), [app, setApp] = useState<AppId | null>((start as AppId) ?? last.app), [open, setOpen] = useState<AppId[]>(start && !last.open.includes(start as AppId) ? [...last.open, start as AppId] : last.open), [a, setA] = useState(arg), [n, setN] = useState(0), [help, setHelp] = useState(false), unread = g.fab.mail.filter(m => !m.read).length, sales = g.fab.sales.filter(s => s.status === 'new' || s.status === 'complaint').length;
  const [again] = useState(() => performance.now() - closed < 500); useEffect(() => () => { closed = performance.now(); }, []); useEffect(() => { last = { app, open }; }, [app, open]); useEffect(() => { if (!g.fab.seen.includes('laptop')) act(x => { x.fab.seen.push('laptop'); }); }, []); /* eslint-disable-line */ const go = (x: AppId, y?: string) => { sfx('click'); setApp(x); setA(y); setN(k => k + 1); setOpen(o => o.includes(x) ? o : [...o, x]); setHelp(false); }, quit = (x: AppId) => { setOpen(o => o.filter(q => q !== x)); if (app === x) setApp(null); }, def = APPS.find(x => x.id === app), badge = (x: AppId) => x === 'mail' ? unread : x === 'store' ? sales : 0, intro = app && !g.fab.seen.includes(app) ? INTRO[app] : undefined;
  return <div className={`lapwrap ${again ? 'again' : ''}`}><div className="lap" role="dialog" aria-label="Workshop laptop"><div className="lapscreen"><AppCtx.Provider value={go}><Embedded.Provider value>
    <div className="lapmain">{app ? <Suspense fallback={<div className="appbody"><p className="empty inpad">Opening {def?.name}</p></div>}><div className="appwin" key={app}>{app === 'pcb' && <PcbApp key={a ? n : 0} arg={a} />}{app === 'cad' && <CadApp key={a ? n : 0} arg={a} />}{app === 'print' && <PrinterPanel key={a} model={a} />}{app === 'code' && <CodeApp arg={a} />}{app === 'work' && <WorkApp arg={a} />}{app === 'store' && <StoreApp arg={a} />}{app === 'wiring' && <WiringApp key={a ? n : 0} arg={a} />}{app === 'manual' && <ManualApp key={a ? n : 0} arg={a} />}{app === 'learn' && <LearnApp arg={a} />}{app === 'web' && <WebApp key={a ? n : 0} arg={a} />}{app === 'games' && <GamesApp key={a ? n : 0} />}{app === 'files' && <FilesApp />}{app === 'mail' && <MailApp arg={a} />}</div></Suspense> : <Desktop go={go} badge={badge} />}
      {intro && g.fab.hints && <div className="introwrap"><div className="intro" role="dialog" aria-label={`About ${def?.name}`}><h2>{def?.name}</h2><div className="introgrid">{intro.map(([h, t]) => <div key={h}><b>{h}</b><p>{t}</p></div>)}</div><Btn kind="primary" onClick={() => act(x => { x.fab.seen.push(app!); })}>Got it</Btn></div></div>}{help && <Help close={() => setHelp(false)} />}</div>
    <div className="taskbar"><button type="button" className={app ? '' : 'on'} aria-label="Desktop" data-tip="Desktop" onClick={() => setApp(null)}><Icon n="home" /></button><i />{open.map(x => { const d = APPS.find(q => q.id === x)!; return <span key={x} className={`task ${app === x ? 'on' : ''}`}><button type="button" aria-label={d.name} onClick={() => { setApp(x); setA(undefined); }}><Icon n={d.icon} s={18} />{(open.length < 6 || app === x) && d.name}{badge(x) > 0 && <em>{badge(x)}</em>}</button><button type="button" className="x" aria-label={`Close ${d.name}`} onClick={() => quit(x)}><Icon n="nc" s={13} /></button></span>; })}<span className="grow" />{!open.includes('mail') && unread > 0 && <button type="button" onClick={() => go('mail')}><Icon n="mail" s={18} />{unread} new</button>}<button type="button" className={help ? 'on' : ''} onClick={() => setHelp(!help)}><Icon n="help" s={18} />Help</button>{g.mode === 'career' && <b className="mono">{money(g.cash)}</b>}<b className="mono">{clock(g.min)}</b><button type="button" onClick={close} data-tip="Close the laptop  (Esc)" aria-label="Close the laptop"><Icon n="power" s={18} /></button></div>
  </Embedded.Provider></AppCtx.Provider></div></div></div>;
}
function Desktop({ go, badge }: { go: (a: AppId, arg?: string) => void; badge: (a: AppId) => number }) {
  const g = useG(), s = journey(g), i = s.findIndex(q => !q.done), now = s[i], n = s.filter(q => q.done).length;
  return <div className="desk"><div className="icons">{APPS.map(a => <button type="button" key={a.id} onClick={() => go(a.id)}><span className="tile" style={{ background: a.tone }}><Icon n={a.icon} s={34} w={1.5} />{badge(a.id) > 0 && <em>{badge(a.id)}</em>}</span><b>{a.name}</b><small>{a.tip}</small></button>)}</div><aside className="next"><div className="ticket"><div className="stub"><span>{now ? 'Next step' : 'Finished'}</span><span>{n} of {s.length}</span></div><div className="deskt"><h3>{now ? now.title : 'You did the whole route'}</h3><p>{now ? now.how : 'From request to finished product. Now try a larger order.'}</p>{now && <button type="button" className="btn stampbtn" onClick={() => go(now.app as AppId, now.arg)}>Take me there</button>}</div></div><button type="button" className="routebtn" onClick={() => go('learn')}>{s.map((q, k) => <i key={k} className={q.done ? 'done' : k === i ? 'now' : ''} />)}<span>See the whole route</span></button></aside></div>;
}
