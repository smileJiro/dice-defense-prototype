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
 *                        'allyDying' 아군이 쓰러지려 할 때(target:'target' = 그 아군, revive로 살릴 수 있음)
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
 *             'status' {status:'slow', mul, dur} | {status:'burn', ratio, dur} | {status:'stun', dur} | {status:'guard', ratio, dur} (대상이 받는 피해의 ratio를 시전자가 대신 받음, dur 없으면 전투 끝까지)
 *             'mana'   {amount | full:true}     'summon' {unit: summons id, max}     'scale' {stat, max} (on:'always')
 *             'revive' {hpRatio} (on:'death' 자신 / on:'allyDying' 그 아군)     'purge' 대상의 버프를 모두 지움
 *             'board'  {kind:'ooze', count, delay} 소환 보드 흔적 (보스) — combat:board 이벤트만 냄, 보드에 붙이는 건 board-hazards.js
 *     fx      연출: 'slash3' · 'meteor' · 'rally' · 'holyheal' · 'chain' · 'summon' · 'timewarp' · 'guardup' · 'blast' · 'frost' · 'volley'
 */
App.data=App.data||{};
App.data.abilities={
  // ---- 전사 계열 ----
  bloodlust:{ name:'피의 광란', icon:'🩸', tags:['passive'], desc:'체력이 낮을수록 공격 속도 증가 (체력 0에 가까우면 최대 +100%)',
    on:'always', effects:[{effect:'scale', target:'self', stat:'aspd', max:1.0}] },
  lifesteal:{ name:'흡혈', icon:'🦇', tags:['passive'], desc:'기본 공격으로 준 피해의 12%만큼 회복',
    on:'hit', effects:[{effect:'heal', target:'self', dmgRatio:0.12}] },
  holy_light:{ name:'수호의 빛', icon:'✚', tags:['active','heal'], mana:60, desc:'주변 8칸 안(자신 포함)에서 체력이 낮은 아군 2명을 회복 (회복량 ×2.4)',
    on:'cast', effects:[{effect:'heal', target:'alliesNear', radius:1, includeSelf:true, sort:'lowestHp', count:2, healMul:2.4, fx:'holyheal'}] }, // (×3 → ×2.4: 탱커가 회복의 19%를 맡던 것 — 2026-11-30)
  triple_slash:{ name:'삼연참', icon:'⚔', tags:['passive','aoe'], desc:'기본 공격 3번마다 앞쪽 3칸을 한꺼번에 벰 (공격력 ×1.5)',
    on:'attack', every:3, effects:[{effect:'damage', target:'front', radius:1, mul:1.5, fx:'slash3'}] }, // (검성은 회오리바람으로 바꿈 — 2026-12-02, 지금 쓰는 직업 없음)
  whirlwind:{ name:'회오리바람', icon:'🌪', tags:['active','cc'], mana:50, desc:'가장 먼 적에게 회오리바람을 날려 지나는 길의 모든 적을 1초 동안 띄우고(에어본), 이어서 그 적 곁으로 돌진',
    on:'cast', effects:[{effect:'status', target:'foesPath', width:0.6, status:'airborne', dur:1, fx:'whirlwind'},
                        {effect:'dash', target:'farthestFoe', delay:0.35}] },
  war_cry:{ name:'전장의 함성', icon:'📯', tags:['active','buff'], mana:70, desc:'주변 2칸 아군(자신 포함) 사기 진작 — 공격력 +25% · 공격 속도 +20% (6초)',
    on:'cast', effects:[{effect:'buff', target:'alliesNear', radius:2, includeSelf:true, stat:'atk', mul:1.25, dur:6, fx:'rally'},
                        {effect:'buff', target:'alliesNear', radius:2, includeSelf:true, stat:'aspd', mul:1.2, dur:6}] },
  // ---- 마법사 계열 ----
  summon_demon:{ name:'악마 소환', icon:'😈', tags:['active','summon'], mana:100, desc:'곁에 악마를 불러냄 (동시에 1마리, 내 단계만큼 강해짐)',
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

  // ==== 나머지 직업 (임시 설계 — 기획 확정 전) ====
  // ---- 전사 계열 ----
  steadfast:{ name:'불굴', icon:'🛡', tags:['passive','tank'], desc:'체력이 처음으로 50% 아래로 떨어지면 방어 +15 (전투 끝까지)',
    on:'hpBelow', value:0.5, effects:[{effect:'buff', target:'self', stat:'def', add:15, fx:'rally'}] },
  shield_wall:{ name:'방패 벽', icon:'🧱', tags:['active','tank'], mana:60, desc:'방패를 세워 5초 동안 방어 ×1.6, 최대 체력의 12% 회복',
    on:'cast', effects:[{effect:'buff', target:'self', stat:'def', mul:1.6, dur:5, fx:'guardup'}, {effect:'heal', target:'self', ratio:0.12}] },
  protector:{ name:'수호', icon:'⛨', tags:['passive','tank'], desc:'전투 시작부터 주변 8칸 아군이 받는 피해의 30%를 대신 받음',
    on:'battleStart', effects:[{effect:'status', target:'alliesNear', radius:1, status:'guard', ratio:0.3, fx:'guardup'}] },
  // ---- 마법사 계열 ----
  arcane_bolt:{ name:'비전 화살', icon:'✴', tags:['active'], mana:80, desc:'표적에게 강한 마력탄 — 공격력 ×2.2',
    on:'cast', effects:[{effect:'damage', target:'target', mul:2.2, impact:'fire', fx:'chain'}] },
  flame_burst:{ name:'화염 폭발', icon:'🔥', tags:['active','aoe'], mana:70, desc:'적이 몰린 9칸에 화염 폭발 — 공격력 ×1.5 + 화상 2초',
    on:'cast', effects:[{effect:'damage', target:'foesArea', radius:1, mul:1.5, impact:'fire', fx:'blast'},
                        {effect:'status', target:'foesArea', radius:1, status:'burn', ratio:0.25, dur:2}] },
  frost_nova:{ name:'서리 고리', icon:'❄', tags:['active','cc'], mana:60, desc:'적이 몰린 9칸을 얼려 3초 동안 50% 둔화 + 공격력 ×0.8',
    on:'cast', effects:[{effect:'damage', target:'foesArea', radius:1, mul:0.8, impact:'frost', fx:'frost'},
                        {effect:'status', target:'foesArea', radius:1, status:'slow', mul:0.5, dur:3}] },
  absolute_zero:{ name:'절대 영도', icon:'🧊', tags:['active','cc','aoe'], mana:80, desc:'적이 몰린 25칸(5×5)을 1.2초 얼림(기절) + 공격력 ×1.2',
    on:'cast', effects:[{effect:'damage', target:'foesArea', radius:2, mul:1.2, impact:'frost', fx:'frost'},
                        {effect:'status', target:'foesArea', radius:2, status:'stun', dur:1.2}] },
  // ---- 궁수 계열 ----
  quick_draw:{ name:'속사', icon:'➶', tags:['passive'], desc:'기본 공격 4번마다 표적에게 화살 한 발 더 (공격력 ×1)',
    on:'attack', every:4, effects:[{effect:'damage', target:'target', mul:1.0}] },
  headshot:{ name:'헤드샷', icon:'🎯', tags:['active'], mana:60, desc:'표적의 급소를 저격 — 공격력 ×3',
    on:'cast', effects:[{effect:'damage', target:'target', mul:3.0, fx:'chain'}] },
  momentum:{ name:'사냥 열기', icon:'💨', tags:['passive'], desc:'적을 쓰러뜨릴 때마다 공격 속도 +15% (전투 끝까지 쌓임)',
    on:'kill', effects:[{effect:'buff', target:'self', stat:'aspd', mul:1.15}] },
  weak_point:{ name:'약점 포착', icon:'👁', tags:['active'], mana:70, desc:'표적의 약점을 꿰뚫음 — 공격력 ×3.5',
    on:'cast', effects:[{effect:'damage', target:'target', mul:3.5, fx:'chain'}] },
  shadow_volley:{ name:'그림자 화살비', icon:'🌑', tags:['active','aoe'], mana:60, desc:'체력 비율이 낮은 적 3명에게 그림자 화살 — 공격력 ×1.5',
    on:'cast', effects:[{effect:'damage', target:'foes', count:3, sort:'lowestHp', mul:1.5, impact:'dark', fx:'volley'}] },
  storm_barrage:{ name:'폭풍 사격', icon:'🌪', tags:['active','aoe'], mana:80, desc:'모든 적에게 화살 비 — 공격력 ×0.8',
    on:'cast', effects:[{effect:'damage', target:'foes', mul:0.8, fx:'volley'}] },
  armor_piercer:{ name:'철갑 볼트', icon:'🔩', tags:['active','cc'], mana:70, desc:'표적에게 무거운 볼트 — 공격력 ×2.5 + 2초 동안 50% 둔화',
    on:'cast', effects:[{effect:'damage', target:'target', mul:2.5, fx:'chain'}, {effect:'status', target:'target', status:'slow', mul:0.5, dur:2}] },
  // ---- 성직자 계열 ----
  small_prayer:{ name:'작은 기도', icon:'🙏', tags:['active','heal'], mana:60, desc:'체력 비율이 가장 낮은 아군을 회복 (회복량 ×3)',
    on:'cast', effects:[{effect:'heal', target:'allyLowest', healMul:3, fx:'holyheal'}] },
  healing_wave:{ name:'치유의 물결', icon:'💧', tags:['active','heal'], mana:70, desc:'체력 비율이 낮은 아군 3명을 회복 (회복량 ×1.9)',
    on:'cast', effects:[{effect:'heal', target:'allies', includeSelf:true, sort:'lowestHp', count:3, healMul:1.9, fx:'holyheal'}] }, // (회복을 스킬로만 하면서 ×1.9 · 자주 — 2026-11-30)
  sanctuary:{ name:'성역', icon:'⛪', tags:['active','heal'], mana:90, desc:'모든 아군을 최대 체력의 14%만큼 회복',
    on:'cast', effects:[{effect:'heal', target:'allies', includeSelf:true, ratio:0.14, fx:'holyheal'}] }, // (25% → 14%, 한 방 → 평균 — 회복을 스킬로만, 2026-11-30)
  life_spring:{ name:'생명의 샘', icon:'🌿', tags:['active','heal'], mana:80, desc:'체력 비율이 낮은 아군 2명을 회복 (회복량 ×2.4)',
    on:'cast', effects:[{effect:'heal', target:'allies', includeSelf:true, sort:'lowestHp', count:2, healMul:2.4, fx:'holyheal'}] },
  resurrection:{ name:'부활', icon:'✿', tags:['passive','support'], desc:'아군이 처음 쓰러지려 할 때 체력 40%로 되살림 (전투당 한 번)',
    on:'allyDying', once:true, effects:[{effect:'revive', target:'target', hpRatio:0.4, fx:'holyheal'}] },
  holy_brand:{ name:'신성 낙인', icon:'✝', tags:['passive','cc'], desc:'기본 공격 4번마다 표적을 0.8초 기절시키고 공격력 ×1 신성 피해',
    on:'attack', every:4, effects:[{effect:'status', target:'target', status:'stun', dur:0.8, fx:'chain'}, {effect:'damage', target:'target', mul:1.0, impact:'holy'}] },
  exorcism:{ name:'퇴마', icon:'☯', tags:['active','cc'], mana:70, desc:'적이 몰린 9칸의 강화를 지우고 0.8초 기절 + 공격력 ×1',
    on:'cast', effects:[{effect:'purge', target:'foesArea', radius:1, fx:'blast'}, {effect:'status', target:'foesArea', radius:1, status:'stun', dur:0.8},
                        {effect:'damage', target:'foesArea', radius:1, mul:1.0, impact:'dark'}] },
  // ---- 적 ----
  enrage:{ name:'분노', icon:'💢', tags:['passive'], desc:'체력이 처음으로 50% 아래로 떨어지면 공격력 ×1.5 · 공격 속도 ×1.3 (전투 끝까지)',
    on:'hpBelow', value:0.5, effects:[{effect:'buff', target:'self', stat:'atk', mul:1.5, fx:'rally'}, {effect:'buff', target:'self', stat:'aspd', mul:1.3}] },
  // ---- 새 적 (exp/pixel-full, 임시 수치) ----
  pack_hunt:{ name:'무리 사냥', icon:'🐺', tags:['passive'], desc:'전투 시작 때 주변 8칸의 아군(늑대 포함) 공격 속도 +15% (전투 끝까지)',
    on:'battleStart', effects:[{effect:'buff', target:'alliesNear', radius:1, includeSelf:true, stat:'aspd', mul:1.15}] },
  dark_mend:{ name:'어둠의 치유', icon:'🌿', tags:['passive','heal'], desc:'5초마다 체력 비율이 가장 낮은 동료를 최대 체력의 12%만큼 회복',
    on:'every', value:5, effects:[{effect:'heal', target:'allyLowest', ratio:0.12, fx:'holyheal'}] },
  stone_skin:{ name:'돌 피부', icon:'🪨', tags:['passive','tank'], desc:'체력이 처음으로 50% 아래로 떨어지면 방어 +30 (전투 끝까지)',
    on:'hpBelow', value:0.5, effects:[{effect:'buff', target:'self', stat:'def', add:30, fx:'guardup'}] },
  death_nova:{ name:'죽음의 파동', icon:'☠', tags:['passive','aoe','cc'], desc:'7초마다 주변 2칸의 적에게 공격력 ×1 피해 + 2초 동안 40% 둔화',
    on:'every', value:7, effects:[{effect:'damage', target:'foesNear', radius:2, mul:1.0, impact:'dark', fx:'frost'},
                                  {effect:'status', target:'foesNear', radius:2, status:'slow', mul:0.6, dur:2}] },
  // ---- 보드 흔적 보스: 부패의 어미 (실험 — docs/drafts/monsters-bosses.md 4.2) ----
  ooze_spew:{ name:'토사', icon:'🟢', tags:['passive','board'], desc:'11초마다 1.2초 꿀렁인 뒤 소환 보드의 대기 노드 3개에 점액을 뱉음 (점액 노드는 체인에 이어지지 않음 · 모으는 중에 쓰러지면 취소)',
    on:'every', value:11, effects:[{effect:'board', target:'self', kind:'ooze', count:3, delay:1.2}] },
  ooze_split1:{ name:'분열', icon:'💧', tags:['passive','summon'], desc:'체력이 처음으로 66% 아래로 떨어지면 작은 점액 2마리가 떨어져 나옴',
    on:'hpBelow', value:0.66, effects:[{effect:'summon', target:'self', unit:'ooze_small', max:2, fx:'summon'}, {effect:'summon', target:'self', unit:'ooze_small', max:2}] },
  ooze_split2:{ name:'분열', icon:'💧', tags:['passive','summon'], desc:'체력이 처음으로 33% 아래로 떨어지면 작은 점액 2마리가 더 떨어져 나옴',
    on:'hpBelow', value:0.33, effects:[{effect:'summon', target:'self', unit:'ooze_small', max:4, fx:'summon'}, {effect:'summon', target:'self', unit:'ooze_small', max:4}] },
  // ---- 보드 흔적 보스: 대지 분쇄자 (실험 — docs/drafts/monsters-bosses.md 4.3) ----
  crusher_quake:{ name:'지진', icon:'🌋', tags:['passive','aoe','cc'], desc:'6초마다 주변 2칸의 적에게 공격력 ×0.8 피해 + 0.5초 기절',
    on:'every', value:6, effects:[{effect:'damage', target:'foesNear', radius:2, mul:0.8, impact:'hit', fx:'quake'},
                                  {effect:'status', target:'foesNear', radius:2, status:'stun', dur:0.5}] },
  crusher_slam:{ name:'대지 내려찍기', icon:'🎲', tags:['passive','aoe','cc'], desc:'11초마다 빨간 주사위로 전장의 줄 하나를 정하고 2.5초 모은 뒤 그 줄의 적 모두에게 공격력 ×2.2 피해 + 1초 기절 (모으는 중 기절·에어본에 걸리면 취소되고 2초 더 기절)',
    on:'every', value:11, effects:[{effect:'slam', target:'self', delay:2.5, mul:2.2, stun:1, breakStun:2}] },
};
