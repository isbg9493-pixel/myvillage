/**
 * 크리스마스 우리 마을 — 선생님 화면 (모듈)
 *
 * 흐름: 선생님 비밀번호(시즌트리와 같은 번호) → 학급 고르기 → 현황판
 * 하는 일
 *   - 학생별 현황(들어왔는지·물건 수·그림)을 실시간으로 본다
 *   - 그림 지우기 / 마을 처음으로 되돌리기 (학생 화면이 바로 따라온다 — objs/_t 도장)
 *   - 🔒 꾸미기 잠그기(meta/vlock): 학생은 구경만. 발표·감상 시간용
 *   - TV 화면 열기, 학생 입장 QR, 보안 규칙 안내
 * 학급·명단·학생 비밀번호 관리는 시즌트리 선생님 화면에서 한다(여기서는 만들지 않는다).
 *
 * 교사 인정 방식(시즌트리와 같음): hosts/{내 uid} 에 비밀번호를 쓰면 규칙이 secret/pin 과 비교한다.
 */
import { DEFAULT_OBJS } from './world.js?v=1224v';
import { infoOf } from './parts.js';

const T = { classes: {}, c: '', meta: null, roster: {}, vil: {}, vart: {}, xart: {}, artState: {}, offs: [] };
let FB = null;
const main = () => $('main');
const P = () => 'classes/' + T.c + '/';
const BASE = location.origin + location.pathname.replace(/teacher\.html$/, '');
const SEASON = BASE.replace(/myvillage\/$/, 'seasontree/') + 'teacher.html';

fbReady.then((fb) => { FB = fb; FB.get('classList').then((v) => { T.classes = v || {}; home(); }, login); },
  () => { main().innerHTML = '<section class="card"><h2>연결하지 못했어요</h2><button class="btn main" onclick="location.reload()">새로 고침</button></section>'; });

function login(msg) {
  main().innerHTML = '<section class="card tlogin"><h1>🎓 선생님 화면</h1><p class="muted"><b>시즌트리 선생님 비밀번호</b>를 넣어 주세요.</p>' +
    (typeof msg === 'string' ? '<p class="err">' + esc(msg) + '</p>' : '') +
    '<input id="pin" type="password" class="keyin pin" autocomplete="off" placeholder="비밀번호"><button class="btn main wide" id="go">들어가기</button></section>';
  const go = () => {
    const p = $('pin').value.trim(); if (p.length < 4) return toast('비밀번호를 넣어 주세요.');
    FB.set('hosts/' + FB.uid, p).then(() => FB.get('classList')).then((v) => { T.classes = v || {}; home(); }, () => login('비밀번호가 맞지 않아요.'));
  };
  $('go').onclick = go; $('pin').onkeydown = (e) => { if (e.key === 'Enter') go(); }; $('pin').focus();
}

function home() {
  T.offs.forEach((f) => f()); T.offs = [];
  const codes = Object.keys(T.classes).sort((a, b) => (T.classes[b].created || 0) - (T.classes[a].created || 0));
  const want = (new URLSearchParams(location.search).get('c') || '').replace(/\D/g, '');   // 시즌트리 선생님 화면의 [🏘️ 우리 마을]이 학급 코드를 넘겨 준다
  if (want && T.classes[want] && !T.picked) { T.picked = true; return openClass(want); }
  const last = store('st_c');
  if (codes.length === 1 || (last && T.classes[last] && !T.picked)) { T.picked = true; return openClass(codes.length === 1 ? codes[0] : last); }
  main().innerHTML = '<section class="card"><h1>🎓 학급 고르기</h1>' +
    (codes.length ? '<div class="names">' + codes.map((c) => '<button class="nm" data-c="' + c + '"><small>' + c + '</small>' + esc(T.classes[c].name || '') + '</button>').join('') + '</div>'
      : '<p class="muted">아직 학급이 없어요. 시즌트리 선생님 화면에서 학급과 명단을 먼저 만들어 주세요.</p>') +
    '<a class="btn ghost" href="' + SEASON + '" target="_blank" rel="noopener">🌳 시즌트리 선생님 화면(학급·명단)</a></section>';
  main().querySelectorAll('.nm').forEach((b) => { b.onclick = () => openClass(b.dataset.c); });
}

