/* surviving a restart: sessions on disk, and a client that reconnects */
const path = require('path');
const fs = require('fs');
const ROOT = process.env.NISK_ROOT || path.join(__dirname, '..');
const WebSocketLib = require(path.join(ROOT, 'node_modules', 'ws'));
const PORT = 8152;
process.env.PORT = PORT;
for (const f of ['accounts.json', 'sessions.json']) {
  try { fs.unlinkSync(path.join(ROOT, 'data', f)); } catch (e) {}
}

const fail = [];
const check = (n, c, e) => { if (!c) fail.push(n); console.log((c ? 'PASS ' : 'FAIL ') + n + (e !== undefined ? ' :: ' + e : '')); };
const wait = ms => new Promise(r => setTimeout(r, ms));

function rawClient() {
  const ws = new WebSocketLib('ws://127.0.0.1:' + PORT + '/ws');
  ws.on('error', () => {});
  const c = { ws, profile: null };
  ws.on('message', raw => { const m = JSON.parse(raw); if (m.t === 'profile') c.profile = m; });
  return c;
}

(async () => {
  let api = require(path.join(ROOT, 'server.js'));
  await wait(300);

  const a = rawClient(); await wait(250);
  a.ws.send(JSON.stringify({ t: 'register', name: 'sita', pass: 'hunter22' }));
  await wait(350);
  check('registered', !!a.profile, a.profile && a.profile.name);
  const session = a.profile.session;

  await wait(400);
  const sessFile = path.join(ROOT, 'data', 'sessions.json');
  check('the session is written to disk', fs.existsSync(sessFile));
  const saved = JSON.parse(fs.readFileSync(sessFile, 'utf8'));
  check('the token is in the file', Object.values(saved.sessions).includes('sita'),
    Object.keys(saved.sessions).length + ' session(s)');

  a.ws.close();
  await wait(200);

  /* simulate the instance sleeping and waking */
  api.wss.close(); api.server.close();
  await wait(500);
  delete require.cache[require.resolve(path.join(ROOT, 'server.js'))];
  api = require(path.join(ROOT, 'server.js'));
  await wait(500);

  const b = rawClient(); await wait(300);
  b.ws.send(JSON.stringify({ t: 'resume', session }));
  await wait(400);
  check('the same session still works after a restart', !!b.profile && b.profile.name === 'sita',
    b.profile ? b.profile.name : 'no profile');

  b.ws.close();
  await wait(200);

  /* the client side: a dropped socket schedules a retry */
  NET.status = 'connected';
  NET.attempt = 0;
  NET.reconnectTimer = null;
  netScheduleReconnect();
  check('a dropped socket goes to reconnecting', NET.status === 'reconnecting', NET.status);
  check('a retry is scheduled', !!NET.reconnectTimer);
  if (NET.reconnectTimer) { clearTimeout(NET.reconnectTimer); NET.reconnectTimer = null; }

  NET.attempt = 99;
  netScheduleReconnect();
  check('it gives up after repeated failures', NET.status === 'offline', NET.status);
  if (NET.reconnectTimer) { clearTimeout(NET.reconnectTimer); NET.reconnectTimer = null; }

  console.log(fail.length ? 'FAILURES: ' + fail.join(', ') : 'ALL RESILIENCE CHECKS PASSED');
  api.wss.close(); api.server.close();
  process.exit(fail.length ? 1 : 0);
})();
