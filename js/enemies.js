'use strict';
/* enemies.js — 적군 배치 (전투 화면 그리드의 적군 칸 기준. 화면에는 미리 보여주지 않음 — 전투가 시작되면 combat.js가 오른쪽 밖에서 걸어 들어오게 함)
 *  그림: 픽셀 스프라이트 art/px/enemies/*.png (pixel-art/pipeline/monsters.py) · 초상화 art/px/portraits/*.png
 *  그림은 오른쪽을 보고 있음 → 적군은 왼쪽을 보도록 좌우반전 (App.img의 facing/want)
 *  에픽 몬스터는 2×2 칸 차지. 단계(LEVELS)는 아래 표만 고치면 됨
 *  웨이브: units = 1 웨이브(지정 칸), more = 2 웨이브부터 [{종류:수}] (칸 지정 없이 오른쪽 빈칸부터). 웨이브 수·적 수 제한 없음
 *   지정 칸은 '선호 위치'일 뿐 — 그 칸이 차 있으면 전투 엔진이 가장 가까운 빈칸에 놓음 (그리드 어디든, 예전 '적군 3열' 제한 없음)
 *  필요: App.battle(battle.js)의 grid()/dims(), 단계 선택은 #levelSlot이 있으면 그 자리에 (예: 설정 서랍)
 *  보냄: level:changed {index, level}
 *  제공: App.enemies = { ENEMIES(데이터), LEVELS, setLevel(i), placed() 1 웨이브, laterWaves() 2 웨이브부터, waveGap(), wavesOf(i, opt) 레벨의 웨이브 목록(전투 엔진 형식 — sim.js도 씀), refresh() }
 *  필요: App.units (units.js — 적 종류 정의) */
