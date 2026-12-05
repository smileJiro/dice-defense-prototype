// The character who acts: a real skeleton in 3D, drawn down to pixels the way Dead Cells makes its sprites. Bones have
// fixed lengths and hang from each other, pelvis to spine to chest to shoulders, so the body can twist, bend and turn round,
// and depth decides what's in front. A pose only says where the hands and feet should be and how the body is carrying
// itself; the solver works out every joint, and the renderer shades it into a few flat tones with one clean ink line.
//
// Coordinates: x right, y up, z towards the viewer, in pixels, the feet at the origin. Poses are in screen terms (y negative
// is up), as effects are. The character faces +x with his right side towards the viewer, so the right hand is the near one.
//
// A rendered pose also knows, for each of its pixels, which pixel of the standing character it came from (`src`). That
// is what lets an effect drawn on the standing body (frost, poison, a scan line) follow the body wherever it goes.

// hero-rig.mjs — pixelfx의 3D 골격 리그(src/core/rig.js, MIT · Copyright (c) 2026 Patch, Hugo Duprez)를 고쳐
// 옷 · 머리 · 투구 · 망토 · 로브 · 방패 · 지팡이 · 얼굴을 입힌 판. 재질마다 4단 명암(빛 → 그늘) + 하나의 잉크 외곽선.
// 쓰는 법: setCostume(c) 다음 posed(pose) — c는 costumes.mjs 참고. SC = 전체 배율(보스는 크게, 픽셀 밀도는 같음)
import { hex } from "./vendor/src/core/color.js";
import { DUMMY_PAL } from "./vendor/src/core/actor.js";

const PAL = Object.fromEntries(Object.entries(DUMMY_PAL).map(([k, v]) => [k, hex(v) >>> 0]));
const INK = hex("#1a1424") >>> 0, SEAM = PAL.J, MARK = PAL.m;
// plates and joints: lit to dark
const SHELL = [PAL.A, PAL.B, PAL.C, PAL.D], CORE = [PAL.E, PAL.F, PAL.G, PAL.G];
// ---- 재질: 빛 → 그늘 4단 (색상은 그늘로 갈수록 푸른·보라 쪽, 빛 쪽은 따뜻하게)
export const MATS = {
  skin: ["#ffdcb4", "#f2b48a", "#c97c62", "#8a4a4c"], skin_tan: ["#e8b088", "#c4835c", "#8e5444", "#5a3238"],
  goblin: ["#c8e07a", "#8cbc48", "#58883a", "#33573a"], orc: ["#b4c878", "#7c9a4c", "#4e6a3c", "#2e4232"],
  bone: ["#fffbe8", "#e2d8b2", "#aa9c7c", "#6a5e56"], demon: ["#ff7a8a", "#c8405e", "#86264c", "#4c1636"],
  hair_brown: ["#b8763e", "#8c4e2c", "#5e3226", "#3a1e22"], hair_blond: ["#fff0a0", "#ecc054", "#b88434", "#70502c"],
  hair_black: ["#5c5674", "#3e3854", "#2a253c", "#1a1628"], hair_white: ["#ffffff", "#d6dcee", "#9ea4c6", "#686a94"],
  hair_red: ["#ff925e", "#dc5430", "#9c3428", "#5e1e26"],
  steel: ["#f2f6ff", "#b6c2d8", "#7a87a6", "#4a5072"], steel_dark: ["#a2acc4", "#6c7492", "#474c6a", "#2a2c46"],
  gold: ["#fff2a6", "#f5c451", "#c08a30", "#7a5226"], bronze: ["#f0b070", "#c47c40", "#8a4e30", "#542e26"],
  red: ["#ff806e", "#dc4250", "#9c2a44", "#5c1a36"], crimson: ["#dc5064", "#a42c48", "#6c1c3c", "#3e122c"],
  blue: ["#8ccaff", "#4a88e2", "#2e56aa", "#1c2e6e"], navy: ["#6070b8", "#3c468a", "#272c60", "#18193c"],
  green: ["#a2e47e", "#58b252", "#2f7a48", "#1c4a38"], forest: ["#76aa64", "#46794a", "#2a5238", "#183226"],
  purple: ["#c890ff", "#8c58da", "#5c36a2", "#37226c"], violet: ["#9c8cff", "#6a5ad8", "#4438a0", "#28206a"],
  white: ["#ffffff", "#e6e6f2", "#b6b4ce", "#7c7a9a"], cream: ["#fff6dc", "#e8d6aa", "#b49e7c", "#7a6656"],
  black: ["#5e5474", "#3c3652", "#272339", "#17141f"], gray: ["#c4c6d4", "#9294a8", "#64667c", "#3e3e54"],
  leather: ["#cc8e5c", "#9c6238", "#6c402c", "#42261e"], leather_dark: ["#8e5e40", "#66422e", "#462c24", "#2a1a1a"],
  wood: ["#c48a54", "#94603a", "#64402c", "#3e2620"], teal: ["#80ecdc", "#3ab2aa", "#26787c", "#164652"],
  orange: ["#ffb464", "#f07c2c", "#b04a2a", "#6e2a22"], pink: ["#ffb0d4", "#e8709e", "#a84a7a", "#6a2e56"],
  stone: ["#bcb8c8", "#8c889c", "#5e5a70", "#3a3848"], wolf: ["#c4c6d2", "#8a8ca0", "#5c5e74", "#36364a"],
  rune_ice: ["#ffffff", "#c8f4ff", "#6fd0ff", "#3a8ae0", "emit"],
  fire: ["#ffffff", "#ffe08a", "#ffa040", "#e05a2a", "emit"], ice: ["#ffffff", "#c8f4ff", "#6fd0ff", "#3a8ae0", "emit"],
  holy: ["#ffffff", "#fff2b0", "#ffd06a", "#e0a040", "emit"], dark: ["#f4dcff", "#c28cff", "#8a4ae0", "#5a2aa0", "emit"],
  life: ["#ffffff", "#c8ffd8", "#6fefa0", "#2eb070", "emit"], time: ["#ffffff", "#ffd2f0", "#ff7fc4", "#c04a90", "emit"],
  eyeglow: ["#ffffff", "#ffe8a0", "#ffb040", "#e06020", "emit"], redglow: ["#ffffff", "#ffb0a0", "#ff5a4a", "#c02a3a", "emit"],
};
const MKEYS = Object.keys(MATS), MCOL = MKEYS.map((k) => MATS[k].slice(0, 4).map((h) => hex(h) >>> 0)), MEMIT = MKEYS.map((k) => MATS[k][4] === "emit");
const mid = (k) => { const i = MKEYS.indexOf(k); if (i < 0) throw new Error("재질 없음: " + k); return i; };
let CO = {}, SC = 1, curMat = -1;
const HS = () => CO.head || 1.35; // 머리 크기 배율 (원본 리그 머리는 작음 → 얼굴이 읽히게 키움)
/** 옷 입히기: 다음 posed() 부터 적용 (캐시는 옷마다 따로) */
export function setCostume(c) { CO = { ...(c || {}) }; if (CO.robe) { CO.pants = CO.robe; CO.shin = CO.robe; } SC = CO.scale || 1; CACHE.clear(); }
// 기본 부위 → 재질
function partMat(part) {
  const c = CO, top = c.top || "red";
  switch (part) {
    case 5: case 6: case 4: return c.skin || "skin";
    case 3: return c.chest || top; case 2: return c.waist || c.chest || top; case 1: return c.pelvis || c.pants || "leather";
    case 7: case 8: case 11: case 12: return c.sleeve || top;
    case 9: case 13: return c.fore || c.sleeve || top;
    case 10: case 14: return c.glove || c.skin || "skin";
    case 15: case 16: case 19: case 20: return c.pants || "leather";
    case 17: case 21: return c.shin || c.pants || "leather";
    case 18: case 22: return c.boots || "leather_dark";
  }
  return top;
}
const DEG = Math.PI / 180, W0 = 24, H0 = 38;

// ---- vectors and turns
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => mul(a, 1 / (len(a) || 1e-6));
const rotY = (t) => { const c = Math.cos(t), s = Math.sin(t); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
const rotZ = (t) => { const c = Math.cos(t), s = Math.sin(t); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
const mm = (A, B) => { const o = new Array(9); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c]; return o; };
const mv = (M, v) => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];
const tv = (M, v) => [M[0] * v[0] + M[3] * v[1] + M[6] * v[2], M[1] * v[0] + M[4] * v[1] + M[7] * v[2], M[2] * v[0] + M[5] * v[1] + M[8] * v[2]];
const clamp01 = (v) => Math.max(0, Math.min(1, v));

// ---- the body's measurements, in pixels
const M = {
  pelvis: 19.7, spine1: 2.8, spine2: 4.6, shoulderUp: 2.5, shoulderOut: 5.9, neckUp: 4.0, headUp: 3.1,
  hipDown: 1.1, hipOut: 2.8, thigh: 8.6, shin: 8.3, upper: 7.6, fore: 7.4, turn: 36 * DEG,
};
/** Standing easy, in screen terms: hands and feet are where they should end up, y negative is up. */
export const STAND = { lean: 0, crouch: 0, yaw: 0, fx: -3, fy: -15, bx: 5, by: -15, ffx: -2, ffy: -4, fbx: 3, fby: -4 };