async function openClass(c) {
  T.c = c; T.vil = {}; T.vart = {};
  T.roster = (await FB.get(P() + 'roster')) || {};
  T.offs.push(FB.on(P() + 'meta', (m) => { T.meta = m || {}; render(); }));
  T.offs.push(FB.on(P() + 'vil', (v) => { T.vil = v || {}; T.rulesOk = true; render(); }, () => { T.rulesOk = false; render(); }));
  // 그림은 학생마다 따로 듣는다: 반 전체를 한 덩어리로 받으면(수십 MB) 다 올 때까지 아무도 안 보이고, 한 명이 막히면 모두 안 보인다
  T.artState = {};
  nos().forEach((no) => {
    T.artState[no] = 'load';
    T.offs.push(FB.on(P() + 'vart/' + no, (v) => { T.vart[no] = v || {}; T.artState[no] = 'ok'; render(); }, () => { T.artState[no] = 'err'; render(); }));
  });
  // 🎄 크리스마스트리 앱에서 그린 그림(학생 화면 [내 그림]에 저절로 들어오는 것) — 여기서 올린 그림과 따로 보여 준다
  T.xart = {};
  T.offs.push(FB.on(P() + 'xitems', (x) => {
    T.xart = {};
    Object.keys(x || {}).forEach((k) => { const it = x[k]; if (it && it.img && !it.hid && (it.t === 'orn' || it.t === 'gift')) (T.xart[it.no] = T.xart[it.no] || []).push(it.img); });
    render();
  }, () => {}));
}

const nos = () => Object.keys(T.roster).filter((n) => /^\d{2}$/.test(n) && n !== '00').sort();
const real = (objs) => Object.keys(objs || {}).filter((id) => { const t = objs[id] && objs[id].t; return t && t[0] !== '_' && t !== 'wallp' && t !== 'floorp'; });

