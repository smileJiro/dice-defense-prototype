'use strict';
/* combat-view.js — 전투 장면 표시 + 전투 진행 (시작 버튼 · 결과 · 진형 복귀)
 *  · '전투 시작' → 진형 타일을 숨기고, 같은 자리에서 전투 타일(#combatLayer)로 바꿔 움직임. 적은 오른쪽 밖에서 걸어 들어옴(걸음 연출)
 *  · 타일: 위치(바깥 div)와 몸짓(.body — 돌진·피격 번쩍임)을 나눠서 서로 덮어쓰지 않게 함
 *  · App.sprites가 있으면 픽셀 스프라이트로 그림: 걷는 중 walk · 서 있으면 idle · combat:attack → attack · combat:cast → skill,
 *    바라보는 방향(f.face)대로 좌우 반전. 그림 크기 = 칸의 0.94배, 칸 가운데에 섬
 *  · 끝나면 결과 문구 → 잠시 뒤 진형으로 복귀 (아군은 그대로 남고, 적은 다시 배치)
 *  받음: combat:start · combat:tick · combat:attack · combat:hit · combat:heal · combat:status · combat:death · combat:end
 *        combat:spawn (소환수 타일) · combat:ability (머리 위 어빌리티 이름) · combat:dash (돌진 — 순간 이동 뒤 공격 동작) · 에어본(status airborne)은 공중에 뜨는 몸짓 — 마나 바는 마나 어빌리티가 있는 전투원만
 *        unit:added · unit:merged (시작 버튼 켜기)
 *  제공: App.combatView = { px(x,y), cellPx(), el(f), layer() } — 이펙트 모듈이 칸 좌표 → 화면 좌표 변환에 씀
 *  필요: App.combat · App.battle (#allyGrid, #bFight) */