// ---- solving a pose: from where the hands and feet should be, to every joint
function ik(a, target, L1, L2, pole) {
  let to = sub(target, a), d = len(to);
  const reach = L1 + L2 - 0.02;
  if (d > reach) { to = mul(to, reach / d); d = reach; }
  const u = unit(to), along = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - along * along));
  let v = sub(pole, mul(u, dot(pole, u)));
  v = len(v) < 1e-4 ? unit(cross(u, [0, 0, 1])) : unit(v);
  return { joint: add(a, add(mul(u, along), mul(v, h))), end: add(a, to), u, v };
}
function frame(t, R) {
  return { t, R };
}
// a frame along a bone: its local x runs down the bone
function boneFrame(a, b, pole) {
  const x = unit(sub(b, a));
  let y = sub(pole, mul(x, dot(pole, x)));
  y = len(y) < 1e-4 ? unit(cross(x, [0, 0, 1])) : unit(y);
  const z = cross(x, y);
  return frame(a, [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]);
}
const weaponOf = (name) => WEAPONS[name];

function solve(pose) {
  const q = { ...STAND, ...pose }, lean = q.lean, W = q.weapon && weaponOf(q.weapon), OW = q.offWeapon && weaponOf(q.offWeapon);
  const sa = q.sa ?? 0, wl = q.wl ?? 1, axisZ = Math.sqrt(Math.max(0, 1 - wl * wl)) * (q.wz ?? 1);
  const axis = [Math.cos(sa) * wl, -Math.sin(sa) * wl, axisZ], side = [-Math.sin(sa), -Math.cos(sa), 0];
  const two = !!(q.two && W), nearZ = q.fz ?? (two ? 3 : 4.5);
  // how the chest is turned follows the hands: a hand driving forward brings its shoulder round; one drawn back opens him up
  const fwd = (q.fx - STAND.fx) / 24, farFwd = two ? 0 : (q.bx - STAND.bx) / 22;
  let turn = M.turn + (fwd >= 0 ? -44 * DEG * Math.min(1, fwd) : 28 * DEG * Math.min(1, -fwd * 1.8));
  turn += (farFwd > 0 ? 34 * DEG * Math.min(1, farFwd) : 0) + (q.twist ?? 0) * 4 * DEG;
  if (q.turn !== undefined) turn = q.turn;
  const hipTurn = M.turn + (turn - M.turn) * 0.45, tilt = Math.atan2(lean, 13);
  const Rp = mm(rotZ(-tilt * 0.25), rotY(-hipTurn)), Rc = mm(rotZ(-tilt), rotY(-turn));
  // feet first: the pelvis sinks if that's what it takes for both legs to reach them
  const ankleN = [q.ffx, -q.ffy - 1.8, q.fzz ?? 2.4], ankleF = [q.fbx, -q.fby - 1.8, q.bzz ?? -2.4];
  let pelvis = [lean * 0.2, M.pelvis - q.crouch, 0];
  const hipAt = (s) => add(pelvis, mv(Rp, [0, -M.hipDown, s * M.hipOut]));
  const maxLeg = (M.thigh + M.shin) * 0.995;
  for (const [s, a] of [[1, ankleN], [-1, ankleF]]) {
    const h = hipAt(s), dx = h[0] - a[0], dz = h[2] - a[2], flat = dx * dx + dz * dz;
    if (flat < maxLeg * maxLeg) {
      const top = a[1] + Math.sqrt(maxLeg * maxLeg - flat);
      if (h[1] > top) pelvis = [pelvis[0], pelvis[1] - (h[1] - top), pelvis[2]];
    }
  }
  const waist = add(pelvis, [Math.sin(tilt * 0.45) * M.spine1, Math.cos(tilt * 0.45) * M.spine1, 0]);
  const chest = add(waist, [Math.sin(tilt) * M.spine2, Math.cos(tilt) * M.spine2, 0]);
  const neck = add(chest, mv(Rc, [0, M.neckUp, 0]));
  // the head keeps looking where he's going: it takes only part of the lean and part of the turn
  const headTurn = M.turn * 0.9 + (turn - M.turn) * 0.35, nod = tilt * 0.35 + (q.hy ?? 0) * 7 * DEG, roll = (q.hx ?? 0) * 7 * DEG;
  const Rh = mm(rotZ(-nod - roll), rotY(-headTurn));
  const head = add(neck, mv(Rh, [0.15, M.headUp * HS(), 0]));
  // the arms: shoulders reach a little towards a far hand
  const pick = (s, target) => {
    const base = add(chest, mv(Rc, [0, M.shoulderUp, s * M.shoulderOut])), to = sub(target, base), d = len(to);
    return add(base, mul(unit(to), Math.min(1.8, Math.max(0, d - 11) * 0.35)));
  };
  const nearT = [q.fx, -q.fy, nearZ];
  const farT = two ? [q.fx + axis[0] * W.two, -q.fy + axis[1] * W.two, nearZ + axis[2] * W.two] : [q.bx, -q.by, q.bz ?? (q.armsFront ? 5.5 : -4.5)];
  const sN = pick(1, nearT), sF = pick(-1, farT);
  const pole = (s, T, shoulder, hold) => {
    // elbows hang down and back; overhead they go out and forward
    const up = clamp01((T[1] - shoulder[1] + 2) / 10);
    const base = [-0.55 + up * 1.1, -1 + up * 0.9, s * (0.45 + up * 0.5)];
    if (!hold) return base;
    // holding something, the forearm wants to meet the handle side on: try round the circle, keep the best
    const u = unit(sub(T, shoulder));
    let best = base, score = Infinity;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, x = unit(cross(u, [0.3, 1, 0.2])), y = cross(u, x), v = add(mul(x, Math.cos(a)), mul(y, Math.sin(a)));
      const A = ik(shoulder, T, M.upper, M.fore, v), f = unit(sub(A.end, A.joint));
      const cost = Math.abs(dot(f, hold)) * 0.7 + (1 - dot(unit(base), v)) * 0.55;
      if (cost < score) { score = cost; best = v; }
    }
    return best;
  };
  const holdN = W ? (W.across ? side : axis) : null, holdF = two ? (W.across ? side : axis) : OW ? [Math.cos(q.sb ?? Math.PI), -Math.sin(q.sb ?? Math.PI), 0] : null;
  const armN = ik(sN, nearT, M.upper, M.fore, pole(1, nearT, sN, holdN)), armF = ik(sF, farT, M.upper, M.fore, pole(-1, farT, sF, holdF));
  // the legs: knees forward, a little out
  const kneePole = (s) => mv(Rp, [1, 0, s * 0.35]);
  const hipN = hipAt(1), hipF = hipAt(-1);
  const legN = ik(hipN, ankleN, M.thigh, M.shin, kneePole(1)), legF = ik(hipF, ankleF, M.thigh, M.shin, kneePole(-1));
  const footDir = (s) => { const t = hipTurn * 0.6 + s * 8 * DEG; return [Math.cos(t), 0, Math.sin(t)]; };
  const B = {
    pelvis: frame(pelvis, Rp), waist: frame(waist, mm(rotZ(-tilt * 0.6), rotY(-(turn + hipTurn) / 2))), chest: frame(chest, Rc), head: frame(head, Rh), neck: frame(neck, Rh),
    upperN: boneFrame(sN, armN.joint, armN.v), foreN: boneFrame(armN.joint, armN.end, armN.v), upperF: boneFrame(sF, armF.joint, armF.v), foreF: boneFrame(armF.joint, armF.end, armF.v),
    thighN: boneFrame(hipN, legN.joint, legN.v), shinN: boneFrame(legN.joint, legN.end, legN.v), thighF: boneFrame(hipF, legF.joint, legF.v), shinF: boneFrame(legF.joint, legF.end, legF.v),
  };
  B.footN = frame(legN.end, mm(rotY(-Math.atan2(footDir(1)[2], footDir(1)[0])), rotZ(q.toeF ? -55 * DEG : 0)));
  B.footF = frame(legF.end, mm(rotY(-Math.atan2(footDir(-1)[2], footDir(-1)[0])), rotZ(q.toeB ? -55 * DEG : 0)));
  return { B, W, OW, q, axis, side, armN, armF, legN, legF, sN, sF, hipN, hipF, turn };
}