let drawT = 0;
function render() { clearTimeout(drawT); drawT = setTimeout(draw, 80); }   // 여러 자료가 한꺼번에 와도 한 번만 그린다
function draw() {
  if (!T.meta) return;
  const list = nos(), locked = T.meta.vlock === true;
  const inN = list.filter((no) => T.vil[no] && T.vil[no].objs).length;
  const artN = list.reduce((s, no) => s + Object.keys(T.vart[no] || {}).length, 0);
  const sy = window.scrollY;
  main().innerHTML =
    '<header class="thead card"><div><h1>🎓 ' + esc(T.meta.name || '') + ' <small>학급 코드 ' + T.c + '</small></h1>' +
    '<p class="muted">들어온 학생 <b>' + inN + '/' + list.length + '</b> · 올린 그림 <b>' + artN + '</b>장</p></div>' +
    '<div class="row"><button class="btn ' + (locked ? 'danger' : 'ghost') + '" id="lock">' + (locked ? '🔒 꾸미기 잠김 — 풀기' : '🔓 꾸미기 잠그기') + '</button>' +
    '<a class="btn main" href="' + BASE + '?tv=1&c=' + T.c + '" target="_blank" rel="noopener">📺 TV 화면 열기</a>' +
    '<button class="btn ' + (gameOn() ? 'danger' : 'ghost') + '" id="game">' + (gameOn() ? '🙈 숨바꼭질 끝내기' : '🙈 숨바꼭질') + '</button>' +
    '<button class="btn ghost" id="qr">📱 학생 입장 QR</button>' +
    (Object.keys(T.classes).length > 1 ? '<button class="btn ghost" id="back">다른 학급</button>' : '') + '</div></header>' +
    (T.rulesOk === false ? '<section class="card warn">⚠️ 보안 규칙을 아직 붙여 넣지 않았어요. 학생이 저장할 수 없어요. <a class="btn sm main" href="rules.html" target="_blank" rel="noopener">규칙 붙여 넣기</a></section>' : '') +
    (gameOn() ? '<section class="card warn">🙈 숨바꼭질 중 (' + (T.meta.vgame.mode === 'prop' ? '변신' : '그냥 숨기') + (T.meta.vgame.zombie ? ' · 잡히면 술래' : '') + ') · 👹 술래: <b>' + Object.keys(T.meta.vgame.its || {}).map((no) => esc(T.roster[no] ? T.roster[no].n : no)).join(', ') + '</b> · 잡힌 사람: <b>' + (gameCaught().map((no) => esc(T.roster[no] ? T.roster[no].n : no)).join(', ') || '아직 없음') + '</b></section>' : '') +
    (locked ? '<section class="card warn">🔒 지금은 학생이 꾸밀 수 없고 <b>구경(놀러 가기)만</b> 할 수 있어요.</section>' : '') +
    '<section class="tgrid">' + list.map(card).join('') + '</section>' +
    '<footer class="tfoot"><a href="rules.html" target="_blank" rel="noopener">🛡️ 보안 규칙 안내</a> · <a href="' + SEASON + '" target="_blank" rel="noopener">🌳 시즌트리 선생님 화면(명단·학생 비밀번호 초기화)</a> · <a href="' + BASE + '" target="_blank" rel="noopener">학생 화면</a></footer>';
  window.scrollTo(0, sy);
  $('lock').onclick = () => FB.set(P() + 'meta/vlock', !locked).then(() => toast(locked ? '꾸미기를 풀었어요.' : '꾸미기를 잠갔어요. 학생은 구경만 할 수 있어요.'), () => toast('바꾸지 못했어요.'));
  $('qr').onclick = showQR;
  $('game').onclick = () => { if (gameOn()) FB.remove(P() + 'meta/vgame').then(() => toast('숨바꼭질을 끝냈어요.')); else gameModal(); };
  if ($('back')) $('back').onclick = () => { T.picked = true; home(); };
  main().querySelectorAll('[data-del]').forEach((b) => { b.onclick = () => delArt(b.dataset.no, b.dataset.del); });
  main().querySelectorAll('[data-gdel]').forEach((b) => { b.onclick = async () => { if (!(await ask('이 선물·편지를 지울까요?', '지우기', true))) return; FB.remove(P() + 'vil/' + b.dataset.from + '/objs/' + b.dataset.gdel).then(() => toast('지웠어요.'), () => toast('지우지 못했어요.')); }; });
  main().querySelectorAll('[data-reset]').forEach((b) => { b.onclick = () => resetLot(b.dataset.reset); });
}
/** 그 학생이 받은 선물·편지(준 사람 자리에 적혀 있다) */
function giftsTo(no) {
  const out = [];
  nos().forEach((from) => { const objs = (T.vil[from] && T.vil[from].objs) || {}; Object.keys(objs).forEach((id) => { const o = objs[id]; if (o && o.t === '_g' && o.to === no) out.push({ id, from, o }); }); });
  return out;
}
function card(no) {
  const objs = T.vil[no] && T.vil[no].objs, arts = T.vart[no] || {}, ids = real(objs);
  const out = ids.filter((id) => objs[id].sp !== 'i').length, inn = ids.length - out;
  const aids = Object.keys(arts).sort((a, b) => (arts[a].at || 0) - (arts[b].at || 0));
  const kinds = {}; ids.forEach((id) => { const i = infoOf(objs[id].t); kinds[i.ico] = (kinds[i.ico] || 0) + 1; });
  return '<article class="card tcard' + (objs ? '' : ' off') + '"><h3><small>' + Number(no) + '</small> ' + esc(T.roster[no].n) +
    (objs ? '<span class="pill ok">꾸미는 중</span>' : '<span class="pill">아직 안 들어옴</span>') + '</h3>' +
    (objs ? '<p class="muted">마당 ' + out + '개 · 집 안 ' + inn + '개 · 올린 그림 ' + aids.length + '장</p><p class="kinds">' + Object.keys(kinds).map((k) => k + '<small>' + kinds[k] + '</small>').join(' ') + '</p>' : '') +
    (T.artState[no] === 'load' ? '<p class="muted">그림을 불러오는 중…</p>' : T.artState[no] === 'err' ? '<p class="err">그림을 불러오지 못했어요. 새로 고침 해 주세요.</p>' : '') +
    (aids.length ? '<div class="tarts">' + aids.map((id) => '<div class="chip art"><img alt="' + esc(T.roster[no].n) + ' 그림" src="' + arts[id].img + '"><button class="x" data-no="' + no + '" data-del="' + id + '" aria-label="그림 지우기">✕</button></div>').join('') + '</div>' : '') +
    ((T.xart[no] || []).length ? '<p class="muted xs">🎄 트리 앱에서 가져온 그림 ' + T.xart[no].length + '장 (여기서는 못 지워요)</p><div class="tarts">' + T.xart[no].map((src) => '<div class="chip art sm"><img alt="트리 그림" src="' + src + '"></div>').join('') + '</div>' : '') +
    (giftsTo(no).length ? '<p class="muted xs">🎁 받은 선물·편지 ' + giftsTo(no).length + '개</p><ul class="tgifts">' + giftsTo(no).map((g) => '<li>' + (g.o.k === 'letter' ? '💌' : '🎁') + ' <b>' + esc(T.roster[g.from].n) + '</b>' + (g.o.m ? ': ' + esc(g.o.m) : '') + ' <button class="x2" data-gdel="' + g.id + '" data-from="' + g.from + '" aria-label="지우기">✕</button></li>').join('') + '</ul>' : '') +
    (objs ? '<button class="btn sm ghost" data-reset="' + no + '">🧹 처음으로 되돌리기</button>' : '') + '</article>';
}

