'use strict';
/* data/units.js — 캐릭터 데이터 (아군 직업 · 적군 · 공통 규칙) — 능력치 숫자는 엑셀에 있음 ★
 *  ★ 능력치(체력·공격·방어·공속·사거리·회복)와 성급 배율·방어 상수는 엑셀 data/CharacterAttributeSet.xlsx → tools/sync-attributes.cmd → data/attributes.js
 *    (units.js가 불러올 때 여기 정의에 채워 넣음 — 이 파일에는 능력치 숫자를 적지 않음)
 *  이 파일: 직업 트리 · 이름·그림 · 기본 공격 · 패시브 · 강화 효과
 *  게임 안의 ⚖ 밸런스 편집기(설정 → 밸런스, Shift+E)에서 고친 값은 그 위에 덮어쓰기로 저장(브라우저 저장소) → 엑셀·이 파일에 옮겨 적으면 확정
 *
 *  ── 아군 직업 jobs[id] ─────────────────────────────────────────────
 *   type      직군 (war 전사 · mage 마법사 · arch 궁수 · cler 성직자)
 *   parent    승급 전 직업 id (기본 직군은 null — 기본 직군 id = 직군 id)
 *             기본 직군 → (2성) parent가 직군인 직업 → (3성) parent가 그 직업인 직업
 *   name·ico·img  이름 · 아이콘 글자 · 초상화 그림
 *   role      툴팁 역할 표시 · desc 승급 창 설명
 *   stats     1성 능력치 — 엑셀 Ally 시트에서 채워짐 (성급이 오르면 rules.starMul만큼 곱함)
 *             hp 체력 · atk 공격력 · def 방어 · aspd 초당 공격 횟수 · range 사거리(칸) · heal 회복량(회복 공격일 때)
 *   attack    기본 공격 1종 (아래 '공격 필드')
 *   passives  패시브 목록 (아래 '패시브 필드') — 지금은 모두 비어 있음
 *
 *  ── 공격 필드 attack (없으면 기본값) ───────────────────────────────
 *   name      표시 이름
 *   kind      'melee' 근접(즉시 명중) | 'shot' 투사체(날아가서 명중) | 'heal' 회복(다친 아군 → 없으면 fallback 공격)
 *   fx        휘두르기 연출 (melee): 'slash' | 'slash_heavy' | 'smite'
 *   proj      투사체 모양 (shot): 'arrow' | 'bolt' | 'fire' | 'frost' | 'holy' | 'time' | 'dark'
 *   projSpeed 투사체 속도 (칸/초, 기본 9)
 *   impact    명중 연출 색: 'hit' | 'fire' | 'frost' | 'holy' | 'time' | 'dark' | 'heal'
 *   mul       피해 배율 (기본 1)
 *   splash    광역 반경 (칸, 0 = 단일) · splashMul 주변 피해 배율 (기본 0.6)
 *   crit      {chance, mul} 치명타
 *   slow      {mul, dur} 둔화 (이동·공격 속도에 곱함, 초)
 *   burn      {ratio, dur} 화상 (초당 공격력×ratio, 방어 무시, 초)
 *   multi     한 번에 노리는 적 수 (기본 1)
 *   pierce    true = 일직선 관통 (사거리 끝까지 경로의 적 모두)
 *   pick      표적 고르기: 'nearest'(기본) | 'farthest' | 'lowest'(체력 비율 가장 낮은 적)
 *   fallback  (heal 전용) 다친 아군이 없을 때 쓸 공격
 *
 *  ── 패시브 필드 passives[] (skills.js가 실행) ───────────────────────
 *   { name, desc, on, value, chance, cooldown, once, do:[효과, ...] }
 *   on        언제: 'battleStart' 전투 시작 · 'attack' 기본 공격할 때 · 'hit' 내 공격이 맞았을 때 · 'damaged' 피해를 받았을 때
 *                   'kill' 적을 쓰러뜨렸을 때 · 'allyDeath' 아군이 쓰러졌을 때 · 'death' 내가 쓰러질 때(부활 가능)
 *                   'every' value초마다 · 'hpBelow' 체력 비율이 value 아래로 처음 내려갔을 때
 *   chance    발동 확률 (기본 1) · cooldown 재발동 대기(초) · once true = 전투당 한 번
 *   do        효과 목록 — 공통: effect, target, radius(칸, *Near 대상)
 *     target  'self' 자신 · 'target' 상대(맞은 적 / 나를 때린 적) · 'allies' 아군 전체 · 'alliesNear' 주변 아군(radius)
 *             'allyLowest' 체력 비율 가장 낮은 아군 · 'foes' 적 전체 · 'foesNear' 주변 적(radius)
 *     effect  'buff'   {stat:'atk'|'def'|'aspd'|'range'|'heal'|'hp', mul, add, dur(초, 0 = 전투 끝까지)}
 *             'heal'   {amount 고정량 | ratio 대상 최대 체력 비율 | dmgRatio 방금 준·받은 피해 비율}
 *             'damage' {mul 내 공격력 배율 (방어 적용)}
 *             'status' {status:'slow', mul, dur} | {status:'burn', ratio, dur}
 *             'revive' {hpRatio} ('death'에서만 — 쓰러지는 대신 체력 비율로 일어남)
 *   예) 체력 50% 아래에서 공격력 +30%:  {name:'분노', on:'hpBelow', value:0.5, do:[{effect:'buff', target:'self', stat:'atk', mul:1.3}]}
 *       주변 아군 공격력 +15%:        {name:'지휘', on:'battleStart', do:[{effect:'buff', target:'alliesNear', radius:1, stat:'atk', mul:1.15}]}
 *
 *  ── 적군 enemies[id] ───────────────────────────────────────────────
 *   name · src 그림 · w,h 차지하는 칸 · facing 그림이 보는 방향 · role · epic · desc · stats(엑셀 Enemy 시트) · attack · passives (아군과 같은 형식)
 *   스테이지별 적 체력·공격 배율은 enemies.js의 LEVELS.scale
 *
 *  ── 공통 규칙 rules ────────────────────────────────────────────────
 *   starMul   성급 배율 (엑셀 Rules 시트) · starStats 성급 배율을 곱하는 능력치
 *   enh       강화 주사위 면 → 능력치 효과 {mul:{능력치:배율}, add:{능력치:더할 값}} (면 설명 글은 enhance.js)
 *   armorK    피해 = 공격력 × 배율 × armorK / (armorK + 방어)  (엑셀 Rules 시트)
 */
