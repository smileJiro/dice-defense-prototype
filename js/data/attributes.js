'use strict';
/* data/attributes.js — 캐릭터 초기 능력치 (Init Attribute Set)  ※ 자동 생성 파일: 직접 고치지 마세요
 *  원본: data/CharacterAttributeSet.xlsx → tools/sync-attributes.cmd 로 다시 만듦
 *  units.js가 읽어서 data/units.js의 직업·소환수(단계별 1·2·3차)·적 정의에 능력치(stats)와 공통 규칙(방어 상수·마나)을 채움 */
App.data=App.data||{};
App.data.attributes={
  source:'data/CharacterAttributeSet.xlsx', generated:'2026-12-06 09:46',
  rules:{ armorK:60, manaPerHit:20, manaPerSec:1 },
  // 최종 스탯 = tiers[단계] + classes[직군][단계] + jobs[직업] (최대 마나는 jobs 값 그대로)
  tiers:{
    1: {hp:1000, atk:50, def:10, aspd:1, range:1, heal:0},
    2: {hp:1800, atk:90, def:10, aspd:1, range:1, heal:0},
    3: {hp:3200, atk:160, def:10, aspd:1, range:1, heal:0},
  },
  classes:{
    war: { 1:{hp:500, atk:-5, def:10, aspd:0, range:0, heal:0}, 2:{hp:1300, atk:1, def:15, aspd:0.05, range:0, heal:0}, 3:{hp:3150, atk:2, def:25, aspd:0.15, range:0, heal:60} },
    mage: { 1:{hp:-400, atk:25, def:-10, aspd:-0.3, range:2, heal:0}, 2:{hp:-720, atk:72, def:-10, aspd:-0.3, range:2, heal:0}, 3:{hp:-1200, atk:170, def:-10, aspd:-0.25, range:2, heal:0} },
    arch: { 1:{hp:-400, atk:12, def:-10, aspd:0.2, range:3, heal:0}, 2:{hp:-720, atk:40, def:-10, aspd:0.4, range:4, heal:0}, 3:{hp:-1200, atk:130, def:-10, aspd:0.45, range:4, heal:0} },
    cler: { 1:{hp:-250, atk:-25, def:-5, aspd:-0.2, range:2, heal:65}, 2:{hp:-450, atk:-27, def:-5, aspd:-0.2, range:2, heal:150}, 3:{hp:-600, atk:-48, def:-5, aspd:-0.2, range:2, heal:300} },
  },
  jobs:{
    war: {hp:0, atk:0, def:0, aspd:0, range:0, heal:0, mana:0},
    knight: {hp:410, atk:-18.1, def:10, aspd:-0.05, range:0, heal:0, mana:55},
    berserker: {hp:-400, atk:18.35, def:-11, aspd:0.1, range:0, heal:0, mana:0},
    paladin: {hp:370, atk:-18, def:10, aspd:-0.15, range:0, heal:180, mana:55},
    guardian: {hp:1810, atk:-61.2, def:20, aspd:-0.15, range:0, heal:-60, mana:0},
    swordsaint: {hp:-1550, atk:54, def:-15, aspd:0.35, range:0, heal:-60, mana:50},
    warlord: {hp:-590, atk:25.2, def:-15, aspd:-0.15, range:0, heal:-60, mana:95},
    mage: {hp:0, atk:0, def:0, aspd:0, range:0, heal:0, mana:40},
    pyro: {hp:0, atk:12.5, def:0, aspd:0, range:0, heal:0, mana:70},
    frost: {hp:70, atk:-30, def:2, aspd:0, range:0, heal:0, mana:40},
    archmage: {hp:0, atk:80, def:0, aspd:-0.05, range:1, heal:0, mana:100},
    inferno: {hp:0, atk:20, def:0, aspd:0.02, range:0, heal:0, mana:100},
    frostlord: {hp:200, atk:-28, def:2, aspd:-0.05, range:0, heal:0, mana:100},
    chrono: {hp:300, atk:-84, def:2, aspd:0.09, range:0, heal:0, mana:110},
    arch: {hp:0, atk:0, def:0, aspd:0, range:0, heal:0, mana:0},
    sniper: {hp:-80, atk:40, def:0, aspd:-0.56, range:1, heal:0, mana:80},
    ranger: {hp:0, atk:-30, def:0, aspd:0.52, range:-1, heal:0, mana:0},
    hawkeye: {hp:0, atk:110, def:0, aspd:-0.61, range:2, heal:0, mana:110},
    shadow: {hp:0, atk:30, def:0, aspd:-0.25, range:1, heal:0, mana:90},
    storm: {hp:100, atk:-90, def:0, aspd:0.95, range:-1, heal:0, mana:200},
    arbalest: {hp:100, atk:10, def:0, aspd:-0.01, range:-1, heal:0, mana:100},
    cler: {hp:0, atk:0, def:0, aspd:0, range:0, heal:0, mana:45},
    healer: {hp:0, atk:-18, def:0, aspd:0, range:0, heal:53, mana:45},
    judge: {hp:50, atk:18, def:0, aspd:0, range:0, heal:-55, mana:80},
    archbishop: {hp:0, atk:-32, def:0, aspd:0, range:1, heal:50, mana:80},
    lifebinder: {hp:0, atk:-32, def:0, aspd:0, range:0, heal:71.5, mana:80},
    crusader: {hp:2440, atk:48, def:19, aspd:0, range:-2, heal:-152.5, mana:0},
    exorcist: {hp:0, atk:16, def:0, aspd:0, range:0, heal:-152.5, mana:80},
  },
  summons:{
    demon: { 1:{hp:1750, atk:55, def:18, aspd:1, range:1, heal:0, mana:0}, 2:{hp:3150, atk:99, def:18, aspd:1, range:1, heal:0, mana:0}, 3:{hp:5600, atk:176, def:18, aspd:1, range:1, heal:0, mana:0} },
  },
  enemies:{
    goblin: {hp:1300, atk:40, def:10, aspd:1.2, range:1, mana:0},
    skeleton: {hp:420, atk:58, def:0, aspd:0.9, range:4, mana:0},
    cultist: {hp:480, atk:75, def:0, aspd:0.6, range:3, mana:0},
    orcboss: {hp:10500, atk:120, def:30, aspd:0.6, range:1, mana:0},
    wolf: {hp:900, atk:36, def:6, aspd:1.7, range:1, mana:0},
    shaman: {hp:520, atk:30, def:2, aspd:0.7, range:3, mana:0},
    golem: {hp:14000, atk:100, def:45, aspd:0.45, range:1, mana:0},
    lich: {hp:6000, atk:125, def:5, aspd:0.55, range:4, mana:0},
  },
};
