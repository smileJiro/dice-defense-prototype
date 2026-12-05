'use strict';
/* vfx-arrow.js — 전투 행동을 '화살표'로 보여 주는 이펙트 — docs/design/11-arrow-fx.md
 *  모든 공격 · 회복 · 버프 · 상태 이상을 시전자 → 대상을 잇는 화살표 하나로 그린다.
 *  읽는 법 (축마다 뜻은 하나):
 *   색        = 속성         물리 은백 · 화염 주황 · 냉기 하늘 · 신성 금 · 암흑 보라 · 시간 분홍 · 생명(회복) 초록 — 버프 · 제어는 시전자의 속성
 *   머리+줄+결 = 공격 타입   일반 평타 > 1줄 · 강화 평타 ▶ 2줄 · 스킬 ▶ 2줄 번개 · 치명타 >> 3줄 번개 · 제어 ✕ · 회복 ○ · 강화·보호 ◇
 *   굵기      = 실제 양      맞는 순간 피해(회복)량 ÷ 대상 최대 체력만큼 굵어짐 (25%면 가장 굵음)
 *   추가 효과 = 선 결        물결 = 둔화 · 점선 = 화상 · 거의 곧은 선 = 관통
 *   광역      = 대상마다     범위 원 · 칸 칠하기 없이, 미리 정해진 피격 대상마다 시전자에서 화살표 (엔진의 splashTargets · 스킬의 targets)
 *                            겹치면 물결 · 점선 > 번개 > 실선 (전투에 영향을 주는 효과가 먼저)
 *   빛        = 선 자기 색   가운데 밝은 심 + 은은한 빛 (치명타는 하얀 빛) — 진영 표시는 없음 (어느 칸에서 나가는지로 보임)
 *  한 행동 = 화살표 하나: 같은 시전자 → 같은 대상의 화살표가 아직 떠 있는 동안 또 오면 새로 그리지 않고 기존 화살표를 '올림'
 *   (치명타 → 굵기 · 겹 머리, 기절 + 피해 → ✕ 머리가 이김: ✕ > >> > ▶ > > > ○ > ◇). 같은 시전자의 새 기본 공격이 나오면 이전 화살표는 빨리 사라짐
 *  움직임 (RPG매니저 전투 영상 프레임 분석): 발사 표시(시전자 카드 아래 빛 막대) → 0.05~0.1초 만에 잇는 곡선 → 0.2초 머묾 →
 *   꼬리가 대상 쪽으로 빨려 들어가며 옅어짐. 외곽선 없이 색 + 은은한 빛. 휘는 방향은 번갈아 (여러 대상이면 부채꼴)
 *  타격감: 피해가 실제로 들어가는 순간(combat:hit)에 맞은 자리에서 불꽃이 튀고(굵기에 비례), 카드가 화살표 방향으로 밀렸다 돌아오며 번쩍임.
 *   치명타 · 스킬 · 보스 공격은 히트스톱(전투가 0.04~0.08초 멈춤 — App.combat.hitStop) + 화면 흔들림
 *  판정 범위: 칸 칠하기는 지금 꺼 둠 (ZONES) — 대신 맞는 대상마다 화살표
 *  범례: 전투 화면 오른쪽 아래 (L 키로 접기)
 *  피해 숫자는 글자 그대로. 레이어는 #allyGrid 위 SVG 하나 (#arrowLayer) + 숫자용 #vfxLayer
 *  받음: combat:attack · combat:shot · combat:hit · combat:heal · combat:buff · combat:status · combat:skillfx · combat:dash · combat:spawn · combat:revive · combat:death · combat:start
 *  필요: App.combatView(px, cellPx, el) / 이 파일을 빼면 이펙트만 사라지고 전투는 그대로 */
