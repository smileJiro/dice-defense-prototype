'use strict';
/* dps-meter.js — 유닛 딜량 지표 (TFT처럼 전투 화면 오른쪽에 펼침)
 *  '📊 딜량' 버튼(또는 D 키)으로 펼치고 접음. 펼친 상태는 브라우저에 기억
 *  탭: 가한 피해 / 받은 피해 / 회복량 — 아군 유닛별 막대(가장 큰 값 기준)와 숫자, 초당 수치
 *  전투가 시작되면 새로 집계하고, 끝난 뒤에도 다음 전투 전까지 지난 전투 결과를 보여줌
 *  화상 같은 지속 피해는 건 유닛의 피해로 셈
 *  받음: combat:start · combat:hit · combat:heal · combat:death · combat:end     제공: App.dpsMeter = { open(bool) }
 *  필요: #battleWrap / 있으면 사용: App.portrait(초상화), App.combat(전투 시간) */
(()=>{
  const $=App.$;
  const TABS=[{k:'dealt', name:'가한 피해', col:'#ff8a5c'}, {k:'taken', name:'받은 피해', col:'#8fb4ff'}, {k:'heal', name:'회복량', col:'#5ce07a'}];
  let open=false, tab='dealt', rows=new Map(), simT=0, live=false, timer=0; // simT: 전투 안 시간(초, 전투 속도 반영)
  try{ open=localStorage.getItem('coordDice.dpsOpen')==='1'; tab=localStorage.getItem('coordDice.dpsTab')||tab; }catch(e){}

  App.injectCSS(`
#bDps{position:relative;pointer-events:auto;z-index:7;font-size:20px;font-weight:800;padding:10px 18px;border-radius:12px;background:rgba(10,14,20,.88);border:1px solid #3a4658;box-shadow:0 6px 18px rgba(0,0,0,.4)}
#bDps.on{background:#2a3446;border-color:#8fb4ff;color:#fff}
#dps{position:absolute;right:16px;top:252px;z-index:7;width:440px;max-height:calc(100% - 270px);display:flex;flex-direction:column;border-radius:16px;background:rgba(12,16,23,.94);border:1px solid #3a4658;box-shadow:0 14px 36px rgba(0,0,0,.55);
  transform-origin:top right;transition:transform .18s,opacity .18s;opacity:0;transform:scale(.92) translateY(-8px);pointer-events:none}
#dps.on{opacity:1;transform:none;pointer-events:auto}
#dps .dTab{display:flex;gap:4px;padding:10px 10px 0}
#dps .dTab button{flex:1;font-size:17px;font-weight:700;padding:9px 4px;border:0;border-radius:10px 10px 0 0;background:none;color:var(--muted);border-bottom:3px solid transparent}
#dps .dTab button.on{color:#fff;border-bottom-color:var(--c)}
#dps .dSum{display:flex;justify-content:space-between;padding:8px 16px;font-size:16px;color:var(--muted);border-bottom:1px solid #222b38}
#dps .dSum b{color:#fff}
#dps .dRows{overflow:auto;padding:6px 10px 10px}
#dps .dRow{display:grid;grid-template-columns:52px 1fr;gap:10px;align-items:center;padding:6px 4px}
#dps .dRow.dead{opacity:.5}
#dps .pic{width:52px;height:52px;border-radius:10px;overflow:hidden;background:#1f2733;border:2px solid #3f4b5c;display:flex;align-items:center;justify-content:center;font-size:24px}
#dps .pic img{width:100%;height:100%;object-fit:cover}
#dps .dRow.t2 .pic{border-color:#8fb4ff} #dps .dRow.t3 .pic{border-color:#ffd84a}
#dps .top{display:flex;justify-content:space-between;align-items:baseline;font-size:17px}
#dps .top .nm{font-weight:700;color:#e8ecf2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#dps .top .nm i{font-style:normal;color:#ffd84a;font-size:13px;margin-left:4px;letter-spacing:-1px}
#dps .top .v{font-weight:900;color:#fff;font-size:19px}
#dps .top .ps{font-size:14px;color:var(--muted);margin-left:6px;font-weight:600}
#dps .bar{height:12px;border-radius:6px;background:#222b38;margin-top:5px;overflow:hidden}
#dps .bar i{display:block;height:100%;border-radius:6px;background:linear-gradient(90deg,var(--c),#fff3);transition:width .25s}
#dps .empty{padding:26px 16px;text-align:center;color:var(--muted);font-size:17px}`);

  const fmt=v=>v>=10000 ? (v/1000).toFixed(1)+'k' : Math.round(v).toLocaleString();
  function render(){
    const box=$('dps'); if(!box || !open) return;
    const T=TABS.find(x=>x.k===tab)||TABS[0];
    box.style.setProperty('--c', T.col); TABS.forEach(x=>box.classList.toggle('t-'+x.k, x===T)); // 탭별 막대 그림 (pixel-ui.js)
    box.querySelectorAll('.dTab button').forEach(b=>{ b.classList.toggle('on', b.dataset.k===tab); b.style.setProperty('--c', TABS.find(x=>x.k===b.dataset.k).col); });
    const list=[...rows.values()].sort((a,b)=>b[tab]-a[tab]);
    const max=Math.max(1, ...list.map(r=>r[tab])), total=list.reduce((a,r)=>a+r[tab],0);
    const secs=Math.max(0.1, simT);
    box.querySelector('.dSum').innerHTML = list.length ? `<span>${live?'전투 중':'지난 전투'} · ${secs.toFixed(1)}초</span><span>합계 <b>${fmt(total)}</b></span>` : '';
    box.querySelector('.dRows').innerHTML = list.length ? list.map(r=>{
      const src=App.portrait && App.portrait(r.type, r.job);
      return `<div class="dRow t${r.tier}${r.dead?' dead':''}"><div class="pic">${src?`<img src="${src}" alt="">`:(App.board&&App.board.TYPES[r.type]?(App.glyph ? App.glyph(App.board.TYPES[r.type].ico, 2) : App.board.TYPES[r.type].ico):'')}</div>
        <div><div class="top"><span class="nm">${r.name}<i>${r.tier>1?r.tier+'차':''}</i></span><span><span class="v">${fmt(r[tab])}</span><span class="ps">${fmt(r[tab]/secs)}/초</span></span></div>
        <div class="bar"><i style="width:${(r[tab]/max*100).toFixed(1)}%"></i></div></div></div>`; }).join('')
      : `<div class="empty">전투를 시작하면 유닛별 ${T.name}이 집계돼요</div>`;
  }
  // 딜량 버튼은 HUD 오른쪽 기둥(기지 · 골드 · 비용 · 유물 줄)의 맨 아래에 붙고, 지표 창은 버튼 바로 아래 — 유물이 늘어도 겹치지 않음
  function place(){ const b=$('bDps'), p=$('dps'), w=$('battleWrap'), host=document.querySelector('#hud .hRight'); if(!b || !p || !w) return;
    if(host && host.lastElementChild!==b) host.appendChild(b);
    const br=b.getBoundingClientRect(), wr=w.getBoundingClientRect(); p.style.top=App.local(br.bottom-wr.top+8)+'px'; p.style.maxHeight=`calc(100% - ${App.local(br.bottom-wr.top+24)}px)`; }
  function setOpen(v){ open=v; place(); try{ localStorage.setItem('coordDice.dpsOpen', v?'1':'0'); }catch(e){} const b=$('bDps'), p=$('dps'); if(b) b.classList.toggle('on', v); if(p) p.classList.toggle('on', v); render(); }
  App.dpsMeter={ open:setOpen };

  App.on('combat:start', ({fighters})=>{
    rows=new Map(); simT=0; live=true;
    for(const f of fighters) if(f.side==='ally') rows.set(f.id, {name:f.name, type:f.ref.type, job:f.ref.job, tier:f.ref.tier||1, dealt:0, taken:0, heal:0, dead:false});
    clearInterval(timer); timer=setInterval(render, 250); render();
  });
  const who=f=>f && f.owner ? f.owner : f; // 소환수가 한 일은 소환한 유닛 몫
  App.on('combat:hit', ({src, dst, dmg})=>{ const s=who(src); if(s && rows.has(s.id)) rows.get(s.id).dealt+=dmg; if(dst && rows.has(dst.id)) rows.get(dst.id).taken+=dmg; });
  App.on('combat:heal', ({src, amt})=>{ const s=who(src); if(s && rows.has(s.id)) rows.get(s.id).heal+=amt; });
  App.on('combat:death', ({f})=>{ if(rows.has(f.id)) rows.get(f.id).dead=true; });
  App.on('combat:tick', ({t})=>{ simT=t; });
  App.on('combat:end', ({time})=>{ live=false; simT=time; clearInterval(timer); render(); });

  App.onBoot(()=>{
    const w=$('battleWrap'); if(!w) return;
    const host=document.querySelector('#hud .hRight')||w;
    host.insertAdjacentHTML('beforeend', `<button id="bDps" title="유닛 딜량 지표 펼치기/접기 (D)">${App.glyph ? App.glyph('📊') : '📊'} 딜량</button>`);
    w.insertAdjacentHTML('beforeend', `<div id="dps"><div class="dTab">${TABS.map(t=>`<button data-k="${t.k}">${t.name}</button>`).join('')}</div><div class="dSum"></div><div class="dRows"></div></div>`);
    $('bDps').onclick=e=>{ e.currentTarget.blur(); setOpen(!open); };
    $('dps').querySelectorAll('.dTab button').forEach(b=>b.onclick=()=>{ tab=b.dataset.k; try{ localStorage.setItem('coordDice.dpsTab', tab); }catch(e){} render(); });
    addEventListener('keydown', e=>{ if((e.key==='d'||e.key==='D') && !e.repeat && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) setOpen(!open); });
    setOpen(open);
  });
  ['relic:added','game:run','ui:scale'].forEach(ev=>App.on(ev, ()=>setTimeout(place, 0))); addEventListener('resize', ()=>setTimeout(place, 0));
})();
