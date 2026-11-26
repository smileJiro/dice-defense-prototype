'use strict';
/* board.js — 6×6 보드 (기본: 유닛 4종 각 9칸, 차분한 단색 디자인) · 행/열 번호
 *  배치는 브라우저에 저장돼 새로고침해도 유지됨 (board-edit.js로 직접 편집 가능, 같은 직군 중복 허용)
 *  제공: App.board = { TYPES, type(r,c), el(r,c), center(r,c), geo, shuffle(), set(r,c,k), setGrid(grid), counts(), resetCells() }   (r,c는 0~5)
 *  보냄: board:changed     받음: roll:start (칸 색·연출 상태 초기화)
 *  필요: #boardWrap 안의 #board, #legend, 보드 섞기 버튼(#bShuffle, 없어도 됨) */
(()=>{
  // 아이콘은 모두 같은 톤의 단색 기호 (보드가 튀지 않게). ︎ = 컬러 이모지가 아닌 글자 모양으로 고정
  const TYPES={
    war:{name:'전사',  ico:'♟︎'},
    mage:{name:'마법사',ico:'✶︎'},
    arch:{name:'궁수',  ico:'➳︎'},
    cler:{name:'성직자',ico:'☥︎'},
  };
  const PER_TYPE=9;
  // 보드 좌표계: OX/OY = #boardWrap 안에서 첫 칸의 왼쪽 위 (padding과 같아야 함)
  // 칸 크기: 페이지가 <div id="boardWrap" data-cell="88">처럼 정할 수 있음 (기본 56px). 글자 크기도 칸에 맞춰 커짐
  const geo={CELL:56, GAP:3, PITCH:59, OX:84, OY:62};
  function applyGeo(){
    const want=parseInt(($('boardWrap')||{dataset:{}}).dataset.cell); if(want>=30) geo.CELL=want;
    geo.GAP=Math.max(3, Math.round(geo.CELL/18)); geo.PITCH=geo.CELL+geo.GAP;
    const C=geo.CELL;
    App.injectCSS(`
#boardWrap{position:relative;padding:${geo.OY}px 0 4px ${geo.OX}px}
#board{display:grid;grid-template-columns:repeat(6,${C}px);grid-template-rows:repeat(6,${C}px);gap:${geo.GAP}px;position:relative}
.cell{border-radius:${Math.round(C/8)}px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:${Math.round(C*0.38)}px;line-height:1;background:#232a35;color:#8f9aab;border:1px solid #2e3744;transition:opacity .15s,transform .15s,background .15s,color .15s,box-shadow .3s;position:relative}
.cell small{font-size:${Math.max(10,Math.round(C*0.17))}px;color:#6f7a8b;margin-top:${Math.round(C*0.07)}px}
.hdr{position:absolute;font-size:${C>=80?14:12}px;font-weight:700;text-align:center;border-radius:6px;transition:background .15s,color .15s;color:#6f7a8b}
.colHdr{top:${geo.OY-30}px;width:${C}px;height:24px;line-height:24px}
.rowHdr{left:${geo.OX-40}px;height:${C}px;line-height:${C}px;width:34px}
.legend{display:flex;gap:12px;margin-top:12px;flex-wrap:wrap;font-size:12px;color:#8f9aab}
.legend span{display:flex;align-items:center;gap:4px}
.legend b{font-size:15px;color:#c3ccd9}`);
  }

  let grid=[]; // grid[r][c] = 유닛 종류 키 (r = 흰 주사위 행, c = 검은 주사위 열)
  const $=App.$;
  const save=()=>{ try{ localStorage.setItem('coordDice.board', JSON.stringify(grid)); }catch(e){} };
  function load(){ try{ const g=JSON.parse(localStorage.getItem('coordDice.board')); if(Array.isArray(g) && g.length===6 && g.every(row=>Array.isArray(row) && row.length===6 && row.every(k=>TYPES[k]))) return g; }catch(e){} return null; }
  function changed(){ render(); save(); App.emit('board:changed'); }
  // 기본 섞기: 4종 각 9칸 균등
  function shuffle(){
    const a=[]; for(const k in TYPES) for(let i=0;i<PER_TYPE;i++) a.push(k);
    for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; }
    grid=[]; for(let r=0;r<6;r++) grid.push(a.slice(r*6,r*6+6));
    changed();
  }
  function set(r,c,k){ if(!TYPES[k] || grid[r][c]===k) return false; grid[r][c]=k; changed(); return true; }
  function setGrid(g){ grid=g.map(row=>[...row]); changed(); }
  function counts(){ const n={}; for(const k in TYPES) n[k]=0; grid.flat().forEach(k=>n[k]++); return n; }
  function render(){
    const b=$('board'); b.innerHTML='';
    for(let r=0;r<6;r++) for(let c=0;c<6;c++){
      const t=TYPES[grid[r][c]], d=document.createElement('div');
      d.className='cell'; d.id=`c${r}_${c}`; d.innerHTML=`${t.ico}<small>${t.name}</small>`; b.appendChild(d);
    }
    const w=$('boardWrap'); w.querySelectorAll('.hdr').forEach(e=>e.remove());
    for(let i=0;i<6;i++){
      const ch=document.createElement('div'); ch.className='hdr colHdr'; ch.id='ch'+(i+1); ch.style.left=(geo.OX+i*geo.PITCH)+'px'; ch.textContent='열 '+(i+1); w.appendChild(ch);
      const rh=document.createElement('div'); rh.className='hdr rowHdr'; rh.id='rh'+(i+1); rh.style.top=(geo.OY+i*geo.PITCH)+'px'; rh.textContent='행 '+(i+1); w.appendChild(rh);
    }
    const n=counts();
    if($('legend')) $('legend').innerHTML=Object.entries(TYPES).map(([k,t])=>`<span><b>${t.ico}</b>${t.name} ${n[k]}칸</span>`).join('');
  }
  // 칸 연출 상태 초기화: 다른 모듈(체이닝·강화·커서)이 칸에 남긴 클래스와 색 변수(--ec 등)를 모두 지우고 기본 모습으로
  // 주사위를 새로 굴릴 때 한 번 실행 (이전 결과의 색이 다음 회차까지 남지 않게)
  function resetCells(){
    for(let r=0;r<6;r++) for(let c=0;c<6;c++){ const el=$(`c${r}_${c}`); if(el){ el.className='cell'; el.style.cssText=''; } }
  }
  App.on('roll:start', ({i})=>{ if(App.isBoardRoll(i)) resetCells(); }); // 행·열 주사위 때만 (강화 주사위는 이전 결과 화면 유지) · 커서 모듈이 이어서 굴리는 동안의 표시를 다시 그림
  App.board={
    TYPES, geo, shuffle, set, setGrid, counts, resetCells,
    type:(r,c)=>grid[r][c],
    el:(r,c)=>$(`c${r}_${c}`),
    center:(r,c)=>({x:geo.OX+c*geo.PITCH+geo.CELL/2, y:geo.OY+r*geo.PITCH+geo.CELL/2}),
  };
  App.onBoot(()=>{
    applyGeo();
    const saved=load(); if(saved){ grid=saved; render(); App.emit('board:changed'); } else shuffle();
    const b=$('bShuffle'); if(b) b.onclick=()=>{ if(App.dice && App.dice.rolling) return; shuffle(); };
  });
})();
