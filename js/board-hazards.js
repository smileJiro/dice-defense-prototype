'use strict';
/* board-hazards.js — 소환 보드 흔적: 보스가 전투 중에 소환 보드를 더럽힘 (실험 exp/ooze-mother — docs/drafts/monsters-bosses.md 3장 · 4.2)
 *  흔적 = 노드에 붙는 '나쁜 각인' (App.board.defineMod + App.hooks). 🟢 점액 · ⚡ 균열 · 🕳 구멍
 *   🟢 점액 (부패의 어미 '토사')
 *     · 체인에 이어지지 않는 벽 ('chain:link' · 'chain:node' 훅) — 큰 덩어리가 둘로 쪼개짐
 *     · 결과 칸이 점액이면 같은 행의 가까운 (대기 · 점액 아닌) 노드로 미끄러짐 ('dice:target' 훅, 소진 노드와 같은 규칙)
 *     · 닦기: 상하좌우 이웃 노드가 체인에 들면 닦임 (chain:resolved)
 *     · 순환 때 노드와 같이 섞임 (각인이라서) · 최대 MAX칸
 *     · 보스전 정산: 이기면 절반(올림) 닦임 · 지면 이웃으로 1칸 번짐
 *   ⚡ 균열 (대지 분쇄자 — 준비 단계 전조, js/boss-crusher.js가 strike로 침)
 *     · 체인 · 소환은 그대로. 체인에 들면 소환이 끝난 뒤 무너져 구멍이 됨 · 보스를 이기면 모두 메워짐
 *   🕳 구멍 (균열을 또 맞거나 균열이 무너지면)
 *     · 노드가 없음: 체인이 지나가지 못함 · 결과 칸이면 미끄러짐 · 순환 때 자리를 지킴 ('deck:keep') · 순환 문턱에서 빠짐 ('deck:void')
 *     · 지금은 판이 새로 시작될 때만 메워짐 (상점 '석공의 망치'는 아직 없음)
 *  전투 엔진은 보드를 만지지 않음 — 보스 어빌리티의 'board' 효과가 combat:board {stage:'charge'|'land', src, kind, count, delay}만 냄
 *   charge: 보드 틀이 초록으로 깜박이며 경고 · 보스가 꿀렁(스킬 동작)  /  land: 보스에서 보드 칸까지 점액 덩어리가 날아가 박힘
 *   (시뮬레이션 인스턴스는 자기 이벤트 함수로 내보내므로 보드에 안 닿음)
 *  그림: art/px/ui/hz_ooze.png (칸을 덮는 점액) · hz_glob.png (날아가는 덩어리) — pixel-art/pipeline/ooze.py
 *  받음: combat:board · combat:start · combat:end · chain:resolved · game:run
 *  보냄: hazard:add {kind, cells} · hazard:clean {kind, cells, reason}
 *  제공: App.hazards = { count(kind), cells(kind), add(kind, n), clean(kind, cells, reason), strike(row, n) → 친 칸 [{r,c,to:'crack'|'hole'}] }
 *  필요: App.board · App.hooks / 있으면 사용: App.deck · App.combatView · App.sprites
 *  이 파일을 빼면 보스의 토사가 아무 일도 하지 않음 (보드 흔적 기능이 통째로 꺼짐) */
