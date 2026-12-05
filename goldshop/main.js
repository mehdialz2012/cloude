/* Main process: window, data file, backups, live prices, printing. */
const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const { pathToFileURL } = require('url');
const Core = require('./src/core.js');
const { getPath, parseHeaders } = require('./src/prices.js');

// Keep data in an ASCII folder: %APPDATA%\ZarAlizadeh (ZAR_DATA_DIR overrides it for testing).
app.setPath('userData', process.env.ZAR_DATA_DIR || path.join(app.getPath('appData'), 'ZarAlizadeh'));
if (!app.requestSingleInstanceLock()) app.quit();

const DIR = () => app.getPath('userData');
const DATA = () => path.join(DIR(), 'data.json');
const BACKUPS = () => path.join(DIR(), 'backups');
let db = null, win = null, warn = '';

/* ---------------- data file ---------------- */
const emptyDb = () => ({ meta: { version: 1, seq: 0, created: new Date().toISOString() }, settings: {}, customers: [], tx: [], inst: [] });
const isDb = d => d && typeof d === 'object' && Array.isArray(d.tx) && Array.isArray(d.customers) && Array.isArray(d.inst) && d.meta;

function writeAtomic(file, text) {
  const tmp = file + '.tmp';
  const fd = fs.openSync(tmp, 'w');
  fs.writeSync(fd, text);
  fs.fsyncSync(fd);
  fs.closeSync(fd);
  fs.renameSync(tmp, file);
}

function latestBackup() {
  try {
    const f = fs.readdirSync(BACKUPS()).filter(n => n.endsWith('.json')).map(n => path.join(BACKUPS(), n));
    f.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
    return f[0];
  } catch { return null; }
}

function loadDb() {
  fs.mkdirSync(BACKUPS(), { recursive: true });
  if (fs.existsSync(DATA())) {
    try {
      db = JSON.parse(fs.readFileSync(DATA(), 'utf8'));
      if (!isDb(db)) throw new Error('bad shape');
    } catch (e) {
      // A damaged file is kept aside and the newest backup is loaded instead.
      const bad = path.join(DIR(), 'data-damaged-' + Date.now() + '.json');
      try { fs.renameSync(DATA(), bad); } catch {}
      const b = latestBackup();
      db = b ? JSON.parse(fs.readFileSync(b, 'utf8')) : emptyDb();
      warn = 'فایل داده آسیب دیده بود. آخرین نسخه‌ی پشتیبان بارگذاری شد' + (b ? ' (' + path.basename(b) + ').' : '.');
    }
  } else db = emptyDb();
  if (!db.meta.secret) db.meta.secret = crypto.randomBytes(32).toString('hex');
  saveDb();
  dailyBackup();
}

function saveDb() { writeAtomic(DATA(), JSON.stringify(db)); }

