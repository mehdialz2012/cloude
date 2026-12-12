/* Main process: window, data file, backups, live prices, printing, manager PIN, text messages, scale port. */
const { app, BrowserWindow, ipcMain, dialog, shell, Menu, session } = require('electron');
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
  extraBackup(true);
}

function saveDb() { writeAtomic(DATA(), JSON.stringify(db)); }

// Old copies: every day of the last `days` days stays, and before that the last copy of each month
// is kept for good. Every copy holds all the data from the first day, so nothing is ever lost;
// thinning only stops the folder growing without end (a year of daily full copies is gigabytes).
function thin(dir, re, days) {
  const all = fs.readdirSync(dir).filter(n => re.test(n)).sort();
  const monthly = new Map();
  for (const n of all) monthly.set(n.match(/(\d{4}-\d{2})-\d{2}/)[1], n);
  const keep = new Set([...monthly.values(), ...all.slice(-days)]);
  for (const n of all) if (!keep.has(n)) fs.unlinkSync(path.join(dir, n));
}

// One automatic copy per day.
function dailyBackup() {
  try {
    const f = path.join(BACKUPS(), 'data-' + Core.dKey(new Date()) + '.json');
    if (!fs.existsSync(f)) fs.copyFileSync(DATA(), f);
    thin(BACKUPS(), /^data-\d{4}-\d{2}-\d{2}\.json$/, 120);
  } catch (e) { console.error('backup', e); }
}

// A second copy in a folder the shop chooses (a Google Drive folder or a flash drive), at most every
// 30 minutes while working and when the app closes; thinned like the local copies.
let b2 = { t: null, ok: null, err: '', file: '' }, b2Last = 0;
function extraBackup(force) {
  const dir = db && db.settings && db.settings.backup2;
  if (!dir) return b2;
  if (!force && Date.now() - b2Last < 30 * 60e3) return b2;
  b2Last = Date.now();
  try {
    if (!fs.existsSync(dir)) throw new Error('پوشه در دسترس نیست؛ فلش وصل است؟');
    const name = 'ZarAlizadeh-auto-' + Core.dKey(new Date()) + '.json';
    writeAtomic(path.join(dir, name), JSON.stringify(db));
    thin(dir, /^ZarAlizadeh-auto-\d{4}-\d{2}-\d{2}\.json$/, 120);
    b2 = { t: new Date().toISOString(), ok: true, err: '', file: path.join(dir, name) };
  } catch (e) { b2 = { t: new Date().toISOString(), ok: false, err: e.message, file: '' }; }
  return b2;
}

// The window never sees the signing secret or the PIN hash.
const forRenderer = () => { const { secret, pin, ...meta } = db.meta; return { ...db, meta }; };

/* ---------------- manager PIN ---------------- */
// Stored as a salted scrypt hash. Five wrong tries lock it for a minute.
const pinHash = (pin, salt) => crypto.scryptSync(String(pin), salt, 32);
let pinFails = 0, pinWait = 0;
function pinOk(pin) {
  const p = db.meta.pin;
  return !!p && crypto.timingSafeEqual(pinHash(pin, p.salt), Buffer.from(p.hash, 'hex'));
}
ipcMain.handle('pin:check', (_e, pin) => {
  if (Date.now() < pinWait) return { ok: false, err: 'چند بار اشتباه وارد شد؛ یک دقیقه صبر کنید.' };
  if (pinOk(pin)) { pinFails = 0; return { ok: true }; }
  if (++pinFails >= 5) { pinFails = 0; pinWait = Date.now() + 60e3; }
  return { ok: false, err: 'رمز درست نیست.' };
});
ipcMain.handle('pin:set', (_e, o) => {
  if (db.meta.pin && !pinOk(o.old || '')) return { ok: false, err: 'رمز فعلی درست نیست.' };
  if (!o.pin) delete db.meta.pin;
  else { const salt = crypto.randomBytes(16).toString('hex'); db.meta.pin = { salt, hash: pinHash(o.pin, salt).toString('hex') }; }
  saveDb();
  return { ok: true, has: !!db.meta.pin };
});

