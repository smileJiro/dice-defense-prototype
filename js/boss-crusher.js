'use strict';
/* boss-crusher.js — 대지 분쇄자: 보스 주사위 연출 + 준비 단계 전조 (실험 exp/earth-crusher — docs/drafts/monsters-bosses.md 4.3)
 *  🎲 보스 주사위 = 빨간 주사위 (art/px/ui/die_red.png, 눈 1~6). 플레이어의 행 주사위와 같은 말(행)로 위협이 옴
 *  · 전조 (보드): 대지 분쇄자가 나오는 보스 스테이지의 준비 단계가 시작되면 빨간 주사위를 OMEN번 굴림
 *      → 눈 = 소환 보드 행(1~6) → 그 행이 붉게 깜박인 뒤 대기 노드 STRIKE개를 내려찍음 (균열, 이미 균열이면 구멍 — board-hazards.js strike)
 *      최종 보스라 전투 중 보드 피해는 의미가 없어서, 보드는 보스전 직전 마지막 소환을 흔듦
 *  · 전투 (전장): 어빌리티 crusher_slam (abilities.js 'slam' 효과)이 combat:charge {stage:'start', kind:'slam', row, face, dur}를 냄
 *      → 보스 위로 빨간 주사위가 굴러 그 줄에 멈추고, 그 줄에 붉은 장판(예고) · 보스는 두 팔을 듦(스킬 동작)
 *      stage:'break' (모으는 중 기절·에어본) → 장판이 걷히고 주사위가 부서짐 + '끊김!'   /  combat:slam → 번쩍 · 흔들림 · 맞은 적에 파편
 *  받음: game:stage · combat:charge · combat:slam · combat:end · game:run
 *  필요: App.hazards (board-hazards.js — 전조) · App.combatView · App.skillFx (없으면 전장 연출만 빠짐)
 *  이 파일을 빼면 전조가 없고, 전장 내려찍기는 판정만 남음 (연출 없음) */
