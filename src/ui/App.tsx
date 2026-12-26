import { watchInvites } from '../play/invite';
import { lazy, Suspense, useEffect, useRef } from 'react';
import { initAudio, sfx } from '../core/audio';
import { act, S, useStore } from '../core/store';
import { bootEngine } from '../world/engine';
import { Bench } from './Bench';
import { Hud } from './Hud';
import { LockersPanel } from './Lockers';
import { Menu, Pause } from './Menu';
import { DayPanel, EquipmentPanel, HelpPanel, InventoryPanel, JournalPanel, OrdersPanel, SandboxPanel, ShowcasePanel } from './Misc';
import { PrinterPanel } from './Printer';
import { ProjectsPanel } from './Projects';
import { QuickChat, RoomPanel, RoomStrip } from './Room';
import { Talk } from './Talk';
const Laptop = lazy(() => import('./laptop/Laptop').then(m => ({ default: m.Laptop })));
const Production = lazy(() => import('./laptop/Production').then(m => ({ default: m.MachinePanel })));
let booted = false;
/** Buttons, fields and panels all answer with a small sound, wherever they are in the interface. */
function uiSounds() {
  const hit = (e: Event) => (e.target as HTMLElement).closest?.('button,[role=tab],select,input[type=checkbox],input[type=radio],a[href]') as HTMLButtonElement | null; let over: Element | null = null;
  addEventListener('pointerover', e => { const b = hit(e); if (b && b !== over && !b.disabled) sfx('hover'); over = b; }); addEventListener('click', e => { const b = hit(e); if (b && !b.disabled) sfx(b.getAttribute('role') === 'tab' ? 'tab' : 'click'); }, true); addEventListener('input', e => { const t = e.target as HTMLElement; if (/TEXTAREA/.test(t.tagName) || (t as HTMLInputElement).type === 'text' || t.isContentEditable) sfx('type'); }, true);
  watchInvites(); useStore.subscribe((s, p) => { if (s.panel?.id !== p.panel?.id) sfx(s.panel ? 'open' : 'close'); const a = s.g, b = p.g; if (a && b && a !== b) { if (a.level > b.level) sfx('level'); if (a.cash > b.cash + 0.5 && a.orders === b.orders) sfx('cash'); } });
}
export function App() {
  const cv = useRef<HTMLCanvasElement>(null), screen = useStore(s => s.screen), panel = useStore(s => s.panel), set = useStore(s => s.settings), loading = useStore(s => s.loading), has = useStore(s => !!s.g);
  useEffect(() => { if (booted || !cv.current) return; booted = true; try { bootEngine(cv.current); } catch (e) { S().set({ saveError: `3D graphics could not start (${(e as Error).message}). Enable hardware acceleration or try another browser.` }); } const a = () => initAudio(); addEventListener('pointerdown', a); addEventListener('keydown', a); uiSounds(); }, []);
  useEffect(() => { document.documentElement.style.setProperty('--scale', String(set.textScale)); }, [set.textScale]);
  return <div className={`app ${set.contrast ? 'contrast' : ''} ${set.reduceMotion ? 'still' : ''}`}>
    <canvas ref={cv} className="world" tabIndex={-1} />
    {screen === 'menu' && <Menu />}
    {screen === 'game' && has && <>
      {!panel && <Hud />}
      {panel?.id === 'talk' && <Talk key={panel.customer} id={panel.customer} />}
      {panel?.id === 'bench' && <Bench key={panel.order} id={panel.order} />}
      {panel?.id === 'office' && <Suspense fallback={<div className="lapwrap" />}><Laptop start={panel.tab === 'market' || panel.tab === 'equipment' ? 'web' : 'work'} arg={panel.tab === 'market' ? 'repair' : panel.tab === 'equipment' ? 'tools' : panel.tab} /></Suspense>}
      {panel?.id === 'projects' && <ProjectsPanel start={panel.project} />}
      {panel?.id === 'printer' && <PrinterPanel />}
      {panel?.id === 'inventory' && <InventoryPanel />}
      {panel?.id === 'orders' && <OrdersPanel />}
      {panel?.id === 'showcase' && <ShowcasePanel />}
      {panel?.id === 'day' && <DayPanel />}
      {panel?.id === 'lockers' && <LockersPanel />}
      {panel?.id === 'journal' && <JournalPanel />}
      {panel?.id === 'equipment' && <EquipmentPanel />}
      {panel?.id === 'sandbox' && <SandboxPanel />}
      {panel?.id === 'help' && <HelpPanel />}
      {panel?.id === 'pause' && <Pause />}
      {panel?.id === 'laptop' && <Suspense fallback={<div className="lapwrap" />}><Laptop key={`${panel.app}:${panel.arg}`} start={panel.app} arg={panel.arg} /></Suspense>}
      {panel?.id === 'machine' && <Suspense fallback={null}><Production id={panel.machine} /></Suspense>}
      {panel?.id === 'room' && <RoomPanel />}
      {panel?.id !== 'room' && panel?.id !== 'laptop' && <RoomStrip />}<QuickChat />
      <Toasts />
    </>}
    {loading && <div className="loading" role="status"><h2>{loading}</h2><div className="bar acc"><span /></div></div>}
  </div>;
}
function Toasts() {
  const list = useStore(s => s.g?.toasts)!, first = list[0]?.id, err = useStore(s => s.saveError);
  useEffect(() => { if (!first) return; const t = setTimeout(() => act(g => { g.toasts = g.toasts.filter(x => x.id !== first); }), list.length > 3 ? 1500 : 3600); return () => clearTimeout(t); }, [first, list.length]);
  return <div className="toasts" role="status" aria-live="polite">{err && <div className="bad">{err}</div>}{list.map(t => <div key={t.id} className={t.kind}>{t.text}</div>)}</div>;
}
