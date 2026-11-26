'use strict';
/* node-target.js — 마우스로 소환 보드의 노드(칸) 하나 고르기
 *  App.nodeTarget.pick({prompt, filter(cell, r, c), color}) → Promise<{r, c} | null>
 *   · 고를 수 있는 노드는 밝게, 아닌 노드는 흐리게. 마우스를 올리면 강조, 클릭하면 확정
 *   · 보드 위에 안내 문구와 '취소' 버튼 (Esc도 취소) → null
 *   · 고르는 동안은 소환·강화·전투 시작을 막음 (App.gate)
 *  보냄: node:picking {on}     필요: App.board · #boardCard */
(()=>{
  const $=App.$;
  let cur=null; // {resolve, filter}
  App.injectCSS(`
#board.picking .cell{cursor:pointer}
#board.picking .cell.noPick{opacity:.25;cursor:not-allowed}
#board.picking .cell.canPick{box-shadow:inset 0 0 0 2px var(--pc,#ffd84a)}
#board.picking .cell.canPick:hover{transform:scale(1.08);z-index:6;box-shadow:inset 0 0 0 4px var(--pc,#ffd84a),0 0 22px 6px var(--pc,#ffd84a)}
#pickBar{position:absolute;left:50%;top:6px;transform:translateX(-50%);z-index:12;display:none;align-items:center;gap:14px;padding:10px 18px;border-radius:14px;
  background:rgba(14,19,26,.95);border:2px solid var(--pc,#ffd84a);box-shadow:0 10px 30px rgba(0,0,0,.6);font-size:20px;font-weight:700;white-space:nowrap}
#pickBar.show{display:flex;animation:pickIn .25s ease-out}
@keyframes pickIn{0%{opacity:0;transform:translate(-50%,-10px)}100%{opacity:1;transform:translateX(-50%)}}
#pickBar button{font-size:17px;padding:8px 16px}`);

  function finish(v){
    if(!cur) return; const {resolve}=cur; cur=null;
    const b=$('board'); b.classList.remove('picking'); b.querySelectorAll('.cell').forEach(el=>el.classList.remove('canPick','noPick'));
    $('pickBar').classList.remove('show'); App.emit('node:picking', {on:false}); App.emit('gate:changed');
    resolve(v);
  }
  function mark(){
    if(!cur) return; const B=App.board;
    for(let r=0;r<B.N;r++) for(let c=0;c<B.N;c++){ const ok=!cur.filter || cur.filter(B.cell(r,c), r, c); const el=B.el(r,c); el.classList.toggle('canPick', !!ok); el.classList.toggle('noPick', !ok); }
  }
  function pick({prompt, filter, color}={}){
    if(cur) finish(null);
    return new Promise(resolve=>{
      cur={resolve, filter};
      const b=$('board'), bar=$('pickBar'), wrap=$('boardWrap');
      [bar, wrap].forEach(e=>e && e.style.setProperty('--pc', color||'#ffd84a'));
      b.classList.add('picking'); bar.querySelector('span').innerHTML=prompt||'노드를 클릭하세요'; bar.classList.add('show');
      mark(); App.emit('node:picking', {on:true}); App.emit('gate:changed');
    });
  }
  App.nodeTarget={ pick, cancel:()=>finish(null), active:()=>!!cur };
  App.gate(action=>cur ? false : undefined); // 고르는 동안은 소환·강화·전투 시작 막음
  App.on('board:cell', mark); App.on('board:changed', mark);
  App.onBoot(()=>{
    const card=$('boardCard'); if(!card) return; card.style.position='relative';
    card.insertAdjacentHTML('beforeend', `<div id="pickBar"><span></span><button id="bPickCancel">취소 (Esc)</button></div>`);
    $('bPickCancel').onclick=()=>finish(null);
    $('board').addEventListener('click', e=>{
      if(!cur) return; const el=e.target.closest('.cell'); if(!el) return;
      const m=/^c(\d+)_(\d+)$/.exec(el.id); if(!m) return; const r=+m[1], c=+m[2];
      if(cur.filter && !cur.filter(App.board.cell(r,c), r, c)) return;
      e.stopPropagation(); finish({r, c});
    });
    addEventListener('keydown', e=>{ if(cur && e.key==='Escape'){ e.stopPropagation(); finish(null); } }, true);
  });
})();
