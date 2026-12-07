# निस्क — काठमाडौं जोन (NISK — Kathmandu Zone)

A working browser prototype of a **Stay Out–style extraction raid**, rebuilt around a Nepali setting.
Single file, no engine, no assets, no internet needed.

**Run it:** open `nisk.html` in any modern browser (double-click). Works on desktop and phone.

---

## The loop

Kit up → walk into the district → search buildings, butcher or search what you kill, work the anomaly fields → carry it to the green **निकास** zone and hold for 4 seconds → the loot becomes **NPR** in your permanent stash (saved in the browser).

Die, and everything you are carrying is gone. That risk/reward is the whole game.

Modelled on the systems of **Stay Out** (MOBITECH LLC) rather than on the genre in general — see [stayout-systems.md](stayout-systems.md) for the reference notes and the full mapping.

| System | Where it comes from | In build |
|---|---|---|
| Extraction with total loot loss on death | Stay Out | ✅ v0.1 |
| Enterable buildings, doorways, indoor loot | Stay Out | ✅ v0.2 |
| Trader — sell at 60%, level-gated stock | Stay Out economy | ✅ v0.6 |
| Flow-field enemy pathfinding + line of sight | — | ✅ v0.4 |
| Full art pass: textures, lighting, weather, live menu | — | ✅ v0.5 |
| **Item mass in kg, backpack capacity, overload penalty** | Stay Out equipment | ✅ v0.6 |
| **Body-zone armour (head/torso/arms/legs), tiers 1–4** | Stay Out equipment | ✅ v0.6 |
| **Ammo penetration vs armour tier, weapon condition, jamming** | Stay Out weapons | ✅ v0.6 |
| **Levelled anomalies, 6 archetypes with distinct behaviour** | Stay Out anomalies | ✅ v0.6 |
| **Artifacts pulled out of the anomaly, tiered, radiating** | Stay Out artifacts | ✅ v0.6 |
| **Butcher animals / search humanoids on a timer** | Stay Out bestiary | ✅ v0.6 |
| **Radiation, thirst, bleeding** | Stay Out survival | ✅ v0.6 |
| **XP, levels, level-gated gear** | Stay Out progression | ✅ v0.6 |
| Nepali UI and district dressing (the local layer) | ours | ✅ |
| Load-shedding blackout cycle (the Nepali twist) | ours | ✅ |
| PvP, factions, clans, base capture, quests, crafting bench | Stay Out has them | ❌ next milestones |
| Audio and Nepali voice-over | — | ❌ next milestones |

## Controls

- **Desktop:** `WASD` move · `Shift` sprint · mouse aim · left-click fire · `R` reload · `E` search/butcher/pull artifact · `B` bandage · `F` medkit · `G` food · `H` water · `J` anti-rad · `T` sell · `1/2/3` buy · `L` language
- **Phone:** left half = virtual stick · right half = drag to aim and auto-fire · on-screen `E` / `F` / `G` / फायर buttons

## Orientation — landscape only

The game is built for landscape (a raid needs horizontal sightlines, and both sides of the screen are used as controls).

- Tapping **Start** on a touch device requests fullscreen and tries `screen.orientation.lock('landscape')` (works on Android Chrome; iOS Safari ignores the lock).
- In portrait, a rotate prompt covers the screen with the phone rotating itself as a hint, so the game never loads into a cramped vertical view.
- Layout is re-measured on `resize` and `orientationchange`, so rotating mid-raid keeps the HUD, joystick and buttons positioned correctly. Menu text also shrinks below 430 px height.

## v2.5 — the district stops looking like one building repeated

Every wall used the same brick pattern, which is why the whole map read as a prototype. The geometry generator now assigns each building one of three materials and the renderer gives each its own weathering.

- **Three materials** — warm brick, pale plaster, cool concrete — applied per building and inherited by its walls, so neighbouring blocks no longer look stamped from one mould.
- **Per-wall weathering, deterministic.** Soot rising from the base, a rain streak, chipped edges and a lit top edge, all derived from a hash of the wall's own coordinates. It never flickers between frames and costs no RNG.
- **46 street decals per raid** — manholes with rims and bars, drain grates, cracks that walk across the asphalt, and rubble piles. This is what stops the road reading as one flat texture.
- **The Electra animation was broken.** It drew random-length bolts across half the screen, which looked like a rendering fault. It now draws three short arcs contained inside the field radius.

### The honest part

None of this makes it look like Stay Out, because Stay Out is a 3D first-person game. What a top-down canvas can do is stop looking *undifferentiated* — and the previous version failed that test badly: one material, one floor, one street texture. That specific failure is fixed.

Getting closer than this in 2D means a proper tileset with dozens of hand-authored building pieces, which is an art-production job, not a code one. Closing the gap properly means moving to 3D.

## v2.4 — the menu fits a phone held sideways

On a landscape phone the start button was below the fold and the overlay could not scroll, so there was no way into the game.

- The overlay scrolls now, with momentum and `overscroll-behavior: contain` so it doesn't drag the page.
- A landscape/short-viewport rule drops what isn't needed to start: the eight-line control list, the strapline, the how-to block, the stash line and the district blurbs. Title, district cards, login and the start button survive — roughly 190 px of content in a 320–375 px viewport.
- The card is centred when it fits and scrolls from the top when it doesn't, instead of being clipped at the top edge.

