import { describe, expect, it } from 'vitest';
import { build, caseDefaults, caseFor, caseHeight, shape, stl, threeMf } from '../src/print/cad';
import { volume } from '../src/print/geometry';
import { parseSTL, parse3MF } from '../src/print/importer';
import { finished, TEMPLATES } from '../src/pcb/samples';
import { circuitOf, fwTests, starter } from '../src/pcb/firm';
import { boxFits } from '../src/sim/fab';
import { needs } from '../src/pcb/checks';
// @ts-ignore Node types are not part of the app config
import { writeFileSync } from 'node:fs';
describe('3D studio', () => {
  it('cuts holes exactly', async () => { const b = await build([shape('box', { size: [20, 20, 10] }), shape('box', { op: 'cut', size: [10, 10, 30], pos: [0, 0, -5] })]); expect(b.volume).toBeCloseTo(3000, 1); expect(volume(b.soup)).toBeCloseTo(3000, 0); expect(b.dims).toEqual([20, 20, 10]); });
  it('builds a case that fits its board, and exports it', async () => { const d = finished('esp'); const b = await build(caseFor(d, { ...caseDefaults, height: caseHeight(d) })), lid = await build(caseFor(d, { ...caseDefaults, part: 'lid' })); expect(b.pieces).toBe(1); expect(lid.pieces).toBe(1); expect(b.inner).toBeTruthy(); expect(boxFits({ spec: needs(d) }, { inner: b.inner })).toBe(''); const s = stl(b.soup), back = parseSTL(s.buffer as ArrayBuffer); expect(back.length).toBe(b.soup.length); expect(volume(await parse3MF(threeMf(b.soup).buffer as ArrayBuffer))).toBeCloseTo(b.volume, -1); writeFileSync('node_modules/.cache/pcb/case.stl', s); }, 30000);
});
describe('firmware on designed boards', () => {
  it('runs the starter program on the ESP32 sensor board', () => { const d = TEMPLATES.find(t => t.id === 'esp')!.make(), c = circuitOf(d); expect(c.board).toBe('esp32'); const src = starter(d); expect(src).toContain('DHT dht(4, DHT22)'); const r = fwTests(d, { 'main.ino': src }); expect(r.diags.filter(x => x.sev === 'error')).toEqual([]); expect(r.results.map(x => [x.id, x.ok, x.note])).toEqual([['blink', true, expect.any(String)], ['climate', true, expect.any(String)]]); });
  it('drives motors, and stops when a driver wire is missing', () => { const d = TEMPLATES.find(t => t.id === 'motor')!.make(), src = starter(d), r = fwTests(d, { 'main.ino': src }); expect(r.results.find(x => x.id === 'motors')).toMatchObject({ ok: true }); const cut = TEMPLATES.find(t => t.id === 'motor')!.make(); cut.labels = cut.labels.filter(l => l.net !== 'VIN'); expect(fwTests(cut, { 'main.ino': src }).results.find(x => x.id === 'motors')!.ok).toBe(false); });
});
