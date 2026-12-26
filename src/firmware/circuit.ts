/** Circuit model: part library, netlist extraction and a nodal DC solver. */
import type { Circuit, PlacedPart } from '../sim/types';
import { BOARDS, pinLabel, type BoardSpec } from './boards';
export interface PinDef { n: string; x: number; y: number; /** Label above (-1) or below (1) the pin. */ lab?: number }
export interface PartType { type: string; name: string; sku: string; w: number; h: number; color: string; pins: PinDef[]; props: Record<string, number>; mcu?: boolean; power?: [number, number]; blurb: string }
const row = (names: string, x0: number, y: number, dx = 14): PinDef[] => names.split(' ').map((n, i) => ({ n, x: x0 + i * dx, y }));
const T = (type: string, name: string, sku: string, w: number, h: number, color: string, pins: PinDef[], blurb: string, props: Record<string, number> = {}, x: Partial<PartType> = {}): PartType => ({ type, name, sku, w, h, color, pins, blurb, props, ...x });
/** Lays the pins of a board out in its two rows. */
function mcuPart(b: BoardSpec): PartType {
  const [up, low] = b.rows, n = Math.max(up.length, low.length), pi = b.look.style === 'pi', bit = b.look.style === 'bit', w = pi ? 400 : bit ? 236 : Math.max(136, n * 14 + (b.look.style === 'stick' ? 58 : b.look.style === 'uno' ? 84 : b.look.can ? 140 : 66)), h = pi ? 250 : bit ? 190 : b.look.style === 'uno' ? 130 : 120, x0 = pi ? 40 : bit ? 34 : b.look.can ? 116 : (w - (n - 1) * 14) / 2 + (b.look.style === 'uno' ? 22 : b.look.antenna ? -4 : 8);
  return T(b.id, b.name, b.sku, w, h, b.look.color, [...up.map((k, i) => ({ n: k, x: x0 + i * 14, y: pi ? 34 : 8, lab: pi ? -1 : 1 })), ...low.map((k, i) => ({ n: k, x: x0 + i * 14, y: pi ? 48 : h - 8, lab: pi ? 1 : -1 }))], b.blurb, {}, { mcu: true });
}
export const LED_COLORS = ['red', 'yellow', 'green', 'blue', 'white'];
export const PART_TYPES: Record<string, PartType> = Object.fromEntries([
  T('uno', 'Arduino Uno', 'uno', 252, 130, '#0f6b7d', [...row('GND2 D13 D12 D11 D10 D9 D8 D7 D6 D5 D4 D3 D2', 42, 8), ...row('5V 3V3 GND VIN A0 A1 A2 A3 A4 A5', 70, 122)], '5 V logic. PWM on 3, 5, 6, 9, 10, 11. I2C on A4 (SDA) and A5 (SCL).', {}, { mcu: true }),
  T('esp32', 'ESP32 DevKit', 'esp32', 310, 120, '#24282c', [...row('GND2 D23 D22 D21 D19 D18 D5 D17 D16 D4 D2 D15', 120, 8), ...row('3V3 GND D34 D35 D32 D33 D25 D26 D27 D14 D13 5V', 120, 112)], '3.3 V logic with WiFi. I2C on 21 (SDA) and 22 (SCL). Analog on 32 to 35.', {}, { mcu: true }),
  ...Object.values(BOARDS).filter(b => b.id !== 'uno' && b.id !== 'esp32').map(mcuPart),
  T('led', 'LED', 'p-led', 34, 44, '#b23a30', [{ n: 'A', x: 10, y: 40 }, { n: 'K', x: 24, y: 40 }], 'A is the anode (+), K the cathode. Needs a series resistor.', { color: 0 }),
  T('resistor', 'Resistor', 'p-res', 64, 20, '#c9a66b', [{ n: '1', x: 6, y: 10 }, { n: '2', x: 58, y: 10 }], 'Limits current or divides voltage.', { ohms: 220 }),
  T('cap', 'Capacitor', 'p-cap', 34, 34, '#3a5f8a', [{ n: '+', x: 10, y: 30 }, { n: '-', x: 24, y: 30 }], 'Smooths a supply. No effect on DC levels.', { uf: 100 }),
  T('button', 'Push button', 'p-button', 40, 34, '#3c4348', [{ n: '1', x: 8, y: 30 }, { n: '2', x: 32, y: 30 }], 'Connects 1 and 2 while pressed.'),
  T('pot', 'Potentiometer', 'p-pot', 50, 50, '#3f6ea8', [{ n: 'VCC', x: 10, y: 46 }, { n: 'OUT', x: 25, y: 46 }, { n: 'GND', x: 40, y: 46 }], 'A 10k adjustable divider.', { pos: 50, ch: 0 }),
  T('ldr', 'Light sensor (LDR)', 'p-ldr', 34, 38, '#a55b35', [{ n: '1', x: 10, y: 34 }, { n: '2', x: 24, y: 34 }], 'Resistance falls as light rises. Use it in a divider.'),
  T('dht', 'DHT22', 'p-dht', 50, 58, '#e4e4de', [{ n: 'VCC', x: 10, y: 54 }, { n: 'DATA', x: 25, y: 54 }, { n: 'GND', x: 40, y: 54 }], 'Temperature and humidity.', {}, { power: [3, 5.6] }),
  T('sonar', 'HC-SR04', 'p-sonar', 78, 44, '#2f66a0', [{ n: 'VCC', x: 16, y: 40 }, { n: 'TRIG', x: 32, y: 40 }, { n: 'ECHO', x: 48, y: 40 }, { n: 'GND', x: 64, y: 40 }], 'Ultrasonic distance. Needs 5 V.', {}, { power: [4.5, 5.6] }),
  T('pir', 'PIR motion', 'p-pir', 50, 50, '#e8e5da', [{ n: 'VCC', x: 10, y: 46 }, { n: 'OUT', x: 25, y: 46 }, { n: 'GND', x: 40, y: 46 }], 'OUT goes HIGH on motion. Needs 5 V.', {}, { power: [4.5, 12] }),
  T('soil', 'Soil moisture', 'p-soil', 50, 56, '#23282c', [{ n: 'VCC', x: 10, y: 8 }, { n: 'AO', x: 25, y: 8 }, { n: 'GND', x: 40, y: 8 }], 'Analog out rises with moisture, up to VCC.', {}, { power: [3, 5.6] }),
  T('lcd', 'LCD 16x2 (I2C)', 'p-lcd', 150, 62, '#2c5b34', [{ n: 'GND', x: 14, y: 8 }, { n: 'VCC', x: 30, y: 8 }, { n: 'SDA', x: 46, y: 8 }, { n: 'SCL', x: 62, y: 8 }], 'Two lines of text at address 0x27. Needs 5 V.', {}, { power: [4.5, 5.6] }),
  T('servo', 'Servo', 'p-servo', 64, 50, '#3a6fb0', [{ n: 'GND', x: 16, y: 46 }, { n: 'VCC', x: 32, y: 46 }, { n: 'SIG', x: 48, y: 46 }], 'Moves to 0 to 180 degrees.', { joint: 0 }, { power: [4.5, 6.5] }),
  T('motor', 'DC gear motor', 'p-motor', 60, 44, '#d8b13a', [{ n: 'A', x: 18, y: 40 }, { n: 'B', x: 42, y: 40 }], 'Forward when A is more positive than B.', { side: 0 }),
  T('l298n', 'L298N driver', 'p-driver', 130, 90, '#a8302b', [...row('OUT1 OUT2 OUT3 OUT4', 24, 8, 27), ...row('12V GND 5V', 12, 82, 15), ...row('ENA IN1 IN2 IN3 IN4 ENB', 54, 82, 13)], 'Dual H-bridge. An open ENA or ENB counts as enabled.'),
  T('relay', 'Relay module', 'p-relay', 76, 54, '#2456a8', [...row('VCC GND IN', 10, 50, 15), ...row('COM NO NC', 34, 8, 15)], 'IN high connects COM to NO.', {}, { power: [4.5, 5.6] }),
  T('buzzer', 'Buzzer', 'p-buzzer', 40, 42, '#1a1d20', [{ n: '+', x: 12, y: 38 }, { n: '-', x: 28, y: 38 }], 'Drive it HIGH or use tone().'),
  T('pump', 'Water pump', 'p-pump', 56, 46, '#4f7f94', [{ n: '+', x: 16, y: 42 }, { n: '-', x: 40, y: 42 }], '5 V pump. Too much current for a GPIO pin.'),
  T('battery', 'Battery 7.4 V', 'p-batt', 84, 46, '#2f3a34', [{ n: '+', x: 20, y: 8 }, { n: '-', x: 64, y: 8 }], 'Power for motors. Share its ground with the board.'),
].map(p => [p.type, p]));
/** Not offered in the student project palette; used for boards made in the PCB designer. */
Object.defineProperty(PART_TYPES, 'oled', { enumerable: false, value: { ...PART_TYPES.lcd, type: 'oled', name: 'OLED display', w: 96, power: [3, 5.6] } });
export const newPart = (type: string, x: number, y: number, id: string, props: Record<string, number> = {}): PlacedPart => ({ id, type, x, y, props: { ...PART_TYPES[type].props, ...props } });

