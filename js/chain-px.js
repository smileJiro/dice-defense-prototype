'use strict';
/* chain-px.js — 소환 보드 체인 연출을 픽셀로 (exp/pixel-full) — 게임의 핵심 손맛
 *  chain.js의 매끈한 빛(링 · 파편 · 섬광 · 연결선)을 끄고, 같은 타이밍에 UI 아트 px(--px) 격자의 픽셀 이펙트로 다시 그림
 *   한 칸씩 이어질 때 (chain:step)
 *    · 픽셀 번개: 이전 칸 → 이번 칸, 지그재그 2겹(흰 심 + 강조색) — 3프레임 깜빡이다 사라짐
 *    · 칸이 '톡' 튐 (계단식 4프레임) + 흰 번쩍 1프레임 · 사각 파편이 중력 받아 튐 · 픽셀 고리
 *    · 연결 수 숫자(2 · 3 · 4 …)가 칸 위로 튀어 오름 — 갈수록 크고 금빛
 *    · pixelfx 스파크 시트(hit_holy)
 *   피니시 (chain)
 *    · 묶음 전체 흰 번쩍(히트스톱 느낌 2프레임) → 크게 튐
 *    · 중심에서 두꺼운 픽셀 충격파 2겹 · 파편 폭발 · 칸마다 치명타 시트(crit) · 많이 이으면 기둥(buff)
 *  색: 연출 강조색 --fxc (강화가 충전되면 그 색) + 흰색
 *  받음: chain:step · chain · roll:start · board:changed     필요: App.board (board.js) · chain.js
 *  이 파일을 빼면 chain.js의 예전 연출로 돌아감 */
