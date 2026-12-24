/**
 * 크리스마스 우리 마을 — 화면·저장 (모듈)
 *
 * 흐름:  boot → 학급 코드 → 이름 → 비밀번호(시즌트리와 같은 번호) → 내 마을 [🛠 꾸미기 | 🚶 놀러 가기]
 *        TV 는 주소 뒤에 ?tv=1&c=코드 (로그인 없이 마을 전체가 천천히 돈다)
 *
 * 저장 자리(시즌트리와 같은 Firebase·같은 학급):
 *   classes/{코드}/vil/{번호}/objs/{id}   물건 { t, x, z, r, s, c?, a?, sp? }
 *   classes/{코드}/vart/{번호}/{id}       그림 { img(투명 PNG data:), w, h, at }
 * 이 기기에 기억: st_c(학급 코드)·st_me_{코드}(내 번호) — 시즌트리와 같은 키라서 이미 들어온 기기는 바로 들어온다.
 */
import { createWorld, DEFAULT_OBJS } from './world.js?v=1224n';
import { CATALOG, COLORS, infoOf } from './parts.js';
import { prepareArt } from './art.js?v=1224n';

const MAX_OBJ = 80, MAX_ART = 12;
const qs = (k) => new URLSearchParams(location.search).get(k);
const TV = qs('tv') === '1';
const S = { c: '', meta: null, roster: {}, claim: {}, me: '', world: null, art: {}, xart: {}, artAt: {}, lotJson: {}, peerJson: {}, tab: 'obj', seeded: false, offs: [] };
let FB = null;
const app = () => $('app'), hud = () => $('hud');
const P = () => 'classes/' + S.c + '/';
const nos = () => Object.keys(S.roster).filter((n) => /^\d{2}$/.test(n) && n !== '00').sort();

fbReady.then((fb) => { FB = fb; start(); }, (e) => {
  app().innerHTML = '<section class="gate card"><h2>연결하지 못했어요</h2><p class="muted">인터넷을 확인하고 새로 고쳐 주세요.</p><button class="btn main" onclick="location.reload()">새로 고침</button></section>';
  console.error(e);
});

function start() {
  const c = (qs('c') || store('st_c') || '').replace(/\D/g, '');
  if (/^\d{4}$/.test(c)) openClass(c); else showCode();
}

/* ───────── 1. 들어오기 ───────── */
function showCode(msg) {
  app().innerHTML = '<section class="gate card"><div class="logo">🏘️</div><h1>크리스마스 우리 마을</h1>' +
    '<p class="muted">선생님이 알려 준 <b>학급 코드 4자리</b>를 넣어 주세요.<br>(사계절 나무와 같은 코드예요)</p>' +
    (msg ? '<p class="err">' + esc(msg) + '</p>' : '') +
    '<input id="code" class="keyin" inputmode="numeric" maxlength="4" placeholder="0000" autocomplete="off">' +
    '<button class="btn main wide" id="go">들어가기</button></section>';
  const go = () => { const v = $('code').value.replace(/\D/g, ''); if (v.length === 4) openClass(v); else toast('숫자 4자리를 넣어 주세요.'); };
  $('go').onclick = go; $('code').onkeydown = (e) => { if (e.key === 'Enter') go(); };
}

async function openClass(c) {
  try {
    const meta = await FB.get('classes/' + c + '/meta');
    if (meta && meta.alias && /^\d{4}$/.test(meta.alias) && meta.alias !== c) return openClass(meta.alias);
    if (!meta) { store('st_c', null); return showCode('그런 학급 코드가 없어요. 다시 확인해 주세요.'); }
    S.c = c; S.meta = meta; store('st_c', c);
    S.roster = (await FB.get(P() + 'roster')) || {};
    if (TV) return enter();
    S.claim = (await FB.get(P() + 'claim')) || {};
    const me = store('st_me_' + c);
    if (me && S.roster[me] && S.claim[me] === FB.uid) { S.me = me; return enter(); }
    showNames();
  } catch (e) { console.error(e); showCode('학급을 불러오지 못했어요. 인터넷을 확인해 주세요.'); }
}

