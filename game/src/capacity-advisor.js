// capacity-advisor.js — exact-DP capacity advisor (spectator oracle).
//
// The oracle sees the remaining orders of the leg; the bots do not. For a
// bot deciding on the current order, let
//
//   V(cap, from) = max total profit obtainable from orders[from..] with
//                  `cap` capacity left, if every chosen order were won at
//                  its ceiling (profit = ceiling - cost, only when > 0).
//
// V is an exact 0/1 knapsack DP over the remaining orders (capacity <= 24,
// orders <= 30, so the table is tiny and exact — no approximation).
//
// Spending `size` capacity on the current order costs the future profit
//   opp = V(cap, next) - V(cap - size, next)          (>= 0)
// so the capacity shadow price is opp / size points per unit, and the
// lowest bid that still beats passing (the floor bid) is
//   floor = cost + max(1, ceil(opp))
// (max(1, .) because a valid bid must be strictly above cost).
// Verdict TAKE iff the bot can afford the order and floor <= ceiling.
//
// Regret of the bid actually made, against this oracle:
//   won with bid < floor  -> regret = floor - bid   ("won below floor")
//   lost / passed while ceiling >= floor (and affordable)
//                         -> regret = ceiling - floor
//                            (missed oracle margin: winning at the ceiling
//                             would have beaten passing by that much)
//   otherwise             -> regret = 0
// Pure functions, no DOM, deterministic.

export function valueTable(orders, maxCap = 24) {
  // table[from][cap] = V(cap, from); from ranges 0..orders.length.
  const n = orders.length;
  const table = Array.from({ length: n + 1 }, () => new Array(maxCap + 1).fill(0));
  for (let from = n - 1; from >= 0; from--) {
    const o = orders[from];
    const profit = o.ceiling - o.cost;
    for (let cap = 0; cap <= maxCap; cap++) {
      let best = table[from + 1][cap]; // skip this order
      if (profit > 0 && cap >= o.size) {
        best = Math.max(best, profit + table[from + 1][cap - o.size]);
      }
      table[from][cap] = best;
    }
  }
  return table;
}

export function adviseOrder(orders, index, capBefore, table = valueTable(orders)) {
  const o = orders[index];
  const affordable = capBefore >= o.size;
  const futureKeep = table[index + 1][Math.max(0, Math.min(capBefore, table[0].length - 1))];
  const futureSpend = affordable ? table[index + 1][capBefore - o.size] : futureKeep;
  const opp = affordable ? futureKeep - futureSpend : 0;
  const shadow = affordable ? opp / o.size : 0;
  const floor = o.cost + Math.max(1, Math.ceil(opp));
  const verdict = affordable && floor <= o.ceiling ? 'TAKE' : 'PASS';
  // Display contract: a floor above the ceiling is not a bid anyone can
  // make, so the UI must never print it as a number next to that ceiling.
  // floorDisplay is the floor only when it is a valid bid (<= ceiling);
  // otherwise null and the label says NO VALID FLOOR -> PASS. The raw
  // floor stays internal for regret arithmetic.
  const floorDisplay = affordable && floor <= o.ceiling ? floor : null;
  return {
    index, size: o.size, ceiling: o.ceiling, cost: o.cost, capBefore,
    affordable, futureKeep, futureSpend, opp, shadow, floor, floorDisplay,
    floorLabel: floorDisplay === null ? 'NO VALID FLOOR → PASS' : `floor ${floorDisplay} ≤ ceiling ${o.ceiling}`,
    verdict,
    // oracle surplus of winning at the ceiling instead of passing
    surplus: o.ceiling - floor,
  };
}

// Regret of one seat's actual outcome on one order.
// outcome: { bid, won } — bid null means pass (or invalid/no capacity).
export function orderRegret(advice, bid, won) {
  if (won) {
    return bid !== null && bid < advice.floor
      ? { regret: advice.floor - bid, kind: 'won-below-floor' }
      : { regret: 0, kind: 'clean-win' };
  }
  if (advice.verdict === 'TAKE') {
    return { regret: advice.ceiling - advice.floor, kind: 'missed-margin' };
  }
  return { regret: 0, kind: 'clean-pass' };
}

// Advisor rows for both seats on one logged entry. Capacity before the
// order is recovered from the entry itself (winner spent `size`).
export function adviseEntry(log, legIndex, entry, table = valueTable(log.orders)) {
  const capBefore = [0, 1].map((s) => entry.capAfter[s] + (entry.winnerSeat === s + 1 ? entry.size : 0));
  return [0, 1].map((s) => {
    const advice = adviseOrder(log.orders, entry.index, capBefore[s], table);
    const bid = s === 0 ? entry.bid1 : entry.bid2;
    const { regret, kind } = orderRegret(advice, bid, entry.winnerSeat === s + 1);
    return { ...advice, seat: s + 1, bid, regret, regretKind: kind };
  });
}

// Total oracle regret of one bot over a whole duel (both legs), plus the
// split by kind. Seat of the bot flips between legs.
export function duelRegret(log, botId) {
  const table = valueTable(log.orders);
  let total = 0, belowFloor = 0, missed = 0, orders = 0;
  log.legs.forEach((leg, legIndex) => {
    const seat = leg.seat1BotId === botId ? 1 : leg.seat2BotId === botId ? 2 : 0;
    if (!seat) return;
    for (const entry of leg.entries) {
      const row = adviseEntry(log, legIndex, entry, table)[seat - 1];
      total += row.regret;
      if (row.regretKind === 'won-below-floor') belowFloor += row.regret;
      if (row.regretKind === 'missed-margin') missed += row.regret;
      orders++;
    }
  });
  return { botId, total, belowFloor, missed, orders };
}