## v2.3 — the character is your kit

Stay Out shows what you are wearing on your character. So does this now.

Three player sprites in the gritty painted STALKER register, one per armour band:

| Vest tier | Sprite |
|---|---|
| 1 — cotton jacket | Light scavenger: field jacket, bandana, satchel, pistol |
| 2–3 — 6B2 / 6B11-3 | Stalker: olive plate carrier, SSh-68 helmet, AK, small pack |
| 4 — 6B13 "Zabor" | Heavy: full plate with thigh guards, K6 helmet, heavy pack, modern rifle |

Buy armour from the trader and your figure changes on the next frame. `playerSprite()` is a pure function of the equipped vest, so the mapping is tested rather than eyeballed:

```
PASS light armour uses the light sprite :: soldier1
PASS medium armour uses the carrier sprite :: soldier2
PASS heavy armour uses the plated sprite :: soldier3
```

The previous cartoon-styled soldier is gone; the four other characters (bandit, mutant, trader, corpse) are unchanged.

## v2.2 — surviving a sleep

Render's free tier spins down after idle. That means sockets drop mid-raid, and until now that was the end of the session.

- **Sessions are written to disk.** `data/sessions.json` is saved whenever a token is issued and reloaded at boot, so a restart or a wake-from-sleep no longer logs everybody out — they reconnect straight into their stash instead of re-entering a password.
- **The client reconnects by itself**, with exponential backoff from 1.5 s to a 20 s ceiling, eight attempts, then it stops and says so instead of hammering the server.
- **It also tries when the tab wakes** — on `visibilitychange` and `online`, because on mobile the socket usually dies while the phone is in a pocket.
- **A kick is not a retry.** Close code `1008` (district mismatch, rejected auth) stops the loop and shows the reason, so a rejected client doesn't spin.
- The status pill now reads `फेरि जोड्दै… / RECONNECTING…` rather than silently going dark.

### Verified

`npm run test:resilience` — 7 assertions: a session is written to disk, the token appears in the file, the same session still works after a full server restart, a dropped socket moves to `reconnecting`, a retry is scheduled, and it gives up after repeated failures.

## v2.1 — deployable for real

The bundle was a Dockerfile and a guide. It is now tested end to end without Docker.

- **`npm run test:bundle`** copies exactly what the Dockerfile copies into a temp directory, runs `npm ci --omit=dev`, boots the server, fetches `/healthz` and `/`, upgrades a WebSocket, sends `SIGTERM`, and checks the exit code. That catches the thing that actually breaks a deploy: a missing file in the image context.
- **`fly.toml`** ships with the data volume already wired, Singapore region, 512 MB, connections-based concurrency.
- **`render.yaml`** is a blueprint — Render builds the same Dockerfile, mounts a 1 GB disk at `/app/data`, health check on `/healthz`.
- Volume mounts matter: without one, every redeploy wipes every account.

### What is still on you

Publishing needs an account I do not have. Two commands once you have one:

```
fly launch --no-deploy && fly volumes create nisk_data --size 1 --region sin && fly deploy
```

or connect the repo to Render and let `render.yaml` do it. Then open the URL in two windows and confirm the pill reads `सहकार्य 2/8`.

## v2.0 — character animation

The sprites had one pose each. They now have a state machine, and the dead have a properly painted body.

**What is animated**

- **Stride** — a two-beat cycle driven by the real movement flag: a forward-back shuffle, a small lift, and a shoulder roll, all scaled to the sprite so it reads at 45–60 px.
- **Recoil** — a short backward kick on the frame you fire.
- **Death** — a painted corpse frame replaces the figure entirely, and the same frame is used for every searchable body in the world, sized to lie flat under the object.

**What is not**

I tried to generate a second walk frame by editing the original sprite to the opposite stride. The model returned almost the identical image, so a two-frame cycle from generated art was not available. The stride is therefore procedural deformation of a single painted pose, which reads correctly at this camera height but is not a true walk cycle. A real one needs a hand-drawn or 3D-rendered sheet, not a prompt.

The corpse frame did work, and it is a genuine step up from the shapes it replaced — 31 KB, keyed and embedded like the rest.

## v1.9 — real authentication

The device token is gone as a credential. Accounts are now username + password.

- **Registration and login** with a name (3–14 letters, digits, underscore) and a password of at least six characters.
- **Passwords are never stored.** Each account gets a 16-byte random salt and a 64-byte `scrypt` hash; login compares with `timingSafeEqual` so a wrong password leaks nothing about the stored hash.
- **Sessions** — a 48-character random token issued on register or login, stored in `localStorage` and resumed on connect. Losing it costs you a login, nothing more.
- **Throttling** — six failures in a minute and the connection is told to wait.
- **Failures say why** — name taken, password too short, invalid name, wrong password, session expired — shown under the menu fields instead of a silent no-op.

Accounts saved by v1.7 (token-keyed, no hash) are dropped on load rather than migrated; there was nobody's progress to lose.

