// league-and-compare.js — round-robin leaderboard + bot version comparison,
// both computed live from duel-engine runDuel on fixed seed sets.
import { runDuel } from './duel-engine.js';
import { BOTS, botById } from './bot-interface.js';
import { duelRegret, adviseEntry } from './capacity-advisor.js';
import { priceAdvice } from './win-probability.js';

// Total EV regret of one bot over a duel: sum over its 60 orders of
// max(0, best EV - EV(actual bid)), priced against the named opponent's
// recorded league bid distribution.
export function duelEvRegret(log, botId, oppId) {
  let total = 0;
  log.legs.forEach((leg, legIndex) => {
    const seat = leg.seat1BotId === botId ? 1 : 2;
    for (const entry of leg.entries) {
      const advice = adviseEntry(log, legIndex, entry)[seat - 1];
      total += priceAdvice(advice, seat, oppId, advice.bid).evRegret;
    }
  });
  return total;
}

// League: 9 bots, every unordered pair (36) x 2 seat orders x 3 seeds
// = 216 duels, 48 duels per bot. ONE unit everywhere: score (profit
// points). Ranking is by total score; W/D/L is shown as a record, never
// converted into a second points currency.
export const LEAGUE_SEEDS = [11, 42, 2026];
export function runLeague(bots = BOTS, seeds = LEAGUE_SEEDS) {
  const table = new Map(bots.map((b) => [b.id, { id: b.id, name: b.name, w: 0, d: 0, l: 0, scoreSum: 0, duels: 0 }]));
  const matrix = {};
  let totalDuels = 0;
  for (let i = 0; i < bots.length; i++) for (let j = i + 1; j < bots.length; j++) {
    for (const seed of seeds) for (const [a, b] of [[bots[i], bots[j]], [bots[j], bots[i]]]) {
      const log = runDuel(a, b, seed);
      totalDuels++;
      const ra = table.get(a.id), rb = table.get(b.id);
      ra.duels++; rb.duels++;
      ra.scoreSum += log.totalA; rb.scoreSum += log.totalB;
      matrix[`${a.id}>${b.id}`] = (matrix[`${a.id}>${b.id}`] || 0) + (log.result === 'A' ? 1 : log.result === 'draw' ? 0.5 : 0);
      matrix[`${b.id}>${a.id}`] = (matrix[`${b.id}>${a.id}`] || 0) + (log.result === 'B' ? 1 : log.result === 'draw' ? 0.5 : 0);
      if (log.result === 'A') { ra.w++; rb.l++; }
      else if (log.result === 'B') { rb.w++; ra.l++; }
      else { ra.d++; rb.d++; }
    }
  }
  const rows = [...table.values()].map((r) => ({ ...r, avg: r.scoreSum / r.duels }))
    .sort((x, y) => y.scoreSum - x.scoreSum || y.w - x.w);
  return { rows, matrix, seeds, totalDuels, duelsPerBot: rows[0] ? rows[0].duels : 0 };
}

// Seed-sweep: Taktik v1, Taktik v2 and Reserve each duel the same rival
// (Marge) on the same 24 seeds — identical order sets, three strategies.
// Per seed the pictured margin is v2 score - v1 score, so the 24 margins
// sum exactly to the headline total diff (one ledger, one unit: score),
// and Reserve's per-seed score is pictured under each margin.
export const SWEEP_SEEDS = Array.from({ length: 24 }, (_, i) => i + 1);
export function seedSweep(idX = 'taktik-v1', idY = 'taktik-v2', thirdId = 'reserve', oppId = 'marge', seeds = SWEEP_SEEDS) {
  const X = botById(idX), Y = botById(idY), third = botById(thirdId), opp = botById(oppId);
  const cells = seeds.map((seed) => {
    const lx = runDuel(X, opp, seed), ly = runDuel(Y, opp, seed), lt = runDuel(third, opp, seed);
    return { seed, xScore: lx.totalA, yScore: ly.totalA, thirdScore: lt.totalA,
      margin: ly.totalA - lx.totalA };
  });
  const sum = (k) => cells.reduce((s, c) => s + c[k], 0);
  return { X, Y, third, opp, cells, seeds, xScore: sum('xScore'), yScore: sum('yScore'),
    thirdScore: sum('thirdScore'), diff: sum('margin'),
    yWins: cells.filter((c) => c.margin > 0).length,
    xWins: cells.filter((c) => c.margin < 0).length,
    ties: cells.filter((c) => c.margin === 0).length };
}

export const COMPARE_SEEDS = [42, 77, 2026];
export function compareVersions(idX, idY, opponentIds, seeds = COMPARE_SEEDS) {
  const X = botById(idX), Y = botById(idY);
  const perOpponent = [], changedOrders = [];
  let xScore = 0, yScore = 0, xRegret = 0, yRegret = 0, xEvRegret = 0, yEvRegret = 0;
  for (const oppId of opponentIds) {
    const opp = botById(oppId);
    const row = { oppId, oppName: opp.name, xW: 0, xD: 0, xL: 0, yW: 0, yD: 0, yL: 0, xScore: 0, yScore: 0 };
    for (const seed of seeds) {
      const lx = runDuel(X, opp, seed), ly = runDuel(Y, opp, seed);
      row.xScore += lx.totalA; row.yScore += ly.totalA;
      xScore += lx.totalA; yScore += ly.totalA;
      // exact-DP oracle regret of the version bot itself, same duels
      xRegret += duelRegret(lx, X.id).total;
      yRegret += duelRegret(ly, Y.id).total;
      xEvRegret += duelEvRegret(lx, X.id, oppId);
      yEvRegret += duelEvRegret(ly, Y.id, oppId);
      const tally = (log, p) => { if (log.result === 'A') row[p + 'W']++; else if (log.result === 'draw') row[p + 'D']++; else row[p + 'L']++; };
      tally(lx, 'x'); tally(ly, 'y');
      for (let leg = 0; leg < 2; leg++) for (let i = 0; i < 30; i++) {
        const ex = lx.legs[leg].entries[i], ey = ly.legs[leg].entries[i];
        const myBidX = leg === 0 ? ex.bid1 : ex.bid2, myBidY = leg === 0 ? ey.bid1 : ey.bid2;
        const myProfitX = ex.winnerBotId === X.id ? ex.profit : 0;
        const myProfitY = ey.winnerBotId === Y.id ? ey.profit : 0;
        if (myBidX !== myBidY || myProfitX !== myProfitY) {
          changedOrders.push({ oppName: opp.name, seed, leg: leg + 1, index: i, size: ex.size, ceiling: ex.ceiling,
            bidX: myBidX, bidY: myBidY, profitX: myProfitX, profitY: myProfitY, delta: myProfitY - myProfitX });
        }
      }
    }
    row.diff = row.yScore - row.xScore;
    perOpponent.push(row);
  }
  changedOrders.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  // Audit: a bid can change without the version bot's profit changing.
  // The headline count is orders whose profit actually changed (delta != 0);
  // bid-only changes are reported separately, never folded into it.
  const profitChangedOrders = changedOrders.filter((o) => o.delta !== 0);
  return { X, Y, perOpponent, changedOrders, profitChangedOrders,
    bidOnlyChanged: changedOrders.length - profitChangedOrders.length,
    xRegret, yRegret, xEvRegret, yEvRegret, xScore, yScore, diff: yScore - xScore, seeds };
}
