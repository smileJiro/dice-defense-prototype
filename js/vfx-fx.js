'use strict';
/* vfx-fx.js — 전투 행동을 실제 이펙트로 (exp/pixel-full) — 화살표 선 대신
 *  · 원거리 평타 = 날아가는 투사체 (화살 · 화염구 · 얼음창 · 암흑/신성/번개/시간 구) — 시전자 몸에서 대상 몸까지 실제 비행 시간(combat:shot dur) 동안 날아감
 *  · 회복 = 초록 빛 구가 날아가 닿음 (닿는 곳의 회복 이펙트는 vfx-px.js)
 *  · 스킬 = 스킬마다 pixelfx 시트 (폭발 · 메테오 · 서리 폭발 · 심판 · 번개 · 시간 정지 · 회전 베기 · 축복 · 보호막 · 소환)
 *  · 근접 베기 · 맞는 순간 불꽃 · 치명타 · 쓰러짐은 vfx-px.js. 피해 숫자 · 히트스톱 · 흔들림은 vfx-arrow.js가 계속 맡고, 화살표 선 · 범례만 숨김
 *  그림: art/px/fx/p_* · sk_* (pixel-art/pxfx/fxpack.py) — 아트 px 그대로 × 전장 배율(App.pixelStage.ap)
 *  받음: combat:shot · combat:attack · combat:skillfx     필요: App.vfxPx (vfx-px.js) · App.combatView
 *  이 파일을 빼면 화살표 선 연출로 돌아감 */
