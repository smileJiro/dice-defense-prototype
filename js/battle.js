'use strict';
/* battle.js — 전투 화면의 진형 (배치·합성. 실제 전투는 combat.js, 전투 장면은 combat-view.js)
 *  [실험 exp/free-field] 그리드 칸 대신 **자유 배치 필드** · 대기석 없음 — docs/design/10-free-field.md
 *  · 필드 = 가로 COLS × 세로 ROWS 크기의 연속 좌표 (단위는 예전 '칸' 하나). 유닛 위치 u.x, u.y = 몸 가운데 (실수, 전투 엔진 좌표와 같음)
 *  · 결과의 보드 연출이 끝나면(fx:done) 유닛이 보드 칸에서 날아와 필드 왼쪽(앞쪽·가운데부터)의 빈 자리에 섬 — 대기석·출전 상한 없음
 *  · 끌어서 필드 어디든 놓기 (다른 유닛과 너무 가까우면 살짝 밀어 냄). 판매 칸 등 놓기 칸(data-drop) 위에 놓으면 unit:drop
 *  · 같은 유닛(직군·직업·단계·각성이 같음) 3개가 모이면 자동 합성 → 다음 차수로 전직 (최대 3차) → 3차 다음은 각성 Ⅰ · Ⅱ
 *  · 캐릭터 그림: App.sprites(sprites.js)가 있으면 픽셀 스프라이트(대기 동작), 없으면 초상화·아이콘 타일
 *  · 소환 가치를 합성 규칙대로 나눠 소환: 9마다 3차 · 3마다 2차 · 나머지 1차
 *  받음: result · chain · enh:apply · fx:done
 *  보냄: unit:added {u} · unit:merged {u} · unit:rejected {u} (필드 가득 — 자동 판매) · unit:removed {u} · unit:cleared · unit:dragstart/dragend {u} · unit:drop {u, zone} · unit:moved {u}
 *  제공: App.battle = { units(), fieldUnits(), setJob(uid, job), remove(uid), clear(), MAX_TIER, dims(), grid(), spawn(u, {x,y}), posAt(clientX, clientY), split(worth) }
 *  필요: App.board(board.js), #battle (없으면 아무것도 안 함) — 직업 이름·아이콘은 App.units(units.js) */
