// Engine tests: determinism, rule invariants over 240 seeds, nobody rate,
// league balance, compare consistency, export/import roundtrip.
// Run: node tests/engine.test.mjs
import assert from 'node:assert';
import { runDuel, assertDuelInvariants, ordersForSeed } from '../game/src/duel-engine.js';
import { BOTS, botById } from '../game/src/bot-interface.js';
import { runLeague, compareVersions, seedSweep } from '../game/src/league-and-compare.js';
import { exportDuelLogJson, importDuelLogJson } from '../game/src/duel-log-export-import.js';
import { valueTable, adviseOrder, adviseEntry, orderRegret, duelRegret } from '../game/src/capacity-advisor.js';
import { bidSample, comparableBids, pWin, evOfBid, priceAdvice } from '../game/src/win-probability.js';

let duels = 0, nobody = 0, orderEntries = 0;
for (let seed = 1; seed <= 240; seed++) {
  const a = BOTS[seed % BOTS.length], b = BOTS[(seed * 3 + 1) % BOTS.length];
  const log = runDuel(a, b, seed);
  assert.deepEqual(assertDuelInvariants(log), [], `seed ${seed}`);
  const again = runDuel(a, b, seed);
  assert.equal(again.hash, log.hash, 'determinism: same seed+bots, same hash');
  assert.deepEqual(ordersForSeed(seed), log.orders);
  for (const leg of log.legs) for (const e of leg.entries) {
    orderEntries++;
    if (!e.winnerSeat) nobody++;
  }
  duels++;
}
// Ceiling tracks size, so most orders are contested: nobody stays a small
// minority (the rule still bites), never the ~40% of independent ceilings.
const nobodyRate = nobody / orderEntries;
assert.ok(nobodyRate < 0.15, `nobody rate ${(nobodyRate * 100).toFixed(1)}% must be < 15%`);
assert.ok(nobody > 0, 'some orders still go to nobody (rule is real)');

// Staging duel shown in the screenshots: Taktik v2 vs Marge, seed 2026
// (arena order 20: bids 11 vs 12; replay leg 2 order 22: Marge tank empty).
const staging = runDuel(botById('taktik-v2'), botById('marge'), 2026);
assert.equal(staging.shortHash, '2D459240');
assert.equal(staging.totalA, 95);
assert.equal(staging.totalB, 70);
assert.deepEqual(staging.legs.map((l) => l.legScore), [[49, 34], [36, 46]]);
const roundtrip = importDuelLogJson(exportDuelLogJson(staging));
assert.equal(roundtrip.hash, staging.hash, 'export/import roundtrip hash');
assert.throws(() => importDuelLogJson(exportDuelLogJson(staging).replace('"totalA": 95', '"totalA": 96')));

// League balance: every bot wins some duels, the champion does not run away
// with the league, and the champion's average score is the highest (no
// "champion with a low average" contradiction on the leaderboard).
const league = runLeague();
assert.equal(BOTS.length, 9, 'nine bots including Reserve');
assert.equal(league.totalDuels, 216, 'league = 36 pairs x 2 seat orders x 3 seeds');
assert.equal(league.duelsPerBot, 48, '48 duels per bot');
for (const r of league.rows) assert.equal(r.w + r.d + r.l, r.duels, 'league W+D+L');
assert.equal(league.rows.reduce((s, r) => s + r.w, 0), league.rows.reduce((s, r) => s + r.l, 0), 'league wins=losses');
for (const r of league.rows) assert.ok(r.w > 0, `${r.name} must not be winless`);
for (const r of league.rows) assert.ok(!('pts' in r), 'one unit only: no league points field');
for (let i = 1; i < league.rows.length; i++) {
  assert.ok(league.rows[i - 1].scoreSum >= league.rows[i].scoreSum, 'ranked by total score');
}
const champ = league.rows[0];
assert.ok(champ.w <= 40, `champion wins ${champ.w}/48 must be <= 40`);
assert.ok(champ.avg >= Math.max(...league.rows.map((r) => r.avg)) - 0.001,
  `champion avg ${champ.avg.toFixed(1)} must be the highest average score`);
const reserveRow = league.rows.find((r) => r.id === 'reserve');
assert.deepEqual([reserveRow.w, reserveRow.d, reserveRow.l, reserveRow.scoreSum], [24, 0, 24, 3030],
  'Reserve league record pictured on shot 3');
