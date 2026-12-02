'use strict';
/* battle.js — 전투 화면의 진형 (배치·합성. 실제 전투는 combat.js, 전투 장면은 combat-view.js)
 *  · 결과의 보드 연출(선택·체이닝·강화)이 모두 끝나면(fx:done) 유닛이 보드 칸에서 날아와 내 진영(왼쪽)에 섬
 *  · 판은 하나의 그리드 (가로 COLS × 세로 ROWS, 왼쪽 ALLY열 = 아군 배치 칸 / 나머지 = 적군 칸. 색은 하나 — 유닛을 끄는 동안에만 배치 칸을 밝게)
 *  · 진형은 드래그로 재배치: 빈칸으로 옮기거나, 다른 유닛 위에 놓으면 자리 교체 (아군 칸에만)
 *  · 같은 유닛(직군·직업·단계·각성이 같음) 3개가 모이면 자동 합성 → 다음 차수로 전직 (최대 3차). 합성되면 unit:merged를 보냄
 *  · 3차 다음은 각성: 같은 3차 직업 3기 → 각성 Ⅰ, 각성 Ⅰ 3기 → 각성 Ⅱ (MAX_AWK) — 직업은 그대로, 능력치는 awaken.js가 올림. unit:awakened {u}
 *    (promote.js가 있으면 승급 창에서 다음 직업을 고름 → App.battle.setJob)
 *  · 소환 가치(체인 가치 — chain-worth.js가 'summon:spawn' 훅으로 정함)를 합성 규칙대로 나눠 소환: 9마다 3차 · 3마다 2차 · 나머지 1차
 *  · 강화 '승급'은 가장 높은 유닛 단계 +1 (전직 창), '복제'는 같은 유닛 하나 더, 나머지 강화는 표시
 *  · 진형이 가득 차면(빈 아군 칸 없음) 새 유닛은 배치하지 않고 안내만 함
 *  · 끌어서 다른 모듈의 놓기 칸(data-drop 속성, 예: 판매 칸) 위에 놓으면 unit:drop {u, zone}을 보냄 (그 모듈이 처리)
 *  받음: result · chain · enh:apply · fx:done
 *  보냄: unit:added {u} · unit:merged {u} · unit:rejected {u} (진형 가득) · unit:removed {u} · unit:cleared · unit:dragstart/dragend {u} · unit:drop {u, zone}
 *  제공: App.battle = { units(), setJob(uid, job), remove(uid), clear(), MAX_TIER, dims(), grid(), spawn(u, slot) 원하는 칸에 놓기, slotOf(el), isEmpty(i) }
 *  필요: App.board(board.js), #battle (없으면 아무것도 안 함) — 직업 이름·아이콘은 App.units(units.js)
 *        캐릭터 그림: App.sprites(sprites.js)가 있으면 픽셀 스프라이트(대기 동작, 직업별 그림 — 단계가 오를수록 장식이 강해짐),
 *        없으면 App.portrait(portraits.js) 초상화, 그것도 없으면 아이콘 */