/** 학생 화면이 '선생님이 고쳤다'를 알아채게 찍는 도장(물건 모양을 한 표시 — 규칙이 t·x·z 를 요구해서) */
const stamp = () => ({ t: '_t', x: 0, z: FB.now() });

async function delArt(no, id) {
  if (!(await ask(T.roster[no].n + '의 이 그림을 지울까요? 이 그림으로 세운 것도 함께 사라져요.', '지우기', true))) return;
  const objs = (T.vil[no] && T.vil[no].objs) || {}, up = {};
  up['vart/' + no + '/' + id] = null;
  Object.keys(objs).forEach((k) => {
    if (!objs[k] || objs[k].a !== id) return;
    if (objs[k].t === 'art') up['vil/' + no + '/objs/' + k] = null; else up['vil/' + no + '/objs/' + k + '/a'] = null;
  });
  up['vil/' + no + '/objs/_t'] = stamp();
  FB.update('classes/' + T.c, up).then(() => toast('그림을 지웠어요.'), (e) => { console.warn(e); toast('지우지 못했어요.'); });
}
async function resetLot(no) {
  if (!(await ask(T.roster[no].n + '의 마을을 처음 모습으로 되돌릴까요? 놓은 물건이 모두 사라져요. (올린 그림은 남아요)', '되돌리기', true))) return;
  const objs = JSON.parse(JSON.stringify(DEFAULT_OBJS)); objs._t = stamp();
  FB.set(P() + 'vil/' + no + '/objs', objs).then(() => toast('처음 모습으로 되돌렸어요.'), () => toast('되돌리지 못했어요.'));
}
/* 🙈 숨바꼭질: 판을 meta/vgame 에 쓴다(학생 화면이 따라 움직인다). 끝나는 시각이 지나면 저절로 끝난 것으로 본다 */
function gameOn() { const g = T.meta && T.meta.vgame; return !!(g && g.on && FB.now() < g.t0 + (g.hide + g.dur) * 1000); }
function gameCaught() { const g = T.meta.vgame, out = {}; nos().forEach((no) => { const c = T.vil[no] && T.vil[no].objs && T.vil[no].objs._c; if (c && String(c.g) === String(g.id) && c.f) Object.keys(c.f).forEach((k) => { out[k] = 1; }); }); return Object.keys(out); }
function gameModal() {
  const here = nos().filter((no) => T.vil[no] && T.vil[no].objs && T.vil[no].objs._p);      // 지금 놀러 가기 중인 학생
  const joined = nos().filter((no) => T.vil[no] && T.vil[no].objs);
  const picked = {};
  modal('<h3>🙈 숨바꼭질 시작하기</h3><p class="muted">시작하면 모든 학생이 놀러 가기로 넘어가요. 지금 돌아다니는 학생 ' + here.length + '명.</p>' +
    '<p class="lbl">숨는 방식</p><div class="seg full" id="gmode"><button data-v="prop" class="on">🎭 변신 (물건인 척)</button><button data-v="plain">🙈 그냥 숨기</button></div>' +
    '<p class="lbl">술래</p><div class="seg full" id="gits"><button data-v="1" class="on">무작위 1명</button><button data-v="2">2명</button><button data-v="3">3명</button><button data-v="pick">직접 고르기</button></div>' +
    '<div class="names hidden" id="gpick">' + joined.map((no) => '<button class="nm" data-no="' + no + '"><small>' + Number(no) + '</small>' + esc(T.roster[no].n) + '</button>').join('') + '</div>' +
    '<label class="chk"><input type="checkbox" id="gz"> 잡히면 술래 편이 되기 (좀비 방식)</label>' +
    '<p class="lbl">시간</p><div class="row"><label>숨는 시간 <select id="ghide"><option value="20">20초</option><option value="30" selected>30초</option><option value="45">45초</option><option value="60">1분</option></select></label>' +
    '<label>찾는 시간 <select id="gdur"><option value="120">2분</option><option value="180" selected>3분</option><option value="300">5분</option></select></label></div>' +
    '<p class="err hidden" id="gerr"></p><div class="row end"><button class="btn ghost" data-close>취소</button><button class="btn main" id="gstart">시작</button></div>');
  const seg = (id) => { let v = document.querySelector('#' + id + ' .on').dataset.v; document.querySelectorAll('#' + id + ' button').forEach((b) => { b.onclick = () => { document.querySelectorAll('#' + id + ' button').forEach((x) => x.classList.toggle('on', x === b)); if (id === 'gits') $('gpick').classList.toggle('hidden', b.dataset.v !== 'pick'); }; }); };
  seg('gmode'); seg('gits');
  document.querySelectorAll('#gpick .nm').forEach((b) => { b.onclick = () => { picked[b.dataset.no] = !picked[b.dataset.no]; b.classList.toggle('sel', !!picked[b.dataset.no]); }; });
  $('gstart').onclick = () => {
    const err = (m) => { const e = $('gerr'); e.textContent = m; e.classList.remove('hidden'); };
    const how = document.querySelector('#gits .on').dataset.v, its = {};
    if (how === 'pick') Object.keys(picked).forEach((no) => { if (picked[no]) its[no] = 1; });
    else { const pool = (here.length > Number(how) ? here : joined).slice(); for (let i = 0; i < Number(how) && pool.length; i++) its[pool.splice(Math.floor(Math.random() * pool.length), 1)[0]] = 1; }
    if (!Object.keys(its).length) return err('술래를 한 명 이상 골라 주세요.');
    const g = { id: FB.now(), on: true, mode: document.querySelector('#gmode .on').dataset.v, its, zombie: $('gz').checked, t0: FB.now(), hide: Number($('ghide').value), dur: Number($('gdur').value) };
    FB.set(P() + 'meta/vgame', g).then(() => { closeModal(); toast('숨바꼭질 시작! 술래: ' + Object.keys(its).map((no) => T.roster[no].n).join(', ')); }, () => err('시작하지 못했어요.'));
  };
}
function showQR() {
  const url = BASE + '?c=' + T.c;
  modal('<h3>📱 학생 입장</h3><div id="qrbox" class="qrbox"></div><p class="muted center">' + esc(url) + '<br>학급 코드 <b>' + T.c + '</b></p><div class="row end"><button class="btn main" data-close>닫기</button></div>');
  try { new QRCode($('qrbox'), { text: url, width: 260, height: 260 }); } catch (e) { $('qrbox').textContent = url; }
}