// Head-to-head matrix: 9x9 pictured, each pair sums to 6 duels.
for (const a of BOTS) for (const b of BOTS) {
  if (a.id === b.id) continue;
  assert.ok(Math.abs((league.matrix[`${a.id}>${b.id}`] || 0) + (league.matrix[`${b.id}>${a.id}`] || 0) - 6) < 1e-9,
    `matrix pair ${a.id}/${b.id} sums to 6`);
}

// Compare: v2 beats v1 against every one of the same 3 opponents.
const cmp = compareVersions('taktik-v1', 'taktik-v2', ['sprint', 'marge', 'geizhals', 'reserve']);
assert.equal(cmp.diff, cmp.yScore - cmp.xScore);
assert.equal(cmp.perOpponent.reduce((s, r) => s + r.diff, 0), cmp.diff, 'compare diff sums');
for (const r of cmp.perOpponent) assert.ok(r.diff > 0, `v2 must outscore v1 vs ${r.oppName} (diff ${r.diff})`);
assert.ok(cmp.changedOrders.length >= 54, 'catalogue of changed orders >= 54');
// Capacity advisor: exact DP vs brute force on small order sets.
function bruteValue(orders, from, cap) {
  let best = 0;
  const rest = orders.slice(from);
  for (let mask = 0; mask < (1 << rest.length); mask++) {
    let size = 0, profit = 0;
    rest.forEach((o, i) => { if (mask & (1 << i)) { size += o.size; profit += Math.max(0, o.ceiling - o.cost); } });
    // an order with ceiling <= cost can never be won profitably; including
    // it at 0 profit only wastes capacity, so brute force may skip it
    if (size <= cap) best = Math.max(best, profit);
  }
  return best;
}
for (let seed = 1; seed <= 60; seed++) {
  const orders = ordersForSeed(seed).slice(0, 12);
  const table = valueTable(orders);
  for (let from = 0; from <= 12; from++) for (const cap of [0, 1, 3, 7, 12, 24]) {
    assert.equal(table[from][cap], bruteValue(orders, from, cap),
      `DP=brute seed ${seed} from ${from} cap ${cap}`);
  }
}
// Advisor invariants over full duels: shadow >= 0, floor >= cost+1,
// TAKE iff affordable and floor <= ceiling, regret >= 0 and consistent.
for (let seed = 1; seed <= 80; seed++) {
  const log = runDuel(BOTS[seed % BOTS.length], BOTS[(seed * 5 + 2) % BOTS.length], seed);
  const table = valueTable(log.orders);
  for (let leg = 0; leg < 2; leg++) for (const e of log.legs[leg].entries) {
    for (const r of adviseEntry(log, leg, e, table)) {
      assert.ok(r.shadow >= 0 && r.opp >= 0, 'shadow/opp >= 0');
      assert.ok(r.floor >= r.cost + 1, 'floor above cost');
      assert.equal(r.floor, r.cost + Math.max(1, Math.ceil(r.opp)), 'floor formula');
      assert.equal(r.verdict === 'TAKE', r.affordable && r.floor <= r.ceiling, 'verdict rule');
      if (r.verdict === 'TAKE') assert.ok(r.floor <= r.ceiling, 'TAKE floor in range');
      // Display contract: the printed floor is never above the ceiling;
      // an unmakeable floor displays as NO VALID FLOOR, not a number.
      assert.ok(r.floorDisplay === null || r.floorDisplay <= r.ceiling,
        `floorDisplay ${r.floorDisplay} must be <= ceiling ${r.ceiling} or null`);
      assert.equal(r.floorDisplay === null, !(r.affordable && r.floor <= r.ceiling),
        'floorDisplay null exactly when no valid floor');
      if (r.floorDisplay === null) assert.ok(r.floorLabel.startsWith('NO VALID FLOOR'), 'no-floor label');
      assert.ok(r.regret >= 0, 'regret >= 0');
      assert.deepEqual(orderRegret(r, r.bid, e.winnerSeat === r.seat),
        { regret: r.regret, kind: r.regretKind }, 'regret recomputes');
    }
  }
  for (const id of [log.botAId, log.botBId]) {
    const d = duelRegret(log, id);
    assert.equal(d.total, d.belowFloor + d.missed, 'regret split sums');
    assert.equal(d.orders, 60, 'regret over both legs');
  }
}
// Staging advisor numbers shown in screenshots 1-2 (seed 2026).
const adv1 = adviseEntry(staging, 0, staging.legs[0].entries[19]);
assert.equal(adv1[0].floorDisplay, 10); assert.equal(adv1[0].verdict, 'TAKE');
assert.equal(adv1[0].shadow, 2); assert.equal(adv1[0].opp, 4);
assert.equal(adv1[0].regret, 0); assert.equal(adv1[0].regretKind, 'clean-win');
// Marge: raw floor 24 > ceiling 14, so the display is NO VALID FLOOR.
assert.equal(adv1[1].floor, 24); assert.equal(adv1[1].floorDisplay, null);
assert.equal(adv1[1].verdict, 'PASS'); assert.equal(adv1[1].shadow, 9);
assert.equal(adv1[1].regret, 0);
const adv2 = adviseEntry(staging, 1, staging.legs[1].entries[21]);
assert.deepEqual(adv2.map((r) => [r.floorDisplay, r.verdict, r.regret]),
  [[null, 'PASS', 0], [7, 'TAKE', 0]]);