### What this is not

There is still no email verification, password reset, or rate limiting at the IP level, and sessions live in server memory so a restart logs everyone out (their stash is safe). It is a real credential with a real hash, not a production identity system.

## v1.8 — the server builds the district

Until now the first client uploaded the district geometry and the server simply believed it. That is gone.

- **One implementation of the layout.** The block/building/wall generator now lives in a marked region of `nisk.html`. `server.js` reads that same file, extracts the region between the markers, and evaluates it — there is no second copy to drift.
- **The server generates the district** at room creation from the room seed, and keeps it. That is the geometry the simulation collides against.
- **The client's upload is a claim, not a source.** It still reports what it built; the server compares fingerprints and disconnects on a mismatch with `1008 / district mismatch`. An honest client always matches; a modified one gets dropped.
- **Props stay client-side.** The stupa and stalls add walls outside the shared contract, so the client publishes `G.layoutWalls` — the generator's own output — rather than the decorated list.

### Keeping one source honest

`test/world.js` runs the client's generator through the browser harness and the server's through `require`, then compares wall fingerprints for three seeds across all three districts — nine combinations. If the two ever diverge, the suite fails before a player can.

```
PASS client and server agree :: alley seed 12345 :: 104 walls / 20 buildings
PASS client and server agree :: marsh seed 42 :: 98 walls / 18 buildings
PASS client and server agree :: slope seed 987654321 :: 67 walls / 12 buildings
PASS the server generator is deterministic
PASS a different seed gives a different district
```

And the live check: `PASS a client describing a different district is rejected :: closed=true`.

## v1.7 — accounts, and a stash that outlives the browser

Co-op had no notion of who you were. Now it does.

- **A device token** generated on first launch and kept in `localStorage`. Reconnecting from the same browser restores the account; a new browser starts a new one.
- **Server-side stash** — cash, raids survived, deaths, best raid and faction standing live in `data/accounts.json`, written every two seconds if dirty. Clearing site data no longer wipes your progress.
- **Names are unique.** Claiming a taken name gets you a suffix (`Sita` → `Sita2`) rather than someone else's history.
- **A name field on the menu**, remembered locally.
- **Trust boundaries are explicit.** The client reports what it sold; the server clamps the deposit to 60,000 and banks nothing at all on a death, no matter what the client claims. Solo play still uses the local stash when there is no server.

Accounts are **not** authentication: the token is a random string the browser makes, there is no password or recovery. It stops accidental collisions and casual impersonation, not a determined attacker.

## v1.6 — hand-painted characters

The figures were canvas primitives — ellipses with a rifle drawn on top. They are now painted sprites.

Four characters generated as top-down art on a flat magenta field, then chroma-keyed at build time: soldier, bandit, mutant, trader. The keying is feathered rather than binary, so edges keep a soft alpha ramp instead of a hard cut, and magenta spill is pulled out of the fringe pixels. Each sprite is trimmed to its bounding box and squared so rotation stays centred.

- **62 KB each**, 238 KB of base64 total — the file is still self-contained at 479 KB.
- **Drawn rotated to the facing angle** with a walk bob and a contact shadow.
- **Vector figures remain the fallback** until the images decode, so nothing renders blank.
- Sizes were tuned against actual frames: the mutant first came out at 72 px and dwarfed the player, so it is 58 now.
- The hit flash is a soft red wash at 26% rather than a filled ellipse — the first version turned the player into a glowing blob.

**Honest limitation:** these are single poses. Rotation reads as movement at this camera height, but there is no walk cycle, aim pose or death pose.

## v1.5 — a difficulty curve and a first raid

**The districts now ramp.** Enemy health and damage scale by district danger — ×0.85 on Old Alley, ×1.0 on Marsh Ghat, ×1.25 on Bhangeri Slope — and richer districts drop more: 42 items against 27 from the same twelve containers, with 10 gold against none. Each card on the menu now names the kit you should bring.

**A five-step first raid**, shown once and remembered in `localStorage`:

1. Walk with WASD
2. Press E to search a container
3. Carry loot — watch your weight
4. Step into an anomaly and pull the artifact
5. Reach the green extraction zone

Each step advances only on the action itself and only in order, so a returning player never sees it again. The prompt sits above the search bar and suppresses the workbench and contract hints while it runs, so the bottom of the screen shows one instruction at a time.

**A menu that explains itself** — a one-line control summary and the survive-or-lose-it-all rule sit under the district picker.

## v1.4 — real textures

The ground, walls and floors were procedural noise. They are now photographic.

Three textures generated at 1024×1024 — wet asphalt aggregate, hand-made Kathmandu brick with lime mortar and monsoon staining, and worn interior concrete with saw-cut slab lines — downscaled to 256×256, brightness-baked for a night scene, and embedded as data URIs.

- **45.7 KB of base64** total, so the game is still one file (254 KB) with no external requests.
- **Graceful, not blocking.** The procedural textures stay in use until the images decode; the renderer never sees a missing pattern.
- **Tuned per surface.** Each texture is darkened and cooled at build time rather than at draw time, so the pixel cost per frame is unchanged. Asphalt multiplies to 42% brightness, brick to 60%, concrete to 55%.
- Brick and concrete had to be tiled straight. A mirror-tile made the brickwork a kaleidoscope, so that idea was dropped after looking at the result.

