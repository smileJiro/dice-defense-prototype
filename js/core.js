'use strict';
/* =====================================================================
 * core.js — 모든 기능 모듈이 공유하는 최소 기반 (이 파일만 필수)
 *  - 이벤트 버스: 모듈끼리는 서로 직접 부르지 않고 이벤트로만 주고받는다
 *    → index.html에서 기능 모듈의 <script> 한 줄을 지우면 그 기능만 깔끔하게 빠진다
 *  - 설정 등록: 모듈이 App.setting({...})으로 등록하면 settings.js가 슬라이더를 만들어 준다
 *  - 부팅 순서: 각 모듈은 App.onBoot(fn)으로 초기화를 등록, index.html 끝에서 App.start()
 *
 * 주요 이벤트 (보내는 모듈 → 데이터)
 *  board:changed  board.js      {source}                보드 전체가 바뀜 (섞기·통째 교체·되돌리기) — 받는 쪽은 회차·연출을 초기화
 *  board:cell     board.js      {r, c, before, after, source}  칸 하나가 바뀜 (직군·속성) — 그 칸만 다시 그림, 회차·연출은 유지
 *  dice:ready     dice3d.js     {}                      3D 주사위 준비 완료
 *  roll:start     dice3d.js     {i}                     주사위 i(0=행/흰, 1=열/검정, 2=강화/금색) 던짐
 *                 ※ 보드 연출 정리는 행·열 주사위 때만 (App.isBoardRoll(i)) — 강화 주사위는 이전 결과 화면을 그대로 둠
 *  die:live       dice3d.js     {i, val}                굴러가는 주사위의 윗면이 바뀜
 *  die:motion     dice3d.js     {i, val, spinRatio}     매 프레임: 윗면 + (현재 회전 속도 / 던질 때 회전 속도)
 *  cursor:move    cursor.js     {i, val, random}        커서가 다른 칸으로 옮겨 감 (random = 랜덤 구간 이동)
 *  die:impact     dice3d.js     {i, strength}           주사위가 부딪힘
 *  die:settled    dice3d.js     {i, val}                주사위가 멈춤 (결과 확정)
 *  round:update   round.js      {done:[r|null,c|null], rolling:[b,b], active}  회차 진행 상태 (active = 굴리는 첫 주사위, 없으면 -1)
 *  result         round.js      {r, c, type}            행·열 모두 확정 → 유닛 생성 (r,c는 1~6)
 *  chain:plan     chain.js      {n, cells, finishAt, doneAt}  결과 직후 연결 연출 일정 (ms, 연결 없으면 0)
 *  chain:step     chain.js      {d}                     연결 연출 한 칸 (d = 결과 칸에서의 거리)
 *  chain          chain.js      {n, r, c}               연결 연출 완료 (n = 연결된 칸 수)
 *  enh:charge     enhance.js    {key}                   강화 주사위 결과가 보드에 충전됨
 *  enh:apply      enhance.js    {r, c, keys}            충전된 강화가 방금 생긴 유닛에 적용됨
 *  enh:impact     enhance.js    {key, power, final}     강화 하나가 결과 칸에서 '팡' 터지는 순간 (power = 몇 번째인지)
 *  enh:color      enhance.js    {hex|null}              충전된 강화의 대표 색 (없으면 null) — 열 커서 색 등에 사용
 *  fx:color       core.js       {hex, custom}                 연출 강조색(--fxc)이 바뀜 (App.fxColor(hex), 인자 없으면 기본 금색)
 *  unit:added     battle.js     {u}                     전투 화면에 유닛이 섬 (u = Unit {uid, type, job, star, n, enh, slot} — units.js)
 *  unit:merged    battle.js     {u}                     같은 유닛 3개가 합성돼 다음 차수로 전직 (promote.js가 전직 창을 띄움)
 *  fx:done        core.js      {r, c, type}            결과의 보드 연출(선택·체이닝·강화)이 모두 끝남 — 모듈들이 App.fxHold(ms)로 걸리는 시간을 알림
 *  settings:changed core.js     {key, val}
 *  units:changed  units.js      {path}                  캐릭터 데이터가 바뀜 (밸런스 편집기·가져오기·되돌리기) — 다음 전투부터 반영
 *  (전투 이벤트 combat:* 는 combat.js 첫머리 · 패시브 발동 combat:skill은 skills.js)
 * ===================================================================== */