// One automatic copy per day, the last 120 kept.
function dailyBackup() {
  try {
    const f = path.join(BACKUPS(), 'data-' + Core.dKey(new Date()) + '.json');
    if (!fs.existsSync(f)) fs.copyFileSync(DATA(), f);
    const all = fs.readdirSync(BACKUPS()).filter(n => /^data-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort();
    for (const n of all.slice(0, Math.max(0, all.length - 120))) fs.unlinkSync(path.join(BACKUPS(), n));
  } catch (e) { console.error('backup', e); }
}

const forRenderer = () => { const { secret, ...meta } = db.meta; return { ...db, meta }; };

/* ---------------- live prices ---------------- */
async function fetchOne(c) {
  if (!c || !c.url) return { ok: false, err: 'آدرس API تنظیم نشده' };
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  try {
    const res = await fetch(c.url, { headers: parseHeaders(c.headers), signal: ctl.signal });
    const text = await res.text();
    if (!res.ok) return { ok: false, err: 'پاسخ ' + res.status, raw: text.slice(0, 1500) };
    let data;
    try { data = JSON.parse(text); } catch { data = text; }
    let v = Core.num(getPath(data, c.path));
    if (c.unit === 'rial') v /= 10;
    if (c.kind === 'mesghal') v /= 4.33178; // مظنه (one mesghal of 705) to one gram of 750
    v *= Core.num(c.mul) || 1;
    if (!(v > 1000)) return { ok: false, err: 'عدد قیمت در این مسیر پیدا نشد', raw: text.slice(0, 1500) };
    return { ok: true, v: Math.round(v), raw: text.slice(0, 1500) };
  } catch (e) {
    return { ok: false, err: e.name === 'AbortError' ? 'پاسخ نداد (۱۵ ثانیه)' : 'خطای شبکه: ' + e.message };
  } finally { clearTimeout(timer); }
}

const live = { n: null, u: null, m: null };
let pollTimer = null;
async function poll() {
  const api = (db.settings && db.settings.api) || {};
  await Promise.all(['n', 'u', 'm'].map(async k => {
    const r = await fetchOne(api[k]);
    const t = new Date().toISOString();
    live[k] = r.ok ? { v: r.v, t, ok: true } : { ...(live[k] || {}), ok: false, err: r.err, tried: t };
  }));
  if (win && !win.isDestroyed()) win.webContents.send('prices', live);
}
function startPoller() {
  clearInterval(pollTimer);
  const api = (db.settings && db.settings.api) || {};
  const every = Math.max(15, Core.num(api.every) || 60) * 1000;
  poll();
  pollTimer = setInterval(poll, every);
}

/* ---------------- printing ---------------- */
let printSeq = 0;
async function renderSheet(html) {
  const src = path.join(__dirname, 'src');
  const tpl = fs.readFileSync(path.join(src, 'print.html'), 'utf8')
    .replace('<!--BASE-->', `<base href="${pathToFileURL(src + path.sep).href}">`)
    .replace('<!--BODY-->', html);
  const file = path.join(os.tmpdir(), `zar-print-${process.pid}-${++printSeq}.html`);
  fs.writeFileSync(file, tpl);
  const w = new BrowserWindow({ show: false, width: 600, height: 850, webPreferences: { sandbox: true, contextIsolation: true, javascript: true } });
  w.on('closed', () => fs.unlink(file, () => {}));
  await w.loadFile(file);
  await w.webContents.executeJavaScript('document.fonts.ready.then(() => true)');
  return w;
}

async function printHtml({ html, silent, copies, deviceName }) {
  if (process.env.ZAR_PRINT_DIR) { // for testing: "print" to PDF files instead of a printer
    const file = path.join(process.env.ZAR_PRINT_DIR, `print-${Date.now()}-${++printSeq}.pdf`);
    fs.writeFileSync(file, await pdfBuffer(html));
    return { ok: true, file };
  }
  const w = await renderSheet(html);
  return new Promise(resolve => {
    w.webContents.print({ silent: !!silent, printBackground: true, pageSize: 'A5', margins: { marginType: 'none' }, copies: Math.max(1, copies || 1), deviceName: deviceName || '' },
      (ok, err) => { w.destroy(); resolve({ ok, err: ok ? '' : String(err || '') }); });
  });
}

async function pdfBuffer(html) {
  const w = await renderSheet(html);
  try { return await w.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true, margins: { top: 0, bottom: 0, left: 0, right: 0 } }); }
  finally { w.destroy(); }
}

/* ---------------- window ---------------- */
function createWindow() {
  win = new BrowserWindow({
    width: 1360, height: 900, minWidth: 1024, minHeight: 680, show: false,
    backgroundColor: '#5c1428', title: 'طلافروشی علی‌زاده',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false }
  });
  Menu.setApplicationMenu(null);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F12') win.webContents.toggleDevTools();
    if (input.type === 'keyDown' && input.key === 'F5') win.webContents.reload();
  });
  win.once('ready-to-show', () => { if (!process.env.ZAR_NO_MAXIMIZE) win.maximize(); win.show(); });
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
}

