'use strict';
/* skill-fx.js — 스킬을 화려하게 + 광역 범위를 칸으로 보여 줌 (exp/pixel-full)
 *  · 범위 표시 = 바닥 픽셀 장판: 닿는 칸 전체를 한 덩어리로 — 바닥에 스킬 색 디더(체크무늬 1아트px) + 바깥 둘레에만 잉크 · 스킬 색 1px 선
 *      (발광 · 블러 · 칸마다 테두리 없음 — 게임 화풍에 맞춤). 시전 순간 깔리고(예고) 맞는 순간 디더가 꽉 차며 번쩍한 뒤 계단식으로 사라짐
 *      적을 치는 범위만 깜: 광역(foesArea) = 고른 중심 ± R칸 · 주변 적(foesNear) = 시전자 ± R칸 · 길(foesPath) = 맞은 적의 칸
 *      아군 버프 · 회복 범위(alliesNear 등)는 장판 없이 링 · 파편 · + 빛만 (ALLY_AREA로 켤 수 있음)
 *  · 시전: 시전자가 번쩍 + 발밑에서 픽셀 링이 퍼짐 + 스킬 이름표가 튀어나옴
 *  · 적중: 대상마다 픽셀 불꽃 파편, 큰 스킬은 화면 번쩍 + 흔들림
 *  그림은 모두 아트 px 격자 (App.pixelStage.ap) — 링은 캔버스로 픽셀 원을 그려 띠로 만듦
 *  받음: combat:skillfx     필요: App.combatView · App.pixelStage (없으면 칸 크기로 대신)
 *  이 파일을 빼면 스킬은 vfx-fx.js의 시트만 나옴 */
