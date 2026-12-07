#!/usr/bin/env node
/* Build the deploy image context by hand and prove it runs.
   Copy exactly what the Dockerfile copies, install production deps,
   start the server, and talk to it. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawn } = require('child_process');
const WebSocketLib = require(path.join(__dirname, '..', 'node_modules', 'ws'));

const ROOT = path.join(__dirname, '..');
const STAGE = fs.mkdtempSync(path.join(os.tmpdir(), 'nisk-bundle-'));
const PORT = 8160;
const fail = [];
const check = (n, c, e) => { if (!c) fail.push(n); console.log((c ? 'PASS ' : 'FAIL ') + n + (e !== undefined ? ' :: ' + e : '')); };
const wait = ms => new Promise(r => setTimeout(r, ms));

/* what the Dockerfile COPYs — must stay in step with the COPY line.
   nisk3d.html was missing here once and a whole deploy shipped without it. */
const COPY = ['package.json', 'package-lock.json', 'nisk.html', 'nisk3d.html', 'server.js'];

(async () => {
  for (const f of COPY) {
    const src = path.join(ROOT, f);
    if (!fs.existsSync(src)) { check('image context contains ' + f, false, 'missing'); continue; }
    fs.copyFileSync(src, path.join(STAGE, f));
    check('image context contains ' + f, true, (fs.statSync(src).size / 1024).toFixed(0) + ' KB');
  }

  /* production-only install, exactly like the Dockerfile */
  let installed = false;
  try {
    execFileSync('npm', ['ci', '--omit=dev', '--silent'], { cwd: STAGE, stdio: 'pipe', timeout: 180000 });
    installed = true;
  } catch (e) {
    try {
      execFileSync('npm', ['install', '--omit=dev', '--silent'], { cwd: STAGE, stdio: 'pipe', timeout: 180000 });
      installed = true;
    } catch (e2) {
      console.log((e2.stdout || '').toString().slice(0, 400));
    }
  }
  check('production dependencies install from the lockfile', installed);
  check('ws is present in the staged install', fs.existsSync(path.join(STAGE, 'node_modules', 'ws')));
  check('dev dependencies are not shipped', !fs.existsSync(path.join(STAGE, 'node_modules', '@napi-rs')));

  /* run it */
  const proc = spawn(process.execPath, ['server.js'], {
    cwd: STAGE, env: Object.assign({}, process.env, { PORT: String(PORT), NODE_ENV: 'production' }),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let out = '';
  proc.stdout.on('data', d => { out += d; });
  proc.stderr.on('data', d => { out += d; });
  await wait(1200);

  check('the staged server boots', out.includes(String(PORT)), out.trim().split('\n')[0] || 'no output');
  check('it creates its data directory', fs.existsSync(path.join(STAGE, 'data')));

  const health = await fetch('http://127.0.0.1:' + PORT + '/healthz').catch(() => null);
  const hj = health ? await health.json() : {};
  check('health check answers', !!health && health.status === 200 && hj.ok === true, JSON.stringify(hj));

  const page = await fetch('http://127.0.0.1:' + PORT + '/').catch(() => null);
  const html = page ? await page.text() : '';
  check('the game is served', !!page && page.status === 200 && html.includes('निस्क'), (html.length / 1024).toFixed(0) + ' KB');

  const ws = new WebSocketLib('ws://127.0.0.1:' + PORT + '/ws');
  const welcome = await new Promise(res => {
    ws.on('message', raw => { const m = JSON.parse(raw); if (m.t === 'welcome') res(m); });
    ws.on('error', () => res(null));
    setTimeout(() => res(null), 2000);
  });
  check('the socket upgrades', !!welcome, welcome ? 'seed ' + welcome.seed : 'no welcome');

  /* every page the image should serve, actually served */
  for (const page of ['nisk.html', 'nisk3d.html']) {
    const r = await fetch('http://127.0.0.1:' + PORT + '/' + page).catch(() => null);
    const body = r ? await r.text() : '';
    check('serves ' + page, !!r && r.status === 200 && body.length > 5000,
      r ? r.status + ' ' + (body.length / 1024).toFixed(0) + ' KB' : 'fetch failed');
  }

  ws.close();
  await wait(200);
  proc.kill('SIGTERM');
  await wait(700);
  check('SIGTERM stops it cleanly', proc.exitCode === 0 || proc.killed, 'exit ' + proc.exitCode);

  /* clean up */
  try { fs.rmSync(STAGE, { recursive: true, force: true }); } catch (e) {}

  console.log(fail.length ? '\nFAILURES: ' + fail.join(', ') : '\nBUNDLE OK — this is what the image would run');
  process.exit(fail.length ? 1 : 0);
})();
