// Renders the UI's pictures (stickers, world and level buttons, Pip's face) from the game's own models, so every
// button looks the same on every computer (no emoji). Writes app/assets/ui/*.webp. Re-run after a model changes.
// usage: UD=$(mktemp -d) tools/slot.sh ./node_modules/.bin/electron tools/ui-icons/main.js [name ...]
//   name: a picture (w-snow, l-fern, toy-dig) or just a game's id (dig). 'missing' = every picture with no file yet.
const { app, BrowserWindow, protocol, net } = require('electron');
// Runs unseen, like tools/snap.js: no window, no Dock icon, and a crash prints and quits.
const die = (e) => { console.error('ICONS FAILED:', e && e.stack || e); app.exit(1); };
process.on('uncaughtException', die); process.on('unhandledRejection', die);
if (process.platform === 'darwin') { try { app.setActivationPolicy('accessory'); app.dock.hide(); } catch (e) { /* older electron */ } }
const { pathToFileURL } = require('url');
const path = require('path');
const fs = require('fs');
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
if (process.env.UD) app.setPath('userData', process.env.UD);
const APP = path.join(__dirname, '..', '..', 'app'), OUT = path.join(APP, 'assets', 'ui');
const only = process.argv.slice(2);
app.whenReady().then(async () => {
  protocol.handle('app', (req) => {
    const f = path.join(APP, decodeURIComponent(new URL(req.url).pathname));
    return net.fetch(pathToFileURL(f).toString()).catch(() => new Response('missing', { status: 404 }));
  });
  const win = new BrowserWindow({ width: 900, height: 600, show: false, focusable: false, skipTaskbar: true, webPreferences: { backgroundThrottling: false } });
  win.webContents.on('console-message', (_e, lvl, msg) => { if (lvl >= 2) console.log(msg); });
  await win.loadURL('app://local/index.html');
  await win.webContents.executeJavaScript("new Promise((r) => { const i = setInterval(() => { if (window.__ll?.current && !document.getElementById('boot')) { clearInterval(i); r(1); } }, 100); })");
  const have = fs.existsSync(OUT) ? fs.readdirSync(OUT).map((f) => f.replace(/\.webp$/, '')) : [];
  const src = fs.readFileSync(path.join(__dirname, 'page.js'), 'utf8');
  const pics = await win.webContents.executeJavaScript(`(async () => { ${src}\n return render(${JSON.stringify(only)}, ${JSON.stringify(have)}); })()`);
  fs.mkdirSync(OUT, { recursive: true });
  let total = 0;
  for (const [name, url] of Object.entries(pics)) {
    const buf = Buffer.from(url.split(',')[1], 'base64');
    total += buf.length;
    fs.writeFileSync(path.join(OUT, name + '.webp'), buf);
  }
  console.log(`${Object.keys(pics).length} pictures, ${(total / 1024).toFixed(0)} KB`);
  app.quit();
});