(()=>{
  const $=App.$, MAX_TIER=3, MAX_AWK=2, FLY_MS=560;
  // 그리드: 하나의 판 = 가로 COLS × 세로 ROWS. 왼쪽 ALLY열 = 아군 배치 칸, 나머지 = 적군 칸 (색은 하나, 끄는 동안에만 배치 칸 표시)
  //  페이지가 <div id="battle" data-cols="8" data-rows="5" data-ally="5">처럼 정할 수 있음 (기본 10×6, 아군 6열)
  let COLS=10, ROWS=6, ALLY=6, MAX=ALLY*ROWS;
  let units=[], uid=1, busy=false; // busy: 합성 연출 중 (그동안 드래그 잠금)

  App.injectCSS(`
#battle{position:relative;overflow:hidden;border-radius:14px;border:1px solid #2b3a35;background:
  radial-gradient(900px 300px at 50% 120%,rgba(60,120,80,.25),transparent 70%),
  repeating-linear-gradient(90deg,rgba(255,255,255,.03) 0 1px,transparent 1px 64px),
  linear-gradient(180deg,#14221a,#1a2b20 60%,#16241b)}
/* 무대(.stage): 기본은 전투 화면 전체. 페이지가 배경 그림 비율로 고정하고 .field를 그림 속 바닥 위치에 맞출 수 있음 (game.html) */
#battle .stage{position:absolute;inset:0}
/* 하나의 그리드: 칸은 정사각형, 영역(.field)의 가로·세로 중 빠듯한 쪽에 맞춰 칸 크기가 정해지고 가운데 정렬 */
#battle .field{position:absolute;top:56px;bottom:14px;left:16px;right:16px;display:flex;align-items:center;justify-content:center;container-type:size}
#battle .zlabel{position:absolute;top:12px;font-size:11px;letter-spacing:1px;color:var(--muted)}
#bFight{position:absolute;left:50%;top:-46px;transform:translateX(-50%);z-index:3;white-space:nowrap;padding:10px 22px;font-size:20px;font-weight:800;background:linear-gradient(#c2453d,#9c2f29);border-color:#e0675f;color:#fff;border-radius:10px}
#allyGrid{--cell:min(100cqh / var(--rows), 100cqw / var(--cols));width:calc(var(--cell) * var(--cols));height:calc(var(--cell) * var(--rows));display:grid;grid-template-columns:repeat(var(--cols),1fr);grid-template-rows:repeat(var(--rows),1fr);gap:4px;touch-action:none}
#allyGrid .slot,#allyGrid .ecell{border-radius:8px;transition:background .12s,box-shadow .12s}
/* 그리드는 한 가지 색. 유닛을 끄는 동안에만 놓을 수 있는 칸(왼쪽 아군 배치 열)을 밝게 표시 */
#allyGrid .slot,#allyGrid .ecell{background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.14)}
#allyGrid.dragging .slot{background:rgba(140,190,255,.16);border-color:rgba(170,205,255,.5)}
#allyGrid.dragging .ecell{opacity:.45}
#allyGrid .slot.over{background:rgba(234,242,255,.28);box-shadow:inset 0 0 0 2px #eaf2ff}
/* 대기석: 전투 화면 아래 한 줄 (전투에 안 나감 · 합성에는 낌) */
#bench{position:absolute;left:17%;right:13%;bottom:2%;height:11%;display:flex;align-items:center;gap:12px;padding:6px 10px;border-radius:12px;background:rgba(10,14,20,.72);border:1px solid #3a4658;container-type:size}
#bench .bInfo{display:flex;flex-direction:column;align-items:flex-start;gap:2px;white-space:nowrap;font-size:18px;color:#aeb8c6}
#bench .bInfo b{font-size:20px;color:#e8ecf2}
#bench .bInfo b.full{color:#ffb23e}
#bench .bSlots{flex:1;height:100%;display:flex;gap:5px;justify-content:center;align-items:center;container-type:size}
#bench .slot{height:min(100cqh, calc((100cqw - 60px) / 12));aspect-ratio:1;flex-shrink:0;border-radius:8px;background:rgba(255,255,255,.05);border:1px dashed rgba(255,255,255,.18);transition:background .12s,box-shadow .12s}
#bench.dragging .slot{background:rgba(255,200,120,.12);border-color:rgba(255,210,150,.5)}
#bench .slot.over{background:rgba(255,230,190,.28);box-shadow:inset 0 0 0 2px #ffe0b0}
#bench .bu small{display:none}
.bu{position:relative;width:100%;height:100%;border-radius:9px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:clamp(14px,calc(2.2vh / var(--uiz,1)),26px);line-height:1;background:linear-gradient(#2a3442,#1f2733);color:#d5dde8;border:1px solid #3f4b5c;box-shadow:0 4px 0 rgba(0,0,0,.35);animation:buLand .45s cubic-bezier(.2,1.6,.4,1);cursor:grab}
.bu small{font-size:clamp(8px,calc(1.1vh / var(--uiz,1)),11px);margin-top:3px;color:#9aa6b6;white-space:nowrap}
.bu.t2{background:linear-gradient(#34405a,#252e44);border-color:#8fb4ff}
.bu.t3{background:linear-gradient(#4a3e1c,#2f2812);border-color:#ffd84a;box-shadow:0 0 14px rgba(255,216,74,.35),0 4px 0 rgba(0,0,0,.35)}
.bu.new{border-color:#fff;box-shadow:0 0 16px rgba(255,255,255,.55),0 4px 0 rgba(0,0,0,.35)}
.bu .x{position:absolute;top:2px;right:4px;font-size:10px;color:#ffd84a;font-weight:800}
.bu .st{position:absolute;top:2px;left:4px;font-size:10px;color:#ffd84a;letter-spacing:-1px}
.bu .e{position:absolute;bottom:2px;right:4px;font-size:10px}
.bu .e i{font-style:normal}
/* 초상화 타일: 그림이 칸을 꽉 채우고, 이름은 아래 어두운 띠 위에 */
.bu.hasPt{overflow:hidden;padding:0;border-width:2px}
.bu .pt{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none;user-select:none}
.bu.hasPt small{position:absolute;left:0;right:0;bottom:0;margin:0;padding:10px 2px 3px;text-align:center;color:#fff;font-weight:600;background:linear-gradient(transparent,rgba(0,0,0,.85));text-shadow:0 1px 2px #000}
.bu.hasPt .st,.bu.hasPt .x,.bu.hasPt .e{z-index:2;text-shadow:0 0 3px #000,0 1px 2px #000}
.bu.hasPt .st{background:rgba(0,0,0,.55);border-radius:5px;padding:0 3px}
.bu.hasPt .e{bottom:auto;top:18px;right:3px;background:rgba(0,0,0,.55);border-radius:5px;padding:0 3px}
.flyUnit img{width:100%;height:100%;object-fit:cover;border-radius:inherit}
/* 픽셀 스프라이트 타일: 상자 없이 칸 안에 서 있는 캐릭터 (그림 = 칸의 0.94배, 발밑 그림자). 단계는 그림 테두리 빛으로 */
.bu.hasSpr{background:none;border:none;box-shadow:none;overflow:visible;padding:0}
.bu.hasSpr::before{content:'';position:absolute;left:24%;right:24%;bottom:8%;height:10%;border-radius:50%;background:rgba(0,0,0,.35)}
.bu.hasSpr .sprBox{position:absolute;left:3%;top:-6%;width:94%;height:94%;pointer-events:none}
.bu.hasSpr small{position:absolute;left:0;right:0;bottom:-2px;margin:0;text-align:center;color:#e8ecf2;font-weight:700;text-shadow:0 0 3px #000,0 1px 2px #000;opacity:.85}
.bu.hasSpr .st,.bu.hasSpr .x,.bu.hasSpr .e{z-index:2;text-shadow:0 0 3px #000,0 1px 2px #000}
.bu.hasSpr.t2 .spr{filter:drop-shadow(0 0 2px #8fb4ff)}
.bu.hasSpr.t3 .spr{filter:drop-shadow(0 0 3px #ffd84a)}
.bu.hasSpr.awk1 .spr{filter:drop-shadow(0 0 4px #ff5a1a)}
.bu.hasSpr.awk2 .spr{filter:drop-shadow(0 0 5px #d07cff)}
.bu.hasSpr.new .sprBox{animation:buLand .45s cubic-bezier(.2,1.6,.4,1)}
#bench .bu.hasSpr small{display:none}
.bu.dragging{opacity:.25}
.buGhost{position:fixed;z-index:70;pointer-events:none;transform:translate(-50%,-50%) scale(1.1);box-shadow:0 10px 24px rgba(0,0,0,.6);animation:none;cursor:grabbing}
.bu.mergeHit{animation:mergeHit .7s cubic-bezier(.2,1.7,.4,1)}
@keyframes mergeHit{0%{transform:scale(1)}20%{transform:scale(1.5);box-shadow:0 0 0 4px #fff,0 0 40px 14px rgba(255,216,74,.9)}100%{transform:scale(1)}}
@keyframes buLand{0%{transform:scale(.3);opacity:0}60%{transform:scale(1.15);opacity:1}100%{transform:scale(1)}}
.flyUnit{position:fixed;z-index:60;width:44px;height:44px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:22px;background:#fff;color:#111;box-shadow:0 0 24px rgba(255,255,255,.8);pointer-events:none;transition:transform .55s cubic-bezier(.4,0,.2,1),opacity .55s}
.mergeFly{position:fixed;z-index:61;pointer-events:none;transition:transform .38s cubic-bezier(.6,0,.9,.4),opacity .38s}
.mergeStar{position:absolute;z-index:8;pointer-events:none;font-weight:900;font-size:33px;color:#ffd84a;text-shadow:0 0 10px #ffd84a,0 2px 0 #000;transform:translate(-50%,-50%);animation:mergeStar 1s ease-out forwards}
@keyframes mergeStar{0%{opacity:0;transform:translate(-50%,-50%) scale(.4)}25%{opacity:1;transform:translate(-50%,-90%) scale(1.3)}100%{opacity:0;transform:translate(-50%,-160%) scale(1)}}
#battleHud{position:absolute;left:16px;right:16px;top:10px;display:flex;justify-content:space-between;pointer-events:none}`);

  const grid=()=>$('allyGrid');
  // 아군 칸 목록 (그리드 안 .slot을 줄 순서대로 = 번호 r*ALLY + c). 적군 칸(.ecell)은 배치 불가
  // 칸 번호: 0 ~ MAX-1 = 필드(아군 배치 칸), MAX ~ MAX+BENCH-1 = 대기석 (docs/design/09-bench-cap.md)
  const slots=()=>[...grid().querySelectorAll('.slot'), ...document.querySelectorAll('#bench .slot')];
  const BENCH=12; // 8칸이면 자동 판매가 소환 유닛의 9% (기준 5%) · 각성 −21% → 12칸에서 4.6% · 각성 그대로 (봇 측정, 09장 9.6)
  const onField=u=>u.slot<MAX;
  const fieldUnits=()=>units.filter(onField);
  // 필드 인원 상한: 게임 진행(game.js fieldCap — 라운드별) → 'field:cap' 훅(유물 등). 게임 진행 모듈이 없으면 칸 수만큼
  const fieldCap=()=>Math.min(MAX, Math.max(1, Math.round(App.hooks.run('field:cap', App.game && App.game.fieldCap ? App.game.fieldCap() : MAX, {}))));
  const slotEl=i=>slots()[i];
  const keyOf=u=>`${u.type}|${u.job||''}|${u.tier}|${u.awk||0}`;
  const canMerge=u=>u.tier<MAX_TIER || (u.tier===MAX_TIER && !!u.job && (u.awk||0)<MAX_AWK); // 3차는 직업이 정해진 뒤에만 각성 재료
  // 이름·아이콘: 직업 데이터 (직업이 없으면 기본 직군 — App.units)
  function look(u){ const j=App.units.job(u.job || u.type), t=App.board.TYPES[u.type]; return j ? {ico:j.ico, name:j.name} : {ico:t.ico, name:t.name}; }
  const sprKey=u=>App.sprites ? App.sprites.key({type:u.type, job:u.job}) : null;
  function unitHTML(u){
    const E=App.enh, L=look(u), enh=(u.enh||[]).filter(k=>k!=='clone' && k!=='promote');
    const src=!sprKey(u) && App.portrait ? App.portrait(u.type, u.job) : null; // 스프라이트가 없으면 초상화, 그것도 없으면 아이콘
    const face = sprKey(u) ? '<div class="sprBox"></div>' : src ? `<img class="pt" src="${src}" alt="" draggable="false">` : L.ico;
    return `${face}<small>${L.name}</small>`+(u.awk?`<span class="st awk">각성${u.awk>1?'Ⅱ':''}</span>`:u.tier>1?`<span class="st">${u.tier}차</span>`:'')+(u.n>1?`<span class="x">🔗${u.n}</span>`:'')
      +(E && enh.length?`<span class="e">${enh.map(k=>`<i style="color:${E.byKey(k).color}">${E.byKey(k).ico}</i>`).join('')}</span>`:'');
  }
  function draw(u, isNew){
    const s=slotEl(u.slot); if(!s) return;
    const k=sprKey(u);
    s.innerHTML=`<div class="bu t${u.tier}${u.awk?' awk'+u.awk:''}${isNew?' new':''}${k?' hasSpr':App.portrait?' hasPt':''}" data-uid="${u.uid}"${App.tooltip?'':` title="${look(u).name} ${u.tier}차"`}>${unitHTML(u)}</div>`;
    if(k) s.querySelector('.sprBox').appendChild(App.sprites.make(k));
  }
  function redrawAll(){ slots().forEach(s=>s.innerHTML=''); units.forEach(u=>draw(u,false)); }

  // 진형: 앞(적과 맞닿은 오른쪽 열)부터, 같은 열에서는 가운데 줄부터 채움 (부팅 때 칸 수에 맞춰 계산)
  let slotOrder=[];
  // 자동 배치 순서: 왼쪽 DEPLOY열 안에서 앞쪽(오른쪽 열)·가운데 줄부터 → 그다음 그 오른쪽 열들 (판 전체가 아군·적 공유라도 예전 위치에 먼저 섬)
  const DEPLOY=5;
  function deployOrder(d){ const rows=[...Array(d.rows).keys()].sort((a,b)=>Math.abs(a-(d.rows-1)/2)-Math.abs(b-(d.rows-1)/2) || a-b), front=Math.min(d.ally, DEPLOY)-1, cols=[];
    for(let c=front;c>=0;c--) cols.push(c); for(let c=front+1;c<d.ally;c++) cols.push(c);
    const o=[]; for(const c of cols) for(const r of rows) o.push(r*d.ally+c); return o; }
  function buildOrder(){ slotOrder=deployOrder({rows:ROWS, ally:ALLY}); }
  // 빈 자리: 필드 인원이 상한보다 적으면 필드(앞열·가운데부터), 아니면 대기석 앞칸부터. 둘 다 없으면 undefined
  function freeSlot(){ const used=new Set(units.map(u=>u.slot));
    if(fieldUnits().length<fieldCap()){ const f=slotOrder.find(i=>!used.has(i)); if(f!=null) return f; }
    for(let i=MAX;i<MAX+BENCH;i++) if(!used.has(i)) return i; }
  function add(u, from){
    u=App.units.make(u); // 아군 유닛 객체 (units.js Unit)
    // 진형이 가득 차면 소환하지 않음 (예전에는 진형을 통째로 비웠음 — 유닛이 모두 사라지는 버그)
    // 필드도 대기석도 가득: 자동 판매 (소환 결과를 미리 알 수 없어 굴림을 막을 수 없으므로 — 판매 가격만큼 골드)
    if(freeSlot()==null){ const price=App.sell ? App.sell.priceOf(u) : 1; App.emit('gold:add', {n:price, reason:'autosell'});
      App.sayMore(` <b style="color:#ffb23e">⚠ 대기석이 가득 — ${look(u).name}${u.awk?' 각성':u.tier>1?' '+u.tier+'차':''} 자동 판매 +${price}G</b>`); App.emit('unit:rejected', {u, sold:price}); return; }
    const want=u.slot; // 원하는 칸이 있으면(디버그 소환 등) 그 칸이 비었을 때 거기로
    u.uid=uid++; u.tier=Math.min(MAX_TIER, u.tier||1);
    { const J=u.job && App.units.job(u.job); if(J && J.tier) u.tier=J.tier; } // 단계 = 전직 차수: 직업이 있으면 그 직업의 차수로 고정 (3차 직업이 1차로 들어오는 일이 없게)
    u.slot = (want!=null && want>=0 && want<MAX && !units.some(x=>x.slot===want)) ? want : freeSlot(); u.landed=false; units.push(u);
    document.querySelectorAll('#allyGrid .bu.new').forEach(e=>e.classList.remove('new'));
    // 착지 전(날아오는 중)인 유닛은 합성에 끼지 않음: 먼저 합성되면 나중에 착지하면서 사라진 유닛의 타일을 다시 그리게 됨
    const s=slotEl(u.slot), land=()=>{ u.landed=true; if(!units.includes(u)) return; draw(u,true); App.emit('unit:added', {u}); checkMerge(); };
    if(from && s){ // 보드 칸 → 전투 화면 슬롯으로 날아감
      const L=App.local.bind(App), a=from.getBoundingClientRect(), b=s.getBoundingClientRect(), f=document.createElement('div'); // 화면 px → style px (화면 배율)
      f.className='flyUnit'; const src=App.portrait && App.portrait(u.type,u.job); if(src) f.innerHTML=`<img src="${src}" alt="">`; else f.textContent=look(u).ico; f.style.left=(L(a.left+a.width/2)-22)+'px'; f.style.top=(L(a.top+a.height/2)-22)+'px';
      document.body.appendChild(f); void f.offsetWidth;
      f.style.transform=`translate(${L(b.left+b.width/2-a.left-a.width/2)}px,${L(b.top+b.height/2-a.top-a.height/2)}px) scale(.8)`; f.style.opacity='.6';
      setTimeout(()=>{ f.remove(); land(); }, FLY_MS);
    } else land();
  }

  // ---- 합성: 같은 유닛 3개 → 다음 차수로 전직 ----
  function checkMerge(){
    if(busy) return;
    // (승급 모듈이 있으면 직업을 고르는 중인 유닛 — 2성 이상인데 직업 없음 — 은 합성 대상에서 잠시 제외)
    const waiting=u=>App.jobs && u.tier>=2 && !u.job;
    const groups={}; for(const u of units){ if(!canMerge(u) || waiting(u) || u.landed===false) continue; (groups[keyOf(u)]=groups[keyOf(u)]||[]).push(u); }
    const g=Object.values(groups).find(x=>x.length>=3); if(!g) return;
    // 남는 유닛 = 가장 앞(slotOrder 기준 먼저) 자리, 나머지 둘은 그 자리로 날아와 합쳐짐
    const rank=u=>onField(u) ? slotOrder.indexOf(u.slot) : 1000+u.slot; // 남는 유닛 = 필드 쪽 우선(앞열부터), 그다음 대기석 앞칸
    const trio=g.slice(0,3).sort((a,b)=>rank(a)-rank(b)), keep=trio[0], rest=trio.slice(1);
    busy=true;
    const kb=slotEl(keep.slot).getBoundingClientRect();
    rest.forEach(r=>{
      const el=slotEl(r.slot).firstChild; if(!el) return; const rb=el.getBoundingClientRect(), f=el.cloneNode(true);
      const L=App.local.bind(App);
      f.className+=' mergeFly'; Object.assign(f.style,{left:L(rb.left)+'px', top:L(rb.top)+'px', width:L(rb.width)+'px', height:L(rb.height)+'px'});
      document.body.appendChild(f); slotEl(r.slot).innerHTML=''; void f.offsetWidth;
      f.style.transform=`translate(${L(kb.left-rb.left)}px,${L(kb.top-rb.top)}px) scale(.6)`; f.style.opacity='.3';
      setTimeout(()=>f.remove(), 400);
    });
    setTimeout(()=>{
      units=units.filter(u=>!rest.includes(u));
      const awaken=keep.tier>=MAX_TIER; // 3차끼리면 각성, 아니면 다음 차수
      if(awaken) keep.awk=Math.min(MAX_AWK, (keep.awk||0)+1); else keep.tier=Math.min(MAX_TIER, keep.tier+1); keep.n=Math.max(keep.n||1, ...rest.map(r=>r.n||1));
      keep.enh=[...new Set([...(keep.enh||[]), ...rest.flatMap(r=>r.enh||[])])].filter(k=>k!=='clone' && k!=='promote');
      draw(keep,true); const el=slotEl(keep.slot).firstChild; el.classList.add('mergeHit');
      const wrap=$('battle'), wb=wrap.getBoundingClientRect(), st=document.createElement('div');
      st.className='mergeStar'+(awaken?' awk':''); st.textContent=awaken ? (keep.awk>1?'🔥 각성 Ⅱ!':'🔥 각성!') : keep.tier+'차 전직!'; st.style.left=App.local(kb.left-wb.left+kb.width/2)+'px'; st.style.top=App.local(kb.top-wb.top)+'px';
      wrap.appendChild(st); setTimeout(()=>st.remove(),1000);
      App.shake(wrap, awaken?12:6, awaken?0.5:0.3);
      busy=false;
      App.emit('unit:merged', {u:keep}); if(awaken) App.emit('unit:awakened', {u:keep});
      checkMerge(); // 다른 3개 묶음이 또 있으면 이어서 합성 (직업을 고르는 중인 유닛은 고른 뒤 setJob에서 다시 확인)
    }, 400);
  }
  function setJob(id, job){ const u=units.find(x=>x.uid===id); if(!u) return; u.job=job; draw(u,true); const el=slotEl(u.slot).firstChild; if(el) el.classList.add('mergeHit'); checkMerge(); }
  // 유닛 빼기 (판매 등): 진형과 화면에서 지우고 unit:removed를 보냄
  function remove(id){ const u=units.find(x=>x.uid===id); if(!u) return null; units=units.filter(x=>x!==u); const s=slotEl(u.slot); if(s) s.innerHTML=''; App.emit('unit:removed', {u}); return u; }
  // 전부 비우기 (새 게임)
  function clear(){ units=[]; redrawAll(); App.emit('unit:cleared'); }
  App.battle={ units:()=>units, deployOrder, fieldUnits, fieldCap, BENCH, onField, setJob, MAX_TIER, MAX_AWK, checkMerge, remove, clear, split, dims:()=>({cols:COLS, rows:ROWS, ally:ALLY}), grid:()=>grid(),
    spawn:(u, slot)=>add({...u, slot}), // 바로 그 칸에 유닛 놓기 (디버그 소환 — 칸이 차 있으면 빈칸 아무 데나)
    slotOf:el=>slots().indexOf(el), isEmpty:i=>!units.some(x=>x.slot===i) };

  // ---- 드래그로 재배치 ----
  let drag=null;
  function onDown(e){
    const s=e.target.closest('#allyGrid .slot, #bench .slot'); if(!s || !s.firstChild || busy || grid().classList.contains('fighting')) return; // 전투 중에는 진형·대기석 잠금
    const i=slots().indexOf(s), u=units.find(x=>x.slot===i); if(!u) return;
    e.preventDefault(); drag={u, el:s.firstChild, sx:e.clientX, sy:e.clientY, active:false, over:null};
    addEventListener('pointermove', onMove); addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp);
  }
  function slotAt(x,y){ const el=document.elementFromPoint(x,y); const s=el && el.closest && el.closest('#allyGrid .slot, #bench .slot'); return s ? slots().indexOf(s) : -1; }
  function dropZoneAt(x,y){ const el=document.elementFromPoint(x,y); return (el && el.closest && el.closest('[data-drop]')) || null; }
  function onMove(e){
    const d=drag; if(!d) return;
    if(!d.active){ if(Math.hypot(e.clientX-d.sx, e.clientY-d.sy)<5) return; d.active=true;
      const r=d.el.getBoundingClientRect(); d.ghost=d.el.cloneNode(true); d.ghost.classList.add('buGhost'); Object.assign(d.ghost.style,{width:App.local(r.width)+'px', height:App.local(r.height)+'px'}); document.body.appendChild(d.ghost); d.el.classList.add('dragging'); grid().classList.add('dragging'); if($('bench')) $('bench').classList.add('dragging'); document.body.classList.add('unitDragging'); App.emit('unit:dragstart', {u:d.u}); }
    d.ghost.style.left=App.local(e.clientX)+'px'; d.ghost.style.top=App.local(e.clientY)+'px';
    const z=dropZoneAt(e.clientX,e.clientY); if(z!==d.zone){ if(d.zone) d.zone.classList.remove('over'); d.zone=z; if(z) z.classList.add('over'); }
    const j=slotAt(e.clientX,e.clientY); if(j!==d.over){ if(d.over>=0 && slotEl(d.over)) slotEl(d.over).classList.remove('over'); d.over=j; if(j>=0) slotEl(j).classList.add('over'); }
  }
  function onUp(e){
    removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onUp);
    const d=drag; drag=null; if(!d) return;
    if(d.ghost) d.ghost.remove(); if(d.over>=0 && slotEl(d.over)) slotEl(d.over).classList.remove('over');
    // 놓기 칸(data-drop, 예: 판매 칸)은 끄는 동안에만 보이므로, 숨기기 전에 먼저 확인
    const z=d.active ? dropZoneAt(e.clientX,e.clientY) : null;
    d.el.classList.remove('dragging'); grid().classList.remove('dragging'); if($('bench')) $('bench').classList.remove('dragging'); document.body.classList.remove('unitDragging'); if(d.zone) d.zone.classList.remove('over'); if(!d.active) return;
    App.emit('unit:dragend', {u:d.u});
    if(z){ App.emit('unit:drop', {u:d.u, zone:z.dataset.drop}); return; } // 다른 모듈이 처리 (판매 등)
    const j=slotAt(e.clientX,e.clientY); if(j<0 || j===d.u.slot) return;
    const other=units.find(x=>x.slot===j), from=d.u.slot;
    // 필드 인원 상한: 대기석 → 필드 빈칸은 상한 미만일 때만 (필드 유닛 위에 놓아 교체는 언제나 됨)
    if(j<MAX && from>=MAX && !other && fieldUnits().length>=fieldCap()){ App.say(`⚠ 출전 인원이 가득 (${fieldCap()}기) — 필드 유닛 위에 놓으면 서로 바뀌어요`); return; }
    d.u.slot=j; if(other) other.slot=from; // 빈칸이면 이동, 유닛이 있으면 자리 교체
    slotEl(from).innerHTML=''; draw(d.u,false); if(other) draw(other,false);
    if((from<MAX)!==(j<MAX)) App.emit('unit:moved', {u:d.u, other}); // 필드 ↔ 대기석 (결속 · 출전 수 다시 그리기)
  }

  // ---- 결과 → (보드 연출이 모두 끝나면) 출전 ----
  let pending=null, arriving=0; // arriving: 아직 진형에 오지 않은 소환 유닛 수 — 다 올 때까지 전투 시작을 막음
  App.gate(action=> action==='battle' && arriving>0 ? false : undefined);
  App.on('units:changed', ()=>redrawAll()); // 밸런스 편집기에서 이름·아이콘이 바뀌면 진형 다시 그리기
  App.on('result', ({r,c,type})=>{ pending={type, n:1, enh:[], r, c}; });
  App.on('chain', ({n})=>{ if(pending) pending.n=n; });
  App.on('enh:apply', ({keys})=>{ if(pending) pending.enh.push(...keys); });
  App.on('fx:done', ()=>{
    const p=pending; pending=null; if(!p) return;
    const from=App.board.el(p.r-1,p.c-1), promote=p.enh.filter(k=>k==='promote').length;
    // 'summon:spawn' 훅: 체인 가치(worth)·칸 속성·유물이 소환될 유닛·가치·복제 수를 바꿀 수 있음 (가치 모듈이 없으면 가치 1 = 유닛 하나)
    const sp=App.hooks.run('summon:spawn', {unit:{type:p.type, n:p.n, enh:p.enh.filter(k=>k!=='clone' && k!=='promote'), tier:1}, copies:p.enh.filter(k=>k==='clone').length, worth:1},
      {r:p.r, c:p.c, cell:App.board.cell(p.r-1,p.c-1), enh:p.enh, n:p.n});
    // 가치 → 같은 유닛 합성 규칙 그대로: 81마다 각성 Ⅱ, 27마다 각성 Ⅰ, 9마다 3차, 3마다 2차, 나머지 1차 (높은 단계부터). 강화 '승급'은 가장 높은 유닛 +1단계
    const lv=split(sp.worth); if(promote) lv[0]=Math.min(MAX_TIER+MAX_AWK, lv[0]+promote);
    const base=sp.unit, made=lv.map(l=>({...base, tier:Math.min(MAX_TIER, l), awk:Math.max(0, l-MAX_TIER), enh:[...base.enh]}));
    for(let i=0;i<sp.copies;i++) made.push({...made[0], enh:[...made[0].enh]}); // 복제: 가장 높은 유닛과 완전히 같은 유닛 하나 더 → 합성 재료
    made.forEach((u,i)=>{ if(!i) return add(u, from); arriving++; setTimeout(()=>{ arriving--; add(u, from); App.emit('gate:changed'); }, 160*i); });
    App.emit('summon:made', {levels:lv, type:base.type, worth:sp.worth});
  });
  // 가치 → 단계 목록 (1·2·3 = 차수, 4 = 3차 각성 Ⅰ, 5 = 각성 Ⅱ) — 높은 단계부터
  function split(w){ w=Math.max(1, Math.round(w||1)); const t=[]; for(let lv=5; lv>=1; lv--){ const c=Math.pow(3, lv-1); while(w>=c){ t.push(lv); w-=c; } } return t; }
  App.onBoot(()=>{
    const b=$('battle'); if(!b) return;
    const ds=b.dataset, num=(v,d)=>{ const n=parseInt(v); return n>0 ? n : d; };
    COLS=num(ds.cols,COLS); ROWS=num(ds.rows,ROWS); ALLY=Math.min(COLS, num(ds.ally,ALLY)); MAX=ALLY*ROWS; buildOrder(); // (ally = cols면 판 전체가 아군·적 공유)
    let cells=''; for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++) cells += c<ALLY ? '<div class="slot"></div>' : '<div class="ecell"></div>';
    b.innerHTML=`<div id="battleHud"><span class="zlabel" style="position:static">⚔ 전투 화면 <span style="opacity:.6">(유닛을 끌어서 진형 배치 · 같은 유닛 3개 = 전직 · F = 전투 시작)</span></span><span class="zlabel" style="position:static" id="battleCount"></span></div>
      <div class="stage"><div class="field">
        <button id="bFight" disabled>⚔ 전투 시작</button>
        <div id="allyGrid" style="--cols:${COLS};--rows:${ROWS}">${cells}</div>
      </div>
      <div id="bench"><div class="bInfo"><b>대기석</b><span id="fieldCount"></span></div><div class="bSlots">${'<div class="slot"></div>'.repeat(BENCH)}</div></div></div>`;
    grid().addEventListener('pointerdown', onDown); $('bench').addEventListener('pointerdown', onDown);
    benchInfo();
  });
  // 출전 수 표시: "출전 5 / 6" (상한이면 강조) — 대기석 왼쪽
  function benchInfo(){ const el=$('fieldCount'); if(!el) return; const n=fieldUnits().length, cap=fieldCap(); el.innerHTML=`출전 <b class="${n>=cap?'full':''}">${n} / ${cap}</b>`; el.title=`전투에 나가는 유닛 수 / 이번 라운드 출전 상한. 대기석 유닛은 전투에 나가지 않지만 합성에는 들어가요`; }
  ['unit:added','unit:merged','unit:removed','unit:cleared','unit:moved','game:round','game:run','game:stage'].forEach(ev=>App.on(ev, ()=>setTimeout(benchInfo, 0)));
  // 출전 인원이 상한보다 많으면 전투 시작을 막음 (개발용 소환 등으로 넘친 경우)
  App.gate(action=>{ if(action!=='battle') return undefined; const n=fieldUnits().length; if(n>fieldCap()){ App.say(`⚠ 출전 인원이 상한(${fieldCap()}기)보다 많아요 — 대기석으로 옮기세요`); return false; } if(!n){ return false; } return undefined; });
})();
