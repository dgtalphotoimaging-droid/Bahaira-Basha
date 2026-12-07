/* deterministic unit tests for the authoritative raycast */
const path = require('path');
const ROOT = process.env.NISK_ROOT || path.join(__dirname, '..');
process.env.PORT = 8126;
const api = require(path.join(ROOT, 'server.js'));
const { room, serverFire } = api;
const fail = [];
const check = (n, c, e) => { if (!c) fail.push(n); console.log((c ? 'PASS ' : 'FAIL ') + n + (e !== undefined ? ' :: ' + e : '')); };

/* a bare room we control completely */
room.world = { walls: [], extract: null, spawn: { x: 0, y: 0 } };
room.players.clear();
room.enemies.clear();
room.players.set(1, { id: 1, name: 't', x: 0, y: 0, f: 0, hp: 100, maxhp: 100, w: 0, ws: null, lastMove: Date.now() - 100 });

function put(id, x, y, hp, r) {
  room.enemies.clear();   /* one target at a time keeps each case isolated */
  room.enemies.set(id, { id, kind: 'mutant', x, y, hp, maxhp: hp, speed: 0, dmg: 5, r: r || 13, cd: 1, hist: [{ t: Date.now(), x, y }] });
}

put(10, 300, 0, 100);
serverFire(1, Math.atan2(0, 300), 900, 30, 3);
check('straight shot at a stationary target hits', room.enemies.get(10).hp === 70, 'hp=' + room.enemies.get(10).hp);

put(11, 300, 0, 100);
serverFire(1, Math.atan2(0, 300) + 0.8, 900, 30, 3);
check('a shot aimed elsewhere misses', room.enemies.get(11).hp === 100, 'hp=' + room.enemies.get(11).hp);

put(12, 2000, 0, 100);
serverFire(1, 0, 900, 30, 3);
check('a target beyond range is untouched', room.enemies.get(12).hp === 100, 'hp=' + room.enemies.get(12).hp);

/* wall between */
room.world.walls = [{ x: 120, y: -60, w: 40, h: 120 }];
put(13, 300, 0, 100);
serverFire(1, 0, 900, 30, 3);
check('a wall blocks the shot', room.enemies.get(13).hp === 100, 'hp=' + room.enemies.get(13).hp);
room.world.walls = [];

/* lethal damage removes the enemy */
put(14, 250, 0, 20);
serverFire(1, 0, 900, 30, 3);
check('a lethal shot removes the enemy', !room.enemies.has(14));

/* moving target: the swept ray still connects */
room.enemies.clear();
const fast = { id: 15, kind: 'dog', x: 400, y: 0, hp: 100, maxhp: 100, speed: 200, dmg: 5, r: 12, cd: 1,
  hist: [{ t: Date.now() - 140, x: 460, y: 0 }] };
room.enemies.set(15, fast);
serverFire(1, Math.atan2(0, 460), 900, 30, 3);
check('lag compensation connects with a moving target', room.enemies.get(15).hp === 70, 'hp=' + room.enemies.get(15).hp);

/* HP never goes below zero through repeated fire */
put(16, 200, 0, 10);
serverFire(1, 0, 900, 999, 3);
check('overkill removes rather than going negative', !room.enemies.has(16));

console.log(fail.length ? 'FAILURES: ' + fail.join(', ') : 'ALL RAYCAST CHECKS PASSED');
api.server.close(); api.wss.close();
process.exit(fail.length ? 1 : 0);
