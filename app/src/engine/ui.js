// DOM overlays: screen changes (the colour wash and the cloud wipe), the child home button (hold), the parent gate
// (hold), the washing line of stickers and photos, the sticker award, and the finale photo (frame + fly to home).
// All pictures come from art.js (renders of the game's own models, or inline SVG): never emoji.
import { store } from './store.js';
import { speech } from './speech.js';
import { setVolume, getVolume, sfx, getMusicVolume, setMusicVolume } from './audio.js';
import { LESSON_LIST, WORLDS } from '../lessons/meta.js';
import { THEMES } from './theme.js';
import { fx, HAND_SVG } from './fx.js';
import { pic, picImg, LOOKS, ARROW, GEAR } from './art.js';

const $ = (sel) => document.querySelector(sel);
const ui = document.getElementById('ui');

// ---------- screen changes ----------
// Going somewhere: a circle of soft colour opens out from the spot she touched until it fills the screen (with the
// game's sticker in the middle, if nextWash() named one), then melts away over the new place. The app starts covered.
const fade = document.createElement('div');
fade.id = 'fade';
fade.className = 'on first';
fade.innerHTML = '<div class="wash"></div><img class="pic" alt="" draggable="false">';
ui.appendChild(fade);
const wash = fade.querySelector('.wash'), washPic = fade.querySelector('.pic');
const CREAM = '#fff3dc';
let covered = true, touch = { x: 0, y: 0, at: -1e9 }, washNext = null;
window.addEventListener('pointerdown', (e) => { touch = { x: e.clientX, y: e.clientY, at: performance.now() }; }, { capture: true, passive: true });
// What the next screen change looks like: { color, pic } (pic: an art.js picture name).
export function nextWash(look) { washNext = look; }
const later = (ms) => new Promise((r) => setTimeout(r, ms));
export function fadeTo(on) {
  if (on) {
    if (covered) return Promise.resolve();
    covered = true;
    const { color = CREAM, pic: name = null } = washNext || {};
    washNext = null;
    const recent = performance.now() - touch.at < 1800;
    const x = recent ? touch.x : innerWidth / 2, y = recent ? touch.y : innerHeight / 2;
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 20;
    Object.assign(wash.style, { left: x - r + 'px', top: y - r + 'px', width: 2 * r + 'px', height: 2 * r + 'px', background: color });
    for (const el of [fade, wash, washPic]) el.getAnimations().forEach((a) => a.cancel());
    washPic.style.display = name ? '' : 'none';
    if (name) washPic.src = pic(name);
    fade.classList.remove('first');
    fade.classList.add('on');
    wash.animate([{ transform: 'scale(.03)' }, { transform: 'scale(1)' }], { duration: 340, easing: 'cubic-bezier(.5,0,.35,1)' });
    if (name) washPic.animate([{ transform: 'translate(-50%,-50%) scale(.3)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1.06)', opacity: 1, offset: 0.7 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }],
      { duration: 340, delay: 60, easing: 'ease-out', fill: 'backwards' });
    return later(350);
  }
  covered = false;
  fx.clearConfetti();
  if (washPic.style.display !== 'none') washPic.animate([{ transform: 'translate(-50%,-50%) scale(1)' }, { transform: 'translate(-50%,-54%) scale(1.12)' }], { duration: 360, easing: 'ease-in', fill: 'forwards' });
  fade.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 360, easing: 'ease-in-out' }).finished.then(() => { if (!covered) fade.classList.remove('on', 'first'); }).catch(() => {});
  return later(320);
}

