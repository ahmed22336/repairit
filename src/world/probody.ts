/** Base cabinet of the professional printer: filament dryer drawer, control column and casters. */
import { Kit, M, mat } from './kit';
import { pbr as p } from './models3d';
export function proBody(): Kit {
  const k = new Kit(), X = Math.PI / 2; for (const a of [-1, 1]) for (const b of [-1, 1]) { k.box(p('steel'), 0.035, 0.03, 0.045, a * 0.4, 0.07, b * 0.29, 0, 0.004); k.cyl(M.rubber(), 0.034, 0.034, 0.026, a * 0.4, 0.034, b * 0.29, 0, X, 22); }
  k.box(p('panel'), 0.96, 0.42, 0.74, 0, 0.295, 0, 0, 0.018); k.box(p('dark'), 0.9, 0.012, 0.68, 0, 0.511, 0, 0, 0.004); k.box(p('blue'), 0.962, 0.014, 0.742, 0, 0.475, 0, 0, 0.004);
  k.box(p('dark'), 0.56, 0.3, 0.012, -0.15, 0.28, 0.372, 0, 0.008); k.box(p('glassclear'), 0.5, 0.24, 0.006, -0.15, 0.28, 0.381, 0, 0); (['#3f8fb5', '#c8402f', '#e6e2d6', '#2c2f32'] as const).forEach((c, i) => { const x = -0.335 + i * 0.123; k.cyl(p('black'), 0.1, 0.1, 0.006, x - 0.028, 0.28, 0.3, 0, X, 36); k.cyl(p('black'), 0.1, 0.1, 0.006, x + 0.028, 0.28, 0.3, 0, X, 36); k.cyl(mat(c, 0.45), 0.082, 0.082, 0.05, x, 0.28, 0.3, 0, X, 36); });
  for (const s of [-1, 1]) k.cyl(p('steel'), 0.005, 0.005, 0.025, -0.15 + s * 0.07, 0.408, 0.388, X, 0, 12); k.cyl(p('steel'), 0.007, 0.007, 0.16, -0.15, 0.408, 0.4, 0, X, 14);
  k.box(p('beige'), 0.24, 0.3, 0.01, 0.31, 0.28, 0.372, 0, 0.006); for (let i = 0; i < 8; i++) k.box(M.black(), 0.16, 0.006, 0.003, 0.31, 0.17 + i * 0.015, 0.378, 0, 0); k.box(mat('#e6b21e', 0.45), 0.062, 0.062, 0.03, 0.31, 0.37, 0.39, 0, 0.006); k.cyl(p('red'), 0.021, 0.024, 0.02, 0.31, 0.37, 0.414, X, 0, 26);
  return k;
}