// ---- drawing: every part goes through one depth buffer
const BW = 300, BH = 240, OX = 150, OY = 180; // the scratch grid, big enough for a raised scythe; feet at (OX, OY)
const Zb = new Float32Array(BW * BH), Tone = new Float32Array(BW * BH), Part = new Int8Array(BW * BH), Mat = new Int8Array(BW * BH), MId = new Int16Array(BW * BH), Fr = new Int8Array(BW * BH), LX = new Float32Array(BW * BH), LY = new Float32Array(BW * BH), Col = new Uint32Array(BW * BH);
const touched = [];
const LIGHT = unit([-0.55, 0.72, 0.5]);
let clipBody = false, clipWeapon = false, curFrameIndex = 0, curDim = 0, onlyPart = 0;
const FRAME_IDS = ["pelvis", "waist", "chest", "head", "neck", "upperN", "foreN", "upperF", "foreF", "thighN", "shinN", "thighF", "shinF", "footN", "footF"];
function plot(i, z, tone, part, mat, wx, wy, color) {
  if (onlyPart && part !== onlyPart) return;
  if (Part[i] === 0) touched.push(i);
  else if (z <= Zb[i]) return;
  Zb[i] = z;
  Tone[i] = tone;
  Part[i] = part;
  Mat[i] = mat;
  MId[i] = mat === 2 ? -1 : curMat >= 0 ? curMat : mid(partMat(part));
  Fr[i] = curFrameIndex;
  LX[i] = wx;
  LY[i] = wy;
  Col[i] = color;
}
function sphere(c, r, part, mat) {
  c = mul(c, SC); r *= SC;
  const x0 = Math.floor(c[0] - r), x1 = Math.ceil(c[0] + r), y0 = Math.floor(c[1] - r), y1 = Math.ceil(c[1] + r);
  for (let wy = y0; wy <= y1; wy++)
    for (let wx = x0; wx <= x1; wx++) {
      const dx = wx - c[0], dy = wy - c[1], d2 = dx * dx + dy * dy;
      if (d2 > r * r || (clipBody && wy < 1.5)) continue;
      const dz = Math.sqrt(r * r - d2), n = [dx / r, dy / r, dz / r], i = (OY - wy) * BW + (OX + wx);
      plot(i, c[2] + dz, dot(n, LIGHT), part, mat, wx, wy, 0);
    }
}
function sweep(a, b, ra, rb, part, mat, bulge = 0) {
  const n = Math.max(2, Math.ceil(len(sub(b, a)) / 0.4));
  for (let k = 0; k <= n; k++) {
    const u = k / n;
    sphere(add(a, mul(sub(b, a), u)), ra + (rb - ra) * u + bulge * Math.sin(u * Math.PI), part, mat);
  }
}
// an ellipsoid with radii r along the axes of frame R, seen along z
function ellipsoid(c, R, r, part, mat, keep) {
  c = mul(c, SC); r = mul(r, SC);
  const big = Math.max(r[0], r[1], r[2]), x0 = Math.floor(c[0] - big), x1 = Math.ceil(c[0] + big), y0 = Math.floor(c[1] - big), y1 = Math.ceil(c[1] + big);
  const Rt = [R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]], D = [1 / (r[0] * r[0]), 1 / (r[1] * r[1]), 1 / (r[2] * r[2])];
  // A = R diag(D) R^T
  const A = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) A[i * 3 + j] = R[i * 3] * D[0] * R[j * 3] + R[i * 3 + 1] * D[1] * R[j * 3 + 1] + R[i * 3 + 2] * D[2] * R[j * 3 + 2];
  void Rt;
  for (let wy = y0; wy <= y1; wy++)
    for (let wx = x0; wx <= x1; wx++) {
      if (clipBody && wy < 1.5) continue;
      const dx = wx - c[0], dy = wy - c[1];
      const qa = A[8], qb = 2 * (A[2] * dx + A[5] * dy), qc = A[0] * dx * dx + 2 * A[1] * dx * dy + A[4] * dy * dy - 1, disc = qb * qb - 4 * qa * qc;
      if (disc < 0) continue;
      const dz = (-qb + Math.sqrt(disc)) / (2 * qa);
      if (keep && !keep(tv(R, [dx / SC, dy / SC, dz / SC]))) continue;
      const n = unit([A[0] * dx + A[1] * dy + A[2] * dz, A[3] * dx + A[4] * dy + A[5] * dz, A[6] * dx + A[7] * dy + A[8] * dz]);
      plot((OY - wy) * BW + (OX + wx), c[2] + dz, dot(n, LIGHT), part, mat, wx, wy, 0);
    }
}
// parts: each has its own number, so edges between them can be seen
const PART = { pelvis: 1, waist: 2, chest: 3, neck: 4, head: 5, face: 6, upperN: 7, elbowN: 8, foreN: 9, handN: 10, upperF: 11, elbowF: 12, foreF: 13, handF: 14, thighN: 15, kneeN: 16, shinN: 17, footN: 18, thighF: 19, kneeF: 20, shinF: 21, footF: 22, weapon: 23, offWeapon: 24,
  hair: 30, helm: 31, hat: 32, robe: 33, cape: 34, padN: 35, padF: 36, belt: 37, shield: 38, orb: 39, crest: 40, beard: 41, tail: 42, wing: 43, extra: 44, horn: 45, skirt: 46, scarf: 47, book: 48, visor: 49 };

