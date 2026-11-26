'use strict';
/* combat-view.js — 전투 장면 표시 + 전투 진행 (시작 버튼 · 결과 · 진형 복귀)
 *  · '전투 시작' → 진형 타일을 숨기고, 같은 자리에서 전투 타일(#combatLayer)로 바꿔 움직임. 적은 오른쪽 밖에서 걸어 들어옴(걸음 연출)
 *  · 타일: 위치(바깥 div)와 몸짓(.body — 돌진·피격 번쩍임)을 나눠서 서로 덮어쓰지 않게 함
 *  · 끝나면 결과 문구 → 잠시 뒤 진형으로 복귀 (아군은 그대로 남고, 적은 다시 배치)
 *  받음: combat:start · combat:tick · combat:attack · combat:hit · combat:heal · combat:status · combat:death · combat:end
 *        unit:added · unit:merged (시작 버튼 켜기)
 *  제공: App.combatView = { px(x,y), cellPx(), el(f), layer() } — 이펙트 모듈이 칸 좌표 → 화면 좌표 변환에 씀
 *  필요: App.combat · App.battle (#allyGrid, #bFight) */
(()=>{
  const $=App.$, RESTORE_MS=1800;
  App.injectCSS(`
#allyGrid.fighting .slot>.bu,#allyGrid.fighting #enemyLayer{visibility:hidden}
#allyGrid.fighting .slot,#allyGrid.fighting .ecell{background:rgba(255,255,255,.035)} /* 전투 중: 그리드 색 하나 */
#combatLayer{position:absolute;inset:0;pointer-events:none;z-index:3}
.cf{position:absolute;left:0;top:0;will-change:transform;transition:opacity .45s}
.cf .body{position:absolute;inset:0;border-radius:9px;overflow:hidden;border:2px solid #8fb4ff;background:#1f2733;box-shadow:0 4px 0 rgba(0,0,0,.35)}
.cf.enemy .body{border-color:#b24a52;background:radial-gradient(circle at 50% 35%,#5a2a2e,#2a1214 75%)}
.cf.epic .body{border:3px solid #ffb23e;box-shadow:0 0 22px 4px rgba(255,90,40,.45)}
.cf.s3 .body{border-color:#ffd84a}
.cf img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none}
.cf .st{position:absolute;top:2px;left:4px;z-index:2;font-size:10px;color:#ffd84a;letter-spacing:-1px;text-shadow:0 0 3px #000}
.cf .hpb{position:absolute;left:6%;right:6%;top:-8px;height:5px;border-radius:3px;background:rgba(0,0,0,.7);overflow:hidden;box-shadow:0 0 0 1px rgba(0,0,0,.5)}
.cf .hpb i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#4fe07a,#2fb85a);transform-origin:0 50%;transition:transform .12s}
.cf.enemy .hpb i{background:linear-gradient(90deg,#ff5d5d,#e23a3a)}
.cf.epic .hpb{height:7px;top:-11px}
.cf.burn .body{box-shadow:inset 0 0 18px 4px rgba(255,120,30,.75)}
.cf.slow .body{filter:saturate(.6) hue-rotate(160deg) brightness(.9)}
.cf.dead{opacity:0}
/* 걸어 들어오는 적: 통통 튀는 걸음 */
.cf.walk .body{animation:cfWalk .34s ease-in-out infinite alternate}
@keyframes cfWalk{0%{transform:translateY(0) rotate(-2deg)}100%{transform:translateY(-5px) rotate(2deg)}}
#bFight.on{animation:fightPulse 1.6s ease-in-out infinite}
@keyframes fightPulse{50%{box-shadow:0 0 18px 4px rgba(255,100,90,.55)}}`);

  const grid=()=>App.battle && App.battle.grid();
  let layer=null, els=new Map(), geo=null, restoreT=0;

  // ---- 칸 좌표(열·줄, 실수) → 그리드 안 픽셀 ----
  function measure(){
    const g=grid(); if(!g) return null;
    const d=App.battle.dims(), cs=getComputedStyle(g), gx=parseFloat(cs.columnGap)||0, gy=parseFloat(cs.rowGap)||0;
    return { px:(g.clientWidth+gx)/d.cols, py:(g.clientHeight+gy)/d.rows, gx, gy };
  }
  const px=(x,y)=>{ const m=geo||measure(); return m ? {x:x*m.px-m.gx/2, y:y*m.py-m.gy/2} : {x:0,y:0}; };
  const cellPx=()=>{ const m=geo||measure(); return m ? m.px-m.gx : 80; };

  function tileHTML(f){
    if(f.side==='ally'){
      const src=App.portrait && App.portrait(f.ref.type, f.ref.job), T=App.board.TYPES[f.ref.type];
      return `<div class="body">${src?`<img src="${src}" alt="">`:`<span style="display:flex;height:100%;align-items:center;justify-content:center;font-size:24px">${T.ico}</span>`}${f.ref.star>1?`<span class="st">${'★'.repeat(f.ref.star)}</span>`:''}</div>`;
    }
    const e=App.enemies.ENEMIES[f.ref.k];
    return `<div class="body">${App.img(e.src,{facing:e.facing, want:'left'})}</div>`;
  }
  function place(f){
    const el=els.get(f.id); if(!el) return;
    const m=geo, size=f.w*m.px-m.gx, c=px(f.x,f.y);
    el.style.width=el.style.height=size+'px';
    el.style.transform=`translate(${c.x-size/2}px,${c.y-size/2}px)`;
  }
  function hpBar(f){ const el=els.get(f.id); if(el) el.querySelector('.hpb i').style.transform=`scaleX(${Math.max(0,f.hp/f.maxHp)})`; }

  App.on('combat:start', ({fighters})=>{
    clearTimeout(restoreT);
    const g=grid(); g.classList.add('fighting'); geo=measure();
    layer=$('combatLayer'); if(!layer){ layer=document.createElement('div'); layer.id='combatLayer'; g.appendChild(layer); }
    layer.innerHTML=''; els.clear();
    for(const f of fighters){
      const el=document.createElement('div');
      el.className=`cf ${f.side}${f.ref.epic?' epic':''}${f.ref.star?' s'+f.ref.star:''}`;
      el.innerHTML=tileHTML(f)+'<div class="hpb"><i></i></div>';
      layer.appendChild(el); els.set(f.id, el); place(f);
    }
    App.say('⚔ 전투 중…'); syncBtn();
  });
  App.on('combat:tick', ()=>{ for(const f of App.combat.fighters()) if(f.alive){ place(f); const el=els.get(f.id); if(el) el.classList.toggle('walk', !!(f.entering||f.mv)); } });
  App.on('combat:hit', ({dst})=>{
    hpBar(dst); const b=els.get(dst.id); if(!b || !b.animate) return;
    b.querySelector('.body').animate([{filter:'brightness(2.2)'},{filter:'none'}], {duration:160});
  });
  App.on('combat:heal', ({dst})=>hpBar(dst));
  App.on('combat:attack', ({src, dst, atk})=>{ // 근접은 표적 쪽으로 살짝 돌진, 원거리는 반동
    const el=els.get(src.id); if(!el || !dst || !el.animate) return;
    const dx=dst.x-src.x, dy=dst.y-src.y, L=Math.hypot(dx,dy)||1, k=(atk.kind==='melee'?0.28:-0.08)*cellPx();
    el.querySelector('.body').animate([{transform:'none'},{transform:`translate(${dx/L*k}px,${dy/L*k}px)`},{transform:'none'}], {duration:220/App.combat.speed(), easing:'ease-out'});
  });
  App.on('combat:status', ({dst, key, on})=>{ const el=els.get(dst.id); if(el) el.classList.toggle(key, on); });
  App.on('combat:death', ({f})=>{ hpBar(f); const el=els.get(f.id); if(el) el.classList.add('dead'); });
  App.on('combat:end', ({win, time})=>{
    const left=App.combat.fighters().filter(f=>f.alive && f.side==='ally').length;
    App.say(win ? `🏆 <b>승리!</b> ${time.toFixed(1)}초 · 살아남은 아군 ${left}` : `💀 <b>패배</b> ${time>=App.combat.cfg.timeLimit?'(시간 초과)':''} ${time.toFixed(1)}초`);
    if(win) App.shake($('battle'), 5, 0.35);
    restoreT=setTimeout(restore, RESTORE_MS);
  });
  // 진형으로 복귀: 전투 타일을 지우고 숨겼던 진형·적 배치를 다시 보여줌
  function restore(){
    const g=grid(); if(!g) return;
    if(layer) layer.innerHTML=''; els.clear(); geo=null;
    g.classList.remove('fighting');
    if(App.enemies && App.enemies.refresh) App.enemies.refresh();
    syncBtn();
  }

  // ---- 시작 버튼 ----
  function syncBtn(){
    const b=$('bFight'); if(!b) return;
    const can=!App.combat.running() && !(grid() && grid().classList.contains('fighting')) && App.battle.units().length>0 && App.can('battle');
    b.disabled=!can; b.classList.toggle('on', can);
  }
  App.onBoot(()=>{
    const b=$('bFight'); if(!b) return;
    b.onclick=()=>{ if(!App.request('battle')) return; if(!App.combat.start()) App.say('아군과 적군이 모두 있어야 전투를 시작할 수 있어요'); }; // 허가는 게임 진행 모듈 (준비 단계에서만)
    addEventListener('keydown', e=>{ if((e.key==='f'||e.key==='F') && !e.repeat && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) && !b.disabled) b.click(); });
    addEventListener('resize', ()=>{ if(layer && els.size){ geo=measure(); for(const f of App.combat.fighters()) if(f.alive) place(f); } });
    syncBtn();
  });
  ['unit:added','unit:merged','unit:removed','unit:cleared','level:changed','gate:changed'].forEach(ev=>App.on(ev, syncBtn));

  App.combatView={ px, cellPx, el:f=>els.get(f.id), layer:()=>layer };
})();