/* ---------- Netlist ---------- */
export interface Netlist { node: (pin: string) => number; count: number; members: string[][]; wired: Set<string> }
export function netlist(c: Circuit): Netlist {
  const parent = new Map<string, string>();
  const f = (x: string): string => { const p = parent.get(x) ?? x; if (p === x) return x; const r = f(p); parent.set(x, r); return r; };
  const u = (a: string, b: string) => { const x = f(a), y = f(b); if (x !== y) parent.set(x, y); };
  const wired = new Set<string>();
  for (const w of c.wires) { u(w.a, w.b); wired.add(w.a); wired.add(w.b); }
  const mcu = c.parts.find(p => PART_TYPES[p.type]?.mcu); if (mcu) for (const p of PART_TYPES[mcu.type].pins) if (pinLabel(p.n) !== p.n) u(`${mcu.id}.${pinLabel(p.n)}`, `${mcu.id}.${p.n}`);
  const ids = new Map<string, number>(), members: string[][] = [];
  const add = (r: string) => { if (!ids.has(r)) { ids.set(r, members.length); members.push([]); } return ids.get(r)!; };
  add(mcu ? f(`${mcu.id}.GND`) : '__gnd');
  for (const p of c.parts) for (const pin of PART_TYPES[p.type].pins) { const k = `${p.id}.${pin.n}`; members[add(f(k))].push(k); }
  return { node: k => ids.get(f(k)) ?? -1, count: members.length, members, wired };
}