Interior floors now draw the concrete pattern with a vertical darkening gradient over it, which reads as a room lit from one side rather than a flat fill.

## v1.3 — deployable bundle

The game is still one file you can double-click. The co-op server is now something you can actually put on a host.

- `Dockerfile` — `node:22-alpine`, runs as the unprivileged `node` user, healthcheck built in.
- `package.json` — `npm start` runs the server, `npm test` runs 55 assertions.
- `GET /healthz` — JSON with player count, enemy count, room seed and uptime, for the platform's health check.
- `Cache-Control: no-cache` on the HTML, one-day caching elsewhere; `X-Content-Type-Options: nosniff`.
- `SIGTERM`/`SIGINT` close every socket with code 1001 before exiting, so a redeploy ejects players instead of leaving them on a dead connection.
- Binds `0.0.0.0` and honours `PORT`, which is what every platform expects.

[deploy.md](deploy.md) walks through VPS + nginx/Caddy, Fly.io and Render, including the WebSocket upgrade headers and the region table — Singapore first for Kathmandu (~70–90 ms), Mumbai second.

### The one thing I could not test

There is no Docker or `flyctl` in this environment, so the image build itself is unverified. Everything under it is: the production-mode run is covered by `npm run test:deploy`.

## v1.2 — movement is validated, shots are lag-compensated

The last place the client was trusted was its own position. That is closed.

- **Speed is enforced.** A position is accepted only if it is reachable from where the server last saw that player, bounded by `300 px/s × elapsed × 1.7`. Anything faster is cut back along the travel direction and the client is told to snap.
- **Distance cannot be banked.** The accounting window is capped at 150 ms, so idling for a minute does not buy a long jump on the next packet. A client asking for 2,200 px of movement gets about 80.
- **Walls are authoritative too.** A position inside geometry is refused even if the speed check passes.
- **Shots are lag-compensated.** The server keeps a 16-entry position history per enemy. A fire intent is tested against the enemy's position 120 ms ago, swept across six samples of the path between then and now — otherwise close-range shots at a chasing mutant would miss, because the client aimed at a snapshot that was two ticks old.

## v1.1 — the server actually runs the simulation

v1.0 relayed positions and let clients decide everything else. That is no longer true: enemy positions, enemy health, damage and deaths now live on the server.

- **The client says "I fired", never "I dealt 30 damage".** It sends an angle; the server does the raycast — range check, angular tolerance against the enemy radius, then a step-by-step line-of-sight test against the wall list. Only the server subtracts health.
- **Enemies are stepped server-side** at the tick rate: each one picks the nearest living player, closes, slides along walls instead of sticking to them, and hits on contact.
- **Player health is server-owned.** A client can ask to respawn when it is dead and nothing else. Sending `hp: 99999` in a state packet is ignored — verified.
- **Snapshots carry the enemy set**, so every client renders the same creatures at the same health. Clients interpolate toward the authoritative position rather than simulating.

**Superseded in v1.8:** the geometry is no longer uploaded by a client. The server generates it from the room seed using the same code the browser runs.

### Authority, updated

| | Authority |
|---|---|
| Roster, joins, leaves, capacity | server |
| World seed | server |
| **District geometry** | first client uploads it |
| **Enemy positions, health, deaths** | **server** |
| **Damage from gunfire** | **server (raycast + line of sight)** |
| **Damage from enemies** | **server** |
| **Player health** | **server** |
| **Player position** | **server-validated** (speed, banked distance, wall collision) |
| Container loot | server |
| Movement physics | client |

## v1.0 — co-op, up to 8 players

Two pieces had to exist before co-op could mean anything: everyone must be in the **same district**, and everyone must agree on **what has already been looted**.

**Deterministic districts.** `mulberry32` seeds `Math.random` around `genWorld`, so the server's seed produces the identical district on every client — same buildings, same enemies, same anomalies, same containers. Verified: the same seed twice gives an identical fingerprint, a different seed does not, and unseeded single-player raids stay random (`0/5` pairs identical).

**An authoritative room.** `server.js` is a Node + `ws` server: one room per district, 8 players, 20 Hz snapshots, a shared seed, a shared looted-crate list, and relay for shots. It clamps anything a client sends — out-of-bounds positions, absurd health — rather than trusting it.

### Running it

```
npm install            # just ws
node server.js         # http://localhost:8080
```

Open `http://localhost:8080` in up to eight browsers. The game auto-detects the socket; you can also pass `?host=ws://other:8080/ws` explicitly. Opening `nisk.html` as a plain file still works — it just runs solo.

### What is and is not server-authoritative

| | Status |
|---|---|
| Roster, joins, leaves, capacity | server |
| World seed / district layout | server |
| Which containers are looted | server |
| Player position | relayed, client-authoritative |
| Enemy AI, enemy health, damage, deaths | **server** |
| Player health | **server** |
| District geometry | uploaded by the first client |
| Anti-cheat | you cannot fake damage, health, teleport or move faster than sprint |

