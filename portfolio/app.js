/* ==========================================================================
   매일 만드는 웹앱 — 포트폴리오 (app.js)
   데이터: apps.enc.json (PIN 으로 복호화) · 저장: localStorage · 외부 라이브러리 0
   ========================================================================== */
(function () {
  'use strict';

  var FAV_KEY = 'portfolio:favs:v1';
  var THEME_KEY = 'portfolio:theme:v1';
  var VIEW_KEY = 'portfolio:view:v1';
  var LAYOUT_KEY = 'portfolio:layout:v1';
  var FOLD_KEY = 'portfolio:collapsed:v1';
  var RECENT_KEY = 'portfolio:recent:v1';
  var RECENT_MAX = 4;

  var $ = function (sel, root) { return (root || document).querySelector(sel); };

  var el = {
    grid: $('#grid'),
    chips: $('#chips'),
    legend: $('#catLegend'),
    legendItems: $('#legendItems'),
    legendTip: $('#legendTip'),
    search: $('#search'),
    searchClear: $('#searchClear'),
    sort: $('#sortSelect'),
    favFilter: $('#favFilter'),
    favCount: $('#favCount'),
    groupToggle: $('#groupToggle'),
    foldAll: $('#foldAllBtn'),
    layoutToggle: $('#layoutToggle'),
    share: $('#shareView'),
    recent: $('#recent'),
    recentList: $('#recentList'),
    recentClear: $('#recentClear'),
    resultLine: $('#resultLine'),
    empty: $('#empty'),
    emptyDesc: $('#emptyDesc'),
    emptySuggest: $('#emptySuggest'),
    emptySuggestChips: $('#emptySuggestChips'),
    resetAll: $('#resetAll'),
    themeToggle: $('#themeToggle'),
    statApps: $('#statApps'),
    statAppsSub: $('#statAppsSub'),
    statDays: $('#statDays'),
    statDaysSub: $('#statDaysSub'),
    statCats: $('#statCats'),
    statCatsSub: $('#statCatsSub'),
    distBar: $('#distBar'),
    distTip: $('#distTip'),
    distLeg: $('#distLeg'),
    distTotal: $('#distTotal'),
    distCur: $('#distCur'),
    statUpdated: $('#statUpdated'),
    statUpdatedSub: $('#statUpdatedSub'),
    heroCount: $('#heroCount'),
    toolbar: $('.toolbar'),
    tagHit: $('#tagHit'),
    tagHitName: $('#tagHitName'),
    tagHitCount: $('#tagHitCount'),
    tagHitClear: $('#tagHitClear'),
    kbdHelp: $('#kbdHelp'),
    kbdHelpCard: $('#kbdHelpCard'),
    kbdHelpClose: $('#kbdHelpClose'),
    kbdHelpBtn: $('#kbdHelpBtn'),
    modal: $('#modal'),
    modalCard: $('#modal .modal-card'),
    modalBody: $('#modalBody'),
    modalClose: $('#modalClose'),
    modalBackdrop: $('#modalBackdrop'),
    toast: $('#toast'),
    toastLive: $('#toastLive')
  };

  var state = {
    meta: {},
    categories: [],
    apps: [],
    cat: 'all',
    query: '',
    sort: 'new',
    favOnly: false,
    group: loadView() === 'day',
    layout: loadLayout(),
    favs: loadFavs(),
    recent: loadRecent(),
    collapsed: loadCollapsed(),
    lastFocus: null,
    openSlug: null
  };

  /* ------------------------------ 저장소 ------------------------------ */
  function loadFavs() {
    try {
      var raw = JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
      return Array.isArray(raw) ? raw.filter(function (s) { return typeof s === 'string'; }) : [];
    } catch (e) { return []; }
  }
  function saveFavs() {
    try { localStorage.setItem(FAV_KEY, JSON.stringify(state.favs)); } catch (e) {}
  }
  function isFav(slug) { return state.favs.indexOf(slug) !== -1; }

  /* 최근 본 앱 (portfolio:recent:v1) — 2026-12-01 개선 */
  function loadRecent() {
    try {
      var raw = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
      return Array.isArray(raw) ? raw.filter(function (s) { return typeof s === 'string'; }).slice(0, RECENT_MAX) : [];
    } catch (e) { return []; }
  }
  function saveRecent() {
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(state.recent)); } catch (e) {}
  }

  function loadView() {
    try { return localStorage.getItem(VIEW_KEY) === 'day' ? 'day' : 'grid'; } catch (e) { return 'grid'; }
  }
  function saveView() {
    try { localStorage.setItem(VIEW_KEY, state.group ? 'day' : 'grid'); } catch (e) {}
  }

  /* 접어 둔 날짜 그룹 (portfolio:collapsed:v1) */
  function loadCollapsed() {
    try {
      var raw = JSON.parse(localStorage.getItem(FOLD_KEY) || '[]');
      return Array.isArray(raw) ? raw.filter(function (d) { return typeof d === 'string'; }) : [];
    } catch (e) { return []; }
  }
  function saveCollapsed() {
    try { localStorage.setItem(FOLD_KEY, JSON.stringify(state.collapsed)); } catch (e) {}
  }
  function isFolded(d) { return state.collapsed.indexOf(d) !== -1; }

  /* 리스트 / 그리드 보기 방식 (portfolio:layout:v1) */
  function loadLayout() {
    try { return localStorage.getItem(LAYOUT_KEY) === 'grid' ? 'grid' : 'list'; } catch (e) { return 'list'; }
  }
  function saveLayout() {
    try { localStorage.setItem(LAYOUT_KEY, state.layout); } catch (e) {}
  }
  function applyLayout() {
    document.documentElement.dataset.layout = state.layout;
    if (!el.layoutToggle) return;
    var btns = el.layoutToggle.querySelectorAll('.seg-btn');
    for (var i = 0; i < btns.length; i++) {
      btns[i].setAttribute('aria-pressed', btns[i].getAttribute('data-layout') === state.layout ? 'true' : 'false');
    }
  }

  /* ------------------------------ 보기 상태 해시 (2026-11-30 개선) ------------------------------
     지금 보고 있는 검색어·분류·정렬·날짜별/보기 방식·즐겨찾기 상태를 주소 뒤(#)에 담아
     '보기 공유'로 링크를 복사하면 받은 사람이 같은 화면으로 열 수 있다. 기본값은 해시에 넣지 않는다. */
  var SORTS = ['new', 'old', 'name', 'fav'];

  function readHash() {
    var h = String(location.hash || '').replace(/^#/, '');
    var out = {};
    if (!h) return out;
    h.split('&').forEach(function (pair) {
      var i = pair.indexOf('=');
      if (i < 0) return;
      var k = pair.slice(0, i);
      var v = pair.slice(i + 1).replace(/\+/g, ' ');
      try { v = decodeURIComponent(v); } catch (e) {}
      out[k] = v;
    });
    return out;
  }

  /** 주소의 해시를 현재 필터 상태에 반영한다. */
  function applyHash() {
    var p = readHash();
    if (typeof p.q === 'string') {
      state.query = p.q;
      el.search.value = p.q;
      el.searchClear.hidden = !p.q;
    }
    if (p.cat && (p.cat === 'all' || state.categories.some(function (c) { return c.id === p.cat; }))) {
      state.cat = p.cat;
    }
    if (p.sort && SORTS.indexOf(p.sort) !== -1) { state.sort = p.sort; el.sort.value = p.sort; }
    if (p.fav === '1') state.favOnly = true;
    if (p.day === '1') { state.group = true; saveView(); }
    if (p.day === '0') { state.group = false; saveView(); }
    if (p.layout === 'grid' || p.layout === 'list') { state.layout = p.layout; saveLayout(); applyLayout(); }
  }

  /** 현재 상태를 해시 문자열로 (모달이 열려 있으면 app=을 맨 앞에). */
  function buildHash() {
    var parts = [];
    if (state.openSlug) parts.push('app=' + encodeURIComponent(state.openSlug));
    if (state.query) parts.push('q=' + encodeURIComponent(state.query));
    if (state.cat && state.cat !== 'all') parts.push('cat=' + encodeURIComponent(state.cat));
    if (state.sort && state.sort !== 'new') parts.push('sort=' + state.sort);
    if (state.favOnly) parts.push('fav=1');
    if (state.group) parts.push('day=1');
    if (state.layout === 'grid') parts.push('layout=grid');
    return parts.join('&');
  }

  function syncHash() {
    var h = buildHash();
    var want = location.pathname + location.search + (h ? '#' + h : '');
    if (want === location.pathname + location.search + location.hash) return;
    try { history.replaceState(null, '', want); } catch (e) {}
  }

  /* ------------------------------ 유틸 ------------------------------ */
  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function escRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  /** 검색어 토큰을 <mark>로 감싼다(이스케이프 후 처리). */
  function highlight(text, tokens) {
    var out = esc(text);
    if (!tokens.length) return out;
    var re = new RegExp('(' + tokens.map(function (t) { return escRe(esc(t)); }).join('|') + ')', 'gi');
    return out.replace(re, '<mark>$1</mark>');
  }

  function parseDate(iso) { // 'YYYY-MM-DD' → Date (로컬 자정)
    var p = String(iso).split('-');
    return new Date(+p[0], (+p[1] || 1) - 1, +p[2] || 1);
  }
  function fmtDate(iso) {
    var p = String(iso).split('-');
    if (p.length < 3) return iso;
    return p[0] + '.' + p[1] + '.' + p[2];
  }
  /* 2027-01-02 개선: 최근 본 앱 칩에 앱 날짜(MM.DD)를 함께 표시 */
  function shortDate(iso) {
    var p = String(iso || '').split('-');
    return p.length >= 3 ? p[1] + '.' + p[2] : '';
  }
  function dayNum(d) { return Math.round(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 86400000); }

  function relDays(iso) {
    var today = new Date();
    var diff = dayNum(today) - dayNum(parseDate(iso));
    if (diff <= 0) return '오늘';
    if (diff === 1) return '어제';
    if (diff < 7) return diff + '일 전';
    if (diff < 30) return Math.floor(diff / 7) + '주 전';
    return Math.floor(diff / 30) + '개월 전';
  }

  // 분류별 대표 색 — 날짜 그룹 헤더의 색 막대·대표 분류 칩에 쓴다
  var CAT_TINT = { util: '#7c9cff', game: '#ff7ab8', finance: '#fbbf24', life: '#4ade8b' };

  function catOf(id) {
    for (var i = 0; i < state.categories.length; i++) {
      if (state.categories[i].id === id) return state.categories[i];
    }
    return { id: id, label: id, icon: '•' };
  }

  /** 그날 가장 많이 만든 분류 = 날짜 그룹의 대표 분류 (동률은 분류 정의 순서) */
  function topCatOf(arr) {
    var seen = {}, cats = [];
    arr.forEach(function (a) {
      var id = a.category || '';
      if (!seen[id]) { seen[id] = { c: catOf(id), n: 0 }; cats.push(seen[id]); }
      seen[id].n++;
    });
    if (!cats.length) return null;
    var top = cats[0];
    var rank = function (x) { return state.categories.map(function (c) { return c.id; }).indexOf(x.c.id); };
    cats.forEach(function (x) {
      if (x.n > top.n || (x.n === top.n && rank(x) >= 0 && (rank(top) < 0 || rank(x) < rank(top)))) top = x;
    });
    return top;
  }

  var toastTimer = null, toastSecTimer = null;
  var TOAST_ACT_MS = 5200, TOAST_MSG_MS = 1900;
  var toastDeadline = 0, toastRemaining = 0, toastPaused = false, toastKind = null;
  /* 2026-12-18 개선: 토스트에 선택적 동작 버튼(되돌리기)을 붙일 수 있다 — action = {label, fn}
     2026-12-20 개선: 동작 토스트에 남은 시간 진행 버(span.toast-bar)를 붙인다
     2026-12-26 개선: 동작 토스트에 남은 초 숫자(span.toast-sec — '5초'→'1초')를 붙인다
     2026-12-27 개선: 동작 버튼(.toast-act)에 문맥이 담긴 aria-label·title — action.ariaLabel 우선, 없으면 '메시지 — 라벨'
     2026-12-29 개선: 동작 토스트에 마우스를 올리거나 되돌리기 버튼에 포커스하면 남은 시간을 멈춘다 — 남은 초가 '멈춤'으로 바뀌고 진행 바도 멈춘다
    2026-12-30 개선: 일시정지·재개 상태를 스크린리더에도 알린다 — 화면 밖 전용 영역(#toastLive, role=status aria-live=polite)에 문구를 넣는다 */
  var toastLiveTimer = null;
  function toastAnnounce(text) {
    if (!el.toastLive) return;
    clearTimeout(toastLiveTimer);
    toastLiveTimer = null;
    el.toastLive.textContent = '';
    if (!text) return;
    /* 같은 문구를 다시 넣어도 읽어 주도록 한 틱 뒤에 넣는다 */
    toastLiveTimer = setTimeout(function () { if (el.toastLive) el.toastLive.textContent = text; }, 20);
  }
  function toastRemainSec() { return Math.max(1, Math.round(toastRemaining / 1000)); }
  function toastStopTimers() {
    clearTimeout(toastTimer);
    clearInterval(toastSecTimer);
    toastTimer = null;
    toastSecTimer = null;
  }
  function toastPaintSec() {
    var sec = el.toast.querySelector('.toast-sec');
    if (!sec) return;
    if (toastPaused) { sec.textContent = '멈춤'; return; }
    var n = Math.max(1, Math.round((toastDeadline - Date.now()) / 1000));
    sec.textContent = n + '초';
  }
  function toastHide() {
    toastStopTimers();
    toastAnnounce('');
    toastPaused = false;
    toastKind = null;
    el.toast.classList.remove('show');
    el.toast.classList.remove('has-act');
    el.toast.classList.remove('paused');
  }
  function toastExpire() {
    toastHide();
    el.toast.style.removeProperty('--toast-dur');
  }
  function toastPause() {
    if (toastKind !== 'act' || toastPaused) return false;
    toastStopTimers();
    toastRemaining = Math.max(0, toastDeadline - Date.now());
    toastPaused = true;
    el.toast.classList.add('paused');
    toastPaintSec();
    toastAnnounce('되돌리기 시간을 멈췄어요. 남은 시간 ' + toastRemainSec() + '초');
    return true;
  }
  function toastResume() {
    if (toastKind !== 'act' || !toastPaused) return false;
    toastPaused = false;
    el.toast.classList.remove('paused');
    toastDeadline = Date.now() + toastRemaining;
    toastPaintSec();
    toastSecTimer = setInterval(toastPaintSec, 200);
    toastTimer = setTimeout(toastExpire, toastRemaining);
    toastAnnounce('되돌리기 시간을 다시 진행해요. 남은 시간 ' + toastRemainSec() + '초');
    return true;
  }
  function toast(msg, action) {
    toastStopTimers();
    toastAnnounce('');
    toastPaused = false;
    toastKind = null;
    el.toast.classList.remove('paused');
    el.toast.innerHTML = '';
    el.toast.classList.toggle('has-act', !!action);
    if (action) el.toast.style.setProperty('--toast-dur', TOAST_ACT_MS + 'ms');
    else el.toast.style.removeProperty('--toast-dur');
    var span = document.createElement('span');
    span.className = 'toast-msg';
    span.textContent = msg;
    el.toast.appendChild(span);
    if (action) {
      var actBtn = document.createElement('button');
      actBtn.type = 'button';
      actBtn.className = 'toast-act';
      actBtn.textContent = action.label || '되돌리기';
      var actLabel = action.ariaLabel || (msg + ' — ' + (action.label || '되돌리기'));
      actBtn.setAttribute('aria-label', actLabel);
      actBtn.title = actLabel;
      actBtn.addEventListener('click', function () {
        toastStopTimers();
        toastAnnounce('');
        toastPaused = false;
        toastKind = null;
        el.toast.classList.remove('paused');
        el.toast.classList.remove('show');
        el.toast.classList.remove('has-act');
        el.toast.style.removeProperty('--toast-dur');
        el.toast.innerHTML = '';
        if (typeof action.fn === 'function') action.fn();
      });
      el.toast.appendChild(actBtn);
      var sec = document.createElement('span');
      sec.className = 'toast-sec';
      sec.setAttribute('aria-hidden', 'true');
      el.toast.appendChild(sec);
      var bar = document.createElement('span');
      bar.className = 'toast-bar';
      bar.setAttribute('aria-hidden', 'true');
      el.toast.appendChild(bar);
      toastDeadline = Date.now() + TOAST_ACT_MS;
      toastRemaining = TOAST_ACT_MS;
      toastKind = 'act';
      toastPaintSec();
      toastSecTimer = setInterval(toastPaintSec, 200);
    } else {
      toastKind = 'msg';
    }
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(toastExpire, action ? TOAST_ACT_MS : TOAST_MSG_MS);
  }
  /* 2026-12-29 개선: 되돌리기 토스트 일시정지 — 마우스를 올리거나 되돌리기 버튼에 포커스가 있는 동안 남은 시간·진행 바가 멈춘다 */
  el.toast.addEventListener('mouseenter', function () { toastPause(); });
  el.toast.addEventListener('mouseleave', function () {
    if (toastKind !== 'act' || !toastPaused) return;
    var a = document.activeElement;
    if (a && a.classList && a.classList.contains('toast-act') && el.toast.contains(a)) return;
    toastResume();
  });
  el.toast.addEventListener('focusin', function (e) {
    if (e.target && e.target.classList && e.target.classList.contains('toast-act')) toastPause();
  });
  el.toast.addEventListener('focusout', function (e) {
    if (toastKind !== 'act' || !toastPaused) return;
    var to = e.relatedTarget;
    if (to && el.toast.contains(to)) return;
    if (el.toast.matches(':hover')) return;
    toastResume();
  });

  /* ------------------------------ 데이터 ------------------------------ */
  function load() {
    el.grid.innerHTML = '<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>';
    WebappLock.unlock({
      enc: 'apps.enc.json',
      title: '매일 만드는 웹앱 — 포트폴리오',
      subtitle: '숫자 비밀번호를 입력하면 앱 목록이 열립니다.'
    })
      .then(function (data) {
        state.meta = data.meta || {};
        state.categories = Array.isArray(data.categories) ? data.categories : [];
        state.apps = (Array.isArray(data.apps) ? data.apps : []).filter(function (a) { return a && a.slug && a.name; });
        state.apps.forEach(function (a) {
          a.tags = Array.isArray(a.tags) ? a.tags : [];
          a.features = Array.isArray(a.features) ? a.features : [];
        });
        el.grid.setAttribute('aria-busy', 'false');
        applyHash();
        renderChips();
        renderStats();
        var hasApp = /#app=/.test(location.hash || '');
        if (hasApp) deepLink();      // 먼저 모달을 열어 두어야 render 의 해시 동기화가 app=을 지우지 않는다
        render();
        renderRecent();
        if (hasApp) {
          var mm = /#app=([^&]+)/.exec(location.hash || '');
          var cd = mm ? el.grid.querySelector('[data-slug="' + decodeURIComponent(mm[1]) + '"]') : null;
          if (cd) cd.scrollIntoView({ block: 'center' });
        }
      })
      .catch(function (err) {
        el.grid.setAttribute('aria-busy', 'false');
        el.grid.innerHTML = '';
        var box = document.createElement('div');
        box.className = 'load-error';
        box.innerHTML = '앱 목록을 불러오지 못했어요.<br><span style="font-size:12px">' +
          esc(err && err.message ? err.message : '') + '</span>';
        var btn = document.createElement('button');
        btn.className = 'btn btn-quiet';
        btn.type = 'button';
        btn.style.marginTop = '14px';
        btn.textContent = '다시 시도';
        btn.addEventListener('click', load);
        box.appendChild(document.createElement('br'));
        box.appendChild(btn);
        el.grid.appendChild(box);
      });
  }

  /* ------------------------------ 통계 ------------------------------ */
  function renderStats() {
    var apps = state.apps;
    var dates = {};
    apps.forEach(function (a) { dates[a.date] = true; });
    var dateList = Object.keys(dates).sort(); // 오름차순
    var days = dateList.length;

    var streak = 0;
    if (days) {
      streak = 1;
      for (var i = dateList.length - 1; i > 0; i--) {
        if (dayNum(parseDate(dateList[i])) - dayNum(parseDate(dateList[i - 1])) === 1) streak++;
        else break;
      }
    }

    var catSet = {};
    apps.forEach(function (a) { if (a.category) catSet[a.category] = true; });
    var catCount = Object.keys(catSet).length;
    var latest = dateList.length ? dateList[dateList.length - 1] : (state.meta.updated || '');

    var perDay = days ? Math.round((apps.length / days) * 10) / 10 : 0;

    el.statApps.textContent = apps.length + '개';
    el.statAppsSub.textContent = days ? '하루 ' + perDay + '개씩' : '아직 없음';

    el.statDays.textContent = days + '일';
    el.statDaysSub.textContent = days ? '연속 ' + streak + '일째' : '시작 전';

    el.statCats.textContent = catCount + '종';
    el.statCatsSub.textContent = catCount ? state.categories.filter(function (c) { return catSet[c.id]; })
      .map(function (c) { return c.label; }).join(' · ') : '분류 준비 중';

    el.statUpdated.textContent = latest ? fmtDate(latest) : '–';
    el.statUpdatedSub.textContent = latest ? relDays(latest) + ' 등록' : '';

    el.heroCount.textContent = apps.length + '개 앱 · ' + days + '일';

    renderDist(apps);
  }

  /* 2026-12-15 개선: 분류 분포 막대 — 4개 숫자 통계만으로는 어떤 분류가 많은지 알 수 없어
     앱 수 비율을 한 줄 막대와 개수 범례로 보여 준다. 데이터(apps.json)만으로 계산한다. */
  function renderDist(apps) {
    if (!el.distBar) return;
    hideDistTip();
    var counts = {}, order = [];
    apps.forEach(function (a) {
      var id = a.category || 'etc';
      if (!counts[id]) { counts[id] = 0; order.push(id); }
      counts[id] += 1;
    });
    var total = apps.length;
    var cats = state.categories.filter(function (c) { return counts[c.id]; });
    // 데이터에만 있고 분류 목록에 없는 값도 빠뜨리지 않는다
    order.forEach(function (id) {
      if (!cats.some(function (c) { return c.id === id; })) cats.push({ id: id, label: id, icon: '•' });
    });
    cats.sort(function (a, b) { return counts[b.id] - counts[a.id]; });

    el.distTotal.textContent = total ? total + '개 앱' : '–';
    if (!total) {
      el.distBar.innerHTML = '';
      el.distLeg.innerHTML = '<b>아직 데이터가 없어요</b>';
      return;
    }
    el.distBar.innerHTML = cats.map(function (c) {
      var n = counts[c.id];
      var color = CAT_TINT[c.id] || 'var(--accent)';
      var pctv = (Math.round(n / total * 1000) / 10).toFixed(1);
      return '<span class="dist-seg" data-cat="' + esc(c.id) + '" data-label="' + esc(c.label) + '"' +
        ' data-n="' + n + '" data-pct="' + pctv + '" role="button" tabindex="0"' +
        ' aria-pressed="' + (state.cat === c.id ? 'true' : 'false') + '"' +
        ' aria-current="' + (state.cat === c.id ? 'true' : 'false') + '"' +
        ' aria-label="' + esc(c.label) + ' ' + n + '개, ' + pctv + '퍼센트 — 눌러서 이 분류만 보기"' +
        ' style="flex-grow:' + n + ';background:' + color +
        '" title="' + esc(c.label) + ' ' + n + '개 (' + pctv + '%)"></span>';
    }).join('');
    // 2026-12-25 개선: 칸에 마우스를 올리거나 포커스하면 값 툴팁(#distTip)을 띄운다
    Array.prototype.forEach.call(el.distBar.querySelectorAll('.dist-seg'), function (seg) {
      seg.addEventListener('mouseenter', function () { showDistTip(seg); });
      seg.addEventListener('mouseleave', hideDistTip);
      seg.addEventListener('focus', function () { showDistTip(seg); });
      seg.addEventListener('blur', hideDistTip);
    });
    el.distLeg.innerHTML = cats.map(function (c) {
      var n = counts[c.id];
      var color = CAT_TINT[c.id] || 'var(--accent)';
      var pctv = (Math.round(n / total * 1000) / 10).toFixed(1);
      return '<button type="button" class="dist-key" data-cat="' + esc(c.id) + '"' +
        ' aria-pressed="' + (state.cat === c.id ? 'true' : 'false') + '"' +
        ' aria-current="' + (state.cat === c.id ? 'true' : 'false') + '"' +
        ' title="' + esc(c.label) + ' — 눌러서 이 분류만 보기">' +
        '<i style="background:' + color + '"></i>' + esc(c.label) +
        ' <em>' + n + '</em><small>' + pctv + '%</small>' +
        '<span class="cur-tag" aria-hidden="true" hidden>현재</span></button>';
    }).join('');
    syncDistActive();
  }

  /* 2026-12-16 개선: 분포 막대·범례를 눌러 분류 필터로 바로 들어간다.
     (막대는 칸이 좁아 title 만으로는 무엇을 하는지 알기 어려웠다 — 같은 칸을 다시 누르면 해제)
     2026-12-24 개선: 지금 보고 있는 분류를 스크린리더에도 알린다 — 막대 칸·범례 버튼에 aria-current,
     범례의 활성 버튼에 '현재' 배지, 분포 머리말에 '현재: 분류 N개' 표시. */
  function syncDistActive() {
    var active = state.cat && state.cat !== 'all' ? state.cat : null;
    [el.distBar, el.distLeg].forEach(function (box) {
      if (!box) return;
      Array.prototype.forEach.call(box.querySelectorAll('[data-cat]'), function (node) {
        var on = active !== null && node.getAttribute('data-cat') === active;
        node.setAttribute('aria-pressed', on ? 'true' : 'false');
        node.setAttribute('aria-current', on ? 'true' : 'false');
        node.classList.toggle('is-active', on);
        if (node.classList.contains('dist-seg')) node.classList.toggle('is-dim', active !== null && !on);
        if (node.classList.contains('dist-key')) {
          var tag = node.querySelector('.cur-tag');
          if (tag) tag.hidden = !on;
        }
      });
    });
    if (el.distCur) {
      if (active) {
        var cnt = 0;
        state.apps.forEach(function (a) { if (a.category === active) cnt += 1; });
        el.distCur.textContent = '현재: ' + catOf(active).label + ' ' + cnt + '개';
        el.distCur.hidden = false;
      } else {
        el.distCur.textContent = '';
        el.distCur.hidden = true;
      }
    }
    // 2026-12-25: 필터가 바뀌면 떠 있는 툴팁 문구도 '눌러서 필터 해제 ↔ 이 분류만 보기'로 갱신한다
    if (el.distTip && !el.distTip.hidden) {
      var tipCat = el.distTip.getAttribute('data-cat');
      var tipSeg = tipCat && el.distBar ? el.distBar.querySelector('.dist-seg[data-cat="' + tipCat + '"]') : null;
      if (tipSeg) showDistTip(tipSeg); else hideDistTip();
    }
    // 2026-12-28: 범례 툴팁도 필터가 바뀌면 문구를 갱신한다
    if (el.legendTip && !el.legendTip.hidden) {
      var ltipCat = el.legendTip.getAttribute('data-cat');
      var ltipBtn = ltipCat && el.legendItems ? el.legendItems.querySelector('.legend-item[data-cat="' + ltipCat + '"]') : null;
      if (ltipBtn) showLegendTip(ltipBtn); else hideLegendTip();
    }
  }

  /* 2026-12-25 개선: 분포 막대 칸 hover·focus 값 툴팁.
     title 속성은 마우스를 한참 올려야 뜨고 키보드 포커스로는 보이지 않아,
     같은 값을 즉시 보여 주는 툴팁(#distTip)을 막대 위에 띄운다. 칸을 벗어나거나 blur·Esc 로 닫힌다. */
  function hideDistTip() {
    if (!el.distTip) return;
    el.distTip.hidden = true;
    el.distTip.textContent = '';
    el.distTip.removeAttribute('data-cat');
  }
  function showDistTip(seg) {
    if (!el.distTip || !seg || !el.distBar) return;
    var cat = seg.getAttribute('data-cat');
    var label = seg.getAttribute('data-label') || cat;
    var n = Number(seg.getAttribute('data-n')) || 0;
    var pct = seg.getAttribute('data-pct') || '0';
    var on = state.cat === cat;
    el.distTip.textContent = label + ' ' + n + '개 · ' + pct + '%' + (on ? ' · 눌러서 필터 해제' : ' · 눌러서 이 분류만 보기');
    el.distTip.setAttribute('data-cat', cat);
    el.distTip.hidden = false;
    var left = seg.offsetLeft + seg.offsetWidth / 2;
    var half = el.distTip.offsetWidth / 2;
    var maxLeft = Math.max(half + 4, (el.distBar.offsetLeft + el.distBar.offsetWidth) - half - 4);
    var minLeft = Math.max(half + 4, el.distBar.offsetLeft + half + 4);
    left = Math.max(minLeft, Math.min(maxLeft, left));
    el.distTip.style.left = Math.round(left) + 'px';
    el.distTip.style.top = Math.round(seg.offsetTop - 7) + 'px';
  }

  /* 2026-12-28 개선: 날짜 그룹 색 범례 항목 hover·focus 툴팁.
     범례 항목에는 '대표 분류인 날 N일' 만 숫자로 보여서, 전체 앱 수·비율과
     누르면 무슨 일이 일어나는지(분류 필터)를 툴팁(#legendTip)으로 즉시 보여 준다. */
  function hideLegendTip() {
    if (!el.legendTip) return;
    el.legendTip.hidden = true;
    el.legendTip.textContent = '';
    el.legendTip.removeAttribute('data-cat');
  }
  function showLegendTip(btn) {
    if (!el.legendTip || !btn || !el.legend) return;
    var cat = btn.getAttribute('data-cat');
    var label = btn.getAttribute('data-label') || cat;
    var days = Number(btn.getAttribute('data-days')) || 0;
    var n = Number(btn.getAttribute('data-n')) || 0;
    var pct = btn.getAttribute('data-pct') || '0.0';
    var on = state.cat === cat;
    el.legendTip.textContent = label + ' — 대표 분류인 날 ' + days + '일 · 전체 ' + n + '개 (' + pct + '%)' +
      (on ? ' · 눌러서 필터 해제' : ' · 눌러서 이 분류만 보기');
    el.legendTip.setAttribute('data-cat', cat);
    el.legendTip.hidden = false;
    var left = btn.offsetLeft + btn.offsetWidth / 2;
    var half = el.legendTip.offsetWidth / 2;
    var maxLeft = Math.max(half + 4, el.legend.clientWidth - half - 4);
    var minLeft = Math.min(half + 4, el.legend.clientWidth / 2);
    if (left < minLeft) left = minLeft;
    if (left > maxLeft) left = maxLeft;
    el.legendTip.style.left = Math.round(left) + 'px';
    el.legendTip.style.top = Math.round(btn.offsetTop - 7) + 'px';
  }

  function pickDistCat(id) {
    if (!id) return;
    state.cat = (state.cat === id) ? 'all' : id;
    renderChips();
    render();
    toast(state.cat === 'all' ? '분류 필터를 해제했어요' : catOf(id).label + ' 앱만 봅니다');
  }

  /* ------------------------------ 칩 ------------------------------ */
  // 2026-12-05 개선: 칩 개수가 '전체 데이터'가 아니라 현재 검색어·즐겨찾기 필터에 맞춰 바뀐다.
  // (분류 필터 자신은 개수 계산에서 빼서, 다른 분류를 눌렀을 때 몇 개가 나올지 미리 보이게 한다.)
  function renderChips() {
    var toks = tokens(state.query);
    var counts = {}, matched = 0, total = {};
    state.apps.forEach(function (a) { if (a.category) total[a.category] = (total[a.category] || 0) + 1; });
    state.apps.forEach(function (a) {
      if (state.favOnly && !isFav(a.slug)) return;
      if (!matches(a, toks)) return;
      matched++;
      if (a.category) counts[a.category] = (counts[a.category] || 0) + 1;
    });

    var html = chipHtml('all', '전체', '✦', matched, state.cat === 'all');
    state.categories.forEach(function (c) {
      if (!total[c.id]) return;
      html += chipHtml(c.id, c.label, c.icon || '', counts[c.id] || 0, state.cat === c.id);
    });
    el.chips.innerHTML = html;
    el.chips.setAttribute('aria-label', '카테고리 필터 — 검색 결과 ' + matched + '개');
  }

  function chipHtml(id, label, icon, n, active) {
    return '<button type="button" class="chip' + (n === 0 ? ' is-zero' : '') + '" data-cat="' + esc(id) + '"' +
      ' aria-pressed="' + (active ? 'true' : 'false') + '"' +
      ' title="' + esc(label + ' ' + n + '개') + '">' +
      (icon ? '<span aria-hidden="true">' + esc(icon) + '</span>' : '') +
      '<span>' + esc(label) + '</span><span class="n">' + n + '</span></button>';
  }

  /* ------------------------------ 필터 ------------------------------ */
  function tokens(q) {
    return String(q).trim().toLowerCase().split(/\s+/).filter(Boolean);
  }

  function matches(app, toks) {
    if (!toks.length) return true;
    var hay = [app.name, app.summary, app.description, app.category, catOf(app.category).label]
      .concat(app.tags, app.features, [app.slug]).join(' ').toLowerCase();
    return toks.every(function (t) { return hay.indexOf(t) !== -1; });
  }

  function visibleApps() {
    var toks = tokens(state.query);
    var list = state.apps.filter(function (a) {
      if (state.cat !== 'all' && a.category !== state.cat) return false;
      if (state.favOnly && !isFav(a.slug)) return false;
      return matches(a, toks);
    });
    list.sort(function (a, b) {
      // 즐겨찾기 먼저 (2026-12-02 개선) — 그 안에서는 최신순, 같은 날은 이름순
      if (state.sort === 'fav') {
        var fa = isFav(a.slug) ? 1 : 0, fb = isFav(b.slug) ? 1 : 0;
        if (fa !== fb) return fb - fa;
      }
      if (state.sort === 'name') return a.name.localeCompare(b.name, 'ko');
      var da = a.date || '', db = b.date || '';
      if (da === db) return a.name.localeCompare(b.name, 'ko');
      return state.sort === 'old' ? (da < db ? -1 : 1) : (da > db ? -1 : 1);
    });
    return list;
  }

  /* ------------------------------ 카드 ------------------------------ */
  function latestDate() {
    var d = '';
    state.apps.forEach(function (a) { if (a.date && a.date > d) d = a.date; });
    return d;
  }

  function cardHtml(a, i, toks) {
    var c = catOf(a.category);
    var accent = a.accent || 'var(--accent)';
    var tags = a.tags.slice(0, 3).map(function (t) { return '<span class="tag">' + highlight(t, toks) + '</span>'; });
    if (a.tags.length > 3) tags.push('<span class="tag more">+' + (a.tags.length - 3) + '</span>');
    var fav = isFav(a.slug);
    var isNew = !!state.latest && a.date === state.latest;

    return '' +
      '<article class="card" role="button" tabindex="0" data-slug="' + esc(a.slug) + '"' +
      ' data-cat="' + esc(a.category) + '" data-name="' + esc(a.name) + '" data-date="' + esc(a.date) + '"' +
      ' aria-label="' + esc(a.name + ' 상세 보기') + '"' +
      ' style="--c:' + esc(accent) + ';--d:' + Math.min(i * 45, 320) + 'ms">' +
        '<div class="card-top">' +
          '<div class="app-ico" aria-hidden="true">' + esc(a.icon || '◈') + '</div>' +
          '<div class="card-head">' +
            '<h3 class="app-name">' + highlight(a.name, toks) + '</h3>' +
            '<div class="app-meta">' +
              '<span class="cat-pill">' + esc((c.icon ? c.icon + ' ' : '') + c.label) + '</span>' +
              '<span class="sep" aria-hidden="true">·</span>' +
              '<span>' + fmtDate(a.date) + '</span>' +
              (isNew ? '<span class="new-badge" aria-label="새로 추가됨">NEW</span>' : '') +
            '</div>' +
          '</div>' +
        '</div>' +
        '<button class="fav" type="button" data-fav="' + esc(a.slug) + '" aria-pressed="' + (fav ? 'true' : 'false') + '"' +
          ' aria-label="' + esc(a.name + (fav ? ' 즐겨찾기 해제' : ' 즐겨찾기 추가')) + '" title="즐겨찾기">★</button>' +
        '<p class="app-summary">' + highlight(a.summary || '', toks) + '</p>' +
        '<div class="tags">' + tags.join('') + '</div>' +
        '<div class="card-foot">' +
          '<span class="card-date">' + relDays(a.date) + ' 등록</span>' +
          '<span class="card-open">자세히 <span aria-hidden="true">→</span></span>' +
        '</div>' +
      '</article>';
  }

  /* ------------------------------ 그룹 전체 즐겨찾기 (2026-12-10 개선) ------------------------------
     날짜 그룹 헤더 옆 버튼으로 그날 만든 앱을 한 번에 즐겨찾기에 넣거나 뺀다.
     버튼에는 그날 앱 중 즐겨찾기한 개수(2/3)가 표시되고, 모두 즐겨찾기면 노란 별로 바뀐다. */
  function dayFavHtml(d, arr) {
    var n = arr.filter(function (a) { return isFav(a.slug); }).length;
    var all = arr.length > 0 && n === arr.length;
    return '<button class="dg-fav' + (all ? ' all' : '') + '" type="button" data-dayfav="' + esc(d) + '"' +
      ' aria-pressed="' + (all ? 'true' : 'false') + '"' +
      ' title="' + esc(fmtDate(d)) + ' 앱 ' + arr.length + '개를 한 번에 즐겨찾기' +
      (all ? ' 해제' : '') + '">★ <span class="dg-fav-n">' + n + '/' + arr.length + '</span></button>';
  }

  function toggleDayFav(d) {
    var arr = state.apps.filter(function (a) { return a.date === d; });
    if (!arr.length) return;
    var n = arr.filter(function (a) { return isFav(a.slug); }).length;
    var all = n === arr.length;
    if (all) {
      state.favs = state.favs.filter(function (s) {
        return !arr.some(function (a) { return a.slug === s; });
      });
    } else {
      arr.forEach(function (a) { if (!isFav(a.slug)) state.favs.push(a.slug); });
    }
    saveFavs();
    render();
    toast(all ? fmtDate(d) + ' 앱 ' + arr.length + '개의 즐겨찾기를 뺐어요'
              : arr.length + '개를 즐겨찾기에 추가했어요');
  }

  /** 개별 카드 즐겨찾기가 바뀌었을 때 그룹 버튼의 개수만 다시 칠한다. */
  function paintDayFav() {
    Array.prototype.forEach.call(el.grid.querySelectorAll('[data-dayfav]'), function (b) {
      var d = b.getAttribute('data-dayfav');
      var arr = state.apps.filter(function (a) { return a.date === d; });
      var n = arr.filter(function (a) { return isFav(a.slug); }).length;
      var all = arr.length > 0 && n === arr.length;
      b.classList.toggle('all', all);
      b.setAttribute('aria-pressed', all ? 'true' : 'false');
      var sp = b.querySelector('.dg-fav-n');
      if (sp) sp.textContent = n + '/' + arr.length;
    });
  }

  /** 날짜별 그룹 보기: 같은 날 만든 앱을 한 묶음으로 보여 준다. */
  function groupHtml(list, toks) {
    var order = [], byDate = {};
    list.forEach(function (a) {
      var d = a.date || '';
      if (!byDate[d]) { byDate[d] = []; order.push(d); }
      byDate[d].push(a);
    });
    order.sort(function (x, y) { return x < y ? 1 : x > y ? -1 : 0; });

    return order.map(function (d) {
      var arr = byDate[d];
      // 그날 만든 앱의 카테고리 요약 (등장 순서 유지)
      var seen = {}, cats = [];
      arr.forEach(function (a) {
        var id = a.category || '';
        if (!seen[id]) { seen[id] = { c: catOf(id), n: 0 }; cats.push(seen[id]); }
        seen[id].n++;
      });
      // 그날 가장 많이 만든 분류를 '대표 분류'로 삼아 그룹 헤더에 색을 입힌다 (2026-12-03 개선)
      var top = topCatOf(arr);
      var topId = top ? top.c.id : '';
      var tint = CAT_TINT[topId] || 'var(--accent)';
      var catChips = cats.map(function (x) {
        return '<span class="dg-cat' + (x.c.id === topId ? ' top' : '') + '" title="' + esc(x.c.label) + ' ' + x.n + '개' +
          (x.c.id === topId ? ' · 대표 분류' : '') + '">' +
          '<span class="ic" aria-hidden="true">' + esc(x.c.icon || '•') + '</span>' +
          esc(x.c.label) + '<span class="n" aria-hidden="true">' + x.n + '</span></span>';
      }).join('');
      var folded = isFolded(d);
      var gid = 'dgc-' + d.replace(/[^0-9]/g, '');
      return '<section class="daygroup' + (folded ? ' folded' : '') + (d === state.latest ? ' is-latest' : '') +
        '" data-date="' + esc(d) + '" style="--dg-tint:' + tint + '" aria-label="' + fmtDate(d) + ' · ' + arr.length + '개">' +
        '<div class="daygroup-top">' +
        '<button class="daygroup-head" type="button" data-day="' + esc(d) + '"' +
          ' aria-expanded="' + (folded ? 'false' : 'true') + '" aria-controls="' + gid + '"' +
          ' title="' + fmtDate(d) + ' 그룹 접기/펼치기">' +
          '<span class="dg-chev" aria-hidden="true">⌄</span>' +
          '<span class="dg-date">' + fmtDate(d) + '</span>' +
          (d === state.latest ? '<span class="new-badge">NEW</span>' : '') +
          '<span class="dg-rel">' + relDays(d) + '</span>' +
          '<span class="dg-cats">' + catChips + '</span>' +
          '<span class="dg-n">' + arr.length + '개</span>' +
          peekHtml(arr) +
        '</button>' +
        dayFavHtml(d, arr) +
        '</div>' +
        '<div class="daygroup-cards" id="' + gid + '"' + (folded ? ' hidden' : '') + '>' +
          arr.map(function (a) { return cardHtml(a, list.indexOf(a), toks); }).join('') +
        '</div>' +
      '</section>';
    }).join('');
  }

  /* ------------------------------ 접힌 그룹 미리보기 (2026-12-11 개선) ------------------------------
     그룹을 접으면 무슨 앱이 들어 있는지 알 수 없어 다시 펼쳐야 했다.
     접힌 그룹 헤더 아래에 그날 앱의 아이콘과 이름을 한 줄로 보여 준다.
     펼친 상태에서는 카드가 이미 보이므로 CSS로 숨긴다(.daygroup.folded 에서만 표시). */
  function peekHtml(arr) {
    var icons = arr.map(function (a) {
      return '<span class="pk-ic" aria-hidden="true">' + esc(a.icon || '◈') + '</span>';
    }).join('');
    var names = arr.map(function (a) { return a.name; }).join(' · ');
    return '<span class="dg-peek" title="' + esc(names) + '">' + icons +
      '<span class="pk-tx">' + esc(names) + '</span></span>';
  }

  /* ------------------------------ 날짜 그룹 색 범례 (2026-12-04 개선) ------------------------------
     날짜 그룹 헤더에 칠해지는 '대표 분류' 색이 무슨 뜻인지 한 줄로 보여 주고,
     범례 항목을 누르면 그 분류로 바로 필터한다. */
  function legendDays(list) {
    var byDate = {}, order = [];
    list.forEach(function (a) {
      var d = a.date || '';
      if (!byDate[d]) { byDate[d] = []; order.push(d); }
      byDate[d].push(a);
    });
    var days = {};
    order.forEach(function (d) {
      var top = topCatOf(byDate[d]);
      if (!top) return;
      if (!days[top.c.id]) days[top.c.id] = { c: top.c, n: 0 };
      days[top.c.id].n++;
    });
    return state.categories.filter(function (c) { return days[c.id]; })
      .map(function (c) { return days[c.id]; });
  }

  function renderLegend(list) {
    if (!el.legend || !el.legendItems) return;
    if (!state.group || !list.length) {
      el.legend.hidden = true;
      el.legendItems.innerHTML = '';
      hideLegendTip();
      return;
    }
    var data = legendDays(list);
    el.legend.hidden = data.length === 0;
    var totalApps = state.apps.length || 0;
    el.legendItems.innerHTML = data.map(function (x) {
      var tint = CAT_TINT[x.c.id] || 'var(--accent)';
      var total = 0;
      state.apps.forEach(function (a) { if (a.category === x.c.id) total += 1; });
      var pctv = totalApps ? (Math.round(total / totalApps * 1000) / 10).toFixed(1) : '0.0';
      return '<button type="button" class="legend-item" data-cat="' + esc(x.c.id) + '"' +
        ' data-label="' + esc(x.c.label) + '" data-days="' + x.n + '" data-n="' + total + '" data-pct="' + pctv + '"' +
        ' aria-pressed="' + (state.cat === x.c.id ? 'true' : 'false') + '"' +
        ' title="' + esc(x.c.label) + ' — 대표 분류인 날 ' + x.n + '일 · 눌러서 이 분류만 보기">' +
        '<span class="legend-dot" style="background:' + tint + '" aria-hidden="true"></span>' +
        esc(x.c.label) + '<span class="legend-n">' + x.n + '</span></button>';
    }).join('');
    // 2026-12-28 개선: 항목에 마우스를 올리거나 포커스하면 값 툴팁(#legendTip)을 띄운다
    Array.prototype.forEach.call(el.legendItems.querySelectorAll('.legend-item'), function (item) {
      item.addEventListener('mouseenter', function () { showLegendTip(item); });
      item.addEventListener('mouseleave', hideLegendTip);
      item.addEventListener('focus', function () { showLegendTip(item); });
      item.addEventListener('blur', hideLegendTip);
    });
  }

  function render() {
    var toks = tokens(state.query);
    var list = visibleApps();
    state.latest = latestDate();
    renderTagHit();

    // 즐겨찾기 필터·개수 표시
    el.favCount.textContent = state.favs.filter(function (s) {
      return state.apps.some(function (a) { return a.slug === s; });
    }).length;
    el.favFilter.setAttribute('aria-pressed', state.favOnly ? 'true' : 'false');

    // 결과 요약
    var label = state.cat === 'all' ? '전체' : catOf(state.cat).label;
    if (list.length) {
      el.resultLine.innerHTML = '<b>' + list.length + '</b>개 앱 · ' + esc(label) +
        (state.favOnly ? ' · 즐겨찾기' : '') +
        (state.query ? ' · “' + esc(state.query) + '” 검색' : '') +
        ' · ' + (state.sort === 'name' ? '이름순' : state.sort === 'old' ? '오래된순' :
          state.sort === 'fav' ? '즐겨찾기 먼저' : '최신순') +
        (state.group ? ' · 날짜별' : '') +
        (state.layout === 'grid' ? ' · 그리드 보기' : ' · 리스트 보기');
    } else {
      el.resultLine.textContent = '';
    }

    el.empty.hidden = list.length > 0 || !state.apps.length;
    el.grid.hidden = list.length === 0 && state.apps.length > 0;
    if (!el.empty.hidden) renderEmptySuggest();

    el.grid.classList.toggle('grouped', state.group);
    el.groupToggle.setAttribute('aria-pressed', state.group ? 'true' : 'false');
    syncFoldAll(list);
    el.grid.innerHTML = state.group
      ? groupHtml(list, toks)
      : list.map(function (a, i) { return cardHtml(a, i, toks); }).join('');
    paintDayFav();
    renderLegend(list);
    syncDistActive();

    // 모달이 열린 앱이 필터에서 사라졌다면 닫는다
    if (state.openSlug && !list.some(function (a) { return a.slug === state.openSlug; })) closeModal(true);
    syncHash();
  }

  /* ------------------------------ 빈 결과 태그 추천 (2026-11-29 개선) ------------------------------ */
  /** 앱 태그를 많이 쓰인 순서로 세어 상위 n개를 돌려준다. */
  function topTags(n) {
    var count = {};
    state.apps.forEach(function (a) {
      a.tags.forEach(function (t) {
        var k = String(t == null ? '' : t).trim();
        if (!k) return;
        count[k] = (count[k] || 0) + 1;
      });
    });
    return Object.keys(count).sort(function (x, y) {
      return (count[y] - count[x]) || x.localeCompare(y, 'ko');
    }).slice(0, n || 6);
  }

  /** 결과가 없을 때: 무엇을 찾지 못했는지 알려 주고, 바로 눌러 볼 태그를 보여 준다. */
  /* ------------------------------ 태그 검색 배지 (2026-12-09 개선) ------------------------------ */
  /** 검색어가 앱 태그와 정확히 같으면 그 태그 이름을 돌려준다(대소문자 무시). */
  function tagOf(q) {
    var s = String(q == null ? '' : q).trim().toLowerCase();
    if (!s) return null;
    for (var i = 0; i < state.apps.length; i++) {
      var tags = state.apps[i].tags || [];
      for (var k = 0; k < tags.length; k++) {
        var t = String(tags[k] == null ? '' : tags[k]).trim();
        if (t && t.toLowerCase() === s) return t;
      }
    }
    return null;
  }

  /** 그 태그가 붙은 앱 수 (검색 결과와 달리 태그만 센다). */
  function tagAppCount(tag) {
    var key = String(tag).toLowerCase();
    return state.apps.filter(function (a) {
      return (a.tags || []).some(function (t) { return String(t == null ? '' : t).trim().toLowerCase() === key; });
    }).length;
  }

  function renderTagHit() {
    if (!el.tagHit) return;
    var tag = tagOf(state.query);
    if (!tag) { el.tagHit.hidden = true; return; }
    var n = tagAppCount(tag);
    el.tagHit.hidden = false;
    el.tagHitName.textContent = tag;
    el.tagHitCount.textContent = '태그가 붙은 앱 ' + n + '개';
    el.tagHit.setAttribute('title', '“' + tag + '”는 앱 태그와 같아요 — 태그로 찾은 결과입니다');
  }

  function renderEmptySuggest() {
    if (!el.emptySuggest || !el.emptySuggestChips) return;
    var q = String(state.query || '').trim();
    el.emptyDesc.textContent = q
      ? '“' + q + '”에 맞는 앱을 찾지 못했어요. 검색어를 바꾸거나 아래 태그로 찾아보세요.'
      : '지금 고른 분류에 앱이 없어요. 필터를 초기화하거나 아래 태그로 찾아보세요.';

    var tags = topTags(6).filter(function (t) {
      return t.toLowerCase() !== q.toLowerCase();
    }).slice(0, 6);
    if (!tags.length) { el.emptySuggest.hidden = true; el.emptySuggestChips.innerHTML = ''; return; }

    el.emptySuggest.hidden = false;
    el.emptySuggestChips.innerHTML = tags.map(function (t) {
      return '<button type="button" class="qchip" data-q="' + esc(t) + '">#' + esc(t) + '</button>';
    }).join('');
  }

  function applyQuickTag(tag) {
    var q = String(tag || '').trim();
    if (!q) return;
    state.query = q;
    state.cat = 'all';
    el.search.value = q;
    el.searchClear.hidden = false;
    renderChips();
    render();
    toast('“' + q + '”로 검색했어요');
  }

  /* ------------------------------ 날짜별 그룹 모두 접기/펼치기 ------------------------------ */
  function visibleDates(list) {
    var seen = {}, out = [];
    list.forEach(function (a) {
      var d = a.date || '';
      if (!seen[d]) { seen[d] = true; out.push(d); }
    });
    return out;
  }

  function syncFoldAll(list) {
    if (!el.foldAll) return;
    el.foldAll.hidden = !state.group;
    if (!state.group) return;
    var dates = visibleDates(list || visibleApps());
    var folded = dates.length > 0 && dates.every(function (d) { return isFolded(d); });
    el.foldAll.innerHTML = '<span aria-hidden="true">' + (folded ? '▥' : '▤') + '</span> ' +
      (folded ? '모두 펼치기' : '모두 접기');
    el.foldAll.setAttribute('aria-pressed', folded ? 'true' : 'false');
    el.foldAll.setAttribute('title', folded ? '모든 날짜 그룹 펼치기' : '모든 날짜 그룹 접기');
  }

  function toggleFoldAll() {
    var dates = visibleDates(visibleApps());
    if (!dates.length) return;
    var folded = dates.every(function (d) { return isFolded(d); });
    if (folded) {
      state.collapsed = state.collapsed.filter(function (d) { return dates.indexOf(d) === -1; });
    } else {
      dates.forEach(function (d) { if (!isFolded(d)) state.collapsed.push(d); });
    }
    saveCollapsed();
    render();
    toast(folded ? dates.length + '개 그룹을 모두 펼쳤어요' : dates.length + '개 그룹을 모두 접었어요');
  }

  /* ------------------------------ 날짜 그룹 접기/펼치기 ------------------------------ */
  function toggleGroup(day) {
    var sec = el.grid.querySelector('.daygroup[data-date="' + day + '"]');
    if (!sec) return;
    var i = state.collapsed.indexOf(day);
    var open;
    if (i === -1) { state.collapsed.push(day); open = false; }
    else { state.collapsed.splice(i, 1); open = true; }
    saveCollapsed();

    var head = sec.querySelector('.daygroup-head');
    var cards = sec.querySelector('.daygroup-cards');
    sec.classList.toggle('folded', !open);
    syncFoldAll(visibleApps());   // 한 그룹만 접어도 '모두 접기/펼치기' 라벨을 맞춘다
    if (head) head.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (cards) {
      if (open) cards.removeAttribute('hidden');
      else cards.setAttribute('hidden', '');
    }
    toast(open ? fmtDate(day) + ' 그룹을 펼쳤어요' : fmtDate(day) + ' 그룹을 접었어요');
  }

  /* ------------------------------ 최근 본 앱 (2026-12-01 개선) ------------------------------
     상세를 열어 본 앱을 최대 4개까지 기억해 두고, 목록 위에 바로 다시 열 수 있는 칩으로 보여 준다. */
  function renderRecent() {
    if (!el.recent || !el.recentList) return;
    var list = state.recent.map(findApp).filter(function (a) { return !!a; });
    if (!list.length) {
      el.recent.hidden = true;
      el.recentList.innerHTML = '';
      return;
    }
    el.recent.hidden = false;
    /* 2026-12-17 개선: 칩마다 ✕ 제거 버튼 — 하나씩 최근 목록에서 뺄 수 있다(기록 전체 지우기는 그대로)
       2027-01-02 개선: 칩 이름 옆에 앱 날짜(MM.DD)를 표시 — 비슷한 이름의 앱을 날짜로 구분한다 */
    el.recentList.innerHTML = list.map(function (a) {
      var sd = shortDate(a.date);
      return '<span class="recent-item" data-item="' + esc(a.slug) + '">' +
        '<button type="button" class="recent-chip" data-recent="' + esc(a.slug) + '"' +
        ' title="' + esc(a.name + (sd ? ' (' + sd + ')' : '') + ' 상세 보기') + '" aria-label="' + esc(a.name + (sd ? ' (' + sd + ')' : '') + ' 상세 보기') + '">' +
        '<span class="rc-ico" aria-hidden="true">' + esc(a.icon || '◈') + '</span>' +
        '<span class="rc-name">' + esc(a.name) + '</span>' +
        (sd ? '<span class="rc-date" aria-hidden="true">' + esc(sd) + '</span>' : '') + '</button>' +
        '<button type="button" class="recent-x" data-recent-x="' + esc(a.slug) + '"' +
        ' title="‘' + esc(a.name) + '’ 최근 목록에서 빼기" aria-label="‘' + esc(a.name) + '’ 최근 목록에서 빼기">✕</button>' +
        '</span>';
    }).join('');
  }

  function pushRecent(slug) {
    if (!slug) return;
    state.recent = [slug].concat(state.recent.filter(function (s) { return s !== slug; })).slice(0, RECENT_MAX);
    saveRecent();
    renderRecent();
  }

  /* ------------------------------ 모달 ------------------------------ */
  /* 2026-12-06 개선: '비슷한 앱' — 태그가 겹칠수록, 같은 분류이면 가점해 최대 3개 추천
     2026-12-07 개선: 왜 비슷한지 보이도록 공통 태그를 함께 돌려준다 */
  function similarApps(a, n) {
    var tags = a.tags || [];
    var scored = state.apps.filter(function (x) { return x.slug !== a.slug; }).map(function (x) {
      var sharedTags = tags.filter(function (t) { return (x.tags || []).indexOf(t) !== -1; });
      var score = sharedTags.length * 2 + (x.category === a.category ? 1 : 0);
      return { app: x, score: score, sharedTags: sharedTags };
    }).filter(function (o) { return o.score > 0; });
    scored.sort(function (p, q) {
      if (q.score !== p.score) return q.score - p.score;
      if (p.app.date !== q.app.date) return p.app.date < q.app.date ? 1 : -1;
      return 0;
    });
    return scored.slice(0, n || 3);
  }

  function findApp(slug) {
    for (var i = 0; i < state.apps.length; i++) if (state.apps[i].slug === slug) return state.apps[i];
    return null;
  }

  function openModal(slug, fromHash) {
    var a = findApp(slug);
    if (!a) return;
    var c = catOf(a.category);
    var accent = a.accent || 'var(--accent)';

    var sims = similarApps(a, 3);
    pushRecent(slug);
    /* 모달 안에서 이전/다음으로 넘어갈 때는 처음 열었던 카드로 포커스를 되돌리기 위해 유지한다 */
    if (el.modal.hidden) state.lastFocus = document.activeElement;
    state.openSlug = slug;

    var navList = visibleApps();
    var navIdx = -1;
    for (var ni = 0; ni < navList.length; ni++) if (navList[ni].slug === slug) { navIdx = ni; break; }
    /* 2026-12-13 개선: 이전/다음 버튼에 이동할 앱 이름을 미리 보여 준다
       2026-12-21 개선: 이동할 앱 아이콘(.nav-ic)도 함께 — 좁은 화면에서 이름을 숨겨도 아이콘은 보인다 */
    var navSingle = navList.length < 2;
    var navPrev = navIdx >= 0 ? navList[(navIdx - 1 + navList.length) % navList.length] : null;
    var navNext = navIdx >= 0 ? navList[(navIdx + 1) % navList.length] : null;
    var navName = function (o) {
      if (!o) return '';
      return String(o.name).length > 12 ? String(o.name).slice(0, 12) + '…' : String(o.name);
    };
    /* 2026-12-22 개선: 이동할 앱의 날짜(MM.DD)를 이름 옆에 함께 보여 준다
       2026-12-23 개선: 날짜(.nav-dt)는 좁은 화면에서도 아이콘 옆에 표시(이름만 숨김) */
    var navDate = function (o) {
      if (!o || !o.date) return '';
      var d = String(o.date).split('-');
      return d.length >= 3 ? d[1] + '.' + d[2] : '';
    };
    /* 2027-01-01 개선: 이름이 12자 초과로 잘릴 때 전체 이름을 title로 안내
       - 잘린 .nav-nm 에도 title(전체 이름)·data-trunc="1" 을 붙여 이름 위에 마우스를 올려도 전체 이름이 보인다
       - 버튼 title 에는 전체 이름과 함께 이동할 앱 날짜(MM.DD)도 넣는다 */
    var navTitle = function (o, isPrev) {
      if (!o) return '이동할 앱이 없어요';
      var d = navDate(o);
      return (isPrev ? '이전 앱: ' : '다음 앱: ') + String(o.name) + (d ? ' (' + d + ')' : '');
    };
    var navShort = function (o) {
      if (!o) return '';
      var full = String(o.name);
      var trunc = full.length > 12;
      return '<span class="nav-nm" aria-hidden="true"' + (trunc ? ' title="' + esc(full) + '" data-trunc="1"' : '') + '>' + esc(navName(o)) + '</span>';
    };

    el.modalBody.innerHTML = '' +
      '<div class="m-nav">' +
        '<button class="m-nav-btn" id="modalPrev" type="button"' +
          ' aria-label="' + (navSingle ? '이전 앱' : '이전 앱: ' + esc(navPrev.name)) + '"' +
          ' title="' + esc(navSingle ? '이동할 앱이 없어요' : navTitle(navPrev, true)) + '"' +
          (navSingle ? ' disabled' : '') + '>' +
          '<span class="nav-arw" aria-hidden="true">←</span><span class="nav-lb">이전</span>' +
          (navSingle ? '' : '<span class="nav-ic" aria-hidden="true">' + esc(navPrev.icon || '◈') + '</span>' + navShort(navPrev) + '<span class="nav-dt" aria-hidden="true">' + esc(navDate(navPrev)) + '</span>') +
        '</button>' +
        '<span class="m-nav-pos" id="modalPos">' +
          (navIdx < 0 ? '–' : (navIdx + 1) + ' / ' + navList.length) + '</span>' +
        '<button class="m-nav-btn" id="modalNext" type="button"' +
          ' aria-label="' + (navSingle ? '다음 앱' : '다음 앱: ' + esc(navNext.name)) + '"' +
          ' title="' + esc(navSingle ? '이동할 앱이 없어요' : navTitle(navNext, false)) + '"' +
          (navSingle ? ' disabled' : '') + '>' +
          (navSingle ? '' : '<span class="nav-ic" aria-hidden="true">' + esc(navNext.icon || '◈') + '</span>' + navShort(navNext) + '<span class="nav-dt" aria-hidden="true">' + esc(navDate(navNext)) + '</span>') +
          '<span class="nav-lb">다음</span><span class="nav-arw" aria-hidden="true">→</span>' +
        '</button>' +
      '</div>' +
      '<div class="m-head">' +
        '<div class="m-ico" aria-hidden="true">' + esc(a.icon || '◈') + '</div>' +
        '<div>' +
          '<h2 class="m-title" id="modalTitle">' + esc(a.name) + '</h2>' +
          '<div class="m-sub">' +
            '<span class="cat-pill">' + esc((c.icon ? c.icon + ' ' : '') + c.label) + '</span>' +
            '<span>' + fmtDate(a.date) + '</span>' +
            '<span class="sep" aria-hidden="true">·</span>' +
            '<span>' + relDays(a.date) + '</span>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<p class="m-desc">' + esc(a.description || a.summary || '') + '</p>' +
      (a.features.length ?
        '<p class="m-h">핵심 기능</p><ul class="m-feats">' +
          a.features.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') +
        '</ul>' : '') +
      (a.tags.length ?
        '<p class="m-h">태그 <span class="m-hint">눌러서 검색</span></p><div class="m-tags">' +
          a.tags.map(function (t) {
            return '<button type="button" class="tag tag-btn" data-tag="' + esc(t) + '"' +
              ' title="‘' + esc(t) + '’ 태그로 검색" aria-label="‘' + esc(t) + '’ 태그로 검색">#' + esc(t) + '</button>';
          }).join('') +
        '</div>' : '') +
      (sims.length ?
        '<p class="m-h">비슷한 앱</p><div class="m-sims">' +
          sims.map(function (o) {
            var x = o.app;
            var why = o.sharedTags.length
              ? '<span class="st" title="공통 태그 ' + o.sharedTags.length + '개">' +
                  o.sharedTags.map(function (t) {
                    return '<span class="tg" data-tag="' + esc(t) + '" title="‘' + esc(t) + '’ 태그로 검색">#' + esc(t) + '</span>';
                  }).join(' ') + '</span>'
              : '';
            return '<button type="button" class="m-sim" data-sim="' + esc(x.slug) + '" title="' + esc(x.name) + ' 상세 보기">' +
              '<span class="si" aria-hidden="true">' + esc(x.icon || '◈') + '</span>' +
              '<span class="sm"><span class="sn">' + esc(x.name) + '</span>' + why + '</span>' +
              '<span class="sd">' + fmtDate(x.date) + '</span></button>';
          }).join('') +
        '</div>' : '') +
      '<div class="m-actions">' +
        '<a class="btn btn-primary" id="runApp" href="' + esc(a.url || a.path || '#') + '" target="_blank" rel="noopener">' +
          '앱 실행 <span aria-hidden="true">↗</span></a>' +
        '<button class="btn btn-quiet" id="copyLink" type="button">링크 복사</button>' +
        '<button class="btn btn-quiet" id="modalFav" type="button" aria-pressed="' + (isFav(a.slug) ? 'true' : 'false') + '">' +
          '<span aria-hidden="true">★</span> ' + (isFav(a.slug) ? '즐겨찾기 해제' : '즐겨찾기') + '</button>' +
      '</div>' +
      '<div class="m-foot">' +
        '<span>경로 <code>' + esc(a.path || a.slug) + '</code></span>' +
        '<span>' + (a.url ? 'GitHub Pages' : '로컬') + '</span>' +
      '</div>';

    el.modalCard.style.setProperty('--c', accent);

    // 모달 내부 이벤트
    $('#modalPrev').addEventListener('click', function () { modalGo(-1); });
    $('#modalNext').addEventListener('click', function () { modalGo(1); });
    $('#copyLink').addEventListener('click', function () { copy(a.url || (location.origin + location.pathname + (a.path || ''))); });
    $('#modalFav').addEventListener('click', function () {
      toggleFav(a.slug);
      var on = isFav(a.slug);
      this.setAttribute('aria-pressed', on ? 'true' : 'false');
      this.innerHTML = '<span aria-hidden="true">★</span> ' + (on ? '즐겨찾기 해제' : '즐겨찾기');
      if (state.favOnly) render();
    });

    // 비슷한 앱 → 그 앱의 상세를 이어서 연다
    // 2026-12-08 개선: 모달의 태그·공통 태그를 누르면 모달을 닫고 그 태그로 검색한다
    Array.prototype.forEach.call(el.modalBody.querySelectorAll('[data-sim]'), function (b) {
      b.addEventListener('click', function (e) {
        var tg = e.target.closest ? e.target.closest('[data-tag]') : null;
        if (tg) { e.preventDefault(); e.stopPropagation(); searchByTag(tg.getAttribute('data-tag')); return; }
        openModal(b.getAttribute('data-sim'));
      });
    });
    Array.prototype.forEach.call(el.modalBody.querySelectorAll('.tag-btn'), function (b) {
      b.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        searchByTag(b.getAttribute('data-tag'));
      });
    });
    el.modalCard.scrollTop = 0;

    el.modal.hidden = false;
    document.body.style.overflow = 'hidden';
    if (!fromHash) syncHash();
    el.modalClose.focus({ preventScroll: true });
  }

  /** 모달에서 이전/다음 앱으로 이동한다 (2026-12-12 개선) — 지금 보이는 목록 순서를 그대로 따른다 */
  function modalGo(dir) {
    if (el.modal.hidden || !state.openSlug) return false;
    var list = visibleApps();
    if (list.length < 2) return false;
    var at = -1;
    for (var i = 0; i < list.length; i++) if (list[i].slug === state.openSlug) { at = i; break; }
    if (at < 0) return false;
    var to = (at + dir + list.length) % list.length;
    openModal(list[to].slug);
    return true;
  }

  /** 모달에서 태그를 눌렀을 때: 모달을 닫고 그 태그로 검색한다 (2026-12-08 개선) */
  function searchByTag(tag) {
    var q = String(tag || '').trim();
    if (!q) return;
    closeModal(true);
    applyQuickTag(q);
    if (el.grid) el.grid.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  function closeModal(silent) {
    if (el.modal.hidden) return;
    el.modal.hidden = true;
    document.body.style.overflow = '';
    state.openSlug = null;
    if (!silent) {
      syncHash();
      if (state.lastFocus && document.contains(state.lastFocus)) state.lastFocus.focus({ preventScroll: true });
    }
  }

  function deepLink() {
    var m = /#app=([^&]+)/.exec(location.hash || '');
    if (!m) return;
    var slug = decodeURIComponent(m[1]);
    if (findApp(slug)) {
      openModal(slug, true);
      var card = el.grid.querySelector('[data-slug="' + slug + '"]');
      if (card) card.scrollIntoView({ block: 'center' });
    }
  }

  /* ------------------------------ 즐겨찾기 ------------------------------ */
  function toggleFav(slug) {
    var i = state.favs.indexOf(slug);
    var on = i === -1;
    if (on) state.favs.push(slug); else state.favs.splice(i, 1);
    saveFavs();

    // 카드 상태 동기화
    var btn = el.grid.querySelector('[data-fav="' + slug + '"]');
    if (btn) {
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      var app = findApp(slug);
      btn.setAttribute('aria-label', (app ? app.name : slug) + (on ? ' 즐겨찾기 해제' : ' 즐겨찾기 추가'));
    }
    el.favCount.textContent = state.favs.filter(function (s) {
      return state.apps.some(function (a) { return a.slug === s; });
    }).length;
    paintDayFav();
    toast(on ? '즐겨찾기에 추가했어요' : '즐겨찾기에서 뺐어요');
  }

  /* ------------------------------ 복사 ------------------------------ */
  function copy(text, okMsg) {
    function done() { toast(okMsg || '링크를 복사했어요'); }
    function fail() {
      // 클립보드 API가 막힌 환경(http·구형 브라우저) 대비
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;top:-1000px;opacity:0';
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) done(); else toast('복사에 실패했어요');
      } catch (e) { toast('복사에 실패했어요'); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fail);
    } else fail();
  }

  /* ------------------------------ 이벤트 ------------------------------ */
  var searchTimer = null;
  el.search.addEventListener('input', function () {
    var v = this.value;
    el.searchClear.hidden = !v;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () { state.query = v; renderChips(); render(); }, 60);
  });
  el.search.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { this.value = ''; state.query = ''; el.searchClear.hidden = true; renderChips(); render(); }
  });
  el.searchClear.addEventListener('click', function () {
    el.search.value = ''; state.query = ''; el.searchClear.hidden = true; renderChips(); render(); el.search.focus();
  });

  if (el.tagHitClear) el.tagHitClear.addEventListener('click', function () {
    el.search.value = ''; state.query = ''; el.searchClear.hidden = true;
    renderChips(); render(); el.search.focus();
    toast('태그 검색을 지웠어요');
  });

  el.sort.addEventListener('change', function () { state.sort = this.value; render(); });

  el.groupToggle.addEventListener('click', function () {
    state.group = !state.group;
    saveView();
    render();
    toast(state.group ? '날짜별로 묶어서 봅니다' : '한 화면으로 봅니다');
  });

  if (el.foldAll) el.foldAll.addEventListener('click', toggleFoldAll);

  el.layoutToggle.addEventListener('click', function (e) {
    var btn = e.target.closest('.seg-btn');
    if (!btn) return;
    var next = btn.getAttribute('data-layout') === 'grid' ? 'grid' : 'list';
    if (next === state.layout) return;
    state.layout = next;
    saveLayout();
    applyLayout();
    render();
    toast(next === 'grid' ? '그리드로 봅니다 — 아이콘과 이름만' : '리스트로 봅니다 — 소개·태그까지');
  });

  /* 2026-12-18 개선: 최근 본 앱 칩을 뺀 직후 토스트의 '되돌리기'로 방금 뺀 목록을 그대로 되돌린다 */
  function removeRecent(slugX, was) {
    if (was === undefined) was = state.recent.indexOf(slugX);
    if (was === -1) return;
    var prev = state.recent.slice();
    var appX = findApp(slugX);
    state.recent.splice(was, 1);
    saveRecent();
    renderRecent();
    var after = state.recent.slice();
    toast((appX ? appX.name : '앱') + '을(를) 최근 목록에서 뺐어요', {
      label: '되돌리기',
      ariaLabel: (appX ? appX.name : '앱') + ' 되돌리기 — 최근 본 앱 목록으로 복원',
      fn: function () {
        if (JSON.stringify(state.recent) !== JSON.stringify(after)) {
          toast('목록이 바뀌어 되돌릴 수 없어요');
          return;
        }
        state.recent = prev.slice(0, RECENT_MAX);
        saveRecent();
        renderRecent();
        var back = el.recentList.querySelector('.recent-chip[data-recent="' + slugX + '"]');
        if (back) back.focus();
        toast('최근 본 앱 목록을 되돌렸어요');
      }
    });
    var rest = el.recentList.querySelectorAll('.recent-chip');
    if (rest.length) rest[Math.min(was, rest.length - 1)].focus();
  }

  if (el.recentList) el.recentList.addEventListener('click', function (e) {
    /* 2026-12-17 개선: ✕ 버튼은 모달을 열지 않고 그 앱만 최근 목록에서 뺀다 — 2026-12-18 되돌리기 추가 */
    var rm = e.target.closest('.recent-x');
    if (rm) {
      removeRecent(rm.getAttribute('data-recent-x'));
      return;
    }
    var chip = e.target.closest('.recent-chip');
    if (!chip) return;
    openModal(chip.getAttribute('data-recent'));
  });

  if (el.recentClear) el.recentClear.addEventListener('click', function () {
    state.recent = [];
    saveRecent();
    renderRecent();
    toast('최근 본 앱 기록을 지웠어요');
  });

  el.favFilter.addEventListener('click', function () {
    state.favOnly = !state.favOnly;
    renderChips();
    render();
    if (state.favOnly && !state.favs.length) toast('아직 즐겨찾기한 앱이 없어요');
  });

  if (el.emptySuggestChips) el.emptySuggestChips.addEventListener('click', function (e) {
    var chip = e.target.closest('.qchip');
    if (!chip) return;
    applyQuickTag(chip.getAttribute('data-q'));
  });

  el.chips.addEventListener('click', function (e) {
    var chip = e.target.closest('.chip');
    if (!chip) return;
    state.cat = chip.getAttribute('data-cat');
    renderChips();
    render();
  });

  // 2026-12-16: 분류 분포 막대·범례 클릭 → 분류 필터
  // 2026-12-19 개선: 막대·범례에서 ←/→(Home/End)로 분류 사이를 옮겨 다닌다 (끝에서는 반대편으로 이어짐)
  [el.distBar, el.distLeg].forEach(function (box) {
    if (!box) return;
    box.addEventListener('click', function (e) {
      var node = e.target.closest('[data-cat]');
      if (!node) return;
      pickDistCat(node.getAttribute('data-cat'));
    });
    box.addEventListener('keydown', function (e) {
      var node = e.target.closest('[data-cat]');
      if (!node) return;
      var k = e.key;
      if (k === 'Escape') { hideDistTip(); hideLegendTip(); return; }
      if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'Home' || k === 'End') {
        var nodes = Array.prototype.slice.call(box.querySelectorAll('[data-cat]'));
        var idx = nodes.indexOf(node);
        if (idx === -1) return;
        var next = idx;
        if (k === 'ArrowLeft') next = (idx - 1 + nodes.length) % nodes.length;
        else if (k === 'ArrowRight') next = (idx + 1) % nodes.length;
        else if (k === 'Home') next = 0;
        else next = nodes.length - 1;
        e.preventDefault();
        if (nodes[next] && typeof nodes[next].focus === 'function') nodes[next].focus();
        return;
      }
      if (k !== 'Enter' && k !== ' ' && k !== 'Spacebar') return;
      if (node.tagName === 'BUTTON') return;
      e.preventDefault();
      pickDistCat(node.getAttribute('data-cat'));
    });
  });

  if (el.legendItems) el.legendItems.addEventListener('click', function (e) {
    var item = e.target.closest('.legend-item');
    if (!item) return;
    var id = item.getAttribute('data-cat');
    state.cat = (state.cat === id) ? 'all' : id;
    renderChips();
    render();
    toast(state.cat === 'all' ? '분류 필터를 해제했어요' : catOf(id).label + ' 앱만 봅니다');
  });

  el.grid.addEventListener('click', function (e) {
    var dayFav = e.target.closest('[data-dayfav]');
    if (dayFav) {
      e.preventDefault();
      toggleDayFav(dayFav.getAttribute('data-dayfav'));
      return;
    }
    var head = e.target.closest('.daygroup-head');
    if (head) {
      e.preventDefault();
      toggleGroup(head.getAttribute('data-day'));
      return;
    }
    var favBtn = e.target.closest('.fav');
    if (favBtn) {
      e.stopPropagation();
      toggleFav(favBtn.getAttribute('data-fav'));
      if (state.favOnly) { renderChips(); render(); }
      return;
    }
    var card = e.target.closest('.card');
    if (card) openModal(card.getAttribute('data-slug'));
  });

  /* ---- 키보드 카드 탐색 (2026-11-28 개선) ----
     카드에 포커스가 있을 때 ←/→/↑/↓ 로 이웃 카드, Home/End 로 처음·끝 카드로 이동한다.
     날짜별 접힘 그룹처럼 화면에 보이지 않는 카드는 건너뛴다. */
  var ARROW_DIR = { ArrowRight: 'right', ArrowLeft: 'left', ArrowUp: 'up', ArrowDown: 'down' };

  function visibleCards() {
    return Array.prototype.slice.call(el.grid.querySelectorAll('.card')).filter(function (c) {
      return c.offsetParent !== null;
    });
  }

  function focusCard(card) {
    if (!card) return;
    try { card.focus({ preventScroll: true }); } catch (e) { card.focus(); }
    if (card.scrollIntoView) card.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function moveCardFocus(dir) {
    var cards = visibleCards();
    if (!cards.length) return false;
    var active = document.activeElement;
    var cur = active && active.closest ? active.closest('.card') : null;
    var idx = cards.indexOf(cur);
    if (idx === -1) { focusCard(cards[0]); return true; }
    if (dir === 'left' || dir === 'right') {
      var nxt = cards[idx + (dir === 'right' ? 1 : -1)];
      if (nxt) { focusCard(nxt); return true; }
      return false;
    }
    // 위/아래는 '지금 카드의 아래(위)에 있는 줄' 중 가장 가까운 카드로 — 세로 거리 위주, 가로 거리는 보정
    // (카드 등장 애니메이션 중에도 같은 줄 카드를 고르지 않도록 카드 높이를 기준으로 줄을 나눈다)
    var box = cur.getBoundingClientRect();
    var best = null, bestScore = Infinity;
    cards.forEach(function (c) {
      if (c === cur) return;
      var b = c.getBoundingClientRect();
      if (dir === 'down' ? b.top < box.bottom - 8 : b.bottom > box.top + 8) return;
      var dy = dir === 'down' ? b.top - box.top : box.top - b.top;
      var score = Math.abs(dy) * 8 + Math.abs(b.left - box.left);
      if (score < bestScore) { bestScore = score; best = c; }
    });
    if (best) { focusCard(best); return true; }
    var fb = cards[idx + (dir === 'down' ? 1 : -1)];
    if (fb) { focusCard(fb); return true; }
    return false;
  }

  el.grid.addEventListener('keydown', function (e) {
    var card = e.target.closest('.card');
    var fav = e.target.closest('.fav');
    if (card && !e.altKey && !e.metaKey && !e.ctrlKey) {
      if (ARROW_DIR[e.key] && moveCardFocus(ARROW_DIR[e.key])) {
        e.preventDefault();
        return;
      }
      if (e.key === 'Home' || e.key === 'End') {
        var cards = visibleCards();
        if (cards.length) {
          focusCard(e.key === 'Home' ? cards[0] : cards[cards.length - 1]);
          e.preventDefault();
          return;
        }
      }
    }
    if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
    if (fav) return;
    if (!card) return;
    e.preventDefault();
    openModal(card.getAttribute('data-slug'));
  });

  /* ------------------------------ 키보드 단축키 도움말 (2026-12-14 개선) ------------------------------
     푸터의 '? 단축키 전체 보기' 버튼이나 ? 키로 열고, Esc·바깥 클릭·✕ 로 닫는다. */
  var kbdReturn = null;

  function openKbdHelp() {
    if (!el.kbdHelp || !el.kbdHelp.hidden) return;
    kbdReturn = document.activeElement;
    el.kbdHelp.hidden = false;
    if (el.kbdHelpCard) el.kbdHelpCard.focus();
  }

  function closeKbdHelp() {
    if (!el.kbdHelp || el.kbdHelp.hidden) return;
    el.kbdHelp.hidden = true;
    if (kbdReturn && kbdReturn.focus) { try { kbdReturn.focus(); } catch (e) {} }
    kbdReturn = null;
  }

  if (el.kbdHelpBtn) el.kbdHelpBtn.addEventListener('click', openKbdHelp);
  if (el.kbdHelpClose) el.kbdHelpClose.addEventListener('click', closeKbdHelp);
  if (el.kbdHelp) el.kbdHelp.addEventListener('click', function (e) {
    if (e.target === el.kbdHelp) closeKbdHelp();
  });

  el.modalClose.addEventListener('click', function () { closeModal(); });
  el.modalBackdrop.addEventListener('click', function () { closeModal(); });

  document.addEventListener('keydown', function (e) {
    /* 도움말이 열려 있으면 Esc 로 닫고, Tab 은 카드 안에서만 돌게 한다 */
    if (el.kbdHelp && !el.kbdHelp.hidden) {
      if (e.key === 'Escape' || e.key === '?') { e.preventDefault(); closeKbdHelp(); return; }
      if (e.key === 'Tab' && el.kbdHelpCard) {
        var kf = el.kbdHelpCard.querySelectorAll('button:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])');
        if (!kf.length) return;
        var kfirst = kf[0], klast = kf[kf.length - 1];
        if (e.shiftKey && document.activeElement === kfirst) { e.preventDefault(); klast.focus(); }
        else if (!e.shiftKey && document.activeElement === klast) { e.preventDefault(); kfirst.focus(); }
        return;
      }
      if (e.key !== 'Tab') return;
    }
    var active = document.activeElement;
    var typingNow = active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.isContentEditable);
    if (e.key === '?' && el.modal.hidden && !typingNow) {
      e.preventDefault();
      openKbdHelp();
      return;
    }
    if (el.modal.hidden && !typingNow && !e.metaKey && !e.ctrlKey && !e.altKey) {
      var kk = e.key.toLowerCase();
      if (kk === 'g') { e.preventDefault(); el.groupToggle.click(); return; }
      if (kk === 'l') {
        e.preventDefault();
        var lb = el.layoutToggle.querySelector('[data-layout="' + (state.layout === 'grid' ? 'list' : 'grid') + '"]');
        if (lb) lb.click();
        return;
      }
      if (kk === 'f') { e.preventDefault(); el.favFilter.click(); return; }
      if (kk === 't') { e.preventDefault(); el.themeToggle.click(); return; }
    }
    if (!el.modal.hidden && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      e.preventDefault();
      modalGo(e.key === 'ArrowRight' ? 1 : -1);
      return;
    }
    if (e.key === 'Escape' && !el.modal.hidden) { closeModal(); return; }
    if (e.key === 'Escape' && el.legendTip && !el.legendTip.hidden) { hideLegendTip(); }
    if (e.key === '/' && el.modal.hidden) {
      var t = document.activeElement;
      var typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
      if (!typing) { e.preventDefault(); el.search.focus(); el.search.select(); }
    }
    // 모달 내 포커스 가둠
    if (e.key === 'Tab' && !el.modal.hidden) {
      var f = el.modalCard.querySelectorAll('a[href],button:not([disabled]),[tabindex]:not([tabindex="-1"])');
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  el.resetAll.addEventListener('click', function () {
    state.cat = 'all'; state.query = ''; state.favOnly = false; state.sort = 'new';
    el.search.value = ''; el.searchClear.hidden = true; el.sort.value = 'new';
    renderChips(); render();
  });

  el.themeToggle.addEventListener('click', function () {
    var next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', next === 'light' ? '#f3f6fa' : '#0b0f14');
    toast(next === 'light' ? '라이트 테마' : '다크 테마');
  });

  window.addEventListener('scroll', function () {
    el.toolbar.classList.toggle('stuck', window.scrollY > 8);
  }, { passive: true });

  window.addEventListener('hashchange', function () {
    if (/^#app=/.test(location.hash)) { deepLink(); applyHash(); renderChips(); render(); return; }
    closeModal(true);
    applyHash();
    renderChips();
    render();
  });

  if (el.share) el.share.addEventListener('click', function () {
    var h = buildHash().replace(/(^|&)app=[^&]*/, '').replace(/^&/, '');
    var url = location.origin + location.pathname + (h ? '#' + h : '');
    copy(url, h ? '이 보기 링크를 복사했어요' : '전체 보기 링크를 복사했어요');
  });

  applyLayout();
  load();
})();
