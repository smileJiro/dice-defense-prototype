'use strict';
/* data/balance-targets.js — 밸런싱 목표 값 (판정 기준)  ※ 근거·설명은 docs/balance/targets.md
 *  해석 단계(렌즈)가 이 값만 읽어 판정함 → 기준을 바꿀 때 코드를 고치지 않음
 *  값은 v1 초기값: 반복(iteration)하며 좁히거나 고치고, 고칠 때마다 version을 올리고 targets.md 변경 기록에 이유를 적음
 *  비율은 0~1, 시간은 전투 초 */
App.data=App.data||{};
App.data.balanceTargets={
  version:'targets-v9 (2026-12-06 — 마나 보정 · 한 방 ≥ 100 · v8: 직군 태그 → 스탯 경향 tagBands · v4: 단계 = 전직 차수 · 스탯 = 기초 + 직군 + 직업)',

  // ---- 표본 · 통계 (4.2) ----
  sampling:{
    defaultCount:400,     // 승률 ±5%p (95%) — 탐색·1차 측정
    decisionCount:1000,   // 승률 ±3%p — 패치 결정 전 확인
    seedBase:{ S1:1000, S2:2000, S3:3000, S4:4000, S5:5000, S6:6000, S7:7000, S8:8000, S9:9000, S10:10000, S11:11000 }, // 실험별 고정 시드 시작값 (공통 난수)
    bootstrapR:1000, alpha:0.05, multipleCompare:'BH',
  },
  // ---- 효과 크기 (이보다 작으면 유의해도 패치 대상 아님) ----
  effect:{ winDelta:{ normal:0.03, watch:0.06 }, metricRel:0.10 },

  // ---- L1 결과 ----
  outcome:{
    swapDelta:{ normal:0.03, watch:0.06 },           // S4: 기준 직업 대비 교체 승률 차 |Δ| — 정상 ≤3%p · 관찰 ≤6%p · 그 위 조정 후보
    pve:{ // S10 '소환만 하는 봇' 기준 스테이지 승률 목표 (라운드 진행에 따라 내려감)
      early:[0.90, 1.00], mid:[0.60, 0.85], boss:[0.45, 0.65], finalBoss:[0.40, 0.55], fullRunClear:[0.55, 0.75] },
  },

  // ---- L6 경험 (느낌) ----
  experience:{
    // 전투 시간: 기준 30초 — 전투마다 억지로 맞추지 않음 (초반은 짧고 후반으로 갈수록 길어지는 것, 빌드에 따라 빨리 끝나는 것도 자연스러움)
    //  판정은 크게 벗어날 때만: 평균이 band 밖이면 관찰, 개별 전투는 보지 않음
    duration:{ reference:30, band:[10, 45], boss:[20, 50] },
    timeoutRate:0.02,                                     // 시간 초과 비율 상한
    firstCastFrac:[0.15, 0.55],   // 마나 어빌리티 첫 사용 시점 / 전투 시간 — 전투 중반 전에 한 번은 보여야 함 (many는 앞쪽, burst는 뒤쪽)
    // 마나 어빌리티 사용 횟수 — 직업의 castType별 (기준 전투 30초 · 허수아비 S1에서 맞추고, 실전에서 ±40% 안이면 정상)
    castTypes:{ many:5, normal:3, burst:1.5 }, castTolerance:0.4,
    manaPerHit:10, startMana:0,
    neverCastRate:0.25,           // 마나 어빌리티를 한 번도 못 쓰고 끝난 비율 상한
  },

  // ---- L5 성장 곡선 ----
  //  power = 초당 피해 × 유효 체력 (EHP = 체력 × (armorK+방어)/armorK) — 같은 조건 S1 측정
  curve:{
    tierRatio:{ '2/1':[3.0, 3.6], '3/2':[3.0, 3.6] },  // 전직 단계: 1차 기본 직군 → 2차 직업 → 3차 직업. 3마리를 합쳤으니 ≥3배, 너무 크면 스노우볼
  },

  // ---- L4 정체성 (S3 표준 팀: 직군별 1명 2차 직업, 레벨 [2,6,9], 시드 40개 이상) ----
  //  share = 팀 안 비중. dealt = 실제 피해(소환수 포함), taken = 실제로 잃은 체력, splash = 내 피해 중 광역 비중,
  //  healRatio = 내 유효 회복 / 팀이 받은 피해, kill = 처치 비중, ccStun·ccSlow = 전투당 건 시간(초, 둔화는 강도 가중)
  standardTeam:{ slots:{war:4, mage:8, arch:9, cler:3}, tier:2, levels:[2,6,9], seeds:40 },
  identity:{
    war:  { taken:[0.40, 0.65], dealt:[0.00, 0.40] },
    mage: { splash:[0.25, 1.00], taken:[0.00, 0.25] },
    arch: { splash:[0.00, 0.20], dealt:[0.25, 0.50], kill:[0.10, 1.00] },
    cler: { healRatio:[0.15, 0.45], dealt:[0.00, 0.15] },
  },
  // 직업별 보조 역할 — 여기 있는 직업은 직군 기준 대신 이 기준을 씀 (예: 전사 중 근접 딜러, 마법사 중 제어, 성직자 중 CC)
  subRole:{
    bruiser: { jobs:['berserker','swordsaint','warlord'], use:{ taken:[0.35, 0.60], dealt:[0.30, 0.55] } },
    control: { jobs:['frost','frostlord','chrono'],       use:{ taken:[0.00, 0.25], ccAny:[2.0, 99] } },   // 광역 대신 제어 시간
    caster:  { jobs:['mage'],                             use:{ taken:[0.00, 0.25], dealt:[0.25, 0.50] } }, // 기본 직군: 광역 약함 허용
    judge:   { jobs:['judge','crusader','exorcist'],      use:{ dealt:[0.10, 0.35], ccStun:[0.8, 99] } },
    sniper:  { jobs:['storm'],                            use:{ splash:[0.00, 0.30], dealt:[0.25, 0.55] } }, // 다중 사격
  },
  carryCap:0.60,  // 표준 팀에서 한 유닛의 피해 비중 상한 (넘으면 혼자 다 하는 구조)

  // ---- 직군 태그 → 스탯 경향 (docs/design/13-tags.md · targets.md 17장) — App.sim.tagCheck()가 이 값으로 판정 ----
  //  ~Rel = 기준 대비 배율 — 아군·소환수: 같은 단계의 단계 기초(엑셀 Tier, 직군 추가 전) · 적: 일반 = 고블린, 에픽 = 오크 대장
  //   hpRel 체력 · dpsRel 초당 피해(공격력 × 공격 속도). 그 밖(def 방어 · mana 최대 마나 · aspd · range · heal)은 값 그대로
  //  'a+b' = 두 태그를 다 가질 때만. [최소, 최대]
  tagBands:{
    ally:{
      melee:{ hpRel:[1.4, 99], range:[1, 1] },
      ranged:{ hpRel:[0, 0.85], def:[0, 5], range:[3, 99] },
      'ranged+dealer':{ hpRel:[0, 0.7] },
      tank:{ hpRel:[1.5, 99], def:[18, 999] },
      dealer:{ dpsRel:[1.0, 99] },
      support:{ dpsRel:[0, 0.6] },
      control:{ dpsRel:[0, 1.4] },
      assassin:{ hpRel:[0, 1.6], dpsRel:[1.5, 99] },
      quick:{ mana:[1, 60] }, burst:{ mana:[100, 9999] },
      rapid:{ aspd:[1.5, 99] }, sniper:{ range:[5, 99] }, heal:{ heal:[1, 1e9] },
    },
    enemy:{
      melee:{ range:[1, 1] },
      ranged:{ hpRel:[0, 0.6], def:[0, 5], range:[3, 99] },
      tank:{ hpRel:[1.0, 99], def:[30, 999] },
      dealer:{ dpsRel:[0.8, 99] }, support:{ dpsRel:[0, 0.6] },
      assassin:{ hpRel:[0, 0.8], dpsRel:[1.2, 99] }, rapid:{ aspd:[1.5, 99] },
    },
  },

  // ---- L7 메타 건강 (S2 · S7) ----
  meta:{ diversity:0.75, topJobShare:0.40, dominance:0.20, dominanceWin:0.70 },

  // ---- S11 안전 (통과해야 밸런스 판정을 함) ----
  safety:{ invariantPass:1.0, determinismPass:1.0, maxCastsPerSec:3, timeoutRate:0.02 },
};
