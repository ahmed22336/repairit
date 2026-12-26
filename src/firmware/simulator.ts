/** Couples compiled firmware to the circuit solver and a small physical world, in virtual time. */
import { clamp, mulberry, type Rng } from '../core/rng';
import type { Circuit, PlacedPart } from '../sim/types';
import { LED_COLORS, netlist, PART_TYPES, solve, type Diode, type Elem, type Netlist } from './circuit';
import { BOARDS, canPwm, pinName, type BoardSpec } from './boards';
import { compile, RuntimeFault, type Board, type Diag, type Hw, type Program } from './compiler';

export interface World { light: number; temp: number; hum: number; distance: number; motion: boolean; moisture: number; buttons: Record<string, boolean>; pots: Record<string, number>; wifi: boolean; arena?: Arena }
export interface Arena { w: number; h: number; walls: { x: number; y: number; w: number; h: number }[]; x: number; y: number; a: number; crashed: boolean; travelled: number }
export const world = (o: Partial<World> = {}): World => ({ light: 60, temp: 22, hum: 45, distance: 150, motion: false, moisture: 50, buttons: {}, pots: {}, wifi: true, ...o });
export interface Frame { t: number; parts: Record<string, number>; lcd: string[]; robot?: { x: number; y: number; a: number; crashed: boolean }; world: { light: number; temp: number; hum: number; distance: number; motion: boolean; moisture: number }; s: number }
export type Scenario = (t: number, w: World) => void;
export const boardOf = (c: Circuit): Board | null => { const m = c.parts.find(p => PART_TYPES[p.type]?.mcu); return m ? (m.type as Board) : null; };

export class Simulation implements Hw {
  frames: Frame[] = []; serialOut = ''; serialTotal = 0; issues: string[] = []; fault: string | null = null; faultLine = 0; burnt = new Set<string>();
  volts: Float64Array = new Float64Array(1); led: Record<string, number> = {}; private servo: Record<string, number> = {};
  private t = 0; private nl: Netlist; private mcu: PlacedPart; private board: Board; private spec: BoardSpec; private vcc: number; private mode: number[] = []; private out: number[] = []; private tones: Record<number, number> = {}; private rise: Record<number, number> = {};
  private echoReady: Record<string, number> = {}; private objs: { cls: string; a: any[]; pin: number; angle: number; text: string[]; cx: number; cy: number; on: boolean }[] = []; private dirty = true; private worldSeen = ''; private lastFrame = -1e9; private lastPhys = 0; private r: Rng; private input = ''; private program: Program | null = null; private key = ''; private wifiAt = -1;
  constructor(public circuit: Circuit, public world: World, private scenario?: Scenario, seed = 7, private frameUs = 20000) {
    this.nl = netlist(circuit); this.mcu = circuit.parts.find(p => PART_TYPES[p.type]?.mcu)!; this.board = this.mcu.type as Board; this.spec = BOARDS[this.board]; this.vcc = this.spec.vcc; this.r = mulberry(seed);
  }
  start(p: Program) { this.program = p; try { this.scenario?.(0, this.world); p.setup(); } catch (e) { this.crash(e); } }
  /** Run loop() until virtual time reaches `seconds`. */
  runTo(seconds: number, hostBudgetMs = 8000) {
    const t0 = performance.now(), end = seconds * 1e6;
    try { while (!this.fault && this.t < end) { const b = this.t; this.program!.loop(); if (this.t - b < 20) this.advance(20); if (performance.now() - t0 > hostBudgetMs) { this.issue('Simulation stopped early: the program runs too slowly.'); break; } } } catch (e) { this.crash(e); }
  }
  private crash(e: unknown) { if (e instanceof RuntimeFault) { this.fault = e.message; this.faultLine = e.line; { const m = `\r\n[runtime] line ${e.line}: ${e.message}\r\n`; this.serialOut += m; this.serialTotal += m.length; this.frames.push(this.frame()); } } else throw e; }
  issue(s: string) { if (!this.issues.includes(s) && this.issues.length < 20) this.issues.push(s); }
  send(s: string) { this.input += s; }

