'use strict';
/* deck.js — 덱 순환: 소환 보드 = 덱, 노드는 한 바퀴에 한 번씩 (docs/design/08-deckbuilding.md 8.3)
 *  · 노드 상태: 대기 / 소진. 체인에 들어간 노드는 소환이 끝나면(fx:done) 모두 소진 ('deck:spend' 훅이 뺄 수 있음 — 재생 각인·유물)
 *  · 소진 노드는 체인에 끼지 않음 ('chain:node' 훅)
 *  · 주사위 칸이 소진 노드면 같은 행에서 가장 가까운 대기 노드로 미끄러짐 (같은 거리면 오른쪽). 행 전체가 소진이면 가까운 행 ('dice:target' 훅)
 *  · 소환이 끝난 뒤 대기 노드가 RESHUFFLE_AT개 미만이면 덱 순환: 자리를 섞고(고정 노드 제외 — 'deck:keep' 훅) 모두 대기로 · 'deck:void' 훅이 참인 칸(구멍)은 개수에서 빠짐 (문턱 = min(RESHUFFLE_AT, 남은 노드의 절반))
 *  · 구성(직군·각인)은 그대로 — 바뀌는 건 배치뿐. 보드를 통째로 바꾸면(새 판·섞기·편집) 소진 상태와 순환 횟수를 처음부터
 *  보냄: deck:changed {fresh, total, cycles} · deck:cycle {cycles} · deck:spent {cells}
 *  받음: chain:plan · fx:done · roll:start · board:changed · game:run
 *  제공: App.deck = { RESHUFFLE_AT, fresh(r,c), freshCount(), total(), cycles(), cycle(), slide(model, r, c, isFresh) 순수 함수, shuffleKeep(cells, keep, rng) 순수 함수 }
 *  필요: App.board(board.js) — 이 파일을 빼면 예전처럼 같은 칸이 계속 나옴 */
