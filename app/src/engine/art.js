// The interface's own artwork: no emoji anywhere, so a button looks the same on every computer.
//  pic(name)    address of a picture rendered from the game's models (tools/ui-icons): 'pip', 'w-<world>', 'w-map',
//               'toy-<game>' (die-cut sticker of the game's toy), 'l-<look>'
//  LOOKS        which little picture stands for each world's level 1 / 2 / 3
//  glyph(text)  inline SVG for a symbol (♪ ♥ ★ ...) in the ink style, or null when the text is really words or a number
export const pic = (name) => `assets/ui/${name}.webp`;
// A picture that isn't there (a game whose sticker hasn't been rendered yet) becomes a gold star, never a broken image.
const NO_PIC = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M50 9l12.5 25.6 28.2 4-20.4 19.8 4.8 28L50 73.2 24.9 86.4l4.8-28L9.3 38.6l28.2-4z" fill="#ffd23f" stroke="#3a2838" stroke-width="6" stroke-linejoin="round"/></svg>')}`;
document.addEventListener('error', (e) => { const m = e.target; if (m.tagName === 'IMG' && m.src.includes('assets/ui/')) m.src = NO_PIC; }, true);
export const picImg = (name, cls = '') => `<img class="${cls}" src="${pic(name)}" alt="" draggable="false">`;

export const LOOKS = {
  meadow: ['tulip', 'pumpkin', 'snow'], beach: ['sun', 'sunset', 'moon'], farm: ['sunflower', 'pumpkin', 'rainbow'],
  dressup: ['sunflower', 'teddy', 'umbrella'], build: ['truck', 'brick', 'torch'], dino: ['fern', 'volcano', 'firefly'],
  snow: ['snowflake', 'sunset', 'aurora'], map: ['sun', 'sunset', 'moon'],
};

const INK = '#3a2838';
const svg = (inner, box = '0 0 100 100') => `<svg viewBox="${box}" width="1em" height="1em" aria-hidden="true"><g stroke="${INK}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round" fill="currentColor">${inner}</g></svg>`;
const fixed = (col, inner) => svg(`<g fill="${col}">${inner}</g>`);
const shine = '<path d="M30 40q3-10 12-13" fill="none" stroke="#fff" stroke-width="6" opacity=".8"/>';