(()=>{
  const $=App.$, RESTORE_MS=1800;
  App.injectCSS(`
#allyGrid.fighting .slot>.bu,#allyGrid.fighting #enemyLayer{visibility:hidden}
#allyGrid.fighting .slot,#allyGrid.fighting .ecell{background:rgba(255,255,255,.035)} /* 전투 중: 그리드 색 하나 */
#combatLayer{position:absolute;inset:0;pointer-events:none;z-index:3}
.cf{position:absolute;left:0;top:0;will-change:transform;transition:opacity .45s;pointer-events:auto;cursor:help} /* (마우스를 올리면 툴팁 — tooltip.js) */
.cf .body{position:absolute;inset:0;border-radius:9px;overflow:hidden;border:2px solid #8fb4ff;background:#1f2733;box-shadow:0 4px 0 rgba(0,0,0,.35)}
.cf.enemy .body{border-color:#b24a52;background:radial-gradient(circle at 50% 35%,#5a2a2e,#2a1214 75%)}
.cf.epic .body{border:3px solid #ffb23e;box-shadow:0 0 22px 4px rgba(255,90,40,.45)}
.cf.t3 .body{border-color:#ffd84a}
.cf img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none}
.cf .st{position:absolute;top:2px;left:4px;z-index:2;font-size:10px;color:#ffd84a;letter-spacing:-1px;text-shadow:0 0 3px #000}
/* 체력·마나 바: 그림 위 아래쪽에 덮어 그림 (다른 타일에 가려지지 않게). 마나 바는 마나 어빌리티가 있으면 전투 시작부터 빈 채로 보임 */
.cf .bars{position:absolute;left:5%;right:5%;bottom:5%;z-index:4;display:flex;flex-direction:column;gap:2px;pointer-events:none}
.cf .hpb{position:relative;height:7px;border-radius:3px;background:rgba(0,0,0,.78);overflow:hidden;box-shadow:0 0 0 1px rgba(0,0,0,.6)}
.cf .hpb i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#4fe07a,#2fb85a);transform-origin:0 50%;transition:transform .12s}
.cf.enemy .hpb i{background:linear-gradient(90deg,#ff5d5d,#e23a3a)}
.cf.epic .hpb{height:10px}
.cf.burn .body{box-shadow:inset 0 0 18px 4px rgba(255,120,30,.75)}
.cf.slow .body{filter:saturate(.6) hue-rotate(160deg) brightness(.9)}
.cf.dead{opacity:0}
/* 마나 바 (마나 어빌리티가 있을 때만) · 가득 차면 반짝 */
.cf .mpb{position:relative;height:5px;border-radius:2px;background:rgba(0,0,0,.78);overflow:hidden;box-shadow:0 0 0 1px rgba(0,0,0,.6)}
.cf .mpb i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#3d8bff,#7cc4ff);transform-origin:0 50%;transform:scaleX(0)}
.cf.epic .mpb{height:6px}
.cf .st.awk{color:#ffb347;font-weight:900;text-shadow:0 0 6px #ff5a00,0 0 2px #000}
.waveBanner{position:absolute;left:50%;top:30%;transform:translate(-50%,-50%);z-index:9;pointer-events:none;font-weight:900;font-size:52px;letter-spacing:2px;color:#9fd0ff;white-space:nowrap;
  text-shadow:0 0 18px #2f7dff,0 4px 0 #061226;animation:waveIn 1.5s cubic-bezier(.2,1.4,.4,1) forwards}
.waveBanner small{display:block;font-size:22px;color:#e8ecf2;letter-spacing:1px}
 waveIn{0%{opacity:0;transform:translate(-50%,-50%) scale(1.8)}15%{opacity:1;transform:translate(-50%,-50%) scale(1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-70%)}}
.cf.full .mpb i{background:#cfe8ff;box-shadow:0 0 6px #7cc4ff}
/* 스프라이트 타일 (자유 필드): 상자 없이 그림만, 체력·마나 바는 머리 위 */
.cf.sp .body{border:none;background:none;box-shadow:none;overflow:visible;border-radius:0}
.cf.sp .bars{top:4%;bottom:auto;left:22%;right:22%}
.cf.sp.epic .body{border:none;box-shadow:none}
.cf.sp .body::before{content:'';position:absolute;left:24%;right:24%;bottom:7%;height:11%;border-radius:50%;background:rgba(0,0,0,.35)}
.cf.sp.epic .spr{filter:drop-shadow(0 0 4px rgba(255,90,40,.8))}
.cf.sp.t2 .spr{filter:drop-shadow(0 0 2px #8fb4ff)} .cf.sp.t3 .spr{filter:drop-shadow(0 0 3px #ffd84a)}
.cf.sp.awk1 .spr{filter:drop-shadow(0 0 4px #ff5a1a)} .cf.sp.awk2 .spr{filter:drop-shadow(0 0 5px #d07cff)}
.cf.sp.burn .body{box-shadow:none} .cf.sp.burn .spr{filter:drop-shadow(0 0 4px #ff7a1e)}
.cf.sp.slow .body{filter:hue-rotate(160deg) saturate(.7)}
.cf.sp.guard .body{box-shadow:none} .cf.sp.guard .spr{filter:drop-shadow(0 0 3px #7cc4ff)}
.cf.sp.walk .body{animation:none}
/* 소환수 타일 */
.cf.summon .body{border-color:var(--sc,#c58cff);background:radial-gradient(circle at 50% 40%,color-mix(in srgb,var(--sc,#c58cff) 45%,#1f2733),#14101c 75%);display:flex;align-items:center;justify-content:center;font-size:30px;box-shadow:0 0 14px 2px color-mix(in srgb,var(--sc,#c58cff) 55%,transparent)}
.cf.summon.spawn .body{animation:cfSpawn .45s cubic-bezier(.2,1.6,.4,1)}
@keyframes cfSpawn{0%{transform:scale(.2);opacity:0}100%{transform:scale(1);opacity:1}}
/* 에어본: 공중에 떠서 흔들림 (그림만 위로 — 체력 바는 그대로) */
.cf.airborne .body{animation:cfAir 1s ease-out}
@keyframes cfAir{0%{transform:none}25%{transform:translateY(-42%) rotate(-8deg)}60%{transform:translateY(-36%) rotate(6deg)}100%{transform:none}}
/* 기절 */
.cf.guard .body{box-shadow:0 0 0 2px #7cc4ff,0 0 10px rgba(124,196,255,.55)} /* 수호기사가 지켜 주는 중 */
.cf.stun .body{filter:grayscale(.7) brightness(.8)}
.cf.stun::after{content:'💫';position:absolute;left:50%;top:-24px;transform:translateX(-50%);font-size:16px;animation:cfStun .8s linear infinite}
@keyframes cfStun{0%{transform:translateX(-50%) rotate(0)}100%{transform:translateX(-50%) rotate(360deg)}}
/* 어빌리티 이름 (발동할 때 머리 위로) */
.cf .abil{position:absolute;left:50%;bottom:100%;margin-bottom:10px;transform:translateX(-50%);white-space:nowrap;font:800 18px/1 sans-serif;color:#fff;padding:5px 10px;border-radius:9px;
  background:rgba(20,30,50,.9);border:1px solid #7cc4ff;box-shadow:0 0 10px rgba(124,196,255,.6);pointer-events:none;animation:cfAbil 1.1s ease-out forwards;z-index:5}
.cf.enemy .abil{border-color:#ff8a80;box-shadow:0 0 10px rgba(255,120,110,.6)}
@keyframes cfAbil{0%{opacity:0;transform:translate(-50%,6px) scale(.8)}15%{opacity:1;transform:translate(-50%,0) scale(1.08)}75%{opacity:1}100%{opacity:0;transform:translate(-50%,-10px)}}
/* 걸어 들어오는 적: 통통 튀는 걸음 */
.cf.walk .body{animation:cfWalk .34s ease-in-out infinite alternate}
@keyframes cfWalk{0%{transform:translateY(0) rotate(-2deg)}100%{transform:translateY(-5px) rotate(2deg)}}
#bFight.on{animation:fightPulse 1.6s ease-in-out infinite}
#bFight.gone{display:none!important}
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
    if(App.sprites && App.sprites.key(f.ref)) return `<div class="body"></div>`; // 스프라이트는 addTile에서 붙임
    if(f.ref.summon) return `<div class="body">${f.ref.ico||"✦"}</div>`; // 소환수: 데이터의 표시 글자
    if(f.side==='ally'){
      const src=App.portrait && App.portrait(f.ref.type, f.ref.job), T=App.board.TYPES[f.ref.type];
      const lab=f.ref.awk ? `<span class="st awk">각성${f.ref.awk>1?'Ⅱ':''}</span>` : f.ref.tier>1 ? `<span class="st">${f.ref.tier}차</span>` : '';
      return `<div class="body">${src?`<img src="${src}" alt="">`:`<span style="display:flex;height:100%;align-items:center;justify-content:center;font-size:24px">${T.ico}</span>`}${lab}</div>`;
    }
    const e=App.units.enemy(f.ref.k);
    return `<div class="body">${App.img(e.src,{facing:e.facing, want:'left'})}</div>`;
  }
  function place(f){
    const el=els.get(f.id); if(!el) return;
    const m=geo, c=px(f.x,f.y);
    if(el._spr){ // 픽셀 스프라이트: 프레임 px × 아트 px(정수배) 그대로 — 발바닥(프레임 x58 · y118, 보스 x128 · y236)이 칸 묶음 아래쪽(아래 끝에서 8px)에 섬, 위치는 아트 px 격자에 맞춤
      const P=App.pixelStage, ap=P ? P.ap() : m.px/44, fs=App.sprites.size(el._spr.dataset.k), size=fs*ap, snap=P ? P.snap : (v=>v);
      el.style.width=el.style.height=size+'px';
      el.style.transform=`translate(${snap(c.x-size*(fs>128 ? .5 : el._spr.classList.contains('flip') ? 70/128 : 58/128))}px,${snap(c.y+(f.w*22-8)*ap-size*118/128)}px)`; el.style.zIndex=10+Math.round(f.y*10); return; }
    const size=f.w*m.px-m.gx;
    el.style.width=el.style.height=size+'px';
    el.style.transform=`translate(${c.x-size/2}px,${c.y-size/2}px)`;
  }
  // 전투 타일 하나 (전투 시작 때 + 소환될 때)
  function addTile(f, spawned){
    const el=document.createElement('div');
    el.className=`cf ${f.side}${f.ref.epic?' epic':''}${f.ref.tier?' t'+f.ref.tier:''}${f.ref.awk?' awk'+f.ref.awk:''}${f.ref.summon?' summon':''}${spawned?' spawn':''}`; el.dataset.fid=f.id;
    if(f.ref.color) el.style.setProperty('--sc', f.ref.color);
    el.innerHTML=tileHTML(f)+'<div class="bars"><div class="hpb"><i></i></div>'+(f.maxMana>0?'<div class="mpb"><i></i></div>':'')+'</div>';
    const k=App.sprites && App.sprites.key(f.ref);
    if(k){ el.classList.add('sp'); if(App.sprites.size(k)>128) el.classList.add('big'); if(f.face==null) f.face=f.side==='ally'?1:-1; el._spr=App.sprites.make(k, {flip:f.face<0}); el.classList.toggle('fl', f.face<0); el.querySelector('.body').appendChild(el._spr); }
    layer.appendChild(el); els.set(f.id, el); place(f);
  }
  function manaBar(f){ const el=els.get(f.id); if(!el || !(f.maxMana>0)) return; const k=Math.min(1, f.mana/f.maxMana); el.querySelector('.mpb i').style.transform=`scaleX(${k})`; el.classList.toggle('full', k>=1); }
  function hpBar(f){ const el=els.get(f.id); if(el) el.querySelector('.hpb i').style.transform=`scaleX(${Math.max(0,f.hp/f.maxHp)})`; }

  App.on('combat:start', ({fighters, waves})=>{
    clearTimeout(restoreT);
    const g=grid(); g.classList.add('fighting'); geo=measure();
    layer=$('combatLayer'); if(!layer){ layer=document.createElement('div'); layer.id='combatLayer'; g.appendChild(layer); }
    layer.innerHTML=''; els.clear();
    for(const f of fighters) addTile(f);
    App.say(`⚔ 전투 중…${waves>1?` · 웨이브 ${waves}`:''}`); syncBtn();
  });
  App.on('combat:tick', ()=>{ for(const f of App.combat.fighters()) if(f.alive){ place(f); manaBar(f); const el=els.get(f.id); if(!el) continue;
    const walking=!!(f.entering||f.mv||f.moving); el.classList.toggle('walk', walking);
    if(el._spr){ App.sprites.base(el._spr, walking?'walk':'idle'); const face=f.entering ? -1 : (f.face ?? (f.side==='ally'?1:-1)); el._spr.classList.toggle('flip', face<0); el.classList.toggle('fl', face<0); } } });
  // 스킬(마나 어빌리티) 사용 → 스킬 동작
  App.on('combat:cast', ({f})=>{ const el=els.get(f.id); if(el && el._spr) App.sprites.play(el._spr, 'skill', App.combat.speed()); });
  // 소환: 새 타일 · 어빌리티 발동: 머리 위에 이름
  App.on('combat:spawn', ({f})=>{ if(layer) addTile(f, !!f.ref.summon); });
  // 웨이브 알림
  App.on('combat:wave', ({n, total})=>{ const b=$('battle'); if(!b) return; const e=document.createElement('div'); e.className='waveBanner'; e.innerHTML=`🌊 웨이브 ${n}<small>${n} / ${total}${n===total?' · 마지막 웨이브':''}</small>`; b.appendChild(e); setTimeout(()=>e.remove(), 1550); });
  App.on('combat:ability', ({src, ability})=>{ const el=els.get(src.id); if(!el) return; el.querySelectorAll('.abil').forEach(x=>x.remove());
    const t=document.createElement('div'); t.className='abil'; t.textContent=`${ability.icon} ${ability.name}`; el.appendChild(t); setTimeout(()=>t.remove(), 1150); });
  App.on('combat:hit', ({dst})=>{
    hpBar(dst); const b=els.get(dst.id); if(!b || !b.animate) return;
    b.querySelector('.body').animate([{filter:'brightness(2.2)'},{filter:'none'}], {duration:160});
  });
  App.on('combat:heal', ({dst})=>hpBar(dst));
  App.on('combat:attack', ({src, dst, atk})=>{ // 근접은 표적 쪽으로 살짝 돌진, 원거리는 반동
    const el=els.get(src.id); if(!el || !dst) return;
    if(el._spr){ App.sprites.play(el._spr, 'attack', Math.max(1, (src.aspd||1)*0.9)*App.combat.speed()); return; } // 스프라이트: 공격 동작
    if(!el.animate) return;
    const dx=dst.x-src.x, dy=dst.y-src.y, L=Math.hypot(dx,dy)||1, k=(atk.kind==='melee'?0.28:-0.08)*cellPx();
    el.querySelector('.body').animate([{transform:'none'},{transform:`translate(${dx/L*k}px,${dy/L*k}px)`},{transform:'none'}], {duration:220/App.combat.speed(), easing:'ease-out'});
  });
  App.on('combat:status', ({dst, key, on})=>{ const el=els.get(dst.id); if(el) el.classList.toggle(key, on); });
  // 돌진: 순간 이동한 자리에서 공격 동작
  App.on('combat:dash', ({f})=>{ const el=els.get(f.id); if(!el) return; place(f); if(el._spr) App.sprites.play(el._spr, 'attack', App.combat.speed()); });
  App.on('combat:death', ({f})=>{ hpBar(f); const el=els.get(f.id); if(el) el.classList.add('dead'); });
  App.on('combat:end', ({win, time, timeout})=>{
    const left=App.combat.fighters().filter(f=>f.alive && f.side==='ally').length;
    App.say(win ? `🏆 <b>승리!</b> ${time.toFixed(1)}초 · 살아남은 아군 ${left}` : `💀 <b>패배</b> ${timeout?'(시간 초과)':''} ${time.toFixed(1)}초`);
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
    const can=!App.combat.running() && !(grid() && grid().classList.contains('fighting')) && (App.battle.fieldUnits ? App.battle.fieldUnits() : App.battle.units()).length>0 && App.can('battle');
    b.disabled=!can; b.classList.toggle('on', can);
    b.classList.toggle('gone', App.combat.running() || !!(grid() && grid().classList.contains('fighting'))); // 전투 중에는 숨김
  }
  App.onBoot(()=>{
    const b=$('bFight'); if(!b) return;
    b.onclick=()=>{ if(!App.request('battle')) return; if(!App.combat.start()) App.say('아군과 적군이 모두 있어야 전투를 시작할 수 있어요'); }; // 허가는 게임 진행 모듈 (준비 단계에서만)
    addEventListener('keydown', e=>{ if((e.key==='f'||e.key==='F') && !e.repeat && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) && !b.disabled) b.click(); });
    addEventListener('resize', ()=>{ if(layer && els.size){ geo=measure(); for(const f of App.combat.fighters()) if(f.alive) place(f); } });
    syncBtn();
  });
  ['unit:added','unit:merged','unit:removed','unit:cleared','unit:moved','level:changed','gate:changed'].forEach(ev=>App.on(ev, syncBtn));

  App.combatView={ px, cellPx, el:f=>els.get(f.id), layer:()=>layer };
})();
