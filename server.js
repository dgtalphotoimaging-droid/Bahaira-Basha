/* ============================================================
   निस्क — co-op server
   A single authoritative room per district. Players relay their
   own state; the server owns the roster, the world seed, the
   looted-crate list and hit arbitration.

   Run:  node server.js            (port 8080)
         node server.js --port 9000
   Then open nisk.html over http:// and pass ?host=ws://HOST:PORT
   ============================================================ */
const { WebSocketServer } = require('ws');
const DATA_DIR = __dirname + '/data';
const ACCOUNTS_FILE = DATA_DIR + '/accounts.json';
const SESSIONS_FILE = DATA_DIR + '/sessions.json';
const http = require('http');
const fs = require('fs');
const path = require('path');

const argPort = process.argv.indexOf('--port');
const PORT = argPort > -1 ? parseInt(process.argv[argPort + 1], 10)
  : (process.env.PORT ? parseInt(process.env.PORT, 10) : 8080);
const MAX_PLAYERS = 8;
const MAX_SPEED = 300;        /* px/s — sprint is ~276, so this is a ceiling, not a limit */
const SPEED_SLACK = 1.7;      /* jitter, dropped packets, browser hitches */
const REWIND_MS = 120;        /* lag compensation: shoot at where they were */
const HIST_MAX = 16;
const TICK_HZ = 20;
const TICK_MS = 1000 / TICK_HZ;


/* ============================================================
   AUTHORITATIVE GEOMETRY
   These constants and the shared generator below must match the
   game exactly; test/world.js fails the build if they drift.
   ============================================================ */
const WALL_T = 13, DOOR_W = 58;
const BRICK = ['#6f382f', '#7c4235', '#5f3129', '#84493a', '#653628'];
const LAYOUT = {
  streets: [
    { x: 0, y: 0, w: 2400, h: 120 },
    { x: 0, y: 690, w: 2400, h: 130 },
    { x: 0, y: 1180, w: 2400, h: 100 },
    { x: 0, y: 1660, w: 2400, h: 140 },
    { x: 1100, y: 700, w: 130, h: 1100 },
    { x: 0, y: 0, w: 120, h: 1800 },
    { x: 2280, y: 0, w: 120, h: 1800 }
  ],
  square: { x: 900, y: 120, w: 620, h: 480 },
  lot: { x: 260, y: 850, w: 300, h: 300 },
  blocks: [
    { x: 120, y: 120, w: 780, h: 570 },
    { x: 1520, y: 120, w: 760, h: 570 },
    { x: 120, y: 820, w: 980, h: 360 },
    { x: 1230, y: 820, w: 1050, h: 360 },
    { x: 120, y: 1280, w: 980, h: 380 },
    { x: 1230, y: 1280, w: 1050, h: 380 }
  ],
  spawn: { x: 240, y: 1730 },
  trader: { x: 400, y: 1712 },
  extract: { x: 1980, y: 1320, w: 220, h: 220 }
};
const RESERVED = [LAYOUT.square, LAYOUT.lot, LAYOUT.extract];

/* the generator is lifted verbatim out of nisk.html at boot, so there is
   exactly one implementation of the district layout */
const SHARED_GEOMETRY = (() => {
  const html = fs.readFileSync(__dirname + '/nisk.html', 'utf8');
  const m = html.match(/\/\* @shared-geometry-start \*\/([\s\S]*?)\/\* @shared-geometry-end \*\//);
  if (!m) throw new Error('shared geometry block missing from nisk.html');
  return new Function(m[1] + '\nreturn buildLayout;')();
})();

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DENSITY = { alley: 1, marsh: 0.8, slope: 0.62 };

function generateDistrict(seed, district) {
  return SHARED_GEOMETRY(mulberry32(seed >>> 0), {
    LAYOUT, WALL_T, DOOR_W, BRICK, RESERVED,
    density: DENSITY[district] || 1
  });
}

function wallFingerprint(walls) {
  return walls.map(w => [Math.round(w.x), Math.round(w.y), Math.round(w.w), Math.round(w.h)].join(',')).join('|');
}

/* ============================================================
   ACCOUNTS
   Identity is a device token the browser keeps; the stash lives
   here so a dead browser or a new machine does not lose it.
   ============================================================ */
const crypto = require('crypto');

const accounts = {
  byName: new Map(),       // lower-case username -> { name, salt, hash, npr, raids, deaths, best, rep, created, lastSeen }
  sessions: new Map(),     // session token -> username
  dirty: false
};

const NAME_RE = /^[a-z0-9_]{3,14}$/i;
const MIN_PASS = 6;

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), salt, 64).toString('hex');
}