(()=>{
  App.injectCSS(`
#arrowLayer,#arrowPx,#arrowLegend{display:none!important} /* 화살표 선 · 범례 숨김 (숫자 · 타격감은 그대로) */
.pxProj{position:absolute;left:0;top:0;pointer-events:none;background-repeat:no-repeat;image-rendering:pixelated;z-index:119;will-change:transform}`);
  const PROJ={arrow:'p_arrow', fire:'p_fire', frost:'p_frost', ice:'p_frost', dark:'p_dark', holy:'p_holy', bolt:'p_bolt', time:'p_time', heal:'p_life', life:'p_life'};
  const V=()=>App.combatView, P=()=>App.vfxPx;
  const spd=()=>App.combat ? App.combat.speed() : 1;
  const BODY=22;                                           // 몸통 높이 (발바닥에서 위로 아트 px)
  // 칸 좌표 → 화면 좌표 (몸통 가운데)
  function bodyAt(f){
    const v=V(), a=P().ap(), c=v.px(f.x, f.y), w=f.w||1;
    return {x:c.x, y:c.y+(w*22-8)*a-((w>1?46:BODY))*a};
  }
  // 투사체 하나: name 시트를 from → to로 dur 초(전투 시간) 동안 날림. 머리(시트 기준점)가 앞
  function fly(name, from, to, dur, o={}){
    const d=P() && P().meta(name), layer=V() && V().layer(); if(!d || !layer) return;
    const a=P().ap(), el=document.createElement('div'); el.className='pxProj';
    const ax=d.anchor||[d.w, d.h/2], W=d.w*a, H=d.h*a;
    Object.assign(el.style, {width:W+'px', height:H+'px', backgroundImage:`url(art/px/fx/${d.file})`, backgroundSize:`${d.frames*100}% 100%`, transformOrigin:`${ax[0]*a}px ${ax[1]*a}px`});
    layer.appendChild(el);
    const ang=Math.atan2(to.y-from.y, to.x-from.x), T=Math.max(60, dur*1000/spd()), t0=performance.now(), n=d.frames, fstep=1000/(d.fps||15);
    const snap=App.pixelStage ? App.pixelStage.snap : (v=>v);
    // 짧은 거리는 꼬리가 시전자 뒤로 길게 남지 않게, 처음엔 작게 나타나서 커짐
    const tick=now=>{
      if(!el.isConnected) return;
      const k=Math.min(1, (now-t0)/T), x=from.x+(to.x-from.x)*k, y=from.y+(to.y-from.y)*k - (o.arc||0)*Math.sin(Math.PI*k)*a;
      const s=k<0.15 ? 0.6+k/0.15*0.4 : 1;
      el.style.transform=`translate(${snap(x-ax[0]*a)}px,${snap(y-ax[1]*a)}px) rotate(${ang}rad) scale(${s})`;
      el.style.backgroundPosition=`${n>1 ? (Math.floor((now-t0)/fstep)%n)/(n-1)*100 : 0}% 0`;
      if(k<1) requestAnimationFrame(tick); else el.remove();
    };
    tick(t0);  // 첫 위치는 바로 (다음 프레임을 기다리지 않음)
  }
  const projOf=atk=>PROJ[atk.proj] || PROJ[atk.impact] || 'p_arrow';

  // 원거리 평타 · 관통 사격
  App.on('combat:shot', ({src, dst, to, dur, atk})=>{
    if(!src || !atk) return;
    const from=bodyAt(src), end=dst ? bodyAt(dst) : bodyAt({x:to.x, y:to.y, w:1});
    fly(projOf(atk), from, end, dur||0.3, {arc:atk.proj==='arrow' ? 6 : 0});
  });
  // 회복 평타: 초록 빛이 날아가 닿음
  App.on('combat:attack', ({src, dst, atk})=>{
    if(!src || !dst || !atk || atk.kind!=='heal' || src===dst) return;
    fly('p_life', bodyAt(src), bodyAt(dst), 0.22);
  });

  // ---------------- 스킬 ----------------
  const play=(n, f, o)=>P() && P().play(n, f.x, f.y, {w:f.w||1, ...o});
  const each=(e, fn, gap=0)=>(e.targets||[]).forEach((t,i)=>{ if(t && t.alive!==false) setTimeout(()=>fn(t,i), i*gap/spd()); });
  const at=e=>e.center || (e.targets && e.targets[0]) || e.src;
  const SK={
    slash:e=>each(e, t=>play('slash', t, {dy:BODY, flip:e.src && e.src.x>t.x})),
    slash3:e=>each(e, t=>play('slash', t, {dy:BODY, flip:e.src && e.src.x>t.x}), 60),
    slash_heavy:e=>each(e, t=>play('slash_heavy', t, {dy:BODY, flip:e.src && e.src.x>t.x})),
    whirlwind:e=>{ play('sk_spin', e.src, {dy:BODY}); each(e, t=>play('hit_phys', t, {dy:BODY}), 40); },
    blast:e=>{ const c=at(e), dark=e.src && e.src.atkDef && e.src.atkDef.impact==='dark'; play(dark ? 'sk_dark' : 'sk_blast', c, {w:1}); },
    meteor:e=>{ const c=at(e); setTimeout(()=>play('sk_meteor', c, {w:1}), Math.max(0, (e.delay||0.7)*1000/spd()-450)); },
    frost:e=>play('sk_frost', at(e), {dy:0}),
    chain:e=>{ let prev=e.src; each(e, t=>{ if(prev) fly('p_bolt', bodyAt(prev), bodyAt(t), 0.08); prev=t; play('sk_zap', t, {dy:BODY}); }, 90); },
    smite:e=>each(e, t=>play('sk_smite', t, {}), 80),
    holyheal:e=>each(e, t=>play('heal', t, {}), 50),
    rally:e=>{ play('buff', e.src, {}); each(e, t=>t!==e.src && play('buff', t, {}), 60); },
    guardup:e=>each(e, t=>play('shield', t, {}), 50),
    summon:e=>play('spawn', at(e), {}),
    timewarp:e=>{ play('sk_time', e.src, {}); each(e, t=>t!==e.src && play('hit_time', t, {dy:BODY}), 60); },
    volley:e=>each(e, t=>fly('p_arrow', bodyAt(e.src), bodyAt(t), 0.28, {arc:10}), 45),
  };
  App.on('combat:skillfx', e=>{
    const fn=SK[e.fx]; if(!fn) return;
    const go=()=>{ try{ fn(e); }catch(err){ console.warn('[vfx-fx]', e.fx, err); } };
    // meteor는 떨어지는 시각을 스스로 맞춤 — 나머지는 delay 뒤에
    if(e.delay && e.fx!=='meteor') setTimeout(go, e.delay*1000/spd()); else go();
  });
  App.vfxFx={ fly };
})();
