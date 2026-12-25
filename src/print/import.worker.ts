import wasmUrl from 'occt-import-js/dist/occt-import-js.wasm?url';
import { ImportError, LIMITS, parse3MF, parseOBJ, parseSTL, validate } from './importer';
import type { Soup } from './geometry';
async function step(buf: ArrayBuffer): Promise<Soup> {
  const occt = (await import('occt-import-js')).default, o = await occt({ locateFile: () => wasmUrl });
  const r = o.ReadStepFile(new Uint8Array(buf), { linearUnit: 'millimeter', linearDeflectionType: 'bounding_box_ratio', linearDeflection: 0.002, angularDeflection: 0.4 });
  if (!r.success || !r.meshes?.length) throw new ImportError('This STEP file could not be converted into a mesh.');
  let n = 0; for (const m of r.meshes) n += m.index.array.length / 3; if (n > LIMITS.tris) throw new ImportError(`Too complex: the converted model has ${Math.round(n).toLocaleString()} triangles.`);
  const out = new Float32Array(n * 9); let k = 0; for (const m of r.meshes) { const p = m.attributes.position.array; for (const i of m.index.array as number[]) { out[k++] = p[i * 3]; out[k++] = p[i * 3 + 1]; out[k++] = p[i * 3 + 2]; } } return out;
}
self.onmessage = async (e: MessageEvent<{ ext: string; buf: ArrayBuffer }>) => {
  const { ext, buf } = e.data;
  try { const s = ext === 'stl' ? parseSTL(buf) : ext === 'obj' ? parseOBJ(new TextDecoder().decode(buf)) : ext === '3mf' ? await parse3MF(buf) : await step(buf); const soup = validate(s); (self as unknown as Worker).postMessage({ ok: true, soup }, [soup.buffer as ArrayBuffer]); }
  catch (x) { (self as unknown as Worker).postMessage({ ok: false, error: x instanceof ImportError ? x.message : 'This file could not be read.' }); }
};
