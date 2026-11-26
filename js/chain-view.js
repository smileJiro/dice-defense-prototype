'use strict';
/* chain-view.js — 체인 묶음이 잘 보이게 하는 표시
 *  A  결과가 나오면 행·열 강조 띠를 끔: 띠 안의 칸도 다른 칸과 똑같이 흐리게 시작해서,
 *     체인이 닿는 순간 모든 칸이 같은 색으로 바뀜 (띠 안/밖 칸의 색이 섞여 보이지 않게). 선택 칸·머리글 표시는 유지
 *  D  체인이 다 이어지면 묶음 안 이웃 칸 사이를 굵은 다리로 이어 한 조각처럼
 *  C  보드 연출(체인·강화)이 모두 끝나면 묶음 전체를 한 덩어리 외곽선으로 표시
 *  다음 굴림·보드 변경 때 모두 해제. 방식을 빼려면 아래 USE만 고치면 됨
 *  받음: chain:plan · fx:done · roll:start · board:changed     필요: App.board · chain.js(chain:plan)
 *  ※ 다른 칸 상태(체인 색 linked)는 chain.js, 띠·선택 칸은 cursor.js가 그림 */
(()=>{
  const $=App.$;
  const USE={A:true, D:true, C:true};
  App.injectCSS(`
/* A: 결과 뒤 띠 끄기 — 아직 체인이 닿지 않은 띠 안 칸은 일반 칸과 똑같이 */
#boardWrap.cvA #rowBand,#boardWrap.cvA #colBand{opacity:0;transition:opacity .2s}
#boardWrap.cvA #board.live .cell.rowLive:not(.linked):not(.cross),#boardWrap.cvA #board.live .cell.colLive:not(.linked):not(.cross){opacity:.32;background:#232a35;color:#8f9aab}
#boardWrap.cvA #board.live .cell.rowLive:not(.linked):not(.cross) small,#boardWrap.cvA #board.live .cell.colLive:not(.linked):not(.cross) small{color:#6f7a8b}
/* C: 묶음 외곽선 조각 */
.cvEdge{position:absolute;pointer-events:none;z-index:6;background:#fff;border-radius:3px;box-shadow:0 0 6px #fff,0 0 16px rgba(255,255,255,.7);animation:cvIn .35s ease-out both}
/* D: 칸 사이 다리 */
.cvBridge{position:absolute;pointer-events:none;z-index:2;background:linear-gradient(var(--dir,90deg),rgba(255,255,255,.55),#fff,rgba(255,255,255,.55));border-radius:4px;box-shadow:0 0 10px rgba(255,255,255,.8);animation:cvIn .3s ease-out both}
@keyframes cvIn{0%{opacity:0;transform:scale(.6)}100%{opacity:1;transform:none}}`);

  let timer=0, group=null; // group: 이번 결과의 체인 칸 (C를 연출이 끝난 뒤 그리려고 기억)
  function clear(){
    clearTimeout(timer); group=null;
    const w=$('boardWrap'); if(!w) return;
    w.classList.remove('cvA');
    w.querySelectorAll('.cvEdge,.cvBridge').forEach(e=>e.remove());
  }
  const key=(r,c)=>r*App.board.N+c;
  const el=(cls, box)=>{ const e=document.createElement('div'); e.className=cls; for(const k in box) e.style[k]=box[k]+'px'; $('boardWrap').appendChild(e); return e; };
  function edges(cells){ // 묶음 바깥쪽 변마다 흰 선
    const g=App.board.geo, P=g.PITCH, T=4, set=new Set(cells.map(x=>key(x.r,x.c)));
    for(const {r,c} of cells){
      const x0=g.OX+c*P-g.GAP/2, y0=g.OY+r*P-g.GAP/2;
      if(!(r>0 && set.has(key(r-1,c)))) el('cvEdge', {left:x0-T/2, top:y0-T/2, width:P+T, height:T});
      if(!(r<App.board.N-1 && set.has(key(r+1,c)))) el('cvEdge', {left:x0-T/2, top:y0+P-T/2, width:P+T, height:T});
      if(!(c>0 && set.has(key(r,c-1)))) el('cvEdge', {left:x0-T/2, top:y0-T/2, width:T, height:P+T});
      if(!(c<App.board.N-1 && set.has(key(r,c+1)))) el('cvEdge', {left:x0+P-T/2, top:y0-T/2, width:T, height:P+T});
    }
  }
  function bridges(cells){ // 오른쪽·아래 이웃이 묶음이면 그 사이 틈을 굵은 다리로
    const g=App.board.geo, P=g.PITCH, set=new Set(cells.map(x=>key(x.r,x.c))), thick=g.CELL*0.5, over=14;
    for(const {r,c} of cells){
      const cx=g.OX+c*P+g.CELL/2, cy=g.OY+r*P+g.CELL/2;
      if(c<App.board.N-1 && set.has(key(r,c+1))) el('cvBridge', {left:g.OX+c*P+g.CELL-over, top:cy-thick/2, width:g.GAP+over*2, height:thick}).style.setProperty('--dir','180deg');
      if(r<App.board.N-1 && set.has(key(r+1,c))) el('cvBridge', {left:cx-thick/2, top:g.OY+r*P+g.CELL-over, width:thick, height:g.GAP+over*2});
    }
  }
  App.on('chain:plan', ({n, cells, finishAt})=>{
    clear();
    const w=$('boardWrap'); if(!w) return;
    if(USE.A) w.classList.add('cvA');
    if(n>1){ group=cells; if(USE.D) timer=setTimeout(()=>bridges(cells), finishAt||0); }
  });
  App.on('fx:done', ()=>{ if(USE.C && group) edges(group); group=null; }); // 강화까지 모든 보드 연출이 끝난 뒤
  App.on('roll:start', ({i})=>{ if(App.isBoardRoll(i)) clear(); }); // 강화 주사위는 이전 결과 화면 유지
  App.on('board:changed', clear);
})();
