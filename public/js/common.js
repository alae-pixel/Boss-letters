/* common.js — storage, language, API calls and all inline SVG drawings. Shared by visitor and admin pages. */
(function () {
  'use strict';

  var memory = {};
  var store = {
    get: function (k) { try { var v = localStorage.getItem(k); return v === null && k in memory ? memory[k] : v; } catch (e) { return k in memory ? memory[k] : null; } },
    set: function (k, v) { memory[k] = String(v); try { localStorage.setItem(k, String(v)); } catch (e) { /* private mode */ } },
    del: function (k) { delete memory[k]; try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  };

  var BX = window.BX = { store: store };
  BX.lang = store.get('bx_lang') === 'en' ? 'en' : 'ar';
  BX.reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  BX.t = function (key, vars) {
    var dict = window.I18N[BX.lang] || {};
    var s = dict[key];
    if (s == null) s = window.I18N.en[key];
    if (s == null) s = key;
    if (vars) s = s.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] != null ? vars[k] : m; });
    return s;
  };

  BX.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  var langListeners = [];
  BX.onLang = function (fn) { langListeners.push(fn); };

  BX.applyLang = function () {
    var root = document.documentElement;
    root.lang = BX.lang;
    root.dir = BX.lang === 'ar' ? 'rtl' : 'ltr';
    document.querySelectorAll('[data-i18n]').forEach(function (el) { el.textContent = BX.t(el.getAttribute('data-i18n')); });
    document.querySelectorAll('[data-i18n-ph]').forEach(function (el) { el.placeholder = BX.t(el.getAttribute('data-i18n-ph')); });
    document.querySelectorAll('[data-i18n-aria]').forEach(function (el) { el.setAttribute('aria-label', BX.t(el.getAttribute('data-i18n-aria'))); });
    document.querySelectorAll('[data-lang-toggle]').forEach(function (b) {
      b.textContent = BX.t('lang_switch');
      b.setAttribute('aria-label', BX.t('lang_switch_aria'));
      b.setAttribute('lang', BX.lang === 'ar' ? 'en' : 'ar');
    });
    var titleKey = document.body.getAttribute('data-title-key');
    if (titleKey) document.title = BX.t(titleKey);
    langListeners.forEach(function (fn) { fn(BX.lang); });
  };

  BX.setLang = function (lang) {
    BX.lang = lang === 'en' ? 'en' : 'ar';
    store.set('bx_lang', BX.lang);
    BX.applyLang();
  };

  BX.api = function (method, url, body, headers) {
    var opts = { method: method, headers: { Accept: 'application/json' }, credentials: 'same-origin', cache: 'no-store' };
    Object.keys(headers || {}).forEach(function (k) { opts.headers[k] = headers[k]; });
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 12000) : null;
    if (ctrl) opts.signal = ctrl.signal;
    return fetch(url, opts).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        return { ok: res.ok, status: res.status, data: data || {} };
      });
    }, function () {
      return { ok: false, status: 0, data: { error: 'network' } };
    }).then(function (r) { if (timer) clearTimeout(timer); return r; });
  };

  BX.errText = function (r) {
    var code = (r && r.data && r.data.error) || 'generic';
    var key = 'err_' + code;
    var s = BX.t(key);
    return s === key ? BX.t('err_generic') : s;
  };

  var toastTimer = null;
  BX.toast = function (text, kind) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = text;
    el.className = 'toast' + (kind ? ' toast-' + kind : '');
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 3600);
  };

  BX.BOSS_POSES = ['front', 'tilt', 'side'];

  /* Swap The Boss's photo inside a container (keeps the same element, so no flicker). */
  BX.setBossPose = function (container, pose) {
    if (!container || BX.BOSS_POSES.indexOf(pose) < 0) return;
    var box = container.querySelector('.boss-photo');
    if (!box || box.getAttribute('data-pose') === pose) return;
    box.setAttribute('data-pose', pose);
    box.querySelector('img').src = 'img/boss-' + pose + '.webp';
  };

  BX.preloadBoss = function () {
    BX.BOSS_POSES.concat('stamp').forEach(function (p) { var i = new Image(); i.src = 'img/boss-' + p + '.webp'; });
  };

  /* ---------------- Inline SVG drawings ---------------- */
  var NAVY = '#0B1A6B';

  BX.svg = {
    logoMark: function () {
      return '<svg class="logo-mark" viewBox="0 0 36 36" aria-hidden="true">' +
        '<rect x="3" y="3" width="30" height="30" rx="7" fill="#F5C842"/>' +
        '<rect x="3" y="3" width="30" height="30" rx="7" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="2 3"/>' +
        '<path d="M12 12 L24 24 M24 12 L12 24" stroke="' + NAVY + '" stroke-width="4.5" stroke-linecap="round"/></svg>';
    },

    logo: function () {
      return '<span class="logo" dir="ltr">' + BX.svg.logoMark() + '<span class="logo-text">Brainer<b>X</b></span></span>';
    },

    paw: function (cls) {
      return '<svg class="paw ' + (cls || '') + '" viewBox="0 0 40 40" aria-hidden="true"><g fill="currentColor">' +
        '<ellipse cx="20" cy="27" rx="9.5" ry="8"/><circle cx="8.5" cy="16" r="4.3"/><circle cx="15.5" cy="9.5" r="4.3"/>' +
        '<circle cx="24.5" cy="9.5" r="4.3"/><circle cx="31.5" cy="16" r="4.3"/></g></svg>';
    },

    pawRow: function () {
      var s = '<div class="paw-row" aria-hidden="true">';
      for (var i = 0; i < 5; i++) s += BX.svg.paw(i % 2 ? 'paw-down' : 'paw-up');
      return s + '</div>';
    },

    /* The Boss is the school's real cat: photo cutouts in img/ (front, tilt, side) wearing an SVG party hat. */
    boss: function (pose) {
      pose = BX.BOSS_POSES.indexOf(pose) >= 0 ? pose : 'front';
      return '<span class="boss-photo" data-pose="' + pose + '"><img class="boss-img" src="img/boss-' + pose + '.webp" alt="" width="234" height="300" decoding="async" draggable="false">' + BX.svg.hat() + '</span>';
    },

    hat: function () {
      return '<svg class="boss-hat" viewBox="0 -18 60 96" aria-hidden="true">' +
        '<path d="M6 72 L30 -2 L54 72 Z" fill="#F5C842" stroke="' + NAVY + '" stroke-width="3.5" stroke-linejoin="round"/>' +
        '<circle cx="24" cy="48" r="4" fill="#B3121F"/><circle cx="36" cy="30" r="3.5" fill="#1228E0"/><circle cx="38" cy="56" r="4" fill="#B3121F"/><circle cx="29" cy="16" r="3" fill="#B3121F"/>' +
        '<path d="M5 72 Q30 82 55 72" fill="none" stroke="#D4AF37" stroke-width="5" stroke-linecap="round"/>' +
        '<circle cx="30" cy="-5" r="8" fill="#D4AF37" stroke="' + NAVY + '" stroke-width="3"/></svg>';
    },

    seal: function () {
      return '<svg class="seal-svg" viewBox="0 0 64 64" aria-hidden="true">' +
        '<path d="M32 3 l5 4 6-2 3 5 6 1 0 6 5 4-2 6 4 5-4 5 2 6-5 4 0 6-6 1-3 5-6-2-5 4-5-4-6 2-3-5-6-1 0-6-5-4 2-6-4-5 4-5-2-6 5-4 0-6 6-1 3-5 6 2z" fill="#B3121F"/>' +
        '<circle cx="32" cy="32" r="18" fill="none" stroke="#7E0B15" stroke-width="2.5"/>' +
        '<g fill="#7E0B15" transform="translate(19 19) scale(.65)"><ellipse cx="20" cy="27" rx="9.5" ry="8"/><circle cx="8.5" cy="16" r="4.3"/><circle cx="15.5" cy="9.5" r="4.3"/><circle cx="24.5" cy="9.5" r="4.3"/><circle cx="31.5" cy="16" r="4.3"/></g>' +
        '</svg>';
    },

    envelopeIcon: function () {
      return '<svg class="env-icon" viewBox="0 0 64 44" aria-hidden="true">' +
        '<rect x="2" y="2" width="60" height="40" rx="6" fill="#2B46FF" stroke="#fff" stroke-width="3"/>' +
        '<path d="M4 5 L32 26 L60 5" fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>' +
        '<circle cx="32" cy="26" r="6" fill="#B3121F"/></svg>';
    },

    /* Bunting drawn to the exact width so flags never stretch. */
    bunting: function (width) {
      var w = Math.max(320, Math.round(width));
      var n = Math.max(6, Math.round(w / 46));
      var colors = ['#F5C842', '#FFFFFF', '#B3121F', '#D4AF37', '#F4F1EA'];
      var s = '<svg viewBox="0 0 ' + w + ' 60" width="' + w + '" height="60" aria-hidden="true">' +
        '<path d="M0 6 Q' + (w / 2) + ' 30 ' + w + ' 6" fill="none" stroke="#fff" stroke-width="2"/>';
      for (var i = 0; i < n; i++) {
        var t = (i + 0.5) / n, x = t * w, y = 6 + 24 * 2 * t * (1 - t);
        s += '<path class="flag" style="animation-delay:' + (i % 5) * 0.25 + 's" d="M' + (x - 15) + ' ' + y + ' L' + (x + 15) + ' ' + y + ' L' + x + ' ' + (y + 28) + ' Z" fill="' + colors[i % colors.length] + '"/>';
      }
      return s + '</svg>';
    }
  };

  BX.stamp = function (difficulty, small) {
    var icons = { quiet: '🤫', social: '💬', bold: '🔥' };
    return '<span class="stamp stamp-' + BX.esc(difficulty) + (small ? ' stamp-sm' : '') + '"><span>' +
      (icons[difficulty] || '') + ' ' + BX.esc(BX.t('diff_' + difficulty)) + '</span></span>';
  };

  BX.badge = function (status) {
    return '<span class="badge st-' + BX.esc(status) + '">' + BX.esc(BX.t('status_' + status)) + '</span>';
  };

  BX.confetti = function () {
    if (BX.reducedMotion) return;
    var colors = ['#F5C842', '#D4AF37', '#FFFFFF', '#B3121F', '#F4F1EA'];
    var box = document.createElement('div');
    box.className = 'confetti';
    box.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < 70; i++) {
      var p = document.createElement('i');
      p.style.left = Math.random() * 100 + '%';
      p.style.background = colors[i % colors.length];
      p.style.animationDelay = Math.random() * 0.8 + 's';
      p.style.animationDuration = 2.2 + Math.random() * 1.6 + 's';
      p.style.transform = 'rotate(' + Math.random() * 360 + 'deg)';
      if (i % 3 === 0) p.style.borderRadius = '50%';
      box.appendChild(p);
    }
    document.body.appendChild(box);
    setTimeout(function () { box.remove(); }, 4800);
  };

  /* Fill every [data-svg] placeholder and wire every language toggle. */
  BX.mountDecor = function () {
    document.querySelectorAll('[data-svg]').forEach(function (el) {
      var kind = el.getAttribute('data-svg');
      if (kind === 'bunting') el.innerHTML = BX.svg.bunting(window.innerWidth);
      else if (kind === 'boss') el.innerHTML = BX.svg.boss(el.getAttribute('data-pose'));
      else if (BX.svg[kind]) el.innerHTML = BX.svg[kind]();
    });
    document.querySelectorAll('[data-lang-toggle]').forEach(function (b) {
      b.addEventListener('click', function () { BX.setLang(BX.lang === 'ar' ? 'en' : 'ar'); });
    });
    var rt = null;
    window.addEventListener('resize', function () {
      clearTimeout(rt);
      rt = setTimeout(function () {
        document.querySelectorAll('[data-svg="bunting"]').forEach(function (el) { el.innerHTML = BX.svg.bunting(window.innerWidth); });
      }, 200);
    });
  };
})();
