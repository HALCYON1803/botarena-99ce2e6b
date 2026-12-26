// arena-ui.js — five real screens driven by duel-engine: Arena live duel,
// Replay from seed, League leaderboard, Version comparison, Developer page.
import { runDuel, forkBid, bestFork } from './duel-engine.js';
import { BOTS, botById, BOT_INTERFACE_DOC } from './bot-interface.js';
import { runLeague, runKnockout, compareVersions, seedSweep, LEAGUE_SEEDS } from './league-and-compare.js';
import { exportDuelLogJson, importDuelLogJson, downloadDuelLog } from './duel-log-export-import.js';
import { botPortraitSvg } from './bot-portraits.js';
import { adviseEntry, duelRegret } from './capacity-advisor.js';
import { priceAdvice, bidSample } from './win-probability.js';

const q = new URLSearchParams(location.search);
const state = {
  screen: { 1: 'arena', 2: 'replay', 3: 'league', 4: 'compare' }[q.get('shot')] || 'arena',
  // Staging duel (real engine): Orakel vs Zufall-fix, seed 3689 — leg 1
  // order 20 ties 11-11 and Seat 1 priority gives Orakel the crate
  // (+5, score 35-20); both advisor cells say TAKE (floor 8 <= ceiling
  // 12, EV positive both sides, Laplace-smoothed P(win) 54%/49%) and
  // Orakel wins the duel 69-59. The flip point is leg 2 order 9:
  // Zufall-fix PASS -> 17 would flip the duel to 61-67.
  botA: 'orakel', botB: 'zufall-fix', seed: '3689',
  arenaStep: 20, replayStep: 19, playing: false, timer: null, imported: null, devMsg: '',
  fork: null, // {legIndex, orderIndex, seat, newBid} chosen in Replay
};
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const bidTxt = (b) => (b === null ? 'PASS' : b);
const duel = () => state.imported || runDuel(botById(state.botA), botById(state.botB), state.seed);
const botOptions = (sel) => BOTS.map((b) => `<option value="${b.id}" ${b.id === sel ? 'selected' : ''}>${b.name}</option>`).join('');
const pips = (n, total, cls) => Array.from({ length: total }, (_, i) => `<i class="pip ${i < n ? cls : 'off'}"></i>`).join('');
// Vertical capacity tank beside the bot: 24 pips stacked, lit = capacity
// still in hand. The state reads at thumbnail size without any numbers.
const capTankV = (cap, cls) => `<div class="tankv" title="capacity ${cap}/24">
  <div class="tankv-pips">${Array.from({ length: 24 }, (_, i) =>
    `<i class="vpip ${23 - i < cap ? cls : 'off'}"></i>`).join('')}</div>
  <b>${cap}<small>/24 left</small></b></div>`;

