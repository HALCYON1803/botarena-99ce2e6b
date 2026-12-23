// arena-ui.js — five real screens driven by duel-engine: Arena live duel,
// Replay from seed, League leaderboard, Version comparison, Developer page.
import { runDuel } from './duel-engine.js';
import { BOTS, botById, BOT_INTERFACE_DOC } from './bot-interface.js';
import { runLeague, compareVersions, LEAGUE_SEEDS } from './league-and-compare.js';
import { exportDuelLogJson, importDuelLogJson, downloadDuelLog } from './duel-log-export-import.js';
import { botPortraitSvg } from './bot-portraits.js';
import { adviseEntry, duelRegret } from './capacity-advisor.js';
import { priceAdvice, bidSample } from './win-probability.js';

const q = new URLSearchParams(location.search);
const state = {
  screen: { 1: 'arena', 2: 'replay', 3: 'league', 4: 'compare' }[q.get('shot')] || 'arena',
  botA: 'taktik-v2', botB: 'marge', seed: '34',
  arenaStep: 14, replayStep: 50, playing: false, timer: null, imported: null, devMsg: '',
};
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const bidTxt = (b) => (b === null ? 'PASS' : b);
const duel = () => state.imported || runDuel(botById(state.botA), botById(state.botB), state.seed);
const botOptions = (sel) => BOTS.map((b) => `<option value="${b.id}" ${b.id === sel ? 'selected' : ''}>${b.name}</option>`).join('');
const pips = (n, total, cls) => Array.from({ length: total }, (_, i) => `<i class="pip ${i < n ? cls : 'off'}"></i>`).join('');
const capTank = (cap, cls) => `<div class="tank" title="capacity ${cap}/24">${pips(cap, 24, cls)}</div><b>${cap}/24 cap</b>`;