function makeSession(name) {
  const token = crypto.randomBytes(24).toString('hex');
  accounts.sessions.set(token, name.toLowerCase());
  saveSessions();
  return token;
}

/* sessions are written too: a restart or a wake-from-sleep should not
   log everyone out mid-raid */
function loadSessions() {
  try {
    const raw = JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf8'));
    for (const [tok, name] of Object.entries(raw.sessions || {})) {
      if (accounts.byName.has(name)) accounts.sessions.set(tok, name);
    }
    return accounts.sessions.size;
  } catch (e) { return 0; }
}

function saveSessions() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const obj = {};
    for (const [tok, name] of accounts.sessions) obj[tok] = name;
    fs.writeFileSync(SESSIONS_FILE, JSON.stringify({ version: 1, sessions: obj }));
  } catch (e) {}
}

function loadAccounts() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const raw = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
    for (const a of raw.accounts || []) {
      if (!a || !a.name || !a.salt || !a.hash) continue;   /* pre-auth records are dropped */
      accounts.byName.set(a.name.toLowerCase(), a);
    }
    return accounts.byName.size;
  } catch (e) { return 0; }
}

function saveAccounts() {
  if (!accounts.dirty) return;
  accounts.dirty = false;
  const list = [...accounts.byName.values()];
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(ACCOUNTS_FILE, JSON.stringify({ version: 2, accounts: list }, null, 1));
  } catch (e) { console.error('could not save accounts:', e.message); }
}

function cleanName(raw) { return String(raw || '').trim().slice(0, 14); }

/* ---------- registration and login ---------- */
function registerAccount(name, password) {
  const clean = cleanName(name);
  if (!NAME_RE.test(clean)) return { error: 'name must be 3-14 letters, digits or underscore' };
  if (String(password || '').length < MIN_PASS) return { error: 'password must be at least ' + MIN_PASS + ' characters' };
  if (accounts.byName.has(clean.toLowerCase())) return { error: 'that name is taken' };

  const salt = crypto.randomBytes(16).toString('hex');
  const acc = {
    name: clean,
    salt,
    hash: hashPassword(password, salt),
    npr: 0, raids: 0, deaths: 0, best: 0, rep: {},
    created: Date.now(), lastSeen: Date.now()
  };
  accounts.byName.set(clean.toLowerCase(), acc);
  accounts.dirty = true;
  saveAccounts();
  return { account: acc, session: makeSession(acc.name) };
}

function loginAccount(name, password) {
  const clean = cleanName(name);
  const acc = accounts.byName.get(clean.toLowerCase());
  if (!acc) return { error: 'no such account' };
  const attempt = hashPassword(password, acc.salt);
  /* constant-time compare so a wrong password leaks nothing about the hash */
  const a = Buffer.from(attempt, 'hex');
  const b = Buffer.from(acc.hash, 'hex');
  const same = a.length === b.length && crypto.timingSafeEqual(a, b);
  if (!same) return { error: 'wrong password' };
  acc.lastSeen = Date.now();
  accounts.dirty = true;
  return { account: acc, session: makeSession(acc.name) };
}

