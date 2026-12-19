/* admin.js — The Boss's desk: live table, verdicts, swaps, winners, CSV export, reset. */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var S = {
    rev: '',
    data: null,
    missions: new Map(),
    open: new Set(),        // ids whose answers are expanded
    timer: null,
    lastOk: 0,
    caughtId: null
  };
  var STATUSES = ['assigned', 'pending', 'verified', 'rejected', 'caught'];

  /* ---------- Start ---------- */
  function init() {
    BX.mountDecor();
    BX.applyLang();
    BX.onLang(function () { fillFilters(); render(); setConn(); });
    fillFilters();
    refresh(true).then(function (code) {
      if (code === 401) showLogin();
      else { showDash(); startTimer(); }
    });
  }

  function showLogin() {
    stopTimer();
    $('dash').hidden = true;
    $('login').hidden = false;
    setTimeout(function () { $('password').focus(); }, 50);
  }
  function showDash() { $('login').hidden = true; $('dash').hidden = false; }

  function startTimer() {
    stopTimer();
    S.timer = setInterval(function () { if (!document.hidden) refresh(false); }, 5000);
  }
  function stopTimer() { clearInterval(S.timer); S.timer = null; }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && S.timer) refresh(false); });

  /* ---------- Data ---------- */
  function refresh(force) {
    var url = 'api/admin/visitors?rev=' + encodeURIComponent(force ? '' : S.rev) + (S.missions.size ? '' : '&missions=1');
    return BX.api('GET', url).then(function (r) {
      if (r.status === 401) { showLogin(); return 401; }
      if (!r.ok) { S.lastOk = -1; setConn(); return r.status; }
      S.lastOk = Date.now();
      setConn();
      if (r.data.same) return 200;
      if (r.data.missions) S.missions = new Map(r.data.missions.map(function (m) { return [m.id, m]; }));
      S.rev = r.data.rev;
      S.data = r.data;
      render();
      return 200;
    });
  }

  function setConn() {
    var el = $('conn');
    if (S.lastOk > 0) {
      var t = new Date(S.lastOk).toLocaleTimeString(BX.lang === 'ar' ? 'ar-DZ' : 'en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      el.textContent = BX.t('live') + ' · ' + BX.t('updated_at', { t: t });
      el.classList.remove('off');
    } else if (S.lastOk < 0) {
      el.textContent = BX.t('offline');
      el.classList.add('off');
    }
  }

  /* ---------- Render ---------- */
  function fillFilters() {
    var st = $('f-status');
    var sv = st.value;
    st.innerHTML = '<option value="">' + BX.esc(BX.t('all_statuses')) + '</option>' +
      STATUSES.map(function (s) { return '<option value="' + s + '">' + BX.esc(BX.t('status_' + s)) + '</option>'; }).join('') +
      '<option value="swap">🔁 ' + BX.esc(BX.t('filter_swaps')) + '</option>';
    st.value = sv;
  }

  function render() {
    if (!S.data) return;
    renderStats(S.data.stats);
    renderWinners(S.data.winners);
    renderRows();
  }

  function renderStats(s) {
    var cards = [
      ['total', '#1228E0'], ['assigned', '#F5C842'], ['pending', '#2F5BFF'], ['verified', '#1E8E53'],
      ['rejected', '#B3121F'], ['caught', '#6B7280'], ['swaps', '#D4AF37']
    ];
    $('stats').innerHTML = cards.map(function (c) {
      return '<div class="stat" style="--c:' + c[1] + '"><b>' + Number(s[c[0]] || 0) + '</b><span>' + BX.esc(BX.t('stat_' + c[0])) + '</span></div>';
    }).join('');
  }

  function renderWinners(w) {
    var none = '<li class="none">' + BX.esc(BX.t('no_winner_yet')) + '</li>';
    $('win-agents').innerHTML = w.agents.length ? w.agents.map(function (a) {
      return '<li><bdi>' + BX.esc(a.name) + '</bdi><span class="count">#' + a.n + '</span></li>';
    }).join('') : none;
    $('win-detectives').innerHTML = w.detectives.length ? w.detectives.map(function (d) {
      return '<li><bdi>' + BX.esc(d.name) + '</bdi><span class="count">' + BX.esc(BX.t('guesses_count', { n: d.count })) + '</span></li>';
    }).join('') : none;
  }

  function filtered() {
    var q = $('f-search').value.trim().toLocaleLowerCase();
    var st = $('f-status').value;
    return S.data.visitors.filter(function (v) {
      if (q && v.name.toLocaleLowerCase().indexOf(q) < 0 && String(v.n) !== q.replace('#', '')) return false;
      if (st === 'swap') { if (v.swap !== 'pending') return false; }
      else if (st && v.status !== st) return false;
      return true;
    }).sort(function (a, b) {
      var sa = a.swap === 'pending' ? 1 : 0, sb = b.swap === 'pending' ? 1 : 0;
      return sb - sa || b.n - a.n;
    });
  }

  function timeText(t) {
    if (!t) return '';
    return new Date(t).toLocaleTimeString(BX.lang === 'ar' ? 'ar-DZ' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
  }

  function renderRows() {
    var list = filtered();
    var L = function (k) { return ' data-l="' + BX.esc(BX.t(k)) + '"'; };
    $('rows').innerHTML = list.map(function (v) {
      var m = S.missions.get(v.missionId);
      var text = m ? (BX.lang === 'en' ? m.text_en : m.text_ar) : '—';
      var answers = v.answers && v.answers.length
        ? '<details data-id="' + BX.esc(v.id) + '"' + (S.open.has(v.id) ? ' open' : '') + '><summary>' + BX.esc(BX.t('answers_count', { n: v.answers.length })) + '</summary><ol>' +
          v.answers.map(function (a) { return '<li><bdi>' + BX.esc(a) + '</bdi></li>'; }).join('') + '</ol></details>'
        : '<span class="muted">' + BX.t('no_answers') + '</span>';
      var swapPending = v.swap === 'pending';
      var acts = '<div class="actions">' +
        '<button class="act act-verify" data-act="verified" data-id="' + BX.esc(v.id) + '"' + (v.status === 'verified' ? ' disabled' : '') + '>⭐ ' + BX.esc(BX.t('act_verify')) + '</button>' +
        '<button class="act act-reject" data-act="rejected" data-id="' + BX.esc(v.id) + '"' + (v.status === 'rejected' ? ' disabled' : '') + '>😾 ' + BX.esc(BX.t('act_reject')) + '</button>' +
        '<button class="act act-caught" data-act="caught" data-id="' + BX.esc(v.id) + '">👀 ' + BX.esc(BX.t('act_caught')) + '</button>' +
        (swapPending
          ? '<button class="act act-approve" data-act="swap-yes" data-id="' + BX.esc(v.id) + '">🔁 ' + BX.esc(BX.t('act_approve_swap')) + '</button>' +
            '<button class="act act-deny" data-act="swap-no" data-id="' + BX.esc(v.id) + '">✋ ' + BX.esc(BX.t('act_deny_swap')) + '</button>'
          : '') +
        '</div>';
      return '<tr class="' + (swapPending ? 'swap-row' : '') + '">' +
        '<td class="num"' + L('col_num') + '>' + v.n + '</td>' +
        '<td' + L('col_name') + '><span class="name"><bdi>' + BX.esc(v.name) + '</bdi></span>' + (v.quiet ? '<span class="tag">🤫 ' + BX.esc(BX.t('quiet_tag')) + '</span>' : '') + '</td>' +
        '<td' + L('col_mission') + '><div class="mission">' + BX.esc(text) + '</div>' + (swapPending ? '<span class="tag tag-swap">🔁 ' + BX.esc(BX.t('swap_requested')) + '</span>' : '') + '</td>' +
        '<td' + L('col_time') + '>' + BX.esc(timeText(v.assignedAt)) + '</td>' +
        '<td' + L('col_status') + '><div>' + BX.badge(v.status) + (v.status === 'caught' && v.guessedBy ? '<div class="muted">' + BX.esc(BX.t('guessed_by_line', { name: v.guessedBy })) + '</div>' : '') + '</div></td>' +
        '<td' + L('col_answers') + '>' + answers + '</td>' +
        '<td' + L('col_actions') + '>' + acts + '</td>' +
        '</tr>';
    }).join('');
    var empty = $('empty');
    empty.hidden = list.length > 0;
    empty.textContent = S.data.visitors.length ? BX.t('no_results') : BX.t('no_visitors');
  }

  ['f-search', 'f-status'].forEach(function (id) {
    $(id).addEventListener(id === 'f-search' ? 'input' : 'change', function () { if (S.data) renderRows(); });
  });

  $('rows').addEventListener('toggle', function (e) {
    var d = e.target;
    if (d.tagName !== 'DETAILS') return;
    var id = d.getAttribute('data-id');
    if (d.open) S.open.add(id); else S.open.delete(id);
  }, true);

  /* ---------- Row actions ---------- */
  var acting = false;
  function post(url, body) {
    if (acting) return Promise.resolve();
    acting = true;
    return BX.api('POST', url, body).then(function (r) {
      acting = false;
      if (r.status === 401) { showLogin(); return; }
      if (!r.ok) { BX.toast(BX.errText(r), 'error'); }
      else BX.toast(BX.t('action_done'), 'ok');
      return refresh(true);
    });
  }

  $('rows').addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-act]');
    if (!btn || btn.disabled) return;
    var id = btn.getAttribute('data-id'), act = btn.getAttribute('data-act');
    if (act === 'caught') return openCaught(id);
    if (act === 'swap-yes' || act === 'swap-no') return post('api/admin/swap', { id: id, approve: act === 'swap-yes' });
    post('api/admin/status', { id: id, status: act });
  });

  /* ---------- Modals ---------- */
  var lastFocus = null;
  function openModal(id, focusId) {
    lastFocus = document.activeElement;
    $(id).hidden = false;
    setTimeout(function () { $(focusId).focus(); }, 30);
  }
  function closeModal(id) {
    $(id).hidden = true;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  document.querySelectorAll('.modal').forEach(function (m) {
    m.addEventListener('click', function (e) { if (e.target === m || e.target.hasAttribute('data-close')) closeModal(m.id); });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    document.querySelectorAll('.modal').forEach(function (m) { if (!m.hidden) closeModal(m.id); });
  });

  function openCaught(id) {
    var v = S.data.visitors.find(function (x) { return x.id === id; });
    S.caughtId = id;
    $('caught-who').textContent = v ? '#' + v.n + ' · ' + v.name : '';
    $('guessed-by').value = v && v.guessedBy ? v.guessedBy : '';
    openModal('caught-modal', 'guessed-by');
  }
  $('caught-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var id = S.caughtId;
    closeModal('caught-modal');
    post('api/admin/status', { id: id, status: 'caught', guessedBy: $('guessed-by').value.trim() });
  });

  $('reset-btn').addEventListener('click', function () {
    $('reset-input').value = '';
    $('reset-go').disabled = true;
    openModal('reset-modal', 'reset-input');
  });
  $('reset-input').addEventListener('input', function () { $('reset-go').disabled = this.value.trim() !== 'RESET'; });
  $('reset-form').addEventListener('submit', function (e) {
    e.preventDefault();
    if ($('reset-input').value.trim() !== 'RESET') return;
    $('reset-go').disabled = true;
    BX.api('POST', 'api/admin/reset', { confirm: 'RESET' }).then(function (r) {
      closeModal('reset-modal');
      if (r.status === 401) { showLogin(); return; }
      if (!r.ok) { BX.toast(BX.errText(r), 'error'); return; }
      S.open.clear();
      BX.toast(BX.t('reset_done'), 'ok');
      refresh(true);
    });
  });

  /* ---------- Export (fetch + blob so it works behind the session cookie) ---------- */
  $('export-btn').addEventListener('click', function () {
    var btn = this;
    btn.disabled = true;
    fetch('api/admin/export.csv', { credentials: 'same-origin', cache: 'no-store' }).then(function (res) {
      if (res.status === 401) { showLogin(); throw new Error('401'); }
      if (!res.ok) throw new Error(String(res.status));
      var cd = res.headers.get('Content-Disposition') || '';
      var m = cd.match(/filename="([^"]+)"/);
      return res.blob().then(function (b) { return { blob: b, name: m ? m[1] : 'boss-letters.csv' }; });
    }).then(function (f) {
      var url = URL.createObjectURL(f.blob);
      var a = document.createElement('a');
      a.href = url; a.download = f.name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
    }).catch(function (e) {
      if (e.message !== '401') BX.toast(BX.t('export_failed'), 'error');
    }).then(function () { btn.disabled = false; });
  });

  /* ---------- Login / logout ---------- */
  $('login-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var pw = $('password').value;
    var errEl = $('login-error');
    if (!pw) { $('password').focus(); return; }
    $('login-btn').disabled = true;
    BX.api('POST', 'api/admin/login', { password: pw }).then(function (r) {
      $('login-btn').disabled = false;
      if (!r.ok) { errEl.textContent = BX.errText(r); errEl.hidden = false; return; }
      errEl.hidden = true;
      $('password').value = '';
      showDash();
      refresh(true).then(startTimer);
    });
  });

  $('logout-btn').addEventListener('click', function () {
    BX.api('POST', 'api/admin/logout', {}).then(function () {
      S.data = null; S.rev = '';
      showLogin();
    });
  });

  init();
})();
