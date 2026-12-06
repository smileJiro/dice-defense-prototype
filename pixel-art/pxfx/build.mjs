// build.mjs — 전 직업 · 적 스프라이트 시트 (pixelfx 리그 · 3/4 시점)
//   node build.mjs [id...]   → art/px/units/<id>.png · art/px/enemies/<id>.png (가로 4프레임 × 세로 idle·walk·attack·skill)
//   일반 128×128 프레임 (발바닥 62,118 · 크기 2배) · 보스 256×256 (발바닥 128,236 · 크기 4배) — 픽셀 밀도는 리그 1px = 화면 1px
//   확인용 미리보기: out/sheets/<id>.png (4배)
import { sheet, save, preview } from "./sheet.mjs";
import { READY } from "./vendor/src/core/poses.js";

const YAW = 0.5;
// ---- 동작 세트 (pixelfx 효과의 act 자세에서 가져와 다듬음). 한 줄 = 4프레임
let ROBE = false;
const walk = (P, sway = 0) => {
  const c = P.crouch ?? 3;
  if (ROBE) return [
    { pose: { ...P, ffx: 5, fbx: -3, crouch: c + 1 }, extra: { capeSway: sway } },
    { pose: { ...P, ffx: 2, fbx: 0, crouch: c, y: -0.45 }, extra: { capeSway: sway + 1 } },
    { pose: { ...P, ffx: -2, fbx: 5, crouch: c + 1 }, extra: { capeSway: sway } },
    { pose: { ...P, ffx: 1, fbx: 2, crouch: c, y: -0.45 }, extra: { capeSway: sway + 1 } },
  ];
  return [
    { pose: { ...P, ffx: 9, fbx: -7, crouch: c + 2 }, extra: { capeSway: sway } },
    { pose: { ...P, ffx: 2, ffy: -5, fbx: 1, crouch: c, y: -0.45 }, extra: { capeSway: sway + 1 } },
    { pose: { ...P, ffx: -7, fbx: 9, crouch: c + 2 }, extra: { capeSway: sway } },
    { pose: { ...P, ffx: 1, fbx: 2, fby: -5, crouch: c, y: -0.45 }, extra: { capeSway: sway + 1 } },
  ];
};
const idle = (P) => [{ pose: P }, { pose: { ...P, crouch: (P.crouch ?? 3) + 1, fy: P.fy + 1, by: (P.by ?? -21) + 1 } }, { pose: { ...P, crouch: (P.crouch ?? 3) + 1.5, fy: P.fy + 1, by: (P.by ?? -21) + 1 }, extra: { capeSway: 1 } }, { pose: { ...P, crouch: (P.crouch ?? 3) + 0.5 } }];
const f = (pose, extra) => ({ pose, extra });