function resumeSession(token) {
  if (typeof token !== 'string') return null;
  const key = accounts.sessions.get(token);
  if (!key) return null;
  return accounts.byName.get(key) || null;
}

function profileOf(acc) {
  return {
    t: 'profile',
    name: acc.name,
    npr: acc.npr, raids: acc.raids, deaths: acc.deaths,
    best: acc.best, rep: acc.rep
  };
}

/* the client reports what it sold; we clamp it rather than trust it */
const MAX_RAID_DEPOSIT = 60000;

function deposit(acc, amount, survived) {
  if (!acc) return 0;
  /* dying means you carried it out, so nothing is banked no matter what
     the client claims */
  let n = survived ? Math.round(sanitise(amount, 0, MAX_RAID_DEPOSIT, 0)) : 0;
  acc.npr += n;
  if (survived) {
    acc.raids++;
    if (n > acc.best) acc.best = n;
  } else {
    acc.deaths++;
  }
  acc.lastSeen = Date.now();
  accounts.dirty = true;
  saveAccounts();
  return n;
}

const loadedAccounts = loadAccounts();
loadSessions();
console.log('restored ' + loadedAccounts + ' account(s), ' + accounts.sessions.size + ' session(s)');
setInterval(saveAccounts, 2000);

/* ---------- state ---------- */
const room = {
  seed: Math.floor(Math.random() * 1e9),
  district: 'alley',
  players: new Map(),      // id -> { id, name, x, y, f, hp, maxhp, w, lastSeen }
  looted: new Set(),       // crate indices taken by anyone
  nextId: 1,
  /* --- authoritative simulation --- */
  world: null,             // walls + extract, uploaded by the first client
  enemies: new Map(),      // id -> { id, kind, x, y, hp, maxhp, speed, dmg, cd, target }
  nextEnemyId: 1,
  worldOwner: null,
  simTime: 0,
  district: 'alley'
};

/* the server now builds the district itself — no client gets to define it */
room.world = (() => {
  const d = generateDistrict(room.seed, room.district);
  return { walls: d.walls, buildings: d.buildings, crates: d.crates, extract: null, spawn: { x: 240, y: 1730 } };
})();

let tick = 0;

function snapshot() {
  const players = [];
  for (const p of room.players.values()) {
    players.push({ id: p.id, n: p.name, x: Math.round(p.x), y: Math.round(p.y), f: +p.f.toFixed(2), hp: Math.round(p.hp), m: p.maxhp, w: p.w });
  }
  const enemies = [];
  for (const e of room.enemies.values()) {
    enemies.push({ id: e.id, k: e.kind, x: Math.round(e.x), y: Math.round(e.y), hp: Math.round(e.hp), m: e.maxhp });
  }
  return {
    t: 'snap', tick, seed: room.seed, district: room.district,
    players, enemies, looted: [...room.looted]
  };
}

function broadcast(obj, exceptId) {
  const data = JSON.stringify(obj);
  for (const [id, p] of room.players) {
    if (id === exceptId) continue;
    if (p.ws && p.ws.readyState === 1) p.ws.send(data);
  }
}

function sanitise(v, lo, hi, fallback) {
  const n = typeof v === 'number' && isFinite(v) ? v : fallback;
  return Math.max(lo, Math.min(hi, n));
}

/* ---------- http: serve the game so it can open a socket ---------- */
let startedAt = Date.now();

