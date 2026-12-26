/* ---------- Devices ---------- */
import type { Fab } from './fab';
export type ToolId = 'hand' | 'driver' | 'spudger' | 'meter' | 'scope' | 'psu' | 'microscope' | 'iron' | 'wick' | 'hotair' | 'brush' | 'trace' | 'place';
export type CompKind = 'cap' | 'res' | 'fuse' | 'ind' | 'ic8' | 'sot6' | 'qfn' | 'conn' | 'stick' | 'usb' | 'switch' | 'xtal' | 'led' | 'elcap' | 'mosfet' | 'shield';
export type Grade = 'original' | 'economy' | 'oem' | 'premium';
export type Wave = { type: 'dc' | 'square' | 'sine' | 'noise' | 'data'; f: number; amp: number };
export interface NetDef { v: number; r: number; wave?: Wave }
export interface CompDef {
  id: string; ref: string; name: string; kind: CompKind; sku: string; x: number; z: number; rot?: number;
  pins: string[]; fn: string[]; drives?: string[]; data?: boolean;
}
export type PartShape = 'screw' | 'box' | 'cyl' | 'pcb' | 'cable' | 'battery' | 'padShell' | 'fan' | 'glass' | 'drive' | 'heatsink' | 'speaker' | 'panel' | 'motor' | 'lens' | 'module' | 'strip' | 'printhead';
export interface PartDef {
  id: string; name: string; shape: PartShape; pos: [number, number, number]; size: [number, number, number];
  out: [number, number, number]; req: string[]; tool: 'driver' | 'spudger' | 'hand' | 'hotair';
  color?: string; sku?: string; fn?: string[]; ghost?: boolean; ry?: number; data?: boolean;
}
export type FaultType = 'component' | 'joint' | 'dirt' | 'trace' | 'loose' | 'module' | 'firmware' | 'calibration';
export interface FaultDef {
  id: string; name: string; type: FaultType; comp?: string; part?: string; trace?: [string, number, string, number];
  symptoms: string[]; fn: string[]; nets?: Record<string, Partial<NetDef>>; amps?: number;
  visual?: string; look?: 'burn' | 'corrosion' | 'crack' | 'bulge' | 'worn'; log?: string; diff: number; hint: string; learn: string[];
}
export interface DeviceDef {
  id: string; name: string; models: string[]; value: number; labor: number; cam: number; unlock: string;
  volts: number; amps: number; boardSku: string; boardReq: string[]; scale: number;
  board: { w: number; d: number; color: string }; parts: PartDef[]; nets: Record<string, NetDef>; comps: CompDef[];
  fns: string[]; faults: FaultDef[]; accent: string; usb: boolean; /** Housing of the devices in gear.ts. */ look?: import('./gear').GearLook;
}
export interface Joint { solder: number; wet: number; damage: number }
export interface CompState { present: boolean; grade: Grade; cond: number; joints: Joint[]; dirt: number }
export interface PartState { off: boolean; cond: number; loose: boolean; grade: Grade }
export interface DeviceState {
  id: string; def: string; model: string; parts: Record<string, PartState>; comps: Record<string, CompState>;
  faults: string[]; traces: Record<string, { broken: boolean; q: number }>; fw: 'ok' | 'corrupt' | 'uncal'; boardGrade: Grade;
  found: string[]; opened: boolean; dataLost: boolean; log: string[]; tested?: TestReport; spent: number; hints: number; jointWork: number[];
}
export interface TestCheck { name: string; group: 'Electrical' | 'Components' | 'Function' | 'Assembly' | 'Reliability'; ok: boolean; score: number; note: string }
export interface TestReport { score: number; band: string; pass: boolean; checks: TestCheck[]; reliability: number; at: number }

/* ---------- Business ---------- */
export type RequestType = 'standard' | 'component' | 'data' | 'replacement' | 'refund';
export interface Look { /** Body type: 0 or 1. Missing in old saves. */ shape?: number; skin: string; hair: string; hairStyle: number; top: string; bottom: string; height: number; build: number; glasses: boolean; beard: boolean; backpack: boolean; voice: number }
export interface Customer {
  id: string; name: string; look: Look; personality: Personality; patience: number; mood: number; visits: number; student: boolean;
  history: { day: number; what: string; score: number }[];
}
export type Personality = 'friendly' | 'impatient' | 'thrifty' | 'technical' | 'anxious' | 'chatty';
export type OrderStatus = 'offered' | 'accepted' | 'done' | 'closed' | 'declined' | 'staff';
export interface Order {
  id: string; customer: string; device: DeviceState; symptom: string[]; budget: number; quote: number; fair: number; deadline: number;
  diff: number; request: RequestType; status: OrderStatus; created: number; attempts: number; explained: boolean; inspected: boolean;
  contract?: string; urgent?: boolean; /** Training device from the repair manual. */ practice?: boolean; /** Used after the repair, so the customer can be shown that it works. */ tried?: boolean; /** Came in through the lockers, so nobody waits at the counter. */ locker?: boolean; parent?: string; outcome?: string; place: 'counter' | 'shelf' | 'bench' | 'carried' | 'gone'; /** The friend holding it or working on it; missing for the host. */ by?: string;
}
export interface Review { id: string; name: string; stars: number; text: string; day: number }
export interface Ledger { day: number; min: number; cat: string; text: string; amount: number }
export interface Delivery { id: string; sku: string; grade: Grade; qty: number; arrives: number; supplier: string }
export interface Employee { id: string; name: string; skill: number; speed: number; focus: 'repair' | 'electronics' | 'printing'; wage: number; order?: string; progress: number; done: number; look: Look }
export interface Contract { id: string; client: string; kind: 'bulk' | 'school' | 'business'; text: string; device?: string; project?: string; qty: number; done: number; failed: number; pay: number; bonus: number; deadline: number; status: 'open' | 'active' | 'complete' | 'failed'; minRep: number }
export interface HistoryEntry { id: string; day: number; kind: 'repair' | 'project' | 'print'; title: string; who: string; faults: string[]; work: string[]; score: number; income: number; expense: number; feedback: string }
export interface MarketEvent { id: string; text: string; kind: 'shortage' | 'delay' | 'sale' | 'complaint' | 'maintenance' | 'urgent'; until: number; sku?: string; supplier?: string }