/* ---------------- IPC ---------------- */
ipcMain.handle('db:load', () => ({ db: forRenderer(), dir: DIR(), version: app.getVersion(), warn, live }));
ipcMain.handle('db:save', (_e, next) => {
  if (!isDb(next)) return { ok: false, err: 'داده نامعتبر' };
  dailyBackup(); // the first save of a new day keeps the previous day's file
  db = { ...next, meta: { ...next.meta, secret: db.meta.secret } };
  saveDb();
  return { ok: true };
});
ipcMain.handle('sign', (_e, d) => Core.codeFromHex(crypto.createHmac('sha256', db.meta.secret).update(Core.signText(d)).digest('hex')));
ipcMain.handle('print', async (_e, o) => { try { return await printHtml(o); } catch (e) { return { ok: false, err: e.message }; } });
ipcMain.handle('pdf', async (_e, o) => {
  const r = await dialog.showSaveDialog(win, { title: 'ذخیره PDF', defaultPath: path.join(app.getPath('documents'), (o.name || 'invoice') + '.pdf'), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (r.canceled || !r.filePath) return { ok: false, canceled: true };
  try { fs.writeFileSync(r.filePath, await pdfBuffer(o.html)); return { ok: true, file: r.filePath }; }
  catch (e) { return { ok: false, err: e.message }; }
});
ipcMain.handle('printers', async () => { try { return (await win.webContents.getPrintersAsync()).map(p => ({ name: p.name, display: p.displayName || p.name, isDefault: !!p.isDefault })); } catch { return []; } });
ipcMain.handle('backup:save', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'پوشه‌ی پشتیبان را انتخاب کنید (مثلاً فلش)', properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled || !r.filePaths[0]) return { ok: false, canceled: true };
  const t = new Date();
  const name = `ZarAlizadeh-backup-${Core.dKey(t)}-${String(t.getHours()).padStart(2, '0')}${String(t.getMinutes()).padStart(2, '0')}.json`;
  try { saveDb(); fs.copyFileSync(DATA(), path.join(r.filePaths[0], name)); return { ok: true, file: path.join(r.filePaths[0], name) }; }
  catch (e) { return { ok: false, err: e.message }; }
});
ipcMain.handle('backup:restore', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'فایل پشتیبان را انتخاب کنید', properties: ['openFile'], filters: [{ name: 'پشتیبان', extensions: ['json'] }] });
  if (r.canceled || !r.filePaths[0]) return { ok: false, canceled: true };
  try {
    const next = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8'));
    if (!isDb(next)) return { ok: false, err: 'این فایل پشتیبان این نرم‌افزار نیست.' };
    fs.copyFileSync(DATA(), path.join(BACKUPS(), 'before-restore-' + Date.now() + '.json'));
    if (!next.meta.secret) next.meta.secret = db.meta.secret;
    db = next;
    saveDb();
    startPoller();
    return { ok: true, db: forRenderer() };
  } catch (e) { return { ok: false, err: e.message }; }
});
ipcMain.handle('csv:save', async (_e, o) => {
  const r = await dialog.showSaveDialog(win, { title: 'ذخیره فایل اکسل (CSV)', defaultPath: path.join(app.getPath('documents'), (o.name || 'report') + '.csv'), filters: [{ name: 'CSV', extensions: ['csv'] }] });
  if (r.canceled || !r.filePath) return { ok: false, canceled: true };
  try { fs.writeFileSync(r.filePath, '﻿' + o.csv, 'utf8'); return { ok: true, file: r.filePath }; }
  catch (e) { return { ok: false, err: e.message }; }
});
ipcMain.handle('open:data', () => shell.openPath(DIR()));
ipcMain.handle('prices:restart', () => { startPoller(); return true; });
ipcMain.handle('prices:test', (_e, c) => fetchOne(c));

/* ---------------- lifecycle ---------------- */
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => { loadDb(); createWindow(); startPoller(); });
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => { try { if (db) saveDb(); } catch {} });