const STAR = '<path d="M50 9l12.5 25.6 28.2 4-20.4 19.8 4.8 28L50 73.2 24.9 86.4l4.8-28L9.3 38.6l28.2-4z"/>';
const SPARK = '<path d="M45 12q5 30 34 36q-29 6-34 36q-5-30-34-36q29-6 34-36z"/><path d="M80 10q2 11 12 13q-10 2-12 13q-2-11-12-13q10-2 12-13z" stroke-width="5"/>';
const HEART = '<path d="M50 87C22 66 11 51 11 34a20 20 0 0 1 39-7a20 20 0 0 1 39 7c0 17-11 32-39 53z"/>' + shine;
const NOTE = '<path d="M44 74V16l32 9v18l-21-6v41z"/><ellipse cx="36" cy="77" rx="19" ry="14" transform="rotate(-18 36 77)"/>';
const NOTES = '<path d="M27 76V22l56-10v55H72V33L38 39v37z"/><ellipse cx="23" cy="78" rx="15" ry="11.5" transform="rotate(-18 23 78)"/><ellipse cx="68" cy="69" rx="15" ry="11.5" transform="rotate(-18 68 69)"/>';
const CLOUD = '<path d="M27 78a18 18 0 0 1-2-35.900a25 25 0 0 1 47-5a20.500 20.500 0 0 1 3 40.900z"/>';
const DROP = '<path d="M50 9c17 25 27 38 27 53a27 27 0 0 1-54 0c0-15 10-28 27-53z"/><path d="M36 62q1 12 11 15" fill="none" stroke="#fff" opacity=".85"/>';
const BANG = '<path d="M39 11h22l-4 47H43z"/><circle cx="50" cy="79" r="10"/>';
const TICK = `<path d="M15 53l24 24 46-51" fill="none" stroke-width="25"/><path d="M15 53l24 24 46-51" fill="none" stroke="currentColor" stroke-width="14"/>`;
const FLAKE = (() => { const arm = '<path d="M50 50V13M50 27l-11-9M50 27l11-9" fill="none"'; return [['stroke-width="16"', ''], ['stroke-width="7"', 'stroke="currentColor"']].map(([w, c]) => [0, 60, 120, 180, 240, 300].map((a) => `<g transform="rotate(${a} 50 50)">${arm} ${w} ${c}/></g>`).join('')).join(''); })();
const PUFF = '<path d="M14 42h42a13 13 0 1 0-12-18M14 58h62a13 13 0 1 1-12 18M22 74h24" fill="none" stroke-width="13"/><path d="M14 42h42a13 13 0 1 0-12-18M14 58h62a13 13 0 1 1-12 18M22 74h24" fill="none" stroke="#fff" stroke-width="5.500"/>';
const POW = '<path d="M50 6l9 21 19-13-3 23 21 4-17 14 14 18-23-1-1 23-17-15-15 17-4-22-23 5 11-20L4 47l22-6-7-22 21 9z"/>';
const PARTY = '<path d="M12 90l17-46 29 29z" fill="#ffd23f"/><path d="M22 63l17 17M27 49l27 27" stroke-width="4"/><circle cx="55" cy="22" r="7" fill="#ff7a9c"/><circle cx="84" cy="52" r="7" fill="#5fd068"/><circle cx="78" cy="20" r="8" fill="#74b8ff"/><path d="M58 47q10-16 24-12" fill="none"/>';
const CROSS = '<path d="M40 14q2 24-24 26M60 14q-2 24 24 26M40 86q2-24-24-26M60 86q-2-24 24-26" fill="none" stroke-width="15"/><path d="M40 14q2 24-24 26M60 14q-2 24 24 26M40 86q2-24-24-26M60 86q-2-24 24-26" fill="none" stroke="#ff5a5a" stroke-width="7"/>';
// little faces for the feelings
const face = (col, inner) => fixed(col, `<circle cx="50" cy="50" r="41"/>${inner}`);
const eyes = `<g fill="${INK}" stroke="none"><circle cx="34" cy="44" r="6.500"/><circle cx="66" cy="44" r="6.500"/></g>`;
const mouth = (d, f = 'none') => `<path d="${d}" fill="${f}"/>`;
const HAPPY = face('#ffd23f', '<path d="M26 45q8-11 16 0M58 45q8-11 16 0" fill="none"/>' + mouth('M29 58h42q-4 21-21 21T29 58z', '#ff7a7a'));
const SAD = face('#8fc4ff', eyes + mouth('M35 72q15-14 30 0') + '<path d="M72 52q9 13 0 17q-9-4 0-17z" fill="#dff1ff" stroke-width="4"/>');
const ANGRY = face('#ff7d6b', eyes + '<path d="M23 29l18 9M77 29l-18 9" fill="none"/>' + mouth('M35 70q15-10 30 0'));
const SCARED = face('#c9b2ff', '<g fill="#fff" stroke-width="4"><circle cx="34" cy="43" r="10"/><circle cx="66" cy="43" r="10"/></g>' + `<g fill="${INK}" stroke="none"><circle cx="34" cy="43" r="4"/><circle cx="66" cy="43" r="4"/></g>` + mouth('M32 71q6-8 12 0t12 0t12 0'));
const YAWN = face('#ffd23f', '<path d="M25 42q8 7 16 0M59 42q8 7 16 0" fill="none"/><ellipse cx="50" cy="67" rx="11" ry="14" fill="#a5485c"/>');

const GLYPHS = { '♪': svg(NOTE), '♩': svg(NOTE), '♫': svg(NOTES), '♬': svg(NOTES), '♥': svg(HEART), '★': svg(STAR), '⭐': fixed('#ffd23f', STAR), '✨': fixed('#ffe27a', SPARK),
  '☁': svg(CLOUD), '❄': svg(FLAKE), '✓': svg(TICK), '💧': fixed('#74b8ff', DROP), '❗': svg(BANG), '💢': svg(CROSS), '💨': svg(PUFF), '💥': fixed('#ffb13d', POW), '🎉': svg(PARTY),
  '😊': HAPPY, '😢': SAD, '😠': ANGRY, '😨': SCARED, '🥱': YAWN };
export const glyph = (text) => GLYPHS[String(text).replace(/\ufe0f/g, '')] || null;

// button line art
export const ARROW = `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M38 22l30 28-30 28" fill="none" stroke="currentColor" stroke-width="17" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
export const GEAR = (() => {
  let d = '';
  const n = 8;
  for (let i = 0; i < n; i++) for (const [da, r] of [[-0.27, 30], [-0.17, 43], [0.17, 43], [0.27, 30]]) {
    const a = (i / n) * Math.PI * 2 + da;
    d += `${d ? 'L' : 'M'}${(50 + Math.sin(a) * r).toFixed(1)} ${(50 - Math.cos(a) * r).toFixed(1)}`;
  }
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="${d}z" fill="#b9c3d6" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/><circle cx="50" cy="50" r="13" fill="#fff8ec" stroke="${INK}" stroke-width="6"/></svg>`;
})();
