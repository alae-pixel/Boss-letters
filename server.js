'use strict';
/*
 * The Boss's Secret Letters — BrainerX open doors, 20.12.2026
 * Express server, no database: everything lives in data.json (atomic writes + in-process lock).
 */
const express = require('express');
const fs = require('fs');
const fsp = fs.promises;
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const Core = require('./public/js/core.js');

const PORT = parseInt(process.env.PORT, 10) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'change-me-brainerx';
const DATA_FILE = path.resolve(process.env.DATA_FILE || path.join(__dirname, 'data.json'));
const MISSIONS_FILE = path.join(__dirname, 'missions.json');
const PUBLIC_DIR = path.join(__dirname, 'public');
const SESSION_HOURS = 12;

/* ---------- Missions (edited by hand in missions.json) ---------- */
let missions;
try {
  missions = Core.validateMissions(JSON.parse(fs.readFileSync(MISSIONS_FILE, 'utf8')));
} catch (e) {
  console.error('\n[!] missions.json could not be loaded: ' + e.message + '\n    Fix the file and start again.\n');
  process.exit(1);
}
const missionsById = Core.missionMap(missions);
const missionsPayload = missions.map(Core.publicMission);

/* ---------- State: load, back up if corrupted ---------- */
function fileStamp() { return new Date().toISOString().replace(/[:.]/g, '-'); }
function sideFile(kind) { return DATA_FILE.replace(/\.json$/i, '') + '.' + kind + '-' + fileStamp() + '.json'; }

function loadState() {
  if (!fs.existsSync(DATA_FILE)) return { state: Core.emptyState(), note: 'data.json not found, starting fresh' };
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const st = Core.normalizeState(JSON.parse(raw));
    if (!st) throw new Error('unexpected structure');
    return { state: st, note: 'loaded ' + st.visitors.length + ' visitor(s) from data.json' };
  } catch (e) {
    const backup = sideFile('corrupt');
    try { fs.copyFileSync(DATA_FILE, backup); } catch (_) { /* nothing to copy */ }
    return { state: Core.emptyState(), note: 'data.json was unreadable (' + e.message + '). Backed up to ' + path.basename(backup) + ', starting clean' };
  }
}

const loaded = loadState();
let state = loaded.state;

/* Atomic write: temp file + fsync + rename (retries for Windows file locks). */
async function saveState() {
  const tmp = DATA_FILE + '.' + process.pid + '.tmp';
  const fh = await fsp.open(tmp, 'w');
  try {
    await fh.writeFile(JSON.stringify(state), 'utf8');
    await fh.sync();
  } finally {
    await fh.close();
  }
  for (let attempt = 0; ; attempt++) {
    try {
      await fsp.rename(tmp, DATA_FILE);
      return;
    } catch (e) {
      if (attempt >= 5 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e;
      await new Promise((r) => setTimeout(r, 40 * (attempt + 1)));
    }
  }
}

/* One mutation at a time: no two visitors can ever get the same mission from a race. */
let queue = Promise.resolve();
function withLock(fn) {
  const run = queue.then(fn);
  queue = run.catch(() => {});
  return run;
}

function mutate(fn) {
  return withLock(async () => {
    const snapshot = JSON.stringify(state);
    const result = fn(state);
    if (result && result.ok && result.changed !== false) {
      try {
        await saveState();
      } catch (e) {
        state = JSON.parse(snapshot); // keep memory and disk in step
        throw e;
      }
    }
    return result;
  });
}

function deps() {
  return { now: Date.now(), genId: () => crypto.randomBytes(12).toString('base64url') };
}

/* ---------- Small helpers ---------- */
function makeLimiter(max, windowMs) {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
  }, windowMs).unref();
  return (req, res, next) => {
    const key = req.ip || req.socket.remoteAddress || '?';
    const now = Date.now();
    let h = hits.get(key);
    if (!h || h.reset < now) { h = { count: 0, reset: now + windowMs }; hits.set(key, h); }
    h.count++;
    if (h.count > max) {
      res.set('Retry-After', String(Math.ceil((h.reset - now) / 1000)));
      return res.status(429).json({ error: 'rate_limited' });
    }
    next();
  };
}

function parseCookies(header) {
  const out = {};
  String(header || '').split(';').forEach((part) => {
    const i = part.indexOf('=');
    if (i > 0) {
      const k = part.slice(0, i).trim();
      try { out[k] = decodeURIComponent(part.slice(i + 1).trim()); } catch (_) { out[k] = ''; }
    }
  });
  return out;
}

function sha(s) { return crypto.createHash('sha256').update(String(s)).digest(); }
function passwordOk(input) { return typeof input === 'string' && crypto.timingSafeEqual(sha(input), sha(ADMIN_PASSWORD)); }

const sessions = new Map(); // token -> expiry (memory only; a restart asks admins to log in again)
function adminToken(req) {
  const t = parseCookies(req.headers.cookie).bx_admin;
  if (!t) return null;
  const exp = sessions.get(t);
  if (!exp) return null;
  if (exp < Date.now()) { sessions.delete(t); return null; }
  return t;
}

function visitorId(req) { return String(req.get('X-Visitor-Id') || '').slice(0, 64); }

function fail(res, r) { return res.status(r.http || 400).json({ error: r.error }); }

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/* ---------- App ---------- */
const app = express();
app.disable('x-powered-by');

app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
  });
  next();
});

app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (req.method === 'POST' && !req.is('application/json')) return res.status(415).json({ error: 'json_only' });
  next();
}, express.json({ limit: '8kb' }));