// ---- 옷 · 머리 · 장비 (도형을 같은 깊이 버퍼로 — 앞뒤가 저절로 맞음)
const withMat = (k, f) => { const prev = curMat; curMat = mid(k); f(); curMat = prev; };
function drawCostume(S) {
  const c = CO, { B, armN, armF, legN, legF, sN, sF } = S, at = (f, v) => add(f.t, mv(f.R, v));
  const H = B.head, CH = B.chest, PV = B.pelvis, hs = HS();
  const atH = (v) => at(H, mul(v, hs));
  const hE = (v, r, part, keep) => ellipsoid(atH(v), H.R, mul(r, hs), part, 0, keep ? (l) => keep(mul(l, 1 / hs)) : undefined);
  const hS = (a, b, r1, r2, part, bulge = 0) => sweep(atH(a), atH(b), r1 * hs, r2 * hs, part, 0, bulge * hs);
  const hP = (v, r, part) => sphere(atH(v), r * hs, part, 0);
  curFrameIndex = FRAME_IDS.indexOf("head");
  // 머리카락: 뒤·위를 덮고, 앞머리. 얼굴(앞 아래)은 비워 둠
  if (c.hair && (!c.helm || ["crown", "circlet", "bandana"].includes(c.helm))) withMat(c.hair, () => {
    const st = c.hairStyle || "short";
    hE([-0.55, 0.75, 0], [3.25, 3.15, 3.15], PART.hair, (l) => !(l[0] > 0.4 && l[1] < 0.2));
    hE([1.3, 1.9, 0.2], [2.1, 1.25, 2.6], PART.hair);            // 앞머리
    if (st === "long") hS([-2.2, 0.5, 0], [-3.0, -6.5, 0], 2.6, 2.0, PART.hair);
    if (st === "pony") { hP([-3.2, 1.6, 0], 1.4, PART.hair); hS([-3.6, 1.2, 0], [-5.2, -4, 0], 1.2, 0.6, PART.hair); }
    if (st === "spiky") for (const [x, y, z] of [[-2.5, 3.2, 1.2], [-0.4, 3.9, -0.5], [1.6, 3.4, 0.8], [-3.4, 1.4, -1]]) hS([x * 0.6, y * 0.6, z], [x * 1.25, y * 1.15, z], 1.3, 0.3, PART.hair);
    if (st === "mohawk") hS([1.8, 3.0, 0], [-3.4, 2.6, 0], 1.3, 1.0, PART.hair, 1.5);
    if (st === "bob") hE([-0.6, -0.6, 0], [3.3, 2.6, 3.5], PART.hair, (l) => l[0] < 0.8);
  });
  if (c.beard) withMat(c.beard, () => hE([1.4, -2.2, 0], [2.0, 1.8, 2.2], PART.beard, (l) => l[0] > -0.5));
  // 투구 · 두건 · 모자
  const hg = c.helm;
  if (hg) withMat(c.helmMat || "steel", () => {
    if (hg === "open") hE([-0.3, 0.55, 0], [3.5, 3.4, 3.45], PART.helm, (l) => !(l[0] > 0.6 && l[1] < 0.9));
    if (hg === "great") hE([0.15, 0.1, 0], [3.6, 3.9, 3.55], PART.helm);
    if (hg === "hood") { hE([-0.5, 0.5, 0], [3.7, 3.6, 3.6], PART.helm, (l) => !(l[0] > 0.3 && l[1] < 1.2 && l[1] > -3.4)); sweep(atH([-2.6, -1.5, 0]), at(CH, [-2.8, 1.5, 0]), 2.6, 3.0, PART.helm, 0); }
    if (hg === "cowl") { hE([-0.4, 0.6, 0], [3.8, 3.7, 3.7], PART.helm, (l) => !(l[0] > 0.9 && l[1] < 1.0 && l[1] > -3.4)); }
    if (hg === "wizard") {
      hE([-0.3, 2.3, 0], [5.6, 0.75, 5.0], PART.hat);
      hS([-0.6, 2.6, 0], [-3.2, 9.5, 0], 3.3, 0.45, PART.hat);
      hE([-0.3, 0.7, 0], [3.2, 2.2, 3.2], PART.hat, (l) => l[0] < 0.6 || l[1] > 1.2);
    }
    if (hg === "mitre") { hE([-0.3, 0.9, 0], [3.2, 2.6, 3.2], PART.hat, (l) => !(l[0] > 0.6 && l[1] < 0.6)); hS([-0.4, 2.2, 0], [-0.8, 8.0, 0], 3.0, 1.0, PART.hat); }
    if (hg === "crown" || hg === "circlet") hE([-0.2, 2.0, 0], [3.4, hg === "crown" ? 1.1 : 0.55, 3.4], PART.helm);
    if (hg === "bandana") hE([-0.4, 1.6, 0], [3.4, 1.4, 3.35], PART.helm);
  });
  if (hg === "crown") withMat("gold", () => { for (const a of [-1.2, 0, 1.2]) hP([1.2 * Math.cos(a) * 1.1, 3.6, 2.6 * Math.sin(a)], 0.8, PART.crest); });
  if (c.horns) withMat(c.horns, () => { for (const z of [1.9, -1.9]) { hS([-0.2, 2.4, z], [-1.4, 5.4, z * 1.5], 1.0, 0.6, PART.horn); hS([-1.4, 5.4, z * 1.5], [-0.4, 7.6, z * 1.6], 0.6, 0.2, PART.horn); } });
  if (c.plume) withMat(c.plume, () => hS([-0.2, 3.6, 0], [-4.2, 3.6, 0], 1.2, 0.7, PART.crest, 0.6));
  if (c.ears) withMat(c.skin || "goblin", () => { for (const z of [2.6, -2.6]) hS([-0.6, 0.6, z], [-2.8, 2.2, z * 1.9], 1.0, 0.3, PART.horn); });
  if (c.halo) withMat(c.halo, () => { for (let a = 0; a < Math.PI * 2; a += 0.25) hP([-0.4 + Math.cos(a) * 3.2, 5.2, Math.sin(a) * 3.2], 0.45, PART.crest); });
  // 몸 장비
  curFrameIndex = FRAME_IDS.indexOf("chest");
  if (c.pads) withMat(c.pads, () => { sphere(add(sN, [0, 0.4, 0.6]), 2.9, PART.padN, 0); sphere(add(sF, [0, 0.4, -0.6]), 2.6, PART.padF, 0); });
  if (c.belt) withMat(c.belt, () => ellipsoid(at(B.waist, [0, -0.6, 0]), B.waist.R, [3.4, 0.95, 4.4], PART.belt, 0));
  if (c.scarf) withMat(c.scarf, () => { ellipsoid(at(CH, [0, 3.4, 0]), CH.R, [2.6, 1.3, 3.6], PART.scarf, 0); sweep(at(CH, [-2.6, 3.4, 0]), at(CH, [-6.5, 1.0 - (c.scarfSway || 0), -1]), 1.4, 0.9, PART.scarf, 0); });
  // 로브 (발목까지): 허리에서 두 발목 사이로 넓어지는 원뿔
  if (c.robe) withMat(c.robe, () => {
    const a1 = legN.end, a2 = legF.end, bot = [(a1[0] + a2[0]) / 2, 1.4, (a1[2] + a2[2]) / 2], spread = Math.abs(a1[0] - a2[0]) / 2;
    sweep(at(B.waist, [0, 0.4, 0]), bot, 3.6, Math.max(6.0, spread + 4.2), PART.robe, 0);
  });
  if (c.skirt) withMat(c.skirt, () => sweep(at(PV, [0, 1.2, 0]), at(PV, [0.4, -5.0, 0]), 3.6, 5.0, PART.skirt, 0));
  // 망토: 목 뒤에서 종아리까지, 뒤로 휘날림
  if (c.cape) withMat(c.cape, () => {
    const top = at(CH, [-2.6, 3.0, 0]), sway = c.capeSway || 0, bot = add(at(PV, [-3.4, 0, 0]), [-2.5 - sway, -(c.capeLong ? 15 : 11) + Math.abs(sway) * 0.3, 0]);
    for (let u = 0; u <= 1.001; u += 0.08) { const p = add(top, mul(sub(bot, top), u)); ellipsoid(add(p, [-u * u * 1.5, 0, 0]), CH.R, [1.0, 1.6, 3.6 + u * 2.4], PART.cape, 0); }
  });
  // 방패 (먼 손, 몸 앞)
  if (c.shield) withMat(c.shield, () => {
    const h = armF.end, ctr = [h[0] + 1.2, h[1] + 0.5, Math.max(h[2], 1.5) + 2.6], I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    const big = c.shieldKind === "tower" ? [4.2, 7.2, 1.0] : c.shieldKind === "kite" ? [4.0, 5.8, 1.0] : [4.6, 4.6, 1.0];
    ellipsoid(ctr, I, big, PART.shield, 0, c.shieldKind === "round" ? null : (l) => l[1] > -big[1] + Math.abs(l[0]) * 0.9);
    if (c.shieldTrim) withMat(c.shieldTrim, () => { ellipsoid(add(ctr, [0, 0.6, 1.0]), I, [1.0, big[1] * 0.6, 0.4], PART.crest, 0); ellipsoid(add(ctr, [0, 1.6, 1.0]), I, [big[0] * 0.55, 0.9, 0.4], PART.crest, 0); });
  });
  if (c.book) withMat(c.book, () => { const h = armF.end, I = [1, 0, 0, 0, 1, 0, 0, 0, 1]; ellipsoid([h[0] + 1.5, h[1] + 1, Math.max(h[2], 1) + 2], I, [2.6, 3.2, 0.9], PART.book, 0); withMat("cream", () => ellipsoid([h[0] + 2.2, h[1] + 1, Math.max(h[2], 1) + 2.6], I, [1.7, 2.6, 0.5], PART.extra, 0)); });
  if (c.tail) withMat(c.tail, () => sweep(at(PV, [-2.8, 0, 0]), at(PV, [-9, c.tailUp || -2, 0]), 2.0, 0.8, PART.tail, 0, 0.8));
  // 골렘 장식: 어깨·머리 위 이끼 덩이, 가슴의 빛나는 룬 틈
  if (c.moss) withMat(c.moss, () => { for (const [p, r] of [[add(sN, [-0.6, 2.4, 0.8]), 1.6], [add(sN, [1.2, 2.0, 1.6]), 1.1], [add(sF, [-0.4, 2.4, -0.6]), 1.4], [at(B.head, [-0.6, 2.6, 0.4]), 1.3], [at(CH, [-2.6, 3.6, 1.6]), 1.2]]) sphere(p, r, PART.extra, 0); });
  if (c.runes) withMat(c.runes, () => { for (const [a, b] of [[[1.6, 2.4, 3.0], [2.8, 0.6, 3.4]], [[2.8, 0.6, 3.4], [2.0, -1.6, 3.6]], [[2.2, 1.0, -2.0], [3.2, -0.4, -1.4]]]) sweep(at(CH, a), at(CH, b), 0.45, 0.45, PART.crest, 0); });
  if (c.wings) withMat(c.wings, () => { for (const z of [-1, 1]) { const b0 = at(CH, [-2.8, 2.5, z * 1.5]); sweep(b0, add(b0, [-6, 7, z * 1.5]), 1.0, 0.6, PART.wing, 0); ellipsoid(add(b0, [-4.5, 3.5, z * 1.5]), CH.R, [3.5, 4.5, 0.6], PART.wing, 0); } });
}
const useFrame = (name) => { curFrameIndex = FRAME_IDS.indexOf(name); };

function drawBody(S) {
  const { B, armN, armF, legN, legF, sN, sF, hipN, hipF, turn } = S, F_ = (name) => B[name], K = CO.bulk || 1;   // K: 몸집 (골렘처럼 육중하게)
  useFrame("pelvis");
  ellipsoid(add(F_("pelvis").t, mv(F_("pelvis").R, [0, -0.2, 0])), F_("pelvis").R, mul([2.9, 2.6, 4.2], K), PART.pelvis, 0);
  useFrame("waist");
  sweep(F_("pelvis").t, F_("chest").t, 3 * K, 3.3 * K, PART.waist, 1);
  useFrame("chest");
  ellipsoid(add(F_("chest").t, mv(F_("chest").R, [0.2, 0.9, 0])), F_("chest").R, [3.4 * K, 4.2 * (1 + (K - 1) * 0.6), 5.5 * K], PART.chest, 0);
  useFrame("neck");
  sweep(F_("neck").t, add(F_("neck").t, mv(F_("head").R, [0, 1.6, 0])), 1.25, 1.15, PART.neck, 1);
  useFrame("head");
  const hs = HS();
  ellipsoid(F_("head").t, F_("head").R, mul([3, 3.3, 2.8], hs), PART.head, 0);
  ellipsoid(add(F_("head").t, mv(F_("head").R, mul([0.85, -0.45, 0], hs))), F_("head").R, mul([2.4, 2.7, 2.35], hs), PART.face, 0);
  const arm = (far, A, sh, up, el, fo, ha, nameU, nameF) => {
    curDim = far ? 1 : 0;
    useFrame(nameU);
    sphere(sh, 2.5 * K, up, 0);
    sweep(sh, A.joint, 2.1 * K, 1.6 * K, up, 0);
    sphere(A.joint, 1.45 * K, el, 1);
    useFrame(nameF);
    sweep(A.joint, A.end, 1.6 * K, 1.4 * K * K, fo, 0, 0.15);
    sphere(A.end, 1.9 * K * K, ha, 0);
    curDim = 0;
  };
  arm(false, armN, sN, PART.upperN, PART.elbowN, PART.foreN, PART.handN, "upperN", "foreN");
  arm(true, armF, sF, PART.upperF, PART.elbowF, PART.foreF, PART.handF, "upperF", "foreF");
  const leg = (far, L, hip, th, kn, sh, fo, nameT, nameS, nameFt) => {
    if (!CO.robe) {   // 로브 안의 다리는 그리지 않음 (발끝만)
      useFrame(nameT);
      sweep(hip, L.joint, 3.2 * K, 2.2 * K, th, 0);
      sphere(L.joint, 1.9 * K, kn, 1);
      useFrame(nameS);
      sweep(L.joint, L.end, 2.15 * K, 1.4 * K * K, sh, 0, 0.4);
    }
    useFrame(nameFt);
    const R = F_(nameFt).R, a = F_(nameFt).t;
    sweep(add(a, mv(R, [-1.5, -0.6, 0])), add(a, mv(R, [4.6, -1.1, 0])), 1.7, 1.25, fo, 0);
  };
  leg(false, legN, hipN, PART.thighN, PART.kneeN, PART.shinN, PART.footN, "thighN", "shinN", "footN");
  leg(true, legF, hipF, PART.thighF, PART.kneeF, PART.shinF, PART.footF, "thighF", "shinF", "footF");
  void turn;
  drawCostume(S);
}