(()=>{
  const $=App.$, NS='http://www.w3.org/2000/svg';
  // 색 = 속성 (RPG매니저처럼 채도는 한 톤 눌러 고급스럽게, 밝기는 높게 — 선 가운데 흰 심이 빛나는 느낌을 만듦)
  const ELEM={ phys:'#e6ebf3', fire:'#ff8a52', frost:'#6fd0ff', holy:'#ffd06a', dark:'#a985ff', time:'#ff7fc4', life:'#6fefa0' };
  const ELEM_NAME={ phys:'물리', fire:'화염', frost:'냉기', holy:'신성', dark:'암흑', time:'시간', life:'생명 (회복)' };
  const elemOf=impact=>ELEM[impact==='hit'||!impact ? 'phys' : impact==='heal' ? 'life' : impact] || ELEM.phys;
  const elemOfF=f=>elemOf(f && f.atkDef && f.atkDef.impact);   // 버프 · 제어 · 소환은 시전자의 속성 색
  const COL={ dmg:ELEM.phys, heal:ELEM.life };
  const W={ basic:2.4, ranged:2.2, skill:4.4, crit:5.6, min:2, max:7 }; // 굵기 (1080p 기준 px) — 맞는 순간엔 피해량으로 min~max
  const amountW=(amt, f)=>W.min+(W.max-W.min)*Math.max(0, Math.min(1, amt/Math.max(1, (f && f.maxHp || 1)*0.25)));
  const ALLY_DOWN='#ff6b6b';                                  // 아군이 쓰러질 때 터짐 색
  const HEADP={ none:0, hollow:1, round:2, chev:3, tri:4, chev2:5, x:6 };  // 머리 우선순위 (합칠 때 높은 쪽이 이김)
  const tint=(hex, t)=>{ const n=parseInt(hex.slice(1),16), m=c=>Math.round(c+(255-c)*t); return `rgb(${m(n>>16&255)},${m(n>>8&255)},${m(n&255)})`; }; // 흰색 쪽으로 섞기 (선 심)
  const MINW=1.8;                                             // 최소 굵기(px) — 작은 화면에서도 보이게
  App.injectCSS(`
#arrowLayer{position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;pointer-events:none;z-index:5}
#arrowLayer,#arrowLayer *{shape-rendering:crispEdges} /* 픽셀 화풍: 선 가장자리를 부드럽게 섞지 않음 */
#vfxLayer{position:absolute;inset:0;pointer-events:none;z-index:6;overflow:visible}
.vfx{position:absolute;left:0;top:0;pointer-events:none;will-change:transform,opacity}
.vfx.num{text-align:center;font:24px/36px "Galmuri11","Galmuri9","Segoe UI",sans-serif;-webkit-font-smoothing:none;color:#fff;text-shadow:2px 0 0 #12101c,-2px 0 0 #12101c,0 2px 0 #12101c,0 -2px 0 #12101c,2px 2px 0 #12101c,-2px 2px 0 #12101c,2px -2px 0 #12101c,-2px -2px 0 #12101c;white-space:nowrap}
.vfx.num.crit{font-size:36px;color:#ffd84a}
.vfx.num.heal{color:#7dffb0}
.vfx.num.dot{font-size:18px;color:#ffae6a}
#arrowLegend{position:absolute;right:1.5%;bottom:1.5%;z-index:7;background:rgba(8,12,18,.82);border:1px solid #3a4658;border-radius:10px;padding:8px 10px;font:600 12px/1.25 sans-serif;color:#d5dde8;pointer-events:auto}
#arrowLegend b{display:block;font-size:12px;color:#fff;margin-bottom:4px;cursor:pointer}
#arrowLegend.min .rows{display:none}
#arrowLegend .row{display:flex;align-items:center;gap:6px;white-space:nowrap}
#arrowLegend .row svg{width:42px;height:14px;flex:none}
#arrowLegend .sec{margin-top:5px;color:#8fa0b6;font-size:11px}
#arrowLegend .sw{display:grid;grid-template-columns:1fr 1fr;gap:2px 8px;margin-top:2px}
#arrowLegend .sw span{display:flex;align-items:center;gap:5px;white-space:nowrap}
#arrowLegend .sw i{width:14px;height:4px;border-radius:2px;flex:none}`);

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

  // ---------------- 화살표 하나 (선 다발) ----------------
  //  a, b: 칸 좌표 {x,y} (전투원이면 합치기 가능) · o: { color, w, n(선 개수), glowColor, style:'solid'|'dash'|'wave'|'zig'|'trail', head:'tri'|'round'|'hollow'|'x'|'none',
  //         grow(ms), hold(ms), bend(휘는 정도 — 길이 대비, 기본 0.18 · 부호는 번갈아), end:{ring:반지름(칸)}, launch(발사 막대, 기본 켬), trimS · trimE(칸), basic }
  //  선 다발: n줄이 시전자와 대상에서 모이고 가운데서 벌어짐 (줄마다 휘는 정도가 조금씩 다름)
  const live=new Set(); let raf=0, flip=0;
  const byPair=new Map(), bySrc=new Map();   // 합치기용: '시전자>대상' → 화살표 · 시전자 → 마지막 기본 공격 화살표
  const keyOf=(a,b)=>(a && a.id!=null && b && b.id!=null) ? a.id+'>'+b.id : null;
  const SPREAD=0.085;                        // 다발 줄 사이 벌어짐 (길이 대비)
  function makeHead(A){
    if(A.head){ A.head.remove(); A.head=null; } if(A.head2){ A.head2.remove(); A.head2=null; }
    const o=A.o, color=o.color, w=A.w, g=A.g;
    if(o.head==='x' || o.head==='chev' || o.head==='chev2'){ A.head=el('path', {fill:'none', stroke:o.head==='x' ? color : tint(color, 0.35), 'stroke-width':Math.max(2, w*(o.head==='x'?0.9:0.8)), 'stroke-linecap':'round', 'stroke-linejoin':'round'}); g.appendChild(A.head); }
    else if(o.head && o.head!=='none'){ A.head=el(o.head==='round' ? 'circle' : 'polygon', o.head==='hollow' ? {fill:'none', stroke:color, 'stroke-width':Math.max(1.5, w*0.6), 'stroke-linejoin':'round'} : {fill:color}); g.appendChild(A.head); }
    if(o.head==='tri2'){ A.head2=el('polygon', {fill:color}); g.appendChild(A.head2); }
  }
  // 줄들 만들기 (개수 · 굵기 · 색 · 선 결이 바뀌면 다시)
  function buildStrands(A){
    for(const s of (A.strands||[])){ s.glow.remove(); s.main && s.main.remove(); s.core && s.core.remove(); }
    const o=A.o, n=Math.max(1, o.n||1), w=A.w, dash=o.style==='dash' ? `${w*2.2} ${w*1.6}` : null, trail=o.style==='trail';
    const mk=(stroke, width, op)=>{ const p=el('path', {fill:'none', stroke, 'stroke-width':width, 'stroke-linecap':'round', 'stroke-linejoin':'round', opacity:op}); if(dash) p.setAttribute('stroke-dasharray', dash); A.g.insertBefore(p, A.head || null); return p; };
    const mx=(A.S.x+A.E.x)/2, my=(A.S.y+A.E.y)/2, nx=-A.uy, ny=A.ux;
    A.strands=[];
    for(let j=0;j<n;j++){
      const off=(A.bend + (j-(n-1)/2)*(o.spread??SPREAD)*A.L*A.sg);
      const C={x:mx+nx*off, y:my+ny*off}, sw=j===Math.floor((n-1)/2) ? w : w*0.78; // 가운데 줄이 가장 굵음
      A.strands.push({C, j, glow:mk(o.glowColor || o.color, sw*(o.glowColor?3.0:2.8), o.glowColor?0.4:0.3), main:trail ? null : mk(o.color, sw, 1),
        core:trail || sw<2.6 ? null : mk(tint(o.color, 0.7), sw*0.38, 0.95)});  // 가운데 밝은 심 (굵은 선만)
    }
    A.C=A.strands[Math.floor((n-1)/2)].C;  // 머리 방향은 가운데 줄 기준
  }
  function arrow(a, b, o={}){
    const L0=ensure(); if(!L0 || !a || !b) return null;
    // 한 행동 = 화살표 하나: 같은 시전자 → 같은 대상의 화살표가 아직 떠 있으면 기존 화살표를 올림
    const key=keyOf(a,b), old=key && byPair.get(key);
    if(old && live.has(old) && performance.now()-old.t0 < old.grow+old.hold+ms(60) && !o.fresh){ upgrade(old, o); return old; }
    if(live.size>120) return null; // 한꺼번에 너무 많으면 건너뜀
    const P=q=>V().px(q.x, q.y), A=P(a), B0=P(b), dx=B0.x-A.x, dy=B0.y-A.y, len=Math.hypot(dx,dy)||1, ux=dx/len, uy=dy/len;
    const cs=V().cellPx(), trimS=(o.trimS??0.25)*cs, trimE=(o.trimE??0.28)*cs;
    const S={x:A.x+ux*trimS, y:A.y+uy*trimS}, E={x:B0.x-ux*trimE, y:B0.y-uy*trimE};
    const L=Math.hypot(E.x-S.x, E.y-S.y), sg=(o.side==='enemy'?-1:1)*((flip++)%2?1:-1);
    o={...o, color:o.color||COL.dmg};
    const w=Math.max(MINW, (o.w||W.basic)*k()), glowColor=o.glowColor || o.color;  // 빛은 선 자기 색 (진영 표시 없음 — 방향으로 이미 보임)
    const g=el('g', {opacity:1}); L0.appendChild(g);
    const A2={S, E, L, ux, uy, sg, bend:(o.bend??0.18)*L*sg, w, o, g, head:null, head2:null, ring:null, t0:performance.now(), grow:ms(o.grow??60), hold:ms(o.hold??220), fade:ms(o.fade??180), key, src:a, seed:Math.random()*10};
    makeHead(A2); buildStrands(A2);
    if(o.end && o.end.ring){ A2.ring=el('circle', {fill:'none', stroke:o.color, 'stroke-width':Math.max(1.5, w*0.7), 'stroke-dasharray':`${5*k()} ${4*k()}`, opacity:0}); g.insertBefore(A2.ring, g.firstChild); }
    if(o.launch!==false){ const cw=cs*0.62, bx=A.x-cw/2, by=A.y+cs*0.36, hgt=Math.max(3, 3*k());
      const bg=el('rect', {x:bx-4, y:by-3, width:cw+8, height:hgt+6, rx:4, fill:glowColor, opacity:0.35}), bar=el('rect', {x:bx, y:by, width:cw, height:hgt, rx:2, fill:o.color, opacity:0.95});
      L0.appendChild(bg); L0.appendChild(bar); fade(bg, 260, 0.35); fade(bar, 260, 0.95); }
    // 같은 시전자의 새 기본 공격 → 이전 기본 공격 화살표는 바로 사라지기 시작 (공속 빠른 유닛이 화면을 덮지 않게)
    if(o.basic && a.id!=null){ const prev=bySrc.get(a.id); if(prev && live.has(prev) && prev!==A2) prev.hold=Math.min(prev.hold, Math.max(0, performance.now()-prev.t0-prev.grow)); bySrc.set(a.id, A2); }
    if(key) byPair.set(key, A2);
    live.add(A2); if(!raf) raf=requestAnimationFrame(tick);
    return A2;
  }
  // 올리기: 굵기 · 개수는 큰 쪽, 머리는 우선순위 높은 쪽(그 행동의 색으로), 선 결은 우선순위 높은 쪽 (물결 · 점선 > 지그재그 > 실선), 머무는 시간은 늘림
  const STYLEP={ solid:0, trail:0, zig:1, dash:2, wave:2 };
  function upgrade(A, p){
    let rebuild=false;
    const nw=Math.max(MINW, (p.w||0)*k()); if(nw>A.w){ A.w=nw; rebuild=true; }
    if((p.n||1)>(A.o.n||1)){ A.o.n=p.n; rebuild=true; }
    if(p.glowColor){ A.o.glowColor=p.glowColor; rebuild=true; }
    if((HEADP[p.head]??-1) > (HEADP[A.o.head]??-1)){ A.o.head=p.head; if(p.color) A.o.color=p.color; rebuild=true; }
    if(p.style && (STYLEP[p.style]??0) > (STYLEP[A.o.style||'solid']??0)){ A.o.style=p.style; if(p.amp) A.o.amp=p.amp; rebuild=true; }
    if(p.end && p.end.ring && !A.ring){ A.o.end=p.end; A.ring=el('circle', {fill:'none', stroke:A.o.color, 'stroke-width':Math.max(1.5, A.w*0.7), 'stroke-dasharray':`${5*k()} ${4*k()}`, opacity:0}); A.g.insertBefore(A.ring, A.g.firstChild); }
    if(rebuild){ makeHead(A); buildStrands(A); }
    const shown=performance.now()-A.t0-A.grow; A.hold=Math.max(A.hold, ms(p.hold??220)+(shown>0?shown:0));
  }
  const bez=(A,C,t)=>{ const u=1-t; return {x:u*u*A.S.x+2*u*t*C.x+t*t*A.E.x, y:u*u*A.S.y+2*u*t*C.y+t*t*A.E.y}; };
  const tan=(A,C,t)=>{ const x=2*(1-t)*(C.x-A.S.x)+2*t*(A.E.x-C.x), y=2*(1-t)*(C.y-A.S.y)+2*t*(A.E.y-C.y), l=Math.hypot(x,y)||1; return {x:x/l, y:y/l}; };
  // 곡선의 s0 ~ t 구간 (꼬리 s0, 머리 t) — 물결 · 지그재그는 곡선의 법선 방향으로. 지그재그는 매 프레임 떨림(번쩍이는 기운)
  function pathD(A, C, s0, t, j, now){
    const st=A.o.style, zig=st==='zig', span=Math.max(0.001, t-s0), n=zig ? Math.max(3, Math.round(A.L*span/(8*k()))) : Math.max(4, Math.round(A.L*span/(st==='wave'?5*k():10*k()))), amp=(A.o.amp||3)*k(); let d='';
    for(let i=0;i<=n;i++){ const f=s0+span*i/n, p=bez(A,C,f); let x=p.x, y=p.y;
      if(st==='wave' && i<n){ const tg=tan(A,C,f), s=Math.sin(f*A.L/(12*k())*Math.PI*2+j)*amp; x+=-tg.y*s; y+=tg.x*s; }
      if(zig && i>0 && i<n){ const tg=tan(A,C,f), s=(i%2?1:-1)*amp*(1.25+0.55*Math.sin(now*0.045+i*1.7+j*2.3+A.seed)); x+=-tg.y*s; y+=tg.x*s; }
      d+=(i?'L':'M')+x.toFixed(1)+','+y.toFixed(1); }
    return d;
  }
  function tick(now){
    for(const A of live){
      const el_=now-A.t0, t=Math.min(1, el_/Math.max(1, A.grow)), e=1-Math.pow(1-t, 3);
      const after=el_-A.grow, r=after>A.hold ? Math.min(1, (after-A.hold)/A.fade) : 0, s0=r*r*0.92; // 사라질 때 꼬리가 대상 쪽으로 빨려 들어감
      for(const s of A.strands){ const d=pathD(A, s.C, s0, Math.max(s0+0.02, e), s.j, now); s.glow.setAttribute('d', d); if(s.main) s.main.setAttribute('d', d); if(s.core) s.core.setAttribute('d', d); }
      if(A.head){ const p=bez(A, A.C, e), tg=tan(A, A.C, e), hl=Math.max(A.w*3, 8*k()), hw=Math.max(A.w*1.7, 4.5*k())*(1+0.25*((A.o.n||1)-1)), nx=-tg.y, ny=tg.x;
        if(A.o.head==='round'){ A.head.setAttribute('cx', p.x); A.head.setAttribute('cy', p.y); A.head.setAttribute('r', Math.max(A.w*1.3, 3.5*k())); }
        else if(A.o.head==='chev' || A.o.head==='chev2'){ const ch=(px,py)=>{ const bx=px-tg.x*hl*0.85, by=py-tg.y*hl*0.85; return `M${bx+nx*hw},${by+ny*hw} L${px},${py} L${bx-nx*hw},${by-ny*hw}`; };
          A.head.setAttribute('d', ch(p.x, p.y)+(A.o.head==='chev2' ? ' '+ch(p.x-tg.x*hl*0.6, p.y-tg.y*hl*0.6) : '')); }
        else if(A.o.head==='x'){ const c=Math.max(A.w*1.8, 6*k()); A.head.setAttribute('d', `M${p.x-c},${p.y-c} L${p.x+c},${p.y+c} M${p.x+c},${p.y-c} L${p.x-c},${p.y+c}`); }
        else { const tri=(px,py)=>{ const b2x=px-tg.x*hl, b2y=py-tg.y*hl; return `${px+tg.x*1.5},${py+tg.y*1.5} ${b2x+nx*hw},${b2y+ny*hw} ${b2x+tg.x*hl*0.3},${b2y+tg.y*hl*0.3} ${b2x-nx*hw},${b2y-ny*hw}`; };
          A.head.setAttribute('points', tri(p.x, p.y)); if(A.head2) A.head2.setAttribute('points', tri(p.x-tg.x*hl*0.85, p.y-tg.y*hl*0.85)); } }
      if(t>=1){
        if(A.ring){ const R=A.o.end.ring*V().cellPx(), f=Math.min(1, after/ms(140)); A.ring.setAttribute('cx', A.E.x); A.ring.setAttribute('cy', A.E.y); A.ring.setAttribute('r', R*(0.4+0.6*f)); A.ring.setAttribute('opacity', 1); }
        if(after>A.hold){ A.g.setAttribute('opacity', 1-r*r); if(r>=1){ A.g.remove(); live.delete(A); if(A.key && byPair.get(A.key)===A) byPair.delete(A.key); } }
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
  //  power: 1 = 일반 · 2 = 스킬 · 3 = 치명타 / o: { ratio(피해 ÷ 최대 체력), melee, splash }
  //  층: ① 맞은 카드 흔들림(밀림 → 감쇠 진동) + 하얀 번쩍임 + 찌그러짐 ② 베인 자국(근접) · 꿰뚫린 자국(원거리) ③ 불꽃 · 충격파
  //      ④ 히트스톱(일반 공격도 아주 짧게) ⑤ 화면 흔들림 · 번쩍임 (스킬 · 치명타)
  function shakeObj(dst, ux, uy, power, ratio, splash){
    const card=V().el && V().el(dst), body=card && card.querySelector('.body'); if(!body || !body.animate) return;
    const cs=V().cellPx(), A=cs*Math.min(0.2, (splash ? 0.03 : 0.05+0.025*power) + 0.25*ratio), nx=-uy, ny=ux;  // 세게 · 많이 맞을수록 크게
    const kf=[1, -0.62, 0.4, -0.24, 0.12, -0.05, 0].map((m, i)=>{ const j=(i%2?-1:1)*0.35*m;  // 진행 방향으로 감쇠 진동 + 옆으로 조금 떨림
      const sq=i===1 ? 1-0.05*power-0.3*ratio : 1;                                                 // 맞는 순간 찌그러짐
      return {transform:`translate(${(ux*m+nx*j)*A}px,${(uy*m+ny*j)*A}px) scale(${Math.max(0.82, sq)})`, offset:i===0?0.12:0.12+i*(0.88/6)}; });
    body.animate([{transform:'none', offset:0}, ...kf], {duration:ms(splash ? 200 : 240+70*power), easing:'linear', composite:'add'});
    body.animate([{filter:`brightness(${splash?1.6:2.2+0.4*power}) saturate(.35)`},{filter:'brightness(1) saturate(1)'}], {duration:ms(splash ? 90 : 110+40*power), easing:'ease-out'});
  }
  function scar(c, ux, uy, color, power, melee){ // 베인 자국(근접: 진행 방향을 가로지르는 사선) · 꿰뚫린 자국(원거리: 진행 방향으로 짧게 관통)
    const L0=ensure(), cs=V().cellPx(), a=Math.atan2(uy, ux)+(melee ? Math.PI/2.6 : 0), dx=Math.cos(a), dy=Math.sin(a), half=cs*(melee ? 0.34+0.08*power : 0.26+0.06*power);
    const mk=(w, col, op)=>{ const ln=el('line', {x1:c.x-dx*half, y1:c.y-dy*half, x2:c.x+dx*half, y2:c.y+dy*half, stroke:col, 'stroke-width':w, 'stroke-linecap':'round', opacity:op, 'stroke-dasharray':half*2, 'stroke-dashoffset':half*2}); L0.appendChild(ln); return ln; };
    const g=mk((3.5+2*power)*k(), color, 0.55), m=mk((1.6+0.9*power)*k(), '#ffffff', 1);
    for(const e of [g, m]){ if(!e.animate){ setTimeout(()=>e.remove(), 220); continue; }
      e.animate([{strokeDashoffset:half*2, opacity:+e.getAttribute('opacity')},{strokeDashoffset:0, opacity:+e.getAttribute('opacity'), offset:0.3},{strokeDashoffset:-half*2, opacity:0}], {duration:ms(180+50*power), easing:'ease-out', fill:'forwards'}).onfinish=()=>e.remove(); }
  }
  function impact(src, dst, color, power, o={}){
    const L0=ensure(); if(!L0 || !dst) return;
    const ratio=Math.min(1, o.ratio||0), splash=!!o.splash, many=L0.childElementCount>300; // 요소가 너무 많으면 불꽃은 건너뜀
    const c=V().px(dst.x, dst.y), cs=V().cellPx(), dx=src ? dst.x-src.x : 1, dy=src ? dst.y-src.y : 0, l=Math.hypot(dx,dy)||1, ux=dx/l, uy=dy/l;
    shakeObj(dst, ux, uy, power, ratio, splash);
    if(splash && power<2){ if(!many) scar(c, ux, uy, color, 0.5, o.melee); return; }  // 광역 주변 대상: 흔들림 + 작은 자국만
    if(!many) scar(c, ux, uy, color, power, o.melee);
    // 불꽃: 화살표 진행 방향으로 쏠린 짧은 선들 + 하얀 번쩍임
    const n=5+power*3, R0=cs*0.08, R1=cs*(0.26+0.14*power+0.3*ratio), wd=(1.3+power*0.8)*k();
    for(let i=0;i<(many?0:n);i++){
      const a=Math.atan2(uy,ux)+(i/n-0.5)*Math.PI*(power>=3?2:1.3)+(Math.random()-.5)*0.4, cx=Math.cos(a), cy=Math.sin(a), r1=R1*(0.55+Math.random()*0.5);
      const ln=el('line', {x1:c.x+cx*R0, y1:c.y+cy*R0, x2:c.x+cx*R0, y2:c.y+cy*R0, stroke:i%3===0?'#ffffff':color, 'stroke-width':wd, 'stroke-linecap':'round'}); L0.appendChild(ln);
      if(ln.animate){ ln.animate([{x2:c.x+cx*R0, y2:c.y+cy*R0, opacity:1},{x2:c.x+cx*r1, y2:c.y+cy*r1, x1:c.x+cx*r1*0.6, y1:c.y+cy*r1*0.6, opacity:0}], {duration:ms(150+power*55), easing:'cubic-bezier(.1,.8,.3,1)', fill:'forwards'}).onfinish=()=>ln.remove(); } else setTimeout(()=>ln.remove(), 200);
    }
    const fl=el('circle', {cx:c.x, cy:c.y, r:cs*(0.12+0.07*power), fill:'#ffffff', opacity:0.95}); if(!many) L0.appendChild(fl);
    if(many){} else if(fl.animate) fl.animate([{r:cs*0.1, opacity:1},{r:cs*(0.22+0.1*power+0.15*ratio), opacity:0}], {duration:ms(100+power*35), easing:'ease-out', fill:'forwards'}).onfinish=()=>fl.remove(); else setTimeout(()=>fl.remove(), 150);
    // 충격파 (스킬 · 치명타 · 큰 한 방): 맞은 자리에서 퍼지는 고리
    if((power>=2 || ratio>0.15) && !many){ const sw=(power>=3?4.5:3)*k(), rg=el('circle', {cx:c.x, cy:c.y, r:cs*0.15, fill:'none', stroke:power>=3?'#ffffff':color, 'stroke-width':sw, opacity:0.9}); L0.appendChild(rg);
      if(rg.animate) rg.animate([{r:cs*0.15, opacity:0.95, strokeWidth:sw},{r:cs*(power>=3?0.8:0.58), opacity:0, strokeWidth:0.5}], {duration:ms(power>=3?320:250), easing:'cubic-bezier(.2,.8,.3,1)', fill:'forwards'}).onfinish=()=>rg.remove(); else setTimeout(()=>rg.remove(), 260); }
    if(power>=3) screenFlash(0.2, 130); else if(power===2) screenFlash(0.07, 90);
    // 히트스톱: 일반 공격도 아주 짧게 (손맛) · 스킬 · 치명타는 길게 — 큰 한 방이면 더
    if(App.combat.hitStop) App.combat.hitStop((power>=3 ? 95 : power===2 ? 60 : 22) + Math.round(40*ratio));
    if(power>=3) App.shake($('battle'), 7, 0.24); else if(power===2) App.shake($('battle'), 3.5, 0.16); else if(ratio>0.12) App.shake($('battle'), 2, 0.1);
  }
  function screenFlash(op, dur){ const b=$('battle'); if(!b) return; let f=$('arrowFlash');
    if(!f){ f=document.createElement('div'); f.id='arrowFlash'; Object.assign(f.style,{position:'absolute', inset:'0', background:'#fff', pointerEvents:'none', zIndex:8, opacity:0, mixBlendMode:'screen'}); b.appendChild(f); }
    if(f.animate) f.animate([{opacity:op},{opacity:0}], {duration:ms(dur), easing:'ease-out'}); }
  // 처치: 카드 자리에서 크게 터짐 (적을 쓰러뜨리면 더 크게 + 히트스톱)
  function killBurst(f){
    const L0=ensure(); if(!L0) return; const c=V().px(f.x, f.y), cs=V().cellPx()*f.w, enemy=f.side==='enemy', col=enemy ? '#ffffff' : ALLY_DOWN;
    const n=enemy?12:8;
    for(let i=0;i<n;i++){ const a=i/n*Math.PI*2+0.2, r1=cs*(0.45+0.15*(i%2)), ln=el('line', {x1:c.x, y1:c.y, x2:c.x, y2:c.y, stroke:i%2?col:'#ffd27a', 'stroke-width':2.4*k(), 'stroke-linecap':'round'}); L0.appendChild(ln);
      if(ln.animate) ln.animate([{x2:c.x, y2:c.y, opacity:1},{x1:c.x+Math.cos(a)*r1*0.5, y1:c.y+Math.sin(a)*r1*0.5, x2:c.x+Math.cos(a)*r1, y2:c.y+Math.sin(a)*r1, opacity:0}], {duration:ms(320), easing:'ease-out', fill:'forwards'}).onfinish=()=>ln.remove(); else setTimeout(()=>ln.remove(), 320); }
    const rg=el('circle', {cx:c.x, cy:c.y, r:cs*0.2, fill:'none', stroke:col, 'stroke-width':4*k()}); L0.appendChild(rg);
    if(rg.animate) rg.animate([{r:cs*0.2, opacity:1},{r:cs*0.85, opacity:0, strokeWidth:0.5}], {duration:ms(380), easing:'cubic-bezier(.2,.8,.3,1)', fill:'forwards'}).onfinish=()=>rg.remove(); else setTimeout(()=>rg.remove(), 380);
    if(enemy){ if(App.combat.hitStop) App.combat.hitStop(f.ref && f.ref.epic ? 140 : 55); App.shake($('battle'), f.ref && f.ref.epic ? 12 : 4, f.ref && f.ref.epic ? 0.5 : 0.18); if(f.ref && f.ref.epic) screenFlash(0.3, 260); }
  }
  // 피해 숫자 (글자) — 치명타는 크게 튀어오름
  function num(x, y, text, cls){
    ensure(); if(!numL) return; const jx=(Math.random()-.5)*0.4, c=V().px(x+jx, y-0.35);
    const e=document.createElement('div'); e.className='vfx num '+(cls||''); e.textContent=text; e.style.width='120px'; e.style.height='36px';
    numL.appendChild(e); const base=`translate(${c.x-60}px,${c.y-18}px)`, big=cls==='crit';
    if(!e.animate){ setTimeout(()=>e.remove(), 700); return; }
    const p0=big ? 2.2 : 1.55, j=big ? 5 : 0;  // 튀어나와 눌림 → 떠오름 (치명타는 덜덜 떨림)
    e.animate([{transform:base+` scale(${p0*0.6})`,opacity:0},{transform:base+` scale(${p0})`,opacity:1,offset:.08},{transform:base+` translate(${j}px,-6px) scale(0.92)`,offset:.16},{transform:base+` translate(${-j}px,-9px) scale(1.04)`,offset:.22},
      {transform:base+' translateY(-12px) scale(1)',opacity:1,offset:.5},{transform:base+' translateY(-36px) scale(.9)',opacity:0}], {duration:ms(big?950:720), easing:'ease-out', fill:'forwards'}).onfinish=()=>e.remove();
  }

  // ---------------- 전투 이벤트 → 화살표 ----------------
  // 추가 효과 = 선 결 (둔화 → 물결 · 화상 → 점선 · 그 밖 실선) · 색 = 속성
  const styleOf=atk=>atk.slow ? 'wave' : atk.burn ? 'dash' : 'solid';
  const onOf=id=>{ const a=id && App.abilities && App.abilities.get(id); return a ? (a.def||a).on : null; };  // 'attack' = 강화 평타 · 'cast' = 스킬
  // 일반 평타: > 1줄 — 근접은 칠 때 바로 · 원거리는 쏠 때 (관통은 거의 곧게)
  //  광역 평타: 엔진이 쏘는(치는) 순간 정한 피격 대상(splashTargets)마다 화살표 — 범위 원 대신 '누가 맞는지'를 직접 가리킴
  const splashArrows=(src, list, atk, grow)=>{ for(const o of (list||[])) arrow(src, o, {color:elemOf(atk.impact), w:W.min, side:src.side, style:styleOf(atk), head:'chev', grow, bend:0.14, launch:false}); };
  App.on('combat:attack', ({src, dst, atk, splashTargets})=>{
    if(!dst || atk.kind!=='melee') return;
    arrow(src, dst, {color:elemOf(atk.impact), w:W.basic, side:src.side, style:styleOf(atk), head:'chev', grow:50, bend:0.1, basic:true});
    splashArrows(src, splashTargets, atk, 60);
  });
  App.on('combat:shot', ({src, dst, from, to, dur, atk, splashTargets})=>{
    // 대상이 있으면 시전자 → 대상 (나중에 치명타가 이 화살표를 올림) · 관통은 대상 없이 쏜 자리 → 끝 자리
    arrow(src && dst ? src : from, src && dst ? dst : to, {color:elemOf(atk.impact), w:W.ranged, side:src?src.side:'ally', style:styleOf(atk), head:'chev', basic:true, grow:Math.min(140, Math.max(50, dur*500)),
      bend:atk.pierce?0.03:0.2, trimE:atk.pierce?0:0.28, hold:atk.splash?260:220});
    if(src) splashArrows(src, splashTargets, atk, Math.min(160, Math.max(60, dur*600)));
  });
  // 맞는 순간: 같은 화살표를 '올림' — 공격 타입(줄 · 결 · 머리) · 굵기 = 피해량 · 그리고 타격감
  //  일반 > 1줄 실선 · 강화 평타 ▶ 2줄 실선 · 스킬 ▶ 2줄 번개 · 치명타 >> 3줄 번개 + 하얀 빛
  App.on('combat:hit', ({src, dst, dmg, crit, atk, splash, dot, ability, guard})=>{
    if(dot){ num(dst.x, dst.y, dmg, 'dot'); return; }
    const on=atk.fromSkill ? onOf(ability) : null, skill=on==='cast' || (atk.fromSkill && on!=='attack'), empow=on==='attack', boss=!!(src && src.ref && src.ref.epic);
    const tier=crit ? 3 : (skill || empow) ? 2 : 1, power=crit ? 3 : (skill || boss) ? 2 : 1, color=elemOf(atk.impact);
    if(src && src!==dst && !guard){  // 광역 · 스킬로 맞은 대상도 모두 화살표 (미리 그려졌으면 그 화살표를 올림) · 지켜 주기로 대신 맞은 건 빼고
      const base=styleOf(atk), style=base!=='solid' ? base : ((crit || skill) ? 'zig' : 'solid');
      arrow(src, dst, {color, w:amountW(dmg, dst), n:tier, style, amp:crit?3.6:3, side:src.side, head:crit?'chev2':(skill||empow)?'tri':'chev', glowColor:crit?'#ffffff':undefined,
        grow:skill?70:45, hold:crit?300:260, bend:skill?0.12:0.1, launch:skill||empow});
    }
    impact(src, dst, color, splash && !skill ? 1 : power, {ratio:dmg/Math.max(1, dst.maxHp), melee:atk.kind==='melee' || (src && Math.hypot(dst.x-src.x, dst.y-src.y)<1.6), splash:splash && !skill});
    num(dst.x, dst.y, crit?dmg+'!':dmg, crit?'crit':'');
  });
  // 회복: 생명 초록 ○ (자기 자신이면 몸 둘레 원)
  App.on('combat:heal', ({src, dst, amt, revive, maxHpUp})=>{
    if(maxHpUp) return;
    if(!src || src===dst){ if(amt >= dst.maxHp*0.05 || revive) selfRing(dst, COL.heal); } else arrow(src, dst, {color:COL.heal, w:amountW(amt, dst), n:2, side:src.side, head:'round', grow:70, hold:260});
    num(dst.x, dst.y, '+'+amt, 'heal');
  });
  // 강화·보호: ◇ 시전자 속성 색 (자기 자신이면 원)
  App.on('combat:buff', ({dst, buff})=>{ const s=buff && buff.src, c=elemOfF(s||dst);
    if(!s || s===dst) selfRing(dst, c); else arrow(s, dst, {color:c, w:W.basic, n:2, side:s.side, head:'hollow', grow:90, hold:280}); });
  // 상태 이상: 기절 · 에어본 = ✕ 제어 · 지켜 주기 = ◇ 보호 · 둔화(스킬로 건 것) = 물결 — 모두 시전자 속성 색
  App.on('combat:status', ({dst, key, on, src, refresh})=>{
    if(!on || refresh) return; const c=elemOfF(src);
    if(key==='stun' && src && src!==dst) arrow(src, dst, {color:c, w:W.skill-1, n:2, side:src.side, head:'x', grow:70, hold:320});
    else if(key==='slow' && src && src!==dst) arrow(src, dst, {color:c, w:W.ranged, side:src.side, style:'wave', head:'none', grow:80, hold:220, amp:2.6, launch:false});
    else if(key==='guard' && src && src!==dst) arrow(src, dst, {color:c, w:W.ranged, side:src.side, head:'hollow', grow:120, hold:500, launch:false});
    else if(key==='airborne') arrow({x:dst.x, y:dst.y+0.15}, {x:dst.x, y:dst.y-0.75}, {color:c, w:W.basic, bend:0, head:'x', grow:80, hold:260, trimS:0, trimE:0, launch:false});
  });
  // 어빌리티 연출 — 범위 스킬도 범위 이펙트(칸 칠하기) 없이, 미리 정해진 피격 대상(targets)마다 시전자에서 화살표
  //  피해 · 회복 · 강화 · 제어 화살표는 각 이벤트에서도 그려지고, 같은 시전자 → 대상이면 하나로 합쳐짐 (먼저 그린 것을 올림)
  //  ZONES = true 로 바꾸면 예전처럼 판정 범위도 칠함 (지금은 끔 — 실험)
  const ZONES=false, zone=(...a)=>{ if(ZONES) zoneFor(...a); };
  const fan=(e, o)=>{ const {src, targets}=e; if(!src) return; for(const t of (targets||[])) if(t && t!==src && t.alive!==false) arrow(src, t, {side:src.side, n:2, w:W.skill, grow:80, hold:300, launch:true, ...o}); };
  const SFX={
    whirlwind:e=>{ const c=elemOfF(e.src); zone(e, c, 700); fan(e, {color:c, head:'x', bend:0.04, grow:120}); },                                // 제어(에어본) — 길 위의 적마다 ✕
    meteor:e=>{ const d=(e.delay||0.7)*1000; zone(e, ELEM.fire, d+450, d); fan(e, {color:ELEM.fire, style:'zig', amp:3.6, head:'tri', grow:d, hold:220}); }, // 떨어지기까지 화살표가 천천히 뻗어 닿는 순간 폭발
    blast:e=>{ const c=elemOfF(e.src); zone(e, c, 650); fan(e, {color:c, style:c===ELEM.fire ? 'dash' : 'zig', head:'tri'}); },                    // 화염 폭발 = 화상 점선 · 퇴마 = 번개
    frost:e=>{ zone(e, ELEM.frost, 650); fan(e, {color:ELEM.frost, style:'wave', head:'tri'}); },                                                   // 둔화 물결
    slash3:e=>{ const c=elemOfF(e.src); zone(e, c, 450); fan(e, {color:c, style:'zig', head:'tri'}); },
    volley:e=>fan(e, {color:elemOfF(e.src), style:'zig', head:'tri'}),
    holyheal:e=>{ zone(e, COL.heal, 650); fan(e, {color:COL.heal, head:'round'}); },
    guardup:e=>{ const c=elemOfF(e.src); zone(e, c, 800); fan(e, {color:c, head:'hollow', w:W.ranged}); },
    timewarp:e=>fan(e, {color:elemOfF(e.src), head:'hollow', w:W.basic, grow:90, hold:320}),                                                      // 마나 주기 = 강화
    rally:e=>{ const c=elemOfF(e.src); selfRing(e.src, c); zone(e, c, 700); fan(e, {color:c, head:'hollow', w:W.basic}); },
  };
  App.on('combat:skillfx', e=>{ const fn=SFX[e.fx]; if(fn) fn(e); });
  // 돌진: 머리 없는 빛 자국 (이동 — 행동이 아님) · 소환: ◇ 시전자 속성 색
  App.on('combat:dash', ({f, from, to})=>arrow(from, to, {color:'#ffffff', w:W.skill, side:f.side, style:'trail', head:'none', grow:60, hold:200, trimS:0, trimE:0.1, launch:false, bend:0.05}));
  App.on('combat:spawn', ({f, src})=>{ if(src) arrow(src, f, {color:elemOfF(src), w:W.basic, side:src.side, head:'hollow', grow:90, hold:280}); });
  App.on('combat:revive', ({f})=>selfRing(f, COL.heal));
  App.on('combat:death', ({f})=>killBurst(f));
  App.on('combat:start', ()=>{ ensure(); if(svg) svg.innerHTML=''; if(numL) numL.innerHTML=''; live.clear(); });

  // ---------------- 범례 (전투 화면 오른쪽 아래 · L 키 / 제목 클릭으로 접기) ----------------
  function mini(o){ // 범례용 작은 화살표 SVG
    const c=o.color||COL.dmg, w=o.w||2, y=7, d=o.style==='wave' ? 'M2,7 Q6,3 10,7 T18,7 T26,7 T32,7' : o.style==='zig' ? 'M2,7 L8,3 L14,11 L20,3 L26,11 L32,7' : 'M2,7 L32,7';
    const dash=o.style==='dash' ? `stroke-dasharray="4 3"` : '';
    const head=o.head==='round' ? `<circle cx="35" cy="${y}" r="3.2" fill="${c}"/>` : o.head==='hollow' ? `<polygon points="40,7 33,3 35,7 33,11" fill="none" stroke="${c}" stroke-width="1.4"/>` :
      o.head==='x' ? `<path d="M32,3 L39,11 M39,3 L32,11" stroke="${c}" stroke-width="2" stroke-linecap="round"/>` : o.head==='none' ? '' :
      o.head==='chev' ? `<path d="M32,2.5 L40,7 L32,11.5" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>` :
      o.head==='chev2' ? `<path d="M34,2.5 L41,7 L34,11.5 M28,2.5 L35,7 L28,11.5" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>` :
      o.head==='tri2' ? `<polygon points="41,7 33,2.5 35,7 33,11.5" fill="${c}"/><polygon points="35,7 27,2.5 29,7 27,11.5" fill="${c}"/>` : `<polygon points="41,7 33,2.5 35,7 33,11.5" fill="${c}"/>`;
    const ring=o.ring ? `<circle cx="36" cy="7" r="5.5" fill="none" stroke="${c}" stroke-width="1.2" stroke-dasharray="2 2"/>` : '';
    const glow=o.glow ? `<path d="${d}" fill="none" stroke="${o.glow}" stroke-width="${w*3}" opacity=".45" stroke-linecap="round"/>` : '';
    const n=o.n||1, lines=[...Array(n).keys()].map(j=>{ const dy=(j-(n-1)/2)*3.2; return `<path d="${d}" transform="translate(0,${dy})" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" ${dash}/>`; }).join('');
    return `<svg viewBox="0 0 42 14">${ring}${glow}${lines}${head}</svg>`;
  }
  function legend(){
    const b=$('battle'); if(!b || $('arrowLegend')) return; // 전투 화면 오른쪽 아래 (픽셀 전장 밖) · 처음엔 접힌 채
    const row=(o, t)=>`<div class="row">${mini(o)}<span>${t}</span></div>`;
    const box=document.createElement('div'); box.id='arrowLegend'; box.className='min';
    const E=ELEM.phys;
    box.innerHTML=`<b title="L 키로 접기/펴기">화살표 읽는 법 ▾</b><div class="rows">
      <div class="sec">머리 · 줄 · 결 = 공격 타입</div>${row({head:'chev', color:E},'일반 평타')}${row({head:'tri', n:2, color:E},'강화 평타')}${row({head:'tri', n:2, style:'zig', color:E},'스킬')}${row({head:'chev2', n:3, style:'zig', color:E},'치명타')}
      ${row({head:'x', n:2, color:E},'제어 (기절 · 에어본)')}${row({head:'round', n:2, color:COL.heal},'회복')}${row({head:'hollow', n:2, color:E},'강화 · 보호')}
      <div class="sec">굵기 = 피해 · 회복량</div>${row({w:1.2},'적게')}${row({w:3.6},'많이')}
      <div class="sec">추가 효과</div>${row({style:'wave'},'둔화')}${row({style:'dash'},'화상')}<div class="row" style="color:#8fa0b6">광역 = 맞는 대상마다 화살표</div>
      <div class="sec">색 = 속성</div><div class="sw">${Object.keys(ELEM).map(k=>`<span><i style="background:${ELEM[k]};box-shadow:0 0 6px ${ELEM[k]}"></i>${ELEM_NAME[k]}</span>`).join('')}</div></div>`;
    b.appendChild(box);
    const tog=()=>box.classList.toggle('min'); box.querySelector('b').onclick=tog;
    addEventListener('keydown', e=>{ if((e.key==='l'||e.key==='L') && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) tog(); });
  }
  App.onBoot(()=>setTimeout(legend, 0));
  App.vfxArrow={ arrow, impact, zoneFor, zoneCells, zoneBand, COL, ELEM, W };
})();
