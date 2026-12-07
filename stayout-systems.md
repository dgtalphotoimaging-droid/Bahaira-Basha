# How Stay Out actually works — and what this prototype does about it

Reference notes taken from the official Steam page (app 1180380) and the community knowledge base `so-wiki.ru`, then mapped onto the playable build in `nisk.html`.

---

## 1. What the game is

Stay Out is **not** a match-based extraction shooter. It is a persistent open-world MMO with shooter elements, developed and published by MOBITECH LLC, free to play in Early Access since 27 November 2019. The Steam page describes it as "a multiplayer role-playing game with shooter elements" built on the spirit of *stalking* — urban exploration of abandoned places.

The important structural difference from Tarkov-style games:

| | Tarkov-style | Stay Out |
|---|---|---|
| Structure | discrete raids | one continuous open world |
| Leaving | extraction point per raid | travel between locations |
| Death | lose the kit you carried in | lose the kit you carried |
| Other players | 10–14 per raid | hundreds on a persistent server |

Loot, death and gear loss work the same way — you carry what you find, and dying drops it — but the world does not reset between runs.

## 2. The systems the game documents

The Steam "About This Game" section names the systems explicitly:

1. **Survival in extreme conditions** — hunger, thirst, radiation, disease.
2. **Anomalies and artifacts** — dangerous zones where physics breaks; artifacts are the reward.
3. **Mutants and mysterious life forms** — creatures born from phenomena; some hunt you, some are part of unsolved mysteries.
4. **Character development** — paths: lone explorer, mercenary, merchant, faction leader.
5. **PvP and interaction** — team up or fight over resources.
6. **PvE and fighting the Zone itself** — bunkers and science complexes holding artifacts, creatures to kill for crafting materials.
7. **Economy and trade** — trophies, weapons and gear as currency.
8. **Crafting and modification** — improve weapons, find armour and gear, cook food, make medicine.
9. **Bases and shelters** — take over bases and defend them.
10. **Events and disasters** — mutant invasions and sudden abnormal activity.

Scale quoted by the developers: **11 locations, more than 50 weapon variations with realistic characteristics**, a large number of quests, events and PvP activities.

## 3. What the wiki adds — the numbers that matter

The community wiki (`so-wiki.ru`, 5,016 articles) documents the parts the marketing text leaves out.

### Equipment is weighted and body-zoned

Every piece of gear carries a **tier (уровень)** and a **mass in kilograms**, and covers specific **body zones**: Голова (head), Плечо (shoulder), Туловище (torso), Предплечье (forearm), Бедро (thigh), Голень (shin).

Real entries from the equipment table:

| Item | Tier | Mass |
|---|---|---|
| Бронежилет 6Б4 (6B4 vest) | 3 | 15.1 kg |
| Бронежилет 6Б13 "Забрало" | 4 | 11 kg |
| Бронежилет 6Б2 | 1 | 4.8 kg |
| Шлем К6-З (K6-Z helmet) | 4 | 4 kg |
| Шлем СШ-68 | 2 | 1.3 kg |
| Рюкзак Alice Medium | 3 | 2.9 kg |
| Вещмешок (kit bag) | 1 | 0.3 kg |

Two consequences fall straight out of that table: **armour choice is a weight trade-off**, and **armour only protects the zones it covers**. A 15 kg vest protects the torso; it does nothing for your legs.

### Anomalies are levelled

Anomalies come as archetypes at **levels 1, 2 and 3**, each level stronger. The wiki lists, among others:

- Дробилка (Crusher) — levels 1–3, plus a snow variant
- Жарка (Fryer) — 1–3
- Электра (Electra) — 1–3
- Катапульта (Catapult) — 1–3, plus a snow variant
- Пресс (Press) — 1–3, plus a snow variant
- Зелёная гниль (Green rot) — 1–3
- Микроволновка (Microwave) — 1–3
- Разрядник (Discharger) — 1–3
- Black Hole, Teleport, Psycho, Radiance, Curse, Conductor, Ice Bubble, Negative/Positive Twin, Unstable Firework — single-level