function header(log) {
  const tabs = [['arena', '1 ARENA'], ['replay', '2 REPLAY'], ['league', '3 LEAGUE'], ['compare', '4 COMPARE'], ['dev', '5 DEVELOPER']];
  return `<header>
    <div class="logo">BOT<span>ARENA</span></div>
    <div class="tagline">Sealed bids. Lowest valid bid wins the crate.<br>
    <small>12 bots · 792 duels · knockout · fork-any-bid · tie → Seat 1</small></div>
    <div class="seedposter">SEED <b>${esc(log.seed)}</b><br>LOG HASH <b class="hash">${log.shortHash}</b></div>
    <nav>${tabs.map(([k, t]) => `<button data-screen="${k}" class="${state.screen === k ? 'on' : ''}">${t}</button>`).join('')}</nav>
  </header>`;
}
function warehouseBg() {
  // warehouse in three layers: back racks of crates, side racks framing the
  // stage (foreground), hanging lamps and a plank floor with a delivery lane
  return `<div class="bg"><div class="rack rackback"></div><div class="rack rackleft"></div><div class="rack rackright"></div>
    <div class="lamp l1"></div><div class="lamp l2"></div><div class="floor"></div><div class="lane"></div></div>`;
}
function envelope(bid, valid, winner, seat, otherBid) {
  const note = bid === null ? 'passed' : !valid ? 'invalid bid'
    : winner ? (bid === otherBid ? '★ tie — Seat 1 priority' : '★ LOWEST VALID — WINS')
    : bid === otherBid ? 'valid, tied — Seat 1 wins' : 'valid, but higher';
  return `<div class="envelope env7 ${winner ? 'winner' : ''} ${valid ? '' : 'invalid'}">
    <div class="envlabel">SEAT ${seat} SEALED BID</div><div class="envbid7">${bidTxt(bid)}</div>
    <div class="envnote">${note}</div></div>`;
}
// Arena bot: big unboxed portrait standing on the warehouse floor facing
// the crate, score poster beside the name, vertical capacity tank on the
// outer edge. No panel box around the cast.
function botCard(bot, seat, score, cap) {
  const tank = capTankV(cap, seat === 1 ? 'cyan' : 'amber');
  const body = `<div class="bot7-main">
      <div class="bot7-head"><div><div class="seatlabel">SEAT ${seat}${seat === 1 ? ' · tie priority' : ' · challenger'}</div>
      <div class="botname7" style="color:${bot.color}">${bot.name}</div></div>
      <div class="scoreposter7">${score}<small>score</small></div></div>
      <div class="bot7-portrait">${botPortraitSvg(bot.id, 150)}</div>
      <div class="chips">${bot.chips.map((c) => `<span>${c}</span>`).join('')}</div>
    </div>`;
  return `<div class="bot8 seat${seat}">${seat === 1 ? tank + body : body + tank}</div>`;
}
// Flip-point banner: the single bid change with the largest swing in this
// duel, found by forking every order/seat/bid and re-refereeing the leg.
function flipBanner(log) {
  const f = bestFork(log);
  const seatBotId = f.legIndex === 0
    ? (f.seat === 1 ? log.botAId : log.botBId)
    : (f.seat === 1 ? log.botBId : log.botAId);
  const name = botById(seatBotId).name;
  return `<div class="flipbanner">⚡ FLIP POINT · leg ${f.legIndex + 1} order ${f.orderIndex + 1}:
    had <b>${name}</b> bid <b>${f.newBid === null ? 'PASS' : f.newBid}</b> instead of ${f.oldBid === null ? 'PASS' : f.oldBid},
    total ${f.oldTotalA}–${f.oldTotalB} → <b>${f.totalA}–${f.totalB}</b> (${name} ${f.swing >= 0 ? '+' : ''}${f.swing},
    ${f.winnersChanged} winner${f.winnersChanged === 1 ? '' : 's'} flip, first at order ${f.firstFlipIndex + 1})</div>`;
}
// 60-cell strip: both legs pictured, winner colour per order.
function strip60(log, curLeg, curIndex) {
  const row = (legEntries, legNo) => `<div class="striprow"><span class="striplabel">LEG ${legNo}</span>${
    legEntries.map((x) => `<i class="scell ${x.winnerSeat === 1 ? 'w1' : x.winnerSeat === 2 ? 'w2' : 'wn'} ${legNo === curLeg && x.index === curIndex ? 'cur' : ''}" title="order ${x.index + 1}">${x.index + 1}</i>`).join('')}</div>`;
  return `<div class="strip60">${row(log.legs[0].entries, 1)}${row(log.legs[1].entries, 2)}
    <div class="stripnote">60 orders pictured · teal Seat 1 · amber Seat 2 · grey nobody · ring = current</div></div>`;
}
function trajectory(log, upto) {
  // pixel-space viewBox matching the rendered box, so labels are not
  // stretched by preserveAspectRatio="none"
  const entries = log.legs[0].entries.slice(0, upto);
  const maxScore = Math.max(10, ...entries.map((e) => Math.max(e.scoreAfter[0], e.scoreAfter[1])));
  const X = (i) => 16 + (i / 29) * 560, Y = (v) => 42 - (v / maxScore) * 30;
  const pts = (seat) => entries.map((e, i) => `${X(i).toFixed(1)},${Y(e.scoreAfter[seat]).toFixed(1)}`).join(' ');
  const marks = [0, Math.floor((upto - 1) / 2), upto - 1].filter((v, i, a) => a.indexOf(v) === i);
  const dots = marks.map((i) => [0, 1].map((seat) =>
    `<circle cx="${X(i)}" cy="${Y(entries[i].scoreAfter[seat])}" r="3.2" fill="${seat ? '#f59e0b' : '#22d3ee'}" stroke="#0d1c30" stroke-width="1.2"/>`).join('')).join('');
  const labels = marks.map((i) => `<text x="${X(i)}" y="53" font-size="10" fill="#9db8d6" text-anchor="middle">#${i + 1}</text>`).join('');
  return `<svg class="traj" viewBox="0 0 592 56" preserveAspectRatio="none">
    ${[0.25, 0.5, 0.75, 1].map((f) => `<line x1="16" x2="576" y1="${Y(maxScore * f)}" y2="${Y(maxScore * f)}" stroke="#cbd5e1" stroke-width="1"/>`).join('')}
    <polyline points="${pts(0)}" fill="none" stroke="#22d3ee" stroke-width="2.6"/>
    <polyline points="${pts(1)}" fill="none" stroke="#f59e0b" stroke-width="2.6"/>${dots}${labels}</svg>`;
}
const fmtShadow = (x) => x.toFixed(2).replace(/0$/, '');
const regretTxt = (r) => r.regretKind === 'won-below-floor'
  ? `won below floor: −${r.regret} vs oracle`
  : r.regretKind === 'missed-margin' ? `missed margin −${r.regret}` : 'regret 0 ✓';
