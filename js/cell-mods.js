'use strict';
/* cell-mods.js — 각인(칸 속성) 정의와 효과 (docs/design/08-deckbuilding.md 8.5)
 *  각인 하나 = App.board.defineMod로 모양(아이콘·이름·색·희귀도·tick 글자) 등록 + App.hooks / 이벤트로 효과
 *  ※ 체인 안에 있으면 칸마다 발동 (고른 칸 하나만이 아님). 한 노드에 여러 개 붙을 수 있음
 *   wild   ✦ 조커  — 어느 직군과도 체인으로 이어짐 ('chain:link')
 *   gold   ◆ 골드  — 체인에 있으면 +GOLD_CELL골드 (chain:resolved → gold:add)
 *   twin   ⧉ 쌍둥이 — 체인에 있으면 가치 +1 ('chain:worth')
 *   armed  ⚔ 무장  — 체인에 있으면 이번 소환 유닛 모두 공격력 강화 ('chain:enh')
 *   guard  ♥ 수호  — 체인에 있으면 이번 소환 유닛 모두 생명력 강화 ('chain:enh')
 *   anchor 📍 고정 — 덱 순환 때 자리를 지킴 ('deck:keep')
 *   regen  ♻ 재생  — 체인에 있어도 소진되지 않음 ('deck:spend')
 *   amp    ⚡ 증폭 — 체인에 있으면 가치 ×AMP (여러 개면 곱함, 덧셈 보너스 뒤에 — order 100)
 *   (동화·전파는 deck-nodes.js)
 *  희귀도: common 일반 · uncommon 고급 · rare 희귀 — 보상·상점이 확률에 씀
 *  필요: App.board(board.js) · App.hooks(core.js) */
(()=>{
  const B=App.board; if(!B) return;
  const GOLD_CELL=2, AMP=1.5;
  const count=(cells, k)=>cells.reduce((a,p)=>a+(p.cell && p.cell.has(k) ? 1 : 0), 0);

  B.defineMod('wild', {ico:'✦', name:'조커', color:'#c58cff', rarity:'uncommon', desc:'어느 직군과도 체인으로 이어짐'});
  App.hooks.on('chain:link', (ok, {a, b})=> ok || a.has('wild') || b.has('wild'));

  B.defineMod('gold', {ico:'◆', name:'골드', color:'#ffd84a', rarity:'common', tick:`+${GOLD_CELL}G`, desc:`체인에 있으면 +${GOLD_CELL}골드`});
  App.on('chain:resolved', ({cells})=>{ const n=count(cells,'gold'); if(!n) return; App.emit('gold:add', {n:n*GOLD_CELL, reason:'cell:gold'}); App.sayMore(` <b style="color:#ffd84a">◆ +${n*GOLD_CELL}G</b>`); });

  B.defineMod('twin', {ico:'⧉', name:'쌍둥이', color:'#5ce0d0', rarity:'common', tick:'+1', desc:'체인에 있으면 소환 가치 +1'});
  App.hooks.on('chain:worth', (w, {cells})=> w+count(cells,'twin'), 0);

  B.defineMod('armed', {ico:'⚔', name:'무장', color:'#ff6b5a', rarity:'common', tick:'⚔', desc:'체인에 있으면 이번 소환 유닛 모두 공격력 +30%'});
  B.defineMod('guard', {ico:'♥', name:'수호', color:'#5ce07a', rarity:'common', tick:'♥', desc:'체인에 있으면 이번 소환 유닛 모두 체력 +50%'});
  App.hooks.on('chain:enh', (list, {cells})=>{ const o=[...list]; if(count(cells,'armed')) o.push('atk'); if(count(cells,'guard')) o.push('hp'); return o; });

  B.defineMod('anchor', {ico:'📍', name:'고정', color:'#ff9f43', rarity:'uncommon', desc:'덱 순환 때 섞이지 않고 자리를 지킴'});
  App.hooks.on('deck:keep', (keep, {cell})=> keep || (!!cell && cell.has('anchor')));

  B.defineMod('regen', {ico:'♻', name:'재생', color:'#7dffb0', rarity:'uncommon', tick:'♻', desc:'체인에 있어도 소진되지 않음 (계속 대기)'});
  App.hooks.on('deck:spend', (cells)=> cells.filter(p=>{ const cl=B.cell(p.r,p.c); return !(cl && cl.has('regen')); }));

  B.defineMod('amp', {ico:'⚡', name:'증폭', color:'#ffe14a', rarity:'rare', tick:`×${AMP}`, desc:`체인에 있으면 소환 가치 ×${AMP} (여러 개면 곱함)`});
  App.hooks.on('chain:worth', (w, {cells})=> w*Math.pow(AMP, count(cells,'amp')), 100);

  App.cellMods={ GOLD_CELL, AMP };
})();
