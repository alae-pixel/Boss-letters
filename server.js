'use strict';
/*
 * The Boss's Secret Letters — BrainerX open doors, 20.12.2026
 * Express server (visitors only), no database: everything lives in data.json (atomic writes + in-process lock).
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
const DATA_FILE = path.resolve(process.env.DATA_FILE || path.join(__dirname, 'data.json'));
const MISSIONS_FILE = path.join(__dirname, 'missions.json');
const PUBLIC_DIR = path.join(__dirname, 'public');

/* ---------- Missions (edited by hand in missions.json) ---------- */
let missions;
try {
  missions = Core.validateMissions(JSON.parse(fs.readFileSync(MISSIONS_FILE, 'utf8')));
} catch (e) {
  console.error('\n[!] missions.json could not be loaded: ' + e.message + '\n    Fix the file and start again.\n');
  process.exit(1);
}
const missionsById = Core.missionMap(missions);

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
  const r = await mutate((s) => Core.swapMission(s, missions, visitorId(req), deps()));
  if (r.error) return fail(res, r);
  res.json({ visitor: Core.publicVisitor(r.visitor, missionsById) });
}));

app.use('/api', (req, res) => res.status(404).json({ error: 'not_found' }));

/* Pages */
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
    localIPs().forEach((ip) => console.log('    Visitors:     http://' + ip + ':' + PORT));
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