const fmtEv = (x) => (x >= 0 ? '+' : '') + x.toFixed(1);
// P(win) is Laplace-smoothed (wins+1)/(n+2) in win-probability.js, so it
// is never truly 0 or 1; the display clamp keeps rounding honest too.
const fmtPct = (p) => Math.min(99, Math.max(1, Math.round(p * 100))) + '%';
function advisorPanel(log, legIndex, e, names, ids) {
  const rows = adviseEntry(log, legIndex, e);
  const priced = rows.map((r, i) => priceAdvice(r, r.seat, ids[1 - i], r.bid));
  // One consistent ledger per cell: floor is only ever printed when it is
  // a valid bid (<= ceiling); EV is decomposed so a high P(win) with a
  // negative EV reads as "capacity worth opp eats the margin", and oracle
  // regret is a separate, labelled number — never folded into EV.
  const cell = (r, name, p) => `<div class="advcell adv7 seat${r.seat}">
      <div class="adv7-top"><b>${name}</b><span>cap before order ${r.capBefore} · shadow <b>${fmtShadow(r.shadow)}</b>/unit</span>
      <span class="advverdict ${r.verdict === 'TAKE' ? 'take' : 'pass'}">${r.verdict}</span></div>
      <div class="adv7-floor ${r.floorDisplay === null ? 'nofloor' : ''}">${r.floorDisplay === null
        ? 'NO VALID FLOOR → PASS'
        : `floor bid <b>${r.floorDisplay}</b> ≤ ceiling ${r.ceiling}`}<span class="adv8-ev">${r.bid === null
        ? ' · bid <b>PASS</b> · EV <b>0</b>'
        : ` · bid <b>${r.bid}</b> · P(win) <b>${fmtPct(p.pWinActual)}</b> · EV <b class="${p.evActual >= 0 ? 'good' : 'bad'}">${fmtEv(p.evActual)}</b>`} · regret <b>${r.regret}</b></span></div>
    </div>`;
  return `<div class="advisor panel advpanel7">
    <div class="advhead"><span class="ptitle">CAPACITY ADVISOR · EXACT-DP ORACLE + P(win) EV</span>
    <span class="advformula">cap BEFORE this order · EV = P(win)×(bid − cost − shadow×size) · P(win) Laplace (wins+1)/(n+2), never 0%/100%</span></div>
    <div class="advgrid">${cell(rows[0], names[0], priced[0])}${cell(rows[1], names[1], priced[1])}</div>
  </div>`;
}
function arenaScreen(log) {
  const leg = log.legs[0], cur = Math.min(state.arenaStep, 30) - 1, e = leg.entries[cur];
  const A = botById(log.botAId), B = botById(log.botBId);
  return `<section class="arena">${warehouseBg()}
   <div class="controls panel">
     <label>Bot A <select id="botA">${botOptions(state.botA)}</select></label>
     <label>Bot B <select id="botB">${botOptions(state.botB)}</select></label>
     <label>Seed <input id="seed" value="${esc(state.seed)}" size="6"></label>
     <button id="play">${state.playing ? '❚❚ Pause' : '▶ Play'}</button>
     <button id="back">◀ Step</button><button id="fwd">Step ▶</button>
     <span class="leglabel">LEG 1 · ORDER <b>${cur + 1}/30</b> · leg 2 swaps seats, cap resets to 24</span>
   </div>
   <div class="stage stage7">
     ${botCard(A, 1, e.scoreAfter[0], e.capAfter[0])}
     <div class="center center7">
       <div class="cratewrap"><div class="crate crate7 crate10">
         <div class="crate-brace brace-l"></div><div class="crate-brace brace-r"></div>
         <div class="crate-stencil">ORDER #${e.index + 1} · SIZE ${e.size}u · CEILING ${e.ceiling}</div>
         <div class="shiplabel"><div class="crate-top">DELIVERY ORDER #${e.index + 1} · FRAGILE BIDS</div>
         <div class="sizepips">${pips(e.size, 5, 'gold')}</div>
         <div class="craterow"><span>SIZE <b>${e.size}</b></span><span class="ceiling">CEILING <b>${e.ceiling}</b></span><span>COST 3×${e.size}=<b>${e.cost}</b></span></div>
         <div class="validrule">valid bid: ${e.cost} &lt; bid ≤ ${e.ceiling} + enough capacity</div></div>
         <div class="stamp">SEALED<br>AUCTION</div>
       </div><div class="crate-shadow"></div><div class="conveyor"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div></div>
       <div class="envelopes">${envelope(e.bid1, e.valid1, e.winnerSeat === 1, 1, e.bid2)}<div class="vs">VS</div>${envelope(e.bid2, e.valid2, e.winnerSeat === 2, 2, e.bid1)}</div>
       <div class="verdict verdict7">${e.winnerSeat
         ? `${e.winnerSeat === 1 ? A.name : B.name} wins ${e.winnerSeat === 1 ? e.bid1 : e.bid2} ${e.bid1 === e.bid2 ? '= tie, Seat 1 priority' : '&lt; ' + (e.winnerSeat === 1 ? e.bid2 : e.bid1)} · earns ${e.winnerSeat === 1 ? e.bid1 : e.bid2} − ${e.cost} = <b>+${e.profit} score</b>`
         : 'No valid bid — order goes to nobody · +0 score'}</div>
       <div class="nextorders">NEXT ▸ ${log.orders.slice(cur + 1, cur + 6).map((o) =>
         `<span>#${o.index + 1} size${o.size} ceil${o.ceiling}</span>`).join('')}</div>
     </div>
     ${botCard(B, 2, e.scoreAfter[1], e.capAfter[1])}
   </div>
   ${flipBanner(log)}
   ${advisorPanel(log, 0, e, [A.name, B.name], [A.id, B.id])}
   <div class="bottom8">
     <div class="panel traj8"><span class="ptitle">SCORE RACE · leg 1 #${cur + 1}</span>
       <span class="trajlabels"><b class="cyan">${A.name} ${e.scoreAfter[0]}</b> vs <b class="amber">${B.name} ${e.scoreAfter[1]}</b>
       · tank after ${e.capAfter[0]} vs ${e.capAfter[1]} · duel ${log.totalA}–${log.totalB}</span>
       ${trajectory(log, cur + 1)}</div>
     <div class="panel strip8">${strip60(log, 1, cur)}</div>
   </div>
  </section>`;
}

function replayScreen(log) {
  const flat = [...log.legs[0].entries, ...log.legs[1].entries];
  const cur = Math.max(0, Math.min(59, state.replayStep)), e = flat[cur];
  const seatBot = e.leg === 1 ? [log.botAId, log.botBId] : [log.botBId, log.botAId];
  const before = cur % 30 === 0 ? { scoreAfter: [0, 0], capAfter: [24, 24] } : flat[cur - 1];
  const cellBid = (b) => (b === null ? '✕' : b); // ✕ = pass, fits the cell
  const cells = (legEntries, offset) => legEntries.map((x, i) =>
    `<button class="rcell ${x.winnerSeat === 1 ? 'w1' : x.winnerSeat === 2 ? 'w2' : 'wn'} ${offset + i === cur ? 'cur' : ''}" data-replay="${offset + i}">
     <b>${i + 1}</b><span>${cellBid(x.bid1)}·${cellBid(x.bid2)}</span><em>${x.winnerSeat ? '+' + x.profit : '—'}</em></button>`).join('');
  // Fork-any-bid: default is the duel's best flip; the controls below let
  // the developer fork any order/seat/bid and re-referee the whole leg.
  const fork = state.fork
    ? forkBid(log, state.fork.legIndex, state.fork.orderIndex, state.fork.seat, state.fork.newBid)
    : bestFork(log);
  const forkBotId = fork.legIndex === 0
    ? (fork.seat === 1 ? log.botAId : log.botBId)
    : (fork.seat === 1 ? log.botBId : log.botAId);
  const forkName = botById(forkBotId).name;
  const forkPanel = `<div class="forkpanel">
    <div class="forkhead">⚡ FORK ANY BID · leg ${fork.legIndex + 1} order ${fork.orderIndex + 1} ·
      ${forkName} ${fork.oldBid === null ? 'PASS' : fork.oldBid} → <b>${fork.newBid === null ? 'PASS' : fork.newBid}</b></div>
    <div class="forkposter">total ${fork.oldTotalA}–${fork.oldTotalB} → <b>${fork.totalA}–${fork.totalB}</b>
      <span>${forkName} ${fork.swing >= 0 ? '+' : ''}${fork.swing} score · ${fork.winnersChanged} winner${fork.winnersChanged === 1 ? '' : 's'} flip · first flip order ${fork.firstFlipIndex + 1} · leg re-refereed, cap ${fork.capLeft[0]}–${fork.capLeft[1]} left</span></div>
    <div class="forkcontrols">
      <label>Leg <select id="forkleg"><option value="0" ${fork.legIndex === 0 ? 'selected' : ''}>1</option><option value="1" ${fork.legIndex === 1 ? 'selected' : ''}>2</option></select></label>
      <label>Order <input id="forkorder" type="number" min="1" max="30" value="${fork.orderIndex + 1}"></label>
      <label>Seat <select id="forkseat"><option value="1" ${fork.seat === 1 ? 'selected' : ''}>1</option><option value="2" ${fork.seat === 2 ? 'selected' : ''}>2</option></select></label>
      <label>New bid <input id="forkbide" type="number" min="0" max="28" value="${fork.newBid === null ? 0 : fork.newBid}"></label>
      <button id="forkgo">Fork it (0 = pass)</button>
      <button id="forkbest">Best flip</button>
    </div></div>`;
  return `<section class="replay">
   <div class="replayhead panel">
     <div><div class="bigseed">SEED <b>${esc(log.seed)}</b> HASH <b class="hash">${log.shortHash}</b></div>
     <div class="dim">same seed + same bots = same log, every time · ${botById(log.botAId).name} vs ${botById(log.botBId).name} · grey = nobody</div></div>
     <div class="controls"><button id="rback">◀ Step</button><b>LEG ${e.leg} · ORDER ${e.index + 1}/30</b><button id="rfwd">Step ▶</button>
     <label>Seed <input id="seed" value="${esc(state.seed)}" size="6"></label><button id="reopen">Reopen duel</button></div>
   </div>
   <div class="replaygrid">
     <div class="panel"><div class="ptitle">LEG 1 — ${botById(log.botAId).name} Seat 1 · ${botById(log.botBId).name} Seat 2 · leg score ${log.legs[0].legScore[0]}–${log.legs[0].legScore[1]}</div>
       <div class="rcells">${cells(log.legs[0].entries, 0)}</div>
       <div class="ptitle">LEG 2 — seats swapped, capacity reset 24 · leg score ${log.legs[1].legScore[0]}–${log.legs[1].legScore[1]}</div>
       <div class="rcells">${cells(log.legs[1].entries, 30)}</div>
       <div class="dim">60 order cells pictured · teal = Seat 1 won · amber = Seat 2 won · grey = nobody · cell = Seat1·Seat2 bids (✕ = pass) + profit</div>
       ${forkPanel}
     </div>
     <div class="panel why">
       <div class="ptitle">ORDER ${e.index + 1} · LEG ${e.leg} — WHY?</div>
       <div class="whybots">
         <div>${botPortraitSvg(seatBot[0], 62)}<b>${botById(seatBot[0]).name}</b><span>Seat 1 bid <b class="cyan">${bidTxt(e.bid1)}</b></span></div>
         <div class="crate small"><span>SIZE <b>${e.size}</b></span><span class="ceiling">CEIL <b>${e.ceiling}</b></span><span>COST <b>${e.cost}</b></span></div>
         <div>${botPortraitSvg(seatBot[1], 62)}<b>${botById(seatBot[1]).name}</b><span>Seat 2 bid <b class="amber">${bidTxt(e.bid2)}</b></span></div>
       </div>
       <div class="verdict">${esc(e.why)}</div>
       <table class="ledger"><tr><th></th><th>Seat 1</th><th>Seat 2</th></tr>
       <tr><td>score</td><td>${before.scoreAfter[0]} → <b>${e.scoreAfter[0]}</b></td><td>${before.scoreAfter[1]} → <b>${e.scoreAfter[1]}</b></td></tr>
       <tr><td>capacity</td><td>${before.capAfter[0]} → <b>${e.capAfter[0]}</b></td><td>${before.capAfter[1]} → <b>${e.capAfter[1]}</b></td></tr></table>
       ${(() => { const rows = adviseEntry(log, e.leg - 1, e);
         const ra = duelRegret(log, log.botAId), rb = duelRegret(log, log.botBId);
         return `<div class="whyadvisor"><div class="ptitle">CAPACITY ADVISOR · EXACT-DP ORACLE (bots don't see future)</div>
         ${rows.map((r, i) => { const p = priceAdvice(r, r.seat, seatBot[1 - i], r.bid);
           return `<div class="whyadvrow why7"><b>${botById(seatBot[i]).name}</b> cap before order ${r.capBefore} · shadow <b>${fmtShadow(r.shadow)}</b>/unit ·
           <span class="${r.floorDisplay === null ? 'nofloor' : ''}">${r.floorDisplay === null ? 'NO VALID FLOOR → PASS' : `floor <b>${r.floorDisplay}</b> ≤ ceiling ${r.ceiling}`}</span>
           <span class="advverdict ${r.verdict === 'TAKE' ? 'take' : 'pass'}">${r.verdict}</span><br>
           ${r.bid === null ? 'bid <b>PASS</b> · EV <b>0</b>' : `bid <b>${r.bid}</b> · P(win) <b>${fmtPct(p.pWinActual)}</b> · EV = ${p.pWinActual.toFixed(2)}×(${r.bid}−${r.cost}−${r.opp}) = <b>${fmtEv(p.evActual)}</b>`}
           · oracle regret <b class="${r.regret ? 'bad' : 'good'}">${r.regret}</b> (${r.regretKind === 'missed-margin' ? 'missed margin' : r.regretKind === 'won-below-floor' ? 'won below floor' : 'clean ✓'})</div>`; }).join('')}
         <div class="regretposter">ORACLE REGRET 2 legs · ${botById(log.botAId).name} <b>${ra.total}</b> vs ${botById(log.botBId).name} <b>${rb.total}</b> <small>below ${ra.belowFloor}/${rb.belowFloor} + missed ${ra.missed}/${rb.missed}</small></div></div>`; })()}
       <div class="dueltotal">TOTAL ${botById(log.botAId).name} <b>${log.totalA}–${log.totalB}</b> ${botById(log.botBId).name} score · <span class="win">${log.result === 'draw' ? 'DRAW' : botById(log.result === 'A' ? log.botAId : log.botBId).name + ' WINS'}</span></div>
       <div class="legbreak7">leg 1 ${log.legs[0].legScore[0]}–${log.legs[0].legScore[1]} + leg 2 swapped ${log.legs[1].legScore[1]}–${log.legs[1].legScore[0]} = <b>${log.totalA}–${log.totalB} score</b></div>
     </div>
   </div></section>`;
}

function leagueScreen() {
  const { rows, matrix, seeds, totalDuels } = runLeague();
  const champ = rows[0];
  // Why #2 on points can trail on average: pts count duel wins (3/1/0),
  // avg is score per duel — Waage wins many cheap duels, Marge scores
  // the most per duel but wins fewer of them. Numbers read off the rows.
  const waage = rows.find((r) => r.id === 'waage');
  const marge = rows.find((r) => r.id === 'marge');
  const waageRank = rows.indexOf(waage) + 1, margeRank = rows.indexOf(marge) + 1;
  const ko = runKnockout(rows);
  const short = { sprint: 'Spr', marge: 'Mar', 'taktik-v1': 'Tkv1', 'taktik-v2': 'Tkv2', 'zufall-fix': 'Zuf', geizhals: 'Gei', waage: 'Waa', endspurt: 'End', reserve: 'Res', orakel: 'Ora', spiegel: 'Spi', blitz: 'Bli' };
  const tie = (t, label) => `<div class="kotie"><span class="kolabel">${label} · seed ${t.seed}</span>
    <b class="${t.winner.id === t.a.id ? 'kowin' : ''}">#${t.a.seed} ${t.a.name} ${t.scoreA}</b> –
    <b class="${t.winner.id === t.b.id ? 'kowin' : ''}">${t.scoreB} #${t.b.seed} ${t.b.name}</b>
    <span class="koarrow">→ ${t.winner.name}${t.draw ? ' (draw, higher seed)' : ''}</span></div>`;
  return `<section class="league">
   <div class="champ panel">${botPortraitSvg(champ.id, 56)}<div><div class="ptitle">LEAGUE CHAMPION · league points 3/1/0, avg breaks ties</div>
     <div class="champname" style="color:${botById(champ.id).color}">${champ.name} <span class="champpts">${champ.pts} pts</span></div>
     <div class="champscore">${champ.w}W ${champ.d}D ${champ.l}L · pts = 3×${champ.w}+${champ.d} = <b>${champ.pts}</b> · total ${champ.scoreSum} · avg ${champ.avg.toFixed(1)}/duel · knockout champion ${ko.champion.name}</div></div>
     <div class="dim right"><b class="leagueposter">${totalDuels}-duel league</b> · 12 bots · 47,520 orders<br>66 pairs × 2 seat orders × ${seeds.length} seeds (${seeds.join(', ')})<br>${rows[0].duels} duels per bot · W+D+L = ${rows[0].duels} ✓</div></div>
   <div class="leaguegrid8">
   <div class="leagueleft8">
   <table class="leaguetable panel league8"><tr><th>#</th><th>BOT</th><th>W</th><th>D</th><th>L</th><th>PTS</th><th>TOTAL</th><th>AVG</th></tr>
   ${rows.map((r, i) => `<tr class="${i === 0 ? 'first' : ''}"><td>${i + 1}</td>
     <td class="botcell">${botPortraitSvg(r.id, 30)}<span><b style="color:${botById(r.id).color}">${r.name}</b><small>${botById(r.id).chips[0]}</small></span></td>
     <td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td class="ptscell">${r.pts}</td><td>${r.scoreSum}</td><td>${r.avg.toFixed(1)}</td></tr>`).join('')}
   </table>
   <div class="ptsnote9">Why Waage #${waageRank} on pts, avg ${waage.avg.toFixed(1)}? <b>PTS count duel wins</b> (3/1/0):
   Waage wins ${waage.w} cheap duels; Marge avg ${marge.avg.toFixed(1)} (most/duel) but only ${marge.w} wins → #${margeRank} pts.</div>
   </div>
   <div class="leaguecol8">
   <div class="panel"><div class="ptitle">HEAD-TO-HEAD · duel wins of 12 (draw = ½) · 144 cells pictured</div>
   <table class="matrix matrix8"><tr><th></th>${BOTS.map((b) => `<th title="${b.name}">${short[b.id]}</th>`).join('')}</tr>
   ${BOTS.map((a) => `<tr><th style="color:${a.color}">${short[a.id]}</th>${BOTS.map((b) => a.id === b.id
     ? '<td class="self">·</td>' : `<td class="${(matrix[a.id + '>' + b.id] || 0) > LEAGUE_SEEDS.length ? 'win' : ''}">${(matrix[a.id + '>' + b.id] || 0).toFixed(1).replace('.0', '')}</td>`).join('')}</tr>`).join('')}
   </table><div class="dim">each pair: ${LEAGUE_SEEDS.length} seeds × 2 seat orders = ${LEAGUE_SEEDS.length * 2} duels · row+column pair sums to 12</div></div>
   <div class="panel kopanel"><div class="ptitle">TOP-8 KNOCKOUT · real duels, seeds shown · 🏆 ${ko.champion.name}</div>
   <div class="kogrid">
     <div>${ko.qf.map((t, i) => tie(t, 'QF' + (i + 1))).join('')}</div>
     <div>${ko.sf.map((t, i) => tie(t, 'SF' + (i + 1))).join('')}${tie(ko.final, 'FINAL')}</div>
   </div></div>
   </div>
   </div></section>`;
}

function devStrip(log) {
  return `<div class="devstrip panel"><div class="ptitle">5 · DEVELOPER — BOT INTERFACE + DUEL LOG JSON</div>
   <pre>${esc(BOT_INTERFACE_DOC)}</pre>
   <div class="devbtns"><button id="export">⬇ Export JSON log</button>
   <label class="filebtn">⬆ Import JSON log<input id="import" type="file" accept=".json" hidden></label>
   <span class="dim">hash verify on import: <b class="hash">${log.shortHash}</b> ✓ ${esc(state.devMsg)}</span></div></div>`;
}
function compareScreen(log) {
  const c = compareVersions('taktik-v1', 'taktik-v2', ['sprint', 'marge', 'geizhals']);
  const sw = seedSweep();
  // Diverse pictured changes: biggest gain per opponent, biggest losses,
  // and a both-bid repricing — not six copies of the same +5.
  const gains = ['Sprint', 'Marge', 'Geizhals']
    .map((n) => c.profitChangedOrders.find((o) => o.oppName === n && o.delta > 0)).filter(Boolean);
  const losses = c.profitChangedOrders.filter((o) => o.delta < 0).slice(0, 2);
  const repriced = c.profitChangedOrders.find((o) => o.bidX !== null && o.bidY !== null && o.delta > 0);
  const top = [...gains, ...losses, repriced].filter(Boolean).slice(0, 6);
  const maxMargin = Math.max(...sw.cells.map((x) => Math.abs(x.margin)), 1);
  return `<section class="compare">
   <div class="comparehead panel">
     <div class="vsbots">${botPortraitSvg('taktik-v1', 60)}<div><b class="cyan">Taktik v1</b><small>fixed markup cost+3, cap guard</small><div class="scoreposter">${c.xScore}<small> score</small></div></div>
     <div class="diffposter">v2 − v1 · same 3 opponents, same seeds ${c.seeds.join('/')}<br><b class="${c.diff >= 0 ? 'win' : 'lose'}">${c.diff >= 0 ? '+' : ''}${c.diff} score</b><small>one unit everywhere: score</small></div>
     <div><b class="amber">Taktik v2</b><small>markup by size + endgame dump</small><div class="scoreposter">${c.yScore}<small> score</small></div></div>${botPortraitSvg('taktik-v2', 60)}</div>
     <div class="dim"><b>${c.profitChangedOrders.length} orders with profit changed</b> (Δ≠0 of ${c.perOpponent.length * c.seeds.length * 120}; +${c.bidOnlyChanged} bid-only) · oracle regret v1 <b>${c.xRegret}</b> → v2 <b>${c.yRegret}</b> (${c.yRegret - c.xRegret}) · EV regret v1 <b>${c.xEvRegret.toFixed(0)}</b> → v2 <b>${c.yEvRegret.toFixed(0)}</b> (${(c.yEvRegret - c.xEvRegret).toFixed(0)})</div>
   </div>
   <div class="panel sweep7"><div class="sweephead"><span class="ptitle">SEED-SWEEP vs MARGE · seeds 1–24 · v1 / v2 / Reserve</span>
     <span class="sweeptotals">v1 <b>${sw.xScore}</b> · Reserve <b>${sw.thirdScore}</b> · v2 <b>${sw.yScore}</b> score · Σ margins <b class="win">+${sw.diff}</b> = ${sw.yScore}−${sw.xScore} ✓ · v2 ahead ${sw.yWins}/24</span></div>
     <div class="sweepcells">${sw.cells.map((x) => `<div class="sweepcell ${x.margin > 0 ? 'pos' : x.margin < 0 ? 'neg' : ''}" title="seed ${x.seed}">
       <b>${x.margin >= 0 ? '+' : ''}${x.margin}</b><i style="height:${Math.max(3, Math.round(Math.abs(x.margin) / maxMargin * 19))}px"></i>
       <span>s${x.seed}</span><small>R ${x.thirdScore}</small></div>`).join('')}</div>
     <div class="dim">cell = v2−v1 margin that seed (bar = |margin|) · R = Reserve score vs Marge, same seed · green v2 ahead, red v1 ahead</div>
   </div>
   <div class="comparegrid">
    <table class="leaguetable panel compare7"><tr><th>OPPONENT</th><th>v1 W-D-L</th><th>v1 SCORE</th><th>v2 W-D-L</th><th>v2 SCORE</th><th>DIFF</th></tr>
    ${c.perOpponent.map((r) => `<tr class="${r.oppId === 'reserve' ? 'reserverow' : ''}"><td class="botcell">${botPortraitSvg(r.oppId, 30)}<b>${r.oppName}</b></td>
      <td>${r.xW}-${r.xD}-${r.xL}</td><td>${r.xScore}</td><td>${r.yW}-${r.yD}-${r.yL}</td><td>${r.yScore}</td>
      <td class="scorecell ${r.diff >= 0 ? 'win' : 'lose'}">${r.diff >= 0 ? '+' : ''}${r.diff}</td></tr>`).join('')}
    <tr class="first"><td>TOTAL score</td><td></td><td>${c.xScore}</td><td></td><td>${c.yScore}</td><td class="scorecell ${c.diff >= 0 ? 'win' : 'lose'}">${c.diff >= 0 ? '+' : ''}${c.diff}</td></tr></table>
    <div class="panel"><div class="ptitle">ORDERS WITH PROFIT CHANGED · ${c.profitChangedOrders.length} (gain per opponent + losses)</div>
    ${top.map((o) => `<div class="feedrow changedrow"><b>${o.oppName}</b> s${o.seed} L${o.leg} #${o.index + 1} · size${o.size} ceil${o.ceiling} · bid ${bidTxt(o.bidX)}→<b>${bidTxt(o.bidY)}</b> · profit ${o.profitX}→<b>${o.profitY}</b> <span class="${o.delta >= 0 ? 'win' : 'lose'}">${o.delta >= 0 ? '+' : ''}${o.delta}</span></div>`).join('')}
    </div>
   </div>
   ${devStrip(log)}
  </section>`;
}
function devScreen(log) {
  return `<section class="dev"><div class="panel"><div class="ptitle">DEVELOPER — WRITE A BOT</div>
   <p>A bot is a pure JavaScript function. It sees only the visible state and returns an integer bid, or <code>null</code> to pass.
   Valid iff <code>cost &lt; bid ≤ ceiling</code> and capacity suffices. Lowest valid bid wins; equal bids → Seat 1.</p>
   <pre class="bigpre">${esc(BOT_INTERFACE_DOC)}</pre>
   <p>Add it to <code>BOTS</code> in <code>src/bot-interface.js</code> with a unique id — Arena, Replay, League and Compare pick it up automatically. Keep it deterministic: use <code>visibleState.rng</code>, never <code>Math.random</code>.</p></div>
   <div class="panel"><div class="ptitle">DUEL LOG — EXPORT / IMPORT JSON</div>
   <div class="devbtns"><button id="export">⬇ Export JSON log</button>
   <label class="filebtn">⬆ Import JSON log<input id="import" type="file" accept=".json" hidden></label>
   <span class="dim">${esc(state.devMsg)}</span></div>
   <textarea id="logjson" rows="12">${esc(exportDuelLogJson(log).slice(0, 2400))}…</textarea>
   <div class="dim">import recomputes the log hash and re-checks every duel rule before accepting · seed ${esc(log.seed)} · hash <b class="hash">${log.shortHash}</b></div></div>
  </section>`;
}

function render() {
  const log = duel();
  const screens = { arena: arenaScreen, replay: replayScreen, league: leagueScreen, compare: compareScreen, dev: devScreen };
  $('#app').innerHTML = header(log) + screens[state.screen](log);
  document.querySelectorAll('[data-screen]').forEach((b) => b.onclick = () => { state.screen = b.dataset.screen; stopPlay(); render(); });
  const on = (id, fn) => { const el = $(id); if (el) el.onclick = fn; };
  on('#fwd', () => { state.arenaStep = Math.min(30, state.arenaStep + 1); render(); });
  on('#back', () => { state.arenaStep = Math.max(1, state.arenaStep - 1); render(); });
  on('#play', () => { state.playing ? stopPlay() : startPlay(); render(); });
  on('#rfwd', () => { state.replayStep = Math.min(59, state.replayStep + 1); render(); });
  on('#rback', () => { state.replayStep = Math.max(0, state.replayStep - 1); render(); });
  on('#reopen', () => { state.seed = $('#seed').value || '34'; state.imported = null; render(); });
  on('#export', () => downloadDuelLog(duel()));
  document.querySelectorAll('[data-replay]').forEach((b) => b.onclick = () => { state.replayStep = +b.dataset.replay; render(); });
  on('#forkgo', () => {
    const bid = parseInt($('#forkbide').value, 10);
    state.fork = { legIndex: +$('#forkleg').value,
      orderIndex: Math.min(29, Math.max(0, parseInt($('#forkorder').value, 10) - 1 || 0)),
      seat: +$('#forkseat').value, newBid: bid > 0 ? bid : null };
    render();
  });
  on('#forkbest', () => { state.fork = null; render(); });
  const sel = (id, key) => { const el = $(id); if (el) el.onchange = () => { state[key] = el.value; state.imported = null; render(); }; };
  sel('#botA', 'botA'); sel('#botB', 'botB');
  const seedEl = $('#seed');
  if (seedEl && state.screen === 'arena') seedEl.onchange = () => { state.seed = seedEl.value || '34'; state.imported = null; render(); };
  const imp = $('#import');
  if (imp) imp.onchange = async () => {
    try { state.imported = importDuelLogJson(await imp.files[0].text()); state.devMsg = 'imported ✓ hash verified'; state.screen = 'replay'; }
    catch (err) { state.devMsg = 'import refused: ' + err.message; }
    render();
  };
}
function startPlay() {
  state.playing = true;
  state.timer = setInterval(() => {
    if (state.arenaStep >= 30) { stopPlay(); } else state.arenaStep++;
    render();
  }, 900);
}
function stopPlay() { state.playing = false; if (state.timer) clearInterval(state.timer); }
render();
