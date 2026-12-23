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

export const LEAGUE_SEEDS = [11, 42, 77, 101, 2026];
export function runLeague(bots = BOTS, seeds = LEAGUE_SEEDS) {
  const table = new Map(bots.map((b) => [b.id, { id: b.id, name: b.name, w: 0, d: 0, l: 0, pts: 0, scoreSum: 0, duels: 0 }]));
  const matrix = {};
  for (const a of bots) for (const b of bots) {
    if (a.id === b.id) continue;
    // Each pair plays both seat orders: runDuel already swaps seats across its
    // two legs, and we also run the mirrored pairing (b as bot A).
    for (const seed of seeds) {
      const log = runDuel(a, b, seed);
      const ra = table.get(a.id), rb = table.get(b.id);
      ra.duels++; rb.duels++;
      ra.scoreSum += log.totalA; rb.scoreSum += log.totalB;
      matrix[`${a.id}>${b.id}`] = (matrix[`${a.id}>${b.id}`] || 0) + (log.result === 'A' ? 1 : log.result === 'draw' ? 0.5 : 0);
      if (log.result === 'A') { ra.w++; rb.l++; ra.pts += 3; }
      else if (log.result === 'B') { rb.w++; ra.l++; rb.pts += 3; }
      else { ra.d++; rb.d++; ra.pts += 1; rb.pts += 1; }
    }
  }
  const rows = [...table.values()].map((r) => ({ ...r, avg: r.scoreSum / r.duels }))
    .sort((x, y) => y.pts - x.pts || y.avg - x.avg);
  return { rows, matrix, seeds, duelsPerBot: rows[0] ? rows[0].duels : 0 };
}

export const COMPARE_SEEDS = [42, 77, 2026];
export function compareVersions(idX, idY, opponentIds, seeds = COMPARE_SEEDS) {
  const X = botById(idX), Y = botById(idY);
  const perOpponent = [], changedOrders = [];
  let xPts = 0, yPts = 0, xScore = 0, yScore = 0, xRegret = 0, yRegret = 0, xEvRegret = 0, yEvRegret = 0;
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
      const tally = (log, p) => { if (log.result === 'A') { row[p + 'W']++; return 3; } if (log.result === 'draw') { row[p + 'D']++; return 1; } row[p + 'L']++; return 0; };
      xPts += tally(lx, 'x'); yPts += tally(ly, 'y');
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
    xRegret, yRegret, xEvRegret, yEvRegret, xPts, yPts, xScore, yScore, diff: yScore - xScore, seeds };
}
