/* 시험용 가짜 Firebase — 메모리 안의 나무(window.__DB)에 읽고 쓴다. 규칙 검사는 하지 않는다(화면 흐름 시험용). */
(function () {
  /* 다른 화면 안(iframe)에서 열리면 바깥 화면의 가짜 DB 를 함께 쓴다 → 선생님·학생 화면을 한 번에 시험 */
  if (window.parent !== window && window.parent.FB) { window.FB = window.parent.FB; window.__read = window.parent.__read; window.__fbResolve(window.FB); return; }
  var DB = window.__DB || {}, subs = [];
  function seg(p) { return String(p || '').split('/').filter(Boolean); }
  function read(p) { var n = DB, s = seg(p); for (var i = 0; i < s.length; i++) { if (n == null || typeof n !== 'object') return null; n = n[s[i]]; } return n === undefined ? null : JSON.parse(JSON.stringify(n)); }
  function write(p, v) {
    var s = seg(p), n = DB;
    for (var i = 0; i < s.length - 1; i++) { if (n[s[i]] == null || typeof n[s[i]] !== 'object') n[s[i]] = {}; n = n[s[i]]; }
    if (v === null || v === undefined) delete n[s[s.length - 1]]; else n[s[s.length - 1]] = JSON.parse(JSON.stringify(v));
    setTimeout(function () { subs.forEach(function (x) { x.cb(read(x.p)); }); }, 0);
  }
  window.FB = {
    uid: window.__UID || 'u1', offset: 0, connected: true, now: function () { return Date.now(); },
    on: function (p, cb) { var x = { p: p, cb: cb }; subs.push(x); setTimeout(function () { cb(read(p)); }, 0); return function () { subs.splice(subs.indexOf(x), 1); }; },
    get: function (p) { return Promise.resolve(read(p)); },
    set: function (p, v) { write(p, v); return Promise.resolve(); },
    update: function (p, v) { Object.keys(v).forEach(function (k) { write(p + '/' + k, v[k]); }); return Promise.resolve(); },
    remove: function (p) { write(p, null); return Promise.resolve(); }
  };
  window.__read = read;
  window.__fbResolve(window.FB);
})();
