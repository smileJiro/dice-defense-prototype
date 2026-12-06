'use strict';
/* vfx-px.js — 픽셀 이펙트 시트 재생 (피격 · 치명타 · 회복 · 쓰러짐 · 소환 · 상태)
 *  · 그림: art/px/fx/*.png (가로 프레임 띠) + art/px/fx/fx.js (window.PX_FX — fx.json과 같은 내용) {이름: {file, w, h, frames, fps, anchor:[x,y]}}
 *    만들기: pixel-art/pxfx/fxpack.py — pixelfx 효과 시트를 묶음 (docs/art/pixel-style.md)
 *  · 크기는 아트 px 그대로 × 정수배(App.pixelStage.ap) — 캐릭터와 같은 픽셀 밀도
 *  · 화살표 이펙트(vfx-arrow.js)와 함께 씀: 화살표 = 누가 누구에게 · 픽셀 이펙트 = 맞는 순간의 손맛
 *  받음: combat:hit · combat:heal · combat:death · combat:spawn · combat:status
 *  필요: App.combatView (칸 좌표 → 화면 좌표), App.pixelStage (없으면 칸 크기로 어림) */
(()=>{
  let FX={};
  const ELEM={hit:'phys', phys:'phys', fire:'fire', frost:'ice', ice:'ice', holy:'holy', dark:'dark', time:'time', life:'life'};
  App.injectCSS(`.pxfx{position:absolute;left:0;top:0;pointer-events:none;background-repeat:no-repeat;image-rendering:pixelated;z-index:120}`);
  App.onBoot(()=>{ FX=window.PX_FX||{}; for(const k in FX){ const im=new Image(); im.src='art/px/fx/'+FX[k].file; }  /* 목록은 art/px/fx/fx.js (파일로 열면 fetch가 막혀서) */ });
  const ap=()=>App.pixelStage ? App.pixelStage.ap() : (App.combatView ? App.combatView.cellPx()/44 : 2);
  const spd=()=>App.combat ? App.combat.speed() : 1;
  // 이펙트 하나 재생: 칸 좌표(x, y — 칸 단위, 가운데 = .5)의 발바닥 기준, dy = 위로 올릴 아트 px, w = 차지하는 칸 수
  function play(name, x, y, opt={}){
    const d=FX[name], V=App.combatView, layer=V && V.layer(); if(!d || !layer) return;
    const a=ap(), c0=V.px(x, y), c={x:c0.x, y:c0.y+((opt.w||1)*22-8)*a}, w=d.w*a, h=d.h*a, ax=(d.anchor||[d.w/2, d.h/2]);
    const el=document.createElement('div'); el.className='pxfx';
    const snap=App.pixelStage ? App.pixelStage.snap : (v=>v);
    Object.assign(el.style, {width:w+'px', height:h+'px', backgroundImage:`url(art/px/fx/${d.file})`, backgroundSize:`${d.frames*100}% 100%`,
      transform:`translate(${snap(c.x-ax[0]*a+(opt.dx||0)*a)}px,${snap(c.y-ax[1]*a-(opt.dy||0)*a)}px)${opt.flip?' scaleX(-1)':''}`});
    layer.appendChild(el);
    const n=d.frames, step=1000/(d.fps||12)/spd(); let i=0;
    const tick=()=>{ if(i>=n || !el.isConnected){ el.remove(); return; } el.style.backgroundPosition=`${n>1 ? i/(n-1)*100 : 0}% 0`; i++; setTimeout(tick, step); };
    tick();
  }
  const big=f=>(f.w||1)>1;
  const body=f=>({x:f.x, y:f.y, dy:big(f) ? 46 : 22, w:f.w||1}); // 몸통 가운데 (발바닥에서 위로, 아트 px) — 캐릭터 키 약 50px · 보스 약 95~110px
  App.on('combat:hit', ({src, dst, crit, atk, dot})=>{
    if(!dst || dot) return; const b=body(dst), el=ELEM[(atk && atk.impact)||'hit'] || 'phys';
    if(atk && atk.kind==='melee') play(atk.fx==='slash_heavy' ? 'slash_heavy' : 'slash', b.x, b.y, {dy:b.dy, w:b.w, flip:src && src.x>dst.x});
    play('hit_'+el, b.x, b.y, {dy:b.dy, w:b.w, flip:src && src.x>dst.x});
    if(crit) play('crit', b.x, b.y, {dy:b.dy+6, w:b.w});
  });
  App.on('combat:heal', ({dst, amt})=>{ if(dst && amt>0) play('heal', dst.x, dst.y, {w:dst.w}); });
  App.on('combat:death', ({f})=>{ if(f) play('death', f.x, f.y, {w:f.w}); });
  App.on('combat:spawn', ({f})=>{ if(f) play('spawn', f.x, f.y, {w:f.w}); });
  const ST={stun:'stun', burn:'burn', slow:'freeze', guard:'shield'};
  App.on('combat:status', ({dst, key, on, refresh})=>{ if(on && !refresh && dst && ST[key]) play(ST[key], dst.x, dst.y, {dy:key==='stun' ? (big(dst) ? 72 : 26) : key==='slow' ? body(dst).dy : 0, w:dst.w}); });
  App.on('combat:buff', ({dst})=>{ if(dst) play('buff', dst.x, dst.y, {w:dst.w}); });
  App.vfxPx={ play, meta:n=>FX[n], ap };
})();
