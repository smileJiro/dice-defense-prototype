'use strict';
/* vfx-pixel.js — 전투 이펙트를 픽셀아트 시트로 재생 (vfx-temp.js 대신 — 둘 중 하나만 index.html에 넣음)
 *  그림: art/sprites/fx/<이름>.png — 가로 프레임 띠. 만들기: pixel-art/sprites/fx.py (프레임 크기·수는 아래 FX 표와 같게)
 *  픽셀 밀도는 캐릭터와 같음: 그림 1px = 칸 × 0.94 / 32 (캐릭터 32px = 칸의 0.94배). 범위 스킬(48px = 지름 약 1.4칸)은 범위만큼 늘림
 *  이펙트 이름은 데이터 값과 같은 규칙 — 휘두르기(fx): slash · slash_heavy · smite / 투사체(proj): arrow · bolt · fire · frost · holy · time · dark
 *   명중(impact): hit · fire · frost · holy · time · dark · heal / 어빌리티 연출(combat:skillfx): meteor · slash3 · rally · holyheal · chain · summon · timewarp · guardup · blast · frost · volley · whirlwind
 *   돌진(combat:dash): 지나간 길에 잔상 + 도착점 베기
 *  피해 숫자는 글자 그대로 (작고 많아서 픽셀 그림으로 바꾸지 않음)
 *  받음: combat:attack · combat:shot · combat:hit · combat:heal · combat:death · combat:skillfx · combat:revive · combat:dash · combat:start
 *  필요: App.combatView(px, cellPx) / 이 파일을 빼면 이펙트만 사라지고 전투는 그대로 */
