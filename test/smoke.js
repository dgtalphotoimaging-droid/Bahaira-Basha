/* Stay Out systems smoke test */
const fail = [];
function check(name, cond, extra) {
  if (!cond) fail.push(name);
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? ' :: ' + extra : ''));
}

check('boot -> menu', state === 'menu', state);
check('preview world', !!G && !!G.player);
draw();

startRaid();
const p = G.player;
check('anomalies placed', G.anomalies.length === 6, G.anomalies.length);
check('anomaly levels', G.anomalies.every(a => a.level >= 1 && a.level <= 3));
check('bestiary spawned', G.enemies.length === 22, G.enemies.length);

/* ---- armour + penetration model (averaged: hits land on random zones) ---- */
const avgHit = (raw, pen, n) => {
  let s2 = 0;
  for (let i = 0; i < n; i++) s2 += resolveHit(raw, pen).dmg;
  return s2 / n;
};
p.equip.vest = Object.assign({}, ARMOUR[3]);   /* tier 4 */
const lowPen = avgHit(100, 1, 3000);            /* pistol round vs tier 4 */
const highPen = avgHit(100, 4, 3000);           /* rifle round vs tier 4 */
check('low-pen round is stopped by heavy armour', lowPen < highPen, 'pen1=' + lowPen.toFixed(1) + ' pen4=' + highPen.toFixed(1));

p.equip.vest = Object.assign({}, ARMOUR[0]);   /* tier 1 */
const vsT1 = avgHit(100, 4, 3000);
check('same round penetrates light armour harder', vsT1 > highPen, 't1=' + vsT1.toFixed(1) + ' t4=' + highPen.toFixed(1));

/* head hits hurt more */
let headSum = 0, headN = 0, legSum = 0, legN = 0;
for (let i = 0; i < 4000; i++) {
  const r = resolveHit(50, 1);
  if (r.zone === 'head') { headSum += r.dmg; headN++; }
  if (r.zone === 'legs') { legSum += r.dmg; legN++; }
}
check('head hits resolve higher than leg hits', headN > 0 && legN > 0 && (headSum / headN) > (legSum / legN),
  'head=' + (headSum / headN).toFixed(1) + ' legs=' + (legSum / legN).toFixed(1));

/* ---- carry weight ---- */
p.loot = [];
const emptyLoad = totalCarry();
p.loot.push(...Array(20).fill(0).map(() => Object.assign({}, ITEMS.find(i => i.id === 'hide'))));
const heavyLoad = totalCarry();
check('loot adds weight', heavyLoad > emptyLoad, emptyLoad.toFixed(1) + 'kg -> ' + heavyLoad.toFixed(1) + 'kg');
check('overweight slows you', loadFactor() < 1, 'factor=' + loadFactor().toFixed(2) + ' limit=' + carryLimit().toFixed(1));
p.loot = [];

/* ---- searching a crate ---- */
const crate = G.crates[0];
p.x = crate.x; p.y = crate.y;
beginSearch();
check('search started', !!p.search, p.search && p.search.kind);
for (let i = 0; i < 400 && p.search; i++) update(1 / 60);
check('crate search completes', !p.search && crate.looted);
check('crate search yielded loot', p.loot.length > 0, p.loot.length + ' items');

/* ---- corpse creation + butchering ---- */
const e0 = G.enemies[0];
e0.x = p.x + 30; e0.y = p.y;
e0.hp = 0;
update(1 / 60);
check('killing drops a corpse', G.corpses.length > 0, G.corpses.length);
const c0 = G.corpses[0];
p.x = c0.x; p.y = c0.y;
/* make sure the corpse is the nearest interactable, not a crate */
for (const cr of G.crates) if (Math.hypot(cr.x - c0.x, cr.y - c0.y) < 200) cr.looted = true;
p.x = c0.x; p.y = c0.y;
const before = p.loot.length + Math.floor(p.ammo / 1000);
const ammoBefore = p.ammo;
beginSearch();
for (let i = 0; i < 600 && p.search; i++) update(1 / 60);
check('corpse search completes', c0.searched);
const gained = (p.loot.length - before) + Math.floor((p.ammo - ammoBefore) / 1000);
check('corpse yielded loot', p.loot.length > before || p.ammo > ammoBefore,
  (p.loot.length - before) + ' items, +' + (p.ammo - ammoBefore) + ' ammo');

/* ---- radiation ---- */
p.rads = 0;
const rot = G.anomalies.find(a => a.type === 'rot') || G.anomalies[5];
p.x = rot.x; p.y = rot.y; p.hp = p.maxhp;
for (let i = 0; i < 120; i++) update(1 / 60);
check('anomaly irradiates you', p.rads > 0, 'rads=' + p.rads.toFixed(1));

/* ---- levelling ---- */
const lvl0 = p.level;
gainXP(4000);
check('xp levels you up', p.level > lvl0, lvl0 + ' -> ' + p.level);

