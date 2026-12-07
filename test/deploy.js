/* pretend we are on a host: production env, health check, static, socket */
const path = require('path');
const ROOT = process.env.NISK_ROOT || path.join(__dirname, '..');
process.env.NODE_ENV = 'production';
process.env.PORT = 8130;
const { spawn } = require('child_process');
const WebSocketLib = require(ROOT + '/node_modules/ws');
const fail = [];
const check = (n, c, e) => { if (!c) fail.push(n); console.log((c ? 'PASS ' : 'FAIL ') + n + (e !== undefined ? ' :: ' + e : '')); };
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const proc = spawn(process.execPath, [ROOT + '/server.js'], {
    env: Object.assign({}, process.env, { PORT: '8130', NODE_ENV: 'production' }),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let out = '';
  proc.stdout.on('data', d => { out += d; });
  await wait(900);

  check('server starts in production mode', out.includes('8130'), out.trim().split('\n')[0]);

  const health = await fetch('http://127.0.0.1:8130/healthz');
  const hj = await health.json();
  check('health endpoint answers', health.status === 200 && hj.ok === true, JSON.stringify(hj));
  check('health reports a room seed', typeof hj.seed === 'number', hj.seed);

  const page = await fetch('http://127.0.0.1:8130/');
  const html = await page.text();
  check('game is served at the root', page.status === 200 && html.includes('निस्क'), html.length + ' bytes');
  check('html is not cached', (page.headers.get('cache-control') || '').includes('no-cache'), page.headers.get('cache-control'));

  const missing = await fetch('http://127.0.0.1:8130/nope.txt');
  check('unknown paths 404', missing.status === 404, missing.status);

  const ws = new WebSocketLib('ws://127.0.0.1:8130/ws');
  const welcomed = await new Promise(res => {
    ws.on('message', raw => { const m = JSON.parse(raw); if (m.t === 'welcome') res(m); });
    ws.on('error', () => res(null));
    setTimeout(() => res(null), 1500);
  });
  check('websocket upgrade works', !!welcomed, welcomed ? 'id ' + welcomed.id + ' seed ' + welcomed.seed : 'no welcome');

  const h2 = await (await fetch('http://127.0.0.1:8130/healthz')).json();
  check('health counts the connected player', h2.players === 1, h2.players + ' players');

  ws.close();
  await wait(300);
  proc.kill('SIGTERM');
  await wait(600);
  check('SIGTERM shuts the server down', proc.killed || proc.exitCode !== null, 'exit ' + proc.exitCode);

  console.log(fail.length ? 'FAILURES: ' + fail.join(', ') : 'ALL DEPLOY CHECKS PASSED');
  process.exit(fail.length ? 1 : 0);
})();
