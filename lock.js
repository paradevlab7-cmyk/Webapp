/* ────────────────────────────────────────────────────────────────
   웹앱 허브 공용 숫자 PIN 잠금 (Web Crypto 전용 · 외부 라이브러리 0)
   - 키 유도: PBKDF2-SHA256 (envelope 의 iter 값 사용)
   - 암호:    AES-256-GCM (envelope 의 salt·iv 사용)
   - *.enc.json 을 복호화한 데이터만 DOM 에 그린다. 잠긴 상태에는 데이터가 없다.
   - 잠금 해제 상태는 같은 출처의 sessionStorage 로 공유(허브에서 한 번 풀면
     /perks/ · /portfolio/ 도 바로 열린다). '기억하기' 체크 시 localStorage.
   사용법:
     WebappLock.unlock({enc:'./hub.enc.json', title:'웹앱 아카이브'}).then(function(data){…});
     <button data-lock-btn>🔒 잠금</button>  ← 클릭하면 즉시 다시 잠긴다
   ──────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';

  var SS = 'weblock:key:v1';
  var LS = 'weblock:key:v1:remember';
  var AAD = new TextEncoder().encode('webapp-lock:v1');
  var FAIL_BEFORE_COOLDOWN = 3;
  var overlay = null;
  var fails = 0;

  /* ---------- 인코딩 도우미 ---------- */
  function b64d(s) {
    var bin = atob(s), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  }
  function b64e(buf) {
    var u = new Uint8Array(buf), s = '', CH = 0x8000;
    for (var i = 0; i < u.length; i += CH) s += String.fromCharCode.apply(null, u.subarray(i, i + CH));
    return btoa(s);
  }

  /* ---------- 스타일 ---------- */
  var CSS = [
    'html[data-locked] .wrap,html[data-locked] .page{display:none!important}',
    'html[data-locked] body{overflow:hidden}',
    '.weblock{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;',
    'padding:24px 18px;background:radial-gradient(900px 460px at 12% -10%,rgba(94,233,166,.16),transparent 62%),',
    'radial-gradient(760px 420px at 100% 0%,rgba(139,123,255,.2),transparent 60%),rgba(6,9,13,.96);',
    '-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);',
    'font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Pretendard","Malgun Gothic","Segoe UI",Roboto,sans-serif}',
    '.weblock *{box-sizing:border-box}',
    '.weblock-card{width:100%;max-width:360px;background:#141a22;border:1px solid rgba(255,255,255,.1);',
    'border-radius:20px;padding:26px 22px 22px;color:#e6edf3;text-align:center;',
    'box-shadow:0 30px 80px -30px #000,0 0 0 1px rgba(255,255,255,.02) inset}',
    '.weblock-ico{width:56px;height:56px;margin:0 auto 14px;border-radius:16px;display:grid;place-items:center;',
    'font-size:26px;background:linear-gradient(140deg,rgba(94,233,166,.18),rgba(139,123,255,.22));',
    'border:1px solid rgba(155,140,255,.35)}',
    '.weblock h2{margin:0 0 6px;font-size:18px;letter-spacing:-.4px;font-weight:800}',
    '.weblock .weblock-sub{margin:0 0 18px;font-size:12.5px;color:#98a5b3;line-height:1.55}',
    '.weblock-pinwrap{position:relative;display:block;margin:0 0 10px}',
    '.weblock-pin{width:100%;height:54px;padding:0 46px 0 16px;background:#0d1319;color:#f2f7fb;',
    'border:1px solid rgba(255,255,255,.14);border-radius:13px;font-size:24px;font-weight:800;',
    'letter-spacing:.42em;text-align:center;font-family:inherit;outline:none;',
    'transition:border-color .15s,box-shadow .15s}',
    '.weblock-pin:focus{border-color:rgba(94,233,166,.65);box-shadow:0 0 0 3px rgba(94,233,166,.16)}',
    '.weblock-pin::placeholder{font-size:15px;letter-spacing:.02em;color:#5f6b78;font-weight:600}',
    '.weblock-eye{position:absolute;top:50%;right:6px;transform:translateY(-50%);width:36px;height:36px;',
    'border:0;border-radius:9px;background:transparent;color:#8b98a5;font-size:16px;cursor:pointer;line-height:1}',
    '.weblock-eye:hover{background:rgba(255,255,255,.07);color:#e6edf3}',
    '.weblock-go{width:100%;height:48px;border:0;border-radius:13px;cursor:pointer;font:inherit;font-weight:800;',
    'font-size:14.5px;color:#04160d;background:linear-gradient(120deg,#5ee9a6,#8b7bff);letter-spacing:-.2px}',
    '.weblock-go:disabled{opacity:.6;cursor:progress}',
    '.weblock-go:active{transform:translateY(1px)}',
    '.weblock-err{min-height:17px;margin:9px 0 0;font-size:12.5px;font-weight:700;color:#ff9a9a}',
    '.weblock-remember{display:flex;align-items:center;justify-content:center;gap:7px;margin:14px 0 0;',
    'font-size:12px;color:#8b98a5;cursor:pointer;-webkit-user-select:none;user-select:none}',
    '.weblock-remember input{width:14px;height:14px;accent-color:#5ee9a6}',
    '.weblock-foot{margin:14px 0 0;font-size:11px;color:#5f6b78;line-height:1.5}',
    '.weblock.shake .weblock-card{animation:weblock-shake .32s}',
    '@keyframes weblock-shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-7px)}',
    '40%{transform:translateX(6px)}60%{transform:translateX(-4px)}80%{transform:translateX(3px)}}',
    '[data-lock-btn]{appearance:none;-webkit-appearance:none;font:inherit;cursor:pointer;display:inline-flex;',
    'align-items:center;gap:6px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.14);',
    'color:#c7d1db;border-radius:999px;padding:7px 13px;font-size:12.5px;font-weight:800;letter-spacing:-.2px;',
    'transition:background .15s,border-color .15s,color .15s;white-space:nowrap}',
    '[data-lock-btn]:hover{background:rgba(255,122,122,.12);border-color:rgba(255,122,122,.45);color:#ffd9d9}',
    '[data-lock-btn]:active{transform:translateY(1px)}',
    '@media(max-width:430px){[data-lock-btn]{padding:7px 10px}[data-lock-btn] .lb-txt{display:none}}',
    '@media(max-width:380px){.weblock-card{padding:22px 16px 18px}.weblock-pin{font-size:21px}}'
  ].join('');

  (function injectCss() {
    var s = d.createElement('style');
    s.id = 'weblock-style';
    s.textContent = CSS;
    (d.head || d.documentElement).appendChild(s);
    d.documentElement.setAttribute('data-locked', '');
  })();

  /* ---------- 키 보관 ---------- */
  function readStored() {
    var stores = [w.sessionStorage, w.localStorage];
    for (var i = 0; i < stores.length; i++) {
      try {
        var raw = stores[i].getItem(i ? LS : SS);
        if (!raw) continue;
        var o = JSON.parse(raw);
        if (o && o.k && o.salt) return o;
      } catch (e) {}
    }
    return null;
  }
  function saveKey(salt, rawKey, remember) {
    var rec = JSON.stringify({ salt: salt, k: b64e(rawKey), t: new Date().toISOString() });
    try {
      w.sessionStorage.setItem(SS, rec);
      if (remember) w.localStorage.setItem(LS, rec);
      else w.localStorage.removeItem(LS);
    } catch (e) {}
  }
  function clearKey() {
    try { w.sessionStorage.removeItem(SS); } catch (e) {}
    try { w.localStorage.removeItem(LS); } catch (e) {}
  }
  function hasKey() { return !!readStored(); }

  /* ---------- 암호 ---------- */
  function deriveKey(pin, env) {
    var salt = b64d(env.salt);
    var base = crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveKey']);
    return base.then(function (k) {
      return crypto.subtle.deriveKey(
        { name: 'PBKDF2', salt: salt, iterations: Number(env.iter) || 600000, hash: 'SHA-256' },
        k, { name: 'AES-GCM', length: 256 }, true, ['decrypt']
      );
    });
  }
  function importKey(rawB64) {
    return crypto.subtle.importKey('raw', b64d(rawB64), { name: 'AES-GCM' }, true, ['decrypt']);
  }
  function decryptEnv(key, env) {
    return crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: b64d(env.iv), additionalData: AAD, tagLength: 128 },
      key, b64d(env.ct)
    ).then(function (buf) {
      return JSON.parse(new TextDecoder().decode(buf));
    });
  }
  function fetchEnv(url) {
    return fetch(url, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (env) {
      if (!env || !env.ct || !env.iv || !env.salt) throw new Error('잘못된 암호 파일');
      return env;
    });
  }

  /* ---------- 잠금 화면 ---------- */
  function build(opts) {
    var box = d.createElement('div');
    box.className = 'weblock';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-labelledby', 'weblockTitle');
    box.innerHTML =
      '<div class="weblock-card">' +
        '<div class="weblock-ico" aria-hidden="true">🔐</div>' +
        '<h2 id="weblockTitle"></h2>' +
        '<p class="weblock-sub"></p>' +
        '<form novalidate>' +
          '<label class="weblock-pinwrap">' +
            '<span class="sr-only" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">숫자 비밀번호</span>' +
            '<input class="weblock-pin" type="password" inputmode="numeric" pattern="[0-9]*" ' +
              'maxlength="8" autocomplete="one-time-code" spellcheck="false" ' +
              'aria-label="숫자 비밀번호" placeholder="숫자 비밀번호">' +
            '<button class="weblock-eye" type="button" aria-label="비밀번호 보기" aria-pressed="false">👁</button>' +
          '</label>' +
          '<button class="weblock-go" type="submit">열기</button>' +
        '</form>' +
        '<p class="weblock-err" role="alert" aria-live="polite"></p>' +
        '<label class="weblock-remember"><input type="checkbox"> 이 브라우저에서 기억하기</label>' +
        '<p class="weblock-foot">잠긴 동안 앱·대시보드 데이터는 이 기기로 내려받지 않습니다.</p>' +
      '</div>';
    box.querySelector('h2').textContent = opts.title || '잠긴 페이지';
    box.querySelector('.weblock-sub').textContent =
      opts.subtitle || '숫자 비밀번호를 입력하면 내용이 열립니다.';
    return box;
  }

  function show(opts) {
    return new Promise(function (resolve) {
      if (!overlay) {
        overlay = build(opts);
        d.body.appendChild(overlay);

        var form = overlay.querySelector('form');
        var input = overlay.querySelector('.weblock-pin');
        var eye = overlay.querySelector('.weblock-eye');
        var errEl = overlay.querySelector('.weblock-err');
        var go = overlay.querySelector('.weblock-go');
        var remember = overlay.querySelector('.weblock-remember input');

        try { remember.checked = !!w.localStorage.getItem(LS); } catch (e) {}

        eye.addEventListener('click', function () {
          var on = input.type === 'password';
          input.type = on ? 'text' : 'password';
          eye.setAttribute('aria-pressed', on ? 'true' : 'false');
          eye.textContent = on ? '🙈' : '👁';
          input.focus();
        });
        input.addEventListener('input', function () {
          input.value = input.value.replace(/[^0-9]/g, '');
          errEl.textContent = '';
        });

        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var pin = (input.value || '').trim();
          if (pin.length < 4) {
            errEl.textContent = '숫자 4자리 이상 입력해 주세요.';
            shake();
            input.focus();
            return;
          }
          go.disabled = true;
          go.textContent = '확인 중…';
          errEl.textContent = '';

          var env = opts._env;
          deriveKey(pin, env).then(function (key) {
            return decryptEnv(key, env).then(function (data) {
              return crypto.subtle.exportKey('raw', key).then(function (raw) {
                saveKey(env.salt, new Uint8Array(raw), remember.checked);
                finish(data);
                resolve(data);
              });
            });
          }).catch(function () {
            fails++;
            shake();
            input.value = '';
            go.textContent = '열기';
            var wait = fails > FAIL_BEFORE_COOLDOWN ? Math.min(fails - FAIL_BEFORE_COOLDOWN + 1, 5) : 0;
            if (!wait) {
              errEl.textContent = '비밀번호가 맞지 않습니다. 다시 확인해 주세요.';
              go.disabled = false;
              input.focus();
              return;
            }
            go.disabled = true;
            input.disabled = true;
            errEl.textContent = '비밀번호가 맞지 않습니다. ' + wait + '초 후 다시 시도할 수 있습니다.';
            var tick = setInterval(function () {
              wait--;
              if (wait <= 0) {
                clearInterval(tick);
                go.disabled = false;
                input.disabled = false;
                errEl.textContent = '비밀번호가 맞지 않습니다. 다시 확인해 주세요.';
                try { input.focus(); } catch (e) {}
              } else {
                errEl.textContent = '비밀번호가 맞지 않습니다. ' + wait + '초 후 다시 시도할 수 있습니다.';
              }
            }, 1000);
          });
        });
      }

      var pinInput = overlay.querySelector('.weblock-pin');
      // 암호 파일에 기록된 비밀번호 자릿수에 맞춘다(자릿수 변경 시 자동 반영)
      var plen = Number(opts._env && opts._env.plen) || 0;
      if (plen > 0 && plen <= 16) pinInput.maxLength = plen;
      setTimeout(function () { try { pinInput.focus(); } catch (e) {} }, 30);
    });
  }

  function shake() {
    if (!overlay) return;
    overlay.classList.remove('shake');
    void overlay.offsetWidth;
    overlay.classList.add('shake');
  }

  function finish(data) {
    if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
    overlay = null;
    d.documentElement.removeAttribute('data-locked');
    if (data) {
      // 데이터는 호출자만 갖는다(전역 보관 금지)
    }
  }

  /* ---------- 공개 API ---------- */
  function unlock(opts) {
    opts = opts || {};
    return fetchEnv(opts.enc).then(function (env) {
      opts._env = env;
      var stored = readStored();
      if (stored) {
        return importKey(stored.k).then(function (key) {
          // salt 가 바뀌었으면(비밀번호 교체) 저장 키를 버린다
          if (stored.salt !== env.salt) throw new Error('stale');
          return decryptEnv(key, env);
        }).then(function (data) {
          finish();
          return data;
        }).catch(function () {
          clearKey();
          return show(opts);
        });
      }
      return show(opts);
    }).catch(function (err) {
      // 암호 파일을 못 받은 경우에도 화면이 잠긴 채로 남지 않게 안내
      if (opts._env) throw err;
      d.documentElement.removeAttribute('data-locked');
      var box = build({ title: opts.title || '잠긴 페이지' });
      box.querySelector('.weblock-sub').textContent = '암호화된 데이터를 불러오지 못했습니다.';
      box.querySelector('form').style.display = 'none';
      box.querySelector('.weblock-err').textContent = String(err && err.message || err);
      if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
      overlay = box;
      d.body.appendChild(box);
      throw err;
    });
  }

  function lockNow() {
    clearKey();
    try {
      w.location.reload();
    } catch (e) {}
  }

  function bindButtons(root) {
    (root || d).querySelectorAll('[data-lock-btn]').forEach(function (b) {
      if (b.__weblockBound) return;
      b.__weblockBound = true;
      b.addEventListener('click', function (e) {
        e.preventDefault();
        lockNow();
      });
    });
  }

  // 잠금 상태에서 뒤로가기로 되돌아온(bfcache) 화면은 즉시 잠근다
  w.addEventListener('pageshow', function (e) {
    if (e.persisted) {
      if (!hasKey()) { try { w.location.reload(); } catch (err) {} }
    }
  });

  w.WebappLock = {
    unlock: unlock,
    lockNow: lockNow,
    bindButtons: bindButtons,
    isLocked: function () { return !hasKey(); }
  };

  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', function () { bindButtons(); });
  else bindButtons();
})(window, document);
