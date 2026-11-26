'use strict';
/* board-edit.js — 보드 직접 편집 (개발·테스트용, 같은 직군 중복 허용). 칸 하나씩 App.board.setCell로 바꿈 (회차 유지)
 *  칸 속성 붓: board.defineMod로 등록된 속성(골드·쌍둥이·와일드 …)을 칸에 붙이거나 모두 뗌
 *  ✏️ 보드 편집을 켜고 → 직군(붓)을 고른 뒤 칸을 클릭하거나 끌어서 칠함
 *  빠른 배치: 균등 섞기(각 9칸) · 완전 무작위 · 전부 한 직군 · 덩어리(같은 직군이 크게 뭉친 배치)
 *  주사위가 굴러가는 동안에는 칠할 수 없음
 *  필요: App.board(board.js) — set/setGrid/counts, #editSlot(있으면) 또는 #boardCard */
(()=>{
  const $=App.$;
  let on=false, brush=null, painting=false;

  App.injectCSS(`
#editBox{margin-top:10px;padding-top:10px;border-top:1px solid var(--line)}
#editBox .top{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
#bEdit{padding:6px 12px;font-size:12px}
#bEdit.on{background:#ffd84a;color:#1a1a1a;border-color:#fff;font-weight:700}
#editTools{margin-top:8px;display:none;flex-direction:column;gap:6px}
#editBox.on #editTools{display:flex}
#editTools .row{display:flex;gap:5px;flex-wrap:wrap;align-items:center;font-size:12px;color:var(--muted)}
#editTools .brush{padding:5px 9px;font-size:12px;display:flex;align-items:center;gap:4px}
#editTools .brush b{font-size:15px}
#editTools .brush.sel{background:#eaf2ff;color:#111;border-color:#fff;box-shadow:0 0 10px rgba(200,225,255,.7)}
#editTools .brush .n{font-size:10px;opacity:.7}
#editTools .preset{padding:4px 8px;font-size:11px}
#board.editing{cursor:crosshair}
#board.editing .cell:hover{outline:2px dashed #eaf2ff;outline-offset:-3px}
.cell.painted{animation:paintPop .25s ease-out}
@keyframes paintPop{0%{transform:scale(.8);background:#eaf2ff;color:#111}100%{transform:scale(1)}}`);

  const keys=()=>Object.keys(App.board.TYPES);
  const canEdit=()=>on && !(App.dice && App.dice.rolling);
  function renderTools(){
    const T=App.board.TYPES, n=App.board.counts();
    const M=App.board.MODS; // 칸 속성 붓: 칠하면 그 속성을 붙임 / '속성 지우기'는 모두 뗌
    $('editBrushes').innerHTML='<span>붓</span>'+Object.entries(T).map(([k,t])=>`<button class="brush ${k===brush?'sel':''}" data-k="${k}"><b>${t.ico}</b>${t.name}<span class="n">${n[k]}</span></button>`).join('')
      +(Object.keys(M).length ? '<span style="margin-left:6px">속성</span>'+Object.values(M).map(m=>`<button class="brush ${'mod:'+m.key===brush?'sel':''}" data-k="mod:${m.key}" title="${m.desc||''}"><b style="color:${m.color||'#ffd84a'}">${m.ico}</b>${m.name}</button>`).join('')
        +`<button class="brush ${brush==='mod:clear'?'sel':''}" data-k="mod:clear">✕ 속성 지우기</button>` : '');
    $('editBrushes').querySelectorAll('.brush').forEach(b=>b.onclick=()=>{ brush=b.dataset.k; renderTools(); });
  }
  function setOn(v){
    on=v; $('editBox').classList.toggle('on', on); $('board').classList.toggle('editing', on);
    $('bEdit').classList.toggle('on', on); $('bEdit').textContent = on ? '✔ 편집 끝' : '✏️ 보드 편집';
    if(on) renderTools();
  }
  function cellAt(e){
    const rc=$('board').getBoundingClientRect(), g=App.board.geo;
    const c=Math.floor(App.local(e.clientX-rc.left)/g.PITCH), r=Math.floor(App.local(e.clientY-rc.top)/g.PITCH); // 화면 px → 보드 px (화면 배율)
    const N=App.board.N; return (r>=0 && r<N && c>=0 && c<N) ? {r,c} : null;
  }
  function paint(e){
    if(!canEdit() || !brush) return;
    const p=cellAt(e); if(!p) return;
    const ok = brush.startsWith('mod:') ? (brush==='mod:clear' ? App.board.setCell(p.r,p.c,{mods:[]},'edit') : App.board.setCell(p.r,p.c,{addMod:brush.slice(4)},'edit')) : App.board.setCell(p.r,p.c,{type:brush},'edit');
    if(ok){ const el=App.board.el(p.r,p.c); el.classList.add('painted'); renderTools(); }
  }
  // ---- 빠른 배치 ----
  const shuffled=a=>{ for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; };
  const N=()=>App.board.N;
  const gridFrom=flat=>{ const n=N(), g=[]; for(let r=0;r<n;r++) g.push(flat.slice(r*n,r*n+n)); return g; };
  function presetRandom(){ const K=keys(); App.board.setGrid(gridFrom(Array.from({length:N()*N()},()=>K[Math.floor(Math.random()*K.length)]))); }
  function presetFill(){ if(!brush) return; if(brush.startsWith('mod:')) return; App.board.setGrid(gridFrom(Array(N()*N()).fill(brush))); }
  // 덩어리: 빈칸에서 시작해 무작위로 번져 나가는 큰 같은 직군 영역들로 채움 (연결 연출 테스트용)
  function presetClusters(){
    const K=keys(), n=N(), g=Array.from({length:n},()=>Array(n).fill(null));
    let empties=shuffled([...Array(n*n).keys()]);
    while(empties.some(i=>g[Math.floor(i/n)][i%n]==null)){
      const start=empties.find(i=>g[Math.floor(i/n)][i%n]==null), k=K[Math.floor(Math.random()*K.length)], size=4+Math.floor(Math.random()*7);
      const front=[start]; let n=0;
      while(front.length && n<size){
        const i=front.splice(Math.floor(Math.random()*front.length),1)[0], r=Math.floor(i/n), c=i%n;
        if(g[r][c]!=null) continue; g[r][c]=k; n++;
        for(const [dr,dc] of [[1,0],[-1,0],[0,1],[0,-1]]){ const y=r+dr, x=c+dc; if(y>=0&&y<n&&x>=0&&x<n&&g[y][x]==null) front.push(y*n+x); }
      }
    }
    App.board.setGrid(g);
  }

  App.on('board:changed', ()=>{ if(on){ renderTools(); $('board').classList.add('editing'); } });
  App.on('board:cell', ()=>{ if(on) renderTools(); });
  App.onBoot(()=>{
    // 넣을 곳: #editSlot이 있으면 거기(예: 설정 서랍), 없으면 보드 카드 아래
    ($('editSlot')||$('boardCard')).insertAdjacentHTML('beforeend', `<div id="editBox">
      <div class="top"><button id="bEdit">✏️ 보드 편집</button><span class="muted" style="font-size:11px;color:var(--muted)">직군을 골라 칸을 클릭·드래그해서 칠해요 (중복 가능)</span></div>
      <div id="editTools">
        <div class="row" id="editBrushes"></div>
        <div class="row"><span>빠른 배치</span>
          <button class="preset" id="pBal">균등 섞기 (각 9칸)</button><button class="preset" id="pRand">완전 무작위</button>
          <button class="preset" id="pClus">덩어리 배치</button><button class="preset" id="pFill">전부 붓 직군으로</button></div>
      </div></div>`);
    brush=keys()[0];
    $('bEdit').onclick=()=>setOn(!on);
    $('pBal').onclick=()=>{ if(!(App.dice&&App.dice.rolling)) App.board.shuffle(); };
    $('pRand').onclick=()=>{ if(!(App.dice&&App.dice.rolling)) presetRandom(); };
    $('pClus').onclick=()=>{ if(!(App.dice&&App.dice.rolling)) presetClusters(); };
    $('pFill').onclick=()=>{ if(!(App.dice&&App.dice.rolling)) presetFill(); };
    const b=$('board');
    b.addEventListener('pointerdown', e=>{ if(!canEdit()) return; e.preventDefault(); painting=true; paint(e); });
    addEventListener('pointermove', e=>{ if(painting) paint(e); });
    addEventListener('pointerup', ()=>{ painting=false; });
  });
})();
