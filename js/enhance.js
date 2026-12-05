'use strict';
/* enhance.js — 강화 주사위 (금색, 주사위 2번) · 예전 강화 주사위와 같은 6면
 *  굴리면 → 나온 면의 효과가 보드에 '충전'됨: 보드 전체가 그 색으로 물결치며 강화되고 테두리가 빛남
 *  다음 결과(유닛 생성) 때 → 충전된 강화가 결과 칸으로 빨려 들어가 그 유닛에 적용되고 충전은 사라짐
 *  여러 번 굴리면 강화가 쌓임 (최대 MAX_CHARGE개)
 *  충전 중에는 보드 테두리가 빛나고 보드 칸 전체가 그 강화 색으로 물듦 (선택 영역·연결 연출은 흰색 그대로)
 *  6면 목록이 필요 없는 화면은 CSS로 #enhFaces를 숨기면 됨 (game.html)
 *  결과 순서: 선택(흰색) → 흰색 체이닝 → 팡! → [강화 흡수 → 팡] × 강화 수 (간격은 core.js App.TIMING)
 *  강화 '팡'마다: 연결된 칸 전체 + 보드 판이 그 강화 색으로 번쩍이며 바뀜 (App.fxColor), 흔들림은 순서가 뒤일수록 단계별로 세짐
 *  적용 순간은 '팡': 칸 바운스 · 충격파 링 · 섬광 · 파편 · 보드 흔들림 (뒤 순서일수록 세짐)
 *  보냄: enh:charge {key} · enh:apply {r, c, keys} · enh:impact {key, power, final}      받음: roll:start · die:live · die:settled · result
 *  필요: App.dice(dice3d.js, 주사위 2번), App.board(board.js) / 유닛 강화 표시·복제 반영은 battle.js가 enh:apply를 받아서 처리 */