/* ---- weapon + magazine ---- */
p.weapon = Object.assign({}, WEAPONS[2]);
p.mag = 30; p.ammo = 90; p.reload = 0;
mouse.down = true;
for (let i = 0; i < 120; i++) update(1 / 60);
mouse.down = false;
check('firing consumes magazine', p.mag < 30, 'mag=' + p.mag);

/* ---- workbench ---- */
startRaid();
const P = G.player;
P.x = G.bench.x; P.y = G.bench.y;
check('bench is reachable at spawn', nearBench(), dist(G.bench, P).toFixed(0) + 'px');

/* nothing to craft with */
check('crafting blocked without materials', (function () {
  const before = P.loot.length;
  craft('bandage');
  return P.loot.length === before;
})());

/* give the parts, then craft */
P.loot.push(...Array(3).fill(0).map(() => Object.assign({}, ITEMS.find(i => i.id === 'cloth'))));
const clothBefore = countMat('cloth');
craft('bandage');
check('craft consumes materials', countMat('cloth') === clothBefore - 2, 'cloth ' + clothBefore + ' -> ' + countMat('cloth'));
check('craft produces the item', countMat('bandage') >= 2, 'bandages=' + countMat('bandage'));

/* weapon modification */
P.level = 4;
P.loot.push(Object.assign({}, ITEMS.find(i => i.id === 'barrel')));
P.loot.push(...Array(2).fill(0).map(() => Object.assign({}, ITEMS.find(i => i.id === 'scrap'))));
const penBefore = P.weapon.pen, sprdBefore = P.weapon.spread;
weaponUpgrade('up_barrel');
check('barrel fitted', (P.weapon.fitted || []).indexOf('up_barrel') >= 0);
check('barrel raises penetration', P.weapon.pen > penBefore, penBefore + ' -> ' + P.weapon.pen);
check('barrel tightens spread', P.weapon.spread < sprdBefore, sprdBefore.toFixed(3) + ' -> ' + P.weapon.spread.toFixed(3));
const penAfter = P.weapon.pen;
weaponUpgrade('up_barrel');
check('a part cannot be fitted twice', P.weapon.pen === penAfter);

/* artifact engineering */
P.loot = P.loot.filter(i => !i.eff);
for (let i = 0; i < 3; i++) P.loot.push(makeArtifact(1));
const artsBefore = P.loot.filter(i => i.eff).length;
artifactFusion();
const artsAfter = P.loot.filter(i => i.eff);
check('three artifacts fuse into one', artsAfter.length === 1, artsBefore + ' -> ' + artsAfter.length);
check('fusion raises the tier', artsAfter.length === 1 && artsAfter[0].t >= 2, artsAfter.length ? 'T' + artsAfter[0].t : 'none');

/* panel opens and closes */
toggleBench();
check('bench panel opens', G.benchOpen === true);
G.benchOpen = false;

/* ---- locations ---- */
for (const l of LOCATIONS) {
  startRaid(l.id);
  const ok = G.buildings.length > 0 && G.enemies.length > 0 && G.anomalies.length === 6;
  check('location generates a valid district :: ' + l.id,
    ok, G.buildings.length + ' buildings, ' + G.enemies.length + ' enemies');
}
check('enemy count follows the location', (function () {
  startRaid('slope');
  return G.enemies.length === 32;
})(), G.enemies.length + ' on slope');

/* ---- factions + contracts ---- */
startRaid('alley');
const M = G.player;
const cash0 = G.cash;
const offer = G.offers[0];
check('board offers three contracts', G.offers.length === 3, G.offers.length);
acceptMission(0);
check('accepting moves it to active', G.active.length === 1 && G.offers.length === 2);

/* a kill contract completes after enough kills */
startRaid('alley');
const killOffer = { id: 'cull', f: 'watch', kind: 'kill', n: 3, ne: 'x', en: 'x', cash: 1200, rep: 6, xp: 140, progress: 0 };
G.active = [killOffer];
for (let i = 0; i < 3; i++) noteKill();
check('kill contract tracks progress', missionProgress(killOffer) === 3, missionProgress(killOffer) + '/3');
const cashBefore = G.cash;
const repBefore = (loadStash().rep || {}).watch || 0;
turnIn(0);
check('handing in pays the contract', G.cash === cashBefore + 1200, cashBefore + ' -> ' + G.cash);
check('standing with the faction rises', ((loadStash().rep || {}).watch || 0) === repBefore + 6,
  repBefore + ' -> ' + ((loadStash().rep || {}).watch || 0));
check('contract leaves the active list', G.active.length === 0);

