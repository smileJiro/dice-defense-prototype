'use strict';
/* game.js — 게임 진행 흐름 + 경제 (스테이지 · 골드 · 기지 체력)
 *  흐름: [준비] 소환·강화·배치·판매 → '전투 시작' → [전투] → [결과] → 다음 스테이지 [준비] … 10스테이지
 *   · 스테이지가 끝나면 이기든 지든 골드 +STAGE_GOLD (한 번 져도 다음 스테이지에 소환할 돈이 생기게)
 *   · 패배: 기지 체력 −(살아남은 적 수) 후 다음 스테이지. 기지 체력 0 → 게임 오버
 *   · 10스테이지를 마치고 기지가 남아 있으면 게임 클리어
 *  경제: 소환(행·열 한 쌍) COST.summon · 강화 주사위 COST.enhance 골드 (core.js App.gate로 허가·차감) · 판매 골드는 sell.js가 gold:add
 *  준비 단계에서만 소환·강화·전투 시작 가능. 골드가 모자라면 버튼이 잠기고 비용이 빨갛게 표시됨
 *  유닛은 스테이지가 지나도 그대로 남음 (전투마다 체력은 가득 찬 상태로 시작)
 *  받음: combat:start · combat:end · gold:add {n, reason} · 버튼 상태가 바뀌는 이벤트들
 *  보냄: game:stage {stage} · game:phase {phase} · gold:changed {gold, delta, reason} · game:over {win}
 *  제공: App.game = { state(), COST, restart() }
 *  필요: App.enemies(스테이지 = LEVELS 순서) · App.battle · App.combat / 있으면 사용: App.round, App.enh */
