'use strict';
/* data/attributes.js — 캐릭터 초기 능력치 (Init Attribute Set)  ※ 자동 생성 파일: 직접 고치지 마세요
 *  원본: data/CharacterAttributeSet.xlsx → tools/sync-attributes.cmd 로 다시 만듦
 *  units.js가 읽어서 data/units.js의 직업·소환수(성급별 ★1·★2·★3)·적 정의에 능력치(stats)와 공통 규칙(방어 상수·마나)을 채움 */
App.data=App.data||{};
App.data.attributes={
  source:'data/CharacterAttributeSet.xlsx', generated:'2026-11-28 11:41',
  rules:{ armorK:60, manaPerHit:5, manaPerSec:1 },
  jobs:{
    war: { 1:{hp:600, atk:45, def:20, aspd:1, range:1, heal:0, mana:0}, 2:{hp:1080, atk:81, def:20, aspd:1, range:1, heal:0, mana:0}, 3:{hp:1920, atk:144, def:20, aspd:1, range:1, heal:0, mana:0} },
    knight: { 1:{hp:780, atk:40.5, def:35, aspd:1, range:1, heal:0, mana:60}, 2:{hp:1404, atk:72.9, def:35, aspd:1, range:1, heal:0, mana:60}, 3:{hp:2496, atk:129.6, def:35, aspd:1, range:1, heal:0, mana:60} },
    berserker: { 1:{hp:600, atk:60.75, def:14, aspd:1.15, range:1, heal:0, mana:0}, 2:{hp:1080, atk:109.35, def:14, aspd:1.15, range:1, heal:0, mana:0}, 3:{hp:1920, atk:194.4, def:14, aspd:1.15, range:1, heal:0, mana:0} },
    paladin: { 1:{hp:840, atk:45, def:45, aspd:1, range:1, heal:30, mana:60}, 2:{hp:1512, atk:81, def:45, aspd:1, range:1, heal:54, mana:60}, 3:{hp:2688, atk:144, def:45, aspd:1, range:1, heal:96, mana:60} },
    guardian: { 1:{hp:1020, atk:31.5, def:55, aspd:1, range:1, heal:0, mana:0}, 2:{hp:1836, atk:56.7, def:55, aspd:1, range:1, heal:0, mana:0}, 3:{hp:3264, atk:100.8, def:55, aspd:1, range:1, heal:0, mana:0} },
    swordsaint: { 1:{hp:600, atk:67.5, def:20, aspd:1.5, range:1, heal:0, mana:0}, 2:{hp:1080, atk:121.5, def:20, aspd:1.5, range:1, heal:0, mana:0}, 3:{hp:1920, atk:216, def:20, aspd:1.5, range:1, heal:0, mana:0} },
    warlord: { 1:{hp:720, atk:58.5, def:20, aspd:1, range:1, heal:0, mana:70}, 2:{hp:1296, atk:105.3, def:20, aspd:1, range:1, heal:0, mana:70}, 3:{hp:2304, atk:187.2, def:20, aspd:1, range:1, heal:0, mana:70} },
    mage: { 1:{hp:320, atk:70, def:6, aspd:0.7, range:3, heal:0, mana:80}, 2:{hp:576, atk:126, def:6, aspd:0.7, range:3, heal:0, mana:80}, 3:{hp:1024, atk:224, def:6, aspd:0.7, range:3, heal:0, mana:80} },
    pyro: { 1:{hp:320, atk:87.5, def:6, aspd:0.7, range:3, heal:0, mana:70}, 2:{hp:576, atk:157.5, def:6, aspd:0.7, range:3, heal:0, mana:70}, 3:{hp:1024, atk:280, def:6, aspd:0.7, range:3, heal:0, mana:70} },
    frost: { 1:{hp:320, atk:73.5, def:6, aspd:0.7, range:3, heal:0, mana:60}, 2:{hp:576, atk:132.3, def:6, aspd:0.7, range:3, heal:0, mana:60}, 3:{hp:1024, atk:235.2, def:6, aspd:0.7, range:3, heal:0, mana:60} },
    archmage: { 1:{hp:320, atk:119, def:6, aspd:0.7, range:4, heal:0, mana:100}, 2:{hp:576, atk:214.2, def:6, aspd:0.7, range:4, heal:0, mana:100}, 3:{hp:1024, atk:380.8, def:6, aspd:0.7, range:4, heal:0, mana:100} },
    inferno: { 1:{hp:320, atk:101.5, def:6, aspd:0.77, range:3, heal:0, mana:80}, 2:{hp:576, atk:182.7, def:6, aspd:0.77, range:3, heal:0, mana:80}, 3:{hp:1024, atk:324.8, def:6, aspd:0.77, range:3, heal:0, mana:80} },
    frostlord: { 1:{hp:320, atk:94.5, def:6, aspd:0.7, range:3, heal:0, mana:80}, 2:{hp:576, atk:170.1, def:6, aspd:0.7, range:3, heal:0, mana:80}, 3:{hp:1024, atk:302.4, def:6, aspd:0.7, range:3, heal:0, mana:80} },
    chrono: { 1:{hp:320, atk:77, def:6, aspd:0.84, range:3, heal:0, mana:90}, 2:{hp:576, atk:138.6, def:6, aspd:0.84, range:3, heal:0, mana:90}, 3:{hp:1024, atk:246.4, def:6, aspd:0.84, range:3, heal:0, mana:90} },
    arch: { 1:{hp:380, atk:55, def:8, aspd:1.2, range:4, heal:0, mana:0}, 2:{hp:684, atk:99, def:8, aspd:1.2, range:4, heal:0, mana:0}, 3:{hp:1216, atk:176, def:8, aspd:1.2, range:4, heal:0, mana:0} },
    sniper: { 1:{hp:380, atk:82.5, def:8, aspd:0.84, range:6, heal:0, mana:60}, 2:{hp:684, atk:148.5, def:8, aspd:0.84, range:6, heal:0, mana:60}, 3:{hp:1216, atk:264, def:8, aspd:0.84, range:6, heal:0, mana:60} },
    ranger: { 1:{hp:380, atk:49.5, def:8, aspd:1.92, range:4, heal:0, mana:0}, 2:{hp:684, atk:89.1, def:8, aspd:1.92, range:4, heal:0, mana:0}, 3:{hp:1216, atk:158.4, def:8, aspd:1.92, range:4, heal:0, mana:0} },
    hawkeye: { 1:{hp:380, atk:110, def:8, aspd:0.84, range:7, heal:0, mana:70}, 2:{hp:684, atk:198, def:8, aspd:0.84, range:7, heal:0, mana:70}, 3:{hp:1216, atk:352, def:8, aspd:0.84, range:7, heal:0, mana:70} },
    shadow: { 1:{hp:380, atk:88, def:8, aspd:1.2, range:6, heal:0, mana:60}, 2:{hp:684, atk:158.4, def:8, aspd:1.2, range:6, heal:0, mana:60}, 3:{hp:1216, atk:281.6, def:8, aspd:1.2, range:6, heal:0, mana:60} },
    storm: { 1:{hp:380, atk:55, def:8, aspd:2.4, range:4, heal:0, mana:80}, 2:{hp:684, atk:99, def:8, aspd:2.4, range:4, heal:0, mana:80}, 3:{hp:1216, atk:176, def:8, aspd:2.4, range:4, heal:0, mana:80} },
    arbalest: { 1:{hp:380, atk:82.5, def:8, aspd:1.44, range:4, heal:0, mana:70}, 2:{hp:684, atk:148.5, def:8, aspd:1.44, range:4, heal:0, mana:70}, 3:{hp:1216, atk:264, def:8, aspd:1.44, range:4, heal:0, mana:70} },
    cler: { 1:{hp:420, atk:25, def:12, aspd:0.8, range:3, heal:40, mana:60}, 2:{hp:756, atk:45, def:12, aspd:0.8, range:3, heal:72, mana:60}, 3:{hp:1344, atk:80, def:12, aspd:0.8, range:3, heal:128, mana:60} },
    healer: { 1:{hp:420, atk:25, def:12, aspd:0.8, range:3, heal:64, mana:70}, 2:{hp:756, atk:45, def:12, aspd:0.8, range:3, heal:115.2, mana:70}, 3:{hp:1344, atk:80, def:12, aspd:0.8, range:3, heal:204.8, mana:70} },
    judge: { 1:{hp:420, atk:45, def:12, aspd:0.8, range:3, heal:40, mana:60}, 2:{hp:756, atk:81, def:12, aspd:0.8, range:3, heal:72, mana:60}, 3:{hp:1344, atk:144, def:12, aspd:0.8, range:3, heal:128, mana:60} },
    archbishop: { 1:{hp:420, atk:25, def:12, aspd:0.8, range:4, heal:88, mana:90}, 2:{hp:756, atk:45, def:12, aspd:0.8, range:4, heal:158.4, mana:90}, 3:{hp:1344, atk:80, def:12, aspd:0.8, range:4, heal:281.6, mana:90} },
    lifebinder: { 1:{hp:420, atk:25, def:12, aspd:0.8, range:3, heal:68, mana:0}, 2:{hp:756, atk:45, def:12, aspd:0.8, range:3, heal:122.4, mana:0}, 3:{hp:1344, atk:80, def:12, aspd:0.8, range:3, heal:217.6, mana:0} },
    crusader: { 1:{hp:630, atk:50, def:24, aspd:0.8, range:1, heal:40, mana:0}, 2:{hp:1134, atk:90, def:24, aspd:0.8, range:1, heal:72, mana:0}, 3:{hp:2016, atk:160, def:24, aspd:0.8, range:1, heal:128, mana:0} },
    exorcist: { 1:{hp:420, atk:40, def:12, aspd:0.8, range:3, heal:40, mana:70}, 2:{hp:756, atk:72, def:12, aspd:0.8, range:3, heal:72, mana:70}, 3:{hp:1344, atk:128, def:12, aspd:0.8, range:3, heal:128, mana:70} },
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
