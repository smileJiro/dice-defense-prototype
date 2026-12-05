'use strict';
/* node-cards.js — 덱 변형 카드: 소환 보드(덱)를 깎는 아이템 (docs/design/08-deckbuilding.md 8.6)
 *  전투 보상(draft.js)과 상점(shop.js)이 같은 아이템 풀(App.items)을 씀 — 보상은 공짜로 3장 중 1장, 상점은 골드로
 *   집중: [직군]   (일반)  노드 2개를 골라 그 직군으로 (각인은 그대로)
 *   대집중: [직군] (고급)  노드 3개를 골라 그 직군으로
 *   각인: [각인]   (각인의 희귀도) 노드 1개를 골라 그 각인을 붙임 — 조커·동화·전파는 deck-nodes.js의 변환 아이템
 *  여러 노드를 고를 때: 차례로 클릭 (이미 고른 노드는 표시) → 다 고르면 한꺼번에 적용. 중간에 취소하면 아무것도 안 바뀜
 *  필요: App.board · App.items(items.js) · App.nodeTarget(node-target.js) */
(()=>{
  const B=App.board; if(!B || !App.items || !App.nodeTarget) return;
  const COLOR={ war:'#ff8a6a', mage:'#8fb4ff', arch:'#7dffb0', cler:'#ffe48a' };
  const PRICE={ common:4, uncommon:6, rare:10 };
  App.injectCSS(`.cell.pickDone{outline:4px solid var(--pc,#ffd84a);outline-offset:-4px;transform:scale(.92)}`);

  // 노드 여러 개 고르기 → [{r,c}] (취소하면 null)
  async function pickMany(count, filter, label, color){
    const got=[];
    try{
      for(let i=0;i<count;i++){
        const p=await App.nodeTarget.pick({prompt:`${App.pxIcons ? App.pxIcons(label) : label} <span style="color:#aeb8c6">(${i+1} / ${count})</span>`, color, filter:(cl,r,c)=>!got.some(g=>g.r===r && g.c===c) && filter(cl,r,c)});
        if(!p) return null; got.push(p); const el=B.el(p.r,p.c); if(el){ el.style.setProperty('--pc', color); el.classList.add('pickDone'); }
      }
      return got;
    } finally { got.forEach(p=>{ const el=B.el(p.r,p.c); if(el) el.classList.remove('pickDone'); }); }
  }
  function focus(type, count, rarity){
    const T=B.TYPES[type], big=count>2;
    App.items.define({ id:`${big?'bigfocus':'focus'}-${type}`, kind:'node', group:'focus', type, rarity, price:big?8:5, icon:T.ico, color:COLOR[type],
      name:`${big?'대집중':'집중'}: ${T.name}`, desc:`노드 ${count}개를 골라 ${T.name}(으)로 바꿈 (각인은 그대로) — 같은 직군이 모일수록 체인이 커져요`,
      async acquire(){ const ps=await pickMany(count, cl=>cl.type!==type, `${T.ico} ${T.name}(으)로 바꿀 노드를 클릭하세요`, COLOR[type]); if(!ps) return false;
        ps.forEach(p=>B.setCell(p.r, p.c, {type}, 'card:focus')); App.emit('item:acquired', {item:this}); return true; } });
  }
  // 일반 각인은 노드 2개에 (한 노드는 한 바퀴에 한 번만 발동하므로 1개로는 건너뛰기 골드보다 약했음 — 봇으로 확인)
  function imprint(key){
    const M=B.MODS[key]; if(!M) return; const rar=M.rarity||'common', n=rar==='common' ? 2 : 1;
    App.items.define({ id:`imprint-${key}`, kind:'node', group:'imprint', mod:key, count:n, rarity:rar, price:PRICE[rar], icon:M.ico, color:M.color,
      name:`각인: ${M.name}${n>1?' ×'+n:''}`, desc:(n>1?`노드 ${n}개에 — `:'')+M.desc,
      async acquire(){ const ps=await pickMany(n, cl=>!cl.has(key), `${M.ico} ${M.name} 각인을 붙일 노드를 클릭하세요`, M.color); if(!ps) return false;
        ps.forEach(p=>B.setCell(p.r, p.c, {addMod:key}, 'card:imprint')); App.emit('item:acquired', {item:this}); return true; } });
  }
  for(const t in B.TYPES){ focus(t, 2, 'common'); focus(t, 3, 'uncommon'); }
  ['gold','twin','armed','guard','anchor','regen','amp'].forEach(imprint);
  App.nodeCards={ pickMany, COLOR };
})();