const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];

  /* platform health check */
  if (url === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      ok: true,
      players: room.players.size,
      enemies: room.enemies.size,
      seed: room.seed,
      district: room.district,
      uptime: Math.round((Date.now() - startedAt) / 1000),
      accounts: accounts.byName.size
    }));
    return;
  }
  const file = url === '/' ? '/nisk.html' : url;
  const full = path.join(__dirname, path.normalize(file).replace(/^(\.\.[/\\])+/, ''));
  fs.readFile(full, (err, data) => {
    if (err) { res.writeHead(404); res.end('not found'); return; }
    const ext = path.extname(full);
    const type = ext === '.html' ? 'text/html; charset=utf-8'
      : ext === '.js' ? 'application/javascript'
      : ext === '.wav' ? 'audio/wav' : 'application/octet-stream';
    const noCache = ext === '.html';
    res.writeHead(200, {
      'Content-Type': type,
      'Cache-Control': noCache ? 'no-cache' : 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff'
    });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  if (room.players.size >= MAX_PLAYERS) {
    ws.send(JSON.stringify({ t: 'full', max: MAX_PLAYERS }));
    ws.close();
    return;
  }

  const id = room.nextId++;
  const player = {
    id, name: 'op-' + id, ws,
    x: 240, y: 1730, f: 0, hp: 100, maxhp: 100, w: 0,
    lastSeen: Date.now(), lastMove: Date.now()
  };
  room.players.set(id, player);

  ws.send(JSON.stringify({
    t: 'welcome',
    id,
    seed: room.seed,
    district: room.district,
    max: MAX_PLAYERS,
    tick: TICK_HZ,
    looted: [...room.looted]
  }));
  broadcast({ t: 'ev', ev: 'join', id, name: player.name }, id);

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch (e) { return; }
    if (!msg || typeof msg.t !== 'string') return;
    const p = room.players.get(id);
    if (!p) return;
    p.lastSeen = Date.now();

    if (msg.t === 'register' || msg.t === 'login') {
      /* five tries a minute per connection, then back off */
      p.authTries = (p.authTries || 0) + 1;
      p.authFirst = p.authFirst || Date.now();
      if (p.authTries > 5 && Date.now() - p.authFirst < 60000) {
        ws.send(JSON.stringify({ t: 'ev', ev: 'authfail', why: 'too many attempts, wait a minute' }));
        return;
      }
      const r = msg.t === 'register'
        ? registerAccount(msg.name, msg.pass)
        : loginAccount(msg.name, msg.pass);
      if (r.error) {
        ws.send(JSON.stringify({ t: 'ev', ev: 'authfail', why: r.error }));
        return;
      }
      p.account = r.account;
      p.name = r.account.name;
      p.authTries = 0;
      ws.send(JSON.stringify(Object.assign(profileOf(r.account), { session: r.session })));
      broadcast({ t: 'ev', ev: 'join', id, name: r.account.name }, id);
      return;
    }

    if (msg.t === 'resume') {
      const acc = resumeSession(msg.session);
      if (!acc) { ws.send(JSON.stringify({ t: 'ev', ev: 'authfail', why: 'session expired' })); return; }
      p.account = acc;
      p.name = acc.name;
      ws.send(JSON.stringify(Object.assign(profileOf(acc), { session: msg.session })));
      broadcast({ t: 'ev', ev: 'join', id, name: acc.name }, id);
      return;
    }

    if (msg.t === 'deposit') {
      if (!p.account) return;
      const credited = deposit(p.account, msg.npr, !!msg.survived);
      ws.send(JSON.stringify(Object.assign(profileOf(p.account), { credited })));
      return;
    }

    if (msg.t === 'state') {
      /* position is client-reported; HEALTH IS NOT — the client may
         only ask to respawn, never to heal itself */
      if (msg.respawn && p.hp <= 0) {
        p.hp = p.maxhp;
        const back = JSON.stringify({ t: 'ev', ev: 'respawn', id });
        for (const q of room.players.values()) if (q.ws && q.ws.readyState === 1) q.ws.send(back);
      }
      /* ---- movement validation ----
         Accept the reported position only if it is reachable from where
         the server last saw this player: bounded by speed x elapsed time,
         and not inside geometry. Otherwise correct the client. */
      const nowMs = Date.now();
      /* cap the accounting window: idling must not bank distance for a jump */
      const dtSec = Math.max(0.001, Math.min(0.15, (nowMs - (p.lastMove || nowMs)) / 1000));
      p.lastMove = nowMs;
      const wantX = sanitise(msg.x, 0, 2400, p.x);
      const wantY = sanitise(msg.y, 0, 1800, p.y);
      const dx = wantX - p.x, dy = wantY - p.y;
      const dist = Math.hypot(dx, dy);
      const allowed = MAX_SPEED * dtSec * SPEED_SLACK + 6;

      let okX = p.x, okY = p.y;
      if (dist <= allowed) {
        okX = wantX; okY = wantY;
      } else {
        const k = allowed / dist;
        okX = p.x + dx * k;
        okY = p.y + dy * k;
      }
      /* refuse to stand inside a wall */
      if (insideWall(okX, okY, 11, room.world ? room.world.walls : null)) {
        okX = p.x; okY = p.y;
      }
      const moved = Math.hypot(okX - p.x, okY - p.y);
      p.x = okX; p.y = okY;

      if (dist > allowed + 1 || (moved < 0.001 && dist > 0.001)) {
        if (p.ws && p.ws.readyState === 1) {
          p.ws.send(JSON.stringify({ t: 'ev', ev: 'correct', x: Math.round(p.x), y: Math.round(p.y), why: dist > allowed ? 'speed' : 'wall' }));
        }
      }
      p.f = sanitise(msg.f, -10, 10, p.f);
      p.maxhp = sanitise(msg.m, 1, 1000, p.maxhp);
      p.w = sanitise(msg.w, 0, 200, p.w);
      if (typeof msg.n === 'string') p.name = msg.n.slice(0, 14);
    } else if (msg.t === 'world') {
      /* the client is only telling us what it built. It does not get to
         define the district: we compare against our own generation and
         drop the connection if it disagrees. */
      const claimed = Array.isArray(msg.walls) ? msg.walls.slice(0, 900) : [];
      const mine = wallFingerprint(room.world.walls);
      const theirs = wallFingerprint(claimed);
      if (theirs !== mine) {
        console.log('client ' + id + ' reported a district that does not match — disconnecting');
        try {
          ws.send(JSON.stringify({ t: 'ev', ev: 'rejected', why: 'district mismatch' }));
          ws.close(1008, 'district mismatch');
        } catch (e) {}
        return;
      }
      if (!room.enemies.size) {
        spawnEnemies(sanitise(msg.enemyCount, 1, 60, 22), room.world.walls);
        broadcast({ t: 'ev', ev: 'world', by: id, enemies: room.enemies.size });
      }
    } else if (msg.t === 'fire') {
      serverFire(id, sanitise(msg.a, -10, 10, 0), sanitise(msg.range, 40, 1200, 900), sanitise(msg.dmg, 1, 200, 25), sanitise(msg.pen, 1, 4, 2));
    } else if (msg.t === 'shot') {
      /* relay only — damage stays client-side in this prototype */
      broadcast({ t: 'ev', ev: 'shot', id, a: sanitise(msg.a, -10, 10, 0) }, id);
    } else if (msg.t === 'loot') {
      const box = Math.round(sanitise(msg.id, 0, 9999, -1));
      if (box >= 0 && !room.looted.has(box)) {
        room.looted.add(box);
        broadcast({ t: 'ev', ev: 'loot', id, box });
      }
    } else if (msg.t === 'bye') {
      ws.close();
    }
  });

  ws.on('close', () => {
    room.players.delete(id);
    broadcast({ t: 'ev', ev: 'leave', id });
  });
  ws.on('error', () => {});
});

