// Engine tests: determinism, rule invariants over 240 seeds, nobody rate,
// league balance, compare consistency, export/import roundtrip.
// Run: node tests/engine.test.mjs
import assert from 'node:assert';
import { runDuel, assertDuelInvariants, ordersForSeed } from '../game/src/duel-engine.js';
import { BOTS, botById } from '../game/src/bot-interface.js';
import { runLeague, compareVersions } from '../game/src/league-and-compare.js';
import { exportDuelLogJson, importDuelLogJson } from '../game/src/duel-log-export-import.js';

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

// Staging duel shown in the screenshots: Taktik v2 vs Marge, seed 34.
const staging = runDuel(botById('taktik-v2'), botById('marge'), 34);
assert.equal(staging.shortHash, '07A8E896');
assert.equal(staging.totalA, 101);
assert.equal(staging.totalB, 95);
const roundtrip = importDuelLogJson(exportDuelLogJson(staging));
assert.equal(roundtrip.hash, staging.hash, 'export/import roundtrip hash');
assert.throws(() => importDuelLogJson(exportDuelLogJson(staging).replace('"totalA": 101', '"totalA": 102')));

// League balance: every bot wins some duels, the champion does not run away
// with the league, and the champion's average score is the highest (no
// "champion with a low average" contradiction on the leaderboard).
const league = runLeague();
for (const r of league.rows) assert.equal(r.w + r.d + r.l, r.duels, 'league W+D+L');
assert.equal(league.rows.reduce((s, r) => s + r.w, 0), league.rows.reduce((s, r) => s + r.l, 0), 'league wins=losses');
for (const r of league.rows) assert.ok(r.w > 0, `${r.name} must not be winless`);
const champ = league.rows[0];
assert.ok(champ.w <= 60, `champion wins ${champ.w}/70 must be <= 60`);
assert.ok(champ.avg >= Math.max(...league.rows.map((r) => r.avg)) - 0.001,
  `champion avg ${champ.avg.toFixed(1)} must be the highest average score`);

// Compare: v2 beats v1 against every one of the same 3 opponents.
const cmp = compareVersions('taktik-v1', 'taktik-v2', ['sprint', 'marge', 'geizhals']);
assert.equal(cmp.diff, cmp.yScore - cmp.xScore);
assert.equal(cmp.perOpponent.reduce((s, r) => s + r.diff, 0), cmp.diff, 'compare diff sums');
for (const r of cmp.perOpponent) assert.ok(r.diff > 0, `v2 must outscore v1 vs ${r.oppName} (diff ${r.diff})`);
assert.ok(cmp.changedOrders.length >= 54, 'catalogue of changed orders >= 54');
console.log(`ALL TESTS PASS · ${duels} duels invariant-checked · nobody ${(nobodyRate * 100).toFixed(1)}% · league champion ${champ.name} ${champ.w}W ${champ.pts}pts avg ${champ.avg.toFixed(1)} · compare v2-v1 +${cmp.diff} (${cmp.perOpponent.map((r) => `${r.oppName} +${r.diff}`).join(', ')}) · changed orders ${cmp.changedOrders.length}`);
