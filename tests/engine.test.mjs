// Engine tests: determinism, rule invariants over 240 seeds, league sums,
// compare consistency, export/import roundtrip. Run: node tests/engine.test.mjs
import assert from 'node:assert';
import { runDuel, assertDuelInvariants, ordersForSeed } from '../game/src/duel-engine.js';
import { BOTS, botById } from '../game/src/bot-interface.js';
import { runLeague, compareVersions } from '../game/src/league-and-compare.js';
import { exportDuelLogJson, importDuelLogJson } from '../game/src/duel-log-export-import.js';

let duels = 0;
for (let seed = 1; seed <= 240; seed++) {
  const a = BOTS[seed % BOTS.length], b = BOTS[(seed * 3 + 1) % BOTS.length];
  const log = runDuel(a, b, seed);
  assert.deepEqual(assertDuelInvariants(log), [], `seed ${seed}`);
  const again = runDuel(a, b, seed);
  assert.equal(again.hash, log.hash, 'determinism: same seed+bots, same hash');
  assert.deepEqual(ordersForSeed(seed), log.orders);
  duels++;
}
const staging = runDuel(botById('taktik-v1'), botById('taktik-v2'), 53);
assert.equal(staging.shortHash, 'E83B2430');
assert.equal(staging.totalA + staging.totalB, 64 + 71);
const roundtrip = importDuelLogJson(exportDuelLogJson(staging));
assert.equal(roundtrip.hash, staging.hash, 'export/import roundtrip hash');
assert.throws(() => importDuelLogJson(exportDuelLogJson(staging).replace('"totalA": 64', '"totalA": 65')));
const league = runLeague();
for (const r of league.rows) assert.equal(r.w + r.d + r.l, r.duels, 'league W+D+L');
assert.equal(league.rows.reduce((s, r) => s + r.w, 0), league.rows.reduce((s, r) => s + r.l, 0), 'league wins=losses');
const cmp = compareVersions('taktik-v1', 'taktik-v2', ['sprint', 'marge', 'geizhals']);
assert.equal(cmp.diff, cmp.yScore - cmp.xScore);
assert.equal(cmp.perOpponent.reduce((s, r) => s + r.diff, 0), cmp.diff, 'compare diff sums');
assert.ok(cmp.changedOrders.length >= 54, 'catalogue of changed orders >= 54');
console.log(`ALL TESTS PASS · ${duels} duels invariant-checked · league champion ${league.rows[0].name} ${league.rows[0].pts}pts · compare v2-v1 ${cmp.diff >= 0 ? '+' : ''}${cmp.diff} · changed orders ${cmp.changedOrders.length}`);
