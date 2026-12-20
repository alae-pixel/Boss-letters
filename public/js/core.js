/*
 * core.js — pure game logic for "The Boss's Secret Letters" (visitor edition).
 * Used by server.js (Node) and can run in a browser (window.BossCore).
 * Every function works on a plain state object and never touches disk or network.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BossCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STATUSES = ['assigned', 'done'];
  var LIMITS = { name: 60, answer: 160, id: 64 };

  function err(code, http) { return { error: code, http: http || 400 }; }

  function randomEpoch() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function emptyState() {
    return { version: 2, epoch: randomEpoch(), rev: 0, seq: 0, used: [], lastMissionId: null, visitors: [] };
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
      if (!Number.isInteger(m.proofCount) || m.proofCount < 1 || m.proofCount > 10) throw new Error(where + ': proofCount must be 1-10 (the number of answer spaces)');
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
      var answers = Array.isArray(v.answers) ? v.answers.map(function (a) { return cleanText(a, LIMITS.answer); }) : [];
      var done = v.status && v.status !== 'assigned';
      out.visitors.push({
        id: v.id.slice(0, LIMITS.id),
        n: n,
        name: cleanText(v.name, LIMITS.name) || '?',
        missionId: v.missionId,
        prevMissionIds: Array.isArray(v.prevMissionIds) ? v.prevMissionIds.filter(Number.isInteger) : [],
        status: done ? 'done' : 'assigned',
        answers: answers,
        assignedAt: Number(v.assignedAt) || 0,
        completedAt: Number(v.completedAt) || null,
        swapUsed: v.swapUsed === true
      });
      if (n > maxN) maxN = n;
    });
    out.seq = Math.max(Number.isInteger(s.seq) ? s.seq : 0, maxN);
    return out;
  }

  /*
   * Pick a mission nobody has had in the current cycle.
   * When the pool is used up, a new cycle starts. Never the same mission twice in a row.
   */
  function pickMission(state, missions, exclude, rng) {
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
    var m = pickMission(state, missions, [], deps.rng);
    var v = {
      id: deps.genId(),
      n: ++state.seq,
      name: name,
      missionId: m.id,
      prevMissionIds: [],
      status: 'assigned',
      answers: [],
      assignedAt: deps.now,
      completedAt: null,
      swapUsed: false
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
    return { id: m.id, text_ar: m.text_ar, text_en: m.text_en, proofCount: m.proofCount };
  }

  /* What a visitor's own phone gets. */
  function publicVisitor(v, byId) {
    return {
      id: v.id,
      n: v.n,
      name: v.name,
      status: v.status,
      answers: v.answers,
      swapUsed: v.swapUsed,
      mission: publicMission(byId.get(v.missionId))
    };
  }

  /* The visitor fills one answer space per person/answer the mission asks for, then sends them. */
  function complete(state, byId, id, answers, deps) {
    var v = findVisitor(state, id);
    if (!v) return err('not_found', 404);
    if (v.status !== 'assigned' || v.completedAt) return err('already_submitted', 409);
    var m = byId.get(v.missionId);
    if (!m) return err('mission_missing', 409);
    if (!Array.isArray(answers) || answers.length !== m.proofCount) return err('answers_required');
    var clean = answers.map(function (a) { return cleanText(a, LIMITS.answer); });
    if (clean.some(function (a) { return !a; })) return err('answers_required');
    v.answers = clean;
    v.status = 'done';
    v.completedAt = deps.now;
    state.rev++;
    return { ok: true, visitor: v };
  }

  /* One swap per visitor, only before the answers are sent. The Boss hands over a fresh letter right away. */
  function swapMission(state, missions, id, deps) {
    var v = findVisitor(state, id);
    if (!v) return err('not_found', 404);
    if (v.swapUsed) return err('swap_used', 409);
    if (v.status !== 'assigned') return err('swap_not_allowed', 409);
    var m = pickMission(state, missions, [v.missionId].concat(v.prevMissionIds), deps.rng);
    v.prevMissionIds.push(v.missionId);
    v.missionId = m.id;
    v.answers = [];
    v.assignedAt = deps.now;
    v.swapUsed = true;
    state.rev++;
    return { ok: true, visitor: v };
  }

  return {
    STATUSES: STATUSES, LIMITS: LIMITS,
    emptyState: emptyState, normalizeState: normalizeState, validateMissions: validateMissions,
    cleanText: cleanText, pickMission: pickMission, findVisitor: findVisitor, missionMap: missionMap,
    register: register, publicVisitor: publicVisitor, publicMission: publicMission,
    complete: complete, swapMission: swapMission
  };
});
