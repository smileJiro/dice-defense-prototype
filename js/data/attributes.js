'use strict';
/* data/attributes.js — 캐릭터 초기 능력치 (Init Attribute Set)  ※ 자동 생성 파일: 직접 고치지 마세요
 *  원본: data/CharacterAttributeSet.xlsx → tools/sync-attributes.cmd 로 다시 만듦
 *  units.js가 읽어서 data/units.js의 직업·소환수(단계별 1·2·3차)·적 정의에 능력치(stats)와 공통 규칙(방어 상수·마나)을 채움 */
App.data=App.data||{};
App.data.attributes={
  source:'data/CharacterAttributeSet.xlsx', generated:'2026-11-28 14:42',
  rules:{ armorK:60, manaPerHit:10, manaPerSec:1 },
  // 최종 스탯 = tiers[단계] + classes[직군][단계] + jobs[직업] (최대 마나는 jobs 값 그대로)
  tiers:{
    1: {hp:400, atk:50, def:10, aspd:1, range:1, heal:0},
    2: {hp:720, atk:90, def:10, aspd:1, range:1, heal:0},
    3: {hp:1280, atk:160, def:10, aspd:1, range:1, heal:0},
  },
  classes:{
    war: { 1:{hp:200, atk:-5, def:10, aspd:0, range:0, heal:0}, 2:{hp:520, atk:1, def:15, aspd:0.05, range:0, heal:0}, 3:{hp:1260, atk:2, def:25, aspd:0.15, range:0, heal:24} },
    mage: { 1:{hp:-80, atk:20, def:-4, aspd:-0.3, range:2, heal:0}, 2:{hp:-140, atk:55, def:-4, aspd:-0.3, range:2, heal:0}, 3:{hp:-260, atk:153.5, def:-4, aspd:-0.25, range:2, heal:0} },
    arch: { 1:{hp:-20, atk:5, def:-2, aspd:0.2, range:3, heal:0}, 2:{hp:-40, atk:29, def:-2, aspd:0.4, range:4, heal:0}, 3:{hp:-60, atk:108.5, def:-2, aspd:0.45, range:4, heal:0} },
    cler: { 1:{hp:20, atk:-25, def:2, aspd:-0.2, range:2, heal:40}, 2:{hp:40, atk:-27, def:2, aspd:-0.2, range:2, heal:94}, 3:{hp:230, atk:-48, def:5, aspd:-0.2, range:2, heal:189} },
  },
  jobs:{
    war: {hp:0, atk:0, def:0, aspd:0, range:0, heal:0, mana:0},
    knight: {hp:164, atk:-18.1, def:10, aspd:-0.05, range:0, heal:0, mana:55},
    berserker: {hp:-160, atk:18.35, def:-11, aspd:0.1, range:0, heal:0, mana:0},
    paladin: {hp:148, atk:-18, def:10, aspd:-0.15, range:0, heal:72, mana:55},
    guardian: {hp:724, atk:-61.2, def:20, aspd:-0.15, range:0, heal:-24, mana:0},
    swordsaint: {hp:-620, atk:54, def:-15, aspd:0.35, range:0, heal:-24, mana:0},
    warlord: {hp:-236, atk:25.2, def:-15, aspd:-0.15, range:0, heal:-24, mana:95},
    mage: {hp:0, atk:0, def:0, aspd:0, range:0, heal:0, mana:40},
    pyro: {hp:-4, atk:12.5, def:0, aspd:0, range:0, heal:0, mana:70},
    frost: {hp:-4, atk:-12.7, def:0, aspd:0, range:0, heal:0, mana:40},
    archmage: {hp:4, atk:67.3, def:0, aspd:-0.05, range:1, heal:0, mana:150},
    inferno: {hp:4, atk:11.3, def:0, aspd:0.02, range:0, heal:0, mana:160},
    frostlord: {hp:4, atk:-11.1, def:0, aspd:-0.05, range:0, heal:0, mana:150},
    chrono: {hp:4, atk:-67.1, def:0, aspd:0.09, range:0, heal:0, mana:175},
    arch: {hp:0, atk:0, def:0, aspd:0, range:0, heal:0, mana:0},
    sniper: {hp:4, atk:29.5, def:0, aspd:-0.56, range:1, heal:0, mana:80},
    ranger: {hp:4, atk:-29.9, def:0, aspd:0.52, range:-1, heal:0, mana:0},
    hawkeye: {hp:-4, atk:83.5, def:0, aspd:-0.61, range:2, heal:0, mana:175},
    shadow: {hp:-4, atk:13.1, def:0, aspd:-0.25, range:1, heal:0, mana:115},
    storm: {hp:-4, atk:-92.5, def:0, aspd:0.95, range:-1, heal:0, mana:455},
    arbalest: {hp:-4, atk:-4.5, def:0, aspd:-0.01, range:-1, heal:0, mana:135},
    cler: {hp:0, atk:0, def:0, aspd:0, range:0, heal:0, mana:45},
    healer: {hp:-4, atk:-18, def:0, aspd:0, range:0, heal:21.2, mana:45},
    judge: {hp:-4, atk:18, def:0, aspd:0, range:0, heal:-22, mana:80},
    archbishop: {hp:-166, atk:-32, def:-3, aspd:0, range:1, heal:92.6, mana:170},
    lifebinder: {hp:-166, atk:-32, def:-3, aspd:0, range:0, heal:28.6, mana:0},
    crusader: {hp:506, atk:48, def:9, aspd:0, range:-2, heal:-61, mana:0},
    exorcist: {hp:-166, atk:16, def:-3, aspd:0, range:0, heal:-61, mana:80},
  },
  summons:{
    demon: { 1:{hp:700, atk:55, def:18, aspd:1, range:1, heal:0, mana:0}, 2:{hp:1260, atk:99, def:18, aspd:1, range:1, heal:0, mana:0}, 3:{hp:2240, atk:176, def:18, aspd:1, range:1, heal:0, mana:0} },
  },
  enemies:{
    goblin: {hp:520, atk:40, def:10, aspd:1.2, range:1, mana:0},
    skeleton: {hp:300, atk:50, def:4, aspd:0.9, range:4, mana:0},
    cultist: {hp:340, atk:65, def:5, aspd:0.6, range:3, mana:0},
    orcboss: {hp:4200, atk:120, def:30, aspd:0.6, range:1, mana:0},
  },
};
