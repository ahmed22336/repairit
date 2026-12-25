/**
 * A small, safe C++ subset compiler for Arduino-style sketches.
 * Source -> tokens -> typed closures. Player code never reaches eval() or the host: it can only call the Hw interface below.
 */
export type Board = 'uno' | 'esp32';
export interface Hw {
  now(): number; advance(us: number): void;
  pinMode(p: number, m: number): void; digitalWrite(p: number, v: number): void; digitalRead(p: number): number;
  analogWrite(p: number, v: number): void; analogRead(p: number): number; pulseIn(p: number, level: number, timeout: number): number;
  tone(p: number, f: number, ms: number): void; noTone(p: number): void; serial(s: string): void; serialRead(): number; serialAvailable(): number;
  lib(cls: string, id: number, method: string, args: any[]): any;
}
export interface Diag { file: string; line: number; col: number; msg: string; sev: 'error' | 'warning' }
export class RuntimeFault extends Error { constructor(msg: string, public line: number) { super(msg); } }
export interface Program { setup(): void; loop(): void; bytes: number; ram: number }
export type Compiled = { ok: true; diags: Diag[]; bytes: number; ram: number; instantiate: (hw: Hw) => Program } | { ok: false; diags: Diag[] };

type Tok = { k: 'id' | 'num' | 'str' | 'chr' | 'op' | 'eof'; v: string; n?: number; f?: boolean; file: string; line: number; col: number };
class Bail extends Error {}
const OPS = ['<<=', '>>=', '...', '==', '!=', '<=', '>=', '&&', '||', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<', '>>', '->', '::', '+', '-', '*', '/', '%', '=', '<', '>', '!', '&', '|', '^', '~', '?', ':', ';', ',', '.', '(', ')', '{', '}', '[', ']'];
const LIBS: Record<string, string[]> = { 'Servo.h': ['Servo'], 'ESP32Servo.h': ['Servo'], 'DHT.h': ['DHT'], 'LiquidCrystal_I2C.h': ['LiquidCrystal_I2C'], 'WiFi.h': ['WiFi'], 'Wire.h': ['Wire'], 'Arduino.h': [] };
const TYPES: Record<string, string> = { void: 'void', bool: 'bool', boolean: 'bool', char: 'char', byte: 'byte', uint8_t: 'byte', int: 'int', short: 'i16', int16_t: 'i16', uint16_t: 'u16', word: 'u16', int32_t: 'i32', long: 'i32', uint32_t: 'u32', size_t: 'u32', float: 'float', double: 'float', String: 'String', unsigned: 'uint', auto: 'auto' };
const MODS = new Set(['const', 'static', 'constexpr', 'volatile', 'signed', 'inline']);
const CLASSES = new Set(['Servo', 'DHT', 'LiquidCrystal_I2C']);

type T = string; // scalar type name, 'String', 'void', 'obj:Class' or 'arr:<elem>'
type Fr = any[];
interface Ex { t: T; ev: (f: Fr) => any; lv?: { set: (f: Fr, v: any) => any; konst?: boolean; name?: string }; lit?: number; assign?: boolean }
type St = (f: Fr) => number; // 0 next, 1 break, 2 continue, 3 return
interface Var { t: T; g: boolean; slot: number; konst: boolean; len?: number; used: boolean; name: string; tok: Tok }
interface Fn { name: string; ret: T; params: T[]; defaults: (Ex | undefined)[]; body?: St; frame: number; tok: Tok; defined: boolean }
interface RT { hw: Hw; g: any[]; ret: any; ops: number; cost: number; depth: number; inits: ((f: Fr) => void)[] }

const isNum = (t: T) => !(t === 'String' || t === 'void' || t.startsWith('obj:') || t.startsWith('arr:'));
export const OP_LIMIT = 4_000_000;

export function compile(files: Record<string, string>, board: Board): Compiled {
  const diags: Diag[] = [];
  const rt: RT = { hw: null as unknown as Hw, g: [], ret: 0, ops: 0, cost: 0, depth: 0, inits: [] };
  const err = (t: { file: string; line: number; col: number }, msg: string) => { if (diags.filter(d => d.sev === 'error').length < 12) diags.push({ file: t.file, line: t.line, col: t.col, msg, sev: 'error' }); };
  const warn = (t: { file: string; line: number; col: number }, msg: string) => diags.push({ file: t.file, line: t.line, col: t.col, msg, sev: 'warning' });
  const die = (t: Tok, msg: string): never => { err(t, msg); throw new Bail(); };
  const included = new Set<string>(), defines = new Map<string, Tok[]>(), seen = new Set<string>();

  /* ---- Lexer and tiny preprocessor ---- */
  function lex(file: string): Tok[] {
    if (seen.has(file)) return []; seen.add(file);
    const s = files[file] ?? '', out: Tok[] = []; let i = 0, line = 1, ls = 0;
    const at = () => ({ file, line, col: i - ls + 1 });
    while (i < s.length) {
      const c = s[i];
      if (c === '\n') { i++; line++; ls = i; continue; }
      if (/\s/.test(c)) { i++; continue; }
      if (c === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; continue; }
      if (c === '/' && s[i + 1] === '*') { const p = at(); i += 2; while (i < s.length && !(s[i] === '*' && s[i + 1] === '/')) { if (s[i] === '\n') { line++; ls = i + 1; } i++; } if (i >= s.length) err(p, 'Unterminated comment'); i += 2; continue; }
      if (c === '#') {
        const p = at(); let e = s.indexOf('\n', i); if (e < 0) e = s.length;
        const text = s.slice(i, e).replace(/\/\/.*$/, '').trim(); i = e;
        let m: RegExpMatchArray | null;
        if ((m = text.match(/^#\s*include\s*<([^>]+)>/))) { if (!(m[1] in LIBS)) err(p, `${m[1]}: No such file or directory`); else if (m[1] === 'WiFi.h' && board === 'uno') err(p, 'WiFi.h: the Arduino Uno has no WiFi. Use an ESP32.'); else if (m[1] === 'Servo.h' && board === 'esp32') { warn(p, 'On the ESP32 the usual library is ESP32Servo.h. Accepted.'); LIBS[m[1]].forEach(x => included.add(x)); } else LIBS[m[1]].forEach(x => included.add(x)); }
        else if ((m = text.match(/^#\s*include\s*"([^"]+)"/))) { if (!(m[1] in files)) err(p, `${m[1]}: No such file or directory`); else out.push(...lex(m[1]).filter(t => t.k !== 'eof')); }
        else if ((m = text.match(/^#\s*define\s+(\w+)\(/))) err(p, 'Function-like macros are not supported here. Write a function instead.');
        else if ((m = text.match(/^#\s*define\s+(\w+)\s*(.*)$/))) { const sub = lexLine(m[2], p); defines.set(m[1], sub); }
        else if (/^#\s*(pragma|ifndef|endif|ifdef)/.test(text)) { /* include guards are harmless here */ }
        else err(p, `Unsupported preprocessor directive: ${text.split(/\s/)[0]}`);
        continue;
      }
      const [tok, len] = one(s, i, at()); if (tok) out.push(tok); i += len;
    }
    out.push({ k: 'eof', v: 'end of file', ...at() }); return out;
  }
  function one(s: string, i: number, p: { file: string; line: number; col: number }): [Tok | null, number] {
    const rest = s.slice(i, i + 400); let m: RegExpMatchArray | null;
    if ((m = rest.match(/^0[xX][0-9a-fA-F]+[uUlL]*/)) || (m = rest.match(/^0[bB][01]+[uUlL]*/))) return [{ k: 'num', v: m[0], n: Number(m[0].replace(/[uUlL]+$/, '')), ...p }, m[0].length];
    if ((m = rest.match(/^(\d+\.\d*|\.\d+|\d+)([eE][+-]?\d+)?[fFuUlL]*/))) { const f = /[.]|[eE]/.test(m[0]) || /[fF]$/.test(m[0]); return [{ k: 'num', v: m[0], n: parseFloat(m[0]), f, ...p }, m[0].length]; }
    if ((m = rest.match(/^[A-Za-z_]\w*/))) return [{ k: 'id', v: m[0], ...p }, m[0].length];
    const esc = (x: string) => x.replace(/\\(n|t|r|0|\\|"|')/g, (_, c) => ({ n: '\n', t: '\t', r: '\r', 0: '\0' } as Record<string, string>)[c] ?? c);
    if (s[i] === '"') { m = s.slice(i).match(/^"((?:\\.|[^"\\\n])*)"/); if (!m) { err(p, 'Missing closing quote "'); throw new Bail(); } return [{ k: 'str', v: esc(m[1]), ...p }, m[0].length]; }
    if (s[i] === "'") { m = rest.match(/^'(\\.|[^'\\])'/); if (!m) { err(p, "Invalid character literal. Use '' for one character and \"\" for text."); throw new Bail(); } return [{ k: 'chr', v: m[0], n: esc(m[1]).charCodeAt(0), ...p }, m[0].length]; }
    for (const o of OPS) if (rest.startsWith(o)) return [{ k: 'op', v: o, ...p }, o.length];
    err(p, `Stray '${s[i]}' in program`); return [null, 1];
  }
  function lexLine(s: string, p: { file: string; line: number; col: number }) { const out: Tok[] = []; let i = 0; while (i < s.length) { if (/\s/.test(s[i])) { i++; continue; } const [t, n] = one(s, i, p); if (t) out.push(t); i += n; } return out; }

  let toks: Tok[] = [], pos = 0;
  const expand = (ts: Tok[], depth = 0): Tok[] => ts.flatMap(t => (t.k === 'id' && defines.has(t.v) && depth < 8 ? expand(defines.get(t.v)!.map(x => ({ ...x, file: t.file, line: t.line, col: t.col })), depth + 1) : [t]));
  const cur = () => toks[pos], peek = (n = 1) => toks[Math.min(pos + n, toks.length - 1)];
  const is = (v: string) => cur().v === v && (cur().k === 'op' || cur().k === 'id');
  const eat = (v: string) => (is(v) ? (pos++, true) : false);
  const prev = () => toks[Math.max(0, pos - 1)];
  const need = (v: string, ctx = '') => { if (!eat(v)) { const t = v === ';' ? prev() : cur(); die(t, `expected '${v}' ${v === ';' ? 'after' : 'before'} '${v === ';' ? prev().v : cur().v}'${ctx}`); } };

  /* ---- Types ---- */
  const wrapFn = (t: T): ((v: number) => number) => {
    if (t === 'int') return board === 'uno' ? v => (Math.trunc(v) << 16) >> 16 : v => toI32(v);
    if (t === 'uint') return board === 'uno' ? v => Math.trunc(v) & 0xffff : v => toI32(v) >>> 0;
    if (t === 'i16') return v => (toI32(v) << 16) >> 16; if (t === 'u16') return v => toI32(v) & 0xffff;
    if (t === 'i32') return toI32; if (t === 'u32') return v => toI32(v) >>> 0;
    if (t === 'byte') return v => toI32(v) & 0xff; if (t === 'char') return v => (toI32(v) << 24) >> 24; if (t === 'bool') return v => (v ? 1 : 0);
    return v => +v;
  };
  const toI32 = (v: number) => (Number.isFinite(v) ? Math.trunc(v) % 4294967296 | 0 : 0);
  const rank = (t: T) => ({ bool: 1, char: 1, byte: 1, i16: 1, int: 2, u16: board === 'uno' ? 3 : 2, uint: 3, i32: 4, u32: 5, float: 6 } as Record<string, number>)[t] ?? 2;
  const common = (a: T, b: T): T => { const r = Math.max(rank(a), rank(b), 2); return ['int', 'int', 'int', 'uint', 'i32', 'u32', 'float'][r]; };
  const tname = (t: T) => (t.startsWith('obj:') ? t.slice(4) : t.startsWith('arr:') ? `${t.slice(4)}[]` : ({ i32: 'long', u32: 'unsigned long', uint: 'unsigned int', i16: 'int16_t', u16: 'uint16_t' } as Record<string, string>)[t] ?? t);
  const str = (e: Ex): ((f: Fr) => string) => e.t === 'float' ? f => (+e.ev(f)).toFixed(2).replace(/^NaN$/, 'nan') : e.t === 'char' ? f => String.fromCharCode(e.ev(f) & 255) : f => String(e.ev(f));
  function conv(e: Ex, t: T, at: Tok): (f: Fr) => any {
    if (e.t === 'void') { err(at, 'void value not ignored as it ought to be'); return e.ev; }
    if (t === 'String') { return e.t === 'String' ? e.ev : isNum(e.t) ? str(e) : (err(at, `cannot convert '${tname(e.t)}' to 'String'`), e.ev); }
    if (!isNum(t) || !isNum(e.t)) { if (e.t !== t) err(at, `cannot convert '${tname(e.t)}' to '${tname(t)}'`); return e.ev; }
    if (e.t === t) return e.ev;
    if (e.lit !== undefined && Number.isInteger(e.lit) && t !== 'float') { const w = wrapFn(t)(e.lit); if (w !== e.lit && t !== 'bool') warn(at, `overflow: ${e.lit} does not fit in '${tname(t)}', it becomes ${w}`); }
    const w = wrapFn(t); return f => w(e.ev(f));
  }

  /* ---- Scopes ---- */
  const globals = new Map<string, Var>(), fns = new Map<string, Fn>();
  let scopes: Map<string, Var>[] = [], slots = 0, maxSlots = 0, curFn: Fn | null = null, loopDepth = 0, switchDepth = 0, objCount = 0, ram = 0;
  const find = (n: string): Var | undefined => { for (let i = scopes.length - 1; i >= 0; i--) { const v = scopes[i].get(n); if (v) return v; } return globals.get(n); };
  function declare(tok: Tok, t: T, konst: boolean, len?: number): Var {
    const g = scopes.length === 0, m = g ? globals : scopes[scopes.length - 1];
    if (m.has(tok.v)) err(tok, `redeclaration of '${tname(t)} ${tok.v}'`);
    if (g && fns.has(tok.v)) err(tok, `'${tok.v}' redeclared as different kind of symbol`);
    const v: Var = { t, g, slot: g ? globals.size : slots++, konst, len, used: false, name: tok.v, tok }; maxSlots = Math.max(maxSlots, slots); m.set(tok.v, v);
    if (g) ram += t.startsWith('arr:') ? (len ?? 0) * 2 : t === 'String' ? 6 : 4; return v;
  }
  const CONST: Record<string, [T, number]> = { HIGH: ['int', 1], LOW: ['int', 0], INPUT: ['int', 0], OUTPUT: ['int', 1], INPUT_PULLUP: ['int', 2], true: ['bool', 1], false: ['bool', 0], LED_BUILTIN: ['int', board === 'uno' ? 13 : 2], DHT22: ['int', 22], DHT11: ['int', 11], WL_CONNECTED: ['int', 3], PI: ['float', Math.PI], NULL: ['int', 0], DEC: ['int', 10], HEX: ['int', 16], BIN: ['int', 2] };
  if (board === 'uno') for (let i = 0; i < 6; i++) CONST[`A${i}`] = ['int', 14 + i]; else { CONST.A0 = ['int', 36]; CONST.A3 = ['int', 39]; CONST.A6 = ['int', 34]; CONST.A7 = ['int', 35]; }

  const flush = () => { if (rt.cost) { const c = rt.cost; rt.cost = 0; rt.hw.advance(c); } };
  const step = (line: number) => { rt.cost += board === 'uno' ? 2 : 0.2; if (rt.cost > 200) flush(); if (++rt.ops > OP_LIMIT) throw new RuntimeFault('Watchdog reset: the program never returned from this loop. Add a delay or an exit condition.', line); };

  /* ---- Built-in functions: [return type, min args, max args, implementation] ---- */
  type B = [T, number, number, (a: ((f: Fr) => any)[], ex: Ex[], tok: Tok) => (f: Fr) => any];
  const n1 = (fn: (x: number) => number): B[3] => a => f => fn(+a[0](f));
  const hw = (fn: (h: Hw, ...x: number[]) => any): B[3] => a => f => { const x = a.map(q => +q(f)); flush(); return fn(rt.hw, ...x) ?? 0; };
  const minmax = (fn: (a: number, b: number) => number): B[3] => a => f => fn(+a[0](f), +a[1](f));
  const BI: Record<string, B> = {
    pinMode: ['void', 2, 2, hw((h, p, m) => h.pinMode(p, m))], digitalWrite: ['void', 2, 2, hw((h, p, v) => h.digitalWrite(p, v ? 1 : 0))], digitalRead: ['int', 1, 1, hw((h, p) => h.digitalRead(p))],
    analogWrite: ['void', 2, 2, hw((h, p, v) => h.analogWrite(p, v))], analogRead: ['int', 1, 1, hw((h, p) => { h.advance(board === 'uno' ? 100 : 20); return h.analogRead(p); })],
    pulseIn: ['u32', 2, 3, hw((h, p, l, t = 1e6) => h.pulseIn(p, l, t))], tone: ['void', 2, 3, hw((h, p, fr, ms = 0) => h.tone(p, fr, ms))], noTone: ['void', 1, 1, hw((h, p) => h.noTone(p))],
    ledcAttach: ['bool', 3, 3, hw((h, p) => { h.pinMode(p, 1); return 1; })], ledcWrite: ['void', 2, 2, hw((h, p, v) => h.analogWrite(p, v))],
    delay: ['void', 1, 1, hw((h, ms) => h.advance(Math.max(0, ms) * 1000))], delayMicroseconds: ['void', 1, 1, hw((h, us) => h.advance(Math.max(0, us)))], yield: ['void', 0, 0, hw(() => 0)],
    millis: ['u32', 0, 0, hw(h => Math.floor(h.now() / 1000) >>> 0)], micros: ['u32', 0, 0, hw(h => Math.floor(h.now()) >>> 0)],
    abs: ['same', 1, 1, n1(Math.abs)], sqrt: ['float', 1, 1, n1(Math.sqrt)], sin: ['float', 1, 1, n1(Math.sin)], cos: ['float', 1, 1, n1(Math.cos)], tan: ['float', 1, 1, n1(Math.tan)], floor: ['float', 1, 1, n1(Math.floor)], ceil: ['float', 1, 1, n1(Math.ceil)], round: ['i32', 1, 1, n1(x => Math.sign(x) * Math.round(Math.abs(x)))], log: ['float', 1, 1, n1(Math.log)], exp: ['float', 1, 1, n1(Math.exp)], isnan: ['bool', 1, 1, n1(x => (Number.isNaN(x) ? 1 : 0))], sq: ['same', 1, 1, n1(x => x * x)],
    pow: ['float', 2, 2, minmax(Math.pow)], atan2: ['float', 2, 2, minmax(Math.atan2)], min: ['common', 2, 2, minmax(Math.min)], max: ['common', 2, 2, minmax(Math.max)],
    constrain: ['same', 3, 3, a => f => Math.max(+a[1](f), Math.min(+a[2](f), +a[0](f)))],
    map: ['i32', 5, 5, (a, _e, tok) => f => { const [x, a1, b1, a2, b2] = a.map(q => Math.trunc(+q(f))); if (b1 === a1) throw new RuntimeFault('Division by zero in map()', tok.line); return Math.trunc(((x - a1) * (b2 - a2)) / (b1 - a1)) + a2; }],
    random: ['i32', 1, 2, a => f => { const lo = a[1] ? Math.trunc(+a[0](f)) : 0, hi = Math.trunc(+(a[1] ?? a[0])(f)); return hi <= lo ? lo : lo + Math.floor(Math.random() * (hi - lo)); }], randomSeed: ['void', 1, 1, () => () => 0],
  };
  const M: Record<string, Record<string, [T, number, number]>> = {
    Servo: { attach: ['int', 1, 3], write: ['void', 1, 1], read: ['int', 0, 0], detach: ['void', 0, 0], attached: ['bool', 0, 0], writeMicroseconds: ['void', 1, 1], setPeriodHertz: ['void', 1, 1] },
    DHT: { begin: ['void', 0, 0], readTemperature: ['float', 0, 1], readHumidity: ['float', 0, 0] },
    LiquidCrystal_I2C: { init: ['void', 0, 0], begin: ['void', 0, 2], backlight: ['void', 0, 0], noBacklight: ['void', 0, 0], clear: ['void', 0, 0], home: ['void', 0, 0], setCursor: ['void', 2, 2], print: ['void', 1, 2], write: ['void', 1, 1] },
    Serial: { begin: ['void', 1, 1], print: ['void', 1, 2], println: ['void', 0, 2], available: ['int', 0, 0], read: ['int', 0, 0], flush: ['void', 0, 0] },
    WiFi: { begin: ['int', 1, 2], status: ['int', 0, 0], localIP: ['String', 0, 0], RSSI: ['int', 0, 0], disconnect: ['void', 0, 0] }, Wire: { begin: ['void', 0, 2] },
    String: { length: ['int', 0, 0], toInt: ['i32', 0, 0], toFloat: ['float', 0, 0], indexOf: ['int', 1, 1], substring: ['String', 1, 2], charAt: ['char', 1, 1], equals: ['bool', 1, 1], startsWith: ['bool', 1, 1], endsWith: ['bool', 1, 1], c_str: ['String', 0, 0] },
  };
  const fmtArg = (ex: Ex[], tok: Tok): ((f: Fr) => string) => {
    if (!ex.length) return () => ''; const [a, b] = ex;
    if (!isNum(a.t) && a.t !== 'String') { err(tok, `cannot print a value of type '${tname(a.t)}'`); return () => ''; }
    if (b) { const bev = b.ev; if (a.t === 'float') return f => { const v = +a.ev(f); return Number.isNaN(v) ? 'nan' : v.toFixed(bev(f)); }; return f => Math.trunc(+a.ev(f)).toString(bev(f) || 10).toUpperCase(); }
    return str(a);
  };

  /* ---- Expressions ---- */
  const BP: Record<string, number> = { '||': 1, '&&': 2, '|': 3, '^': 4, '&': 5, '==': 6, '!=': 6, '<': 7, '>': 7, '<=': 7, '>=': 7, '<<': 8, '>>': 8, '+': 9, '-': 9, '*': 10, '/': 10, '%': 10 };
  const ASSIGN = new Set(['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=']);
  function expr(): Ex { return assignE(); }
  function assignE(): Ex {
    const l = ternary(), t = cur();
    if (t.k === 'op' && ASSIGN.has(t.v)) {
      pos++; const r = assignE();
      if (!l.lv) { err(t, 'lvalue required as left operand of assignment'); return l; }
      if (l.lv.konst) err(t, `assignment of read-only variable '${l.lv.name}'`);
      const v = t.v === '=' ? r : binary(t.v.slice(0, -1), l, r, t); const c = conv(v, l.t, t), set = l.lv.set;
      return { t: l.t, ev: f => set(f, c(f)), assign: t.v === '=' };
    }
    return l;
  }
  function ternary(): Ex {
    const c = bin(1); if (!eat('?')) return c; const tok = prev(), a = assignE(); need(':'); const b = assignE();
    const t = a.t === b.t ? a.t : isNum(a.t) && isNum(b.t) ? common(a.t, b.t) : a.t === 'String' || b.t === 'String' ? 'String' : (err(tok, 'operands to ?: have different types'), a.t);
    const ca = conv(a, t, tok), cb = conv(b, t, tok); return { t, ev: f => (c.ev(f) ? ca(f) : cb(f)) };
  }
  function bin(min: number): Ex { let l = unary(); for (;;) { const t = cur(), p = t.k === 'op' ? BP[t.v] : undefined; if (!p || p < min) return l; pos++; l = binary(t.v, l, bin(p + 1), t); } }
  function binary(op: string, a: Ex, b: Ex, tok: Tok): Ex {
    const x = a.ev, y = b.ev;
    if (a.t === 'String' || b.t === 'String') {
      if (op === '+') { const p = str(a), q = str(b); return { t: 'String', ev: f => p(f) + q(f) }; }
      if (['==', '!=', '<', '>'].includes(op)) { if (a.t !== b.t) err(tok, `no match for 'operator${op}' (operand types are '${tname(a.t)}' and '${tname(b.t)}')`); return { t: 'bool', ev: op === '==' ? f => +(x(f) === y(f)) : op === '!=' ? f => +(x(f) !== y(f)) : op === '<' ? f => +(x(f) < y(f)) : f => +(x(f) > y(f)) }; }
    }
    if (!isNum(a.t) || !isNum(b.t)) { err(tok, `invalid operands of types '${tname(a.t)}' and '${tname(b.t)}' to binary 'operator${op}'`); return { t: 'int', ev: () => 0 }; }
    if (op === '&&') return { t: 'bool', ev: f => (x(f) && y(f) ? 1 : 0) }; if (op === '||') return { t: 'bool', ev: f => (x(f) || y(f) ? 1 : 0) };
    const t = common(a.t, b.t), w = wrapFn(t), fl = t === 'float'; const u = !fl && t[0] === 'u' ? w : (v: number) => v;
    switch (op) {
      case '+': return { t, ev: f => w(x(f) + y(f)) }; case '-': return { t, ev: f => w(x(f) - y(f)) };
      case '*': return { t, ev: fl ? f => x(f) * y(f) : f => { const p = x(f), q = y(f), r = p * q; return w(Math.abs(r) < 9e15 ? r : Math.imul(p, q)); } };
      case '/': if (b.lit === 0 && !fl) warn(tok, 'division by zero'); return { t, ev: fl ? f => x(f) / y(f) : f => { const d = y(f); if (!d) throw new RuntimeFault('Division by zero', tok.line); return w(Math.trunc(x(f) / d)); } };
      case '%': if (fl) err(tok, "invalid operands of types 'float' to binary 'operator%'"); return { t, ev: f => { const d = y(f); if (!d) throw new RuntimeFault('Division by zero in %', tok.line); return w(x(f) % d); } };
      case '==': return { t: 'bool', ev: f => +(u(x(f)) === u(y(f))) }; case '!=': return { t: 'bool', ev: f => +(u(x(f)) !== u(y(f))) };
      case '<': return { t: 'bool', ev: f => +(u(x(f)) < u(y(f))) }; case '>': return { t: 'bool', ev: f => +(u(x(f)) > u(y(f))) }; case '<=': return { t: 'bool', ev: f => +(u(x(f)) <= u(y(f))) }; case '>=': return { t: 'bool', ev: f => +(u(x(f)) >= u(y(f))) };
      case '&': return { t, ev: f => w(x(f) & y(f)) }; case '|': return { t, ev: f => w(x(f) | y(f)) }; case '^': return { t, ev: f => w(x(f) ^ y(f)) };
      case '<<': return { t: a.t === 'float' ? 'int' : common(a.t, 'int'), ev: f => w(x(f) * 2 ** y(f)) }; default: return { t: common(a.t, 'int'), ev: f => w(Math.floor(x(f) / 2 ** y(f))) };
    }
  }
  function unary(): Ex {
    const t = cur();
    if (t.k === 'op') {
      if (t.v === '-' || t.v === '+') { pos++; const e = unary(); if (!isNum(e.t)) err(t, 'wrong type argument to unary minus'); const ty = common(e.t, 'int'), w = wrapFn(ty); return t.v === '-' ? { t: ty, ev: f => w(-e.ev(f)), lit: e.lit === undefined ? undefined : -e.lit } : e; }
      if (t.v === '!') { pos++; const e = unary(); return { t: 'bool', ev: f => (e.ev(f) ? 0 : 1) }; }
      if (t.v === '~') { pos++; const e = unary(), ty = common(e.t, 'int'), w = wrapFn(ty); return { t: ty, ev: f => w(~e.ev(f)) }; }
      if (t.v === '++' || t.v === '--') { pos++; const e = unary(); return inc(e, t, true); }
      if (t.v === '&' || t.v === '*') die(t, 'Pointers are not supported in this simulator. Use arrays and return values.');
      if (t.v === '(') { const n = peek(); if (n.k === 'id' && (n.v in TYPES || MODS.has(n.v))) { pos++; const ty = type()!; need(')'); const e = unary(), c = conv(e, ty.t, t); return { t: ty.t, ev: c }; } }
    }
    return postfix(primary());
  }
  function inc(e: Ex, t: Tok, pre: boolean): Ex {
    if (!e.lv || !isNum(e.t)) { err(t, `lvalue required as ${t.v === '++' ? 'increment' : 'decrement'} operand`); return e; }
    if (e.lv.konst) err(t, `increment of read-only variable '${e.lv.name}'`);
    const d = t.v === '++' ? 1 : -1, w = wrapFn(e.t), set = e.lv.set, g = e.ev; return { t: e.t, ev: pre ? f => set(f, w(g(f) + d)) : f => { const o = g(f); set(f, w(o + d)); return o; } };
  }
  function args(): Ex[] { const a: Ex[] = []; need('('); if (!is(')')) do a.push(assignE()); while (eat(',')); need(')'); return a; }
  function postfix(e: Ex): Ex {
    for (;;) {
      const t = cur();
      if (eat('[')) {
        const i = expr(); need(']');
        if (e.t === 'String') { const g = e.ev; e = { t: 'char', ev: f => g(f).charCodeAt(i.ev(f)) || 0 }; continue; }
        if (!e.t.startsWith('arr:')) { err(t, `invalid types '${tname(e.t)}[${tname(i.t)}]' for array subscript`); return e; }
        const el = e.t.slice(4), a = e.ev, ix = i.ev, k = e.lv?.konst, nm = e.lv?.name;
        const chk = (arr: any[], n: number) => { if (n < 0 || n >= arr.length) throw new RuntimeFault(`Array index ${n} is out of bounds for '${nm}[${arr.length}]'`, t.line); return n; };
        e = { t: el, ev: f => { const arr = a(f); return arr[chk(arr, ix(f))]; }, lv: { set: (f, v) => { const arr = a(f); return (arr[chk(arr, ix(f))] = v); }, konst: k, name: nm } };
      } else if (eat('.')) {
        const m = cur(); if (m.k !== 'id') die(m, `expected unqualified-id before '${m.v}'`); pos++;
        const cls = e.t === 'String' ? 'String' : e.t.startsWith('obj:') ? e.t.slice(4) : ''; const def = M[cls]?.[m.v];
        if (!cls) { err(m, `request for member '${m.v}' in expression of non-class type '${tname(e.t)}'`); if (is('(')) args(); e = { t: 'int', ev: () => 0 }; continue; }
        if (!def) { err(m, `'class ${cls}' has no member named '${m.v}'`); if (is('(')) args(); e = { t: 'int', ev: () => 0 }; continue; }
        const a = args(); if (a.length < def[1] || a.length > def[2]) err(m, `no matching function for call to '${cls}::${m.v}' with ${a.length} argument(s)`);
        const o = e.ev, name = m.v;
        if (cls === 'String') { const v = a.map(x => x.ev); e = { t: def[0], ev: f => { const s: string = o(f), x = v.map(q => q(f)); switch (name) { case 'length': return s.length; case 'toInt': return parseInt(s) || 0; case 'toFloat': return parseFloat(s) || 0; case 'indexOf': return s.indexOf(typeof x[0] === 'number' ? String.fromCharCode(x[0]) : x[0]); case 'substring': return s.substring(x[0], x[1]); case 'charAt': return s.charCodeAt(x[0]) || 0; case 'equals': return +(s === x[0]); case 'startsWith': return +s.startsWith(x[0]); case 'endsWith': return +s.endsWith(x[0]); default: return s; } } }; }
        else if (name === 'print' || name === 'println') { const p = fmtArg(a, m), nl = name === 'println' ? '\r\n' : ''; e = { t: 'void', ev: cls === 'Serial' ? f => { const s = p(f) + nl; rt.cost += s.length * 10; flush(); rt.hw.serial(s); } : f => { const s = p(f); flush(); rt.hw.lib(cls, o(f), 'print', [s]); } }; }
        else if (cls === 'Serial') { e = { t: def[0], ev: name === 'available' ? () => { flush(); return rt.hw.serialAvailable(); } : name === 'read' ? () => rt.hw.serialRead() : f => { a.forEach(x => x.ev(f)); rt.hw.lib('Serial', 0, name, a.map(x => x.ev(f))); } }; }
        else { const v = a.map(x => x.ev); e = { t: def[0], ev: f => { const x = v.map(q => q(f)); flush(); return rt.hw.lib(cls, o(f), name, x) ?? 0; } }; }
      } else if (t.v === '++' || t.v === '--') { pos++; e = inc(e, t, false); } else return e;
    }
  }
  function near(n: string): string { const all = [...globals.keys(), ...fns.keys(), ...Object.keys(BI), ...Object.keys(CONST), 'Serial', ...scopes.flatMap(s => [...s.keys()])]; const hit = all.find(x => x.toLowerCase() === n.toLowerCase()) ?? all.find(x => Math.abs(x.length - n.length) <= 1 && n.length > 3 && lev(x, n) <= 2); return hit ? `; did you mean '${hit}'?` : ''; }
  function primary(): Ex {
    const t = cur(); pos++;
    if (t.k === 'num') { const n = t.n!; const ty = t.f ? 'float' : /[uU]/.test(t.v.slice(1)) && !/^0x/i.test(t.v) ? 'u32' : board === 'uno' && n > 32767 ? 'i32' : n > 2147483647 ? 'u32' : 'int'; return { t: ty, ev: () => n, lit: n }; }
    if (t.k === 'chr') { const n = t.n!; return { t: 'char', ev: () => n, lit: n }; }
    if (t.k === 'str') { let s = t.v; while (cur().k === 'str') { s += cur().v; pos++; } return { t: 'String', ev: () => s }; }
    if (t.v === '(') { const e = expr(); need(')'); return e; }
    if (t.k === 'id') {
      if (t.v === 'F' && is('(')) { pos++; const e = expr(); need(')'); return e; }
      if ((t.v === 'String' || (t.v in TYPES && t.v !== 'void')) && is('(')) { const a = args(); const ty = TYPES[t.v]; if (!a.length) return { t: ty, ev: () => (ty === 'String' ? '' : 0) }; if (ty === 'String') { const p = fmtArg(a, t); return { t: ty, ev: p }; } return { t: ty, ev: conv(a[0], ty, t) }; }
      const v = find(t.v);
      if (v) { v.used = true; const s = v.slot; return v.g ? { t: v.t, ev: () => rt.g[s], lv: { set: (_f, x) => (rt.g[s] = x), konst: v.konst || v.t.startsWith('obj:'), name: v.name } } : { t: v.t, ev: f => f[s], lv: { set: (f, x) => (f[s] = x), konst: v.konst, name: v.name } }; }
      if (t.v in CONST) { const [ty, n] = CONST[t.v]; return { t: ty, ev: () => n, lit: n }; }
      if (t.v === 'Serial') return { t: 'obj:Serial', ev: () => 0 };
      if (t.v === 'WiFi' || t.v === 'Wire') { if (!included.has(t.v)) err(t, `'${t.v}' was not declared in this scope; did you forget #include <${t.v}.h>?`); return { t: `obj:${t.v}`, ev: () => 0 }; }
      if (is('(')) return call(t);
      err(t, CLASSES.has(t.v) ? `'${t.v}' was not declared in this scope; did you forget #include <${t.v}.h>?` : `'${t.v}' was not declared in this scope${near(t.v)}`); return { t: 'int', ev: () => 0 };
    }
    return die(t, `expected primary-expression before '${t.v}'`);
  }
  function call(t: Tok): Ex {
    const a = args(), fn = fns.get(t.v);
    if (fn) {
      const lo = fn.defaults.filter(d => !d).length; if (a.length < lo || a.length > fn.params.length) { err(t, `too ${a.length < lo ? 'few' : 'many'} arguments to function '${t.v}'`); return { t: fn.ret, ev: () => 0 }; }
      const cv = fn.params.map((p, i) => (a[i] ? conv(a[i], p, t) : conv(fn.defaults[i]!, p, t)));
      return { t: fn.ret, ev: f => { const nf: Fr = new Array(fn.frame); for (let i = 0; i < cv.length; i++) nf[i] = cv[i](f); if (++rt.depth > 180) throw new RuntimeFault(`Stack overflow: '${fn.name}' keeps calling itself`, t.line); step(t.line); rt.ret = 0; fn.body!(nf); rt.depth--; return rt.ret; } };
    }
    const b = BI[t.v]; if (!b) { err(t, `'${t.v}' was not declared in this scope${near(t.v)}`); return { t: 'int', ev: () => 0 }; }
    if (a.length < b[1] || a.length > b[2]) { err(t, `too ${a.length < b[1] ? 'few' : 'many'} arguments to function '${t.v}'`); return { t: 'int', ev: () => 0 }; }
    for (const x of a) if (!isNum(x.t)) err(t, `invalid conversion from '${tname(x.t)}' in call to '${t.v}'`);
    const rtp = b[0] === 'same' ? common(a[0].t, 'int') : b[0] === 'common' ? common(a[0].t, a[1].t) : b[0]; return { t: rtp, ev: b[3](a.map(x => x.ev), a, t) };
  }

  /* ---- Declarations and statements ---- */
  function type(): { t: T; konst: boolean; stat: boolean } | null {
    const s = pos; let konst = false, stat = false;
    while (cur().k === 'id' && MODS.has(cur().v)) { if (['const', 'constexpr'].includes(cur().v)) konst = true; if (cur().v === 'static') stat = true; pos++; }
    const t = cur(); if (t.k !== 'id') { pos = s; return null; }
    if (t.v === 'struct' || t.v === 'class' || t.v === 'template') die(t, `'${t.v}' is not supported in this simulator`);
    let ty: T;
    if (CLASSES.has(t.v)) { if (!included.has(t.v)) die(t, `'${t.v}' does not name a type; did you forget #include <${t.v}.h>?`); pos++; ty = `obj:${t.v}`; }
    else if (t.v in TYPES) {
      pos++; ty = TYPES[t.v];
      if (t.v === 'unsigned') { if (eat('long')) { eat('long'); eat('int'); ty = 'u32'; } else if (eat('int')) ty = 'uint'; else if (eat('char')) ty = 'byte'; else if (eat('short')) ty = 'u16'; }
      if (t.v === 'long') { eat('long'); eat('int'); }
      if (eat('const')) konst = true;
      if (is('*')) { if (ty === 'char') { pos++; eat('const'); ty = 'String'; konst = false; } else die(cur(), 'Pointers are not supported in this simulator. Use arrays and return values.'); }
      if (is('&')) die(cur(), 'References are not supported in this simulator. Return the value instead.');
    } else { pos = s; return null; }
    return { t: ty, konst, stat };
  }
  const constInt = (e: Ex, t: Tok): number => { try { const n = +e.ev([]); if (Number.isInteger(n) && n > 0 && n <= 2048) return n; } catch { /* handled below */ } err(t, 'array size must be a constant between 1 and 2048'); return 1; };
  function declarators(ty: { t: T; konst: boolean; stat: boolean }): St {
    const inits: ((f: Fr) => void)[] = [];
    do {
      const n = cur(); if (n.k !== 'id') die(n, `expected unqualified-id before '${n.v}'`); pos++;
      if (n.v in TYPES || ['if', 'for', 'while', 'return'].includes(n.v)) die(n, `expected unqualified-id before '${n.v}'`);
      if (ty.t === 'void') die(n, `variable or field '${n.v}' declared void`);
      if (ty.t.startsWith('obj:')) {
        const cls = ty.t.slice(4), a = is('(') ? args() : [], v = declare(n, ty.t, true), id = objCount++;
        const want = cls === 'DHT' ? 2 : cls === 'LiquidCrystal_I2C' ? 3 : 0; if (a.length !== want) err(n, `no matching function for call to '${cls}::${cls}' with ${a.length} argument(s)`);
        inits.push(f => { if (v.g) rt.g[v.slot] = id; else f[v.slot] = id; rt.hw.lib(cls, id, 'new', a.map(x => x.ev(f))); }); continue;
      }
      if (eat('[')) {
        let len = is(']') ? 0 : constIdx(n); need(']'); if (is('[')) die(cur(), 'Two-dimensional arrays are not supported. Use one array with an index calculation.');
        let items: Ex[] = [];
        if (eat('=')) { if (cur().k === 'str' && ty.t === 'char') { const s = cur().v; pos++; const v = declare(n, 'String', ty.konst); inits.push(f => { if (v.g) rt.g[v.slot] = s; else f[v.slot] = s; }); continue; } need('{'); if (!is('}')) do { if (is('}')) break; items.push(assignE()); } while (eat(',')); need('}'); }
        if (!len) len = items.length; if (!len) err(n, `array size missing in '${n.v}'`); if (items.length > len) { err(n, `too many initializers for '${tname(ty.t)} [${len}]'`); items = items.slice(0, len); }
        const cv = items.map(x => conv(x, ty.t, n)), v = declare(n, `arr:${ty.t}`, ty.konst, len), z = ty.t === 'String' ? '' : 0;
        const init = (f: Fr) => { const arr = new Array(len).fill(z); cv.forEach((c, i) => (arr[i] = c(f))); if (v.g) rt.g[v.slot] = arr; else f[v.slot] = arr; }; inits.push(init); continue;
      }
      let ini: Ex | null = null; if (eat('=')) ini = assignE(); else if (is('(')) { ini = args()[0]; } else if (is('{')) { pos++; ini = is('}') ? null : assignE(); need('}'); }
      let t = ty.t; if (t === 'auto') { if (!ini) { err(n, `declaration of 'auto ${n.v}' has no initializer`); t = 'int'; } else t = ini.t; }
      if (ty.konst && !ini) err(n, `uninitialized 'const ${n.v}'`);
      const c = ini ? conv(ini, t, n) : null, z = t === 'String' ? '' : 0;
      if (ty.stat && scopes.length) { // static locals live with the globals
        const saved = scopes; scopes = []; const key = `${n.v}$${globals.size}`, v = declare({ ...n, v: key }, t, ty.konst); scopes = saved; scopes[scopes.length - 1].set(n.v, v); rt.inits.push(() => { rt.g[v.slot] = c ? c([]) : z; }); continue;
      }
      const v = declare(n, t, ty.konst); inits.push(v.g ? f => { rt.g[v.slot] = c ? c(f) : z; } : f => { f[v.slot] = c ? c(f) : z; });
    } while (eat(','));
    need(';'); const only = inits.length === 1 ? inits[0] : null; return only ? f => { only(f); return 0; } : f => { for (const i of inits) i(f); return 0; };
  }
  const constIdx = (n: Tok) => constInt(expr(), n);
  function block(): St { need('{'); scopes.push(new Map()); const s0 = slots, out: St[] = []; while (!is('}')) { if (cur().k === 'eof') die(cur(), "expected '}' at end of input"); out.push(stmt()); } pos++; endScope(s0); return seq(out); }
  const endScope = (s0: number) => { for (const v of scopes.pop()!.values()) if (!v.used && !v.name.includes('$')) warn(v.tok, `unused variable '${v.name}'`); slots = s0; };
  const seq = (o: St[]): St => (o.length === 1 ? o[0] : f => { for (let i = 0; i < o.length; i++) { const r = o[i](f); if (r) return r; } return 0; });
  function cond(): Ex { const t = cur(); need('('); const e = expr(); need(')'); if (e.assign) warn(t, "suggest parentheses around assignment used as truth value. Did you mean '=='?"); if (!isNum(e.t)) err(t, `could not convert '${tname(e.t)}' to 'bool'`); return e; }
  function stmt(): St {
    const t = cur(), L = t.line;
    if (is('{')) return block(); if (eat(';')) return () => 0;
    if (t.k === 'id') switch (t.v) {
      case 'if': { pos++; if (is('constexpr')) pos++; const c = cond().ev; if (is(';')) warn(cur(), "suggest braces around empty body in an 'if' statement"); const a = stmt(), b = eat('else') ? stmt() : null; return f => { step(L); return c(f) ? a(f) : b ? b(f) : 0; }; }
      case 'while': { pos++; const c = cond().ev; loopDepth++; const b = stmt(); loopDepth--; return f => { while (c(f)) { step(L); const r = b(f); if (r === 1) break; if (r === 3) return 3; } return 0; }; }
      case 'do': { pos++; loopDepth++; const b = stmt(); loopDepth--; need('while'); const c = cond().ev; need(';'); return f => { do { step(L); const r = b(f); if (r === 1) break; if (r === 3) return 3; } while (c(f)); return 0; }; }
      case 'for': {
        pos++; need('('); scopes.push(new Map()); const s0 = slots; let ini: St = () => 0;
        if (!eat(';')) { const ty = type(); if (ty) ini = declarators(ty); else { const e = commaE(); need(';'); ini = f => { e(f); return 0; }; } }
        const c = is(';') ? null : expr().ev; need(';'); const u = is(')') ? null : commaE(); need(')'); loopDepth++; const b = stmt(); loopDepth--; endScope(s0);
        return f => { for (ini(f); !c || c(f); u && u(f)) { step(L); const r = b(f); if (r === 1) break; if (r === 3) return 3; } return 0; };
      }
      case 'switch': {
        pos++; const v = cond().ev; need('{'); const cases: { k: ((f: Fr) => any) | null; i: number }[] = [], body: St[] = []; switchDepth++; scopes.push(new Map()); const s0 = slots;
        while (!eat('}')) { if (cur().k === 'eof') die(cur(), "expected '}' at end of input"); if (eat('case')) { const e = ternary(); need(':'); cases.push({ k: e.ev, i: body.length }); } else if (eat('default')) { need(':'); cases.push({ k: null, i: body.length }); } else body.push(stmt()); }
        switchDepth--; endScope(s0); return f => { step(L); const x = v(f), hit = cases.find(q => q.k && q.k(f) === x) ?? cases.find(q => !q.k); if (!hit) return 0; for (let i = hit.i; i < body.length; i++) { const r = body[i](f); if (r === 1) return 0; if (r) return r; } return 0; };
      }
      case 'break': pos++; need(';'); if (!loopDepth && !switchDepth) err(t, 'break statement not within loop or switch'); return () => 1;
      case 'continue': pos++; need(';'); if (!loopDepth) err(t, 'continue statement not within a loop'); return () => 2;
      case 'return': { pos++; if (eat(';')) { if (curFn!.ret !== 'void') err(t, 'return-statement with no value'); return () => 3; } const e = expr(); need(';'); if (curFn!.ret === 'void') { err(t, "return-statement with a value, in function returning 'void'"); return () => 3; } const c = conv(e, curFn!.ret, t); return f => { rt.ret = c(f); return 3; }; }
      case 'else': return die(t, "'else' without a previous 'if'");
      case 'goto': return die(t, "'goto' is not supported");
    }
    const ty = type(); if (ty) return declarators(ty);
    if (t.k === 'id' && peek().k === 'id' && !find(t.v)) die(t, `'${t.v}' does not name a type${near(t.v)}`);
    const e = expr(); need(';'); const ev = e.ev; return f => { step(L); ev(f); return 0; };
  }
  function commaE(): (f: Fr) => void { const l = [expr().ev]; while (eat(',')) l.push(expr().ev); return l.length === 1 ? l[0] : f => l.forEach(x => x(f)); }

  /** Like the Arduino builder, find function signatures first so call order does not matter. */
  function prototypes() {
    let depth = 0;
    for (pos = 0; pos < toks.length - 1; ) {
      if (is('{')) depth++; if (is('}')) depth--; const s = pos;
      if (depth === 0 && (pos === 0 || [';', '}'].includes(toks[pos - 1].v))) {
        let ty: ReturnType<typeof type> = null; try { const n = diags.length; ty = type(); diags.length = n; } catch { diags.pop(); }
        if (ty && !ty.t.startsWith('obj:') && cur().k === 'id' && peek().v === '(') { const nm = cur(); pos += 2; const ps: T[] = [], df: (Ex | undefined)[] = []; let ok = true; try { while (!is(')') && ok) { const p = type(); if (!p) { ok = false; break; } if (p.t === 'void') break; if (cur().k === 'id') pos++; let pt = p.t; if (eat('[')) { while (!eat(']')) pos++; pt = `arr:${p.t}`; } ps.push(pt); if (eat('=')) df.push(ternary()); else df.push(undefined); if (!eat(',')) break; } } catch { ok = false; } if (ok && !fns.has(nm.v)) fns.set(nm.v, { name: nm.v, ret: ty.t, params: ps, defaults: df, frame: 0, tok: nm, defined: false }); }
      }
      pos = s + 1;
    }
    pos = 0;
  }
  function top() {
    const t = cur(); if (eat(';')) return;
    if (is('enum')) { pos++; eat('class'); if (cur().k === 'id') { TYPES_LOCAL.add(cur().v); pos++; } need('{'); let n = 0; while (!is('}')) { const id = cur(); pos++; if (eat('=')) n = +ternary().ev([]); const v = n++; CONST[id.v] = ['int', v]; if (!eat(',')) break; } need('}'); need(';'); return; }
    const ty = type(); if (!ty) die(t, t.k === 'id' ? `'${t.v}' does not name a type${near(t.v)}` : `expected unqualified-id before '${t.v}'`);
    if (cur().k === 'id' && peek().v === '(' && !ty!.t.startsWith('obj:')) {
      const nm = cur(); pos += 2; const ps: { tok: Tok; t: T }[] = [];
      while (!is(')')) { const p = type(); if (!p) die(cur(), `'${cur().v}' has not been declared`); if (p!.t === 'void' && is(')')) break; const pn = cur(); if (pn.k === 'id') pos++; let pt = p!.t; if (eat('[')) { while (!eat(']')) pos++; pt = `arr:${pt}`; } if (eat('=')) ternary(); ps.push({ tok: pn, t: pt }); if (!eat(',')) break; }
      need(')'); if (eat(';')) return;
      const fn = fns.get(nm.v)!; if (fn.defined) die(nm, `redefinition of '${nm.v}'`); if (BI[nm.v]) die(nm, `'${nm.v}' is already defined by the Arduino core`);
      fn.defined = true; curFn = fn; slots = 0; maxSlots = 0; scopes = [new Map()]; ps.forEach(p => { if (p.tok.k === 'id') declare(p.tok, p.t, false).used = true; else slots++; });
      const b = block(); scopes = []; curFn = null; fn.body = b; fn.frame = Math.max(maxSlots, ps.length); return;
    }
    const d = declarators(ty!); rt.inits.push(f => { d(f); });
  }
  const TYPES_LOCAL = { add: (n: string) => { TYPES[n] = 'int'; localTypes.push(n); } }, localTypes: string[] = [];

  try {
    const main = Object.keys(files).filter(f => f.endsWith('.ino')).sort((a, b) => (a === 'main.ino' ? -1 : b === 'main.ino' ? 1 : a.localeCompare(b)));
    if (!main.length) throw new Bail();
    const all = main.flatMap((f, i) => { const t = lex(f); return i < main.length - 1 ? t.slice(0, -1) : t; });
    for (const f of Object.keys(files)) if (f.endsWith('.cpp')) all.splice(all.length - 1, 0, ...lex(f).filter(t => t.k !== 'eof'));
    toks = expand(all); prototypes(); while (cur().k !== 'eof') top();
    for (const n of ['setup', 'loop']) if (!fns.get(n)?.defined) err({ file: main[0], line: 1, col: 1 }, `undefined reference to '${n}'`);
    for (const f of fns.values()) if (!f.defined && f.name !== 'setup' && f.name !== 'loop') err(f.tok, `undefined reference to '${f.name}'`);
  } catch (e) { if (!(e instanceof Bail)) throw e; } finally { localTypes.forEach(n => delete TYPES[n]); }
  if (diags.some(d => d.sev === 'error')) return { ok: false, diags };
  const bytes = (board === 'uno' ? 1200 : 238000) + toks.length * (board === 'uno' ? 9 : 14) + included.size * 1900, heap = (board === 'uno' ? 188 : 21000) + ram;
  if (board === 'uno' && heap > 2048) return { ok: false, diags: [...diags, { file: 'main.ino', line: 1, col: 1, sev: 'error', msg: `Not enough memory: global variables use ${heap} bytes of 2048` }] };
  return {
    ok: true, diags, bytes, ram: heap,
    instantiate(h) {
      const run = (n: string) => () => { rt.hw = h; rt.ops = 0; rt.depth = 0; const f = fns.get(n)!; step(f.tok.line); f.body!(new Array(f.frame)); flush(); };
      rt.hw = h; rt.g = []; rt.ops = 0; rt.cost = 0; rt.inits.forEach(i => i([])); return { setup: run('setup'), loop: run('loop'), bytes, ram: heap };
    },
  };
}
function lev(a: string, b: string): number { const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }
