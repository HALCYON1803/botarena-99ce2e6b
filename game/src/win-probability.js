// win-probability.js — P(win) + EV pricing for the capacity advisor.
//
// The exact-DP advisor (capacity-advisor.js) prices capacity: floor bid and
// shadow price. It does not price the opponent. This module does: it plays
// every ordered pair of the 12 bots on 5 sample seeds
// (both legs of every duel = 660 duels, 79,200 seat-bids) and records every
// valid bid each bot actually made, keyed by order size and headroom
// (ceiling - cost) bucket. For a candidate bid against a named opponent:
//
//   P(win | bid, seat) = Laplace-smoothed share of that opponent's
//   recorded bids, on orders of the same size and headroom bucket, that
//   this bid would have beaten: (wins + 1) / (n + 2). The smoothing is
//   calibration, not decoration: a finite recorded sample can never
//   justify certainty, so P(win) is never 0 or 1 (pass/invalid always
//   loses; equal bids go to Seat 1).
//
//   EV(bid) = P(win) * (bid - cost - opp)
// where opp is the exact-DP opportunity cost of the capacity spent
// (shadow * size): winning earns bid - cost but burns capacity worth opp,
// losing or passing earns 0 and keeps the capacity. EV is in points, the
// same unit as score and oracle regret. The advisor's best bid is the
// integer bid in (cost, ceiling] with maximal EV; TAKE iff best EV > 0.
//
// EV regret of the bid actually made = max(0, best EV - EV(actual)),
// with EV(pass) = 0. Pure functions, deterministic, no DOM. The sample is
// built once and cached; it is the league itself, not a fitted model.
import { runDuel } from './duel-engine.js';
import { BOTS } from './bot-interface.js';

// Sample seeds for the bid distribution (the league screen itself runs
// 3 of these seeds as 216 duels; the advisor quotes the wider sample).
export const SAMPLE_SEEDS = [11, 42, 77, 101, 2026];
const headroomBucket = (headroom) => Math.floor(Math.max(0, headroom) / 6);

let cached = null;
export function bidSample() {
  if (cached) return cached;
  const byBot = new Map(BOTS.map((b) => [b.id, []]));
  let duels = 0;
  for (const a of BOTS) for (const b of BOTS) {
    if (a.id === b.id) continue;
    for (const seed of SAMPLE_SEEDS) {
      const log = runDuel(a, b, seed);
      duels++;
      for (const leg of log.legs) {
        const seatBot = [leg.seat1BotId, leg.seat2BotId];
        for (const e of leg.entries) {
          const bids = [e.bid1, e.bid2], valid = [e.valid1, e.valid2];
          for (let s = 0; s < 2; s++) {
            byBot.get(seatBot[s]).push({
              size: e.size, bucket: headroomBucket(e.ceiling - e.cost),
              bid: valid[s] ? bids[s] : null,
            });
          }
        }
      }
    }
  }
  cached = { byBot, duels, samples: [...byBot.values()].reduce((n, r) => n + r.length, 0) };
  return cached;
}

// Recorded opponent bids comparable to this order: same size and headroom
// bucket first; widen to same size, then all, only if a cell is too thin.
export function comparableBids(oppBotId, size, ceiling, cost) {
  const rows = bidSample().byBot.get(oppBotId) || [];
  const bucket = headroomBucket(ceiling - cost);
  const cell = rows.filter((r) => r.size === size && r.bucket === bucket);
  if (cell.length >= 40) return cell;
  const sameSize = rows.filter((r) => r.size === size);
  return sameSize.length >= 40 ? sameSize : rows;
}

export function pWin(bid, seat, oppBotId, size, ceiling, cost) {
  if (bid === null || bid <= cost || bid > ceiling) return 0;
  const rows = comparableBids(oppBotId, size, ceiling, cost);
  if (!rows.length) return 0;
  let wins = 0;
  for (const r of rows) {
    if (r.bid === null || bid < r.bid || (bid === r.bid && seat === 1)) wins++;
  }
  // Laplace smoothing: (wins + 1) / (n + 2) — never 0%, never 100%.
  return (wins + 1) / (rows.length + 2);
}

export function evOfBid(bid, seat, oppBotId, advice) {
  if (bid === null) return 0;
  return pWin(bid, seat, oppBotId, advice.size, advice.ceiling, advice.cost)
    * (bid - advice.cost - advice.opp);
}

// Full EV pricing of one advisor row against a named opponent: P(win) and
// EV at the bid actually made, the EV-best bid, and EV regret.
export function priceAdvice(advice, seat, oppBotId, actualBid) {
  const rows = comparableBids(oppBotId, advice.size, advice.ceiling, advice.cost);
  let bestBid = null, bestEv = 0;
  const curve = [];
  // No capacity for this order -> no bid exists to price: EV-best is pass,
  // never a bid the bot could not legally make.
  if (!advice.affordable) {
    return { seat, oppBotId, sampleSize: rows.length, curve, pWinActual: 0,
      evActual: 0, bestBid: null, bestEv: 0, evVerdict: 'PASS', evRegret: 0 };
  }
  for (let bid = advice.cost + 1; bid <= advice.ceiling; bid++) {
    const p = pWin(bid, seat, oppBotId, advice.size, advice.ceiling, advice.cost);
    const ev = p * (bid - advice.cost - advice.opp);
    curve.push({ bid, pWin: p, ev });
    if (ev > bestEv) { bestEv = ev; bestBid = bid; }
  }
  const pActual = actualBid === null ? 0
    : pWin(actualBid, seat, oppBotId, advice.size, advice.ceiling, advice.cost);
  const evActual = actualBid === null ? 0 : pActual * (actualBid - advice.cost - advice.opp);
  return {
    seat, oppBotId, sampleSize: rows.length, curve,
    pWinActual: pActual, evActual, bestBid, bestEv,
    evVerdict: bestEv > 0 ? 'TAKE' : 'PASS',
    evRegret: Math.max(0, bestEv - evActual),
  };
}