const App = (()=>{
  const handlers={}, boots=[];
  const $=id=>document.getElementById(id);
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const settings={ list:[], val:{} };

  function on(ev, fn){ (handlers[ev]=handlers[ev]||[]).push(fn); }
  // 한 모듈의 오류가 다른 모듈을 멈추지 않도록 핸들러마다 격리
  function emit(ev, data){ (handlers[ev]||[]).forEach(fn=>{ try{ fn(data||{}); }catch(e){ console.error(`[event ${ev}]`, e); } }); }

  // def: {key, label, min, max, step, def, numMax} → 현재 값을 돌려주는 함수 반환. 값은 브라우저에 기억됨
  function setting(def){
    settings.list.push(def);
    let v=def.def;
    try{ const s=localStorage.getItem('coordDice.'+def.key); if(s!==null && isFinite(+s)) v=+s; }catch(e){}
    settings.val[def.key]=v;
    return ()=>settings.val[def.key];
  }
  function setSetting(key, v){
    const d=settings.list.find(s=>s.key===key); if(!d) return;
    settings.val[key]=clamp(+v||0, 0, d.numMax ?? d.max);
    try{ localStorage.setItem('coordDice.'+key, settings.val[key]); }catch(e){}
    emit('settings:changed', {key, val:settings.val[key]});
  }
  // 기능별 CSS는 각 모듈이 직접 넣는다 (모듈을 빼면 스타일도 같이 빠짐)
  function injectCSS(css){ const s=document.createElement('style'); s.textContent=css; document.head.appendChild(s); }
  function onBoot(fn){ boots.push(fn); }
  function start(){ boots.forEach(fn=>{ try{ fn(); }catch(e){ console.error('[boot]', e); } }); emit('ready'); }
  // 연출 강조색 (기본 흰색). 연결 연출 등은 CSS에서 var(--fxc) 계열을 쓰고, 강화 '팡' 때 그 강화 색으로 바뀜
  //  --fxc 본색 · --fxcA 진한 글로우(75%) · --fxcS 옅은 글로우(40%) · --fxcD 어두운 바탕 · --fxcL 밝은 글자
  const FX_DEFAULT='#ffffff';
  function fxColor(hex){
    const custom=!!hex; hex=hex||FX_DEFAULT; const n=parseInt(hex.slice(1),16), rgb=[n>>16&255, n>>8&255, n&255];
    const mix=(t,w)=>'#'+rgb.map(v=>Math.round(v+(t-v)*w).toString(16).padStart(2,'0')).join('');
    const s=document.documentElement.style;
    s.setProperty('--fxc', hex); s.setProperty('--fxcA', `rgba(${rgb},.75)`); s.setProperty('--fxcS', `rgba(${rgb},.4)`);
    s.setProperty('--fxcD', mix(0,.72)); s.setProperty('--fxcL', mix(255,.55));
    emit('fx:color', {hex, custom}); // custom = 기본색이 아닌 색이 지정됨 (예: 강화 충전 중)
  }
  fxColor();
  // 결과 연출 순서와 간격 (ms) — 선택 → 체이닝 → 팡! → [강화 흡수 → 팡] × 강화 수
  //  select: 결과 칸 '선택' 번쩍임을 보여 준 뒤 체이닝 시작까지
  //  afterChainPop: 체이닝 '팡!' 뒤 첫 강화 흡수 시작까지
  //  absorb: 강화 빛이 결과 칸으로 빨려 들어가는 시간 (끝나는 순간 팡)
  //  afterEnhPop: 강화 '팡' 뒤 다음 강화 흡수 시작까지
  //  실제 값 = 기본값 ÷ 이펙트 속도(슬라이더 fxSpeed). 다른 모듈의 연출 시간도 App.fxT(ms)로 같은 배율을 따름
  const TIMING_BASE={ select:320, afterChainPop:260, absorb:260, afterEnhPop:170 };
  const fxSpeed=setting({key:'fxSpeed', label:'보드 연출 속도', unit:'배', hint:'선택·체인·강화 연출의 빠르기 (클수록 빠름)', group:'연출', min:0.5, max:3, step:0.1, def:1, numMax:6});
  const fxT=ms=>ms/Math.max(0.1, fxSpeed());
  const TIMING={}; for(const k in TIMING_BASE) Object.defineProperty(TIMING, k, {get:()=>fxT(TIMING_BASE[k]), enumerable:true});
  // 결과 연출 끝 신호: result 뒤 연출 모듈들이 App.fxHold(ms)로 '이만큼 걸린다'고 알리면,
  //  가장 늦게 끝나는 시각이 지난 뒤 fx:done {r,c,type}을 한 번 보냄 (아무도 안 알리면 바로)
  //  다음 굴림이 시작되면 남은 연출을 기다리지 않고 바로 fx:done
  const FX={active:null, until:0, timer:null};
  function fxHold(ms){ if(FX.active) FX.until=Math.max(FX.until, performance.now()+ms); }
  function fxFinish(){ if(!FX.active) return; const d=FX.active; FX.active=null; clearInterval(FX.timer); emit('fx:done', d); }
  on('result', d=>{
    fxFinish(); FX.active=d; FX.until=performance.now(); const t0=performance.now();
    clearInterval(FX.timer); FX.timer=setInterval(()=>{ if(performance.now()-t0>60 && performance.now()>=FX.until) fxFinish(); }, 30);
  });
  on('roll:start', fxFinish);
  // 흔들림 (여러 모듈이 같은 요소를 흔들어도 서로 덮어쓰지 않게 Web Animations로 처리. 더 센 흔들림이 우선)
  const shakes=new WeakMap();
  // force: 진행 중인 흔들림이 더 세도 새로 흔듦 (단계별로 이어지는 연출용)
  function shake(el, amount, dur, force){
    if(!el || !el.animate) return;
    const prev=shakes.get(el);
    if(!force && prev && prev.playState==='running' && prev._amt>amount*1.2) return; // 이미 더 세게 흔들리는 중
    if(prev) prev.cancel();
    const a=amount, f=(x,y,r)=>({transform:`translate(${x*a}px,${y*a}px) rotate(${r||0}deg)`});
    const an=el.animate([f(0,0),f(-1,.5,-.6),f(1,-.6,.5),f(-.6,.4),f(.4,-.2),f(-.2,0),f(0,0)], {duration:(dur||0.4)*1000, easing:'ease-out'});
    an._amt=amount; shakes.set(el, an);
  }
  // 그림 태그 + 좌우반전: facing = 그림이 원래 바라보는 방향, want = 화면에서 바라볼 방향 ('left'|'right')
  //  둘이 다르면 텍스처를 좌우로 뒤집음 (CSS scaleX(-1)). 예: 오른쪽을 보는 몬스터 그림을 왼쪽으로
  injectCSS('.flipX{transform:scaleX(-1)}');
  function img(src, o={}){
    const flip = o.flip ?? (o.facing && o.want && o.facing!==o.want);
    return `<img src="${src}" alt="" draggable="false" class="${o.cls||''}${flip?' flipX':''}">`;
  }
  // 결과 안내 칸 (#res) — 여러 모듈이 같이 쓰는 문구 영역
  function say(html){ const el=$('res'); if(el) el.innerHTML=html; }
  function sayMore(html){ const el=$('res'); if(el) el.insertAdjacentHTML('beforeend', html); }

  // 화면 배율 (uiscale.js가 있으면 그 값으로 바뀜). 마우스 좌표·getBoundingClientRect(실제 화면 px)를
  // style 좌표(배율 적용 전 px)로 쓸 때는 App.local(v)로 나눠서 씀
  const uiZ=()=>1;
  // 행·열 주사위(0·1)를 굴릴 때만 true. 강화 주사위(2)는 보드의 이전 결과 화면을 지우지 않음
  const isBoardRoll=i=>i===0 || i===1;
  // 행동 허가: 비용이 드는 행동(소환·강화 등) 전에 App.request(action)으로 물어봄
  //  게임 진행 모듈(game.js)이 App.gate(fn)으로 규칙을 등록 — fn(action, dry)이 false면 거절 (true면 허가, 비용 차감은 fn이 처리)
  //  App.can(action): 비용을 내지 않고 가능 여부만 확인 (버튼 잠금 표시용, dry=true)
  //  규칙이 바뀌면(골드·단계 변화) 규칙 모듈이 gate:changed를 보냄 → 버튼을 가진 모듈이 다시 그림
  //  아무 규칙도 없으면 항상 허가 (게임 진행 모듈을 빼면 예전처럼 무료로 동작)
  //  action: 'summon'(행·열 주사위 한 쌍) · 'enhance'(강화 주사위) · 'battle'(전투 시작)
  // 효과 훅: 계산 중간에 다른 모듈(유물·칸 속성 등)이 값을 바꿀 수 있는 자리
  //  App.hooks.on(name, fn, order) — fn(value, ctx)가 새 값을 돌려주면 바꿈 (undefined면 그대로). order 작을수록 먼저. 반환값 = 등록 해제 함수
  //  App.hooks.run(name, value, ctx) — 등록된 순서대로 통과시킨 최종 값
  //  지금 쓰는 자리: 'chain:link'(두 칸이 체인으로 이어지나, bool) · 'unit:stats'(아군 능력치) · 'gold:gain'(얻는 골드) · 'summon:spawn'(소환될 유닛·복제 수)
  const hookFns={};
  const hooks={
    on(name, fn, order=0){ const list=(hookFns[name]=hookFns[name]||[]), h={fn, order}; list.push(h); list.sort((a,b)=>a.order-b.order); return ()=>{ const i=list.indexOf(h); if(i>=0) list.splice(i,1); }; },
    run(name, value, ctx){ for(const h of (hookFns[name]||[])){ try{ const v=h.fn(value, ctx||{}); if(v!==undefined) value=v; }catch(e){ console.error(`[hook ${name}]`, e); } } return value; },
    list:name=>(hookFns[name]||[]).length,
  };
  const gates=[];
  function gate(fn){ gates.push(fn); }
  function request(action){ return gates.every(fn=>fn(action, false)!==false); }
  function can(action){ return gates.every(fn=>fn(action, true)!==false); }

  return { $, clamp, on, emit, setting, setSetting, settings, injectCSS, onBoot, start, say, sayMore, fxColor, FX_DEFAULT, shake, TIMING, fxT, fxHold, img,
    uiZ, isBoardRoll, local(v){ return v/this.uiZ(); }, gate, request, can, hooks };
})();
