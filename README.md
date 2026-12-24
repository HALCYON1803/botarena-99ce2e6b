# BOTARENA — lowest sealed bid wins the crate, capacity is currency: 9 bots, 216-duel league, reserve bot, exact-DP advisor, seed-sweep, hash replay

[![make.fun](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/HALCYON1803/botarena-99ce2e6b/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/HALCYON1803/botarena-99ce2e6b/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

**Sealed bids. Lowest valid bid wins the crate; capacity is currency.**
Nine bots duel on a warehouse floor; an exact-DP capacity advisor (shadow
price + floor bid + P(win) EV + oracle regret) prices every bid against
the capacity it spends. One unit everywhere: **score** (profit points).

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

Screens: **Arena** (two big bots facing the crate, sealed-bid posters,
vertical capacity tanks, verdict, advisor, score race; choose bot A/B/seed,
play/pause/step), **Replay** (reopen any duel from its seed, all 60 order
cells pictured, step with why each was won/lost), **League** (9 bots,
36 pairs × 2 seat orders × 3 seeds = **216 duels**, ranked by total score,
9×9 head-to-head matrix), **Compare** (Taktik v1 vs v2 against the same
4 opponents including Reserve, +232 score; a 24-seed sweep of v1/v2/Reserve
against Marge whose pictured margins sum to the headline diff; orders with
profit changed), **Developer** (bot interface + JSON export/import of a duel
log with hash verification).

## Capacity advisor (exact-DP oracle)

A spectator oracle — it sees the remaining orders of the leg, the bots
don't — prices the capacity each bid spends. With
`V(cap)` = best future profit from the remaining orders if every chosen
order were won at its ceiling (exact 0/1 knapsack DP, capacity ≤ 24),
spending `size` capacity on the current order costs
`V(cap) − V(cap−size)` future points. The **shadow price** is that cost per
unit, the **floor bid** is `cost + ceil(V(cap) − V(cap−size))` (at least
`cost+1`), and the verdict is **TAKE** iff floor ≤ ceiling. A floor above
the ceiling is never printed as a number: the advisor shows
**NO VALID FLOOR → PASS**. **P(win) EV** prices the opponent from 43,200
recorded league bids: `EV = P(win) × (bid − cost − shadow×size)`, printed
decomposed, so a high P(win) with negative EV reads as capacity worth more
than the margin. **Oracle regret** is a separate labelled number: winning
below the floor costs `floor − bid`; losing/passing a TAKE order misses
`ceiling − floor` of oracle margin. Compare totals regret per version
(Taktik v1 1925 → v2 1617 on the compare set; 384 of 1440 orders have
profit changed, +202 bid-only changes left profit unchanged).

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
markup by size), Endspurt (hoard, then storm the last 10), and **Reserve**
(holds its last 10 capacity for big fat orders — size ≥ 3 and headroom ≥ 8
— passes thin headroom, dumps the tank late) — all deterministic (seeded
`rng`, never `Math.random`). They are balanced against each other: in the
216-duel league every bot wins duels, the champion (Taktik v2, 31W-2D-15L,
4012 score) also has the highest average score (83.6), Reserve finishes
24W-0D-24L with 3030 score, and Taktik v2 outscores v1 against Sprint
(+20), Marge (+75), Geizhals (+98) and Reserve (+39) on the compare seeds.
In the 24-seed sweep against Marge: v1 2208, Reserve 1949, v2 2824 score.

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
league balance (216 duels, no winless bot, champion ranked by total score
with the highest average, matrix pairs sum to 6), compare consistency
(v2 ahead of v1 vs all 4 opponents, +232 score, 384 profit-changed orders,
seed-sweep margins sum to +616, oracle regret v2 < v1), the advisor DP
against brute force plus shadow/floor-display/regret invariants (printed
floor never above ceiling), P(win)/EV against brute-force enumeration, and
the export/import hash roundtrip.

## Layout

- `game/index.html`, `game/style.css` — the app shell
- `game/src/duel-engine.js` — the real sealed-bid engine + log hash
- `game/src/bot-interface.js` — bot contract + 9 reference bots
- `game/src/capacity-advisor.js` — exact-DP shadow price / floor bid / regret
- `game/src/win-probability.js` — P(win) + EV from 43,200 recorded bids
- `game/src/league-and-compare.js` — 216-duel league, compare, seed-sweep
- `game/src/duel-log-export-import.js` — JSON log export/import + hash verify
- `game/src/arena-ui.js`, `game/src/bot-portraits.js` — five screens, SVG bots
- `main.ts` — writes `game/`, `screenshots/`, `dossier.json` to `/output`
- `screenshots/` — 1-arena, 2-replay, 3-league, 4-compare (real captures)

MIT licensed. Original work; no third-party libraries.
