/** Virtual soldering model. A game abstraction of heat, solder flow, wetting and overheating. */
import { clamp } from '../core/rng';
import type { Joint } from './types';
export interface PadSim { temp: number; joint: Joint; flux: number; over: number }
export const MELT = 190, HOT = 370, AMBIENT = 25;
export const newPad = (joint: Joint): PadSim => ({ temp: AMBIENT, joint: { ...joint }, flux: 0, over: 0 });
export interface IronInput { tip: number; contact: number; feed: boolean; suck: boolean; power: number }
/**
 * contact: 0..1, how squarely the tip sits on the pad (1 is centred).
 * tip: set temperature. power: heat transfer of the tool (better stations are higher, worn tips lower).
 */
export function stepPad(p: PadSim, dt: number, i: IronInput): PadSim {
  const heat = i.contact > 0 ? (i.tip - p.temp) * i.contact * i.power * 2.4 : 0;
  p.temp += (heat - (p.temp - AMBIENT) * 0.35) * dt;
  const molten = p.temp > MELT;
  if (molten && i.feed && i.contact > 0.15) { p.joint.solder = Math.min(2.6, p.joint.solder + 0.75 * dt); p.flux = Math.min(1, p.flux + dt); }
  if (molten && i.suck) p.joint.solder = Math.max(0, p.joint.solder - 1.6 * dt);
  if (molten && p.joint.solder > 0.2) {
    // Flux helps, and very hot joints oxidise instead of wetting.
    const rate = (0.55 + p.flux * 0.6) * (p.temp > HOT ? 0.2 : 1);
    p.joint.wet = clamp(p.joint.wet + rate * dt);
  }
  if (p.temp > HOT) { p.over += dt; p.joint.damage = clamp(p.joint.damage + ((p.temp - HOT) / 180) * dt); }
  if (p.joint.solder <= 0.05) p.joint.wet = 0;
  return p;
}
export function verdict(j: Joint): string {
  if (j.damage > 0.55) return 'Pad burnt';
  if (j.solder < 0.05) return 'No solder';
  if (j.solder > 2) return 'Bridged';
  if (j.solder < 0.5) return 'Starved';
  if (j.wet < 0.45) return 'Cold joint';
  if (j.damage > 0.2) return 'Overheated';
  if (j.solder > 1.6) return 'Too much solder';
  if (j.wet < 0.85) return 'Dull';
  return 'Good joint';
}
/** Average distance from an ideal line, turned into a 0..1 quality. */
export function traceQuality(points: [number, number][], a: [number, number], b: [number, number]): number {
  if (points.length < 4) return 0;
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  let sum = 0, tmin = 1, tmax = 0;
  for (const [x, y] of points) {
    const t = ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / (L * L);
    tmin = Math.min(tmin, t); tmax = Math.max(tmax, t);
    const c = clamp(t); sum += Math.hypot(x - (a[0] + c * (b[0] - a[0])), y - (a[1] + c * (b[1] - a[1])));
  }
  if (tmin > 0.12 || tmax < 0.88) return 0;
  return clamp(1 - (sum / points.length / L) * 5);
}
