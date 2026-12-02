/* 체험단·설문 누적 대시보드 — app.js
   데이터: ./data.json (유일한 소스) · 사용자 기록: localStorage
   외부 라이브러리 없음. */
(function () {
  "use strict";

  var LS_MARKS = "perks:marks:v1";
  var LS_THEME = "perks:theme:v1";
  var LS_VIEW = "perks:view:v1";
  var PAGE = 48;

  var CATS = [
    { id: "public-survey", label: "공공 설문·퀴즈" },
    { id: "free-sample", label: "무료샘플·체험단" },
    { id: "mall", label: "쇼핑몰 체험단" },
    { id: "card-bank", label: "카드·은행 무TM" },
    { id: "other", label: "기타 체험단" }
  ];
  var CATLABEL = {};
  CATS.forEach(function (c) { CATLABEL[c.id] = c.label; });

  var REASONS = [
    { id: "all", label: "전체" },
    { id: "login", label: "로그인 필요" },
    { id: "shipping_fee", label: "배송비 유료" },
    { id: "sns", label: "SNS·리뷰 조건" },
    { id: "other", label: "기타" }
  ];
  var REASONLABEL = {};
  REASONS.forEach(function (r) { REASONLABEL[r.id] = r.label; });

  var TABS = [
    { id: "all", label: "전체" },
    { id: "applied", label: "참여·신청건" },
    { id: "won", label: "당첨내역" },
    { id: "pending", label: "결과대기" },
    { id: "none", label: "미참여현황" }
  ];

  var state = {
    data: null,
    items: [],
    marks: {},
    tab: "all",
    cat: "all",
    reason: "all",
    hideClosed: true,
    q: "",
    sort: "recent",
    view: "list",
    page: 1,
    openId: null
  };

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function isoDate(s) { return s ? new Date(s + "T00:00:00") : null; }
  function daysBetween(a, b) {
    var A = isoDate(a), B = isoDate(b);
    if (!A || !B) return null;
    return Math.round((A - B) / 86400000);
  }

  /* ---------- 저장소 ---------- */
  function loadMarks() {
    try { return JSON.parse(localStorage.getItem(LS_MARKS) || "{}") || {}; }
    catch (e) { return {}; }
  }
  function saveMarks() {
    try { localStorage.setItem(LS_MARKS, JSON.stringify(state.marks)); } catch (e) {}
  }
  function loadTheme() {
    try { return localStorage.getItem(LS_THEME) || "dark"; } catch (e) { return "dark"; }
  }
  function applyTheme(t) {
    document.documentElement.setAttribute("data-theme", t);
    var b = $("#themeBtn");
    b.textContent = t === "dark" ? "☀️" : "🌙";
    b.setAttribute("aria-label", t === "dark" ? "라이트 테마로 전환" : "다크 테마로 전환");
    var meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", t === "dark" ? "#0b0f14" : "#f3f6fa");
  }
  function toast(msg) {
    var t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove("show"); }, 2100);
  }

  /* ---------- 상태 계산 ---------- */
  function markOf(it) { return state.marks[it.id] || null; }

  // 화면에 보이는 상태: 사용자가 기록한 결과 > 데이터 기본 상태
  function effStatus(it) {
    var m = markOf(it);
    if (m && m.mark === "won") return "won";
    if (m && m.mark === "reviewed") return "won";
    if (m && m.mark === "lost") return "lost";
    return it.status;
  }
  function isReviewed(it) { var m = markOf(it); return !!(m && m.mark === "reviewed"); }
  function isApplied(it) {
    var s = effStatus(it);
    return s === "applied" || s === "pending_result" || s === "won" || s === "lost";
  }
  function isPending(it) {
    var s = effStatus(it);
    return s === "applied" || s === "pending_result";
  }
  function isClosed(it) {
    if (!it.deadline) return false;
    return it.deadline < todayISO();
  }

  function counts() {
    var c = { all: 0, applied: 0, won: 0, pending: 0, none: 0 };
    state.items.forEach(function (it) {
      c.all++;
      if (isApplied(it)) c.applied++;
      if (effStatus(it) === "won") c.won++;
      if (isPending(it)) c.pending++;
      if (effStatus(it) === "not_participated") c.none++;
    });
    return c;
  }

  /* ---------- 필터 ---------- */
  function matchTab(it) {
    switch (state.tab) {
      case "applied": return isApplied(it);
      case "won": return effStatus(it) === "won";
      case "pending": return isPending(it);
      case "none": return effStatus(it) === "not_participated";
      default: return true;
    }
  }
  function matchCat(it) { return state.cat === "all" || it.category === state.cat; }
  function matchReason(it) {
    if (state.reason === "all") return true;
    if (effStatus(it) !== "not_participated") return false;
    return (it.reason_unparticipated || "other") === state.reason;
  }
  function matchQ(it) {
    if (!state.q) return true;
    var m = markOf(it);
    var hay = [it.title, it.org, it.reward, it.condition, it.notes, it.win_check_note,
      CATLABEL[it.category], REASONLABEL[it.reason_unparticipated] || "", it.reason_detail,
      m && m.memo ? m.memo : ""].join(" ").toLowerCase();
    return hay.indexOf(state.q) !== -1;
  }
  function matchClosed(it) {
    if (!state.hideClosed) return true;
    // 마감 제외: 마감일이 지난 '미참여' 건만 숨긴다(이미 신청한 건은 결과 확인 대상이므로 남긴다)
    if (effStatus(it) === "not_participated" && isClosed(it)) return false;
    return true;
  }

  function filtered() {
    var arr = state.items.filter(function (it) {
      return matchTab(it) && matchCat(it) && matchReason(it) && matchQ(it) && matchClosed(it);
    });
    var s = state.sort;
    arr.sort(function (a, b) {
      if (s === "deadline") {
        var ad = a.deadline || "9999-99-99", bd = b.deadline || "9999-99-99";
        if (ad !== bd) return ad < bd ? -1 : 1;
      } else if (s === "announce") {
        var aa = a.announce_at || "9999-99-99", ba = b.announce_at || "9999-99-99";
        if (aa !== ba) return aa < ba ? -1 : 1;
      }
      var ar = (a.applied_at || a.discovered_at || ""), br = (b.applied_at || b.discovered_at || "");
      if (ar !== br) return ar < br ? 1 : -1;
      // 같은 날짜면 내가 참여한 건을 먼저 보여 준다
      var w = { won: 0, lost: 1, applied: 2, pending_result: 3, not_participated: 4 };
      var aw = w[effStatus(a)] == null ? 9 : w[effStatus(a)];
      var bw = w[effStatus(b)] == null ? 9 : w[effStatus(b)];
      if (aw !== bw) return aw - bw;
      return a.title < b.title ? -1 : 1;
    });
    return arr;
  }

  /* ---------- 렌더 ---------- */
  function ddayBadge(it) {
    if (!it.deadline) return "";
    var diff = daysBetween(it.deadline, todayISO());
    if (diff === null) return "";
    if (diff < 0) return '<span class="badge dday closed">마감</span>';
    if (diff === 0) return '<span class="badge dday soon">D-DAY</span>';
    var cls = diff <= 7 ? "badge dday soon" : "badge dday";
    return '<span class="' + cls + '">D-' + diff + "</span>";
  }

  function statusBadge(it) {
    var s = effStatus(it);
    var label = { applied: "신청완료", won: "당첨", pending_result: "결과확인", lost: "미당첨", not_participated: "미참여" }[s] || s;
    if (s === "won" && isReviewed(it)) label = "후기완료";
    return '<span class="badge status-' + s + '">' + label + "</span>";
  }

  function renderKPI() {
    var c = counts();
    var noneOpen = 0, noneClosed = 0;
    state.items.forEach(function (it) {
      if (effStatus(it) !== "not_participated") return;
      if (isClosed(it)) noneClosed++; else noneOpen++;
    });
    var d = state.data.summary || {};
    var cards = [
      { k: "전체 누적", v: c.all, s: d.source_note ? "5개 정본 통합" : "", cls: "" },
      { k: "참여·신청 완료", v: c.applied, s: "당첨 " + c.won + "건 포함", cls: "accent" },
      { k: "당첨 내역", v: c.won, s: c.won ? "AIDF 체험단 포함" : "아직 없음", cls: "violet" },
      { k: "결과 대기", v: c.pending, s: "발표 전·확인 필요", cls: "" },
      { k: "미참여", v: c.none, s: "진행중 " + noneOpen + " · 마감 " + noneClosed, cls: "warn" }
    ];
    $("#kpi").innerHTML = cards.map(function (x) {
      return '<div class="kpi-card ' + x.cls + '"><div class="k">' + esc(x.k) + '</div><div class="v">' +
        x.v.toLocaleString("ko-KR") + '</div><div class="s">' + esc(x.s) + "</div></div>";
    }).join("");

    var total = c.all || 1;
    var appliedCnt = c.applied; // 참여(당첨 포함)
    var closedCnt = noneClosed;
    var openCnt = c.all - appliedCnt - closedCnt;
    var seg = function (cls, n, label) {
      var p = (n / total) * 100;
      return n > 0 ? '<span class="' + cls + '" style="width:' + p.toFixed(2) + '%" title="' + esc(label) + '"></span>' : "";
    };
    $("#ratioBar").innerHTML =
      seg("seg-applied", appliedCnt, "참여·신청 " + appliedCnt + "건") +
      seg("seg-open", openCnt, "미참여 진행중 " + openCnt + "건") +
      seg("seg-closed", closedCnt, "미참여 마감 " + closedCnt + "건");
    $("#ratioBar").setAttribute("aria-label",
      "전체 " + c.all + "건 중 참여·신청 " + appliedCnt + "건, 미참여 진행중 " + openCnt + "건, 미참여 마감 " + closedCnt + "건");
    $("#ratioLegend").innerHTML =
      '<span><i class="lg-applied"></i>참여·신청 ' + appliedCnt + "건 (" + pct(appliedCnt, total) + "%)</span>" +
      '<span><i class="lg-open"></i>미참여 진행중 ' + openCnt + "건 (" + pct(openCnt, total) + "%)</span>" +
      '<span><i class="lg-closed"></i>미참여 마감 ' + closedCnt + "건 (" + pct(closedCnt, total) + "%)</span>";
  }
  function pct(n, t) { return t ? Math.round((n / t) * 1000) / 10 : 0; }

  function renderTabs() {
    var c = counts();
    var map = { all: c.all, applied: c.applied, won: c.won, pending: c.pending, none: c.none };
    $("#tabs").innerHTML = TABS.map(function (t) {
      var sel = state.tab === t.id;
      return '<button type="button" role="tab" id="tab-' + t.id + '" aria-selected="' + sel +
        '" aria-controls="list" data-tab="' + t.id + '">' + esc(t.label) +
        '<span class="n">' + map[t.id] + "</span></button>";
    }).join("");
  }

  function renderChips() {
    var base = state.items.filter(matchTab).filter(matchQ).filter(matchReason);
    var catCount = { all: base.length };
    base.forEach(function (it) { catCount[it.category] = (catCount[it.category] || 0) + 1; });
    $("#catChips").innerHTML = [{ id: "all", label: "전체" }].concat(CATS).map(function (c) {
      var n = catCount[c.id] || 0;
      return '<button type="button" class="chip" data-cat="' + c.id + '" aria-pressed="' + (state.cat === c.id) + '">' +
        esc(c.label) + '<span class="c">' + n + "</span></button>";
    }).join("");

    var rbase = state.items.filter(function (it) { return effStatus(it) === "not_participated"; })
      .filter(matchQ).filter(matchCat);
    var rc = { all: rbase.length };
    rbase.forEach(function (it) {
      var r = it.reason_unparticipated || "other";
      rc[r] = (rc[r] || 0) + 1;
    });
    $("#reasonChips").innerHTML = REASONS.map(function (r) {
      return '<button type="button" class="chip" data-reason="' + r.id + '" aria-pressed="' + (state.reason === r.id) + '">' +
        esc(r.label) + '<span class="c">' + (rc[r.id] || 0) + "</span></button>";
    }).join("");
  }

  function itemFacts(it) {
    var out = [];
    if (it.deadline) out.push("마감 " + it.deadline);
    if (it.announce_at) out.push("발표 " + it.announce_at);
    if (it.reward) out.push("경품 " + it.reward);
    return out;
  }

  function renderList() {
    var arr = filtered();
    var shown = arr.slice(0, state.page * PAGE);
    var grid = state.view === "grid";
    $("#list").className = "cards" + (grid ? " grid" : "");

    if (!arr.length) {
      $("#list").innerHTML = '<div class="empty"><b>조건에 맞는 항목이 없습니다</b>탭·카테고리·사유 필터를 줄이거나 검색어를 지워 보세요.</div>';
    } else {
      $("#list").innerHTML = shown.map(function (it) {
        var s = effStatus(it);
        var facts = itemFacts(it).map(function (f) { return "<span>" + esc(f) + "</span>"; }).join("");
        var why = "";
        if (s === "not_participated") {
          why = '<div class="why">미참여 · ' + esc(REASONLABEL[it.reason_unparticipated] || "기타") +
            (it.reason_detail ? " — " + esc(it.reason_detail) : "") + "</div>";
        } else if (it.win_check_note) {
          why = '<div class="why">' + esc(it.win_check_note) + "</div>";
        }
        var m = markOf(it);
        var memo = m && m.memo ? '<div class="mark-note">메모 · ' + esc(m.memo) + "</div>" : "";
        return '<button type="button" class="item" data-id="' + it.id + '" aria-haspopup="dialog">' +
          '<div class="row-top"><h3>' + esc(it.title) + "</h3>" + statusBadge(it) + "</div>" +
          '<div class="badges">' + ddayBadge(it) +
          '<span class="badge cat">' + esc(CATLABEL[it.category] || it.category) + "</span>" +
          (it.org ? '<span class="org">' + esc(it.org) + "</span>" : "") + "</div>" +
          '<div class="facts">' + facts + "</div>" + why + memo + "</button>";
      }).join("");
    }

    $("#resultCount").innerHTML = "<b>" + arr.length.toLocaleString("ko-KR") + "건</b> 표시 · 전체 " +
      state.items.length.toLocaleString("ko-KR") + "건";
    $("#activeFilters").textContent = activeFilterText();

    var more = $("#moreBtn");
    if (arr.length > shown.length) {
      more.hidden = false;
      more.textContent = "더 보기 (" + (arr.length - shown.length) + "건 남음)";
    } else {
      more.hidden = true;
    }
  }

  function activeFilterText() {
    var parts = [];
    if (state.tab !== "all") parts.push(TABS.filter(function (t) { return t.id === state.tab; })[0].label);
    if (state.cat !== "all") parts.push(CATLABEL[state.cat]);
    if (state.reason !== "all") parts.push("사유: " + REASONLABEL[state.reason]);
    if (state.q) parts.push('검색 "' + state.q + '"');
    if (state.hideClosed) parts.push("마감 제외 중");
    return parts.length ? "적용: " + parts.join(" · ") : "필터 없음";
  }

  function renderSub() {
    var d = state.data;
    var s = d.summary || {};
    $("#subline").textContent =
      "공공 설문·퀴즈 · 무료샘플·체험단 · 쇼핑몰 · 카드·은행 무TM · 기타 체험단 통합 · 데이터 기준일 " +
      (d.updated || "-");
    $("#footNote").textContent =
      "‘당첨/미당첨/후기완료’와 메모는 이 브라우저(localStorage)에만 저장되며 서버로 보내지 않습니다. " +
      "공개 저장소이므로 전화번호·주소 같은 개인정보는 담지 않았습니다.";
  }

  /* ---------- 모달 ---------- */
  var lastFocus = null;
  function openModal(id) {
    var it = state.items.filter(function (x) { return x.id === id; })[0];
    if (!it) return;
    state.openId = id;
    lastFocus = document.activeElement;
    var s = effStatus(it);
    $("#mTitle").textContent = it.title;
    var meta = [statusBadge(it), ddayBadge(it),
      '<span class="badge cat">' + esc(CATLABEL[it.category] || it.category) + "</span>"];
    if (it.org) meta.push('<span class="badge">' + esc(it.org) + "</span>");
    $("#mMeta").innerHTML = meta.join("");

    var rows = [];
    var add = function (k, v, isLink) {
      if (!v) return;
      rows.push("<dt>" + esc(k) + "</dt><dd>" +
        (isLink ? '<a href="' + esc(v) + '" target="_blank" rel="noopener noreferrer">' + esc(v) + "</a>" : esc(v)) + "</dd>");
    };
    add("신청일", it.applied_at || (s === "not_participated" ? "" : it.discovered_at));
    add("발견일", it.discovered_at);
    add("마감일", it.deadline);
    add("발표일", it.announce_at);
    add("경품·보상", it.reward);
    add("참여 조건·비용", it.condition);
    if (s === "not_participated") {
      add("미참여 사유", (REASONLABEL[it.reason_unparticipated] || "기타") + (it.reason_detail ? " — " + it.reason_detail : ""));
    } else {
      add("당첨 확인", (it.win_check_note || "확인 기록 없음"));
    }
    add("기록 원문", it.notes);
    add("원문", it.url, true);
    $("#mDetails").innerHTML = rows.length ? rows.join("") : "<dt>안내</dt><dd>상세 기록이 없습니다.</dd>";

    // 기록 버튼 상태
    var m = markOf(it);
    $$("#markBtns button").forEach(function (b) {
      var v = b.getAttribute("data-mark");
      var on = m && m.mark === v;
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    $("#memo").value = (m && m.memo) || "";

    var modal = $("#modal");
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    $("#modalClose").focus();
  }
  function closeModal() {
    $("#modal").hidden = true;
    document.body.style.overflow = "";
    state.openId = null;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function setMark(mark) {
    if (!state.openId) return;
    var it = state.items.filter(function (x) { return x.id === state.openId; })[0];
    var cur = state.marks[state.openId] || {};
    if (mark === "clear") {
      delete state.marks[state.openId];
      saveMarks();
      toast("기록을 지웠습니다");
    } else {
      cur.mark = mark;
      cur.at = new Date().toISOString().slice(0, 10);
      state.marks[state.openId] = cur;
      saveMarks();
      toast({ won: "당첨으로 기록했습니다", lost: "미당첨으로 기록했습니다", reviewed: "후기완료로 기록했습니다" }[mark]);
    }
    renderAll();
    if (it) openModal(it.id);
  }
  function saveMemo() {
    if (!state.openId) return;
    var memo = $("#memo").value.trim().slice(0, 160);
    var cur = state.marks[state.openId] || {};
    if (!memo && !cur.mark) { delete state.marks[state.openId]; }
    else { cur.memo = memo; state.marks[state.openId] = cur; }
    saveMarks();
    renderAll();
    toast(memo ? "메모를 저장했습니다" : "메모를 지웠습니다");
    if (state.openId) openModal(state.openId);
  }

  /* ---------- 백업 ---------- */
  function exportMarks() {
    var payload = {
      app: "perks-dashboard", version: 1,
      exported_at: new Date().toISOString(),
      data_updated: state.data ? state.data.updated : "",
      marks: state.marks
    };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "perks-marks-" + todayISO().replace(/-/g, "") + ".json";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
    toast("결과 기록을 내려받았습니다 (" + Object.keys(state.marks).length + "건)");
  }
  function importMarks(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var obj = JSON.parse(String(reader.result));
        var marks = obj && obj.marks ? obj.marks : null;
        if (!marks || typeof marks !== "object") throw new Error("형식 오류");
        var n = 0;
        Object.keys(marks).forEach(function (k) {
          var v = marks[k];
          if (!v || typeof v !== "object") return;
          if (v.mark && ["won", "lost", "reviewed"].indexOf(v.mark) === -1) return;
          state.marks[k] = { mark: v.mark || "won", memo: String(v.memo || "").slice(0, 160), at: v.at || "" };
          n++;
        });
        saveMarks();
        renderAll();
        toast("백업에서 " + n + "건을 가져왔습니다");
      } catch (e) {
        toast("가져오기 실패 — 대시보드에서 내보낸 JSON인지 확인해 주세요");
      }
    };
    reader.readAsText(file);
  }

  /* ---------- 렌더 총괄 ---------- */
  function renderAll() {
    renderKPI();
    renderTabs();
    renderChips();
    renderList();
  }

  function bind() {
    $("#tabs").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-tab]");
      if (!b) return;
      state.tab = b.getAttribute("data-tab");
      state.page = 1;
      renderAll();
    });
    $("#catChips").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-cat]");
      if (!b) return;
      state.cat = b.getAttribute("data-cat");
      state.page = 1;
      renderAll();
    });
    $("#reasonChips").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-reason]");
      if (!b) return;
      state.reason = b.getAttribute("data-reason");
      if (state.reason !== "all" && state.tab !== "none" && state.tab !== "all") state.tab = "none";
      state.page = 1;
      renderAll();
    });
    $("#q").addEventListener("input", function (e) {
      state.q = e.target.value.trim().toLowerCase();
      state.page = 1;
      renderChips();
      renderList();
    });
    $("#hideClosed").addEventListener("change", function (e) {
      state.hideClosed = e.target.checked;
      state.page = 1;
      renderList();
    });
    $("#sort").addEventListener("change", function (e) {
      state.sort = e.target.value;
      state.page = 1;
      renderList();
    });
    $("#list").addEventListener("click", function (e) {
      var b = e.target.closest("button.item");
      if (b) openModal(b.getAttribute("data-id"));
    });
    $("#moreBtn").addEventListener("click", function () {
      state.page++;
      renderList();
    });
    $$(".seg button").forEach(function (b) {
      b.addEventListener("click", function () {
        state.view = b.getAttribute("data-view");
        try { localStorage.setItem(LS_VIEW, state.view); } catch (e) {}
        $$(".seg button").forEach(function (x) {
          x.setAttribute("aria-pressed", x.getAttribute("data-view") === state.view ? "true" : "false");
        });
        renderList();
      });
    });
    $("#themeBtn").addEventListener("click", function () {
      var t = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(t);
      try { localStorage.setItem(LS_THEME, t); } catch (e) {}
    });
    $("#modalClose").addEventListener("click", closeModal);
    $("#modalBackdrop").addEventListener("click", closeModal);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !$("#modal").hidden) closeModal();
      if (e.key === "Tab" && !$("#modal").hidden) {
        var f = $$('#modalCard button, #modalCard input, #modalCard a').filter(function (el) { return el.offsetParent !== null; });
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    $("#markBtns").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-mark]");
      if (b) setMark(b.getAttribute("data-mark"));
    });
    $("#memoSave").addEventListener("click", saveMemo);
    $("#memo").addEventListener("keydown", function (e) { if (e.key === "Enter") saveMemo(); });
    $("#exportBtn").addEventListener("click", exportMarks);
    $("#importBtn").addEventListener("click", function () { $("#importFile").click(); });
    $("#importFile").addEventListener("change", function (e) {
      var f = e.target.files && e.target.files[0];
      if (f) importMarks(f);
      e.target.value = "";
    });
  }

  /* ---------- 시작 ---------- */
  function boot() {
    applyTheme(loadTheme());
    state.marks = loadMarks();
    try {
      var v = localStorage.getItem(LS_VIEW);
      if (v === "grid" || v === "list") state.view = v;
    } catch (e) {}
    $$(".seg button").forEach(function (x) {
      x.setAttribute("aria-pressed", x.getAttribute("data-view") === state.view ? "true" : "false");
    });
    bind();

    fetch("./data.json", { cache: "no-cache" })
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .then(function (d) {
        state.data = d;
        state.items = (d.items || []).map(function (it) {
          return Object.assign({}, it, {
            category: it.category || "other",
            status: it.status || "not_participated"
          });
        });
        renderSub();
        renderAll();
      })
      .catch(function (err) {
        $("#subline").textContent = "데이터를 불러오지 못했습니다 (" + err.message + ")";
        $("#list").innerHTML = '<div class="empty"><b>data.json 을 불러오지 못했습니다</b>파일 경로를 확인해 주세요.</div>';
      });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