function showNames(msg) {
  const list = nos();
  app().innerHTML = '<section class="gate card widecard"><h2>' + esc(S.meta.name || '') + '</h2><p class="muted">내 이름을 눌러 주세요.</p>' +
    (msg ? '<p class="err">' + esc(msg) + '</p>' : '') +
    '<div class="names">' + (list.length ? list.map((no) => '<button class="nm" data-no="' + no + '"><small>' + Number(no) + (S.claim[no] ? '' : ' · 처음') + '</small>' + esc(S.roster[no].n) + '</button>').join('') : '<p class="muted">아직 선생님이 명단을 올리지 않았어요.</p>') + '</div>' +
    '<button class="btn ghost sm" id="other">다른 학급 코드</button></section>';
  app().querySelectorAll('.nm').forEach((b) => { b.onclick = () => askKey(b.dataset.no); });
  $('other').onclick = () => { store('st_c', null); showCode(); };
}

/** 비밀번호: 시즌트리와 같은 순서(try → keys(처음만) → claim). 한 번에 묶으면 규칙이 옛 값으로 비교해 거절한다 */
function askKey(no, force) {
  const n = S.roster[no].n, isNew = force ? force === 'new' : !S.claim[no];
  modal('<h3>' + esc(n) + (isNew ? ', 처음 왔어요! 👋' : ' 맞나요?') + '</h3>' +
    (isNew ? '<p class="muted">나만 아는 <b>비밀번호 4자리</b>를 정해요. 사계절 나무에서도 같은 번호를 써요.</p><input id="key" class="keyin" inputmode="numeric" maxlength="4" placeholder="새 비밀번호" autocomplete="off"><input id="key2" class="keyin" inputmode="numeric" maxlength="4" placeholder="한 번 더" autocomplete="off">'
      : '<p class="muted"><b>사계절 나무에서 쓰던 비밀번호 4자리</b>를 넣어 주세요.</p><input id="key" class="keyin" inputmode="numeric" maxlength="4" placeholder="비밀번호" autocomplete="off">') +
    '<p class="err hidden" id="kerr"></p><div class="row end"><button class="btn ghost" data-close>취소</button><button class="btn main" id="kok">' + (isNew ? '정하고 들어가기' : '확인') + '</button></div>');
  setTimeout(() => $('key') && $('key').focus(), 50);
  const err = (m) => { const e = $('kerr'); e.textContent = m; e.classList.remove('hidden'); };
  const ok = async () => {
    const k = $('key').value.replace(/\D/g, '');
    if (k.length !== 4) return err('숫자 4자리를 넣어 주세요.');
    if (isNew && $('key2').value.replace(/\D/g, '') !== k) return err('두 번 넣은 번호가 달라요.');
    if (isNew && /^(\d)\1{3}$|^(0123|1234|2345|3456|4567|5678|6789|9876|4321)$/.test(k)) return err('너무 쉬운 번호예요. 다른 번호로 정해 주세요.');
    $('kok').disabled = true;
    try {
      await FB.set(P() + 'try/' + FB.uid, k);
      if (isNew) { try { await FB.set(P() + 'keys/' + no, k); } catch (e) { /* 이미 정해져 있음 → 번호가 같으면 아래 claim 이 된다 */ } }
      await FB.set(P() + 'claim/' + no, FB.uid);
      S.me = no; S.claim[no] = FB.uid; store('st_me_' + S.c, no); closeModal(); enter();
    } catch (e) {
      $('kok').disabled = false; $('key').value = ''; if ($('key2')) $('key2').value = '';
      if (isNew) { closeModal(); askKey(no, 'enter'); toast('이 이름은 이미 비밀번호가 있어요. 쓰던 번호를 넣어 주세요.', 5000); }
      else err('비밀번호가 맞지 않아요. 잊어버렸다면 선생님께 말해 주세요.');
    }
  };
  $('kok').onclick = ok;
  ['key', 'key2'].forEach((id) => { if ($(id)) $(id).onkeydown = (e) => { if (e.key === 'Enter') ok(); }; });
}