/* ---------- Projects ---------- */
export interface PlacedPart { id: string; type: string; x: number; y: number; props: Record<string, number> }
export interface Wire { a: string; b: string; color: string; bend?: [number, number] }
export interface Circuit { parts: PlacedPart[]; wires: Wire[] }
export interface ProjectState {
  id: string; template: string; customer?: string; idea: boolean; budget: number; deadline: number; stage: number; created: number;
  asked: string[]; circuit: Circuit; files: Record<string, string>; compiled: boolean; tests: { name: string; ok: boolean; note: string; optional: boolean }[];
  enclosure?: string; assembled: boolean; status: 'offered' | 'active' | 'delivered' | 'declined' | 'showcase'; name: string; contract?: string; spent: number; partsUsed: string[]; helped: boolean; needBox: boolean; challenge?: string;
}

/* ---------- Printing ---------- */
export interface SliceSettings { layer: number; infill: number; walls: number; speed: number; nozzle: number; bed: number; supports: boolean; brim: boolean }
export interface Transform { rx: number; ry: number; rz: number; scale: number; x: number; y: number; /** Copies on one plate, laid out in a grid. */ copies?: number }
export interface ModelMeta { id: string; name: string; tris: number; source: string; inner?: [number, number, number] }
export interface PrintJob {
  id: string; model: string; name: string; filament: string; settings: SliceSettings; transform: Transform; grams: number; minutes: number; layers: number;
  elapsed: number; paused: boolean; status: 'printing' | 'failed' | 'done' | 'cancelled'; failAt: number; failWhy: string; quality: number; dims: [number, number, number]; inner?: [number, number, number]; /** Size of one part when the plate holds several. */ one?: [number, number, number]; pro?: boolean; looked?: boolean;
}
export interface PrintedPart { id: string; name: string; model: string; filament: string; quality: number; dims: [number, number, number]; inner?: [number, number, number]; grams: number; transform: Transform }

/* ---------- Game ---------- */
export interface Placement { x: number; z: number; r: number }
export interface GameState {
  v: number; mode: 'career' | 'sandbox'; difficulty: 'learning' | 'pro'; shop: string; created: number; seed: number;
  day: number; min: number; cash: number; xp: number; level: number; rp: number; rep: number; tier: number; loan: number;
  customers: Record<string, Customer>; orders: Order[]; queue: { customer: string; order?: string; project?: string; kind: 'order' | 'project' | 'pickup' | 'complaint' | 'projectPickup'; since: number }[];
  nextVisit: number; comebacks: { at: number; order: string }[]; bought: Record<string, number>; stock: Record<string, number>; deliveries: Delivery[]; equipment: Record<string, number>; research: string[];
  employees: Employee[]; applicants: Employee[]; contracts: Contract[]; projects: ProjectState[]; models: ModelMeta[]; print?: PrintJob; printed: PrintedPart[];
  ledger: Ledger[]; reviews: Review[]; history: HistoryEntry[]; journal: string[]; milestones: Record<string, number>; events: MarketEvent[];
  stats: { repairs: number; failed: number; pcb: number; projects: number; prints: number; served: number; revenue: number; expenses: number; satisfaction: number[]; joints: number };
  layout: Record<string, Placement>; style: { wall: string; floor: string; light: string; desk: string; decor: string[] };
  /** Three small goals for each day. */ goals?: { day: number; list: { id: string; need: number; from: number; done: boolean }[] }; /** Counters behind the goals. */ tally?: Record<string, number>; /** Devices left in the lockers overnight. */ drops?: { order: string; box: number }[];
  showcase: string[]; filament: string; tutorial: number; drawers: string[]; toasts: { id: string; text: string; kind: 'good' | 'bad' | 'info' }[];
  /** PCB business, store, mail and courses. */ fab: Fab;
}
