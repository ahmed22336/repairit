import { describe, expect, it } from 'vitest';
import { compile } from '../src/firmware/compiler';
import { newPart } from '../src/firmware/circuit';
import { simulate, world } from '../src/firmware/simulator';
import { PROJECTS, runProjectTests } from '../src/sim/projects';
const run = (code: string, board: 'uno' | 'esp32' = 'uno', s = 0.2) => simulate({ 'main.ino': code }, { parts: [newPart(board, 0, 0, 'mcu')], wires: [] }, s, world());
const out = (body: string, board: 'uno' | 'esp32' = 'uno') => { const r = run(`void setup(){Serial.begin(9600);${body}} void loop(){delay(100);}`, board); return r.sim ? r.sim.serialOut.replace(/\r/g, '').trim() : 'ERR ' + r.diags.find(d => d.sev === 'error')?.msg; };
const errs = (code: string) => { const r = compile({ 'main.ino': code }, 'uno'); return r.diags.filter(d => d.sev === 'error'); };
describe('compiler', () => {
  it('does integer and float arithmetic like C', () => {
    expect(out('Serial.println(7/2); Serial.println(7/2.0); Serial.println(-7%3); Serial.println(1+2*3);')).toBe('3\n3.50\n-1\n7');
    expect(out('int a=32767; a++; Serial.println(a);')).toBe('-32768'); expect(out('int a=32767; a++; Serial.println(a);', 'esp32')).toBe('32768');
    expect(out('byte b=250; b+=10; Serial.println(b); unsigned long u=0; u--; Serial.println(u);')).toBe('4\n4294967295');
  });
  it('runs loops, switch, arrays, functions and recursion', () => {
    const r = run('int fib(int n){ if(n<2) return n; return fib(n-1)+fib(n-2);} int d[]={3,1,2}; void setup(){Serial.begin(9600); for(int i=0;i<3;i++){ if(i==1) continue; Serial.print(d[i]); } switch(d[0]){case 1: Serial.print("x"); break; case 3: Serial.print("t"); default: Serial.print("d");} int k=0; while(true){ if(++k>4) break; } do{k--;}while(k>2); Serial.print(k); Serial.println(fib(12)); } void loop(){delay(50);}');
    expect(r.sim!.serialOut.trim()).toBe('32td2144');
  });
  it('supports strings, statics, defines, enums and prototypes', () => {
    const r = run('#define N 3\nenum M {OFF, ON=5, X};\nvoid setup(){Serial.begin(9600); Serial.println("a"+String(1.5,1)+N); Serial.println(X); tick(); tick();}\nvoid tick(){ static int n=0; n++; Serial.println(n);}\nvoid loop(){delay(9);}');
    expect(r.sim!.serialOut.replace(/\r/g, '').trim()).toBe('a1.53\n6\n1\n2');
  });
  it('reports useful errors with line numbers', () => {
    expect(errs('void setup(){\n int a = 5\n}\nvoid loop(){}')[0]).toMatchObject({ line: 2, msg: expect.stringContaining("expected ';'") });
    expect(errs('void setup(){ digitalwrite(1,1);}\nvoid loop(){}')[0].msg).toContain("did you mean 'digitalWrite'");
    expect(errs('void setup(){}')[0].msg).toContain("undefined reference to 'loop'"); expect(errs('Servo s; void setup(){} void loop(){}')[0].msg).toContain('#include <Servo.h>');
    expect(errs('void setup(){ const int a=1; a=2; } void loop(){}')[0].msg).toContain('read-only'); expect(errs('void setup(){ delay(); } void loop(){}')[0].msg).toContain('too few');
    expect(errs('int f(){ return 1; } void setup(){ String s = 5 * "a"; } void loop(){}').length).toBeGreaterThan(0); expect(errs('void setup(){ { } void loop(){}').length).toBeGreaterThan(0);
  });
  it('contains runaway and faulty programs', () => {
    expect(run('void setup(){ while(true){} } void loop(){}').sim!.fault).toContain('Watchdog'); expect(run('int f(int x){return f(x);} void setup(){ f(1);} void loop(){}').sim!.fault).toContain('Stack overflow');
    expect(run('int a[3]; void setup(){ int i=3; a[i]=1;} void loop(){}').sim!.fault).toContain('out of bounds'); expect(run('void setup(){ int z=0; int q=1/z; } void loop(){}').sim!.fault).toContain('Division by zero');
  });
  it('cannot reach the host environment', () => { for (const w of ['window', 'eval', 'fetch', 'constructor', '__proto__', 'globalThis', 'toString', 'hasOwnProperty']) expect(errs(`void setup(){ ${w}(1); } void loop(){}`).length, w).toBeGreaterThan(0); });
});
describe('circuit', () => {
  const blink = 'void setup(){pinMode(9,OUTPUT);digitalWrite(9,HIGH);} void loop(){delay(10);}';
  it('burns an LED without a resistor and lights one with it', () => {
    const led = newPart('led', 0, 0, 'l'); const w = (a: string, b: string) => ({ a, b, color: '' });
    const bad = simulate({ 'main.ino': blink }, { parts: [newPart('uno', 0, 0, 'mcu'), led], wires: [w('mcu.D9', 'l.A'), w('l.K', 'mcu.GND')] }, 0.3, world()).sim!; expect(bad.issues.join()).toContain('burnt'); expect(bad.burnt.has('l')).toBe(true);
    const parts = [newPart('uno', 0, 0, 'mcu'), led, newPart('resistor', 0, 0, 'r')]; const ok = simulate({ 'main.ino': blink }, { parts, wires: [w('mcu.D9', 'r.1'), w('r.2', 'l.A'), w('l.K', 'mcu.GND')] }, 0.3, world()).sim!; expect(ok.issues).toEqual([]); expect(ok.frames.at(-1)!.parts.l).toBeGreaterThan(0.3);
    const rev = simulate({ 'main.ino': blink }, { parts, wires: [w('mcu.D9', 'r.1'), w('r.2', 'l.K'), w('l.A', 'mcu.GND')] }, 0.3, world()).sim!; expect(rev.frames.at(-1)!.parts.l).toBe(0);
  });
});
describe('projects', () => {
  for (const p of PROJECTS.filter(x => !x.printOnly)) {
    it(`${p.id}: reference solution passes`, () => { const r = runProjectTests(p, { 'main.ino': p.code }, p.solution()); expect(r.diags.filter(d => d.sev === 'error')).toEqual([]); expect(r.tests.filter(t => !t.ok), r.issues.join('; ')).toEqual([]); expect(r.issues).toEqual([]); });
    it(`${p.id}: starter compiles but does not pass`, () => { const r = runProjectTests(p, { 'main.ino': p.starter }, p.solution()); expect(r.diags.filter(d => d.sev === 'error')).toEqual([]); expect(r.tests.some(t => !t.ok && !t.optional)).toBe(true); });
    it(`${p.id}: fails without wiring`, () => { const c = p.solution(); c.wires = []; expect(runProjectTests(p, { 'main.ino': p.code }, c).tests.every(t => t.ok)).toBe(false); });
  }
  it('robot fails when one motor is wired backwards', () => { const p = PROJECTS.find(x => x.id === 'robot')!, c = p.solution(); for (const w of c.wires) { if (w.b === 'm2.A') w.b = 'm2.B'; else if (w.b === 'm2.B') w.b = 'm2.A'; } expect(runProjectTests(p, { 'main.ino': p.code }, c).tests[1].ok).toBe(false); });
  it('robot fails without a shared ground', () => { const p = PROJECTS.find(x => x.id === 'robot')!, c = p.solution(); c.wires = c.wires.filter(w => !(w.a === 'drv.GND' && w.b === 'mcu.GND')); expect(runProjectTests(p, { 'main.ino': p.code }, c).tests[0].ok).toBe(false); });
});