(()=>{
  const $=App.$, MAX_TIER=3, MAX_AWK=2, FLY_MS=560;
  let COLS=11, ROWS=5;
  const MAX_UNITS=40;   // 필드가 지나치게 붐비지 않게 하는 안전 상한 (넘치면 자동 판매)
  const GAP=0.7;        // 유닛끼리 최소 간격 (칸) — 그림 크기(칸의 0.94배)에 맞춤
  let units=[], uid=1, busy=false; // busy: 합성 연출 중 (그동안 드래그 잠금)

  App.injectCSS(`
#battle{position:relative;overflow:hidden;border-radius:14px;border:1px solid #2b3a35;background:linear-gradient(180deg,#14221a,#1a2b20 60%,#16241b)}
#battle .stage{position:absolute;inset:0}
#battle .field{position:absolute;top:56px;bottom:14px;left:16px;right:16px;display:flex;align-items:center;justify-content:center;container-type:size}
#battle .zlabel{position:absolute;top:12px;font-size:11px;letter-spacing:1px;color:var(--muted)}
#bFight{position:absolute;left:50%;top:-46px;transform:translateX(-50%);z-index:3;white-space:nowrap;padding:10px 22px;font-size:20px;font-weight:800;background:linear-gradient(#c2453d,#9c2f29);border-color:#e0675f;color:#fff;border-radius:10px}
/* 자유 배치 필드: 칸 선 없이 바닥 영역 하나 (유닛을 끄는 동안에만 영역을 옅게 표시) */
#allyGrid{--cell:min(100cqh / var(--rows), 100cqw / var(--cols));position:relative;width:calc(var(--cell) * var(--cols));height:calc(var(--cell) * var(--rows));touch-action:none;border-radius:14px;transition:background .15s,box-shadow .15s}
#allyGrid.dragging{background:rgba(140,190,255,.08);box-shadow:inset 0 0 0 2px rgba(170,205,255,.35)}
/* 유닛: 몸 가운데(u.x, u.y)에 서는 스프라이트. 크기 = 칸의 0.94배 (처음 1.25배 → 0.75배로 줄임) */
.fu{position:absolute;width:calc(var(--cell) * 0.94);height:calc(var(--cell) * 0.94);transform:translate(-50%,-62%);cursor:grab;touch-action:none}
.fu::before{content:'';position:absolute;left:24%;right:24%;bottom:7%;height:12%;border-radius:50%;background:rgba(0,0,0,.35)} /* 발밑 그림자 */
.fu .lab{position:absolute;left:50%;top:-4%;transform:translateX(-50%);font:800 clamp(9px,calc(1.2vh / var(--uiz,1)),13px)/1 sans-serif;color:#ffd84a;white-space:nowrap;text-shadow:0 0 3px #000,0 1px 2px #000;pointer-events:none}
.fu .lab.awk{color:#ffb347;text-shadow:0 0 6px #ff5a00,0 0 2px #000}
.fu.t2 .spr{filter:drop-shadow(0 0 2px #8fb4ff) drop-shadow(0 0 1px #8fb4ff)}
.fu.t3 .spr{filter:drop-shadow(0 0 3px #ffd84a) drop-shadow(0 0 1px #ffd84a)}
.fu.awk1 .spr{filter:drop-shadow(0 0 4px #ff5a1a) drop-shadow(0 0 2px #ffb347)}
.fu.awk2 .spr{filter:drop-shadow(0 0 5px #d07cff) drop-shadow(0 0 2px #fff)}
.fu.new .spr{animation:fuNew .5s cubic-bezier(.2,1.6,.4,1)}
@keyframes fuNew{0%{transform:scale(.3);opacity:0}100%{transform:scale(1);opacity:1}}
.fu.flipX .spr{transform:scaleX(-1)}
.fu .ico{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:24px}
.fu.dragging{opacity:.85;z-index:50;cursor:grabbing}
.fu.mergeHit .spr{animation:mergeHit .7s cubic-bezier(.2,1.7,.4,1)}
@keyframes mergeHit{0%{transform:scale(1)}20%{transform:scale(1.5);filter:brightness(2) drop-shadow(0 0 10px #ffd84a)}100%{transform:scale(1)}}
.flyUnit{position:fixed;z-index:60;width:44px;height:44px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:22px;background:#fff;color:#111;box-shadow:0 0 24px rgba(255,255,255,.8);pointer-events:none;transition:transform .55s cubic-bezier(.4,0,.2,1),opacity .55s}
.flyUnit img{width:100%;height:100%;object-fit:cover;border-radius:inherit}
.mergeFly{position:fixed;z-index:61;pointer-events:none;transition:transform .38s cubic-bezier(.6,0,.9,.4),opacity .38s}
.mergeStar{position:absolute;z-index:8;pointer-events:none;font-weight:900;font-size:33px;color:#ffd84a;text-shadow:0 0 10px #ffd84a,0 2px 0 #000;transform:translate(-50%,-50%);animation:mergeStar 1s ease-out forwards}
@keyframes mergeStar{0%{opacity:0;transform:translate(-50%,-50%) scale(.4)}25%{opacity:1;transform:translate(-50%,-90%) scale(1.3)}100%{opacity:0;transform:translate(-50%,-160%) scale(1)}}
#battleHud{position:absolute;left:16px;right:16px;top:10px;display:flex;justify-content:space-between;pointer-events:none}`);

  const grid=()=>$('allyGrid');
  const fieldUnits=()=>units;              // 대기석이 없으므로 모든 유닛이 출전
  const fieldCap=()=>MAX_UNITS;
  const keyOf=u=>`${u.type}|${u.job||''}|${u.tier}|${u.awk||0}`;
  const canMerge=u=>u.tier<MAX_TIER || (u.tier===MAX_TIER && !!u.job && (u.awk||0)<MAX_AWK);
  function look(u){ const j=App.units.job(u.job || u.type), t=App.board.TYPES[u.type]; return j ? {ico:j.ico, name:j.name} : {ico:t.ico, name:t.name}; }
  const elOf=u=>grid() && grid().querySelector(`.fu[data-uid="${u.uid}"]`);

  // ---- 그리기 ----
  function lab(u){ return u.awk ? `<span class="lab awk">각성${u.awk>1?'Ⅱ':''}</span>` : u.tier>1 ? `<span class="lab">${u.tier}차</span>` : ''; }
  function draw(u, isNew){
    const g=grid(); if(!g) return;
    let el=elOf(u);
    if(!el){ el=document.createElement('div'); el.dataset.uid=u.uid; g.appendChild(el); }
    el.className=`fu bu t${u.tier}${u.awk?' awk'+u.awk:''}${isNew?' new':''}`; // (.bu: 툴팁·각성 연출이 찾는 이름)
    el.innerHTML='';
    const k=App.sprites && App.sprites.key({type:u.type, job:u.job});
    if(k) el.appendChild(App.sprites.make(k));
    else el.innerHTML=`<span class="ico">${look(u).ico}</span>`;
    el.insertAdjacentHTML('beforeend', lab(u));
    if(!App.tooltip) el.title=`${look(u).name} ${u.tier}차`;
    pos(u, el);
  }
  function pos(u, el){ el=el||elOf(u); if(!el) return; el.style.left=(u.x/COLS*100)+'%'; el.style.top=(u.y/ROWS*100)+'%'; el.style.zIndex=10+Math.round(u.y*10); }
  function redrawAll(){ const g=grid(); if(!g) return; g.querySelectorAll('.fu').forEach(e=>e.remove()); units.forEach(u=>draw(u,false)); }

  // ---- 자리 ----
  const clampX=x=>Math.max(0.5, Math.min(COLS-0.5, x)), clampY=y=>Math.max(0.5, Math.min(ROWS-0.5, y));
  const crowd=(x,y,skip)=>units.reduce((m,o)=>o===skip||o.x==null ? m : Math.min(m, Math.hypot(o.x-x, o.y-y)), 1e9);
  // 자동 배치: 왼쪽 5칸 안에서 앞쪽·가운데 줄부터 → 그다음 오른쪽 (예전 그리드와 같은 순서). 칸 사이 자리도 후보
  const DEPLOY=5;
  function deployPoints(){ const rows=[...Array(ROWS).keys()].sort((a,b)=>Math.abs(a-(ROWS-1)/2)-Math.abs(b-(ROWS-1)/2) || a-b), pts=[];
    for(let c=DEPLOY-1;c>=0;c--) for(const r of rows) pts.push({x:c+0.5, y:r+0.5});
    for(let c=DEPLOY-1;c>=0;c--) for(const r of rows) pts.push({x:c+1, y:r+1});
    for(let c=DEPLOY;c<COLS;c++) for(const r of rows) pts.push({x:c+0.5, y:r+0.5});
    return pts.filter(p=>p.y<=ROWS-0.5); }
  function freePos(){ const p=deployPoints().find(p=>crowd(p.x,p.y)>=GAP); if(p) return {...p};
    let best=null, bd=-1; for(let i=0;i<60;i++){ const q={x:clampX(0.5+Math.random()*DEPLOY), y:clampY(0.5+Math.random()*(ROWS-1))}, d=crowd(q.x,q.y); if(d>bd){ bd=d; best=q; } } return best; }
  // 놓은 자리가 다른 유닛과 너무 가까우면 가까운 빈 곳으로 살짝 밀어 냄
  function settle(u){ u.x=clampX(u.x); u.y=clampY(u.y); if(crowd(u.x,u.y,u)>=GAP) return;
    for(let r=0.3;r<4;r+=0.2) for(let k=0;k<16;k++){ const a=k/16*Math.PI*2, x=clampX(u.x+Math.cos(a)*r), y=clampY(u.y+Math.sin(a)*r); if(crowd(x,y,u)>=GAP){ u.x=x; u.y=y; return; } } }

  // ---- 소환 → 필드 ----
  function add(u, from){
    u=App.units.make(u);
    if(units.length>=MAX_UNITS){ const price=App.sell ? App.sell.priceOf(u) : 1; App.emit('gold:add', {n:price, reason:'autosell'});
      App.sayMore(` <b style="color:#ffb23e">⚠ 필드가 가득 — ${look(u).name} 자동 판매 +${price}G</b>`); App.emit('unit:rejected', {u, sold:price}); return; }
    const want=u.pos; delete u.pos; delete u.slot;
    u.uid=uid++; u.tier=Math.min(MAX_TIER, u.tier||1);
    { const J=u.job && App.units.job(u.job); if(J && J.tier) u.tier=J.tier; }
    const p=want ? {x:want.x, y:want.y} : freePos(); u.x=p.x; u.y=p.y; if(want) settle(u);
    u.landed=false; units.push(u);
    grid() && grid().querySelectorAll('.fu.new').forEach(e=>e.classList.remove('new'));
    const land=()=>{ u.landed=true; if(!units.includes(u)) return; draw(u,true); App.emit('unit:added', {u}); checkMerge(); };
    const g=grid();
    if(from && g){ // 보드 칸 → 필드 자리로 날아감
      const L=App.local.bind(App), a=from.getBoundingClientRect(), gr=g.getBoundingClientRect(), b={left:gr.left+gr.width*u.x/COLS, top:gr.top+gr.height*u.y/ROWS};
      const f=document.createElement('div'); f.className='flyUnit'; f.textContent=look(u).ico;
      f.style.left=(L(a.left+a.width/2)-22)+'px'; f.style.top=(L(a.top+a.height/2)-22)+'px';
      document.body.appendChild(f); void f.offsetWidth;
      f.style.transform=`translate(${L(b.left-a.left-a.width/2)}px,${L(b.top-a.top-a.height/2-20)}px) scale(.8)`; f.style.opacity='.6';
      setTimeout(()=>{ f.remove(); land(); }, FLY_MS);
    } else land();
  }

  // ---- 합성: 같은 유닛 3개 → 다음 차수로 전직 ----
  function checkMerge(){
    if(busy) return;
    const waiting=u=>App.jobs && u.tier>=2 && !u.job;
    const groups={}; for(const u of units){ if(!canMerge(u) || waiting(u) || u.landed===false) continue; (groups[keyOf(u)]=groups[keyOf(u)]||[]).push(u); }
    const g=Object.values(groups).find(x=>x.length>=3); if(!g) return;
    const trio=g.slice(0,3).sort((a,b)=>b.x-a.x), keep=trio[0], rest=trio.slice(1); // 남는 유닛 = 가장 앞(오른쪽)
    busy=true;
    const ke=elOf(keep), kb=ke ? ke.getBoundingClientRect() : null;
    rest.forEach(r=>{
      const el=elOf(r); if(!el || !kb) return; const rb=el.getBoundingClientRect(), f=el.cloneNode(true), L=App.local.bind(App);
      f.classList.add('mergeFly'); Object.assign(f.style,{left:L(rb.left)+'px', top:L(rb.top)+'px', width:L(rb.width)+'px', height:L(rb.height)+'px', transform:'none'});
      document.body.appendChild(f); el.remove(); void f.offsetWidth;
      f.style.transform=`translate(${L(kb.left-rb.left)}px,${L(kb.top-rb.top)}px) scale(.6)`; f.style.opacity='.3';
      setTimeout(()=>f.remove(), 400);
    });
    setTimeout(()=>{
      units=units.filter(u=>!rest.includes(u)); rest.forEach(r=>{ const e=elOf(r); if(e) e.remove(); });
      const awaken=keep.tier>=MAX_TIER;
      if(awaken) keep.awk=Math.min(MAX_AWK, (keep.awk||0)+1); else keep.tier=Math.min(MAX_TIER, keep.tier+1); keep.n=Math.max(keep.n||1, ...rest.map(r=>r.n||1));
      keep.enh=[...new Set([...(keep.enh||[]), ...rest.flatMap(r=>r.enh||[])])].filter(k=>k!=='clone' && k!=='promote');
      draw(keep,true); const el=elOf(keep); if(el) el.classList.add('mergeHit');
      const wrap=$('battle'), wb=wrap.getBoundingClientRect(), st=document.createElement('div'), eb=el ? el.getBoundingClientRect() : kb;
      st.className='mergeStar'+(awaken?' awk':''); st.textContent=awaken ? (keep.awk>1?'🔥 각성 Ⅱ!':'🔥 각성!') : keep.tier+'차 전직!';
      if(eb){ st.style.left=App.local(eb.left-wb.left+eb.width/2)+'px'; st.style.top=App.local(eb.top-wb.top)+'px'; }
      wrap.appendChild(st); setTimeout(()=>st.remove(),1000);
      App.shake(wrap, awaken?12:6, awaken?0.5:0.3);
      busy=false;
      App.emit('unit:merged', {u:keep}); if(awaken) App.emit('unit:awakened', {u:keep});
      checkMerge();
    }, 400);
  }
  function setJob(id, job){ const u=units.find(x=>x.uid===id); if(!u) return; u.job=job; draw(u,true); const el=elOf(u); if(el) el.classList.add('mergeHit'); checkMerge(); }
  function remove(id){ const u=units.find(x=>x.uid===id); if(!u) return null; units=units.filter(x=>x!==u); const el=elOf(u); if(el) el.remove(); App.emit('unit:removed', {u}); return u; }
  function clear(){ units=[]; redrawAll(); App.emit('unit:cleared'); }
  // 화면 좌표 → 필드 좌표 (필드 밖이면 null)
  function posAt(cx, cy){ const g=grid(); if(!g) return null; const r=g.getBoundingClientRect(); const x=(cx-r.left)/r.width*COLS, y=(cy-r.top)/r.height*ROWS;
    return (x<0 || y<0 || x>COLS || y>ROWS) ? null : {x, y}; }
  // 시뮬레이션 봇(sim-bot.js)용 예전 자동 배치 순서 (칸 번호) — 봇은 칸 좌표를 그대로 씀
  function deployOrder(d){ const rows=[...Array(d.rows).keys()].sort((a,b)=>Math.abs(a-(d.rows-1)/2)-Math.abs(b-(d.rows-1)/2) || a-b), front=Math.min(d.ally, DEPLOY)-1, cols=[];
    for(let c=front;c>=0;c--) cols.push(c); for(let c=front+1;c<d.ally;c++) cols.push(c);
    const o=[]; for(const c of cols) for(const r of rows) o.push(r*d.ally+c); return o; }
  App.battle={ units:()=>units, fieldUnits, fieldCap, BENCH:0, onField:()=>true, deployOrder, setJob, MAX_TIER, MAX_AWK, checkMerge, remove, clear, split,
    dims:()=>({cols:COLS, rows:ROWS, ally:COLS}), grid:()=>grid(), posAt, free:true,
    spawn:(u, p)=>add({...u, pos:(p && p.x!=null) ? p : null}) };

  // ---- 끌어서 놓기 (필드 어디든) ----
  let drag=null;
  function onDown(e){
    const el=e.target.closest('.fu'); if(!el || busy || grid().classList.contains('fighting')) return;
    const u=units.find(x=>x.uid===+el.dataset.uid); if(!u) return;
    e.preventDefault(); drag={u, el, sx:e.clientX, sy:e.clientY, ox:u.x, oy:u.y, active:false};
    addEventListener('pointermove', onMove); addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp);
  }
  function dropZoneAt(x,y){ const el=document.elementFromPoint(x,y); return (el && el.closest && el.closest('[data-drop]')) || null; }
  function onMove(e){
    const d=drag; if(!d) return;
    if(!d.active){ if(Math.hypot(e.clientX-d.sx, e.clientY-d.sy)<5) return; d.active=true; d.el.classList.add('dragging'); d.el.style.pointerEvents='none'; grid().classList.add('dragging'); document.body.classList.add('unitDragging'); App.emit('unit:dragstart', {u:d.u}); }
    const r=grid().getBoundingClientRect(); d.u.x=d.ox+(e.clientX-d.sx)/r.width*COLS; d.u.y=d.oy+(e.clientY-d.sy)/r.height*ROWS; pos(d.u, d.el); d.el.style.zIndex=999;
    const z=dropZoneAt(e.clientX,e.clientY); if(z!==d.zone){ if(d.zone) d.zone.classList.remove('over'); d.zone=z; if(z) z.classList.add('over'); }
  }
  function onUp(e){
    removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onUp);
    const d=drag; drag=null; if(!d) return;
    const z=d.active ? dropZoneAt(e.clientX,e.clientY) : null;
    d.el.classList.remove('dragging'); d.el.style.pointerEvents=''; grid().classList.remove('dragging'); document.body.classList.remove('unitDragging'); if(d.zone) d.zone.classList.remove('over'); if(!d.active) return;
    App.emit('unit:dragend', {u:d.u});
    if(z){ d.u.x=d.ox; d.u.y=d.oy; pos(d.u, d.el); App.emit('unit:drop', {u:d.u, zone:z.dataset.drop}); return; } // 다른 모듈이 처리 (판매 등)
    settle(d.u); pos(d.u, d.el); App.emit('unit:moved', {u:d.u});
  }

  // ---- 결과 → (보드 연출이 모두 끝나면) 출전 ----
  let pending=null, arriving=0;
  App.gate(action=> action==='battle' && arriving>0 ? false : undefined);
  App.on('units:changed', ()=>redrawAll());
  App.on('result', ({r,c,type})=>{ pending={type, n:1, enh:[], r, c}; });
  App.on('chain', ({n})=>{ if(pending) pending.n=n; });
  App.on('enh:apply', ({keys})=>{ if(pending) pending.enh.push(...keys); });
  App.on('fx:done', ()=>{
    const p=pending; pending=null; if(!p) return;
    const from=App.board.el(p.r-1,p.c-1), promote=p.enh.filter(k=>k==='promote').length;
    const sp=App.hooks.run('summon:spawn', {unit:{type:p.type, n:p.n, enh:p.enh.filter(k=>k!=='clone' && k!=='promote'), tier:1}, copies:p.enh.filter(k=>k==='clone').length, worth:1},
      {r:p.r, c:p.c, cell:App.board.cell(p.r-1,p.c-1), enh:p.enh, n:p.n});
    const lv=split(sp.worth); if(promote) lv[0]=Math.min(MAX_TIER+MAX_AWK, lv[0]+promote);
    const base=sp.unit, made=lv.map(l=>({...base, tier:Math.min(MAX_TIER, l), awk:Math.max(0, l-MAX_TIER), enh:[...base.enh]}));
    for(let i=0;i<sp.copies;i++) made.push({...made[0], enh:[...made[0].enh]});
    made.forEach((u,i)=>{ if(!i) return add(u, from); arriving++; setTimeout(()=>{ arriving--; add(u, from); App.emit('gate:changed'); }, 160*i); });
    App.emit('summon:made', {levels:lv, type:base.type, worth:sp.worth});
  });
  function split(w){ w=Math.max(1, Math.round(w||1)); const t=[]; for(let lv=5; lv>=1; lv--){ const c=Math.pow(3, lv-1); while(w>=c){ t.push(lv); w-=c; } } return t; }
  App.onBoot(()=>{
    const b=$('battle'); if(!b) return;
    const ds=b.dataset, num=(v,d)=>{ const n=parseInt(v); return n>0 ? n : d; };
    COLS=num(ds.cols,COLS); ROWS=num(ds.rows,ROWS);
    b.innerHTML=`<div id="battleHud"><span class="zlabel" style="position:static">⚔ 전투 화면 <span style="opacity:.6">(유닛을 끌어서 자유 배치 · 같은 유닛 3개 = 전직 · F = 전투 시작)</span></span><span class="zlabel" style="position:static" id="battleCount"></span></div>
      <div class="stage"><div class="field">
        <button id="bFight" disabled>⚔ 전투 시작</button>
        <div id="allyGrid" class="freeField" style="--cols:${COLS};--rows:${ROWS}"></div>
      </div></div>`;
    grid().addEventListener('pointerdown', onDown);
  });
  App.gate(action=>{ if(action!=='battle') return undefined; if(!units.length) return false; return undefined; });
})();
