/**
 * 마을 부품 (모듈) — 집·트리·울타리 같은 3D 물건을 three.js 기본 도형으로 조립한다.
 *
 * 물건 하나 = { t(종류), x, z, r(도), s(크기), c(색 번호), a(입힌 그림 id), sp('i' = 집 안) }
 *   buildPart(o, ctx) → THREE.Group (발이 y=0 에 닿게 만든다. 자리·회전·크기는 world.js 가 정한다)
 *   ctx.skin(artId)  → 그림을 흰 바탕에 깔아 만든 무늬(집 벽·선물·액자에 '입히기')
 *   ctx.cut(artId)   → { tex, w, h } 투명 그림 그대로('두께 주기'에 쓴다)
 *
 * CATALOG: 화면 아래 물건 고르기 줄에 나오는 목록. skin = 그림을 입힐 수 있음, col = 색을 바꿀 수 있음
 */
import * as THREE from 'three';

export const COLORS = ['#d64545', '#2e8b57', '#2f6fd1', '#f2b632', '#8e5bd0', '#f08fb0', '#ffffff', '#7a5230'];

export const CATALOG = {
  out: [
    { t: 'house', ico: '🏠', n: '집', skin: 1, col: 1 },
    { t: 'tree', ico: '🎄', n: '트리', col: 1 },
    { t: 'pine', ico: '🌲', n: '겨울나무' },
    { t: 'fence', ico: '🚧', n: '울타리', col: 1 },
    { t: 'snowman', ico: '⛄', n: '눈사람', col: 1 },
    { t: 'lamp', ico: '💡', n: '가로등' },
    { t: 'gift', ico: '🎁', n: '선물', skin: 1, col: 1 },
    { t: 'board', ico: '🖼️', n: '그림판', skin: 1 },
    { t: 'bench', ico: '🪑', n: '벤치' },
    { t: 'mailbox', ico: '📮', n: '우체통', col: 1 },
    { t: 'fire', ico: '🔥', n: '모닥불' },
    { t: 'igloo', ico: '🧊', n: '이글루' }
  ],
  in: [
    { t: 'wallp', ico: '🧱', n: '벽지', skin: 1, col: 1, fixed: 1 },
    { t: 'floorp', ico: '🟫', n: '바닥', col: 1, fixed: 1 },
    { t: 'frame', ico: '🖼️', n: '액자', skin: 1 },
    { t: 'fireplace', ico: '🔥', n: '벽난로' },
    { t: 'sofa', ico: '🛋️', n: '소파', col: 1 },
    { t: 'bed', ico: '🛏️', n: '침대', col: 1 },
    { t: 'table', ico: '🍽️', n: '탁자' },
    { t: 'rug', ico: '🧶', n: '러그', skin: 1, col: 1 },
    { t: 'shelf', ico: '📚', n: '책장' },
    { t: 'tree', ico: '🎄', n: '트리', col: 1 },
    { t: 'gift', ico: '🎁', n: '선물', skin: 1, col: 1 },
    { t: 'slamp', ico: '🛋', n: '스탠드' }
  ]
};
export function infoOf(t) {
  if (t === 'art') return { t: 'art', ico: '✏️', n: '내 그림' };
  return CATALOG.out.concat(CATALOG.in).find((i) => i.t === t) || { t, ico: '❓', n: '물건' };
}

/* ── 재료(색마다 하나만 만들어 함께 쓴다 → 가볍다) ── */
const MATS = {};
function mat(color, glow) {
  const k = color + (glow ? '!' : '');
  if (!MATS[k]) {
    MATS[k] = new THREE.MeshLambertMaterial({ color, flatShading: true });
    if (glow) { MATS[k].emissive = new THREE.Color(color); MATS[k].emissiveIntensity = 0.9; }
    MATS[k].userData.shared = true;
  }
  return MATS[k];
}
const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 10),
  cone: new THREE.ConeGeometry(0.5, 1, 10),
  cone4: new THREE.ConeGeometry(0.5, 1, 4),
  sph: new THREE.SphereGeometry(0.5, 12, 9),
  dome: new THREE.SphereGeometry(0.5, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2)
};
Object.values(G).forEach((g) => { g.userData.shared = true; });

