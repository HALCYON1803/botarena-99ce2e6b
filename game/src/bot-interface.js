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

// The 9 reference bots, balanced against each other on the league seeds:
// no bot is winless, the champion wins about half its duels (not nearly
// all), and the champion also has the highest average score. Sprint is the
// volume sprinter (cost+1 on small orders only, capacity guard), Geizhals
// the miser who only opens the safe for thick headroom.
export const BOTS = [
  { id: 'sprint', name: 'Sprint', color: '#22d3ee', tactic: 'Bids cost+1 on small orders only, guards capacity, wins volume thin.', chips: ['bid = cost+1', 'size <= 2', 'cap guard'],
    bid: (s) => {
      if (s.size > 2 && s.ordersLeft > 5) return null; // big parcels are not its race
      if (s.ordersLeft > 8 && s.capacityLeft <= 5) return null; // keep fuel for small orders
      return clampBid(s, s.cost + 1);
    } },
  { id: 'marge', name: 'Marge', color: '#c084fc', tactic: 'Bids ceiling-2 for fat margin, loses cheap races, wins the rich ones.', chips: ['bid = ceiling-2', 'margin'],
    bid: (s) => clampBid(s, s.ceiling - 2) },
  { id: 'taktik-v1', name: 'Taktik v1', color: '#4ade80', tactic: 'Fixed markup cost+3, guards the last capacity too long.', chips: ['bid = cost+3', 'cap guard'],
    bid: (s) => (s.ordersLeft > 6 && s.capacityLeft <= 4 ? null : clampBid(s, s.cost + 3)) },
  { id: 'taktik-v2', name: 'Taktik v2', color: '#2dd4bf', tactic: 'Markup by size: dear on small parcels, cheap on big, endgame dump, chase when behind.', chips: ['markup by size', 'endgame dump'],
    bid: (s) => {
      if (s.capacityLeft < s.size) return null;
      const headroom = s.ceiling - s.cost;
      if (headroom < 2) return null;
      let markup = [0, 5, 5, 4, 2, 2][s.size] + (headroom >= 11 ? 1 : 0);
      if (s.size >= 4 && s.ordersLeft > 10 && headroom < 8) return null; // save capacity for small fat orders
      if (s.ordersLeft <= 5) markup = Math.min(markup, 2); // spend leftover capacity before it expires
      if (s.myScore < s.oppScore - 12) markup = Math.max(1, markup - 2); // chase when behind
      return clampBid(s, s.cost + markup);
    } },
  { id: 'zufall-fix', name: 'Zufall-fix', color: '#f472b6', tactic: 'Seeded pseudo-random markup cost+1..6, same seed same bids.', chips: ['seeded rng', 'markup 1-6'],
    bid: (s) => {
      if (s.capacityLeft < s.size || s.ceiling <= s.cost) return null;
      if (s.rng() < 0.06) return null;
      return s.cost + 1 + Math.floor(s.rng() * Math.min(6, s.ceiling - s.cost));
    } },
  { id: 'geizhals', name: 'Geizhals', color: '#facc15', tactic: 'The miser: only opens the safe when headroom >= 6, bids cost+4.', chips: ['headroom >= 6', 'bid = cost+4'],
    bid: (s) => (s.ceiling - s.cost < 6 ? null : clampBid(s, s.cost + 4)) },
  { id: 'waage', name: 'Waage', color: '#60a5fa', tactic: 'Balances capacity pace across orders left, markup grows with size.', chips: ['cap/orders pace', 'markup by size'],
    bid: (s) => {
      const pace = s.capacityLeft / Math.max(1, s.ordersLeft);
      if (pace < 0.45 && s.ordersLeft > 8 && s.size >= 3) return null;
      return clampBid(s, s.cost + [0, 1, 3, 4, 5, 6][s.size]);
    } },
  { id: 'endspurt', name: 'Endspurt', color: '#fb923c', tactic: 'Dear bids early (ceiling-3), storms the last 10 orders at cost+3.', chips: ['hoard 20', 'storm last 10'],
    bid: (s) => (s.ordersLeft > 10 ? clampBid(s, s.ceiling - 3) : clampBid(s, s.cost + 3)) },
  // Reserve: capacity is currency, so it refuses to spend its last 10 units
  // early unless the order is both big (size>=3) and fat (headroom>=8) —
  // the orders whose shadow price is worth paying. Thin orders
  // (headroom<5) are passed until the last 6, when leftover capacity is
  // about to expire; then it bids cost+2 and dumps the tank.
  { id: 'reserve', name: 'Reserve', color: '#e2e8f0', tactic: 'Holds its last 10 capacity for big fat orders, passes thin headroom, dumps late.', chips: ['holds 10 cap', 'big+fat early', 'headroom ≥ 5'],
    bid: (s) => {
      const headroom = s.ceiling - s.cost;
      if (s.ordersLeft > 12 && s.capacityLeft <= 10 && !(s.size >= 3 && headroom >= 8)) return null;
      if (headroom < 5 && s.ordersLeft > 6) return null;
      let markup = headroom >= 10 ? 2 : 3;
      if (s.ordersLeft <= 8) markup = 2; // spend the reserve before it expires
      return clampBid(s, s.cost + markup);
    } },
];
export const botById = (id) => BOTS.find((b) => b.id === id) || BOTS[0];
