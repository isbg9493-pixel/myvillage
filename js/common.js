/**
 * 크리스마스 우리 마을 — 공통 도구 (일반 스크립트, 가장 먼저 불러온다)
 *  - fbReady: fb.js(모듈)가 Firebase 연결을 끝내면 풀리는 약속
 *  - setConn: 연결 끊김 띠 / toast: 아래 알림 / modal: 가운데 창 / store: 이 기기에 기억 / esc: 글자 안전하게
 */
var fbReady = new Promise(function (res, rej) { window.__fbResolve = res; window.__fbReject = rej; });

function $(id) { return document.getElementById(id); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

/** 이 기기에 기억하기. 값 없이 부르면 읽기, null 이면 지우기 (시즌트리와 같은 방식 → 같은 키를 함께 쓴다) */
function store(k, v) {
  try {
    if (v === undefined) { var s = localStorage.getItem(k); return s == null ? null : JSON.parse(s); }
    if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v));
  } catch (e) { return null; }
}

function setConn(ok) { var el = $('conn'); if (el) el.classList.toggle('hidden', !!ok); }
window.setConn = setConn;

var _toastT = 0;
function toast(msg, ms) {
  var el = $('toast'); if (!el) return;
  el.textContent = msg; el.classList.add('show');
  clearTimeout(_toastT); _toastT = setTimeout(function () { el.classList.remove('show'); }, ms || 2600);
}

/** 가운데 창. [data-close] 가 붙은 것을 누르면 닫힌다 */
function modal(html) {
  closeModal();
  var bg = document.createElement('div'); bg.id = 'modal'; bg.className = 'modal-bg';
  bg.innerHTML = '<div class="modal card" role="dialog" aria-modal="true">' + html + '</div>';
  bg.addEventListener('click', function (e) { if (e.target === bg || e.target.closest('[data-close]')) closeModal(); });
  document.body.appendChild(bg);
  return bg;
}
function closeModal() { var m = $('modal'); if (m) m.remove(); }

/** 예/아니오 묻기 → Promise<boolean> (브라우저 기본 confirm 은 아이패드에서 전체 화면이 풀려서 쓰지 않는다) */
function ask(msg, okText, danger) {
  return new Promise(function (res) {
    var bg = modal('<p class="askmsg">' + esc(msg) + '</p><div class="row end"><button class="btn ghost" id="askno">취소</button><button class="btn ' + (danger ? 'danger' : 'main') + '" id="askok">' + esc(okText || '확인') + '</button></div>');
    var done = false;
    function fin(v) { if (done) return; done = true; closeModal(); res(v); }
    $('askok').onclick = function () { fin(true); };
    $('askno').onclick = function () { fin(false); };
    bg.addEventListener('click', function (e) { if (e.target === bg) fin(false); });
  });
}

function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