function put(g, geo, m, x, y, z, sx, sy, sz, ry) {
  const me = new THREE.Mesh(geo, m);
  me.position.set(x, y, z); me.scale.set(sx, sy, sz);
  if (ry) me.rotation.y = ry;
  g.add(me); return me;
}
/** 네모 바닥 뿔(지붕). 뿔 도형은 마름모라 45도 돌린 뒤 바깥 묶음에서 가로·세로를 늘린다 */
function pyr(g, m, y, w, h, d) {
  const wrap = new THREE.Group(); wrap.position.y = y; wrap.scale.set(w / 0.7071, h, d / 0.7071);
  const me = new THREE.Mesh(G.cone4, m); me.rotation.y = Math.PI / 4; wrap.add(me); g.add(wrap);
}
const colOf = (o, def) => (o.c == null ? def : COLORS[o.c % COLORS.length]);

/** 그림을 입힌 재료(없으면 색) */
function skinMat(o, ctx, defColor) {
  const tex = o.a ? ctx.skin(o.a) : null;
  if (!tex) return mat(defColor);
  return new THREE.MeshLambertMaterial({ map: tex });
}

const B = {
  house(o, ctx) {
    const g = new THREE.Group();
    const wall = skinMat(o, ctx, '#f6e7c8');
    put(g, G.box, wall, 0, 1.3, 0, 4, 2.6, 3.4);
    pyr(g, mat(colOf(o, '#d64545')), 3.5, 4.8, 1.8, 4.2);                            // 지붕
    pyr(g, mat('#ffffff'), 4.0, 2.6, 0.9, 2.3);                                      // 지붕 위 눈
    put(g, G.box, mat('#8a5a2b'), 1.2, 3.7, -0.6, 0.6, 1.4, 0.6);                    // 굴뚝
    put(g, G.box, mat('#ffffff'), 1.2, 4.45, -0.6, 0.75, 0.16, 0.75);
    put(g, G.box, mat('#7a4a22'), 0, 0.8, 1.71, 0.9, 1.6, 0.08);                     // 문
    put(g, G.sph, mat('#f2b632', 1), 0.28, 0.8, 1.78, 0.12, 0.12, 0.12);
    if (!o.a) {                                                                      // 그림을 입히면 창문은 뺀다(그림이 가려지니까)
      put(g, G.box, mat('#ffd76a', 1), -1.25, 1.5, 1.71, 0.8, 0.8, 0.06);
      put(g, G.box, mat('#ffd76a', 1), 1.25, 1.5, 1.71, 0.8, 0.8, 0.06);
    }
    return g;
  },
  tree(o) {
    const g = new THREE.Group();
    put(g, G.cyl, mat('#7a4a22'), 0, 0.3, 0, 0.4, 0.6, 0.4);
    put(g, G.cone, mat('#1f7a3f'), 0, 1.3, 0, 2.4, 1.6, 2.4);
    put(g, G.cone, mat('#25914b'), 0, 2.2, 0, 1.9, 1.4, 1.9);
    put(g, G.cone, mat('#2ea457'), 0, 3.0, 0, 1.3, 1.2, 1.3);
    put(g, G.sph, mat('#ffd23f', 1), 0, 3.72, 0, 0.36, 0.36, 0.36);                  // 별
    const c0 = o.c == null ? 0 : o.c;
    for (let i = 0; i < 9; i++) {                                                    // 장식 구슬
      const a = i * 2.4, lv = i % 3, r = [1.0, 0.75, 0.45][lv], y = [1.0, 1.9, 2.75][lv];
      put(g, G.sph, mat(COLORS[(c0 + i) % 6], 1), Math.cos(a) * r, y, Math.sin(a) * r, 0.2, 0.2, 0.2);
    }
    return g;
  },
  pine() {
    const g = new THREE.Group();
    put(g, G.cyl, mat('#5d3a1a'), 0, 0.4, 0, 0.35, 0.8, 0.35);
    put(g, G.cone, mat('#2c6e49'), 0, 1.6, 0, 2.0, 2.0, 2.0);
    put(g, G.cone, mat('#eef6ff'), 0, 2.9, 0, 1.3, 1.6, 1.3);
    return g;
  },
  fence(o) {
    const g = new THREE.Group(), m = mat(colOf(o, '#ffffff'));
    [-1.3, 0, 1.3].forEach((x) => put(g, G.box, m, x, 0.5, 0, 0.16, 1.0, 0.16));
    put(g, G.box, m, 0, 0.7, 0, 3.0, 0.12, 0.08);
    put(g, G.box, m, 0, 0.35, 0, 3.0, 0.12, 0.08);
    return g;
  },
  snowman(o) {
    const g = new THREE.Group(), w = mat('#ffffff');
    put(g, G.sph, w, 0, 0.55, 0, 1.2, 1.1, 1.2);
    put(g, G.sph, w, 0, 1.35, 0, 0.9, 0.85, 0.9);
    put(g, G.sph, w, 0, 1.95, 0, 0.62, 0.62, 0.62);
    const nose = put(g, G.cone, mat('#ff8a3d'), 0, 1.95, 0.42, 0.12, 0.4, 0.12); nose.rotation.x = Math.PI / 2;
    put(g, G.sph, mat('#222222'), -0.13, 2.06, 0.27, 0.07, 0.07, 0.07);
    put(g, G.sph, mat('#222222'), 0.13, 2.06, 0.27, 0.07, 0.07, 0.07);
    const hc = mat(colOf(o, '#d64545'));
    put(g, G.cyl, hc, 0, 2.27, 0, 0.62, 0.06, 0.62);
    put(g, G.cyl, hc, 0, 2.5, 0, 0.4, 0.42, 0.4);
    put(g, G.cyl, hc, 0, 1.68, 0, 0.66, 0.12, 0.66);                                 // 목도리
    return g;
  },
  lamp() {
    const g = new THREE.Group();
    put(g, G.cyl, mat('#2b2f3a'), 0, 1.4, 0, 0.12, 2.8, 0.12);
    put(g, G.sph, mat('#ffe9a8', 1), 0, 3.0, 0, 0.5, 0.5, 0.5);
    put(g, G.cone, mat('#2b2f3a'), 0, 3.32, 0, 0.6, 0.25, 0.6);
    return g;
  },
  gift(o, ctx) {
    const g = new THREE.Group();
    put(g, G.box, skinMat(o, ctx, colOf(o, '#d64545')), 0, 0.45, 0, 0.9, 0.9, 0.9);
    if (!o.a) {
      const r = mat('#ffd23f');
      put(g, G.box, r, 0, 0.45, 0, 0.94, 0.94, 0.16);
      put(g, G.box, r, 0, 0.45, 0, 0.16, 0.94, 0.94);
    }
    put(g, G.sph, mat('#ffd23f'), 0, 0.98, 0, 0.3, 0.2, 0.3);
    return g;
  },
  board(o, ctx) {
    const g = new THREE.Group(), wood = mat('#8a5a2b');
    put(g, G.box, wood, -0.9, 0.9, 0, 0.12, 1.8, 0.12);
    put(g, G.box, wood, 0.9, 0.9, 0, 0.12, 1.8, 0.12);
    put(g, G.box, wood, 0, 1.55, -0.03, 2.3, 1.75, 0.08);
    put(g, G.box, skinMat(o, ctx, '#ffffff'), 0, 1.55, 0.02, 2.1, 1.55, 0.06);
    return g;
  },
  bench() {
    const g = new THREE.Group(), wood = mat('#a9713a');
    put(g, G.box, wood, 0, 0.5, 0, 1.8, 0.1, 0.55);
    put(g, G.box, wood, 0, 0.9, -0.25, 1.8, 0.5, 0.08);
    [-0.75, 0.75].forEach((x) => put(g, G.box, mat('#2b2f3a'), x, 0.25, 0, 0.1, 0.5, 0.5));
    return g;
  },
  mailbox(o) {
    const g = new THREE.Group();
    put(g, G.box, mat('#7a5230'), 0, 0.5, 0, 0.14, 1.0, 0.14);
    put(g, G.box, mat(colOf(o, '#d64545')), 0, 1.2, 0, 0.6, 0.45, 0.8);
    put(g, G.box, mat('#ffffff'), 0, 1.46, 0, 0.64, 0.08, 0.84);
    return g;
  },
  fire() {
    const g = new THREE.Group(), log = mat('#5d3a1a');
    put(g, G.cyl, log, 0, 0.12, 0, 0.22, 1.1, 0.22).rotation.z = Math.PI / 2;
    put(g, G.cyl, log, 0, 0.12, 0, 0.22, 1.1, 0.22).rotation.x = Math.PI / 2;
    put(g, G.cone, mat('#ff7a1a', 1), 0, 0.65, 0, 0.7, 1.0, 0.7);
    put(g, G.cone, mat('#ffd23f', 1), 0, 0.5, 0, 0.4, 0.7, 0.4);
    return g;
  },
  igloo() {
    const g = new THREE.Group();
    put(g, G.dome, mat('#eaf4ff'), 0, 0, 0, 3.4, 3.2, 3.4);
    put(g, G.box, mat('#cfe3f7'), 0, 0.5, 1.6, 1.1, 1.0, 0.8);
    put(g, G.box, mat('#1c2740'), 0, 0.42, 2.0, 0.7, 0.84, 0.06);
    return g;
  },
  /* ── 집 안 ── */
  frame(o, ctx) {
    const g = new THREE.Group();
    put(g, G.box, mat('#8a5a2b'), 0, 0, 0, 2.2, 1.7, 0.1);
    put(g, G.box, skinMat(o, ctx, '#ffffff'), 0, 0, 0.04, 1.95, 1.45, 0.06);
    return g;
  },
  fireplace() {
    const g = new THREE.Group(), br = mat('#a14f3b');
    put(g, G.box, br, 0, 0.9, 0, 2.4, 1.8, 0.8);
    put(g, G.box, mat('#f6e7c8'), 0, 1.86, 0.05, 2.7, 0.14, 1.0);
    put(g, G.box, mat('#1c1512'), 0, 0.6, 0.38, 1.3, 1.0, 0.1);
    put(g, G.cone, mat('#ff7a1a', 1), 0, 0.5, 0.42, 0.6, 0.8, 0.2);
    put(g, G.box, br, 0, 2.9, -0.1, 1.2, 2.0, 0.6);
    return g;
  },
  sofa(o) {
    const g = new THREE.Group(), m = mat(colOf(o, '#2e8b57'));
    put(g, G.box, m, 0, 0.35, 0, 2.2, 0.5, 0.9);
    put(g, G.box, m, 0, 0.85, -0.35, 2.2, 0.7, 0.25);
    put(g, G.box, m, -1.0, 0.65, 0, 0.25, 0.5, 0.9);
    put(g, G.box, m, 1.0, 0.65, 0, 0.25, 0.5, 0.9);
    return g;
  },
  bed(o) {
    const g = new THREE.Group();
    put(g, G.box, mat('#8a5a2b'), 0, 0.25, 0, 1.6, 0.3, 2.4);
    put(g, G.box, mat(colOf(o, '#2f6fd1')), 0, 0.5, 0.2, 1.5, 0.25, 1.9);
    put(g, G.box, mat('#ffffff'), 0, 0.55, -0.85, 1.0, 0.2, 0.5);
    put(g, G.box, mat('#8a5a2b'), 0, 0.7, -1.2, 1.6, 1.0, 0.1);
    return g;
  },
  table() {
    const g = new THREE.Group(), wood = mat('#a9713a');
    put(g, G.cyl, wood, 0, 0.8, 0, 1.6, 0.1, 1.6);
    put(g, G.cyl, wood, 0, 0.4, 0, 0.2, 0.8, 0.2);
    put(g, G.cyl, mat('#ffffff'), 0, 0.9, 0, 0.5, 0.1, 0.5);                         // 접시
    put(g, G.cone, mat('#f08fb0'), 0, 1.1, 0, 0.36, 0.34, 0.36);                     // 케이크
    return g;
  },
  rug(o, ctx) {
    const g = new THREE.Group();
    put(g, G.box, skinMat(o, ctx, colOf(o, '#d64545')), 0, 0.03, 0, 3.0, 0.05, 2.2);
    return g;
  },
  shelf() {
    const g = new THREE.Group(), wood = mat('#8a5a2b');
    put(g, G.box, wood, 0, 1.1, 0, 1.6, 2.2, 0.45);
    [0.55, 1.15, 1.75].forEach((y, i) => {
      for (let k = 0; k < 5; k++) put(g, G.box, mat(COLORS[(i * 2 + k) % 6]), -0.55 + k * 0.27, y, 0.08, 0.2, 0.42, 0.34);
    });
    return g;
  },
  slamp() {
    const g = new THREE.Group();
    put(g, G.cyl, mat('#2b2f3a'), 0, 0.05, 0, 0.5, 0.1, 0.5);
    put(g, G.cyl, mat('#2b2f3a'), 0, 0.9, 0, 0.08, 1.7, 0.08);
    put(g, G.cone, mat('#ffe9a8', 1), 0, 1.9, 0, 0.8, 0.6, 0.8);
    return g;
  },
  /** 💌 편지 봉투(친구가 놓고 간 편지) */
  letter() {
    const g = new THREE.Group();
    const env = put(g, G.box, mat('#ffffff'), 0, 0.5, 0, 1.0, 0.66, 0.08); env.rotation.x = -0.25;
    const flap = put(g, G.cone4, mat('#f3d9dc'), 0, 0.66, 0.06, 0.9, 0.3, 0.06); flap.rotation.x = Math.PI - 0.25;
    put(g, G.sph, mat('#d64545', 1), 0, 0.5, 0.1, 0.2, 0.2, 0.1);
    return g;
  },
  /**
   * ✏️ 내 그림 '두께 주기': 같은 그림을 얇게 16장 겹쳐 쿠키처럼 두툼하게 만든다.
   * 앞·뒤 장은 원래 색, 사이 장은 조금 어둡게 → 옆에서 보면 두께가 보인다.
   * 한 덩어리 도형이라 그림 하나가 그리기 한 번(가볍다).
   */
  art(o, ctx) {
    const g = new THREE.Group();
    const c = o.a ? ctx.cut(o.a) : null;
    if (!c) { put(g, G.box, mat('#cccccc'), 0, 0.6, 0, 1.0, 1.2, 0.1); return g; }  // 아직 그림을 못 받았을 때 자리 표시
    const H = 2.2, W = H * c.w / c.h, N = 16, T = 0.24;
    const pos = [], uv = [], col = [], idx = [];
    for (let i = 0; i < N; i++) {
      const z = -T / 2 + T * i / (N - 1), k = (i === 0 || i === N - 1) ? 1 : 0.58, b = i * 4;
      pos.push(-W / 2, 0, z, W / 2, 0, z, W / 2, H, z, -W / 2, H, z);
      uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      for (let j = 0; j < 4; j++) col.push(k, k, k);
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    const m = new THREE.MeshBasicMaterial({ map: c.tex, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true });
    g.add(new THREE.Mesh(geo, m));
    return g;
  }
};

export function buildPart(o, ctx) {
  const fn = B[o.t];
  return fn ? fn(o, ctx) : new THREE.Group();
}

/** 부품을 버릴 때: 함께 쓰는 도형·재료는 남기고 이 부품만의 것만 치운다(그림 무늬는 world.js 가 따로 관리) */
export function disposePart(g) {
  g.traverse((n) => {
    if (!n.isMesh) return;
    if (!n.geometry.userData.shared) n.geometry.dispose();
    if (!n.material.userData.shared) n.material.dispose();
  });
}
export { mat, G, put };
