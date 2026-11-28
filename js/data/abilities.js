'use strict';
/* data/abilities.js — 어빌리티(능력) 정의  (GAS의 Gameplay Ability처럼: 능력 하나 = 정의 하나, 캐릭터는 id 목록만 가짐)
 *  캐릭터(data/units.js jobs·enemies·summons)의 abilities:['id', …] 목록이 그 캐릭터의 능력을 정함
 *   → 같은 능력을 여러 직업에 재사용 · 목록만 바꿔 교체 · 아이템이 유닛에 능력을 더 붙임 (App.units.grant)
 *  실행은 js/abilities.js (Ability 클래스 · 어빌리티 시스템). 코드가 필요한 특수 능력은 그 파일에서 Ability를 상속해 등록
 *
 *  ── 어빌리티 필드 ──────────────────────────────────────────────────
 *   name · desc · icon    표시 이름 · 설명 · 아이콘 글자
 *   tags                  분류 표시 (예: ['active','heal']) — 지금은 표시·검색용
 *   mana                  (마나 어빌리티) 기본 최대 마나 — 캐릭터 능력치 mana가 0일 때 씀 (아이템으로 받은 경우 등). 캐릭터 값이 있으면 그쪽이 우선
 *   on        발동 시점:  'cast' 마나가 가득 차면 (액티브 — 최대 마나 = 캐릭터 능력치 mana, 마나는 엑셀 Rules의 manaPerHit·manaPerSec)
 *                        'battleStart' 전투 시작 · 'attack' 기본 공격할 때 · 'hit' 기본 공격이 맞았을 때 · 'damaged' 피해를 받았을 때
 *                        'kill' 적을 쓰러뜨렸을 때 · 'allyDeath' 아군이 쓰러졌을 때 · 'death' 내가 쓰러질 때(부활 가능)
 *                        'every' value초마다 · 'hpBelow' 체력 비율이 value 아래로 처음 내려갔을 때 · 'always' 항상(scale 효과용)
 *             ※ 마나 능력('cast')이 여러 개면 목록의 첫 번째만 씀 (마나는 하나)
 *   value · every · chance · cooldown · once   (every: N번째마다 — 예 attack + every:3 = 3타마다)
 *   effects   효과 목록 [{ effect, target, fx, delay, … }]
 *     target  'self' · 'target'(지금 표적 / 맞은 적 / 나를 때린 적) · 'allies' · 'alliesNear'(radius칸) · 'allyLowest'
 *             'foes' · 'foesNear'(radius) · 'front'(앞쪽 열 3칸, radius=위아래) · 'foesArea'(적이 가장 몰린 곳 중심 정사각형, radius 1 = 3×3)
 *             대상 옵션: count 최대 몇 명 · includeSelf 자신 포함 · sort:'lowestHp'
 *     effect  'buff'   {stat:'atk'|'def'|'aspd'|'range'|'heal'|'hp', mul, add, dur(초, 0 = 전투 끝까지)}
 *             'heal'   {amount | ratio 대상 최대 체력 비율 | dmgRatio 방금 준·받은 피해 비율 | healMul 내 회복량 배율 | atkMul 내 공격력 배율}
 *             'damage' {mul 내 공격력 배율 (방어 적용)}
 *             'status' {status:'slow', mul, dur} | {status:'burn', ratio, dur} | {status:'stun', dur}
 *             'mana'   {amount | full:true}     'summon' {unit: summons id, max}     'scale' {stat, max} (on:'always')
 *             'revive' {hpRatio} (on:'death')
 *     fx      연출: 'slash3' · 'meteor' · 'rally' · 'holyheal' · 'chain' · 'summon' · 'timewarp'
 */
App.data=App.data||{};
App.data.abilities={
  // ---- 전사 계열 ----
  bloodlust:{ name:'피의 광란', icon:'🩸', tags:['passive'], desc:'체력이 낮을수록 공격 속도 증가 (체력 0에 가까우면 최대 +100%)',
    on:'always', effects:[{effect:'scale', target:'self', stat:'aspd', max:1.0}] },
  lifesteal:{ name:'흡혈', icon:'🦇', tags:['passive'], desc:'기본 공격으로 준 피해의 12%만큼 회복',
    on:'hit', effects:[{effect:'heal', target:'self', dmgRatio:0.12}] },
  holy_light:{ name:'수호의 빛', icon:'✚', tags:['active','heal'], mana:60, desc:'주변 8칸 안(자신 포함)에서 체력이 낮은 아군 2명을 회복 (회복량 ×3)',
    on:'cast', effects:[{effect:'heal', target:'alliesNear', radius:1, includeSelf:true, sort:'lowestHp', count:2, healMul:3, fx:'holyheal'}] },
  triple_slash:{ name:'삼연참', icon:'⚔', tags:['passive','aoe'], desc:'기본 공격 3번마다 앞쪽 3칸을 한꺼번에 벰 (공격력 ×1.5)',
    on:'attack', every:3, effects:[{effect:'damage', target:'front', radius:1, mul:1.5, fx:'slash3'}] },
  war_cry:{ name:'전장의 함성', icon:'📯', tags:['active','buff'], mana:70, desc:'주변 2칸 아군(자신 포함) 사기 진작 — 공격력 +25% · 공격 속도 +20% (6초)',
    on:'cast', effects:[{effect:'buff', target:'alliesNear', radius:2, includeSelf:true, stat:'atk', mul:1.25, dur:6, fx:'rally'},
                        {effect:'buff', target:'alliesNear', radius:2, includeSelf:true, stat:'aspd', mul:1.2, dur:6}] },
  // ---- 마법사 계열 ----
  summon_demon:{ name:'악마 소환', icon:'😈', tags:['active','summon'], mana:100, desc:'곁에 악마를 불러냄 (동시에 1마리, 내 성급만큼 강해짐)',
    on:'cast', effects:[{effect:'summon', target:'self', unit:'demon', max:1, fx:'summon'}] },
  meteor:{ name:'메테오', icon:'☄', tags:['active','aoe'], mana:80, desc:'적이 가장 많이 모인 9칸에 메테오 — 공격력 ×2.2 피해 + 화상 3초',
    on:'cast', effects:[{effect:'damage', target:'foesArea', radius:1, mul:2.2, delay:0.7, impact:'fire', fx:'meteor'},
                        {effect:'status', target:'foesArea', radius:1, status:'burn', ratio:0.3, dur:3, delay:0.7}] },
  time_warp:{ name:'시간 가속', icon:'⏩', tags:['active','support'], mana:90, desc:'다른 아군 모두의 마나를 가득 채움 — 능력을 곧바로 다시 쓰게 함',
    on:'cast', effects:[{effect:'mana', target:'allies', full:true, fx:'timewarp'}] },
  // ---- 성직자 계열 ----
  judgement_chain:{ name:'심판의 사슬', icon:'⛓', tags:['active','cc'], mana:60, desc:'표적을 사슬로 묶어 1.5초 기절 + 공격력 ×1.2 신성 피해',
    on:'cast', effects:[{effect:'status', target:'target', status:'stun', dur:1.5, fx:'chain'},
                        {effect:'damage', target:'target', mul:1.2, impact:'holy'}] },
};
