'use strict';
/* attacks.js — 직업·적군별 기본 공격 정의 (데이터만. 실제 계산은 combat.js, 그림은 vfx 모듈)
 *  한 직업 = 기본 공격 1종. 새 직업·공격을 넣거나 바꿀 때는 아래 표만 고치면 됨
 *
 *  공격 정의 필드 (없으면 기본값)
 *   name     표시 이름
 *   kind     'melee' 근접(즉시 명중) | 'shot' 투사체(날아가서 명중) | 'heal' 회복(다친 아군 → 없으면 fallback 공격)
 *   fx       휘두르기 연출 이름 (melee): 'slash' | 'slash_heavy' | 'smite'
 *   proj     투사체 모양 (shot): 'arrow' | 'bolt' | 'fire' | 'frost' | 'holy' | 'time' | 'dark'
 *   projSpeed 투사체 속도 (칸/초, 기본 9)
 *   impact   명중 연출 색 계열: 'hit' | 'fire' | 'frost' | 'holy' | 'time' | 'dark' | 'heal'
 *   mul      피해 배율 (기본 1)
 *   splash   광역 반경 (칸, 0 = 단일) · splashMul 주변 피해 배율 (기본 0.6)
 *   crit     {chance, mul} 치명타
 *   slow     {mul, dur} 둔화 (이동·공격 속도에 곱함, 초)
 *   burn     {ratio, dur} 화상 (초당 공격력×ratio, 방어 무시, 초)
 *   multi    한 번에 노리는 적 수 (기본 1)
 *   pierce   true = 일직선 관통 (사거리 끝까지 경로의 적 모두)
 *   pick     표적 고르기: 'nearest'(기본) | 'farthest' | 'lowest'(체력 비율 가장 낮은 적)
 *   fallback (heal 전용) 다친 아군이 없을 때 쓸 공격 정의
 *  제공: App.attacks = { JOB, ENEMY, of(type, job), enemy(key) } */
(()=>{
  const holyBolt={name:'신성 빛', kind:'shot', proj:'holy', impact:'holy', mul:0.8};
  const JOB={
    // 전사 계열 — 근접
    war:        {name:'베기',       kind:'melee', fx:'slash',       impact:'hit'},
    knight:     {name:'검 베기',    kind:'melee', fx:'slash',       impact:'hit'},
    berserker:  {name:'도끼 내려찍기', kind:'melee', fx:'slash_heavy', impact:'hit', crit:{chance:.15, mul:1.8}},
    paladin:    {name:'신성 베기',  kind:'melee', fx:'smite',       impact:'holy'},
    guardian:   {name:'방패 강타',  kind:'melee', fx:'slash_heavy', impact:'hit', slow:{mul:.7, dur:1}},
    swordsaint: {name:'연속 베기',  kind:'melee', fx:'slash',       impact:'hit', crit:{chance:.3, mul:2}},
    warlord:    {name:'휩쓸기',     kind:'melee', fx:'slash_heavy', impact:'hit', splash:1.1, splashMul:.5},
    // 마법사 계열 — 투사체 광역
    mage:       {name:'마력탄',     kind:'shot', proj:'fire',  impact:'fire',  splash:.8, splashMul:.4},
    pyro:       {name:'화염구',     kind:'shot', proj:'fire',  impact:'fire',  splash:1.1, splashMul:.6},
    frost:      {name:'얼음 조각',  kind:'shot', proj:'frost', impact:'frost', slow:{mul:.6, dur:2}},
    archmage:   {name:'대화염구',   kind:'shot', proj:'fire',  impact:'fire',  splash:1.6, splashMul:.7, projSpeed:7},
    inferno:    {name:'업화',       kind:'shot', proj:'fire',  impact:'fire',  splash:1, splashMul:.5, burn:{ratio:.25, dur:3}},
    frostlord:  {name:'혹한',       kind:'shot', proj:'frost', impact:'frost', splash:1.3, splashMul:.6, slow:{mul:.5, dur:2.5}},
    chrono:     {name:'시간 왜곡',  kind:'shot', proj:'time',  impact:'time',  slow:{mul:.35, dur:2}},
    // 궁수 계열 — 화살
    arch:       {name:'화살',       kind:'shot', proj:'arrow', impact:'hit', projSpeed:13},
    sniper:     {name:'조준 사격',  kind:'shot', proj:'arrow', impact:'hit', projSpeed:18, crit:{chance:.35, mul:2}},
    ranger:     {name:'속사',       kind:'shot', proj:'arrow', impact:'hit', projSpeed:14},
    hawkeye:    {name:'급소 사격',  kind:'shot', proj:'arrow', impact:'hit', projSpeed:20, crit:{chance:.5, mul:2.5}},
    shadow:     {name:'그림자 화살', kind:'shot', proj:'dark', impact:'dark', projSpeed:15, pick:'farthest'},
    storm:      {name:'폭풍 화살',  kind:'shot', proj:'arrow', impact:'hit', projSpeed:15, multi:2},
    arbalest:   {name:'관통 볼트',  kind:'shot', proj:'bolt',  impact:'hit', projSpeed:16, pierce:true},
    // 성직자 계열 — 회복 또는 신성 공격
    cler:       {name:'치유의 빛',  kind:'heal', impact:'heal', fallback:holyBolt},
    healer:     {name:'치유',       kind:'heal', impact:'heal', fallback:holyBolt},
    archbishop: {name:'광역 치유',  kind:'heal', impact:'heal', splash:1.3, fallback:holyBolt},
    lifebinder: {name:'생명의 빛',  kind:'heal', impact:'heal', fallback:holyBolt},
    judge:      {name:'심판의 빛',  kind:'shot', proj:'holy', impact:'holy', pick:'lowest'},
    crusader:   {name:'신성 강타',  kind:'melee', fx:'smite', impact:'holy'},
    exorcist:   {name:'퇴마 문양',  kind:'shot', proj:'dark', impact:'dark', splash:.8, splashMul:.5},
  };
  const ENEMY={
    goblin:  {name:'단검 찌르기', kind:'melee', fx:'slash', impact:'hit'},
    skeleton:{name:'뼈 화살',     kind:'shot', proj:'arrow', impact:'hit', projSpeed:12, pick:'lowest'},
    cultist: {name:'붉은 불꽃',   kind:'shot', proj:'dark',  impact:'fire', splash:1, splashMul:.5, burn:{ratio:.15, dur:2}},
    orcboss: {name:'망치 내려치기', kind:'melee', fx:'slash_heavy', impact:'hit', splash:1.2, splashMul:.7},
  };
  const DEF={kind:'melee', fx:'slash', impact:'hit'};
  App.attacks={ JOB, ENEMY, of:(type, job)=>JOB[job] || JOB[type] || DEF, enemy:k=>ENEMY[k] || DEF };
})();