function header(log) {
  const tabs = [['arena', '1 ARENA'], ['replay', '2 REPLAY'], ['league', '3 LEAGUE'], ['compare', '4 COMPARE'], ['dev', '5 DEVELOPER']];
  return `<header>
    <div class="logo">BOT<span>ARENA</span></div>
    <div class="tagline">Sealed bids. Lowest valid bid wins.<br>
    <small>30 orders · size 1–5 · ceiling 8–28 · cost 3/unit · 24 cap/leg · tie → Seat 1</small></div>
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
    : winner ? (bid === otherBid ? '★ tie — Seat 1 priority' : '★ lowest valid')
    : bid === otherBid ? 'valid, tied — Seat 1 wins' : 'valid, higher';
  return `<div class="envelope ${winner ? 'winner' : ''} ${valid ? '' : 'invalid'}">
    <div class="envlabel">SEAT ${seat} SEALED BID</div><div class="envbid">${bidTxt(bid)}</div>
    <div class="envnote">${note}</div></div>`;
}
function botCard(bot, seat, score, cap) {
  return `<div class="botcard seat${seat}">
    <div class="seatlabel">SEAT ${seat}${seat === 1 ? ' · tie priority' : ' · challenger'}</div>
    <div class="botflex">${botPortraitSvg(bot.id, 148)}
      <div class="botinfo">
        <div class="botname" style="color:${bot.color}">${bot.name}</div>
        <div class="tactic">${bot.tactic}</div>
        <div class="chips">${bot.chips.map((c) => `<span>${c}</span>`).join('')}</div>
        <div class="scoreposter">${score}<small> pts</small></div>
      </div>
    </div>
    ${capTank(cap, seat === 1 ? 'cyan' : 'amber')}
  </div>`;
}
// End-of-trajectory score labels: tied scores get ONE combined label
// (two labels at the same height used to overprint, e.g. 24 over 24);
// otherwise the labels are pushed apart to a minimum separation.
function endLabels([s1, s2], x, Y) {
  if (s1 === s2) {
    return `<text x="${x + 8}" y="${Y(s1) + 4}" font-size="13" font-weight="900" fill="#e8f2ff">${s1}–${s2} tied</text>`;
  }
  let y1 = Y(s1) - 3, y2 = Y(s2) + 14;
  if (Math.abs(y1 - y2) < 16) { const mid = (y1 + y2) / 2; y1 = mid - 8; y2 = mid + 8; }
  return `<text x="${x + 8}" y="${y1}" font-size="13" font-weight="900" fill="#22d3ee">${s1}</text>
    <text x="${x + 8}" y="${y2}" font-size="13" font-weight="900" fill="#f59e0b">${s2}</text>`;
}
function trajectory(log, upto) {
  // pixel-space viewBox matching the rendered box, so labels are not
  // stretched by preserveAspectRatio="none"
  const entries = log.legs[0].entries.slice(0, upto);
  const maxScore = Math.max(10, ...entries.map((e) => Math.max(e.scoreAfter[0], e.scoreAfter[1])));
  const X = (i) => 16 + (i / 29) * 460, Y = (v) => 42 - (v / maxScore) * 30;
  const pts = (seat) => entries.map((e, i) => `${X(i).toFixed(1)},${Y(e.scoreAfter[seat]).toFixed(1)}`).join(' ');
  const marks = [0, Math.floor((upto - 1) / 2), upto - 1].filter((v, i, a) => a.indexOf(v) === i);
  const dots = marks.map((i) => [0, 1].map((seat) =>
    `<circle cx="${X(i)}" cy="${Y(entries[i].scoreAfter[seat])}" r="3.2" fill="${seat ? '#f59e0b' : '#22d3ee'}" stroke="#0d1c30" stroke-width="1.2"/>`).join('')).join('');
  const labels = marks.map((i) => `<text x="${X(i)}" y="53" font-size="10" fill="#9db8d6" text-anchor="middle">#${i + 1}</text>`).join('');
  return `<svg class="traj" viewBox="0 0 590 56" preserveAspectRatio="none">
    ${[0.25, 0.5, 0.75, 1].map((f) => `<line x1="16" x2="476" y1="${Y(maxScore * f)}" y2="${Y(maxScore * f)}" stroke="#22395c" stroke-width="1"/>`).join('')}
    <polyline points="${pts(0)}" fill="none" stroke="#22d3ee" stroke-width="2.6"/>
    <polyline points="${pts(1)}" fill="none" stroke="#f59e0b" stroke-width="2.6"/>${dots}${labels}
    ${endLabels(entries[upto - 1].scoreAfter, X(upto - 1), Y)}</svg>`;
}
function orderStrip(entries, current) {
  return `<div class="strip">${entries.map((e, i) => `<div class="cell ${e.winnerSeat === 1 ? 'w1' : e.winnerSeat === 2 ? 'w2' : 'wn'} ${i === current ? 'cur' : ''} ${i > current ? 'future' : ''}" title="order ${i + 1}">
    <b>${i + 1}</b><span>${i <= current ? (e.winnerSeat ? '+' + e.profit : '—') : '·'}</span></div>`).join('')}</div>`;
}
function feedRows(entries, upto) {
  return entries.slice(Math.max(0, upto - 3), upto + 1).reverse().map((e) =>
    `<div class="feedrow"><b>#${e.index + 1}</b> size ${e.size} ceil ${e.ceiling} · bids ${bidTxt(e.bid1)} vs ${bidTxt(e.bid2)} →
     <span class="${e.winnerSeat ? 'win' : 'none'}">${e.winnerSeat ? `Seat ${e.winnerSeat} +${e.profit}` : 'nobody'}</span>
     <span class="dim">score ${e.scoreAfter[0]}–${e.scoreAfter[1]}</span></div>`).join('');
}

const fmtShadow = (x) => x.toFixed(2).replace(/0$/, '');
const regretTxt = (r) => r.regretKind === 'won-below-floor'
  ? `won below floor: −${r.regret} vs oracle`
  : r.regretKind === 'missed-margin' ? `missed margin −${r.regret}` : 'regret 0 ✓';