(()=>{
  const V=()=>App.combatView, ap=()=>App.pixelStage ? App.pixelStage.ap() : (V() ? V().cellPx()/44 : 2);
  const spd=()=>App.combat ? App.combat.speed() : 1, ms=t=>t/spd();
  const snap=v=>App.pixelStage ? App.pixelStage.snap(v) : v;
  App.injectCSS(`
.skTile{position:absolute;left:0;top:0;pointer-events:none;z-index:5;image-rendering:pixelated;background-repeat:no-repeat;background-size:100% 100%}
.skRing,.skSpark,.skFlash{position:absolute;left:0;top:0;pointer-events:none;image-rendering:pixelated}
.skRing{z-index:6;background-repeat:no-repeat}
.skSpark{z-index:121}
.skFlash{z-index:118;inset:-40%;width:auto;height:auto;mix-blend-mode:screen}
.cf.skCast .body{animation:skCast .5s steps(5)}
@keyframes skCast{0%{filter:brightness(3) saturate(0)}40%{filter:brightness(1.8) drop-shadow(0 0 0 var(--skc,#fff))}100%{filter:none}}
.cf.sp .abil{border-color:var(--skc,#6fd0ff)!important;color:#fff;animation:skName .9s steps(9) both}
@keyframes skName{0%{transform:translateX(-50%) scale(.3)}22%{transform:translateX(-50%) scale(1.3)}35%,85%{transform:translateX(-50%) scale(1)}100%{transform:translateX(-50%) translateY(-8px);opacity:0}}`);

  // 스킬 색 · 세기 (0 = 흔들림 없음 · 3 = 메테오급)
  const LOOK={
    holyheal:['#6fefa0',0,'plus'], rally:['#ffd06a',1,'up'], guardup:['#6fd0ff',1,'up'], summon:['#b98cff',1,'burst'],
    blast:['#ff8a3a',2,'burst'], meteor:['#ff5a2a',3,'burst'], frost:['#8fe3ff',2,'burst'], chain:['#ffe866',1,'burst'],
    smite:['#fff1a0',2,'burst'], timewarp:['#7fe8d8',2,'burst'], volley:['#b8f070',1,'burst'],
    slash:['#ff6b5e',1,'burst'], slash3:['#ff6b5e',1,'burst'], slash_heavy:['#ff6b5e',2,'burst'], whirlwind:['#ff9a6a',2,'burst'], quake:['#ff8a2a',2,'burst'], slam:['#ff5a2a',3,'burst'],
  };
  const look=e=>{ const L=LOOK[e.fx]; if(!L) return null; const dark=e.fx==='blast' && e.src && e.src.atkDef && e.src.atkDef.impact==='dark';
    return {c:dark ? '#b98cff' : L[0], pow:L[1], part:L[2]}; };

  // ---- 칸 ----
  const COLS=()=>11, ROWS=()=>5, ALLY_AREA=false; // ALLY_AREA: 아군 버프·회복 범위도 장판을 깔지
  const INK='#1a1424';
  const cellOf=f=>{ const w=f.w||1; return {c:Math.round(f.x-w/2), r:Math.round(f.y-w/2), w}; };
  function cellsOf(e){
    const out=new Map(), add=(c,r)=>{ if(c>=0 && r>=0 && c<COLS() && r<ROWS()) out.set(c+','+r, {c, r}); };
    const box=(c0,r0,c1,r1)=>{ for(let r=r0;r<=r1;r++) for(let c=c0;c<=c1;c++) add(c,r); };
    const R=e.radius??1;
    if(e.area) box(e.area.c-e.area.R, e.area.r-e.area.R, e.area.c+e.area.R, e.area.r+e.area.R);
    else if(/Near/.test(e.target||'') && e.src){ const s=cellOf(e.src); box(s.c-R, s.r-R, s.c+s.w-1+R, s.r+s.w-1+R); }
    else for(const t of (e.targets||[])){ if(!t) continue; const s=cellOf(t); box(s.c, s.r, s.c+s.w-1, s.r+s.w-1); }
    return [...out.values()];
  }
  // 범위 장판: 칸 묶음을 캔버스 하나에 아트 px로 그림 → 전장 배율(ap)로 키움 (image-rendering: pixelated)
  //  dense=false: 체크무늬 디더(예고) · true: 꽉 찬 3/4 디더(적중 번쩍) · 둘레: 바깥 1px 잉크 + 안쪽 1px 스킬 색 (이웃 칸과 맞닿은 변은 안 그음)
  function decal(list, cellArt, gapArt, col, dense){
    const set=new Set(list.map(p=>p.c+','+p.r)), c0=Math.min(...list.map(p=>p.c)), r0=Math.min(...list.map(p=>p.r));
    const c1=Math.max(...list.map(p=>p.c)), r1=Math.max(...list.map(p=>p.r)), P=cellArt+gapArt;
    const W=(c1-c0+1)*P, H=(r1-r0+1)*P, cv=document.createElement('canvas'); cv.width=W; cv.height=H; const g=cv.getContext('2d');
    const inside=(x,y)=>{ const c=c0+Math.floor(x/P), r=r0+Math.floor(y/P); return x>=0 && y>=0 && x<W && y<H && set.has(c+','+r); };
    g.fillStyle=col;
    for(let y=0;y<H;y++) for(let x=0;x<W;x++){ if(!inside(x,y)) continue;
      const edge=!inside(x-1,y) || !inside(x+1,y) || !inside(x,y-1) || !inside(x,y+1);
      const edge2=!inside(x-2,y) || !inside(x+2,y) || !inside(x,y-2) || !inside(x,y+2);
      if(edge){ g.fillStyle=INK; g.fillRect(x,y,1,1); g.fillStyle=col; continue; }
      if(edge2 || (dense ? (x+y)%4!==0 : (x+y)%2===0)) g.fillRect(x,y,1,1);
    }
    return {url:cv.toDataURL(), c0, r0, W, H};
  }
  function tiles(e, L, impact){
    const v=V(), layer=v && v.layer(); if(!layer) return;
    const a=ap(), cs0=v.cellPx(), hold0=Math.max(0, impact);
    if(!ALLY_AREA && /^ally|^allies/.test(e.target||'')){ // 아군 범위: 장판 없이, 회복이면 받은 아군 칸에서만 + 빛
      if(L.part==='plus') for(const t of (e.targets||[])) if(t){ const s=cellOf(t); setTimeout(()=>plusRise(layer, v.px(s.c, s.r), cs0, a, L.c), hold0+ms(60)); }
      return; }
    const list=cellsOf(e); if(!list.length) return;
    area(list, L.c, impact);
    if(L.part==='plus'){ const cs=v.cellPx(); list.forEach(({c,r})=>setTimeout(()=>plusRise(layer, v.px(c,r), cs, a, L.c), Math.max(0, impact)+ms(60))); }
  }
  // 칸 묶음(list [{c,r}])에 장판을 깔고 hold ms 뒤 번쩍 → 사라짐. 돌려준 cancel()로 도중에 걷어 냄 (보스 모으기가 끊겼을 때)
  function area(list, col, impact){
    const v=V(), layer=v && v.layer(); if(!layer || !list.length) return {cancel(){}};
    const a=ap(), o=v.px(0,0), pitch=v.px(1,0).x-o.x, cs=v.cellPx(), cellArt=Math.max(4, Math.round(cs/a)), gapArt=Math.max(0, Math.round(pitch/a)-cellArt);
    const lo=decal(list, cellArt, gapArt, col, false), hi=decal(list, cellArt, gapArt, col, true);
    const p=v.px(lo.c0, lo.r0), el=document.createElement('div'); el.className='skTile';
    Object.assign(el.style, {width:lo.W*a+'px', height:lo.H*a+'px', transform:`translate(${snap(p.x)}px,${snap(p.y)}px)`, backgroundImage:`url(${lo.url})`});
    layer.appendChild(el);
    const hold=Math.max(0, impact), show=ms(180), flashT=ms(160), out=ms(360);
    el.animate([{opacity:0},{opacity:.85}], {duration:show, easing:'steps(3)', fill:'forwards'});           // 깔림 (계단식)
    setTimeout(()=>{ if(!el.isConnected) return; el.style.backgroundImage=`url(${hi.url})`;               // 적중: 디더가 꽉 참
      setTimeout(()=>{ if(!el.isConnected) return; el.style.backgroundImage=`url(${lo.url})`;
        el.animate([{opacity:.85},{opacity:0}], {duration:out, easing:'steps(3)', fill:'forwards'}).onfinish=()=>el.remove(); }, flashT);
    }, Math.max(show, hold));
    return {el, cancel(){ if(!el.isConnected) return; el.getAnimations().forEach(x=>x.cancel()); el.animate([{opacity:.85},{opacity:0}], {duration:ms(200), easing:'steps(2)', fill:'forwards'}).onfinish=()=>el.remove(); }};
  }
  // 회복: 칸 위로 + 모양 빛이 떠오름
  function plusRise(layer, p, cs, a, col){
    for(let n=0;n<2;n++){
      const s=document.createElement('div'); s.className='skSpark';
      const x=p.x+cs*(0.2+Math.random()*0.6), y=p.y+cs*(0.45+Math.random()*0.4);
      Object.assign(s.style, {width:a+'px', height:a+'px', background:col, boxShadow:`${a}px 0 ${col},${-a}px 0 ${col},0 ${a}px ${col},0 ${-a}px ${col}`});
      layer.appendChild(s);
      s.animate([{transform:`translate(${snap(x)}px,${snap(y)}px)`, opacity:1},{transform:`translate(${snap(x)}px,${snap(y-cs*0.7)}px)`, opacity:0}],
        {duration:ms(700+Math.random()*300), delay:ms(n*140), easing:'steps(7)', fill:'both'}).onfinish=()=>s.remove();
    }
  }

  // ---- 픽셀 링 (캔버스로 그린 띠) ----
  const ringCache=new Map();
  function ringStrip(R, col){
    const key=R+col; if(ringCache.has(key)) return ringCache.get(key);
    const N=7, S=R*2+5, cv=document.createElement('canvas'); cv.width=S*N; cv.height=S; const g=cv.getContext('2d');
    for(let f=0;f<N;f++){
      const r=Math.max(2, Math.round(R*(0.25+0.75*f/(N-1)))), th=f<N-2 ? 2 : 1, cx=f*S+S/2, cy=S/2;
      g.globalAlpha=f===N-1 ? 0.5 : 1;
      for(let y=-r-1;y<=r+1;y++) for(let x=-r-1;x<=r+1;x++){
        const d=Math.hypot(x,y*1.6);       // 바닥에 누운 타원 (위에서 비스듬히)
        if(d<=r && d>r-th){ g.fillStyle=d>r-1 ? col : '#ffffff'; g.fillRect(Math.floor(cx+x), Math.floor(cy+y), 1, 1); }
      }
    }
    const v={url:cv.toDataURL(), S, N}; ringCache.set(key, v); return v;
  }
  function ring(f, col, R){
    const v=V(), layer=v && v.layer(); if(!layer || !f) return;
    const a=ap(), w=f.w||1, c=v.px(f.x, f.y), feet={x:c.x, y:c.y+(w*22-8)*a}, st=ringStrip(Math.round(R*w), col), W=st.S*a;
    const el=document.createElement('div'); el.className='skRing';
    Object.assign(el.style, {width:W+'px', height:W+'px', backgroundImage:`url(${st.url})`, backgroundSize:`${st.N*100}% 100%`, transform:`translate(${snap(feet.x-W/2)}px,${snap(feet.y-W/2)}px)`});
    layer.appendChild(el);
    el.animate([{backgroundPosition:'0% 0'},{backgroundPosition:'100% 0'}], {duration:ms(420), easing:`steps(${st.N-1}, jump-none)`, fill:'forwards'}).onfinish=()=>el.remove();
  }

  // ---- 파편 · 번쩍 ----
  function sparks(f, col, n){
    const v=V(), layer=v && v.layer(); if(!layer || !f) return;
    const a=ap(), w=f.w||1, c=v.px(f.x, f.y), o={x:c.x, y:c.y+(w*22-8)*a-(w>1?46:22)*a};
    for(let i=0;i<n;i++){
      const s=document.createElement('div'), sz=(Math.random()<0.3 ? 2 : 1)*a; s.className='skSpark';
      Object.assign(s.style, {width:sz+'px', height:sz+'px', background:Math.random()<0.35 ? '#fff' : col});
      layer.appendChild(s);
      const ang=Math.random()*Math.PI*2, sp=(14+Math.random()*22)*a*w, vx=Math.cos(ang)*sp, vy=Math.sin(ang)*sp-12*a;
      const kf=[0,.33,.66,1].map(t=>({transform:`translate(${snap(o.x+vx*t)}px,${snap(o.y+vy*t+30*a*t*t)}px)`, opacity:t<1 ? 1 : 0}));
      s.animate(kf, {duration:ms(380+Math.random()*260), easing:'steps(6)', fill:'both'}).onfinish=()=>s.remove();
    }
  }
  function flash(col, strength){
    const layer=V() && V().layer(); if(!layer) return;
    const el=document.createElement('div'); el.className='skFlash'; el.style.background=col; layer.appendChild(el);
    el.animate([{opacity:strength},{opacity:strength*0.4},{opacity:0}], {duration:ms(220), easing:'steps(3)', fill:'forwards'}).onfinish=()=>el.remove();
  }
  function castGlow(f, col){
    const layer=V() && V().layer(), el=layer && f && layer.querySelector(`.cf[data-fid="${f.id}"]`); if(!el) return;
    el.style.setProperty('--skc', col); el.classList.remove('skCast'); void el.offsetWidth; el.classList.add('skCast');
    setTimeout(()=>el.classList.remove('skCast'), ms(520));
  }

  App.on('combat:skillfx', e=>{
    const L=look(e); if(!L || !e.src) return;
    const impact=e.fx==='meteor' ? ms((e.delay||0.7)*1000) : ms((e.delay||0)*1000);
    try{
      castGlow(e.src, L.c); ring(e.src, L.c, L.pow>=2 ? 20 : 15);
      tiles(e, L, impact);
      setTimeout(()=>{
        (e.targets||[]).slice(0, 8).forEach(t=>t && t.alive!==false && sparks(t, L.c, 6+L.pow*4));
        if(e.area || /Near/.test(e.target||'')) ring(e.center ? {x:e.center.x, y:e.center.y, w:1} : e.src, L.c, 14+(e.area ? e.area.R : (e.radius??1))*18);
        if(L.pow>=2){ flash(L.c, L.pow>=3 ? 0.4 : 0.22); if(App.shake) App.shake(App.$('battle'), L.pow>=3 ? 8 : 4, L.pow>=3 ? 0.3 : 0.18); }
      }, impact);
    }catch(err){ console.warn('[skill-fx]', e.fx, err); }
  });
  App.skillFx={ cellsOf, area, ring, sparks, flash, look:fx=>look({fx}) };
})();
