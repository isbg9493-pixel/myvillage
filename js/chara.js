/**
 * 꼬마 캐릭터 (모듈) — 와글와글 팀게임(teamgamewagle js/stage3d.js)의 3D 캐릭터를 그대로 옮겨 왔다.
 * 그림 파일 없이 도형으로 빚은 큰 머리·작은 몸. 번호(i)로 머리 모양·머리색·피부·소품이 정해지고 윗옷 색은 번호 색, 가슴에 번호.
 *
 *   makeChar(i, n) → c   (c.root 를 장면에 넣는다. 발이 y=0)
 *   poseChar(c, 동작, t, dt)   동작: 'idle' 서 있기 · 'run' 걷기 · 'fly' 날기(슈퍼맨 자세)
 * 원본에서 뺀 것: 이름표(DOM)·경기용 동작. 고칠 때는 와글와글 쪽과 모양이 달라지지 않게 makeChar 안은 건드리지 않는다.
 */
import * as THREE from 'three';

const G = {};
let GRAD = null;
const SKINS = [0xffe0cc, 0xf8cfae, 0xe9b189, 0xcfa06e, 0x9a6642];
const HAIRS = [0x4a2f20, 0x1d1d26, 0xf2cf6b, 0xf0863a, 0x8a5a36, 0x9a6fe0, 0x4fc3c9, 0xff9ecb, 0x2c3d7a, 0xb7733f];
const BOTTOMS = [0x2c3d7a, 0xf5f7ff, 0x3a6fb5, 0x5a4636, 0xff8fb3, 0x3f8a5a];
const SHOES = [0xf5f7ff, 0xff7a3d, 0x2c3d7a, 0xffd23f, 0xff9ecb, 0x7a5a3a];
const rng = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const teamCol = (i, n) => new THREE.Color().setHSL(((Math.round(i * 360 / n) + 18) % 360) / 360, 0.85, 0.62, THREE.SRGBColorSpace);
const toon = (c, o) => { const m = new THREE.MeshToonMaterial(Object.assign({ color: c, gradientMap: GRAD }, o)); m.userData.base = m.color.clone(); return m; };
const basic = (c, o) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, o));
const mesh = (g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); return o; };
function canvasTex(w, hgt, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = hgt; draw(cv.getContext('2d'), w, hgt);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function geos() {
  G.torso = new THREE.CapsuleGeometry(0.235, 0.2, 6, 14); G.hips = new THREE.SphereGeometry(0.25, 14, 10); G.skirt = new THREE.CylinderGeometry(0.2, 0.36, 0.24, 16);
  G.leg = new THREE.CapsuleGeometry(0.085, 0.15, 4, 8); G.shoe = new THREE.SphereGeometry(0.12, 12, 8); G.arm = new THREE.CapsuleGeometry(0.068, 0.19, 4, 8); G.hand = new THREE.SphereGeometry(0.085, 10, 8);
  G.head = new THREE.SphereGeometry(0.42, 28, 20); G.ear = new THREE.SphereGeometry(0.09, 10, 8); G.eye = new THREE.SphereGeometry(0.07, 12, 10); G.dot = new THREE.SphereGeometry(0.024, 8, 6);
  G.blush = new THREE.CircleGeometry(0.075, 16); G.arc = new THREE.TorusGeometry(0.06, 0.016, 6, 14, Math.PI); G.mouth = new THREE.SphereGeometry(0.06, 12, 8);
  G.cap = new THREE.SphereGeometry(0.445, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.54); G.ball = new THREE.SphereGeometry(1, 14, 10); G.cone = new THREE.ConeGeometry(0.1, 0.26, 7);
  G.ring = new THREE.TorusGeometry(0.1, 0.014, 6, 18); G.band = new THREE.TorusGeometry(0.44, 0.03, 6, 28); G.shadow = new THREE.CircleGeometry(0.42, 20); G.bib = new THREE.PlaneGeometry(0.24, 0.24);
  G.crownB = new THREE.CylinderGeometry(0.2, 0.17, 0.14, 12, 1, true); G.crownP = new THREE.ConeGeometry(0.055, 0.14, 5);
}
function init() {
  if (GRAD) return;
  GRAD = new THREE.DataTexture(new Uint8Array([120, 120, 120, 255, 200, 200, 200, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat); GRAD.minFilter = GRAD.magFilter = THREE.NearestFilter; GRAD.needsUpdate = true;
  geos();
}
function build(i, n) {
  const R = rng(i * 97 + 11), root = new THREE.Group(), rig = new THREE.Group(); root.add(rig);
  const girl = i % 2 === 1, style = (i * 3 + (girl ? 2 : 0)) % 10;
  const M = { skin: toon(SKINS[(i * 2 + 1) % SKINS.length]), hair: toon(HAIRS[(i * 7 + 3) % HAIRS.length]), top: toon(teamCol(i, n)),
    bottom: toon(BOTTOMS[(i * 5 + (girl ? 4 : 0)) % BOTTOMS.length]), shoe: toon(SHOES[(i * 3 + 1) % SHOES.length]), white: toon(0xffffff) };
  const dark = basic(0x4a2f20), pink = basic(0xff8fa3, { transparent: true, opacity: 0.55, depthWrite: false }), wht = basic(0xffffff), red = basic(0xc0392b);
  const ball = (m, x, y, z, sx, sy, sz) => { const o = mesh(G.ball, m, x, y, z); o.scale.set(sx, sy === undefined ? sx : sy, sz === undefined ? sx : sz); return o; };
  // 몸
  rig.add(mesh(G.torso, M.top, 0, 0.6, 0));
  if (girl && R() < 0.6) rig.add(mesh(G.skirt, M.bottom, 0, 0.4, 0)); else { const hp = mesh(G.hips, M.bottom, 0, 0.4, 0); hp.scale.set(1, 0.62, 0.92); rig.add(hp); }
  const num = canvasTex(64, 64, (c) => { c.fillStyle = '#fff'; c.beginPath(); (c.roundRect ? c.roundRect(4, 4, 56, 56, 14) : c.rect(4, 4, 56, 56)); c.fill(); c.fillStyle = '#0b1440'; c.font = '900 ' + (i + 1 > 9 ? 34 : 42) + 'px Jua, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(i + 1), 32, 35); });
  M.bib = toon(0xffffff, { map: num, transparent: true }); rig.add(mesh(G.bib, M.bib, 0, 0.62, 0.242));
  const limb = (x, y) => { const p = new THREE.Group(); p.position.set(x, y, 0); rig.add(p); return p; };
  const legL = limb(-0.12, 0.36), legR = limb(0.12, 0.36), armL = limb(-0.29, 0.8), armR = limb(0.29, 0.8);
  [legL, legR].forEach((p) => { p.add(mesh(G.leg, M.skin, 0, -0.16, 0)); const s = mesh(G.shoe, M.shoe, 0, -0.31, 0.045); s.scale.set(1, 0.72, 1.55); p.add(s); });
  [armL, armR].forEach((p) => { const sl = mesh(G.arm, M.top, 0, -0.1, 0); sl.scale.set(1.25, 0.6, 1.25); p.add(sl); p.add(mesh(G.arm, M.skin, 0, -0.2, 0)); p.add(mesh(G.hand, M.skin, 0, -0.36, 0)); });
  // 머리·얼굴
  const head = new THREE.Group(); head.position.set(0, 1.22, 0); rig.add(head);
  const sk = mesh(G.head, M.skin); sk.scale.set(1, 0.95, 0.95); head.add(sk);
  head.add(mesh(G.ear, M.skin, -0.41, -0.03, 0), mesh(G.ear, M.skin, 0.41, -0.03, 0));
  const eyes = new THREE.Group(), happy = new THREE.Group(), sleep = new THREE.Group(); head.add(eyes, happy, sleep);
  [-1, 1].forEach((s) => {
    const e = mesh(G.eye, dark, s * 0.155, -0.03, 0.365); e.scale.set(1, 1.28, 0.5); eyes.add(e); eyes.add(mesh(G.dot, wht, s * 0.155 + 0.022, 0.005, 0.402));
    const a = mesh(G.arc, dark, s * 0.155, -0.05, 0.385); happy.add(a);                      // ∩ 웃는 눈
    const z = mesh(G.arc, dark, s * 0.155, -0.02, 0.385); z.rotation.z = Math.PI; sleep.add(z);   // ‿ 감은 눈
    const b = mesh(G.blush, pink, s * 0.26, -0.14, 0.325); b.rotation.y = s * 0.62; head.add(b);
  });
  const smile = mesh(G.arc, dark, 0, -0.13, 0.392); smile.rotation.z = Math.PI; smile.scale.set(0.8, 0.7, 1); head.add(smile);
  const open = mesh(G.mouth, red, 0, -0.17, 0.385); open.scale.set(1, 0.85, 0.4); head.add(open);
  // 머리 모양 10가지 (그림판의 삐죽 머리·양갈래·당고·포니테일·곱슬·비니·긴 머리·단발 …)
  const hair = new THREE.Group(); head.add(hair);
  const cap = mesh(G.cap, M.hair, 0, 0.02, -0.01); cap.rotation.x = -0.34; hair.add(cap);
  const bangs = (k) => { for (let j = 0; j < k; j++) { const u = k === 1 ? 0 : j / (k - 1) * 2 - 1; hair.add(ball(M.hair, u * 0.27, 0.27 - Math.abs(u) * 0.07, 0.3 - Math.abs(u) * 0.07, 0.15, 0.1, 0.1)); } };
  if (style === 0) bangs(3);
  else if (style === 1) { bangs(2); for (let j = 0; j < 7; j++) { const a = j / 7 * 6.283, c = mesh(G.cone, M.hair, Math.cos(a) * 0.2, 0.42, Math.sin(a) * 0.2 - 0.05); c.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6); hair.add(c); } hair.add(mesh(G.cone, M.hair, 0, 0.5, -0.04)); }
  else if (style === 2) { bangs(4); [-1, 1].forEach((s) => { const t = ball(M.hair, s * 0.5, -0.1, -0.06, 0.15, 0.27, 0.15); t.rotation.z = s * 0.35; hair.add(t, ball(M.white, s * 0.43, 0.13, -0.03, 0.06)); }); }
  else if (style === 3) { bangs(3); hair.add(ball(M.hair, 0, 0.5, -0.1, 0.17)); }
  else if (style === 4) { bangs(3); const t = ball(M.hair, 0, 0.12, -0.52, 0.13, 0.3, 0.13); t.rotation.x = -0.5; hair.add(t, ball(M.top, 0, 0.3, -0.4, 0.07)); }
  else if (style === 5) { cap.scale.setScalar(1.12); for (let j = 0; j < 11; j++) { const a = j / 11 * 6.283; hair.add(ball(M.hair, Math.cos(a) * 0.36, 0.3 + (j % 2) * 0.1, Math.sin(a) * 0.34 - 0.08, 0.17)); } hair.add(ball(M.hair, 0, 0.5, -0.06, 0.2)); }
  else if (style === 6) { cap.material = M.top; cap.scale.setScalar(1.04); const b = mesh(G.band, M.white, 0, 0.19, -0.03); b.rotation.x = Math.PI / 2 - 0.34; b.scale.set(1, 1, 2.2); hair.add(b, ball(M.white, 0, 0.52, -0.14, 0.1)); for (let j = -1; j <= 1; j++) hair.add(ball(M.hair, j * 0.2, 0.13, 0.36, 0.11, 0.07, 0.06)); }
  else if (style === 7) { bangs(4); hair.add(ball(M.hair, 0, -0.2, -0.24, 0.43, 0.5, 0.24)); }
  else if (style === 8) { cap.scale.setScalar(1.05); bangs(5); [-1, 1].forEach((s) => hair.add(ball(M.hair, s * 0.4, -0.12, 0.03, 0.12, 0.3, 0.22))); }
  else { bangs(3); [-1, 1].forEach((s) => hair.add(ball(M.hair, s * 0.3, 0.43, -0.06, 0.16))); }
  // 소품: 안경·머리띠·고양이 귀 (팀마다 정해짐)
  const acc = R();
  if (acc < 0.16) [-1, 1].forEach((s) => head.add(mesh(G.ring, dark, s * 0.155, -0.03, 0.41)));
  else if (acc < 0.3 && style !== 6) { const b = mesh(G.band, M.top, 0, 0.1, 0); b.rotation.x = Math.PI / 2 - 0.2; head.add(b); }
  else if (acc < 0.42 && style !== 1) [-1, 1].forEach((s) => { const e = mesh(G.cone, M.hair, s * 0.24, 0.46, 0); e.scale.set(1.1, 0.8, 0.6); e.rotation.z = -s * 0.35; head.add(e); });
  // 왕관(1등만)·발밑 그림자
  const crown = new THREE.Group(); crown.position.set(0, 0.5, 0); crown.visible = false; head.add(crown);
  const gold = toon(0xffd23f); crown.add(mesh(G.crownB, gold)); for (let j = 0; j < 5; j++) { const a = j / 5 * 6.283; crown.add(mesh(G.crownP, gold, Math.cos(a) * 0.18, 0.13, Math.sin(a) * 0.18)); }
  const shadow = mesh(G.shadow, basic(0x000000, { transparent: true, opacity: 0.28, depthWrite: false }), 0, 0.012, 0); shadow.rotation.x = -Math.PI / 2; root.add(shadow);
  const mats = Object.keys(M).map((k) => M[k]).concat([gold]);
  return { i, root, rig, head, armL, armR, legL, legR, eyes, happy, sleep, smile, open, crown, shadow, mats, ph: R() * 6.28,
    x: 0, y: 0, z: -3, tx: 0, ty: 0, tz: 0, yaw: 0, tyaw: 0, anim: 'idle', face: '', dim: 0, tdim: 0, sc: 1, tsc: 1, step: -1, speed: 1, tagHtml: '', tagOn: true, hop: 0 };
}
/** 번호 no(1부터)·전체 n 명 → 캐릭터. 눈은 보통 표정으로 */
export function makeChar(no, n) {
  init();
  const c = build(Math.max(0, no - 1), Math.max(1, n));
  c.happy.visible = false; c.sleep.visible = false; c.open.visible = false; c.face = 'normal';
  return c;
}

/** 동작 입히기 (와글와글 pose 의 idle·run 에 'fly' 를 더함) */
export function poseChar(c, a, t, dt) {
  let bob = 0, lean = 0, aL = 0, aR = 0, zL = -0.14, zR = 0.14, lL = 0, lR = 0, hx = 0, hz = 0;
  const ph = c.ph, s = Math.sin, ab = Math.abs;
  if (a === 'run') { const w = t * 12 + ph; lL = s(w) * 0.8; lR = -lL; aL = -lL * 0.9; aR = lL * 0.9; bob = ab(Math.cos(w)) * 0.07; lean = 0.18; }
  else if (a === 'fly') { lean = 1.15; aL = aR = -2.9; zL = -0.12; zR = 0.12; lL = 0.25 + s(t * 5 + ph) * 0.12; lR = 0.25 - s(t * 5 + ph) * 0.12; hx = -0.75; bob = s(t * 2.2 + ph) * 0.1; }
  else if (a === 'hover') { aL = aR = 0; zL = -1.2 + s(t * 3 + ph) * 0.15; zR = -zL; lL = s(t * 2.4 + ph) * 0.2; lR = -lL; bob = s(t * 2.2 + ph) * 0.12; }
  else { bob = s(t * 2 + ph) * 0.012; aL = s(t * 1.5 + ph) * 0.06; aR = -aL; hz = s(t * 0.9 + ph) * 0.05; }
  c.rig.position.y = bob; c.rig.rotation.x = lean;
  c.armL.rotation.set(aL, 0, zL); c.armR.rotation.set(aR, 0, zR); c.legL.rotation.x = lL; c.legR.rotation.x = lR; c.head.rotation.set(hx, 0, hz);
  c.eyes.scale.y = ((t * 0.27 + ph) % 1) < 0.035 ? 0.12 : 1;
}