(()=>{
  const $=App.$, OMEN=2, STRIKE=2, RED='#ff5a2a', INK='#1a1424';
  const spd=()=>App.combat ? App.combat.speed() : 1, ms=t=>t/spd();
  App.injectCSS(`
.bossDie{position:fixed;left:0;top:0;background:url(art/px/ui/die_red.png) 0 0/600% 100% no-repeat;image-rendering:pixelated;pointer-events:none;z-index:310}
.cfLayerDie{position:absolute;z-index:119}
#board .cell.rowWarn{animation:rowWarn .24s steps(1) infinite}
@keyframes rowWarn{0%{box-shadow:inset 0 0 0 var(--px,2px) ${INK},inset 0 0 0 calc(var(--px,2px) * 3) ${RED}}50%{box-shadow:none}}
.slamBreak{position:absolute;z-index:122;pointer-events:none;font-weight:900;color:#fff2b0;text-shadow:2px 0 ${INK},-2px 0 ${INK},0 2px ${INK},0 -2px ${INK};white-space:nowrap}`);

  // ---- 주사위 그림 ----
  const setFace=(el, n)=>{ el.style.backgroundPosition=`${(n-1)*20}% 0`; };
  // from → to 포물선으로 굴러감 (눈이 바뀌며 90도씩 돎) → face로 멈춤. done(el)
  function roll(el, from, to, face, T, done){
    const t0=performance.now(), lift=Math.max(40, Math.abs(to.x-from.x)*0.3), sz=parseFloat(el.style.width)||40; let last=-1;
    const tick=now=>{ if(!el.isConnected) return; const k=Math.min(1, (now-t0)/T), x=from.x+(to.x-from.x)*k, y=from.y+(to.y-from.y)*k-lift*Math.sin(Math.PI*k);
      const step=Math.floor(k*10); if(step!==last && k<1){ last=step; setFace(el, 1+Math.floor(Math.random()*6)); }
      el.style.transform=`translate(${Math.round(x-sz/2)}px,${Math.round(y-sz/2)}px) rotate(${k<1 ? (step%4)*90 : 0}deg)`;
      if(k<1) requestAnimationFrame(tick); else { setFace(el, face); done && done(el); } };
    requestAnimationFrame(tick);
  }
  function makeDie(parent, size, cls){ const el=document.createElement('div'); el.className='bossDie'+(cls?' '+cls:''); el.style.width=el.style.height=size+'px'; parent.appendChild(el); return el; }

  // ---- 전조: 보스 스테이지 준비 단계에 소환 보드를 내려찍음 ----
  const crusherIn=L=>!!L && [...(L.units||[]).map(u=>u[0]), ...(L.more||[]).flatMap(m=>Object.keys(m))].includes('crusher');
  let omenId=0;
  App.on('game:stage', ({stage})=>{
    if(!stage || stage.type!=='boss' || !crusherIn(stage.levelDef) || !App.hazards || !App.hazards.strike) return;
    const id=++omenId; setTimeout(()=>{ if(id===omenId) omen(id, OMEN); }, 1900); // 보스 배너가 지나간 뒤
  });
  App.on('game:run', ()=>{ omenId++; });
  function omen(id, left){
    if(id!==omenId || left<=0 || !App.board) return;
    const B=App.board, face=1+Math.floor(Math.random()*B.N), row=face-1;
    const g=App.battle && App.battle.grid && App.battle.grid(), gr=g && g.getBoundingClientRect();
    const first=B.el(row, 0), last=B.el(row, B.N-1); if(!first || !last) return;
    const a=first.getBoundingClientRect(), b=last.getBoundingClientRect(), to={x:(a.left+b.right)/2, y:a.top+a.height/2};
    const from=gr && gr.width ? {x:gr.right-30, y:gr.top+30} : {x:innerWidth*0.8, y:80};
    const die=makeDie(document.body, Math.round(Math.max(28, a.height*0.7)));
    if(left===OMEN) App.say(`<b style="color:${RED}">🎲 대지 분쇄자가 보스 주사위를 던집니다</b>`);
    roll(die, from, to, face, 750, ()=>{
      const cells=[...Array(B.N)].map((_,c)=>B.el(row, c)).filter(Boolean); cells.forEach(e=>e.classList.add('rowWarn'));
      setTimeout(()=>{
        cells.forEach(e=>e.classList.remove('rowWarn')); die.remove();
        if(id!==omenId) return;
        const hit=App.hazards.strike(row, STRIKE);
        if(App.shake) App.shake($('board'), 6, 0.25);
        const holes=hit.filter(p=>p.to==='hole').length, cracks=hit.length-holes;
        App.sayMore(` <b style="color:#ff8a2a">🪨 ${face}행 내려찍기 — ${[cracks?`균열 ${cracks}`:'', holes?`구멍 ${holes}`:''].filter(Boolean).join(' · ')||'빗나감'}</b>`);
        setTimeout(()=>omen(id, left-1), 450);
      }, 900);
    });
  }

  // ---- 전장: 대지 내려찍기 ----
  const live=new Map(); // 보스 id → {die, area}
  const V=()=>App.combatView;
  function clear(f){ const s=live.get(f.id); if(!s) return null; live.delete(f.id); return s; }
  App.on('combat:charge', e=>{
    if(e.kind!=='slam') return; const v=V(), layer=v && v.layer && v.layer(); if(!layer) return;
    if(e.stage==='start'){
      const cols=(App.battle && App.battle.dims && App.battle.dims().cols) || 11, list=[...Array(cols)].map((_,c)=>({c, r:e.row}));
      const area=App.skillFx ? App.skillFx.area(list, RED, ms(e.dur*1000)) : null;
      const el=v.el && v.el(e.f); if(el && el._spr && App.sprites) App.sprites.play(el._spr, 'skill', 0.5*spd());
      const cs=v.cellPx(), size=14*Math.max(2, Math.round(cs*0.55/14)), /* 칸의 절반쯤 — 주사위 그림 14px의 정수배 */ boss=v.px(e.f.x, e.f.y), p0=v.px(0, e.row), p1=v.px(cols-1, e.row);
      const die=makeDie(layer, size, 'cfLayerDie'); die.style.position='absolute';
      roll(die, {x:boss.x, y:boss.y-cs*1.2}, {x:(p0.x+p1.x+cs)/2, y:p0.y-size*0.2}, e.face, ms(700));
      live.set(e.f.id, {die, area});
    } else if(e.stage==='break'){
      const s=clear(e.f); if(!s) return;
      if(s.area) s.area.cancel();
      if(App.skillFx){ App.skillFx.sparks(e.f, '#9a8478', 14); }
      s.die.animate([{opacity:1},{opacity:0}], {duration:ms(250), easing:'steps(3)', fill:'forwards'}).onfinish=()=>s.die.remove();
      const t=document.createElement('div'), p=v.px(e.f.x, e.f.y); t.className='slamBreak'; t.textContent='끊김!';
      t.style.fontSize=Math.round(v.cellPx()*0.32)+'px'; t.style.left=Math.round(p.x)+'px'; t.style.top=Math.round(p.y-v.cellPx()*1.6)+'px'; layer.appendChild(t);
      t.animate([{transform:'translate(-50%,0) scale(1.4)', opacity:1},{transform:'translate(-50%,-4px) scale(1)', opacity:1, offset:.3},{transform:'translate(-50%,-16px)', opacity:0}], {duration:ms(1100), easing:'steps(8)', fill:'forwards'}).onfinish=()=>t.remove();
      App.sayMore(` <b style="color:#fff2b0">💫 대지 내려찍기를 끊음!</b>`);
    }
  });
  App.on('combat:slam', ({src, targets})=>{
    const s=src && clear(src); if(s) s.die.remove();
    if(!App.skillFx) return;
    App.skillFx.flash(RED, 0.35); (targets||[]).slice(0, 8).forEach(t=>App.skillFx.sparks(t, '#ff8a2a', 12));
    if(App.shake) App.shake($('battle'), 9, 0.35);
  });
  App.on('combat:end', ()=>{ for(const [, s] of live){ if(s.area) s.area.cancel(); s.die.remove(); } live.clear(); });
})();
