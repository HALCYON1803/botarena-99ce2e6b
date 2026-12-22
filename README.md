# BOTARENA — a replayable duel arena for autonomous bots

[![make.fun](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/HALCYON1803/botarena-99ce2e6b/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/HALCYON1803/botarena-99ce2e6b/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

**Sealed bids. Lowest valid bid wins the delivery.**

Two bot strategies duel over 30 delivery orders (size 1–5, mostly small
parcels; ceiling 8–28 tracking the size, ceiling = clamp(8–28, cost +
weighted headroom), so most orders are contested and only a few go to
nobody).
Each bot has 24 capacity per leg and submits one hidden integer bid or passes.
A bid is valid only above cost (3/unit), at or below the ceiling, with enough
capacity. The lowest valid bid wins (equal bids: Seat 1 priority, shown in the
app), spends the capacity and earns bid − cost. No valid bid: nobody. The same
orders are played twice with seats swapped and capacity reset; the higher
total wins, equal totals draw. Same seed + same bots = same duel log, with the
seed and a short log hash shown on the Arena and Replay screens.

## Open the app

Serve `game/` with any static HTTP server (ES modules do not load from
`file://`), then open it in desktop Chrome. No network requests, no build step.

```
cd game && python3 -m http.server 8080   # then http://localhost:8080
```

Screens: **Arena** (choose bot A/B/seed, play/pause/step both bids, winner,
capacity, score), **Replay** (reopen any duel from its seed, step all 60
orders with why each was won/lost), **League** (round-robin of all 8 bots,
both seat orders, W/D/L, 3/1 points, average score), **Compare** (Taktik v1
vs v2 against the same 3 opponents on the same seeds, diff + changed orders),
**Developer** (bot interface + JSON export/import of a duel log with hash
verification).

## Bot interface

A bot is a pure JavaScript function in `game/src/bot-interface.js`:

```js
function myBot(visibleState) {
  // visibleState: {orderIndex, size, ceiling, cost,
  //   capacityLeft, ordersLeft, seat, myScore, oppScore, rng}
  if (visibleState.capacityLeft < visibleState.size) return null; // pass
  return visibleState.cost + 2; // integer bid, must be <= ceiling
}
```

Built-in bots: Sprint (cost+1 on small orders, capacity guard), Marge
(ceiling−2 margin), Taktik v1 (fixed cost+3, cap guard), Taktik v2 (markup
by size + endgame dump), Zufall-fix (seeded markup 1–6), Geizhals (the
piggy-safe miser, only headroom ≥ 6 at cost+4), Waage (capacity pace,
markup by size), Endspurt (hoard, then storm the last 10) — all
deterministic (seeded `rng`, never `Math.random`). They are balanced
against each other: on the league seeds every bot wins duels, the champion
(Taktik v2, 51W-2D-17L) also has the highest average score (85.7), and
Taktik v2 outscores v1 against Sprint (+20), Marge (+75) and Geizhals
(+98) on the compare seeds.

## Add a bot

Copy an entry in `BOTS` (`game/src/bot-interface.js`), give it a unique `id`,
name, tactic line, parameter chips and a deterministic `bid` function. Arena,
Replay, League and Compare pick it up automatically. A portrait can be added
in `game/src/bot-portraits.js`.

## Tests

```
node tests/engine.test.mjs
```

Checks determinism, rule invariants over 240 seeds, nobody rate < 15%,
league balance (no winless bot, champion ≤ 60 wins with the highest average
score), compare consistency (v2 ahead of v1 vs all 3 opponents) and the
export/import hash roundtrip.

## Layout

- `game/index.html`, `game/style.css` — the app shell
- `game/src/duel-engine.js` — the real sealed-bid engine + log hash
- `game/src/bot-interface.js` — bot contract + 8 reference bots
- `game/src/league-and-compare.js` — round-robin + version comparison
- `game/src/duel-log-export-import.js` — JSON log export/import + hash verify
- `game/src/arena-ui.js`, `game/src/bot-portraits.js` — five screens, SVG bots
- `main.ts` — writes `game/`, `screenshots/`, `dossier.json` to `/output`
- `screenshots/` — 1-arena, 2-replay, 3-league, 4-compare (real captures)

MIT licensed. Original work; no third-party libraries.
