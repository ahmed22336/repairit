import { describe, expect, it } from 'vitest';
import { newGame } from '../src/sim/game';
import { CHALLENGES, checkChallenge, startChallenge } from '../src/sim/challenges';
import { project, runProjectTests } from '../src/sim/projects';
describe('debugging challenges', () => { for (const c of CHALLENGES) it(`${c.id} fails first and passes once fixed`, () => {
  const g = newGame('career', 'learning', 'T', 1), p = startChallenge(g, c.id), d = project(c.project), bad = runProjectTests(d, p.files, p.circuit); expect(bad.tests.some(t => !t.ok && !t.optional)).toBe(true); p.tests = bad.tests; expect(checkChallenge(g, p)).toBe(false);
  p.files = { 'main.ino': d.code }; p.circuit = d.solution(); p.tests = runProjectTests(d, p.files, p.circuit).tests; expect(checkChallenge(g, p)).toBe(true); expect(g.milestones[c.id]).toBe(1);
}); });
