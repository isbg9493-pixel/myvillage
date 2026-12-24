/**
 * 3D 마을 (모듈) — three.js 로 반 전체 마을을 그리고, 꾸미기(물건 옮기기)·걷기(1인칭)·TV(빙 돌기)를 맡는다.
 *
 * 비유: app.js 가 '가게 주인'(로그인·저장·단추), world.js 는 '진열장'(보여 주고, 손으로 옮긴 결과만 주인에게 알려 준다).
 * 이 파일은 Firebase 를 모른다. 바뀐 것은 opt.onChange(id, 물건|null) 로만 알린다.
 *
 * createWorld(host, opt) → api
 *   opt.getArt(no, id)  → { img, w, h } | null      그림 자료(앱이 가지고 있다)
 *   opt.onSelect(물건|null, id)                      고른 물건이 바뀜
 *   opt.onChange(id, 물건|null)                      내 물건이 바뀜/지워짐 → 앱이 저장
 *   opt.onNear({no, name}|null)                      걷다가 집 문 앞에 섬/떠남
 *   opt.onWhere(no|null)                             걷다가 누구네 땅에 들어섬
 *
 * 좌표: 땅 한 칸(LOT) 가운데가 그 학생의 (0,0). 집 안(ROOM)은 따로 떨어진 방 하나를 돌려 쓴다.
 */
import * as THREE from 'three';
import { buildPart, disposePart, COLORS, mat, G, put } from './parts.js';
import { makeChar, poseChar } from './chara.js';

export const LOT = 16;      // 땅 한 칸 한 변
export const PITCH = 21;    // 칸과 칸 사이(길 포함)
export const ROOM = 5;      // 방 절반 크기(방은 10×10)
const TREE_W = 15.7, TREE_H = 13;   // 광장 큰 트리: 높이 약 48, 꼭짓점 각(중심각) 약 50도 → 밑동 반지름 = 높이 40 × tan25° ≈ 18.8 = 1.2 × 15.7

/** 처음 들어온 학생 땅에 놓아 주는 기본 물건 */
export const DEFAULT_OBJS = {
  d1: { t: 'house', x: 0, z: -3.5, r: 0, s: 1 },
  d2: { t: 'tree', x: -5, z: 2, r: 0, s: 1 },
  d3: { t: 'fence', x: -5.5, z: 7, r: 0, s: 1 },
  d4: { t: 'fence', x: 5.5, z: 7, r: 0, s: 1 },
  d5: { t: 'snowman', x: 4.5, z: 2.5, r: 0, s: 1 },
  d6: { t: 'fireplace', sp: 'i', x: 0, z: -4.3, r: 0, s: 1 },
  d7: { t: 'rug', sp: 'i', x: 0, z: 0, r: 0, s: 1 },
  d8: { t: 'sofa', sp: 'i', x: 0, z: 2.4, r: 180, s: 1 }
};

