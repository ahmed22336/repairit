// Dev-only: from the menu straight to a device on the bench. go('Smartphone', true) also takes it apart.
import { start } from './boot.js';
import { show } from './look.js';
export async function go(name, off, near) { if (!window.__lab.S().g) await start('sandbox'); await show(name, off, near); await new Promise(r => setTimeout(r, 1500)); const s = window.__lab.S(); return [s.panel?.id, window.__lab.engine.bench.step?.title, s.bench.tool]; }
window.go = go;
