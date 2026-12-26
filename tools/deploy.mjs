// Puts the built game (the dist folder) on the gh-pages branch of your GitHub repository, which GitHub Pages serves as a website.
// Your files, your current branch and anything you have staged are left alone. Add --check to stop before sending.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const dist = resolve('dist'), check = process.argv.includes('--check'), stop = m => { console.error(`\nNot published: ${m}`); process.exit(1); };
if (!existsSync(join(dist, 'index.html'))) stop('there is no built game. Run: npm run deploy');
const files = (d, p = '') => readdirSync(d).flatMap(f => statSync(join(d, f)).isDirectory() ? files(join(d, f), `${p}${f}/`) : [`${p}${f}`]), list = files(dist);
const odd = list.filter(f => /(^|\/)\.env|\.(pem|key|log|map)$|node_modules/i.test(f)); if (odd.length) stop(`these files should not be public: ${odd.join(', ')}`);
const git = (args, env = {}) => execFileSync('git', ['-c', 'gc.auto=0', '-c', 'maintenance.auto=false', ...args], { encoding: 'utf8', env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] }).trim(), soft = args => { try { return git(args); } catch { return ''; } };
const url = soft(['remote', 'get-url', 'origin']), m = /github\.com[:/]([^/]+)\/(.+?)(\.git)?$/.exec(url); if (!m) stop('this folder has no GitHub repository as "origin".');
writeFileSync(join(dist, '.nojekyll'), ''); const tmp = mkdtempSync(join(tmpdir(), 'deploy-')), mail = `${m[1]}@users.noreply.github.com`, env = { GIT_INDEX_FILE: join(tmp, 'index'), GIT_AUTHOR_NAME: m[1], GIT_COMMITTER_NAME: m[1], GIT_AUTHOR_EMAIL: mail, GIT_COMMITTER_EMAIL: mail };
try {
  const old = soft(['ls-remote', 'origin', 'refs/heads/gh-pages']).split(/\s/)[0]; if (old && !soft(['cat-file', '-t', old])) git(['fetch', '--quiet', 'origin', 'gh-pages']);
  git([`--work-tree=${dist}`, 'add', '--all', '--force', '.'], env); const tree = git(['write-tree'], env); if (old && git(['rev-parse', `${old}^{tree}`]) === tree) { console.log('The website already has this version.'); process.exit(0); }
  const commit = git(['commit-tree', tree, ...(old ? ['-p', old] : []), '-m', 'Publish the game'], env); console.log(`${list.length} files ready (${(list.reduce((a, f) => a + statSync(join(dist, f)).size, 0) / 1e6).toFixed(1)} MB).`);
  if (check) { console.log('Check only: nothing was sent.'); } else { git(['push', 'origin', `${commit}:refs/heads/gh-pages`]); console.log(`Published. In a minute or two it is live at https://${m[1].toLowerCase()}.github.io/${m[2]}/`); }
} catch (e) { stop(String(e.stderr || e.message).trim()); } finally { rmSync(tmp, { recursive: true, force: true }); }
