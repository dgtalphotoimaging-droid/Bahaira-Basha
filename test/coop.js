/* the real game client, in Node, talking to the real server */
const ROOT = '/home/accio/accounts/common/agents/MID-35commonU1796637-D4B39B-6386-39C57D/project/nisk-kathmandu-zone';
const WebSocketLib = require(ROOT + '/node_modules/ws');
const PORT = 8124;
process.env.PORT = PORT;

const fail = [];
const check = (n, c, extra) => { if (!c) fail.push(n); console.log((c ? 'PASS ' : 'FAIL ') + n + (extra !== undefined ? ' :: ' + extra : '')); };
const wait = ms => new Promise(r => setTimeout(r, ms));

global.WebSocket = WebSocketLib;
global.location = { search: '?host=ws://127.0.0.1:' + PORT + '/ws', protocol: 'http:', host: '127.0.0.1:' + PORT };

const { server, wss } = require(ROOT + '/server.js');

(async () => {
  await wait(200);

  /* a bot that stands still at a known spot */
  const bot = new WebSocketLib('ws://127.0.0.1:' + PORT + '/ws');
  bot.on('error', () => {});
  const botEvents = [];
  bot.on('message', raw => {
    const m = JSON.parse(raw);
    if (m.t === 'ev') botEvents.push(m);
  });
  await wait(250);
  /* walk to the spot — the server refuses teleports */
  for (let i = 1; i <= 90; i++) {
    const t = i / 90;
    bot.send(JSON.stringify({ t: 'state', x: 240 + (380 - 240) * t, y: 1730 + (1700 - 1730) * t, f: 1.1, m: 100, w: 7, n: 'bot' }));
    await wait(56);
  }
  await wait(150);

  /* connect the actual game */
  const ok = netConnect();
  check('netConnect reaches the server', ok && NET.status !== 'offline', NET.status);
  await wait(500);
  check('client joined the room', NET.id !== null && NET.seed !== null, 'id=' + NET.id + ' seed=' + NET.seed);

  startRaid(NET.loc || 'alley', NET.seed);
  check('raid started from the server seed', G_SEED === NET.seed, G_SEED);

  /* run the game loop for a while so snapshots land */
  for (let i = 0; i < 90; i++) { update(1 / 60); await wait(4); }

  check('game client sees the other player', NET.others.size === 1, NET.others.size);
  const remote = [...NET.others.values()][0];
  check('remote position matches what the bot walked to', remote && Math.abs(remote.x - 380) < 40 && Math.abs(remote.y - 1700) < 40,
    remote ? remote.x + ',' + remote.y : 'none');
  check('remote is drawn from real server state', remote && remote.n === 'bot', remote ? remote.n : '');
  check('remote health is the server\'s value', remote && remote.hp === 100, remote ? 'hp=' + remote.hp : '');

  /* loot sharing out of the game */
  const crate = G.crates.find(c => !c.looted);
  if (crate) {
    G.player.x = crate.x; G.player.y = crate.y;
    beginSearch();
    for (let i = 0; i < 400 && G.player.search; i++) { update(1 / 60); await wait(2); }
    await wait(200);
    check('looting a crate is broadcast', botEvents.some(e => e.ev === 'loot' && e.box === crate.id), 'crate ' + crate.id);
  } else {
    check('looting a crate is broadcast', false, 'no crate found');
  }

  /* a second game-shaped client would see the same world: compare seeds */
  check('the room seed is shared, so districts match', NET.seed === G_SEED);

  bot.close();
  try { NET.ws.close(); } catch (e) {}
  await wait(200);
  console.log(fail.length ? 'FAILURES: ' + fail.join(', ') : 'ALL COOP CHECKS PASSED');
  wss.close(); server.close();
  process.exit(fail.length ? 1 : 0);
})();
