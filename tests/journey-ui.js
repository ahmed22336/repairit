// Plays one paid order from request to delivery using only the buttons a player sees.
export async function run(opts = {}) {
  const log = [], l = window.__lab, W = ms => new Promise(r => setTimeout(r, ms)), g = () => l.S().g, all = () => [...document.querySelectorAll('.lap button, .lap summary, .panel button, [role=dialog] button')], find = t => all().find(b => !b.disabled && ((b.textContent || '').trim().startsWith(t) || (b.ariaLabel || '').startsWith(t)));
  const b = async (t, must = true, ms = 450) => { const q = find(t); if (!q) { if (must) throw new Error(`no button "${t}" after ${log.at(-1)}: ${(document.querySelector('.lapmain') || document.body).innerText.slice(0, 900)}`); return false; } q.click(); log.push(t); await W(ms); return true; };
  const open = async (app, arg, ms = 900) => { l.S().open(null); await W(80); l.S().open({ id: 'laptop', app, arg }); await W(ms); await b('Got it', false, 250); };
  const id = () => g().fab.orders.find(o => o.status === 'active')?.design, waitAll = async (n = 20) => { for (let i = 0; i < n; i++) { if (!(await b('Wait until done', false, 350))) { l.act(x => { if (x.min > 1000) { x.day++; x.min = 540; } }); if (!find('Wait until done') && !document.querySelector('[title^="This finishes"]')) return; } } };
  window.J = { b, open, W, g, id, waitAll, log, find, all }; return 'ready';
}
// Accept, draw, lay out and check.
export async function design() { const { b, open, W, id } = window.J; await open('work', 'orders'); await b('Send quote'); if (!id()) await b('Answer their offer'); await b('Design the board'); await b('Got it', false); await b('Start from the example'); await W(700); await b('Board'); await b('Place parts'); await W(400); await b('Draw all traces', true, 4500); await b('Checks', true, 700); return document.querySelector('.lapmain').innerText.slice(0, 1200); }
export async function boot() { await new Promise(r => setTimeout(r, 2500)); const b = await import('/tests/boot.js?' + Date.now()); await b.start('career'); await run(); const f = await import('/src/sim/fab.ts'), { mulberry } = await import('/src/core/rng.ts'); window.__lab.act(g => { g.level = 4; g.cash = 9000; g.tier = 2; g.tutorial = -1; g.equipment.printer = { ...Object.values(g.equipment)[0] }; f.makeOffer(g, mulberry(4), 'climate'); }); }
// The whole order: draw, buy machines, produce, test, assemble, program, print cases, box and deliver.
export async function whole() {
  const J = window.J, { b, open, W, g, id, waitAll, find } = J, lap = t => document.querySelector('.lapmain').innerText.includes(t), make = () => open('work', 'make:' + id()), out = {}; await design(); const key = id();
  await make(); await b('Create files'); for (let i = 0; i < 6 && await b('See machine', false); i++) { await b('Buy and install'); await make(); } await b('Buy what is missing', false); await b('Start production');
  for (let i = 0; i < 20 && !g().fab.lots[0]; i++) { await b('Run a test strip', false, 200); if (await b('Start,', false, 200)) await waitAll(3); }
  await b('Inspect'); await waitAll(3); await b('Electrical test'); await waitAll(3); await b('Buy missing parts', false); await b('Assemble'); await waitAll(6); await b('Write the program'); await b('Got it', false); await b('Test on this board', true, 2200); await make(); await b('Load the program');
  await b('Design a case'); await b('Got it', false); await b('Create this model', true, 1300); await b('Got it', false); await b('Send to printer', true, 2000); await b('Got it', false); await b('Order filament', true, 700); out.filament = lap('PLA');
  const row = [...document.querySelectorAll('.lapmain tr')].find(r => /^PLA/.test(r.innerText)); row.querySelector('button').click(); J.log.push('buy PLA'); await W(400); out.cash = g().cash; out.key = key; return out;
}
// Prints the cases, boxes the boards, delivers. Prints are finished by moving the clock with the game's own wait buttons.
export async function finish() {
  const J = window.J, { b, open, W, g, id, find } = J, out = {}; J.log.length = 0; find('Printer Manager').click(); await W(1800); out.kept = document.querySelector('.lapmain').innerText.includes('Room climate display case');
  const r = [...document.querySelectorAll('.lapmain input[type=range]')].find(x => /^Copies/.test(x.closest('label')?.innerText || x.parentElement.innerText || '')); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(r, '2'); r.dispatchEvent(new Event('input', { bubbles: true })); await W(1500); out.info = document.querySelector('.lapmain').innerText.match(/\d+ h \d+ min.*/)?.[0];
  await b('Start print', true, 900); out.btn = J.all().filter(x => !x.closest('nav')).map(x => x.textContent.trim()).filter(Boolean).join('|'); return out;
}
export async function deliver() {
  const J = window.J, { b, open, W, g, id } = J, out = {}, btns = () => J.all().filter(x => !x.closest('nav')).map(x => x.textContent.trim() + (x.disabled ? '(off)' : '')).filter(Boolean).slice(0, 14).join('|'); J.log.length = 0;
  await b('Wait until done', true, 900); out.status = g().print?.status; out.after = btns(); await W(2500); await b('Collect', true, 700); out.printed = g().printed.map(p => p.name + ' ' + p.quality); await open('work', 'make:' + id()); out.make = btns(); await b('Fit into', true, 700); out.boxed = g().fab.lots[0].boxed;
  await open('work', 'orders'); out.ticks = [...document.querySelectorAll('.ticks div')].map(x => x.className + ':' + x.innerText); const c = g().cash, rep = g().rep; await b('Deliver', true, 900); out.paid = g().cash - c; out.rep = g().rep - rep; out.order = g().fab.orders.map(o => o.status + ' ' + (o.review ?? o.stars ?? '')); out.rest = g().fab.lots.length; return out;
}
const put = (e, v) => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value').set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); };
// Lists the finished boards, waits for buyers, ships, and handles what comes back.
export async function sell() {
  const { b, open, W, g, id } = window.J, out = {}, { tick, endDay } = await import('/src/sim/game.ts'), day = () => window.__lab.act(x => { for (let i = 0; i < 200 && x.min < 1075; i++) tick(x, 5); endDay(x); });
  await open('work', 'make:' + id()); await b('Sell online'); document.querySelector('.shot').click(); await W(1300); put(document.querySelector('.sell textarea'), 'Assembled ESP32 climate board with a DHT22 sensor and OLED display. Programmed and tested.'); await W(150); await b('Put it in the store', true, 600); out.listed = g().fab.listings.map(l => [l.title, l.price, l.qty, !!l.photo]);
  for (let d = 0; d < 20 && !g().fab.sales.length; d++) { day(); await W(30); } out.day = g().day; await open('store', 'orders'); const c = g().cash; out.ship = await b('Ship', false, 500) || await b('Pack', false, 500); out.after = g().fab.sales.map(s => s.status); for (let d = 0; d < 6 && g().fab.sales.some(s => s.status === 'shipped'); d++) day(); await W(200); out.end = g().fab.sales.map(s => [s.status, s.stars, s.paid]); out.cash = g().cash - c; out.txt = document.querySelector('.lapmain').innerText.slice(0, 500); return out;
}
// Every free course: lessons, a wrong and then the right answers, and the certificate check.
export async function learn() {
  const { b, open, W, g } = window.J, out = {}, { COURSES } = await import('/src/sim/courses.ts'); window.__lab.act(x => { for (const c of COURSES) x.fab.courses[c.id] = { lessons: [], quiz: 0, practical: false, owned: true }; });
  await open('learn', undefined, 1500);
  for (const c of COURSES) { window.__lab.S().open(null); await W(60); window.__lab.S().open({ id: 'laptop', app: 'learn', arg: c.id }); await W(260); await b('Got it', false, 60); for (let i = 0; i < c.lessons.length; i++) { const r = document.querySelector('.demo input[type=range]'); if (r) { put(r, '80'); await W(20); } if (!(await b('Next lesson', false, 40))) await b('Go to the questions', false, 60); } const f = [...document.querySelectorAll('.quiz')]; let wrong = 0; f.forEach((q, i) => { [...q.querySelectorAll('button')][(c.quiz[i].right + 1) % c.quiz[i].a.length].click(); }); await W(60); wrong = document.querySelectorAll('.quiz .wrong').length; for (let i = 0; i < c.quiz.length; i++) { document.querySelectorAll('.quiz')[i].querySelectorAll('button')[c.quiz[i].right].click(); await W(25); } await W(60); const s = g().fab.courses[c.id]; out[c.id] = [s.lessons.length === c.lessons.length, wrong === c.quiz.length, s.quiz === c.quiz.length, !!s.practical, !!s.cert]; }
  return out;
}