const fmtEv = (x) => (x >= 0 ? '+' : '') + x.toFixed(1);
function advisorPanel(log, legIndex, e, names, ids) {
  const rows = adviseEntry(log, legIndex, e);
  const priced = rows.map((r, i) => priceAdvice(r, r.seat, ids[1 - i], r.bid));
  const cell = (r, name, p) => `<div class="advcell seat${r.seat}">
      <div class="advname">${name} · cap ${r.capBefore} before order</div>
      <div class="advnums"><span class="advshadow">${fmtShadow(r.shadow)}<small> pts/unit shadow</small></span>
      <span class="advfloor">floor bid <b>${r.floor}</b></span>
      <span class="advpwin">P(win) <b>${Math.round(p.pWinActual * 100)}%</b><small> EV ${fmtEv(p.evActual)}</small></span>
      <span class="advverdict ${r.verdict === 'TAKE' ? 'take' : 'pass'}">${r.verdict}</span></div>
      <div class="advregret ${r.regret ? 'bad' : 'good'}">bid ${bidTxt(r.bid)} · ${regretTxt(r)} · <span class="evbest">${p.bestBid === null ? 'no bid has EV&gt;0 — pass' : `EV-best bid ${p.bestBid} (EV ${fmtEv(p.bestEv)})`}</span></div>
    </div>`;
  return `<div class="advisor panel">
    <div class="advhead"><span class="ptitle">CAPACITY ADVISOR · EXACT-DP ORACLE + P(win) EV</span>
    <span class="advformula">shadow=(V(cap)−V(cap−${e.size}))/${e.size} · floor=cost+ceil(opp) · EV=P(win)×(bid−cost−opp) · P(win) vs ${bidSample().samples.toLocaleString('en-US')} league bids</span></div>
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
   <div class="stage">
     ${botCard(A, 1, e.scoreAfter[0], e.capAfter[0])}
     <div class="center">
       <div class="cratewrap"><div class="crate"><div class="tape tapev"></div><div class="tape tapeh"></div>
         <div class="shiplabel"><div class="crate-top">DELIVERY ORDER #${e.index + 1} · FRAGILE BIDS</div>
         <div class="sizepips">${pips(e.size, 5, 'gold')}</div>
         <div class="craterow"><span>SIZE <b>${e.size}</b></span><span class="ceiling">CEILING <b>${e.ceiling}</b></span><span>COST 3×${e.size}=<b>${e.cost}</b></span></div>
         <div class="validrule">valid bid: ${e.cost} &lt; bid ≤ ${e.ceiling} + enough capacity</div></div>
         <div class="stamp">SEALED<br>AUCTION</div>
       </div><div class="conveyor"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div></div>
       <div class="envelopes">${envelope(e.bid1, e.valid1, e.winnerSeat === 1, 1, e.bid2)}<div class="vs">VS</div>${envelope(e.bid2, e.valid2, e.winnerSeat === 2, 2, e.bid1)}</div>
       <div class="verdict">${e.winnerSeat
         ? `Seat ${e.winnerSeat} wins ${e.winnerSeat === 1 ? e.bid1 : e.bid2} ${e.bid1 === e.bid2 ? '= tie, Seat 1 priority' : '< ' + (e.winnerSeat === 1 ? e.bid2 : e.bid1)} · earns ${e.winnerSeat === 1 ? e.bid1 : e.bid2} − ${e.cost} = <b>+${e.profit}</b>`
         : 'No valid bid — order goes to nobody · +0'}</div>
     </div>
     ${botCard(B, 2, e.scoreAfter[1], e.capAfter[1])}
   </div>
   ${advisorPanel(log, 0, e, [A.name, B.name], [A.id, B.id])}
   <div class="bottomgrid">
     <div class="panel"><div class="ptitle">SCORE TRAJECTORY · leg 1</div>${trajectory(log, cur + 1)}
       <div class="dim">cyan Seat 1 ${A.name} ${e.scoreAfter[0]} · amber Seat 2 ${B.name} ${e.scoreAfter[1]} · full duel ${log.totalA}–${log.totalB}</div></div>
     <div class="panel feed"><div class="ptitle">ORDER FEED</div>${feedRows(leg.entries, cur)}</div>
   </div>
   ${orderStrip(leg.entries, cur)}
  </section>`;
}

