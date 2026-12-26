// Engine tests: determinism, rule invariants over 240 seeds, nobody rate,
// league balance, compare consistency, export/import roundtrip.
// Run: node tests/engine.test.mjs
import assert from 'node:assert';
import { runDuel, assertDuelInvariants, ordersForSeed, forkBid, bestFork } from '../game/src/duel-engine.js';
import { BOTS, botById } from '../game/src/bot-interface.js';
import { runLeague, runKnockout, compareVersions, seedSweep } from '../game/src/league-and-compare.js';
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

// Staging duel shown in the screenshots: Orakel vs Taktik v2 (league
// #4), seed 911 (arena leg 1 order 17: bids tie 11-11, Seat 1 priority
// gives Orakel the crate, score 32-17; replay shows the same order;
// Orakel wins the duel 69-60 — the hero beats a top-4 bot, no extreme
// P(win), both advisor TAKE, EV positive both sides).
const staging = runDuel(botById('orakel'), botById('taktik-v2'), 911);
assert.equal(staging.shortHash, '143DA62F');
assert.equal(staging.totalA, 69);
assert.equal(staging.totalB, 60);
assert.deepEqual(staging.legs.map((l) => l.legScore), [[41, 28], [32, 28]],
  'leg scores are Seat1-Seat2 per leg; Orakel-Taktik v2 reads 41-28 + 28-32');
assert.deepEqual(staging.legs[0].entries[16].scoreAfter, [32, 17], 'arena staging score');
assert.deepEqual([staging.legs[0].entries[16].bid1, staging.legs[0].entries[16].bid2],
  [11, 11], 'arena staging bids tie, Seat 1 priority');
const roundtrip = importDuelLogJson(exportDuelLogJson(staging));
assert.equal(roundtrip.hash, staging.hash, 'export/import roundtrip hash');
assert.throws(() => importDuelLogJson(exportDuelLogJson(staging).replace('"totalA": 69', '"totalA": 70')));
// Fork-any-bid: best flip is leg 1 order 9, Taktik v2 (Seat 2) bidding
// 11 instead of 12 undercuts Orakel and flips the duel winner:
// total 69-60 -> 63-65, 1 winner flips, first at order 9.
const fork = bestFork(staging);
assert.deepEqual([fork.legIndex, fork.orderIndex, fork.seat, fork.oldBid, fork.newBid],
  [0, 8, 2, 12, 11], 'best fork identity pictured on shots 1-2');
assert.deepEqual([fork.totalA, fork.totalB, fork.swing, fork.winnersChanged, fork.firstFlipIndex],
  [63, 65, 5, 1, 8], 'fork totals/swing pictured on shots 1-2');
assert.ok(fork.flipsWinner, 'fork flips the duel winner');
// Fork invariants on random duels: re-refereed leg is internally
// consistent (capacity/score paths recompute) and totals add up.
for (let seed = 1; seed <= 60; seed++) {
  const log = runDuel(BOTS[seed % BOTS.length], BOTS[(seed * 5 + 2) % BOTS.length], seed);
  const f = forkBid(log, seed % 2, seed % 30, (seed % 2) + 1, seed % 3 === 0 ? null : 10);
  let cap = [24, 24], score = [0, 0];
  for (const e of f.entries) {
    if (e.winnerSeat) { cap[e.winnerSeat - 1] -= e.size; score[e.winnerSeat - 1] += e.profit; }
    assert.deepEqual(e.capAfter, cap, 'fork capAfter recomputes');
    assert.deepEqual(e.scoreAfter, score, 'fork scoreAfter recomputes');
    assert.ok(cap[0] >= 0 && cap[1] >= 0, 'fork capacity never negative');
  }
  assert.deepEqual(f.legScore, score, 'fork legScore');
}