/* ============================================================
   AUTHORITATIVE SIMULATION
   The first client uploads the district geometry (it already
   generated it from the seed); from then on the server owns
   enemy positions, enemy health, damage and deaths.
   ============================================================ */
const ENEMY_KINDS = {
  dog:   { hp: 120, speed: 118, dmg: 8,  r: 12 },
  rat:   { hp: 80,  speed: 126, dmg: 6,  r: 10 },
  boar:  { hp: 340, speed: 108, dmg: 15, r: 15 },
  imp:   { hp: 260, speed: 112, dmg: 13, r: 13 },
  mutant:{ hp: 420, speed: 96,  dmg: 18, r: 14 },
  bandit:{ hp: 190, speed: 82,  dmg: 9,  r: 12 }
};

function insideWall(x, y, r, walls) {
  if (!walls) return false;
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    if (x + r > w.x && x - r < w.x + w.w && y + r > w.y && y - r < w.y + w.h) return true;
  }
  return false;
}

function spawnEnemies(count, walls) {
  const kinds = Object.keys(ENEMY_KINDS);
  let tries = 0;
  while (room.enemies.size < count && tries < count * 60) {
    tries++;
    const x = 140 + Math.random() * (2400 - 280);
    const y = 140 + Math.random() * (1800 - 280);
    const kind = kinds[(Math.random() * kinds.length) | 0];
    const spec = ENEMY_KINDS[kind];
    if (insideWall(x, y, spec.r + 4, walls)) continue;
    let nearSpawn = false;
    for (const p of room.players.values()) {
      if (Math.hypot(p.x - x, p.y - y) < 380) nearSpawn = true;
    }
    if (nearSpawn) continue;
    const id = room.nextEnemyId++;
    room.enemies.set(id, {
      id, kind, x: Math.round(x), y: Math.round(y),
      hp: spec.hp, maxhp: spec.hp,
      speed: spec.speed, dmg: spec.dmg, r: spec.r,
      cd: 0.4 + Math.random(), target: null
    });
  }
}