(()=>{
  const $=App.$;
  const INK='#12101c', WHITE='#ffffff', GOLD='#ffd84a';
  App.injectCSS(`
/* chain.js의 부드러운 빛 연출은 끔 (같은 타이밍에 아래 캔버스가 그림) */
#boardWrap .link,#boardWrap .chRing,#boardWrap .chBit,#boardWrap .chFlash{display:none!important}
/* 묶음 외곽선 · 다리(chain-view.js): 흐린 빛 대신 흰 선 + 잉크 테 */
#boardWrap .cvEdge{background:${GOLD}!important;box-shadow:0 0 0 calc(var(--px) * 1) ${INK}!important;animation:pxIn .2s steps(2) both!important}
#boardWrap .cvBridge{display:none!important} /* 칸 사이 다리: 픽셀 화면에선 흰 덩어리가 칸을 덮어서 뺌 (묶음은 외곽선 + 밝힌 칸으로 보임) */
@keyframes pxIn{0%{opacity:0}100%{opacity:1}}
#chainPx{position:absolute;left:0;top:0;pointer-events:none;z-index:9;image-rendering:pixelated}
.chPxFx{position:absolute;left:0;top:0;pointer-events:none;z-index:10;background-repeat:no-repeat;image-rendering:pixelated}
.chNum{position:absolute;pointer-events:none;z-index:11;transform:translate(-50%,-50%);font-family:Galmuri11,sans-serif;-webkit-font-smoothing:none;color:${WHITE};
  text-shadow:var(--o) 0 0 ${INK},calc(var(--o) * -1) 0 0 ${INK},0 var(--o) 0 ${INK},0 calc(var(--o) * -1) 0 ${INK},var(--o) calc(var(--o) * 2) 0 ${INK};animation:chNum .7s steps(7) forwards}
.chNum.hot{color:${GOLD}}
@keyframes chNum{0%{transform:translate(-50%,-20%) scale(.5)}15%{transform:translate(-50%,-90%) scale(1.25)}30%{transform:translate(-50%,-80%) scale(1)}75%{opacity:1;transform:translate(-50%,-110%)}100%{opacity:0;transform:translate(-50%,-140%)}}
/* 칸 튀기: 계단식 (픽셀 게임 느낌 — 부드러운 확대 대신 위로 뛰었다 내려옴) */
#board .cell.chain{animation:pxHop .32s steps(4) both!important;z-index:3}
@keyframes pxHop{0%{transform:translateY(0);filter:brightness(3)}25%{transform:translateY(calc(var(--px) * -5));filter:brightness(1.6)}50%{transform:translateY(calc(var(--px) * -3))}75%{transform:translateY(calc(var(--px) * 1))}100%{transform:none;filter:none}}
#board .cell.chainFin{animation:pxFin .6s steps(8) both!important;z-index:5}
@keyframes pxFin{0%{transform:translateY(0);filter:brightness(4) saturate(0)}12%{transform:translateY(0);filter:brightness(4) saturate(0)}25%{transform:translateY(calc(var(--px) * -8)) scale(1.08);filter:brightness(1.8)}50%{transform:translateY(calc(var(--px) * -2))}62%{transform:translateY(calc(var(--px) * 2)) scale(.96)}75%{transform:translateY(calc(var(--px) * -1))}100%{transform:none;filter:none}}
/* 이어진 칸: 밝힌 돌 + 강조색 1px 테 (딱 떨어지는 그림자만) */
#board .cell.linked{opacity:1!important;box-shadow:0 0 0 calc(var(--px) * 1) var(--fxc),0 0 0 calc(var(--px) * 2) ${INK}!important;z-index:2}
#board .cell.linked>.pxi{filter:drop-shadow(calc(var(--px) * 1) 0 0 ${INK}) drop-shadow(0 calc(var(--px) * 1) 0 ${INK}) brightness(1.25)!important}`);

  // ---------------- 캔버스 (보드 위 · 아트 px 해상도) ----------------
  const DBG={slow:1};                              // 확인용: App.chainPx.slow=8 이면 8배 느리게
  let cv=null, ctx=null, P=2, raf=0, last=0;
  const parts=[], bolts=[], rings=[];
  const pxCSS=()=>parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--px'))||2;
  function ensure(){
    const w=$('boardWrap'); if(!w) return false;
    if(!cv || !cv.isConnected){ cv=document.createElement('canvas'); cv.id='chainPx'; ctx=cv.getContext('2d'); w.appendChild(cv); }
    P=pxCSS();
    const W=Math.ceil(w.clientWidth/P)+8, H=Math.ceil(w.clientHeight/P)+8;
    if(cv.width!==W || cv.height!==H){ cv.width=W; cv.height=H; cv.style.width=(W*P)+'px'; cv.style.height=(H*P)+'px'; }
    return true;
  }
  const A=v=>Math.round(v/P);                      // CSS px → 아트 px
  const fxc=()=>{ const v=(getComputedStyle(document.documentElement).getPropertyValue('--fxc')||'').trim().toLowerCase(); return !v || v==='#fff' || v==='#ffffff' || v==='white' ? GOLD : v; }; // 기본(흰색)이면 금빛
  const rnd=(a,b)=>a+Math.random()*(b-a);
  const dot=(x,y,c,s=1)=>{ ctx.fillStyle=c; ctx.fillRect(Math.round(x), Math.round(y), s, s); };

  // 지그재그 번개 (꺾이는 점들을 미리 정해 두고 프레임마다 조금씩 흔듦)
  function bolt(a, b, col, life){
    const ax=A(a.x), ay=A(a.y), bx=A(b.x), by=A(b.y), n=5, pts=[];
    for(let i=0;i<=n;i++){ const t=i/n, j=(i===0||i===n)?0:rnd(-3,3); pts.push({x:ax+(bx-ax)*t+(ay===by?0:j), y:ay+(by-ay)*t+(ay===by?j:0)}); }
    bolts.push({pts, col, t:0, life});
  }
  function line(x0,y0,x1,y1,c,s){ // 브레젠험 (s = 굵기)
    x0=Math.round(x0); y0=Math.round(y0); x1=Math.round(x1); y1=Math.round(y1);
    const dx=Math.abs(x1-x0), dy=-Math.abs(y1-y0), sx=x0<x1?1:-1, sy=y0<y1?1:-1; let e=dx+dy, o=Math.floor(s/2);
    ctx.fillStyle=c;
    for(let k=0;k<400;k++){ ctx.fillRect(x0-o, y0-o, s, s); if(x0===x1 && y0===y1) break; const e2=2*e; if(e2>=dy){ e+=dy; x0+=sx; } if(e2<=dx){ e+=dx; y0+=sy; } }
  }
  function burst(p, count, speed, col, grav=60){
    const x=A(p.x), y=A(p.y);
    for(let i=0;i<count;i++){
      const a=Math.random()*Math.PI*2, v=speed*rnd(.45,1.1);
      parts.push({x, y, vx:Math.cos(a)*v, vy:Math.sin(a)*v-speed*.35, g:grav, t:0, life:rnd(.35,.7), s:Math.random()<.35?3:2, c:Math.random()<.35?WHITE:col});
    }
  }
  function ring(p, r1, life, w, col){ rings.push({x:A(p.x), y:A(p.y), r1, life, w, col, t:0}); }
  function circle(cx, cy, r, w, c){ // 픽셀 원 (두께 w)
    ctx.fillStyle=c;
    const R2o=(r+w/2)*(r+w/2), R2i=Math.max(0,(r-w/2))*Math.max(0,(r-w/2)), R=Math.ceil(r+w);
    for(let y=-R;y<=R;y++) for(let x=-R;x<=R;x++){ const d=x*x+y*y; if(d<=R2o && d>=R2i) ctx.fillRect(cx+x, cy+y, 1, 1); }
  }
  function frame(now){
    raf=0; if(!ctx) return;
    const dt=Math.min(.05, (now-(last||now))/1000)/DBG.slow; last=now;
    ctx.clearRect(0,0,cv.width,cv.height);
    for(let i=rings.length-1;i>=0;i--){ const r=rings[i]; r.t+=dt; const k=r.t/r.life; if(k>=1){ rings.splice(i,1); continue; }
      const e=1-Math.pow(1-k,3), rad=Math.max(1, r.r1*e), w=Math.max(1, Math.round(r.w*(1-k)));
      circle(r.x, r.y, Math.round(rad), w+1, INK); circle(r.x, r.y, Math.round(rad), w, k<.25?WHITE:r.col); }
    for(let i=bolts.length-1;i>=0;i--){ const b=bolts[i]; b.t+=dt; if(b.t>=b.life){ bolts.splice(i,1); continue; }
      const blink=Math.floor(b.t/0.05)%2===0 || b.t<b.life*.5; if(!blink) continue;
      const jit=b.t<b.life*.6 ? b.pts.map((p,j)=>j===0||j===b.pts.length-1 ? p : {x:p.x+rnd(-1,1), y:p.y+rnd(-1,1)}) : b.pts;
      for(let j=1;j<jit.length;j++) line(jit[j-1].x, jit[j-1].y, jit[j].x, jit[j].y, INK, 7);
      for(let j=1;j<jit.length;j++) line(jit[j-1].x, jit[j-1].y, jit[j].x, jit[j].y, b.col, 5);
      for(let j=1;j<jit.length;j++) line(jit[j-1].x, jit[j-1].y, jit[j].x, jit[j].y, WHITE, 2); }
    for(let i=parts.length-1;i>=0;i--){ const q=parts[i]; q.t+=dt; if(q.t>=q.life){ parts.splice(i,1); continue; }
      q.vy+=q.g*dt; q.x+=q.vx*dt; q.y+=q.vy*dt;
      const s=q.t>q.life*.65 ? 1 : q.s; dot(q.x-1, q.y-1, INK, s+2); dot(q.x, q.y, q.c, s); }
    if(parts.length || bolts.length || rings.length) raf=requestAnimationFrame(frame); else last=0;
  }
  const kick=()=>{ if(!raf){ last=0; raf=requestAnimationFrame(frame); } };

  // ---------------- 시트 재생 (fx.json — 보드에서는 아트 1px = 기기 픽셀 절반 크기로 작게) ----------------
  let FX={};
  App.onBoot(()=>{ FX=window.PX_FX||{}; });
  function sheet(name, p, scale=.5){
    const d=FX[name], w=$('boardWrap'); if(!d || !w) return;
    const a=P*scale, ax=d.anchor||[d.w/2,d.h/2], el=document.createElement('div'); el.className='chPxFx';
    Object.assign(el.style, {width:d.w*a+'px', height:d.h*a+'px', backgroundImage:`url(art/px/fx/${d.file})`, backgroundSize:`${d.frames*100}% 100%`,
      transform:`translate(${Math.round(p.x-ax[0]*a)}px,${Math.round(p.y-ax[1]*a)}px)`});
    w.appendChild(el);
    const n=d.frames, step=1000/(d.fps||15)*DBG.slow; let i=0;
    const tick=()=>{ if(i>=n || !el.isConnected){ el.remove(); return; } el.style.backgroundPosition=`${n>1?i/(n-1)*100:0}% 0`; i++; setTimeout(tick, step); };
    tick();
  }
  function num(p, k, n){
    const w=$('boardWrap'); if(!w) return;
    const e=document.createElement('div'); e.className='chNum'+(k>=4?' hot':''); e.textContent=k;
    const fs=k>=6 ? 60 : k>=4 ? 48 : 36; // 기기 픽셀 12의 배수 (Galmuri가 또렷한 크기)
    e.style.cssText=`left:${p.x}px;top:${p.y-P*8}px;font-size:calc(var(--fx) * ${fs});--o:var(--px)`;
    w.appendChild(e); setTimeout(()=>e.remove(), 760);
  }

  // ---------------- 이벤트 ----------------
  const B=()=>App.board;
  let group=[];
  App.on('chain:plan', ({cells})=>{ group=cells||[]; });
  App.on('chain:step', ({d, n, r, c, from})=>{
    if(r==null || !ensure()) return;
    const p=B().center(r,c), col=fxc(), k=d+1;
    if(from) bolt(B().center(from.r,from.c), p, col, .22);
    burst(p, 6+Math.min(10, d*2), 60+d*8, col);
    ring(p, 12+d*2, .3, 2, col);
    sheet('hit_holy', p, .5);
    num(p, k, n);
    kick();
  });
  App.on('chain', ({n})=>{
    if(!ensure() || n<2) return;
    const pts=group.map(g=>B().center(g.r,g.c)), cx=pts.reduce((a,p)=>a+p.x,0)/pts.length, cy=pts.reduce((a,p)=>a+p.y,0)/pts.length, col=fxc(), power=Math.min(6,n);
    // 흰 번쩍 한 박자 (pxFin 첫 12%가 흰색) 뒤에 터짐
    setTimeout(()=>{
      ring({x:cx,y:cy}, 30+power*9, .5, 4, col);
      setTimeout(()=>ring({x:cx,y:cy}, 44+power*12, .55, 3, WHITE), 70);
      burst({x:cx,y:cy}, 18+power*6, 110+power*14, col, 90);
      pts.forEach((p,i)=>{ burst(p, 4+power, 70+power*8, col); setTimeout(()=>sheet('crit', p, .5), i*25); });
      if(n>=4) pts.forEach(p=>sheet('buff', {x:p.x, y:p.y+P*20}, .5));
      kick();
    }, 70);
  });
  const clear=()=>{ parts.length=0; bolts.length=0; rings.length=0; document.querySelectorAll('.chPxFx,.chNum').forEach(e=>e.remove()); if(ctx) ctx.clearRect(0,0,cv.width,cv.height); };
  App.on('roll:start', ({i})=>{ if(App.isBoardRoll && App.isBoardRoll(i)) clear(); });
  App.on('board:changed', clear);
  App.chainPx=DBG;
})();