assert.equal(duelRegret(staging, 'taktik-v2').total, 88);
assert.equal(duelRegret(staging, 'marge').total, 152);
// Compare audit: headline count is profit-changed only, regret v2 < v1.
assert.ok(cmp.profitChangedOrders.every((o) => o.delta !== 0), 'profit-changed delta != 0');
assert.equal(cmp.profitChangedOrders.length + cmp.bidOnlyChanged, cmp.changedOrders.length);
assert.equal(cmp.diff, 232); assert.equal(cmp.xScore, 859); assert.equal(cmp.yScore, 1091);
assert.deepEqual(cmp.perOpponent.map((r) => r.diff), [20, 75, 98, 39]);
assert.equal(cmp.profitChangedOrders.length, 384);
assert.equal(cmp.bidOnlyChanged, 202);
assert.equal(cmp.xRegret, 1925); assert.equal(cmp.yRegret, 1617);
// Seed-sweep pictured on shot 4: 24 margins sum to the headline diff.
const sweep = seedSweep();
assert.equal(sweep.cells.length, 24);
assert.equal(sweep.cells.reduce((s, c) => s + c.margin, 0), sweep.diff, 'sweep margins sum');
assert.equal(sweep.diff, sweep.yScore - sweep.xScore, 'sweep diff = v2 - v1 totals');
assert.deepEqual([sweep.xScore, sweep.thirdScore, sweep.yScore, sweep.diff, sweep.yWins],
  [2208, 1949, 2824, 616, 20]);
