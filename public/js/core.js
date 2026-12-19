/*
 * core.js — pure game logic for "The Boss's Secret Letters".
 * Used by server.js (Node) and can run in a browser (window.BossCore).
 * Every function works on a plain state object and never touches disk or network.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BossCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STATUSES = ['assigned', 'pending', 'verified', 'rejected', 'caught'];
  var DIFFICULTIES = ['quiet', 'social', 'bold'];
  var PROOF_TYPES = ['answers', 'judge', 'photo'];
  var LIMITS = { name: 60, answer: 160, guessedBy: 60, id: 64 };

  function err(code, http) { return { error: code, http: http || 400 }; }

  function randomEpoch() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function emptyState() {
    return { version: 1, epoch: randomEpoch(), rev: 0, seq: 0, used: [], lastMissionId: null, visitors: [] };
  }

  /* Remove control and bidi-override characters, collapse spaces, cut by code points. */
  function cleanText(value, max) {
    if (typeof value !== 'string') return '';
    var s = value
      .replace(/[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    var chars = Array.from(s);
    if (chars.length > max) s = chars.slice(0, max).join('').trim();
    return s;
  }

  function validateMissions(list) {
    if (!Array.isArray(list) || list.length === 0) throw new Error('missions must be a non-empty array');
    var seen = {};
    list.forEach(function (m, i) {
      var where = 'mission #' + (i + 1);
      if (!m || typeof m !== 'object') throw new Error(where + ' is not an object');
      if (!Number.isInteger(m.id) || m.id < 1) throw new Error(where + ': id must be a positive integer');
      if (seen[m.id]) throw new Error(where + ': duplicate id ' + m.id);
      seen[m.id] = true;
      if (typeof m.text_ar !== 'string' || !m.text_ar.trim()) throw new Error(where + ': text_ar is empty');
      if (typeof m.text_en !== 'string' || !m.text_en.trim()) throw new Error(where + ': text_en is empty');
      if (PROOF_TYPES.indexOf(m.proofType) < 0) throw new Error(where + ': proofType must be answers, judge or photo');
      if (!Number.isInteger(m.proofCount) || m.proofCount < 1 || m.proofCount > 10) throw new Error(where + ': proofCount must be 1-10');
    });
    return list;
  }

  /* Returns a repaired state, or null if the object is not usable at all. */
  function normalizeState(s) {
    if (!s || typeof s !== 'object' || !Array.isArray(s.visitors)) return null;
    var out = emptyState();
    out.epoch = typeof s.epoch === 'string' && s.epoch ? s.epoch : out.epoch;
    out.rev = Number.isInteger(s.rev) && s.rev >= 0 ? s.rev : 0;
    out.used = Array.isArray(s.used) ? s.used.filter(Number.isInteger) : [];
    out.lastMissionId = Number.isInteger(s.lastMissionId) ? s.lastMissionId : null;
    var maxN = 0;
    s.visitors.forEach(function (v) {
      if (!v || typeof v.id !== 'string' || !v.id || !Number.isInteger(v.missionId)) return;
      var n = Number.isInteger(v.n) ? v.n : 0;
      var fixed = {
        id: v.id.slice(0, LIMITS.id),
        n: n,
        name: cleanText(v.name, LIMITS.name) || '?',
        quiet: v.quiet === true,
        missionId: v.missionId,
        prevMissionIds: Array.isArray(v.prevMissionIds) ? v.prevMissionIds.filter(Number.isInteger) : [],
        status: STATUSES.indexOf(v.status) >= 0 ? v.status : 'assigned',
        answers: Array.isArray(v.answers) ? v.answers.map(function (a) { return cleanText(a, LIMITS.answer); }) : [],
        assignedAt: Number(v.assignedAt) || 0,
        completedAt: Number(v.completedAt) || null,
        decidedAt: Number(v.decidedAt) || null,
        guessedBy: cleanText(v.guessedBy, LIMITS.guessedBy),
        everCaught: v.everCaught === true,
        swapUsed: v.swapUsed === true,
        swap: v.swap && ['pending', 'approved', 'denied'].indexOf(v.swap.status) >= 0
          ? { status: v.swap.status, requestedAt: Number(v.swap.requestedAt) || 0, decidedAt: Number(v.swap.decidedAt) || null }
          : null
      };
      out.visitors.push(fixed);
      if (n > maxN) maxN = n;
    });
    out.seq = Math.max(Number.isInteger(s.seq) ? s.seq : 0, maxN);
    return out;
  }

  function tag(state) { return state.epoch + '.' + state.rev; }

  /*
   * Pick a mission nobody has had in the current cycle. Quiet visitors only get quiet missions.
   * When the pool is used up, a new cycle starts for that pool. Never the same mission twice in a row.
   */
  function pickMission(state, missions, quiet, exclude, rng) {
    rng = rng || Math.random;
    exclude = exclude || [];
    var pool = missions.slice();
    var used = {};
    state.used.forEach(function (id) { used[id] = true; });
    var cands = pool.filter(function (m) { return !used[m.id] && exclude.indexOf(m.id) < 0; });
    if (!cands.length) {
      var poolIds = {};
      pool.forEach(function (m) { poolIds[m.id] = true; });
      state.used = state.used.filter(function (id) { return !poolIds[id]; });
      cands = pool.filter(function (m) { return exclude.indexOf(m.id) < 0; });
    }
    if (cands.length > 1) {
      cands = cands.filter(function (m) { return m.id !== state.lastMissionId; });
    }
    if (!cands.length) cands = pool;
    var m = cands[Math.floor(rng() * cands.length)] || cands[0];
    if (state.used.indexOf(m.id) < 0) state.used.push(m.id);
    state.lastMissionId = m.id;
    return m;
  }

  function findVisitor(state, id) {
    if (typeof id !== 'string' || !id || id.length > LIMITS.id) return null;
    for (var i = 0; i < state.visitors.length; i++) if (state.visitors[i].id === id) return state.visitors[i];
    return null;
  }

  function register(state, missions, input, deps) {
    input = input || {};
    var existing = findVisitor(state, input.visitorId);
    if (existing) return { ok: true, visitor: existing, changed: false };
    var name = cleanText(input.name, LIMITS.name);
    if (!name) return err('name_required');
    var m = pickMission(state, missions, input.quiet === true, [], deps.rng);
    var v = {
      id: deps.genId(),
      n: ++state.seq,
      name: name,
      quiet: input.quiet === true,
      missionId: m.id,
      prevMissionIds: [],
      status: 'assigned',
      answers: [],
      assignedAt: deps.now,
      completedAt: null,
      decidedAt: null,
      guessedBy: '',
      everCaught: false,
      swapUsed: false,
      swap: null
    };
    state.visitors.push(v);
    state.rev++;
    return { ok: true, visitor: v };
  }

  function missionMap(missions) {
    var map = new Map();
    missions.forEach(function (m) { map.set(m.id, m); });
    return map;
  }

  function publicMission(m) {
    if (!m) return null;
    return { id: m.id, text_ar: m.text_ar, text_en: m.text_en, proofType: m.proofType, proofCount: m.proofCount };
  }

  /* What a visitor's own phone gets: small, and no admin-only fields. */
  function publicVisitor(v, byId) {
    return {
      id: v.id,
      n: v.n,
      name: v.name,
      status: v.status,
      answers: v.answers,
      swapUsed: v.swapUsed,
      swap: v.swap ? v.swap.status : null,
      mission: publicMission(byId.get(v.missionId))
    };
  }

  function complete(state, byId, id, answers, deps) {
    var v = findVisitor(state, id);
    if (!v) return err('not_found', 404);
    if (v.status !== 'assigned' || v.completedAt) return err('already_submitted', 409);
    if (v.swap && v.swap.status === 'pending') return err('swap_pending', 409);
    var m = byId.get(v.missionId);
    if (!m) return err('mission_missing', 409);
    var clean = [];
    if (m.proofType === 'answers') {
      if (!Array.isArray(answers) || answers.length !== m.proofCount) return err('answers_required');
      clean = answers.map(function (a) { return cleanText(a, LIMITS.answer); });
      if (clean.some(function (a) { return !a; })) return err('answers_required');
    }
    v.answers = clean;
    v.status = 'pending';
    v.completedAt = deps.now;
    state.rev++;
    return { ok: true, visitor: v };
  }

  function requestSwap(state, id, deps) {
    var v = findVisitor(state, id);
    if (!v) return err('not_found', 404);
    if (v.swapUsed) return err('swap_used', 409);
    if (v.status !== 'assigned') return err('swap_not_allowed', 409);
    v.swapUsed = true;
    v.swap = { status: 'pending', requestedAt: deps.now, decidedAt: null };
    state.rev++;
    return { ok: true, visitor: v };
  }

  function setStatus(state, id, status, guessedBy, deps) {
    var v = findVisitor(state, id);
    if (!v) return err('not_found', 404);
    if (STATUSES.indexOf(status) < 0) return err('bad_status');
    if (status === 'caught') {
      v.guessedBy = cleanText(guessedBy, LIMITS.guessedBy);
      v.everCaught = true;
    }
    if (status === 'assigned') v.completedAt = null;
    v.status = status;
    v.decidedAt = deps.now;
    state.rev++;
    return { ok: true, visitor: v };
  }

  function decideSwap(state, missions, id, approve, deps) {
    var v = findVisitor(state, id);
    if (!v) return err('not_found', 404);
    if (!v.swap || v.swap.status !== 'pending') return err('no_swap_pending', 409);
    if (approve) {
      var m = pickMission(state, missions, v.quiet, [v.missionId].concat(v.prevMissionIds), deps.rng);
      v.prevMissionIds.push(v.missionId);
      v.missionId = m.id;
      v.status = 'assigned';
      v.answers = [];
      v.completedAt = null;
      v.assignedAt = deps.now;
      v.swap.status = 'approved';
    } else {
      v.swap.status = 'denied';
    }
    v.swap.decidedAt = deps.now;
    state.rev++;
    return { ok: true, visitor: v };
  }

  function stats(state) {
    var s = { total: state.visitors.length, assigned: 0, pending: 0, verified: 0, rejected: 0, caught: 0, swaps: 0 };
    state.visitors.forEach(function (v) {
      s[v.status]++;
      if (v.swap && v.swap.status === 'pending') s.swaps++;
    });
    return s;
  }

  function winners(state) {
    var agents = state.visitors
      .filter(function (v) { return v.status === 'verified' && !v.everCaught; })
      .sort(function (a, b) { return (a.decidedAt || 0) - (b.decidedAt || 0); })
      .slice(0, 10)
      .map(function (v) { return { n: v.n, name: v.name }; });
    var tally = {};
    state.visitors.forEach(function (v) {
      if (!v.guessedBy || !v.everCaught) return;
      var key = v.guessedBy.toLocaleLowerCase();
      if (!tally[key]) tally[key] = { name: v.guessedBy, count: 0 };
      tally[key].count++;
    });
    var detectives = Object.keys(tally)
      .map(function (k) { return tally[k]; })
      .sort(function (a, b) { return b.count - a.count || a.name.localeCompare(b.name); })
      .slice(0, 5);
    return { agents: agents, detectives: detectives };
  }

  function adminVisitors(state) {
    return state.visitors.map(function (v) {
      return {
        id: v.id, n: v.n, name: v.name, quiet: v.quiet, missionId: v.missionId, status: v.status,
        answers: v.answers, assignedAt: v.assignedAt, guessedBy: v.guessedBy,
        swap: v.swap ? v.swap.status : null, swapUsed: v.swapUsed
      };
    });
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function localTime(t) {
    if (!t) return '';
    var d = new Date(t);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' +
      pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }

  /* CSV cell: always quoted; a leading = + - @ gets a ' so spreadsheets never run it as a formula. */
  function csvCell(value) {
    var s = value == null ? '' : String(value);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  /* Returns CSV text without BOM (the caller adds \uFEFF). */
  function toCSV(state, byId) {
    var head = ['#', 'name', 'status', 'mission_id', 'proof_type', 'mission_ar', 'mission_en',
      'answers', 'guessed_by', 'swap', 'quiet_requested', 'assigned_at', 'completed_at', 'decided_at', 'visitor_id'];
    var rows = [head.map(csvCell).join(',')];
    state.visitors.slice().sort(function (a, b) { return a.n - b.n; }).forEach(function (v) {
      var m = byId.get(v.missionId) || {};
      rows.push([
        v.n, v.name, v.status, v.missionId, m.proofType || '', m.text_ar || '', m.text_en || '',
        v.answers.join(' | '), v.guessedBy, v.swap ? v.swap.status : '', v.quiet ? 'yes' : 'no',
        localTime(v.assignedAt), localTime(v.completedAt), localTime(v.decidedAt), v.id
      ].map(csvCell).join(','));
    });
    return rows.join('\r\n') + '\r\n';
  }

  return {
    STATUSES: STATUSES, DIFFICULTIES: DIFFICULTIES, PROOF_TYPES: PROOF_TYPES, LIMITS: LIMITS,
    emptyState: emptyState, normalizeState: normalizeState, validateMissions: validateMissions,
    cleanText: cleanText, tag: tag, pickMission: pickMission, findVisitor: findVisitor, missionMap: missionMap,
    register: register, publicVisitor: publicVisitor, publicMission: publicMission, complete: complete,
    requestSwap: requestSwap, setStatus: setStatus, decideSwap: decideSwap,
    stats: stats, winners: winners, adminVisitors: adminVisitors, toCSV: toCSV
  };
});
