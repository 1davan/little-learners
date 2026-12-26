const { app, BrowserWindow, globalShortcut, powerSaveBlocker, protocol, net } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');

// Serve the app from app://local/ so fetch() can load models and sounds (file:// can't be fetched).
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

// Let sound and the narrator's voice start without a prior click (toddlers won't click "enable sound").
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

// Only one copy of the app at a time.
if (!app.requestSingleInstanceLock()) app.quit();

let win = null;
let quitting = false; // a grown-up chose Quit: the toddler lock below must let go
function quit() {
  if (quitting) return;
  quitting = true;
  if (win && !win.isDestroyed()) win.webContents.session.flushStorageData(); // keep the newest stickers and photos
  setTimeout(() => app.exit(0), 250);
}

function createWindow() {
  win = new BrowserWindow({
    fullscreen: true,
    // kiosk + always-on-top: multi-finger swipes, the taskbar and edge gestures can't pull a toddler out
    kiosk: process.platform === 'win32' && app.isPackaged,
    autoHideMenuBar: true,
    backgroundColor: '#bfe8ff',
    title: 'Little Learners',
    webPreferences: { contextIsolation: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: false },
  });
  win.setMenuBarVisibility(false);
  win.loadURL('app://local/index.html');
  // Block pinch-zoom inside the app.
  win.webContents.setVisualZoomLevelLimits(1, 1);
  // Never open new windows or navigate away.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  // Swallow keys a toddler might mash on a keyboard: reload, close tab, leave fullscreen, zoom, devtools.
  win.webContents.on('before-input-event', (e, input) => {
    const k = (input.key || '').toLowerCase();
    const mod = input.control || input.meta;
    if (k === 'f5' || k === 'f11' || k === 'f12' || k === 'escape') e.preventDefault();
    if (mod && ['r', 'w', '=', '+', '-', '0', 'i'].includes(k) && !input.shift) e.preventDefault();
    if (mod && input.shift && k === 'i') e.preventDefault();
  });
  if (app.isPackaged) win.on('leave-full-screen', () => { if (!quitting && !win.isDestroyed()) win.setFullScreen(true); });
  // if a stray multi-finger gesture minimises or hides the window, bring it straight back
  const comeBack = () => setTimeout(() => { if (quitting || !win || win.isDestroyed()) return; win.restore(); win.show(); win.setFullScreen(true); win.focus(); }, 150);
  // (the toddler lock only applies to the packaged app; `npm start` lets a grown-up Cmd/Alt-Tab while testing)
  if (app.isPackaged) {
    win.on('minimize', comeBack);
    win.on('hide', comeBack);
    win.on('blur', () => setTimeout(() => { if (win && !win.isDestroyed() && win.isMinimized()) comeBack(); }, 300));
    if (process.platform === 'win32') win.setAlwaysOnTop(true, 'screen-saver');
  }
}

app.whenReady().then(() => {
  protocol.handle('app', (req) => {
    const rel = decodeURIComponent(new URL(req.url).pathname).replace(/^\/+/, '');
    if (rel === 'quit-app') { quit(); return new Response('bye'); }
    const file = path.normalize(path.join(__dirname, rel));
    if (!file.startsWith(__dirname)) return new Response('no', { status: 403 });
    return net.fetch(pathToFileURL(file).toString()).catch(() => new Response('missing', { status: 404 }));
  });
  createWindow();
  // Keep the screen awake while playing.
  powerSaveBlocker.start('prevent-display-sleep');
  // Parent escape hatch from the keyboard: Ctrl+Shift+Q (Cmd+Shift+Q on Mac) quits.
  globalShortcut.register('CommandOrControl+Shift+Q', quit);
});
app.on('second-instance', () => { if (win) { win.show(); win.focus(); } });
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => app.quit());
