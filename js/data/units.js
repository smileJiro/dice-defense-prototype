'use strict';
/* data/units.js — 캐릭터 데이터 (아군 직업 · 적군 · 공통 규칙) — 능력치 숫자는 엑셀에 있음 ※
 *  ※ 능력치(체력·공격·방어·공속·사거리·회복·최대 마나 — 직업×단계별)와 방어 상수·마나 규칙는 엑셀 data/CharacterAttributeSet.xlsx → tools/sync-attributes.cmd → data/attributes.js
 *    (units.js가 불러올 때 여기 정의에 채워 넣음 — 이 파일에는 능력치 숫자를 적지 않음)
 *  이 파일: 직업 트리 · 이름·그림 · 기본 공격 · 어빌리티 목록 · 강화 효과 · 소환수   (어빌리티 정의는 data/abilities.js)
 *  게임 안의 ⚖ 밸런스 편집기(설정 → 밸런스, Shift+E)에서 고친 값은 그 위에 덮어쓰기로 저장(브라우저 저장소) → 엑셀·이 파일에 옮겨 적으면 확정
 *
 *  ── 아군 직업 jobs[id] ─────────────────────────────────────────────
 *   tags      직군 태그 id 목록 — 거리 1개 + 역할 1개 + 특성 0~3개 (아래 tags 사전 · docs/design/13-tags.md). 스탯은 태그 경향을 따름
 *             (경향 검사: App.sim.tagCheck() — 기준 값은 data/balance-targets.js tagBands)
 *   type      직군 (war 전사 · mage 마법사 · arch 궁수 · cler 성직자)
 *   parent    승급 전 직업 id (기본 직군은 null — 기본 직군 id = 직군 id)
 *             기본 직군 → (2성) parent가 직군인 직업 → (3성) parent가 그 직업인 직업
 *   name·ico·img  이름 · 아이콘 글자 · 초상화 그림
 *   role      툴팁 역할 표시 · desc 승급 창 설명
 *   stats     직업 추가치 {hp, atk, def, aspd, range, heal(더하는 값), mana(최대 마나 — 그대로)} — 엑셀 Ally 시트
 *             최종 = 단계 기초(엑셀 Tier) + 직군 추가(엑셀 Class) + 직업 추가 (units.js Job.statsAt)
 *             hp 체력 · atk 공격력 · def 방어 · aspd 초당 공격 횟수 · range 사거리(칸) · heal 회복량(회복 공격일 때) · mana 최대 마나(마나로 쓰는 어빌리티가 있을 때)
 *   attack    기본 공격 1종 (아래 '공격 필드')
 *   abilities 어빌리티(능력) id 목록 — 정의는 data/abilities.js. 목록을 바꾸면 캐릭터 능력이 바뀜 (여러 직업이 같은 어빌리티를 써도 됨)
 *   castType  마나 어빌리티를 얼마나 자주 쓰는 직업인가 — 'many' 많이(기준 전투 30초에 5회) · 'normal' 평균(3회) · 'burst' 한 방형(1.5회)
 *             최대 마나(엑셀 mana)는 이 유형으로 계산 (App.sim.manaFor — docs/balance/targets.md 마나통)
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
 *  ── 적군 enemies[id] ───────────────────────────────────────────────
 *   tags · name · src 그림 · w,h 차지하는 칸 · facing 그림이 보는 방향 · role · epic · desc · stats(엑셀 Enemy 시트) · attack · abilities (아군과 같은 형식)
 *
 *  ── 소환수 summons[id] (어빌리티의 summon 효과로 나옴) ─────────────────
 *   name · ico 표시 글자 · color · stats(단계별 — 엑셀 Summon 시트, 시전자 단계 줄을 씀) · attack · abilities
 *   스테이지별 적 체력·공격 배율은 enemies.js의 LEVELS.scale
 *
 *  ── 공통 규칙 rules ────────────────────────────────────────────────
 *   tiers · classes  단계 기초 · 직군 추가 (엑셀 Tier · Class 시트 → attributes.js — units.js가 채움)
 *   enh       강화 주사위 면 → 능력치 효과 {mul:{능력치:배율}, add:{능력치:더할 값}} (면 설명 글은 enhance.js)
 *   armorK    피해 = 공격력 × 배율 × armorK / (armorK + 방어)  (엑셀 Rules 시트)
 *   manaPerHit · manaPerSec  마나 획득량 (엑셀 Rules 시트)
 */
