/* same seed must produce an identical district on every client */
function fingerprint() {
  const b = G.buildings.map(x => [x.x, x.y, x.w, x.h].join(',')).join('|');
  const e = G.enemies.map(x => [Math.round(x.x), Math.round(x.y), x.beast].join(',')).join('|');
  const a = G.anomalies.map(x => [x.type, x.level, x.x, x.y].join(',')).join('|');
  return b + '#' + e + '#' + a;
}

startRaid('marsh', 12345);
const f1 = fingerprint();
const n1 = G.buildings.length;

startRaid('marsh', 12345);
const f2 = fingerprint();

startRaid('marsh', 999);
const f3 = fingerprint();

console.log((f1 === f2 ? 'PASS' : 'FAIL') + ' identical seed gives an identical district :: ' + n1 + ' buildings');
console.log((f1 !== f3 ? 'PASS' : 'FAIL') + ' a different seed gives a different district');
console.log((n1 > 0 ? 'PASS' : 'FAIL') + ' the seeded district is populated :: ' + n1 + ' buildings, ' + G.enemies.length + ' enemies');

/* two unseeded raids over several rolls should not match every time */
let same = 0;
for (let k = 0; k < 5; k++) {
  startRaid('marsh'); const a1 = fingerprint();
  startRaid('marsh'); const a2 = fingerprint();
  if (a1 === a2) same++;
}
console.log((same < 5 ? 'PASS' : 'FAIL') + ' unseeded raids stay random :: ' + same + '/5 pairs were identical');