function replayScreen(log) {
  const flat = [...log.legs[0].entries, ...log.legs[1].entries];
  const cur = Math.max(0, Math.min(59, state.replayStep)), e = flat[cur];
  const seatBot = e.leg === 1 ? [log.botAId, log.botBId] : [log.botBId, log.botAId];
  const before = cur % 30 === 0 ? { scoreAfter: [0, 0], capAfter: [24, 24] } : flat[cur - 1];
  const cells = (legEntries, offset) => legEntries.map((x, i) =>
    `<button class="rcell ${x.winnerSeat === 1 ? 'w1' : x.winnerSeat === 2 ? 'w2' : 'wn'} ${offset + i === cur ? 'cur' : ''}" data-replay="${offset + i}">
     <b>${i + 1}</b><span>${bidTxt(x.bid1)}·${bidTxt(x.bid2)}</span><em>${x.winnerSeat ? '+' + x.profit : '—'}</em></button>`).join('');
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
       <div class="dim">60 order cells pictured · cyan = Seat 1 won · amber = Seat 2 won · grey = nobody · cell = bids + profit</div>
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
         return `<div class="whyadvisor"><div class="ptitle">CAPACITY ADVISOR · EXACT-DP ORACLE (sees remaining orders — bots don't)</div>
         ${rows.map((r, i) => { const p = priceAdvice(r, r.seat, seatBot[1 - i], r.bid);
           return `<div class="whyadvrow"><b>${botById(seatBot[i]).name}</b> cap ${r.capBefore} · shadow <b>${fmtShadow(r.shadow)}</b> · floor <b>${r.floor}</b> <span class="advverdict ${r.verdict === 'TAKE' ? 'take' : 'pass'}">${r.verdict}</span> · bid ${bidTxt(r.bid)} · P(win) <b>${Math.round(p.pWinActual * 100)}%</b> EV <b>${fmtEv(p.evActual)}</b>${p.bestBid === null ? ' · no EV&gt;0' : ` · best ${p.bestBid} (${fmtEv(p.bestEv)})`} · <span class="${r.regret ? 'bad' : 'good'}">${r.regretKind === 'missed-margin' ? `missed −${r.regret}` : r.regretKind === 'won-below-floor' ? `below −${r.regret}` : 'regret 0 ✓'}</span></div>`; }).join('')}
         <div class="regretposter">ORACLE REGRET · 2 legs · ${botById(log.botAId).name} <b>${ra.total}</b> vs ${botById(log.botBId).name} <b>${rb.total}</b> <small>(below ${ra.belowFloor}/${rb.belowFloor} + missed ${ra.missed}/${rb.missed})</small></div></div>`; })()}
       <div class="dueltotal">TOTAL ${botById(log.botAId).name} <b>${log.totalA}–${log.totalB}</b> ${botById(log.botBId).name} · <span class="win">${log.result === 'draw' ? 'DRAW' : botById(log.result === 'A' ? log.botAId : log.botBId).name + ' WINS'}</span></div>
       <div class="dim">leg1 ${log.legs[0].legScore[0]}–${log.legs[0].legScore[1]} + leg2 (swapped) ${log.legs[1].legScore[1]}–${log.legs[1].legScore[0]} = ${log.totalA}–${log.totalB}</div>
     </div>
   </div></section>`;
}

function leagueScreen() {
  const { rows, matrix, seeds } = runLeague();
  const champ = rows[0];
  return `<section class="league">
   <div class="champ panel">${botPortraitSvg(champ.id, 70)}<div><div class="ptitle">LEAGUE CHAMPION</div>
     <div class="champname" style="color:${botById(champ.id).color}">${champ.name}</div>
     <div>${champ.w}W ${champ.d}D ${champ.l}L · <b>${champ.pts} pts</b> · avg score ${champ.avg.toFixed(1)}</div></div>
     <div class="dim right">round-robin: every pair, both seat orders<br>seeds ${seeds.join(', ')} · ${rows[0].duels} duels per bot<br>points: win 3 · draw 1 · loss 0</div></div>
   <div class="leaguegrid">
   <table class="leaguetable panel"><tr><th>#</th><th>BOT</th><th>W</th><th>D</th><th>L</th><th>PTS</th><th>AVG SCORE</th></tr>
   ${rows.map((r, i) => `<tr class="${i === 0 ? 'first' : ''}"><td>${i + 1}</td>
     <td class="botcell">${botPortraitSvg(r.id, 30)}<span><b style="color:${botById(r.id).color}">${r.name}</b><small>${botById(r.id).chips.join(' · ')}</small></span></td>
     <td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td class="pts">${r.pts}</td><td>${r.avg.toFixed(1)}</td></tr>`).join('')}
   </table>
   <div class="panel"><div class="ptitle">HEAD-TO-HEAD · duel wins (draw = ½) vs →</div>
   <table class="matrix"><tr><th></th>${BOTS.map((b) => `<th title="${b.name}">${{ sprint: 'Spr', marge: 'Mar', 'taktik-v1': 'Tkv1', 'taktik-v2': 'Tkv2', 'zufall-fix': 'Zuf', geizhals: 'Gei', waage: 'Waa', endspurt: 'End' }[b.id]}</th>`).join('')}</tr>
   ${BOTS.map((a) => `<tr><th style="color:${a.color}">${a.name}</th>${BOTS.map((b) => a.id === b.id
     ? '<td class="self">·</td>' : `<td class="${(matrix[a.id + '>' + b.id] || 0) >= LEAGUE_SEEDS.length ? 'win' : ''}">${(matrix[a.id + '>' + b.id] || 0).toFixed(1).replace('.0', '')}</td>`).join('')}</tr>`).join('')}
   </table><div class="dim">each pair: ${LEAGUE_SEEDS.length} seeds × 2 seat orders = ${LEAGUE_SEEDS.length * 2} duels · W+D+L = ${rows[0].duels} per bot ✓</div>
   <div class="ptitle avgtitle">AVG SCORE PER DUEL</div>
   ${rows.map((r) => `<div class="avgbar"><span style="color:${botById(r.id).color}">${r.name}</span><i><b style="width:${Math.round((r.avg / champ.avg) * 100)}%;background:${botById(r.id).color}"></b></i><em>${r.avg.toFixed(1)}</em></div>`).join('')}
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
  const top = c.changedOrders.slice(0, 8);
  return `<section class="compare">
   <div class="comparehead panel">
     <div class="vsbots">${botPortraitSvg('taktik-v1', 72)}<div><b class="cyan">Taktik v1</b><small>fixed markup cost+3, cap guard</small><div class="scoreposter">${c.xScore}</div></div>
     <div class="diffposter">v2 − v1<br><b class="${c.diff >= 0 ? 'win' : 'lose'}">${c.diff >= 0 ? '+' : ''}${c.diff} pts</b><small>${c.yPts} vs ${c.xPts} league pts</small></div>
     <div><b class="amber">Taktik v2</b><small>markup by size + endgame dump</small><div class="scoreposter">${c.yScore}</div></div>${botPortraitSvg('taktik-v2', 72)}</div>
     <div class="dim">same 3 opponents · same seeds ${c.seeds.join(', ')} · both seat orders · <b>${c.profitChangedOrders.length} orders with profit changed</b> (Δ≠0 of 540; +${c.bidOnlyChanged} bid-only, profit same) · exact-DP oracle regret v1 <b>${c.xRegret}</b> → v2 <b>${c.yRegret}</b> (${c.yRegret - c.xRegret}) · P(win) EV regret v1 <b>${c.xEvRegret.toFixed(0)}</b> → v2 <b>${c.yEvRegret.toFixed(0)}</b> (${(c.yEvRegret - c.xEvRegret).toFixed(0)})</div>
   </div>
   <div class="comparegrid">
    <table class="leaguetable panel"><tr><th>OPPONENT</th><th>v1 W-D-L</th><th>v1 SCORE</th><th>v2 W-D-L</th><th>v2 SCORE</th><th>DIFF</th></tr>
    ${c.perOpponent.map((r) => `<tr><td class="botcell">${botPortraitSvg(r.oppId, 32)}<b>${r.oppName}</b></td>
      <td>${r.xW}-${r.xD}-${r.xL}</td><td>${r.xScore}</td><td>${r.yW}-${r.yD}-${r.yL}</td><td>${r.yScore}</td>
      <td class="pts ${r.diff >= 0 ? 'win' : 'lose'}">${r.diff >= 0 ? '+' : ''}${r.diff}</td></tr>`).join('')}
    <tr class="first"><td>TOTAL</td><td></td><td>${c.xScore}</td><td></td><td>${c.yScore}</td><td class="pts ${c.diff >= 0 ? 'win' : 'lose'}">${c.diff >= 0 ? '+' : ''}${c.diff}</td></tr></table>
    <div class="panel"><div class="ptitle">ORDERS WITH PROFIT CHANGED · ${c.profitChangedOrders.length} (biggest first)</div>
    ${top.map((o) => `<div class="feedrow changedrow"><b>${o.oppName}</b> s${o.seed} L${o.leg} #${o.index + 1} · size${o.size} ceil${o.ceiling} · bid ${bidTxt(o.bidX)}→<b>${bidTxt(o.bidY)}</b> · profit ${o.profitX}→<b>${o.profitY}</b> <span class="dim">${o.bidX === null ? 'v1 guard pass' : 'markup by size'}</span> <span class="${o.delta >= 0 ? 'win' : 'lose'}">${o.delta >= 0 ? '+' : ''}${o.delta}</span></div>`).join('')}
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
