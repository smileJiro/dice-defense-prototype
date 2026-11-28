'use strict';
/* tooltip.js — 전투 화면 캐릭터에 마우스를 올리면 능력치 툴팁 (아군 유닛 · 적군)
 *  아군: 이름·단계(차수)·직군/직업·역할, 능력치(체력·공격·방어·공속·사거리·초당 피해·회복), 강화, 직업 설명, 합성 진행(같은 기물 n/3)
 *  적군: 이름·역할(EPIC), 능력치, 설명
 *  유닛 칸 옆에 고정(화면 밖으로 안 나가게) — 마우스를 툴팁 안으로 옮길 수 있고, 벗어나면 잠깐 뒤 닫힘. 드래그 중에는 숨김
 *  어빌리티 위젯: 아이콘 한 줄 → 아이콘에 마우스를 올리면(또는 Tab) 설명 말풍선 (종류·마나·발동 조건·설명·아이템으로 받음)
 *  필요: App.battle(battle.js) · App.stats(stats.js) · App.units(units.js) / 있으면 사용: App.enh(enhance.js), App.enemies, App.portrait
 *  제공: App.tooltip (battle.js는 이게 있으면 기본 title 말풍선을 끔) */
(()=>{
  const $=App.$;
  const SCALE=1.4; // 툴팁 전체 크기 배율
  App.tooltip={ SCALE };
  App.injectCSS(`
#tip{position:fixed;z-index:80;pointer-events:none;min-width:230px;max-width:300px;padding:10px 12px;border-radius:12px;background:rgba(14,18,25,.96);border:1px solid #3a4658;box-shadow:0 12px 30px rgba(0,0,0,.6);color:#e8ecf2;font-size:12px;line-height:1.45;opacity:0;transform-origin:0 0;transform:scale(${SCALE*0.96});transition:opacity .12s,transform .12s}
#tip.show{opacity:1;transform:scale(${SCALE});pointer-events:auto} /* 보일 때만 마우스로 들어갈 수 있음 (어빌리티 아이콘) */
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
/* 어빌리티 위젯: 아이콘 한 줄 → 아이콘에 마우스를 올리면 아래에 설명 말풍선 (툴팁 안이라 CSS만으로) */
#tip .abSec{margin-top:8px;padding-top:7px;border-top:1px solid #2a3442}
#tip .abHd{display:flex;justify-content:space-between;align-items:baseline;font-size:10px;color:#8792a3;margin-bottom:5px}
#tip .abRow{position:relative;display:flex;flex-wrap:wrap;gap:8px;padding:2px 0 6px}
#tip .abIc{position:static;width:34px;height:34px;border-radius:9px;display:flex;align-items:center;justify-content:center;font-size:18px;cursor:help;outline:none;
  background:radial-gradient(circle at 50% 35%,#2a3446,#141a23);border:2px solid #44526a;box-shadow:inset 0 0 8px rgba(0,0,0,.6);transition:border-color .1s,box-shadow .1s}
#tip .abIc.mana{border-color:#3d8bff;box-shadow:inset 0 0 8px rgba(0,0,0,.6),0 0 6px rgba(61,139,255,.45)}
#tip .abIc.passive{border-color:#9a7b3a}
#tip .abIc .face{position:relative;display:flex;align-items:center;justify-content:center;width:100%;height:100%}
#tip .abIc .bd{position:absolute;right:-7px;bottom:-6px;min-width:12px;padding:0 3px;border-radius:6px;font:800 8px/12px sans-serif;text-align:center;color:#fff;background:#1f5fb4;box-shadow:0 0 0 1px #0c1117}
#tip .abIc.passive .bd{background:#7a5c1e}
#tip .abIc .it{position:absolute;right:-5px;top:-7px;font-size:9px;color:#ffd84a;text-shadow:0 0 3px #000}
#tip .abIc:hover,#tip .abIc:focus-visible{border-color:#ffd84a;box-shadow:0 0 0 2px rgba(255,216,74,.35),inset 0 0 8px rgba(0,0,0,.6)} /* (transform 금지: 말풍선 위치 기준이 아이콘으로 바뀜) */
#tip .abTip{display:none;position:absolute;left:-2px;right:-2px;top:calc(100% + 6px);z-index:2;padding:8px 10px;border-radius:9px;cursor:default;
  background:#0c1117;border:1px solid #ffd84a;box-shadow:0 10px 24px rgba(0,0,0,.7);font-size:11px;line-height:1.5;color:#c3ccd9}
#tip .abIc:hover .abTip,#tip .abIc:focus-visible .abTip{display:block}
#tip.abUp .abTip{top:auto;bottom:calc(100% + 6px)}
#tip .abTip b{display:block;font-size:13px;color:#ffe9a0;margin-bottom:2px}
#tip .abTip .ch{display:inline-block;font-size:10px;padding:0 6px;border-radius:5px;margin:0 3px 4px 0;background:#1b2330;border:1px solid #3a4658;color:#aeb8c6}
#tip .abTip .ch.mana{border-color:#3d8bff;color:#bfe0ff}
#tip .abTip .ch.item{border-color:#ffd84a;color:#ffd84a}
#tip .abHint{font-size:10px;color:#5d6878}`);

  const fmt=v=>v>=100?Math.round(v).toLocaleString():(Math.round(v*10)/10).toString();
  const grid=items=>`<div class="grid">${items.filter(Boolean).map(([k,v,up])=>`<span>${k}</span><b${up?' class="up"':''}>${v}</b>`).join('')}</div>`;

  // 어빌리티 위젯: 아이콘 한 줄 (마나 어빌리티 = 파란 테두리 + 마나 숫자, 패시브 = 금색 테두리 + P, 아이템으로 받음 = ✚)
  //  아이콘에 마우스를 올리면(또는 Tab으로 고르면) 아래에 설명 말풍선 — 종류 · 발동 조건 · 설명 · 받은 곳
  const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
  function when(a){ const d=a.def, A=App.abilities, t=A.TRIGGERS[d.on]||d.on;
    if(a.usesMana) return '마나가 가득 차면 자동 사용';
    if(d.on==='every') return `${d.value}초마다`; if(d.on==='hpBelow') return `체력 ${Math.round((d.value??0.5)*100)}% 아래로 처음 내려갔을 때`;
    return t+(d.every>1?` · ${d.every}번마다`:'')+(d.chance<1?` · 확률 ${Math.round(d.chance*100)}%`:'')+(d.cooldown?` · 대기 ${d.cooldown}초`:'')+(d.once?' · 전투당 한 번':''); }
  function abilities(list, mana){
    const A=App.abilities; if(!A || !list || !list.length) return '';
    const items=list.map(x=>({a:A.get(x.id||x), src:x.source||'job'})).filter(x=>x.a);
    if(!items.length) return '';
    return `<div class="abSec"><div class="abHd"><span>어빌리티 ${items.length}</span><span class="abHint">아이콘에 마우스를 올리면 설명</span></div><div class="abRow">${items.map(({a, src})=>{
      const m=a.usesMana, item=src!=='job';
      return `<div class="abIc ${m?'mana':'passive'}" tabindex="0"><span class="face">${a.icon}<span class="bd">${m?(mana||a.def.mana||100):'P'}</span>${item?'<span class="it">✚</span>':''}</span>
        <div class="abTip"><b>${a.icon} ${esc(a.name)}</b><span class="ch${m?' mana':''}">${m?`액티브 · 마나 ${mana||a.def.mana||100}`:'패시브'}</span><span class="ch">${esc(when(a))}</span>${item?'<span class="ch item">✚ 아이템으로 받음</span>':''}<br>${esc(a.desc)}</div></div>`; }).join('')}</div></div>`;
  }
  function allyHTML(u){
    const s=App.stats && App.stats.ally(u); if(!s) return '';
    const T=App.board.TYPES[u.type], J=App.units.job(u.job || u.type);
    const name=J ? J.name : T.name, tier=(u.tier>=2 && !u.job) ? u.tier+'차 전직 대기' : ['','1차 기본 직군','2차 직업','3차 직업'][u.tier||1];
    const src=App.portrait && App.portrait(u.type,u.job);
    const b=App.stats.base(u); // 직업·단계만 반영한 값보다 높으면 초록색 (강화·유물 보정)
    const enh=(u.enh||[]).filter(k=>App.enh && App.enh.byKey(k));
    const same=App.battle.units().filter(x=>x.type===u.type && (x.job||'')===(u.job||'') && x.tier===u.tier && !(App.jobs && x.tier>=2 && !x.job)).length;
    return `<div class="hd">${src?`<img src="${src}" alt="">`:''}<div><div class="nm">${name}</div>
        <div class="sub">${T.ico} ${T.name} 계열 · ${tier}</div><span class="tag">${s.role}</span></div></div>
      ${grid([['체력',fmt(s.hp),s.hp>b.hp+0.5],['공격',fmt(s.atk),s.atk>b.atk+0.5],['방어',fmt(s.def),s.def>b.def],['공속',fmt(s.aspd)+'/초',s.aspd>b.aspd+0.01],
        ['사거리',s.range+'칸',s.range>b.range],['초당 피해',fmt(s.dps)], s.heal?['회복',fmt(s.heal)]:null])}
      ${enh.length?`<div class="row enh">강화 ${enh.map(k=>{ const f=App.enh.byKey(k); return `<i style="color:${f.color}">${f.ico} ${f.desc}</i>`; }).join('')}</div>`:''}
      ${J && J.desc?`<div class="desc">${J.desc}</div>`:''}
      ${abilities(u.abilityIds ? u.abilityIds() : (J ? J.abilities : []), s.mana)}
      ${(u.tier>=2 && !u.job) ? '<div class="merge">전직할 직업을 고르는 중</div>' : u.tier<App.battle.MAX_TIER?`<div class="merge">전직: 같은 유닛 ${same}/3 ${same>=3?'(곧 전직)':''}</div>`:'<div class="merge">최종 전직 (3차)</div>'}`;
  }
  function enemyHTML(k){
    const e=App.stats && App.stats.enemy(k); if(!e) return '';
    return `<div class="hd"><img src="${e.src}" alt="" class="flipX"><div><div class="nm">${e.name}</div><div class="sub">적군${e.epic?' · 2×2 칸':''}</div><span class="tag">${e.epic?'EPIC · '+e.role:e.role}</span></div></div>
      ${grid([['체력',fmt(e.hp)],['공격',fmt(e.atk)],['방어',fmt(e.def)],['공속',fmt(e.aspd)+'/초'],['사거리',e.range+'칸'],['초당 피해',fmt(e.dps)]])}
      ${e.desc?`<div class="desc">${e.desc}</div>`:''}
      ${abilities(App.units.enemy(k) ? App.units.enemy(k).abilities : [], e.mana)}`;
  }

  // 위치: 유닛 칸 바로 옆(오른쪽, 자리가 없으면 왼쪽)에 고정 — 커서를 따라다니지 않아서 툴팁 안의 어빌리티 아이콘으로 마우스를 옮길 수 있음
  //  유닛에서 마우스가 벗어나도 잠깐(GRACE) 기다렸다가 닫음 → 그 사이 툴팁 위로 들어오면 유지
  const GRACE=220;
  let cur=null, hideT=0; // cur: 지금 툴팁을 띄운 요소
  function hide(){ clearTimeout(hideT); cur=null; const t=$('tip'); if(t) t.classList.remove('show'); }
  const later=()=>{ clearTimeout(hideT); hideT=setTimeout(hide, GRACE); };
  function place(t, el){
    const r=el.getBoundingClientRect(), z=App.uiZ(), w=t.offsetWidth*SCALE*z, h=t.offsetHeight*SCALE*z, m=12, gap=8; // 실제로 보이는 크기 (툴팁 배율 × 화면 배율)
    let L=r.right+gap, T=r.top;
    if(L+w>innerWidth-m) L=r.left-w-gap;
    if(T+h>innerHeight-m) T=innerHeight-h-m;
    t.style.left=App.local(Math.max(m,L))+'px'; t.style.top=App.local(Math.max(m,T))+'px'; // 화면 px → style px
    t.classList.toggle('abUp', innerHeight-(Math.max(m,T)+h) < 130*SCALE*z); // 아래 공간이 좁으면 어빌리티 설명을 아이콘 위로
  }
  function onMove(e){
    if(e.buttons || document.querySelector('.buGhost')){ hide(); return; } // 드래그 중
    const t=$('tip');
    if(cur && t.contains(e.target)){ clearTimeout(hideT); return; } // 툴팁 안 (어빌리티 아이콘 보는 중)
    const el=e.target.closest && e.target.closest('#allyGrid .bu, #enemyLayer .en');
    if(!el){ if(cur) later(); return; }
    clearTimeout(hideT);
    if(el!==cur){
      cur=el;
      let html='', cls='';
      if(el.classList.contains('bu')){ const u=App.battle.units().find(x=>x.uid===+el.dataset.uid); if(u) html=allyHTML(u); }
      else { const k=el.dataset.k; html=enemyHTML(k); const d=App.units.enemy(k); cls = d && d.epic ? 'enemy epic' : 'enemy'; }
      if(!html){ hide(); return; }
      t.className=cls; t.innerHTML=html; void t.offsetWidth; t.classList.add('show');
      place(t, el);
    }
  }
  App.onBoot(()=>{
    document.body.insertAdjacentHTML('beforeend','<div id="tip"></div>');
    addEventListener('mousemove', onMove);
    addEventListener('pointerdown', e=>{ const t=$('tip'); if(t && t.contains(e.target)) return; hide(); }); // 툴팁 안 클릭은 유지
    addEventListener('scroll', e=>{ const t=$('tip'); if(t && t.contains(e.target)) return; hide(); }, true);
  });
  // 합성·승급 등으로 유닛 내용이 바뀌면 닫음 (다시 올리면 새로 그림)
  ['unit:merged','unit:added','enh:apply','level:changed','units:changed','unit:abilities'].forEach(ev=>App.on(ev, hide));
})();
