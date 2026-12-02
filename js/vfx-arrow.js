'use strict';
/* vfx-arrow.js — 전투 행동을 '화살표'로 보여 주는 이펙트 (실험 exp/grid-arrow · vfx-temp.js 대신) — docs/design/11-arrow-fx.md
 *  모든 공격 · 회복 · 버프 · 상태 이상을 시전자 → 대상을 잇는 화살표 하나로 그린다.
 *  읽는 법 (축마다 뜻은 하나 — 속성 색은 쓰지 않음: 색이 속성과 행동을 함께 뜻하던 모순을 없앰):
 *   색 + 머리 = 행동        흰 ▶ 피해 · 초록 ● 회복 · 금 ◇ 강화·보호 (버프 · 지켜 주기 · 마나 · 소환) · 보라 ✕ 제어 (기절 · 에어본)
 *   굵기      = 세기        가는 선 = 기본 공격 · 굵은 선 = 스킬 · 가장 굵고 머리가 겹친 ▶▶ = 치명타
 *   선 모양   = 피해의 추가 효과   실선 = 없음 · 물결 = 둔화 · 점선 = 화상(지속 피해) · 끝 원 = 광역(원 크기 = 범위) · 거의 곧은 선 = 관통
 *  움직임 (RPG매니저 전투 영상 프레임 분석): 발사 표시(시전자 카드 아래 빛 막대) → 0.05~0.1초 만에 잇는 곡선 → 0.2초 머묾 →
 *   꼬리가 대상 쪽으로 빨려 들어가며 옅어짐. 외곽선 없이 색 + 은은한 빛. 휘는 방향은 번갈아 (여러 대상이면 부채꼴)
 *  타격감: 피해가 실제로 들어가는 순간(combat:hit)에 맞은 자리에서 불꽃이 튀고(굵기에 비례), 카드가 화살표 방향으로 밀렸다 돌아오며 번쩍임.
 *   치명타 · 스킬 · 보스 공격은 히트스톱(전투가 0.04~0.08초 멈춤 — App.combat.hitStop) + 화면 흔들림
 *  판정 범위: 범위가 있는 스킬은 화살표를 곧게 그리고, 실제로 맞는 칸(3×3 · 5×5 · 주변 칸 · 앞 칸)이나 직선 띠(회오리바람)를 반투명하게 칠함
 *  범례: 전투 화면 오른쪽 아래 (L 키로 접기)
 *  피해 숫자는 글자 그대로. 레이어는 #allyGrid 위 SVG 하나 (#arrowLayer) + 숫자용 #vfxLayer
 *  받음: combat:attack · combat:shot · combat:hit · combat:heal · combat:buff · combat:status · combat:skillfx · combat:dash · combat:spawn · combat:revive · combat:start
 *  필요: App.combatView(px, cellPx, el) / 이 파일을 빼면 이펙트만 사라지고 전투는 그대로 */
