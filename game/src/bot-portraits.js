// bot-portraits.js — hand-drawn SVG robot portrait per bot: distinct
// silhouette, colour, eyes and accessory, recognisable at 64px and large.
const P = {
  'sprint':    { body: '#0e7490', trim: '#22d3ee', shape: 'slim',  acc: 'cap',    eye: 'dash',  mouth: 'grin' },
  'marge':     { body: '#7e22ce', trim: '#facc15', shape: 'round', acc: 'bow',    eye: 'round', mouth: 'smile' },
  'taktik-v1': { body: '#166534', trim: '#4ade80', shape: 'box',   acc: 'flag',   eye: 'square',mouth: 'flat' },
  'taktik-v2': { body: '#0f766e', trim: '#2dd4bf', shape: 'box',   acc: 'radar',  eye: 'scan',  mouth: 'flat' },
  'zufall-fix':{ body: '#be185d', trim: '#f9a8d4', shape: 'hex',   acc: 'dice',   eye: 'spiral',mouth: 'o' },
  'geizhals':  { body: '#a16207', trim: '#fde047', shape: 'slim',  acc: 'cone',   eye: 'narrow',mouth: 'smirk' },
  'waage':     { body: '#1d4ed8', trim: '#93c5fd', shape: 'round', acc: 'scale',  eye: 'round', mouth: 'flat' },
  'endspurt':  { body: '#c2410c', trim: '#fdba74', shape: 'box',   acc: 'rocket', eye: 'flame', mouth: 'grin' },
};
function bodyPath(shape) {
  if (shape === 'round') return '<ellipse cx="60" cy="78" rx="42" ry="40"/>';
  if (shape === 'hex') return '<polygon points="60,34 100,56 100,100 60,122 20,100 20,56"/>';
  if (shape === 'slim') return '<rect x="34" y="36" width="52" height="84" rx="16"/>';
  return '<rect x="24" y="38" width="72" height="80" rx="12"/>';
}
function eyes(kind, trim) {
  const e = (cx, inner) => `<circle cx="${cx}" cy="72" r="11" fill="#0b1626" stroke="${trim}" stroke-width="3"/>${inner(cx)}`;
  if (kind === 'dash') return e(44, (c) => `<rect x="${c - 6}" y="69" width="12" height="5" rx="2" fill="#fff"/>`) + e(76, (c) => `<rect x="${c - 6}" y="69" width="12" height="5" rx="2" fill="#fff"/>`);
  if (kind === 'square') return `<rect x="34" y="62" width="18" height="18" fill="#0b1626" stroke="${trim}" stroke-width="3"/><rect x="68" y="62" width="18" height="18" fill="#0b1626" stroke="${trim}" stroke-width="3"/><circle cx="43" cy="71" r="4" fill="#fff"/><circle cx="77" cy="71" r="4" fill="#fff"/>`;
  if (kind === 'scan') return e(44, (c) => `<circle cx="${c + 3}" cy="72" r="4" fill="#fff"/>`) + e(76, (c) => `<circle cx="${c + 3}" cy="72" r="4" fill="#fff"/><circle cx="76" cy="72" r="16" fill="none" stroke="${trim}" stroke-width="2" stroke-dasharray="4 4"/>`);
  if (kind === 'spiral') return e(44, (c) => `<circle cx="${c}" cy="72" r="6" fill="none" stroke="#fff" stroke-width="3"/><circle cx="${c}" cy="72" r="2" fill="#fff"/>`) + e(76, (c) => `<circle cx="${c}" cy="72" r="6" fill="none" stroke="#fff" stroke-width="3"/><circle cx="${c}" cy="72" r="2" fill="#fff"/>`);
  if (kind === 'narrow') return `<path d="M32 66 L56 72 L32 78 Z" fill="#0b1626" stroke="${trim}" stroke-width="2"/><path d="M88 66 L64 72 L88 78 Z" fill="#0b1626" stroke="${trim}" stroke-width="2"/>`;
  if (kind === 'flame') return e(44, (c) => `<path d="M${c} 62 q6 8 0 14 q-6 -6 0 -14" fill="#fb923c"/>`) + e(76, (c) => `<path d="M${c} 62 q6 8 0 14 q-6 -6 0 -14" fill="#fb923c"/>`);
  return e(44, (c) => `<circle cx="${c}" cy="72" r="4.5" fill="#fff"/>`) + e(76, (c) => `<circle cx="${c}" cy="72" r="4.5" fill="#fff"/>`);
}
function accessory(kind, trim) {
  switch (kind) {
    case 'cap': return `<path d="M28 44 a32 22 0 0 1 64 0 Z" fill="${trim}"/><rect x="78" y="40" width="34" height="8" rx="4" fill="${trim}"/>`;
    case 'bow': return `<polygon points="60,26 34,12 36,40" fill="${trim}"/><polygon points="60,26 86,12 84,40" fill="${trim}"/><circle cx="60" cy="26" r="7" fill="#fff"/>`;
    case 'flag': return `<rect x="58" y="6" width="4" height="34" fill="#e8f2ff"/><polygon points="62,6 92,13 62,22" fill="${trim}"/>`;
    case 'radar': return `<rect x="58" y="14" width="4" height="26" fill="#e8f2ff"/><circle cx="60" cy="14" r="12" fill="none" stroke="${trim}" stroke-width="4"/><circle cx="60" cy="14" r="4" fill="${trim}"/>`;
    case 'dice': return `<rect x="42" y="2" width="36" height="36" rx="7" fill="#fff" transform="rotate(-10 60 20)"/><circle cx="52" cy="14" r="4" fill="#be185d"/><circle cx="68" cy="26" r="4" fill="#be185d"/><circle cx="52" cy="28" r="4" fill="#0b1626"/>`;
    case 'cone': return `<polygon points="60,0 38,42 82,42" fill="${trim}"/><circle cx="60" cy="4" r="6" fill="#fff"/>`;
    case 'scale': return `<rect x="58" y="8" width="4" height="30" fill="#e8f2ff"/><rect x="18" y="12" width="84" height="5" rx="2" fill="${trim}"/><path d="M24 17 l-9 16 h18 Z" fill="${trim}"/><path d="M96 17 l-9 16 h18 Z" fill="${trim}"/>`;
    case 'rocket': return `<path d="M96 118 q22 -34 6 -62 q-20 22 -18 54 Z" fill="${trim}"/><path d="M92 112 q10 14 2 26 q-12 -10 -8 -24Z" fill="#facc15"/>`;
    default: return '';
  }
}
function mouth(kind) {
  if (kind === 'grin') return '<path d="M44 96 q16 12 32 0 l-4 10 h-24 Z" fill="#fff"/>';
  if (kind === 'smile') return '<path d="M44 94 q16 14 32 0" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>';
  if (kind === 'o') return '<circle cx="60" cy="98" r="7" fill="#0b1626" stroke="#fff" stroke-width="3"/>';
  if (kind === 'smirk') return '<path d="M46 98 q18 4 28 -6" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>';
  return '<rect x="46" y="96" width="28" height="6" rx="3" fill="#fff"/>';
}
export function botPortraitSvg(botId, size = 120) {
  const p = P[botId] || P['taktik-v1'];
  return `<svg viewBox="0 0 120 132" width="${size}" height="${Math.round(size * 1.1)}" role="img" aria-label="${botId}">`
    + `<ellipse cx="60" cy="126" rx="40" ry="6" fill="rgba(0,0,0,.45)"/>`
    + `<path d="M26 84 q-18 10 -14 30" fill="none" stroke="${p.trim}" stroke-width="9" stroke-linecap="round"/>`
    + `<path d="M94 84 q18 10 14 30" fill="none" stroke="${p.trim}" stroke-width="9" stroke-linecap="round"/>`
    + `<g fill="${p.body}" stroke="${p.trim}" stroke-width="4">${bodyPath(p.shape)}</g>`
    + `<rect x="46" y="104" width="28" height="12" rx="4" fill="rgba(255,255,255,.22)" stroke="${p.trim}" stroke-width="2"/>`
    + `<rect x="44" y="118" width="32" height="9" rx="5" fill="${p.trim}"/>`
    + eyes(p.eye, p.trim) + mouth(p.mouth) + accessory(p.acc, p.trim) + '</svg>';
}