// ---- what they hold: drawn along the handle from the fist, through the same depth buffer
function along(H, axis, side, part) {
  const n = cross(axis, side);
  const T = (i, k, c, lift = 0) => {
    const WS = CO.wscale || 1, x = (H[0] + (axis[0] * i + side[0] * k + n[0] * lift) * WS) * SC, y = (H[1] + (axis[1] * i + side[1] * k + n[1] * lift) * WS) * SC, z = (H[2] + (axis[2] * i + side[2] * k + n[2] * lift) * WS) * SC;
    const wx = Math.round(x), wy = Math.round(y);
    if (clipWeapon && wy < 0) return;
    const idx = (OY - wy) * BW + (OX + wx);
    if (idx < 0 || idx >= BW * BH) return;
    curFrameIndex = -1;
    plot(idx, z + 0.05, 2, part, 2, wx, wy, c);
    if (SC * 0.4 > 1) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1]]) { const j = idx + dx - dy * BW; if (j >= 0 && j < BW * BH) plot(j, z + 0.05, 2, part, 2, wx + dx, wy + dy, c); }
  };
  T.at = (i, k) => { const WS = CO.wscale || 1; return [H[0] + (axis[0] * i + side[0] * k) * WS, H[1] + (axis[1] * i + side[1] * k) * WS, H[2] + (axis[2] * i + side[2] * k) * WS]; };
  return T;
}
const STEEL = Object.fromEntries(Object.entries({ hi: "#ffffff", a: "#e8edf6", b: "#a4afc6", d: "#68748f", gold: "#ffd84a", goldD: "#b8862a", grip: "#7a3a2a", gripD: "#4a2018", wood: "#8a5a32", woodD: "#5a3820", dark: "#3a3448", darkD: "#262033", olive: "#58663f", oliveA: "#7d8c58", oliveD: "#3a4529" }).map(([k, v]) => [k, hex(v) >>> 0]));
function blade(T, from, length, w) {
  for (let i = from; i <= from + length + 0.01; i += 0.4) {
    const r = i - from, wd = r > length - 5 ? Math.max(0, ((length - r) / 5) * w) : w;
    for (let k = -wd; k <= wd + 0.01; k += 0.4) T(i, k, k < -w * 0.4 ? STEEL.hi : k > w * 0.4 ? STEEL.d : STEEL.a);
  }
}
const haft = (T, from, to, a, d, r = 0.8) => {
  for (let i = from; i <= to; i += 0.4) for (let k = -r; k <= r + 0.01; k += 0.4) T(i, k, k > 0.1 ? d : a);
};
export const WEAPONS = {
  // the fist is at i = 0; `two` is where the other hand goes; `across`: the handle lies across the weapon's length
  sword: { two: -4.4, draw(T, q) {
    const end = q.two ? -6.5 : -2.6;
    haft(T, end, 2.2, STEEL.grip, STEEL.gripD);
    for (let k = -1.4; k <= 1.4; k += 0.4) T(end - 0.4, k, STEEL.gold);
    for (let k = -4.6; k <= 4.6; k += 0.4) (T(2.6, k, Math.abs(k) > 3.8 ? STEEL.goldD : STEEL.gold), T(3, k, STEEL.goldD));
    blade(T, 3.2, 25, 2.2);
  } },
  greatsword: { two: -4.8, draw(T) {
    haft(T, -7.2, 2.2, STEEL.grip, STEEL.gripD);
    for (let k = -1.8; k <= 1.8; k += 0.4) T(-7.6, k, STEEL.gold);
    for (let k = -6.6; k <= 6.6; k += 0.4) (T(2.6, k, Math.abs(k) > 5.6 ? STEEL.goldD : STEEL.gold), T(3, k, STEEL.goldD));
    blade(T, 3.2, 31, 3);
    for (let i = 4; i <= 28; i += 0.4) T(i, 0, STEEL.b);
  } },
  dagger: { draw(T) {
    haft(T, -2.4, 1.8, STEEL.grip, STEEL.gripD);
    for (let k = -2.6; k <= 2.6; k += 0.4) T(2.2, k, STEEL.goldD);
    blade(T, 2.6, 10, 1.3);
  } },
  spear: { two: -12, draw(T) {
    haft(T, -18, 36, STEEL.wood, STEEL.woodD, 0.5);
    blade(T, 36, 11, 2);
    for (let k = -2.4; k <= 2.4; k += 0.4) T(36, k, STEEL.goldD);
  } },
  hammer: { two: -7, draw(T) {
    for (const lift of [-0.8, 0, 0.8]) for (let i = -10; i <= 18; i += 0.4) for (let k = -0.8; k <= 0.81; k += 0.4) T(i, k, k > 0.1 ? STEEL.woodD : STEEL.wood, lift);
    // the head is a block: its two faces, and the steel between them
    for (let i = 18; i <= 28; i += 0.4) for (let k = -9; k <= 9; k += 0.4) {
      const face = Math.abs(k) > 7.4 ? (k < 0 ? STEEL.a : STEEL.d) : i < 20 ? STEEL.hi : i > 26.4 ? STEEL.d : Math.abs(k) < 2 ? STEEL.gold : STEEL.b;
      T(i, k, face, 4.5);
      T(i, k, face, -4.5);
      if (i < 18.4 || i > 27.6 || Math.abs(k) > 8.6) for (let l = -4; l <= 4; l += 0.4) T(i, k, k < 0 ? STEEL.a : i > 27.6 ? STEEL.d : STEEL.b, l);
    }
  } },
  scythe: { two: -11, draw(T) {
    haft(T, -16, 31, STEEL.dark, STEEL.darkD, 0.5);
    for (let j = 0; j <= 28; j += 0.4) {
      const u = j / 28, w = 3.2 * (1 - u) + 0.3, b = 31.5 - u * u * 12;
      for (let k = -w; k <= w; k += 0.4) T(b + k, j + 0.8, k > w * 0.3 ? STEEL.hi : k < -w * 0.4 ? STEEL.d : STEEL.b);
    }
  } },
  claw: { draw(T) {
    for (const q0 of [-2.4, 0, 2.4])
      for (let i = 2; i <= 9.5; i += 0.4) {
        const u = (i - 2) / 7.5, k = q0 + u * u * 1.8;
        T(i, k, u > 0.55 ? STEEL.hi : STEEL.a);
        if (u < 0.6) T(i, k + 0.8, STEEL.d);
      }
  } },
  bow: { across: true, draw(T, q, off) {
    for (let u = -1; u <= 1.001; u += 0.025) {
      const k = u * 17, i = 6 * (1 - u * u) - 1;
      T(i, k, Math.abs(u) > 0.85 ? STEEL.goldD : STEEL.wood);
      T(i + 0.8, k, STEEL.woodD);
    }
    const tipA = T.at(-1, -17), tipB = T.at(-1, 17), mid = q.pull ? off : T.at(-1, 0);
    const line = (A, B, c) => {
      const n = Math.max(2, Math.ceil(len(sub(B, A)) / 0.4)), Z = STEEL.a;
      for (let k = 0; k <= n; k++) {
        const P = mul(add(A, mul(sub(B, A), k / n)), SC), wx = Math.round(P[0]), wy = Math.round(P[1]), idx = (OY - wy) * BW + (OX + wx);
        curFrameIndex = -1;
        plot(idx, P[2] + 0.05, 2, PART.weapon, 2, wx, wy, c ?? Z);
      }
    };
    line(tipA, mid);
    line(tipB, mid);
    if (q.nocked) {
      const nock = mid, tip = T.at(13, 0);
      line(nock, tip, STEEL.wood);
      for (let i = 9; i <= 13; i += 0.4) for (let k = -(13 - i) * 0.45; k <= (13 - i) * 0.45; k += 0.4) T(i, k, STEEL.hi);
    }
  } },
  pistol: { across: true, draw(T) {
    for (let i = -1; i <= 9.5; i += 0.4) for (let k = -4.2; k <= -2.4; k += 0.4) T(i, k, k < -3.6 ? STEEL.a : k > -2.9 ? STEEL.d : STEEL.b);
    for (let i = -1.2; i <= 1.2; i += 0.4) for (let k = -2.4; k <= 2.4; k += 0.4) T(i, k, STEEL.gripD);
    T(9, -4.6, STEEL.hi);
  } },
  launcher: { two: -9, draw(T) {
    for (let i = -14; i <= 22; i += 0.4) for (let k = -6; k <= -1; k += 0.4) T(i, k, k < -4.8 ? STEEL.oliveA : k > -2.2 ? STEEL.oliveD : Math.abs(i - 3) < 1.4 ? STEEL.gold : STEEL.olive);
    for (let k = -6.8; k <= -0.2; k += 0.4) (T(22.4, k, STEEL.b), T(-14.4, k, STEEL.d));
  } },
  staff: { two: -6, draw(T, q) {
    haft(T, -16, 22, q.haft ? hex(MATS[q.haft][1]) >>> 0 : STEEL.wood, q.haft ? hex(MATS[q.haft][2]) >>> 0 : STEEL.woodD, 0.6);
    const top = q.staffTop || "orb";
    if (top === "claw") for (const k of [-1, 1]) for (let i = 20; i <= 26; i += 0.4) T(i, k * (1.6 + Math.sin((i - 20) / 6 * Math.PI) * 1.6), STEEL.gold);
    if (top === "cross") { for (let i = 20; i <= 30; i += 0.4) (T(i, -0.6, STEEL.gold), T(i, 0.6, STEEL.goldD)); for (let k = -4; k <= 4; k += 0.4) (T(26, k, STEEL.gold), T(26.4, k, STEEL.goldD)); }
    if (top === "ring") for (let a = 0; a < Math.PI * 2; a += 0.12) T(25 + Math.cos(a) * 3.6, Math.sin(a) * 3.6, a > 1 && a < 4 ? STEEL.goldD : STEEL.gold);
    if (top === "hourglass") for (let i = 21; i <= 29; i += 0.4) for (let k = -3; k <= 3; k += 0.4) if (Math.abs(k) >= Math.abs(i - 25) * 0.7 - 0.2 && Math.abs(Math.abs(k) - Math.abs(i - 25) * 0.7) < 0.5) T(i, k, STEEL.gold);
    if (top === "leaf") for (const k of [-1, 1]) for (let i = 19; i <= 27; i += 0.4) T(i, k * Math.sin((i - 19) / 8 * Math.PI) * 3, hex(MATS.green[1]) >>> 0);
    if (q.orb && top !== "cross") { const o = T.at(top === "ring" ? 25 : 24.5, 0); withMat(q.orb, () => sphere(o, q.orbR || 2.4, PART.orb, 0)); }
  } },
  wand: { draw(T, q) { haft(T, -2, 10, STEEL.wood, STEEL.woodD, 0.5); if (q.orb) withMat(q.orb, () => sphere(T.at(11.5, 0), 1.5, PART.orb, 0)); } },
  mace: { two: -5, draw(T, q) {
    haft(T, -3, 12, STEEL.grip, STEEL.gripD, 0.6);
    withMat(q.maceMat || "steel", () => sphere(T.at(14.5, 0), 3.2, PART.weapon + 21, 0));
    for (const k of [-4, 4]) for (let i = 13; i <= 16; i += 0.4) T(i, k * 0.9, STEEL.d);
  } },
  axe: { two: -6, draw(T, q) {
    haft(T, -6, 20, STEEL.wood, STEEL.woodD, 0.7);
    const big = q.bigAxe ? 1.45 : 1;
    for (let i = 12; i <= 12 + 9 * big; i += 0.4) { const u = (i - 12) / (9 * big), w = (3 + Math.sin(u * Math.PI) * 4.5) * big; for (let k = 0.4; k <= w; k += 0.4) T(i, k, k > w - 1.2 ? STEEL.hi : u < 0.15 || u > 0.88 ? STEEL.d : STEEL.b); }
    if (q.bigAxe) for (let i = 13; i <= 22; i += 0.4) { const u = (i - 13) / 9, w = (2 + Math.sin(u * Math.PI) * 3); for (let k = -0.4; k >= -w; k -= 0.4) T(i, k, k < -w + 1 ? STEEL.a : STEEL.d); }
  } },
  crossbow: { across: true, draw(T) {
    for (let i = -6; i <= 12; i += 0.4) for (let k = -1.2; k <= 1.2; k += 0.4) T(k * 0.5 + 2, i - 3, k > 0 ? STEEL.woodD : STEEL.wood);
    for (let u = -1; u <= 1.001; u += 0.04) T(8 - Math.abs(u) * 3, u * 9 - 0.5, Math.abs(u) > 0.8 ? STEEL.d : STEEL.b);
    for (let u = -1; u <= 1.001; u += 0.04) T(5 + 0.0 * u, u * 8 - 0.5, STEEL.a);
    for (let i = 4; i <= 12; i += 0.4) T(i, -0.5, i > 10.5 ? STEEL.hi : STEEL.wood);
  } },
  handle: { draw(T) {
    haft(T, -2.6, 6, STEEL.grip, STEEL.gripD);
    for (let k = -1.6; k <= 1.6; k += 0.4) (T(-3, k, STEEL.gold), T(6.4, k, STEEL.gold));
  } },
};