/* ───────── 2. 마을 열기 ───────── */
/* 그림 찾기: 마을에 올린 그림(vart) 또는 크리스마스트리에서 그린 그림(xitems — id 앞에 'x') */
const getArt = (no, id) => ((S.art[no] && S.art[no][id]) || (id && id[0] === 'x' && S.xart[id.slice(1)]) || null);
/** 내가 쓸 수 있는 그림 모두: 트리에서 그린 것 + 여기 올린 것 */
function myArts() {
  const out = {};
  Object.keys(S.xart).forEach((k) => { if (S.xart[k].no === S.me) out['x' + k] = S.xart[k]; });
  return Object.assign(out, S.art[S.me] || {});
}
/** 🎄 크리스마스트리 앱의 오너먼트·선물 그림을 가져온다(읽기만). 큰 트리에 모두 걸고, 내 것은 [내 그림]에 넣는다 */
async function loadXmas() {
  let x = null; try { x = await FB.get(P() + 'xitems'); } catch (e) { return; }
  const ids = Object.keys(x || {}).filter((k) => x[k] && x[k].img && !x[k].hid && (x[k].t === 'orn' || x[k].t === 'gift'));
  await Promise.all(ids.map((k) => new Promise((res) => {
    const im = new Image();
    im.onload = () => { S.xart[k] = { img: x[k].img, w: im.width, h: im.height, at: Number(x[k].at) || 0, no: x[k].no, x: 1, k: k, t: x[k].t }; res(); };
    im.onerror = res; im.src = x[k].img;
  })));
  if (!S.world) return;
  S.world.setOrnaments(Object.keys(S.xart).sort().map((k) => S.xart[k]));
  S.world.refresh();   // 트리 그림을 쓴 땅·집 트리 오너먼트를 다시 그린다
  if ($('tray')) renderTray();
}
function usedArt(objs) { return Object.values(objs || {}).map((o) => o && o.a).filter(Boolean); }
/** 그 학생 그림이 아직 없으면 한 번 받아 온다(8초 안에 또 묻지 않는다) */
async function ensureArt(no, objs) {
  const need = usedArt(objs); if (!need.length) return;
  if (need.every((id) => getArt(no, id))) return;
  if (Date.now() - (S.artAt[no] || 0) < 8000) return;
  S.artAt[no] = Date.now();
  try { S.art[no] = (await FB.get(P() + 'vart/' + no)) || {}; } catch (e) { console.warn(e); }
}

async function enter() {
  app().innerHTML = ''; app().classList.add('hidden'); hud().classList.remove('hidden');
  document.body.classList.add('in');
  const W = S.world = createWorld($('stage'), {
    getArt, onChange: saveObj, onSelect: renderSel,
    getOrns: (no) => Object.keys(S.xart).sort().map((k) => S.xart[k]).filter((r) => r.no === no && r.t === 'orn'),
    onNear: () => renderWalk(), onWhere: (no) => { const el = $('where'); if (el) el.textContent = no ? '📍 ' + S.roster[no].n + '의 마을' : '📍 마을 길'; }
  });
  window.__world = W;
  const names = {}; nos().forEach((no) => { names[no] = S.roster[no].n; });
  W.setMe(S.me); W.setLayout(nos(), names, S.meta.name);
  if (S.me) { try { S.art[S.me] = (await FB.get(P() + 'vart/' + S.me)) || {}; } catch (e) { S.art[S.me] = {}; } S.artAt[S.me] = Date.now(); }
  S.offs.push(FB.on(P() + 'vil', onVillage, (e) => { needRules(); }));
  loadXmas();
  if (TV) { W.setMode('tv'); renderHud(); return; }
  S.locked = S.meta.vlock === true;
  W.setMode(S.locked ? 'walk' : 'edit'); renderHud();
  startPresence();
  S.offs.push(FB.on(P() + 'meta', onMeta));
  if (!store('vg_tip')) { toast('물건을 눌러 고르고, 끌어서 옮겨요. 빈 곳을 끌면 마을이 돌아가요.', 6000); store('vg_tip', 1); }
}