/* ---------------- text messages ---------------- */
// One message through the SMS panel set in the settings: Kavenegar, SMS.ir, or any panel with a send URL.
async function sendSms(to, text) {
  const c = (db.settings && db.settings.sms) || {};
  if (process.env.ZAR_SMS_LOG) { // for testing: write messages to a file instead of sending
    fs.appendFileSync(process.env.ZAR_SMS_LOG, JSON.stringify({ to, text, provider: c.provider }) + '\n');
    return { ok: true };
  }
  if (!c.provider) return { ok: false, err: 'پنل پیامک در تنظیمات انتخاب نشده.' };
  if (c.provider !== 'url' && !c.key) return { ok: false, err: 'کلید API پنل پیامک در تنظیمات نیست.' };
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20000);
  try {
    if (c.provider === 'kavenegar') {
      const p = new URLSearchParams({ receptor: to, message: text });
      if (c.line) p.set('sender', c.line);
      const res = await fetch(`https://api.kavenegar.com/v1/${encodeURIComponent(c.key)}/sms/send.json`, { method: 'POST', body: p, signal: ctl.signal });
      const b = await res.json().catch(() => null), r = b && b.return;
      return r && r.status === 200 ? { ok: true } : { ok: false, err: (r && r.message) || 'پاسخ ' + res.status };
    }
    if (c.provider === 'smsir') {
      const res = await fetch('https://api.sms.ir/v1/send/bulk', {
        method: 'POST', signal: ctl.signal,
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-API-KEY': c.key },
        body: JSON.stringify({ lineNumber: Number(c.line) || c.line, MessageText: text, Mobiles: [to], SendDateTime: null })
      });
      const b = await res.json().catch(() => null);
      return res.ok && b && (b.status === 1 || (b.data && b.data.packId)) ? { ok: true } : { ok: false, err: (b && b.message) || 'پاسخ ' + res.status };
    }
    const url = String(c.url || '').replace(/\{(mobile|text|key|line)\}/g, (_m, k) => encodeURIComponent({ mobile: to, text, key: c.key || '', line: c.line || '' }[k]));
    if (!/^https?:\/\//i.test(url)) return { ok: false, err: 'آدرس ارسال پیامک درست نیست.' };
    const res = await fetch(url, { signal: ctl.signal });
    const t = await res.text();
    return res.ok ? { ok: true } : { ok: false, err: 'پاسخ ' + res.status + ': ' + t.slice(0, 200) };
  } catch (e) {
    return { ok: false, err: e.name === 'AbortError' ? 'پنل پیامک پاسخ نداد (۲۰ ثانیه).' : 'خطای شبکه: ' + e.message };
  } finally { clearTimeout(timer); }
}

/* ---------------- scale on a serial port ---------------- */
// The window reads the scale with Web Serial; the port is chosen here, by the name saved in the settings,
// or from a list when the settings ask for it or the saved one is not there.
let scaleAsk = false;
function setupSerial() {
  const ses = session.defaultSession;
  ses.on('select-serial-port', async (event, ports, _wc, callback) => {
    event.preventDefault();
    const want = db.settings && db.settings.scale && db.settings.scale.port;
    const hit = !scaleAsk && ports.find(p => p.portName === want);
    if (hit) return callback(hit.portId);
    scaleAsk = false;
    if (!ports.length) return callback('');
    const labels = ports.map(p => p.portName + (p.displayName ? ' (' + p.displayName + ')' : ''));
    const r = await dialog.showMessageBox(win, { type: 'question', title: 'ترازو', message: 'ترازو به کدام درگاه وصل است؟', buttons: [...labels, 'انصراف'], cancelId: labels.length, noLink: true });
    if (r.response >= ports.length) return callback('');
    win.webContents.send('scale:port', ports[r.response].portName);
    callback(ports[r.response].portId);
  });
  ses.setDevicePermissionHandler(d => d.deviceType === 'serial');
}
ipcMain.handle('scale:ask', (_e, on) => { scaleAsk = !!on; return true; });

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
    v *= Core.num(c.mul) || 1;
    // A مظنه (one mesghal of 705) becomes the price of one gram of 750; the مظنه itself is kept to show.
    const mz = c.kind === 'mesghal' ? Math.round(v) : 0;
    if (mz) v = Core.mzGram(v);
    if (!(v > 1000)) return { ok: false, err: 'عدد قیمت در این مسیر پیدا نشد', raw: text.slice(0, 1500) };
    return { ok: true, v: Math.round(v), mz, raw: text.slice(0, 1500) };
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
    live[k] = r.ok ? { v: r.v, mz: r.mz || 0, t, ok: true } : { ...(live[k] || {}), ok: false, err: r.err, tried: t };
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
  // Each invoice is measured here, on the page that is printed, and its writing shrunk until it fits inside the frame.
  await w.webContents.executeJavaScript('document.fonts.ready.then(() => { for (const s of document.querySelectorAll(".sheet")) Invoice.fit(s); return true; })');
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
    backgroundColor: '#5c1428', title: 'طلافروشی فرانسه',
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
ipcMain.handle('db:load', () => ({ db: forRenderer(), dir: DIR(), version: app.getVersion(), warn, live, hasPin: !!db.meta.pin, b2 }));
ipcMain.handle('db:save', (_e, next) => {
  if (!isDb(next)) return { ok: false, err: 'داده نامعتبر' };
  dailyBackup(); // the first save of a new day keeps the previous day's file
  db = { ...next, meta: { ...next.meta, secret: db.meta.secret, pin: db.meta.pin } };
  saveDb();
  extraBackup(false);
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
    if (!next.meta.pin && db.meta.pin) next.meta.pin = db.meta.pin;
    db = next;
    saveDb();
    startPoller();
    return { ok: true, db: forRenderer(), hasPin: !!db.meta.pin };
  } catch (e) { return { ok: false, err: e.message }; }
});
ipcMain.handle('backup2:pick', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'پوشه‌ی پشتیبان خودکار (مثلاً پوشه‌ی Google Drive یا فلش)', properties: ['openDirectory', 'createDirectory'] });
  return r.canceled || !r.filePaths[0] ? { ok: false } : { ok: true, dir: r.filePaths[0] };
});
ipcMain.handle('backup2:run', () => extraBackup(true));
ipcMain.handle('sms:send', (_e, o) => sendSms(String(o.to || ''), String(o.text || '')));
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
app.whenReady().then(() => { loadDb(); setupSerial(); createWindow(); startPoller(); });
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => { try { if (db) { saveDb(); extraBackup(true); } } catch {} });