// ---- flat tones, seams, and one clean ink line
function finish(S, restFrames) {
  const dim = (part) => part >= PART.upperF && part <= PART.handF ? 1 : part >= PART.thighF && part <= PART.footF ? 1 : 0;
  const toneOf = (v, part) => {
    let t = v > 0.8 ? 0 : v > 0.42 ? 1 : v > 0.08 ? 2 : 3;
    t = Math.min(3, t + dim(part));
    return t;
  };
  const tones = new Map();
  for (const i of touched) tones.set(i, toneOf(Tone[i], Part[i]));
  // a lone pixel of a tone, with no neighbour like it on the same part, takes its neighbours' tone
  for (const i of touched) {
    if (Mat[i] === 2) continue;
    const t = tones.get(i), votes = [0, 0, 0, 0];
    let same = false;
    for (const d of [-1, 1, -BW, BW]) {
      const j = i + d;
      if (Part[j] !== Part[i] || !tones.has(j)) continue;
      const u = tones.get(j);
      votes[u]++;
      if (u === t) same = true;
    }
    if (!same && votes.some((v) => v > 0)) tones.set(i, votes.indexOf(Math.max(...votes)));
  }
  for (const i of touched) {
    if (Mat[i] === 2) continue;
    const m = MId[i]; let t = tones.get(i);
    if (Part[i] === PART.face) t = Math.min(t, 1);   // 얼굴은 밝게 평평하게 — 눈이 묻히지 않게
    if (m < 0) { Col[i] = (Mat[i] === 1 ? CORE : SHELL)[t]; continue; }
    Col[i] = MEMIT[m] ? MCOL[m][Math.max(0, t - 1)] : MCOL[m][Math.min(3, t + (Mat[i] === 1 ? 1 : 0))];
  }
  // where two parts meet: a soft seam if they touch, ink if one stands in front of the other
  const marks = new Map();
  for (const i of touched) {
    for (const d of [1, BW]) {
      const j = i + d;
      if (Part[j] === 0 || Part[j] === Part[i]) continue;
      if ((Part[i] === PART.face || Part[i] === PART.head) && (Part[j] === PART.face || Part[j] === PART.head)) continue;
      if (CO.beast === "wolf" && MId[i] === MId[j] && Math.abs(Zb[i] - Zb[j]) < 2.2 * SC) continue;   // 짐승: 같은 털끼리는 이음선 없이
      const far = Zb[i] < Zb[j] ? i : j, dz = Math.abs(Zb[i] - Zb[j]), steel = Mat[i] === 2 || Mat[j] === 2;
      if (Mat[far] === 2 && dz < 1) continue;
      const ink = steel || dz > 2.2;
      const mf = MId[far];
      if (ink) marks.set(far, mf >= 0 && MEMIT[mf] ? MCOL[mf][3] : INK);
      else if (!marks.has(far)) marks.set(far, mf >= 0 ? MCOL[mf][3] : SEAM);
    }
  }
  for (const [i, c] of marks) Col[i] = c;
  const { B } = S;
  // 얼굴: 눈 (가까운 눈 · 먼 눈, 1×2 — 흰자 없이 짙은 색으로 또렷하게). 얼굴이 보일 때만
  if (!CO.noFace) {
    const EYE = hex(CO.eye || "#1a1424") >>> 0, eyes = CO.eyes || [[2.3, 0.2, 1.15], [2.55, 0.2, -0.55]], EH = CO.eyeH || Math.max(2, Math.round(1 + SC));
    for (const e of (BEAST_EYES || eyes)) {
      const P = BEAST_EYES ? e : mul(add(B.head.t, mv(B.head.R, mul(e, HS()))), SC), i = (OY - Math.round(P[1])) * BW + (OX + Math.round(P[0]));
      if (process.env.EYEDBG) console.log("eye", e, Math.round(P[0]), Math.round(P[1]), Part[i]);
      if (Part[i] !== PART.face && Part[i] !== PART.head) continue;
      for (let r = 0; r < EH; r++) { const j = i + r * BW; if (Part[j] === PART.face || Part[j] === PART.head) Col[j] = EYE; }
    }
  }
  // 투구 눈 틈
  if (CO.helm === "great") {
    const P = mul(add(B.head.t, mv(B.head.R, mul([2.6, 0.3, 0], HS()))), SC), y = OY - Math.round(P[1]);
    for (let x = -3; x <= 2; x++) { const i = y * BW + OX + Math.round(P[0]) + x; if (Part[i] === PART.helm) Col[i] = INK; }
  }
  // the outline, and everything into a small list of pixels
  const list = touched.slice(), ring = new Map();
  for (const i of list) for (const d of [-1, 1, -BW, BW]) { const j = i + d; if (Part[j] === 0 && !ring.has(j)) ring.set(j, i); }
  const n = list.length + ring.size, out = { n, xs: new Int16Array(n), ys: new Int16Array(n), color: new Uint32Array(n), src: new Int16Array(n), ink: new Uint8Array(n), x0: 0, y0: 0, x1: 0, y1: 0 };
  const srcFor = (i) => {
    const f = Fr[i];
    if (f < 0 || !restFrames) return -1;
    const name = FRAME_IDS[f], A = B[name], R0 = restFrames[name], wx = (i % BW) - OX, wy = OY - ((i / BW) | 0), P = [wx, wy, Zb[i]];
    const lp = tv(A.R, sub(P, A.t)), rp = add(R0.t, mv(R0.R, lp)), c = Math.round(rp[0]) + 12, r = 38 - Math.round(rp[1]);
    return c < 0 || r < 0 || c >= W0 || r >= H0 ? -1 : r * W0 + c;
  };
  let k = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  const push = (i, c, s, isInk) => {
    const x = (i % BW) - OX, y = ((i / BW) | 0) - OY;
    out.xs[k] = x; out.ys[k] = y; out.color[k] = c; out.src[k] = s; out.ink[k] = isInk ? 1 : 0;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    k++;
  };
  for (const i of list) push(i, Col[i], srcFor(i), Col[i] === INK);
  for (const [j, i] of ring) push(j, INK, srcFor(i), true);
  let zs = 0;
  for (const i of list) zs += Zb[i];
  Object.assign(out, { x0, y0, x1, y1, z: list.length ? zs / list.length : 0 });
  for (const i of list) Part[i] = 0;
  touched.length = 0;
  return out;
}

