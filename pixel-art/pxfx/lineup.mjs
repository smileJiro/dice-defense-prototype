// lineup.mjs — 대표 의상을 한 줄로 세워 비교 (scale 2 · 3/4 시점)
import { sheet, save, preview } from "./sheet.mjs";
import { READY } from "./vendor/src/core/poses.js";
const head = +(process.argv[2] || 1.7), Y = 0.5;
const base = { scale: 2, head, skin: "skin" };
const C = {
  knight: [{ ...base, hair: "hair_brown", top: "red", chest: "steel", sleeve: "steel", fore: "red", glove: "leather_dark", pants: "leather", boots: "steel_dark", pads: "steel", belt: "leather_dark", cape: "crimson", helm: "open", helmMat: "steel", plume: "red", shield: "red", shieldKind: "kite", shieldTrim: "gold" },
    { ...READY, weapon: "sword", fx: 12, fy: -21, sa: -0.85 }],
  mage: [{ ...base, hair: "hair_white", beard: "hair_white", top: "violet", pants: "navy", boots: "leather_dark", robe: "violet", belt: "gold", helm: "wizard", helmMat: "violet" },
    { ...READY, weapon: "staff", fx: 8, fy: -24, sa: -1.45, orb: "time" }],
  archer: [{ ...base, hair: "hair_blond", hairStyle: "pony", top: "green", chest: "leather", pants: "forest", boots: "leather_dark", belt: "leather_dark", helm: "hood", helmMat: "forest", scarf: "forest" },
    { ...READY, weapon: "bow", fx: 12, fy: -26, sa: -0.2 }],
  cleric: [{ ...base, hair: "hair_blond", hairStyle: "bob", top: "white", pants: "cream", boots: "leather", robe: "white", belt: "gold", helm: "circlet", helmMat: "gold" },
    { ...READY, weapon: "mace", fx: 10, fy: -21, sa: -0.9 }],
  goblin: [{ ...base, scale: 1.6, skin: "goblin", ears: true, top: "leather", pants: "leather_dark", boots: "leather_dark", belt: "leather_dark", eye: "#ffd040" },
    { ...READY, weapon: "dagger", fx: 10, fy: -18, sa: -0.6, crouch: 4 }],
};
const row = Object.values(C).map(([c, p]) => ({ pose: { ...p, yaw: Y }, extra: c }));
const s = sheet({}, [row], 96, 112, 44, 104);
save("out/lineup.png", preview(s, 4));
