/**
 * 그림 손질 (모듈) — 학생이 고른 그림 파일을 마을에 올릴 수 있는 작은 투명 PNG 로 만든다.
 *
 *  1) 긴 변 320px 로 줄이기 (무료 Firebase 용량을 아끼려고)
 *  2) 배경이 투명하지 않으면(흰 종이 그대로 내보낸 그림) 가장자리에서 이어진 배경색을 지운다
 *  3) 그림이 있는 부분만 남기고 둘레의 빈 곳을 잘라 낸다
 *  4) 글자 수(용량)가 규칙 한도를 넘으면 더 작게 다시
 */
const MAX_CHARS = 200000;   // 규칙은 22만 자 미만. 여유를 둔다

function loadImage(src) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('IMG'));
    im.src = src;
  });
}

/** 가장자리에서 시작해 배경과 비슷한 색을 투명하게 (물감 붓기 방식). 그림 안쪽의 흰색은 남는다 */
function removeBackground(ctx, w, h) {
  const im = ctx.getImageData(0, 0, w, h), d = im.data;
  // 네 귀퉁이가 모두 불투명하고 서로 비슷한 색일 때만 '배경이 있다'고 본다
  const cs = [0, w - 1, (h - 1) * w, h * w - 1].map((p) => [d[p * 4], d[p * 4 + 1], d[p * 4 + 2], d[p * 4 + 3]]);
  if (cs.some((c) => c[3] < 250)) return false;
  const b = cs[0];
  if (cs.some((c) => Math.abs(c[0] - b[0]) + Math.abs(c[1] - b[1]) + Math.abs(c[2] - b[2]) > 36)) return false;
  const TOL = 60, seen = new Uint8Array(w * h), stack = [];
  const near = (p) => Math.abs(d[p * 4] - b[0]) + Math.abs(d[p * 4 + 1] - b[1]) + Math.abs(d[p * 4 + 2] - b[2]) <= TOL;
  const push = (p) => { if (!seen[p] && near(p)) { seen[p] = 1; stack.push(p); } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (stack.length) {
    const p = stack.pop(); d[p * 4 + 3] = 0;
    const x = p % w, y = (p - x) / w;
    if (x > 0) push(p - 1); if (x < w - 1) push(p + 1);
    if (y > 0) push(p - w); if (y < h - 1) push(p + w);
  }
  ctx.putImageData(im, 0, 0);
  return true;
}

/** 투명하지 않은 부분의 테두리 상자 */
function bounds(ctx, w, h) {
  const d = ctx.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (d[(y * w + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return null;
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/**
 * 파일 → { img(data:image/png…), w, h, cut(배경을 지웠는지) }   · cutBg=false 면 배경 지우기를 하지 않는다
 * 그림이 비어 있으면 EMPTY 오류.
 */
export async function prepareArt(file, cutBg) {
  const url = URL.createObjectURL(file);
  let im;
  try { im = await loadImage(url); } finally { setTimeout(() => URL.revokeObjectURL(url), 2000); }
  let out = null;
  for (const max of [320, 256, 200, 150]) {
    const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
    const w = Math.max(1, Math.round(im.naturalWidth * k)), h = Math.max(1, Math.round(im.naturalHeight * k));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(im, 0, 0, w, h);
    const cut = cutBg === false ? false : removeBackground(ctx, w, h);   // cutBg 가 false 면 배경을 그대로 둔다(흰색이 그림의 일부일 때)
    const b = bounds(ctx, w, h);
    if (!b) throw Object.assign(new Error('EMPTY'), { code: 'EMPTY' });
    const t = document.createElement('canvas'); t.width = b.w; t.height = b.h;
    t.getContext('2d').drawImage(c, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h);
    out = { img: t.toDataURL('image/png'), w: b.w, h: b.h, cut };
    if (out.img.length < MAX_CHARS) return out;
  }
  // 그래도 크면(사진처럼 복잡한 그림) 받지 않는다
  throw Object.assign(new Error('BIG'), { code: 'BIG' });
}