(()=>{
  const B=App.board, MAX=8, OOZE='ooze', CRACK='crack', HOLE='hole', $=App.$;
  B.defineMod(OOZE, {ico:'🟢', name:'점액', color:'#7cc048', rarity:'curse',
    desc:'보스가 뱉은 점액 — 체인에 이어지지 않음 · 결과 칸이면 옆으로 미끄러짐 · 상하좌우 이웃 노드가 체인에 들면 닦임'});
  B.defineMod(CRACK, {ico:'⚡', name:'균열', color:'#ff8a2a', rarity:'curse',
    desc:'대지 분쇄자가 내려찍은 금 — 체인·소환은 그대로, 체인에 들면 소환 뒤 무너져 구멍이 됨 · 한 번 더 맞아도 구멍'});
  B.defineMod(HOLE, {ico:'🕳', name:'구멍', color:'#2a2030', rarity:'curse',
    desc:'노드가 사라진 자리 — 체인이 지나가지 못하고 결과 칸이면 미끄러짐 · 순환 때 자리를 지킴'});
  const has=(r,c,k=OOZE)=>{ const cl=B.cell(r,c); return !!(cl && cl.has(k)); };
  function cells(k=OOZE){ const out=[]; for(let r=0;r<B.N;r++) for(let c=0;c<B.N;c++) if(has(r,c,k)) out.push({r,c}); return out; }
  const count=k=>cells(k).length;
  const fresh=(r,c)=>!App.deck || App.deck.fresh(r,c);

  App.injectCSS(`
#board .cell[data-mods~=ooze]::after{content:'';position:absolute;inset:0;background:url(art/px/ui/hz_ooze.png) center/100% 100% no-repeat;image-rendering:pixelated;pointer-events:none;z-index:3}
#board .cell[data-mods~=ooze] .mods{display:none}
#board .cell[data-mods~=ooze].spent::after{opacity:.55}
#board .cell[data-mods~=crack]::after{content:'';position:absolute;inset:0;background:url(art/px/ui/hz_crack.png) center/100% 100% no-repeat;image-rendering:pixelated;pointer-events:none;z-index:3}
#board .cell[data-mods~=crack] .mods{display:none}
#board .cell[data-mods~=hole]{background:#1a1424!important;border-color:#1a1424!important;box-shadow:none!important}
#board .cell[data-mods~=hole] > *{visibility:hidden}
#board .cell[data-mods~=hole]::after{content:'';position:absolute;inset:0;background:url(art/px/ui/hz_hole.png) center/100% 100% no-repeat;image-rendering:pixelated;pointer-events:none;z-index:3;opacity:1!important}
#board .cell.rockHit{animation:rockHit .3s steps(3)}
@keyframes rockHit{0%{transform:translateY(calc(var(--px,2px) * 3))}50%{transform:translateY(calc(var(--px,2px) * -1))}100%{transform:none}}
.hzRock{position:fixed;width:5px;height:5px;background:#6a5458;box-shadow:0 0 0 1px #1a1424;pointer-events:none;z-index:300}
.hzEmber{position:fixed;width:4px;height:4px;background:#ff8a2a;box-shadow:0 0 0 1px #1a1424;pointer-events:none;z-index:300}
#boardCard.oozeWarn{animation:oozeWarn .3s steps(1) infinite} /* 픽셀 테두리 깜박임 (발광 · 블러 없이 — 잉크 1px 바깥에 점액 색 2px) */
@keyframes oozeWarn{0%{box-shadow:0 0 0 var(--px,2px) #1a1424,0 0 0 calc(var(--px,2px) * 3) #7cc048,0 0 0 calc(var(--px,2px) * 4) #1a1424}50%{box-shadow:none}}
#board .cell.oozeHit{animation:oozeHit .35s steps(3)}
@keyframes oozeHit{0%{transform:scale(1.25,.7)}60%{transform:scale(.92,1.08)}100%{transform:none}}
.hzGlob{position:fixed;left:0;top:0;width:22px;height:22px;background:url(art/px/ui/hz_glob.png) center/100% 100% no-repeat;image-rendering:pixelated;pointer-events:none;z-index:300}
.hzSplat{position:fixed;width:6px;height:6px;background:#7cc048;box-shadow:0 0 0 2px #1a1424;pointer-events:none;z-index:300}
.hzClean{position:fixed;width:5px;height:5px;background:#c8f4ff;box-shadow:0 0 0 1px #1a1424;pointer-events:none;z-index:300}`);

  // ---- 규칙 (훅) ----
  const wall=cl=>!!cl && (cl.has(OOZE) || cl.has(HOLE)); // 체인이 지나가지 못하는 칸
  const blocked=(r,c)=>has(r,c,OOZE) || has(r,c,HOLE);
  App.hooks.on('chain:link', (ok, {a, b})=> ok && !wall(a) && !wall(b), 50); // 조커(order 0)보다 뒤: 점액 · 구멍이면 무조건 끊김
  App.hooks.on('chain:node', (ok, {cell})=> ok && !wall(cell), 50);
  App.hooks.on('dice:target', at=>{ // 소진 노드 미끄러짐(deck.js, order 0) 뒤에: 도착한 칸이 점액 · 구멍이면 다시 미끄러짐
    if(!blocked(at.r-1, at.c-1) || !App.deck) return at;
    const why=has(at.r-1, at.c-1, HOLE) ? '구멍이라 미끄러짐' : '점액이라 미끄러짐';
    const s=App.deck.slide(B.model(), at.r-1, at.c-1, (r,c)=>fresh(r,c) && !blocked(r,c)); if(!s.moved) return at;
    return {...at, r:s.r+1, c:s.c+1, why};
  }, 50);
  App.hooks.on('deck:keep', (keep, {cell})=> keep || (!!cell && cell.has(HOLE)));  // 구멍은 순환 때 자리를 지킴
  App.hooks.on('deck:void', (v, {cell})=> v || (!!cell && cell.has(HOLE)));        // 순환 문턱(노드 수의 절반)에서 빠짐
  // 균열: 체인에 든 균열은 소환이 끝난 뒤 무너져 구멍 (chain:resolved = 소환 직전 → 소환 · 소진 표시가 끝난 다음에)
  let collapseT=0;
  App.on('chain:resolved', ({cells:cs})=>{ const l=(cs||[]).filter(p=>has(p.r, p.c, CRACK)).map(p=>({r:p.r, c:p.c})); if(!l.length) return;
    clearTimeout(collapseT); collapseT=setTimeout(()=>{
      l.forEach((p,i)=>setTimeout(()=>{ if(!has(p.r, p.c, CRACK)) return; B.setCell(p.r, p.c, {removeMod:CRACK}, 'hazard'); B.setCell(p.r, p.c, {addMod:HOLE}, 'hazard'); rockHit(p); }, i*80));
      App.sayMore(` <b style="color:#ff8a2a">🕳 균열 ${l.length}칸이 무너져 구멍</b>`); App.emit('hazard:add', {kind:HOLE, cells:l}); }, App.fxT ? App.fxT(350) : 350); });
  // 닦기: 체인 칸의 상하좌우 이웃 점액
  App.on('chain:resolved', ({cells:cs})=>{
    if(!cs || !count(OOZE)) return; const seen=new Set(), out=[];
    for(const p of cs) for(const [dr,dc] of [[1,0],[-1,0],[0,1],[0,-1]]){ const r=p.r+dr, c=p.c+dc, k=r+','+c; if(seen.has(k) || !has(r,c)) continue; seen.add(k); out.push({r,c}); }
    if(out.length){ clean(OOZE, out, 'chain'); App.sayMore(` <b style="color:#c8f4ff">🧽 점액 ${out.length}칸 닦음</b>`); }
  });

  // ---- 붙이기 · 닦기 ----
  function add(kind, n, from){ // 대기 노드 중 아직 흔적이 없는 칸 n개 (무작위) — 없으면 소진 노드에서
    const room=Math.max(0, MAX-count(kind)); n=Math.min(n, room); if(n<=0) return [];
    let pool=[]; for(let r=0;r<B.N;r++) for(let c=0;c<B.N;c++) if(!has(r,c,kind) && !has(r,c,HOLE) && fresh(r,c)) pool.push({r,c});
    if(pool.length<n){ for(let r=0;r<B.N;r++) for(let c=0;c<B.N;c++) if(!has(r,c,kind) && !has(r,c,HOLE) && !fresh(r,c)) pool.push({r,c}); }
    for(let i=pool.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [pool[i],pool[j]]=[pool[j],pool[i]]; }
    const pick=pool.slice(0, n);
    pick.forEach((p,i)=>flyGlob(from, p, i*90, ()=>{ B.setCell(p.r, p.c, {addMod:kind}, 'hazard'); hitCell(p); }));
    if(pick.length) setTimeout(()=>App.emit('hazard:add', {kind, cells:pick}), 900);
    return pick;
  }
  // 대지 내려찍기: 행 row(0부터)의 대기 노드 n개 (구멍 아닌 칸, 모자라면 소진 노드) → 균열, 이미 균열이면 구멍
  function strike(row, n){
    if(row<0 || row>=B.N) return [];
    let pool=[]; for(let c=0;c<B.N;c++) if(!has(row,c,HOLE) && fresh(row,c)) pool.push({r:row, c});
    if(pool.length<n) for(let c=0;c<B.N;c++) if(!has(row,c,HOLE) && !fresh(row,c)) pool.push({r:row, c});
    for(let i=pool.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [pool[i],pool[j]]=[pool[j],pool[i]]; }
    const hit=pool.slice(0, n).map(p=>({...p, to:has(p.r,p.c,CRACK) ? HOLE : CRACK}));
    for(const p of hit){ if(p.to===HOLE){ B.setCell(p.r, p.c, {removeMod:CRACK}, 'hazard'); B.setCell(p.r, p.c, {addMod:HOLE}, 'hazard'); } else B.setCell(p.r, p.c, {addMod:CRACK}, 'hazard'); rockHit(p); }
    if(hit.length) App.emit('hazard:add', {kind:CRACK, cells:hit});
    return hit;
  }
  function clean(kind, list, reason){
    list.forEach(p=>{ if(B.setCell(p.r, p.c, {removeMod:kind}, 'hazard:clean')) sparkle(p); });
    App.emit('hazard:clean', {kind, cells:list, reason});
  }

  // ---- 연출 ----
  const rectOf=el=>el && el.getBoundingClientRect();
  function bossPoint(f){ // 보스 몸 위쪽 (화면 좌표)
    const el=f && App.combatView && App.combatView.el(f), r=rectOf(el);
    if(r && r.width) return {x:r.left+r.width*0.62, y:r.top+r.height*0.35};
    const g=rectOf(App.battle && App.battle.grid()); return g ? {x:g.right-40, y:g.top+g.height/2} : {x:innerWidth*0.7, y:innerHeight*0.4};
  }
  function cellPoint(p){ const r=rectOf(B.el(p.r,p.c)); return r ? {x:r.left+r.width/2, y:r.top+r.height/2, w:r.width} : {x:0, y:0, w:40}; }
  function flyGlob(from, to, wait, done){
    setTimeout(()=>{
      const a=from || {x:innerWidth*0.7, y:innerHeight*0.4}, b=cellPoint(to), el=document.createElement('div'); el.className='hzGlob';
      const sz=Math.max(16, Math.round(b.w*0.45)); el.style.width=el.style.height=sz+'px'; document.body.appendChild(el);
      const T=App.fxT ? App.fxT(650) : 650, t0=performance.now(), lift=Math.max(80, Math.abs(b.x-a.x)*0.35);
      const tick=now=>{ const k=Math.min(1, (now-t0)/T), x=a.x+(b.x-a.x)*k, y=a.y+(b.y-a.y)*k-lift*Math.sin(Math.PI*k);
        el.style.transform=`translate(${Math.round(x-sz/2)}px,${Math.round(y-sz/2)}px) rotate(${Math.round(k*540/90)*90}deg)`;
        if(k<1) requestAnimationFrame(tick); else { el.remove(); done(); } };
      requestAnimationFrame(tick);
    }, wait);
  }
  function burst(p, cls, n, spd){
    const c=cellPoint(p);
    for(let i=0;i<n;i++){ const e=document.createElement('div'); e.className=cls; document.body.appendChild(e);
      const ang=(i/n)*Math.PI*2+Math.random()*0.5, d=c.w*(0.45+Math.random()*0.4)*spd;
      e.style.left=c.x+'px'; e.style.top=c.y+'px';
      e.animate([{transform:'translate(-50%,-50%)', opacity:1},{transform:`translate(calc(-50% + ${Math.cos(ang)*d}px),calc(-50% + ${Math.sin(ang)*d+c.w*0.2}px))`, opacity:0}], {duration:420, easing:'steps(5)'}).onfinish=()=>e.remove(); }
  }
  function hitCell(p){ const el=B.el(p.r,p.c); if(el){ el.classList.remove('oozeHit'); void el.offsetWidth; el.classList.add('oozeHit'); } burst(p, 'hzSplat', 6, 1); if(App.shake) App.shake($('board'), 3, 0.18); }
  function sparkle(p){ burst(p, 'hzClean', 5, 0.8); }
  function rockHit(p){ const el=B.el(p.r,p.c); if(el){ el.classList.remove('rockHit'); void el.offsetWidth; el.classList.add('rockHit'); } burst(p, 'hzRock', 5, 1); burst(p, 'hzEmber', 4, 0.7); }

  // ---- 전투에서 ----
  let warnT=0, oozeFight=false, crushFight=false;
  const inFight=(fighters, k)=>fighters.some(f=>f.ref && f.ref.k===k) || !!(App.enemies && App.enemies.laterWaves && App.enemies.laterWaves().flat().some(p=>p.k===k));
  App.on('combat:board', ({stage, src, kind, count:n, delay})=>{
    if(kind!==OOZE) return;
    const card=$('boardCard');
    if(stage==='charge'){
      const el=App.combatView && App.combatView.el(src); if(el && el._spr && App.sprites) App.sprites.play(el._spr, 'skill', 0.75*(App.combat ? App.combat.speed() : 1));
      if(card){ card.classList.add('oozeWarn'); clearTimeout(warnT); warnT=setTimeout(()=>card.classList.remove('oozeWarn'), (delay||1)*1000/(App.combat ? App.combat.speed() : 1)+300); }
      return;
    }
    if(card) card.classList.remove('oozeWarn');
    add(OOZE, n, bossPoint(src));
  });
  App.on('combat:start', ({fighters})=>{ oozeFight=inFight(fighters, 'ooze'); crushFight=inFight(fighters, 'crusher'); });
  App.on('combat:end', ({win})=>{ if(!crushFight) return; crushFight=false; const l=cells(CRACK); if(!win || !l.length) return;
    setTimeout(()=>{ clean(CRACK, l, 'win'); App.sayMore(` <b style="color:#c8f4ff">🪨 대지 분쇄자를 쓰러뜨려 균열 ${l.length}칸이 메워짐</b>`); }, 1200); });
  // 보스전 정산 (날아가는 덩어리가 다 박힌 뒤)
  App.on('combat:end', ({win})=>{
    if(!oozeFight) return; oozeFight=false;
    setTimeout(()=>{
      const list=cells(); if(!list.length) return;
      if(win){ const n=Math.ceil(list.length/2); for(let i=list.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [list[i],list[j]]=[list[j],list[i]]; }
        clean(OOZE, list.slice(0,n), 'win'); App.sayMore(` <b style="color:#c8f4ff">🧽 부패의 어미를 쓰러뜨려 점액 ${n}칸이 마름</b>`); }
      else { const opt=[]; for(const p of list) for(const [dr,dc] of [[1,0],[-1,0],[0,1],[0,-1]]){ const r=p.r+dr, c=p.c+dc; if(B.cell(r,c) && !has(r,c)) opt.push({r,c}); }
        if(opt.length && count()<MAX){ const p=opt[Math.floor(Math.random()*opt.length)]; B.setCell(p.r, p.c, {addMod:OOZE}, 'hazard'); hitCell(p); App.sayMore(' <b style="color:#7cc048">🟢 점액이 번짐</b>'); } }
    }, 1200);
  });
  App.on('game:run', ()=>{ clearTimeout(collapseT); for(const k of [OOZE, CRACK, HOLE]) cells(k).forEach(p=>B.setCell(p.r, p.c, {removeMod:k}, 'hazard:clean')); });

  App.hazards={ count:k=>count(k||OOZE), cells:k=>cells(k||OOZE), add:(k, n)=>add(k||OOZE, n||1, null), clean:(k, list, why)=>clean(k||OOZE, list||cells(k||OOZE), why||'debug'), strike };
})();
