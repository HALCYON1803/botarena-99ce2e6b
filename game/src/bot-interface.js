// bot-interface.js — THE BOT INTERFACE (developer page shows this contract).
// A bot is a pure JavaScript function:  bid(visibleState) -> integer bid | null (pass)
// visibleState = { orderIndex, size, ceiling, cost, capacityLeft, ordersLeft,
//                  seat, myScore, oppScore, rng }
// A bid is valid only if cost < bid <= ceiling and capacityLeft >= size.
// To add a bot: copy one entry below, give it a unique id, name, tactic line,
// parameter chips and a deterministic bid function, then add it to BOTS.
const clampBid = (s, want) => {
  if (s.capacityLeft < s.size) return null;
  const bid = Math.min(s.ceiling, Math.max(s.cost + 1, Math.round(want)));
  return bid > s.cost && bid <= s.ceiling ? bid : null;
};
export const BOT_INTERFACE_DOC = [
  'function myBot(visibleState) {',
  '  // visibleState: {orderIndex, size, ceiling, cost,',
  '  //   capacityLeft, ordersLeft, seat, myScore, oppScore, rng}',
  '  if (visibleState.capacityLeft < visibleState.size) return null; // pass',
  '  return visibleState.cost + 2; // integer bid, must be <= ceiling',
  '}',
].join('\n');

export const BOTS = [
  { id: 'sprint', name: 'Sprint', color: '#22d3ee', tactic: 'Bids cost+2, wins volume, thin profit every order.', chips: ['bid = cost+2', 'volume'],
    bid: (s) => clampBid(s, s.cost + 2) },
  { id: 'marge', name: 'Marge', color: '#c084fc', tactic: 'Bids near the ceiling for fat margin, loses cheap races.', chips: ['bid = ceiling-1', 'margin'],
    bid: (s) => clampBid(s, s.ceiling - 1) },
  { id: 'taktik-v1', name: 'Taktik v1', color: '#4ade80', tactic: 'Fixed markup over cost, guards capacity for later orders.', chips: ['bid = cost+4', 'cap guard'],
    bid: (s) => (s.ordersLeft > 6 && s.capacityLeft <= 6 ? null : clampBid(s, s.cost + 4)) },
  { id: 'taktik-v2', name: 'Taktik v2', color: '#2dd4bf', tactic: 'Adaptive markup: cheap when capacity is plentiful, dear when scarce, endgame dump.', chips: ['adaptive markup', 'endgame dump'],
    bid: (s) => {
      if (s.capacityLeft < s.size) return null;
      const pressure = s.capacityLeft / Math.max(1, s.ordersLeft);
      let markup = pressure > 1.1 ? 2 : pressure > 0.7 ? 3 : pressure > 0.45 ? 5 : 7;
      if (s.ordersLeft <= 5) markup = 1; // spend leftover capacity before it expires
      if (s.myScore < s.oppScore - 12) markup = Math.max(1, markup - 2); // chase when behind
      return clampBid(s, s.cost + markup);
    } },
  { id: 'zufall-fix', name: 'Zufall-fix', color: '#f472b6', tactic: 'Seeded pseudo-random bid in the valid range, same seed same bids.', chips: ['seeded rng', 'uniform'],
    bid: (s) => {
      if (s.capacityLeft < s.size || s.ceiling <= s.cost) return null;
      if (s.rng() < 0.12) return null;
      return s.cost + 1 + Math.floor(s.rng() * (s.ceiling - s.cost));
    } },
  { id: 'geizhals', name: 'Geizhals', color: '#facc15', tactic: 'Only takes orders with thick headroom, bids cost+6 or passes.', chips: ['headroom >= 7', 'bid = cost+6'],
    bid: (s) => (s.ceiling - s.cost < 7 ? null : clampBid(s, s.cost + 6)) },
  { id: 'waage', name: 'Waage', color: '#60a5fa', tactic: 'Balances capacity across orders left, markup scales with size.', chips: ['cap/orders pace', 'bid = cost+size'],
    bid: (s) => {
      const pace = s.capacityLeft / Math.max(1, s.ordersLeft);
      if (pace < 0.55 && s.ordersLeft > 8) return null;
      return clampBid(s, s.cost + s.size + 1);
    } },
  { id: 'endspurt', name: 'Endspurt', color: '#fb923c', tactic: 'Hoards capacity early with dear bids, storms the last 10 orders at cost+1.', chips: ['hoard 20', 'storm last 10'],
    bid: (s) => (s.ordersLeft > 10 ? clampBid(s, s.ceiling) : clampBid(s, s.cost + 1)) },
];
export const botById = (id) => BOTS.find((b) => b.id === id) || BOTS[0];