const rad = (d) => (d || 0) * Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createWorld(host, opt) {
  opt = opt || {};
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  host.appendChild(renderer.domElement);
  renderer.domElement.style.touchAction = 'none';
  const scene = new THREE.Scene();
  const SKY = new THREE.Color('#16244a'), INDOOR = new THREE.Color('#2a1c14');
  scene.background = SKY.clone();
  scene.fog = new THREE.Fog(SKY.getHex(), 60, 190);
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 500);
  camera.rotation.order = 'YXZ';
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x8fa3c8, 2.1));
  const moon = new THREE.DirectionalLight(0xfff2d6, 1.6); moon.position.set(30, 60, 40); scene.add(moon);

  const village = new THREE.Group(); scene.add(village);
  const roomG = new THREE.Group(); roomG.visible = false; scene.add(roomG);
  const roomLight = new THREE.PointLight(0xffd9a0, 60, 30); roomLight.position.set(0, 3.4, 0.5); roomG.add(roomLight);

  const S = {
    lots: {}, order: [], me: '', mode: 'tv', inRoom: false, roomNo: '',
    sel: null, room: { meshes: {}, shell: null },
    orbit: { yaw: 0, pitch: 0.95, dist: 26, tx: 0, ty: 0, tz: 0 },
    walk: { x: 0, y: 1.6, z: 0, yaw: 0, pitch: 0, alt: 0, talt: 0, gy: 0, fly: false, fp: false, face: Math.PI }, lift: 0, chara: null,
    orns: [], plaza: null, R0: 60, peers: {}, freeze: false, noFly: false, spec: null, propT: '', propM: null, hideTags: {}, move: { x: 0, y: 0 }, keys: {}, near: null, where: null, center: { x: 0, z: 0 }, extent: 40
  };

  /* ───────── 그림 무늬 ───────── */
  const texCache = {};   // 'no/id/종류' → 무늬
  function loadInto(rec, done) { const im = new Image(); im.onload = () => done(im); im.src = rec.img; }
  /** 투명 그림 그대로(두께 주기용) */
  function cutTex(no, id) {
    const rec = opt.getArt ? opt.getArt(no, id) : null; if (!rec) return null;
    const k = no + '/' + id + '/cut';
    if (!texCache[k]) {
      const tex = new THREE.Texture(); tex.colorSpace = THREE.SRGBColorSpace;
      loadInto(rec, (im) => { tex.image = im; tex.needsUpdate = true; });
      texCache[k] = tex;
    }
    return { tex: texCache[k], w: rec.w || 1, h: rec.h || 1 };
  }
  /** 흰 바탕에 그림을 깔아 만든 무늬(입히기용). tiles = 옆으로 몇 번 되풀이(벽지) */
  function skinTex(no, id, tiles) {
    const rec = opt.getArt ? opt.getArt(no, id) : null; if (!rec) return null;
    tiles = tiles || 1;
    const k = no + '/' + id + '/skin' + tiles;
    if (!texCache[k]) {
      const c = document.createElement('canvas'); c.width = 256 * tiles; c.height = 256;
      const x = c.getContext('2d'); x.fillStyle = '#fffaf0'; x.fillRect(0, 0, c.width, c.height);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      loadInto(rec, (im) => {
        const s = Math.min(232 / im.width, 232 / im.height), w = im.width * s, h = im.height * s;
        for (let i = 0; i < tiles; i++) x.drawImage(im, i * 256 + (256 - w) / 2, (256 - h) / 2, w, h);
        tex.needsUpdate = true;
      });
      texCache[k] = tex;
    }
    return texCache[k];
  }
  function dropArtTex(no, id) {
    Object.keys(texCache).forEach((k) => { if (k.indexOf(no + '/' + id + '/') === 0) { texCache[k].dispose(); delete texCache[k]; } });
  }
  const ctxOf = (no) => ({ skin: (id) => skinTex(no, id), cut: (id) => cutTex(no, id) });

  /* ───────── 글자 간판 ───────── */
  function label(text, big) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = 'rgba(255,255,255,.94)';
    x.beginPath(); if (x.roundRect) x.roundRect(8, 16, 496, 96, 28); else x.rect(8, 16, 496, 96); x.fill();
    x.fillStyle = '#1d2a3a'; x.font = '700 54px "Pretendard",system-ui,-apple-system,sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    let t = String(text); while (x.measureText(t).width > 470 && t.length > 2) t = t.slice(0, -2) + '…';
    x.fillText(t, 256, 66);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false }));
    const k = big ? 2.4 : 1; sp.scale.set(5 * k, 1.25 * k, 1);
    return sp;
  }

  /* ───────── 땅 높이·좌표 바꾸기 ───────── */
  const seeded = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  /** 마을 좌표 → 그 땅 기준 좌표(땅이 돌아가 있으므로 되돌려 계산) / 반대 */
  const toLocal = (L, x, z) => { const dx = x - L.cx, dz = z - L.cz; return { x: dx * L.cos - dz * L.sin, z: dx * L.sin + dz * L.cos }; };
  const toWorld = (L, x, z) => ({ x: L.cx + x * L.cos + z * L.sin, z: L.cz - x * L.sin + z * L.cos });
  /**
   * 땅 높이. 각 학생 땅 안은 그 땅 높이로 평평하고, 땅과 땅 사이는 가까운 땅 쪽으로 부드럽게 이어진다(거리의 세제곱에 반비례).
   * 광장(가운데)은 0. 마을 바깥(R0 밖)은 산으로 솟는다.
   */
  function hAt(x, z) {
    const D = Math.hypot(x, z);
    let sw = 0, sh = 0, flat = null;
    const dp = Math.max(0, D - 22); if (dp < 0.01) return 0; sw += 1 / (dp * dp * dp);
    for (let i = 0; i < S.order.length; i++) {
      const L = S.lots[S.order[i]]; if (!L) continue;
      const p = toLocal(L, x, z), d = Math.hypot(Math.max(0, Math.abs(p.x) - LOT / 2), Math.max(0, Math.abs(p.z) - LOT / 2));
      if (d < 0.01) { flat = L.y; break; }
      const w = 1 / (d * d * d); sw += w; sh += w * L.y;
    }
    let h = flat != null ? flat : sh / sw;
    if (D > S.R0) { const a = Math.atan2(x, z), u = (D - S.R0) / 28; h += Math.min(52, u * u * 26) * (0.78 + 0.22 * Math.sin(a * 5 + 1.3) + 0.1 * Math.sin(a * 11)); }
    return h;
  }

  /* ───────── 마을 배치(자동) ───────── */
  let base = null;
  function setLayout(nos, names, title) {
    if (base) { village.remove(base); base.traverse((n) => { if (n.isMesh || n.isSprite) { if (!n.geometry.userData.shared) n.geometry.dispose(); if (!n.material.userData.shared) { if (n.material.map) n.material.map.dispose(); n.material.dispose(); } } }); }
    Object.values(S.lots).forEach((L) => village.remove(L.g));
    base = new THREE.Group(); village.add(base);
    // ── 자리 정하기: 큰 트리를 둘러싼 고리. 바깥 고리일수록 높다(분지). 번호마다 늘 같은 자리(씨앗 = 번호)
    const N = nos.length, spots = [];
    let k = 0, ringNo = 0, outer = 38;
    while (k < N) {
      const r = 38 + ringNo * 24;   // 첫 고리는 큰 트리(반지름 약 19) 바깥
      const cap = Math.max(5, Math.floor(2 * Math.PI * r / 23)), cnt = Math.min(cap, N - k);
      for (let j = 0; j < cnt; j++, k++) {
        const R = seeded(Number(nos[k]) * 131 + 7);
        const a = (j + 0.5 * (ringNo % 2)) / cnt * Math.PI * 2 + (R() - 0.5) * 0.9 / cnt, rr = r + (R() - 0.5) * 6;
        const x = Math.sin(a) * rr, z = Math.cos(a) * rr;
        spots.push({ x, z, y: 0.7 + ringNo * 2.2 + R() * 1.8, rot: Math.atan2(-x, -z) + (R() - 0.5) * 0.5 });   // 집 앞이 큰 트리 쪽을 보게, 조금씩 틀어서
      }
      outer = r; ringNo++;
    }
    S.extent = outer + LOT; S.R0 = S.extent + 3; S.center = { x: 0, z: 0 }; S.plaza = { x: 0, z: 0 };
    const old = S.lots; S.lots = {}; S.order = nos.slice();
    nos.forEach((no, i) => {
      const P = spots[i], L = old[no] || { objs: null, isDefault: true, meshes: {} };
      L.cx = P.x; L.cz = P.z; L.y = P.y; L.rot = P.rot; L.cos = Math.cos(P.rot); L.sin = Math.sin(P.rot); L.name = names[no] || no;
      if (!L.g) L.g = new THREE.Group();
      L.g.position.set(L.cx, L.y + 0.04, L.cz); L.g.rotation.y = L.rot; village.add(L.g);
      if (L.deco) { L.g.remove(L.deco); L.deco.traverse((n2) => { if (n2.isSprite) { n2.material.map.dispose(); n2.material.dispose(); } }); }
      L.deco = new THREE.Group(); L.g.add(L.deco);                      // 땅 판·이름 간판(땅과 함께 돌아간다)
      put(L.deco, G.box, mat(no === S.me ? '#fff6dc' : '#f4f9ff'), 0, -0.36, 0, LOT, 0.7, LOT);
      const lb = label(L.name); lb.position.set(-LOT / 2 + 3, 2.6, LOT / 2 + 0.8); L.deco.add(lb);
      put(L.deco, G.cyl, mat('#7a5230'), -LOT / 2 + 3, 1.0, LOT / 2 + 0.8, 0.14, 2.0, 0.14);
      S.lots[no] = L;
      if (!L.objs) { L.objs = DEFAULT_OBJS; L.isDefault = true; }
      rebuildLot(no);
    });
    // ── 땅: 높낮이가 있는 눈밭 + 둘레 산(분지)
    const size = (S.R0 + 95) * 2, SEG = 120, geo = new THREE.PlaneGeometry(size, size, SEG, SEG); geo.rotateX(-Math.PI / 2);
    const pa = geo.attributes.position;
    for (let i = 0; i < pa.count; i++) pa.setY(i, hAt(pa.getX(i), pa.getZ(i)) - 0.05);
    geo.computeVertexNormals();
    base.add(new THREE.Mesh(geo, mat('#e3ecf8')));
    // ── 둘레 산의 겨울나무(한 번에 그리는 묶음 도형)
    const NP = 90, pines = new THREE.InstancedMesh(G.cone, mat('#2c6e49'), NP), caps = new THREE.InstancedMesh(G.cone, mat('#f4f9ff'), NP), m4 = new THREE.Matrix4(), R2 = seeded(4242);
    for (let i = 0; i < NP; i++) {
      const a = R2() * Math.PI * 2, d = S.R0 + 6 + R2() * 55, x = Math.sin(a) * d, z = Math.cos(a) * d, y = hAt(x, z), sc = 2.2 + R2() * 3;
      m4.makeScale(sc * 1.1, sc * 2, sc * 1.1).setPosition(x, y + sc, z); pines.setMatrixAt(i, m4);
      m4.makeScale(sc * 0.72, sc * 1.1, sc * 0.72).setPosition(x, y + sc * 1.75, z); caps.setMatrixAt(i, m4);
    }
    pines.frustumCulled = caps.frustumCulled = false; base.add(pines, caps);
    // ── 광장: 큰 트리 + 학급 이름
    {
      const cx = 0, cz = 0;
      const t = buildPart({ t: 'tree' }, ctxOf('')); t.position.set(cx, 0, cz); t.scale.set(TREE_W, TREE_H, TREE_W); base.add(t);   // 🗼 마을 어디서나 보이는 큰 트리
      [[-4, 3, 0], [4, 3.5, 1], [0, 5, 3], [-3, -4, 4], [3.5, -3.5, 2]].forEach((p) => { const gf = buildPart({ t: 'gift', c: p[2] }, ctxOf('')); gf.position.set(cx + p[0] * 4, 0, cz + p[1] * 4); gf.scale.setScalar(2); base.add(gf); });
      const lb = label(title || '크리스마스 마을', true); lb.position.set(cx, TREE_H * 3.75 + 5, cz); base.add(lb);
    }
    if (S.mode === 'tv') tvCam();
    hangOrns();
  }

  /* ───────── 큰 트리에 거는 오너먼트(크리스마스트리 앱에서 그린 그림) ───────── */
  let ornG = null;
  function hangOrns() {
    if (ornG) { village.remove(ornG); ornG.traverse((n) => { if (n.isSprite) { n.material.map.dispose(); n.material.dispose(); } }); ornG = null; }
    if (!S.plaza || !S.orns.length) return;
    ornG = new THREE.Group(); village.add(ornG);
    S.orns.forEach((rec, i) => {
      // 트리 겉면을 따라 나선으로: 아래는 넓게, 위로 갈수록 좁게
      const yl = 0.75 + 2.35 * ((i + 0.5) / S.orns.length), a = i * 2.39996, r = (1.3 * (1 - (yl - 0.5) / 3.3)) * TREE_W + 0.6;
      const tex = new THREE.Texture(); tex.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
      const H = 4.4; sp.scale.set(H * (rec.w || 1) / (rec.h || 1), H, 1);
      sp.position.set(S.plaza.x + Math.cos(a) * r, yl * TREE_H, S.plaza.z + Math.sin(a) * r);
      loadInto(rec, (im) => { tex.image = im; tex.needsUpdate = true; sp.scale.set(H * im.width / im.height, H, 1); });
      ornG.add(sp);
    });
  }

  /* ───────── 부딪힘(물건을 뚫고 지나가지 못하게) ─────────
     물건마다 바닥에 동그라미 몇 개를 깐다고 생각한다: [옆, 앞뒤, 반지름] (물건 기준, 크기 1일 때). 긴 물건(울타리·소파)은 동그라미를 나란히.
     집·이글루는 따로(isHome — 들어가기 판정과 함께). 러그·액자·벽지처럼 밟거나 벽에 붙는 것은 없음. */
  const COL = {
    tree: [[0, 0, 1.0]], pine: [[0, 0, 0.9]], fence: [[-1.2, 0, 0.4], [0, 0, 0.4], [1.2, 0, 0.4]], snowman: [[0, 0, 0.65]], lamp: [[0, 0, 0.3]],
    gift: [[0, 0, 0.6]], board: [[-0.7, 0, 0.5], [0.7, 0, 0.5]], bench: [[-0.55, 0, 0.5], [0.55, 0, 0.5]], mailbox: [[0, 0, 0.4]], fire: [[0, 0, 0.55]], letter: [[0, 0, 0.4]],
    fireplace: [[-0.7, 0, 0.7], [0.7, 0, 0.7]], sofa: [[-0.6, 0, 0.6], [0.6, 0, 0.6]], bed: [[0, -0.6, 0.8], [0, 0.6, 0.8]], table: [[0, 0, 0.85]], shelf: [[-0.45, 0, 0.45], [0.45, 0, 0.45]], slamp: [[0, 0, 0.3]]
  };
  const BODY = 0.35;   // 캐릭터 몸 반지름
  function addCols(out, o, t, artNo) {
    let list = COL[t];
    if (t === 'art') {                                  // 세운 그림: 너비만큼 동그라미를 나란히
      const rec = o.a && opt.getArt ? opt.getArt(artNo, o.a) : null, wd = 2.2 * (rec ? (rec.w || 1) / (rec.h || 1) : 0.6), n = Math.max(1, Math.round(wd / 0.7));
      list = []; for (let i = 0; i < n; i++) list.push([n === 1 ? 0 : -wd / 2 + 0.35 + (wd - 0.7) * i / (n - 1), 0, 0.4]);
    }
    if (!list) return;
    const s = o.s || 1, c = Math.cos(rad(o.r)), sn = Math.sin(rad(o.r));
    list.forEach((k) => out.push({ x: o.x + (k[0] * c + k[1] * sn) * s, z: o.z + (-k[0] * sn + k[1] * c) * s, r: k[2] * s }));
  }
  /** 그 땅의 부딪힘 동그라미 { out: 마당, in: 집 안 } — 한 번 만들어 두고, 땅이 바뀌면(L.cols = null) 다시 */
  function colsOf(no) {
    const L = S.lots[no]; if (!L) return { out: [], in: [] };
    if (L.cols) return L.cols;
    const C = { out: [], in: [] };
    Object.values(L.objs || {}).forEach((o) => { if (o && !isFixed(o) && !isHome(o)) addCols(o.sp === 'i' ? C.in : C.out, o, o.t, no); });
    (L.gifts || []).forEach((g) => addCols(g.o.sp === 'i' ? C.in : C.out, g.o, g.o.k === 'art' && g.o.a ? 'art' : g.o.k === 'letter' ? 'letter' : 'gift', g.from));
    return (L.cols = C);
  }
  /** 동그라미들에서 밀어내기. p = {x, z} 를 직접 고치고, 밀렸으면 true */
  function pushOut(p, cols) {
    let hit = false;
    for (let i = 0; i < cols.length; i++) { const c = cols[i], dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), R = c.r + BODY; if (d < R) { const k = R / (d || 0.001); p.x = c.x + (dx || 0.001) * k; p.z = c.z + dz * k; hit = true; } }
    return hit;
  }

  /* ───────── 물건 만들기·놓기 ───────── */
  function applyT(g, o) {
    if (o.t === 'frame') {            // 액자는 벽에 붙는다: r 0 = 뒷벽, 90 = 왼쪽 벽, 270 = 오른쪽 벽
      const e = ROOM - 0.1;
      if (o.r === 90) { g.position.set(-e, 1.9, o.z); g.rotation.y = Math.PI / 2; }
      else if (o.r === 270) { g.position.set(e, 1.9, o.z); g.rotation.y = -Math.PI / 2; }
      else { g.position.set(o.x, 1.9, -e); g.rotation.y = 0; }
    } else { g.position.set(o.x, 0, o.z); g.rotation.y = rad(o.r); }
    g.scale.setScalar(o.s || 1);
  }
  const isFixed = (o) => o.t === 'wallp' || o.t === 'floorp' || o.t === '_t' || o.t === '_p' || o.t === '_g' || o.t === '_x';   // 벽지·바닥·선생님 도장은 놓는 물건이 아니다
  function makeMesh(no, id, o) {
    const g = buildPart(o, ctxOf(no)); g.userData.oid = id; applyT(g, o);
    if (o.t === 'tree') hangOnTree(g, no);
    return g;
  }
  /** 🎄 그 학생이 크리스마스트리 앱에서 그린 오너먼트를 자기 트리에 건다(트리마다 10개까지, 나선으로) */
  const ornMats = {};
  function hangOnTree(g, no) {
    const list = opt.getOrns ? opt.getOrns(no) : []; if (!list || !list.length) return;
    const n = Math.min(10, list.length);
    for (let i = 0; i < n; i++) {
      const rec = list[i], k = rec.k || rec.img.length + '_' + i;
      if (!ornMats[k]) {
        const tex = new THREE.Texture(); tex.colorSpace = THREE.SRGBColorSpace;
        ornMats[k] = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
        ornMats[k].userData.shared = true;
        loadInto(rec, (im) => { tex.image = im; tex.needsUpdate = true; });
      }
      const sp = new THREE.Sprite(ornMats[k]);
      const yl = 0.95 + 2.0 * ((i + 0.5) / n), a = i * 2.39996 + 0.6, r = 1.3 * (1 - (yl - 0.5) / 3.3) + 0.12, H = 0.62;
      sp.scale.set(H * (rec.w || 1) / (rec.h || 1), H, 1); sp.position.set(Math.sin(a) * r, yl, Math.cos(a) * r);
      sp.raycast = () => {};                           // 오너먼트는 누르기 판정에서 뺀다(트리를 눌러야 골라진다)
      g.add(sp);
    }
  }
  function rebuildLot(no) {
    const L = S.lots[no]; if (!L) return;
    L.cols = null;
    Object.values(L.meshes).forEach((m) => { L.g.remove(m); disposePart(m); });
    L.meshes = {};
    Object.keys(L.objs || {}).forEach((id) => {
      const o = L.objs[id]; if (!o || o.sp === 'i' || isFixed(o)) return;
      const m = makeMesh(no, id, o); L.meshes[id] = m; L.g.add(m);
    });
    buildGifts(no);
    if (S.inRoom && S.roomNo === no) rebuildRoom();
  }
  /* ───────── 🎁 친구가 놓고 간 선물·편지 ─────────
     선물 = { id, from(준 사람 번호), name, o: { k:'gift'|'art'|'letter', x, z, r, c?, a?(준 사람의 그림), sp?('i' 집 안), m?(한마디) } }
     그 땅 주인의 물건이 아니라서 고르거나 옮길 수 없다(따로 관리). 그림은 준 사람 것(ctxOf(from))으로 그린다. */
  function giftMesh(g) {
    const o = g.o, part = o.k === 'art' && o.a ? { t: 'art', a: o.a } : o.k === 'letter' ? { t: 'letter' } : { t: 'gift', c: o.c, a: o.a };
    const m = buildPart(part, ctxOf(g.from)); m.position.set(o.x, 0, o.z); m.rotation.y = rad(o.r);
    const tag = label((o.k === 'letter' ? '💌 ' : '🎁 ') + g.name); tag.scale.set(2.3, 0.58, 1); tag.position.y = part.t === 'art' ? 2.65 : 1.65; m.add(tag);
    m.traverse((n) => { n.raycast = () => {}; });   // 누르기 판정에서 뺀다
    return m;
  }
  function dropGift(m) { m.traverse((n) => { if (n.isSprite && n.material.map && !n.material.userData.shared) { n.material.map.dispose(); n.material.dispose(); } }); disposePart(m); }
  function buildGifts(no) {
    const L = S.lots[no]; if (!L) return;
    L.cols = null;
    (L.gm || []).forEach((m) => { L.g.remove(m); dropGift(m); }); L.gm = [];
    (L.gifts || []).forEach((g) => { if (g.o.sp === 'i') return; const m = giftMesh(g); L.gm.push(m); L.g.add(m); });
  }
  function setLot(no, objs) {
    const L = S.lots[no]; if (!L) return;
    L.isDefault = !objs; L.objs = objs || DEFAULT_OBJS;
    if (S.sel && no === S.me && !L.objs[S.sel]) select(null);
    rebuildLot(no);
  }
  function rebuildRoom() {
    const no = S.roomNo, L = S.lots[no]; if (!L) return;
    Object.values(S.room.meshes).forEach((m) => { roomG.remove(m); disposePart(m); });
    S.room.meshes = {};
    if (S.room.shell) { roomG.remove(S.room.shell); disposePart(S.room.shell); }
    const sh = new THREE.Group(), wp = L.objs.wallp || {}, fp = L.objs.floorp || {};
    const wallTex = wp.a ? skinTex(no, wp.a, 3) : null;
    const wm = wallTex ? new THREE.MeshLambertMaterial({ map: wallTex }) : mat(wp.c == null ? '#f3e3c3' : COLORS[wp.c % COLORS.length]);
    put(sh, G.box, mat(fp.c == null ? '#b98a5a' : COLORS[fp.c % COLORS.length]), 0, -0.05, 0, ROOM * 2, 0.1, ROOM * 2);
    put(sh, G.box, wm, 0, 2, -ROOM - 0.05, ROOM * 2, 4, 0.1);
    put(sh, G.box, wm, -ROOM - 0.05, 2, 0, ROOM * 2, 4, 0.1, Math.PI / 2);
    put(sh, G.box, wm, ROOM + 0.05, 2, 0, ROOM * 2, 4, 0.1, Math.PI / 2);
    S.room.shell = sh; roomG.add(sh);
    Object.keys(L.objs).forEach((id) => {
      const o = L.objs[id]; if (!o || o.sp !== 'i' || isFixed(o)) return;
      const m = makeMesh(no, id, o); S.room.meshes[id] = m; roomG.add(m);
    });
    (S.room.gm || []).forEach((m) => { roomG.remove(m); dropGift(m); }); S.room.gm = [];
    (L.gifts || []).forEach((g) => { if (g.o.sp !== 'i') return; const m = giftMesh(g); S.room.gm.push(m); roomG.add(m); });
  }
  const meshOf = (id) => (S.inRoom ? S.room.meshes[id] : (S.lots[S.me] ? S.lots[S.me].meshes[id] : null));
  function remesh(id) {
    const L = S.lots[S.me], o = L.objs[id], old = meshOf(id), parent = S.inRoom ? roomG : L.g, bag = S.inRoom ? S.room.meshes : L.meshes;
    if (old) { parent.remove(old); disposePart(old); delete bag[id]; }
    if (o && !isFixed(o)) { const m = makeMesh(S.me, id, o); bag[id] = m; parent.add(m); }
  }

  /* ───────── 고르기 표시(노란 고리) ───────── */
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.18, 40), new THREE.MeshBasicMaterial({ color: 0xffc83d, side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthTest: false }));
  ring.rotation.x = -Math.PI / 2; ring.visible = false; ring.renderOrder = 5; scene.add(ring);
  function placeRing() {
    const m = S.sel ? meshOf(S.sel) : null;
    if (!m || S.mode !== 'edit') { ring.visible = false; return; }
    const o = S.lots[S.me].objs[S.sel], p = new THREE.Vector3(); m.getWorldPosition(p);
    const big = { house: 3.2, igloo: 2.4, tree: 1.6, pine: 1.4, fence: 1.8, rug: 2.0, fireplace: 1.7, sofa: 1.6, bed: 1.6, board: 1.5, frame: 1.4, art: 1.3 }[o.t] || 1;
    ring.position.set(p.x, p.y + 0.1, p.z);
    ring.rotation.x = o.t === 'frame' ? 0 : -Math.PI / 2; ring.rotation.y = o.t === 'frame' ? m.rotation.y : 0;
    if (o.t === 'frame') ring.position.y = 1.9;
    ring.scale.setScalar(big * (o.s || 1)); ring.visible = true;
  }
  function select(id) {
    S.sel = id || null; placeRing();
    if (opt.onSelect) opt.onSelect(S.sel ? S.lots[S.me].objs[S.sel] : null, S.sel);
  }

  /* ───────── 내 땅 꾸미기 동작 ───────── */
  function mine() {     // 기본 물건을 보고 있었다면 내 것으로 복사해 둔다(처음 고칠 때)
    const L = S.lots[S.me];
    if (L.objs === DEFAULT_OBJS) L.objs = JSON.parse(JSON.stringify(DEFAULT_OBJS));
    return L;
  }
  function changed(id) { const o = S.lots[S.me].objs[id]; if (opt.onChange) opt.onChange(id, o || null); placeRing(); }
  const lim = () => (S.inRoom ? ROOM - 0.6 : LOT / 2 - 0.6);
  const api = {
    setLayout, setLot, canvas: renderer.domElement,
    /** 큰 트리에 걸 그림들 [{img, w, h}] */
    setOrnaments(list) { S.orns = list || []; hangOrns(); },
    setMe(no) { S.me = no; },
    count(sp) { const L = S.lots[S.me]; return L ? Object.values(L.objs).filter((o) => o && !isFixed(o) && (sp == null || (o.sp === 'i') === (sp === 'i'))).length : 0; },
    add(o) {
      const L = mine(), id = 'o' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      o = Object.assign({ x: 0, z: S.inRoom ? 1 : 3, r: 0, s: 1 }, o);
      // 같은 자리에 겹쳐 놓이지 않게 조금씩 비켜 놓는다
      const k = api.count() % 6; o.x += (k - 2.5) * 0.9; o.x = clamp(o.x, -lim(), lim());
      if (S.inRoom) o.sp = 'i';
      L.objs[id] = o; remesh(id); select(id); changed(id);
      return id;
    },
    setFixed(t, patch) {            // 벽지·바닥
      const L = mine(); const o = Object.assign({ t, x: 0, z: 0, sp: 'i' }, patch || {});
      L.objs[t] = o; if (S.inRoom) rebuildRoom(); if (opt.onChange) opt.onChange(t, o);
    },
    rotate() {
      if (!S.sel) return; const o = mine().objs[S.sel];
      if (o.t === 'frame') { o.r = o.r === 90 ? 270 : (o.r === 270 ? 0 : 90); o.x = 0; o.z = 0; }
      else o.r = ((o.r || 0) + 45) % 360;
      applyT(meshOf(S.sel), o); changed(S.sel);
    },
    scale(f) {
      if (!S.sel) return; const o = mine().objs[S.sel];
      o.s = Math.round(clamp((o.s || 1) * f, 0.4, 3) * 100) / 100;
      applyT(meshOf(S.sel), o); changed(S.sel);
    },
    color() {
      if (!S.sel) return; const o = mine().objs[S.sel];
      o.c = ((o.c == null ? -1 : o.c) + 1) % COLORS.length; remesh(S.sel); changed(S.sel);
    },
    skin(artId) {
      if (!S.sel) return; const o = mine().objs[S.sel];
      if (artId) o.a = artId; else delete o.a;
      remesh(S.sel); changed(S.sel);
    },
    remove() {
      if (!S.sel) return; const id = S.sel, L = mine();
      delete L.objs[id]; remesh(id); select(null); if (opt.onChange) opt.onChange(id, null);
    },
    /** 그림을 지울 때: 그 그림으로 만든 물건은 없애고, 입힌 곳은 벗긴다 */
    removeArt(artId) {
      const L = mine(); select(null);
      Object.keys(L.objs).forEach((id) => {
        const o = L.objs[id]; if (!o || o.a !== artId) return;
        if (o.t === 'art') { delete L.objs[id]; if (opt.onChange) opt.onChange(id, null); }
        else { delete o.a; if (opt.onChange) opt.onChange(id, o); }
      });
      dropArtTex(S.me, artId); rebuildLot(S.me);
    },
    /** 그림 자료가 늦게 왔을 때 모든 땅을 다시 그린다(고른 물건은 그대로) */
    refresh() { const id = S.sel; Object.keys(S.lots).forEach(rebuildLot); if (id && meshOf(id)) select(id); },
    select,
    selected() { return S.sel; },
    /** 방식 바꾸기: 'edit' 꾸미기 · 'walk' 걷기 · 'tv' 전체 보기 */
    setMode(m) {
      S.mode = m; select(null); if (S.lots[S.me]) S.lots[S.me].cols = null;   // 꾸미면서 옮긴 물건 자리를 부딪힘에 반영
      if (S.chara) S.chara.root.visible = false; if (S.propM) S.propM.visible = false;
      if (m === 'edit') { leaveRoom(true); focusLot(); }
      if (m === 'walk') { if (!S.inRoom) api.teleport(S.me || S.order[0]); else Object.assign(S.walk, { x: 0, z: 3.6, yaw: 0, pitch: 0 }); }
      if (m === 'tv') { leaveRoom(true); tvCam(); }
      if (m !== 'tv') setFog(60, 190);
    },
    mode() { return S.mode; },
    inRoom() { return S.inRoom; }, roomNo() { return S.roomNo; },
    enterRoom(no) {
      no = no || S.me; if (!S.lots[no]) return;
      S.inRoom = true; S.roomNo = no; select(null);
      village.visible = false; roomG.visible = true; snow.visible = false;
      scene.background.copy(INDOOR); scene.fog.color.copy(INDOOR); scene.fog.near = 40; scene.fog.far = 90;
      rebuildRoom();
      if (S.mode === 'edit') { Object.assign(S.orbit, { tx: 0, ty: 1.2, tz: 0, yaw: 0, pitch: 0.62, dist: 15 }); }
      else Object.assign(S.walk, { x: 0, z: 3.6, yaw: 0, pitch: 0, alt: 0, talt: 0, fly: false, face: Math.PI });
    },
    exitRoom() { if (!S.freeze) leaveRoom(false); },
    teleport(no) {
      const L = S.lots[no]; if (!L || (S.freeze && S.mode === 'walk' && S.chara)) return;   // 못 움직이는 때에는 순간 이동도 안 된다
      if (S.inRoom) leaveRoom(true);
      const q = toWorld(L, 0, LOT / 2 + 3.5); Object.assign(S.walk, { x: q.x, z: q.z, yaw: L.rot, pitch: -0.05, face: L.rot + Math.PI });
    },
    setMove(x, y) { S.move.x = x; S.move.y = y; },
    /** 🎁 그 땅에 놓인 선물 목록을 바꾼다 */
    setGifts(no, list) { const L = S.lots[no]; if (!L) return; L.gifts = list || []; buildGifts(no); if (S.inRoom && S.roomNo === no) rebuildRoom(); },
    /** 지금 서 있는 곳: { no(누구네), x, z(그 땅·방 기준, 내 캐릭터 한 걸음 앞), r(나를 보는 방향 도), room } — 걷는 중이 아니거나 길 위면 null */
    here() {
      if (S.mode !== 'walk') return null;
      const W = S.walk, fx = Math.sin(W.face) * 1.3, fz = Math.cos(W.face) * 1.3;
      if (S.inRoom) return { no: S.roomNo, room: true, x: clamp(W.x + fx, -ROOM + 0.7, ROOM - 0.7), z: clamp(W.z + fz, -ROOM + 0.7, ROOM - 0.7), r: Math.round((W.face * 180 / Math.PI + 180) % 360) };
      const L = S.where ? S.lots[S.where] : null; if (!L || W.alt > 1) return null;
      const p = toLocal(L, W.x + fx, W.z + fz), m = LOT / 2 - 0.7;
      return { no: S.where, room: false, x: clamp(p.x, -m, m), z: clamp(p.z, -m, m), r: Math.round(((W.face - L.rot) * 180 / Math.PI + 180 + 720) % 360) };
    },
    /** 👫 친구 캐릭터: 친구가 보낸 자리 p = { x, z, r(보는 쪽 도), s(높이), a(들어가 있는 집 번호) } | null(떠남) */
    setPeer(no, p, name) {
      let P = S.peers[no];
      if (!p) { if (P) { if (P.c) scene.remove(P.c.root); if (P.pm) { scene.remove(P.pm); disposePart(P.pm); } scene.remove(P.tag); P.tag.material.map.dispose(); P.tag.material.dispose(); delete S.peers[no]; } return; }
      if (!P) {
        P = S.peers[no] = { no, c: null, x: p.x, z: p.z, alt: p.s || 0, face: rad(p.r), tag: label(name || no) };
        P.tag.scale.set(2.6, 0.65, 1); scene.add(P.tag);
      }
      P.tx = p.x; P.tz = p.z; P.talt = p.s || 0; P.tface = rad(p.r); P.room = p.a || ''; P.h = p.h || '';   // h = 변신한 물건 종류
      if (Math.hypot(P.tx - P.x, P.tz - P.z) > 25) { P.x = P.tx; P.z = P.tz; P.alt = P.talt; }   // 순간 이동(친구 마을 가기·집 드나들기)은 미끄러지지 않고 바로
    },
    peerCount() { return Object.keys(S.peers).length; },
    /* 🙈 숨바꼭질용 */
    setFreeze(b) { S.freeze = !!b; },
    /** 🎥 자유 시점 켜기/끄기 — 켤 때는 지금 카메라 자리에서 시작한다 */
    setSpectate(b) {
      if (!!b === !!S.spec) return;
      if (!b) { S.spec = null; return; }
      const p = camera.position; S.spec = { x: p.x, y: p.y + 1.5, z: p.z, yaw: S.walk.yaw, pitch: -0.35 };
    },
    spectating() { return !!S.spec; }, setNoFly(b) { S.noFly = !!b; if (b) S.walk.fly = false; },
    setProp(t) { S.propT = t || ''; },
    setHideTags(map) { S.hideTags = map || {}; },
    /** 친구까지의 거리 { 번호: 거리 }. 같은 곳에 있으면 그대로, 내가 바깥이고 친구가 집 안이면 그 집까지의 거리(집으로 이끌어 준다) */
    peerDists() {
      const W = S.walk, here = S.inRoom ? S.roomNo : '', out = {};
      Object.keys(S.peers).forEach((no) => {
        const P = S.peers[no];
        if (P.room === here) out[no] = Math.hypot(P.tx - W.x, P.tz - W.z);
        else if (!here && P.room && S.lots[P.room]) { const L = S.lots[P.room], h = houseOf(L), q = h ? toWorld(L, h.x, h.z) : { x: L.cx, z: L.cz }; out[no] = Math.hypot(q.x - W.x, q.z - W.z) + 2; }
      });
      return out;
    },
    /** 나와 같은 곳(바깥 또는 같은 집 안)에서 d 안에 있는 친구 번호들 */
    peersNear(d) {
      const W = S.walk, here = S.inRoom ? S.roomNo : '';
      return Object.keys(S.peers).filter((no) => { const P = S.peers[no]; return P.room === here && Math.hypot(P.tx - W.x, P.tz - W.z) < d && Math.abs((P.talt || 0) - W.alt) < 4; });
    },
    /** 🕊️ 날기 켜기/끄기 (집 안에서는 안 됨) · ▲▼ 누르는 동안 setLift(1 | -1 | 0) · 🎥 1인칭/3인칭 */
    setFly(on) { S.walk.fly = !!on && !S.inRoom; if (S.walk.fly && S.walk.talt < 12) S.walk.talt = 12; },
    flying() { return S.walk.fly; },
    setLift(v) { S.lift = v; },
    setFirst(on) { S.walk.fp = !!on; }, first() { return S.walk.fp; },
    near() { return S.near; },
    enterNear() { if (S.near && !S.freeze) api.enterRoom(S.near.no); },   // 못 움직이는 때에는 집에도 못 들어간다
    /* 시험·점검용 */
    screenOf(id) {
      const m = meshOf(id); if (!m) return null;
      const p = new THREE.Vector3(); m.getWorldPosition(p); p.y += 0.6; p.project(camera);
      const r = renderer.domElement.getBoundingClientRect();
      return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height };
    },
    state() { return { mode: S.mode, inRoom: S.inRoom, roomNo: S.roomNo, sel: S.sel, walk: Object.assign({}, S.walk), near: S.near, loc: S.where && S.lots[S.where] ? toLocal(S.lots[S.where], S.walk.x, S.walk.z) : null, prop: S.propT, freeze: S.freeze, spec: S.spec ? Object.assign({}, S.spec) : null, calls: renderer.info.render.calls }; },
    frame(dt) { step(dt == null ? 0.016 : dt); },
    dispose() { cancelAnimationFrame(raf); ro.disconnect(); renderer.dispose(); host.removeChild(renderer.domElement); }
  };

  function setFog(a, b) { scene.fog.near = a; scene.fog.far = b; }
  /** TV: 마을 전체가 한눈에 들어오는 거리에서 돈다(안개는 그보다 멀리) */
  function tvCam() { const d = Math.max(S.extent * 1.45 + 14, 78); Object.assign(S.orbit, { tx: 0, ty: 14, tz: 0, pitch: 0.42, dist: d }); setFog(d * 1.2, d * 3.2); }
  function focusLot() {
    const L = S.lots[S.me]; if (!L) return;
    Object.assign(S.orbit, { tx: L.cx, ty: L.y + 1, tz: L.cz, yaw: L.rot, pitch: 0.66, dist: 24 });
  }
  function leaveRoom(silent) {
    if (!S.inRoom) return;
    const no = S.roomNo, L = S.lots[no];
    S.inRoom = false; S.roomNo = ''; select(null);
    village.visible = true; roomG.visible = false; snow.visible = true;
    scene.background.copy(SKY); scene.fog.color.copy(SKY); setFog(60, 190);
    if (S.mode === 'edit') focusLot();
    else if (L) {                                   // 그 집 문 앞에, 집을 등지고 선다
      const h = houseOf(L);
      if (h) { const fx = Math.sin(rad(h.r)), fz = Math.cos(rad(h.r)), d = homeR(h) + 1.5, q = toWorld(L, h.x + fx * d, h.z + fz * d), wa = rad(h.r) + L.rot; Object.assign(S.walk, { x: q.x, z: q.z, yaw: wa, pitch: 0, face: wa }); S.where = undefined; }   // 카메라는 집 바깥쪽에서 집을 보고(집 안에 박히지 않게), 캐릭터는 문을 나서는 방향. where 를 비워 '어디에 있는지' 표시를 다시 알린다
      else if (!silent) api.teleport(no);
    }
  }
  const houseOf = (L) => { const ids = Object.keys(L.objs || {}); for (let i = 0; i < ids.length; i++) { const o = L.objs[ids[i]]; if (o && isHome(o)) return o; } return null; };
  /** 들어갈 수 있는 집: 집 또는 이글루(마당에 놓인 것) · 몸으로 막는 반지름 */
  function isHome(o) { return (o.t === 'house' || o.t === 'igloo') && o.sp !== 'i'; }
  const homeR = (o) => (o.t === 'igloo' ? 2.0 : 2.9) * (o.s || 1);

  /* ───────── 눈 ───────── */
  const SN = 500, snowPos = new Float32Array(SN * 3);
  for (let i = 0; i < SN; i++) { snowPos[i * 3] = (Math.random() - 0.5) * 70; snowPos[i * 3 + 1] = Math.random() * 30; snowPos[i * 3 + 2] = (Math.random() - 0.5) * 70; }
  const snowGeo = new THREE.BufferGeometry(); snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.28, transparent: true, opacity: 0.9, depthWrite: false }));
  snow.frustumCulled = false; scene.add(snow);

  /* ───────── 밤하늘 별 ───────── */
  const starPos = new Float32Array(400 * 3);
  for (let i = 0; i < 400; i++) { const a = Math.random() * Math.PI * 2, e = 0.08 + Math.random() * 1.4, R = 330; starPos[i * 3] = Math.cos(a) * Math.cos(e) * R; starPos[i * 3 + 1] = Math.sin(e) * R; starPos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * R; }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xfff6d0, size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.9, depthWrite: false }));
  stars.frustumCulled = false; village.add(stars);

  /* ───────── 손가락·마우스 ───────── */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(), hitP = new THREE.Vector3();
  const pts = new Map(); let drag = null, start = null, pinch = 0;
  function setRay(e) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
  }
  function canEdit() { return S.mode === 'edit' && S.me && S.lots[S.me] && (!S.inRoom || S.roomNo === S.me); }
  function pick(e) {
    if (!canEdit()) return null;
    setRay(e);
    const bag = S.inRoom ? S.room.meshes : S.lots[S.me].meshes;
    const hits = ray.intersectObjects(Object.values(bag), true);
    for (let i = 0; i < hits.length; i++) { let n = hits[i].object; while (n && !n.userData.oid) n = n.parent; if (n) return n.userData.oid; }
    return null;
  }
  /** 손가락이 가리키는 바닥(또는 벽) 위의 점 → 내 땅 기준 좌표 */
  function pointOn(e, o) {
    setRay(e);
    if (o && o.t === 'frame') {
      if (o.r === 90) plane.set(new THREE.Vector3(1, 0, 0), ROOM); else if (o.r === 270) plane.set(new THREE.Vector3(-1, 0, 0), ROOM); else plane.set(new THREE.Vector3(0, 0, 1), ROOM);
    } else plane.set(new THREE.Vector3(0, 1, 0), S.inRoom ? 0 : -(S.lots[S.me].y + 0.04));
    if (!ray.ray.intersectPlane(plane, hitP)) return null;
    const L = S.lots[S.me];
    return S.inRoom ? { x: hitP.x, z: hitP.z } : toLocal(L, hitP.x, hitP.z);
  }
  const el = renderer.domElement;
  el.addEventListener('pointerdown', (e) => {
    try { el.setPointerCapture(e.pointerId); } catch (x) {}
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) {
      start = { x: e.clientX, y: e.clientY, moved: false, hit: null }; drag = null;
      const id = pick(e);
      if (id) {
        start.hit = id; if (S.sel !== id) select(id);
        const o = mine().objs[id], p = pointOn(e, o);
        if (p) drag = { id, dx: o.x - p.x, dz: o.z - p.z };
      }
    } else if (pts.size === 2) { drag = null; const a = Array.from(pts.values()); pinch = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); }
  });
  el.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (pts.size === 2) {
      const a = Array.from(pts.values()), d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
      if (pinch && S.mode !== 'walk') S.orbit.dist = clamp(S.orbit.dist * pinch / d, 6, S.extent * 3 + 40);
      pinch = d; return;
    }
    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6) start.moved = true;
    if (drag) {
      if (!start.moved) return;
      const o = S.lots[S.me].objs[drag.id], q = pointOn(e, o); if (!q) return;
      const m = lim();
      o.x = Math.round(clamp(q.x + drag.dx, -m, m) * 100) / 100; o.z = Math.round(clamp(q.z + drag.dz, -m, m) * 100) / 100;
      applyT(meshOf(drag.id), o); placeRing(); return;
    }
    if (S.mode === 'walk') { const T = S.spec || S.walk; T.yaw -= dx * 0.005; T.pitch = clamp(T.pitch - dy * 0.004, -1.4, 1.2); }
    else { S.orbit.yaw -= dx * 0.006; S.orbit.pitch = clamp(S.orbit.pitch + dy * 0.005, 0.18, 1.45); S.orbit.spin = false; }
  });
  function up(e) {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId); pinch = 0;
    if (drag && start && start.moved) changed(drag.id);
    else if (start && !start.moved && !start.hit && S.mode === 'edit') select(null);
    drag = null; if (pts.size === 0) start = null;
  }
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', (e) => { e.preventDefault(); if (S.mode !== 'walk') S.orbit.dist = clamp(S.orbit.dist * (e.deltaY > 0 ? 1.1 : 0.9), 6, S.extent * 3 + 40); }, { passive: false });
  const kd = (e) => { if (/INPUT|TEXTAREA/.test((e.target && e.target.tagName) || '')) return; S.keys[e.code] = e.type === 'keydown'; };
  window.addEventListener('keydown', kd); window.addEventListener('keyup', kd);

  /* ───────── 친구 캐릭터 움직이기 ───────── */
  const PEER_FULL = 6;   // 캐릭터 하나가 도형 50개쯤이라, 가까운 6명만 몸까지 그리고 나머지는 이름표만
  function updatePeers(dt) {
    const here = S.inRoom ? S.roomNo : '', t = performance.now() / 1000, list = [];
    for (const no in S.peers) {
      const P = S.peers[no], k = Math.min(1, dt * 7);
      const moving = Math.hypot(P.tx - P.x, P.tz - P.z) > 0.06;
      P.x += (P.tx - P.x) * k; P.z += (P.tz - P.z) * k; P.alt += (P.talt - P.alt) * k;
      let d = P.tface - P.face; d = Math.atan2(Math.sin(d), Math.cos(d)); P.face += d * k;
      P.vis = P.room === here; P.moving = moving;
      P.y = (P.room ? 0 : hAt(P.x, P.z)) + P.alt;
      P.d = Math.hypot(P.x - camera.position.x, P.z - camera.position.z);
      P.tag.visible = P.vis && !S.hideTags[no]; P.tag.position.set(P.x, P.y + 2.55, P.z);
      if (P.pm && (!P.h || !P.vis || P.pm.userData.t !== P.h)) { scene.remove(P.pm); disposePart(P.pm); P.pm = null; }
      if (P.vis && P.h) {                                // 변신한 친구는 물건 모양으로(가볍다 — 인원 제한 없음)
        if (!P.pm) { P.pm = buildPart({ t: P.h }, ctxOf('')); P.pm.userData.t = P.h; scene.add(P.pm); }
        P.pm.position.set(P.x, P.y + 0.05, P.z); P.pm.rotation.y = P.face; if (P.c) P.c.root.visible = false;
        continue;
      }
      if (P.vis) list.push(P); else if (P.c) P.c.root.visible = false;
    }
    list.sort((a, b) => a.d - b.d);
    list.forEach((P, i) => {
      const full = i < PEER_FULL;
      if (full && !P.c) { P.c = makeChar(Number(P.no), Math.max(1, S.order.length)); P.c.root.scale.setScalar(1.15); scene.add(P.c.root); }
      if (!P.c) return;
      P.c.root.visible = full; if (!full) return;
      P.c.root.position.set(P.x, P.y + 0.05, P.z); P.c.root.rotation.y = P.face; P.c.shadow.visible = P.alt < 0.5;
      poseChar(P.c, P.alt > 0.6 ? (P.moving ? 'fly' : 'hover') : (P.moving ? 'run' : 'idle'), t, dt);
    });
  }

  /* ───────── 한 장면 그리기 ───────── */
  let spinT = 0;
  function step(dt) {
    if (S.mode === 'walk') {
      const W = S.walk;
      let mx = S.move.x + (S.keys.KeyD || S.keys.ArrowRight ? 1 : 0) - (S.keys.KeyA || S.keys.ArrowLeft ? 1 : 0);
      let my = S.move.y + (S.keys.KeyS || S.keys.ArrowDown ? 1 : 0) - (S.keys.KeyW || S.keys.ArrowUp ? 1 : 0);
      // 🎥 자유 시점(숨바꼭질에서 숨은 뒤): 조이스틱·▲▼ 가 몸이 아니라 카메라를 움직인다. 몸은 제자리
      if (S.spec) {
        const C = S.spec, l0 = Math.hypot(mx, my); if (l0 > 1) { mx /= l0; my /= l0; }
        const v = (S.inRoom ? 4 : 15) * dt, cfx = -Math.sin(C.yaw), cfz = -Math.cos(C.yaw);
        C.x += (cfx * -my + -cfz * mx) * v; C.z += (cfz * -my + cfx * mx) * v;
        C.y += (S.lift + (S.keys.Space ? 1 : 0) - (S.keys.ShiftLeft ? 1 : 0)) * (S.inRoom ? 3 : 14) * dt;
        if (S.inRoom) { C.x = clamp(C.x, -ROOM + 0.3, ROOM - 0.3); C.z = clamp(C.z, -ROOM + 0.3, ROOM + 2.4); C.y = clamp(C.y, 0.5, 3.8); }
        else { const b = S.R0 + 30, D = Math.hypot(C.x, C.z); if (D > b) { C.x *= b / D; C.z *= b / D; } C.y = clamp(C.y, hAt(C.x, C.z) + 1, 85); }
      }
      if (S.freeze) { mx = 0; my = 0; }                // 🙈 숨바꼭질: 숨는 시간에 술래는 못 움직인다
      if (S.noFly) W.fly = false;
      const len = Math.hypot(mx, my); if (len > 1) { mx /= len; my /= len; }
      const fly = W.fly && !S.inRoom;
      const sp = (S.inRoom ? 3.2 : fly ? 17 : 7) * dt, fx = -Math.sin(W.yaw), fz = -Math.cos(W.yaw);
      const vx = (fx * -my + -fz * mx) * sp, vz = (fz * -my + fx * mx) * sp;
      W.x += vx; W.z += vz;
      const moving = Math.hypot(vx, vz) > 0.0005;
      if (moving) {                                   // 캐릭터는 가는 쪽을 본다(부드럽게 돌기)
        let d = Math.atan2(vx, vz) - W.face; d = Math.atan2(Math.sin(d), Math.cos(d)); W.face += d * Math.min(1, dt * 12);
      }
      // 🕊️ 날기: ▲▼(Space·Shift)로 높이를 바꾼다. 날기를 끄면 땅으로 내려온다
      if (fly) { const lift = S.lift + (S.keys.Space ? 1 : 0) - (S.keys.ShiftLeft ? 1 : 0); W.talt = clamp(W.talt + lift * 16 * dt, 2, 75); } else W.talt = 0;
      W.alt += (W.talt - W.alt) * Math.min(1, dt * 3.5); if (W.alt < 0.02) W.alt = 0;
      if (S.inRoom) { pushOut(W, colsOf(S.roomNo).in); W.x = clamp(W.x, -ROOM + 0.5, ROOM - 0.5); W.z = clamp(W.z, -ROOM + 0.5, ROOM - 0.3); }
      else {
        const b = S.R0 + 22, D = Math.hypot(W.x, W.z); if (D > b) { W.x *= b / D; W.z *= b / D; }   // 둘레 산 중턱까지만
        let near = null, where = null, best = 1e9;
        if (W.alt < 7) pushOut(W, [{ x: S.plaza ? S.plaza.x : 0, z: S.plaza ? S.plaza.z : 0, r: 3.2 }]);   // 큰 트리 줄기
        S.order.forEach((no) => {
          const L = S.lots[no]; if (!L) return;
          if (Math.abs(W.x - L.cx) > LOT * 1.6 || Math.abs(W.z - L.cz) > LOT * 1.6) return;
          const lp = toLocal(L, W.x, W.z);
          if (Math.abs(lp.x) < LOT / 2 + 1 && Math.abs(lp.z) < LOT / 2 + 1) where = no;
          if (W.alt < 2 && Math.abs(lp.x) < LOT / 2 + 3 && Math.abs(lp.z) < LOT / 2 + 3 && pushOut(lp, colsOf(no).out)) { const q = toWorld(L, lp.x, lp.z); W.x = q.x; W.z = q.z; }   // 물건에 부딪힘(낮게 있을 때)
          if (W.alt > 5.5) return;                    // 지붕보다 높이 날 때는 부딪히지 않는다
          let hasHome = false;
          Object.values(L.objs).forEach((o) => {
            if (!o || !isHome(o)) return;
            hasHome = true;
            const hw = toWorld(L, o.x, o.z), hx = hw.x, hz = hw.z, r = homeR(o), d = Math.hypot(W.x - hx, W.z - hz);
            if (d < r) { const k = r / (d || 0.001); W.x = hx + (W.x - hx) * k; W.z = hz + (W.z - hz) * k; }   // 집을 뚫고 지나가지 않게
            if (W.alt < 1 && d < r + 2.8 && d < best) { best = d; near = { no, name: L.name }; }
          });
          // 집도 이글루도 없는 땅: 그 땅 안에 서 있으면 들어갈 수 있다(집 안은 누구에게나 있으니까)
          if (!hasHome && where === no && W.alt < 1 && best > 900) { best = 900; near = { no, name: L.name }; }
        });
        if ((near && near.no) !== (S.near && S.near.no)) { S.near = near; if (opt.onNear) opt.onNear(near); }
        if (where !== S.where) { S.where = where; if (opt.onWhere) opt.onWhere(where); }
      }
      if (S.inRoom && S.near) { S.near = null; }
      const gT = S.inRoom ? 0 : hAt(W.x, W.z); W.gy += (gT - W.gy) * Math.min(1, dt * 10);   // 발밑 땅 높이
      const Y = W.gy + W.alt;
      // 🧍 내 캐릭터(와글와글 꼬마) — 3인칭일 때만 보인다
      if (!S.chara) { S.chara = makeChar(Number(S.me) || S.order.length + 1, Math.max(1, S.order.length + 1));   // TV(로그인 없음)는 손님 캐릭터
        S.chara.root.scale.setScalar(1.15); scene.add(S.chara.root); }
      if (S.chara) {
        S.chara.root.visible = !W.fp;
        S.chara.root.position.set(W.x, Y + 0.05, W.z); S.chara.root.rotation.y = W.face;
        S.chara.shadow.visible = W.alt < 0.5;
        poseChar(S.chara, W.alt > 0.6 ? (moving ? 'fly' : 'hover') : (moving ? 'run' : 'idle'), performance.now() / 1000, dt);
      }
      // 🎭 변신(숨바꼭질): 내 캐릭터 대신 물건 모양으로 보인다
      if (S.propT) {
        if (!S.propM || S.propM.userData.t !== S.propT) { if (S.propM) { scene.remove(S.propM); disposePart(S.propM); } S.propM = buildPart({ t: S.propT }, ctxOf('')); S.propM.userData.t = S.propT; scene.add(S.propM); }
        S.propM.visible = !W.fp; S.propM.position.set(W.x, Y + 0.05, W.z); S.propM.rotation.y = W.face;
        if (S.chara) S.chara.root.visible = false;
      } else if (S.propM) { scene.remove(S.propM); disposePart(S.propM); S.propM = null; }
      if (S.spec) {                                    // 자유 시점: 내 몸(또는 변신한 물건)은 보이게 두고 카메라만 따로
        if (S.propM) S.propM.visible = true; else if (S.chara) S.chara.root.visible = true;
        camera.position.set(S.spec.x, S.spec.y, S.spec.z); camera.rotation.set(S.spec.pitch, S.spec.yaw, 0);
      } else if (W.fp) { camera.position.set(W.x, Y + 1.6, W.z); camera.rotation.set(W.pitch, W.yaw, 0); }
      else {                                          // 3인칭: 캐릭터 뒤 위에서 따라간다
        const d = S.inRoom ? 3.6 : fly ? 10 : 6, el = clamp((fly ? 0.5 : 0.3) - W.pitch, -0.15, 1.35), ce = Math.cos(el);
        let cx = W.x + Math.sin(W.yaw) * ce * d, cy = Y + 1.5 + Math.sin(el) * d, cz = W.z + Math.cos(W.yaw) * ce * d;
        if (S.inRoom) { cx = clamp(cx, -ROOM + 0.25, ROOM - 0.25); cz = clamp(cz, -ROOM + 0.25, ROOM + 2.6); cy = Math.min(cy, 3.8); }
        camera.position.set(cx, Math.max((S.inRoom ? 0 : hAt(cx, cz)) + 0.5, cy), cz); camera.lookAt(W.x, Y + 1.35, W.z);
      }
    } else {
      const O = S.orbit;
      if (S.mode === 'tv' && O.spin !== false) O.yaw += dt * 0.07;
      else if (S.mode === 'tv') { spinT += dt; if (spinT > 8) { O.spin = true; spinT = 0; } }
      const cp = Math.cos(O.pitch), sp = Math.sin(O.pitch);
      camera.position.set(O.tx + Math.sin(O.yaw) * cp * O.dist, O.ty + sp * O.dist, O.tz + Math.cos(O.yaw) * cp * O.dist);
      if (S.inRoom) camera.position.y = Math.max(camera.position.y, 0.6);
      camera.lookAt(O.tx, O.ty, O.tz);
    }
    if (snow.visible) {
      const a = snowGeo.attributes.position.array, cx = camera.position.x, cz = camera.position.z;
      for (let i = 0; i < SN; i++) {
        a[i * 3 + 1] -= dt * (2 + (i % 5) * 0.4);
        if (a[i * 3 + 1] < 0) a[i * 3 + 1] += 30;
      }
      snow.position.set(cx, 0, cz); stars.position.set(cx, 0, cz); snowGeo.attributes.position.needsUpdate = true;
    }
    updatePeers(dt);
    if (ring.visible) ring.material.opacity = 0.7 + 0.3 * Math.sin(performance.now() / 220);
    renderer.render(scene, camera);
  }
  let raf = 0, last = performance.now(), running = !opt.manual;
  function loop(t) { raf = requestAnimationFrame(loop); if (!running || document.hidden) { last = t; return; } const dt = Math.min(0.05, (t - last) / 1000); last = t; step(dt); }
  function resize() { const w = host.clientWidth || 1, h = host.clientHeight || 1; renderer.setSize(w, h, false); renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px'; camera.aspect = w / h; camera.fov = w < h ? 70 : 58; camera.updateProjectionMatrix(); }
  const ro = new ResizeObserver(resize); ro.observe(host); resize();
  raf = requestAnimationFrame(loop);
  return api;
}