## v0.9 — three districts, three factions, contracts

The world was one district with one job: loot and leave. Stay Out runs **11 locations** and hands out work through factions, so that is what this adds.

**Three districts**, picked from the menu, each generated fresh every raid with its own profile:

| District | Danger | Profile |
|---|---|---|
| पुरानो गल्ली — Old Alley | ●○○ | Full building density, 22 inhabitants, anomaly levels ~2, light rain |
| सिमसार घाट — Marsh Ghat | ●●○ | 80% density, 26 inhabitants, level-2/3 fields, thick fog, heavy rain, green cast |
| भँगेरी ढलान — Bhangeri Slope | ●●● | 62% density (ruins and gaps), 32 inhabitants skewed to mutants, anomaly levels up to 3, purple cast |

Density really thins the blocks, so the slope plays as rubble-strewn gaps rather than streets.

**Three factions** with persistent standing across raids, saved to your stash:

- सीमा रक्षक — Border Watch (blue) · व्यापारी सङ्घ — Traders Union (gold) · खोजी टोली — Survey Team (green)

**A contract board** stands beside the trader. `Q` opens it. Three contracts are offered per raid, drawn from five templates across three kinds:

- **Kill** — cull three of the Zone's creatures
- **Deliver** — bring 2 organs, 3 scrap, or 1 hide (consumed on hand-in)
- **Artifact** — pull one artifact out of a field

Accept with `1`–`3`, hand in with `4`–`6`. Active contracts track live in a panel under the minimap, and paying out raises that faction's standing in your saved stash.

## v0.8 — audio, all of it synthesised

No sound files ship with the game. Every sound is generated with plain DSP at runtime, which keeps it a single HTML document and lets me render and measure the same functions offline.

**14 sounds**, each with its own synthesis rather than the same blip retuned:

| Sound | How it is made |
|---|---|
| Pistol / rifle / shotgun | Noise crack + pitched body sweeping 240→90 Hz, 180→62 Hz, 120→42 Hz, soft-clipped |
| Suppressed (VSS) | Same model, 35% crack level, low-passed at 1.4 kHz |
| Reload | Three mechanical hits at 0, 160 and 340 ms |
| Flesh hit | Filtered noise plus a 90 Hz thump |
| Footstep | Short noise burst, low-passed at 1.3 kHz, pitched randomly |
| Temple bell | Six inharmonic partials (1, 2.02, 2.76, 4.07, 5.43, 8.9×) with individual decay, 3.4 s |
| Monsoon rain | Looping band-passed noise with two-rate gusting so it never sits flat |
| Thunder | Brown noise with a slow swell and a 220 Hz ceiling |
| Geiger click | 1.5 ms noise spike, rate scales with your dose |
| Heartbeat | Two 52 Hz thumps when you drop below 30% health |
| Anomaly drone | Per-archetype fundamental — 38 Hz press, 46 Hz crusher, 210 Hz electra… |
| UI beep / fail tone | Sine blips |

**Spatialised.** Shots, hits, bells and drones get stereo pan and distance falloff relative to the player, so the bell pulls left as you walk past the stupa.

**Reactive.** The geiger counter clicks faster the more irradiated you are, the heartbeat starts under 30% health, the extraction beacon beeps faster as the timer fills, and footsteps pace to sprinting.

**Nepali voice-over.** Lines route through `speechSynthesis` with a `ne-NP` voice when the platform has one, falling back to a Hindi voice, and always showing the Nepali subtitle. The trader greets you with "नमस्ते, के चाहियो?" when you first walk up, and levels speak "राम्रो काम।"

`M` mutes; the choice is remembered in `localStorage`.

## v0.7 — workbench, weapon modification, artifact engineering

Stay Out's crafting branch is three things: cook and mix consumables, modify weapons at a bench, and engineer artifacts. All three are in, driven by parts you had to carry out of the district.

- **7 new materials** as loot — cloth, powder, herbs, chemicals, springs, optics, barrels. They weigh something, so crafting competes with looting for backpack space.
- **A workbench** sits beside the trader at spawn. `C` opens it; walking away closes it.
- **5 recipes** — bandages (2 cloth), medkit (bandage + cloth + herbs), anti-rad (2 herbs + chemical), water, and 30 rounds (3 powder + scrap).
- **4 weapon modifications**, fitted once each: barrel tune (+1 penetration, −15% spread), optic (−28% spread), extended magazine (+50% rounds), trigger job (+18% rate of fire). The panel shows the live numbers so you can see the change land.
- **Artifact engineering** — three artifacts of one tier fuse into one of the next tier.

Controls: `C` open/close the bench, `1`–`9` craft a row, `X` fuse artifacts.

## v0.6 — rebuilt around how Stay Out actually works

I stopped guessing at the design and went through the official Steam feature list and the community wiki (`so-wiki.ru`), then rebuilt the mechanics to match. The full mapping is in [stayout-systems.md](stayout-systems.md).

What changed in play:

- **Mass matters.** Every item has a weight in kilograms. Your backpack sets the ceiling (11 / 15 / 22 / 30 kg across four tiers). Go over it and you move at 76% speed or worse.
- **Armour is body-zoned and tiered.** Hits land on head (7%), torso (45%), arms (20%) or legs (28%). Eleven armour pieces, real names and masses — a 6B13 "Zabor" is 11 kg — each covering specific zones. A round penetrates a lower armour tier almost freely and is largely stopped by a tier above.
- **Weapons have realistic characteristics.** Damage, penetration, RPM, magazine size, spread and condition. Magazines reload, low condition widens your group and can jam the gun.
- **Anomalies are levelled and behave differently.** Six fields, levels 1–3. The Crusher pulses, the Fryer burns continuously, Electra arcs, Catapult throws you out, Press crushes on a cycle, Green Rot irradiates.
- **Artifacts sit inside the field.** You have to stand in the damage for 1.8 s to pull one out.
- **Killing is half the job.** Animals are butchered, humanoids are searched — 2.6 to 4.6 seconds standing over the body, cancelled if you move.
- **Radiation, thirst, bleeding.** Three new failure states alongside hunger.
- **XP and levels** gate what the trader will sell you.

### Controls

```
WASD / arrows  move          Shift  sprint
E              search / butcher / pull artifact
R              reload        T      sell everything
C              open the workbench (when standing at it)
Q              contract board     (1-3 accept, 4-6 hand in)
M              mute / unmute
B  bandage     F  medkit     G  food
H  water       J  anti-rad
1  medkit     2  ammo       3  body armour (level-gated)
L              switch Nepali / English
```

## v0.5 — the look

The prototype was all flat rectangles and circle-people. This pass replaced the entire renderer so it reads like a game rather than a diagram.

- **Ground** — procedurally generated asphalt/plaster textures tiled as patterns, plaza paving, pavement bands with kerbs and joints around every block, lane dashes, and puddles that carry a sky reflection rather than a grey blob.
- **Buildings** — real brick texture with per-brick shading, a plinth, eave shadow inside the walls, cool concrete floors with tile joints and water stains, and recessed windows that spill warm light onto the street.
- **Furniture** — tables with clutter, shelves, water drums, beds with pillows, sacks, brass gagri pots, stools, crates and rubble. 4–7 pieces per room.
- **Kathmandu dressing** — a stupa with a stepped plinth, a ring of 22 prayer wheels, weathered whitewash and a gilded finial; prayer flags on a catenary; striped market awnings; leaning shop signboards; a forest of power poles with sagging cable runs.
- **Characters** — top-down soldiers with legs that stride behind the torso, plate carriers, slings, rifles with receivers and magazines, helmet rims and cool rim light. Mutants get a hunched shoulder, knobbly spine, long arms and claws. A broken ring under the player keeps you locatable without a big UI arrow.
- **Light** — additive lamp pools with a hot core, blowout control so nothing standing in a lamp turns white, and a `multiply` colour grade with blue shadows and amber mids on top. Heavy vignette.
- **Weather** — slanted monsoon rain and drifting fog bands.
- **Feedback** — muzzle flash, tracers, sparks with velocity, blood decals, screen shake, and a hit flash that tints the player red instead of bleaching them.
- **Load-shedding** — the flashlight is now 26 feathered wedges rather than a hard-edged triangle, so the cone has soft edges and real falloff.

### Verified visually, not by eye-waving

Seven frames are rendered headless at 1280×720 through `@napi-rs/canvas` with the real Devanagari fonts and inspected one at a time: `_render/01_spawn.png`, `02_bazaar.png`, `03_combat.png`, `04_interior.png`, `05_blackout.png`, `06_temple.png`, `07_menu.png`. Every fix in this pass was chosen after looking at a frame, not before.

## v0.4 — enemies now hunt you through doorways

A **12 px navigation grid** (200 × 150 cells) is rasterised from the wall geometry at raid start, with 16 px clearance so any cell that reads "walkable" is genuinely passable for a 13 px-radius enemy. A **BFS flow field** toward the player is refreshed 5× a second, and enemies follow it one cell at a time: orthogonal steps only (diagonal steps let them cut wall corners), a committed target until it is reached (no target flip-flop), and a progress check that snaps a boxed-in enemy forward one cell if it hasn't moved 5 px in half a second.

- **Line of sight:** bandits only fire when they can actually see you. A wall between you and a gun means no shots — they path around instead.
- **Unstuck guard:** an enemy that hasn't moved for 0.9 s is stepped back onto the nearest walkable cell, so nothing can freeze inside geometry.
- **Cost:** 18 enemies all awake and chasing measures **~0.25 ms/frame** for update + draw.

Interiors are no longer safe rooms. If a mutant sees you duck inside, it will come in after you.

## v0.3 — the district is now authored, not generated

The map is a fixed layout instead of a random grid:

```
┌──────────────────────────────────────────────┐
│  north road                                  │
│  ┌────────┐   TEMPLE SQUARE   ┌────────────┐ │
│  │ old    │  stupa · flags ·  │ riverside  │ │
│  │ city   │    5 stalls       │  blocks    │ │
│  ├────────┴───────────────────┴────────────┤ │
│  │      BAZAAR ROAD (dashes, stalls)       │ │
│  ├──────────────┬──────────────────────────┤ │
│  │ ANOMALY LOT  │  blocks                  │ │
│  ├──────────────┴──────────────────────────┤ │
│  │ cross road                              │ │
│  ├──────────────────────┬──────────────────┤ │
│  │ old alleys           │   BUS PARK EXIT  │ │
│  ├──────────────────────┴──────────────────┤ │
│  │ south road · spawn + trader             │ │
└──────────────────────────────────────────────┘
```

