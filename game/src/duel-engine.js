// duel-engine.js — the real sealed-bid duel engine. Pure, deterministic, no DOM.
// Rules: 30 orders, size 1-5, ceiling 8-28, 24 capacity per bot per leg,
// hidden integer bid or pass, valid iff bid > cost (3/unit), bid <= ceiling,
// enough capacity. Lowest valid bid wins; equal bids -> Seat 1 priority.
// Winner spends capacity, earns bid - cost. No valid bid -> nobody.
// The same 30 orders are played twice with seats swapped, capacity reset to 24.
export const ORDERS_PER_LEG = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;

export function seedToInt(seed) {
  const s = String(seed);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Order generation: parcels are mostly small (size 1-5, weighted), and the
// ceiling tracks the size: ceiling = clamp(8..28, cost + headroom) with a
// weighted headroom. A rare headroom of 0 on a large order leaves no bid
// above cost, so a few orders still go to nobody; but ceiling <= cost is no
// longer the common case, and total size (~52) fits the 48 combined
// capacity, so most orders are actually contested and won.
const SIZE_WEIGHTS = [[0.58, 1], [0.23, 2], [0.10, 3], [0.05, 4], [0.04, 5]];
const HEADROOM_WEIGHTS = [[0, 0.04], [2, 0.07], [3, 0.09], [4, 0.11], [5, 0.13],
  [6, 0.13], [7, 0.11], [8, 0.10], [9, 0.08], [10, 0.06], [12, 0.05], [14, 0.03]];
function pickWeighted(rng, table, fallback) {
  let u = rng();
  for (const [value, weight] of table) { if (u < weight) return value; u -= weight; }
  return fallback;
}
export function ordersForSeed(seed) {
  const rng = mulberry32(seedToInt(seed));
  const orders = [];
  for (let i = 0; i < ORDERS_PER_LEG; i++) {
    // size table is [weight, size]; headroom table is [headroom, weight]
    let u = rng(), size = 5;
    for (const [weight, s] of SIZE_WEIGHTS) { if (u < weight) { size = s; break; } u -= weight; }
    const cost = COST_PER_UNIT * size;
    const headroom = pickWeighted(rng, HEADROOM_WEIGHTS, 14);
    const ceiling = Math.max(8, Math.min(28, cost + headroom));
    orders.push({ index: i, size, ceiling, cost });
  }
  return orders;
}
export function isValidBid(bid, order, capacityLeft) {
  return Number.isInteger(bid) && bid > order.cost && bid <= order.ceiling && capacityLeft >= order.size;
}
export function explainOrder(e) {
  const b = (x) => (x === null || x === undefined ? 'PASS' : String(x));
  if (e.winnerSeat === 0) return `No valid bid (Seat 1: ${b(e.bid1)}, Seat 2: ${b(e.bid2)}; need ${e.cost} < bid <= ${e.ceiling}) — order goes to nobody, +0.`;
  const winBid = e.winnerSeat === 1 ? e.bid1 : e.bid2;
  const loseBid = e.winnerSeat === 1 ? e.bid2 : e.bid1;
  const tie = e.bid1 === e.bid2 && e.valid1 && e.valid2;
  const cmp = tie ? `${e.bid1} = ${e.bid2}, Seat 1 priority breaks the tie`
    : (!e.valid1 || !e.valid2) ? `only Seat ${e.winnerSeat} bid validly (${b(loseBid)} is not > cost ${e.cost} and <= ceiling ${e.ceiling}, or pass/no capacity)`
    : `${winBid} < ${loseBid}, lowest valid bid wins`;
  return `Seat ${e.winnerSeat} wins: ${cmp}. Earns ${winBid} - ${e.cost} = +${e.profit}, spends ${e.size} capacity.`;
}
function playLeg(botSeat1, botSeat2, orders, seed, leg) {
  const bots = [botSeat1, botSeat2];
  const cap = [START_CAPACITY, START_CAPACITY];
  const score = [0, 0];
  const rngs = [mulberry32(seedToInt(`${seed}:leg${leg}:seat1:${botSeat1.id}`)),
                mulberry32(seedToInt(`${seed}:leg${leg}:seat2:${botSeat2.id}`))];
  const entries = [];
  for (const order of orders) {
    const bids = bots.map((bot, i) => {
      const visibleState = {
        orderIndex: order.index, size: order.size, ceiling: order.ceiling, cost: order.cost,
        capacityLeft: cap[i], ordersLeft: ORDERS_PER_LEG - order.index, seat: i + 1,
        myScore: score[i], oppScore: score[1 - i], rng: rngs[i],
      };
      const bid = bot.bid(visibleState);
      return bid === undefined ? null : bid;
    });
    const valid = bids.map((bid, i) => isValidBid(bid, order, cap[i]));
    let winnerSeat = 0;
    if (valid[0] && valid[1]) winnerSeat = bids[0] <= bids[1] ? 1 : 2; // tie -> Seat 1
    else if (valid[0]) winnerSeat = 1;
    else if (valid[1]) winnerSeat = 2;
    let profit = 0;
    if (winnerSeat > 0) {
      const w = winnerSeat - 1;
      profit = bids[w] - order.cost;
      cap[w] -= order.size;
      score[w] += profit;
    }
    const entry = {
      leg, index: order.index, size: order.size, ceiling: order.ceiling, cost: order.cost,
      bid1: bids[0], bid2: bids[1], valid1: valid[0], valid2: valid[1],
      winnerSeat, winnerBotId: winnerSeat ? bots[winnerSeat - 1].id : null,
      profit, capAfter: [...cap], scoreAfter: [...score],
    };
    entry.why = explainOrder(entry);
    entries.push(entry);
  }
  return { leg, seat1BotId: botSeat1.id, seat2BotId: botSeat2.id, entries, legScore: [...score], capLeft: [...cap] };
}
export function hashDuelLog(log) {
  const canonical = JSON.stringify([log.seed, log.botAId, log.botBId,
    log.legs.map((l) => l.entries.map((e) => [e.size, e.ceiling, e.bid1, e.bid2, e.winnerSeat, e.profit]))]);
  let h1 = 2166136261, h2 = 42424242;
  for (let i = 0; i < canonical.length; i++) {
    h1 = Math.imul(h1 ^ canonical.charCodeAt(i), 16777619);
    h2 = Math.imul(h2 ^ canonical.charCodeAt(i), 1597334677);
  }
  return ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')).toUpperCase();
}
export function runDuel(botA, botB, seed) {
  const orders = ordersForSeed(seed);
  const legs = [playLeg(botA, botB, orders, seed, 1), playLeg(botB, botA, orders, seed, 2)];
  const totalA = legs[0].legScore[0] + legs[1].legScore[1];
  const totalB = legs[0].legScore[1] + legs[1].legScore[0];
  const log = {
    format: 'botarena-duel-log/v1', seed: String(seed), botAId: botA.id, botBId: botB.id,
    orders, legs, totalA, totalB,
    result: totalA > totalB ? 'A' : totalB > totalA ? 'B' : 'draw',
    seatPriority: 'Seat 1 wins equal bids',
  };
  log.hash = hashDuelLog(log);
  log.shortHash = log.hash.slice(0, 8);
  return log;
}
export function assertDuelInvariants(log) {
  const errs = [];
  if (log.orders.length !== 30) errs.push('orders != 30');
  for (const leg of log.legs) {
    let cap = [24, 24], score = [0, 0];
    for (const e of leg.entries) {
      if (e.size < 1 || e.size > 5 || e.ceiling < 8 || e.ceiling > 28) errs.push(`order range leg${leg.leg}#${e.index}`);
      if (e.cost !== 3 * e.size) errs.push('cost');
      const v = [isValidBid(e.bid1, e, cap[0]), isValidBid(e.bid2, e, cap[1])];
      if (v[0] !== e.valid1 || v[1] !== e.valid2) errs.push(`valid flag leg${leg.leg}#${e.index}`);
      const expect = v[0] && v[1] ? (e.bid1 <= e.bid2 ? 1 : 2) : v[0] ? 1 : v[1] ? 2 : 0;
      if (expect !== e.winnerSeat) errs.push(`winner leg${leg.leg}#${e.index}`);
      if (e.winnerSeat) {
        const w = e.winnerSeat - 1, bid = w ? e.bid2 : e.bid1;
        if (e.profit !== bid - e.cost) errs.push('profit');
        cap[w] -= e.size; score[w] += e.profit;
      } else if (e.profit !== 0) errs.push('nobody profit');
      if (cap[0] < 0 || cap[1] < 0) errs.push('capacity negative');
      if (e.capAfter[0] !== cap[0] || e.capAfter[1] !== cap[1]) errs.push('capAfter');
      if (e.scoreAfter[0] !== score[0] || e.scoreAfter[1] !== score[1]) errs.push('scoreAfter');
    }
    if (leg.legScore[0] !== score[0] || leg.legScore[1] !== score[1]) errs.push('legScore');
  }
  if (log.totalA !== log.legs[0].legScore[0] + log.legs[1].legScore[1]) errs.push('totalA');
  if (log.totalB !== log.legs[0].legScore[1] + log.legs[1].legScore[0]) errs.push('totalB');
  if (log.hash !== hashDuelLog(log)) errs.push('hash');
  return errs;
}