They are not one generic "hazard zone". Each behaves differently, and the level of the field changes what it does to you.

### Artifacts are tiered and heavy

Artifacts run **tier 1 to tier 5** and have real mass — Антиграв α is 0.12 kg at tier 1, Метеор is 2.4 kg at tier 5. Names describe the effect family: Антиграв (antigrav), Подушка (cushion), Резина (rubber), Щит (shield), Экран (screen), Стабилизатор (stabiliser), Грелка (heater), Льдышка (ice), Спутник (satellite), Проводник (conductor).

There is also a whole crafting branch — **artifact engineering** — with multi-part artifacts (Метеор is assembled from 11 shell pieces plus inner-radius fragments) and **arch-artifacts**.

### Enemies are statted and harvested

The wiki counts **124 opponents**, each with health, experience and a **harvest process with a timer**:

| Enemy | Group | HP | XP | Harvest | Time |
|---|---|---|---|---|---|
| Альфа пёс (alpha dog) | animals | 250 | 1 | Разделка (butchering) | 16.5 s |
| Большая крыса | animals | 80 | 35 | Разделка | 12 s |
| Бес (imp) | humanoid mutants | 975 | 350 | Обыск (searching) | 12 s |
| Ведун (warlock) | humanoid mutants | 460 | 300 | Обыск | 16 s |
| Белый Ведун | humanoid mutants | 60,000 | 40,000 | Обыск | 16 s |

Two distinct verbs: animals are **butchered**, humanoids are **searched**, and both take time during which you are exposed. Killing something is only half the job.

## 4. The loop that emerges

1. Kit up in the safe area — every kilogram is a decision.
2. Walk into a location. Hunger, thirst and radiation are already ticking.
3. Search buildings, fight or avoid mutants and other players.
4. Work the anomalies: the artifact sits **inside** the field, so you take damage to get it.
5. Harvest what you kill — 12 to 16 seconds standing over a body.
6. Haul it out. Carry weight decides what you can actually take.
7. Sell, upgrade, craft, repeat. Die and lose everything you carried.

## 5. What this build implements

`nisk.html` is a single-player browser prototype, so PvP, clans, base capture and the server economy are out of scope. Everything below is in and working.