- Six dense blocks are subdivided into 22 buildings separated by 46 px alleys — wide enough to walk, tight enough to be ambushed.
- The **temple square** (stupa, prayer flags, five market stalls) sits north; the **anomaly lot** is an abandoned plot inside the south-west block; the **bus park** in the south-east is your extraction.
- Spawn and trader are on the south road, **1,788 px** from extraction — a real decision every raid, not a lap of the block.
- Playable area is fully connected: spawn → every crate → extraction verified by flood-fill, not by eye.

## v0.2 — the risk decision

Two ways to cash out, and that is now the core choice:

- **Trader at spawn:** instant, safe, **60%** of loot value.
- **Extraction zone:** **100%**, but you have to cross the map with a full pack.

Cash can be spent mid-raid on medkits (150), ammo (120) or armour (+25 max HP, 400). Everything — cash included — is lost on death.

Buildings are now hollow with 1–2 doorways each, holding a loot crate roughly 75% of the time. Enemies spawn outdoors only but now path through doorways, so interiors are a risk, not a hiding place.

## Balance notes (tuned for a 3–6 minute raid)

- World 2400×1800 px, ~22 hollow buildings, temple square, six anomaly fields, ~24 containers, 22 inhabitants.
- Player: 100 HP, 7 kg base carry + backpack, 178 px/s walk, 1.55× sprint, scaled by load.
- Weapons: PM 17 dmg / pen 1 / 240 rpm · Saiga 40 / 2 / 95 · AKM 29 / 3 / 600 · M4A1 26 / 3 / 700 · VSS 54 / 4 / 70.
- Bestiary: rat 80 HP · dog 120 · bandit 190 · imp 260 · boar 340 · mutant 420. XP 35–240.
- Anomalies: radius 74 + 22×level; damage 2.6–26 per tick, scaled by level.
- Hunger empties in ~3.7 minutes, thirst in ~2.9 — long raids force you to drink, eat or extract.
- Blackout: ~22 s of near-blindness every 40–60 s of "power".

## Art direction

Night in a Kathmandu district during load-shedding: sodium-amber lamps against blue shadow, brick and concrete, monsoon wet on the road. Materials do the talking — asphalt grain, brick courses, brass, painted wood — and colour is graded warm-high / cool-low over the whole frame.

The camera sits closer than a map screen (`viewZoom` scales with window width, clamped 1.0–1.75×), so characters read as people at roughly 45 px rather than as dots.

## Verified before delivery

Two harnesses, both in Node with no browser:

**Deployment** — `npm run test:deploy` starts the server in production mode and checks it end to end: it boots and prints its port, `/healthz` answers with the room seed, the game HTML is served at the root (175,412 bytes) and marked `no-cache`, unknown paths 404, the WebSocket upgrade succeeds and returns a welcome with the matching seed, `/healthz` then reports `1 players`, and `SIGTERM` exits cleanly with code 0.

**Difficulty and onboarding** — 9 assertions: `danger raises enemy health` (alley 229 vs slope 384 average HP), `a richer district drops more` (42 vs 27 items), `a richer district drops gold` (10 in slope), the tutorial starts on the walk step, advances only in order, completes after five, is remembered in storage, and a returning player gets nothing.

**Authentication** — `npm run test:accounts`, 20 assertions against the live server: registering returns a profile and a 48-character session, a taken name is refused case-insensitively, a short password and an invalid name are refused, a wrong password is refused and yields no profile, the right password logs in with a fresh session, deposits bank and clamp at 60,000, a death banks nothing while still counting, a session resumes the account, a bogus session is refused, seven rapid failures get throttled, the account is on disk, **no plaintext password appears in the file**, a 32-character salt and 128-character hash are stored, the stash is stored, and the account still logs in after a full server restart.

**Raycast maths** — 7 deterministic unit tests against a bare room: a straight shot hits, a shot aimed elsewhere misses, out-of-range is untouched, a wall blocks, a lethal shot removes the enemy, lag compensation connects with a moving target, and overkill removes rather than going negative.

**Movement validation** — the live server now refuses a 2,200 px teleport (it moved 261 px before the bank cap was added, and under 120 after), which is why the old "clamps out-of-bounds" assertion was replaced by "a teleport attempt is rejected".

**Authoritative simulation** — 7 assertions with the real client against the real server: the world owner published the district, the server spawned 22 enemies from that geometry, the client switched to server-driven enemies, the server stepped them, a fire intent resolved into real damage (`1 enemies took damage`), a client could not raise its own health (`hp: 99999` ignored, local 12), and standing in an enemy cost health on the server's account.