function onVillage(v) {
  v = v || {};
  nos().forEach((no) => {
    const objs = (v[no] && v[no].objs) || null;
    if (no === S.me) {                       // 내 땅은 처음 한 번만 받는다(그 뒤에는 이 기기가 원본)
      const st = (objs && objs._t && objs._t.z) || 0;
      if (S.seeded) { if (st && st !== S.stamp) teacherFix(objs, st); return; }
      S.seeded = true; S.stamp = st;
      if (!objs) { FB.set(P() + 'vil/' + no + '/objs', DEFAULT_OBJS).catch(needRules); S.world.setLot(no, JSON.parse(JSON.stringify(DEFAULT_OBJS))); }
      else S.world.setLot(no, objs);
      return;
    }
    // 👫 친구 캐릭터 자리(objs/_p)는 물건이 아니다 → 따로 넘기고, 땅을 다시 그릴지 비교할 때는 뺀다(안 그러면 친구가 걸을 때마다 땅을 다시 그림)
    const pp = (objs && objs._p) || null;
    if (JSON.stringify(pp) !== S.peerJson[no]) { S.peerJson[no] = JSON.stringify(pp); S.world.setPeer(no, pp, S.roster[no].n); }
    const j = JSON.stringify(objs, (k, v) => (k === '_p' ? undefined : v));
    if (S.lotJson[no] === j) return; S.lotJson[no] = j;
    ensureArt(no, objs).then(() => S.world.setLot(no, objs));
  });
}
/** 선생님이 내 그림을 지우거나 마을을 되돌렸다 → 서버 것으로 다시 맞춘다 */
async function teacherFix(objs, st) {
  S.stamp = st;
  Object.keys(pend).forEach((id) => { clearTimeout(pend[id]); delete pend[id]; });   // 아직 안 보낸 저장은 버린다(지운 것이 되살아나지 않게)
  try { S.art[S.me] = (await FB.get(P() + 'vart/' + S.me)) || {}; } catch (e) {}
  const W = S.world; if (W.inRoom() && W.mode() === 'edit') W.setMode('edit');
  W.setLot(S.me, objs); if ($('tray')) renderTray(); renderSel(null);
  toast('선생님이 마을을 정리했어요.', 4000);
}
/** 🔒 꾸미기 잠그기(meta/vlock): 꾸미던 학생은 놀러 가기로 넘어간다 */
function onMeta(m) {
  if (!m) return; S.meta = m;
  const lock = m.vlock === true; if (lock === S.locked) return; S.locked = lock;
  if (TV || !S.world) return;
  if (lock && S.world.mode() === 'edit') { closeModal(); S.world.setMode('walk'); }
  renderHud(); toast(lock ? '🔒 지금은 구경하는 시간이에요. 친구 마을에 놀러 가 보세요!' : '🔓 다시 꾸밀 수 있어요!', 4500);
}
function needRules() {
  if ($('rules')) return;
  const d = document.createElement('div'); d.id = 'rules'; d.className = 'rulesband';
  d.innerHTML = '저장이 막혀 있어요. <b>선생님</b>: 보안 규칙을 한 번 붙여 넣어 주세요. <a class="btn sm" href="rules.html" target="_blank" rel="noopener">방법 보기</a>';
  document.body.appendChild(d);
}

/**
 * 👫 내 자리 알리기: 놀러 가기 중일 때만 0.3초마다, 움직였을 때만 vil/{내 번호}/objs/_p 에 쓴다.
 * (물건 자리와 같은 곳에 실어 보내서 보안 규칙을 바꾸지 않아도 된다. 물건처럼 t·x·z 를 갖춘 표시)
 * 꾸미기로 돌아가거나 화면을 닫으면 지운다.
 */
function startPresence() {
  const path = P() + 'vil/' + S.me + '/objs/_p'; let last = '', on = false;
  try { if (FB.onDisc) FB.onDisc(path).remove(); } catch (e) {}
  const off = () => { if (on) { on = false; last = ''; FB.remove(path).catch(() => {}); } };
  setInterval(() => {
    const W = S.world; if (!W || W.mode() !== 'walk' || document.hidden) return off();
    const w = W.state().walk, p = { t: '_p', x: Math.round(w.x * 10) / 10, z: Math.round(w.z * 10) / 10, r: Math.round((w.face * 180 / Math.PI) % 360), s: Math.round(w.alt * 10) / 10 };
    if (W.inRoom()) p.a = W.roomNo();
    const j = JSON.stringify(p); if (j === last) return; last = j; on = true;
    FB.set(path, p).catch(() => {});
  }, 300);
  window.addEventListener('pagehide', off);
}

/* 저장: 끌어 옮길 때마다 쓰지 않고, 물건마다 0.3초 모아서 한 번 */
const pend = {};
function saveObj(id, o) {
  clearTimeout(pend[id]);
  pend[id] = setTimeout(() => {
    const path = P() + 'vil/' + S.me + '/objs/' + id;
    (o ? FB.set(path, JSON.parse(JSON.stringify(o))) : FB.remove(path)).catch((e) => { console.warn(e); toast('저장하지 못했어요. 인터넷을 확인해 주세요.'); needRules(); });
  }, 300);
  if (!o || o.a) renderTrayCount();
}

