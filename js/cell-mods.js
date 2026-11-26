'use strict';
/* cell-mods.js — 칸 속성 정의와 효과 (소환 보드 칸에 붙는 특수 효과)
 *  속성 하나 = App.board.defineMod로 모양(아이콘·이름·색) 등록 + App.hooks / 이벤트로 효과 구현
 *  새 속성을 추가하려면 아래에 같은 형태로 하나 더 쓰면 됨 (다른 파일 수정 없음)
 *   wild  조커   — 어느 직군과도 체인으로 이어짐 ('chain:link' 훅)
 *   gold  골드   — 이 칸에서 소환하면 +GOLD_CELL 골드 (result 이벤트 → gold:add)
 *   twin  쌍둥이 — 이 칸에서 소환하면 같은 유닛 1기 더 ('summon:spawn' 훅)
 *  칸에 속성을 붙이는 것은 보드 편집(개발용)·상점 아이템(3단계)이 App.board.setCell(r,c,{addMod})로 함
 *  필요: App.board(board.js) · App.hooks(core.js) */
(()=>{
  const B=App.board; if(!B) return;
  const GOLD_CELL=2;

  B.defineMod('wild', {ico:'✦', name:'조커', color:'#c58cff', desc:'어느 직군과도 체인으로 이어짐'}); // 덱압축 노드 (deck-nodes.js의 변환 아이템으로 얻음)
  App.hooks.on('chain:link', (ok, {a, b})=> ok || a.has('wild') || b.has('wild'));

  B.defineMod('gold', {ico:'◆', name:'골드', color:'#ffd84a', desc:`이 칸에서 소환하면 +${GOLD_CELL}골드`});
  App.on('result', ({r, c})=>{ const cl=B.cell(r-1, c-1); if(cl && cl.has('gold')){ App.emit('gold:add', {n:GOLD_CELL, reason:'cell:gold'}); App.sayMore(` <b style="color:#ffd84a">◆ +${GOLD_CELL}G</b>`); } });

  B.defineMod('twin', {ico:'⧉', name:'쌍둥이', color:'#5ce0d0', desc:'이 칸에서 소환하면 같은 유닛 1기 더'});
  App.hooks.on('summon:spawn', (sp, {cell})=> cell && cell.has('twin') ? {...sp, copies:sp.copies+1} : sp);
})();