// League balance: 12 bots, every bot wins some duels, ranked by league
// points (3/1/0 per the brief), average score breaks ties, champion is
// credible (Orakel) without running away with the league.
const league = runLeague();
assert.equal(BOTS.length, 12, 'twelve bots including Orakel/Spiegel/Blitz');
assert.equal(league.totalDuels, 792, 'league = 66 pairs x 2 seat orders x 6 seeds');
assert.equal(league.duelsPerBot, 132, '132 duels per bot');
for (const r of league.rows) assert.equal(r.w + r.d + r.l, r.duels, 'league W+D+L');
for (const r of league.rows) assert.equal(r.pts, 3 * r.w + r.d, 'league points = 3W + D');
for (const r of league.rows) assert.ok(Math.abs(r.avg - r.scoreSum / r.duels) < 1e-9, 'avg = total/duels');
assert.equal(league.rows.reduce((s, r) => s + r.w, 0), league.rows.reduce((s, r) => s + r.l, 0), 'league wins=losses');
for (const r of league.rows) assert.ok(r.w > 0, `${r.name} must not be winless`);
for (let i = 1; i < league.rows.length; i++) {
  assert.ok(league.rows[i - 1].pts >= league.rows[i].pts, 'ranked by league points');
}
const champ = league.rows[0];
assert.equal(champ.id, 'orakel', 'league champion is Orakel');
assert.deepEqual([champ.w, champ.d, champ.l, champ.pts, champ.scoreSum], [93, 7, 32, 286, 8957],
  'champion record pictured on shot 3');
assert.ok(champ.w <= 110, `champion wins ${champ.w}/132 must not run away`);
// Head-to-head matrix: 12x12 = 144 cells pictured, each pair sums to 12.
for (const a of BOTS) for (const b of BOTS) {
  if (a.id === b.id) continue;
  assert.ok(Math.abs((league.matrix[`${a.id}>${b.id}`] || 0) + (league.matrix[`${b.id}>${a.id}`] || 0) - 12) < 1e-9,
    `matrix pair ${a.id}/${b.id} sums to 12`);
}
// Top-8 knockout: real duels, seeds 13001+, champion pictured on shot 3.
// League champion Orakel also wins the knockout on these seeds.
const ko = runKnockout(league.rows);
assert.equal(ko.qf.length, 4); assert.equal(ko.sf.length, 2);
assert.deepEqual(ko.seeded.map((r) => r.seed), [1, 2, 3, 4, 5, 6, 7, 8], 'knockout seeds');
assert.equal(ko.champion.name, 'Orakel', 'knockout champion = league champion on shot 3');
assert.deepEqual([ko.final.scoreA, ko.final.scoreB, ko.final.seed], [70, 52, 13201], 'knockout final');
assert.deepEqual([ko.qf[0].scoreA, ko.qf[0].scoreB, ko.qf[0].seed], [70, 58, 13001], 'knockout QF1');
for (const t of [...ko.qf, ...ko.sf, ko.final]) {
  assert.ok(t.winner.id === t.a.id || t.winner.id === t.b.id, 'knockout winner is a tie bot');
}