const STYLES = {
  // 한손검 (+방패): sword-slash
  sword(w = "sword") {
    const G = { ...READY, weapon: w, fx: 12, fy: -21, sa: -0.85 };
    const WIND = { ...G, x: -3, crouch: 4, lean: -4, fx: -5, fy: -33, sa: -2.4, bx: 9, by: -25, armsFront: true, ffx: 9, fbx: -8 };
    const CUT = { ...G, crouch: 2, lean: 3, fx: 16, fy: -34, sa: -1.1, bx: -7, by: -24, ffx: 11, fbx: -10 };
    const DOWN = { ...G, x: 2, crouch: 5, lean: 5, fx: 20, fy: -21, sa: 0.62, bx: -9, by: -24, ffx: 13, fbx: -10, toeB: true };
    const RAISE = { ...G, x: -1, crouch: 1, lean: -2, fx: 4, fy: -38, sa: -1.25, bx: 8, by: -26, ffx: 6, fbx: -6 };
    return [idle(G), walk(G), [f(WIND), f(CUT, { capeSway: 2 }), f(DOWN, { capeSway: 4 }), f({ ...DOWN, crouch: 4, lean: 3, fx: 16, fy: -22, sa: -0.2, x: 1 }, { capeSway: 2 })],
      [f(RAISE), f({ ...RAISE, y: -0.45, crouch: 0 }, { capeSway: 1 }), f({ ...DOWN, crouch: 7, lean: 6 }, { capeSway: 4 }), f({ ...G, crouch: 5 }, { capeSway: 2 })]];
  },
  // 두손 대검·도끼: heavy-cleave
  heavy(w = "greatsword") {
    const R = { ...READY, weapon: w, two: true, sa: -1, fx: 11, fy: -21 };
    const OVER = { ...R, x: -4, crouch: 2, lean: -2, fx: 2, fy: -37, sa: -2.2, ffx: 8, fbx: -7 };
    const MID = { ...R, x: 0, y: -1, crouch: 3, lean: 4, fx: 18, fy: -33, sa: -0.45, ffx: 12 };
    const FLOOR = { ...R, x: 0, crouch: 7, lean: 6, fx: 17, fy: -21, sa: 0.72, ffx: 11, fbx: -10, toeB: true };
    const SPIN = { ...R, crouch: 4, lean: 1, fx: 17, fy: -27, sa: -0.05, ffx: 11, fbx: -9 };
    return [idle(R), walk(R), [f(OVER), f(MID, { capeSway: 2 }), f(FLOOR, { capeSway: 4 }), f({ ...R, x: -2, crouch: 4, lean: 2, fx: 15, fy: -23, sa: 0.1 }, { capeSway: 2 })],
      [f({ ...SPIN, yaw: 0 }), f({ ...SPIN, yaw: 1.6 }, { capeSway: 3 }), f({ ...SPIN, yaw: 4.6 }, { capeSway: 4 }), f({ ...SPIN, yaw: 6.28 }, { capeSway: 2 })]];
  },
  // 망치 · 맨주먹 내려찍기: hammer-smash
  hammer(w = "hammer") {
    const R = { ...READY, weapon: w, two: true, sa: 0.62, fx: 11, fy: -21, crouch: 3 };
    const TOP = { ...R, x: -3, crouch: 0, lean: -3, fx: 3, fy: -41, sa: -2.1, ffx: 8, ffy: -8, fbx: -5, toeB: true };
    const SLAM = { ...R, x: -1, crouch: 7, lean: 6, fx: 14, fy: -19, sa: 0.62, ffx: 11, fbx: -10 };
    const ROAR = { ...R, crouch: 1, lean: -4, fx: -6, fy: -38, bx: 12, by: -38, sa: -1.9, two: false, ffx: 9, fbx: -8 };
    return [idle(R), walk(R), [f({ ...R, x: -3, crouch: 5, lean: -1, fx: 16, fy: -28, sa: -0.9 }), f(TOP), f(SLAM, { capeSway: 4 }), f({ ...SLAM, crouch: 5, lean: 3 }, { capeSway: 2 })],
      [f({ ...R, crouch: 5 }), f(ROAR, { capeSway: 2 }), f({ ...ROAR, y: -0.45 }, { capeSway: 3 }), f({ ...R, crouch: 5 }, { capeSway: 1 })]];
  },
  // 활: arrow-shot
  bow(w = "bow") {
    const REST_ = { ...READY, weapon: w, sa: -0.4, fx: 12, fy: -20, bx: 6, by: -17 };
    const AIM = { ...REST_, crouch: 3, lean: 1, fx: 18, fy: -28, sa: 0, bx: 10, by: -27, nocked: true, ffx: 11, fbx: -9 };
    const DRAWN = { ...AIM, crouch: 4, lean: -2, fx: 18, bx: -3, by: -29, pull: true };
    const LOOSED = { ...AIM, crouch: 3, lean: 2, fx: 19, fy: -28, bx: -9, by: -32, nocked: false, pull: false };
    const UP = (o) => ({ ...o, sa: -0.7, fx: 15, fy: -37, by: (o.by ?? -29) - 9, lean: -3 });
    return [idle(REST_), walk(REST_), [f(AIM), f(DRAWN), f(LOOSED, { capeSway: 2 }), f({ ...LOOSED, bx: -6, by: -25 }, { capeSway: 1 })],
      [f(UP(AIM)), f(UP(DRAWN)), f(UP(LOOSED), { capeSway: 2 }), f({ ...UP(LOOSED), bx: -6 }, { capeSway: 1 })]];
  },
  // 석궁: 활 자세에서 당기기 없이 어깨에 견착
  xbow() {
    const R = { ...READY, weapon: "crossbow", sa: -0.3, fx: 13, fy: -21, bx: 9, by: -22 };
    const AIM = { ...R, crouch: 4, lean: 1, fx: 15, fy: -28, sa: 0, bx: 7, by: -27, ffx: 11, fbx: -9 };
    const KICK = { ...AIM, x: -2, lean: -3, fy: -31, sa: -0.25, by: -30 };
    return [idle(R), walk(R), [f(AIM), f(AIM), f(KICK, { capeSway: 2 }), f({ ...AIM, x: -1 }, { capeSway: 1 })],
      [f({ ...AIM, crouch: 6, lean: 3 }), f({ ...AIM, crouch: 7, lean: 3, fy: -27 }), f({ ...KICK, x: -3, crouch: 6 }, { capeSway: 3 }), f({ ...KICK, x: -2, crouch: 5 }, { capeSway: 1 })]];
  },
  // 지팡이 마법: fireball-throw의 들기 · 던지기 + 지팡이
  caster(w = "staff", orb = "fire", top) {
    const R = { ...READY, weapon: w, orb, staffTop: top, fx: 8, fy: -22, sa: -1.45, bx: 9, by: -20 };
    const HOLD = { ...R, x: -2, crouch: 4, lean: -1, fx: 6, fy: -24, sa: -1.15, bx: 14, by: -26, ffx: 10, fbx: -8 };
    const PUSH = { ...R, x: 3, crouch: 4, lean: 5, fx: 15, fy: -29, sa: -0.55, bx: 17, by: -25, ffx: 13, fbx: -10, toeB: true };
    const UP = { ...R, crouch: -1, lean: -3, fx: 4, fy: -36, sa: -1.3, bx: 13, by: -36, ffx: 5, fbx: -5 };
    return [idle(R), walk(R), [f(HOLD), f({ ...HOLD, crouch: 5, lean: -3, x: -3 }), f(PUSH, { capeSway: 3 }), f({ ...PUSH, x: 1, crouch: 3, lean: 2, fx: 11, sa: -0.95 }, { capeSway: 1 })],
      [f({ ...HOLD, crouch: 6 }), f(UP, { capeSway: 2 }), f({ ...UP, y: -0.45 }, { capeSway: 3 }), f({ ...PUSH, crouch: 6, lean: 6 }, { capeSway: 2 })]];
  },
  // 성직자: 무기를 들고 holy-smite(UP→DOWN), 기술은 heal의 두 손 들기
  holy(w = "mace", orb, top) {
    const R = { ...READY, weapon: w, orb, staffTop: top, fx: 10, fy: -21, sa: w === "mace" ? -0.9 : -1.45, bx: 8, by: -20 };
    const UP = { ...R, turn: 1.15, crouch: -1, fx: -2, fy: -35, sa: -1.6, bx: 8, by: -34, ffx: -3, fbx: 4 };
    const DOWN = { ...R, crouch: 5, lean: 5, fx: 17, fy: -27, sa: w === "mace" ? 0.3 : -0.7, bx: 13, by: -25, ffx: 12, fbx: -10, toeB: true };
    const PRAY = { ...R, turn: 1.15, crouch: -1, fx: -8, fy: -35, sa: -1.35, bx: 14, by: -35, ffx: -3, fbx: 4 };
    return [idle(R), walk(R), [f({ ...R, crouch: 4 }), f(UP), f(DOWN, { capeSway: 3 }), f({ ...DOWN, crouch: 3, lean: 2 }, { capeSway: 1 })],
      [f({ ...R, turn: 0.8, crouch: 5, lean: 3 }), f(PRAY, { capeSway: 1 }), f({ ...PRAY, y: -0.45, crouch: -1, fy: -36, by: -36 }, { capeSway: 2 }), f({ ...PRAY, crouch: 2 }, { capeSway: 1 })]];
  },
  // 책 · 맨손 주문 (퇴마사)
  book(orb = "holy") {
    const R = { ...READY, weapon: "wand", orb, fx: 11, fy: -23, sa: -0.9, bx: 9, by: -22 };
    const PUSH = { ...R, x: 2, crouch: 4, lean: 4, fx: 18, fy: -28, sa: -0.2, ffx: 12, fbx: -9 };
    const UP = { ...R, crouch: -1, lean: -3, fx: 5, fy: -37, sa: -1.3, ffx: 5, fbx: -5 };
    return [idle(R), walk(R), [f({ ...R, x: -2, crouch: 4, fx: 6, fy: -30, sa: -1.6 }), f(PUSH), f({ ...PUSH, x: 3, lean: 5 }, { capeSway: 2 }), f(R, { capeSway: 1 })],
      [f({ ...R, crouch: 5 }), f(UP, { capeSway: 1 }), f({ ...UP, y: -0.45 }, { capeSway: 2 }), f({ ...PUSH, crouch: 5 }, { capeSway: 1 })]];
  },
  // 단검 찌르기 (고블린)
  dagger() {
    const R = { ...READY, weapon: "dagger", crouch: 5, lean: 3, fx: 11, fy: -18, sa: -0.3, bx: 6, by: -19 };
    const BACK = { ...R, x: -2, crouch: 6, lean: -2, fx: 1, fy: -22, sa: -0.2, ffx: 10, fbx: -8 };
    const STAB = { ...R, x: 4, crouch: 6, lean: 7, fx: 21, fy: -21, sa: 0, ffx: 14, fbx: -10, toeB: true };
    return [idle(R), walk(R), [f(BACK), f(STAB), f({ ...STAB, x: 3, lean: 6 }), f({ ...R, x: 1 })],
      [f(BACK), f(STAB), f({ ...BACK, x: 1 }), f({ ...STAB, x: 5 })]];
  },
  // 골렘 (전용 골격): 숨쉬기 · 쿵쿵 걷기 · 두 주먹 내려찍기 · 팔 막기(돌 피부) 후 포효
  golem() {
    const p = (o) => f({ yaw: 0.45, an: 18, af: 24, bn: 22, bf: 22, lean: 8, ln: 2, lf: -2, ...o });
    return [[p({}), p({ crouch: 1, an: 16, af: 22 }), p({ crouch: 1, an: 15, af: 21 }), p({})],
      [p({ ln: 4, lf: -4, an: 6, af: 40, crouch: 1 }), p({ ln: 1, lf: -1, lift: 2, an: 18, af: 24 }), p({ ln: -3, lf: 4, an: 40, af: 6, crouch: 1 }), p({ ln: 1, lf: 0, lift: 1, an: 24, af: 18 })],
      [p({ an: 150, af: 158, bn: 25, bf: 25, lean: -6, ln: 3, lf: -3 }), p({ an: 168, af: 172, bn: 15, bf: 15, lean: -10, ln: 3, lf: -3, y: -0.45 }), p({ an: 70, af: 76, bn: 8, bf: 8, lean: 26, crouch: 3, ln: 4, lf: -4 }), p({ an: 60, af: 66, bn: 14, bf: 14, lean: 20, crouch: 2, ln: 4, lf: -4 })],
      [p({ an: 95, af: 100, bn: 95, bf: 90, crouch: 3, lean: 14 }), p({ an: 98, af: 102, bn: 100, bf: 95, crouch: 4, lean: 16 }), p({ an: 135, af: 140, bn: -15, bf: -15, lean: -10, neck: 25, ln: 3, lf: -3 }), p({ an: 125, af: 130, bn: -5, bf: -5, lean: -6, neck: 15, ln: 3, lf: -3 })]];
  },
  // 네 발 짐승 (늑대): 대기 숨쉬기·꼬리 · 종종걸음(대각선 두 쌍) · 뛰어 물기 · 하울링(무리 사냥)
  beast() {
    const p = (o) => f({ tail: 20, ...o });
    return [[p({ tail: 10 }), p({ crouch: 1, tail: 20 }), p({ crouch: 1, tail: 30, neck: 24 }), p({ tail: 20 })],
      [p({ gait: 0, stride: 3, crouch: 1 }), p({ gait: 90, stride: 3 }), p({ gait: 180, stride: 3, crouch: 1 }), p({ gait: 270, stride: 3 })],
      [p({ x: -2, crouch: 3, pitch: -6, neck: 14, tail: 5 }), p({ x: 4, y: -0.45, pitch: 8, jaw: 9, stride: 4, gait: 90, neck: 2, tail: 30 }), p({ x: 5, crouch: 2, pitch: 10, jaw: 2, neck: -6, stride: 3, gait: 90 }), p({ x: 1, crouch: 1 })],
      [p({ neck: 40, tail: 25 }), p({ neck: 72, jaw: 6, tail: 40, pitch: -8, crouch: 1 }), p({ neck: 80, jaw: 8, tail: 45, pitch: -10, crouch: 1 }), p({ neck: 45, jaw: 2, tail: 30 })]];
  },
  // 발톱 (악마)
  claw() {
    const R = { ...READY, weapon: "claw", crouch: 6, lean: 6, fx: 12, fy: -19, sa: -0.3, bx: 10, by: -20 };
    const UP = { ...R, x: -2, crouch: 3, lean: -2, fx: 3, fy: -38, sa: -1.5, bx: 13, by: -33 };
    const RIP = { ...R, x: 4, crouch: 7, lean: 8, fx: 22, fy: -17, sa: 0.6, bx: -3, by: -22, ffx: 14, fbx: -10, toeB: true };
    return [idle(R), walk(R), [f(UP), f({ ...RIP, fy: -26, sa: -0.2 }), f(RIP), f({ ...R, x: 1 })],
      [f({ ...R, crouch: 8 }), f({ ...UP, y: -4, crouch: 1 }), f({ ...RIP, crouch: 9 }), f({ ...R, crouch: 7 })]];
  },
};

