'use strict';
/* relics.js — 유물: 판이 끝날 때까지 규칙을 비트는 상시 효과 (docs/design/08-deckbuilding.md 8.7)
 *  유물 하나 = DEFS의 정의 + 아래 효과(훅·이벤트 — 가진 유물만 발동). 상점 아이템(RelicItem)으로도 등록
 *  얻는 곳: 보스 보상(draft.js — 3개 중 1개) · 상점
 *  화면: 전투 화면 오른쪽 위(기지·골드 아래)에 가진 유물 아이콘 (마우스를 올리면 설명)
 *  새 판이면 비움
 *  보냄: relic:added {id}     받음: game:run · game:stage · result · chain:resolved · deck:cycle
 *  제공: App.relics = { DEFS, has(id), add(id), owned(), offer(n) 안 가진 유물 n개 무작위, reset() }
 *  필요: App.hooks · App.board / 있으면 App.items(상점 진열) · App.deck · App.chainWorth */
(()=>{
  const $=App.$;
  const DEFS=[
    {id:'link',      icon:'🔗', name:'연결의 고리',     price:12, desc:'모든 체인의 소환 가치 +1'},
    {id:'chalice',   icon:'🏆', name:'황금 잔',         price:10, desc:'체인이 5칸 이상이면 +4골드'},
    {id:'hourglass', icon:'⏳', name:'순환의 모래시계', price:10, desc:'덱이 순환할 때마다 +6골드'},
    {id:'hunter',    icon:'🎯', name:'사냥꾼의 눈',     price:14, desc:'스테이지 첫 소환은 결과 칸이 그 행에서 가장 큰 체인 칸으로 옮겨감'},
    {id:'crown',     icon:'👑', name:'왕의 증표',       price:12, desc:'3차 유닛 공격력 +25%'},
    {id:'seed',      icon:'🌱', name:'생명의 씨앗',     price:11, desc:'덱이 순환할 때 무작위 노드 2개에 ⧉ 쌍둥이 각인'},
    {id:'echo',      icon:'🔔', name:'메아리',          price:12, desc:'스테이지 첫 체인의 노드는 소진되지 않음'},
    {id:'banner',    icon:'⚖', name:'결속의 깃발',     price:12, desc:'직군 결속이 한 단계씩 쉽게 열림 (2·4·6기 → 1·3·5기)'},
    {id:'stone',     icon:'💎', name:'연금술사의 돌',   price:8,  desc:'유닛 판매 가격 2배'},
    {id:'ember',     icon:'🔥', name:'불씨',            price:12, desc:'소환 가치 9 이상이면 그 소환 유닛 모두 공격력·신속 강화'},
  ];
  const byId=id=>DEFS.find(d=>d.id===id);
  const owned=new Set();
  let muted=false; // 봇·편집기처럼 원본 수치가 필요할 때 유물 효과를 잠시 끔
  const has=id=>!muted && owned.has(id);

  App.injectCSS(`
#relicBar{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:6px;max-width:260px;pointer-events:auto}
#relicBar i{font-style:normal;width:44px;height:44px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:26px;background:rgba(10,14,20,.86);border:1px solid #c58cff;box-shadow:0 0 10px -2px #c58cff;cursor:help}
#relicBar i.new{animation:relicNew 1s cubic-bezier(.2,1.6,.4,1)}
@keyframes relicNew{0%{transform:scale(2.2);box-shadow:0 0 40px 10px #c58cff}100%{transform:scale(1)}}`);

  function render(fresh){
    const host=document.querySelector('#hud .hRight'); if(!host) return;
    let bar=$('relicBar'); if(!bar){ bar=document.createElement('div'); bar.id='relicBar'; host.appendChild(bar); }
    bar.innerHTML=[...owned].map(id=>{ const d=byId(id); return `<i class="${id===fresh?'new':''}" title="${d.name} — ${d.desc}">${App.glyph ? App.glyph(d.icon, 2) : d.icon}</i>`; }).join('');
  }
  function add(id){ if(!byId(id) || owned.has(id)) return false; owned.add(id); render(id); const d=byId(id); App.say(`✨ 유물 <b>${d.icon} ${d.name}</b> — ${d.desc}`); App.emit('relic:added', {id}); App.emit('gate:changed'); return true; }
  function offer(n){ return DEFS.filter(d=>!owned.has(d.id)).sort(()=>Math.random()-.5).slice(0, n); }
  function reset(){ owned.clear(); render(); }

  // ---- 효과 (가진 유물만) ----
  let stageFirstSummon=true, stageFirstChain=true;
  App.on('game:stage', ()=>{ stageFirstSummon=true; stageFirstChain=true; });
  App.hooks.on('chain:worth', (w)=> has('link') ? w+1 : w, 10);
  App.on('chain:resolved', ({n})=>{ if(has('chalice') && n>=5){ App.emit('gold:add', {n:4, reason:'relic:chalice'}); App.sayMore(' <b style="color:#ffd84a">🏆 +4G</b>'); } });
  App.on('deck:cycle', ()=>{
    if(has('hourglass')){ App.emit('gold:add', {n:6, reason:'relic:hourglass'}); App.sayMore(' <b style="color:#ffd84a">⏳ +6G</b>'); }
    if(has('seed') && App.board){ const B=App.board, pool=[]; B.model().forEach((cl,r,c)=>{ if(cl && !cl.has('twin')) pool.push([r,c]); });
      pool.sort(()=>Math.random()-.5).slice(0,2).forEach(([r,c])=>B.setCell(r,c,{addMod:'twin'},'relic:seed')); App.sayMore(' <b style="color:#5ce0d0">🌱 쌍둥이 각인 +2</b>'); }
  });
  // 사냥꾼의 눈: 미끄러짐(덱 순환, order 0) 뒤에 — 그 행의 대기 노드 중 소환 가치가 가장 큰 칸으로
  App.hooks.on('dice:target', (at)=>{
    if(!has('hunter') || !stageFirstSummon || !App.board || !App.chainWorth) return at;
    stageFirstSummon=false;
    const B=App.board, W=App.chainWorth, r=at.r-1; let best=null;
    for(let c=0;c<B.N;c++){ if(App.deck && !App.deck.fresh(r,c)) continue; const g=B.group(r,c);
      const w=W.compute({type:B.type(r,c), n:g.length, cells:g.map(x=>({r:x.r, c:x.c, d:x.d, cell:B.cell(x.r,x.c)}))}).worth;
      if(!best || w>best.w) best={c, w}; }
    if(!best || best.c===at.c-1) return at;
    return {...at, c:best.c+1, why:'🎯 사냥꾼의 눈'};
  }, 10);
  App.on('result', ()=>{ stageFirstSummon=false; });
  App.hooks.on('unit:stats', (s, {u, raw})=>{ if(!raw && has('crown') && u && (u.tier||1)>=3) s.atk*=1.25; return s; });
  App.hooks.on('deck:spend', (cells)=>{ if(!stageFirstChain || cells.length<2) return cells; stageFirstChain=false; return has('echo') ? [] : cells; }, 50); // (1칸 결과는 체인이 아니라 '첫 체인'을 쓰지 않음)
  App.hooks.on('sell:price', (p)=> has('stone') ? p*2 : p);
  App.hooks.on('chain:enh', (list, {worth})=> has('ember') && worth>=9 ? [...list, 'atk', 'spd'] : list, 50);

  // ---- 상점 진열 ----
  if(App.items) for(const d of DEFS) App.items.define({id:'relic-'+d.id, kind:'relic', relic:d.id, name:d.name, icon:d.icon, color:'#c58cff', price:d.price, rarity:'rare', desc:d.desc});

  App.relics={ DEFS, has, add, mute(v){ muted=!!v; }, owned:()=>[...owned], offer, reset, byId };
  App.on('game:run', reset);
  App.onBoot(()=>render());
})();
