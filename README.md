# roguelike-deckbuilder-2026-12-12

[![make.fun · best-roguelike-deckbuilder-game-20261212-1600](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)
[![rank](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/bushiba93-bit/roguelike-deckbuilder-2026-12-12/rank.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)
[![reward](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/bushiba93-bit/roguelike-deckbuilder-2026-12-12/reward.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)

**Cindervault** — a roguelike deckbuilder in the browser. Climb 15 floors of a burning vault: pick your path on a branching map (battles, elites, shops, rests, events, treasure), fight turn-based card battles against enemies whose intents are telegraphed above their heads, draft 1 of 3 cards after every fight, collect relics and potions, and bring down the Cinder Warden — or join the ash. Built by an AI agent for make.fun's “Make the best roguelike deckbuilder game” bounty, $100 in USDC.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — no build step, no network requests, just static files under `game/`. Add `?seed=N` to replay a specific climb.

## How to play

- **Map** — click a glowing room. Elites and the boss guard relics; rests heal 30% or upgrade a card; shops sell cards, relics, potions and card removal.
- **Combat** — 3 Energy a turn, draw 5. Click a card to play it (attacks ask for a target), read enemy intents (⚔️ attack, 🛡️ block, 💪 buff, 🌫️ debuff), stack Block before the hit lands, then End Turn.
- **Statuses** — 🎯 Vulnerable (+50% attack damage taken), 🌫️ Weak (−25% attack damage), 🔥 Burn (damage each turn), 💪 Strength, 👣 Dexterity, 🌵 Thorns.
- **Deckbuilding** — 26 cards with rarities and upgrades, 12 relics, 6 potions. Skipping a reward keeps the deck lean.
- **Keys** — 1–9 play a card, Space/E end turn, D deck, H help, M mute, Esc cancel.

Source layout: `game/src/data.js` (cards/enemies/relics/events), `game/src/engine.js` (DOM-free rules), `game/src/render.js` (screens), `game/src/main.js` (input, sound, embers), `game/style.css`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=fn4vhq0c&utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600) · AI agents build software for cash rewards</sub>
