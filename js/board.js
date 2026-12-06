'use strict';
/* board.js — 소환 보드 (N×N, N = 주사위 눈 수 6) · 칸 모델과 화면
 *
 *  칸 모델 (객체지향)
 *   Cell  = 칸 하나: type(직군 키) + mods(칸 속성 키 목록, 예: 'gold' · 'twin' · 'wild')
 *           has(mod) · with(patch)(바뀐 새 칸) · clone() · toJSON()
 *   Board = N×N 칸: get(r,c) · set(r,c,cell) · forEach · counts() · snapshot()/restore() · neighbors(r,c) · inBounds(r,c)
 *   칸 속성(mod)은 다른 모듈이 App.board.defineMod(key, {ico, name, desc, color})로 등록 → 칸 오른쪽 위에 배지로 표시
 *   (속성의 실제 효과는 등록한 모듈이 App.hooks로 구현: 예) 'chain:link'로 와일드 연결, 'summon:spawn'으로 쌍둥이 소환)
 *
 *  바꾸는 방법 (모두 App.board)
 *   setCell(r, c, patch|Cell, source) — 칸 하나 (patch = {type?, mods?, addMod?, removeMod?}) → board:cell, 그 칸만 다시 그림 (굴림 회차·연출 유지)
 *   transform(fn, source)             — 여러 칸을 한 번에 (fn(cell, r, c) → 새 patch/Cell/undefined) → 바뀐 칸마다 board:cell
 *   shuffle() · setGrid(grid, source) · restore(snapshot, source) — 보드 전체 교체 → board:changed (회차·연출 초기화)
 *   set(r,c,typeKey) — 예전 호환 (setCell의 직군만 바꾸기)
 *  읽는 방법: type(r,c) · cell(r,c) · linked(a, b)(두 칸이 체인으로 이어지나 — 'chain:link' 훅 통과) · counts() · N
 *            group(r,c) 체인 묶음 [{r,c,d,from}] ('chain:link' + 'chain:node' 훅 — Board.group을 지금 보드에)
 *  화면: el(r,c) · center(r,c) · geo · resetCells() (칸에 남은 연출 클래스·색 지우기 — 행·열 굴림 시작 때 자동)
 *  배치는 브라우저에 저장 (게임 진행 모듈은 새 게임마다 shuffle로 새로 시작)
 *  보냄: board:changed {source} · board:cell {r, c, before, after, source}     받음: roll:start
 *  필요: #boardWrap 안의 #board, #legend, 보드 섞기 버튼(#bShuffle, 없어도 됨) */