const turnAll = (S, a) => {
  // the whole figure turned about the vertical through the feet
  const R = rotY(-a), P = (v) => mv(R, v);
  for (const f of Object.values(S.B)) { f.t = P(f.t); f.R = mm(R, f.R); }
  for (const A of [S.armN, S.armF, S.legN, S.legF]) { A.joint = P(A.joint); A.end = P(A.end); }
  S.sN = P(S.sN); S.sF = P(S.sF); S.hipN = P(S.hipN); S.hipF = P(S.hipF);
  S.axis = P(S.axis); S.side = P(S.side);
};
// ---- 네 발 짐승 (늑대): 사람 골격 대신 같은 도형 · 같은 칠하기 규칙으로. 포즈 값(정수):
//   gait 걸음 위상(도) · stride 보폭 · crouch 낮춤 · pitch 몸 기울기(도, + 앞이 내려감) · neck 고개(도, + 들기) · jaw 입 벌림(0~10) · tail 꼬리(도, + 들기)
let BEAST_EYES = null;
function drawBeast(q) {
  const c = CO, yaw = q.yaw ?? 0, Ry = rotY(-yaw), D = Math.PI / 180;
  const cr = q.crouch ?? 0, pitch = (q.pitch ?? 0) * D, gait = (q.gait ?? 0) * D, st = q.stride ?? 0, lift = q.lift ?? 1.6;
  // 몸 좌표 → 세계: 엉덩이~가슴 사이를 축으로 기울임, 그다음 몸 전체를 yaw만큼 돌림
  const piv = [0, 10.5 - cr, 0], Rp = rotZ(-pitch);
  const B_ = (v) => mv(Ry, add(piv, mv(Rp, sub(v, [0, 10.5, 0]))));
  const W_ = (v) => mv(Ry, v);   // 바닥에 닿는 점 (발)
  const body = c.skin || "wolf", fur = c.top || body, dark = c.fur2 || "black";
  curFrameIndex = -1;
  // 꼬리 (몸 뒤)
  const ta = (q.tail ?? 10) * D;
  withMat(body, () => sweep(B_([-8.5, 12, 0]), B_([-8.5 - 6 * Math.cos(ta), 12 + 6 * Math.sin(ta), 0]), 1.5, 0.7, PART.tail, 0, 0.9));
  withMat(fur, () => sphere(B_([-8.5 - 6.2 * Math.cos(ta), 12 + 6.2 * Math.sin(ta), 0]), 0.9, PART.tail, 0));
  // 다리: 앞(어깨 x 5) · 뒤(엉덩이 x -6), z ±2. 대각선 두 쌍이 번갈아 (가까운 앞 + 먼 뒤)
  const leg = (front, near, ph) => {
    const z = near ? 2.1 : -2.1, sx = front ? 5 : -6, sw = Math.sin(gait + ph), up = Math.max(0, Math.cos(gait + ph)) * lift * (st ? 1 : 0);
    const top = B_([sx, front ? 9.6 : 10.2, z]), paw = W_([sx + st * sw + (q.x2 ?? 0) * (front ? 1 : 0), 0.9 + up, z]);
    const mid = front ? add(mul(add(top, paw), 0.5), W_([0.6, 0, 0])) : add(mul(add(top, paw), 0.5), W_([-2.2, 0.4, 0]));
    const P = front ? (near ? [PART.upperN, PART.foreN, PART.handN] : [PART.upperF, PART.foreF, PART.handF]) : (near ? [PART.thighN, PART.shinN, PART.footN] : [PART.thighF, PART.shinF, PART.footF]);
    withMat(body, () => { sweep(top, mid, front ? 2.0 : 2.5, 1.2, P[0], 0); sweep(mid, paw, 1.15, 0.9, P[1], 0); });
    withMat(c.paw || body, () => ellipsoid(add(paw, W_([0.7, -0.1, 0])), Ry, [1.45, 0.85, 1.0], P[2], 0));
  };
  leg(false, false, 0); leg(true, false, Math.PI); leg(false, true, Math.PI); leg(true, true, 0);
  // 몸통: 깊은 가슴 + 가는 허리 + 엉덩이
  withMat(body, () => {
    ellipsoid(B_([3.4, 11.4, 0]), mm(Ry, Rp), [5.0, 5.0, 4.1], PART.chest, 0);
    sweep(B_([0, 11.4, 0]), B_([-4.8, 11.2, 0]), 3.6, 3.4, PART.waist, 0);
    ellipsoid(B_([-5.6, 11.4, 0]), mm(Ry, Rp), [3.8, 3.7, 3.5], PART.pelvis, 0);
  });
  withMat(dark, () => ellipsoid(B_([-1.0, 14.3, 0]), mm(Ry, Rp), [6.8, 1.5, 2.3], PART.cape, 0));   // 등줄기 짙은 털
  // 목 · 머리
  const na = (q.neck ?? 20) * D, base = [6.8, 13, 0], hc = add(base, [3.2 * Math.cos(na), 3.2 * Math.sin(na), 0]);
  // 갈기: 목 위 삐죽한 털 + 가슴 앞 밝은 털
  withMat(body, () => { for (const [x, y, dx, dy] of [[5.2, 15.2, -2.0, 2.4], [3.2, 15.0, -2.4, 1.8], [7.0, 15.6, -1.2, 2.6], [1.0, 14.6, -2.4, 1.2]]) sweep(B_([x, y, 0]), B_([x + dx, y + dy, 0]), 1.8, 0.3, PART.waist, 0); });
  withMat(fur, () => { ellipsoid(B_([8.0, 12.0, 0.6]), mm(Ry, Rp), [1.7, 2.3, 2.6], PART.scarf, 0); for (const [x, y] of [[6.6, 8.4], [8.2, 8.8]]) sweep(B_([x, y + 1.8, 0.4]), B_([x - 0.4, y - 0.6, 0.6]), 1.2, 0.2, PART.scarf, 0); });
  withMat(body, () => sweep(B_(base), B_(hc), 2.9, 2.5, PART.neck, 0));
  const jaw = (q.jaw ?? 0) / 10, sa = na * 0.25 - 0.18, dir = [Math.cos(sa), Math.sin(sa), 0], nrm = [-Math.sin(sa), Math.cos(sa), 0];
  const at = (u, v, w = 0) => B_(add(hc, add(add(mul(dir, u), mul(nrm, v)), [0, 0, w])));
  const Rh = mm(Ry, mm(Rp, rotZ(sa)));
  withMat(body, () => ellipsoid(at(0.4, 0.2), Rh, [3.2, 2.7, 2.6], PART.head, 0));
  // 주둥이: 윗턱 · 아랫턱 (입 벌리면 벌어짐)
  if (jaw > 0) withMat("crimson", () => sweep(at(2.2, -0.9), at(4.4, -1.1 - jaw * 0.8), 1.0, 0.7, PART.extra, 0));
  withMat(body, () => sweep(at(1.6, -0.2), at(5.2, -0.5 + jaw * 0.9), 1.75, 1.05, PART.beard, 0));
  withMat(fur, () => sweep(at(1.8, -1.5 - jaw * 0.3), at(4.6, -1.6 - jaw * 2.0), 1.05, 0.65, PART.skirt, 0));
  withMat("black", () => sphere(at(5.5, -0.3 + jaw * 0.9), 0.75, PART.crest, 0));
  if (jaw > 0) withMat("white", () => { sphere(at(4.6, -1.1 + jaw * 0.3), 0.45, PART.horn, 0); sphere(at(4.2, -1.5 - jaw * 1.4), 0.45, PART.horn, 0); });
  // 귀
  withMat(body, () => { for (const z of [1.4, -1.4]) sweep(at(-0.6, 2.0, z), at(-1.4, 5.0, z * 1.25), 1.15, 0.2, PART.wing, 0); });
  // 눈: 머리 앞쪽 위
  BEAST_EYES = [at(1.9, 1.0, 1.35), at(2.1, 1.0, -1.15)].map((v) => mul(v, SC));
}
// ---- 골렘: 바위 덩이로 쌓은 몸. 포즈 값(정수, 도): an · af 가까운·먼 팔 각도(0 = 늘어뜨림, 90 = 앞, 180 = 위) · bn · bf 팔꿈치 굽힘
//   lean 상체 숙임 · crouch 낮춤 · ln · lf 가까운·먼 다리 앞뒤 · lift 들어 올린 다리(1 가까운, 2 먼) · neck 고개 들기
function drawGolem(q) {
  const c = CO, Ry = rotY(-(q.yaw ?? 0)), D = Math.PI / 180, cr = q.crouch ?? 0, le = (q.lean ?? 8) * D;
  const hip = [0, 9.5 - cr, 0], Rl = rotZ(-le);
  const T_ = (v) => mv(Ry, add(hip, mv(Rl, sub(v, [0, 9.5, 0]))));   // 상체 (엉덩이를 축으로 숙임)
  const W_ = (v) => mv(Ry, v);
  const I = mm(Ry, Rl), stone = c.skin || "stone", moss = c.moss, rune = c.runes;
  curFrameIndex = -1;
  // 등의 수정 (몸 뒤)
  if (c.crystal) withMat(c.crystal, () => { for (const [x, y, z, dx, dy, r] of [[-3.5, 20, 1.5, -3, 5, 1.6], [-4.2, 17, -1.2, -4.2, 3.4, 1.4], [-2.5, 22, -0.5, -1.2, 5.5, 1.3]]) sweep(T_([x, y, z]), T_([x + dx, y + dy, z]), r, 0.2, PART.wing, 0); });
  // 다리: 짧고 굵게
  const leg = (near) => {
    const z = near ? 3.2 : -3.2, fx = (near ? q.ln : q.lf) ?? 0, up = q.lift === (near ? 1 : 2) ? 2.2 : 0;
    const top = T_([0.4, 9.2, z]), foot = W_([fx + 0.5, 1.4 + up, z]), knee = add(mul(add(top, foot), 0.5), W_([1.2, 0, 0]));
    const P = near ? [PART.thighN, PART.shinN, PART.footN] : [PART.thighF, PART.shinF, PART.footF];
    withMat(stone, () => { sweep(top, knee, 2.9, 2.5, P[0], 0); sweep(knee, foot, 2.5, 2.2, P[1], 0); ellipsoid(add(foot, W_([0.8, -0.2, 0])), Ry, [3.0, 1.5, 2.4], P[2], 0); });
  };
  leg(false);
  // 팔 (먼 팔은 몸 뒤)
  const arm = (near) => {
    const z = near ? 6.2 : -6.2, a = ((near ? q.an : q.af) ?? 20) * D, b = ((near ? q.bn : q.bf) ?? 20) * D;
    const sh = T_([0.6, 19.4, z]), d1 = [Math.sin(a), -Math.cos(a), 0], d2 = [Math.sin(a + b), -Math.cos(a + b), 0];
    const el = add(sh, mv(I, mul(d1, 5.6))), fist = add(el, mv(I, mul(d2, 6.0)));
    const P = near ? [PART.upperN, PART.foreN, PART.handN, PART.padN] : [PART.upperF, PART.foreF, PART.handF, PART.padF];
    withMat(stone, () => { sweep(sh, el, 2.4, 2.2, P[0], 0); sweep(el, fist, 2.6, 3.0, P[1], 0); sphere(fist, 3.3, P[2], 0); sphere(sh, 3.6, P[3], 0); });
    if (moss) withMat(moss, () => { sphere(add(sh, mv(I, [-0.6, 2.6, near ? 1 : -1])), 1.7, PART.extra, 0); sphere(add(sh, mv(I, [1.6, 2.2, near ? 1.6 : -1.6])), 1.1, PART.extra, 0); });
  };
  arm(false);
  // 몸통: 골반 · 큰 몸통 바위 · 가슴판 두 장
  withMat(stone, () => {
    ellipsoid(T_([0, 10.4, 0]), I, [4.2, 2.8, 4.4], PART.pelvis, 0);
    ellipsoid(T_([0.2, 15.8, 0]), I, [5.6, 5.6, 6.0], PART.waist, 0);
    ellipsoid(T_([2.4, 17.6, 2.6]), I, [3.4, 3.4, 3.0], PART.chest, 0);
    ellipsoid(T_([2.2, 17.2, -2.6]), I, [3.3, 3.2, 2.8], PART.belt, 0);
  });
  if (rune) withMat(rune, () => { for (const [a, b] of [[[4.6, 19.6, 1.2], [5.6, 17.4, 1.6]], [[5.6, 17.4, 1.6], [5.0, 15.0, 2.0]], [[5.0, 16.6, -1.6], [5.6, 14.6, -1.0]]]) sweep(T_(a), T_(b), 0.5, 0.5, PART.crest, 0); });
  // 머리: 어깨 사이에 파묻힌 작은 바위 + 툭 튀어나온 이마
  const ny = (q.neck ?? 0) * D, hc = T_([3.6, 23.2 + ny * 2, 0.8]), Rh = mm(I, rotZ(ny));
  withMat(stone, () => { ellipsoid(hc, Rh, [3.0, 2.8, 2.9], PART.head, 0); ellipsoid(add(hc, mv(Rh, [1.9, 1.3, 0])), Rh, [1.2, 0.6, 2.5], PART.helm, 0); });
  if (moss) withMat(moss, () => sphere(add(hc, mv(Rh, [-1.0, 2.2, 0.4])), 1.5, PART.hat, 0));
  leg(true);
  arm(true);
  BEAST_EYES = [add(hc, mv(Rh, [2.6, 0.4, 1.1])), add(hc, mv(Rh, [2.8, 0.4, -0.8]))].map((v) => mul(v, SC));
}
let REST_FRAMES = null;
function render(pose) {
  const S = solve(pose), q = S.q, whole = (q.yaw ?? 0) + (q.face === -1 ? Math.PI : 0);
  BEAST_EYES = null;
  if (CO.beast) { clipBody = (q.y ?? 0) >= -0.5; (CO.beast === "golem" ? drawGolem : drawBeast)({ ...pose }); clipBody = false; return finish(S, null); }
  if (whole) turnAll(S, whole);
  const air = (q.y ?? 0) < -0.5;
  clipBody = !air;
  clipWeapon = !air;
  drawBody(S);
  clipBody = false;
  if (S.W) S.W.draw(along(S.armN.end, S.axis, S.side, PART.weapon), q, S.armF.end);
  if (S.OW) {
    const sb = q.sb ?? Math.PI;
    let ax = [Math.cos(sb), -Math.sin(sb), 0], sd = [-Math.sin(sb), -Math.cos(sb), 0];
    if (whole) { const R = rotY(-whole); ax = mv(R, ax); sd = mv(R, sd); }
    S.OW.draw(along(S.armF.end, ax, sd, PART.offWeapon), q, S.armF.end);
  }
  clipWeapon = false;
  return finish(S, REST_FRAMES);
}
REST_FRAMES = solve({}).B;