/* Visitor API */
app.post('/api/register', makeLimiter(10, 60 * 1000), wrap(async (req, res) => {
  const body = req.body || {};
  const r = await mutate((s) => Core.register(s, missions, {
    name: body.name, quiet: body.quiet === true, visitorId: visitorId(req)
  }, deps()));
  if (r.error) return fail(res, r);
  res.json({ visitor: Core.publicVisitor(r.visitor, missionsById) });
}));

app.get('/api/me', (req, res) => {
  const v = Core.findVisitor(state, visitorId(req));
  if (!v) return res.status(404).json({ error: 'not_found' });
  res.json({ visitor: Core.publicVisitor(v, missionsById) });
});

app.post('/api/complete', wrap(async (req, res) => {
  const answers = (req.body || {}).answers;
  const r = await mutate((s) => Core.complete(s, missionsById, visitorId(req), answers, deps()));
  if (r.error) return fail(res, r);
  res.json({ visitor: Core.publicVisitor(r.visitor, missionsById) });
}));

app.post('/api/swap', wrap(async (req, res) => {
  const r = await mutate((s) => Core.requestSwap(s, visitorId(req), deps()));
  if (r.error) return fail(res, r);
  res.json({ visitor: Core.publicVisitor(r.visitor, missionsById) });
}));

/* Admin API */
app.post('/api/admin/login', makeLimiter(8, 60 * 1000), (req, res) => {
  if (!passwordOk((req.body || {}).password)) return res.status(401).json({ error: 'wrong_password' });
  const token = crypto.randomBytes(24).toString('base64url');
  sessions.set(token, Date.now() + SESSION_HOURS * 3600 * 1000);
  res.set('Set-Cookie', 'bx_admin=' + token + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' + SESSION_HOURS * 3600);
  res.json({ ok: true });
});

app.post('/api/admin/logout', (req, res) => {
  const t = parseCookies(req.headers.cookie).bx_admin;
  if (t) sessions.delete(t);
  res.set('Set-Cookie', 'bx_admin=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
  res.json({ ok: true });
});

app.use('/api/admin', (req, res, next) => {
  if (!adminToken(req)) return res.status(401).json({ error: 'unauthorized' });
  next();
});

app.get('/api/admin/visitors', (req, res) => {
  const tag = Core.tag(state);
  const wantMissions = req.query.missions === '1';
  if (req.query.rev === tag && !wantMissions) return res.json({ rev: tag, same: true });
  const out = { rev: tag, stats: Core.stats(state), winners: Core.winners(state), visitors: Core.adminVisitors(state) };
  if (wantMissions) out.missions = missionsPayload;
  res.json(out);
});

app.post('/api/admin/status', wrap(async (req, res) => {
  const b = req.body || {};
  const r = await mutate((s) => Core.setStatus(s, String(b.id || ''), b.status, b.guessedBy, deps()));
  if (r.error) return fail(res, r);
  res.json({ ok: true });
}));

app.post('/api/admin/swap', wrap(async (req, res) => {
  const b = req.body || {};
  if (typeof b.approve !== 'boolean') return res.status(400).json({ error: 'bad_request' });
  const r = await mutate((s) => Core.decideSwap(s, missions, String(b.id || ''), b.approve, deps()));
  if (r.error) return fail(res, r);
  res.json({ ok: true });
}));

app.get('/api/admin/export.csv', (req, res) => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const name = 'boss-letters-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + '.csv';
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', 'attachment; filename="' + name + '"');
  res.send('\uFEFF' + Core.toCSV(state, missionsById));
});

app.post('/api/admin/reset', wrap(async (req, res) => {
  if ((req.body || {}).confirm !== 'RESET') return res.status(400).json({ error: 'confirm_required' });
  await withLock(async () => {
    if (fs.existsSync(DATA_FILE)) await fsp.copyFile(DATA_FILE, sideFile('backup'));
    state = Core.emptyState();
    await saveState();
  });
  res.json({ ok: true });
}));

app.use('/api', (req, res) => res.status(404).json({ error: 'not_found' }));

/* Pages */
app.use((req, res, next) => (req.path === '/admin/' ? res.redirect(301, '/admin') : next()));
app.get('/admin', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'admin.html')));
app.use(express.static(PUBLIC_DIR, { index: 'index.html', maxAge: '10m' }));
app.use((req, res) => res.status(404).sendFile(path.join(PUBLIC_DIR, 'index.html')));

/* Errors */
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'bad_json' });
  if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'too_large' });
  console.error('[error]', err);
  res.status(500).json({ error: 'server' });
});

/* ---------- Start ---------- */
function localIPs() {
  const out = [];
  Object.values(os.networkInterfaces()).forEach((list) => (list || []).forEach((i) => {
    if (i.family === 'IPv4' && !i.internal) out.push(i.address);
  }));
  return out;
}

withLock(saveState).then(() => {
  const server = app.listen(PORT, HOST, () => {
    console.log('\n🐾  The Boss\'s Secret Letters is running');
    console.log('    ' + loaded.note + ' · ' + missions.length + ' missions');
    console.log('    This laptop:  http://localhost:' + PORT);
    localIPs().forEach((ip) => console.log('    Visitors:     http://' + ip + ':' + PORT + '      Admin: http://' + ip + ':' + PORT + '/admin'));
    if (ADMIN_PASSWORD === 'change-me-brainerx') console.log('\n    [!] ADMIN_PASSWORD is not set — using the default. Set it before the event.');
    console.log('');
  });
  const stop = () => {
    console.log('\nSaving and stopping…');
    server.close();
    queue.then(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}).catch((e) => {
  console.error('[!] Cannot write ' + DATA_FILE + ': ' + e.message);
  process.exit(1);
});