(()=>{
  const $=App.$;
  const START_GOLD=10, STAGE_GOLD=10, BASE_HP=20, RESULT_MS=2200; // STAGE_GOLD: 스테이지마다 기본 지급 (승패 무관)
  const COST={ summon:3, enhance:3 };
  const G={ stage:1, gold:START_GOLD, hp:BASE_HP, phase:'prep' };
  const STAGES=()=>App.enemies ? App.enemies.LEVELS.length : 10;
  App.game={ state:()=>({...G}), COST, restart };

  App.injectCSS(`
@keyframes goldShort{0%,100%{transform:none}25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}
.costTag{display:inline-block;margin-left:6px;padding:0 6px;border-radius:6px;background:rgba(0,0,0,.25);font-weight:800}
.costTag.no{color:#ff6b6b}
#gameBanner{position:absolute;left:50%;top:38%;transform:translate(-50%,-50%);z-index:8;pointer-events:none;text-align:center;font-weight:900;font-size:64px;letter-spacing:2px;color:#fff;
  text-shadow:0 0 18px rgba(0,0,0,.9),0 4px 0 #000;opacity:0}
#gameBanner small{display:block;font-size:24px;letter-spacing:1px;color:#ffd27a;margin-top:6px}
#gameBanner.show{animation:gBanner 2s ease-out forwards}
#gameBanner.win{color:#ffd84a} #gameBanner.lose{color:#ff7d7d}
@keyframes gBanner{0%{opacity:0;transform:translate(-50%,-50%) scale(1.6)}15%{opacity:1;transform:translate(-50%,-50%) scale(1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-60%)}}
#gameEnd{position:absolute;inset:0;z-index:20;display:none;align-items:center;justify-content:center;background:rgba(5,8,12,.78);backdrop-filter:blur(3px)}
#gameEnd.show{display:flex}
#gameEnd .panel{text-align:center;padding:28px 40px;border-radius:18px;background:linear-gradient(#1b2330,#121821);border:2px solid #3a4658;box-shadow:0 20px 60px rgba(0,0,0,.6)}
#gameEnd h2{margin:0 0 8px;font-size:40px}
#gameEnd.win h2{color:#ffd84a} #gameEnd.lose h2{color:#ff7d7d}
#gameEnd p{margin:0 0 18px;color:#c3ccd9;font-size:15px}
#gameEnd button{font-size:17px;font-weight:800;padding:12px 28px;background:linear-gradient(#f4f1e8,#d8d2c2);color:#1b2028;border-color:#fff}`);

  // ---- 상단 표시 ----
  function pill(id, v, bump){ const p=$(id); if(!p) return; p.querySelector('b').textContent=v; if(bump){ p.classList.remove('bump'); void p.offsetWidth; p.classList.add('bump'); setTimeout(()=>p.classList.remove('bump'), 180); } }
  function render(bump){
    // 전투 화면 위 HUD (index.html #hud): 스테이지 번호·이름 / 기지 / 골드
    const L=App.enemies && App.enemies.LEVELS[G.stage-1];
    if($('hStage')) $('hStage').textContent=G.stage; if($('hStageOf')) $('hStageOf').textContent='/ '+STAGES();
    if($('hStageName')) $('hStageName').textContent=L ? L.name.replace(/^\d+ · /,'') : '';
    pill('pBase', G.hp, bump==='hp'); pill('pGold', G.gold, bump==='gold');
    const c=$('pCost'); if(c) c.textContent=`소환 ${COST.summon}G · 강화 ${COST.enhance}G · 스테이지마다 +${STAGE_GOLD}G`;
    syncSoon();
  }
  function addGold(n, reason){ G.gold+=n; render('gold'); App.emit('gold:changed', {gold:G.gold, delta:n, reason}); App.emit('gate:changed'); }
  function short(){ const p=$('pGold'); if(p){ p.classList.remove('short'); void p.offsetWidth; p.classList.add('short'); } }
  function setPhase(p){ G.phase=p; App.emit('game:phase', {phase:p}); App.emit('gate:changed'); syncSoon(); }

  // ---- 행동 허가 (core.js App.request) ----
  // dry=true: 확인만 (버튼 잠금 계산용 — 문구·차감 없음)
  App.gate((action, dry)=>{
    if(action==='battle') return G.phase==='prep';
    if(!(action in COST)) return true;
    if(G.phase!=='prep'){ if(!dry) App.say('<span style="color:var(--muted)">전투가 끝난 뒤 다음 스테이지 준비 때 할 수 있어요</span>'); return false; }
    if(G.gold<COST[action]){ if(!dry){ App.say(`💰 골드가 부족해요 — ${action==='summon'?'소환':'강화'}에 <b>${COST[action]}G</b> 필요 (지금 ${G.gold}G)`); short(); } return false; }
    if(!dry) addGold(-COST[action], action);
    return true;
  });
  App.on('gold:add', ({n, reason})=>addGold(n, reason));

  // ---- 버튼 비용 표시 (잠금은 각 버튼 모듈이 App.can으로 직접 계산 — 다른 모듈이 버튼을 다시 그린 뒤에 덧붙임) ----
  let syncT=0;
  function syncSoon(){ clearTimeout(syncT); syncT=setTimeout(sync, 0); }
  function tag(btn, cost, needed){
    if(!btn) return; const old=btn.querySelector('.costTag'); if(old) old.remove();
    if(!needed) return;
    const ok=G.gold>=cost, sm=btn.querySelector('small')||btn;
    sm.insertAdjacentHTML('beforeend', `<span class="costTag${ok?'':' no'}">💰${cost}G</span>`);
  }
  function sync(){
    const newSummon=!App.round || App.round.nextIsNew();
    tag($('bRoll'), COST.summon, newSummon);
    const be=$('bEnh'); if(be) tag(be, COST.enhance, !be.textContent.includes('가득'));
  }
  ['round:update','roll:start','die:settled','dice:ready','enh:charge','enh:apply','result','fx:done','unit:added','unit:merged','unit:removed','level:changed','settings:changed'].forEach(ev=>App.on(ev, syncSoon));

  // ---- 흐름 ----
  function banner(html, cls){ const b=$('gameBanner'); if(!b) return; b.className=''; b.innerHTML=html; void b.offsetWidth; b.className='show '+(cls||''); }
  function startStage(n){
    G.stage=n; if(App.enemies) App.enemies.setLevel(n-1);
    setPhase('prep'); render();
    const L=App.enemies && App.enemies.LEVELS[n-1];
    banner(`스테이지 ${n}<small>${L?L.name.replace(/^\d+ · /,''):''}</small>`);
    App.emit('game:stage', {stage:n});
  }
  App.on('combat:start', ()=>setPhase('battle'));
  App.on('combat:end', ({win, alive})=>{
    if(G.phase!=='battle') return;
    setPhase('result');
    const left=(alive||[]).filter(f=>f.side==='enemy').length;
    addGold(STAGE_GOLD, 'stage'); // 이기든 지든 기본 지급
    if(win) banner(`스테이지 ${G.stage} 클리어!<small>💰 +${STAGE_GOLD}골드</small>`, 'win');
    else { G.hp=Math.max(0, G.hp-Math.max(1,left)); render('hp'); banner(`패배<small>기지 체력 −${Math.max(1,left)} (남은 적 ${left}) · 💰 +${STAGE_GOLD}골드</small>`, 'lose'); App.shake($('battle'), 10, 0.45); }
    setTimeout(()=>{
      if(G.hp<=0) return end(false);
      if(G.stage>=STAGES()) return end(true);
      startStage(G.stage+1);
    }, RESULT_MS);
  });
  function end(win){
    setPhase('over'); App.emit('game:over', {win});
    const e=$('gameEnd'); if(!e) return;
    e.className='show '+(win?'win':'lose');
    e.querySelector('h2').textContent = win ? '🏆 게임 클리어!' : '💀 게임 오버';
    e.querySelector('p').textContent = win ? `${STAGES()}스테이지를 모두 막아냈어요 · 기지 체력 ${G.hp} · 남은 골드 ${G.gold}` : `스테이지 ${G.stage}에서 기지가 무너졌어요`;
  }
  function restart(){
    $('gameEnd') && $('gameEnd').classList.remove('show');
    if(App.combat && App.combat.running()) App.combat.stop();
    if(App.battle) App.battle.clear();
    if(App.enh && App.enh.reset) App.enh.reset();
    G.gold=START_GOLD; G.hp=BASE_HP;
    startStage(1);
    App.say('<span style="color:var(--muted)">⚪ 행 → ⚫ 열 주사위로 유닛을 소환하고, 진형을 짠 뒤 전투를 시작하세요</span>');
  }

  App.onBoot(()=>{
    const w=$('battleWrap');
    if(w) w.insertAdjacentHTML('beforeend', `<div id="gameBanner"></div><div id="gameEnd"><div class="panel"><h2></h2><p></p><button id="bRestart">처음부터 다시</button></div></div>`);
    if($('bRestart')) $('bRestart').onclick=restart;
    startStage(1);
  });
})();