(()=>{
  const $=App.$;
  // 이름: [프레임 가로, 세로, 프레임 수, 프레임 ms]
  const FX={
    slash:[24,24,5,45], slash_heavy:[32,32,6,50], slash_holy:[24,24,5,45], pillar_holy:[16,40,6,70], pillar_heal:[16,40,6,70],
    hit:[16,16,5,45], hit_fire:[16,16,5,55], hit_frost:[16,16,5,55], hit_holy:[16,16,5,55], hit_dark:[16,16,5,55], hit_time:[16,16,5,55], hit_heal:[16,16,5,80], puff:[16,16,5,80],
    p_arrow:[12,12,2,60], p_bolt:[12,12,2,60], p_fire:[12,12,2,60], p_frost:[12,12,2,60], p_holy:[12,12,2,60], p_dark:[12,12,2,60], p_time:[12,12,2,60], p_meteor:[16,16,2,60],
    explosion:[48,48,7,60], frostburst:[48,48,6,70], ring_gold:[48,48,6,60], ring_time:[48,48,6,70], ring_dark:[48,48,6,60], bubble:[24,24,6,70], chain:[24,24,6,60], portal:[32,32,7,70], tornado:[24,32,4,70],
  };
  const MAXN=160; // 이펙트 레이어에 동시에 있는 요소 상한
  const HIT={ hit:'hit', fire:'hit_fire', frost:'hit_frost', holy:'hit_holy', dark:'hit_dark', time:'hit_time', heal:'hit_heal' };
  App.injectCSS(`
#vfxLayer{position:absolute;inset:0;pointer-events:none;z-index:600;overflow:visible}
.pfx{position:absolute;left:0;top:0;pointer-events:none;background-repeat:no-repeat;image-rendering:pixelated;will-change:transform}
.vfx{position:absolute;left:0;top:0;pointer-events:none;will-change:transform,opacity}
.vfx.num{text-align:center;font:900 22px/34px "Segoe UI",sans-serif;color:#fff;text-shadow:0 0 3px #000,0 2px 0 #000;white-space:nowrap}
.vfx.num.crit{font-size:31px;color:#ffd84a}
.vfx.num.heal{color:#7dffb0}
.vfx.num.dot{font-size:17px;color:#ffae6a}`);

  let layer=null;
  const V=()=>App.combatView;
  const spd=()=>App.combat ? App.combat.speed() : 1;
  const ms=t=>t/spd();
  const pxu=()=>V().cellPx()*0.94/32;   // 그림 1px의 화면 크기
  function ensure(){
    const g=App.battle && App.battle.grid(); if(!g) return null;
    if(!layer || !layer.isConnected){ layer=document.createElement('div'); layer.id='vfxLayer'; g.appendChild(layer); }
    return layer;
  }
  // 이펙트 한 번 재생: (x,y) 칸 좌표가 그림 가운데(anchor 'bottom'이면 아랫변 가운데). scale = 배율, rot = 회전(도), loop = 반복 횟수
  function play(name, x, y, opt={}){
    const D=FX[name], L=ensure(); if(!D || !L) return null;
    if(L.childElementCount>MAXN && !opt.must) return null; // 한꺼번에 너무 많으면 작은 이펙트는 건너뜀 (오브젝트 수 제한)
    const [fw, fh, n, fms]=D, p=pxu()*(opt.scale||1), w=fw*p, h=fh*p;
    const el=document.createElement('div'); el.className='pfx';
    Object.assign(el.style, {width:w+'px', height:h+'px', backgroundImage:`url(art/sprites/fx/${name}.png)`, backgroundSize:`${n*100}% 100%`});
    const c=V().px(x,y), oy=opt.anchor==='bottom' ? h : h/2;
    el.style.transform=`translate(${c.x-w/2}px,${c.y-oy}px)`+(opt.rot!=null?` rotate(${opt.rot}deg)`:'')+(opt.flip?' scaleX(-1)':'');
    if(opt.rot!=null) el.style.transformOrigin=`50% ${oy}px`;
    L.appendChild(el);
    let k=0; const total=n*(opt.loop||1), step=()=>{ if(!el.isConnected) return; if(k>=total){ el.remove(); return; } el.style.backgroundPosition=`${n>1 ? (k%n)/(n-1)*100 : 0}% 0`; k++; setTimeout(step, ms(fms*(opt.slow||1))); };
    step(); return el;
  }
  // 투사체: 날아가는 동안 2프레임 깜빡임, 방향대로 회전
  function fly(name, from, to, dur, opt={}){
    const D=FX[name], L=ensure(); if(!D || !L) return;
    const [fw, fh, n]=D, p=pxu()*(opt.scale||1), w=fw*p, h=fh*p, a=V().px(from.x,from.y), b=V().px(to.x,to.y);
    const r=Math.atan2(b.y-a.y, b.x-a.x)*180/Math.PI;
    const el=document.createElement('div'); el.className='pfx';
    Object.assign(el.style, {width:w+'px', height:h+'px', backgroundImage:`url(art/sprites/fx/${name}.png)`, backgroundSize:`${n*100}% 100%`});
    L.appendChild(el);
    const T=q=>`translate(${q.x-w/2}px,${q.y-h/2}px) rotate(${r}deg)`;
    let k=0; const tick=setInterval(()=>{ if(!el.isConnected) return clearInterval(tick); el.style.backgroundPosition=`${(k++%n)/(n-1||1)*100}% 0`; }, 60);
    if(!el.animate){ setTimeout(()=>{ el.remove(); clearInterval(tick); }, ms(dur*1000)); return; }
    const an=el.animate([{transform:T(a)},{transform:T(b)}], {duration:Math.max(30, ms(dur*1000)), easing:opt.ease||'linear'});
    an.onfinish=()=>{ el.remove(); clearInterval(tick); opt.done && opt.done(); };
  }
  const area=R=>(2*(R??1)+1)/1.41;     // 48px 그림(지름 약 1.41칸)을 반지름 R칸 범위에 맞추는 배율
  const angle=(a,b)=>Math.atan2(b.y-a.y, b.x-a.x)*180/Math.PI;

  // ---- 피해 숫자 (글자) ----
  function num(x, y, text, cls){
    const L=ensure(); if(!L) return; const jx=(Math.random()-.5)*0.4, c=V().px(x+jx, y-0.45);
    const el=document.createElement('div'); el.className='vfx num '+(cls||''); el.textContent=text; el.style.width='110px'; el.style.height='34px';
    L.appendChild(el); const base=`translate(${c.x-55}px,${c.y-17}px)`;
    if(!el.animate){ setTimeout(()=>el.remove(), 700); return; }
    el.animate([{transform:base+' scale(.6)',opacity:0},{transform:base+' translateY(-12px) scale(1.1)',opacity:1,offset:.2},{transform:base+' translateY(-32px)',opacity:0}], {duration:ms(cls==='crit'?900:700), easing:'ease-out', fill:'forwards'}).onfinish=()=>el.remove();
  }

  // ---- 기본 공격 ----
  const SWING={
    slash:(src,dst)=>play('slash', dst.x, dst.y, {rot:angle(src,dst)}),
    slash_heavy:(src,dst)=>play('slash_heavy', dst.x, dst.y, {rot:angle(src,dst), scale:1.1}),
    smite:(src,dst)=>{ play('pillar_holy', dst.x, dst.y+0.3, {anchor:'bottom', scale:0.8}); play('slash_holy', dst.x, dst.y, {rot:angle(src,dst)}); },
  };
  App.on('combat:attack', ({src, dst, atk})=>{ if(!dst || atk.kind!=='melee') return; (SWING[atk.fx]||SWING.slash)(src, dst); });
  App.on('combat:shot', ({from, to, dur, atk})=>{ const k='p_'+(atk.proj||'holy'); fly(FX[k] ? k : 'p_holy', from, to, dur, {scale:atk.proj==='fire'||atk.proj==='dark'?1.2:1}); });
  App.on('combat:hit', ({src, dst, dmg, crit, atk, splash, dot})=>{
    if(dot){ num(dst.x, dst.y, dmg, 'dot'); return; }
    const h=HIT[atk.impact]||'hit';
    if(!splash){
      play(h, dst.x, dst.y, {scale:crit?1.5:1});
      if(atk.splash){ const R=atk.splash; play(atk.impact==='fire' ? 'explosion' : atk.impact==='frost' ? 'frostburst' : atk.impact==='dark' ? 'ring_dark' : 'ring_gold', dst.x, dst.y, {scale:area(R*0.8)}); }
      if(crit) App.shake($('battle'), 4, 0.2);
      if(src && src.ref && src.ref.epic) App.shake($('battle'), 7, 0.3);
    } else play(h, dst.x, dst.y, {scale:0.75});
    num(dst.x, dst.y, crit?dmg+'!':dmg, crit?'crit':'');
  });
  App.on('combat:heal', ({dst, amt})=>{ play('hit_heal', dst.x, dst.y-0.1); num(dst.x, dst.y, '+'+amt, 'heal'); });
  App.on('combat:death', ({f})=>play('puff', f.x, f.y, {scale:1.4*f.w}));

  // ---- 어빌리티 연출 ----
  const realMs=sec=>sec*1000/Math.max(0.1, spd());
  const SFX={
    meteor:({center, radius, delay})=>{ if(!center) return; const R=radius??1;
      fly('p_meteor', {x:center.x+1.6, y:center.y-3.2}, center, (delay||0.7), {scale:2, ease:'ease-in', done:()=>{ play('explosion', center.x, center.y, {scale:area(R)}); App.shake($('battle'), 8, 0.35); }}); },
    slash3:({src, center})=>{ if(!center) return; const r=src && src.side==='enemy' ? 180 : 0;
      [-1,0,1].forEach((dy,i)=>setTimeout(()=>play('slash', center.x, center.y+dy*0.9, {rot:r}), ms(i*60))); },
    rally:({src, radius})=>{ play('ring_gold', src.x, src.y, {scale:area(radius??1)}); setTimeout(()=>play('ring_gold', src.x, src.y, {scale:area((radius??1)*0.6)}), ms(140)); },
    holyheal:({targets})=>{ for(const t of targets) play('pillar_heal', t.x, t.y+0.3, {anchor:'bottom'}); },
    chain:({targets})=>{ for(const t of targets){ play('chain', t.x, t.y); play('hit_holy', t.x, t.y, {scale:1.3}); } },
    summon:({src})=>play('portal', src.x+(src.side==='ally'?0.8:-0.8), src.y, {scale:1.2}),
    timewarp:({src, targets})=>{ play('ring_time', src.x, src.y, {scale:area(2)}); for(const t of targets) play('hit_time', t.x, t.y, {scale:1.4}); },
    guardup:({src, targets})=>{ play('bubble', src.x, src.y); for(const t of targets) if(t!==src) play('bubble', t.x, t.y, {scale:0.8}); },
    blast:({center, radius})=>{ if(center) play('explosion', center.x, center.y, {scale:area(radius??1)}); },
    frost:({center, radius})=>{ if(center) play('frostburst', center.x, center.y, {scale:area(radius??1)}); },
    // 회오리바람: 시전자 → 가장 먼 적(center)으로 소용돌이가 날아가고(0.35초 — 돌진 지연과 같게), 길 위의 적 발밑에서 먼지가 솟음
    whirlwind:({src, center, targets})=>{ if(!center) return;
      const L=ensure(); if(!L) return;
      const el=play('tornado', src.x, src.y, {scale:1.3, loop:3, must:true}); if(!el) return;
      const p=pxu()*1.3, w=24*p, h=32*p, a=V().px(src.x, src.y), b=V().px(center.x, center.y);
      if(el.animate) el.animate([{transform:`translate(${a.x-w/2}px,${a.y-h/2}px)`},{transform:`translate(${b.x-w/2}px,${b.y-h/2}px)`, offset:.6},{transform:`translate(${b.x-w/2}px,${b.y-h/2}px)`}], {duration:ms(600), easing:'ease-out', fill:'forwards'});
      for(const t of targets){ const d=Math.hypot(t.x-src.x, t.y-src.y)/Math.max(0.1, Math.hypot(center.x-src.x, center.y-src.y)); setTimeout(()=>play('puff', t.x, t.y+0.3, {scale:1.2}), ms(360*Math.min(1,d))); } },
    volley:({src, targets})=>{ for(const [i,t] of targets.entries()) setTimeout(()=>fly('p_arrow', {x:src.x,y:src.y}, {x:t.x,y:t.y}, 0.18, {done:()=>play('hit', t.x, t.y)}), ms(i*60)); },
  };
  App.on('combat:skillfx', e=>{ const fn=SFX[e.fx]; if(fn) fn(e); });
  App.on('combat:revive', ({f})=>{ play('pillar_heal', f.x, f.y+0.3, {anchor:'bottom', scale:1.3}); play('ring_gold', f.x, f.y, {scale:0.9}); });
  // 돌진: 지나간 길에 잔상(먼지 3개) → 도착점에서 베기
  App.on('combat:dash', ({f, from, to, target})=>{
    for(let i=0;i<3;i++){ const k=(i+0.5)/3; play('puff', from.x+(to.x-from.x)*k, from.y+(to.y-from.y)*k, {scale:0.9}); }
    if(target) play('slash_heavy', target.x, target.y, {rot:Math.atan2(target.y-to.y, target.x-to.x)*180/Math.PI});
  });
  App.on('combat:start', ()=>{ const L=ensure(); if(L) L.innerHTML=''; });
  App.onBoot(()=>{ for(const k in FX){ const im=new Image(); im.src=`art/sprites/fx/${k}.png`; } });
  App.vfx={ play, fly, FX };
})();