/* ---------- Solver ---------- */
/** Linear element between nodes a and b: conductance g plus a source current i flowing into a and out of b. */
export interface Elem { a: number; b: number; g: number; i: number }
export interface Diode { a: number; b: number; vf: number; rs: number; on: boolean; current: number }
export function solve(n: number, elems: Elem[], diodes: Diode[]): Float64Array {
  const size = n - 1; let v = new Float64Array(n);
  for (const d of diodes) d.on = false;
  for (let iter = 0; iter < 24; iter++) {
    const m = Array.from({ length: size }, () => new Float64Array(size + 1));
    for (let k = 0; k < size; k++) m[k][k] = 1e-8;
    const st = (a: number, b: number, g: number, i: number) => { if (a > 0) { m[a - 1][a - 1] += g; m[a - 1][size] += i; } if (b > 0) { m[b - 1][b - 1] += g; m[b - 1][size] -= i; } if (a > 0 && b > 0) { m[a - 1][b - 1] -= g; m[b - 1][a - 1] -= g; } };
    for (const e of elems) st(e.a, e.b, e.g, e.i);
    for (const d of diodes) if (d.on) st(d.a, d.b, 1 / d.rs, d.vf / d.rs);
    for (let c = 0; c < size; c++) {
      let p = c; for (let r = c + 1; r < size; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
      [m[c], m[p]] = [m[p], m[c]]; const pv = m[c][c]; if (Math.abs(pv) < 1e-14) continue;
      for (let r = c + 1; r < size; r++) { const k = m[r][c] / pv; if (k) for (let q = c; q <= size; q++) m[r][q] -= k * m[c][q]; }
    }
    v = new Float64Array(n);
    for (let r = size - 1; r >= 0; r--) { let s = m[r][size]; for (let q = r + 1; q < size; q++) s -= m[r][q] * v[q + 1]; v[r + 1] = Math.abs(m[r][r]) < 1e-14 ? 0 : s / m[r][r]; }
    let changed = false;
    for (const d of diodes) { const x = v[d.a] - v[d.b]; d.current = d.on ? (x - d.vf) / d.rs : 0; const on = d.on ? d.current > -1e-9 : x > d.vf; if (on !== d.on) { d.on = on; changed = true; if (!on) d.current = 0; } }
    if (!changed) break;
  }
  return v;
}
