/* registration, login, sessions and storage — against the live server */
const path = require('path');
const fs = require('fs');
const ROOT = process.env.NISK_ROOT || path.join(__dirname, '..');
const WebSocketLib = require(path.join(ROOT, 'node_modules', 'ws'));
const PORT = 8151;
process.env.PORT = PORT;
const ACC = path.join(ROOT, 'data', 'accounts.json');
try { if (fs.existsSync(ACC)) fs.unlinkSync(ACC); } catch (e) {}

const fail = [];
const check = (n, c, e) => { if (!c) fail.push(n); console.log((c ? 'PASS ' : 'FAIL ') + n + (e !== undefined ? ' :: ' + e : '')); };
const wait = ms => new Promise(r => setTimeout(r, ms));

function client() {
  const ws = new WebSocketLib('ws://127.0.0.1:' + PORT + '/ws');
  ws.on('error', () => {});
  const c = { ws, profile: null, fail: null };
  ws.on('message', raw => {
    const m = JSON.parse(raw);
    if (m.t === 'profile') c.profile = m;
    if (m.t === 'ev' && m.ev === 'authfail') c.fail = m.why;
  });
  return c;
}
const send = (c, o) => c.ws.send(JSON.stringify(o));

(async () => {
  let api = require(path.join(ROOT, 'server.js'));
  await wait(300);

  /* --- registration --- */
  const a = client(); await wait(250);
  send(a, { t: 'register', name: 'sita', pass: 'hunter22' });
  await wait(300);
  check('registering returns a profile', !!a.profile && a.profile.name === 'sita', a.profile && a.profile.name);
  check('registering returns a session token', !!a.profile && typeof a.profile.session === 'string' && a.profile.session.length >= 32,
    a.profile && (a.profile.session || '').slice(0, 8) + '…');
  const session = a.profile.session;

  const b = client(); await wait(250);
  send(b, { t: 'register', name: 'SITA', pass: 'different1' });
  await wait(300);
  check('a taken name is refused, case-insensitively', b.fail === 'that name is taken', b.fail);

  const c = client(); await wait(250);
  send(c, { t: 'register', name: 'ram', pass: '123' });
  await wait(300);
  check('a short password is refused', /at least/.test(c.fail || ''), c.fail);
  send(c, { t: 'register', name: 'r!', pass: 'hunter22' });
  await wait(300);
  check('an invalid name is refused', /letters/.test(c.fail || ''), c.fail);

  /* --- login --- */
  const d = client(); await wait(250);
  send(d, { t: 'login', name: 'sita', pass: 'wrongpass' });
  await wait(300);
  check('a wrong password is refused', d.fail === 'wrong password', d.fail);
  check('a wrong password yields no profile', d.profile === null);

  send(d, { t: 'login', name: 'sita', pass: 'hunter22' });
  await wait(300);
  check('the right password logs you in', !!d.profile && d.profile.name === 'sita');
  check('login issues a new session', d.profile.session !== session, 'distinct');

  /* --- stash --- */
  send(d, { t: 'deposit', npr: 4200, survived: true });
  await wait(250);
  check('a survived raid is banked', d.profile.npr === 4200, d.profile.npr);
  send(d, { t: 'deposit', npr: 99999999, survived: true });
  await wait(250);
  check('an absurd deposit is clamped', d.profile.npr === 4200 + 60000, d.profile.npr);
  send(d, { t: 'deposit', npr: 5000, survived: false });
  await wait(250);
  check('a death banks nothing', d.profile.npr === 64200, d.profile.npr);
  check('a death is counted', d.profile.deaths === 1, d.profile.deaths);

  /* --- sessions --- */
  const e = client(); await wait(250);
  send(e, { t: 'resume', session });
  await wait(300);
  check('a session resumes the account', !!e.profile && e.profile.npr === 64200, e.profile && e.profile.npr);
  const f = client(); await wait(250);
  send(f, { t: 'resume', session: 'not-a-real-session' });
  await wait(300);
  check('a bogus session is refused', f.fail === 'session expired', f.fail);

  /* --- rate limiting --- */
  const g = client(); await wait(250);
  for (let i = 0; i < 7; i++) { send(g, { t: 'login', name: 'sita', pass: 'nope' + i }); await wait(40); }
  await wait(200);
  check('repeated failures are throttled', /wait a minute/.test(g.fail || ''), g.fail);

  /* --- storage --- */
  await wait(1200);
  const raw = fs.readFileSync(ACC, 'utf8');
  const saved = JSON.parse(raw);
  const rec = saved.accounts.find(x => x.name === 'sita');
  check('the account is on disk', !!rec);
  check('no plaintext password is stored', !/hunter22/.test(raw), 'searched the file');
  check('a salt and a hash are stored', rec && rec.salt.length >= 16 && rec.hash.length >= 64,
    rec ? rec.salt.length + '/' + rec.hash.length + ' chars' : 'none');
  check('the stash is stored', rec && rec.npr === 64200, rec && rec.npr);

  /* --- restart --- */
  [a, b, c, d, e, f, g].forEach(x => { try { x.ws.close(); } catch (err) {} });
  await wait(300);
  api.wss.close(); api.server.close();
  await wait(400);
  delete require.cache[require.resolve(path.join(ROOT, 'server.js'))];
  api = require(path.join(ROOT, 'server.js'));
  await wait(400);
  const h = client(); await wait(300);
  send(h, { t: 'login', name: 'sita', pass: 'hunter22' });
  await wait(400);
  check('the account survives a restart', !!h.profile && h.profile.npr === 64200, h.profile && h.profile.npr);

  h.ws.close();
  await wait(200);
  console.log(fail.length ? 'FAILURES: ' + fail.join(', ') : 'ALL AUTH CHECKS PASSED');
  api.wss.close(); api.server.close();
  process.exit(fail.length ? 1 : 0);
})();