/* a chase that slides along walls instead of sticking to them */
function stepEnemy(e, dt, walls) {
  let best = null, bd = 1e9;
  for (const p of room.players.values()) {
    if (p.hp <= 0) continue;
    const d = Math.hypot(p.x - e.x, p.y - e.y);
    if (d < bd) { bd = d; best = p; }
  }
  e.target = best ? best.id : null;
  if (!best || bd > 900) return;

  const dx = best.x - e.x, dy = best.y - e.y;
  const len = Math.hypot(dx, dy) || 1;
  const reach = e.r + 13;

  if (bd > reach) {
    const step = e.speed * dt;
    const nx = e.x + (dx / len) * step;
    const ny = e.y + (dy / len) * step;
    if (!insideWall(nx, e.y, e.r, walls)) e.x = nx;
    if (!insideWall(e.x, ny, e.r, walls)) e.y = ny;
  } else {
    e.cd -= dt;
    if (e.cd <= 0) {
      e.cd = 1.05;
      applyServerDamage(best.id, e.dmg, e.kind);
    }
  }
}

function applyServerDamage(playerId, raw, source) {
  const p = room.players.get(playerId);
  if (!p || p.hp <= 0) return;
  p.hp = Math.max(0, p.hp - raw);
  const data = JSON.stringify({ t: 'ev', ev: 'hurt', id: playerId, dmg: raw, hp: p.hp, src: source });
  for (const q of room.players.values()) {
    if (q.ws && q.ws.readyState === 1) q.ws.send(data);
  }
  if (p.hp <= 0) {
    const dead = JSON.stringify({ t: 'ev', ev: 'down', id: playerId });
    for (const q of room.players.values()) if (q.ws && q.ws.readyState === 1) q.ws.send(dead);
  }
}

