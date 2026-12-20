/* visitor.js — the visitor's phone: register, open the envelope, answer the mission, swap once. */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var KEY_ID = 'bx_visitor_id';
  var KEY_OPENED = 'bx_opened';      // "<visitorId>:<missionId>" once that envelope was opened
  var KEY_DRAFT = 'bx_draft';        // typed answers survive a refresh
  var KEY_SEEN = 'bx_seen_status';   // to celebrate a change only once

  var me = null;
  var current = 'loading';
  var busy = false;
  var hideTimer = null;
  var typingTimer = null;
  var proofBuiltFor = '';

  function show(name) {
    ['loading', 'welcome', 'envelope', 'agent'].forEach(function (s) { $('screen-' + s).hidden = s !== name; });
    if (current !== name) window.scrollTo(0, 0);
    current = name;
  }

  function idHeader() {
    var id = BX.store.get(KEY_ID);
    return id ? { 'X-Visitor-Id': id } : {};
  }

  function openedKey() { return me.id + ':' + (me.mission ? me.mission.id : 'none'); }
  function missionText(m) { return m ? (BX.lang === 'en' ? m.text_en : m.text_ar) : BX.t('mission_unavailable'); }

  /* ---------- Start ---------- */
  function init() {
    BX.mountDecor();
    BX.applyLang();
    BX.preloadBoss();
    BX.onLang(function () { if (me) render(); });
    if (!BX.store.get(KEY_ID)) { show('welcome'); return; }
    loadMe(true);
  }

  function loadMe(first) {
    return BX.api('GET', 'api/me', undefined, idHeader()).then(function (r) {
      if (r.ok) { accept(r.data.visitor, first); return; }
      if (r.status === 404) { forget(!first); return; }
      if (first) {
        show('loading');
        BX.toast(BX.errText(r), 'error');
        setTimeout(function () { loadMe(true); }, 3000);
      }
    });
  }

  function forget(announce) {
    BX.store.del(KEY_ID); BX.store.del(KEY_OPENED); BX.store.del(KEY_DRAFT); BX.store.del(KEY_SEEN);
    me = null; proofBuiltFor = '';
    show('welcome');
    if (announce) BX.toast(BX.t('event_reset'));
  }

  /* Take a fresh visitor object from the server and route to the right screen. */
  function accept(v, first) {
    var prev = me;
    me = v;
    BX.store.set(KEY_ID, v.id);
    if (prev && prev.mission && v.mission && prev.mission.id !== v.mission.id) {
      BX.toast(BX.t('swap_approved'), 'ok');
      proofBuiltFor = '';
    }
    if (BX.store.get(KEY_OPENED) !== openedKey()) {
      if (current !== 'envelope' || first) prepareEnvelope();
      show('envelope');
      return;
    }
    render();
    if (current !== 'agent') { show('agent'); hideLetter(); }
  }

  /* ---------- Welcome ---------- */
  $('register-form').addEventListener('submit', function (e) {
    e.preventDefault();
    if (busy) return;
    var input = $('name');
    var name = input.value.replace(/\s+/g, ' ').trim();
    var errEl = $('name-error');
    if (!name) { errEl.textContent = BX.t('err_name_required'); errEl.hidden = false; input.focus(); return; }
    errEl.hidden = true;
    busy = true; $('register-btn').disabled = true;
    BX.api('POST', 'api/register', { name: name, quiet: false }, idHeader()).then(function (r) {
      busy = false; $('register-btn').disabled = false;
      if (!r.ok) { errEl.textContent = BX.errText(r); errEl.hidden = false; return; }
      accept(r.data.visitor, true);
    });
  });
  $('name').addEventListener('input', function () { $('name-error').hidden = true; });

  /* ---------- Envelope ---------- */
  function prepareEnvelope() {
    var env = $('envelope');
    env.classList.remove('open');
    env.disabled = false;
    $('env-to').textContent = BX.t('env_to', { name: me.name });
  }
  BX.onLang(function () { if (me && current === 'envelope') $('env-to').textContent = BX.t('env_to', { name: me.name }); });

  $('envelope').addEventListener('click', function () {
    var env = $('envelope');
    if (env.classList.contains('open') || !me) return;
    env.classList.add('open');
    env.disabled = true;
    BX.store.set(KEY_OPENED, openedKey());
    setTimeout(function () {
      render();
      show('agent');
      showLetter(true);
    }, BX.reducedMotion ? 150 : 1350);
  });

  /* ---------- Letter: shown once, then hidden behind a button ---------- */
  function fillLetter() {
    var m = me.mission;
    $('letter-stamp').innerHTML = '';
    $('letter-to').textContent = BX.t('letter_to', { name: me.name });
    $('letter-text').textContent = missionText(m);
    var proof = m ? (m.proofCount === 1 ? BX.t('proof_answers_1') : BX.t('proof_answers', { n: m.proofCount })) : '';
    $('letter-proof').textContent = proof;
  }

  function typeOut(el, text) {
    clearInterval(typingTimer);
    if (BX.reducedMotion) { el.textContent = text; return; }
    var chars = Array.from(text), i = 0;
    el.textContent = '';
    el.classList.add('typing');
    typingTimer = setInterval(function () {
      i += 2;
      el.textContent = chars.slice(0, i).join('');
      if (i >= chars.length) { clearInterval(typingTimer); el.classList.remove('typing'); el.textContent = text; }
    }, 35);
  }

  function showLetter(typing) {
    fillLetter();
    $('letter').hidden = false;
    $('letter-hidden').hidden = true;
    setBubble('boss_reveal');
    if (typing) typeOut($('letter-text'), missionText(me.mission));
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hideLetter, 45000);
  }

  function hideLetter() {
    clearTimeout(hideTimer);
    clearInterval(typingTimer);
    $('letter-text').classList.remove('typing');
    $('letter').hidden = true;
    $('letter-hidden').hidden = false;
    if (me) setBubble(bubbleKey());
  }

  $('show-btn').addEventListener('click', function () { showLetter(false); });
  $('hide-btn').addEventListener('click', hideLetter);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { if (current === 'agent') hideLetter(); }
    else if (me) loadMe(false);
  });

  /* ---------- Agent screen ---------- */
  function bubbleKey() { return 'boss_' + me.status; }

  var POSE = {
    boss_welcome: 'front', boss_assigned: 'front', boss_done: 'front',
    boss_envelope: 'tilt', boss_reveal: 'tilt'
  };

  function setBubble(key) {
    BX.setBossPose($('agent-boss'), POSE[key] || 'front');
    var b = $('agent-bubble');
    if (b.getAttribute('data-key') === key && b.textContent) return;
    b.setAttribute('data-key', key);
    b.textContent = BX.t(key);
    var row = $('agent-boss');
    row.classList.remove('bounce'); void row.offsetWidth; row.classList.add('bounce');
  }

  function render() {
    $('agent-number').textContent = BX.t('agent_number', { n: me.n });
    $('agent-name').textContent = BX.t('agent_title', { name: me.name });
    $('agent-status').innerHTML = BX.badge(me.status);

    if (!$('letter').hidden) { fillLetter(); setBubble('boss_reveal'); }
    else setBubble(bubbleKey());
    $('agent-bubble').textContent = BX.t($('agent-bubble').getAttribute('data-key'));

    var canFinish = me.status === 'assigned' && !!me.mission;
    $('proof').hidden = !canFinish;
    if (canFinish) buildProof();

    var done = me.status === 'done';
    $('done-card').hidden = !done;
    if (done) {
      $('done-text').textContent = BX.t('done_text');
      var list = $('done-answers');
      list.innerHTML = '';
      (me.answers || []).forEach(function (a) {
        var li = document.createElement('li');
        li.textContent = a;
        list.appendChild(li);
      });
      $('done-answers-wrap').hidden = !list.children.length;
      $('done-answers-title').textContent = BX.t('your_answers');
    }

    var canSwap = me.status === 'assigned' && !me.swapUsed;
    $('swap-box').hidden = !canSwap;
    resetConfirm($('swap-btn'), 'swap_btn');
    resetConfirm($('finish-btn'), 'finish_btn');

    var seen = BX.store.get(KEY_SEEN);
    var mark = me.id + ':' + me.status;
    if (seen !== mark) {
      if (me.status === 'done' && seen) BX.confetti();
      BX.store.set(KEY_SEEN, mark);
    }
  }

  /* ---------- Proof ---------- */
  function readDraft() {
    try {
      var d = JSON.parse(BX.store.get(KEY_DRAFT) || 'null');
      return d && d.k === openedKey() && Array.isArray(d.a) ? d.a : [];
    } catch (e) { return []; }
  }

  function saveDraft() {
    var vals = Array.prototype.map.call(document.querySelectorAll('#proof-body input'), function (i) { return i.value; });
    BX.store.set(KEY_DRAFT, JSON.stringify({ k: openedKey(), a: vals }));
  }

  function buildProof() {
    var m = me.mission;
    var key = openedKey() + ':' + BX.lang;
    if (proofBuiltFor === key) return;
    var draft = proofBuiltFor ? Array.prototype.map.call(document.querySelectorAll('#proof-body input'), function (i) { return i.value; }) : readDraft();
    proofBuiltFor = key;
    var body = $('proof-body');
    var html = '<div class="proof-list">';
    for (var i = 0; i < m.proofCount; i++) {
      html += '<label>' + BX.esc(BX.t('answer_label', { i: i + 1 })) +
        '<input class="input" type="text" maxlength="160" dir="auto" autocomplete="off" data-i="' + i + '" placeholder="' + BX.esc(BX.t('answer_placeholder')) + '"></label>';
    }
    body.innerHTML = html + '</div>';
    body.querySelectorAll('input').forEach(function (inp, idx) {
      inp.value = draft[idx] || '';
      inp.addEventListener('input', function () { saveDraft(); $('proof-error').hidden = true; });
    });
  }

  /* Two taps to confirm, so a stray tap never submits. */
  function armOrRun(btn, labelKey, run) {
    if (btn.classList.contains('confirming')) { resetConfirm(btn, labelKey); run(); return; }
    btn.classList.add('confirming');
    btn.textContent = BX.t('confirm_again');
    clearTimeout(btn._t);
    btn._t = setTimeout(function () { resetConfirm(btn, labelKey); }, 4000);
  }
  function resetConfirm(btn, labelKey) {
    clearTimeout(btn._t);
    btn.classList.remove('confirming');
    btn.textContent = BX.t(labelKey);
  }

  $('finish-btn').addEventListener('click', function () {
    if (busy || !me || !me.mission) return;
    var m = me.mission;
    var errEl = $('proof-error');
    var answers = Array.prototype.map.call(document.querySelectorAll('#proof-body input'), function (i) { return i.value.replace(/\s+/g, ' ').trim(); });
    if (answers.length !== m.proofCount || answers.some(function (a) { return !a; })) {
      errEl.textContent = BX.t('err_answers_required'); errEl.hidden = false;
      var empty = Array.prototype.find.call(document.querySelectorAll('#proof-body input'), function (i) { return !i.value.trim(); });
      if (empty) empty.focus();
      return;
    }
    errEl.hidden = true;
    var btn = $('finish-btn');
    armOrRun(btn, 'finish_btn', function () {
      busy = true; btn.disabled = true;
      BX.api('POST', 'api/complete', { answers: answers }, idHeader()).then(function (r) {
        busy = false; btn.disabled = false;
        if (r.ok) { BX.store.del(KEY_DRAFT); accept(r.data.visitor); window.scrollTo({ top: 0, behavior: BX.reducedMotion ? 'auto' : 'smooth' }); return; }
        if (r.status === 404) { forget(true); return; }
        errEl.textContent = BX.errText(r); errEl.hidden = false;
        if (r.status === 409) loadMe(false);
      });
    });
  });

  $('swap-btn').addEventListener('click', function () {
    if (busy || !me) return;
    var btn = $('swap-btn');
    armOrRun(btn, 'swap_btn', function () {
      busy = true; btn.disabled = true;
      BX.api('POST', 'api/swap', {}, idHeader()).then(function (r) {
        busy = false; btn.disabled = false;
        if (r.ok) { BX.store.del(KEY_DRAFT); accept(r.data.visitor); return; }
        if (r.status === 404) { forget(true); return; }
        BX.toast(BX.errText(r), 'error');
        if (r.status === 409) loadMe(false);
      });
    });
  });

  init();
})();
