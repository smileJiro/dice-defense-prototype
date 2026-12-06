'use strict';
/* game.js — 게임 진행 흐름 + 경제 (라운드 · 스테이지 · 골드 · 기지 체력)
 *
 *  구조 (객체지향)
 *   Stage = 스테이지 하나: round(라운드 번호) · no(라운드 안 번호 1~7) · type('battle'|'shop'|'boss') · level(enemies.js LEVELS 번호, 상점은 null)
 *   Run   = 한 판: stages(전체 스테이지 목록) · idx(지금) · gold · hp — current · next() · isLast · roundOf
 *   한 라운드 = ROUND_LAYOUT (전투 3 → 상점 → 전투 2 → 보스) · 한 판 = ROUNDS 라운드
 *
 *  흐름: [준비] 소환·강화·배치·판매 → '전투 시작' → [전투] → [결과] → [보상](App.game.after로 등록한 단계 — draft.js) → 다음 스테이지
 *        상점 스테이지: [상점] (shop.js가 화면 — 소환·강화·판매도 가능) → '다음 스테이지' → …
 *   · 전투(일반·보스)가 끝나면 이기든 지든 골드 +STAGE_GOLD. 상점은 보상 없음
 *   · 패배: 기지 체력 −(남은 적 3마리마다 1 — lossDamage) 후 다음 스테이지. 기지 체력 0 → 게임 오버
 *   · 마지막 라운드의 보스까지 마치고 기지가 남아 있으면 게임 클리어
 *   · 새 판을 시작하면 소환 보드도 새로 섞음 (판마다 보드가 진행 상태의 일부)
 *  경제: 소환(행·열 한 쌍) COST.summon · 강화 주사위 COST.enhance 골드 (core.js App.gate로 허가·차감), 얻는 골드는 'gold:gain' 훅 통과
 *  유닛은 스테이지·라운드가 지나도 그대로 남음 (전투마다 체력은 가득 찬 상태로 시작)
 *  받음: combat:start · combat:end · gold:add {n, reason} · 버튼 상태가 바뀌는 이벤트들
 *  보냄: game:stage {stage, run} · game:round {round} · game:phase {phase} · gold:changed {gold, delta, reason} · game:over {win}
 *  제공: App.game = { state(), run(), COST, restart(), next(), spend(n), refund(n), Stage, Run, ROUND_LAYOUT, ROUNDS }
 *  필요: App.enemies(LEVELS = 전투 레벨 순서) · App.battle · App.combat / 있으면 사용: App.round, App.enh, App.board, shop.js */