**Co-op server** — 20 assertions against a live server over real WebSockets: three clients welcomed, one shared seed handed out, distinct ids, 20 Hz snapshots, movement and health propagating between clients, out-of-bounds input clamped to `2400,0`, absurd health clamped to 1000, loot broadcast, a crate refusing to be looted twice, shots relaying, join and leave events, and the room capping at eight.

**Game client against the server** — the actual `nisk.html` script running headless in Node, connected to `server.js`: it joined the room, took the server's seed, found the remote player at exactly the coordinates the other client sent (`742,512`), read its name and health from the snapshot, and broadcast a loot event when it searched a container.

**Seeding** — 4 assertions: same seed reproduces the district, a different seed does not, the seeded district is populated, unseeded raids stay random (`0/5` pairs identical).

**Logic** — headless DOM/canvas stub, 53 assertions:

```
PASS boot -> menu :: menu
PASS preview world
PASS anomalies placed :: 6
PASS anomaly levels
PASS bestiary spawned :: 22
PASS low-pen round is stopped by heavy armour :: pen1=15.0 pen4=50.0
PASS same round penetrates light armour harder :: t1=63.8 t4=50.0
PASS head hits resolve higher than leg hits :: head=110.0 legs=41.0
PASS loot adds weight :: 0.9kg -> 24.9kg
PASS overweight slows you :: factor=0.76 limit=18.0
PASS search started :: crate
PASS crate search completes
PASS crate search yielded loot
PASS killing drops a corpse :: 1
PASS corpse search completes
PASS corpse yielded loot :: 2 items
PASS anomaly irradiates you :: rads=18.0
PASS xp levels you up :: 1 -> 6
PASS firing consumes magazine :: mag=12
PASS extraction completes :: frames=241 state=extracted
PASS bench is reachable at spawn :: 0px
PASS crafting blocked without materials
PASS craft consumes materials :: cloth 3 -> 1
PASS craft produces the item :: bandages=2
PASS barrel fitted
PASS barrel raises penetration :: 1 -> 2
PASS barrel tightens spread :: 0.055 -> 0.047
PASS a part cannot be fitted twice
PASS three artifacts fuse into one :: 3 -> 1
PASS fusion raises the tier :: T2
PASS bench panel opens
PASS location generates a valid district :: alley :: 19 buildings, 22 enemies
PASS location generates a valid district :: marsh :: 20 buildings, 26 enemies
PASS location generates a valid district :: slope :: 14 buildings, 32 enemies
PASS enemy count follows the location :: 32 on slope
PASS board offers three contracts :: 3
PASS accepting moves it to active
PASS kill contract tracks progress :: 3/3
PASS handing in pays the contract :: 0 -> 1200
PASS standing with the faction rises :: 0 -> 6
PASS contract leaves the active list
PASS item contract consumes the goods :: 2 -> 0
PASS unfinished contract pays nothing
PASS extraction completes :: frames=241 state=extracted
PASS death ends the raid :: dead
ALL CHECKS PASSED
```

**Audio** — the same DSP rendered to 16-bit WAV in `_audio/`, then measured:

```
name               secs    peak      rms   decay-60dB  silent?
shot_pistol         0.2   0.979   0.3011          0.2  no
shot_rifle         0.28   0.988   0.3808         0.28  no
shot_shotgun       0.42   0.993   0.4802         0.42  no
shot_suppressed    0.16   0.752   0.1957         0.16  no
reload             0.55   0.966   0.0736         0.41  no
flesh_hit          0.12   0.724   0.1647         0.12  no
footstep            0.1   0.426   0.0484        0.094  no
temple_bell         3.4   0.473   0.1054          3.4  no
rain_loop             3   0.297   0.0923            3  no
thunder             2.8   0.349   0.0493          2.8  no
geiger_click       0.03    0.58   0.0665        0.011  no
heartbeat          0.42   0.793   0.2199        0.343  no
ui_beep            0.16   0.496   0.1396         0.16  no
anomaly_hum         1.2    0.24   0.1218          1.2  no

14 sounds rendered, 0 silent
```

**Audio wiring** — a mock `AudioContext` confirms the graph works: context created, init idempotent, four sources started, rifle buffer cached at 12,348 samples, buffers reused rather than re-synthesised, and muting blocks playback.

**Render** — thirteen 1,280 × 720 PNGs through `@napi-rs/canvas` with Noto Sans Devanagari registered, written to `_render/` and read back as images.

Carried over from earlier builds: enemies reach an interior player through doorways, a bandit behind a wall deals no damage, and the flood-fill confirms spawn → extraction plus every container is reachable.

## Next milestones (in order)

1. **Audio + Nepali VO** — temple bells, monsoon rain under tin, traders speaking Nepali. The single biggest remaining lift on atmosphere.
2. **Smoother enemy steering** — paths are axis-aligned cell-to-cell, so chases look slightly stair-stepped; string-pulling plus turn animation would fix it.
3. **Server-authoritative movement** — positions are still client-reported; validating speed and collision server-side is the remaining half.
4. **Art kit** — replace the procedural props with the 120-piece modular kit from the design plan.
5. **Economy depth** — gear tiers, stash upgrades, trader stock that actually runs out.

See also: `../stayout-nepali-feasibility.md` and `../nepali-design-30-day-plan.md`.
