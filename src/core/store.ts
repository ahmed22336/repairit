import { produce } from 'immer';
import { create } from 'zustand';
import type { PowerState, Probe, Reading } from '../sim/bench';
import type { GameState, Look, ToolId } from '../sim/types';
import type { Line, Player } from '../net/room';
import { saveGame } from './save';
export type Panel = null | { id: 'talk'; customer: string } | { id: 'bench'; order: string } | { id: 'office'; tab?: string } | { id: 'laptop'; app?: string; arg?: string } | { id: 'machine'; machine: string } | { id: 'projects'; project?: string } | { id: 'printer' } | { id: 'inventory'; cat?: string } | { id: 'orders' } | { id: 'showcase' } | { id: 'day' } | { id: 'lockers' } | { id: 'journal' } | { id: 'pause' } | { id: 'equipment'; item: string } | { id: 'sandbox' } | { id: 'help' } | { id: 'room' };
export interface RoomUi { role: 'host' | 'guest'; code: string; players: Player[]; chat: Line[]; unread: number; state: 'open' | 'lost' }
export interface Settings { quality: 'low' | 'medium' | 'high' | 'ultra'; shadows: boolean; effects: boolean; resolution: number; adaptive: boolean; fov: number; sensitivity: number; invertY: boolean; volume: number; ambient: number; music: number; assist: boolean; tapWork: boolean; voice: boolean; fps: boolean; textScale: number; reduceMotion: boolean; contrast: boolean; /** Shown to friends in a room. */ name: string; look: Look }
export const DEFAULTS: Settings = { quality: 'medium', shadows: true, effects: true, resolution: 1, adaptive: true, fov: 68, sensitivity: 1, invertY: false, volume: 0.7, ambient: 0.5, music: 0.35, assist: true, tapWork: false, voice: true, fps: false, textScale: 1, reduceMotion: false, contrast: false, name: '', look: { shape: 0, skin: '#c68a5e', hair: '#1c1613', hairStyle: 0, top: '#46627f', bottom: '#2b3444', height: 1, build: 1, glasses: true, beard: false, backpack: false, voice: 0.4 } };
export interface PadHud { temp: number; solder: number; wet: number; damage: number; verdict: string }
export interface BenchUi { tool: ToolId; focus: string | null; red: Probe | null; black: Probe; meterMode: 'V' | 'R' | 'C'; power: PowerState; psuV: number; psuA: number; psuOn: boolean; ironTemp: number; airMode: 'remove' | 'reflow'; grade: 'economy' | 'oem' | 'premium'; hover: string; pads: PadHud[]; active: number; reading: Reading | null; xray: boolean; test: boolean; /** Details drawer on the right. */ side: 'job' | 'parts' | 'diag' | 'test' | null }
export const benchDefaults = (): BenchUi => ({ tool: 'hand', focus: null, red: null, black: 'GND', meterMode: 'V', power: { source: 'off' }, psuV: 0, psuA: 1, psuOn: false, ironTemp: 340, airMode: 'remove', grade: 'oem', hover: '', pads: [], active: -1, reading: null, xray: false, test: false, side: null });
interface Store {
  g: GameState | null; panel: Panel; screen: 'menu' | 'game'; settings: Settings; prompt: { key: string; text: string }[]; bench: BenchUi; third: boolean; arrange: string | null; locked: boolean; fps: number; loading: string | null; saveError: string | null; room: RoomUi | null; /** A message to show on the menu. */ notice: string;
  mutate: (fn: (g: GameState) => void) => void; open: (p: Panel) => void; set: (s: Partial<Store>) => void; setBench: (b: Partial<BenchUi>) => void; setSettings: (s: Partial<Settings>) => void;
}
const stored = (): Settings => { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('repair-lab-settings') ?? '{}') }; } catch { return DEFAULTS; } };
export const useStore = create<Store>((set, get) => ({
  g: null, panel: null, screen: 'menu', settings: stored(), prompt: [], bench: benchDefaults(), third: false, arrange: null, locked: false, fps: 0, loading: null, saveError: null, room: null, notice: '',
  mutate: fn => { const g = get().g; if (g) set({ g: produce(g, d => { fn(d as GameState); }) }); },
  open: panel => { if (panel && document.pointerLockElement) document.exitPointerLock(); set({ panel, prompt: [] }); },
  set: s => set(s), setBench: b => set({ bench: { ...get().bench, ...b } }),
  setSettings: s => { const n = { ...get().settings, ...s }; try { localStorage.setItem('repair-lab-settings', JSON.stringify(n)); } catch { /* private mode */ } set({ settings: n }); },
}));
export const S = () => useStore.getState();
/** Run a rule that mutates the game and returns a value (usually an error message). */
export function act<T>(fn: (g: GameState) => T): T { let r!: T; S().mutate(g => { r = fn(g); }); return r; }
let saving = false;
export async function save(slot = 'auto'): Promise<boolean> { const g = S().g; if (!g || saving || S().room?.role === 'guest' /* The host keeps the shared save. */) return false; saving = true; try { await saveGame(slot, g); S().set({ saveError: null }); return true; } catch { S().set({ saveError: 'Saving failed. Your browser may block storage for this site.' }); return false; } finally { saving = false; } }