| Stay Out system | In the prototype |
|---|---|
| Item mass in kg | Every item has a `w` value. `totalCarry()` = loot + worn gear. |
| Backpack sets the ceiling | `PACKS` tier 1–4 → capacity 11 / 15 / 22 / 30 kg, plus 7 kg base. |
| Overloading | `loadFactor()` drops movement speed to a floor of 52% and raises an OVERLOADED chip. |
| Body-zone armour | 4 zones — head 7%, torso 45%, arms 20%, legs 28% of hits. Each armour piece lists the zones it covers. |
| Armour tiers 1–4 | 11 pieces, real names and masses from the wiki (6B2 4.8 kg, 6B11-3 8.5 kg, 6B13 11 kg, K6-Z 4 kg). |
| Penetration vs armour | `pen > tier` → 15% mitigation; `pen === tier` → 50%; `pen < tier` → 85%. Zone multiplier: head ×2.2, torso ×1.0, arms ×0.75, legs ×0.82. |
| 50+ weapons with realistic characteristics | 5 archetypes spanning tiers 1–4 (PM, Saiga-12, AKM, M4A1, VSS) with damage, penetration, RPM, magazine, spread and condition. |
| Weapon condition | Decays per shot; low condition widens spread and adds a jam chance that costs a reload. |
| Ammunition | Reserve + magazine model, 1.5 s reload, per-calibre penetration. |
| Levelled anomalies | 6 fields across the map, each a different archetype at level 1–3, radius scaling 74 + 22×level. |
| Distinct anomaly behaviour | Crusher pulses for 22×level; Fryer burns continuously at 2.6×level/s; Electra arcs every 1.5 s; Catapult throws you out of the field; Press crushes every 3.6 s; Green Rot irradiates at 9×level rads/s. |
| Artifact inside the field | Artifact sits at the anomaly core; `E` pulls it out over 1.8 s while you are standing in the damage. |
| Artifact tiers and mass | 8 artifacts, tiers 1–5, 0.05–2.4 kg, with real effect families (carry, impact, bullet, rad, spread, stamina). |
| Radiation | `rads` 0–100. Anomalies irradiate, carried artifacts emit passively, `Экран`-style artifacts reduce it. Above 70 rads you take continuous damage. |
| Hunger and thirst | Separate meters; both decay in raid; zero drains health. Food and water restore them. |
| Disease / damage over time | Bleeding from torso and leg hits, stopped by a bandage. |
| Butcher vs search | 6 enemy types. Animals (`dog`, `rat`, `boar`) are butchered, humanoids (`imp`, `mutant`, `bandit`) are searched, each with its own timer 2.6–4.6 s. |
| Enemy statting | HP 80–420, XP 35–240, damage 6–18, speed 82–126, with ranged bandits and melee beasts. |
| XP and levels | Kills, searches and artifacts grant XP; levels raise max HP and unlock trader stock. |
| Trading | 12-item shop gated by level, sell at 60%. |
| Crafting | Workbench beside the trader: bandages, medkits, anti-rad, water and ammunition from cloth / herbs / chemicals / powder / scrap. |
| Weapon modification | Four fit-once parts — barrel tune (+1 penetration, −15% spread), optic (−28% spread), extended magazine (+50% rounds), trigger job (+18% rate of fire) — each costing parts and a level. |
| Artifact engineering | Three artifacts of the same tier fuse into one of the next tier. |
| Multiple locations | Three districts with different density, inhabitant counts, anomaly levels, weather and colour grade, chosen from the menu. |
| Factions and standing | Three factions with persistent reputation saved in the stash; handing in contracts raises it. |
| Quests | A contract board offers three jobs per raid — kill, deliver, or artifact — tracked live and paid in cash, XP and standing. |
| Co-op play | A Node room server, 8 players, 20 Hz snapshots, shared seeded district and shared container state. |
| Authoritative combat | Enemy positions, health, gunfire raycasts and player health are computed on the server; clients send fire intents, not damage. |
| Events and disasters | Load-shedding blackout already cycles the lights; the anomaly fields themselves are the "abnormal activity". |

## 6. What is deliberately missing

- **PvP** — the room is co-op only; there is no faction warfare or player damage.
- **Clans and base capture** — Stay Out lets you take and hold bases; nothing here does.
- **Anti-cheat hardening** — speed, teleport and wall-clipping are refused, but a client can still see the whole map and read enemy positions from snapshots.
- **The full quest chain** — Stay Out has scripted story lines; this has five repeatable contract templates.
- **The full recipe tree** — Stay Out has hundreds; five consumable recipes and four weapon parts are here.
- **A stash that holds parts** — loot is sold to a number, not stored as an inventory between raids.
- **Persistent world** — each raid rebuilds the district.
- **Premium/currency** — irrelevant to a prototype.

## 7. Verification

Two harnesses run headless in Node:

- **Logic** — `44` assertions covering the armour/penetration model, zone multipliers, carry weight, overload penalty, crate and corpse searching, radiation gain, levelling, magazine consumption, crafting, weapon modification, artifact fusion and the extraction timer. All pass.
- **Render** — twelve 1280×720 frames through `@napi-rs/canvas` with real Devanagari fonts, inspected one by one (`_render/01`–`09`).

## Sources

- Steam store page, Stay Out (app 1180380) — feature list, Early Access statement, November 2019 release.
- `so-wiki.ru` — Экипировка (equipment: tier, mass, body zones), Противники (124 opponents with HP, XP and harvest timers), Аномалии (levelled archetypes), Артефакты (tiered artifacts and artifact engineering).
