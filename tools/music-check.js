// Music corner: can she hear the loop she just made? Plays the real game with real touches (never seen, never heard),
// records what really leaves the game, and measures it. Exit code 1 if anything fails.
//
//   tools/slot.sh node_modules/.bin/electron tools/music-check.js [--app <app folder>] [--only guitar,stall,...] [--out <folder>]
//
// loops     guitar piano drums xylophone: tap the red button, play, wait two laps. At every note she played, the output
//           must be clearly louder than the soft beat alone, and about as loud as when she played it.
// buttons   armswap   tap the button, change instrument, play: the first instrument's loop still sounds
//           midswap   change instrument while recording: the button works at once and both parts are kept
//           stray     mash the button, touch one drum, or touch it twice: the good loop is still there and still sounds
//           again     play a new one, a whole lap or only four hits: it replaces the old one and stays
//           hush      tap the friend: its loop is silent; tap again: it sounds
// other     onesong   one loop, then home: the song is on the shelf
//           fullshelf one strum, then home: it never pushes a bigger song off a full shelf
//           photo     when the song stops for the photo, everyone stops dancing with it
//           strum     a slow strum from beside the strings sounds each string once
//           stall     the game freezes for 300 ms again and again: every beat of a loop is there and on time
//           swaps     nobody passes through anybody when any two instruments change places, or when she changes her mind half way
//           strings   the six strings cover a quarter of the screen height, guitar whole, at four screen sizes
const { app, BrowserWindow, protocol, net } = require('electron');
const { pathToFileURL } = require('url');
const path = require('path'), fs = require('fs'), os = require('os');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const APP = path.resolve(arg('app', path.join(__dirname, '..', 'app'))), ONLY = (arg('only', '') || '').split(',').filter(Boolean), OUT = arg('out', '');
try { app.setActivationPolicy('accessory'); app.dock.hide(); } catch (e) { /* not a Mac */ }
const die = (e) => { console.error('CHECK CRASHED', (e && e.stack) || e); app.exit(2); };
process.on('uncaughtException', die); process.on('unhandledRejection', die);
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'music-check-')));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const db = (x) => 10 * Math.log10(x + 1e-12), median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const [GUITAR, PIANO, DRUMS, XYLO] = [0, 1, 2, 3], NAME = ['guitar', 'piano', 'drums', 'xylophone'];

// Runs on the audio thread, so a frozen page loses nothing. Each block carries its place on the audio clock.
const TAP = `registerProcessor('tap', class extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(4096); this.n = 0; this.at = 0; }
  process([inp]) {
    if (!this.n) this.at = currentFrame;
    const l = inp[0], r = inp[1] || l;
    for (let i = 0; i < 128; i++) this.b[this.n + i] = l ? (l[i] + r[i]) / 2 : 0;
    this.n += 128;
    if (this.n === 4096) { this.port.postMessage({ at: this.at, b: this.b }); this.n = 0; }
    return true;
  }
});`;

// In the page: everything that is connected to the loudspeaker from now on is also recorded.
const SETUP = `(async () => {
  const { sharedCtx } = await import('/src/engine/audio.js'), { project } = await import('/src/engine/stage.js'), T = await import('/src/three.js');
  const ctx = sharedCtx(); await ctx.resume(); await ctx.audioWorklet.addModule('/__tap.js');
  const M = window.__mc = { ctx, project, T, blocks: [], touches: [], errors: [] };
  M.node = new AudioWorkletNode(ctx, 'tap', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 2, channelCountMode: 'explicit' });
  M.node.port.onmessage = (e) => M.blocks.push(e.data);
  const wire = AudioNode.prototype.connect;
  wire.call(M.node, ctx.destination); // (silent: the tap writes nothing out)
  AudioNode.prototype.connect = function (to, ...a) { if (to === ctx.destination && this !== M.node) wire.call(this, M.node); return wire.call(this, to, ...a); };
  addEventListener('error', (e) => M.errors.push(e.message)); addEventListener('unhandledrejection', (e) => M.errors.push(String(e.reason)));
  addEventListener('pointerdown', (e) => M.touches.push(ctx.currentTime), true);
  return ctx.sampleRate;
})()`;