/* an item contract consumes the goods */
startRaid('alley');
G.active = [{ id: 'skins', f: 'union', kind: 'item', item: 'organs', n: 2, ne: 'x', en: 'x', cash: 1000, rep: 5, xp: 90 }];
for (let i = 0; i < 2; i++) G.player.loot.push(Object.assign({}, ITEMS.find(z => z.id === 'organs')));
const organsBefore = countMat('organs');
turnIn(0);
check('item contract consumes the goods', countMat('organs') === organsBefore - 2, organsBefore + ' -> ' + countMat('organs'));

/* an unfinished contract pays nothing */
startRaid('alley');
G.active = [{ id: 'pull', f: 'survey', kind: 'artifact', n: 1, ne: 'x', en: 'x', cash: 1600, rep: 8, xp: 160, progress: 0 }];
const cashLocked = G.cash;
turnIn(0);
check('unfinished contract pays nothing', G.cash === cashLocked && G.active.length === 1);

/* ---- the sprite follows the armour ---- */
startRaid('alley');
G.player.equip.vest = Object.assign({}, ARMOUR[0]);   /* tier 1 */
const s1 = playerSprite();
G.player.equip.vest = Object.assign({}, ARMOUR[1]);   /* tier 2 */
const s2 = playerSprite();
G.player.equip.vest = Object.assign({}, ARMOUR[3]);   /* tier 4 */
const s3 = playerSprite();
check('light armour uses the light sprite', s1 === 'soldier1', s1);
check('medium armour uses the carrier sprite', s2 === 'soldier2', s2);
check('heavy armour uses the plated sprite', s3 === 'soldier3', s3);

/* ---- difficulty curve ---- */
const avgHp = (loc) => {
  startRaid(loc, 424242);
  return G.enemies.reduce((a, e) => a + e.maxhp, 0) / G.enemies.length;
};
const h1 = avgHp('alley'), h3 = avgHp('slope');
check('danger raises enemy health', h3 > h1 * 1.2, 'alley ' + h1.toFixed(0) + ' vs slope ' + h3.toFixed(0));

startRaid('slope', 424242);
const richLoot = [];
for (const c of G.crates.slice(0, 12)) richLoot.push(...rollCrateLoot(c).map(i => i.id));
startRaid('alley', 424242);
const plainLoot = [];
for (const c of G.crates.slice(0, 12)) plainLoot.push(...rollCrateLoot(c).map(i => i.id));
check('a richer district drops more', richLoot.length > plainLoot.length, richLoot.length + ' vs ' + plainLoot.length + ' items');
check('a richer district drops gold', richLoot.includes('gold'), richLoot.filter(i => i === 'gold').length + ' gold in slope');

/* ---- tutorial ---- */
try { localStorage.setItem('nisk_tut', '0'); } catch (e) {}
startRaid('alley');
check('tutorial starts on the walk step', G.tutorial.step === 'move', G.tutorial.step);
tutorialAdvance('move');
check('walking advances the tutorial', G.tutorial.step === 'search', G.tutorial.step);
tutorialAdvance('loot');
check('steps only advance in order', G.tutorial.step === 'search', G.tutorial.step);
tutorialAdvance('search'); tutorialAdvance('loot'); tutorialAdvance('pull'); tutorialAdvance('extract');
check('finishing the five steps marks it done', G.tutorial.step === null, String(G.tutorial.step));
check('completion is remembered', (function () { try { return localStorage.getItem('nisk_tut') === '1'; } catch (e) { return false; } })());
startRaid('alley');
check('a returning player gets no tutorial', G.tutorial.step === null, String(G.tutorial.step));

/* ---- auth requests survive a cold socket ---- */
startRaid('alley');
NET.ws = null;
NET.pendingAuth = null;
document.getElementById('pname').value = 'sita';
document.getElementById('ppass').value = 'hunter22';
authSubmit('register');
check('registration is queued when the socket is down', !!NET.pendingAuth && NET.pendingAuth.t === 'register',
  NET.pendingAuth && NET.pendingAuth.t);

/* ---- the start button must never be a dead end ---- */
state = 'menu';
G = null;
if (typeof location !== 'undefined' && location) location.search = '';
beginGame();
check('starting with no server enters a raid', state === 'play', state);

/* ---- extraction, with survival isolated ---- */
const pl = G.player;
const ex = G.extract;
pl.x = ex.x + ex.w / 2; pl.y = ex.y + ex.h / 2;
for (const k in keys) keys[k] = false;
let frames = 0, done = false;
while (frames < 900 && !done) {
  pl.hp = pl.maxhp; pl.thirst = 100; pl.hunger = 100; pl.rads = 0;  /* isolate the extraction timer */
  update(1 / 60); frames++;
  if (state === 'extracted') done = true;
}
check('extraction completes', done, 'frames=' + frames + ' state=' + state);

/* ---- death path ---- */
startRaid();
G.player.hp = 1;
hurtPlayer(500, 3);
check('death ends the raid', state === 'dead', state);

console.log(fail.length ? 'FAILURES: ' + fail.join(', ') : 'ALL CHECKS PASSED');
