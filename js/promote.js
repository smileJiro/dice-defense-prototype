'use strict';
/* promote.js — 직업 트리 + 승급 창 (전투 화면 위에 뜸)
 *  합성으로 성급이 오르면(unit:merged) 또는 2성 이상으로 들어온 유닛이 직업이 없으면(unit:added) 승급 창을 띄움
 *  2성: 직군의 2차 직업 두 갈래 중 선택 (아래에 그다음 3차 직업을 미리 보여 줌)
 *  3성: 지금 직업에서 이어지는 3차 직업 두 갈래 중 선택 (직업 없이 3성이 되면 2차 → 3차 순서로 두 번 고름)
 *  여러 개가 동시에 생기면 차례로 띄움. 고르면 App.battle.setJob → 연쇄 합성 확인
 *  제공: App.jobs = { info(key), children(type, job) }     받음: unit:merged · unit:added
 *  필요: App.battle(battle.js), #battle — 직업 트리는 아래 JOBS 표만 고치면 됨 (임시 기획안) */
(()=>{
  const $=App.$, SCALE=1.4; // 승급 창 크기 배율 (전투 화면에 안 들어가면 자동으로 줄임)
  // 직업 표: parent=null 이면 그 직군의 2차 직업, parent가 있으면 그 직업의 3차 직업
  // 아이콘: 단색 기호, 서로 겹치지 않음. ︎ = 컬러 이모지가 아닌 글자 모양으로 고정
  const V='︎';
  const JOBS={
    // 전사 (기본 ♟)
    knight:     {type:'war',  parent:null,       name:'기사',     ico:'♞'+V, desc:'단단한 방어 · 앞줄에서 버팀'},
    berserker:  {type:'war',  parent:null,       name:'광전사',   ico:'☠'+V, desc:'강한 공격 · 체력이 낮을수록 강해짐'},
    paladin:    {type:'war',  parent:'knight',   name:'성기사',   ico:'⚜'+V, desc:'방어 + 주변 아군 회복'},
    guardian:   {type:'war',  parent:'knight',   name:'수호기사', ico:'♖'+V, desc:'옆 아군의 피해를 대신 받음'},
    swordsaint: {type:'war',  parent:'berserker',name:'검성',     ico:'✢'+V, desc:'연속 베기 · 공격 속도 증가'},
    warlord:    {type:'war',  parent:'berserker',name:'전쟁군주', ico:'♚'+V, desc:'주변 아군 공격력 증가'},
    // 마법사 (기본 ✶)
    pyro:       {type:'mage', parent:null,       name:'화염술사', ico:'☼'+V, desc:'범위 화염 공격'},
    frost:      {type:'mage', parent:null,       name:'빙결술사', ico:'❆'+V, desc:'적을 느리게 만듦'},
    archmage:   {type:'mage', parent:'pyro',     name:'대마법사', ico:'✹'+V, desc:'강력한 광역 폭발'},
    inferno:    {type:'mage', parent:'pyro',     name:'폭염술사', ico:'♨'+V, desc:'지속 화상 피해'},
    frostlord:  {type:'mage', parent:'frost',    name:'서리군주', ico:'✻'+V, desc:'넓은 범위를 얼림'},
    chrono:     {type:'mage', parent:'frost',    name:'시간술사', ico:'⧗'+V, desc:'적의 행동을 늦춤'},
    // 궁수 (기본 ➳)
    sniper:     {type:'arch', parent:null,       name:'저격수',   ico:'⌖'+V, desc:'긴 사거리 · 강한 한 발'},
    ranger:     {type:'arch', parent:null,       name:'연사수',   ico:'⇉'+V, desc:'빠른 연사'},
    hawkeye:    {type:'arch', parent:'sniper',   name:'매의 눈',  ico:'◉'+V, desc:'치명타 저격'},
    shadow:     {type:'arch', parent:'sniper',   name:'그림자궁수',ico:'☽'+V, desc:'뒷줄 적을 먼저 노림'},
    storm:      {type:'arch', parent:'ranger',   name:'폭풍궁수', ico:'⋙'+V, desc:'여러 발을 한꺼번에'},
    arbalest:   {type:'arch', parent:'ranger',   name:'석궁장인', ico:'⇥'+V, desc:'적을 꿰뚫는 사격'},
    // 성직자 (기본 ☥)
    healer:     {type:'cler', parent:null,       name:'치유사',   ico:'✙'+V, desc:'아군 회복'},
    judge:      {type:'cler', parent:null,       name:'심판관',   ico:'⚖'+V, desc:'적에게 신성 피해'},
    archbishop: {type:'cler', parent:'healer',   name:'대주교',   ico:'✟'+V, desc:'넓은 범위 회복'},
    lifebinder: {type:'cler', parent:'healer',   name:'생명술사', ico:'✿'+V, desc:'쓰러진 아군 1회 부활'},
    crusader:   {type:'cler', parent:'judge',    name:'성전사',   ico:'⛨'+V, desc:'근접 + 신성 공격'},
    exorcist:   {type:'cler', parent:'judge',    name:'퇴마사',   ico:'❂'+V, desc:'적의 강화를 지움'},
  };
  const children=(type, job)=>Object.keys(JOBS).filter(k=>JOBS[k].type===type && JOBS[k].parent===(job||null));
  App.jobs={ info:k=>JOBS[k], children, JOBS };

  App.injectCSS(`
#promo{position:absolute;inset:0;z-index:30;display:none;align-items:center;justify-content:center;background:rgba(6,9,14,.72);backdrop-filter:blur(3px)}
#promo.show{display:flex;animation:promoIn .25s ease-out}
@keyframes promoIn{from{opacity:0}to{opacity:1}}
/* 크기 배율 --ps (기본 1.4, 전투 화면에 안 들어가면 render에서 자동으로 줄임) */
#promo .panel{flex-shrink:0;min-width:620px;padding:22px 26px;border-radius:18px;background:linear-gradient(180deg,#1e2633,#141a23);border:1px solid #3a4658;box-shadow:0 20px 60px rgba(0,0,0,.6),0 0 0 1px rgba(255,216,74,.15);text-align:center;transform:scale(var(--ps,1.4));animation:promoPop .35s cubic-bezier(.2,1.5,.4,1)}
@keyframes promoPop{from{transform:scale(calc(var(--ps,1.4) * .85))}to{transform:scale(var(--ps,1.4))}}
#promo h2{margin:0;font-size:26px;letter-spacing:2px;color:#ffd84a;text-shadow:0 0 14px rgba(255,216,74,.5)}
#promo .sub{color:#9aa6b6;font-size:13px;margin:4px 0 16px}
#promo .tree{display:flex;align-items:center;justify-content:center;gap:14px}
#promo .node{display:flex;flex-direction:column;align-items:center;gap:4px;padding:10px 12px;border-radius:12px;background:#212a37;border:1px solid #3a4658;min-width:92px}
#promo .node b{font-size:28px;line-height:1}
#promo .node span{font-size:12px;color:#c3ccd9}
#promo .node.cur{border-color:#eaf2ff;box-shadow:0 0 14px rgba(234,242,255,.35)}
#promo .node.past{opacity:.55}
#promo .arrow{color:#5f6b7c;font-size:20px}
#promo .opts{display:flex;flex-direction:column;gap:12px}
#promo .opt{display:flex;align-items:center;gap:14px;text-align:left;padding:12px 16px;border-radius:14px;background:linear-gradient(180deg,#2a3546,#212a37);border:2px solid #44526a;cursor:pointer;min-width:340px;transition:transform .1s,border-color .1s,box-shadow .1s}
#promo .opt:hover{transform:translateX(4px);border-color:#ffd84a;box-shadow:0 0 18px rgba(255,216,74,.3)}
#promo .opt .ic{font-size:34px;width:46px;text-align:center;color:#fff}
#promo .opt .nm{font-size:17px;font-weight:800}
#promo .opt .nm kbd{font-size:11px;color:#9aa6b6;background:#1a212c;border:1px solid #3a4658;border-radius:4px;padding:0 5px;margin-left:6px;font-weight:400}
#promo .opt .ds{font-size:12px;color:#9aa6b6;margin-top:2px}
#promo .opt .nx{display:flex;gap:6px;margin-top:6px;font-size:11px;color:#7d8899}
#promo .opt .nx i{font-style:normal;background:#1a212c;border:1px dashed #3a4658;border-radius:6px;padding:1px 6px}
#promo .stars{color:#ffd84a;letter-spacing:2px}
/* 초상화 (portraits.js가 있을 때) */
#promo .node .np{width:84px;height:84px;border-radius:10px;object-fit:cover;border:2px solid #3a4658}
#promo .node.cur .np{border-color:#eaf2ff}
#promo .opt .ic{width:auto}
#promo .opt .op{width:104px;height:104px;border-radius:12px;object-fit:cover;border:2px solid #44526a;display:block;transition:border-color .1s}
#promo .opt:hover .op{border-color:#ffd84a}
#promo .opt .nx i{display:inline-flex;align-items:center;gap:5px;padding:2px 7px 2px 2px}
#promo .opt .nx .xp{width:26px;height:26px;border-radius:5px;object-fit:cover;opacity:.85}
#promo .opt{min-width:420px}`);

  const queue=[]; let open=null;
  function nameOf(u){ return u.job ? JOBS[u.job].name : App.board.TYPES[u.type].name; }
  // 지금 고를 단계: 2성이고 직업 없음 → 2차 / 3성이고 2차 직업 → 3차 / 3성이고 직업 없음 → 2차 먼저
  function stepFor(u){
    const tier = u.job ? (JOBS[u.job].parent ? 3 : 2) : 1;
    if(u.star>=2 && tier===1) return {opts:children(u.type,null), tier:2};
    if(u.star>=3 && tier===2) return {opts:children(u.type,u.job), tier:3};
    return null;
  }
  function request(u){ if(!stepFor(u)) return; if(open && open.uid===u.uid) return; if(queue.some(x=>x.uid===u.uid)) return; queue.push(u); next(); }
  function next(){
    if(open || !queue.length) return;
    const u=queue.shift(); if(!App.battle.units().includes(u)) return next();
    const st=stepFor(u); if(!st) return next();
    open=u; render(u, st);
  }
  // 그림: portraits.js가 있으면 직업 초상화, 없으면 아이콘
  const pic=(type, job, ico, cls)=>{ const src=App.portrait && App.portrait(type, job); return src ? `<img class="${cls}" src="${src}" alt="" draggable="false">` : `<b>${ico}</b>`; };
  function render(u, st){
    const T=App.board.TYPES[u.type], path=[{job:null, ico:T.ico, name:T.name, past:true}];
    if(u.job) path.push({job:u.job, ico:JOBS[u.job].ico, name:JOBS[u.job].name, past:true});
    path[path.length-1].cur=true;
    const nodes=path.map(p=>`<div class="node ${p.cur?'cur':''} ${p.past&&!p.cur?'past':''}">${pic(u.type,p.job,p.ico,'np')}<span>${p.name}</span></div>`).join('<div class="arrow">▶</div>');
    const opts=st.opts.map((k,i)=>{ const j=JOBS[k], nx=children(u.type,k);
      return `<div class="opt" data-k="${k}"><div class="ic">${pic(u.type,k,j.ico,'op')}</div><div><div class="nm">${j.ico} ${j.name}<kbd>${i+1}</kbd></div><div class="ds">${j.desc}</div>
        ${nx.length?`<div class="nx">다음 승급 ▸ ${nx.map(c=>`<i>${pic(u.type,c,'','xp')}${JOBS[c].name}</i>`).join('')}</div>`:'<div class="nx">최종 직업</div>'}</div></div>`; }).join('');
    $('promo').innerHTML=`<div class="panel"><h2>승급!</h2><div class="sub">${nameOf(u)} <span class="stars">${'★'.repeat(u.star)}</span> — ${st.tier}차 직업을 고르세요</div>
      <div class="tree">${nodes}<div class="arrow">▶</div><div class="opts">${opts}</div></div></div>`;
    $('promo').classList.add('show');
    // 1.4배가 전투 화면보다 크면 들어갈 만큼만 (여백 4%)
    const pn=$('promo').querySelector('.panel'), box=$('promo'); // offset 크기끼리 비교 (화면 배율과 무관)
    const fit=Math.min(SCALE, box.offsetWidth*0.96/pn.offsetWidth, box.offsetHeight*0.96/pn.offsetHeight);
    pn.style.setProperty('--ps', fit.toFixed(3));
    $('promo').querySelectorAll('.opt').forEach(el=>el.onclick=()=>choose(el.dataset.k));
  }
  function choose(k){
    const u=open; if(!u) return;
    open=null; $('promo').classList.remove('show');
    App.battle.setJob(u.uid, k);   // 직업 확정 → (battle.js) 연쇄 합성 확인
    if(stepFor(u)) request(u);     // 직업 없이 3성이 된 경우: 이어서 3차 고르기
    setTimeout(next, 150);
  }
  App.on('unit:merged', ({u})=>request(u));
  // 판매 등으로 유닛이 빠지면: 그 유닛의 승급 창은 닫고 대기열에서도 뺌
  function drop(u){ const i=queue.indexOf(u); if(i>=0) queue.splice(i,1); if(open===u){ open=null; $('promo').classList.remove('show'); setTimeout(next, 150); } }
  App.on('unit:removed', ({u})=>drop(u));
  App.on('unit:cleared', ()=>{ queue.length=0; if(open){ open=null; $('promo').classList.remove('show'); } });
  App.on('unit:added', ({u})=>{ if(u.star>=2 && !u.job) request(u); });
  App.onBoot(()=>{
    const b=$('battle'); if(!b) return;
    b.insertAdjacentHTML('beforeend', '<div id="promo"></div>');
    addEventListener('keydown', e=>{ if(!open) return; const opts=$('promo').querySelectorAll('.opt'); const i={Digit1:0,Digit2:1}[e.code]; if(i!=null && opts[i]){ e.preventDefault(); choose(opts[i].dataset.k); } });
  });
})();
