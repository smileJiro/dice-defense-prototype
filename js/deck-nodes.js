'use strict';
/* deck-nodes.js — 덱압축 노드 3종 + 노드를 그 종류로 바꾸는 아이템 (상점에서 팜)
 *  소환 보드 = 덱, 칸 하나 = 노드. 덱압축 노드는 보드를 적은 직군으로 모아 체인을 키우는 노드
 *   🃏 조커 (wild)  어떤 직군과도 체인으로 이어짐 — 속성 정의·연결 규칙은 cell-mods.js
 *   🦎 동화 (mimic) 주변 4방 노드 중 가장 많은 직군으로 즉시 바뀜. 이후에도 주변이 바뀌면 다시 따라감
 *                   (동점이면 지금 직군 유지, 지금 직군이 동점에 없으면 동점 중 보드 직군 순서로 첫 번째)
 *   🌱 전파 (spread) 체인에 들어가면, 소환 직전 주변 4방 노드를 자기 직군으로 영구히 바꿈 (체인에 들어갈 때마다)
 *  한 노드에는 덱압축 노드 효과가 하나만: 변환하면 다른 덱압축 효과는 떨어짐 (골드·쌍둥이 같은 다른 속성은 유지)
 *  아이템: node-joker · node-mimic · node-spread (NodeItem — 사는 즉시 노드를 클릭해 변환)
 *  필요: App.board · App.items(items.js) · App.hooks */
(()=>{
  const B=App.board; if(!B || !App.items) return;
  const DECK=['wild','mimic','spread'];
  const TYPE_ORDER=()=>Object.keys(B.TYPES);

  // ---- 🦎 동화 ----
  B.defineMod('mimic', {ico:'◐', name:'동화', color:'#5cc8ff', rarity:'uncommon', desc:'주변 4방 노드 중 가장 많은 직군으로 바뀜 (주변이 바뀌면 따라감)'});
  function majority(r,c){
    const cnt={}; for(const [y,x] of B.model().neighbors(r,c)){ const t=B.type(y,x); cnt[t]=(cnt[t]||0)+1; }
    const max=Math.max(0, ...Object.values(cnt)); if(!max) return B.type(r,c);
    const tied=TYPE_ORDER().filter(k=>cnt[k]===max), cur=B.type(r,c);
    return tied.includes(cur) ? cur : tied[0];
  }
  let adapting=0; // 동화끼리 서로 바뀌며 끝없이 도는 것 방지
  function adapt(r,c){ const cl=B.cell(r,c); if(!cl || !cl.has('mimic') || adapting>60) return; const t=majority(r,c); if(t!==cl.type){ adapting++; B.setCell(r,c,{type:t},'mimic'); adapting--; } }
  function adaptAll(){ B.model().forEach((cl,r,c)=>{ if(cl && cl.has('mimic')) adapt(r,c); }); }
  App.on('board:cell', ({r, c})=>{ for(const [y,x] of B.model().neighbors(r,c)) adapt(y,x); adapt(r,c); });
  App.on('board:changed', adaptAll);

  // ---- 🌱 전파 ----
  B.defineMod('spread', {ico:'✣', name:'전파', color:'#3fe0a0', rarity:'uncommon', tick:'✣', desc:'체인에 있으면, 소환 뒤 주변 4방 노드를 자기 직군으로 영구히 바꿈'});
  App.on('chain:resolved', ({cells})=>{ // 소환 직전(보드 연출이 끝난 뒤), 체인 안의 전파 노드마다 번짐
    let n=0, t=null;
    for(const p of cells){ const cl=B.cell(p.r,p.c); if(!cl || !cl.has('spread')) continue; t=cl.type;
      for(const [y,x] of B.model().neighbors(p.r,p.c)) if(B.setCell(y,x,{type:cl.type},'spread')) n++; }
    if(n) App.sayMore(` <b style="color:#3fe0a0">✣ 전파 — 주변 ${n}칸이 ${B.TYPES[t].name}(으)로</b>`);
  });

  // ---- 변환 아이템 ----
  const convert=(mod)=>(r,c)=>{ B.setCell(r,c,{removeMod:DECK.filter(m=>m!==mod), addMod:mod},'item'); if(mod==='mimic') adapt(r,c); };
  App.items.define({ id:'node-joker',  kind:'node', group:'imprint', rarity:'uncommon', name:'각인: 조커',  icon:'✦', color:'#c58cff', price:6,
    desc:'노드 하나를 🃏 조커로 — 어떤 직군과도 체인으로 이어짐', target:'✦ 조커로 바꿀 노드를 클릭하세요', filter:cl=>!cl.has('wild'), apply:convert('wild') });
  App.items.define({ id:'node-mimic',  kind:'node', group:'imprint', rarity:'uncommon', name:'각인: 동화',  icon:'◐', color:'#5cc8ff', price:6,
    desc:'노드 하나를 🦎 동화로 — 주변 4방에 가장 많은 직군으로 바뀌고 계속 따라감', target:'◐ 동화로 바꿀 노드를 클릭하세요', filter:cl=>!cl.has('mimic'), apply:convert('mimic') });
  App.items.define({ id:'node-spread', kind:'node', group:'imprint', rarity:'uncommon', name:'각인: 전파',  icon:'✣', color:'#3fe0a0', price:7,
    desc:'노드 하나를 🌱 전파로 — 체인에 들어갈 때마다 주변 4방을 자기 직군으로 영구히 바꿈', target:'✣ 전파로 바꿀 노드를 클릭하세요', filter:cl=>!cl.has('spread'), apply:convert('spread') });
})();
