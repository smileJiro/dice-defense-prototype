'use strict';
/* round.js — 회차 규칙 + 던지기 모드 (콤보박스로 전환, 브라우저에 기억됨)
 *  순서대로: 버튼 하나(단축키 Space) — 첫 번째는 ⚪ 행, 두 번째는 ⚫ 열 주사위를 굴림
 *  같이 던지기: 버튼 하나(단축키 Space)로 두 주사위를 동시에. 각자 멈추고, 둘 다 멈추면 결과
 *  행·열 주사위(0·1번)만 다룸. 다른 주사위(강화 등)가 굴러가는 동안엔 버튼이 잠김
 *  보냄: round:update {done, rolling:[b,b], active} · result {r, c, type}
 *  받음: roll:start · die:settled · dice:ready · board:changed
 *  필요: App.dice(dice3d.js), App.board(board.js), #controls */
(()=>{
  const $=App.$;
  const NAME=['⚪ 행','⚫ 열'];
  const PX=h=>App.pxIcons ? App.pxIcons(h) : h; // 픽셀 아이콘 (px-icons.js)
  const MODES={ seq:'순서대로 (버튼 하나: 행 → 열)', both:'같이 던지기 (동시에)' };
  let mode='seq'; try{ const m=localStorage.getItem('coordDice.mode'); if(MODES[m]) mode=m; }catch(e){}
  const S={done:[null,null], rolling:[false,false]};

  App.injectCSS(`
.btns{display:flex;gap:8px;margin-top:10px}
.btns .primary{flex:1}
button.primary{background:linear-gradient(#f4f1e8,#d8d2c2);border-color:#fff;color:#1b2028;font-weight:600;font-size:15px;padding:12px 18px;transition:background .2s}
button.primary.dark{background:linear-gradient(#2a2e36,#16191e);border-color:#555c68;color:#f2f2f2}
button.primary.both{background:linear-gradient(90deg,#f4f1e8 0%,#d8d2c2 49.5%,#2a2e36 50.5%,#16191e 100%);border-color:#8a909a;color:#1b2028;text-shadow:0 0 6px #fff}
.modeRow{display:flex;align-items:center;gap:8px;margin-top:10px;font-size:12px;color:var(--muted)}
.modeRow select{flex:1;background:#11151a;color:var(--text);border:1px solid var(--line);border-radius:6px;padding:5px 6px;font:inherit}`);

  const anyRolling=()=>S.rolling.some(Boolean);
  const busy=()=>!App.dice || !App.dice.ready || App.dice.rolling || anyRolling();
  const bothDone=()=>S.done[0]!=null && S.done[1]!=null;
  const nextDie=()=> bothDone() || S.done[0]==null ? 0 : 1; // 순서대로 모드에서 다음에 굴릴 주사위
  function update(){
    const b=$('bRoll');
    if(b){
      b.disabled=busy() || ((mode==='both' || nextDie()===0) && !App.can('summon')); // 새 소환인데 비용·단계가 안 되면 잠금 (게임 진행 모듈)
      if(mode==='seq'){ const i=nextDie(); b.className='primary'+(i?' dark':''); b.innerHTML=PX(`${NAME[i]} 주사위 굴리기 <small>(Space)</small>`); }
      else { b.className='primary both'; b.innerHTML=PX('⚪⚫ 같이 던지기 <small>(Space)</small>'); }
    }
    if($('modeSel')) $('modeSel').disabled=busy();
    App.emit('round:update', {done:[...S.done], rolling:[...S.rolling], active:S.rolling.indexOf(true)});
  }
  function roll(){
    if(busy()) return;
    if(mode==='seq'){
      if(nextDie()===0 && !App.request('summon')) return; // 새 소환(행 주사위)을 시작할 때 허가·비용 (게임 진행 모듈)
      if(bothDone()) S.done=[null,null]; // 지난 회차 끝 → 새 회차
      App.dice.roll(nextDie());
    } else { if(!App.request('summon')) return; S.done=[null,null]; App.dice.rollMany([0,1]); }
  }
  // 모드 선택은 #modeSlot이 있으면 거기(예: 설정 서랍), 없으면 굴리기 버튼 위
  function renderControls(){
    const sel=`<div class="modeRow"><span>던지기 모드</span><select id="modeSel">${Object.entries(MODES).map(([k,n])=>`<option value="${k}" ${k===mode?'selected':''}>${n}</option>`).join('')}</select></div>`;
    const btn=`<div class="btns"><button class="primary" id="bRoll"></button></div>`;
    if($('modeSlot')){ $('modeSlot').innerHTML=sel; $('controls').innerHTML=btn; } else $('controls').innerHTML=sel+btn;
    $('modeSel').onchange=e=>setMode(e.target.value);
    $('bRoll').onclick=roll;
  }
  function setMode(m){
    if(!MODES[m] || busy()) return;
    mode=m; try{ localStorage.setItem('coordDice.mode', m); }catch(e){}
    S.done=[null,null]; update();
    App.say(`<span style="color:var(--muted)">${m==='seq' ? '버튼을 눌러 ⚪ 행 → ⚫ 열 순서로 굴리세요' : '⚪⚫ 두 주사위를 같이 던지세요'}</span>`);
  }

  App.on('roll:start', ({i})=>{
    if(i>1){ update(); return; } // 행·열이 아닌 주사위: 버튼만 잠금
    S.rolling[i]=true;
    App.say(`<span style="color:var(--muted)">${S.rolling[0]&&S.rolling[1] ? '⚪⚫ 두 주사위' : NAME[i]+' 주사위'} 굴러가는 중...</span>`);
    update();
  });
  App.on('die:settled', ({i,val})=>{
    if(i>1){ update(); return; }
    S.done[i]=val; S.rolling[i]=false; update();
    if(bothDone() && !anyRolling()){
      // 'dice:target' 훅: 주사위 칸을 다른 칸으로 옮길 수 있음 (덱 순환: 소진 노드면 가장 가까운 대기 노드로 미끄러짐 · 유물 등)
      const dr=S.done[0], dc=S.done[1], at=App.hooks.run('dice:target', {r:dr, c:dc, why:null}, {r:dr, c:dc});
      const r=at.r, c=at.c, type=App.board.type(r-1,c-1), t=App.board.TYPES[type];
      App.say(`⚪ 행 <b>${dr}</b> × ⚫ 열 <b>${dc}</b>${at.why ? ` <span style="color:#8fb4ff">→ ${at.why} (${r}, ${c})</span>` : ''} → <b style="color:#ffd84a">${t.ico} ${t.name}</b> 생성!`);
      App.emit('result', {r, c, type, dice:{r:dr, c:dc}, why:at.why||null});
    } else if(anyRolling()) App.say(`${NAME[i]} <b>${val}</b> 확정 — ${NAME[1-i]} 주사위 굴러가는 중...`);
    else App.say(`${NAME[i]} <b>${val}</b> 확정 — 이제 ${NAME[1-i]} 주사위를 굴리세요`);
  });
  App.on('dice:ready', update);
  App.on('gate:changed', update); // 골드·단계가 바뀌면 버튼 잠금 다시 계산
  App.round={ nextIsNew:()=> mode==='both' || nextDie()===0, roll }; // 다음 굴림이 새 소환(행 주사위부터)인지 — 게임 진행 모듈이 비용 표시에 씀
  App.on('board:changed', ()=>{ if(!anyRolling()){ S.done=[null,null]; update(); } }); // 보드를 섞으면 회차 초기화

  App.onBoot(()=>{
    renderControls();
    addEventListener('keydown', e=>{
      if(e.target.tagName==='INPUT' || e.target.tagName==='SELECT') return;
      if(e.code==='Space'){ e.preventDefault(); roll(); }
    });
    setMode(mode);
  });
})();
