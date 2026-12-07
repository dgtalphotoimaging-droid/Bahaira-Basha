/* headless co-op test: three clients against the real server */
const WebSocket = require('/home/accio/accounts/common/agents/MID-35commonU1796637-D4B39B-6386-39C57D/project/nisk-kathmandu-zone/node_modules/ws');
const PORT = 8123;
const URL = 'ws://127.0.0.1:' + PORT + '/ws';
const fail = [];
const check = (n, c, extra) => { if (!c) fail.push(n); console.log((c ? 'PASS ' : 'FAIL ') + n + (extra !== undefined ? ' :: ' + extra : '')); };
const wait = ms => new Promise(r => setTimeout(r, ms));

function client(name) {
  const ws = new WebSocket(URL);
  ws.on('error', () => {});
  const c = { ws, name, id: null, seed: null, snaps: [], events: [], welcomed: false, closed: false, welcomedAfterWorld: false };
  ws.on('close', () => { c.closed = true; });
  ws.on('message', raw => {
    const m = JSON.parse(raw);
    if (m.t === 'welcome') { c.id = m.id; c.seed = m.seed; c.welcomed = true; c.district = m.district; c.tick = m.tick; c.looted = m.looted; }
    else if (m.t === 'snap') c.snaps.push(m);
    else if (m.t === 'ev') c.events.push(m);
  });
  return c;
}

(async () => {
  process.env.PORT = PORT;
  const { server, wss } = require('/home/accio/accounts/common/agents/MID-35commonU1796637-D4B39B-6386-39C57D/project/nisk-kathmandu-zone/server.js');
  await wait(250);

  const a = client('a'), b = client('b'), c = client('c');
  await wait(450);
  check('three clients welcomed', a.welcomed && b.welcomed && c.welcomed, a.id + ',' + b.id + ',' + c.id);
  check('server hands out one shared seed', a.seed === b.seed && b.seed === c.seed, 'seed=' + a.seed);
  check('distinct player ids', new Set([a.id, b.id, c.id]).size === 3);
  check('snapshot rate matches the tick', a.tick === 20, a.tick + ' Hz');

  /* movement is validated now, so walk there instead of teleporting */
  const walk = async (ws, fromX, fromY, toX, toY, extra) => {
    let x = fromX, y = fromY;
    for (let i = 0; i < 200; i++) {
      const dx = toX - x, dy = toY - y;
      const d = Math.hypot(dx, dy);
      if (d <= 1) break;
      const step = Math.min(24, d);
      x += (dx / d) * step; y += (dy / d) * step;
      ws.send(JSON.stringify(Object.assign({ t: 'state', x, y, f: 0, m: 100 }, extra)));
      await wait(56);
    }
  };

  /* walls are authoritative now, so walk a clear stretch of street */
  await Promise.all([
    walk(a.ws, 240, 1730, 380, 1700, { w: 12, n: 'sita' }),
    walk(b.ws, 240, 1730, 300, 1650, { w: 9, n: 'ram' }),
    walk(c.ws, 240, 1730, 200, 1600, { w: 20 })
  ]);
  await wait(250);

  const last = a.snaps[a.snaps.length - 1];
  check('roster carries all three players', last.players.length === 3, last.players.length);
  const sita = last.players.find(p => p.n === 'sita');
  check('movement propagates to other clients', !!sita && Math.abs(sita.x - 380) < 40 && Math.abs(sita.y - 1700) < 40,
    sita ? sita.x + ',' + sita.y : 'missing');
  check('carry weight propagates', !!sita && sita.w === 12, sita ? 'w=' + sita.w : '');
  check('client-reported health is ignored (server owns it)', !!sita && sita.hp === 100, sita ? 'hp=' + sita.hp : '');
  check('every client agrees on the roster', b.snaps[b.snaps.length - 1].players.length === 3 && c.snaps[c.snaps.length - 1].players.length === 3);

  /* a teleport attempt is refused outright, not merely clamped */
  const beforeJump = a.snaps[a.snaps.length - 1].players.find(p => p.id === a.id);
  a.ws.send(JSON.stringify({ t: 'state', x: 2300, y: 120, hp: 1e9 }));
  await wait(220);
  const afterJump = a.snaps[a.snaps.length - 1].players.find(p => p.id === a.id);
  const jump = Math.hypot(afterJump.x - beforeJump.x, afterJump.y - beforeJump.y);
  check("a teleport attempt is rejected", jump < 120, 'moved ' + Math.round(jump) + 'px of 2200 requested');
  check('server clamps absurd health', afterJump.hp <= 1000, 'hp=' + afterJump.hp);

  /* shared loot */
  b.ws.send(JSON.stringify({ t: 'loot', id: 7 }));
  await wait(200);
  check('loot event reaches the other clients', a.events.some(e => e.ev === 'loot' && e.box === 7));
  check('looted crate is in the snapshot', a.snaps[a.snaps.length - 1].looted.includes(7));
  const before = a.events.filter(e => e.ev === 'loot').length;
  c.ws.send(JSON.stringify({ t: 'loot', id: 7 }));
  await wait(200);
  check('the same crate cannot be looted twice', a.events.filter(e => e.ev === 'loot').length === before);

  /* shots relay */
  c.ws.send(JSON.stringify({ t: 'shot', a: 2.1 }));
  await wait(200);
  check('shots relay to other players', a.events.some(e => e.ev === 'shot' && e.id === c.id));

  /* a client that describes a different district is dropped */
  const liar = client('liar');
  await wait(300);
  liar.ws.send(JSON.stringify({ t: 'world', walls: [{ x: 1, y: 1, w: 10, h: 10 }], enemyCount: 5 }));
  await wait(400);
  check('a client describing a different district is rejected', !liar.welcomedAfterWorld && liar.closed === true,
    'closed=' + liar.closed);

  /* join + leave */
  const d = client('d');
  await wait(300);
  check('joiner triggers a join event', a.events.some(e => e.ev === 'join' && e.id === d.id));
  check('room grows to four', a.snaps[a.snaps.length - 1].players.length === 4, a.snaps[a.snaps.length - 1].players.length);
  d.ws.close();
  await wait(300);
  check('leaving is announced', a.events.some(e => e.ev === 'leave' && e.id === d.id));
  check('room shrinks back to three', a.snaps[a.snaps.length - 1].players.length === 3, a.snaps[a.snaps.length - 1].players.length);

  /* capacity */
  const extra = [];
  for (let i = 0; i < 6; i++) extra.push(client('x' + i));
  await wait(500);
  const joined = extra.filter(x => x.welcomed).length;
  check('room caps at eight players', joined <= 5, joined + ' of 6 extras admitted (3 present)');

  [a, b, c, ...extra].forEach(x => { try { x.ws.close(); } catch (e) {} });
  await wait(200);
  console.log(fail.length ? 'FAILURES: ' + fail.join(', ') : 'ALL NET CHECKS PASSED');
  wss.close(); server.close();
  process.exit(fail.length ? 1 : 0);
})();