(()=>{
  const $=App.$, WANT='left'; // 적군이 화면에서 바라볼 방향
  // 적 종류(그림·크기·능력치·공격·패시브)는 데이터(data/units.js enemies) — 여기는 레벨(배치·배율)만
  // 전투 레벨 설계 (라운드 3개 × 전투 6개 = 18개, 순서대로 쓰임 — 상점 스테이지는 레벨 없음)
  //  units: [종류, 열, 줄] — 열 0~2 = 판의 오른쪽 끝 3열(0이 가장 왼쪽), 줄 0 = 맨 위 (에픽은 2×2). 판은 아군·적 공유라 '선호 위치'일 뿐
  //  more: 다음 웨이브들 [{종류:수}] · gap: 다음 웨이브까지 최대 초 (그 전에 필드의 적이 모두 쓰러지면 바로)
  //  scale = 그 레벨 적의 체력·공격력 배율 (적 종류가 4가지뿐이라 난이도는 수·구성·배율로 올림)
  //  hpMul · atkMul = scale 위에 체력만 · 공격력만 더 곱함 (보스: 체력을 낮추고 공격력을 올려 전투가 시간 제한까지 늘어지지 않게)
  //  round·boss: 라운드 번호 · 라운드 마지막(7번째) 보스 스테이지 여부
  //  배율: 덱빌딩 봇(js/sim-bot.js 'focus' 전략 — 굴림 4G · 보상으로 한 직군 집중 · 각성 포함 · 상점·강화·유물 안 씀)으로 맞춤 (2026-11-30, 웨이브·각성 도입 뒤)
  //   레벨마다 목표 승률(docs/balance/targets.md 11장 표)이 되는 배율을 봇으로 이분 탐색 — 출전 인원 제한 + 대기석 + 전장 확장(11열 공유) 규칙으로 다시 맞춤 (exp/bench-cap, targets.md 16장)
  //   직군 태그 · 마나 보정(타격당 마나 20) 뒤 다시 맞춤 — 목표에서 ±5%p 넘게 벗어난 레벨만 바꿈 (exp/pixel-full, targets.md 18장)
  const LEVELS=[
    // ---- 라운드 1 ----
    { round:1, name:'고블린 척후대', scale:0.36, hpMul:0.6, desc:'고블린 둘이 정찰', units:[['goblin',0,1],['goblin',0,3]] },
    { round:1, name:'척후대와 궁수', scale:1.72, desc:'고블린 둘 뒤에서 해골 궁수가 약한 아군을 노림', more:[{goblin:2}], units:[['goblin',0,1],['goblin',0,3],['skeleton',2,2]] },
    { round:1, name:'늑대 습격', scale:1.66, desc:'늑대 둘이 양쪽에서 빠르게 달려들고 고블린·궁수가 뒤따름', more:[{wolf:2, skeleton:1}], units:[['wolf',0,0],['goblin',0,2],['wolf',0,4],['skeleton',2,1],['skeleton',2,3]] },
    { round:1, name:'광신도의 등장', scale:2.23, desc:'광신도가 가운데서 불꽃 광역', more:[{goblin:2, cultist:1}], units:[['goblin',0,1],['goblin',0,3],['cultist',1,2],['skeleton',2,0],['skeleton',2,4]] },
    { round:1, name:'대규모 습격', scale:1.52, desc:'앞줄 고블린 넷, 뒤에 궁수 셋과 광신도', more:[{goblin:3, skeleton:2}, {goblin:2, cultist:1}], units:[['goblin',0,0],['goblin',0,1],['goblin',0,3],['goblin',0,4],['cultist',1,2],['skeleton',2,0],['skeleton',2,2],['skeleton',2,4]] },
    { round:1, name:'오크 대장', scale:3.77, hpMul:0.35, atkMul:1.41, boss:true, desc:'에픽 오크 대장을 고블린 둘이 호위', gap:18, more:[{goblin:3, skeleton:2}], units:[['orcboss',1,1],['goblin',0,1],['goblin',0,2]] },
    // ---- 라운드 2 ----
    { round:2, name:'광신도의 의식', scale:2.91, desc:'광신도 셋이 삼각형으로 불꽃을 겹쳐 쏨', more:[{goblin:3, cultist:2}, {cultist:2, skeleton:2}], units:[['goblin',0,0],['goblin',0,2],['goblin',0,4],['cultist',1,1],['cultist',1,3],['cultist',2,2],['skeleton',2,0],['skeleton',2,4]] },
    { round:2, name:'궁수 부대', scale:4.51, desc:'고블린 둘이 막고 궁수 다섯이 뒤에서 일제 사격', more:[{goblin:2, skeleton:3}, {skeleton:4}], units:[['goblin',0,1],['goblin',0,3],['skeleton',1,0],['skeleton',1,2],['skeleton',1,4],['skeleton',2,1],['skeleton',2,3]] },
    { round:2, name:'주술사의 고블린 떼', scale:4.91, desc:'고블린 여섯이 밀고 들어오고 뒤에서 주술사가 회복', more:[{goblin:6, shaman:1}, {goblin:5, wolf:2}], units:[['goblin',0,0],['goblin',0,1],['goblin',0,2],['goblin',0,3],['goblin',0,4],['goblin',1,2],['shaman',2,2]] },
    { round:2, name:'불꽃 의식', scale:5.38, desc:'광신도 다섯의 불꽃 세례', more:[{goblin:2, cultist:3}, {cultist:3, skeleton:2}], units:[['goblin',0,1],['goblin',0,3],['cultist',1,0],['cultist',1,2],['cultist',1,4],['cultist',2,1],['cultist',2,3]] },
    { round:2, name:'총공세', scale:3.88, desc:'적군 영역을 가득 채운 총공세', more:[{goblin:4, cultist:2, skeleton:2}, {goblin:4, skeleton:3}], units:[['goblin',0,0],['goblin',0,1],['goblin',0,2],['goblin',0,3],['goblin',0,4],['cultist',1,1],['cultist',1,3],['skeleton',2,0],['skeleton',2,2],['skeleton',2,4]] },
    { round:2, name:'부패의 어미', scale:6.9, hpMul:0.35, atkMul:1.51, boss:true, desc:'부패의 어미가 앞을 막고 11초마다 소환 보드에 점액을 뱉음 · 고블린이 받치고 주술사가 회복', gap:18, more:[{goblin:3, cultist:2}, {wolf:3, shaman:1}], units:[['ooze',0,1],['goblin',0,0],['goblin',0,3],['goblin',0,4],['shaman',2,2],['cultist',2,0]] }, // (배율은 골렘 값 그대로 — balance에서 다시 맞춰야 함)
    // ---- 라운드 3 ----
    { round:3, name:'정예 습격', scale:5.7, desc:'고블린 셋·광신도 둘·궁수 셋의 균형 잡힌 부대', more:[{goblin:3, cultist:2, skeleton:3}, {goblin:4, skeleton:3}, {cultist:3, skeleton:3}], units:[['goblin',0,0],['goblin',0,2],['goblin',0,4],['cultist',1,1],['cultist',1,3],['skeleton',2,0],['skeleton',2,2],['skeleton',2,4]] },
    { round:3, name:'철벽', scale:8.44, hpMul:0.6, desc:'고블린 여덟 겹의 벽 뒤에 궁수 둘', more:[{goblin:6, skeleton:3}, {goblin:8}, {skeleton:5}], units:[['goblin',0,0],['goblin',0,1],['goblin',0,2],['goblin',0,3],['goblin',0,4],['goblin',1,0],['goblin',1,2],['goblin',1,4],['skeleton',2,1],['skeleton',2,3]] },
    { round:3, name:'오크 선봉', scale:6.39, hpMul:0.6, desc:'오크 대장이 위쪽을 뚫고 고블린이 아래를 막음', gap:16, more:[{orcboss:1, skeleton:3}, {goblin:5, cultist:2}], units:[['orcboss',0,0],['goblin',0,2],['goblin',0,3],['goblin',0,4],['skeleton',2,0],['cultist',2,1],['cultist',2,3],['skeleton',2,4]] },
    { round:3, name:'광란의 의식', scale:6.59, desc:'광신도 다섯이 한 줄로 늘어서 불꽃', more:[{cultist:4, skeleton:3}, {cultist:5, goblin:3}, {cultist:4, goblin:4}], units:[['goblin',0,0],['goblin',0,2],['goblin',0,4],['cultist',1,0],['cultist',1,1],['cultist',1,2],['cultist',1,3],['cultist',1,4],['skeleton',2,2]] },
    { round:3, name:'최후의 공세', scale:6.33, hpMul:0.6, desc:'적군 영역 15칸을 모두 채운 대군', more:[{goblin:5, skeleton:4, cultist:3}, {goblin:5, skeleton:3, cultist:3}, {goblin:6, skeleton:4}, {cultist:5, skeleton:5}], units:[['goblin',0,0],['goblin',0,1],['goblin',0,2],['goblin',0,3],['goblin',0,4],['skeleton',1,0],['cultist',1,1],['skeleton',1,2],['cultist',1,3],['skeleton',1,4],['skeleton',2,0],['cultist',2,1],['skeleton',2,2],['cultist',2,3],['skeleton',2,4]] },
    { round:3, name:'대지 분쇄자', scale:8.36, hpMul:0.35, atkMul:1.83, boss:true, desc:'최종 보스 — 대지 분쇄자가 빨간 주사위로 고른 줄을 모았다가 내려찍음(기절·에어본으로 끊김) · 6초마다 지진 · 준비 단계에 소환 보드를 부숨', gap:18, more:[{goblin:4, skeleton:3, wolf:2}, {orcboss:1, shaman:2}, {skeleton:4, cultist:3}], units:[['crusher',0,1],['goblin',0,0],['goblin',0,3],['goblin',0,4],['cultist',2,0],['skeleton',2,3],['skeleton',2,4]] }, // (배율은 리치 값 그대로 — balance에서 다시 맞춰야 함)
    // ---- 판에는 안 나오는 예전 보스 (alt = 대신 나오던 레벨 번호, 0부터) — 설정 서랍 단계 선택으로만 ----
    { round:2, name:'돌 골렘', alt:11, scale:6.9, hpMul:0.35, atkMul:1.51, boss:true, desc:'돌 골렘이 앞줄을 막고, 주술사 둘이 뒤에서 회복 · 광신도가 불꽃', gap:18, more:[{goblin:3, cultist:2}, {wolf:3, shaman:1}], units:[['golem',0,1],['goblin',0,0],['goblin',0,3],['goblin',0,4],['shaman',2,0],['shaman',2,4],['cultist',2,2]] },
    { round:3, name:'리치 왕', alt:17, scale:8.36, hpMul:0.35, atkMul:1.83, boss:true, desc:'최종 보스 — 리치가 뒤에서 어둠의 구체와 죽음의 파동, 오크 대장이 앞을 막고 해골 궁수·광신도가 받침', gap:18, more:[{goblin:4, skeleton:3, wolf:2}, {orcboss:1, shaman:2}, {skeleton:4, cultist:3}], units:[['lich',1,1],['orcboss',0,3],['goblin',0,0],['goblin',0,1],['cultist',2,0],['skeleton',2,3],['skeleton',2,4]] },
  ];
  App.enemies={ get ENEMIES(){ return App.units.data().enemies; }, LEVELS }; // ENEMIES: 예전 이름 (데이터 그대로)
  let level=0; try{ const v=+localStorage.getItem('coordDice.level'); if(LEVELS[v]) level=v; }catch(e){}

  App.injectCSS(`
/* 적 배치는 미리 보여주지 않음: 배치 정보만 두고 전투가 시작되면 화면 밖 오른쪽에서 걸어 들어옴 (combat.js) */
#enemyLayer{visibility:hidden}
#enemyLayer{position:absolute;inset:0;display:grid;grid-template-columns:repeat(var(--cols),1fr);grid-template-rows:repeat(var(--rows),1fr);gap:4px;pointer-events:none;z-index:2}
#allyGrid{position:relative}
.en{position:relative;border-radius:9px;overflow:hidden;pointer-events:auto;background:radial-gradient(circle at 50% 35%,#5a2a2e,#2a1214 75%);border:2px solid #b24a52;box-shadow:0 4px 0 rgba(0,0,0,.4),inset 0 0 18px rgba(0,0,0,.6);animation:enIn .45s cubic-bezier(.2,1.4,.4,1) both}
.en img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.en small{position:absolute;left:0;right:0;bottom:6px;text-align:center;font-size:clamp(9px,calc(1.1vh / var(--uiz,1)),12px);font-weight:700;color:#ffd9d9;text-shadow:0 1px 2px #000,0 0 4px #000;white-space:nowrap}
.en .hp{position:absolute;left:8%;right:8%;bottom:2px;height:4px;border-radius:2px;background:rgba(0,0,0,.6);overflow:hidden}
.en .hp i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#ff5d5d,#e23a3a)}
.en .role{position:absolute;top:3px;right:4px;font-size:9px;padding:0 4px;border-radius:4px;background:rgba(0,0,0,.6);color:#ffb3b3}
.en.epic{border:3px solid #ffb23e;box-shadow:0 0 0 2px rgba(0,0,0,.6),0 0 26px 6px rgba(255,90,40,.45),inset 0 0 30px rgba(0,0,0,.6);animation:enIn .55s cubic-bezier(.2,1.4,.4,1) both,epicPulse 2.4s ease-in-out .6s infinite}
.en.epic small{font-size:clamp(12px,calc(1.6vh / var(--uiz,1)),17px);bottom:10px;color:#ffe2a8}
.en.epic .hp{height:6px;bottom:3px}
.en.epic .role{font-size:11px;background:#ffb23e;color:#2a1405;font-weight:800;letter-spacing:1px}
@keyframes enIn{0%{opacity:0;transform:translateX(30px) scale(.85)}100%{opacity:1;transform:none}}
@keyframes epicPulse{50%{box-shadow:0 0 0 2px rgba(0,0,0,.6),0 0 40px 12px rgba(255,90,40,.65),inset 0 0 30px rgba(0,0,0,.6)}}
.levelRow select{width:100%;background:#11151a;color:var(--text);border:1px solid var(--line);border-radius:6px;padding:5px 6px;font:inherit}
.levelRow .d{font-size:11px;color:var(--muted);margin-top:4px;line-height:1.5}`);

  // 레벨 i의 웨이브 목록 → 전투 엔진 형식 [[{k, col, row, w, h, scale, hpMul, atkMul}], …]  (opt.cols: 판 열 수, opt.scale: 추가 배율)
  function wavesOf(i, opt={}){
    const L=LEVELS[i]; if(!L) return [];
    const cols=opt.cols ?? (App.battle ? App.battle.dims().cols : 8), mul=opt.scale||1, right=cols-3; // 지정 열 0~2 → 오른쪽 끝 3열
    const one=(k, c, r)=>{ const e=App.units.enemy(k); if(!e) return null; return {k, col:c!=null ? right+c : null, row:r ?? null, w:e.w, h:e.h, scale:mul*(L.scale||1), hpMul:L.hpMul||1, atkMul:L.atkMul||1}; };
    const first=L.units.map(([k,c,r])=>one(k,c,r)).filter(Boolean);
    const rest=(L.more||[]).map(w=>Object.entries(w).flatMap(([k,n])=>Array.from({length:n}, ()=>one(k))).filter(Boolean));
    return [first, ...rest];
  }
  function render(){
    const g=App.battle && App.battle.grid(); if(!g) return;
    let layer=$('enemyLayer'); if(!layer){ layer=document.createElement('div'); layer.id='enemyLayer'; g.appendChild(layer); }
    const L=LEVELS[level], W=wavesOf(level);
    placed=W[0]; later=W.slice(1); layer.innerHTML=''; // (적 배치는 전투 전에 보여주지 않음)
    const cnt=$('battleCount'); if(cnt) cnt.textContent=`${L.name}${L.boss?' · 보스':''} · 웨이브 ${W.length}`; // (적 수·배치는 전투 전에 공개하지 않음)
    App.emit('level:changed', {index:level, level:L});
  }
  function setLevel(i){ if(!LEVELS[i]) return; level=i; try{ localStorage.setItem('coordDice.level', i); }catch(e){} render(); if($('levelDesc')) $('levelDesc').textContent=LEVELS[i].desc; if($('levelSel')) $('levelSel').value=i; }
  App.enemies.setLevel=setLevel;
  let placed=[], later=[];
  App.enemies.placed=()=>placed.map(p=>({...p})); // 1 웨이브 [{k, col, row, w, h, scale…}] (combat.js가 전투 시작 때 읽음)
  App.enemies.laterWaves=()=>later.map(w=>w.map(p=>({...p}))); // 2 웨이브부터
  App.enemies.waveGap=()=>LEVELS[level].gap;
  App.enemies.wavesOf=wavesOf;
  // 판을 시작할 때 레벨 i 대신 쓸 레벨: 원래 레벨과 교체 후보(alts) 중 무작위 1 (보스 풀 — docs/drafts/monsters-bosses.md 4.5 · 지금은 alts를 쓰는 레벨 없음)
  App.enemies.pick=(i, rnd=Math.random)=>{ const L=LEVELS[i], c=L && L.alts ? [i, ...L.alts.filter(j=>LEVELS[j])] : [i]; return c[Math.floor(rnd()*c.length)]; };
  App.enemies.refresh=render;                     // 전투가 끝난 뒤 다시 배치

  App.onBoot(()=>{
    render();
    const slot=$('levelSlot'); if(!slot) return;
    slot.innerHTML=`<div class="levelRow"><select id="levelSel">${LEVELS.map((L,i)=>`<option value="${i}" ${i===level?'selected':''}>${i+1}. 라운드 ${L.round||1} · ${L.name}${L.boss?' (보스)':''}</option>`).join('')}</select><div class="d" id="levelDesc">${LEVELS[level].desc}</div></div>`;
    $('levelSel').onchange=e=>setLevel(+e.target.value);
  });
})();