// World to world: a big soft cloud rolls across in the direction she swiped; the new world is behind it.
// cloudOver(dir) resolves when the screen is covered; cloudAway() lets it roll on and off the other side.
let cloud = null;
const CLOUD_SVG = (() => {
  const side = (x, dx, r0) => Array.from({ length: 8 }, (_, i) => `<circle cx="${x + (i % 2 ? dx : -dx) * 0.3}" cy="${i * 145}" r="${r0 + ((i * 37) % 5) * 9}"/>`).join('');
  return `<svg viewBox="0 0 1600 1000" preserveAspectRatio="none" aria-hidden="true"><g class="back"><rect x="170" y="-10" width="1260" height="1020"/>${side(190, 60, 110)}${side(1410, 60, 110)}</g><g class="front"><rect x="240" y="-10" width="1120" height="1020"/>${side(260, 60, 105)}${side(1340, 60, 105)}</g></svg>`;
})();
export function cloudOver(dir) {
  cloud?.el.remove();
  const el = document.createElement('div');
  el.className = 'cloud-wipe';
  el.innerHTML = CLOUD_SVG;
  if (/^(beach|map|build|dino|snow)-2/.test(document.body.dataset.theme || '')) el.classList.add('night');
  ui.appendChild(el);
  const k = dir === 'left' ? 1 : -1;
  el.animate([{ transform: `translateX(${k * 135}vw)` }, { transform: 'translateX(0)' }], { duration: 430, easing: 'cubic-bezier(.45,.05,.4,1)', fill: 'forwards' });
  const mine = cloud = { el, k };
  setTimeout(() => { if (cloud === mine) cloudAway(); }, 2500); // never left hanging
  return later(430);
}
export function cloudAway() {
  if (!cloud) return;
  const { el, k } = cloud;
  cloud = null;
  el.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-k * 135}vw)` }], { duration: 560, easing: 'cubic-bezier(.5,0,.5,1)', fill: 'forwards' });
  setTimeout(() => el.remove(), 580);
}

// ---------- hold-to-activate helper ----------
function holdButton(el, ms, onDone) {
  let timer = null, start = 0, raf = 0;
  const ring = el.querySelector('.ring');
  const reset = () => { clearTimeout(timer); cancelAnimationFrame(raf); if (ring) ring.style.setProperty('--p', 0); el.classList.remove('holding'); };
  const tick = () => { const p = Math.min(1, (performance.now() - start) / ms); if (ring) ring.style.setProperty('--p', p); if (p < 1) raf = requestAnimationFrame(tick); };
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    start = performance.now();
    el.classList.add('holding');
    tick();
    timer = setTimeout(() => { reset(); onDone(); }, ms);
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(ev, reset);
}

// ---------- home button (child, 0.8 s hold) ----------
const homeBtn = document.createElement('div');
homeBtn.id = 'home-btn';
homeBtn.innerHTML = '<div class="ring"></div>' + picImg('w-dressup');
ui.appendChild(homeBtn);
let onHome = () => {};
holdButton(homeBtn, 800, () => onHome());
export function setHomeHandler(fn) { onHome = fn; }

// ---------- caption: shows what Pip is saying, so a grown-up can read it out and show the move ----------
const cap = document.createElement('div');
cap.id = 'caption';
cap.innerHTML = `<span class="who">${picImg('pip')}</span><span class="txt"></span>`;
ui.appendChild(cap);
const EMOJI = /[\p{Extended_Pictographic}\ufe0f\u200d]/gu; // words only: Pip's picture is the picture
speech.onCaption((text) => {
  if (text) { cap.querySelector('.txt').textContent = text.replace(EMOJI, '').trim(); cap.classList.add('on'); }
  else cap.classList.remove('on');
});

// ---------- level picker (home screen): Level 1 / 2 / 3 for every game ----------
const levels = document.createElement('div');
levels.id = 'levels';
ui.appendChild(levels);
// Each button is a picture of that level's look in the current world (tulip, pumpkin, snowman...), with its number.
let uiWorld = 'meadow';
let onLevel = null;
export function setLevelHandler(fn) { onLevel = fn; }
export function setUiWorld(world) { uiWorld = world; renderLevels(); }
function renderLevels() {
  const cur = store.level();
  const looks = THEMES[uiWorld] || THEMES.meadow;
  levels.innerHTML = '<span class="lbl">Level</span>' + [0, 1, 2].map((l) =>
    `<button data-l="${l}" class="${l === cur ? 'on' : ''}" title="${looks[l].name}">${picImg('l-' + (LOOKS[uiWorld] || LOOKS.meadow)[l])}<b>${l + 1}</b></button>`).join('');
  levels.querySelectorAll('button').forEach((b) => b.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    const l = +b.dataset.l;
    const changed = l !== store.level();
    store.setLevel(l);
    sfx.note(l * 2);
    renderLevels();
    if (changed && onLevel) onLevel(l);
    else speech.say(`Level ${l + 1}!`);
  }));
}
renderLevels();

// ---------- world paging (home screen): swipe or tap the arrows ----------
const arrowL = document.createElement('div');
arrowL.className = 'page-arrow left';
arrowL.innerHTML = ARROW;
const arrowR = document.createElement('div');
arrowR.className = 'page-arrow right';
arrowR.innerHTML = ARROW;
const dots = document.createElement('div');
dots.id = 'page-dots';
ui.append(arrowL, arrowR, dots);
// A big, obvious way back to the world map: the island button sits top-left on every world page (where the house
// button sits inside a game).
const mapBtn = document.createElement('div');
mapBtn.id = 'map-btn';
mapBtn.innerHTML = picImg('w-map');
mapBtn.addEventListener('pointerdown', (e) => { e.stopPropagation(); mapBtn.classList.add('press'); setTimeout(() => mapBtn.classList.remove('press'), 180); onJump('map'); });
ui.append(mapBtn);
let onPage = () => {};
export function setPageHandler(fn) { onPage = fn; }
arrowL.addEventListener('pointerdown', (e) => { e.stopPropagation(); onPage('right'); });
arrowR.addEventListener('pointerdown', (e) => { e.stopPropagation(); onPage('left'); });
// The row of worlds (bottom right): where she is, and a tap jumps straight to another world.
let onJump = () => {};
export function setJumpHandler(fn) { onJump = fn || (() => {}); }
export function renderPages(page) {
  dots.innerHTML = WORLDS.map((w, i) => `<span data-i="${i}" class="${i === page ? 'on' : ''}" title="${w.name}">${picImg('w-' + w.id)}</span>`).join('');
  dots.querySelectorAll('span').forEach((d) => d.addEventListener('pointerdown', (e) => { e.stopPropagation(); onJump(+d.dataset.i); }));
}

// ---------- the washing line (world pages) ----------
// Along the top: one peg per game she has finished in this world, holding the last thing she made there (tap it to
// see it big) with the game's sticker on its corner, or the sticker alone. "×n" counts the stickers. Hidden until the first.
const shelf = document.createElement('div');
shelf.id = 'shelf';
ui.appendChild(shelf);
export function renderShelf(lessons = LESSON_LIST.slice(0, 5), newId = null) {
  shelf.innerHTML = '';
  for (const l of lessons) {
    const url = store.latestCreation(l.id), n = store.stickers(l.id);
    if (!url && n < 1) continue;
    const it = document.createElement('div');
    it.className = 'hang' + (url ? ' photo' : '') + (newId === l.id ? ' new' : '');
    it.dataset.id = l.id;
    it.style.setProperty('--c', l.color);
    if (url) {
      const ph = document.createElement('div');
      ph.className = 'thumb';
      ph.style.backgroundImage = `url(${url})`;
      ph.addEventListener('pointerdown', (e) => { e.stopPropagation(); showPhoto(url, { from: ph }); });
      it.appendChild(ph);
    }
    if (n > 0) {
      const st = document.createElement('div');
      st.className = 'stk';
      st.innerHTML = picImg('toy-' + l.id) + (n > 1 ? `<i>×${n}</i>` : '');
      st.addEventListener('pointerdown', (e) => {
        e.stopPropagation(); sfx.note(LESSON_LIST.indexOf(l));
        st.animate([{ transform: 'none' }, { transform: 'scale(1.18) rotate(-9deg)' }, { transform: 'scale(1.1) rotate(7deg)' }, { transform: 'none' }], { duration: 620, easing: 'ease-in-out' });
      });
      it.appendChild(st);
    }
    it.insertAdjacentHTML('beforeend', '<b class="peg"></b>');
    shelf.appendChild(it);
  }
  shelf.classList.toggle('empty', !shelf.children.length);
}
// The peg of one game (an element), or null: the new photo flies to it.
export function shelfItem(id) { return shelf.querySelector(`.hang[data-id="${id}"]`); }

// ---------- creation photos (docs/SATISFACTION.md E3/E4) ----------
const HOME_XY = () => { const v = Math.min(innerWidth, innerHeight) / 100; return { x: 8.7 * v, y: 8.7 * v }; };
// The finale photo: a soft white frame closes in around the view (0.4 s), holds a moment, then the framed picture
// shrinks into the home button (top-left). Resolves when it has landed (~1.3 s).
export function photoFlash(url) {
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.className = 'snap';
    el.innerHTML = '<div class="flash"></div><div class="frame"></div>';
    ui.appendChild(el);
    ui.classList.add('snapping'); // buttons and caption step out of the picture
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
    setTimeout(() => {
      // the picture itself (4:3) takes the frame's place and shrinks into the home button
      el.classList.add('away');
      ui.classList.remove('snapping');
      if (!url) { setTimeout(() => { el.remove(); resolve(); }, 350); return; }
      const card = document.createElement('div');
      card.className = 'card';
      card.style.backgroundImage = `url(${url})`;
      el.appendChild(card);
      const r = card.getBoundingClientRect(), h = HOME_XY();
      const dx = h.x - (r.left + r.width / 2), dy = h.y - (r.top + r.height / 2);
      card.animate([{ transform: 'translate(0,0) scale(1) rotate(0deg)', opacity: 0.4 }, { transform: 'translate(0,0) scale(1) rotate(-2deg)', opacity: 1, offset: 0.2 },
        { transform: `translate(${dx * 0.4}px, ${dy * 0.3}px) scale(.5) rotate(-4deg)`, offset: 0.55 },
        { transform: `translate(${dx}px, ${dy}px) scale(.06) rotate(-8deg)`, opacity: 0.7 }], { duration: 900, easing: 'cubic-bezier(.5,0,.6,1)', fill: 'forwards' });
      setTimeout(() => { el.remove(); resolve(); }, 930);
    }, 800);
  });
}
// Tap a photo frame: the picture grows to the middle of the screen for 3 s (a tap closes it sooner).
// opts.from: an element or {x, y} to grow out of. Resolves when closed.
let viewer = null;
export function showPhoto(url, { from = null, ms = 3000, line = 'You made this!' } = {}) {
  if (!url) return Promise.resolve();
  if (viewer) viewer.close();
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.className = 'photo-view';
    el.innerHTML = '<div class="pic"></div>';
    const pic = el.querySelector('.pic');
    pic.style.backgroundImage = `url(${url})`;
    let fx0 = innerWidth / 2, fy0 = innerHeight / 2;
    if (from && from.getBoundingClientRect) { const r = from.getBoundingClientRect(); fx0 = r.left + r.width / 2; fy0 = r.top + r.height / 2; }
    else if (from && from.x !== undefined) { fx0 = from.x; fy0 = from.y; }
    ui.appendChild(el);
    const pr = pic.getBoundingClientRect();
    const dx = fx0 - (pr.left + pr.width / 2), dy = fy0 - (pr.top + pr.height / 2);
    pic.animate([{ transform: `translate(${dx}px, ${dy}px) scale(.12) rotate(-6deg)`, opacity: 0.4 }, { transform: 'translate(0,0) scale(1) rotate(-2deg)', opacity: 1 }],
      { duration: 420, easing: 'cubic-bezier(.3,1.3,.5,1)', fill: 'forwards' });
    if (line) speech.say(line);
    let done = false;
    const close = () => {
      if (done) return; done = true;
      if (viewer && viewer.el === el) viewer = null;
      el.classList.add('off');
      pic.animate([{ transform: 'translate(0,0) scale(1) rotate(-2deg)', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) scale(.12) rotate(-6deg)`, opacity: 0 }],
        { duration: 360, easing: 'cubic-bezier(.5,0,.7,1)', fill: 'forwards' });
      setTimeout(() => { el.remove(); resolve(); }, 380);
    };
    viewer = { el, close };
    el.addEventListener('pointerdown', (e) => { e.stopPropagation(); close(); });
    setTimeout(close, ms);
  });
}
// The new photo, back on the world page: it flies from the home-button corner past the middle of the screen (a good
// look at it) to (x, y), its peg on the washing line. Resolves on arrival (~0.9 s).
export function flyPhoto(url, x, y) {
  return new Promise((resolve) => {
    if (!url) { resolve(); return; }
    const el = document.createElement('div');
    el.className = 'photo-fly';
    el.style.backgroundImage = `url(${url})`;
    ui.appendChild(el);
    const h = HOME_XY();
    el.style.left = h.x + 'px'; el.style.top = h.y + 'px';
    const dx = x - h.x, dy = y - h.y;
    const mx = innerWidth / 2 - h.x, my = innerHeight * 0.42 - h.y;
    el.animate([{ transform: 'translate(-50%,-50%) scale(.2) rotate(-10deg)', opacity: 0, easing: 'cubic-bezier(.2,.7,.4,1)' }, { transform: `translate(calc(-50% + ${mx}px), calc(-50% + ${my}px)) scale(1.15) rotate(-3deg)`, opacity: 1, offset: 0.45, easing: 'cubic-bezier(.6,0,.5,1)' },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.36) rotate(0deg)`, opacity: 1 }], { duration: 900, fill: 'forwards' });
    setTimeout(() => { el.remove(); resolve(); }, 900);
  });
}

export function setMode(mode) {
  document.body.dataset.mode = mode === 'home' || mode === 'map' ? mode : 'lesson';
}

// ---------- sticker award ----------
// A clean, short moment: the scene dims a touch, the game's own toy pops in as a die-cut sticker on a soft glow, a few
// sparkles twinkle once and a shine sweeps across it; ~2.6 s later (or on a tap) it flies off to the top-left corner,
// where the washing line starts on the world page.
const SPARKS = [[-19, -10, 1.0, 0.4], [18, -14, 0.8, 0.55], [20, 9, 1.0, 0.75], [-16, 14, 0.7, 0.9]];
// opts.quiet: no sounds at all (games that end quietly, e.g. bedtime); opts.sparkle: false skips the sparkle sound
// (the finale plays its own 3-note resolve instead, so nothing stacks).
export function awardSticker(meta, { quiet = false, sparkle = true } = {}) {
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.className = 'award';
    el.style.setProperty('--c', meta.color);
    el.innerHTML = `<div class="glow"></div><div class="stk-wrap"><div class="sticker">${picImg('toy-' + meta.id)}<i class="shine" style="--m:url(${new URL(pic('toy-' + meta.id), document.baseURI)})"><b></b></i></div>` +
      SPARKS.map(([x, y, k, d]) => `<i class="tw" style="--x:${x}vmin;--y:${y}vmin;--k:${k};--d:${d}s"></i>`).join('') + '</div>';
    if (quiet) el.classList.add('quiet');
    ui.appendChild(el);
    if (!quiet && sparkle) sfx.sparkle && sfx.sparkle();
    let done = false;
    const finish = () => {
      if (done) return; done = true;
      el.classList.add('fly');
      if (!quiet) sfx.swoosh();
      // fly into the top-left corner (the sticker shelf on the home screen / the home button in a game)
      const w = el.querySelector('.stk-wrap');
      const r = w.getBoundingClientRect();
      const v = Math.min(innerWidth, innerHeight) / 100;
      const dx = 8 * v - (r.left + r.width / 2), dy = 8 * v - (r.top + r.height / 2);
      w.animate([{ transform: 'translate(0, 0) scale(1)' }, { transform: `translate(${dx * 0.55}px, ${dy * 0.35 - 4 * v}px) scale(.62)`, offset: 0.45 },
        { transform: `translate(${dx}px, ${dy}px) scale(.16)`, opacity: 0.9 }], { duration: 560, easing: 'cubic-bezier(.5,0,.6,1)', fill: 'forwards' });
      setTimeout(() => { el.remove(); resolve(); }, 580);
    };
    el.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (!quiet) sfx.tap(); finish(); });
    setTimeout(finish, 2600);
  });
}

// ---------- parent menu: a visible gear, top-right. Hold it 1.5 s (so little fingers don't open it by accident) ----------
const corner = document.createElement('div');
corner.id = 'parent-corner';
corner.innerHTML = `<div class="ring"></div><span class="gear">${GEAR}</span><span class="hold">hold</span>`;
ui.appendChild(corner);
holdButton(corner, 1500, () => openParentPanel());

const panel = document.createElement('div');
panel.id = 'parent-panel';
ui.appendChild(panel);
let onReset = () => {};
export function setResetHandler(fn) { onReset = fn; }

function openParentPanel() {
  const st = store.get();
  const row = (l) => {
    const s = st.stats[l.id];
    const last = s ? s.sessions.slice(-4).map((x) => `<i>L${(x.level ?? 0) + 1} <b>${x.firstTry}/${x.rounds}</b></i>`).join('') : '<em>not played yet</em>';
    return `<tr><td>${picImg('toy-' + l.id)}${l.title}</td><td>${store.stickers(l.id) || '–'}</td><td>${s ? s.plays : '–'}</td><td class="last">${last}</td></tr>`;
  };
  const rows = WORLDS.map((w) => `<tr class="world"><th>${picImg('w-' + w.id)}${w.name}</th><th>Stickers</th><th>Plays</th><th>Right first try, latest plays</th></tr>${w.lessons.map(row).join('')}`).join('');
  panel.innerHTML = `
    <div class="card">
      <header><h2>Grown-ups</h2><span class="lv">Playing at <b>Level ${store.level() + 1}</b></span></header>
      <div class="scroll">
        <p class="muted">Change the level with the 1, 2, 3 buttons on the map. Each game follows a topic from the Marble learning taxonomy. “Right first try” counts the rounds solved with no hint and no wrong choice.</p>
        <table>${rows}</table>${store.parentNotes ? store.parentNotes() : ''}
      </div>
      <footer>
        <label>Sounds <input type="range" id="pp-vol" min="0" max="1" step="0.05" value="${getVolume()}"></label>
        <label>Music <input type="range" id="pp-music" min="0" max="1" step="0.05" value="${getMusicVolume()}"></label>
        <div class="btns">
          <button id="pp-close" class="primary">Back to play</button>
          <button id="pp-reset">Reset stickers</button>
          <button id="pp-quit" class="danger">Quit app</button>
          <span class="muted">Ctrl+Shift+Q (Cmd+Shift+Q on a Mac) also quits.</span>
        </div>
      </footer>
    </div>`;
  panel.classList.add('open');
  $('#pp-music').oninput = (e) => { setMusicVolume(+e.target.value); store.update((s) => { s.settings.music = +e.target.value; }); };
  $('#pp-vol').oninput = (e) => { setVolume(+e.target.value); store.update((s) => { s.settings.volume = +e.target.value; }); };
  $('#pp-reset').onclick = (e) => {
    const b = e.currentTarget;
    if (b.dataset.sure) { store.reset(); onReset(); openParentPanel(); return; }
    b.dataset.sure = 1; b.textContent = 'Erase all stickers and photos?'; b.classList.add('danger');
    setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Reset stickers'; b.classList.remove('danger'); } }, 4000);
  };
  $('#pp-close').onclick = () => { panel.classList.remove('open'); };
  $('#pp-quit').onclick = (e) => {
    e.currentTarget.textContent = 'Closing...';
    // the laptop app (main.js) and the tablet app (MainActivity.kt) both watch for this address and close themselves;
    // window.close() alone does nothing on Android
    fetch('quit-app').catch(() => {});
    setTimeout(() => window.close(), 1200);
  };
}
panel.addEventListener('pointerdown', (e) => e.stopPropagation());

// (No bedtime screen: the parent decides when play ends.)
export function checkSleepy() { return false; }

// ---------- 'Go!' badge: it's your turn now ----------
const go = document.createElement('div');
go.id = 'go-badge';
go.innerHTML = '<span class="g">Go!</span><span class="h">' + HAND_SVG + '</span>';
ui.appendChild(go);
let goT = 0;
// side: 'right' (default, under the parent gear), 'left' (under the home button) or 'bottom' (bottom centre), so it never covers a face
export function showGo(side = 'right') {
  clearTimeout(goT);
  go.classList.toggle('left', side === 'left');
  go.classList.toggle('bottom', side === 'bottom');
  go.classList.remove('on'); void go.offsetWidth; go.classList.add('on');
  // silent: the badge is enough (very few sounds)
  goT = setTimeout(() => go.classList.remove('on'), 1300);
}