(()=>{
  const $=App.$;
  const PX=h=>App.pxIcons ? App.pxIcons(h) : h; // 픽셀 아이콘 (px-icons.js) — 없으면 글자 그대로
  const START_GOLD=10, STAGE_GOLD=10, BASE_HP=20, RESULT_MS=2200, ROUNDS=3;
  const ROUND_LAYOUT=['battle','battle','battle','shop','battle','battle','boss'];
  // 패배 피해: 남은 적 3마리마다 1 (올림, 최소 1) — 웨이브로 적이 많아져 남은 적 수를 그대로 빼면 두 번 지면 판이 끝남 (봇 측정 — targets.md 13장)
  const lossDamage=left=>Math.max(1, Math.ceil(left/3));
  // 필드 출전 인원 상한 (라운드별) — 나머지는 대기석 (docs/design/09-bench-cap.md). battle.js가 'field:cap' 훅을 거쳐 씀
  const FIELD_CAP=[6, 8, 10];
  const fieldCap=()=>FIELD_CAP[Math.min(FIELD_CAP.length, run.current.round)-1];
  const COST={ summon:4, enhance:3 }; // 굴림 4G: 체인 가치로 한 번에 여러 기가 나오므로 (3G면 2라운드에 진형 25칸이 가득 — 봇으로 확인)
  const ICON={ battle:'⚔', shop:'🛒', boss:'👑' };
  const ICO={ battle:'swords', shop:'shop', boss:'crown' }; // 픽셀 아이콘 이름 (App.icon)
  const NAME={ battle:'전투', shop:'상점', boss:'보스' };

  class Stage {
    constructor(round, no, type, level){ this.round=round; this.no=no; this.type=type; this.level=level; }
    get id(){ return `${this.round}-${this.no}`; }
    get isCombat(){ return this.type!=='shop'; }
    get levelDef(){ return this.level!=null && App.enemies ? App.enemies.LEVELS[this.level] : null; }
    get title(){ return this.type==='shop' ? '상점' : (this.levelDef ? this.levelDef.name : NAME[this.type]); }
  }
  const pickLv=i=>App.enemies && App.enemies.pick ? App.enemies.pick(i) : i; // 보스 풀: 교체 후보가 있으면 무작위 (enemies.js)
  class Run {
    constructor(rounds=ROUNDS, layout=ROUND_LAYOUT){
      this.stages=[]; let lv=0;
      for(let r=1;r<=rounds;r++) layout.forEach((type,i)=>this.stages.push(new Stage(r, i+1, type, type==='shop' ? null : pickLv(lv++))));
      this.idx=0; this.gold=START_GOLD; this.hp=BASE_HP; this.phase='prep';
    }
    get current(){ return this.stages[this.idx]; }
    get isLast(){ return this.idx>=this.stages.length-1; }
    get rounds(){ return this.stages[this.stages.length-1].round; }
    roundOf(r){ return this.stages.filter(s=>s.round===r); }
    next(){ if(!this.isLast) this.idx++; return this.current; }
  }

  let run=new Run();
  App.game={ state:()=>({stage:run.idx+1, id:run.current.id, round:run.current.round, type:run.current.type, gold:run.gold, hp:run.hp, phase:run.phase, total:run.stages.length}),
    run:()=>run, COST, lossDamage, fieldCap:()=>fieldCap(), FIELD_CAP, restart, next:()=>advance(), Stage, Run, ROUND_LAYOUT, ROUNDS, after:(fn, order)=>after(fn, order), STAGE_GOLD,
    // 골드 쓰기 (상점 구매 등): 모자라면 false + 골드 흔들림 / refund: 환불 (보상 훅을 거치지 않음)
    spend:(n, reason)=>{ if(run.gold<n){ short(); return false; } addGold(-n, reason||'spend'); return true; },
    refund:(n, reason)=>{ run.gold+=n; render('gold'); App.emit('gold:changed', {gold:run.gold, delta:n, reason:reason||'refund'}); App.emit('gate:changed'); } };

  App.injectCSS(`
@keyframes goldShort{0%,100%{transform:none}25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}
.costTag{display:inline-block;margin-left:6px;padding:0 6px;border-radius:6px;background:rgba(0,0,0,.25);font-weight:800}
.costTag.no{color:#ff6b6b}
#hTrack{display:flex;gap:6px;margin-left:14px;align-self:center}
#hTrack i{font-style:normal;width:34px;height:34px;border-radius:9px;display:flex;align-items:center;justify-content:center;font-size:18px;background:#1c2430;border:1px solid #2e3744;opacity:.55}
#hTrack i.done{opacity:.35;filter:grayscale(1)}
#hTrack i.now{opacity:1;background:#2a3446;border-color:#8fb4ff;box-shadow:0 0 10px rgba(143,180,255,.6);transform:scale(1.15)}
#hTrack i.boss{border-color:#ffb23e} #hTrack i.shop{border-color:#5ce07a}
#gameBanner{position:absolute;left:50%;top:38%;transform:translate(-50%,-50%);z-index:8;pointer-events:none;text-align:center;font-weight:900;font-size:64px;letter-spacing:2px;color:#fff;
  text-shadow:0 0 18px rgba(0,0,0,.9),0 4px 0 #000;opacity:0;white-space:nowrap}
#gameBanner small{display:block;font-size:24px;letter-spacing:1px;color:#ffd27a;margin-top:6px}
#gameBanner.show{animation:gBanner 2s ease-out forwards}
#gameBanner.win{color:#ffd84a} #gameBanner.lose{color:#ff7d7d} #gameBanner.boss{color:#ffb23e} #gameBanner.round{color:#8fb4ff;font-size:76px}
@keyframes gBanner{0%{opacity:0;transform:translate(-50%,-50%) scale(1.6)}15%{opacity:1;transform:translate(-50%,-50%) scale(1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-60%)}}
#gameEnd{position:absolute;inset:0;z-index:20;display:none;align-items:center;justify-content:center;background:rgba(5,8,12,.78);backdrop-filter:blur(3px)}
#gameEnd.show{display:flex}
#gameEnd .panel{text-align:center;padding:28px 40px;border-radius:18px;background:linear-gradient(#1b2330,#121821);border:2px solid #3a4658;box-shadow:0 20px 60px rgba(0,0,0,.6)}
#gameEnd h2{margin:0 0 8px;font-size:44px}
#gameEnd.win h2{color:#ffd84a} #gameEnd.lose h2{color:#ff7d7d}
#gameEnd p{margin:0 0 18px;color:#c3ccd9;font-size:20px}
#gameEnd button{font-size:20px;font-weight:800;padding:14px 30px;background:linear-gradient(#f4f1e8,#d8d2c2);color:#1b2028;border-color:#fff}`);

  // ---- HUD ----
  function pill(id, v, bump){ const p=$(id); if(!p) return; p.querySelector('b').textContent=v; if(bump){ p.classList.remove('bump'); void p.offsetWidth; p.classList.add('bump'); setTimeout(()=>p.classList.remove('bump'), 180); } }
  function render(bump){
    const s=run.current;
    if($('hStage')) $('hStage').textContent=s.id;
    if($('hStageOf')) $('hStageOf').textContent=`/ ${run.rounds}라운드`;
    if($('hStageName')) $('hStageName').innerHTML=PX((s.type==='boss'?'👑 ':'')+s.title);
    // 이번 라운드 7칸 진행 표시 (⚔ ⚔ ⚔ 🛒 ⚔ ⚔ 👑)
    let tr=$('hTrack'); const box=document.querySelector('#hud .hStage');
    if(!tr && box){ tr=document.createElement('span'); tr.id='hTrack'; box.appendChild(tr); }
    if(tr) tr.innerHTML=run.roundOf(s.round).map(x=>`<i class="${x.type} ${x===s?'now':(x.no<s.no?'done':'')}" title="${x.id} ${NAME[x.type]}">${App.icon ? App.icon(ICO[x.type], 1) : ICON[x.type]}</i>`).join('');
    pill('pBase', run.hp, bump==='hp'); pill('pGold', run.gold, bump==='gold');
    const c=$('pCost'); if(c) c.textContent=`소환 ${COST.summon}G · 강화 ${COST.enhance}G · 전투마다 +${STAGE_GOLD}G`;
    syncSoon();
  }
  // 얻는 골드는 'gold:gain' 훅 통과 (유물 등)
  function addGold(n, reason){ if(n>0) n=Math.max(0, Math.round(App.hooks.run('gold:gain', n, {reason}))); run.gold+=n; render('gold'); App.emit('gold:changed', {gold:run.gold, delta:n, reason}); App.emit('gate:changed'); }
  function short(){ const p=$('pGold'); if(p){ p.classList.remove('short'); void p.offsetWidth; p.classList.add('short'); } }
  function setPhase(p){ run.phase=p; App.emit('game:phase', {phase:p}); App.emit('gate:changed'); syncSoon(); }

  // ---- 행동 허가 (core.js App.request) ----
  // 소환·강화: 준비 단계와 상점에서 / 전투 시작: 전투 스테이지 준비 단계에서만. dry=true는 확인만
  App.gate((action, dry)=>{
    if(action==='battle') return run.phase==='prep' && run.current.isCombat;
    if(!(action in COST)) return true;
    if(run.phase!=='prep' && run.phase!=='shop'){ if(!dry) App.say('<span style="color:var(--muted)">전투가 끝난 뒤 다음 스테이지 준비 때 할 수 있어요</span>'); return false; }
    if(run.gold<COST[action]){ if(!dry){ App.say(`💰 골드가 부족해요 — ${action==='summon'?'소환':'강화'}에 <b>${COST[action]}G</b> 필요 (지금 ${run.gold}G)`); short(); } return false; }
    if(!dry) addGold(-COST[action], action);
    return true;
  });
  App.on('gold:add', ({n, reason})=>addGold(n, reason));

  // ---- 버튼 비용 표시 ----
  let syncT=0;
  function syncSoon(){ clearTimeout(syncT); syncT=setTimeout(sync, 0); }
  function tag(btn, cost, needed){
    if(!btn) return; const old=btn.querySelector('.costTag'); if(old) old.remove();
    if(!needed) return;
    const ok=run.gold>=cost, sm=btn.querySelector('small')||btn;
    sm.insertAdjacentHTML('beforeend', PX(`<span class="costTag${ok?'':' no'}">💰${cost}G</span>`));
  }
  function sync(){
    tag($('bRoll'), COST.summon, !App.round || App.round.nextIsNew());
    const be=$('bEnh'); if(be) tag(be, COST.enhance, !be.textContent.includes('가득'));
  }
  ['round:update','roll:start','die:settled','dice:ready','enh:charge','enh:apply','result','fx:done','unit:added','unit:merged','unit:removed','level:changed','settings:changed'].forEach(ev=>App.on(ev, syncSoon));

  // ---- 흐름 ----
  function banner(html, cls){ const b=$('gameBanner'); if(!b) return; b.className=''; b.innerHTML=PX(html); void b.offsetWidth; b.className='show '+(cls||''); }
  function enterStage(){
    const s=run.current;
    if(s.isCombat && App.enemies) App.enemies.setLevel(s.level);
    setPhase(s.type==='shop' ? 'shop' : 'prep'); render();
    if(s.no===1) App.emit('game:round', {round:s.round});
    const roundIntro = s.no===1 ? `라운드 ${s.round}` : null;
    const show=()=>banner(s.type==='shop' ? `🛒 상점<small>${s.id} · 아이템을 사고 정비하세요</small>` : `${s.type==='boss'?'👑 보스':'스테이지 '+s.id}<small>${s.title}</small>`, s.type==='boss'?'boss':'');
    if(roundIntro){ banner(roundIntro+`<small>${run.roundOf(s.round).map(x=>ICON[x.type]).join(' ')}</small>`, 'round'); setTimeout(show, 1600); } else show();
    App.emit('game:stage', {stage:s, run});
  }
  function advance(){ // 다음 스테이지로 (상점 나가기 · 결과 뒤)
    if(run.phase==='over') return;
    if(run.hp<=0) return end(false);
    if(run.isLast) return end(true);
    run.next(); enterStage();
  }
  App.on('combat:start', ()=>setPhase('battle'));
  App.on('combat:end', ({win, alive, wavesLeft})=>{
    if(run.phase!=='battle') return;
    setPhase('result');
    const s=run.current, left=(alive||[]).filter(f=>f.side==='enemy' && !f.ref.summon).length+(wavesLeft||0), dmg=lossDamage(left); // 남은 적 = 필드에 남은 적 + 시작 안 한 웨이브마다 1
    addGold(STAGE_GOLD, 'stage'); // 이기든 지든 기본 지급
    if(win) banner(`${s.type==='boss'?'👑 보스 격파!':'스테이지 '+s.id+' 클리어!'}<small>💰 +${STAGE_GOLD}골드</small>`, 'win');
    else { run.hp=Math.max(0, run.hp-dmg); render('hp'); banner(`패배<small>기지 체력 −${dmg} (남은 적 ${left}) · 💰 +${STAGE_GOLD}골드</small>`, 'lose'); App.shake($('battle'), 10, 0.45); }
    const mine=run; setTimeout(()=>afterBattle({stage:s, win, run:mine}).then(()=>{ if(run===mine) advance(); }), RESULT_MS);
  });
  // 전투 뒤 단계: 다른 모듈(보상 고르기 등)이 App.game.after(async fn, order)로 등록 → 차례로 기다린 뒤 다음 스테이지
  //  (기지가 무너졌으면 건너뜀. 그동안 단계는 'reward' — 소환·강화 잠김)
  const afterSteps=[];
  function after(fn, order=0){ afterSteps.push({fn, order}); afterSteps.sort((a,b)=>a.order-b.order); }
  async function afterBattle(info){
    if(run.hp<=0 || run.isLast || !afterSteps.length) return; // 마지막 스테이지 뒤에는 보상 없음 (바로 결과)
    setPhase('reward');
    for(const st of afterSteps){ if(run!==info.run) return; try{ await st.fn(info); }catch(e){ console.error('[game.after]', e); } }
  }
  function end(win){
    setPhase('over'); App.emit('game:over', {win});
    const e=$('gameEnd'); if(!e) return;
    e.className='show '+(win?'win':'lose');
    e.querySelector('h2').innerHTML = PX(win ? '🏆 게임 클리어!' : '💀 게임 오버');
    e.querySelector('p').textContent = win ? `${run.rounds}라운드를 모두 막아냈어요 · 기지 체력 ${run.hp} · 남은 골드 ${run.gold}` : `스테이지 ${run.current.id}에서 기지가 무너졌어요`;
  }
  function restart(){
    $('gameEnd') && $('gameEnd').classList.remove('show');
    if(App.combat && App.combat.running()) App.combat.stop();
    if(App.battle) App.battle.clear();
    if(App.enh && App.enh.reset) App.enh.reset();
    if(App.board && !(App.dice && App.dice.rolling)) App.board.shuffle('run'); // 판마다 새 보드
    run=new Run();
    App.emit('game:run', {run});
    enterStage();
    App.say('<span style="color:var(--muted)">⚪ 행 → ⚫ 열 주사위로 유닛을 소환하고, 진형을 짠 뒤 전투를 시작하세요</span>');
  }

  App.onBoot(()=>{
    const w=$('battleWrap');
    if(w) w.insertAdjacentHTML('beforeend', `<div id="gameBanner"></div><div id="gameEnd"><div class="panel"><h2></h2><p></p><button id="bRestart">처음부터 다시</button></div></div>`);
    if($('bRestart')) $('bRestart').onclick=restart;
    restart();
  });
})();