(()=>{
  // 성직자 계열(성직자 · 치유사 · 대주교 · 생명술사)의 기본 공격 — 회복은 마나 스킬로만 (기본 공격 회복은 1.25초마다 끊임없이 들어와 힐러 둘이 서로 받치면 안 죽던 문제, 2026-11-30)
  const holyBolt={name:'신성 빛', kind:'shot', proj:'holy', impact:'holy', mul:0.8};
  App.data=App.data||{};
  App.data.units={
    rules:{
      enh:{ atk:{mul:{atk:1.3}}, hp:{mul:{hp:1.5}}, spd:{mul:{aspd:1.3}}, armor:{add:{def:5}} },
    },

    // 직군 태그 사전 — axis: range 거리(하나) · role 역할(하나) · trait 특성(여럿). 스탯 경향은 docs/design/13-tags.md
    tags:{
      melee:   {axis:'range', name:'근접',     desc:'앞줄에서 맞붙음 · 체력이 기준'},
      ranged:  {axis:'range', name:'원거리',   desc:'뒤에서 쏨 · 체력·방어가 낮음(물몸)'},
      tank:    {axis:'role',  name:'방어',     desc:'체력·방어 높음 · 공격 보통 이하'},
      dealer:  {axis:'role',  name:'딜러',     desc:'공격(초당 피해) 높음'},
      support: {axis:'role',  name:'지원',     desc:'회복·강화 · 공격 낮음'},
      control: {axis:'role',  name:'제어',     desc:'둔화·기절·해제 · 공격 보통'},
      quick:   {axis:'trait', name:'빠른 스킬', desc:'최대 마나 작음 → 스킬을 자주 씀'},
      burst:   {axis:'trait', name:'한 방',     desc:'최대 마나 큼 → 드물지만 강한 스킬'},
      assassin:{axis:'trait', name:'암살',     desc:'체력 낮은 편 · 공격·공격 속도 높음'},
      aoe:     {axis:'trait', name:'광역',     desc:'여러 적을 함께 때림 (광역·다중·관통)'},
      rapid:   {axis:'trait', name:'연사',     desc:'공격 속도 빠름 · 한 발은 약함'},
      sniper:  {axis:'trait', name:'저격',     desc:'사거리 김 · 공격 속도 느림 · 한 발이 셈'},
      heal:    {axis:'trait', name:'회복',     desc:'아군 체력을 채움'},
      buff:    {axis:'trait', name:'강화',     desc:'아군 능력을 올림 (공격력·마나)'},
      summon:  {axis:'trait', name:'소환',     desc:'소환수를 부름'},
      epic:    {axis:'trait', name:'에픽',     desc:'2×2 보스'},
    },

    jobs:{
      // ⚔ 전사 계열 — 근접
      war:        {tags:['melee','tank'], type:'war', parent:null, name:'전사', ico:'♟', img:'art/px/portraits/war.png', role:'근접', desc:'앞줄에서 근접 공격',
                   attack:{name:'베기', kind:'melee', fx:'slash', impact:'hit'}, abilities:['steadfast']},
      knight:     {tags:['melee','tank','quick'], type:'war', parent:'war', name:'기사', ico:'♞', img:'art/px/portraits/knight.png', role:'탱커', desc:'단단한 방어 · 앞줄에서 버팀',
                   castType:'many', attack:{name:'검 베기', kind:'melee', fx:'slash', impact:'hit'}, abilities:['shield_wall']},
      berserker:  {tags:['melee','dealer'], type:'war', parent:'war', name:'광전사', ico:'☠', img:'art/px/portraits/berserker.png', role:'근접 딜러', desc:'강한 공격 · 체력이 낮을수록 강해짐',
                   attack:{name:'도끼 내려찍기', kind:'melee', fx:'slash_heavy', impact:'hit', crit:{chance:.15, mul:1.8}}, abilities:['bloodlust','lifesteal']},
      paladin:    {tags:['melee','tank','heal','quick'], type:'war', parent:'knight', name:'성기사', ico:'⚜', img:'art/px/portraits/paladin.png', role:'탱커 · 회복', desc:'방어 + 주변 아군 회복',
                   castType:'many', attack:{name:'신성 베기', kind:'melee', fx:'smite', impact:'holy'}, abilities:['holy_light']},
      guardian:   {tags:['melee','tank'], type:'war', parent:'knight', name:'수호기사', ico:'♖', img:'art/px/portraits/guardian.png', role:'탱커 · 보호', desc:'옆 아군의 피해를 대신 받음',
                   attack:{name:'방패 강타', kind:'melee', fx:'slash_heavy', impact:'hit', slow:{mul:.7, dur:1}}, abilities:['protector']},
      swordsaint: {tags:['melee','dealer','assassin','quick'], type:'war', parent:'berserker', name:'검성', ico:'✢', img:'art/px/portraits/swordsaint.png', role:'근접 딜러 · 돌진', desc:'회오리바람으로 적을 띄우고 가장 먼 적에게 돌진',
                   attack:{name:'연속 베기', kind:'melee', fx:'slash', impact:'hit', crit:{chance:.3, mul:2}}, abilities:['whirlwind']},
      warlord:    {tags:['melee','dealer','buff'], type:'war', parent:'berserker', name:'전쟁군주', ico:'♚', img:'art/px/portraits/warlord.png', role:'근접 · 아군 강화', desc:'주변 아군 공격력 증가',
                   castType:'normal', attack:{name:'휩쓸기', kind:'melee', fx:'slash_heavy', impact:'hit', splash:1.1, splashMul:.5}, abilities:['war_cry']},

      // 🔥 마법사 계열 — 투사체 광역
      mage:       {tags:['ranged','dealer','aoe','quick'], type:'mage', parent:null, name:'마법사', ico:'✶', img:'art/px/portraits/mage.png', role:'마법 · 광역', desc:'뒤에서 마력탄으로 광역 공격',
                   castType:'many', attack:{name:'마력탄', kind:'shot', proj:'fire', impact:'fire', splash:.8, splashMul:.4}, abilities:['arcane_bolt']},
      pyro:       {tags:['ranged','dealer','aoe'], type:'mage', parent:'mage', name:'화염술사', ico:'☼', img:'art/px/portraits/pyro.png', role:'마법 · 광역 화염', desc:'범위 화염 공격',
                   castType:'normal', attack:{name:'화염구', kind:'shot', proj:'fire', impact:'fire', splash:1.1, splashMul:.6}, abilities:['flame_burst']},
      frost:      {tags:['ranged','control','quick'], type:'mage', parent:'mage', name:'빙결술사', ico:'❆', img:'art/px/portraits/frost.png', role:'마법 · 둔화', desc:'적을 느리게 만듦',
                   castType:'many', attack:{name:'얼음 조각', kind:'shot', proj:'frost', impact:'frost', slow:{mul:.6, dur:2}}, abilities:['frost_nova']},
      archmage:   {tags:['ranged','dealer','aoe','summon','burst'], type:'mage', parent:'pyro', name:'대마법사', ico:'✹', img:'art/px/portraits/archmage.png', role:'마법 · 소환', desc:'악마를 소환해 함께 싸움',
                   castType:'burst', attack:{name:'대화염구', kind:'shot', proj:'fire', impact:'fire', splash:1.6, splashMul:.7, projSpeed:7}, abilities:['summon_demon']},
      inferno:    {tags:['ranged','dealer','aoe','burst'], type:'mage', parent:'pyro', name:'폭염술사', ico:'♨', img:'art/px/portraits/inferno.png', role:'마법 · 지속 화상', desc:'지속 화상 피해',
                   castType:'burst', attack:{name:'업화', kind:'shot', proj:'fire', impact:'fire', splash:1, splashMul:.5, burn:{ratio:.25, dur:3}}, abilities:['meteor']},
      frostlord:  {tags:['ranged','control','aoe','burst'], type:'mage', parent:'frost', name:'서리군주', ico:'✻', img:'art/px/portraits/frostlord.png', role:'마법 · 광역 빙결', desc:'넓은 범위를 얼림',
                   castType:'burst', attack:{name:'혹한', kind:'shot', proj:'frost', impact:'frost', splash:1.3, splashMul:.6, slow:{mul:.5, dur:2.5}}, abilities:['absolute_zero']},
      chrono:     {tags:['ranged','control','buff','burst'], type:'mage', parent:'frost', name:'시간술사', ico:'⧗', img:'art/px/portraits/chrono.png', role:'마법 · 마나 가속', desc:'아군의 마나를 채워 능력을 빨리 돌림',
                   castType:'burst', attack:{name:'시간 왜곡', kind:'shot', proj:'time', impact:'time', slow:{mul:.35, dur:2}}, abilities:['time_warp']},

      // 🏹 궁수 계열 — 화살
      arch:       {tags:['ranged','dealer'], type:'arch', parent:null, name:'궁수', ico:'➳', img:'art/px/portraits/arch.png', role:'원거리', desc:'멀리서 화살로 공격',
                   attack:{name:'화살', kind:'shot', proj:'arrow', impact:'hit', projSpeed:13}, abilities:['quick_draw']},
      sniper:     {tags:['ranged','dealer','sniper'], type:'arch', parent:'arch', name:'저격수', ico:'⌖', img:'art/px/portraits/sniper.png', role:'원거리 · 저격', desc:'긴 사거리 · 강한 한 발',
                   castType:'normal', attack:{name:'조준 사격', kind:'shot', proj:'arrow', impact:'hit', projSpeed:18, crit:{chance:.35, mul:2}}, abilities:['headshot']},
      ranger:     {tags:['ranged','dealer','rapid'], type:'arch', parent:'arch', name:'연사수', ico:'⇉', img:'art/px/portraits/ranger.png', role:'원거리 · 연사', desc:'빠른 연사',
                   attack:{name:'속사', kind:'shot', proj:'arrow', impact:'hit', projSpeed:14}, abilities:['momentum']},
      hawkeye:    {tags:['ranged','dealer','sniper','burst'], type:'arch', parent:'sniper', name:'매의 눈', ico:'◉', img:'art/px/portraits/hawkeye.png', role:'원거리 · 치명타', desc:'치명타 저격',
                   castType:'burst', attack:{name:'급소 사격', kind:'shot', proj:'arrow', impact:'hit', projSpeed:20, crit:{chance:.5, mul:2.5}}, abilities:['weak_point']},
      shadow:     {tags:['ranged','dealer','sniper'], type:'arch', parent:'sniper', name:'그림자궁수', ico:'☽', img:'art/px/portraits/shadow.png', role:'원거리 · 후열 우선', desc:'뒷줄 적을 먼저 노림',
                   castType:'normal', attack:{name:'그림자 화살', kind:'shot', proj:'dark', impact:'dark', projSpeed:15, pick:'farthest'}, abilities:['shadow_volley']},
      storm:      {tags:['ranged','dealer','rapid','aoe','burst'], type:'arch', parent:'ranger', name:'폭풍궁수', ico:'⋙', img:'art/px/portraits/storm.png', role:'원거리 · 다중 사격', desc:'여러 발을 한꺼번에',
                   castType:'burst', attack:{name:'폭풍 화살', kind:'shot', proj:'arrow', impact:'hit', projSpeed:15, multi:2}, abilities:['storm_barrage']},
      arbalest:   {tags:['ranged','dealer','aoe'], type:'arch', parent:'ranger', name:'석궁장인', ico:'⇥', img:'art/px/portraits/arbalest.png', role:'원거리 · 관통', desc:'적을 꿰뚫는 사격',
                   castType:'normal', attack:{name:'관통 볼트', kind:'shot', proj:'bolt', impact:'hit', projSpeed:16, pierce:true}, abilities:['armor_piercer']},

      // ✙ 성직자 계열 — 회복 또는 신성 공격
      cler:       {tags:['ranged','support','heal','quick'], type:'cler', parent:null, name:'성직자', ico:'☥', img:'art/px/portraits/cler.png', role:'지원 · 회복', desc:'다친 아군을 회복',
                   castType:'many', attack:holyBolt, abilities:['small_prayer']},
      healer:     {tags:['ranged','support','heal','quick'], type:'cler', parent:'cler', name:'치유사', ico:'✙', img:'art/px/portraits/healer.png', role:'지원 · 회복', desc:'아군 회복',
                   castType:'many', attack:holyBolt, abilities:['healing_wave']},
      judge:      {tags:['ranged','control'], type:'cler', parent:'cler', name:'심판관', ico:'⚖', img:'art/px/portraits/judge.png', role:'지원 · 기절', desc:'적을 사슬로 묶어 기절시킴',
                   castType:'normal', attack:{name:'심판의 빛', kind:'shot', proj:'holy', impact:'holy', pick:'lowest'}, abilities:['judgement_chain']},
      archbishop: {tags:['ranged','support','heal'], type:'cler', parent:'healer', name:'대주교', ico:'✟', img:'art/px/portraits/archbishop.png', role:'지원 · 광역 회복', desc:'넓은 범위 회복',
                   castType:'normal', attack:holyBolt, abilities:['sanctuary']},
      lifebinder: {tags:['ranged','support','heal'], type:'cler', parent:'healer', name:'생명술사', ico:'✿', img:'art/px/portraits/lifebinder.png', role:'지원 · 부활', desc:'쓰러진 아군 1회 부활',
                   castType:'normal', attack:holyBolt, abilities:['life_spring','resurrection']},
      crusader:   {tags:['melee','tank'], type:'cler', parent:'judge', name:'성전사', ico:'⛨', img:'art/px/portraits/crusader.png', role:'근접 · 신성 공격', desc:'근접 + 신성 공격',
                   attack:{name:'신성 강타', kind:'melee', fx:'smite', impact:'holy'}, abilities:['holy_brand']},
      exorcist:   {tags:['ranged','control','aoe'], type:'cler', parent:'judge', name:'퇴마사', ico:'❂', img:'art/px/portraits/exorcist.png', role:'지원 · 강화 해제', desc:'적의 강화를 지움',
                   castType:'normal', attack:{name:'퇴마 문양', kind:'shot', proj:'dark', impact:'dark', splash:.8, splashMul:.5}, abilities:['exorcism']},
    },

    // 소환수 (어빌리티 summon 효과) — 능력치는 엑셀 Summon 시트 (단계별, 시전자 단계 줄을 씀)
    summons:{
      demon:{tags:['melee','tank'], name:'악마', ico:'😈', color:'#c58cff',
             attack:{name:'악마의 손톱', kind:'melee', fx:'slash_heavy', impact:'dark'}, abilities:[]},
      // 부패의 어미가 떨어뜨리는 작은 점액 (적 편 소환수) — 능력치는 시전자 비율 ofOwner (스테이지 배율을 따라감). stats는 자리만 (실험 — docs/drafts/monsters-bosses.md 4.2)
      ooze_small:{tags:['melee'], name:'작은 점액', ico:'🟢', color:'#7cc048', stats:{hp:1, atk:1, def:6, aspd:0.8, range:1, mana:0}, ofOwner:{hp:0.1, atk:0.45},
             attack:{name:'점액 덮치기', kind:'melee', fx:'slash', impact:'hit', burn:{ratio:.1, dur:2}}, abilities:[]},
    },

    enemies:{
      goblin:  {tags:['melee','dealer'], name:'고블린', src:'art/px/portraits/goblin.png', w:1, h:1, facing:'right', role:'근접', desc:'빠르게 달려들어 단검으로 찌름',
                attack:{name:'단검 찌르기', kind:'melee', fx:'slash', impact:'hit'}, abilities:[]},
      skeleton:{tags:['ranged','dealer'], name:'해골 궁수', src:'art/px/portraits/skeleton.png', w:1, h:1, facing:'right', role:'원거리', desc:'뒤에서 화살로 약한 아군을 노림',
                attack:{name:'뼈 화살', kind:'shot', proj:'arrow', impact:'hit', projSpeed:12, pick:'lowest'}, abilities:[]},
      cultist: {tags:['ranged','dealer','aoe'], name:'광신도', src:'art/px/portraits/cultist.png', w:1, h:1, facing:'right', role:'마법', desc:'불꽃 마법으로 주변 칸까지 태움',
                attack:{name:'붉은 불꽃', kind:'shot', proj:'dark', impact:'fire', splash:1, splashMul:.5, burn:{ratio:.15, dur:2}}, abilities:[]},
      orcboss: {tags:['melee','dealer','aoe','epic'], name:'오크 대장', src:'art/px/portraits/orcboss.png', w:2, h:2, facing:'right', role:'에픽', epic:true, desc:'망치로 내려쳐 주변 아군을 함께 때림 · 체력이 절반 아래면 분노',
                attack:{name:'망치 내려치기', kind:'melee', fx:'slash_heavy', impact:'hit', splash:1.2, splashMul:.7}, abilities:['enrage']},
      // ---- 새 적 (exp/pixel-full) — 능력치는 엑셀 Enemy 시트 (직군 태그 패치 때 옮김) ----
      wolf:    {tags:['melee','dealer','assassin','rapid'], name:'늑대', src:'art/px/portraits/wolf.png', w:1, h:1, facing:'right', role:'근접 · 빠름', desc:'무리 지어 빠르게 달려들어 물어뜯음',
                attack:{name:'물어뜯기', kind:'melee', fx:'slash', impact:'hit'}, abilities:['pack_hunt']},
      shaman:  {tags:['ranged','support','heal'], name:'고블린 주술사', src:'art/px/portraits/shaman.png', w:1, h:1, facing:'right', role:'지원 · 회복', desc:'뒤에서 독 기운을 쏘고, 다친 동료를 주기적으로 회복',
                attack:{name:'독 기운', kind:'shot', proj:'dark', impact:'dark'}, abilities:['dark_mend']},
      golem:   {tags:['melee','tank','aoe','epic'], name:'돌 골렘', src:'art/px/portraits/golem.png', w:2, h:2, facing:'right', role:'에픽 · 탱커', epic:true, desc:'느리지만 아주 단단함 · 체력이 절반 아래면 돌 피부로 방어 상승',
                attack:{name:'바위 주먹', kind:'melee', fx:'slash_heavy', impact:'hit', splash:1, splashMul:.5}, abilities:['stone_skin']},
      lich:    {tags:['ranged','dealer','aoe','epic'], name:'리치', src:'art/px/portraits/lich.png', w:2, h:2, facing:'right', role:'에픽 · 최종 보스', epic:true, desc:'멀리서 어둠의 구체로 광역 공격 · 7초마다 죽음의 파동으로 주변을 얼림',
                attack:{name:'어둠의 구체', kind:'shot', proj:'dark', impact:'dark', splash:1, splashMul:.6}, abilities:['death_nova']},
      // ---- 보드 흔적 보스 (실험 — docs/drafts/monsters-bosses.md 4.2 · 4.3) — 능력치는 임시로 여기 (엑셀에 없음) ----
      ooze:    {tags:['melee','tank','aoe','epic'], name:'부패의 어미', src:'art/px/portraits/ooze.png', w:2, h:2, facing:'right', role:'에픽 · 보스 · 오염', epic:true, desc:'느리고 질긴 점액 덩어리 · 11초마다 소환 보드에 점액을 뱉어 체인을 끊음 · 체력 66%·33%에서 작은 점액으로 갈라짐',
                stats:{hp:15000, atk:90, def:15, aspd:0.5, range:1, mana:0},
                attack:{name:'독 덮치기', kind:'melee', fx:'slash_heavy', impact:'hit', splash:1, splashMul:.5, burn:{ratio:.12, dur:2}}, abilities:['ooze_spew','ooze_split1','ooze_split2']},
      crusher: {tags:['melee','tank','aoe','epic'], name:'대지 분쇄자', src:'art/px/portraits/crusher.png', w:2, h:2, facing:'right', role:'에픽 · 최종 보스 · 파괴', epic:true, desc:'용암이 흐르는 바위 거인 · 빨간 주사위로 고른 줄을 2.5초 모았다가 내려찍음 (모으는 중 기절·에어본이면 끊기고 더 오래 기절) · 6초마다 지진 · 준비 단계에 소환 보드를 부숨',
                stats:{hp:16000, atk:115, def:35, aspd:0.45, range:1, mana:0},
                attack:{name:'용암 주먹', kind:'melee', fx:'slash_heavy', impact:'hit', splash:1, splashMul:.5}, abilities:['crusher_quake','crusher_slam']},
    },
  };
})();