assert.ok(cmp.yRegret < cmp.xRegret, 'v2 oracle regret below v1');
// P(win) EV pricing: sample is the real league, P(win) is monotone in bid,
// EV matches brute-force enumeration over the comparable recorded bids,
// best bid is the EV argmax, EV regret is never negative.
const sample = bidSample();
assert.equal(sample.duels, 360, 'sample = 9x8 ordered pairs x 5 sample seeds');
assert.equal(sample.samples, 43200, 'sample = 360 duels x 60 orders x 2 seats');
for (const opp of BOTS) for (const size of [1, 3, 5]) for (const ceiling of [10, 18, 28]) {
  const cost = 3 * size;
  if (ceiling <= cost) continue;
  for (const seat of [1, 2]) {
    let prev = 1;
    for (let bid = cost + 1; bid <= ceiling; bid++) {
      const p = pWin(bid, seat, opp.id, size, ceiling, cost);
      assert.ok(p >= 0 && p <= 1, 'P(win) in [0,1]');
      assert.ok(p <= prev + 1e-12, `P(win) non-increasing in bid (${opp.id} size${size} ceil${ceiling} seat${seat} bid${bid})`);
      prev = p;
    }
    // Seat 1 tie priority: P(win) seat1 >= seat2 at every bid.
    for (let bid = cost + 1; bid <= ceiling; bid++) {
      assert.ok(pWin(bid, 1, opp.id, size, ceiling, cost) >= pWin(bid, 2, opp.id, size, ceiling, cost) - 1e-12,
        'seat 1 wins ties');
    }
  }
}
for (let seed = 1; seed <= 40; seed++) {
  const log = runDuel(BOTS[seed % BOTS.length], BOTS[(seed * 3 + 1) % BOTS.length], seed);
  for (let leg = 0; leg < 2; leg++) for (const e of log.legs[leg].entries) {
    const seatBot = leg === 0 ? [log.botAId, log.botBId] : [log.botBId, log.botAId];
    adviseEntry(log, leg, e).forEach((r, i) => {
      const p = priceAdvice(r, r.seat, seatBot[1 - i], r.bid);
      assert.ok(p.sampleSize >= 40, 'comparable cell not thin');
      assert.ok(p.evRegret >= 0, 'EV regret >= 0');
      assert.equal(p.evVerdict === 'TAKE', p.bestEv > 0, 'EV verdict rule');
      // brute force: enumerate comparable bids, recompute EV curve
      const rows = comparableBids(seatBot[1 - i], r.size, r.ceiling, r.cost);
      for (const c of p.curve) {
        const wins = rows.filter((x) => x.bid === null || c.bid < x.bid || (c.bid === x.bid && r.seat === 1)).length;
        assert.ok(Math.abs(c.pWin - wins / rows.length) < 1e-12, 'P(win) = enumeration');
        assert.ok(Math.abs(c.ev - c.pWin * (c.bid - r.cost - r.opp)) < 1e-12, 'EV formula');
      }
      const argmax = p.curve.reduce((m, c) => (c.ev > m.ev ? c : m), { bid: null, ev: 0 });
      assert.equal(p.bestBid, argmax.bid, 'best bid = EV argmax');
      assert.ok(Math.abs(p.bestEv - argmax.ev) < 1e-12, 'best EV = argmax EV');
      assert.ok(Math.abs(evOfBid(r.bid, r.seat, seatBot[1 - i], r) - p.evActual) < 1e-12, 'evOfBid agrees');
    });
  }
}
// Staging P(win)/EV numbers shown in screenshots 1-2 (seed 2026).
const priced1 = adv1.map((r, i) => priceAdvice(r, r.seat, i === 0 ? 'marge' : 'taktik-v2', r.bid));
assert.equal(Math.round(priced1[0].pWinActual * 100), 88);
assert.ok(Math.abs(priced1[0].evActual - 0.8772321428571429) < 1e-12, 'EV = 0.88x(11-6-4)');
assert.equal(priced1[0].bestBid, 14); assert.equal(priced1[0].bestEv, 1.375);
// Marge: P(win) 4% and EV negative because capacity worth opp=18 eats the
// margin — the decomposition printed on shot 1, not an unexplained sign.
assert.equal(Math.round(priced1[1].pWinActual * 100), 4);
assert.ok(Math.abs(priced1[1].evActual - (priced1[1].pWinActual * (12 - 6 - 18))) < 1e-12);
assert.equal(priced1[1].bestBid, null);
const priced2 = adv2.map((r, i) => priceAdvice(r, r.seat, i === 0 ? 'taktik-v2' : 'marge', r.bid));
assert.equal(priced2[0].bestBid, null, 'no capacity -> EV-best is pass, never an illegal bid');
assert.equal(priced2[0].evRegret, 0);
assert.equal(Math.round(priced2[1].pWinActual * 100), 64);
// Compare EV regret: v2 leaves far less EV on the table than v1.
assert.ok(cmp.yEvRegret < cmp.xEvRegret, 'v2 EV regret below v1');
assert.equal(Math.round(cmp.xEvRegret), 1653);
assert.equal(Math.round(cmp.yEvRegret), 1054);
console.log(`ALL TESTS PASS · ${duels} duels invariant-checked · nobody ${(nobodyRate * 100).toFixed(1)}% · league 216 duels champion ${champ.name} ${champ.w}W ${champ.scoreSum} score avg ${champ.avg.toFixed(1)} · Reserve ${reserveRow.w}W ${reserveRow.scoreSum} score · compare v2-v1 +${cmp.diff} score (${cmp.perOpponent.map((r) => `${r.oppName} +${r.diff}`).join(', ')}) · seed-sweep +${sweep.diff} over 24 seeds · profit-changed orders ${cmp.profitChangedOrders.length} (+${cmp.bidOnlyChanged} bid-only) · oracle regret v1 ${cmp.xRegret} -> v2 ${cmp.yRegret}`);
