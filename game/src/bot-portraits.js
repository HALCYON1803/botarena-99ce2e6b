// bot-portraits.js — hand-drawn full-body SVG robot per bot: head, torso,
// one arm raised holding the sealed envelope, legs or wheels, distinct
// silhouette, colour, eyes and accessory. Geizhals is a piggy-safe robot.
const P = {
  'sprint':    { body: '#0e7490', dark: '#155e75', trim: '#22d3ee', shape: 'slim',  acc: 'cap',    eye: 'dash',  mouth: 'grin',  feet: 'wheels' },
  'marge':     { body: '#7e22ce', dark: '#581c87', trim: '#facc15', shape: 'round', acc: 'bow',    eye: 'round', mouth: 'smile', feet: 'heels' },
  'taktik-v1': { body: '#166534', dark: '#14532d', trim: '#4ade80', shape: 'box',   acc: 'flag',   eye: 'square',mouth: 'flat',  feet: 'boots' },
  'taktik-v2': { body: '#0f766e', dark: '#134e4a', trim: '#2dd4bf', shape: 'box',   acc: 'radar',  eye: 'scan',  mouth: 'flat',  feet: 'boots' }, // determined brows (scan)
  'zufall-fix':{ body: '#be185d', dark: '#831843', trim: '#f9a8d4', shape: 'hex',   acc: 'dice',   eye: 'spiral',mouth: 'o',     feet: 'wheels' },
  'geizhals':  { body: '#a16207', dark: '#713f12', trim: '#fde047', shape: 'safe',  acc: 'coin',   eye: 'narrow',mouth: 'smirk', feet: 'boots' },
  'waage':     { body: '#1d4ed8', dark: '#1e3a8a', trim: '#93c5fd', shape: 'round', acc: 'scale',  eye: 'round', mouth: 'flat',  feet: 'boots' },
  'endspurt':  { body: '#c2410c', dark: '#7c2d12', trim: '#fdba74', shape: 'box',   acc: 'rocket', eye: 'flame', mouth: 'grin',  feet: 'wheels' },
  'reserve':   { body: '#334155', dark: '#0f172a', trim: '#f8fafc', shape: 'tank',  acc: 'gauge',  eye: 'narrow',mouth: 'flat',  feet: 'boots' },
  'orakel':    { body: '#5b21b6', dark: '#3b1478', trim: '#c4b5fd', shape: 'round', acc: 'oracle', eye: 'oracle', mouth: 'o',     feet: 'boots' },
  'spiegel':   { body: '#0369a1', dark: '#0c4a6e', trim: '#bae6fd', shape: 'slim',  acc: 'mirror', eye: 'round', mouth: 'smile', feet: 'wheels' },
  'blitz':     { body: '#b45309', dark: '#78350f', trim: '#fde047', shape: 'hex',   acc: 'bolt',   eye: 'flame', mouth: 'grin',  feet: 'wheels' },
};
function headPath(shape) {
  if (shape === 'round') return '<ellipse cx="60" cy="52" rx="34" ry="30"/>';
  if (shape === 'hex') return '<polygon points="60,20 92,38 92,70 60,86 28,70 28,38"/>';
  if (shape === 'slim') return '<rect x="34" y="22" width="52" height="58" rx="15"/>';
  return '<rect x="27" y="24" width="66" height="56" rx="11"/>';
}
function eyes(kind, trim) {
  const e = (cx, inner) => `<circle cx="${cx}" cy="52" r="10" fill="#0b1626" stroke="${trim}" stroke-width="3"/>${inner(cx)}`;
  if (kind === 'dash') return e(45, (c) => `<rect x="${c - 6}" y="49" width="12" height="5" rx="2" fill="#fff"/>`) + e(75, (c) => `<rect x="${c - 6}" y="49" width="12" height="5" rx="2" fill="#fff"/>`);
  if (kind === 'square') return `<rect x="35" y="43" width="17" height="17" fill="#0b1626" stroke="${trim}" stroke-width="3"/><rect x="68" y="43" width="17" height="17" fill="#0b1626" stroke="${trim}" stroke-width="3"/><circle cx="43" cy="51" r="4" fill="#fff"/><circle cx="76" cy="51" r="4" fill="#fff"/>`;
  // scan = Taktik v2: pupils locked on the crate, brows angled in —
  // the determined challenger. oracle = Orakel: wide violet irises,
  // raised arc brows, lashes — calm, already seen the future bids.
  if (kind === 'scan') return e(45, (c) => `<circle cx="${c + 3}" cy="52" r="4" fill="#fff"/>`) + e(75, (c) => `<circle cx="${c + 3}" cy="52" r="4" fill="#fff"/><circle cx="75" cy="52" r="15" fill="none" stroke="${trim}" stroke-width="2" stroke-dasharray="4 4"/>`)
    + `<path d="M33 36 L56 43 M87 36 L64 43" stroke="#0b1626" stroke-width="6" stroke-linecap="round"/>`;
  if (kind === 'oracle') return e(45, (c) => `<circle cx="${c}" cy="52" r="6.5" fill="#7c3aed"/><circle cx="${c - 2}" cy="49" r="2.4" fill="#fff"/>`)
    + e(75, (c) => `<circle cx="${c}" cy="52" r="6.5" fill="#7c3aed"/><circle cx="${c - 2}" cy="49" r="2.4" fill="#fff"/>`)
    + `<path d="M33 38 q12 -8 24 -2 M63 36 q12 -6 24 2" fill="none" stroke="#0b1626" stroke-width="5" stroke-linecap="round"/>`
    + `<path d="M34 44 l-6 -4 M86 44 l6 -4" stroke="#0b1626" stroke-width="4" stroke-linecap="round"/>`;
  if (kind === 'spiral') return e(45, (c) => `<circle cx="${c}" cy="52" r="6" fill="none" stroke="#fff" stroke-width="3"/><circle cx="${c}" cy="52" r="2" fill="#fff"/>`) + e(75, (c) => `<circle cx="${c}" cy="52" r="6" fill="none" stroke="#fff" stroke-width="3"/><circle cx="${c}" cy="52" r="2" fill="#fff"/>`);
  if (kind === 'flame') return e(45, (c) => `<path d="M${c} 42 q6 8 0 14 q-6 -6 0 -14" fill="#fb923c"/>`) + e(75, (c) => `<path d="M${c} 42 q6 8 0 14 q-6 -6 0 -14" fill="#fb923c"/>`);
  return e(45, (c) => `<circle cx="${c}" cy="52" r="4.5" fill="#fff"/>`) + e(75, (c) => `<circle cx="${c}" cy="52" r="4.5" fill="#fff"/>`);
}
function accessory(kind, trim) {
  switch (kind) {
    case 'cap': return `<path d="M30 32 a30 20 0 0 1 60 0 Z" fill="${trim}"/><rect x="76" y="28" width="36" height="8" rx="4" fill="${trim}"/>`;
    case 'bow': return `<polygon points="60,18 34,4 36,32" fill="${trim}"/><polygon points="60,18 86,4 84,32" fill="${trim}"/><circle cx="60" cy="18" r="7" fill="#fff"/>`;
    case 'flag': return `<rect x="58" y="0" width="4" height="28" fill="#e8f2ff"/><polygon points="62,0 94,7 62,16" fill="${trim}"/>`;
    case 'radar': return `<rect x="58" y="8" width="4" height="20" fill="#e8f2ff"/><circle cx="60" cy="10" r="11" fill="none" stroke="${trim}" stroke-width="4"/><circle cx="60" cy="10" r="4" fill="${trim}"/>`;
    case 'dice': return `<rect x="43" y="0" width="34" height="34" rx="7" fill="#fff" transform="rotate(-10 60 17)"/><circle cx="52" cy="11" r="4" fill="#be185d"/><circle cx="68" cy="23" r="4" fill="#be185d"/><circle cx="52" cy="25" r="4" fill="#0b1626"/>`;
    case 'scale': return `<rect x="58" y="4" width="4" height="24" fill="#e8f2ff"/><rect x="16" y="8" width="88" height="5" rx="2" fill="${trim}"/><path d="M22 13 l-9 16 h18 Z" fill="${trim}"/><path d="M98 13 l-9 16 h18 Z" fill="${trim}"/>`;
    case 'rocket': return `<path d="M98 128 q24 -38 6 -70 q-22 24 -20 60 Z" fill="${trim}"/><path d="M94 122 q11 16 2 30 q-13 -11 -9 -27Z" fill="#facc15"/>`;
    case 'oracle': return `<circle cx="60" cy="8" r="13" fill="#ede9fe" stroke="${trim}" stroke-width="4"/><circle cx="60" cy="8" r="6" fill="#7c3aed"/><circle cx="60" cy="8" r="2.4" fill="#fff"/><path d="M60 21 v7" stroke="${trim}" stroke-width="5"/>`;
    case 'mirror': return `<rect x="86" y="-2" width="30" height="42" rx="14" fill="#e0f2fe" stroke="${trim}" stroke-width="4" transform="rotate(12 101 19)"/><path d="M94 6 l14 26 M104 2 l12 22" stroke="#7dd3fc" stroke-width="4" stroke-linecap="round"/>`;
    case 'bolt': return `<polygon points="68,-4 44,26 60,26 50,48 80,14 63,14" fill="#fde047" stroke="#92400e" stroke-width="3"/>`;
    default: return '';
  }
}
function mouth(kind) {
  if (kind === 'grin') return '<path d="M45 68 q15 11 30 0 l-4 9 h-22 Z" fill="#fff"/>';
  if (kind === 'smile') return '<path d="M45 67 q15 13 30 0" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>';
  if (kind === 'o') return '<circle cx="60" cy="70" r="7" fill="#0b1626" stroke="#fff" stroke-width="3"/>';
  return '<rect x="47" y="68" width="26" height="6" rx="3" fill="#fff"/>';
}
function legs(feet, p) {
  if (feet === 'wheels') return `<rect x="42" y="128" width="9" height="18" rx="4" fill="${p.dark}"/><rect x="69" y="128" width="9" height="18" rx="4" fill="${p.dark}"/>`
    + `<circle cx="42" cy="156" r="13" fill="#0b1626" stroke="${p.trim}" stroke-width="5"/><circle cx="78" cy="156" r="13" fill="#0b1626" stroke="${p.trim}" stroke-width="5"/>`
    + `<circle cx="42" cy="156" r="4" fill="#fff"/><circle cx="78" cy="156" r="4" fill="#fff"/>`;
  if (feet === 'heels') return `<path d="M46 128 l-4 26 h18 l-6 -26Z" fill="${p.dark}"/><path d="M74 128 l4 26 h-18 l6 -26Z" fill="${p.dark}"/>`
    + `<path d="M34 154 h30 l4 8 H34Z" fill="${p.trim}"/><path d="M86 154 H56 l-4 8 h34Z" fill="${p.trim}"/>`;
  return `<rect x="40" y="128" width="13" height="26" rx="5" fill="${p.dark}"/><rect x="67" y="128" width="13" height="26" rx="5" fill="${p.dark}"/>`
    + `<path d="M34 152 h26 v10 H30 q0 -10 4 -10Z" fill="${p.trim}"/><path d="M86 152 H60 v10 h30 q0 -10 -4 -10Z" fill="${p.trim}"/>`;
}
function safeBody(p) {
  // Geizhals: a piggy-safe — round vault door with dial, coin slot + coin,
  // pig ears and snout, stubby arms, one clutching a coin bag.
  return `<polygon points="34,34 24,10 48,22" fill="${p.body}" stroke="${p.trim}" stroke-width="4"/>`
    + `<polygon points="86,34 96,10 72,22" fill="${p.body}" stroke="${p.trim}" stroke-width="4"/>`
    + `<rect x="24" y="30" width="72" height="102" rx="20" fill="${p.body}" stroke="${p.trim}" stroke-width="4"/>`
    + `<polygon points="30,38 58,32 44,126 28,120" fill="rgba(255,255,255,.16)"/>`
    + `<rect x="46" y="20" width="28" height="7" rx="3" fill="#0b1626"/>`
    + `<circle cx="60" cy="14" r="11" fill="#facc15" stroke="#a16207" stroke-width="3"/><text x="60" y="19" font-size="13" font-weight="900" text-anchor="middle" fill="#713f12">¢</text>`
    + `<path d="M36 52 L54 58 L36 64Z" fill="#0b1626"/><path d="M84 52 L66 58 L84 64Z" fill="#0b1626"/>`
    + `<ellipse cx="60" cy="76" rx="13" ry="9" fill="#f9a8d4" stroke="${p.trim}" stroke-width="3"/><circle cx="55" cy="76" r="2.6" fill="#713f12"/><circle cx="65" cy="76" r="2.6" fill="#713f12"/>`
    + `<circle cx="60" cy="106" r="19" fill="${p.dark}" stroke="${p.trim}" stroke-width="4"/>`
    + `<circle cx="60" cy="106" r="7" fill="none" stroke="#fde047" stroke-width="4"/>`
    + `<path d="M60 90 v9 M60 113 v9 M44 106 h9 M67 106 h9" stroke="#fde047" stroke-width="4" stroke-linecap="round"/>`
    + `<path d="M26 92 q-20 8 -16 30" fill="none" stroke="${p.trim}" stroke-width="10" stroke-linecap="round"/>`
    + `<path d="M94 88 q20 -16 14 -38" fill="none" stroke="${p.trim}" stroke-width="10" stroke-linecap="round"/>`
    + `<g transform="rotate(14 108 42)"><rect x="94" y="30" width="28" height="20" rx="3" fill="#fdf6e3" stroke="#b39b5e" stroke-width="3"/><path d="M94 32 l14 11 l14 -11" fill="none" stroke="#b39b5e" stroke-width="3"/></g>`;
}
function tankBody(p) {
  // Reserve: a walking capacity tank — domed cylinder, a vertical gauge
  // window with lit pips (the capacity it refuses to spend), a red reserve
  // band, padlock on the valve, hose arm raised holding the envelope.
  const pips = [0, 1, 2, 3, 4, 5].map((i) =>
    `<rect x="82" y="${118 - i * 11}" width="12" height="8" rx="2" fill="${i < 4 ? '#4ade80' : '#1e293b'}" stroke="#0f172a" stroke-width="1.5"/>`).join('');
  return `<path d="M34 44 a26 26 0 0 1 52 0 l0 88 a10 10 0 0 1 -10 10 l-32 0 a10 10 0 0 1 -10 -10 Z" fill="${p.body}" stroke="${p.trim}" stroke-width="4"/>`
    + `<polygon points="40,34 54,26 46,136 36,132" fill="rgba(255,255,255,.18)"/>`
    + `<rect x="32" y="96" width="56" height="12" fill="#dc2626"/>`
    + `<text x="60" y="106" font-size="9.5" font-weight="900" letter-spacing="1" text-anchor="middle" fill="#fff">RESERVE</text>`
    + `<circle cx="48" cy="56" r="9" fill="#0b1626" stroke="${p.trim}" stroke-width="3"/><circle cx="72" cy="56" r="9" fill="#0b1626" stroke="${p.trim}" stroke-width="3"/>`
    + `<path d="M41 53 h14 M65 53 h14" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`
    + `<rect x="50" y="72" width="20" height="6" rx="3" fill="#fff"/>`
    + `<rect x="79" y="44" width="18" height="86" rx="6" fill="#0b1626" stroke="${p.trim}" stroke-width="3"/>${pips}`
    + `<circle cx="60" cy="122" r="9" fill="#facc15" stroke="#92400e" stroke-width="3"/><rect x="56" y="119" width="8" height="8" rx="2" fill="#92400e"/><path d="M55 119 a5 5 0 0 1 10 0" fill="none" stroke="#92400e" stroke-width="3"/>`
    + `<rect x="54" y="8" width="12" height="14" rx="3" fill="${p.dark}" stroke="${p.trim}" stroke-width="3"/><circle cx="60" cy="8" r="7" fill="none" stroke="#dc2626" stroke-width="4"/>`
    + `<path d="M34 92 q-22 10 -18 34" fill="none" stroke="${p.trim}" stroke-width="10" stroke-linecap="round"/>`
    + `<path d="M92 84 q20 -14 16 -40" fill="none" stroke="${p.trim}" stroke-width="10" stroke-linecap="round"/>`
    + `<g transform="rotate(14 106 36)"><rect x="90" y="24" width="32" height="22" rx="3" fill="#fdf6e3" stroke="#b39b5e" stroke-width="3"/><path d="M90 26 l16 12 l16 -12" fill="none" stroke="#b39b5e" stroke-width="3"/><circle cx="106" cy="37" r="5" fill="#dc2626"/></g>`;
}
export function botPortraitSvg(botId, size = 150) {
  const p = P[botId] || P['taktik-v1'];
  const inner = p.shape === 'safe' ? safeBody(p) : p.shape === 'tank' ? tankBody(p)
    : `<path d="M34 96 q-22 14 -16 38" fill="none" stroke="${p.trim}" stroke-width="11" stroke-linecap="round"/>`
      + `<circle cx="17" cy="138" r="8" fill="${p.dark}" stroke="${p.trim}" stroke-width="3"/>`
      // raised bidding arm holding the sealed envelope
      + `<path d="M86 94 q24 -18 20 -44" fill="none" stroke="${p.trim}" stroke-width="11" stroke-linecap="round"/>`
      + `<circle cx="106" cy="48" r="8" fill="${p.dark}" stroke="${p.trim}" stroke-width="3"/>`
      + `<g transform="rotate(14 104 34)"><rect x="88" y="22" width="34" height="24" rx="3" fill="#fdf6e3" stroke="#b39b5e" stroke-width="3"/><path d="M88 24 l17 13 l17 -13" fill="none" stroke="#b39b5e" stroke-width="3"/><circle cx="105" cy="36" r="5" fill="#dc2626"/></g>`
      // torso with chest gauge + belt
      + `<path d="M38 84 h44 l8 50 H30Z" fill="${p.body}" stroke="${p.trim}" stroke-width="4"/>`
      + `<polygon points="42,88 60,86 50,130 36,128" fill="rgba(255,255,255,.16)"/>`
      + `<rect x="46" y="96" width="28" height="18" rx="4" fill="#0b1626" stroke="${p.trim}" stroke-width="3"/>`
      + `<path d="M50 110 l7 -9 l5 5 l8 -8" fill="none" stroke="${p.trim}" stroke-width="3" stroke-linecap="round"/>`
      + `<rect x="32" y="122" width="56" height="10" rx="4" fill="${p.dark}" stroke="${p.trim}" stroke-width="2"/><rect x="53" y="123" width="14" height="8" rx="2" fill="#facc15"/>`
      // head
      + `<rect x="52" y="78" width="16" height="10" fill="${p.dark}"/>`
      + `<g fill="${p.body}" stroke="${p.trim}" stroke-width="4">${headPath(p.shape)}</g>`
      + `<polygon points="34,30 52,26 42,76 30,72" fill="rgba(255,255,255,.15)"/>`
      + eyes(p.eye, p.trim) + mouth(p.mouth) + accessory(p.acc, p.trim);
  // Shading pass: warm key-light gradient wash, rim light on the crate
  // side, and fine hatch texture so the cast reads painted, not flat
  // vector. Overlays are pointer-free shapes above the body, below eyes
  // would need layering inside each body — a soft low-alpha wash keeps
  // faces readable at every size.
  // Session 15 painterly pass: the cast was flat vector fills with one
  // wash. Layered now — cast shadow mass on the shadow side, warm key
  // specular streaks on head/torso, rim light on the crate side, panel
  // seams + rivets, arm segment rings, hatch texture in the shadow
  // mass, and a soft envelope shadow. All low-alpha so eyes/mouth and
  // the silhouette stay readable at thumb25 and grayscale.
  // Session 16: at 266px tall the wash rectangles showed hard edges
  // against the warehouse. Both gradients now fade to zero at the
  // frame edge (key light radial falloff, shadow mass capped lower),
  // so only the body carries the shading, no visible box.
  const shade = `<defs><radialGradient id="key-${botId}" cx="30%" cy="16%" r="88%">`
    + `<stop offset="0%" stop-color="#fff7dd" stop-opacity=".40"/>`
    + `<stop offset="52%" stop-color="#fff7dd" stop-opacity="0"/>`
    + `<stop offset="82%" stop-color="#1a0f05" stop-opacity=".10"/>`
    + `<stop offset="100%" stop-color="#1a0f05" stop-opacity="0"/></radialGradient>`
    + `<linearGradient id="mass-${botId}" x1="0" y1="0" x2="1" y2="0">`
    + `<stop offset="55%" stop-color="#120a04" stop-opacity="0"/>`
    + `<stop offset="88%" stop-color="#120a04" stop-opacity=".22"/>`
    + `<stop offset="100%" stop-color="#120a04" stop-opacity=".06"/></linearGradient></defs>`
    + `<rect x="2" y="0" width="122" height="168" fill="url(#key-${botId})"/>`
    + `<rect x="2" y="0" width="122" height="168" fill="url(#mass-${botId})"/>`
    // specular streaks: head dome + torso shoulder, key light upper-left
    + `<path d="M36 34 q10 -9 24 -8" fill="none" stroke="rgba(255,250,230,.75)" stroke-width="5" stroke-linecap="round"/>`
    + `<path d="M40 92 q8 -5 18 -4" fill="none" stroke="rgba(255,250,230,.5)" stroke-width="4" stroke-linecap="round"/>`
    // face plate shadow under the eyes + cheek masses
    + `<ellipse cx="60" cy="66" rx="26" ry="13" fill="rgba(10,6,20,.20)"/>`
    + `<ellipse cx="38" cy="62" rx="7" ry="5" fill="rgba(255,160,140,.35)"/>`
    + `<ellipse cx="82" cy="62" rx="7" ry="5" fill="rgba(255,160,140,.22)"/>`
    // panel seams + rivets on the torso
    + `<path d="M36 96 h48 M38 118 h44" stroke="rgba(0,0,0,.30)" stroke-width="2.2"/>`
    + `<circle cx="40" cy="92" r="2.2" fill="rgba(255,255,255,.55)"/><circle cx="80" cy="92" r="2.2" fill="rgba(255,255,255,.4)"/>`
    + `<circle cx="40" cy="128" r="2.2" fill="rgba(0,0,0,.4)"/><circle cx="80" cy="128" r="2.2" fill="rgba(0,0,0,.45)"/>`
    // arm segment rings (raised bidding arm + resting arm)
    + `<path d="M94 78 l9 5 M99 64 l9 4" stroke="rgba(0,0,0,.35)" stroke-width="3" stroke-linecap="round"/>`
    + `<path d="M26 108 l9 4 M22 122 l9 4" stroke="rgba(0,0,0,.30)" stroke-width="3" stroke-linecap="round"/>`
    // rim light on the crate side + hatch in the shadow mass
    + `<path d="M96 30 q14 40 4 96" fill="none" stroke="${p.trim}" stroke-width="7" stroke-linecap="round" opacity=".8"/>`
    + `<path d="M24 34 q-8 44 2 92" fill="none" stroke="rgba(255,244,214,.55)" stroke-width="5" stroke-linecap="round"/>`
    + `<path d="M88 104 l10 6 M86 114 l10 6 M86 124 l9 5" stroke="rgba(0,0,0,.30)" stroke-width="2.2" stroke-linecap="round"/>`
    + `<path d="M24 118 l14 8 M22 128 l14 8 M24 138 l12 7" stroke="rgba(0,0,0,.28)" stroke-width="2.4" stroke-linecap="round"/>`;
  return `<svg viewBox="0 0 126 176" width="${size}" height="${Math.round(size * 1.4)}" role="img" aria-label="${botId}">`
    // grounded: wide soft cast shadow + dark contact core under the feet
    + `<ellipse cx="62" cy="171" rx="54" ry="7" fill="rgba(61,36,12,.38)"/>`
    + `<ellipse cx="60" cy="170" rx="40" ry="5" fill="rgba(30,16,4,.55)"/>`
    + inner + shade + legs(p.feet, p) + '</svg>';
}
