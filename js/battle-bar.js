'use strict';
/* battle-bar.js — 전투 현황 바 (전투 시작 버튼 위)
 *  아군(파랑)과 적군(빨강)의 남은 체력 합을 한 막대에서 비율로 보여 줌 — 파랑이 밀어붙이면 우세, 빨강이 밀어붙이면 열세
 *  전투가 시작되면 나타나고, 끝난 뒤에도 결과를 남겨 두었다가 다음 스테이지(game:phase)로 넘어가면 숨김
 *  받음: combat:start · combat:tick · combat:hit · combat:heal · combat:death · combat:end · game:phase
 *  필요: #bFight(battle.js) · App.combat(combat.js) */
(()=>{
  const $=App.$;
  const PX=h=>App.pxIcons ? App.pxIcons(h) : h; // 픽셀 아이콘 (px-icons.js) — 없으면 글자 그대로
  App.injectCSS(`
#hpWar{position:absolute;left:50%;bottom:calc(100% + 62px);transform:translateX(-50%);z-index:3;width:min(1040px,94%);display:none;pointer-events:none;
  padding:10px 16px 14px;border-radius:16px;background:rgba(8,11,16,.82);border:1px solid #3a4658;box-shadow:0 8px 24px rgba(0,0,0,.45);backdrop-filter:blur(3px)}
#hpWar.show{display:block;animation:hwIn .25s ease-out}
@keyframes hwIn{from{opacity:0;transform:translate(-50%,-8px)}to{opacity:1;transform:translateX(-50%)}}
#hpWar .hwTop{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-bottom:8px;font-weight:800}
#hpWar .hwTitle{font-size:26px;letter-spacing:.08em;color:#e8ecf2}
#hpWar .hwSide{font-size:22px;min-width:240px}
#hpWar .hwSide.a{color:#7cc4ff}
#hpWar .hwSide.e{color:#ff8a80;text-align:right}
#hpWar .hwSide small{font-weight:600;opacity:.75;margin:0 4px}
#hpWar .hwBar{position:relative;height:46px;border-radius:12px;overflow:hidden;background:#141a22;border:3px solid #2a3442;
  box-shadow:inset 0 2px 6px rgba(0,0,0,.6)}
#hpWar .hwA,#hpWar .hwE{position:absolute;top:0;bottom:0;transition:width .25s ease-out}
#hpWar .hwA{left:0;width:50%;background:linear-gradient(#5fb4ff,#2f7fe0 55%,#1f5fb4)}
#hpWar .hwE{right:0;width:50%;background:linear-gradient(#ff7a6e,#e0453a 55%,#a92b23)}
#hpWar .hwA::after,#hpWar .hwE::after{content:"";position:absolute;left:0;right:0;top:0;height:40%;background:linear-gradient(rgba(255,255,255,.35),rgba(255,255,255,0))}
#hpWar .hwMid{position:absolute;top:-2px;bottom:-2px;left:50%;width:5px;margin-left:-2.5px;background:#fff;box-shadow:0 0 10px 2px rgba(255,255,255,.8);transition:left .25s ease-out}
#hpWar .hwPct{position:absolute;top:50%;transform:translateY(-50%);font-size:22px;font-weight:900;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.9)}
#hpWar .hwPct.a{left:14px}
#hpWar .hwPct.e{right:14px}
#hpWar.win .hwTitle{color:#7cc4ff}
#hpWar.lose .hwTitle{color:#ff8a80}`);

  let el=null, dirty=false;
  const fmt=n=>Math.round(n).toLocaleString();
  function sums(){
    const s={a:0, e:0, na:0, ne:0};
    for(const f of App.combat.fighters()){ if(!f.alive) continue;
      if(f.side==='ally'){ s.a+=Math.max(0,f.hp); s.na++; } else { s.e+=Math.max(0,f.hp); s.ne++; } }
    return s;
  }
  function draw(){
    dirty=false; if(!el) return;
    const s=sums(), tot=s.a+s.e, pa=tot>0 ? s.a/tot*100 : 50;
    el.querySelector('.hwA').style.width=pa+'%';
    el.querySelector('.hwE').style.width=(100-pa)+'%';
    el.querySelector('.hwMid').style.left=pa+'%';
    el.querySelector('.hwPct.a').textContent=Math.round(pa)+'%';
    el.querySelector('.hwPct.e').textContent=(100-Math.round(pa))+'%';
    el.querySelector('.hwSide.a').innerHTML=PX(`🛡 아군 <small>${s.na}명</small>${fmt(s.a)}`);
    el.querySelector('.hwSide.e').innerHTML=PX(`${fmt(s.e)}<small>${s.ne}명</small> 적군 👹`);
  }
  const mark=()=>{ dirty=true; };
  function hide(){ if(el) el.classList.remove('show','win','lose'); }

  App.onBoot(()=>{
    const b=$('bFight'); if(!b) return;
    b.insertAdjacentHTML('beforebegin', `<div id="hpWar"><div class="hwTop"><span class="hwSide a"></span><span class="hwTitle">${PX('⚔ 전투 현황')}</span><span class="hwSide e"></span></div>
      <div class="hwBar"><div class="hwA"></div><div class="hwE"></div><div class="hwMid"></div><span class="hwPct a"></span><span class="hwPct e"></span></div></div>`);
    el=$('hpWar');
  });
  App.on('combat:start', ()=>{ if(!el) return; el.classList.remove('win','lose'); el.querySelector('.hwTitle').innerHTML=PX('⚔ 전투 현황'); el.classList.add('show'); draw(); });
  ['combat:hit','combat:heal','combat:death'].forEach(ev=>App.on(ev, mark));
  App.on('combat:tick', ()=>{ if(dirty) draw(); }); // 한 틱에 여러 번 맞아도 그리기는 한 번
  App.on('combat:end', ({win})=>{ if(!el) return; draw(); el.classList.add(win?'win':'lose');
    el.querySelector('.hwTitle').innerHTML = PX(win ? '🏆 승리' : '💀 패배'); });
  App.on('game:phase', ({phase})=>{ if(phase!=='prep' && phase!=='shop') return; hide(); if(el) el.querySelector('.hwTitle').innerHTML=PX('⚔ 전투 현황'); });
  App.battleBar={ draw, hide };
})();
