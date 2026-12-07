# Deploying NISK

Two things to know before you start:

1. **Solo play needs no server at all.** `nisk.html` is self-contained — open it from disk or drop it on any static host and it runs. Only the co-op features need the Node process.
2. **Run one instance.** The room lives in memory. Two instances behind a load balancer would give you two separate worlds and players who cannot see each other. Scale up, not out, until the room state moves to Redis.

## What is in the bundle

```
nisk.html      the game (also served by the server)
server.js      room server: HTTP static + WebSocket on /ws
package.json   one dependency: ws
package-lock.json
Dockerfile     node:22-alpine, non-root, healthcheck built in
fly.toml       Fly.io config with the data volume already wired
render.yaml    Render blueprint, Docker runtime, disk mounted
```

## Prove the image before you build it

`npm run test:bundle` copies exactly what the Dockerfile copies into a temp
directory, runs `npm ci --omit=dev`, boots the server, and talks to it:

```
PASS image context contains nisk.html :: 519 KB
PASS production dependencies install from the lockfile
PASS dev dependencies are not shipped
PASS the staged server boots
PASS it creates its data directory
PASS health check answers :: {"ok":true,...}
PASS the game is served :: 514 KB
PASS the socket upgrades :: seed 648729542
PASS SIGTERM stops it cleanly :: exit 0
```

If that passes, the only thing left that can fail is the platform.

Health endpoint: `GET /healthz` returns `{ ok, players, enemies, seed, district, uptime }`. Point the platform's health check at it.

## Option A — any VPS (fastest)

```bash
# on the box, with Node 20+
git clone <your repo> && cd nisk-kathmandu-zone
npm install --omit=dev
PORT=8080 node server.js
```

Put nginx or Caddy in front for TLS. WebSockets need the upgrade headers:

```nginx
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_read_timeout 3600s;
}
```

Caddy does it with no configuration:

```
nisk.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

Keep it alive with systemd or `pm2 start server.js --name nisk`. The server handles `SIGTERM` and closes sockets with code 1001, so restarts eject players cleanly instead of hanging.

## Option B — Docker / Fly.io / Render

Build and run locally to check:

```bash
docker build -t nisk .
docker run -p 8080:8080 nisk
open http://localhost:8080
```

**Fly.io** — `fly.toml` is in the repo; create the volume once first:

```toml
app = "nisk"
primary_region = "sin"          # Singapore: closest to Kathmandu

[build]
  dockerfile = "Dockerfile"

[http_service]
  internal_port = 8080
  force_https = true

[[vm]]
  size = "shared-cpu-1x"
  memory = "512mb"
```

```bash
fly launch --no-deploy
fly deploy
```

**Render** — new Web Service, Docker environment, health check path `/healthz`. Render terminates TLS and passes WebSocket upgrades.

## Region matters

Kathmandu has no hyperscale region. The realistic choices, closest first:

| Region | Provider | Typical RTT from Kathmandu |
|---|---|---|
| `sin` Singapore | Fly, AWS ap-southeast-1 | ~70–90 ms |
| `bom` Mumbai | Fly, AWS ap-south-1 | ~90–120 ms |
| Kathmandu edge | local ISP / VPS | ~10–30 ms, best effort |

Start on Singapore. If you outgrow it, an in-country edge box for the socket layer plus the authoritative room elsewhere is the next step — not a rewrite.

## Accounts and storage

Accounts live in `data/accounts.json`. Mount a persistent volume over `/app/data` or every redeploy wipes everyone's stash:

```bash
docker run -p 8080:8080 -v nisk-data:/app/data nisk
```

On Fly, add a volume: `fly volumes create nisk_data --size 1 --region sin`, then mount it at `/app/data` in `fly.toml`.

## Before you invite strangers

- **Accounts use username + password** with salted `scrypt` hashes, but sessions live in memory: a restart logs everyone out. Their stash is safe, they just log in again.
- **No email verification or password reset.** A forgotten password is a lost account.
- **Geometry is server-owned.** The server builds the district from the room seed with the same code the browser runs, and disconnects a client whose report disagrees.
- **Snapshots are broadcast to everyone.** They include all enemies and players, so a modified client can see through fog of war.
- **One room, no matchmaking.** Everyone shares one district and one seed.

None of these stop a private playtest. All of them matter before a public shard.

## After deploying

Open the URL in two browser windows and confirm the top-centre pill reads `सहकार्य 2/8` in both. If it reads `NET offline`, the WebSocket upgrade is being blocked — check the proxy headers above.

```bash
curl -s https://your-host/healthz
# {"ok":true,"players":0,"enemies":0,"seed":123456,"district":"alley","uptime":3}
```
