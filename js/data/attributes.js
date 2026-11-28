'use strict';
/* data/attributes.js — 캐릭터 초기 능력치 (Init Attribute Set)  ※ 자동 생성 파일: 직접 고치지 마세요
 *  원본: data/CharacterAttributeSet.xlsx → tools/sync-attributes.cmd 로 다시 만듦
 *  units.js가 읽어서 data/units.js의 직업·적 정의에 능력치(stats)와 공통 규칙(성급 배율·방어 상수)을 채움 */
App.data=App.data||{};
App.data.attributes={
  source:'data/CharacterAttributeSet.xlsx', generated:'2026-11-28 09:27',
  rules:{ starMul:{1:1, 2:1.8, 3:3.2}, armorK:60, manaPerHit:5, manaPerSec:1 },
  jobs:{
    war: {hp:600, atk:45, def:20, aspd:1, range:1, heal:0, mana:0},
    knight: {hp:780, atk:40.5, def:35, aspd:1, range:1, heal:0, mana:0},
    berserker: {hp:600, atk:60.75, def:14, aspd:1.15, range:1, heal:0, mana:0},
    paladin: {hp:840, atk:45, def:45, aspd:1, range:1, heal:30, mana:60},
    guardian: {hp:1020, atk:31.5, def:55, aspd:1, range:1, heal:0, mana:0},
    swordsaint: {hp:600, atk:67.5, def:20, aspd:1.5, range:1, heal:0, mana:0},
    warlord: {hp:720, atk:58.5, def:20, aspd:1, range:1, heal:0, mana:70},
    mage: {hp:320, atk:70, def:6, aspd:0.7, range:3, heal:0, mana:0},
    pyro: {hp:320, atk:87.5, def:6, aspd:0.7, range:3, heal:0, mana:0},
    frost: {hp:320, atk:73.5, def:6, aspd:0.7, range:3, heal:0, mana:0},
    archmage: {hp:320, atk:119, def:6, aspd:0.7, range:4, heal:0, mana:100},
    inferno: {hp:320, atk:101.5, def:6, aspd:0.77, range:3, heal:0, mana:80},
    frostlord: {hp:320, atk:94.5, def:6, aspd:0.7, range:3, heal:0, mana:0},
    chrono: {hp:320, atk:77, def:6, aspd:0.84, range:3, heal:0, mana:90},
    arch: {hp:380, atk:55, def:8, aspd:1.2, range:4, heal:0, mana:0},
    sniper: {hp:380, atk:82.5, def:8, aspd:0.84, range:6, heal:0, mana:0},
    ranger: {hp:380, atk:49.5, def:8, aspd:1.92, range:4, heal:0, mana:0},
    hawkeye: {hp:380, atk:110, def:8, aspd:0.84, range:7, heal:0, mana:0},
    shadow: {hp:380, atk:88, def:8, aspd:1.2, range:6, heal:0, mana:0},
    storm: {hp:380, atk:55, def:8, aspd:2.4, range:4, heal:0, mana:0},
    arbalest: {hp:380, atk:82.5, def:8, aspd:1.44, range:4, heal:0, mana:0},
    cler: {hp:420, atk:25, def:12, aspd:0.8, range:3, heal:40, mana:0},
    healer: {hp:420, atk:25, def:12, aspd:0.8, range:3, heal:64, mana:0},
    judge: {hp:420, atk:45, def:12, aspd:0.8, range:3, heal:40, mana:60},
    archbishop: {hp:420, atk:25, def:12, aspd:0.8, range:4, heal:88, mana:0},
    lifebinder: {hp:420, atk:25, def:12, aspd:0.8, range:3, heal:68, mana:0},
    crusader: {hp:630, atk:50, def:24, aspd:0.8, range:1, heal:40, mana:0},
    exorcist: {hp:420, atk:40, def:12, aspd:0.8, range:3, heal:40, mana:0},
  },
  summons:{
    demon: {hp:700, atk:55, def:18, aspd:1, range:1, heal:0, mana:0},
  },
  enemies:{
    goblin: {hp:520, atk:40, def:10, aspd:1.2, range:1, mana:0},
    skeleton: {hp:300, atk:50, def:4, aspd:0.9, range:4, mana:0},
    cultist: {hp:340, atk:65, def:5, aspd:0.6, range:3, mana:0},
    orcboss: {hp:4200, atk:120, def:30, aspd:0.6, range:1, mana:0},
  },
};