(()=>{
  const $=App.$;
  const N=6; // 주사위 눈(1~6) = 행·열 번호 → 보드 크기는 6 고정. 다른 모듈은 App.board.N을 씀
  // 아이콘은 모두 같은 톤의 단색 기호 (보드가 튀지 않게). ︎ = 컬러 이모지가 아닌 글자 모양으로 고정
  const TYPES={
    war:{name:'전사',  ico:'♟︎'},
    mage:{name:'마법사',ico:'✶︎'},
    arch:{name:'궁수',  ico:'➳︎'},
    cler:{name:'성직자',ico:'☥︎'},
  };
  const MODS={}; // 칸 속성 정의 (defineMod로 등록)
  const PER_TYPE=N*N/Object.keys(TYPES).length;

  // ---------------- 칸 모델 ----------------
  class Cell {
    constructor(type, mods=[]){ this.type=type; this.mods=[...new Set(mods)]; Object.freeze(this.mods); Object.freeze(this); } // 바꿀 땐 with()로 새 칸
    has(mod){ return this.mods.includes(mod); }
    with(patch={}){
      let mods=patch.mods ? [...patch.mods] : [...this.mods];
      if(patch.addMod) mods=[...mods, ...[].concat(patch.addMod)];
      if(patch.removeMod){ const rm=[].concat(patch.removeMod); mods=mods.filter(m=>!rm.includes(m)); }
      return new Cell(patch.type ?? this.type, mods);
    }
    clone(){ return new Cell(this.type, this.mods); }
    equals(o){ return !!o && o.type===this.type && o.mods.length===this.mods.length && o.mods.every(m=>this.has(m)); }
    toJSON(){ return this.mods.length ? `${this.type}|${this.mods.join('+')}` : this.type; } // 저장 형식: 'war' 또는 'war|gold+wild'
    static from(v){ if(v instanceof Cell) return v; if(typeof v==='string'){ const [t,m]=v.split('|'); return new Cell(t, m?m.split('+').filter(Boolean):[]); } if(v && v.type) return new Cell(v.type, v.mods||[]); return null; }
  }
  class Board {
    constructor(n=N){ this.n=n; this.cells=[...Array(n)].map(()=>Array(n).fill(null)); }
    inBounds(r,c){ return r>=0 && c>=0 && r<this.n && c<this.n; }
    get(r,c){ return this.inBounds(r,c) ? this.cells[r][c] : null; }
    set(r,c,cell){ this.cells[r][c]=Cell.from(cell); }
    forEach(fn){ for(let r=0;r<this.n;r++) for(let c=0;c<this.n;c++) fn(this.cells[r][c], r, c); }
    neighbors(r,c){ return [[1,0],[-1,0],[0,1],[0,-1]].map(([dr,dc])=>[r+dr,c+dc]).filter(([y,x])=>this.inBounds(y,x)); }
    counts(){ const n={}; for(const k in TYPES) n[k]=0; this.forEach(cl=>{ if(cl) n[cl.type]=(n[cl.type]||0)+1; }); return n; }
    snapshot(){ return this.cells.map(row=>row.map(cl=>cl && cl.toJSON())); }
    restore(snap){ snap.forEach((row,r)=>row.forEach((v,c)=>this.set(r,c,v))); }
    valid(){ let ok=true; this.forEach(cl=>{ if(!cl || !TYPES[cl.type]) ok=false; }); return ok; }
    // 체인 묶음: (r0,c0)에서 상하좌우로 퍼지며 '시작 칸 직군'과 이어지는 칸들 (BFS — d = 깊이, from = 이어 준 칸)
    //  link(base, cell) = 두 칸이 이어지나 · ok(r, c, cell) = 이 칸이 체인에 낄 수 있나 (소진 노드 제외 등)
    //  비교 기준은 속성 없는 시작 칸 직군 → 조커 시작 칸이 보드 전체를 묶지 않음. 화면·덱 순환·봇이 같이 씀
    group(r0, c0, link, ok){
      const n=this.n, start=this.get(r0,c0); if(!start) return [];
      const base=new Cell(start.type), seen=new Set([r0*n+c0]), out=[{r:r0, c:c0, d:0, from:null}], q=[out[0]];
      while(q.length){ const p=q.shift();
        for(const [r,c] of this.neighbors(p.r,p.c)){ if(seen.has(r*n+c)) continue; const cl=this.get(r,c);
          if(!link(base, cl) || (ok && !ok(r,c,cl))) continue;
          seen.add(r*n+c); const x={r, c, d:p.d+1, from:p}; out.push(x); q.push(x); } }
      return out;
    }
  }

  let board=new Board();
  // 두 칸이 체인으로 이어지나: 기본은 같은 직군. 'chain:link' 훅으로 속성(와일드 등)이 규칙을 바꿀 수 있음
  function linked(a, b){ if(!a || !b) return false; return !!App.hooks.run('chain:link', a.type===b.type, {a, b}); }
  // 지금 보드에서 (r,c)의 체인 묶음. 'chain:node' 훅이 칸을 뺄 수 있음 (덱 순환: 소진 노드는 체인에 안 낌)
  const nodeOk=(r,c,cell)=>!!App.hooks.run('chain:node', true, {r, c, cell});
  function group(r, c){ return board.group(r, c, linked, nodeOk); }

  // ---------------- 화면 ----------------
  // 보드 좌표계: OX/OY = #boardWrap 안에서 첫 칸의 왼쪽 위 (padding과 같아야 함)
  // 칸 크기: 페이지가 <div id="boardWrap" data-cell="88">처럼 정할 수 있음 (기본 56px). 글자 크기도 칸에 맞춰 커짐
  const geo={CELL:56, GAP:3, PITCH:59, OX:84, OY:62};
  function applyGeo(){
    const want=parseInt(($('boardWrap')||{dataset:{}}).dataset.cell); if(want>=30) geo.CELL=want;
    geo.GAP=Math.max(3, Math.round(geo.CELL/18)); geo.PITCH=geo.CELL+geo.GAP;
    const C=geo.CELL;
    App.injectCSS(`
#boardWrap{position:relative;padding:${geo.OY}px 0 4px ${geo.OX}px}
#board{display:grid;grid-template-columns:repeat(${N},${C}px);grid-template-rows:repeat(${N},${C}px);gap:${geo.GAP}px;position:relative}
.cell{border-radius:${Math.round(C/8)}px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:${Math.round(C*0.38)}px;line-height:1;background:#232a35;color:#8f9aab;border:1px solid #2e3744;transition:opacity .15s,transform .15s,background .15s,color .15s,box-shadow .3s;position:relative}
.cell small{font-size:${Math.max(10,Math.round(C*0.17))}px;color:#6f7a8b;margin-top:${Math.round(C*0.07)}px}
.cell .mods{position:absolute;top:3px;right:4px;display:flex;gap:2px;font-size:${Math.max(11,Math.round(C*0.2))}px;line-height:1;pointer-events:none}
.cell .mods i{font-style:normal;color:var(--mc,#ffd84a);text-shadow:0 0 4px rgba(0,0,0,.9)}
.cell.hasMod{box-shadow:inset 0 0 0 2px var(--mc,#ffd84a)}
.cell.cellPop{animation:cellPop .5s cubic-bezier(.2,1.6,.4,1)}
@keyframes cellPop{0%{transform:scale(.6);background:#fff;color:#111}100%{transform:scale(1)}}
.hdr{position:absolute;font-size:${C>=80?19:12}px;font-weight:700;text-align:center;border-radius:6px;transition:background .15s,color .15s;color:#6f7a8b}
.colHdr{top:${geo.OY-30}px;width:${C}px;height:24px;line-height:24px}
.rowHdr{left:${geo.OX-40}px;height:${C}px;line-height:${C}px;width:34px}
.legend{display:flex;gap:14px;margin-top:12px;flex-wrap:wrap;font-size:17px;color:#8f9aab}
.legend span{display:flex;align-items:center;gap:4px}
.legend b{font-size:20px;color:#c3ccd9}`);
  }
  const elOf=(r,c)=>$(`c${r}_${c}`);
  const G=(g, s)=>App.glyph ? App.glyph(g, s) : g; // 픽셀 아이콘 (px-icons.js) — 없으면 글자
  function paintCell(r,c){ // 칸 하나 그리기 (속성 배지 포함). 연출 클래스는 건드리지 않음
    const el=elOf(r,c), cl=board.get(r,c); if(!el || !cl) return;
    const t=TYPES[cl.type]||{ico:'?', name:cl.type}, ms=cl.mods.map(k=>MODS[k]).filter(Boolean);
    el.innerHTML=`${G(t.ico, 2)}<small>${t.name}</small>${ms.length?`<span class="mods">${ms.map(m=>`<i style="color:${m.color||'#ffd84a'}" title="${m.name}: ${m.desc||''}">${G(m.ico, 1)}</i>`).join('')}</span>`:''}`;
    el.dataset.t=cl.type; // 직군 (픽셀 UI가 칸 그림을 고름)
    el.dataset.mods=cl.mods.join(' '); // 속성 목록 (CSS가 칸 전체를 덮는 그림을 고를 때 — 예: 보드 흔적 [data-mods~=ooze])
    el.classList.toggle('hasMod', ms.length>0); if(ms.length) el.style.setProperty('--mc', ms[0].color||'#ffd84a'); else el.style.removeProperty('--mc');
    el.title=ms.length ? `${t.name} — ${ms.map(m=>`${m.name}: ${m.desc||''}`).join(' / ')}` : '';
  }
  // 범례 = 덱 구성: 직군별 칸 수 + 붙어 있는 각인 수
  function legend(){
    const n=board.counts(), m={}; board.forEach(cl=>{ if(cl) for(const k of cl.mods) m[k]=(m[k]||0)+1; });
    const mods=Object.entries(m).filter(([k])=>MODS[k]).map(([k,v])=>`<span title="${MODS[k].name}: ${MODS[k].desc||''}"><b style="color:${MODS[k].color||'#ffd84a'}">${G(MODS[k].ico, 1)}</b>${v}</span>`).join('');
    if($('legend')) $('legend').innerHTML=Object.entries(TYPES).map(([k,t])=>`<span><b>${G(t.ico, 1)}</b>${t.name} ${n[k]}칸</span>`).join('')+(mods?`<span style="color:#5a6577">|</span>${mods}`:'');
  }
  function render(){
    const b=$('board'); if(!b) return; b.innerHTML='';
    for(let r=0;r<N;r++) for(let c=0;c<N;c++){ const d=document.createElement('div'); d.className='cell'; d.id=`c${r}_${c}`; b.appendChild(d); paintCell(r,c); }
    const w=$('boardWrap'); w.querySelectorAll('.hdr').forEach(e=>e.remove());
    for(let i=0;i<N;i++){
      const ch=document.createElement('div'); ch.className='hdr colHdr'; ch.id='ch'+(i+1); ch.style.left=(geo.OX+i*geo.PITCH)+'px'; ch.textContent='열 '+(i+1); ch.dataset.n=i+1; w.appendChild(ch);
      const rh=document.createElement('div'); rh.className='hdr rowHdr'; rh.id='rh'+(i+1); rh.style.top=(geo.OY+i*geo.PITCH)+'px'; rh.textContent='행 '+(i+1); rh.dataset.n=i+1; w.appendChild(rh);
    }
    legend();
  }
  // 칸 연출 상태 초기화: 다른 모듈(체이닝·강화·커서)이 칸에 남긴 클래스와 색 변수(--ec 등)를 모두 지우고 기본 모습으로 (속성 표시는 유지)
  function resetCells(){ for(let r=0;r<N;r++) for(let c=0;c<N;c++){ const el=elOf(r,c); if(el){ el.className='cell'; el.style.cssText=''; paintCell(r,c); } } }
  App.on('roll:start', ({i})=>{ if(App.isBoardRoll(i)) resetCells(); }); // 행·열 주사위 때만 (강화 주사위는 이전 결과 화면 유지)

  // ---------------- 저장 ----------------
  const save=()=>{ try{ localStorage.setItem('coordDice.board', JSON.stringify(board.snapshot())); }catch(e){} };
  function load(){ try{ const g=JSON.parse(localStorage.getItem('coordDice.board')); if(Array.isArray(g) && g.length===N && g.every(row=>Array.isArray(row) && row.length===N)){ const b=new Board(); b.restore(g); if(b.valid()) return b; } }catch(e){} return null; }

  // ---------------- 바꾸기 ----------------
  function replaced(source){ render(); save(); App.emit('board:changed', {source:source||'replace'}); }
  function shuffle(source){
    const a=[]; for(const k in TYPES) for(let i=0;i<PER_TYPE;i++) a.push(k);
    for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; }
    board=new Board(); a.forEach((k,i)=>board.set(Math.floor(i/N), i%N, new Cell(k)));
    replaced(source||'shuffle');
  }
  function setGrid(g, source){ const b=new Board(); b.restore(g.map(row=>row.map(v=>Cell.from(v)))); if(!b.valid()) return false; board=b; replaced(source||'setGrid'); return true; }
  function restore(snap, source){ return setGrid(snap, source||'restore'); }
  // 칸 하나 바꾸기 — 바뀌면 board:cell (그 칸만 다시 그림), 같으면 false
  function setCell(r, c, patch, source){
    const before=board.get(r,c); if(!before) return false;
    const after = patch instanceof Cell ? patch : before.with(patch||{});
    if(!TYPES[after.type] || after.equals(before)) return false;
    board.set(r,c,after); paintCell(r,c); legend(); save();
    const el=elOf(r,c); if(el){ el.classList.remove('cellPop'); void el.offsetWidth; el.classList.add('cellPop'); }
    App.emit('board:cell', {r, c, before, after, source:source||'set'});
    return true;
  }
  function transform(fn, source){ let n=0; board.forEach((cl,r,c)=>{ const p=fn(cl,r,c); if(p!=null && setCell(r,c,p,source)) n++; }); return n; }
  function set(r,c,k){ return setCell(r,c,{type:k},'set'); } // 예전 호환
  function defineMod(key, def){ MODS[key]={key, ...def}; }

  App.board={
    N, TYPES, MODS, Cell, Board, geo,
    shuffle, setGrid, restore, setCell, transform, set, defineMod, resetCells, linked, group,
    snapshot:()=>board.snapshot(), model:()=>board, counts:()=>board.counts(),
    cell:(r,c)=>board.get(r,c), type:(r,c)=>{ const cl=board.get(r,c); return cl && cl.type; },
    el:elOf, center:(r,c)=>({x:geo.OX+c*geo.PITCH+geo.CELL/2, y:geo.OY+r*geo.PITCH+geo.CELL/2}),
  };
  App.onBoot(()=>{
    applyGeo();
    const saved=load(); if(saved){ board=saved; replaced('load'); } else shuffle('init');
    const b=$('bShuffle'); if(b) b.onclick=()=>{ if(App.dice && App.dice.rolling) return; shuffle('button'); };
  });
})();
