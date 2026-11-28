'use strict';
/* tooltip.js — 전투 화면 캐릭터에 마우스를 올리면 능력치 툴팁 (아군 유닛 · 적군)
 *  아군: 이름·성급·직군/직업·역할, 능력치(체력·공격·방어·공속·사거리·초당 피해·회복), 강화, 직업 설명, 합성 진행(같은 기물 n/3)
 *  적군: 이름·역할(EPIC), 능력치, 설명
 *  마우스를 따라다니며 화면 밖으로 나가지 않게 위치를 잡음. 드래그 중에는 숨김
 *  필요: App.battle(battle.js) · App.stats(stats.js) · App.units(units.js) / 있으면 사용: App.enh(enhance.js), App.enemies, App.portrait
 *  제공: App.tooltip (battle.js는 이게 있으면 기본 title 말풍선을 끔) */
(()=>{
  const $=App.$;
  const SCALE=1.4; // 툴팁 전체 크기 배율
  App.tooltip={ SCALE };
  App.injectCSS(`
#tip{position:fixed;z-index:80;pointer-events:none;min-width:230px;max-width:300px;padding:10px 12px;border-radius:12px;background:rgba(14,18,25,.96);border:1px solid #3a4658;box-shadow:0 12px 30px rgba(0,0,0,.6);color:#e8ecf2;font-size:12px;line-height:1.45;opacity:0;transform-origin:0 0;transform:scale(${SCALE*0.96});transition:opacity .12s,transform .12s}
#tip.show{opacity:1;transform:scale(${SCALE})}
#tip.enemy{border-color:#8a3a40}
#tip.epic{border-color:#ffb23e;box-shadow:0 12px 30px rgba(0,0,0,.6),0 0 18px rgba(255,120,40,.35)}
#tip .hd{display:flex;gap:10px;align-items:center;margin-bottom:8px}
#tip .hd img{width:46px;height:46px;border-radius:8px;object-fit:cover;border:1px solid #44526a;flex-shrink:0}
#tip .nm{font-size:15px;font-weight:800}
#tip .nm .st{color:#ffd84a;font-size:12px;margin-left:4px;letter-spacing:-1px}
#tip .sub{color:#9aa6b6;font-size:11px}
#tip .tag{display:inline-block;font-size:10px;padding:0 6px;border-radius:5px;background:#26303e;color:#c3ccd9;margin-top:2px}
#tip.enemy .tag{background:#3a1d20;color:#ffb3b3}
#tip.epic .tag{background:#ffb23e;color:#2a1405;font-weight:800}
#tip .grid{display:grid;grid-template-columns:auto 1fr auto 1fr;gap:3px 8px;padding:7px 8px;border-radius:8px;background:rgba(255,255,255,.04)}
#tip .grid span{color:#8792a3}
#tip .grid b{font-weight:700;text-align:right}
#tip .grid b.up{color:#7dffb0}
#tip .row{margin-top:6px;color:#aeb8c6}
#tip .enh i{font-style:normal;display:inline-block;padding:0 5px;border-radius:5px;margin-right:3px;background:rgba(255,255,255,.06)}
#tip .desc{margin-top:6px;color:#c3ccd9}
#tip .merge{margin-top:6px;font-size:11px;color:#8fb4ff}
#tip .psv{margin-top:6px;color:#ffd84a;font-size:12px;line-height:1.5}
#tip .psv b{color:#ffe9a0}
#tip .psv>div{margin-top:3px}
#tip .psv i{font-style:normal;font-size:10px;color:#7cc4ff;border:1px solid #2e4a6a;border-radius:4px;padding:0 4px;margin-left:3px}`);

  const fmt=v=>v>=100?Math.round(v).toLocaleString():(Math.round(v*10)/10).toString();
  const grid=items=>`<div class="grid">${items.filter(Boolean).map(([k,v,up])=>`<span>${k}</span><b${up?' class="up"':''}>${v}</b>`).join('')}</div>`;

  // 패시브 (데이터 passives) — 이름과 설명
  // 어빌리티 목록 [{id, source}] → 아이콘·이름·설명 (마나 어빌리티는 최대 마나, 아이템으로 받은 건 표시)
  const psv=(list, mana)=>{ const A=App.abilities; if(!A || !list || !list.length) return '';
    return `<div class="psv">${list.map(x=>{ const a=A.get(x.id||x); if(!a) return ''; return `<div><b>${a.icon} ${a.name}</b> <i>${a.usesMana?`마나 ${mana||0}`:'패시브'}${x.source && x.source!=='job'?' · 아이템':''}</i><br>${a.desc}</div>`; }).join('')}</div>`; };
  function allyHTML(u){
    const s=App.stats && App.stats.ally(u); if(!s) return '';
    const T=App.board.TYPES[u.type], J=App.units.job(u.job || u.type);
    const name=J ? J.name : T.name, tier=['','기본 직군','2차 직업','3차 직업'][J ? J.tier : 1];
    const src=App.portrait && App.portrait(u.type,u.job);
    const b=App.stats.base(u); // 직업·성급만 반영한 값보다 높으면 초록색 (강화·유물 보정)
    const enh=(u.enh||[]).filter(k=>App.enh && App.enh.byKey(k));
    const same=App.battle.units().filter(x=>x.type===u.type && (x.job||'')===(u.job||'') && x.star===u.star && !(App.jobs && x.star>=2 && !x.job)).length;
    return `<div class="hd">${src?`<img src="${src}" alt="">`:''}<div><div class="nm">${name}<span class="st">${'★'.repeat(u.star)}</span></div>
        <div class="sub">${T.ico} ${T.name} 계열 · ${tier}</div><span class="tag">${s.role}</span></div></div>
      ${grid([['체력',fmt(s.hp),s.hp>b.hp+0.5],['공격',fmt(s.atk),s.atk>b.atk+0.5],['방어',fmt(s.def),s.def>b.def],['공속',fmt(s.aspd)+'/초',s.aspd>b.aspd+0.01],
        ['사거리',s.range+'칸',s.range>b.range],['초당 피해',fmt(s.dps)], s.heal?['회복',fmt(s.heal)]:null])}
      ${enh.length?`<div class="row enh">강화 ${enh.map(k=>{ const f=App.enh.byKey(k); return `<i style="color:${f.color}">${f.ico} ${f.desc}</i>`; }).join('')}</div>`:''}
      ${J && J.desc?`<div class="desc">${J.desc}</div>`:''}
      ${psv(u.abilityIds ? u.abilityIds() : (J ? J.abilities : []), s.mana)}
      ${u.star<App.battle.MAX_STAR?`<div class="merge">합성: 같은 기물 ${same}/3 ${same>=3?'(곧 합성)':''}</div>`:'<div class="merge">최고 성급</div>'}`;
  }
  function enemyHTML(k){
    const e=App.stats && App.stats.enemy(k); if(!e) return '';
    return `<div class="hd"><img src="${e.src}" alt="" class="flipX"><div><div class="nm">${e.name}</div><div class="sub">적군${e.epic?' · 2×2 칸':''}</div><span class="tag">${e.epic?'EPIC · '+e.role:e.role}</span></div></div>
      ${grid([['체력',fmt(e.hp)],['공격',fmt(e.atk)],['방어',fmt(e.def)],['공속',fmt(e.aspd)+'/초'],['사거리',e.range+'칸'],['초당 피해',fmt(e.dps)]])}
      ${e.desc?`<div class="desc">${e.desc}</div>`:''}
      ${psv(App.units.enemy(k) ? App.units.enemy(k).abilities : [], e.mana)}`;
  }

  let cur=null; // 지금 툴팁을 띄운 요소
  function hide(){ cur=null; const t=$('tip'); if(t) t.classList.remove('show'); }
  function place(t, x, y){
    const z=App.uiZ(), w=t.offsetWidth*SCALE*z, h=t.offsetHeight*SCALE*z, m=12; // 실제로 보이는 크기 (툴팁 배율 × 화면 배율)
    let L=x+18, T=y+18;
    if(L+w>innerWidth-m) L=x-w-18;
    if(T+h>innerHeight-m) T=innerHeight-h-m;
    t.style.left=App.local(Math.max(m,L))+'px'; t.style.top=App.local(Math.max(m,T))+'px'; // 화면 px → style px
  }
  function onMove(e){
    if(e.buttons || document.querySelector('.buGhost')){ hide(); return; } // 드래그 중
    const el=e.target.closest && e.target.closest('#allyGrid .bu, #enemyLayer .en');
    const t=$('tip');
    if(!el){ if(cur) hide(); return; }
    if(el!==cur){
      cur=el;
      let html='', cls='';
      if(el.classList.contains('bu')){ const u=App.battle.units().find(x=>x.uid===+el.dataset.uid); if(u) html=allyHTML(u); }
      else { const k=el.dataset.k; html=enemyHTML(k); const d=App.units.enemy(k); cls = d && d.epic ? 'enemy epic' : 'enemy'; }
      if(!html){ hide(); return; }
      t.className=cls; t.innerHTML=html; void t.offsetWidth; t.classList.add('show');
    }
    place(t, e.clientX, e.clientY);
  }
  App.onBoot(()=>{
    document.body.insertAdjacentHTML('beforeend','<div id="tip"></div>');
    addEventListener('mousemove', onMove);
    addEventListener('pointerdown', hide);
    addEventListener('scroll', hide, true);
  });
  // 합성·승급 등으로 유닛 내용이 바뀌면 다음 움직임 때 새로 그림
  ['unit:merged','unit:added','enh:apply','level:changed','units:changed','unit:abilities'].forEach(ev=>App.on(ev, ()=>{ cur=null; }));
})();