// ---- 의상. 1차: 수수한 천·가죽 · 2차: 직업 색과 상징 장비 · 3차: 금 장식 · 망토 · 큰 무기
const B = { scale: 2, head: 1.7, skin: "skin", wscale: 0.7 };
const U = {
  war: [{ ...B, hair: "hair_brown", top: "red", chest: "leather", pants: "leather", boots: "leather_dark", belt: "leather_dark", glove: "leather_dark" }, "sword"],
  knight: [{ ...B, hair: "hair_brown", top: "red", chest: "steel", sleeve: "steel", fore: "red", glove: "leather_dark", pants: "leather", boots: "steel_dark", pads: "steel", belt: "leather_dark", helm: "open", helmMat: "steel", plume: "red", shield: "red", shieldKind: "kite", shieldTrim: "steel" }, "sword"],
  berserker: [{ ...B, skin: "skin_tan", hair: "hair_red", hairStyle: "mohawk", beard: "hair_red", top: "skin_tan", chest: "skin_tan", fore: "leather_dark", glove: "leather_dark", pants: "leather_dark", boots: "leather", belt: "leather", pads: "leather", scarf: "red" }, ["heavy", "axe", { bigAxe: true }]],
  paladin: [{ ...B, hair: "hair_blond", top: "white", chest: "gold", sleeve: "steel", fore: "white", glove: "gold", pants: "white", boots: "gold", pads: "gold", belt: "gold", helm: "open", helmMat: "gold", plume: "white", cape: "white", shield: "white", shieldKind: "kite", shieldTrim: "gold" }, "sword"],
  guardian: [{ ...B, top: "navy", chest: "steel_dark", sleeve: "steel_dark", fore: "steel_dark", glove: "steel_dark", pants: "navy", boots: "steel_dark", pads: "steel", belt: "leather_dark", helm: "great", helmMat: "steel", plume: "blue", cape: "navy", shield: "blue", shieldKind: "tower", shieldTrim: "gold" }, ["sword", "mace"]],
  swordsaint: [{ ...B, hair: "hair_black", hairStyle: "pony", top: "white", chest: "navy", sleeve: "white", pants: "navy", boots: "black", belt: "gold", scarf: "red", cape: "red", capeLong: true }, "sword"],
  warlord: [{ ...B, wscale: 0.58, skin: "skin_tan", hair: "hair_black", beard: "hair_black", top: "crimson", chest: "steel_dark", sleeve: "steel_dark", fore: "crimson", glove: "steel_dark", pants: "black", boots: "steel_dark", pads: "gold", belt: "gold", helm: "open", helmMat: "steel_dark", horns: "bone", cape: "crimson", capeLong: true }, "heavy"],
  mage: [{ ...B, hair: "hair_brown", top: "blue", robe: "blue", belt: "leather", boots: "leather_dark", helm: "wizard", helmMat: "blue" }, ["caster", "staff", {}, "fire"]],
  pyro: [{ ...B, hair: "hair_red", top: "red", robe: "crimson", sleeve: "red", belt: "gold", boots: "black", helm: "hood", helmMat: "red", scarf: "orange" }, ["caster", "staff", {}, "fire", "claw"]],
  frost: [{ ...B, hair: "hair_white", hairStyle: "long", top: "white", robe: "teal", sleeve: "white", belt: "white", boots: "navy", helm: "cowl", helmMat: "white" }, ["caster", "staff", {}, "ice", "cross"]],
  archmage: [{ ...B, hair: "hair_white", beard: "hair_white", top: "purple", robe: "purple", sleeve: "violet", belt: "gold", boots: "black", helm: "wizard", helmMat: "purple", cape: "violet", capeLong: true, pads: "gold" }, ["caster", "staff", {}, "dark", "ring"]],
  inferno: [{ ...B, skin: "skin_tan", hair: "hair_black", top: "black", robe: "black", sleeve: "crimson", belt: "orange", boots: "black", helm: "hood", helmMat: "crimson", horns: "gold", cape: "orange", capeLong: true }, ["caster", "staff", {}, "fire", "claw"]],
  frostlord: [{ ...B, hair: "hair_white", hairStyle: "long", beard: "hair_white", top: "navy", robe: "navy", sleeve: "white", belt: "white", boots: "white", helm: "crown", helmMat: "steel", cape: "white", capeLong: true, pads: "steel" }, ["caster", "staff", {}, "ice", "cross"]],
  chrono: [{ ...B, hair: "hair_blond", hairStyle: "bob", top: "teal", robe: "teal", sleeve: "cream", belt: "gold", boots: "leather_dark", helm: "circlet", helmMat: "gold", cape: "pink", capeLong: true, pads: "gold" }, ["caster", "staff", {}, "time", "hourglass"]],
  arch: [{ ...B, hair: "hair_blond", top: "green", chest: "leather", pants: "leather", boots: "leather_dark", belt: "leather_dark", glove: "leather_dark" }, "bow"],
  sniper: [{ ...B, hair: "hair_brown", top: "forest", chest: "leather_dark", pants: "forest", boots: "leather_dark", belt: "leather_dark", helm: "hood", helmMat: "forest", scarf: "leather", glove: "leather_dark" }, "bow"],
  ranger: [{ ...B, hair: "hair_blond", hairStyle: "spiky", top: "green", chest: "leather", pants: "leather_dark", boots: "leather", belt: "leather", helm: "bandana", helmMat: "red", scarf: "red", glove: "leather" }, "bow"],
  hawkeye: [{ ...B, hair: "hair_white", hairStyle: "pony", top: "forest", chest: "leather", pants: "forest", boots: "leather_dark", belt: "gold", pads: "gold", cape: "forest", capeLong: true, glove: "leather_dark", plume: "white" }, "bow"],
  shadow: [{ ...B, skin: "skin_tan", hair: "hair_black", top: "black", chest: "purple", pants: "black", boots: "black", belt: "purple", helm: "hood", helmMat: "black", scarf: "purple", cape: "black", capeLong: true, glove: "black", eye: "#c28cff" }, "bow"],
  storm: [{ ...B, hair: "hair_white", hairStyle: "spiky", top: "teal", chest: "steel", pants: "navy", boots: "leather_dark", belt: "gold", pads: "teal", scarf: "white", cape: "teal", capeLong: true, glove: "leather_dark" }, "bow"],
  arbalest: [{ ...B, hair: "hair_brown", beard: "hair_brown", top: "leather", chest: "bronze", sleeve: "leather", pants: "leather_dark", boots: "bronze", belt: "leather_dark", pads: "bronze", helm: "open", helmMat: "bronze", cape: "orange", glove: "bronze" }, "xbow"],
  cler: [{ ...B, hair: "hair_blond", hairStyle: "bob", top: "cream", robe: "cream", belt: "leather", boots: "leather" }, ["holy", "mace"]],
  healer: [{ ...B, hair: "hair_blond", hairStyle: "long", top: "white", robe: "white", sleeve: "white", belt: "gold", boots: "cream", helm: "circlet", helmMat: "gold", scarf: "green" }, ["holy", "staff", {}, "life", "leaf"]],
  judge: [{ ...B, hair: "hair_black", top: "black", robe: "black", sleeve: "white", belt: "gold", boots: "black", helm: "hood", helmMat: "white", scarf: "gold", pads: "gold" }, ["holy", "mace"]],
  archbishop: [{ ...B, hair: "hair_white", beard: "hair_white", top: "white", robe: "white", sleeve: "gold", belt: "gold", boots: "gold", helm: "mitre", helmMat: "white", cape: "gold", capeLong: true, pads: "gold" }, ["holy", "staff", {}, "holy", "cross"]],
  lifebinder: [{ ...B, hair: "hair_brown", hairStyle: "long", top: "green", robe: "forest", sleeve: "cream", belt: "gold", boots: "leather", helm: "circlet", helmMat: "gold", cape: "green", capeLong: true }, ["holy", "staff", {}, "life", "leaf"]],
  crusader: [{ ...B, top: "white", chest: "steel", sleeve: "steel", fore: "white", glove: "steel", pants: "white", boots: "steel", pads: "gold", belt: "gold", helm: "great", helmMat: "steel", plume: "gold", cape: "white", capeLong: true, shield: "white", shieldKind: "kite", shieldTrim: "gold" }, ["sword", "mace"]],
  exorcist: [{ ...B, hair: "hair_white", hairStyle: "bob", top: "purple", robe: "black", sleeve: "purple", belt: "gold", boots: "black", helm: "hood", helmMat: "purple", scarf: "white", book: "cream" }, ["book", "holy"]],
};
const E = {
  goblin: [{ ...B, scale: 1.6, head: 1.9, skin: "goblin", ears: true, top: "leather", chest: "leather_dark", pants: "leather_dark", boots: "leather_dark", belt: "leather", eye: "#ffd040" }, "dagger"],
  skeleton: [{ ...B, skin: "bone", top: "bone", chest: "bone", pants: "bone", boots: "bone", glove: "bone", belt: "leather_dark", helm: "open", helmMat: "steel_dark", eye: "#ff5a4a" }, "bow"],
  cultist: [{ ...B, skin: "skin_tan", top: "crimson", robe: "crimson", sleeve: "black", belt: "gold", boots: "black", helm: "hood", helmMat: "black", eye: "#ff5a4a" }, ["caster", "staff", {}, "fire", "claw"]],
  shaman: [{ ...B, scale: 1.6, head: 1.9, skin: "goblin", ears: true, top: "leather", robe: "forest", sleeve: "leather", belt: "bone", boots: "leather_dark", helm: "bandana", helmMat: "red", plume: "white", eye: "#ffd040" }, ["caster", "staff", {}, "dark", "claw"]],
  wolf: [{ ...B, scale: 2.5, beast: "wolf", skin: "wolf", top: "white", fur2: "black", eye: "#ffd040", eyeH: 1 }, "beast"],
  demon: [{ ...B, scale: 2.2, skin: "demon", horns: "bone", top: "demon", chest: "demon", pants: "black", boots: "black", glove: "demon", belt: "gold", tail: "demon", wings: "black", eye: "#ffe08a" }, "claw"],
  orcboss: [{ ...B, scale: 3.2, skin: "orc", top: "orc", chest: "orc", sleeve: "orc", fore: "leather_dark", glove: "leather_dark", pants: "leather_dark", boots: "steel_dark", pads: "steel_dark", belt: "gold", helm: "open", helmMat: "steel_dark", horns: "bone", cape: "red", eye: "#ff5a4a" }, "hammer"],
  golem: [{ ...B, scale: 4.3, beast: "golem", skin: "stone", moss: "forest", runes: "ice", crystal: "ice", eye: "#bff4ff", eyeH: 3 }, "golem"],
  lich: [{ ...B, scale: 3.1, skin: "bone", top: "black", robe: "black", sleeve: "purple", belt: "gold", boots: "black", glove: "bone", helm: "crown", helmMat: "gold", cape: "purple", capeLong: true, pads: "gold", eye: "#6fefa0" }, ["caster", "staff", {}, "dark", "ring"]],
};
const BIG = new Set(["orcboss", "golem", "lich"]);
// 전장 칸(44px)보다 살짝 크게: 리그 배율에 곱함 (일반 키 약 80px → 50px · 보스 약 130px → 95px). 프레임 크기 · 발바닥 위치는 그대로
const SIZE = 0.62, SIZE_BIG = 0.72;