  /* ---- Hw ---- */
  now() { return this.t; }
  advance(us: number) {
    const end = this.t + us;
    if (us > 120e6) throw new RuntimeFault('Watchdog reset: a single delay longer than two minutes', 0);
    while (this.t < end) { const next = Math.min(end, this.lastPhys + 10000); this.t = next; if (next >= this.lastPhys + 10000) this.physics(); }
  }
  private chk(p: number) { const n = this.pinName(p); if (p !== this.spec.led && !PART_TYPES[this.mcu.type].pins.some(x => x.n === n)) this.issue(`Pin ${p} does not exist on this board or is not broken out.`); return p; }
  private pinName(p: number) { return pinName(this.board, p); }
  private node(p: number) { return this.nl.node(`${this.mcu.id}.${this.pinName(p)}`); }
  pinMode(p: number, m: number) { this.chk(p); if (this.spec.inputOnly?.includes(this.pinName(p)) && m !== 0) this.issue(`Pin ${this.pinName(p)} is input-only on the ${this.spec.name}.`); this.mode[p] = m; this.dirty = true; }
  digitalWrite(p: number, v: number) {
    this.chk(p); if (this.mode[p] !== 1) this.issue(`digitalWrite(${p}) without pinMode(${p}, OUTPUT): the pin is not driven.`);
    if ((this.out[p] ?? 0) !== v) { this.out[p] = v; this.dirty = true; delete this.tones[p]; }
    if (v) this.rise[p] = this.t; else if (this.rise[p] !== undefined && this.mode[p] === 1) { const w = this.t - this.rise[p]; delete this.rise[p]; if (w >= 9) for (const s of this.parts('sonar')) if (this.node(p) >= 0 && this.nl.node(`${s.id}.TRIG`) === this.node(p) && this.powered(s)) this.echoReady[s.id] = this.t; }
  }
  digitalRead(p: number) { this.chk(p); if (this.mode[p] === 1) return this.out[p] ? 1 : 0; const v = this.read(p); return v === null ? (this.r() > 0.5 ? 1 : 0) : v > this.vcc * 0.5 ? 1 : 0; }
  analogWrite(p: number, v: number) {
    this.chk(p); if (!canPwm(this.board, this.pinName(p))) { this.issue(`Pin ${this.pinName(p)} has no PWM on the ${this.spec.name}: analogWrite only switches it fully on or off.`); v = v >= 128 ? 255 : 0; }
    this.mode[p] = 1; const d = clamp(v / 255); if (this.out[p] !== d) { this.out[p] = d; this.dirty = true; }
  }
  analogRead(p: number) { if (this.spec.num.A0 === 14 && p < 8) p += 14; if (this.spec.num.A0 === 54 && p < 16) p += 54; this.chk(p); if (!this.spec.analog.includes(this.pinName(p)) && !(this.board === 'esp32' && (p === 36 || p === 39))) { this.issue(this.spec.analog.length ? `Pin ${this.pinName(p)} is not an analog input.` : `The ${this.spec.name} has no analog inputs. Use a converter chip or another board.`); return 0; } const mx = this.spec.adc, v = this.read(p); return Math.round(clamp((v === null ? this.r() * this.vcc : v) / this.vcc + (this.r() - 0.5) * 0.003) * mx); }
  /** Node voltage, or null when nothing defines the level (a floating input). */
  private read(p: number): number | null {
    this.settle(); const n = this.node(p); if (n < 0) return null; const k = `${this.mcu.id}.${this.pinName(p)}`;
    if (n !== 0 && this.mode[p] !== 2 && (!this.nl.wired.has(k) || (this.gsum[n] ?? 0) < 1e-6)) { this.issue(`${this.pinName(p)} is read but floating. Wire it, or add a pull-up or pull-down.`); return null; }
    return this.volts[n];
  }
  pulseIn(p: number, level: number, timeout: number) {
    this.chk(p); const me = this.node(p), via = (q: PlacedPart) => { const e = this.nl.node(`${q.id}.ECHO`); if (me <= 0) return false; if (e === me) { if (this.vcc < 4) this.issue('ECHO gives 5 V, but this board only stands 3.3 V. Put a resistor divider in between.'); return true; } return this.parts('resistor').some(r => { const a = this.nl.node(`${r.id}.1`), b = this.nl.node(`${r.id}.2`); return (a === e && b === me) || (b === e && a === me); }); }, s = this.parts('sonar').find(via);
    if (s && level === 1 && this.powered(s) && this.echoReady[s.id] !== undefined && this.t - this.echoReady[s.id] < 30000) { delete this.echoReady[s.id]; const d = this.distance(), us = Math.round(d * 58.2 * (1 + (this.r() - 0.5) * 0.01)); this.advance(450 + us); return d > 400 || us > timeout ? 0 : us; }
    this.issue(s ? (this.powered(s) ? 'pulseIn() got no echo: send a 10 microsecond pulse on TRIG first.' : 'The distance sensor has no 5 V supply.') : `pulseIn(${p}): no signal on this pin.`); this.advance(Math.min(timeout, 1e6)); return 0;
  }
  tone(p: number, f: number, ms: number) { this.chk(p); this.mode[p] = 1; this.tones[p] = f; this.out[p] = 0.5; this.dirty = true; if (ms > 0) this.toneOff[p] = this.t + ms * 1000; else delete this.toneOff[p]; }
  private toneOff: Record<number, number> = {};
  noTone(p: number) { delete this.tones[p]; delete this.toneOff[p]; this.out[p] = 0; this.dirty = true; }
  serial(s: string) { if (!this.serialOn) this.issue('Serial.print() before Serial.begin(): nothing is sent.'); else { this.serialOut += s; this.serialTotal += s.length; if (this.serialOut.length > 24000) this.serialOut = this.serialOut.slice(-16000); } }
  private serialOn = false;
  serialRead() { if (!this.input) return -1; const c = this.input.charCodeAt(0); this.input = this.input.slice(1); return c; }
  serialAvailable() { return this.input.length; }
  lib(cls: string, id: number, m: string, a: any[]): any {
    if (cls === 'Serial') { if (m === 'begin') this.serialOn = true; return 0; }
    if (cls === 'WiFi') { if (m === 'begin') { this.wifiAt = this.t; return 6; } const on = this.wifiAt >= 0 && this.t - this.wifiAt > 1.2e6 && this.world.wifi; return m === 'status' ? (on ? 3 : 6) : m === 'localIP' ? (on ? '192.168.1.42' : '0.0.0.0') : m === 'RSSI' ? -58 : 0; }
    if (cls === 'Wire') return 0;
    if (m === 'new') { this.objs[id] = { cls, a, pin: cls === 'DHT' ? a[0] : -1, angle: 90, text: ['', ''], cx: 0, cy: 0, on: false }; return 0; }
    const o = this.objs[id];
    if (cls === 'Servo') { if (m === 'attach') { o.pin = this.chk(a[0]); this.mode[o.pin] = 1; } else if (m === 'detach') o.pin = -1; else if (m === 'attached') return +(o.pin >= 0); else if (m === 'read') return o.angle; else if (m === 'write' || m === 'writeMicroseconds') { o.angle = clamp(m === 'write' ? a[0] : (a[0] - 544) / 10.3, 0, 180); if (o.pin < 0) this.issue('Servo.write() before attach(): the servo gets no signal.'); } return 0; }
    if (cls === 'DHT') { if (m === 'begin') { o.on = true; return 0; } const s = this.parts('dht').find(q => this.nl.node(`${q.id}.DATA`) === this.node(o.pin) && this.node(o.pin) > 0); if (!o.on || !s || !this.powered(s)) { this.issue(!o.on ? 'dht.begin() was never called.' : s ? 'The DHT22 has no supply voltage.' : `No DHT22 data line on pin ${o.pin}.`); return NaN; } this.advance(4000); const n = (this.r() - 0.5) * 0.2; return m === 'readTemperature' ? Math.round((this.world.temp + n) * 10) / 10 : Math.round((this.world.hum + n) * 10) / 10; }
    if (cls === 'LiquidCrystal_I2C') {
      if (m === 'init' || m === 'begin') { o.on = true; if (a.length === 0 || m === 'begin') o.text = ['', '']; if (Number(o.a[0]) !== 0x27) this.issue(`The LCD answers at 0x27, not 0x${Number(o.a[0]).toString(16)}.`); this.advance(1000); }
      else if (m === 'clear') { o.text = ['', '']; o.cx = o.cy = 0; this.advance(2000); } else if (m === 'home') { o.cx = o.cy = 0; } else if (m === 'setCursor') { o.cx = clamp(a[0], 0, 39); o.cy = clamp(a[1], 0, 1); }
      else if (m === 'print' || m === 'write') { if (!o.on) this.issue('lcd.init() was never called.'); const s = String(m === 'write' ? String.fromCharCode(a[0]) : a[0]), l = (o.text[o.cy] ?? '').padEnd(o.cx, ' '); o.text[o.cy] = l.slice(0, o.cx) + s + l.slice(o.cx + s.length); o.cx += s.length; this.advance(s.length * 300); }
    }
    return 0;
  }

