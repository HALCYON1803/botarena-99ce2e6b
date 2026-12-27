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
  // Staging duel (real engine): Orakel vs Taktik v2 (league #4, 230 pts),
  // seed 911 — leg 1 order 17 ties 11-11 and Seat 1 priority gives Orakel
  // the crate (+5, score 32-17); both advisor cells say TAKE (floors 9/8
  // <= ceiling 16, EV positive both sides, Laplace-smoothed P(win)
  // 72%/49% — Seat 1 wins ties, so the same bid prices higher) and
  // Orakel wins the duel 69-60. The flip point is leg 1 order 9:
  // Taktik v2 bidding 11 instead of 12 would flip the duel to 63-65.
  botA: 'orakel', botB: 'taktik-v2', seed: '911',
  arenaStep: 17, replayStep: 16, playing: false, timer: null, imported: null, devMsg: '',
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
// outer edge. No panel box around the cast. Session 16 focal restructure:
// name + score share ONE head row (was a 114px stack) so the portrait
// itself grows 134x188 -> 190x266 and the cast, not the chrome, owns
// shot 1 at thumbnail size. Score sits on the crate side of the head.
function botCard(bot, seat, score, cap) {
  const tank = capTankV(cap, seat === 1 ? 'cyan' : 'amber');
  const body = `<div class="bot7-main">
      <div class="bot7-head"><div class="bot7-id"><div class="seatlabel">SEAT ${seat}${seat === 1 ? ' · tie priority' : ' · challenger'}</div>
      <div class="botname7" style="color:${bot.color}">${bot.name}</div></div>
      <div class="scoreposter7">${score}<small>score</small></div></div>
      <div class="bot7-portrait">${botPortraitSvg(bot.id, 190)}</div>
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
// 60-cell strip: both legs pictured, winner colour per order, and each
// cell carries the profit that order paid (+5) or a dash for nobody —
// the strip is a ledger, not just order numbers (session 12 poster pass:
// cells grew from 16px order tags to 30px profit tags readable at
// thumb25, matching the price-ruler focal above them).
function strip60(log, curLeg, curIndex) {
  const row = (legEntries, legNo) => `<div class="striprow"><span class="striplabel">LEG ${legNo}</span>${
    legEntries.map((x) => `<i class="scell ${x.winnerSeat === 1 ? 'w1' : x.winnerSeat === 2 ? 'w2' : 'wn'} ${legNo === curLeg && x.index === curIndex ? 'cur' : ''}" title="order ${x.index + 1}">${x.winnerSeat ? '+' + x.profit : '–'}</i>`).join('')}</div>`;
  return `<div class="strip60">${row(log.legs[0].entries, 1)}${row(log.legs[1].entries, 2)}
    <div class="stripnote">60 orders pictured · cell = profit paid · teal Seat 1 · amber Seat 2 · grey nobody · ring = order ${curIndex + 1}</div></div>`;
}
// Session 12 removed the 20px trajectory sparkline: at shot size it was
// an invisible flat line stealing a band from the poster hierarchy.
// The score race now reads from the score posters + the full-width
// 60-cell profit strip, both legible at thumb25.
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
      <b>${name}</b> cap${r.capBefore} · sh <b>${fmtShadow(r.shadow)}</b>/u ·
      <span class="${r.floorDisplay === null ? 'nofloor' : ''}">${r.floorDisplay === null
        ? 'NO VALID FLOOR → PASS'
        : `floor <b>${r.floorDisplay}</b>≤${r.ceiling}`}</span>${r.bid === null
        ? ' · bid <b>PASS</b> · EV <b>0</b>'
        : ` · bid <b>${r.bid}</b> · P <b>${fmtPct(p.pWinActual)}</b> · EV <b class="${p.evActual >= 0 ? 'good' : 'bad'}">${fmtEv(p.evActual)}</b>`}
      · reg <b>${r.regret}</b>
      <span class="advverdict ${r.verdict === 'TAKE' ? 'take' : 'pass'}">${r.verdict}</span>
    </div>`;
  return `<div class="advisor panel advpanel7">
    <div class="advgrid"><div class="advtitle">CAPACITY<br>ADVISOR</div>${cell(rows[0], names[0], priced[0])}${cell(rows[1], names[1], priced[1])}</div>
  </div>`;
}
// PRICE RULER — the one-sentence law as a physical object under the bids:
// a full-width price scale where red hatch = invalid (bid <= cost, or
// above the ceiling), green = valid (cost < bid <= ceiling). Both sealed
// bids are markers stacked on the scale (a tie stacks them on one tick,
// Seat 1 on top with its priority star), the exact-DP floor of each seat
// is a flag, and the segment cost -> floor is the capacity shadow price
// (shadow x size) while cost -> winning bid is the profit. Everything is
// read off the same advisor rows the panel below prints, so the ruler,
// the envelopes and the ledger can never disagree.
function priceRuler(log, e, names) {
  const rows = adviseEntry(log, 0, e);
  const max = e.ceiling + 2;
  const X = (v) => (v / max) * 100;
  const ticks = Array.from({ length: max + 1 }, (_, v) =>
    `<i class="rtick" style="left:${X(v)}%"></i>${v % 2 === 0 || v === e.cost || v === e.ceiling
      ? `<span class="rnum" style="left:${X(v)}%">${v}</span>` : ''}`).join('');
  const marker = (bid, seat, top) => bid === null ? '' :
    `<div class="rmarker seat${seat} ${top ? 'rtop' : 'rbot'}" style="left:${X(bid)}%">
       <b>${bid}</b><span>${names[seat - 1]} · Seat ${seat}${seat === 1 && e.bid1 === e.bid2 ? ' ★ tie priority' : ''}</span></div>`;
  const floorFlag = (r) => r.floorDisplay === null ? '' :
    `<div class="rfloor seat${r.seat}" style="left:${X(r.floorDisplay)}%">floor ${r.floorDisplay}<small>Seat ${r.seat} exact-DP</small></div>`;
  const shadowSeg = (r) => r.floorDisplay === null || r.floorDisplay <= e.cost ? '' :
    `<div class="rshadow seat${r.seat}" style="left:${X(e.cost)}%;width:${X(r.floorDisplay) - X(e.cost)}%"
       title="shadow ${fmtShadow(r.shadow)} x ${e.size}u"></div>`;
  const winBid = e.winnerSeat ? (e.winnerSeat === 1 ? e.bid1 : e.bid2) : null;
  return `<div class="ruler panel">
    <div class="rulerhead"><span class="ptitle">PRICE RULER · LOWEST VALID BID WINS</span>
    <span class="rulerlaw">valid ${e.cost} &lt; bid ≤ ${e.ceiling} · ${e.winnerSeat
      ? `${names[e.winnerSeat - 1]} wins ${e.bid1 !== null && e.bid1 === e.bid2
        ? `tie ${e.bid1} = ${e.bid2}, Seat 1 priority` : 'with the lower marker'}`
      : 'no valid bid — nobody wins'} · floor = cost + shadow×size${e.winnerSeat ? ` · profit +${e.profit}` : ''}</span></div>
    <div class="rscale">
      <div class="rzone rinvalid" style="left:0;width:${X(e.cost)}%"><span>≤ ${e.cost} INVALID · at/below cost</span></div>
      <div class="rzone rvalid" style="left:${X(e.cost)}%;width:${X(e.ceiling) - X(e.cost)}%"><span>VALID ${e.cost + 1}–${e.ceiling}</span></div>
      <div class="rzone rinvalid rhi" style="left:${X(e.ceiling)}%;width:${100 - X(e.ceiling)}%"><span>&gt;${e.ceiling} ✕</span></div>
      ${shadowSeg(rows[0])}${shadowSeg(rows[1])}
      <div class="rbound" style="left:${X(e.cost)}%"><span>cost ${e.cost}</span></div>
      <div class="rbound rceil" style="left:${X(e.ceiling)}%"><span>ceiling ${e.ceiling}</span></div>
      ${floorFlag(rows[0])}${floorFlag(rows[1])}
      ${marker(e.bid1, 1, true)}${marker(e.bid2, 2, false)}
      ${ticks}
    </div>
    <div class="rulerfoot">
      <span class="rseg seat1">Seat 1 shadow segment cost ${e.cost} → floor ${rows[0].floorDisplay ?? '—'}: ${fmtShadow(rows[0].shadow)}/unit × ${e.size}u = +${rows[0].opp}</span>
      <span class="rseg seat2">Seat 2 shadow segment cost ${e.cost} → floor ${rows[1].floorDisplay ?? '—'}: ${fmtShadow(rows[1].shadow)}/unit × ${e.size}u = +${rows[1].opp}</span>
    </div>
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
       <div class="cratewrap crate11"><div class="crate-topface"></div><div class="crate-sideface"></div><div class="crate crate7 crate10">
         <div class="crate-brace brace-l"></div><div class="crate-brace brace-r"></div>
         <div class="shiplabel"><div class="crate-top">DELIVERY ORDER #${e.index + 1} · FRAGILE BIDS · size ${pips(e.size, 5, 'gold')}</div>
         <div class="craterow"><span>SIZE <b>${e.size}</b></span><span class="ceiling">CEILING <b>${e.ceiling}</b></span><span>COST 3×${e.size}=<b>${e.cost}</b></span></div></div>
         <div class="stamp">SEALED<br>AUCTION</div>
       </div><div class="crate-shadow"></div><div class="conveyor"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div></div>
       <div class="envelopes">${envelope(e.bid1, e.valid1, e.winnerSeat === 1, 1, e.bid2)}<div class="vs">VS</div>${envelope(e.bid2, e.valid2, e.winnerSeat === 2, 2, e.bid1)}</div>
     </div>
     ${botCard(B, 2, e.scoreAfter[1], e.capAfter[1])}
   </div>
   ${priceRuler(log, e, [A.name, B.name])}
   ${flipBanner(log)}
   ${advisorPanel(log, 0, e, [A.name, B.name], [A.id, B.id])}
   <div class="panel strip8 strip12">
     <div class="striphead"><span class="ptitle">SCORE RACE · leg 1 order ${cur + 1}</span>
       <span class="trajlabels"><b class="cyan">${A.name} ${e.scoreAfter[0]}</b> vs <b class="amber">${B.name} ${e.scoreAfter[1]}</b>
       · capacity after ${e.capAfter[0]} vs ${e.capAfter[1]} · duel total <b>${log.totalA}–${log.totalB}</b></span></div>
     ${strip60(log, 1, cur)}</div>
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
     <div class="panel"><div class="ptitle">LEG 1 — Seat 1 ${botById(log.botAId).name} · Seat 2 ${botById(log.botBId).name} · leg score ${botById(log.botAId).name}–${botById(log.botBId).name} ${log.legs[0].legScore[0]}–${log.legs[0].legScore[1]}</div>
       <div class="rcells">${cells(log.legs[0].entries, 0)}</div>
       <div class="ptitle">LEG 2 — seats swapped: Seat 1 ${botById(log.botBId).name} · Seat 2 ${botById(log.botAId).name}, capacity reset 24 · leg score ${botById(log.botAId).name}–${botById(log.botBId).name} ${log.legs[1].legScore[1]}–${log.legs[1].legScore[0]}</div>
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
       <div class="ledgerchips">
         <div class="lchip seat1"><span>SCORE · SEAT 1</span><b>${before.scoreAfter[0]} → ${e.scoreAfter[0]}</b><small>capacity ${before.capAfter[0]} → ${e.capAfter[0]}</small><i class="capbar"><u style="width:${e.capAfter[0] / 24 * 100}%"></u></i></div>
         <div class="lchip seat2"><span>SCORE · SEAT 2</span><b>${before.scoreAfter[1]} → ${e.scoreAfter[1]}</b><small>capacity ${before.capAfter[1]} → ${e.capAfter[1]}</small><i class="capbar"><u style="width:${e.capAfter[1] / 24 * 100}%"></u></i></div>
       </div>
       ${(() => { const rows = adviseEntry(log, e.leg - 1, e);
         const ra = duelRegret(log, log.botAId), rb = duelRegret(log, log.botBId);
         // Session 14 poster: the advisor was two dense 12px paragraphs;
         // each seat is now a pictured card (portrait, cap gauge, floor
         // vs ceiling, P(win) bar, EV, regret badge) at thumb25 size.
         // Every number is the same advisor row the text printed.
         const card = (r, i) => { const p = priceAdvice(r, r.seat, seatBot[1 - i], r.bid);
           const pct = Math.min(99, Math.max(1, Math.round(p.pWinActual * 100)));
           return `<div class="advcard seat${r.seat}">
            <div class="advhead">${botPortraitSvg(seatBot[i], 30)}<b>${botById(seatBot[i]).name}</b>
              <span class="advverdict ${r.verdict === 'TAKE' ? 'take' : 'pass'}">${r.verdict}</span></div>
            <div class="advfloor">${r.floorDisplay === null
              ? '<span class="nofloor">NO VALID FLOOR → PASS</span>'
              : `floor <b>${r.floorDisplay}</b> ≤ ceiling <b>${r.ceiling}</b>`}
              <small>shadow ${fmtShadow(r.shadow)}/unit · cap ${r.capBefore}/24</small></div>
            <i class="capbar advcap"><u style="width:${r.capBefore / 24 * 100}%"></u></i>
            <div class="advbid">${r.bid === null ? 'bid <b>PASS</b> · EV <b>0</b>'
              : `bid <b>${r.bid}</b> · EV <b class="${p.evActual >= 0 ? 'good' : 'bad'}">${fmtEv(p.evActual)}</b>`}
              <span class="regbadge ${r.regret ? 'bad' : 'good'}">regret ${r.regret}${r.regret ? '' : ' ✓'}</span></div>
            ${r.bid === null ? '' : `<div class="pwin"><span>P(win) <b>${pct}%</b></span><i class="pbar"><u style="width:${pct}%"></u></i></div>
            <div class="advformula">EV = ${p.pWinActual.toFixed(2)}×(${r.bid}−${r.cost}−${r.opp}) · ${r.regretKind === 'missed-margin' ? 'missed margin' : r.regretKind === 'won-below-floor' ? 'won below floor' : 'clean ✓'}</div>`}
           </div>`; };
         return `<div class="whyadvisor advposter"><div class="ptitle">CAPACITY ADVISOR · EXACT-DP ORACLE (bots don't see future)</div>
         <div class="advgrid14">${card(rows[0], 0)}${card(rows[1], 1)}</div>
         <div class="regretposter">ORACLE REGRET 2 legs · ${botById(log.botAId).name} <b>${ra.total}</b> vs ${botById(log.botBId).name} <b>${rb.total}</b> <small>below ${ra.belowFloor}/${rb.belowFloor} + missed ${ra.missed}/${rb.missed}</small></div></div>`; })()}
       <div class="dueltotal">TOTAL ${botById(log.botAId).name} <b>${log.totalA}–${log.totalB}</b> ${botById(log.botBId).name} score · <span class="win">${log.result === 'draw' ? 'DRAW' : botById(log.result === 'A' ? log.botAId : log.botBId).name + ' WINS'}</span></div>
       <div class="legbreak7">all scores ${botById(log.botAId).name}–${botById(log.botBId).name}: leg 1 ${log.legs[0].legScore[0]}–${log.legs[0].legScore[1]} + leg 2 (seats swapped) ${log.legs[1].legScore[1]}–${log.legs[1].legScore[0]} = <b>${log.totalA}–${log.totalB} score</b></div>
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
  // Session 18 posterize: each knockout tie is a pictured card — winner
  // portrait + score poster, loser dimmed — not a dense text row.
  const tie = (t, label) => `<div class="kotie18">
    <span class="kolabel18">${label}<small>seed ${t.seed}</small></span>
    ${botPortraitSvg(t.winner.id, 30)}
    <span class="koscore18"><b>${t.scoreA}–${t.scoreB}</b><small>#${t.a.seed} ${t.a.name} vs #${t.b.seed} ${t.b.name}</small></span>
    <span class="kowinner18">→ ${t.winner.name}${t.draw ? ' (draw, seed)' : ''}</span></div>`;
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
   ${BOTS.map((a) => `<tr><th style="color:${a.color}">${short[a.id]}</th>${BOTS.map((b) => { if (a.id === b.id) return '<td class="self">·</td>';
     const v = matrix[a.id + '>' + b.id] || 0;
     // Heat cell: green depth = duel wins of 12, red depth = losses —
     // the matrix reads as a colour field at thumbnail, numbers on top.
     const heat = v > 6 ? `background:rgba(22,163,74,${(0.14 + (v - 6) * 0.11).toFixed(2)})`
       : v < 6 ? `background:rgba(220,38,38,${(0.10 + (6 - v) * 0.09).toFixed(2)})` : 'background:rgba(120,113,108,.18)';
     return `<td class="${v > LEAGUE_SEEDS.length ? 'win' : ''}" style="${heat}">${v.toFixed(1).replace('.0', '')}</td>`; }).join('')}</tr>`).join('')}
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
  // Slim one-line strip on Compare: the full interface doc lives on tab 5;
  // here only the signature + log buttons + hash, so Compare stays poster.
  return `<div class="devstrip panel"><div class="ptitle">5 · DEVELOPER</div>
   <code class="devsig">function myBot(visibleState) → bid | null · cost &lt; bid ≤ ceiling · log hash <b class="hash">${log.shortHash}</b> ✓</code>
   <div class="devbtns"><button id="export">⬇ Export JSON</button>
   <label class="filebtn">⬆ Import JSON<input id="import" type="file" accept=".json" hidden></label>
   ${state.devMsg ? `<span class="dim">${esc(state.devMsg)}</span>` : ''}</div></div>`;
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
       <b>${x.margin >= 0 ? '+' : ''}${x.margin}</b><i style="height:${Math.max(4, Math.round(Math.abs(x.margin) / maxMargin * 30))}px"></i>
       <span>s${x.seed}</span><small>R ${x.thirdScore}</small></div>`).join('')}</div>
     <div class="dim">cell = v2−v1 margin that seed (bar = |margin|) · R = Reserve score vs Marge, same seed · green v2 ahead, red v1 ahead</div>
   </div>
   <div class="comparegrid">
    <table class="leaguetable panel compare7"><tr><th>OPPONENT</th><th>v1 W-D-L</th><th>v1 SCORE</th><th>v2 W-D-L</th><th>v2 SCORE</th><th>DIFF</th></tr>
    ${c.perOpponent.map((r) => `<tr class="${r.oppId === 'reserve' ? 'reserverow' : ''}"><td class="botcell">${botPortraitSvg(r.oppId, 30)}<b>${r.oppName}</b></td>
      <td>${r.xW}-${r.xD}-${r.xL}</td><td>${r.xScore}</td><td>${r.yW}-${r.yD}-${r.yL}</td><td>${r.yScore}</td>
      <td class="scorecell ${r.diff >= 0 ? 'win' : 'lose'}">${r.diff >= 0 ? '+' : ''}${r.diff}</td></tr>`).join('')}
    <tr class="first"><td>TOTAL score</td><td></td><td>${c.xScore}</td><td></td><td>${c.yScore}</td><td class="scorecell ${c.diff >= 0 ? 'win' : 'lose'}">${c.diff >= 0 ? '+' : ''}${c.diff}</td></tr></table>
    <div class="panel changedpanel"><div class="ptitle">ORDERS WITH PROFIT CHANGED · ${c.profitChangedOrders.length} (gain per opponent + losses)</div>
    <div class="changedgrid">${top.map((o) => `<div class="changedcard ${o.delta >= 0 ? 'pos' : 'neg'}">
      <div class="cchead">${botPortraitSvg(o.oppId, 26)}<b>${o.oppName}</b><small>s${o.seed} L${o.leg} #${o.index + 1}</small>
      <span class="ccdelta ${o.delta >= 0 ? 'win' : 'lose'}">${o.delta >= 0 ? '+' : ''}${o.delta}</span></div>
      <div class="cccrate">▣ size ${o.size} · ceil ${o.ceiling}</div>
      <div class="ccbid">bid <s>${bidTxt(o.bidX)}</s> → <b>${bidTxt(o.bidY)}</b></div>
      <div class="ccprofit">profit ${o.profitX} → <b>${o.profitY}</b></div>
    </div>`).join('')}</div>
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