/* ───────── 3. 화면 단추들 ───────── */
function renderHud() {
  const W = S.world, edit = W.mode() === 'edit';
  if (TV) {   // 📺 TV: 전체 보기(마을이 천천히 돎) ↔ 돌아다니며 보기(손님 캐릭터로 걷기·날기·집 구경)
    const walk = W.mode() === 'walk';
    hud().innerHTML = '<div class="tvtitle glass' + (walk ? ' small' : '') + '">🏘️ ' + esc(S.meta.name || '') + ' 크리스마스 마을</div>' +
      '<button class="btn glassbtn tvbtn" id="tvToggle">' + (walk ? '📺 전체 보기' : '🚶 돌아다니며 보기') + '</button>' +
      (walk ? '<div id="where" class="where glass">📍 마을 길</div><div id="joy" class="joy" aria-label="움직이기"><i></i></div><div id="lift" class="lift hidden"><button id="liftU" aria-label="위로">▲</button><button id="liftD" aria-label="아래로">▼</button></div><div id="walkbtns" class="walkbtns"></div>' : '');
    $('tvToggle').onclick = () => { W.setMode(walk ? 'tv' : 'walk'); renderHud(); if (!walk) toast('왼쪽 동그라미(또는 W A S D)로 걷고, 화면을 끌어서 둘러봐요. 날 때는 Space · Shift.', 6000); };
    if (walk) { joystick(); liftButtons(); renderWalk(); }
    return;
  }
  hud().innerHTML =
    '<header class="top glass"><div class="ttl">🏘️ <b>' + esc(S.roster[S.me].n) + '</b>의 마을</div>' +
    '<div class="seg" role="tablist"><button id="mEdit" class="' + (edit ? 'on' : '') + (S.locked ? ' locked' : '') + '">' + (S.locked ? '🔒' : '🛠') + ' 꾸미기</button><button id="mWalk" class="' + (edit ? '' : 'on') + '">🚶 놀러 가기</button></div>' +
    '<button class="btn sm ghost" id="more" aria-label="더 보기">⋯</button></header>' +
    (edit ? '<div id="selbar" class="selbar glass hidden"></div><div id="tray" class="tray glass"></div>'
      : '<div id="where" class="where glass">📍 마을 길</div><div id="joy" class="joy" aria-label="움직이기"><i></i></div><div id="lift" class="lift hidden"><button id="liftU" aria-label="위로">▲</button><button id="liftD" aria-label="아래로">▼</button></div><div id="walkbtns" class="walkbtns"></div>');
  $('mEdit').onclick = () => { if (S.locked) return toast('🔒 지금은 구경하는 시간이에요.'); W.setMode('edit'); renderHud(); };
  $('mWalk').onclick = () => { W.setMode('walk'); renderHud(); toast('왼쪽 동그라미로 걷고, 화면을 끌어서 둘러봐요.', 4000); };
  $('more').onclick = moreMenu;
  if (edit) { renderTray(); renderSel(null); } else { joystick(); liftButtons(); renderWalk(); }
}

