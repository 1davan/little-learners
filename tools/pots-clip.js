// Peekaboo clipping test: plays the pots game and measures every overlap (how: tools/pots-clip-probe.js).
// usage: tools/slot.sh ./node_modules/.bin/electron tools/pots-clip.js [levels=0,1,2] [modes=right,wrong,quick,mash,drag,late] [seeds=1,2] [outdir]
//   right: taps the right cover the moment it can. wrong: every wrong cover first. quick: taps things three times a
//   second, all the time. mash: hammers the friend's own cover, live or not, then the friend.
//   drag: peeks under each and lets go, then pulls. late: sits through the hints first.
//   seeds: different hiding places, surprises and swaps. outdir: saves a picture of the first frames of each overlap;
//   AT=3.2,4.5 also saves pictures at those seconds. Unseen and muted, like the other tools.
// Prints each overlap deeper than 0.02 (round, seconds, pair, depth) and the waiting times. Exit code 1 if there are any.
const { app, BrowserWindow, protocol, net } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
const { pathToFileURL } = require('url');
const die = (e) => { console.error('FAILED:', (e && e.stack) || e); app.exit(2); };
process.on('uncaughtException', die); process.on('unhandledRejection', die);
if (process.platform === 'darwin') { try { app.setActivationPolicy('accessory'); app.dock.hide(); } catch (e) { /* older electron */ } }
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'pots-clip-')));
const arg = process.argv.slice(process.argv.findIndex((a) => a.endsWith('pots-clip.js')) + 1);
const list = (s, d) => (s || d).split(',');
const levels = list(arg[0], '0,1,2').map(Number), modes = list(arg[1], 'right,wrong,quick,mash,drag,late'), seeds = list(arg[2], '1,2').map(Number), out = arg[3];
const f2 = (x) => x.toFixed(2).padStart(6);
app.whenReady().then(async () => {
  const APP = path.join(__dirname, '..', 'app');
  protocol.handle('app', async (req) => { const f = path.join(APP, decodeURIComponent(new URL(req.url).pathname)); return fs.existsSync(f) ? net.fetch(pathToFileURL(f).toString()) : new Response('missing', { status: 404 }); });
  const win = new BrowserWindow({ width: 1280, height: 800, show: false, focusable: false, skipTaskbar: true, webPreferences: { backgroundThrottling: false } });
  win.webContents.setAudioMuted(true);
  win.webContents.on('console-message', (_e, lv, msg) => { if (lv >= 3 || /UNCAUGHT|REJECT/.test(msg)) console.log('  PAGE:', msg.slice(0, 300)); });
  const js = (s) => win.webContents.executeJavaScript(s);
  const probe = fs.readFileSync(path.join(__dirname, 'pots-clip-probe.js'), 'utf8');
  if (out) fs.mkdirSync(out, { recursive: true });
  const worst = new Map(); let total = 0, slow = 0, firstLive = 0;
  for (const L of levels) for (const mode of modes) for (const seed of seeds) {
    await win.loadURL('app://local/assets/models/index.json'); // (a plain page of the same origin, to set the level)
    await js(`localStorage.clear(); localStorage.setItem('ll.v1', JSON.stringify({ settings: { level: ${L} } })); 1`);
    await win.loadURL('app://local/index.html');
    await js(`window.addEventListener('error', (e) => console.error('UNCAUGHT', e.message, e.filename, e.lineno)); window.addEventListener('unhandledrejection', (e) => console.error('REJECT', e.reason && (e.reason.stack || e.reason)));
      (async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)); while (!(window.__ll && __ll.current && !__ll.switching)) await w(50); await w(700);
      __ll.router.go('pots'); while (!(__ll.current && __ll.current.tray && __ll.current.pip)) await w(4); })()`);
    await js(probe + ';1');
    const r = await js(`__potsClip(${JSON.stringify({ mode, seed, shots: out ? 14 : 0, shotAt: process.env.AT ? process.env.AT.split(',').map(Number) : [] })})`);
    if (process.env.SHAPES) console.log(JSON.stringify(r.shapes));
    const waits = r.times.filter((t) => t.live !== null).map((t) => t.live - t.start), taps = r.gaps.filter((g) => g.why === 'right' || (mode === 'quick' && g.round > 1)).map((g) => g.dur), wr = r.gaps.filter((g) => g.why === 'wrong').map((g) => g.dur);
    console.log(`\nLevel ${r.level}, ${mode}, seed ${seed}: ${r.rounds} rounds in ${r.seconds.toFixed(0)} s. ${r.overlaps.length ? r.overlaps.length + ' overlaps' : 'no overlaps'}. Covers ready ${Math.max(...waits).toFixed(2)} s after a round starts at most; from finding a friend to the next covers ready ${Math.max(0, ...taps).toFixed(2)} s, from a wrong cover ${Math.max(0, ...wr).toFixed(2)} s; longest with no live cover or friend to touch ${r.waits.friend[1].toFixed(2)} s (round ${r.waits.friend[2]}), with no cover or friend that answers at all ${r.waits.any[1].toFixed(2)} s (round ${r.waits.any[2]}); ${r.scenery} things in the scenery answer too${r.touches.n ? `; ${r.touches.n} touches, ${r.touches.none.length} without an answer` : ''}`);
    if (r.rounds < 6) console.log('  DID NOT FINISH');
    firstLive = Math.max(firstLive, ...waits); slow = Math.max(slow, ...taps, 0); total += r.overlaps.length;
    for (const o of r.overlaps) {
      console.log(`  round ${o.round + 1} ${f2(o.t)}-${o.t1.toFixed(2)} s  ${o.pair.padEnd(38)} ${o.d.toFixed(3)} deep  ${o.found ? 'found' : o.live ? 'covers ready' : 'show +' + o.into.toFixed(2)}  at ${o.at ? o.at.map((v) => v.toFixed(2)).join(', ') : '?'}`);
      const k = `L${r.level} ${o.pair.replace(/ \d+/g, '')}`; const w = worst.get(k); if (!w || w[0] < o.d) worst.set(k, [o.d, (w ? w[1] : 0) + 1]); else w[1]++;
    }
    const up = r.floating.filter((f) => f[1] > 0.06); if (up.length) console.log('  FLOATING above the bench: ' + up.map((f) => `${f[0]} by ${f[1].toFixed(2)}`).join(', '));
    if (out) r.pics.forEach((p, i) => { fs.writeFileSync(path.join(out, `L${L}-${mode}-${seed}-${String(i).padStart(2, '0')}-${p.t.toFixed(2)}s.jpg`), Buffer.from(p.url.split(',')[1], 'base64')); });
  }
  console.log(`\nTOTAL ${total} overlaps deeper than 0.02. Covers ready at most ${firstLive.toFixed(2)} s after a round starts; longest from finding a friend to the next covers ready ${slow.toFixed(2)} s.`);
  for (const [k, [d, n]] of [...worst].sort((a, b) => b[1][0] - a[1][0])) console.log(`  ${d.toFixed(3)}  ${k}  (${n} times)`);
  app.exit(total ? 1 : 0);
});
