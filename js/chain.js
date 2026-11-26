'use strict';
/* chain.js — 연결 연출: 결과 칸과 상하좌우로 이어진 같은 직군 칸 덩어리 (연출만, 게임 효과 없음)
 *  1) 결과 칸에서 번개 같은 연결선이 한 칸씩 뻗어 나감 — 칸마다 '톡' 바운스 + 작은 링 + 파편, 갈수록 빨라짐
 *  2) 다 이어지면 피니시: 덩어리 전체가 동시에 크게 튀고, 중심에서 섬광·충격파·파편 폭발, 보드 흔들림, 콤보 문구
 *     (연결 수가 많을수록 전부 커짐)
 *  색은 연출 강조색(--fxc): 기본 흰색. 강화 '팡' 때 enhance.js가 그 강화 색으로 바꿈 (연결된 칸이 같이 물듦)
 *  받음: result · roll:start · board:changed
 *  보냄: chain:plan {n, cells, finishAt, doneAt (ms)} (결과 직후, 연결이 없어도 n=1로. finishAt = 피니시 폭발 시각) · chain:step {d, n} · chain {n, r, c}
 *  필요: App.board(board.js) */
(()=>{
  const $=App.$; // 체이닝 시작 = 결과 칸 '선택' 번쩍임 뒤 (App.TIMING.select, 이펙트 속도 슬라이더를 따름)
  const COMBO_NAME = n => n>=6 ? '대연결!!' : n>=4 ? '연결 콤보!' : '연결!';
  const GOLD='var(--fxc)'; // 연출 강조색 (기본 금색, 강화가 충전돼 있으면 그 색 — core.js fxColor)
  let fxId=0; // 다음 굴림·보드 섞기 때 남은 연출 예약을 무효화

  App.injectCSS(`
.cell.linked{opacity:1!important;background:var(--fxcD);color:var(--fxcL);box-shadow:inset 0 0 0 2px ${GOLD}}
.cell.linked small{color:var(--fxcL);opacity:.8}
.cell.chain{animation:chHop .5s cubic-bezier(.2,1.7,.4,1) both;z-index:3}
@keyframes chHop{0%{transform:scale(1)}18%{transform:scale(1.4);background:#fff;color:#1a1a1a;box-shadow:0 0 0 3px #fff,0 0 34px 12px var(--fxc)}100%{transform:scale(1)}}
.cell.chainFin{animation:chFin .75s cubic-bezier(.2,1.8,.4,1) both;z-index:5}
@keyframes chFin{0%{transform:scale(1)}14%{transform:scale(1.55);background:#fff;color:#1a1a1a;box-shadow:0 0 0 4px #fff,0 0 50px 18px var(--fxc)}45%{transform:scale(.92)}70%{transform:scale(1.12)}100%{transform:scale(1)}}
.link{position:absolute;border-radius:4px;pointer-events:none;z-index:4;background:linear-gradient(90deg,${GOLD},#fff,${GOLD});box-shadow:0 0 6px #fff,0 0 16px ${GOLD},0 0 28px var(--fxcA);animation:linkZap .3s ease-out both}
.link.v{background:linear-gradient(180deg,${GOLD},#fff,${GOLD})}
@keyframes linkZap{0%{opacity:0;transform:scale(.1);filter:brightness(3)}60%{opacity:1;transform:scale(1.15);filter:brightness(2)}100%{opacity:1;transform:scale(1);filter:brightness(1)}}
.chRing{position:absolute;border-radius:50%;pointer-events:none;z-index:6;border:var(--bw,4px) solid var(--c,${GOLD});box-shadow:0 0 14px var(--c,${GOLD});transform:translate(-50%,-50%);animation:chRing var(--t,.45s) cubic-bezier(.1,.8,.3,1) forwards}
@keyframes chRing{0%{width:10px;height:10px;opacity:1}100%{width:var(--sz,110px);height:var(--sz,110px);opacity:0;border-width:1px}}
.chBit{position:absolute;pointer-events:none;z-index:7;border-radius:2px;background:var(--c,${GOLD});box-shadow:0 0 7px var(--c,${GOLD});animation:chBit var(--t,.6s) cubic-bezier(.15,.7,.3,1) forwards}
.chBit.star{background:none;box-shadow:none;color:var(--c,${GOLD});text-shadow:0 0 8px var(--c,${GOLD}),0 0 2px #fff;line-height:1}
@keyframes chBit{0%{transform:translate(0,0) rotate(0) scale(1.2);opacity:1}100%{transform:translate(var(--dx),var(--dy)) rotate(var(--rot)) scale(.2);opacity:0}}
.chFlash{position:absolute;border-radius:14px;pointer-events:none;z-index:6;background:radial-gradient(circle at var(--fx) var(--fy),rgba(255,255,255,.95) 0%,var(--fxcS) 24%,transparent 65%);animation:chFlash .5s ease-out forwards}
@keyframes chFlash{0%{opacity:1}100%{opacity:0}}
.combo{position:absolute;left:0;right:0;text-align:center;pointer-events:none;z-index:12;font-weight:900;color:#fff;letter-spacing:1px;text-shadow:0 0 14px ${GOLD},0 0 30px ${GOLD},0 4px 0 var(--fxcD),0 0 2px #000;animation:comboPop 1.4s cubic-bezier(.2,1.6,.4,1) forwards}
.combo small{display:block;font-size:.45em;letter-spacing:3px;color:${GOLD};text-shadow:0 0 8px ${GOLD},0 2px 0 #000}
@keyframes comboPop{0%{transform:scale(2.6);opacity:0}14%{transform:scale(.85);opacity:1}28%{transform:scale(1.1)}40%{transform:scale(1)}80%{opacity:1}100%{transform:translateY(-30px);opacity:0}}`);

  // 결과 칸에서 상하좌우로 이어진 같은 직군 칸 (BFS 깊이 d = 연출 순서, from = 연결선 시작 칸)
  // 연결 규칙은 칸 모델이 정함: App.board.linked(a, b) — 기본은 같은 직군, 'chain:link' 훅으로 속성(와일드 등)이 바꿀 수 있음
  //  묶음 = 결과 칸에서 상하좌우로 퍼지며 '결과 칸의 직군'과 이어지는 칸들 (비교 기준은 속성 없는 결과 칸 직군 → 와일드 결과 칸이 보드 전체를 묶지 않음)
  function group(r0,c0){
    const B=App.board, M=B.model(), N=B.N, base=new B.Cell(B.type(r0,c0)), seen=new Set([r0*N+c0]), out=[{r:r0,c:c0,d:0,from:null}], q=[out[0]];
    while(q.length){ const p=q.shift();
      for(const [r,c] of M.neighbors(p.r,p.c)){ if(seen.has(r*N+c)) continue; const nc=B.cell(r,c);
        if(!B.linked(base, nc)) continue; // 결과 칸 직군과 이어지는 칸만 (같은 직군 · 와일드 등)
        seen.add(r*N+c); const n={r,c,d:p.d+1,from:p}; out.push(n); q.push(n); } }
    return out;
  }
  const add=(cls, style, life)=>{ const e=document.createElement('div'); e.className=cls; Object.entries(style).forEach(([k,v])=>k.startsWith('--')?e.style.setProperty(k,v):e.style[k]=v); $('boardWrap').appendChild(e); setTimeout(()=>e.remove(),life); return e; };
  const restart=(el,cls)=>{ el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
  function ring(p, sz, t, bw, c){ add('chRing', {left:p.x+'px', top:p.y+'px', '--sz':sz+'px', '--t':t+'s', '--bw':bw+'px', '--c':c||GOLD}, t*1000+80); }
  function bits(p, count, dist, starRate){
    for(let i=0;i<count;i++){
      const a=Math.random()*Math.PI*2, d=dist*(0.55+Math.random()*0.7), s=5+Math.random()*6, white=Math.random()<0.3;
      const st={left:(p.x-s/2)+'px', top:(p.y-s/2)+'px', '--dx':Math.cos(a)*d+'px', '--dy':Math.sin(a)*d+'px', '--rot':((Math.random()-0.5)*720)+'deg', '--t':(0.45+Math.random()*0.35)+'s', '--c':white?'#ffffff':GOLD};
      if(Math.random()<starRate){ const e=add('chBit star', {...st, fontSize:(11+Math.random()*10)+'px'}, 900); e.textContent='✦'; }
      else add('chBit', {...st, width:s+'px', height:(s*0.6)+'px'}, 900);
    }
  }
  function line(a,b){
    const h=a.y===b.y, ln=document.createElement('div'); ln.className='link'+(h?'':' v');
    if(h){ ln.style.left=Math.min(a.x,b.x)+'px'; ln.style.top=(a.y-4)+'px'; ln.style.width=Math.abs(b.x-a.x)+'px'; ln.style.height='8px'; ln.style.transformOrigin=(b.x>a.x?'left':'right')+' center'; }
    else { ln.style.left=(a.x-4)+'px'; ln.style.top=Math.min(a.y,b.y)+'px'; ln.style.height=Math.abs(b.y-a.y)+'px'; ln.style.width='8px'; ln.style.transformOrigin='center '+(b.y>a.y?'top':'bottom'); }
    $('boardWrap').appendChild(ln);
  }
  function shake(sa, st){ App.shake($('boardCard'), sa, st); }
  function clear(){ fxId++; document.querySelectorAll('.link,.combo,.chRing,.chBit,.chFlash').forEach(e=>e.remove()); document.querySelectorAll('.cell.linked,.cell.chain,.cell.chainFin').forEach(e=>e.classList.remove('linked','chain','chainFin')); }

  // 깊이 d칸째가 터지는 시각: 처음엔 105ms 간격, 갈수록 빨라져 최소 45ms · 마지막 칸 뒤 FIN에 피니시 (모두 이펙트 속도 배율 적용)
  const STEP0=105, STEP_MIN=45, FIN=150;
  const stepAt = d => { let t=App.TIMING.select; for(let k=1;k<=d;k++) t+=App.fxT(Math.max(STEP_MIN, STEP0-k*12)); return t; };
  const finMs = () => App.fxT(FIN);

  App.on('result', ({r,c})=>{
    const B=App.board, grp=group(r-1,c-1), n=grp.length;
    // 다른 모듈(강화 등)이 연결 연출 뒤에 이어서 터질 수 있도록 일정을 먼저 알림
    App.emit('chain:plan', {n, cells:grp.map(g=>({r:g.r, c:g.c})), finishAt: n>1 ? stepAt(grp[n-1].d)+finMs() : 0, doneAt: n>1 ? stepAt(grp[n-1].d)+finMs()+App.fxT(450) : 0});
    if(n<=1) return;
    App.fxHold(stepAt(grp[n-1].d)+finMs()+App.fxT(500)); // 피니시 폭발이 가라앉을 때까지 = 보드 연출 진행 중
    App.sayMore(` <b style="color:${GOLD}">🔗 ${n}칸 연결</b>`);
    const id=fxId, maxD=grp[n-1].d;
    for(const g of grp) setTimeout(()=>{
      if(id!==fxId) return;
      const el=B.el(g.r,g.c), p=B.center(g.r,g.c); el.classList.add('linked');
      if(g.from){ line(B.center(g.from.r,g.from.c), p); restart(el,'chain'); }
      ring(p, 90+g.d*8, 0.4, 3);
      bits(p, 6+Math.min(8,g.d*2), 40+g.d*5, 0.25);
      App.emit('chain:step', {d:g.d, n});
    }, stepAt(g.d));
    // 피니시: 덩어리 전체 동시 폭발
    setTimeout(()=>{
      if(id!==fxId) return;
      const geo=B.geo, pts=grp.map(g=>B.center(g.r,g.c)), cx=pts.reduce((a,p)=>a+p.x,0)/n, cy=pts.reduce((a,p)=>a+p.y,0)/n, power=Math.min(6,n);
      grp.forEach(g=>restart(B.el(g.r,g.c),'chainFin'));
      add('chFlash', {left:(geo.OX-10)+'px', top:(geo.OY-10)+'px', width:(App.board.N*geo.PITCH+20)+'px', height:(App.board.N*geo.PITCH+20)+'px', '--fx':(cx-geo.OX+10)+'px', '--fy':(cy-geo.OY+10)+'px'}, 520);
      for(let k=0;k<2+Math.min(2,Math.floor(n/3));k++) setTimeout(()=>ring({x:cx,y:cy}, 160+power*45+k*60, 0.5+k*0.1, 6-k, k%2?'#ffffff':GOLD), k*70);
      pts.forEach(p=>bits(p, 5+power, 50+power*10, 0.4));
      bits({x:cx,y:cy}, 10+power*4, 90+power*18, 0.45);
      shake(4+power*2, 0.32+power*0.04);
      const cb=document.createElement('div'); cb.className='combo'; cb.style.top=(geo.OY+2.0*geo.PITCH)+'px'; cb.style.fontSize=(30+power*5)+'px';
      cb.innerHTML=`${COMBO_NAME(n)}<small>🔗 ${n} CHAIN</small>`; $('boardWrap').appendChild(cb); setTimeout(()=>cb.remove(),1450);
      App.emit('chain', {n, r, c});
    }, stepAt(maxD)+finMs());
  });
  App.on('roll:start', ({i})=>{ if(App.isBoardRoll(i)) clear(); }); // 강화 주사위는 이전 결과 화면 유지
  App.on('board:changed', clear);
})();