function moreMenu() {
  modal('<h3>더 보기</h3><div class="col">' +
    '<button class="btn ghost" id="mTv">📺 TV 화면 주소 복사</button>' +
    '<button class="btn ghost" id="mOut">👤 다른 이름으로 들어가기</button>' +
    '<button class="btn main" data-close>닫기</button></div>');
  $('mTv').onclick = () => { const u = location.origin + location.pathname + '?tv=1&c=' + S.c; (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(() => toast('TV 주소를 복사했어요.'), () => toast(u, 8000)); closeModal(); };
  $('mOut').onclick = () => { store('st_me_' + S.c, null); location.reload(); };
}

/* ── 꾸미기: 아래 물건 줄 ── */
function renderTray() {
  const W = S.world, el = $('tray'); if (!el) return;
  const room = W.inRoom(), items = room ? CATALOG.in : CATALOG.out, arts = myArts();
  const ids = Object.keys(arts).sort((a, b) => (arts[a].at || 0) - (arts[b].at || 0));
  el.innerHTML =
    '<div class="trayhead"><div class="seg sm"><button id="tObj" class="' + (S.tab === 'obj' ? 'on' : '') + '">' + (room ? '🛋️ 집 안 물건' : '🏡 마당 물건') + '</button><button id="tArt" class="' + (S.tab === 'art' ? 'on' : '') + '">✏️ 내 그림 <span id="artn">' + ids.length + '</span></button></div>' +
    '<span class="cnt" id="cnt"></span>' +
    '<button class="btn sm main" id="space">' + (room ? '🌲 마당으로' : '🏠 집 안 꾸미기') + '</button></div>' +
    '<div class="chips" id="chips">' + (S.tab === 'obj'
      ? items.map((i) => '<button class="chip" data-t="' + i.t + '"><span class="ico">' + i.ico + '</span>' + i.n + '</button>').join('')
      : '<button class="chip add" id="up"><span class="ico">＋</span>그림 올리기</button>' +
        '<button class="chip cutsw' + (cutOn() ? ' on' : '') + '" id="cutsw" aria-pressed="' + cutOn() + '"><span class="ico">' + (cutOn() ? '🧽' : '⬜') + '</span>흰 배경 ' + (cutOn() ? '지우기' : '그대로') + '</button>' +
        ids.map((id) => '<div class="chip art" data-a="' + id + '"><img alt="내 그림" src="' + arts[id].img + '">' + (arts[id].x ? '<span class="from">🎄</span>' : '<button class="x" data-x="' + id + '" aria-label="그림 지우기">✕</button>') + '</div>').join('') +
        (ids.length ? '' : '<p class="tip">키노트에서 그린 그림을 <b>배경 투명 PNG</b>로 내보내 올려 보세요. 마을에 두툼한 입체로 세워져요!</p>')) +
    '</div>';
  $('tObj').onclick = () => { S.tab = 'obj'; renderTray(); };
  $('tArt').onclick = () => { S.tab = 'art'; renderTray(); };
  $('space').onclick = () => { if (W.inRoom()) W.setMode('edit'); else W.enterRoom(S.me); renderTray(); renderSel(null); };
  el.querySelectorAll('.chip[data-t]').forEach((b) => { b.onclick = () => addItem(b.dataset.t); });
  el.querySelectorAll('.chip.art').forEach((b) => { b.onclick = (e) => { if (e.target.closest('.x')) return; if (full()) return; W.add({ t: 'art', a: b.dataset.a }); }; });
  el.querySelectorAll('.x').forEach((b) => { b.onclick = () => delArt(b.dataset.x); });
  if ($('up')) $('up').onclick = () => $('file').click();
  if ($('cutsw')) $('cutsw').onclick = () => { store('vg_cut', cutOn() ? 0 : 1); renderTray(); toast(cutOn() ? '🧽 이제부터 올리는 그림은 흰 배경을 지워요.' : '⬜ 이제부터 올리는 그림은 흰 배경을 그대로 둬요.', 3500); };
  renderTrayCount();
}
/** 흰 배경 자동 지우기 켬/끔 (이 기기에 기억, 기본은 켬). 이미 올린 그림은 바뀌지 않는다 */
function cutOn() { return store('vg_cut') !== 0; }
function renderTrayCount() { const el = $('cnt'); if (el && S.world) el.textContent = '물건 ' + S.world.count() + '/' + MAX_OBJ; }
function full() { if (S.world.count() >= MAX_OBJ) { toast('물건은 ' + MAX_OBJ + '개까지 놓을 수 있어요. 안 쓰는 물건을 지워 주세요.'); return true; } return false; }

function addItem(t) {
  const W = S.world, info = infoOf(t);
  if (info.fixed) return pickFixed(t);
  if (full()) return;
  const o = { t };
  if (t === 'frame') { o.r = 0; o.x = 0; }
  W.add(o); renderTrayCount();
  if (info.skin && !Object.keys(myArts()).length && !store('vg_skin')) { toast('🎨 [그림 입히기]로 내 그림을 ' + info.n + '에 입힐 수 있어요.', 5000); store('vg_skin', 1); }
}

/* ── 고른 물건 단추 ── */
function renderSel(o) {
  const el = $('selbar'); if (!el) return;
  if (!o) { el.classList.add('hidden'); el.innerHTML = ''; return; }
  const info = infoOf(o.t);
  el.classList.remove('hidden');
  el.innerHTML = '<span class="selname">' + info.ico + ' ' + info.n + '</span>' +
    '<button data-a="rot">🔄<small>' + (o.t === 'frame' ? '다른 벽' : '돌리기') + '</small></button>' +
    '<button data-a="big">➕<small>크게</small></button><button data-a="small">➖<small>작게</small></button>' +
    (info.col ? '<button data-a="col">🎨<small>색</small></button>' : '') +
    (info.skin ? '<button data-a="skin" class="hl">🖌️<small>그림 입히기</small></button>' : '') +
    '<button data-a="del" class="del">🗑️<small>지우기</small></button>';
  const W = S.world;
  el.querySelectorAll('button').forEach((b) => {
    b.onclick = () => {
      const a = b.dataset.a;
      if (a === 'rot') W.rotate(); else if (a === 'big') W.scale(1.18); else if (a === 'small') W.scale(1 / 1.18);
      else if (a === 'col') W.color(); else if (a === 'skin') pickArt((id) => W.skin(id), !!o.a);
      else if (a === 'del') { W.remove(); renderTrayCount(); }
    };
  });
}

/** 내 그림 고르기 창 → cb(그림 id | null) */
function pickArt(cb, canClear) {
  const arts = myArts(), ids = Object.keys(arts);
  modal('<h3>🖌️ 어떤 그림을 입힐까요?</h3>' +
    (ids.length ? '<div class="artgrid">' + ids.map((id) => '<button class="artbtn" data-a="' + id + '"><img alt="내 그림" src="' + arts[id].img + '"></button>').join('') + '</div>'
      : '<p class="muted">아직 올린 그림이 없어요. 먼저 [✏️ 내 그림]에서 그림을 올려 주세요.</p>') +
    '<div class="row end">' + (canClear ? '<button class="btn ghost" id="clr">그림 벗기기</button>' : '') + '<button class="btn ghost" data-close>닫기</button></div>');
  document.querySelectorAll('.artbtn').forEach((b) => { b.onclick = () => { closeModal(); cb(b.dataset.a); }; });
  if ($('clr')) $('clr').onclick = () => { closeModal(); cb(null); };
}
/** 벽지·바닥 고르기 */
function pickFixed(t) {
  const W = S.world, wall = t === 'wallp', arts = myArts(), ids = Object.keys(arts);
  modal('<h3>' + (wall ? '🧱 벽지 고르기' : '🟫 바닥 색 고르기') + '</h3><div class="swatches">' +
    COLORS.map((c, i) => '<button class="sw" data-c="' + i + '" style="background:' + c + '" aria-label="색 ' + (i + 1) + '"></button>').join('') + '</div>' +
    (wall && ids.length ? '<p class="muted">내 그림으로 벽지 만들기</p><div class="artgrid">' + ids.map((id) => '<button class="artbtn" data-a="' + id + '"><img alt="내 그림" src="' + arts[id].img + '"></button>').join('') + '</div>' : '') +
    '<div class="row end"><button class="btn ghost" data-close>닫기</button></div>');
  document.querySelectorAll('.sw').forEach((b) => { b.onclick = () => { W.setFixed(t, { c: Number(b.dataset.c) }); closeModal(); }; });
  document.querySelectorAll('.artbtn').forEach((b) => { b.onclick = () => { W.setFixed(t, { a: b.dataset.a }); closeModal(); }; });
}

/* ── 그림 올리기·지우기 ── */
$('file').addEventListener('change', async (e) => {
  const files = Array.from(e.target.files || []); e.target.value = '';
  for (const f of files) {
    const arts = S.art[S.me] = S.art[S.me] || {};
    if (Object.keys(arts).length >= MAX_ART) { toast('그림은 ' + MAX_ART + '장까지 올릴 수 있어요. 안 쓰는 그림을 지워 주세요.', 4000); break; }
    try {
      const a = await prepareArt(f, cutOn()), id = 'a' + newId();
      const rec = { img: a.img, w: a.w, h: a.h, at: FB.now() };
      await FB.set(P() + 'vart/' + S.me + '/' + id, rec);
      arts[id] = rec;
      if (!full()) S.world.add({ t: 'art', a: id });
      toast(a.cut ? '흰 배경을 지우고 마을에 세웠어요! 끌어서 옮겨 보세요.' : '그림을 마을에 세웠어요! 끌어서 옮겨 보세요.', 3500);
    } catch (err) {
      console.warn(err);
      if (err && err.code === 'EMPTY') toast('그림이 비어 있어요. 다른 그림을 골라 주세요.');
      else if (err && err.code === 'BIG') toast('그림이 너무 복잡해요. 사진 말고 직접 그린 그림을 올려 주세요.', 4500);
      else if (err && err.message === 'IMG') toast('그림 파일을 열지 못했어요. PNG 로 내보내 주세요.');
      else { toast('그림을 올리지 못했어요. 인터넷을 확인해 주세요.'); needRules(); }
    }
  }
  S.tab = 'art'; renderTray();
});
async function delArt(id) {
  if (!(await ask('이 그림을 지울까요? 이 그림으로 세운 것도 함께 사라져요.', '지우기', true))) return;
  try { await FB.remove(P() + 'vart/' + S.me + '/' + id); } catch (e) { return toast('지우지 못했어요. 인터넷을 확인해 주세요.'); }
  delete S.art[S.me][id]; S.world.removeArt(id); renderTray();
}

/* ── 놀러 가기(1인칭) ── */
function renderWalk() {
  const W = S.world, el = $('walkbtns'); if (!el) return;
  const near = W.near(), room = W.inRoom();
  el.innerHTML =
    (room ? '<button class="btn main big" id="wOut">🚪 밖으로 나가기</button>'
      : (near ? '<button class="btn main big" id="wIn">🚪 ' + esc(near.name) + '네 집 들어가기</button>' : '')) +
    '<div class="row">' + (room ? '' : '<button class="btn glassbtn' + (W.flying() ? ' on' : '') + '" id="wFly">' + (W.flying() ? '🚶 내려오기' : '🕊️ 하늘 날기') + '</button>') +
    '<button class="btn glassbtn" id="wView">🎥 ' + (W.first() ? '내 모습 보기' : '내 눈으로 보기') + '</button></div>' +
    '<div class="row"><button class="btn glassbtn" id="wFriends">🏘️ ' + (S.me ? '친구 마을 가기' : '마을 골라 가기') + '</button>' + (S.me ? '<button class="btn glassbtn" id="wHome">🏡 내 마을로</button>' : '') + '</div>';
  const lift = $('lift'); if (lift) lift.classList.toggle('hidden', !W.flying() || room);
  if ($('wFly')) $('wFly').onclick = () => { W.setFly(!W.flying()); renderWalk(); if (W.flying()) toast('▲▼ 로 높이를 바꿔요. 큰 트리 꼭대기까지 올라가 보세요!', 4000); };
  $('wView').onclick = () => { W.setFirst(!W.first()); renderWalk(); };
  if ($('wIn')) $('wIn').onclick = () => { W.enterNear(); renderWalk(); const w = $('where'); if (w) w.textContent = '🏠 ' + S.roster[W.roomNo()].n + '네 집 안'; };
  if ($('wOut')) $('wOut').onclick = () => { W.exitRoom(); renderWalk(); };
  if ($('wHome')) $('wHome').onclick = () => { W.teleport(S.me); renderWalk(); };
  $('wFriends').onclick = () => {
    modal('<h3>🏘️ 누구네 마을에 갈까요?</h3><div class="names">' + nos().map((no) => '<button class="nm" data-no="' + no + '"><small>' + Number(no) + '</small>' + esc(S.roster[no].n) + '</button>').join('') + '</div><div class="row end"><button class="btn ghost" data-close>닫기</button></div>');
    document.querySelectorAll('#modal .nm').forEach((b) => { b.onclick = () => { closeModal(); W.teleport(b.dataset.no); renderWalk(); }; });
  };
}
/** ▲▼: 누르고 있는 동안 올라가고 내려간다 */
function liftButtons() {
  [['liftU', 1], ['liftD', -1]].forEach(([id, v]) => {
    const b = $(id), W = S.world;
    b.addEventListener('pointerdown', (e) => { try { b.setPointerCapture(e.pointerId); } catch (x) {} W.setLift(v); e.preventDefault(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((n) => b.addEventListener(n, () => W.setLift(0)));
  });
}
function joystick() {
  const j = $('joy'), k = j.firstElementChild, W = S.world; let pid = null;
  const set = (e) => {
    const r = j.getBoundingClientRect(), R = r.width / 2;
    let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    k.style.transform = 'translate(' + x * R * 0.6 + 'px,' + y * R * 0.6 + 'px)'; W.setMove(x, y);
  };
  const end = () => { pid = null; k.style.transform = ''; W.setMove(0, 0); };
  j.addEventListener('pointerdown', (e) => { pid = e.pointerId; try { j.setPointerCapture(pid); } catch (x) {} set(e); e.preventDefault(); });
  j.addEventListener('pointermove', (e) => { if (e.pointerId === pid) set(e); });
  j.addEventListener('pointerup', end); j.addEventListener('pointercancel', end);
}
