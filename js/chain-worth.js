'use strict';
/* chain-worth.js — 체인 = 소환 가치 (docs/design/08-deckbuilding.md 8.4 · 8.8)
 *  · 가치 = 체인 칸 수 → 'chain:worth' 훅(각인 보너스 · 유물 · 증폭 배율 — order 작은 것부터) → 올림
 *  · 이번 소환 유닛에 붙는 강화 = 'chain:enh' 훅 (무장·수호 각인 등)
 *  · battle.js의 'summon:spawn' 훅으로 가치·강화를 넘김 → battle.js가 9마다 3차 · 3마다 2차 · 나머지 1차로 소환
 *  · 화면: 체인이 한 칸씩 터질 때마다 가치 숫자가 올라가고, 각인이 있는 칸에서 효과 글자(+1 · +2G · ×1.5 …)가 튐
 *          문턱(3 · 6 · 9 · 12)을 넘으면 단계 이름이 커지고, 피니시 문구는 '단계 이름 + 소환 내역' (chain.js 'chain:combo' 훅)
 *  훅 ctx = {type, n, cells:[{r, c, d, cell}]} (cells = 체인 칸 전부, 결과 칸 포함)
 *  보냄: chain:worth {worth, n, type, tiers} (결과 직후 계산) · chain:resolved {cells, worth, type, n} (소환 직전 — 골드·전파 등 칸 효과가 여기서)
 *  받음: chain:plan · chain:step · fx:done · roll:start · board:changed
 *  제공: App.chainWorth = { TIERS, tierOf(worth), compute(ctx) — 봇도 씀 }
 *  필요: App.board · App.hooks · battle.js (App.battle.split) */
