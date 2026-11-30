'use strict';
/* chain-preview.js — 체인 예고 (docs/design/08-deckbuilding.md 8.8)
 *  행 주사위가 멈추면(열 주사위를 굴리기 전) 그 행의 대기 노드마다 '이 칸이 나오면 소환 가치'를 배지로 띄움
 *  → 열 주사위가 굴러가는 동안 "3열이면 강림!" 같은 기대감. 소진 노드에는 미끄러질 방향(→ ←)만 표시
 *  결과가 나오거나 새 굴림·보드 변경이면 지움. 같이 던지기 모드에서는 띄우지 않음 (행이 먼저 정해지지 않음)
 *  받음: die:settled · result · roll:start · board:changed · board:cell
 *  필요: App.board · App.chainWorth(chain-worth.js) / 있으면 App.deck(소진 노드 표시) */
(()=>{
  const $=App.$, B=App.board; if(!B) return;
  let row=null, rolledRow=false;
  App.injectCSS(`
.pvBadge{position:absolute;z-index:9;pointer-events:none;transform:translate(-50%,-50%);min-width:44px;padding:3px 8px;border-radius:10px;text-align:center;font-weight:900;font-size:22px;line-height:1.1;
  color:#0d1117;background:var(--pc,#fff);box-shadow:0 0 14px -2px var(--pc,#fff),0 2px 0 rgba(0,0,0,.5);animation:pvIn .3s cubic-bezier(.2,1.6,.4,1) both}
.pvBadge small{display:block;font-size:12px;font-weight:800;letter-spacing:.5px;opacity:.85}
.pvBadge.slide{background:#2a3446;color:#8fb4ff;box-shadow:none;font-size:20px;min-width:0}
@keyframes pvIn{0%{opacity:0;transform:translate(-50%,-20%) scale(.5)}100%{opacity:1;transform:translate(-50%,-50%) scale(1)}}`);

  function clear(){ row=null; document.querySelectorAll('.pvBadge').forEach(e=>e.remove()); }
  function show(r){
    clear(); row=r; const W=App.chainWorth, D=App.deck, w=$('boardWrap'); if(!W || !w) return;
    const seen=new Map();
    for(let c=0;c<B.N;c++){
      const p=B.center(r,c), e=document.createElement('div'); e.className='pvBadge'; e.style.left=p.x+'px'; e.style.top=(p.y-B.geo.CELL*0.36)+'px';
      if(D && !D.fresh(r,c)){ const s=D.slide(B.model(), r, c, D.fresh); if(s.r!==r) continue; e.classList.add('slide'); e.textContent=s.c>c?'→':'←'; w.appendChild(e); continue; }
      const g=B.group(r,c), k=g.map(x=>x.r*B.N+x.c).sort((a,b)=>a-b).join(',');
      let res=seen.get(k); if(!res){ res=W.compute({type:B.type(r,c), n:g.length, cells:g.map(x=>({r:x.r, c:x.c, d:x.d, cell:B.cell(x.r,x.c)}))}); seen.set(k, res); }
      const t=W.tierOf(res.worth); e.style.setProperty('--pc', t.color);
      e.innerHTML=`${res.worth}<small>${res.worth>=3 ? W.summary(res.tiers) : '가치'}</small>`;
      e.title=`이 칸이 나오면: 체인 ${g.length}칸 · 소환 가치 ${res.worth} (${t.name})`;
      w.appendChild(e);
    }
  }
  App.on('roll:start', ({i})=>{ if(i===0){ clear(); rolledRow=true; } else if(i!==1 && App.isBoardRoll(i)) clear(); });
  App.on('die:settled', ({i, val})=>{
    if(i!==0 || !App.round || !App.round.nextIsNew) return;
    if(App.round.nextIsNew()) return; // 같이 던지기 · 이미 둘 다 굴린 경우 (다음이 새 소환이면 행만 정해진 상태가 아님)
    show(val-1);
  });
  App.on('result', clear);
  App.on('board:changed', clear);
  App.on('board:cell', ()=>{ if(row!=null) show(row); });
  App.chainPreview={ show, clear };
})();