function rowsFor(spec) {
  const [style, w, extra = {}, ...rest] = Array.isArray(spec) ? spec : [spec];
  const args = style === "caster" || style === "holy" ? [w ?? undefined, ...rest] : style === "book" ? [w] : w === null ? ["none"] : w ? [w] : [];
  const rows = STYLES[style](...args);
  return rows.map((r) => r.map((fr) => ({ pose: { ...fr.pose, ...extra, yaw: (fr.pose.yaw ?? 0) + YAW, ...(w === null ? { weapon: undefined, two: false } : {}) }, extra: fr.extra })));
}
const want = new Set(process.argv.slice(2));
for (const [group, table, dir] of [["unit", U, "units"], ["enemy", E, "enemies"]]) {
  for (const [id, [cos, spec]] of Object.entries(table)) {
    if (want.size && !want.has(id)) continue;
    ROBE = !!cos.robe;
    const big = BIG.has(id), F = big ? 256 : 128, fx = big ? 128 : 58, fy = big ? 236 : 118;
    const s = sheet({ ...cos, scale: cos.scale * (big ? SIZE_BIG : SIZE) }, rowsFor(spec), F, F, fx, fy);
    save(`../../art/px/${dir}/${id}.png`, s);
    save(`out/sheets/${id}.png`, preview(s, big ? 2 : 3));
    process.stdout.write(id + " ");
  }
}
console.log();
