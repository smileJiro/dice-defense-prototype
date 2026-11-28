'use strict';
/* dev-spawn.js — 디버그 치트: 원하는 유닛을 원하는 칸에 소환
 *  Z를 누른 채 전투 화면(진형)의 빈칸을 클릭 → 모든 직업 초상화가 스크롤 목록으로 뜸 → 고르면 그 칸에 소환 (무료)
 *  · 위쪽에서 성급(★1~3) 선택 · 직군별로 묶어 기본 → 2차 → 3차 순서 · 이름 검색
 *  · Esc · 바깥 클릭 · ✕로 닫힘. 전투 중에는 열리지 않음
 *  · 개발 도구(` 패널·설정 → 치트)에도 '유닛 골라서 소환' 명령 — 첫 빈칸에 소환
 *  필요: App.battle.spawn(u, slot) · App.units (직업 목록) / 있으면 사용: App.portrait · App.dev */
(()=>{
  const $=App.$;
  App.injectCSS(`
#spawnPick{position:fixed;z-index:65;width:560px;max-height:640px;display:none;flex-direction:column;background:#121820;border:2px solid #ffd84a;border-radius:16px;box-shadow:0 20px 60px rgba(0,0,0,.7);color:#e8ecf2;font-size:16px}
#spawnPick.open{display:flex;animation:spIn .16s ease-out}
@keyframes spIn{from{opacity:0;transform:scale(.94)}to{opacity:1;transform:none}}
#spawnPick .hd{display:flex;align-items:center;gap:8px;padding:12px 14px 8px;border-bottom:1px solid #2a3442}
#spawnPick .hd b{font-size:18px;color:#ffd84a;margin-right:auto}
#spawnPick .hd small{font-size:12px;color:#8792a3;font-weight:400;margin-left:6px}
#spawnPick .stars button{font-size:15px;padding:5px 10px;border-radius:8px;background:#1b2330;color:#aeb8c6;border:1px solid #3a4658}
#spawnPick .stars button.on{background:#3a3210;color:#ffd84a;border-color:#ffd84a}
#spawnPick .hd .x{font-size:18px;width:34px;height:32px;padding:0}
#spawnPick input{margin:8px 14px 0;font-size:15px;padding:7px 10px;background:#0c1117;color:#e8ecf2;border:1px solid #2e3744;border-radius:8px}
#spawnPick .list{overflow-y:auto;padding:6px 14px 14px}
#spawnPick .grp{margin:10px 0 6px;font-weight:800;color:#36c2ad;font-size:15px}
#spawnPick .cards{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
#spawnPick .card{position:relative;display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px 4px 8px;border-radius:10px;background:#18202b;border:2px solid #2e3744;cursor:pointer}
#spawnPick .card:hover{border-color:#ffd84a;background:#1f2733}
#spawnPick .card img,#spawnPick .card .ic{width:84px;height:84px;border-radius:8px;object-fit:cover;background:#0f141b}
#spawnPick .card .ic{display:flex;align-items:center;justify-content:center;font-size:40px}
#spawnPick .card span{font-size:13px;font-weight:700;text-align:center;line-height:1.2}
#spawnPick .card i{position:absolute;top:4px;left:6px;font-style:normal;font-size:11px;color:#aeb8c6;background:rgba(0,0,0,.6);border-radius:5px;padding:0 4px}
#spawnPick .card em{position:absolute;top:4px;right:6px;font-style:normal;font-size:12px}
#allyGrid.zPick .slot:empty{outline:2px dashed rgba(255,216,74,.7);outline-offset:-4px;cursor:copy}
#allyGrid .slot.zTarget{outline:3px solid #ffd84a;outline-offset:-4px;background:rgba(255,216,74,.15)}`);

  const TYPE_NM={war:'⚔ 전사', mage:'🔥 마법사', arch:'🏹 궁수', cler:'✙ 성직자'};
  let zDown=false, slot=-1, star=1;
  const typing=()=>/INPUT|SELECT|TEXTAREA/.test(document.activeElement && document.activeElement.tagName);
  const fighting=()=>{ const g=App.battle && App.battle.grid(); return !g || g.classList.contains('fighting'); };
  const panel=()=>$('spawnPick');

  function list(q){
    const jobs=App.units.jobs().filter(J=>!q || J.name.includes(q) || J.id.includes(q.toLowerCase()));
    let h='', grp='';
    for(const J of jobs){
      if(J.type!==grp){ if(grp) h+='</div>'; grp=J.type; h+=`<div class="grp">${TYPE_NM[grp]||grp}</div><div class="cards">`; }
      const src=App.portrait && App.portrait(J.type, J.isBase?null:J.id);
      const mana=J.abilities.some(id=>{ const a=App.abilities && App.abilities.get(id); return a && a.usesMana; });
      h+=`<div class="card" data-job="${J.id}" title="${J.abilities.map(id=>{ const a=App.abilities && App.abilities.get(id); return a ? a.name : id; }).join(', ')}">
        ${src?`<img src="${src}" alt="" draggable="false">`:`<div class="ic">${J.ico}</div>`}<span>${J.name}</span><i>${J.tier}차</i>${J.abilities.length?`<em>${mana?'💧':'◆'}</em>`:''}</div>`;
    }
    return (grp ? h+'</div>' : '<p style="color:#8792a3">찾는 직업이 없어요</p>');
  }
  function render(){ const p=panel(); p.querySelector('.list').innerHTML=list(p.querySelector('input').value.trim()); p.querySelectorAll('.stars button').forEach(b=>b.classList.toggle('on', +b.dataset.s===star)); }
  function mark(on){ document.querySelectorAll('#allyGrid .slot.zTarget').forEach(s=>s.classList.remove('zTarget')); if(on && slot>=0){ const s=document.querySelectorAll('#allyGrid .slot')[slot]; if(s) s.classList.add('zTarget'); } }
  // 칸 옆에 목록 띄우기 (화면 밖으로 안 나가게)
  function open(i, x, y){
    if(fighting()){ App.say('전투 중에는 소환할 수 없어요'); return; }
    slot=i; const p=panel(); p.classList.add('open'); render(); mark(true);
    const z=App.uiZ(), w=p.offsetWidth*z, h=p.offsetHeight*z, m=12;
    let L=x+16, T=y-h/2; if(L+w>innerWidth-m) L=x-w-16; T=Math.max(m, Math.min(T, innerHeight-h-m)); L=Math.max(m, L);
    p.style.left=App.local(L)+'px'; p.style.top=App.local(T)+'px';
    p.querySelector('input').value=''; render();
  }
  function close(){ const p=panel(); if(p) p.classList.remove('open'); mark(false); slot=-1; }
  function pick(jobId){
    const J=App.units.job(jobId); if(!J) return;
    if(fighting()){ close(); return; }
    App.battle.spawn({type:J.type, job:J.isBase?null:J.id, star, n:1, enh:[]}, slot);
    App.say(`🛠 <b>${J.name}</b> ${'★'.repeat(star)} 소환 (치트)`);
    close();
  }
  App.devSpawn={ open, close };

  App.onBoot(()=>{
    document.body.insertAdjacentHTML('beforeend', `<div id="spawnPick" role="dialog" aria-label="유닛 소환 (치트)">
      <div class="hd"><b>🛠 유닛 소환<small>치트 · 무료</small></b><span class="stars"><button data-s="1">★1</button><button data-s="2">★2</button><button data-s="3">★3</button></span><button class="x" title="닫기 (Esc)">✕</button></div>
      <input placeholder="이름으로 찾기 (예: 검성, mage)"><div class="list"></div></div>`);
    const p=panel();
    p.addEventListener('click', e=>{ const c=e.target.closest('.card'); if(c){ pick(c.dataset.job); return; }
      const b=e.target.closest('.stars button'); if(b){ star=+b.dataset.s; render(); return; }
      if(e.target.closest('.x')) close(); });
    p.querySelector('input').addEventListener('input', render);
    p.addEventListener('keydown', e=>{ if(e.key!=='Escape') e.stopPropagation(); }); // 검색 칸에 글자를 쳐도 게임 단축키가 안 눌리게
    // Z 누름 상태 (누르는 동안 빈칸에 점선 표시)
    addEventListener('keydown', e=>{ if(e.code==='KeyZ' && !e.shiftKey && !e.ctrlKey && !typing()){ zDown=true; const g=App.battle.grid(); if(g && !fighting()) g.classList.add('zPick'); }
      if(e.key==='Escape' && p.classList.contains('open')){ e.stopImmediatePropagation(); close(); } }, true);
    const up=()=>{ zDown=false; const g=App.battle && App.battle.grid(); if(g) g.classList.remove('zPick'); };
    addEventListener('keyup', e=>{ if(e.code==='KeyZ') up(); }); addEventListener('blur', up);
    // Z + 빈칸 클릭 → 목록 / 목록 바깥 클릭 → 닫기
    addEventListener('pointerdown', e=>{
      if(p.classList.contains('open') && !p.contains(e.target)){ const s0=e.target.closest && e.target.closest('#allyGrid .slot'); if(!(zDown && s0)) { close(); return; } }
      if(!zDown) return;
      const s=e.target.closest && e.target.closest('#allyGrid .slot'); if(!s) return;
      const i=App.battle.slotOf(s); if(i<0 || !App.battle.isEmpty(i)) return;
      e.preventDefault(); e.stopPropagation(); open(i, e.clientX, e.clientY);
    }, true);
  });
  // 개발 도구 명령 (첫 빈칸에 소환)
  if(App.dev) App.dev.register({id:'spawnPick', group:'소환', name:'유닛 골라서 소환 (Z+빈칸 클릭과 같음)', desc:'진형 첫 빈칸 기준으로 목록을 엶', run:()=>{
    const n=App.battle.dims(), max=n.ally*n.rows; let i=-1; for(let k=0;k<max;k++) if(App.battle.isEmpty(k)){ i=k; break; }
    if(i<0) return '빈칸 없음'; const s=document.querySelectorAll('#allyGrid .slot')[i], r=s.getBoundingClientRect(); open(i, r.right, r.top+r.height/2); return '열림'; }});
})();
