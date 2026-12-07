/* the client and the server must build the same district from the same seed */
const fail = [];
const check = (n, c, e) => { if (!c) fail.push(n); console.log((c ? 'PASS ' : 'FAIL ') + n + (e !== undefined ? ' :: ' + e : '')); };

/* client-side generation, using the game's own code in this scope */
function clientDistrict(seed, district) {
  const density = { alley: 1, marsh: 0.8, slope: 0.62 }[district] || 1;
  return buildLayout(mulberry32(seed >>> 0), {
    LAYOUT: LAYOUT, WALL_T: WALL_T, DOOR_W: DOOR_W,
    BRICK: BRICK, RESERVED: RESERVED, density: density
  });
}

const SEEDS = [12345, 987654321, 42];
const DISTRICTS = ['alley', 'marsh', 'slope'];
const fp = (walls) => walls.map(w => [Math.round(w.x), Math.round(w.y), Math.round(w.w), Math.round(w.h)].join(',')).join('|');

let api = null;
(async () => {
  process.env.PORT = 8142;
  api = require(process.env.NISK_ROOT ? process.env.NISK_ROOT + '/server.js' : require('path').join(__dirname, '..', 'server.js'));
  for (const d of DISTRICTS) {
    for (const sd of SEEDS) {
      const mine = clientDistrict(sd, d);
      const theirs = api.generateDistrict(sd, d);
      check('client and server agree :: ' + d + ' seed ' + sd,
        fp(mine.walls) === fp(theirs.walls) && mine.buildings.length === theirs.buildings.length,
        mine.walls.length + ' walls / ' + mine.buildings.length + ' buildings');
    }
  }
  /* and the same seed must always give the same district */
  const a = fp(api.generateDistrict(777, 'alley').walls);
  const b = fp(api.generateDistrict(777, 'alley').walls);
  const c = fp(api.generateDistrict(778, 'alley').walls);
  check('the server generator is deterministic', a === b);
  check('a different seed gives a different district', a !== c);

  console.log(fail.length ? 'FAILURES: ' + fail.join(', ') : 'ALL WORLD CHECKS PASSED');
  api.server.close(); api.wss.close();
  process.exit(fail.length ? 1 : 0);
})();