(()=>{
  const holyBolt={name:'신성 빛', kind:'shot', proj:'holy', impact:'holy', mul:0.8};
  App.data=App.data||{};
  App.data.units={
    rules:{
      starStats:['hp','atk','heal'],
      enh:{ atk:{mul:{atk:1.3}}, hp:{mul:{hp:1.5}}, spd:{mul:{aspd:1.3}}, armor:{add:{def:5}} },
    },

    jobs:{
      // ⚔ 전사 계열 — 근접
      war:        {type:'war', parent:null, name:'전사', ico:'♟', img:'art/war_base.png', role:'근접', desc:'앞줄에서 근접 공격',
                   attack:{name:'베기', kind:'melee', fx:'slash', impact:'hit'}, passives:[]},
      knight:     {type:'war', parent:'war', name:'기사', ico:'♞', img:'art/war_knight.png', role:'탱커', desc:'단단한 방어 · 앞줄에서 버팀',
                   attack:{name:'검 베기', kind:'melee', fx:'slash', impact:'hit'}, passives:[]},
      berserker:  {type:'war', parent:'war', name:'광전사', ico:'☠', img:'art/war_berserker.png', role:'근접 딜러', desc:'강한 공격 · 체력이 낮을수록 강해짐',
                   attack:{name:'도끼 내려찍기', kind:'melee', fx:'slash_heavy', impact:'hit', crit:{chance:.15, mul:1.8}}, passives:[]},
      paladin:    {type:'war', parent:'knight', name:'성기사', ico:'⚜', img:'art/war_paladin.png', role:'탱커 · 회복', desc:'방어 + 주변 아군 회복',
                   attack:{name:'신성 베기', kind:'melee', fx:'smite', impact:'holy'}, passives:[]},
      guardian:   {type:'war', parent:'knight', name:'수호기사', ico:'♖', img:'art/war_guardian.png', role:'탱커 · 보호', desc:'옆 아군의 피해를 대신 받음',
                   attack:{name:'방패 강타', kind:'melee', fx:'slash_heavy', impact:'hit', slow:{mul:.7, dur:1}}, passives:[]},
      swordsaint: {type:'war', parent:'berserker', name:'검성', ico:'✢', img:'art/war_swordsaint.png', role:'근접 딜러', desc:'연속 베기 · 공격 속도 증가',
                   attack:{name:'연속 베기', kind:'melee', fx:'slash', impact:'hit', crit:{chance:.3, mul:2}}, passives:[]},
      warlord:    {type:'war', parent:'berserker', name:'전쟁군주', ico:'♚', img:'art/war_warlord.png', role:'근접 · 아군 강화', desc:'주변 아군 공격력 증가',
                   attack:{name:'휩쓸기', kind:'melee', fx:'slash_heavy', impact:'hit', splash:1.1, splashMul:.5}, passives:[]},

      // 🔥 마법사 계열 — 투사체 광역
      mage:       {type:'mage', parent:null, name:'마법사', ico:'✶', img:'art/mage_base.png', role:'마법 · 광역', desc:'뒤에서 마력탄으로 광역 공격',
                   attack:{name:'마력탄', kind:'shot', proj:'fire', impact:'fire', splash:.8, splashMul:.4}, passives:[]},
      pyro:       {type:'mage', parent:'mage', name:'화염술사', ico:'☼', img:'art/mage_pyro.png', role:'마법 · 광역 화염', desc:'범위 화염 공격',
                   attack:{name:'화염구', kind:'shot', proj:'fire', impact:'fire', splash:1.1, splashMul:.6}, passives:[]},
      frost:      {type:'mage', parent:'mage', name:'빙결술사', ico:'❆', img:'art/mage_frost.png', role:'마법 · 둔화', desc:'적을 느리게 만듦',
                   attack:{name:'얼음 조각', kind:'shot', proj:'frost', impact:'frost', slow:{mul:.6, dur:2}}, passives:[]},
      archmage:   {type:'mage', parent:'pyro', name:'대마법사', ico:'✹', img:'art/mage_archmage.png', role:'마법 · 대폭발', desc:'강력한 광역 폭발',
                   attack:{name:'대화염구', kind:'shot', proj:'fire', impact:'fire', splash:1.6, splashMul:.7, projSpeed:7}, passives:[]},
      inferno:    {type:'mage', parent:'pyro', name:'폭염술사', ico:'♨', img:'art/mage_inferno.png', role:'마법 · 지속 화상', desc:'지속 화상 피해',
                   attack:{name:'업화', kind:'shot', proj:'fire', impact:'fire', splash:1, splashMul:.5, burn:{ratio:.25, dur:3}}, passives:[]},
      frostlord:  {type:'mage', parent:'frost', name:'서리군주', ico:'✻', img:'art/mage_frostlord.png', role:'마법 · 광역 빙결', desc:'넓은 범위를 얼림',
                   attack:{name:'혹한', kind:'shot', proj:'frost', impact:'frost', splash:1.3, splashMul:.6, slow:{mul:.5, dur:2.5}}, passives:[]},
      chrono:     {type:'mage', parent:'frost', name:'시간술사', ico:'⧗', img:'art/mage_chrono.png', role:'마법 · 행동 지연', desc:'적의 행동을 늦춤',
                   attack:{name:'시간 왜곡', kind:'shot', proj:'time', impact:'time', slow:{mul:.35, dur:2}}, passives:[]},

      // 🏹 궁수 계열 — 화살
      arch:       {type:'arch', parent:null, name:'궁수', ico:'➳', img:'art/arch_base.png', role:'원거리', desc:'멀리서 화살로 공격',
                   attack:{name:'화살', kind:'shot', proj:'arrow', impact:'hit', projSpeed:13}, passives:[]},
      sniper:     {type:'arch', parent:'arch', name:'저격수', ico:'⌖', img:'art/arch_sniper.png', role:'원거리 · 저격', desc:'긴 사거리 · 강한 한 발',
                   attack:{name:'조준 사격', kind:'shot', proj:'arrow', impact:'hit', projSpeed:18, crit:{chance:.35, mul:2}}, passives:[]},
      ranger:     {type:'arch', parent:'arch', name:'연사수', ico:'⇉', img:'art/arch_ranger.png', role:'원거리 · 연사', desc:'빠른 연사',
                   attack:{name:'속사', kind:'shot', proj:'arrow', impact:'hit', projSpeed:14}, passives:[]},
      hawkeye:    {type:'arch', parent:'sniper', name:'매의 눈', ico:'◉', img:'art/arch_hawkeye.png', role:'원거리 · 치명타', desc:'치명타 저격',
                   attack:{name:'급소 사격', kind:'shot', proj:'arrow', impact:'hit', projSpeed:20, crit:{chance:.5, mul:2.5}}, passives:[]},
      shadow:     {type:'arch', parent:'sniper', name:'그림자궁수', ico:'☽', img:'art/arch_shadow.png', role:'원거리 · 후열 우선', desc:'뒷줄 적을 먼저 노림',
                   attack:{name:'그림자 화살', kind:'shot', proj:'dark', impact:'dark', projSpeed:15, pick:'farthest'}, passives:[]},
      storm:      {type:'arch', parent:'ranger', name:'폭풍궁수', ico:'⋙', img:'art/arch_storm.png', role:'원거리 · 다중 사격', desc:'여러 발을 한꺼번에',
                   attack:{name:'폭풍 화살', kind:'shot', proj:'arrow', impact:'hit', projSpeed:15, multi:2}, passives:[]},
      arbalest:   {type:'arch', parent:'ranger', name:'석궁장인', ico:'⇥', img:'art/arch_arbalest.png', role:'원거리 · 관통', desc:'적을 꿰뚫는 사격',
                   attack:{name:'관통 볼트', kind:'shot', proj:'bolt', impact:'hit', projSpeed:16, pierce:true}, passives:[]},

      // ✙ 성직자 계열 — 회복 또는 신성 공격
      cler:       {type:'cler', parent:null, name:'성직자', ico:'☥', img:'art/cler_base.png', role:'지원 · 회복', desc:'다친 아군을 회복',
                   attack:{name:'치유의 빛', kind:'heal', impact:'heal', fallback:holyBolt}, passives:[]},
      healer:     {type:'cler', parent:'cler', name:'치유사', ico:'✙', img:'art/cler_healer.png', role:'지원 · 회복', desc:'아군 회복',
                   attack:{name:'치유', kind:'heal', impact:'heal', fallback:holyBolt}, passives:[]},
      judge:      {type:'cler', parent:'cler', name:'심판관', ico:'⚖', img:'art/cler_judge.png', role:'지원 · 신성 공격', desc:'적에게 신성 피해',
                   attack:{name:'심판의 빛', kind:'shot', proj:'holy', impact:'holy', pick:'lowest'}, passives:[]},
      archbishop: {type:'cler', parent:'healer', name:'대주교', ico:'✟', img:'art/cler_archbishop.png', role:'지원 · 광역 회복', desc:'넓은 범위 회복',
                   attack:{name:'광역 치유', kind:'heal', impact:'heal', splash:1.3, fallback:holyBolt}, passives:[]},
      lifebinder: {type:'cler', parent:'healer', name:'생명술사', ico:'✿', img:'art/cler_lifebinder.png', role:'지원 · 부활', desc:'쓰러진 아군 1회 부활',
                   attack:{name:'생명의 빛', kind:'heal', impact:'heal', fallback:holyBolt}, passives:[]},
      crusader:   {type:'cler', parent:'judge', name:'성전사', ico:'⛨', img:'art/cler_crusader.png', role:'근접 · 신성 공격', desc:'근접 + 신성 공격',
                   attack:{name:'신성 강타', kind:'melee', fx:'smite', impact:'holy'}, passives:[]},
      exorcist:   {type:'cler', parent:'judge', name:'퇴마사', ico:'❂', img:'art/cler_exorcist.png', role:'지원 · 강화 해제', desc:'적의 강화를 지움',
                   attack:{name:'퇴마 문양', kind:'shot', proj:'dark', impact:'dark', splash:.8, splashMul:.5}, passives:[]},
    },

    enemies:{
      goblin:  {name:'고블린', src:'art/enemy_goblin.png', w:1, h:1, facing:'right', role:'근접', desc:'빠르게 달려들어 단검으로 찌름',
                attack:{name:'단검 찌르기', kind:'melee', fx:'slash', impact:'hit'}, passives:[]},
      skeleton:{name:'해골 궁수', src:'art/enemy_skeleton.png', w:1, h:1, facing:'right', role:'원거리', desc:'뒤에서 화살로 약한 아군을 노림',
                attack:{name:'뼈 화살', kind:'shot', proj:'arrow', impact:'hit', projSpeed:12, pick:'lowest'}, passives:[]},
      cultist: {name:'광신도', src:'art/enemy_cultist.png', w:1, h:1, facing:'right', role:'마법', desc:'불꽃 마법으로 주변 칸까지 태움',
                attack:{name:'붉은 불꽃', kind:'shot', proj:'dark', impact:'fire', splash:1, splashMul:.5, burn:{ratio:.15, dur:2}}, passives:[]},
      orcboss: {name:'오크 대장', src:'art/enemy_orcboss.png', w:2, h:2, facing:'right', role:'에픽', epic:true, desc:'망치로 내려쳐 주변 아군을 함께 때림 · 체력이 절반 아래면 분노',
                attack:{name:'망치 내려치기', kind:'melee', fx:'slash_heavy', impact:'hit', splash:1.2, splashMul:.7}, passives:[]},
    },
  };
})();