app.whenReady().then(async () => {
  protocol.handle('app', async (req) => {
    const p = decodeURIComponent(new URL(req.url).pathname);
    if (p === '/__tap.js') return new Response(TAP, { headers: { 'content-type': 'text/javascript' } });
    try { return await net.fetch(pathToFileURL(path.join(APP, p)).toString()); } catch (e) { return new Response('missing', { status: 404 }); }
  });
  const win = new BrowserWindow({ width: 1366, height: 768, useContentSize: true, show: false, focusable: false, skipTaskbar: true, webPreferences: { backgroundThrottling: false } });
  win.webContents.setAudioMuted(true);
  win.webContents.debugger.attach('1.3');
  const cdp = (m, p) => win.webContents.debugger.sendCommand(m, p);
  const js = (code) => win.webContents.executeJavaScript(code);
  const until = async (code, ms = 20000) => { const t = Date.now(); while (!(await js(code))) { if (Date.now() - t > ms) throw new Error('waited too long for: ' + code); await sleep(60); } };

  // ---------------------------------------------------------------- her hands
  const touch = (type, pts) => cdp('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, id) => ({ x: p.x, y: p.y, id, radiusX: 12, radiusY: 12, force: 0.5 })) });
  const tap = async (p, ms = 70) => { await touch('touchStart', [p]); await sleep(ms); await touch('touchEnd', []); };
  const drag = async (a, b, ms) => {
    await touch('touchStart', [a]); const t0 = Date.now(); let k = 0;
    while (k < 1) { await sleep(8); k = Math.min(1, (Date.now() - t0) / ms); await touch('touchMove', [{ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }]); }
    await touch('touchEnd', []);
  };
  const at = (i, x, y, z) => js(`(() => { const p = __mc.project(__ll.current.inst[${i}].g.localToWorld(new __mc.T.Vector3(${x}, ${y}, ${z}))); return { x: p.x, y: p.y }; })()`);
  const mid = (expr) => js(`(() => { const b = ${expr}; return { x: (b.x0 + b.x1) / 2 * innerWidth, y: (b.y0 + b.y1) / 2 * innerHeight }; })()`);
  const button = () => mid('__ll.current.btnSpot.b');
  const focus = async (i) => { if ((await js('__ll.current.front')) === i) return; await tap(await mid(`__ll.current.spotOf(${i}).b`)); await sleep(1250); };
  const friend = async (i) => tap(await mid(`__ll.current.palSpot(${i}).b`));
  // where string number u crosses the sound hole (u = -1.2 is just above the thick string, 6.2 just below the thin one)
  const string = (u) => js(`(() => { const g = __ll.current.inst[0], x = __mc.project(g.g.localToWorld(new __mc.T.Vector3(1.05, 1.95, 0.46))).x; let a = 0, b = innerHeight; for (let k = 0; k < 40; k++) { const y = (a + b) / 2, h = g.at(x, y); if (!h || h.u < ${u}) a = y; else b = y; } return { x, y: a }; })()`);
  // one note on an instrument; n picks which
  const note = async (i, n) => {
    if (i === GUITAR) return n % 2 ? tap(await string(n % 6)) : drag(await string(-1.1), await string(6.1), 110);
    if (i === PIANO) return tap(await at(i, ((n * 3) % 8 - 3.5) * 0.76, 1.6, 1.2));
    if (i === DRUMS) return tap(await at(i, ...(n % 2 ? [-2.42, 1.62, 0.95] : [0, 1.36, 0.78])));
    return tap(await at(i, ((n * 3) % 8 - 3.5) * 0.8, 1.5, 0.6));
  };
  const play = async (i, n = 7, gap = 620) => { for (let k = 0; k < n; k++) { const t = Date.now(); await note(i, k); await sleep(Math.max(20, gap - (Date.now() - t))); } };
  const record = async (i, n, gap) => { await focus(i); await tap(await button()); await sleep(350); await play(i, n, gap); await until('!__ll.current.loop.rec'); };

  // ---------------------------------------------------------------- the game and its sound
  let sr = 48000;
  const open = async (level = 1) => {
    if (win.webContents.getURL()) await win.loadURL('about:blank'); // (leaving the last game keeps its song: wipe after that)
    await win.webContents.session.clearStorageData();
    await win.loadURL('app://local/index.html');
    await until('window.__ll && __ll.current && !__ll.switching', 60000); await sleep(1200);
    await js(`import('/src/engine/store.js').then(({ store }) => { store.update((s) => { s.settings.level = ${level}; }); })`);
    sr = await js(SETUP);
    await js(`__ll.router.go('music'); 1`);
    await until(`__ll.current && __ll.current.constructor.name === 'MusicLesson' && __ll.current.loop && !__ll.switching`); await sleep(1500);
  };
  const now = () => js('__mc.ctx.currentTime');
  const sound = async (from, to) => { // what left the game between two moments on the audio clock
    await until(`__mc.blocks.length && __mc.blocks[__mc.blocks.length - 1].at + 4096 > ${to * sr}`);
    const s = await js(`(() => { const a = Math.round(${from} * ${sr}), n = Math.round(${to} * ${sr}) - a, x = new Float32Array(n); for (const { at, b } of __mc.blocks) for (let i = Math.max(0, a - at); i < 4096 && at + i - a < n; i++) x[at + i - a] = b[i]; const u = new Uint8Array(x.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); })()`);
    const b = Buffer.from(s, 'base64');
    return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  };
  const energy = (x, t, dur = 0.12) => { let e = 0, n = 0; for (let i = Math.max(0, Math.round(t * sr)); i < Math.min(x.length, (t + dur) * sr); i++) { e += x[i] * x[i]; n++; } return n ? e / n : 0; };
  // The loudest the soft beat ever gets, over one whole lap with nothing else playing.
  const beatAlone = async () => { const t = await now(), lap = await js('16 * __ll.current.loop.eighth'); await sleep(lap * 1000 + 300); const x = await sound(t, t + lap); let m = 0; for (let k = 0; k + 0.12 < lap; k += 0.03) m = Math.max(m, energy(x, k)); return m; };
  // The moments she played on instrument i (chords and strums count once), in seconds after the top of the lap.
  const moments = (i) => js(`(() => { const L = __ll.current.loop, p = L.parts[${i}]; if (!p) return []; const t = p.notes.map((n) => (n.s + n.f) * L.eighth + n.d).sort((a, b) => a - b); return t.filter((x, k) => !k || x - t[k - 1] > 0.09); })()`);
  // The second lap from now: how far above the beat alone each of her moments is, in dB.
  const heard = async (i, beat, laps = 1) => {
    const m = await moments(i), lap = await js('16 * __ll.current.loop.eighth');
    const top = await js(`(() => { const L = __ll.current.loop, n = Math.ceil(L.pos() / 16) + ${laps - 1}; return L.at(n * 16); })()`);
    while ((await now()) < top + lap + 0.3) await sleep(100);
    const x = await sound(top, top + lap + 0.2);
    return { n: m.length, over: m.map((t) => db(energy(x, t)) - db(beat)), e: m.map((t) => energy(x, t)) };
  };
  const clear = (h) => h.n > 0 && h.over.filter((d) => d > 6).length >= Math.ceil(h.n * 0.9); // 6 dB over the loudest beat, at 9 of 10 moments
  const say = (h) => h.n ? `${h.n} moments, ${Math.min(...h.over).toFixed(0)} to ${Math.max(...h.over).toFixed(0)} dB over the beat alone` : 'no notes kept';
  const shot = async (name) => { if (OUT) { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, name + '.jpg'), (await win.webContents.capturePage()).toJPEG(85)); } };
  const size = async (w, h) => { win.setContentSize(w, h); await until(`innerWidth === ${w} && innerHeight === ${h}`); await sleep(900); };

  // ---------------------------------------------------------------- the checks
  const checks = {};
  for (const i of [GUITAR, PIANO, DRUMS, XYLO]) checks[NAME[i]] = async () => {
    await open(); await focus(i); await sleep(1500);
    const beat = await beatAlone(), t0 = await now();
    await tap(await button()); await sleep(350); const n0 = await js('__mc.touches.length');
    await play(i);
    const mine = (await js(`__mc.touches.slice(${n0})`)), t1 = await now(), live = await sound(t0, t1), her = median(mine.map((t) => energy(live, t - t0 + 0.02)));
    await until('!__ll.current.loop.rec'); await shot('loop-' + NAME[i]);
    const h = await heard(i, beat, 2), level = db(median(h.e.length ? h.e : [0])) - db(her); // two laps on
    return [clear(h) && h.n >= 6 && Math.abs(level) < 6, `${say(h)}; ${level.toFixed(1)} dB against her own playing`];
  };
  checks.armswap = async () => {
    await open(); await sleep(1200); const beat = await beatAlone();
    await record(GUITAR);
    await tap(await button()); await sleep(500); await focus(PIANO); await play(PIANO); await until('!__ll.current.loop.rec');
    const both = await js('[0, 1].map((i) => !!(__ll.current.loop.parts[i] && __ll.current.loop.parts[i].on))');
    await friend(PIANO); await sleep(700); // rest the piano, so only the guitar is left to hear
    const h = await heard(GUITAR, beat);
    return [both[0] && both[1] && clear(h), 'guitar loop: ' + say(h)];
  };
  checks.midswap = async () => {
    await open(); await sleep(1200); const beat = await beatAlone();
    await tap(await button()); await sleep(350); await play(GUITAR, 2);
    await focus(DRUMS); await tap(await button()); await sleep(300); await play(DRUMS, 6, 560); await until('!__ll.current.loop.rec');
    const d = await heard(DRUMS, beat); await friend(DRUMS); await sleep(700); const g = await heard(GUITAR, beat);
    return [d.n >= 5 && clear(d) && clear(g), `drums: ${say(d)}; guitar: ${say(g)}`];
  };
  checks.stray = async () => {
    await open(); await focus(DRUMS); await sleep(1200); const beat = await beatAlone();
    await record(DRUMS); const was = (await moments(DRUMS)).length;
    for (let k = 0; k < 12; k++) { await tap(await button(), 40); await sleep(60); }
    await note(DRUMS, 0); await sleep(6200);
    const h = await heard(DRUMS, beat);
    await tap(await button()); await sleep(300); await play(DRUMS, 2, 300); await until('!__ll.current.loop.rec', 9000); // two touches, then she wanders off
    const f = await heard(DRUMS, beat);
    return [h.n === was && clear(h) && f.n === was && clear(f), `${was} moments before; after one touch: ${say(h)}; after two touches: ${say(f)}`];
  };
  checks.again = async () => {
    await open(); await focus(DRUMS); await sleep(1200); const beat = await beatAlone();
    await record(DRUMS, 7); const was = await js('JSON.stringify(__ll.current.loop.parts[2].notes.map((n) => n.pad))');
    await tap(await button()); await sleep(500); for (let k = 0; k < 5; k++) { await tap(await at(DRUMS, 2.42, 1.62, 0.95)); await sleep(850); } await until('!__ll.current.loop.rec');
    const is = await js('JSON.stringify(__ll.current.loop.parts[2].notes.map((n) => n.pad))'), h = await heard(DRUMS, beat);
    // four hits in two seconds are a loop as well: what she heard take over stays after the lap
    await tap(await button()); await sleep(300); for (let k = 0; k < 4; k++) { await tap(await at(DRUMS, 0, 1.36, 0.78)); await sleep(430); }
    const during = await js('__ll.current.loop.rec && __ll.current.loop.rec.kept'); await until('!__ll.current.loop.rec');
    const short = await js('JSON.stringify(__ll.current.loop.parts[2].notes.map((n) => n.pad))'), h2 = await heard(DRUMS, beat);
    return [is !== was && new Set(JSON.parse(is)).size === 1 && clear(h) && during && short === '[0,0,0,0]' && clear(h2), `pads ${was} became ${is}; ${say(h)}; then four hits: ${short}; ${say(h2)}`];
  };
  checks.hush = async () => {
    await open(); await focus(DRUMS); await sleep(1200); const beat = await beatAlone();
    await record(DRUMS); await friend(DRUMS); await sleep(700);
    const off = await heard(DRUMS, beat); await friend(DRUMS); await sleep(300); const on = await heard(DRUMS, beat);
    return [Math.max(...off.over) < 3 && clear(on), `hushed: ${say(off)}; back: ${say(on)}`];
  };
  checks.onesong = async () => {
    await open(); await record(GUITAR);
    const b = await js(`(() => { const r = document.getElementById('home-btn').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    await tap(b, 1300); await until(`!__ll.current || __ll.current.constructor.name !== 'MusicLesson'`); await sleep(500);
    const s = await js(`localStorage.getItem('ll.songs.v1')`), all = s ? JSON.parse(s).music || [] : [], n = all.map((q) => Object.keys(q.p).length).join();
    return [n === '1', s ? `on the shelf: ${all.length} song, instruments: ${n}` : 'nothing saved'];
  };
  checks.strum = async () => {
    await open(); const out = []; let ok = true;
    await js(`(() => { const b = __ll.current.band, p = b.play; __mc.log = []; b.play = function (i, pad, ...a) { __mc.log.push(pad); return p.call(this, i, pad, ...a); }; })()`);
    for (const [a, b, ms] of [[-1.1, 6.1, 60], [-1.1, 6.1, 300], [-1.1, 6.1, 900], [6.1, -1.1, 500], [-0.6, 6.1, 1500], [0.1, 6.1, 700]]) {
      await js('__mc.log.length = 0'); await drag(await string(a), await string(b), ms); await sleep(250);
      const l = (await js('__mc.log')).join(''); ok = ok && l === (a < b ? '012345' : '543210'); out.push(`${ms} ms ${l}`);
    }
    // back and forth: a string she returns to does ring again
    await js('__mc.log.length = 0'); const p = await string(0.2), q = await string(2.4); await touch('touchStart', [p]); for (const k of [0.3, 0.6, 1, 0.6, 0.3, -0.2]) { await sleep(40); await touch('touchMove', [{ x: p.x, y: p.y + (q.y - p.y) * k }]); } await touch('touchEnd', []); await sleep(200);
    const l = (await js('__mc.log')).join(''); ok = ok && l === '012210'; out.push('there and back ' + l);
    return [ok, out.join(', ')];
  };
  checks.stall = async () => {
    await open(); await focus(DRUMS); await sleep(800);
    await tap(await button()); await sleep(300); const sn = await at(DRUMS, -2.42, 1.62, 0.95);
    const e = await js('__ll.current.loop.eighth'); for (let k = 0; k < 8; k++) { const t = Date.now(); await tap(sn, 40); await sleep(Math.max(0, e * 2000 - (Date.now() - t))); }
    await until('!__ll.current.loop.rec'); await sleep(1500);
    const t0 = await now(); // freeze the page 300 ms at a time, with 15 ms between
    await js(`new Promise((res) => { const end = performance.now() + 11500; const f = () => { const t = performance.now(); while (performance.now() - t < 300); if (performance.now() < end) setTimeout(f, 15); else res(1); }; f(); })`);
    const t1 = await now(), x = await sound(t0, t1), m = await moments(DRUMS), top = await js('__ll.current.loop.t0'), lap = e * 16;
    let n = 0, lost = 0, worst = 0;
    for (const t of m) for (let k = Math.ceil((t0 + 0.2 - top - t) / lap); top + t + k * lap < t1 - 0.4; k++) {
      const w = top + t + k * lap - t0; let peak = 0, on = -1; n++;
      for (let i = Math.round((w - 0.12) * sr); i < (w + 0.25) * sr; i++) peak = Math.max(peak, Math.abs(x[i]));
      for (let i = Math.round((w - 0.12) * sr); i < (w + 0.25) * sr; i++) if (Math.abs(x[i]) > peak * 0.35) { on = i / sr - w; break; }
      if (peak < 0.04) lost++; else worst = Math.max(worst, Math.abs(on));
    }
    return [n > 12 && !lost && worst < 0.012, `${n} beats, ${lost} missing, worst ${(worst * 1000).toFixed(1)} ms off`];
  };
  checks.fullshelf = async () => {
    await open(); const ids = () => js(`import('/src/engine/store.js').then(({ store }) => store.songs('music').map((q) => q.id).join())`);
    await js(`import('/src/engine/store.js').then(({ store }) => { for (let k = 1; k < 7; k++) store.addSong('music', { v: 1, b: 0, id: k, p: { 1: [[0, 60, 80, 0, 0, 0, 200]], 2: [[0, 'kick', 80, 4, 0, 0, 0]] } }); })`);
    const was = await ids(); await tap(await button()); await sleep(300); await note(GUITAR, 0); await sleep(500);
    await js(`__ll.router.go('home'); 1`); await until(`__ll.current.constructor.name !== 'MusicLesson' && !__ll.switching`); const is = await ids();
    return [was === '1,2,3,4,5,6' && is === was, `songs ${was} before, ${is} after`];
  };
  checks.photo = async () => {
    await open(); await record(DRUMS); await record(GUITAR); await sleep(800); await tap(await js('(() => { const p = __mc.project(__ll.current.star.position); return { x: p.x, y: p.y }; })()')); await sleep(2500);
    const go = () => js('Math.max(...__ll.current.friends.map((f) => f.userData.go || 0))'), show = await go();
    await until(`__ll.current.phase === 'gone'`, 40000); await sleep(1000); const after = await go();
    return [show > 0.9 && after < 0.05, `dancing ${show.toFixed(2)} during the song, ${after.toFixed(2)} one second after it stopped`];
  };
  checks.swaps = async () => {
    // Friends and Pip: 36 short rays inside each body must not meet an instrument's surface, nor another body. Instruments:
    // points spread over their surfaces must not come within a finger's width of another's. The game's own movement is
    // stepped, so a slow computer can't miss a moment.
    const LOOK = `(() => { const c = __ll.current, T = __mc.T, R = new T.Raycaster(), o = new T.Vector3(), d = new T.Vector3(), bx = new T.Box3(), v = new T.Vector3();
      const solid = (g) => { const l = []; g.traverse((m) => { if (m.isMesh && m.visible && !m.isInstancedMesh && !m.userData.outline && m.material.side !== T.BackSide) l.push(m); }); return l; };
      const inst = c.inst.map((q, i) => ({ n: ['guitar', 'piano', 'drums', 'xylophone'][i], g: q.g, l: solid(q.g) }));
      c.root.updateMatrixWorld(true);
      for (const q of inst) { const inv = q.g.matrixWorld.clone().invert(), a = new T.Vector3(), b = new T.Vector3(), e = new T.Vector3(), out = [], box = new T.Box3(); for (const m of q.l) { const p = m.geometry.attributes.position, ix = m.geometry.index; if (!ix) continue; const M = inv.clone().multiply(m.matrixWorld);
          for (let k = 0; k < ix.count; k += 3) { a.fromBufferAttribute(p, ix.getX(k)).applyMatrix4(M); b.fromBufferAttribute(p, ix.getX(k + 1)).applyMatrix4(M); e.fromBufferAttribute(p, ix.getX(k + 2)).applyMatrix4(M); const n = 1 + Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(e), e.distanceTo(a)) / 0.2); for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const w = [i / n, j / n]; v.copy(a).multiplyScalar(1 - w[0] - w[1]).addScaledVector(b, w[0]).addScaledVector(e, w[1]); out.push(v.x, v.y, v.z); box.expandByPoint(v); } } } q.p = out; q.box = box; }
      const who = c.friends.map((f, i) => ({ n: 'friend of the ' + inst[i].n, f })); for (const p of c.beatPals.length ? c.beatPals : [c.pip]) who.push({ n: 'pal ' + (who.length - 3), f: p });
      for (const q of who) { q.f.updateWorldMatrix(true, true); bx.setFromObject(q.f); q.h = (bx.max.y - bx.min.y) / q.f.scale.x; }
      return __mc.look = () => { const bad = {}; c.root.updateMatrixWorld(true); const boxes = inst.map((q) => q.box.clone().applyMatrix4(q.g.matrixWorld));
        for (const q of who) { const s = q.f.scale.x, h = q.h * s, r = h * 0.2, p = q.f.position; for (let i = 0; i < 4; i++) { bx.set(v.set(p.x - r, p.y, p.z - r), o.set(p.x + r, p.y + h, p.z + r)); if (!bx.intersectsBox(boxes[i])) continue; let k = 0; for (const y of [0.2, 0.35, 0.5]) for (let a = 0; a < 12; a++) { o.set(p.x, p.y + h * y, p.z); d.set(Math.cos((a * Math.PI) / 6), 0, Math.sin((a * Math.PI) / 6)); R.set(o, d); R.far = r; if (R.intersectObjects(inst[i].l, false).length) k++; } if (k) bad[q.n + ' in the ' + inst[i].n] = k; }
          for (const z of who) { if (z === q) break; const u = z.f.position, t = z.f.scale.x; if (Math.abs(p.y - u.y) < 0.8 * Math.min(h, z.h * t) && Math.hypot(p.x - u.x, p.z - u.z) < 0.2 * (h + z.h * t)) bad[q.n + ' in ' + z.n] = 1; } }
        for (let i = 1; i < 4; i++) for (let j = 0; j < i; j++) { if (!boxes[i].intersectsBox(boxes[j])) continue; const cells = new Set(), key = () => Math.round(v.x / 0.1) + ',' + Math.round(v.y / 0.1) + ',' + Math.round(v.z / 0.1), over = boxes[i].clone().intersect(boxes[j]).expandByScalar(0.1);
          for (let k = 0; k < inst[i].p.length; k += 3) { v.fromArray(inst[i].p, k).applyMatrix4(inst[i].g.matrixWorld); if (over.containsPoint(v)) cells.add(key()); } let n = 0; for (let k = 0; k < inst[j].p.length; k += 3) { v.fromArray(inst[j].p, k).applyMatrix4(inst[j].g.matrixWorld); if (over.containsPoint(v) && cells.has(key())) n++; } if (n) bad[inst[i].n + ' in the ' + inst[j].n] = n; }
        return bad; }; })(); 1`;
    const run = (i, steps) => js(`(() => { const c = __ll.current, all = {}; c.focus(${i}); let k = 0; for (; k < ${steps} && c.moves.length; k++) { c.stepMoves(1 / 60); const b = __mc.look(); for (const n in b) all[n] = Math.max(all[n] || 0, b[n]); } return { all, k }; })()`);
    let ok = true; const out = [];
    for (const [level, w, h] of [[1, 1366, 768], [2, 1024, 768], [2, 1366, 768]]) {
      win.setContentSize(w, h); await open(level); await js(LOOK); const bad = [], quick = {}; let n = 0, long = 0;
      for (const i of [1, 2, 3, 1, 3, 2, 1, 0, 2, 0, 3, 0, 1, 3, 0, 2, 3, 0]) { const was = await js('__ll.current.front'), r = await run(i, 400); n++; long = Math.max(long, r.k / 60); if (Object.keys(r.all).length) bad.push(`${NAME[was]} to ${NAME[i]}: ${JSON.stringify(r.all)}`); }
      for (let q = 0; q < 40; q++) { const r = await run(((await js('__ll.current.front')) + 1 + (q * 7) % 3) % 4, 6 + (q * 37) % 60); for (const k in r.all) quick[k] = Math.max(quick[k] || 0, r.all[k]); }
      if (bad.length || Object.keys(quick).length) ok = false;
      out.push(`L${level + 1} ${w}x${h}: ${n - bad.length} of ${n} swaps clear, longest ${long.toFixed(1)} s${bad.length ? ' (' + bad.join('; ') + ')' : ''}, 40 changes of mind ${Object.keys(quick).length ? JSON.stringify(quick) : 'clear'}`);
    }
    return [ok, out.join('\n      ')];
  };
  checks.strings = async () => {
    await open(); const out = []; let ok = true;
    for (const [w, h] of [[1024, 768], [1280, 800], [1920, 1080], [1366, 768]]) {
      await size(w, h); await shot(`guitar-${w}`);
      const a = await string(0), b = await string(5), s = await js('(({ x0, x1, y0, y1 }) => [x0, x1, y0, y1])(__ll.current.spots[0].front.b)'), span = (b.y - a.y) / h;
      const whole = s[0] > 0 && s[1] < 1 && s[2] > 0 && s[3] < 1; ok = ok && span >= 0.25 && whole; out.push(`${w}x${h} ${(span * 100).toFixed(1)}%${whole ? '' : ' NOT WHOLE'}`);
    }
    return [ok, out.join(', ')];
  };

  // ---------------------------------------------------------------- run them
  let failed = 0;
  for (const [name, fn] of Object.entries(checks)) {
    if (ONLY.length && !ONLY.includes(name)) continue;
    let ok = false, what = '';
    try { win.setContentSize(1366, 768); [ok, what] = await fn(); const e = await js('window.__mc ? __mc.errors : []'); if (e.length) { ok = false; what += ' ERRORS ' + e.join(' | '); } } catch (e) { what = String(e.message || e); await shot('stuck-' + name).catch(() => {}); }
    if (!ok) failed++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(10)} ${what}`);
  }
  console.log(failed ? `${failed} failed` : 'all good');
  app.exit(failed ? 1 : 0);
}).catch(die);