(()=>{
  const $=App.$, B=App.board; if(!B) return;
  // 단계: 가치 기준 (8.4 표)
  const TIERS=[
    {min:27, name:'각성 강림', title:'🔥 각성 강림!!!!!', power:8, color:'#ff5a00'},
    {min:12, name:'전설', title:'전설!!!!', power:7, color:'#ff7ad9'},
    {min:9,  name:'강림', title:'강림!!!',  power:6, color:'#ffd84a'},
    {min:6,  name:'대연결', title:'대연결!!', power:5, color:'#ffb23e'},
    {min:3,  name:'전직 체인', title:'전직 체인!', power:3, color:'#8fb4ff'},
    {min:1,  name:'소환', title:'연결!', power:1, color:'#ffffff'},
  ];
  const tierOf=w=>TIERS.find(t=>w>=t.min)||TIERS[TIERS.length-1];
  let cur=null;

  App.injectCSS(`
#worthBox{margin-left:14px;pointer-events:none;display:none;align-items:baseline;gap:8px;padding:2px 12px;border-radius:10px;letter-spacing:0;background:rgba(10,14,20,.88);border:2px solid var(--wc,#fff);box-shadow:0 0 18px -2px var(--wc,#fff)}
#worthBox.show{display:flex}
#worthBox .k{font-size:16px;color:#aeb8c6;font-weight:700}
#worthBox b{font-size:28px;line-height:1;color:var(--wc,#fff);font-weight:900;text-shadow:0 0 12px var(--wc,#fff)}
#worthBox .nm{font-size:18px;font-weight:800;color:var(--wc,#fff)}
#worthBox.bump b{animation:wBump .28s cubic-bezier(.2,1.8,.4,1)}
@keyframes wBump{0%{transform:scale(1.6)}100%{transform:scale(1)}}
.wTick{position:absolute;z-index:15;pointer-events:none;transform:translate(-50%,-50%);font-weight:900;font-size:30px;white-space:nowrap;color:var(--tc,#ffd84a);text-shadow:0 0 10px var(--tc,#ffd84a),0 2px 0 #000;animation:wTick 1s ease-out forwards}
@keyframes wTick{0%{opacity:0;transform:translate(-50%,-30%) scale(.5)}20%{opacity:1;transform:translate(-50%,-90%) scale(1.25)}100%{opacity:0;transform:translate(-50%,-190%) scale(1)}}
.wGate{position:absolute;left:50%;top:-6px;margin-left:-120px;width:240px;text-align:center;z-index:15;pointer-events:none;font-weight:900;font-size:28px;color:var(--tc);text-shadow:0 0 14px var(--tc),0 3px 0 #000;animation:wGate 1.1s cubic-bezier(.2,1.6,.4,1) forwards}
@keyframes wGate{0%{opacity:0;transform:scale(2)}18%{opacity:1;transform:scale(1)}80%{opacity:1}100%{opacity:0;transform:translateY(-14px)}}
body.chainFlash::after{content:'';position:fixed;inset:0;z-index:90;pointer-events:none;background:radial-gradient(circle at 70% 40%,rgba(255,255,255,.85),var(--flc,rgba(255,216,74,.5)) 40%,transparent 75%);animation:chainFlash .7s ease-out forwards}
@keyframes chainFlash{0%{opacity:1}100%{opacity:0}}`);

  // ---- 계산 (화면과 봇이 같이 씀) ----
  function compute(ctx){
    const w=App.hooks.run('chain:worth', ctx.n, ctx);
    const worth=Math.max(1, Math.ceil(w-1e-9));
    const enh=[...new Set(App.hooks.run('chain:enh', [], {...ctx, worth}))]; // (강화 훅은 최종 가치도 봄 — 유물 '불씨')
    return {worth, enh, tiers:App.battle ? App.battle.split(worth) : [1]};
  }

  // ---- 화면 ----
  const wrap=()=>$('boardWrap');
  function box(){ let b=$('worthBox'); if(!b){ b=document.createElement('span'); b.id='worthBox'; b.innerHTML='<span class="k">소환 가치</span><b>0</b><span class="nm"></span>'; const h=document.querySelector('#boardCard h3'); if(h) h.insertBefore(b, $('deckInfo')); else wrap().appendChild(b); } return b; } // 보드 제목 줄 (덱 남은 노드 앞)
  function showWorth(v, bump){
    const b=box(), t=tierOf(v); b.style.setProperty('--wc', t.color); b.querySelector('b').textContent=v; b.querySelector('.nm').textContent=t.name; b.classList.add('show');
    if(bump){ b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
  }
  function tick(r, c, text, color){ const p=B.center(r,c), e=document.createElement('div'); e.className='wTick'; e.style.left=p.x+'px'; e.style.top=(p.y-10)+'px'; e.style.setProperty('--tc', color||'#ffd84a'); e.textContent=text; wrap().appendChild(e); setTimeout(()=>e.remove(), 1050); }
  function gate(t){ const e=document.createElement('div'); e.className='wGate'; e.style.setProperty('--tc', t.color); e.textContent=t.title; wrap().appendChild(e); setTimeout(()=>e.remove(), 1150); }
  function ticksFor(p){ for(const k of p.cell.mods){ const M=B.MODS[k]; if(M && M.tick) tick(p.r, p.c, M.tick, M.color); } }
  function clear(){ cur=null; const b=$('worthBox'); if(b) b.classList.remove('show'); document.querySelectorAll('.wTick,.wGate').forEach(e=>e.remove()); }
  const LNAME={5:'각성Ⅱ', 4:'각성', 3:'3차', 2:'2차', 1:'1차'}; // 단계 (battle.js split — 4·5 = 3차 각성)
  const summary=tiers=>{ const n={}; tiers.forEach(t=>n[t]=(n[t]||0)+1); return [5,4,3,2,1].filter(t=>n[t]).map(t=>`${LNAME[t]}${n[t]>1?' ×'+n[t]:''}`).join(' + '); };

  App.on('chain:plan', ({n, cells})=>{
    const ctx={type:null, n, cells:cells.map((p,i)=>({r:p.r, c:p.c, d:p.d ?? (i?1:0), cell:B.cell(p.r,p.c)}))};
    ctx.type=ctx.cells[0] && ctx.cells[0].cell.type;
    const res=compute(ctx); cur={...ctx, ...res, shown:0, gated:0};
    App.emit('chain:worth', {worth:res.worth, n, type:ctx.type, tiers:res.tiers});
    // 체인이 없으면(1칸) 바로 표시
    if(n<=1){ showWorth(res.worth, true); ticksFor(ctx.cells[0]); if(res.worth>1) gate(tierOf(res.worth)); }
  });
  // 칸이 터질 때마다: 지금까지 터진 칸의 기본 가치(칸 수 + 쌍둥이) 표시 · 각인 글자 · 문턱 넘으면 단계 이름
  App.on('chain:step', ({d})=>{
    if(!cur) return;
    const done=cur.cells.filter(p=>p.d===d); done.forEach(ticksFor);
    const upTo=cur.cells.filter(p=>p.d<=d), base=upTo.length+upTo.reduce((a,p)=>a+(p.cell.has('twin')?1:0),0);
    showWorth(base, true);
    const t=tierOf(base); if(t.min>1 && t.min>cur.gated){ cur.gated=t.min; gate(t); }
  });
  // 피니시 문구: 단계 이름 + 소환 내역
  App.hooks.on('chain:combo', (t, {n})=>{
    if(!cur) return t; const T=tierOf(cur.worth);
    showWorth(cur.worth, true);
    if(cur.worth>=9){ document.body.style.setProperty('--flc', T.color+'88'); document.body.classList.remove('chainFlash'); void document.body.offsetWidth; document.body.classList.add('chainFlash'); setTimeout(()=>document.body.classList.remove('chainFlash'), 750); App.shake($('battle'), 6+T.power, 0.4); }
    return {title:T.title, sub:`🔗 ${n} · 가치 ${cur.worth} → ${summary(cur.tiers)}`, power:Math.max(t.power, T.power)};
  });
  // battle.js 소환에 가치·강화 넘기기
  App.hooks.on('summon:spawn', (sp)=>{ if(!cur) return sp; return {...sp, worth:cur.worth, unit:{...sp.unit, enh:[...new Set([...(sp.unit.enh||[]), ...cur.enh])]}}; });
  // 소환 직전: 칸 효과(골드·전파 등)가 받는 신호 — battle.js보다 먼저 등록돼 있어도 순서 무관 (cur는 소환 뒤 비움)
  App.on('fx:done', ()=>{ if(!cur) return; const c=cur; App.emit('chain:resolved', {cells:c.cells, worth:c.worth, type:c.type, n:c.n}); setTimeout(()=>{ if(cur===c) cur=null; }, 0); });
  App.on('roll:start', ({i})=>{ if(App.isBoardRoll(i)) clear(); });
  App.on('board:changed', ({source})=>{ if(source!=='cycle') clear(); });

  App.chainWorth={ TIERS, tierOf, compute, summary };
})();
