import { createContext, useContext, useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { sfx } from '../core/audio';
import { act, S, useStore } from '../core/store';
import { toast } from '../sim/game';
import type { GameState } from '../sim/types';
import { engine } from '../world/engine';
export const useG = () => useStore(s => s.g)!;
export const close = () => engine?.closePanel();
/** Run a rule that returns an error text or null, with sound and a message. */
export function attempt(fn: (g: GameState) => string | null | undefined, good: Parameters<typeof sfx>[0] = 'click'): boolean { const e = act(fn); if (e) { sfx('bad'); act(g => toast(g, e, 'bad')); return false; } sfx(good); return true; }
export const say = (t: string, k: 'good' | 'bad' | 'info' = 'info') => act(g => toast(g, t, k));
export function Btn({ kind = '', className = '', onClick, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: string }) { return <button type="button" {...p} className={`btn ${kind} ${className}`} onClick={e => { sfx('click'); onClick?.(e); }} />; }
/** Set inside the laptop, where panels fill an application window instead of the whole screen. */
export const Embedded = createContext(false);
export function Win({ title, sub, children, wide, side, actions, onClose = close }: { title: ReactNode; sub?: ReactNode; children: ReactNode; wide?: boolean; side?: boolean; actions?: ReactNode; onClose?: () => void }) {
  const r = useRef<HTMLDivElement>(null); useEffect(() => { r.current?.focus({ preventScroll: true }); }, []);
  const inside = useContext(Embedded); if (inside) return <div className="appbody"><div className="appbar row between"><div><b>{title}</b>{sub && <small>{sub}</small>}</div><div className="row">{actions}</div></div><div className="body">{children}</div></div>;
  return <div className={`scrim ${side ? 'side' : ''}`}><section ref={r} tabIndex={-1} className={`win ${wide ? 'wide' : ''}`} role="dialog" aria-label={typeof title === 'string' ? title : undefined}><header><div><h2>{title}</h2>{sub && <p>{sub}</p>}</div><div className="row">{actions}<Btn kind="ghost" onClick={onClose} aria-label="Close">Close <kbd>Esc</kbd></Btn></div></header><div className="body">{children}</div></section></div>;
}
export function Tabs<T extends string>({ items, value, onChange }: { items: [T, string, (number | undefined)?][]; value: T; onChange: (v: T) => void }) { return <nav className="tabs" role="tablist">{items.map(([k, l, n]) => <button type="button" key={k} role="tab" aria-selected={k === value} className={k === value ? 'on' : ''} onClick={() => { sfx('click'); onChange(k); }}>{l}{n ? <i>{n}</i> : null}</button>)}</nav>; }
export const Bar = ({ v, tone = '', label }: { v: number; tone?: string; label?: string }) => <div className={`bar ${tone}`} role="meter" aria-valuenow={Math.round(v * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={label}><span style={{ width: `${Math.max(0, Math.min(1, v)) * 100}%` }} /></div>;
export const Stars = ({ n }: { n: number }) => <span className="stars" aria-label={`${n} of 5 stars`}>{'★'.repeat(n)}<span>{'★'.repeat(5 - n)}</span></span>;
/** The paper job ticket: only ever used for the one thing to do now. */
export const Ticket = ({ stub, note, title, children }: { stub: string; note?: ReactNode; title: ReactNode; children?: ReactNode }) => <div className="ticket"><div className="stub"><span>{stub}</span>{note != null && <span>{note}</span>}</div><div className="tbody"><h4>{title}</h4>{children}</div></div>;
export const Empty = ({ children }: { children: ReactNode }) => <p className="empty">{children}</p>;
export const Slider = ({ label, value, min, max, step = 1, unit = '', onChange, show }: { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (v: number) => void; show?: string }) => <label className="slider"><span>{label}<b>{show ?? `${Math.round(value * 100) / 100}${unit}`}</b></span><input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(+e.target.value)} /></label>;
export const Check = ({ label, value, onChange, note }: { label: string; value: boolean; onChange: (v: boolean) => void; note?: string }) => <label className="check"><input type="checkbox" checked={value} onChange={e => { sfx('click'); onChange(e.target.checked); }} /><span>{label}{note && <small>{note}</small>}</span></label>;
export const Seg = <T extends string>({ items, value, onChange, label }: { items: [T, string][]; value: T; onChange: (v: T) => void; label?: string }) => <div className="seg" role="group" aria-label={label}>{items.map(([k, l]) => <button type="button" key={k} aria-pressed={k === value} className={k === value ? 'on' : ''} onClick={() => { sfx('click'); onChange(k); }}>{l}</button>)}</div>;
export const learning = () => S().g?.difficulty === 'learning';
export const hrs = (m: number) => m < 60 ? `${Math.round(m)} min` : `${Math.floor(m / 60)} h ${Math.round(m % 60)} min`;
