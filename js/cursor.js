'use strict';
/* cursor.js — 행·열 커서와 영역 띠 · 교차 칸 (선택 영역은 강화와 상관없이 흰색 고정)
 *  굴리는 중인 주사위: 회전이 빠른 동안(던질 때 회전의 randPct% 초과)은 커서가 랜덤하게 튀고,
 *    그 아래로 느려지는 순간부터 실제 윗면을 따라감 (한 번 따라가기 시작하면 다시 랜덤으로 안 돌아감)
 *  이번 회차에 이미 굴린 주사위는 확정된 눈을 표시 (같이 던지기면 두 커서가 각자 따로 움직임)
 *  커서가 있는 동안 나머지 칸은 흐리게, 행·열이 만나는 칸은 금색. 결과가 나오면 번쩍
 *  받음: die:motion · round:update · result · board:changed · settings:changed     보냄: cursor:move
 *  설정: curT(커서 반응 시간) · randPct(랜덤 구간 기준 %) · randMs(랜덤 이동 간격)
 *  필요: App.board(board.js) */
(()=>{
  const $=App.$;
  const curT   = App.setting({key:'curT',    label:'커서 반응 시간', unit:'ms', hint:'커서가 다음 칸으로 미끄러지는 시간 (0 = 즉시)', group:'주사위', min:0,  max:400, step:10, def:70, numMax:2000});
  const randPct= App.setting({key:'randPct', label:'랜덤 커서 구간', unit:'%', hint:'회전이 처음 속도의 이 % 이상인 동안은 커서가 무작위로 움직임', group:'주사위', min:0,  max:100, step:5,  def:30, numMax:100});
  const randMs = App.setting({key:'randMs',  label:'랜덤 이동 간격', unit:'ms', hint:'무작위 구간에서 커서가 칸을 옮기는 간격', group:'주사위', min:20, max:300, step:10, def:70, numMax:2000});
  const S={live:[null,null], done:[null,null], rolling:[false,false], real:[false,false], next:[0,0]};

  App.injectCSS(`
#board.live .cell{opacity:.32}
#board.live .cell.rowLive,#board.live .cell.colLive{opacity:1}
.cell.rowLive{background:#2f3a4a;color:#e9eef6}
.cell.colLive{background:var(--colcD);color:var(--colcL)}
.cell.cross{background:#ffffff!important;color:#1a1a1a!important;opacity:1!important;transform:scale(1.12);z-index:4;box-shadow:0 0 0 3px #fff,0 0 26px 6px rgba(255,255,255,.7);transition:background .3s,box-shadow .3s,transform .15s}
.cell.cross small{color:#555}
.cell.hit{animation:curHit .8s}
@keyframes curHit{0%{transform:scale(1.5);box-shadow:0 0 0 4px #fff,0 0 50px 16px #ffffff}100%{transform:scale(1.12)}}
.colHdr.on{background:var(--colc);color:#1a1a1a}
.rowHdr.on{background:#eaf2ff;color:#111}
#rowBand,#colBand{position:absolute;pointer-events:none;border-radius:10px;transition:top var(--curT,70ms) ease-out,left var(--curT,70ms) ease-out;display:none;z-index:3}
#rowBand{border:3px solid #eaf2ff;box-shadow:0 0 0 2px rgba(0,0,0,.6),0 0 22px 4px rgba(200,225,255,.65),inset 0 0 18px rgba(200,225,255,.35)}
#colBand{border:3px solid var(--colc);box-shadow:0 0 0 2px rgba(0,0,0,.6),0 0 22px 4px var(--colcA),inset 0 0 18px var(--colcS);transition:top var(--curT,70ms) ease-out,left var(--curT,70ms) ease-out,border-color .3s,box-shadow .3s}
#rowBand.rolling,#colBand.rolling{animation:curPulse .45s ease-in-out infinite}
@keyframes curPulse{50%{filter:brightness(1.6)}}
#rowCur,#colCur{position:absolute;display:none;z-index:5;font-weight:800;font-size:13px;line-height:1;padding:5px 7px;border-radius:8px;transition:top var(--curT,70ms) ease-out,left var(--curT,70ms) ease-out;white-space:nowrap}
#rowCur{left:0;background:#eaf2ff;color:#111;box-shadow:0 0 14px rgba(200,225,255,.9)}
#rowCur::after{content:'';position:absolute;right:-9px;top:50%;transform:translateY(-50%);border:6px solid transparent;border-left:9px solid #eaf2ff;border-right:0}
#colCur{top:0;background:var(--colc);color:#1a1a1a;box-shadow:0 0 14px var(--colcA)}
#colCur::after{content:'';position:absolute;bottom:-9px;left:50%;transform:translateX(-50%);border:6px solid transparent;border-top:9px solid var(--colc);border-bottom:0}`);
  // 열(두 번째 주사위) 커서·영역 색: 흰색 고정 (색을 바꾸고 싶으면 COL_DEFAULT만 수정)
  const COL_DEFAULT='#ffffff';
  function setColColor(hex){
    const n=parseInt(hex.slice(1),16), rgb=[n>>16&255, n>>8&255, n&255], mix=(t,w)=>'#'+rgb.map(v=>Math.round(v+(t-v)*w).toString(16).padStart(2,'0')).join('');
    const s=document.documentElement.style;
    s.setProperty('--colc', hex); s.setProperty('--colcA', `rgba(${rgb},.7)`); s.setProperty('--colcS', `rgba(${rgb},.35)`);
    s.setProperty('--colcD', mix(0,.75)); s.setProperty('--colcL', mix(255,.5));
  }
  setColColor(COL_DEFAULT);
  // (선택 영역은 강화와 상관없이 흰색 고정 — fx:color를 따라가지 않음)

  function ensureDom(){
    const w=$('boardWrap'); if($('rowBand')) return;
    const g=App.board.geo, span=App.board.N*g.PITCH-g.GAP+10;
    w.insertAdjacentHTML('beforeend', `<div id="rowBand"></div><div id="colBand"></div><div id="rowCur"></div><div id="colCur"></div>`);
    Object.assign($('rowBand').style, {left:(g.OX-5)+'px', width:span+'px', height:(g.CELL+10)+'px'});
    Object.assign($('colBand').style, {top:(g.OY-5)+'px', height:span+'px', width:(g.CELL+10)+'px'});
  }
  function draw(){
    ensureDom();
    const g=App.board.geo, show=i=> S.rolling[i] ? S.live[i] : S.done[i], rv=show(0), cv=show(1);
    const rb=$('rowBand'), cb=$('colBand'), rc=$('rowCur'), cc=$('colCur');
    // 배지는 칸 가운데에 맞춤 (칸 크기가 달라도)
    if(rv){ rb.style.display=rc.style.display='block'; rb.style.top=(g.OY-5+(rv-1)*g.PITCH)+'px'; rc.style.top=(g.OY+(rv-1)*g.PITCH+g.CELL/2-11)+'px'; rc.textContent='⚪ '+rv; } else rb.style.display=rc.style.display='none';
    if(cv){ cb.style.display=cc.style.display='block'; cb.style.left=(g.OX-5+(cv-1)*g.PITCH)+'px'; cc.style.left=(g.OX+(cv-1)*g.PITCH+g.CELL/2-19)+'px'; cc.textContent='⚫ '+cv; } else cb.style.display=cc.style.display='none';
    rb.classList.toggle('rolling', S.rolling[0]); cb.classList.toggle('rolling', S.rolling[1]);
    $('board').classList.toggle('live', !!(rv||cv));
    document.querySelectorAll('.cell').forEach(e=>e.classList.remove('rowLive','colLive','cross'));
    document.querySelectorAll('.hdr').forEach(e=>e.classList.remove('on'));
    if(rv) $('rh'+rv).classList.add('on'); if(cv) $('ch'+cv).classList.add('on');
    for(let i=0;i<App.board.N;i++){ if(rv) App.board.el(rv-1,i).classList.add('rowLive'); if(cv) App.board.el(i,cv-1).classList.add('colLive'); }
    if(rv && cv) App.board.el(rv-1,cv-1).classList.add('cross');
  }
  const applyCurT=()=>document.documentElement.style.setProperty('--curT', curT()+'ms');

  function moveTo(i, val, random){ if(S.live[i]===val) return; S.live[i]=val; draw(); App.emit('cursor:move', {i, val, random}); }
  App.on('die:motion', ({i,val,spinRatio})=>{
    if(!S.rolling[i]) return;
    if(!S.real[i] && spinRatio*100 > randPct()){ // 랜덤 구간: 일정 간격마다 지금과 다른 아무 칸으로
      const now=performance.now(); if(now<S.next[i]) return; S.next[i]=now+randMs();
      let v; do{ v=1+Math.floor(Math.random()*6); }while(v===S.live[i]);
      moveTo(i, v, true);
    } else { S.real[i]=true; moveTo(i, val, false); } // 실제 면 구간 (이후 계속 유지)
  });
  App.on('roll:start', ({i})=>{ S.real[i]=false; S.next[i]=0; });
  App.on('round:update', ({done,rolling})=>{
    S.done=done; S.rolling=rolling;
    [0,1].forEach(i=>{ if(!rolling[i] && done[i]==null) S.live[i]=null; }); // 굴리지도, 확정되지도 않은 쪽은 숨김
    document.querySelectorAll('.cell.hit').forEach(e=>e.classList.remove('hit'));
    draw();
  });
  App.on('result', ({r,c})=>{ App.fxHold(App.TIMING.select+150); const el=App.board.el(r-1,c-1); el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); });
  App.on('board:changed', ()=>{ S.live=[null,null]; S.done=[null,null]; S.rolling=[false,false]; draw(); });
  App.on('settings:changed', ({key})=>{ if(key==='curT') applyCurT(); });
  App.onBoot(applyCurT);
})();