(()=>{
  const $=App.$, B=App.board; if(!B) return;
  const PX=h=>App.pxIcons ? App.pxIcons(h) : h; // 픽셀 아이콘 (px-icons.js) — 없으면 글자 그대로

  const RESHUFFLE_AT=18; // 대기 노드가 절반 아래면 순환 (그보다 늦으면 판이 조각나 1칸 체인만 이어짐 — 봇으로 확인)
  const used=new Set(); let cycles=0, plan=null, busy=false, cycleT=0;
  const key=(r,c)=>r*B.N+c;
  const fresh=(r,c)=>!used.has(key(r,c));
  const freshCount=()=>B.N*B.N-used.size;

  App.injectCSS(`
.cell.spent{background:repeating-linear-gradient(135deg,#161b22 0 8px,#1b2129 8px 16px)!important;color:#3f4855!important;border-color:#232a33!important;box-shadow:none!important;transition:background .35s,color .35s}
.cell.spent small{color:#3a424e!important}
.cell.spent .mods{opacity:.35}
#board.live .cell.spent{opacity:.5!important}
.cell.slideFrom{animation:slideFrom .45s ease-out}
@keyframes slideFrom{0%{box-shadow:inset 0 0 0 4px #8fb4ff}100%{box-shadow:inset 0 0 0 0 transparent}}
#deckInfo{margin-left:auto;font-size:16px;font-weight:700;color:#aeb8c6;letter-spacing:0}
#deckInfo b{color:#e8ecf2} #deckInfo .low{color:#ffb23e}
#deckInfo .cyc{margin-left:10px;color:#8fb4ff}
.cycleBanner{position:absolute;left:0;right:0;top:42%;text-align:center;z-index:14;pointer-events:none;font-weight:900;font-size:46px;color:#bfe0ff;letter-spacing:2px;
  text-shadow:0 0 18px #4f8cff,0 0 40px #4f8cff,0 4px 0 #0b1830;animation:cycleIn 1.4s cubic-bezier(.2,1.5,.4,1) forwards}
.cycleBanner small{display:block;font-size:20px;letter-spacing:1px;color:#e8ecf2;margin-top:4px}
@keyframes cycleIn{0%{opacity:0;transform:scale(1.8)}18%{opacity:1;transform:scale(1)}80%{opacity:1}100%{opacity:0;transform:translateY(-24px)}}
#board.cycling .cell{animation:cycleFlip .5s ease-in-out both}
@keyframes cycleFlip{0%{transform:rotateY(0)}50%{transform:rotateY(90deg)}100%{transform:rotateY(0)}}`);

  // ---- 순수 함수 (봇도 씀) ----
  // 소진 노드면 같은 행에서 가장 가까운 대기 노드 (오른쪽 먼저) → 없으면 가까운 행(아래 먼저)에서 열이 가까운 칸. 0부터 센 좌표
  function slide(model, r, c, isFresh){
    const n=model.n; if(isFresh(r,c)) return {r, c, moved:false};
    const inRow=(y, x0)=>{ for(let d=0; d<n; d++){ for(const x of d ? [x0+d, x0-d] : [x0]) if(x>=0 && x<n && isFresh(y,x)) return x; } return -1; };
    for(let dr=0; dr<n; dr++) for(const y of dr ? [r+dr, r-dr] : [r]){ if(y<0 || y>=n) continue; const x=inRow(y, c); if(x>=0) return {r:y, c:x, moved:true}; }
    return {r, c, moved:false};
  }
  // 자리 섞기: keep(cell)이 참인 칸은 제자리, 나머지 칸끼리 자리를 섞음 → 새 2차원 배열
  function shuffleKeep(cells, keep, rng){
    const n=cells.length, free=[], pool=[];
    for(let r=0;r<n;r++) for(let c=0;c<n;c++) if(!keep(cells[r][c])){ free.push([r,c]); pool.push(cells[r][c]); }
    const rnd=rng || Math.random;
    for(let i=pool.length-1;i>0;i--){ const j=Math.floor(rnd()*(i+1)); [pool[i],pool[j]]=[pool[j],pool[i]]; }
    const out=cells.map(row=>row.slice()); free.forEach(([r,c],i)=>out[r][c]=pool[i]); return out;
  }

  // ---- 화면 ----
  function paint(){ for(let r=0;r<B.N;r++) for(let c=0;c<B.N;c++){ const el=B.el(r,c); if(el) el.classList.toggle('spent', !fresh(r,c)); } info(); }
  function info(){
    const h=document.querySelector('#boardCard h3'); if(!h) return;
    let s=$('deckInfo'); if(!s){ s=document.createElement('span'); s.id='deckInfo'; h.appendChild(s); }
    const f=freshCount(), low=f<RESHUFFLE_AT+6;
    s.innerHTML=PX(`덱 남은 노드 <b class="${low?'low':''}">${f}</b> / ${B.N*B.N}<span class="cyc">🔀 순환 ${cycles}회</span>`);
    s.title=`체인에 들어간 노드는 소진돼요. 대기 노드가 ${RESHUFFLE_AT}개 미만이 되면 덱이 순환해 자리가 섞이고 모두 다시 대기 상태가 돼요`;
    App.emit('deck:changed', {fresh:f, total:B.N*B.N, cycles});
  }
  function banner(html){ const w=$('boardWrap'); if(!w) return; const b=document.createElement('div'); b.className='cycleBanner'; b.innerHTML=PX(html); w.appendChild(b); setTimeout(()=>b.remove(), 1450); }

  // ---- 순환 ----
  // 순환할 때인가: 대기 노드가 절반(RESHUFFLE_AT) 아래 — 'deck:void'가 참인 칸(보드 흔적 구멍 등)은 노드 수 · 대기 수 모두에서 뺌
  function needCycle(){ let n=0, f=0;
    for(let r=0;r<B.N;r++) for(let c=0;c<B.N;c++){ if(App.hooks.run('deck:void', false, {cell:B.cell(r,c)})) continue; n++; if(fresh(r,c)) f++; }
    return f < Math.min(RESHUFFLE_AT, Math.floor(n/2)); }
  function cycle(){
    const keep=cl=>!!App.hooks.run('deck:keep', false, {cell:cl}); // 고정 각인 등
    const snap=B.snapshot().map(row=>row.map(v=>B.Cell.from(v)));
    const kept=snap.flat().filter(keep).length;
    busy=true; used.clear(); cycles++;
    B.setGrid(shuffleKeep(snap, keep), 'cycle'); busy=false;
    const bd=$('board'); if(bd){ bd.classList.remove('cycling'); void bd.offsetWidth; bd.classList.add('cycling'); setTimeout(()=>bd.classList.remove('cycling'), 600); }
    banner(`🔀 덱 순환<small>배치가 섞이고 모든 노드가 다시 대기${kept?` · 📍 고정 ${kept}칸은 제자리`:''}</small>`);
    App.sayMore(` <b style="color:#8fb4ff">🔀 덱 순환 ${cycles}회</b>`);
    paint(); App.emit('deck:cycle', {cycles});
  }

  // ---- 규칙 연결 ----
  App.hooks.on('chain:node', (ok, {r, c})=> ok && fresh(r,c));
  App.hooks.on('dice:target', (at)=>{ const s=slide(B.model(), at.r-1, at.c-1, fresh); if(!s.moved) return at;
    const el=B.el(at.r-1, at.c-1); if(el){ el.classList.remove('slideFrom'); void el.offsetWidth; el.classList.add('slideFrom'); }
    return {...at, r:s.r+1, c:s.c+1, why:'소진 노드라 미끄러짐'}; });
  App.on('chain:plan', ({cells})=>{ plan=cells.map(p=>({r:p.r, c:p.c})); });
  App.on('fx:done', ({r, c})=>{
    if(!r || !c) return;
    const cells=App.hooks.run('deck:spend', plan || [{r:r-1, c:c-1}], {r:r-1, c:c-1}); plan=null;
    for(const p of cells) used.add(key(p.r, p.c));
    paint(); App.emit('deck:spent', {cells});
    if(needCycle()){ clearTimeout(cycleT); cycleT=setTimeout(cycle, App.fxT ? App.fxT(450) : 450); } // 전파 등 소환 뒤 효과가 먼저 끝나도록
  });
  App.on('roll:start', paint); // board.js가 칸 모습을 초기화한 뒤 소진 표시를 다시
  App.on('board:changed', ({source})=>{ if(busy) return; clearTimeout(cycleT); used.clear(); if(source!=='cycle') cycles=0; plan=null; paint(); });
  App.on('game:run', ()=>{ clearTimeout(cycleT); used.clear(); cycles=0; paint(); });

  App.deck={ RESHUFFLE_AT, fresh, freshCount, total:()=>B.N*B.N, cycles:()=>cycles, cycle, slide, shuffleKeep, spent:()=>[...used].map(k=>({r:Math.floor(k/B.N), c:k%B.N})) };
  App.onBoot(()=>{ paint(); if(App.dev) App.dev.register({id:'cycle', group:'덱빌딩', name:'🔀 덱 순환 즉시', key:'Shift+J', run:()=>{ cycle(); return '순환 '+cycles+'회'; }}); });
})();
