// sheet.mjs — 옷 입힌 리그로 동작 프레임을 그려 PNG 시트로 (가로 프레임 × 세로 동작)
import { posed, setCostume } from "./hero-rig.mjs";
import { encodePNG } from "./vendor/tools/lib/png.mjs";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

/** 한 프레임: 포즈(+ 그 프레임만의 옷 변화)를 W×H RGBA에, 발바닥은 (fx, fy) */
export function frame(costume, pose, W, H, fx, fy, extra = {}) {
  setCostume({ ...costume, ...extra });
  const r = posed(pose), rgba = new Uint8Array(W * H * 4), ox = Math.round(fx + (pose.x || 0) * (costume.scale || 1)), oy = Math.round(fy + (pose.y || 0) * (costume.scale || 1));
  for (let i = 0; i < r.n; i++) {
    const x = r.xs[i] + ox, y = r.ys[i] + oy;
    if (x < 0 || y < 0 || x >= W || y >= H) continue;
    const c = r.color[i], k = (y * W + x) * 4;
    rgba[k] = c & 255; rgba[k + 1] = (c >>> 8) & 255; rgba[k + 2] = (c >>> 16) & 255; rgba[k + 3] = 255;
  }
  return rgba;
}
/** rows: [[{pose, extra}...] ...] → 한 장 */
export function sheet(costume, rows, W, H, fx, fy) {
  const cols = Math.max(...rows.map((r) => r.length)), out = new Uint8Array(W * cols * H * rows.length * 4);
  rows.forEach((row, ri) => row.forEach((f, ci) => {
    const img = frame(costume, f.pose, W, H, fx, fy, f.extra);
    for (let y = 0; y < H; y++) out.set(img.subarray(y * W * 4, (y + 1) * W * 4), ((ri * H + y) * W * cols + ci * W) * 4);
  }));
  return { w: W * cols, h: H * rows.length, rgba: out };
}
export function save(file, s) { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, encodePNG(s.w, s.h, s.rgba)); }
/** 확인용: 배경을 깔고 k배 확대 */
export function preview(s, k = 4, bg = [40, 36, 52]) {
  const W = s.w * k, H = s.h * k, o = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const j = (((y / k) | 0) * s.w + ((x / k) | 0)) * 4, d = (y * W + x) * 4, a = s.rgba[j + 3];
    if (a) { o[d] = s.rgba[j]; o[d + 1] = s.rgba[j + 1]; o[d + 2] = s.rgba[j + 2]; } else { o[d] = bg[0]; o[d + 1] = bg[1]; o[d + 2] = bg[2]; }
    o[d + 3] = 255;
  }
  return { w: W, h: H, rgba: o };
}
