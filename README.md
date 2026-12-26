# BOTARENA — lowest sealed bid wins the crate, capacity is currency: 12 bots, 792-duel league + knockout, fork-any-bid replay, Orakel exact-DP, Spiegel opponent model, seed+hash

[![make.fun](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/HALCYON1803/botarena-99ce2e6b/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/HALCYON1803/botarena-99ce2e6b/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

**Sealed bids. Lowest valid bid wins the crate; capacity is currency.**
Twelve bots duel on a bright warehouse floor; an exact-DP capacity advisor
(shadow price + floor bid + P(win) EV + oracle regret) prices every bid
against the capacity it spends, and **fork-any-bid** re-referees a whole
leg after changing one recorded bid. One unit everywhere: **score**
(profit points); league ranking uses league points (3/1/0).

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

Screens: **Arena** (two big unboxed bots facing a three-face crate,
sealed-bid posters, vertical capacity tanks, a full-width price ruler —
red invalid zone at/below cost, green valid zone to the ceiling, both
bids stacked on their tick, exact-DP floor flags and shadow-price
segments drawn on the scale — flip-point banner, advisor, score race +
60-order strip; choose bot A/B/seed, play/pause/step),
**Replay** (reopen any duel from its seed, seed+hash poster, all 60 order
cells pictured, step with why each was won/lost, fork any bid and
re-referee the leg), **League** (12 bots, 66 pairs × 2 seat orders ×
6 seeds = **792 duels / 47,520 orders**, W/D/L + league points 3/1/0 +
total + average, 12×12 = 144-cell head-to-head matrix, top-8 knockout
bracket), **Compare** (Taktik v1 vs v2 against the same 3 opponents on
the same seeds, +193 score; a 24-seed sweep of v1/v2/Reserve against
Marge whose pictured margins sum to the headline diff; orders with profit
changed), **Developer** (bot interface + JSON export/import of a duel log
with hash verification).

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
**NO VALID FLOOR → PASS**. **P(win) EV** prices the opponent from 79,200
recorded league bids, Laplace-smoothed `P(win) = (wins+1)/(n+2)` so a
finite sample never claims 0% or 100%: `EV = P(win) × (bid − cost −
shadow×size)`, printed
decomposed, so a high P(win) with negative EV reads as capacity worth more
than the margin. **Oracle regret** is a separate labelled number: winning
below the floor costs `floor − bid`; losing/passing a TAKE order misses
`ceiling − floor` of oracle margin. Compare totals regret per version
(Taktik v1 1394 → v2 1195 on the compare set; 298 orders have profit
changed, +150 bid-only changes left profit unchanged).

## Fork-any-bid + flip point

`forkBid(log, leg, order, seat, newBid)` changes one recorded bid (or
pass), keeps every other recorded bid, and re-referees the whole leg from
order 1: validity is recomputed against the new capacity path, so later
winners flip when capacity is spent or saved earlier. It reports the new
duel total, the profit swing, how many winners changed and the first
flipped order. `bestFork(log)` tries every order/seat/bid and headlines
the largest swing. Staging duel (Orakel vs Taktik v2, league #4, seed
911, hash 143DA62F): leg 1 order 17 ties 11–11 on the price ruler and
Seat 1 priority gives Orakel the crate (score 32–17), both advisor
cells at TAKE (floors 9/8 ≤ ceiling 16, EV positive both sides, P(win)
72%/49% at the same bid because Seat 1 wins ties); Orakel wins the
duel 69–60 and the flip point (leg 1 order 9, Taktik v2 bidding 11
instead of 12) would make it 63–65 with 1 winner flipped.

## Bot interface

A bot is a pure JavaScript function in `game/src/bot-interface.js`:

```js
function myBot(visibleState) {
  // visibleState: {orderIndex, size, ceiling, cost,
  //   capacityLeft, ordersLeft, seat, myScore, oppScore, rng,
  //   oppBids, myBids}  // revealed bids this leg; future never visible
  if (visibleState.capacityLeft < visibleState.size) return null; // pass
  return visibleState.cost + 2; // integer bid, must be <= ceiling
}
```

Built-in bots: Sprint (cost+1 on small orders, capacity guard), Marge
(ceiling−2 margin), Taktik v1 (fixed cost+3, cap guard), Taktik v2 (markup
by size + endgame dump), Zufall-fix (seeded markup 1–6), Geizhals (the
piggy-safe miser, only headroom ≥ 6 at cost+4), Waage (capacity pace,
markup by size), Endspurt (hoard, then storm the last 10), **Reserve**
(holds its last 10 capacity for big fat orders, dumps late), **Orakel**
(playable exact-DP: prices capacity with the advisor knapsack over a
forecast deck of remaining orders, ×1.2 shadow premium, passes when no
floor is valid), **Spiegel** (opponent modelling: learns the opponent's
revealed markup median this leg, bids one under the prediction) and
**Blitz** (endgame sniper: hoards capacity, dumps the tank on the last
6 orders at ceiling−3) — all deterministic (seeded `rng`, never
`Math.random`). Balanced against each other: in the 792-duel league every
bot wins duels, champion Orakel finishes 93W-7D-32L = 286 league points
(3×93+7), total 8957, avg 67.9; Orakel also wins the top-8 knockout
(final 70–52 vs Taktik v1, seed 13201; every knockout seed is shown in
the bracket, single-elimination variance included); Taktik v2 outscores v1 against Sprint
(+20), Marge (+75) and Geizhals (+98) on the compare seeds. In the
24-seed sweep against Marge: v1 2208, Reserve 1949, v2 2824 score.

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
fork-any-bid invariants + staging flip (69–60 → 63–65), league balance
(792 duels, no winless bot, pts = 3W+D, champion Orakel 286 pts, matrix
pairs sum to 12, knockout champion/final), compare consistency
(v2 ahead of v1 vs all 3 opponents, +193 score, 298 profit-changed orders,
seed-sweep margins sum to +616, oracle regret v2 < v1), the advisor DP
against brute force plus shadow/floor-display/regret invariants (printed
floor never above ceiling), P(win)/EV against brute-force enumeration, and
the export/import hash roundtrip.

## Layout

- `game/index.html`, `game/style.css` — the app shell
- `game/src/duel-engine.js` — sealed-bid engine + log hash + fork-any-bid
- `game/src/bot-interface.js` — bot contract + 12 reference bots
- `game/src/capacity-advisor.js` — exact-DP shadow price / floor bid / regret
- `game/src/win-probability.js` — P(win) + EV from 79,200 recorded bids
- `game/src/league-and-compare.js` — 792-duel league, knockout, compare, sweep
- `game/src/duel-log-export-import.js` — JSON log export/import + hash verify
- `game/src/arena-ui.js`, `game/src/bot-portraits.js` — five screens, SVG bots
- `main.ts` — writes `game/`, `screenshots/`, `dossier.json` to `/output`
- `screenshots/` — 1-arena, 2-replay, 3-league, 4-compare (real captures)

MIT licensed. Original work; no third-party libraries.