(()=>{
  const $=App.$, NS='http://www.w3.org/2000/svg';
  const COL={ dmg:'#f2f4f8', heal:'#5dff9a', buff:'#ffcf4a', ctrl:'#c98cff' }; // 색 = 행동 4가지뿐
  const W={ basic:2.4, ranged:2.2, skill:4.4, crit:5.6 }; // 굵기 3단계 (1080p 기준 px)
  App.injectCSS(`
#arrowLayer{position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;pointer-events:none;z-index:5}
#vfxLayer{position:absolute;inset:0;pointer-events:none;z-index:6;overflow:visible}
.vfx{position:absolute;left:0;top:0;pointer-events:none;will-change:transform,opacity}
.vfx.num{text-align:center;font:900 24px/36px "Segoe UI",sans-serif;color:#fff;text-shadow:0 0 3px #000,0 2px 0 #000;white-space:nowrap}
.vfx.num.crit{font-size:36px;color:#ffd84a}
.vfx.num.heal{color:#7dffb0}
.vfx.num.dot{font-size:18px;color:#ffae6a}
#arrowLegend{position:absolute;right:1.5%;bottom:1.5%;z-index:7;background:rgba(8,12,18,.82);border:1px solid #3a4658;border-radius:10px;padding:8px 10px;font:600 12px/1.25 sans-serif;color:#d5dde8;pointer-events:auto}
#arrowLegend b{display:block;font-size:12px;color:#fff;margin-bottom:4px;cursor:pointer}
#arrowLegend.min .rows{display:none}
#arrowLegend .row{display:flex;align-items:center;gap:6px;white-space:nowrap}
#arrowLegend .row svg{width:42px;height:14px;flex:none}
#arrowLegend .sec{margin-top:5px;color:#8fa0b6;font-size:11px}`);

  const V=()=>App.combatView;
  const spd=()=>App.combat ? App.combat.speed() : 1;
  const ms=t=>t/spd();
  const k=()=>V().cellPx()/84*1.35;      // 굵기 배율 (1080p 칸 84px 기준 × 1.35 — 작은 화면에서도 선명하게)
  let svg=null, numL=null;
  function ensure(){
    const g=App.battle && App.battle.grid(); if(!g) return null;
    if(!svg || !svg.isConnected){ svg=document.createElementNS(NS,'svg'); svg.id='arrowLayer'; g.appendChild(svg); }
    if(!numL || !numL.isConnected){ numL=document.createElement('div'); numL.id='vfxLayer'; g.appendChild(numL); }
    return svg;
  }
  const el=(tag, attrs)=>{ const e=document.createElementNS(NS, tag); for(const a in attrs) e.setAttribute(a, attrs[a]); return e; };
  const fade=(e, dur, from)=>{ if(e.animate) e.animate([{opacity:from??1},{opacity:0}], {duration:ms(dur), easing:'ease-in', fill:'forwards'}).onfinish=()=>e.remove(); else setTimeout(()=>e.remove(), dur); };

  // ---------------- 화살표 하나 ----------------
  //  a, b: 칸 좌표 {x,y} · o: { color, w, glowColor, style:'solid'|'dash'|'wave'|'zig'|'trail', head:'tri'|'round'|'hollow'|'x'|'none',
  //         grow(ms), hold(ms), bend(휘는 정도 — 길이 대비, 기본 0.18 · 부호는 번갈아), end:{ring:반지름(칸)}, launch(발사 막대, 기본 켬), trimS · trimE(칸) }
  const live=new Set(); let raf=0, flip=0;
  function arrow(a, b, o={}){
    const L0=ensure(); if(!L0 || !a || !b) return;
    if(live.size>120) return; // 한꺼번에 너무 많으면 건너뜀
    const P=q=>V().px(q.x, q.y), A=P(a), B0=P(b), dx=B0.x-A.x, dy=B0.y-A.y, len=Math.hypot(dx,dy)||1, ux=dx/len, uy=dy/len;
    const cs=V().cellPx(), trimS=(o.trimS??0.25)*cs, trimE=(o.trimE??0.28)*cs;
    const S={x:A.x+ux*trimS, y:A.y+uy*trimS}, E={x:B0.x-ux*trimE, y:B0.y-uy*trimE};
    const L=Math.hypot(E.x-S.x, E.y-S.y), sg=(o.side==='enemy'?-1:1)*((flip++)%2?1:-1), bend=(o.bend??0.18)*L*sg;
    const C={x:(S.x+E.x)/2-uy*bend, y:(S.y+E.y)/2+ux*bend};
    const w=(o.w||W.basic)*k(), color=o.color||COL.dmg;
    const g=el('g', {opacity:1}); L0.appendChild(g);
    const mk=(stroke, width, op, dash)=>{ const p=el('path', {fill:'none', stroke, 'stroke-width':width, 'stroke-linecap':'round', 'stroke-linejoin':'round', opacity:op}); if(dash) p.setAttribute('stroke-dasharray', dash); g.appendChild(p); return p; };
    const dash=o.style==='dash' ? `${w*2.2} ${w*1.6}` : null, trail=o.style==='trail';
    const glow=mk(o.glowColor||color, w*(o.glowColor?3.4:2.6), o.glowColor?0.45:0.22, dash), main=trail ? null : mk(color, w, 1, dash); // 은은한 빛(외곽선 아님) + 본선
    let head=null;
    if(o.head==='x'){ head=el('path', {fill:'none', stroke:color, 'stroke-width':Math.max(2, w*0.9), 'stroke-linecap':'round'}); g.appendChild(head); }
    else if(o.head && o.head!=='none'){ head=el(o.head==='round' ? 'circle' : 'polygon', o.head==='hollow' ? {fill:'none', stroke:color, 'stroke-width':Math.max(1.5, w*0.6), 'stroke-linejoin':'round'} : {fill:color}); g.appendChild(head); }
    let head2=null; if(o.head==='tri2'){ head2=el('polygon', {fill:color}); g.appendChild(head2); } // 치명타: 머리 두 개 ▶▶
    let ring=null; if(o.end && o.end.ring){ ring=el('circle', {fill:'none', stroke:color, 'stroke-width':Math.max(1.5, w*0.7), 'stroke-dasharray':`${5*k()} ${4*k()}`, opacity:0}); g.insertBefore(ring, g.firstChild); }
    if(o.launch!==false){ const cw=cs*0.62, bx=A.x-cw/2, by=A.y+cs*0.36, hgt=Math.max(3, 3*k());
      const bg=el('rect', {x:bx-4, y:by-3, width:cw+8, height:hgt+6, rx:4, fill:color, opacity:0.3}), bar=el('rect', {x:bx, y:by, width:cw, height:hgt, rx:2, fill:color, opacity:0.95});
      L0.appendChild(bg); L0.appendChild(bar); fade(bg, 260, 0.3); fade(bar, 260, 0.95); }
    const A2={S, C, E, L, w, o, g, glow, main, head, head2, ring, t0:performance.now(), grow:ms(o.grow??60), hold:ms(o.hold??220), fade:ms(o.fade??180)};
    live.add(A2); if(!raf) raf=requestAnimationFrame(tick);
  }
  const bez=(A,t)=>{ const u=1-t; return {x:u*u*A.S.x+2*u*t*A.C.x+t*t*A.E.x, y:u*u*A.S.y+2*u*t*A.C.y+t*t*A.E.y}; };
  const tan=(A,t)=>{ const x=2*(1-t)*(A.C.x-A.S.x)+2*t*(A.E.x-A.C.x), y=2*(1-t)*(A.C.y-A.S.y)+2*t*(A.E.y-A.C.y), l=Math.hypot(x,y)||1; return {x:x/l, y:y/l}; };
  function pathD(A, s0, t){ // 곡선의 s0 ~ t 구간 (꼬리 s0, 머리 t) — 물결 · 지그재그는 곡선의 법선 방향으로
    const st=A.o.style, zig=st==='zig', span=Math.max(0.001, t-s0), n=zig ? Math.max(3, Math.round(A.L*span/(9*k()))) : Math.max(4, Math.round(A.L*span/(st==='wave'?5*k():10*k()))), amp=(A.o.amp||3)*k(); let d='';
    for(let i=0;i<=n;i++){ const f=s0+span*i/n, p=bez(A,f); let x=p.x, y=p.y;
      if(st==='wave' && i<n){ const tg=tan(A,f), s=Math.sin(f*A.L/(12*k())*Math.PI*2)*amp; x+=-tg.y*s; y+=tg.x*s; }
      if(zig && i>0 && i<n){ const tg=tan(A,f), s=(i%2?1:-1)*amp*1.6; x+=-tg.y*s; y+=tg.x*s; }
      d+=(i?'L':'M')+x.toFixed(1)+','+y.toFixed(1); }
    return d;
  }
  function tick(now){
    for(const A of live){
      const el_=now-A.t0, t=Math.min(1, el_/Math.max(1, A.grow)), e=1-Math.pow(1-t, 3);
      const after=el_-A.grow, r=after>A.hold ? Math.min(1, (after-A.hold)/A.fade) : 0, s0=r*r*0.92; // 사라질 때 꼬리가 대상 쪽으로 빨려 들어감
      const d=pathD(A, s0, Math.max(s0+0.02, e));
      A.glow.setAttribute('d', d); if(A.main) A.main.setAttribute('d', d);
      if(A.head){ const p=bez(A, e), tg=tan(A, e), hl=Math.max(A.w*3, 8*k()), hw=Math.max(A.w*1.7, 4.5*k()), bx=p.x-tg.x*hl, by=p.y-tg.y*hl, nx=-tg.y, ny=tg.x;
        if(A.o.head==='round'){ A.head.setAttribute('cx', p.x); A.head.setAttribute('cy', p.y); A.head.setAttribute('r', Math.max(A.w*1.3, 3.5*k())); }
        else if(A.o.head==='x'){ const c=Math.max(A.w*1.8, 6*k()); A.head.setAttribute('d', `M${p.x-c},${p.y-c} L${p.x+c},${p.y+c} M${p.x+c},${p.y-c} L${p.x-c},${p.y+c}`); }
        else { const tri=(px,py)=>{ const b2x=px-tg.x*hl, b2y=py-tg.y*hl; return `${px+tg.x*1.5},${py+tg.y*1.5} ${b2x+nx*hw},${b2y+ny*hw} ${b2x+tg.x*hl*0.3},${b2y+tg.y*hl*0.3} ${b2x-nx*hw},${b2y-ny*hw}`; };
          A.head.setAttribute('points', tri(p.x, p.y)); if(A.head2) A.head2.setAttribute('points', tri(p.x-tg.x*hl*0.85, p.y-tg.y*hl*0.85)); } }
      if(t>=1){
        if(A.ring){ const R=A.o.end.ring*V().cellPx(), f=Math.min(1, after/ms(140)); A.ring.setAttribute('cx', A.E.x); A.ring.setAttribute('cy', A.E.y); A.ring.setAttribute('r', R*(0.4+0.6*f)); A.ring.setAttribute('opacity', 1); }
        if(after>A.hold){ A.g.setAttribute('opacity', 1-r*r); if(r>=1){ A.g.remove(); live.delete(A); } }
      }
    }
    raf = live.size ? requestAnimationFrame(tick) : 0;
  }
  // 자기 자신에게 (회복 · 강화): 몸 둘레 원
  function selfRing(f, color){
    const L0=ensure(); if(!L0) return; const c=V().px(f.x, f.y), R=V().cellPx()*0.42*f.w;
    const u=el('circle', {cx:c.x, cy:c.y, r:R*0.6, fill:'none', stroke:color, 'stroke-width':7*k(), opacity:0.2}), r=el('circle', {cx:c.x, cy:c.y, r:R*0.6, fill:'none', stroke:color, 'stroke-width':2.5*k(), opacity:1});
    L0.appendChild(u); L0.appendChild(r);
    if(r.animate){ for(const e of [u,r]) e.animate([{r:R*0.6, opacity:e===r?1:0.2},{r:R, opacity:0}], {duration:ms(420), easing:'ease-out', fill:'forwards'}).onfinish=()=>e.remove(); }
    else setTimeout(()=>{ u.remove(); r.remove(); }, 420);
  }

  // ---------------- 판정 범위 (스킬이 실제로 맞히는 칸 · 띠) ----------------
  //  게임이 대상을 고르는 계산과 똑같이 그림 → 칠해진 곳 안에 있으면 맞은 것. 화살표보다 아래 층, 잠깐 보였다가 사라짐
  //  dur: 보이는 시간(ms) · flashAt: 그때 한 번 밝게 (메테오처럼 늦게 터지는 스킬)
  function zoneShape(shape, color, dur, flashAt){
    const L0=ensure(); if(!L0) return; shape.setAttribute('fill', color); shape.setAttribute('fill-opacity', '0.16'); shape.setAttribute('stroke', color);
    shape.setAttribute('stroke-width', Math.max(1.5, 2*k())); shape.setAttribute('stroke-opacity', '0.9'); shape.setAttribute('stroke-dasharray', `${6*k()} ${3*k()}`);
    L0.insertBefore(shape, L0.firstChild);
    if(!shape.animate){ setTimeout(()=>shape.remove(), dur); return; }
    const kf=[{opacity:0},{opacity:1, offset:Math.min(0.2, 90/dur)}];
    if(flashAt){ const f=Math.min(0.95, flashAt/dur); kf.push({opacity:1, offset:Math.max(0.21, f-0.02)},{opacity:1, fillOpacity:0.45, offset:f}); }
    kf.push({opacity:1, offset:0.8},{opacity:0});
    shape.animate(kf, {duration:ms(dur), fill:'forwards'}).onfinish=()=>shape.remove();
  }
  function zoneCells(c0, r0, c1, r1, color, dur, flashAt){ // 칸 (c0,r0) ~ (c1,r1) 포함
    const d=App.battle && App.battle.dims(); if(!d) return;
    c0=Math.max(0,c0); r0=Math.max(0,r0); c1=Math.min(d.cols-1,c1); r1=Math.min(d.rows-1,r1); if(c1<c0 || r1<r0) return;
    const a=V().px(c0, r0), b=V().px(c1+1, r1+1);
    zoneShape(el('rect', {x:a.x, y:a.y, width:b.x-a.x, height:b.y-a.y, rx:4*k()}), color, dur, flashAt);
  }
  function zoneBand(a, b, half, color, dur){ // a → b 직선 띠 (양쪽 half칸)
    const dx=b.x-a.x, dy=b.y-a.y, l=Math.hypot(dx,dy)||1, ux=dx/l, uy=dy/l, nx=-uy, ny=ux, e=0.3;
    const pts=[[a.x-ux*e+nx*half, a.y-uy*e+ny*half],[b.x+ux*e+nx*half, b.y+uy*e+ny*half],[b.x+ux*e-nx*half, b.y+uy*e-ny*half],[a.x-ux*e-nx*half, a.y-uy*e-ny*half]].map(([x,y])=>V().px(x,y));
    zoneShape(el('polygon', {points:pts.map(p=>p.x+','+p.y).join(' '), 'stroke-linejoin':'round'}), color, dur);
  }
  // 스킬 연출 이벤트(대상 방식)에 맞춰 판정 범위를 그림
  function zoneFor(e, color, dur, flashAt){
    const s=e.src, R=e.radius??1;
    if(e.target==='foesArea' && e.area){ const A=e.area; zoneCells(A.c-A.R, A.r-A.R, A.c+A.R, A.r+A.R, color, dur, flashAt); }
    else if(e.target==='alliesNear' || e.target==='foesNear'){ zoneCells(s.c-R, s.r-R, s.c+s.w-1+R, s.r+s.w-1+R, color, dur); }
    else if(e.target==='front'){ const dir=s.side==='ally'?1:-1, col=dir>0 ? s.c+s.w : s.c-1; zoneCells(col, s.r-R, col, s.r+s.w-1+R, color, dur); }
    else if(e.target==='foesPath' && e.center){ zoneBand({x:s.x, y:s.y}, e.center, (e.width??0.6)+0.5, color, dur); } // 판정: 선에서 width + 대상 몸 절반(0.5칸)
  }

  // ---------------- 타격감: 맞는 순간 ----------------
  //  power: 1 = 기본 공격 · 2 = 스킬 · 3 = 치명타 (불꽃 크기 · 밀림 · 히트스톱 · 흔들림이 커짐)
  function impact(src, dst, color, power){
    const L0=ensure(); if(!L0 || !dst) return;
    const many=L0.childElementCount>300; // 요소가 너무 많으면 불꽃은 건너뛰고 밀림 · 히트스톱만
    const c=V().px(dst.x, dst.y), cs=V().cellPx(), dx=src ? dst.x-src.x : 1, dy=src ? dst.y-src.y : 0, l=Math.hypot(dx,dy)||1, ux=dx/l, uy=dy/l;
    // 불꽃: 화살표 진행 방향으로 쏠린 짧은 선들 + 하얀 번쩍임
    const n=4+power*2, R0=cs*0.08, R1=cs*(0.22+0.12*power), wd=(1.2+power*0.7)*k();
    for(let i=0;i<(many?0:n);i++){
      const a=Math.atan2(uy,ux)+(i/n-0.5)*Math.PI*(power>=3?2:1.4)+(i%2?0.15:-0.15), cx=Math.cos(a), cy=Math.sin(a), r1=R1*(i%2?0.7:1);
      const ln=el('line', {x1:c.x+cx*R0, y1:c.y+cy*R0, x2:c.x+cx*R0, y2:c.y+cy*R0, stroke:i%3===0?'#ffffff':color, 'stroke-width':wd, 'stroke-linecap':'round'}); L0.appendChild(ln);
      if(ln.animate){ ln.animate([{x2:c.x+cx*R0, y2:c.y+cy*R0, opacity:1},{x2:c.x+cx*r1, y2:c.y+cy*r1, x1:c.x+cx*r1*0.55, y1:c.y+cy*r1*0.55, opacity:0}], {duration:ms(140+power*50), easing:'ease-out', fill:'forwards'}).onfinish=()=>ln.remove(); } else setTimeout(()=>ln.remove(), 200);
    }
    const fl=el('circle', {cx:c.x, cy:c.y, r:cs*(0.12+0.07*power), fill:'#ffffff', opacity:0.9}); if(!many) L0.appendChild(fl);
    if(many){} else if(fl.animate) fl.animate([{r:cs*0.08, opacity:0.95},{r:cs*(0.18+0.1*power), opacity:0}], {duration:ms(110+power*30), easing:'ease-out', fill:'forwards'}).onfinish=()=>fl.remove(); else setTimeout(()=>fl.remove(), 150);
    // 카드가 화살표 방향으로 밀렸다 돌아옴
    const card=V().el && V().el(dst), body=card && card.querySelector('.body');
    if(body && body.animate){ const d=cs*(0.06+0.05*power); body.animate([{transform:'none'},{transform:`translate(${ux*d}px,${uy*d}px) scale(${1-0.03*power})`, offset:0.25},{transform:'none'}], {duration:ms(150+power*40), easing:'ease-out', composite:'add'}); }
    // 히트스톱 · 흔들림 (치명타 · 스킬 · 보스)
    if(power>=2 && App.combat.hitStop) App.combat.hitStop(power>=3 ? 80 : 45);
    if(power>=3) App.shake($('battle'), 6, 0.22); else if(power===2) App.shake($('battle'), 3, 0.15);
  }
  // 피해 숫자 (글자) — 치명타는 크게 튀어오름
  function num(x, y, text, cls){
    ensure(); if(!numL) return; const jx=(Math.random()-.5)*0.4, c=V().px(x+jx, y-0.35);
    const e=document.createElement('div'); e.className='vfx num '+(cls||''); e.textContent=text; e.style.width='120px'; e.style.height='36px';
    numL.appendChild(e); const base=`translate(${c.x-60}px,${c.y-18}px)`, big=cls==='crit';
    if(!e.animate){ setTimeout(()=>e.remove(), 700); return; }
    e.animate([{transform:base+` scale(${big?1.8:1.3})`,opacity:1},{transform:base+' translateY(-10px) scale(1)',opacity:1,offset:.18},{transform:base+' translateY(-34px)',opacity:0}], {duration:ms(big?900:700), easing:'ease-out', fill:'forwards'}).onfinish=()=>e.remove();
  }

  // ---------------- 전투 이벤트 → 화살표 ----------------
  // 선 모양 = 피해의 추가 효과 (둔화 → 물결 · 화상 → 점선 · 그 밖 실선)
  const styleOf=atk=>atk.slow ? 'wave' : atk.burn ? 'dash' : 'solid';
  // 기본 공격 — 근접: 칠 때 바로 · 원거리: 쏠 때 (거의 한 번에 이어짐, 관통은 거의 곧게)
  App.on('combat:attack', ({src, dst, atk})=>{
    if(!dst || atk.kind!=='melee') return;
    arrow(src, dst, {color:COL.dmg, w:W.basic, side:src.side, style:styleOf(atk), head:'tri', grow:50, bend:0.1, end:atk.splash?{ring:atk.splash}:null});
  });
  App.on('combat:shot', ({src, dst, from, to, dur, atk})=>{
    arrow(from, to, {color:COL.dmg, w:W.ranged, side:src?src.side:'ally', style:styleOf(atk), head:'tri', grow:Math.min(140, Math.max(50, dur*500)),
      bend:atk.pierce?0.03:0.2, trimE:atk.pierce?0:0.28, end:atk.splash?{ring:atk.splash}:null, hold:atk.splash?260:220});
  });
  // 맞는 순간: 스킬 피해는 굵은 선(광역이면 부채꼴) · 치명타는 가장 굵은 선 + 겹 머리 ▶▶ · 그리고 타격감
  App.on('combat:hit', ({src, dst, dmg, crit, atk, splash, dot, ability})=>{
    if(dot){ num(dst.x, dst.y, dmg, 'dot'); return; }
    const skill=!!(ability && atk.fromSkill);
    if(src && skill && src!==dst) arrow(src, dst, {color:COL.dmg, w:W.skill, side:src.side, style:styleOf(atk), head:'tri', grow:70, hold:260, bend:0.12});
    else if(src && crit && !splash) arrow(src, dst, {color:COL.dmg, glowColor:'#ffffff', w:W.crit, side:src.side, head:'tri2', grow:45, hold:240, bend:0.08, launch:false});
    const power=crit ? 3 : (skill || (src && src.ref && src.ref.epic)) ? 2 : 1;
    if(!splash || power>1) impact(src, dst, COL.dmg, splash ? 1 : power);
    num(dst.x, dst.y, crit?dmg+'!':dmg, crit?'crit':'');
  });
  // 회복: 초록 ● (자기 자신이면 몸 둘레 원)
  App.on('combat:heal', ({src, dst, amt, revive, maxHpUp})=>{
    if(maxHpUp) return;
    if(!src || src===dst) selfRing(dst, COL.heal); else arrow(src, dst, {color:COL.heal, w:revive?W.skill:W.basic+0.4, side:src.side, head:'round', grow:70, hold:240});
    num(dst.x, dst.y, '+'+amt, 'heal');
  });
  // 강화·보호: 금 ◇ (자기 자신이면 원)
  App.on('combat:buff', ({dst, buff})=>{ const s=buff && buff.src;
    if(!s || s===dst) selfRing(dst, COL.buff); else arrow(s, dst, {color:COL.buff, w:W.basic, side:s.side, head:'hollow', grow:90, hold:280}); });
  // 상태 이상: 기절 · 에어본 = 보라 ✕ (제어) · 지켜 주기 = 금 ◇ (보호) · 둔화(스킬로 건 것) = 흰 물결 (피해의 추가 효과)
  App.on('combat:status', ({dst, key, on, src, refresh})=>{
    if(!on || refresh) return;
    if(key==='stun' && src && src!==dst) arrow(src, dst, {color:COL.ctrl, w:W.skill-1, side:src.side, head:'x', grow:70, hold:320});
    else if(key==='slow' && src && src!==dst) arrow(src, dst, {color:COL.dmg, w:W.ranged, side:src.side, style:'wave', head:'none', grow:80, hold:220, amp:2.6, launch:false});
    else if(key==='guard' && src && src!==dst) arrow(src, dst, {color:COL.buff, w:W.ranged, side:src.side, head:'hollow', grow:120, hold:500, launch:false});
    else if(key==='airborne') arrow({x:dst.x, y:dst.y+0.15}, {x:dst.x, y:dst.y-0.75}, {color:COL.ctrl, w:W.basic, bend:0, head:'x', grow:80, hold:260, trimS:0, trimE:0, launch:false});
  });
  // 어빌리티 연출 (피해·회복·강화 화살표는 위에서 그려짐 — 여기는 스킬 자체의 큰 선)
  // 범위가 있는 스킬은 판정 모양 그대로: 화살표는 곧게(bend 0) + 실제로 맞는 칸 · 띠를 칠함
  const SFX={
    whirlwind:e=>{ const {src, center}=e; if(!center) return; zoneFor(e, COL.ctrl, 700); arrow(src, center, {color:COL.ctrl, w:W.skill, side:src.side, head:'x', grow:120, hold:300, bend:0}); }, // 제어(에어본) — 직선 띠 판정
    meteor:e=>{ const {center, delay}=e; if(!center) return; const d=(delay||0.7)*1000; zoneFor(e, COL.dmg, d+450, d);
      arrow({x:center.x+1.2, y:center.y-3.2}, center, {color:COL.dmg, w:W.crit, side:'ally', head:'tri', grow:d, bend:0, trimS:0, trimE:0, hold:220, launch:false}); },
    blast:e=>{ const {src, center}=e; if(!center) return; zoneFor(e, COL.dmg, 650); arrow(src, center, {color:COL.dmg, w:W.skill, side:src.side, style:'dash', head:'tri', grow:70, bend:0, hold:280}); }, // 화상
    frost:e=>{ const {src, center}=e; if(!center) return; zoneFor(e, COL.dmg, 650); arrow(src, center, {color:COL.dmg, w:W.skill, side:src.side, style:'wave', head:'tri', grow:80, bend:0, hold:300}); }, // 둔화
    slash3:e=>zoneFor(e, COL.dmg, 450),
    holyheal:e=>zoneFor(e, COL.heal, 650),
    guardup:e=>zoneFor(e, COL.buff, 800),
    timewarp:({src, targets})=>{ for(const t of targets) if(t!==src) arrow(src, t, {color:COL.buff, w:W.basic, side:src.side, head:'hollow', grow:90, hold:320}); },        // 마나 주기 = 강화
    rally:e=>{ selfRing(e.src, COL.buff); zoneFor(e, COL.buff, 700); },
  };
  App.on('combat:skillfx', e=>{ const fn=SFX[e.fx]; if(fn) fn(e); });
  // 돌진: 머리 없는 흰 빛 자국 (이동 — 행동이 아님) · 소환: 금 ◇
  App.on('combat:dash', ({f, from, to})=>arrow(from, to, {color:'#ffffff', w:W.skill, side:f.side, style:'trail', head:'none', grow:60, hold:200, trimS:0, trimE:0.1, launch:false, bend:0.05}));
  App.on('combat:spawn', ({f, src})=>{ if(src) arrow(src, f, {color:COL.buff, w:W.basic, side:src.side, head:'hollow', grow:90, hold:280}); });
  App.on('combat:revive', ({f})=>selfRing(f, COL.heal));
  App.on('combat:start', ()=>{ ensure(); if(svg) svg.innerHTML=''; if(numL) numL.innerHTML=''; live.clear(); });

  // ---------------- 범례 (전투 화면 오른쪽 아래 · L 키 / 제목 클릭으로 접기) ----------------
  function mini(o){ // 범례용 작은 화살표 SVG
    const c=o.color||COL.dmg, w=o.w||2, y=7, d=o.style==='wave' ? 'M2,7 Q6,3 10,7 T18,7 T26,7 T32,7' : o.style==='zig' ? 'M2,7 L8,3 L14,11 L20,3 L26,11 L32,7' : 'M2,7 L32,7';
    const dash=o.style==='dash' ? `stroke-dasharray="4 3"` : '';
    const head=o.head==='round' ? `<circle cx="35" cy="${y}" r="3.2" fill="${c}"/>` : o.head==='hollow' ? `<polygon points="40,7 33,3 35,7 33,11" fill="none" stroke="${c}" stroke-width="1.4"/>` :
      o.head==='x' ? `<path d="M32,3 L39,11 M39,3 L32,11" stroke="${c}" stroke-width="2" stroke-linecap="round"/>` : o.head==='none' ? '' :
      o.head==='tri2' ? `<polygon points="41,7 33,2.5 35,7 33,11.5" fill="${c}"/><polygon points="35,7 27,2.5 29,7 27,11.5" fill="${c}"/>` : `<polygon points="41,7 33,2.5 35,7 33,11.5" fill="${c}"/>`;
    const ring=o.ring ? `<circle cx="36" cy="7" r="5.5" fill="none" stroke="${c}" stroke-width="1.2" stroke-dasharray="2 2"/>` : '';
    const glow=o.glow ? `<path d="${d}" fill="none" stroke="${o.glow}" stroke-width="${w*3}" opacity=".45" stroke-linecap="round"/>` : '';
    return `<svg viewBox="0 0 42 14">${ring}${glow}<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" ${dash}/>${head}</svg>`;
  }
  function legend(){
    const b=document.querySelector('#battle .stage') || $('battle'); if(!b || $('arrowLegend')) return; // 전장 그림 안 오른쪽 아래
    const row=(o, t)=>`<div class="row">${mini(o)}<span>${t}</span></div>`;
    const box=document.createElement('div'); box.id='arrowLegend';
    box.innerHTML=`<b title="L 키로 접기/펴기">화살표 읽는 법 ▾</b><div class="rows">
      <div class="sec">색 + 머리 = 행동</div>${row({head:'tri', color:COL.dmg},'피해')}${row({head:'round', color:COL.heal},'회복')}${row({head:'hollow', color:COL.buff},'강화 · 보호')}${row({head:'x', color:COL.ctrl},'제어 (기절 · 에어본)')}
      <div class="sec">굵기 = 세기</div>${row({w:1.6},'기본 공격')}${row({w:3.2},'스킬')}${row({w:3.8, head:'tri2'},'치명타')}
      <div class="sec">선 모양 = 추가 효과 (피해)</div>${row({style:'wave'},'둔화')}${row({style:'dash'},'화상')}${row({ring:true},'광역')}</div>`;
    b.appendChild(box);
    const tog=()=>box.classList.toggle('min'); box.querySelector('b').onclick=tog;
    addEventListener('keydown', e=>{ if((e.key==='l'||e.key==='L') && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) tog(); });
  }
  App.onBoot(()=>setTimeout(legend, 0));
  App.vfxArrow={ arrow, impact, zoneFor, zoneCells, zoneBand, COL, W };
})();