// Compare: v2 beats v1 against every one of the same 3 opponents (spec).
const cmp = compareVersions('taktik-v1', 'taktik-v2', ['sprint', 'marge', 'geizhals']);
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
// Staging advisor numbers shown in screenshots 1-2 (seed 911), the same
// rows the price ruler draws: order 17 cost 6, ceiling 16, floors 9/8.
// Cap before 14 vs 16, both floors valid and both verdicts TAKE.
// Winner Orakel bid 11 at/above its floor (regret 0); Taktik v2 bid 11
// and lost the tie, missed margin regret 8. Tank after: 12 vs 16.
const adv1 = adviseEntry(staging, 0, staging.legs[0].entries[16]);
assert.deepEqual(adv1.map((r) => r.capBefore), [14, 16], 'advisor cap is before the order');
assert.deepEqual(staging.legs[0].entries[16].capAfter, [12, 16], 'tank after the order');
assert.equal(adv1[0].floorDisplay, 9); assert.equal(adv1[0].verdict, 'TAKE');
assert.ok(Math.abs(adv1[0].shadow - 1.5) < 1e-12); assert.equal(adv1[0].opp, 3);
assert.equal(adv1[0].regret, 0); assert.equal(adv1[0].regretKind, 'clean-win');
assert.equal(adv1[1].floorDisplay, 8); assert.equal(adv1[1].verdict, 'TAKE');
assert.ok(Math.abs(adv1[1].shadow - 1) < 1e-12); assert.equal(adv1[1].opp, 2);
assert.equal(adv1[1].regret, 8); assert.equal(adv1[1].regretKind, 'missed-margin');
assert.equal(duelRegret(staging, 'orakel').total, 45);
assert.equal(duelRegret(staging, 'taktik-v2').total, 166);
// Compare audit: headline count is profit-changed only, regret v2 < v1.
assert.ok(cmp.profitChangedOrders.every((o) => o.delta !== 0), 'profit-changed delta != 0');
assert.equal(cmp.profitChangedOrders.length + cmp.bidOnlyChanged, cmp.changedOrders.length);
assert.equal(cmp.diff, 193); assert.equal(cmp.xScore, 643); assert.equal(cmp.yScore, 836);
assert.deepEqual(cmp.perOpponent.map((r) => r.diff), [20, 75, 98]);
assert.equal(cmp.profitChangedOrders.length, 298);
assert.equal(cmp.bidOnlyChanged, 150);
assert.equal(cmp.xRegret, 1394); assert.equal(cmp.yRegret, 1195);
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
assert.equal(sample.duels, 660, 'sample = 12x11 ordered pairs x 5 sample seeds');
assert.equal(sample.samples, 79200, 'sample = 660 duels x 60 orders x 2 seats');
for (const opp of BOTS) for (const size of [1, 3, 5]) for (const ceiling of [10, 18, 28]) {
  const cost = 3 * size;
  if (ceiling <= cost) continue;
  for (const seat of [1, 2]) {
    let prev = 1;
    for (let bid = cost + 1; bid <= ceiling; bid++) {
      const p = pWin(bid, seat, opp.id, size, ceiling, cost);
      assert.ok(p > 0 && p < 1, 'P(win) Laplace-smoothed: never 0, never 1');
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
        assert.ok(Math.abs(c.pWin - (wins + 1) / (rows.length + 2)) < 1e-12, 'P(win) = Laplace enumeration');
        assert.ok(Math.abs(c.ev - c.pWin * (c.bid - r.cost - r.opp)) < 1e-12, 'EV formula');
      }
      const argmax = p.curve.reduce((m, c) => (c.ev > m.ev ? c : m), { bid: null, ev: 0 });
      assert.equal(p.bestBid, argmax.bid, 'best bid = EV argmax');
      assert.ok(Math.abs(p.bestEv - argmax.ev) < 1e-12, 'best EV = argmax EV');
      assert.ok(Math.abs(evOfBid(r.bid, r.seat, seatBot[1 - i], r) - p.evActual) < 1e-12, 'evOfBid agrees');
    });
  }
}
// Staging P(win)/EV numbers shown in screenshot 1 (seed 911, order 17):
// both bids are EV-positive TAKEs and each is its own EV-best bid;
// P(win) 72% vs 49% at the same bid 11 because Seat 1 wins ties.
const priced1 = adv1.map((r, i) => priceAdvice(r, r.seat, i === 0 ? 'taktik-v2' : 'orakel', r.bid));
assert.equal(Math.round(priced1[0].pWinActual * 100), 72);
assert.ok(Math.abs(priced1[0].evActual - (priced1[0].pWinActual * (11 - 6 - 3))) < 1e-12);
assert.equal(priced1[0].bestBid, 11);
assert.equal(Math.round(priced1[1].pWinActual * 100), 49);
assert.ok(Math.abs(priced1[1].evActual - (priced1[1].pWinActual * (11 - 6 - 2))) < 1e-12);
assert.equal(priced1[1].bestBid, 11);
assert.ok(priced1[0].evActual > 0 && priced1[1].evActual > 0, 'TAKE verdicts match positive EV both sides');
// Compare EV regret: v2 leaves far less EV on the table than v1.
assert.ok(cmp.yEvRegret < cmp.xEvRegret, 'v2 EV regret below v1');
assert.equal(Math.round(cmp.xEvRegret), 1248);
assert.equal(Math.round(cmp.yEvRegret), 759);
console.log(`ALL TESTS PASS · ${duels} duels invariant-checked · nobody ${(nobodyRate * 100).toFixed(1)}% · league 792 duels champion ${champ.name} ${champ.w}W ${champ.pts} pts avg ${champ.avg.toFixed(1)} · knockout champion ${ko.champion.name} · fork 69-60 -> ${fork.totalA}-${fork.totalB} · compare v2-v1 +${cmp.diff} score (${cmp.perOpponent.map((r) => `${r.oppName} +${r.diff}`).join(', ')}) · seed-sweep +${sweep.diff} over 24 seeds · profit-changed orders ${cmp.profitChangedOrders.length} (+${cmp.bidOnlyChanged} bid-only) · oracle regret v1 ${cmp.xRegret} -> v2 ${cmp.yRegret}`);