  /* ---- Electrical ---- */
  private parts(t: string) { return this.circuit.parts.filter(p => p.type === t); }
  private pv(p: PlacedPart, n: string) { return this.volts[this.nl.node(`${p.id}.${n}`)] ?? 0; }
  private wiredPin(p: PlacedPart, n: string) { return this.nl.wired.has(`${p.id}.${n}`); }
  powered(p: PlacedPart): boolean { this.settle(); const [lo, hi] = PART_TYPES[p.type].power ?? [0, 99]; if (this.burnt.has(p.id)) return false; const v = this.pv(p, 'VCC') - this.pv(p, 'GND'); if (v > hi + 0.6) { this.burnt.add(p.id); this.issue(`${PART_TYPES[p.type].name} destroyed: ${v.toFixed(1)} V on a ${hi.toFixed(0)} V part.`); return false; } return v >= lo - 0.15; }
  private gsum: number[] = [];
  private settle() {
    if (!this.dirty) return; this.dirty = false;
    // Modules feed back into the network (relay contacts, driver outputs), so iterate a few times.
    for (let i = 0; i < 4; i++) { const k = this.build(); if (i > 0 && k === this.key) break; this.key = k; }
  }
  private build(): string {
    const e: Elem[] = [], d: (Diode & { id: string })[] = [], N = (p: PlacedPart, n: string) => this.nl.node(`${p.id}.${n}`), prev = this.volts, V = (n: number) => prev[n] ?? 0;
    const R = (a: number, b: number, r: number) => { if (a !== b) e.push({ a, b, g: 1 / r, i: 0 }); }, src = (a: number, b: number, v: number, r: number) => { if (a !== b) e.push({ a, b, g: 1 / r, i: v / r }); };
    const m = this.mcu, rail: { n: string; v: number; r: number; max: number }[] = this.spec.rails.map(([n, v]) => v > 4 ? { n, v, r: 0.08, max: 1.5 } : { n, v, r: 0.15, max: 0.6 });
    for (const r of rail) { const n = N(m, r.n); if (n === 0) this.issue(`Short circuit: ${r.n} is wired straight to GND.`); else src(n, 0, r.v, r.r); }
    const gpio: { p: number; n: number; v: number }[] = [];
    this.mode.forEach((md, p) => { const n = this.node(p); if (n <= 0) return; if (md === 1) { gpio.push({ p, n, v: (this.out[p] ?? 0) * this.vcc }); } else if (md === 2) src(n, 0, this.vcc, 35000); });
    for (const p of this.circuit.parts) switch (p.type) {
      case 'resistor': R(N(p, '1'), N(p, '2'), Math.max(1, p.props.ohms)); break;
      case 'button': R(N(p, '1'), N(p, '2'), this.world.buttons[p.id] ? 0.2 : 1e10); break;
      case 'pot': { const x = clamp((this.world.pots[p.id] ?? p.props.pos) / 100, 0.001, 0.999); R(N(p, 'VCC'), N(p, 'OUT'), 10000 * (1 - x) + 5); R(N(p, 'OUT'), N(p, 'GND'), 10000 * x + 5); break; }
      case 'ldr': R(N(p, '1'), N(p, '2'), 400 + 90000 * Math.pow(1 - clamp(this.world.light / 100), 3)); break;
      case 'led': if (!this.burnt.has(p.id) && N(p, 'A') !== N(p, 'K')) d.push({ id: p.id, a: N(p, 'A'), b: N(p, 'K'), vf: p.props.color >= 3 ? 2.9 : 1.9, rs: 10, on: false, current: 0 }); break;
      case 'motor': R(N(p, 'A'), N(p, 'B'), 14); break; case 'pump': R(N(p, '+'), N(p, '-'), 25); break; case 'buzzer': R(N(p, '+'), N(p, '-'), 160); break;
      case 'battery': src(N(p, '+'), N(p, '-'), 7.4, 0.15); if (N(p, '+') === N(p, '-')) this.issue('Short circuit across the battery.'); break;
      case 'dht': case 'sonar': case 'pir': case 'soil': case 'lcd': case 'oled': case 'servo': case 'relay': {
        R(N(p, 'VCC'), N(p, 'GND'), 900); const vg = V(N(p, 'GND')), v = V(N(p, 'VCC')) - vg, [lo, hi] = PART_TYPES[p.type].power!, on = v >= lo - 0.15 && v <= hi + 0.6 && !this.burnt.has(p.id);
        if (p.type === 'dht' && on) src(N(p, 'DATA'), N(p, 'GND'), v, 10000); if (p.type === 'pir' && on) src(N(p, 'OUT'), N(p, 'GND'), this.world.motion ? 3.3 : 0, 1000); if (p.type === 'soil' && on) src(N(p, 'AO'), N(p, 'GND'), v * clamp(this.world.moisture / 100) * 0.96, 1000);
        if (p.type === 'sonar' && on) src(N(p, 'ECHO'), N(p, 'GND'), 0, 1000);
        if (p.type === 'relay') { const act = on && V(N(p, 'IN')) - vg > 2; R(N(p, 'IN'), N(p, 'GND'), 20000); R(N(p, 'COM'), N(p, 'NO'), act ? 0.05 : 1e10); R(N(p, 'COM'), N(p, 'NC'), act ? 1e10 : 0.05); this.led[p.id] = act ? 1 : 0; } break;
      }
      case 'l298n': { const g = N(p, 'GND'), vg = V(g), vs = V(N(p, '12V')) - vg, on = vs > 5; for (const [en, i1, i2, o1, o2] of [['ENA', 'IN1', 'IN2', 'OUT1', 'OUT2'], ['ENB', 'IN3', 'IN4', 'OUT3', 'OUT4']]) { const e0 = this.wiredPin(p, en) ? clamp((V(N(p, en)) - vg) / this.vcc) : 1; for (const [i, o] of [[i1, o1], [i2, o2]]) { R(N(p, i), g, 20000); if (on && e0 > 0.02) src(N(p, o), g, V(N(p, i)) - vg > 2.3 ? (vs - 1.6) * e0 : 0, 1.2); } if (this.wiredPin(p, en)) R(N(p, en), g, 20000); } break; }
    }
    // PWM pins are fully on for part of each cycle, so solve every phase and average. An LED then dims the way a real one does.
    const duty = gpio.map(q => q.v / this.vcc), cuts = [...new Set([0, 1, ...duty])].sort((a, b) => a - b), sum = new Float64Array(this.nl.count), amps = d.map(() => 0);
    for (let i = 1; i < cuts.length; i++) { const w = cuts[i] - cuts[i - 1], v = solve(this.nl.count, [...e, ...gpio.map((q, k) => ({ a: q.n, b: 0, g: 1 / 25, i: duty[k] >= cuts[i] ? this.vcc / 25 : 0 }))], d); v.forEach((x, k) => { sum[k] += x * w; }); d.forEach((x, k) => { amps[k] += x.current * w; }); }
    d.forEach((x, k) => { x.current = amps[k]; }); for (const q of gpio) e.push({ a: q.n, b: 0, g: 1 / 25, i: 0 }); this.volts = sum; this.gsum = []; for (const x of e) { this.gsum[x.a] = (this.gsum[x.a] ?? 0) + x.g; this.gsum[x.b] = (this.gsum[x.b] ?? 0) + x.g; }
    for (const x of d) { const mA = x.current * 1000; this.led[x.id] = clamp(mA / 12); if (mA > 45 && !this.burnt.has(x.id)) { this.burnt.add(x.id); this.led[x.id] = 0; this.dirty = true; this.issue(`LED burnt out: ${mA.toFixed(0)} mA. Add a series resistor.`); } }
    for (const q of gpio) { const mA = Math.abs(q.v - this.volts[q.n]) / 25 * 1000; if (mA > 42) this.issue(`Pin ${this.pinName(q.p)} is overloaded (${mA.toFixed(0)} mA). Use a relay or driver for this load.`); }
    for (const r of rail) { const n = N(m, r.n); if (n > 0 && (r.v - this.volts[n]) / r.r > r.max) this.issue(`The ${r.n} rail is overloaded. Check for a short circuit.`); }
    return Array.from(this.volts, x => x.toFixed(2)).join();
  }