(()=>{
  const $=App.$, DIE=2, MAX_CHARGE=3;
  // 면 1~6 = 예전 강화 주사위 기본 6면 (공격력·생명력·신속·철갑·복제·승급)
  const FACES=[
    {key:'atk',     ico:'⚔︎', name:'공격력', desc:'공격력 +30%',     color:'#ff6b5a'},
    {key:'hp',      ico:'♥',       name:'생명력', desc:'최대 체력 +50%',  color:'#5ce07a'},
    {key:'spd',     ico:'⚡︎', name:'신속',   desc:'공격속도 +30%',   color:'#4fd1ff'},
    {key:'armor',   ico:'⛨',       name:'철갑',   desc:'방어력 +5',       color:'#a9bcd6'},
    {key:'clone',   ico:'⧉',       name:'복제',   desc:'같은 유닛 1기 추가', color:'#c58cff'},
    {key:'promote', ico:'⬆',       name:'승급',   desc:'차수 +1',          color:'#ffd84a'},
  ];
  const byKey=k=>FACES.find(f=>f.key===k);
  // 픽셀 아이콘 (px-icons.js): 면마다 그림 이름 — 없으면 글자
  const FICO={ atk:'atk', hp:'heart', spd:'bolt', armor:'armor', clone:'twin', promote:'arrow_up' };
  const fi=(f, s)=>App.icon ? App.icon(FICO[f.key], s||1, 'inl') : f.ico;
  const PX=h=>App.pxIcons ? App.pxIcons(h) : h;
  App.enh={ FACES, byKey, reset:()=>{ charges=[]; renderCharges(); } }; // reset: 새 게임 때 충전 비우기
  let charges=[], rolling=false, plan=null; // plan = 이번 결과의 연결 연출 일정 (chain.js의 chain:plan)

  App.injectCSS(`
#enhBox{margin-top:10px;padding:8px;border:1px solid #5a4a1e;border-radius:10px;background:linear-gradient(180deg,#221c0e,#16130b)}
#enhBox .head{display:flex;gap:8px;align-items:center}
#bEnh{flex:1;background:linear-gradient(#f2cf6b,#c79a2e);border-color:#ffe08a;color:#2a1e05;font-weight:700;padding:9px 12px}
#enhFaces{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin-top:8px}
#enhFaces div{display:flex;align-items:center;gap:5px;padding:4px 6px;border-radius:7px;background:#1d1a12;border:1px solid #3a321c;font-size:11px;color:#b9ad8c;transition:background .1s,border-color .1s}
#enhFaces div b{font-size:15px;width:16px;text-align:center}
#enhFaces div .n{color:#7d6f4a;font-size:10px}
#enhFaces div.live{border-color:#fff;background:#3a3220;color:#fff}
#enhFaces div.on{background:var(--fc);border-color:#fff;color:#1a1a1a;box-shadow:0 0 12px var(--fc)}
#enhFaces div.on .n{color:#3a2e08}
#enhCharges{display:inline-flex;gap:4px;margin-left:8px;vertical-align:middle}
#enhCharges span{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:6px;font-size:13px;color:#111;font-weight:800;box-shadow:0 0 10px var(--fc);background:var(--fc);animation:chipIn .35s ease-out}
@keyframes chipIn{0%{transform:scale(0) rotate(-30deg)}70%{transform:scale(1.3)}100%{transform:scale(1)}}
/* 보드 강화 연출 */
.cell.enhWave{animation:enhWave .75s ease-out both;animation-delay:var(--d)}
@keyframes enhWave{0%{}35%{background:var(--ec);color:#111;transform:scale(1.1);box-shadow:0 0 20px var(--ec)}100%{}}
/* enhHold: 결과 연출 중 — 테두리 빛만 남기고 칸 색은 뺌 (선택·체이닝이 흰색으로 또렷하게 보이도록) */
#board.enhCharged,#board.enhHold{border-radius:10px;box-shadow:0 0 0 2px var(--ec),0 0 24px 4px var(--ecA);animation:enhAura 1.4s ease-in-out infinite}
@keyframes enhAura{50%{box-shadow:0 0 0 3px var(--ec),0 0 44px 12px var(--ecA)}}
/* 충전 중: 보드 칸 전체가 그 강화 색으로 물듦 (무엇이 충전됐는지 보드만 봐도 알 수 있게) */
#board.enhCharged .cell{border-color:var(--ecB);box-shadow:inset 0 0 0 300px var(--ecT)}
#board.enhCharged .cell small{color:var(--ec)}
.enhBanner{position:absolute;left:0;right:0;text-align:center;pointer-events:none;z-index:9;font-weight:900;font-size:30px;color:var(--ec);text-shadow:0 0 14px var(--ec),0 3px 0 #000;animation:enhBanner 1.4s ease-out forwards}
@keyframes enhBanner{0%{transform:scale(.4);opacity:0}20%{transform:scale(1.2);opacity:1}40%{transform:scale(1)}80%{opacity:1}100%{transform:translateY(-30px);opacity:0}}
.enhSpark{position:absolute;width:10px;height:10px;border-radius:50%;background:#fff;box-shadow:0 0 6px #fff,0 0 14px var(--ec),0 0 22px var(--ec);pointer-events:none;z-index:9;animation:enhFly var(--t,.4s) cubic-bezier(.6,0,1,.5) forwards}
@keyframes enhFly{to{transform:translate(var(--dx),var(--dy)) scale(.5);opacity:.6}}
/* 적용 순간 '팡': 칸 바운스 + 충격파 링 + 섬광 + 파편 + 보드 흔들림 */
/* 끝 상태를 붙잡지 않음(backwards): 끝나면 원래 교차 칸 모습으로 자연스럽게 돌아감 */
.cell.enhApplied{animation:enhApply .9s cubic-bezier(.2,1.6,.4,1) backwards!important;z-index:6}
@keyframes enhApply{0%{transform:scale(1.12)}12%{transform:scale(1.85);background:#fff;color:#111;box-shadow:0 0 0 6px #fff,0 0 70px 30px var(--ec)}35%{transform:scale(1.25);background:var(--ec);color:#111;box-shadow:0 0 0 4px #fff,0 0 40px 14px var(--ec)}55%{transform:scale(1.45)}100%{transform:scale(1.12);background:var(--ec);color:#111;box-shadow:0 0 0 3px #fff,0 0 26px 6px var(--ecA)}}
/* 충전 해제: 보드 테두리 빛이 0.6초에 걸쳐 사라짐 */
#board.enhOut{animation:enhOut var(--outT,.6s) ease-in forwards}
@keyframes enhOut{0%{box-shadow:0 0 0 3px var(--ec),0 0 44px 12px var(--ecA)}100%{box-shadow:0 0 0 0 transparent,0 0 0 0 transparent}}
.cell.enhGroup{animation:enhGroup .7s cubic-bezier(.2,1.7,.4,1) both!important;z-index:5}
@keyframes enhGroup{0%{transform:scale(1)}15%{transform:scale(1.4);background:#fff;color:#111;box-shadow:0 0 0 3px #fff,0 0 36px 12px var(--ec)}40%{background:var(--ec);color:#111;transform:scale(.95)}100%{transform:scale(1)}}
/* 강화가 적용된 선택 칸: 흰색 대신 마지막으로 터진 강화 색 (다음 굴림 때 해제) */
.cell.cross.enhTinted{background:var(--ec)!important;color:#111!important;box-shadow:0 0 0 3px #fff,0 0 28px 8px var(--ecA)!important}
.cell.cross.enhTinted small{color:#222!important}
.enhTint{position:absolute;border-radius:10px;pointer-events:none;z-index:7;background:var(--ec);mix-blend-mode:color;animation:enhTint .45s ease-out forwards}
@keyframes enhTint{0%{opacity:.75}100%{opacity:0}}
.enhRing{position:absolute;border-radius:50%;pointer-events:none;z-index:9;border:var(--bw,5px) solid var(--ec);box-shadow:0 0 18px var(--ec),inset 0 0 14px var(--ec);transform:translate(-50%,-50%);animation:enhRing var(--t,.6s) cubic-bezier(.1,.8,.3,1) forwards}
@keyframes enhRing{0%{width:12px;height:12px;opacity:1}100%{width:var(--sz,280px);height:var(--sz,280px);opacity:0;border-width:1px}}
.enhFlash{position:absolute;border-radius:14px;pointer-events:none;z-index:8;background:radial-gradient(circle at var(--fx) var(--fy),rgba(255,255,255,.95) 0%,var(--ecA) 22%,transparent 62%);animation:enhFlash .5s ease-out forwards}
@keyframes enhFlash{0%{opacity:1}100%{opacity:0}}
.enhBit{position:absolute;pointer-events:none;z-index:10;background:var(--ec);box-shadow:0 0 8px var(--ec);border-radius:2px;animation:enhBit var(--t,.7s) cubic-bezier(.15,.7,.3,1) forwards}
.enhBit.star{background:none;box-shadow:none;color:var(--ec);text-shadow:0 0 8px var(--ec),0 0 2px #fff;font-size:var(--fs,16px);line-height:1}
@keyframes enhBit{0%{transform:translate(0,0) rotate(0) scale(1.2);opacity:1}100%{transform:translate(var(--dx),var(--dy)) rotate(var(--rot)) scale(.2);opacity:0}}
.enhTag{position:absolute;pointer-events:none;z-index:11;font-weight:900;font-size:18px;white-space:nowrap;padding:4px 10px;border-radius:9px;background:rgba(0,0,0,.82);border:2px solid var(--ec);color:#fff;text-shadow:0 0 8px var(--ec);box-shadow:0 0 18px var(--ecA);animation:enhTag 1.5s cubic-bezier(.2,1.6,.4,1) forwards}
@keyframes enhTag{0%{opacity:0;transform:translate(-50%,0) scale(.3)}14%{opacity:1;transform:translate(-50%,-18px) scale(1.25)}28%{transform:translate(-50%,-18px) scale(1)}80%{opacity:1;transform:translate(-50%,-26px) scale(1)}100%{opacity:0;transform:translate(-50%,-44px) scale(.9)}}
.enhBig{position:absolute;left:0;right:0;text-align:center;pointer-events:none;z-index:12;font-weight:900;font-size:40px;letter-spacing:2px;color:#fff;text-shadow:0 0 16px var(--ec),0 0 34px var(--ec),0 4px 0 #000;animation:enhBig 1.3s cubic-bezier(.2,1.6,.4,1) forwards}
@keyframes enhBig{0%{transform:scale(2.4);opacity:0}15%{transform:scale(.9);opacity:1}28%{transform:scale(1.08)}75%{opacity:1}100%{transform:scale(1);opacity:0}}`);

  const hexA=(hex,a)=>hex+Math.round(a*255).toString(16).padStart(2,'0');
  function setColor(el, color){ el.style.setProperty('--ec',color); el.style.setProperty('--ecA',hexA(color,.55)); el.style.setProperty('--ecB',hexA(color,.45)); el.style.setProperty('--ecT',hexA(color,.2)); }

  function renderFaces(live, on){
    $('enhFaces').innerHTML=FACES.map((f,i)=>`<div class="${on===i+1?'on':live===i+1?'live':''}" style="--fc:${f.color}" title="${f.desc}"><span class="n">${i+1}</span><b style="color:${on===i+1?'#111':f.color}">${fi(f)}</b>${f.name}</div>`).join('');
  }
  // keepBoard: 충전은 썼지만 보드 테두리 빛은 아직 유지 (결과 연출 중 — 강화 흡수 때 테두리가 칸으로 빨려 들어가며 사라짐)
  function renderCharges(keepBoard){
    const box=$('enhCharges'); if(!box) return;
    box.innerHTML=charges.map(k=>{ const f=byKey(k); return `<span style="--fc:${f.color}" title="${f.name}: ${f.desc}">${fi(f)}</span>`; }).join('');
    const board=$('board');
    if(charges.length){ const col=byKey(charges[charges.length-1]).color; setColor($('boardWrap'), col); board.classList.remove('enhOut','enhHold'); board.classList.add('enhCharged'); }
    else if(keepBoard){ if(board.classList.contains('enhCharged')){ board.classList.remove('enhCharged'); board.classList.add('enhHold'); } }
    else drainBorder(650);
    // (강화를 다 쓴 뒤에도 그 결과의 연출이 끝날 때까진 색 유지 → 다음 굴림 시작 때 기본 금색으로)
    updateBtn();
  }
  // 보드 테두리 빛을 ms에 걸쳐 꺼뜨림 (충전 표시 해제)
  function drainBorder(ms){
    const board=$('board'); if(!board.classList.contains('enhCharged') && !board.classList.contains('enhHold')) return;
    board.style.setProperty('--outT', (ms/1000)+'s');
    board.classList.remove('enhCharged','enhHold'); board.classList.add('enhOut'); setTimeout(()=>{ board.classList.remove('enhOut'); board.style.removeProperty('--outT'); }, ms+50);
  }
  function updateBtn(){ const b=$('bEnh'); if(b){ b.disabled=!App.dice || !App.dice.ready || App.dice.rolling || charges.length>=MAX_CHARGE || !App.can('enhance'); b.innerHTML = charges.length>=MAX_CHARGE ? `강화 가득 (${MAX_CHARGE}/${MAX_CHARGE}) — 유닛을 생성하면 적용` : PX(`✨ 강화 주사위 굴리기 <small>(E)</small>`); } }
  function roll(){ if(!App.dice || App.dice.rolling || charges.length>=MAX_CHARGE) return; if(!App.request('enhance')) return; App.dice.roll(DIE); } // 허가·비용은 게임 진행 모듈

  // 보드가 강화되는 연출: 대각선으로 물결 + 배너
  function chargeFx(f){
    const w=$('boardWrap'); setColor(w, f.color);
    // 직전 결과에서 칸에 남은 강화 색(선택 칸 enhTinted 등)을 걷어 냄 → 선택 칸·체인 칸도 새 충전 색으로 같이 물듦
    document.querySelectorAll('#board .cell').forEach(el=>{ el.classList.remove('enhTinted','enhApplied','enhGroup'); ['--ec','--ecA','--ecB','--ecT'].forEach(p=>el.style.removeProperty(p)); });
    for(let r=0;r<App.board.N;r++) for(let c=0;c<App.board.N;c++){ const el=App.board.el(r,c); el.style.setProperty('--d',((r+c)*45)+'ms'); el.classList.remove('enhWave'); void el.offsetWidth; el.classList.add('enhWave'); setTimeout(()=>el.classList.remove('enhWave'), 800+(r+c)*45); }
    const bn=document.createElement('div'); bn.className='enhBanner'; setColor(bn, f.color); bn.style.top=(App.board.geo.OY+2.3*App.board.geo.PITCH)+'px';
    bn.innerHTML=`${fi(f, 2)} ${f.name} 강화!`; w.appendChild(bn); setTimeout(()=>bn.remove(),1450);
  }
  // 충전된 강화가 결과 칸으로 빨려 들어간 뒤 '팡!' 터지는 연출 (강화가 여러 개면 갈수록 세지고 마지막이 가장 큼)
  // 강화 하나 = 흡수 → 팡 → 쉼(afterEnhPop) → 다음 강화. 간격은 core.js의 App.TIMING (이펙트 속도 슬라이더를 따름 → 매번 새로 읽음)
  const sMs=()=>App.TIMING.absorb, gMs=()=>App.TIMING.absorb+App.TIMING.afterEnhPop;
  const add=(cls, color, style, life)=>{ const e=document.createElement('div'); e.className=cls; setColor(e,color); Object.entries(style).forEach(([k,v])=>k.startsWith('--')?e.style.setProperty(k,v):e.style[k]=v); $('boardWrap').appendChild(e); setTimeout(()=>e.remove(),life); return e; };
  // 흡수: 빛나는 보드 테두리가 입자로 부서져 결과 칸(대부분)과 연결된 칸들로 빨려 들어감
  //   테두리는 지금 흡수되는 강화 색으로 바뀌고, 마지막 강화 때 입자와 함께 사라짐
  function suck(f, tgt, cells, final){
    const g=App.board.geo, span=App.board.N*g.PITCH, SUCK_MS=sMs();
    setColor($('boardWrap'), f.color);
    if(final) drainBorder(SUCK_MS);
    const dests=(cells||[]).map(cl=>App.board.center(cl.r,cl.c));
    const N=final?40:28;
    for(let n=0;n<N;n++){
      // 출발점: 테두리 위를 고르게 (둘레를 따라 n번째 위치 + 약간 흔들림)
      const t=((n+Math.random()*0.6)/N)*4, side=Math.floor(t)%4, u=(t%1)*span;
      const sx = side===0 ? g.OX+u : side===1 ? g.OX+span : side===2 ? g.OX+span-u : g.OX;
      const sy = side===0 ? g.OY : side===1 ? g.OY+u : side===2 ? g.OY+span : g.OY+span-u;
      const d = dests.length && Math.random()<0.35 ? dests[Math.floor(Math.random()*dests.length)] : tgt;
      add('enhSpark', f.color, {left:(sx-5)+'px', top:(sy-5)+'px', '--dx':(d.x-sx)+'px', '--dy':(d.y-sy)+'px', '--t':(SUCK_MS/1000*(0.7+Math.random()*0.3))+'s'}, SUCK_MS+60);
    }
  }
  function pop(f, tgt, el, power, final){ // power 1~ : 강화 순서가 뒤일수록 큼
    const g=App.board.geo;
    App.fxColor(f.color); // 이 강화 색으로 전환 → 연결된 칸·교차 칸·열 커서가 같이 바뀜
    // 칸 바운스 + 선택 칸도 이 강화 색으로 물듦
    setColor(el, f.color); el.classList.add('enhTinted'); el.classList.remove('enhApplied'); void el.offsetWidth; el.classList.add('enhApplied');
    // 섬광
    add('enhFlash', f.color, {'--fx':(tgt.x-g.OX+10)+'px', '--fy':(tgt.y-g.OY+10)+'px', left:(g.OX-10)+'px', top:(g.OY-10)+'px', width:(App.board.N*g.PITCH+20)+'px', height:(App.board.N*g.PITCH+20)+'px'}, 520);
    // 충격파 링 (2~4겹)
    const rings=2+Math.min(2,power-1)+(final?1:0);
    for(let k=0;k<rings;k++) setTimeout(()=>add('enhRing', k%2? '#ffffff' : f.color, {left:tgt.x+'px', top:tgt.y+'px', '--sz':(180+power*60+k*70)+'px', '--t':(0.5+k*0.12)+'s', '--bw':(6-k)+'px'}, 900), k*70);
    // 파편 (사각 조각 + 별)
    const bits=18+power*8+(final?14:0);
    for(let n=0;n<bits;n++){
      const a=Math.random()*Math.PI*2, d=(70+Math.random()*90)*(0.8+power*0.25), star=Math.random()<0.35, s=6+Math.random()*7;
      const st={left:(tgt.x-s/2)+'px', top:(tgt.y-s/2)+'px', '--dx':(Math.cos(a)*d)+'px', '--dy':(Math.sin(a)*d)+'px', '--rot':((Math.random()-0.5)*720)+'deg', '--t':(0.55+Math.random()*0.4)+'s'};
      if(star){ const e=add('enhBit star', Math.random()<0.4?'#ffffff':f.color, {...st, '--fs':(12+Math.random()*12)+'px'}, 1000); e.textContent=Math.random()<0.5?'✦':f.ico; }
      else add('enhBit', Math.random()<0.3?'#ffffff':f.color, {...st, width:s+'px', height:(s*0.6)+'px'}, 1000);
    }
    // 보드 판 전체가 이 강화 색으로 번쩍 (테두리 빛 + 칸 전체 색 물결)
    const board=$('board');
    board.animate([{boxShadow:`0 0 0 ${3+power}px ${f.color},0 0 ${40+power*12}px ${10+power*4}px ${hexA(f.color,.8)}`},{boxShadow:'0 0 0 0 transparent,0 0 0 0 transparent'}], {duration:520, easing:'ease-out'});
    add('enhTint', f.color, {left:(g.OX-4)+'px', top:(g.OY-4)+'px', width:(App.board.N*g.PITCH+5)+'px', height:(App.board.N*g.PITCH+5)+'px'}, 460);
    // 보드 흔들림: 강화 순서가 뒤일수록 단계별로 세짐 (공용 흔들림 — 다른 흔들림과 덮어쓰지 않음)
    App.shake($('boardCard'), 6+power*5+(final?4:0), 0.28+power*0.06, true);
    // 효과 문구
    const tag=add('enhTag', f.color, {left:tgt.x+'px', top:(tgt.y-46)+'px'}, 1550); tag.innerHTML=`${fi(f)} ${f.desc}!`;
    App.emit('enh:impact', {key:f.key, power, final});
  }
  // 연결된 칸들도 강화 색으로 같이 튐 (결과 칸은 pop에서 따로)
  function groupPop(f, cells, r0, c0, power){
    for(const cell of cells){
      if(cell.r===r0 && cell.c===c0) continue;
      const el=App.board.el(cell.r,cell.c), p=App.board.center(cell.r,cell.c);
      setColor(el, f.color); el.classList.remove('enhGroup'); void el.offsetWidth; el.classList.add('enhGroup');
      add('enhRing', f.color, {left:p.x+'px', top:p.y+'px', '--sz':(80+power*20)+'px', '--t':'.45s', '--bw':'3px'}, 520);
      for(let n=0;n<4+power;n++){ const a=Math.random()*Math.PI*2, d=30+Math.random()*40, s=4+Math.random()*4;
        add('enhBit', Math.random()<0.3?'#ffffff':f.color, {left:(p.x-s/2)+'px', top:(p.y-s/2)+'px', width:s+'px', height:(s*0.6)+'px', '--dx':Math.cos(a)*d+'px', '--dy':Math.sin(a)*d+'px', '--rot':((Math.random()-0.5)*600)+'deg', '--t':(0.4+Math.random()*0.3)+'s'}, 800); }
    }
  }
  let fxId=0; // 다음 굴림 때 남은 '팡' 예약을 무효화
  function applyFx(r,c,keys,cells){
    const tgt=App.board.center(r-1,c-1), el=App.board.el(r-1,c-1), id=fxId, alive=()=>id===fxId, SUCK_MS=sMs(), GAP_MS=gMs();
    cells=cells||[{r:r-1,c:c-1}];
    keys.forEach((k,ki)=>{
      const f=byKey(k), final=ki===keys.length-1;
      setTimeout(()=>{ if(!alive()) return; suck(f, tgt, cells, final); setTimeout(()=>{ if(!alive()) return; pop(f, tgt, el, ki+1, final); groupPop(f, cells, r-1, c-1, ki+1); }, SUCK_MS); }, ki*GAP_MS);
    });
    setTimeout(()=>{ if(alive()) cells.forEach(cl=>App.board.el(cl.r,cl.c).classList.remove('enhGroup')); }, keys.length*GAP_MS+SUCK_MS+900);
    // 강화가 2개 이상이면 마지막에 큰 문구 — 연결 콤보 문구(보드 가운데 위쪽)와 겹치지 않게 아래쪽에
    if(keys.length>1) setTimeout(()=>{ if(!alive()) return; const g=App.board.geo, b=add('enhBig', byKey(keys[keys.length-1]).color, {top:(g.OY+3.9*g.PITCH)+'px', fontSize:'32px'}, 1350); b.innerHTML=PX(`✨ ${keys.length}중 강화!`); }, (keys.length-1)*GAP_MS+SUCK_MS+120);
    setTimeout(()=>{ if(alive()) el.classList.remove('enhApplied'); }, keys.length*GAP_MS+SUCK_MS+1000);
  }
  function clearFx(){ fxId++; if(!charges.length) drainBorder(300); /* 결과 연출이 끝나기 전에 다시 굴리면 남은 테두리 정리 */ document.querySelectorAll('.cell.enhApplied,.cell.enhGroup,.cell.enhTinted').forEach(e=>e.classList.remove('enhApplied','enhGroup','enhTinted')); document.querySelectorAll('.enhTag,.enhBig').forEach(e=>e.remove()); }

  App.on('roll:start', ({i})=>{
    if(App.isBoardRoll(i)){ clearFx(); plan=null; App.fxColor(); } // 강화 주사위는 이전 결과 화면(체인 색·강화 색)을 그대로 둠
    if(i===DIE){ rolling=true; renderFaces(null,null); }
    updateBtn();
  });
  App.on('board:changed', clearFx);
  App.on('die:live', ({i,val})=>{ if(i!==DIE) return; renderFaces(val,null); App.emit('cursor:move', {i:DIE, val}); });
  App.on('die:settled', ({i,val})=>{
    updateBtn(); if(i!==DIE) return;
    rolling=false; const f=FACES[val-1];
    renderFaces(null,val);
    charges.push(f.key); renderCharges(); chargeFx(f);
    App.say(`✨ 강화 주사위 <b>${val}</b> → <b style="color:${f.color}">${fi(f)} ${f.name}</b> (${f.desc}) — 다음에 생성되는 유닛에 적용돼요`);
    App.emit('enh:charge', {key:f.key});
  });
  App.on('round:update', updateBtn);
  App.on('gate:changed', updateBtn);
  // 결과: 연결은 첫 번째 강화 색으로 뻗어 나가고 → 연결 피니시 직후부터 강화 순서대로 '팡! 팡! 팡!'
  //   터질 때마다 연결된 칸 전체가 그 강화 색으로 바뀌며 같이 튐 (연결이 없으면 결과 칸에서 바로)
  App.on('result', ({r,c})=>{
    if(!charges.length) return;
    const keys=[...charges]; charges=[]; renderCharges(true); // 테두리 빛은 강화 흡수 때까지 유지
    App.sayMore(` <b>✨ ${keys.map(k=>fi(byKey(k))+' '+byKey(k).name).join(' · ')} 적용</b>`);
    const id=fxId;
    setTimeout(()=>{ // 같은 result에서 chain.js가 보내는 chain:plan을 받은 뒤 일정 결정 (chain.js가 없으면 바로)
      if(id!==fxId) return;
      // 체이닝이 있으면 체이닝 '팡!' 뒤에, 없으면 '선택' 단계 뒤에 첫 강화 흡수 시작
      const T=App.TIMING, p=plan, wait = p && p.n>1 ? p.finishAt+T.afterChainPop : T.select, cells = p ? p.cells : null;
      App.fxHold(wait + (keys.length-1)*gMs() + sMs() + 650); // 마지막 강화 '팡'이 가라앉을 때까지
      setTimeout(()=>{ if(id!==fxId) return; applyFx(r,c,keys,cells); setTimeout(()=>App.emit('enh:apply', {r, c, keys}), sMs()); }, wait);
    }, 0);
  });
  App.on('chain:plan', p=>{ plan=p; });

  App.onBoot(()=>{
    // 넣을 곳: #enhSlot이 있으면 거기, 없으면 굴리기 버튼(#controls) 아래
    const box=`<div id="enhBox"><div class="head"><button id="bEnh"></button></div><div id="enhFaces"></div></div>`;
    if($('enhSlot')) $('enhSlot').insertAdjacentHTML('beforeend', box); else $('controls').insertAdjacentHTML('afterend', box);
    const h=$('boardCard').querySelector('h3'); if(h) h.insertAdjacentHTML('beforeend', `<span id="enhCharges" title="충전된 강화 — 다음 유닛에 적용"></span>`);
    $('bEnh').onclick=roll;
    addEventListener('keydown', e=>{ if(e.target.tagName==='INPUT' || e.target.tagName==='SELECT') return; if(e.code==='KeyE') roll(); });
    renderFaces(null,null); renderCharges();
  });
  App.on('dice:ready', updateBtn);
})();
