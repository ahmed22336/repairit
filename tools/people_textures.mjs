/** Converts the CC0 MPFB textures the game uses to compact WebP files. node tools/people_textures.mjs <mpfb data folder> <output folder> */
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const [data, out] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const SKIN = { sk_cm: ['young_caucasian_male', 1536], sk_cm2: ['young_caucasian_male2', 1536], sk_am: ['young_asian_male', 1536], sk_bm: ['young_african_male', 1536], sk_om: ['middleage_caucasian_male', 1536], sk_cf: ['young_caucasian_female', 1536], sk_cf2: ['young_caucasian_female2', 1536], sk_af: ['young_asian_female', 1536], sk_bf: ['young_african_female', 1536], sk_of: ['middleage_caucasian_female', 1536] };
const jobs = Object.entries(SKIN).map(([n, [d, s]]) => ['skins/' + d, n, s]);
for (const h of ['afro01', 'braid01', 'long01', 'ponytail01', 'short01', 'short02', 'short03', 'short04']) jobs.push(['hair/' + h, h, 1024]);
for (let i = 1; i < 13; i++) { const e = 'eyebrow' + String(i).padStart(3, '0'); jobs.push(['eyebrows/' + e, e, 512]); }
for (const c of ['female_casualsuit01', 'female_elegantsuit01', 'male_casualsuit02', 'male_casualsuit03', 'male_casualsuit04', 'male_casualsuit05', 'male_casualsuit06', 'male_elegantsuit01', 'male_worksuit01']) jobs.push(['clothes/' + c, c, 1024]);
for (let i = 1; i < 7; i++) jobs.push(['clothes/shoes0' + i, 'shoes0' + i, 512]);
jobs.push(['eyelashes/eyelashes01', 'lashes', 256], ['teeth/teeth_base', 'teeth', 512]);
const conv = (f, o, s, q) => execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', f, '-vf', `scale='min(${s},iw)':-2:flags=lanczos`, '-c:v', 'libwebp', '-quality', String(q), path.join(out, o + '.webp')]);
for (const [dir, name, s] of jobs) { const D = path.join(data, dir), m = fs.readFileSync(path.join(D, fs.readdirSync(D).find(f => f.endsWith('.mhmat'))), 'utf8'), get = k => m.match(new RegExp('^' + k + '\\s+(.+)$', 'm'))?.[1].trim(), d = get('diffuseTexture'), n = get('normalmapTexture'); if (!d) { console.log('no texture', dir); continue; } conv(path.join(D, d), name, s, 84); if (n && !dir.startsWith('hair')) conv(path.join(D, n), name + '_n', s, 88); }
for (const e of ['brown', 'brownlight', 'blue', 'green']) conv(path.join(data, 'eyes/materials', e + '_eye.png'), 'eye_' + e, 512, 88);