const CACHE = new Map();
const keyOf = (p) => {
  let s = (p.y ?? 0) < -0.5 ? "air," : "";
  for (const k of Object.keys(p).sort()) {
    const v = p[k];
    if (v === undefined || k === "x" || k === "y" || k === "ghost") continue;
    s += k + (typeof v === "number" ? (k === "sa" || k === "sb" || k === "wl" || k === "yaw" || k === "turn" ? Math.round(v * 20) : Math.round(v)) : v) + ",";
  }
  return s;
};
/** How far short of where the pose wants them the hands fall, in px: arms don't stretch. */
export function shortfall(pose) {
  const S = solve(pose), q = S.q, near = len(sub(S.armN.end, [q.fx, -q.fy, S.armN.end[2]])), far = q.two ? 0 : len(sub(S.armF.end, [q.bx, -q.by, S.armF.end[2]]));
  return Math.max(near, far);
}
/** The pixels of a pose: { n, xs, ys, color, src, ink, x0, y0, x1, y1 }, in local space with the feet at (0, 0). */
export function posed(pose) {
  const key = keyOf(pose);
  let r = CACHE.get(key);
  if (!r) {
    if (CACHE.size > 6000) CACHE.clear();
    CACHE.set(key, (r = render(pose)));
  }
  return r;
}

/**
 * The skeleton of a pose, in the same local space as posed(): x right, y down, feet at (0, 0), z toward the viewer, whole
 * figure turned by its yaw. { joints: { name: [x, y, z] }, bones: [[from, to], ...], handles: [name, ...] }: the handles
 * are what a pose moves (hands and feet); everything else is solved from them.
 */
export function skeleton(pose) {
  const S = solve(pose), q = S.q, whole = (q.yaw ?? 0) + (q.face === -1 ? Math.PI : 0);
  if (whole) turnAll(S, whole);
  const { B, armN, armF, legN, legF, sN, sF, hipN, hipF } = S, at = (f, v) => add(f.t, mv(f.R, v));
  const J = {
    pelvis: B.pelvis.t, waist: B.waist.t, chest: B.chest.t, neck: B.neck.t, head: B.head.t, crown: at(B.head, [0, 3.3, 0]),
    shoulderN: sN, elbowN: armN.joint, handN: armN.end, shoulderF: sF, elbowF: armF.joint, handF: armF.end,
    hipN, kneeN: legN.joint, ankleN: legN.end, toeN: at(B.footN, [4.6, -1.1, 0]), hipF, kneeF: legF.joint, ankleF: legF.end, toeF: at(B.footF, [4.6, -1.1, 0]),
  };
  const joints = Object.fromEntries(Object.entries(J).map(([k, v]) => [k, [v[0], -v[1], v[2]]]));
  const bones = [["pelvis", "waist"], ["waist", "chest"], ["chest", "neck"], ["neck", "head"], ["head", "crown"], ["chest", "shoulderN"], ["shoulderN", "elbowN"], ["elbowN", "handN"], ["chest", "shoulderF"], ["shoulderF", "elbowF"], ["elbowF", "handF"], ["pelvis", "hipN"], ["hipN", "kneeN"], ["kneeN", "ankleN"], ["ankleN", "toeN"], ["pelvis", "hipF"], ["hipF", "kneeF"], ["kneeF", "ankleF"], ["ankleF", "toeF"]];
  return { joints, bones, handles: ["handN", "handF", "ankleN", "ankleF"] };
}
/** The figure taken apart: each part drawn alone, with its own outline, and where its middle is. For exploded views. */
export function posedParts(pose) {
  const out = [];
  for (const [name, part] of Object.entries(PART)) {
    onlyPart = part;
    const r = render(pose);
    onlyPart = 0;
    if (!r.n) continue;
    let cx = 0, cy = 0;
    for (let i = 0; i < r.n; i++) { cx += r.xs[i]; cy += r.ys[i]; }
    out.push({ name, part, n: r.n, xs: r.xs, ys: r.ys, color: r.color, cx: cx / r.n, cy: cy / r.n, z: r.z });
  }
  return out;
}