  /* ---- Physical world ---- */
  distance(): number {
    const a = this.world.arena; if (!a) return this.world.distance;
    const sx = a.x + Math.cos(a.a) * 9, sy = a.y + Math.sin(a.a) * 9; let best = 400;
    for (const off of [-0.26, -0.13, 0, 0.13, 0.26]) { const dx = Math.cos(a.a + off), dy = Math.sin(a.a + off); for (let d = 0; d < best; d += 1) { const x = sx + dx * d, y = sy + dy * d; if (x < 0 || y < 0 || x > a.w || y > a.h || a.walls.some(w => x > w.x && x < w.x + w.w && y > w.y && y < w.y + w.h)) { best = d; break; } } }
    return Math.max(2, best);
  }
  private physics() {
    const dt = (this.t - this.lastPhys) / 1e6; this.lastPhys = this.t;
    this.scenario?.(this.t / 1e6, this.world); const w0 = this.world, seen = `${w0.light},${w0.motion},${w0.moisture},${JSON.stringify(w0.buttons)},${JSON.stringify(w0.pots)}`; if (seen !== this.worldSeen) { this.worldSeen = seen; this.dirty = true; } // also catches changes the player makes by hand
    for (const [p, end] of Object.entries(this.toneOff)) if (this.t >= end) this.noTone(+p);
    this.settle();
    for (const s of this.parts('servo')) { const o = this.objs.find(q => q?.cls === 'Servo' && q.pin >= 0 && this.node(q.pin) === this.nl.node(`${s.id}.SIG`) && this.node(q.pin) > 0), c = this.servo[s.id] ?? 90; if (o && this.powered(s)) this.servo[s.id] = c + clamp(o.angle - c, -400 * dt, 400 * dt); else this.servo[s.id] = c; }
    const a = this.world.arena;
    if (a && !a.crashed) {
      const sp = (side: number) => this.parts('motor').filter(m => m.props.side === side).reduce((_, m) => { const v = this.pv(m, 'A') - this.pv(m, 'B'); return Math.abs(v) < 0.9 ? 0 : v * 6; }, 0), l = sp(0), r = sp(1);
      const v = (l + r) / 2, w = (l - r) / 14; a.a += w * dt; const nx = a.x + Math.cos(a.a) * v * dt, ny = a.y + Math.sin(a.a) * v * dt; a.travelled += Math.abs(v) * dt;
      const R = 7; if (nx < R || ny < R || nx > a.w - R || ny > a.h - R || a.walls.some(q => nx > q.x - R && nx < q.x + q.w + R && ny > q.y - R && ny < q.y + q.h + R)) a.crashed = true; else { a.x = nx; a.y = ny; }
    }
    if (this.world.moisture < 100) for (const p of this.parts('pump')) if (this.pv(p, '+') - this.pv(p, '-') > 3) { this.world.moisture = Math.min(100, this.world.moisture + 6 * dt); this.dirty = true; }
    if (this.t - this.lastFrame >= this.frameUs) { this.lastFrame = this.t; this.frames.push(this.frame()); }
  }
  private frame(): Frame {
    const parts: Record<string, number> = {}; let lcd: string[] = []; { const l = this.spec.led, on = l >= 0 && this.mode[l] === 1 ? this.out[l] ?? 0 : -1; parts[this.mcu.id] = on < 0 ? 0 : this.board === 'bluepill' ? 1 - on : on; }
    for (const p of this.circuit.parts) switch (p.type) {
      case 'led': parts[p.id] = this.burnt.has(p.id) ? -1 : this.led[p.id] ?? 0; break; case 'relay': parts[p.id] = this.led[p.id] ?? 0; break; case 'servo': parts[p.id] = this.servo[p.id] ?? 90; break; case 'motor': parts[p.id] = this.pv(p, 'A') - this.pv(p, 'B'); break;
      case 'pump': parts[p.id] = this.pv(p, '+') - this.pv(p, '-') > 3 ? 1 : 0; break; case 'buzzer': parts[p.id] = this.pv(p, '+') - this.pv(p, '-') > 1.2 ? 1 : 0; break;
      case 'lcd': case 'oled': { const { sda, scl } = this.spec, o = this.objs.find(q => q?.cls === 'LiquidCrystal_I2C' && q.on), ok = this.nl.node(`${p.id}.SDA`) === this.nl.node(`${this.mcu.id}.${sda}`) && this.nl.node(`${p.id}.SCL`) === this.nl.node(`${this.mcu.id}.${scl}`); if (!ok && o) this.issue(`LCD not found on I2C. SDA belongs on ${sda} and SCL on ${scl}.`); if (ok && o && Number(o.a[0]) === 0x27 && this.powered(p)) lcd = o.text.map(s => s.slice(0, 16)); parts[p.id] = lcd.length ? 1 : 0; break; }
      default: if (PART_TYPES[p.type].power) this.powered(p);
    }
    const w = this.world, a = w.arena; return { t: this.t / 1e6, parts, lcd, robot: a ? { x: a.x, y: a.y, a: a.a, crashed: a.crashed } : undefined, world: { light: w.light, temp: w.temp, hum: w.hum, distance: a ? this.distance() : w.distance, motion: w.motion, moisture: w.moisture }, s: this.serialTotal };
  }
}
/** Convenience runner used by project tests and automated tests. */
export function simulate(files: Record<string, string>, c: Circuit, seconds: number, w: World, sc?: Scenario): { sim: Simulation | null; diags: Diag[] } {
  const b = boardOf(c); if (!b) return { sim: null, diags: [{ file: 'main.ino', line: 1, col: 1, sev: 'error', msg: 'There is no microcontroller board in the circuit.' }] };
  const p = compile(files, b); if (!p.ok) return { sim: null, diags: p.diags };
  const sim = new Simulation(c, w, sc); sim.start(p.instantiate(sim)); if (!sim.fault) sim.runTo(seconds); return { sim, diags: p.diags };
}
export const ledByColor = (c: Circuit, color: string) => c.parts.find(p => p.type === 'led' && LED_COLORS[p.props.color] === color)?.id;
