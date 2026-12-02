'use strict';
/* vfx-temp.js — 전투 임시 이펙트 (CSS 도형으로 그림. GPT 스프라이트를 받으면 이 파일만 스프라이트 재생 모듈로 바꾸면 됨)
 *  이펙트 이름은 data/units.js 기본 공격의 fx / proj / impact 값과 같음 → 나중에 manifest.json의 id로 연결
 *   휘두르기(fx): slash · slash_heavy · smite      투사체(proj): arrow · bolt · fire · frost · holy · time · dark
 *   명중(impact): hit · fire · frost · holy · time · dark · heal      그 밖: 피해 숫자 · 치명타 · 회복 · 쓰러짐 · 광역 고리
 *  받음: combat:attack · combat:shot · combat:hit · combat:heal · combat:death · combat:skillfx (어빌리티 연출: meteor · slash3 · rally · holyheal · chain · summon · timewarp · guardup · blast · frost · volley · whirlwind) · combat:revive · combat:dash
 *  필요: App.combatView(px, cellPx) / 이 파일을 빼면 이펙트만 사라지고 전투는 그대로 */
(()=>{
  const $=App.$;
  const COL={ hit:'#ffffff', fire:'#ff8a3c', frost:'#8fe3ff', holy:'#ffe48a', time:'#e6c27a', dark:'#c58cff', heal:'#7dffb0' };
  App.injectCSS(`
#vfxLayer{position:absolute;inset:0;pointer-events:none;z-index:4;overflow:visible}
.vfx{position:absolute;left:0;top:0;pointer-events:none;will-change:transform,opacity}
.vfx.arc{border-radius:50%;border:0 solid transparent;border-right-color:var(--c);border-right-width:var(--bw,5px);filter:drop-shadow(0 0 6px var(--c))}
.vfx.burst{border-radius:50%;background:radial-gradient(circle,#fff 0%,var(--c) 35%,transparent 70%)}
.vfx.ring{border-radius:50%;border:3px solid var(--c);box-shadow:0 0 12px var(--c),inset 0 0 12px var(--c)}
.vfx.pillar{background:linear-gradient(transparent,var(--c) 40%,#fff);border-radius:6px;filter:blur(1px) drop-shadow(0 0 8px var(--c))}
.vfx.p-arrow{width:26px;height:3px;background:linear-gradient(90deg,transparent,#d9c7a0 30%,#fff);border-radius:2px}
.vfx.p-arrow::after{content:'';position:absolute;right:-4px;top:-3px;border-left:7px solid #fff;border-top:4.5px solid transparent;border-bottom:4.5px solid transparent}
.vfx.p-bolt{width:34px;height:4px;background:linear-gradient(90deg,transparent,#9aa6b6 40%,#e8ecf2);box-shadow:0 0 6px #fff}
.vfx.p-orb{width:16px;height:16px;border-radius:50%;background:radial-gradient(circle,#fff 0 25%,var(--c) 55%,transparent 72%);box-shadow:0 0 14px 4px var(--c)}
.vfx.p-frost{width:18px;height:10px;background:linear-gradient(90deg,transparent,var(--c) 40%,#fff);clip-path:polygon(0 50%,60% 0,100% 50%,60% 100%);filter:drop-shadow(0 0 6px var(--c))}
/* 피해 숫자: 기본 27px(18px의 1.5배) · 치명타 39px · 화상 21px · 회복 + 24px */
.vfx.num{text-align:center;font:900 27px/41px "Segoe UI",sans-serif;color:#fff;text-shadow:0 0 3px #000,0 2px 0 #000;white-space:nowrap}
.vfx.num.crit{font-size:39px;color:#ffd84a}
.vfx.num.heal{color:#7dffb0}
.vfx.num.dot{font-size:21px;color:#ffae6a}
.vfx.plus{font:900 24px/1 sans-serif;color:#7dffb0;text-shadow:0 0 6px #2fb85a}
.vfx.sq{border-radius:8px;border:3px solid var(--c);background:color-mix(in srgb,var(--c) 30%,transparent);box-shadow:0 0 24px var(--c)}
.vfx.tornado{border-radius:50% 50% 40% 40%/60% 60% 30% 30%;background:repeating-linear-gradient(170deg,rgba(220,240,248,.95) 0 3px,rgba(140,180,196,.5) 3px 7px);clip-path:polygon(0 0,100% 0,62% 100%,38% 100%);filter:drop-shadow(0 0 6px #cfeaf4)}
.vfx.puff{border-radius:50%;background:radial-gradient(circle,rgba(200,200,200,.75),rgba(90,90,90,.35) 50%,transparent 70%)}`);

  let layer=null;
  const V=()=>App.combatView;
  const spd=()=>App.combat ? App.combat.speed() : 1;
  const ms=t=>t/spd();
  function ensure(){
    const g=App.battle && App.battle.grid(); if(!g) return null;
    if(!layer || !layer.isConnected){ layer=document.createElement('div'); layer.id='vfxLayer'; g.appendChild(layer); }
    return layer;
  }
  // 칸 좌표 (x,y)에 크기 w×h 요소를 놓고 keyframes로 재생 → 끝나면 지움
  function spawn(cls, x, y, w, h, frames, dur, style){
    const L=ensure(); if(!L) return null;
    const el=document.createElement('div'); el.className='vfx '+cls;
    if(style) for(const k in style) el.style.setProperty(k, style[k]);
    el.style.width=w+'px'; el.style.height=h+'px';
    const c=V().px(x,y), base=`translate(${c.x-w/2}px,${c.y-h/2}px)`;
    L.appendChild(el);
    if(!el.animate){ setTimeout(()=>el.remove(), dur); return el; }
    const a=el.animate(frames.map(f=>({...f, transform:base+' '+(f.transform||'')})), {duration:ms(dur), easing:'ease-out', fill:'forwards'});
    a.onfinish=()=>el.remove();
    return el;
  }
  const angle=(a,b)=>Math.atan2(b.y-a.y, b.x-a.x)*180/Math.PI;

  // ---- 휘두르기 ----
  const SWING={
    slash:(src,dst,c)=>{ const s=V().cellPx()*0.95, r=angle(src,dst);
      spawn('arc', dst.x, dst.y, s, s, [{transform:`rotate(${r-70}deg) scale(.6)`,opacity:1},{transform:`rotate(${r+40}deg) scale(1.05)`,opacity:.9},{transform:`rotate(${r+60}deg) scale(1.1)`,opacity:0}], 240, {'--c':c}); },
    slash_heavy:(src,dst,c)=>{ const s=V().cellPx()*1.25, r=angle(src,dst);
      spawn('arc', dst.x, dst.y, s, s, [{transform:`rotate(${r-100}deg) scale(.5)`,opacity:1},{transform:`rotate(${r+20}deg) scale(1)`,opacity:1},{transform:`rotate(${r+30}deg) scale(1.15)`,opacity:0}], 320, {'--c':c,'--bw':'9px'});
      setTimeout(()=>ring(dst.x, dst.y+0.2, 0.9, c, 300), ms(150)); },
    smite:(src,dst,c)=>{ const s=V().cellPx();
      spawn('pillar', dst.x, dst.y-0.35, s*0.35, s*1.1, [{transform:'scaleY(.2) translateY(-40%)',opacity:0},{transform:'scaleY(1)',opacity:1},{transform:'scaleY(1)',opacity:0}], 300, {'--c':c});
      SWING.slash(src,dst,c); },
  };
  // ---- 투사체 ----
  const PROJ={ arrow:'p-arrow', bolt:'p-bolt', fire:'p-orb', holy:'p-orb', time:'p-orb', dark:'p-orb', frost:'p-frost' };
  function shot({from, to, dur, atk}){
    const L=ensure(); if(!L) return;
    const cls=PROJ[atk.proj]||'p-orb', c=COL[atk.proj==='dark'&&atk.impact==='fire'?'fire':atk.proj]||COL[atk.impact]||'#fff';
    const el=document.createElement('div'); el.className='vfx '+cls; el.style.setProperty('--c', atk.proj==='dark'&&atk.impact==='fire'?'#ff3b3b':c);
    L.appendChild(el);
    const w=el.offsetWidth||16, h=el.offsetHeight||16, a=V().px(from.x,from.y), b=V().px(to.x,to.y), r=angle(from,to);
    const T=(p,s)=>`translate(${p.x-w/2}px,${p.y-h/2}px) rotate(${r}deg) scale(${s})`;
    if(!el.animate){ setTimeout(()=>el.remove(), dur*1000); return; }
    const an=el.animate([{transform:T(a,.7),opacity:.6},{transform:T({x:(a.x+b.x)/2,y:(a.y+b.y)/2},1.1),opacity:1,offset:.5},{transform:T(b,1),opacity:1}], {duration:ms(dur*1000), easing:'linear'});
    an.onfinish=()=>el.remove();
  }
  // ---- 명중 ----
  function burst(x, y, size, c, dur){ const s=V().cellPx()*size; spawn('burst', x, y, s, s, [{transform:'scale(.3)',opacity:1},{transform:'scale(1)',opacity:.9,offset:.4},{transform:'scale(1.25)',opacity:0}], dur||260, {'--c':c}); }
  function ring(x, y, radius, c, dur){ const s=V().cellPx()*radius*2; spawn('ring', x, y, s, s, [{transform:'scale(.2)',opacity:1},{transform:'scale(1)',opacity:0}], dur||360, {'--c':c}); }
  function num(x, y, text, cls){
    const jx=(Math.random()-.5)*0.4;
    const el=spawn('num '+(cls||''), x+jx, y-0.25, 126, 41, [{transform:'scale(.6)',opacity:0},{transform:'translateY(-14px) scale(1.15)',opacity:1,offset:.2},{transform:'translateY(-38px) scale(1)',opacity:0}], cls==='crit'?900:700);
    if(el) el.textContent=text;
  }

  App.on('combat:attack', ({src, dst, atk})=>{
    if(!dst) return;
    if(atk.kind==='melee'){ const fn=SWING[atk.fx]||SWING.slash; fn(src, dst, COL[atk.impact]||'#fff'); }
  });
  App.on('combat:shot', shot);
  App.on('combat:hit', ({src, dst, dmg, crit, atk, splash, dot})=>{
    const c=COL[atk.impact]||'#fff';
    if(dot){ num(dst.x, dst.y, dmg, 'dot'); return; }
    if(!splash){
      burst(dst.x, dst.y, crit?1.1:(atk.splash?0.9:0.6), c, crit?320:240);
      if(atk.splash) ring(dst.x, dst.y, atk.splash+0.4, c, 420);
      if(crit){ App.shake($('battle'), 4, 0.2); }
      if(src && src.ref && src.ref.epic) App.shake($('battle'), 7, 0.3);
    } else burst(dst.x, dst.y, 0.45, c, 200);
    num(dst.x, dst.y, crit?dmg+'!':dmg, crit?'crit':'');
  });
  App.on('combat:heal', ({dst, amt})=>{
    burst(dst.x, dst.y, 0.8, COL.heal, 360);
    for(let i=0;i<3;i++) setTimeout(()=>{ const p=spawn('plus', dst.x+(i-1)*0.25, dst.y+0.2, 24, 24, [{transform:'translateY(0) scale(.6)',opacity:0},{transform:'translateY(-10px) scale(1)',opacity:1,offset:.3},{transform:'translateY(-34px)',opacity:0}], 600); if(p) p.textContent='+'; }, ms(i*80));
    num(dst.x, dst.y, '+'+amt, 'heal');
  });
  App.on('combat:death', ({f})=>{ const s=V().cellPx()*f.w*1.2; spawn('puff', f.x, f.y, s, s, [{transform:'scale(.5)',opacity:.9},{transform:'scale(1.3)',opacity:0}], 520); });
  // ---- 어빌리티 연출 (combat:skillfx — data/abilities.js 효과의 fx 이름) ----
  const realMs=sec=>sec*1000/Math.max(0.1, App.combat ? App.combat.speed() : 1); // 전투 시간(초) → 화면 시간(ms)
  const SFX={
    meteor:({center, radius, delay})=>{ if(!center) return; const s=V().cellPx(), R=radius??1, d=realMs(delay||0.7);
      spawn('p-orb', center.x, center.y, s*0.7, s*0.7, [{transform:`translate(${s*1.6}px,${-s*3}px) scale(1.4)`,opacity:.3},{transform:'translate(0,0) scale(2.2)',opacity:1}], d, {'--c':COL.fire});
      setTimeout(()=>{ const w=s*(2*R+1)+V().cellPx()*0.1;
        spawn('sq', center.x, center.y, w, w, [{transform:'scale(.6)',opacity:1},{transform:'scale(1)',opacity:.8,offset:.3},{transform:'scale(1.05)',opacity:0}], 520, {'--c':COL.fire});
        burst(center.x, center.y, 2*R+1.2, COL.fire, 460); ring(center.x, center.y, R+1, COL.fire, 520); App.shake($('battle'), 8, 0.35); }, d); },
    slash3:({src, center})=>{ if(!center) return; const s=V().cellPx()*1.1;
      [-1,0,1].forEach((dy,i)=>setTimeout(()=>spawn('arc', center.x, center.y+dy, s, s, [{transform:'rotate(-80deg) scale(.6)',opacity:1},{transform:'rotate(40deg) scale(1.1)',opacity:1},{transform:'rotate(60deg) scale(1.15)',opacity:0}], 260, {'--c':'#fff','--bw':'7px'}), ms(i*70))); },
    rally:({src, radius})=>{ ring(src.x, src.y, (radius??1)+0.5, '#ffd84a', 620); setTimeout(()=>ring(src.x, src.y, (radius??1)+0.5, '#ffd84a', 620), ms(160)); burst(src.x, src.y, 1.2, '#ffd84a', 380); },
    holyheal:({targets})=>{ const s=V().cellPx(); for(const t of targets) spawn('pillar', t.x, t.y-0.35, s*0.45, s*1.3, [{transform:'scaleY(.2) translateY(-40%)',opacity:0},{transform:'scaleY(1)',opacity:1},{transform:'scaleY(1)',opacity:0}], 520, {'--c':COL.holy}); },
    chain:({targets})=>{ for(const t of targets){ ring(t.x, t.y, 0.7, COL.holy, 420); setTimeout(()=>ring(t.x, t.y, 0.5, '#fff', 320), ms(120)); burst(t.x, t.y, 0.9, COL.holy, 300); } },
    summon:({src})=>{ ring(src.x, src.y, 1.4, COL.dark, 600); burst(src.x, src.y, 1.4, COL.dark, 420); },
    timewarp:({src, targets})=>{ ring(src.x, src.y, 2.2, COL.time, 700); for(const t of targets){ ring(t.x, t.y, 0.8, COL.time, 520); burst(t.x, t.y, 0.7, '#7cc4ff', 340); } },
    guardup:({src, targets})=>{ ring(src.x, src.y, 0.9, '#7cc4ff', 520); for(const t of targets) if(t!==src) ring(t.x, t.y, 0.6, '#7cc4ff', 420); },
    blast:({center, radius})=>{ if(!center) return; const R=radius??1; burst(center.x, center.y, 2*R+1, COL.fire, 420); ring(center.x, center.y, R+0.8, COL.fire, 480); },
    frost:({center, radius})=>{ if(!center) return; const R=radius??1, w=V().cellPx()*(2*R+1);
      spawn('sq', center.x, center.y, w, w, [{transform:'scale(.7)',opacity:1},{transform:'scale(1)',opacity:.8,offset:.3},{transform:'scale(1.03)',opacity:0}], 620, {'--c':COL.frost}); burst(center.x, center.y, 2*R+1, COL.frost, 420); },
    // 회오리바람: 시전자 → 가장 먼 적(center)으로 소용돌이가 날아가고, 길 위의 적 발밑에서 먼지
    whirlwind:({src, center, targets})=>{ if(!center) return; const s=V().cellPx(), a=V().px(src.x,src.y), b=V().px(center.x,center.y), w=s*0.6, h=s*0.85;
      const L=ensure(); if(!L) return; const el=document.createElement('div'); el.className='vfx tornado'; el.style.width=w+'px'; el.style.height=h+'px'; L.appendChild(el);
      if(el.animate){ const T=(p,r)=>`translate(${p.x-w/2}px,${p.y-h/2}px) scaleX(${r})`; el.animate([{transform:T(a,1)},{transform:T(b,-1),offset:.6},{transform:T(b,1),opacity:0}], {duration:ms(600), easing:'ease-out', fill:'forwards'}).onfinish=()=>el.remove(); } else setTimeout(()=>el.remove(), 600);
      for(const t of targets){ const d=Math.hypot(t.x-src.x, t.y-src.y)/Math.max(0.1, Math.hypot(center.x-src.x, center.y-src.y)); setTimeout(()=>{ const p=V().cellPx()*0.9; spawn('puff', t.x, t.y+0.2, p, p, [{transform:'scale(.5)',opacity:.9},{transform:'scale(1.3)',opacity:0}], 420); }, ms(360*Math.min(1,d))); } },
    volley:({src, targets})=>{ for(const [i,t] of targets.entries()) setTimeout(()=>{ shot({from:{x:src.x,y:src.y}, to:{x:t.x,y:t.y}, dur:0.18, atk:{proj:'arrow', impact:'hit'}}); setTimeout(()=>burst(t.x, t.y, 0.7, '#fff', 220), ms(180)); }, ms(i*60)); },
  };
  App.on('combat:skillfx', e=>{ const fn=SFX[e.fx]; if(fn) fn(e); });
  App.on('combat:revive', ({f})=>{ const s=V().cellPx(); spawn('pillar', f.x, f.y-0.35, s*0.6, s*1.5, [{transform:'scaleY(.2) translateY(-40%)',opacity:0},{transform:'scaleY(1)',opacity:1},{transform:'scaleY(1)',opacity:0}], 700, {'--c':COL.heal}); ring(f.x, f.y, 1.1, COL.heal, 600); });
  // 돌진: 지나간 길에 먼지 잔상 → 도착점 베기
  App.on('combat:dash', ({from, to, target})=>{ const p=V().cellPx()*0.7;
    for(let i=0;i<3;i++){ const k=(i+0.5)/3; spawn('puff', from.x+(to.x-from.x)*k, from.y+(to.y-from.y)*k, p, p, [{transform:'scale(.5)',opacity:.8},{transform:'scale(1.2)',opacity:0}], 380); }
    if(target) SWING.slash_heavy(to, target, '#ffffff'); });
  App.on('combat:start', ()=>{ const L=ensure(); if(L) L.innerHTML=''; });
})();