/* hitscan: the client says "I fired at this angle", never "I dealt damage" */
function serverFire(playerId, angle, range, dmg, pen) {
  const p = room.players.get(playerId);
  if (!p || p.hp <= 0) return;
  const walls = room.world ? room.world.walls : null;
  const maxR = Math.min(range || 900, 1200);
  let hit = null, hitD = 1e9;

  const nowMs = Date.now();
  for (const e of room.enemies.values()) {
    /* swept test: the enemy may have moved since the shooter's snapshot,
       so sample its path instead of one frozen point */
    const past = rewindPos(e, nowMs);
    const samples = 6;
    for (let sIdx = 0; sIdx < samples; sIdx++) {
      const t = sIdx / (samples - 1);
      const sx = past.x + (e.x - past.x) * t;
      const sy = past.y + (e.y - past.y) * t;
      const ex = sx - p.x, ey = sy - p.y;
      const d = Math.hypot(ex, ey);
      if (d > maxR || d < 1) continue;
      const a = Math.atan2(ey, ex);
      let diff = Math.abs(a - angle);
      while (diff > Math.PI) diff = Math.abs(diff - Math.PI * 2);
      const tolerance = Math.atan2(e.r + 2, d);
      if (diff > tolerance) continue;
      const steps = Math.max(2, Math.round(d / 20));
      let blocked = false;
      for (let i = 1; i < steps; i++) {
        const k = i / steps;
        if (insideWall(p.x + ex * k, p.y + ey * k, 2, walls)) { blocked = true; break; }
      }
      if (blocked) continue;
      if (d < hitD) { hitD = d; hit = e; }
      break;
    }
  }

  const data = JSON.stringify({ t: 'ev', ev: 'shot', id: playerId, a: angle, hit: hit ? hit.id : 0 });
  for (const q of room.players.values()) if (q.ws && q.ws.readyState === 1) q.ws.send(data);

  if (!hit) return;
  hit.hp -= (dmg || 25);
  if (hit.hp <= 0) {
    room.enemies.delete(hit.id);
    const kill = JSON.stringify({ t: 'ev', ev: 'kill', id: playerId, eid: hit.id, kind: hit.kind });
    for (const q of room.players.values()) if (q.ws && q.ws.readyState === 1) q.ws.send(kill);
  }
}

function stepSim(dt) {
  room.simTime += dt;
  const walls = room.world ? room.world.walls : null;
  const nowMs = Date.now();
  for (const e of room.enemies.values()) {
    stepEnemy(e, dt, walls);
    if (!e.hist) e.hist = [];
    e.hist.push({ t: nowMs, x: e.x, y: e.y });
    while (e.hist.length > HIST_MAX) e.hist.shift();
  }
}

/* the position this enemy occupied when the shooter's snapshot was taken */
function rewindPos(e, nowMs) {
  if (!e.hist || !e.hist.length) return { x: e.x, y: e.y };
  const want = nowMs - REWIND_MS;
  let best = e.hist[0];
  for (const h of e.hist) if (Math.abs(h.t - want) < Math.abs(best.t - want)) best = h;
  return best;
}

/* ---------- tick ---------- */
setInterval(() => {
  tick++;
  stepSim(TICK_MS / 1000);
  const snap = snapshot();
  const data = JSON.stringify(snap);
  for (const p of room.players.values()) {
    if (p.ws && p.ws.readyState === 1) p.ws.send(data);
  }
  /* drop silent clients after 15 s */
  const now = Date.now();
  for (const [id, p] of room.players) {
    if (now - p.lastSeen > 15000) {
      try { p.ws.close(); } catch (e) {}
      room.players.delete(id);
      broadcast({ t: 'ev', ev: 'leave', id });
    }
  }
}, TICK_MS);

function shutdown(sig) {
  console.log('\n' + sig + ' — closing room');
  for (const p of room.players.values()) {
    try { p.ws.close(1001, 'server restarting'); } catch (e) {}
  }
  try { wss.close(); } catch (e) {}
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000);
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

server.listen(PORT, '0.0.0.0', () => {
  console.log('nisk co-op server on http://localhost:' + PORT + '  (ws://localhost:' + PORT + '/ws)');
  console.log('room seed ' + room.seed + ' · ' + room.district + ' · max ' + MAX_PLAYERS + ' players');
});

module.exports = {
  room, server, wss, serverFire, applyServerDamage, stepSim, insideWall,
  generateDistrict, wallFingerprint, accounts,
  registerAccount, loginAccount, resumeSession, hashPassword
};
