'use strict';
/* pixel-ui.js — 픽셀 UI 테마 (exp/pixel-full) — 마지막에 실어 모든 모듈 스타일 위에 덮음
 *  · 글꼴: Galmuri (OFL 한글 픽셀 글꼴, jsDelivr CDN) — 오프라인이면 원래 글꼴로
 *    크기는 '기기 픽셀' 기준 정수(Galmuri11 = 12px 바탕)로 맞춤: var(--fx) = 기기 1px의 CSS 길이 (화면 배율 --uiz 보정)
 *  · 틀: art/px/ui/*.png 9-slice (pixel-art/pipeline/ui.py가 만듦 · 조각 크기는 art/px/ui/slices.json)
 *    아트 1px = 기기 픽셀 k개(정수) → CSS 변수 --px (화면 배율이 바뀌면 다시 계산)
 *  · 색: 팔레트 램프(ui_ink · ui_panel · ui_gold · ui_teal · ui_red …)만. 둥근 모서리·부드러운 그라데이션·흐림 대신 픽셀 틀과 딱 떨어지는 그림자
 *  · 전투 무대(#battle .stage 배경·칸·유닛 그림)는 건드리지 않음
 *  · index.html에 박힌 이모지(상단 바·HUD·설정 서랍)는 부팅 때 글자 노드만 픽셀 아이콘으로 바꿈 (App.pxIcons)
 *  이 파일을 빼면 예전 모습 그대로 (모듈 동작은 같음) */
(()=>{
  const UI='art/px/ui/';
  const FONT_CSS='https://cdn.jsdelivr.net/npm/galmuri@2.40.3/dist/galmuri.css';
  // 팔레트 (pixel-art/pipeline/palette.json)
  const K=['#09090c','#12141c','#1f2233','#323952','#65789a','#b3bdc7'];   // ui_ink
  const P=['#0f0f13','#1e202a','#303448','#49536e','#8090a5','#c3cad0'];   // ui_panel
  const G=['#26160f','#5a3416','#9a631b','#daa72f','#e0d282','#eceacf'];   // ui_gold
  const T=['#111c20','#1d4349','#297c7c','#3db8a7','#85ceb9','#cde5da'];   // ui_teal
  const R=['#220f18','#4e182a','#861f34','#c62f39','#d7847c','#e7d1ca'];   // ui_red
  const W='#f7f8f8', WARM='#e0ded6'; // hair_white 5 · cloth_white 4 (밝은 글자)
  const BLUE='#7ca7d0', VIO='#ab85ce', GRN='#82c28e', HOLY='#f7d76e';     // cloth_blue 4 · cloth_violet 4 · cloth_green 4 · holy 3

  // 9-slice 조각 (slices.json과 같음)
  const SL={panel:[4,4,4,4], panel_light:[4,4,4,4], card:[5,5,5,5], card_gold:[5,5,5,5], card_teal:[5,5,5,5], card_red:[5,5,5,5],
    card_war:[5,5,5,5], card_mage:[5,5,5,5], card_arch:[5,5,5,5], card_cler:[5,5,5,5], cell:[2,2,2,2],
    pill:[4,4,4,4], tooltip:[4,4,4,4], slot:[3,3,3,3], field:[3,3,3,3], hud:[5,5,5,5], modal:[8,8,8,8], modal_teal:[8,8,8,8], modal_purple:[8,8,8,8],
    btn:[4,4,6,4], key:[3,3,4,3], tab:[4,4,0,4], tab_on:[5,5,0,5], bar_trough:[2,2,2,2]};
  // 게임 UI 그림 (pixel-art/pipeline/ui_game.py) — _h · _p · _d · _on 은 같은 조각
  Object.assign(SL, {frame_wood:[10,10,10,10], frame_wood_s:[7,7,7,7], tile:[6,6,6,6], plq:[8,8,12,8], ribbon:[3,10,5,10], plate_iron:[5,5,5,5]});
  // 틀 하나: border-image (가운데 채움) + 테두리 두께(아트 px) — 배경·둥근 모서리·부드러운 그림자는 끔
  function fr(name, bw, nofill){
    const base=name.replace(/_(h|p|d|on)$/,'');
    const s=name.startsWith('btn') ? SL.btn : name.startsWith('plq') ? SL.plq : name.startsWith('tile') ? SL.tile : (SL[name]||SL[base]||[4,4,4,4]);
    const b=bw==null ? '' : `border-width:${[].concat(bw).map(v=>`calc(var(--px) * ${v})`).join(' ')}!important;`;
    return `border-style:solid!important;border-color:transparent!important;border-radius:0!important;${nofill?'':'background:none!important;'}box-shadow:none!important;backdrop-filter:none!important;`+
      `border-image:url(${UI}${name}.png) ${s.join(' ')}${nofill?'':' fill'} / ${s.map(v=>`calc(var(--px) * ${v})`).join(' ')} stretch!important;${b}`;
  }
  const src=n=>`border-image-source:url(${UI}${n}.png)!important;`;
  // 버튼 4상태 (보통 · 마우스 · 눌림 · 잠김)
  function btn(sel0, name, txt){
    const sel=sel0, st=suf=>sel0.split(',').map(x=>x.trim()+suf).join(',');
    return `${sel}{${fr(name,[2,2,3,2])}color:${txt}!important;text-shadow:none!important;transition:none!important}
${st(':hover:not(:disabled)')}{${src(name+'_h')}}
${st(':active:not(:disabled)')}{${src(name+'_p')}}
${st(':disabled')}{${src(name+'_d')}color:${P[4]}!important;opacity:1!important;filter:none!important}`;
  }
  const fx=n=>`calc(var(--fx) * ${n})`;          // 기기 픽셀 n개 (글자 크기용)
  const px=n=>`calc(var(--px) * ${n})`;          // 아트 픽셀 n개
  const F11=`Galmuri11,"Segoe UI","Malgun Gothic",sans-serif`, F9=`Galmuri9,${F11}`, F14=`Galmuri14,${F11}`;
  const HARD=`${px(1)} 0 0 ${K[0]},-${px(1)} 0 0 ${K[0]},0 ${px(1)} 0 ${K[0]},0 -${px(1)} 0 ${K[0]},${px(1)} ${px(2)} 0 ${K[0]}`; // 글자 외곽선 + 아래 그림자 (흐림 없음)
  const DROP=`0 ${px(1)} 0 ${K[0]}`;
  const WD2='#6d4229'; // wood 2 (나무 틀 색)

  // ---- 글꼴 (CDN) ----
  if(!document.querySelector('link[data-galmuri]')){
    const l=document.createElement('link'); l.rel='stylesheet'; l.href=FONT_CSS; l.dataset.galmuri='1'; l.crossOrigin='anonymous';
    document.head.appendChild(l);
  }
  // ---- 배율: 아트 1px = 기기 픽셀 k개 ----
  function scale(){
    const z=App.uiZ ? App.uiZ() : 1, k=Math.max(1, Math.round(z*2.4)), s=document.documentElement.style;
    s.setProperty('--px', (k/z)+'px'); s.setProperty('--fx', (1/z)+'px'); s.setProperty('--pxk', k);
  }
  // 보드 칸 문양 배율: 칸(CSS px)의 55% 안에 드는 가장 큰 정수배 (아이콘 16px × 정수 — 흐려지지 않게)
  function boardIco(){
    const pxi=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--pxi'))||1, C=(App.board && App.board.geo && App.board.geo.CELL)||56;
    document.documentElement.style.setProperty('--boardIco', Math.max(1, Math.floor(C*0.55/(16*pxi))));
  }
  // 보드 좌표 맞추기: 픽셀 테마가 칸 사이 간격을 1 아트 px로 줄이므로, board.js의 geo(GAP · PITCH)와 행·열 머리표 위치를
  // 실제 간격에 다시 맞춤 — 체인 테두리 · 행·열 영역 박스 · 배지가 모두 geo로 위치를 잡음
  function syncGeo(){
    const B=App.board, b=document.getElementById('board'); if(!B || !B.geo || !b) return;
    const g=B.geo, gap=parseFloat(getComputedStyle(b).columnGap); if(!(gap>=0)) return;
    g.GAP=gap; g.PITCH=g.CELL+gap;
    for(let i=0;i<B.N;i++){
      const ch=document.getElementById('ch'+(i+1)), rh=document.getElementById('rh'+(i+1));
      if(ch) ch.style.left=(g.OX+i*g.PITCH)+'px'; if(rh) rh.style.top=(g.OY+i*g.PITCH)+'px';
    }
  }
  const relayout=()=>requestAnimationFrame(()=>{ boardIco(); syncGeo(); });
  scale(); App.on('ui:scale', relayout); App.onBoot(relayout);
  App.on('ui:scale', scale);

  App.injectCSS(`
/* ================= 바탕 ================= */
:root{--bg:${K[1]};--panel:${P[1]};--panel2:${P[2]};--line:${K[3]};--text:${P[5]};--muted:${P[4]};--accent:${T[3]};--gold:${G[3]}}
html{-webkit-font-smoothing:none;font-smooth:never}
body{font-family:${F11}!important;font-size:${fx(12)};line-height:1.5;color:${P[5]};background:${K[1]} url(${UI}bg.png) repeat!important;background-size:${px(8)} ${px(8)}!important;image-rendering:pixelated}
body *:not(canvas){font-family:inherit}
button,input,select,textarea,kbd{font-family:${F11}!important}
b,strong{font-weight:700}
::selection{background:${T[2]};color:${W}}
/* 스크롤바 */
::-webkit-scrollbar{width:${px(5)};height:${px(5)}}
::-webkit-scrollbar-track{background:${K[0]}}
::-webkit-scrollbar-thumb{background:${P[3]};border:${px(1)} solid ${K[0]};box-shadow:inset ${px(1)} ${px(1)} 0 ${P[4]}}
::-webkit-scrollbar-thumb:hover{background:${P[4]}}
::-webkit-scrollbar-corner{background:${K[0]}}

/* ================= 버튼 ================= */
${btn('button', 'btn', W)}
button{font-size:${fx(12)};line-height:1.35;font-weight:700}
button:focus-visible{outline:${px(1)} solid ${G[4]};outline-offset:${px(1)}}
${btn('#bRestart,.offer button,#bShopLeave.gold', 'btn_gold', G[0])}
${btn('#bEnh', 'btn_gold', G[0])}
${btn('#bShopLeave,#impOk', 'btn_teal', T[0])}
${btn('#bFight', 'btn_red', W)}
${btn('#bRoll', 'btn_ivory', K[1])}
${btn('#bRoll.dark', 'btn_dark', W)}
${btn('#bPickCancel,.setReset', 'btn', W)}
.costTag{border-radius:0!important;background:${K[0]}!important;color:${G[4]}!important;padding:0 ${px(2)}!important;font-weight:700;display:inline-flex!important;align-items:center;gap:${px(1)};vertical-align:middle;box-shadow:0 0 0 ${px(1)} ${G[2]}}
.costTag.no{color:${R[4]}!important;box-shadow:0 0 0 ${px(1)} ${R[2]}}
.costTag .pxi{margin-right:1px}

/* ================= 상단 바 ================= */
#top{background:${K[2]}!important;border-bottom:${px(1)} solid ${K[0]}!important;box-shadow:0 ${px(1)} 0 ${P[2]};font-size:${fx(12)}}
#top .brand{display:flex;align-items:center;gap:${px(3)};font-size:${fx(24)};font-weight:700;letter-spacing:${fx(2)};color:${G[4]};text-shadow:${DROP},${px(1)} ${px(1)} 0 ${G[1]}}
#top .brand .pxi{--pxs:2}
#bDrawer{display:inline-flex;align-items:center;gap:${px(2)}}

/* ================= 카드 (보드 · 주사위 독) ================= */
#boardCard,#diceCard{${fr('panel',[3,3,3,3])}}
.card h3{font-size:${fx(12)}!important;font-weight:700;color:${G[4]}!important;letter-spacing:0!important;text-shadow:${DROP}}
#boardCard h3{padding-bottom:${px(2)};border-bottom:${px(1)} solid ${K[0]};box-shadow:0 ${px(1)} 0 ${P[2]};margin-bottom:${px(2)}!important}
#boardCard h3 .pxi{--pxs:1}

/* ================= 소환 보드 ================= */
#board .cell{${fr('cell',[1,1,1,1],true)}background-color:${P[2]};color:${P[5]};font-weight:700;
  box-shadow:inset ${px(1)} ${px(1)} 0 ${P[3]},inset -${px(1)} -${px(1)} 0 ${K[2]}}
#board .cell small{font-size:${fx(12)}!important;color:${P[4]};font-weight:700}
#board .cell>.pxi{--pxs:3}
#boardWrap[data-cell] #board .cell small{margin-top:0!important}
#board .cell .mods{gap:${px(1)}!important;top:${px(2)}!important;right:${px(2)}!important}
#board .cell .mods i{text-shadow:none!important;display:flex}
#board .cell.hasMod{box-shadow:inset 0 0 0 ${px(1)} var(--mc,${G[3]}),inset ${px(2)} ${px(2)} 0 ${P[3]}}
#board .cell.rowLive{background-color:${P[3]};color:${W}}
#board .cell.cross{background-color:${W}!important}
#board .cell.spent{background:${K[1]}!important;color:${K[3]}!important;box-shadow:none!important}
#board .cell.spent>.pxi,#board .cell.spent .mods{opacity:.35;filter:grayscale(1)}
#boardWrap .hdr{font-size:${fx(12)}!important;border-radius:0!important;color:${P[4]};font-weight:700}
#boardWrap .colHdr.on,#boardWrap .rowHdr.on{box-shadow:0 0 0 ${px(1)} ${K[0]}}
#rowBand,#colBand{border-radius:0!important}
#rowCur,#colCur{border-radius:0!important;font-size:${fx(12)}!important;display:none;align-items:center;gap:${px(1)};box-shadow:0 0 0 ${px(1)} ${K[0]},${px(1)} ${px(2)} 0 ${K[0]}!important}
#rowCur[style*="block"],#colCur[style*="block"]{display:flex!important}
.legend,#legend{font-size:${fx(12)}!important;color:${P[4]}!important;gap:${px(5)}!important}
.legend b,#legend b{display:flex}
.pvBadge{border-radius:0!important;font-size:${fx(12)}!important;line-height:1.2!important;box-shadow:0 0 0 ${px(1)} ${K[0]},${px(1)} ${px(2)} 0 ${K[0]}!important;color:${K[0]}!important}
.pvBadge small{font-size:${fx(10)}!important;font-family:${F9}!important;font-weight:400!important}
.pvBadge.slide{background:${K[2]}!important;color:${BLUE}!important}
#deckInfo{font-size:${fx(12)}!important;color:${P[4]}!important;display:inline-flex;align-items:center;gap:${px(1)}}
#deckInfo b{color:${W}!important} #deckInfo .low{color:${G[3]}!important}
#deckInfo .cyc{color:${BLUE}!important;display:inline-flex;align-items:center;gap:${px(1)}}
#enhCharges span{border-radius:0!important;box-shadow:0 0 0 ${px(1)} ${K[0]}!important;width:${px(10)}!important;height:${px(10)}!important;animation:none}
#enhCharges .pxi{--pxs:1}
#board.enhCharged,#board.enhHold{border-radius:0!important}
.cycleBanner,.enhBanner,.combo,.enhBig,.wGate,.wTick,.enhTag,.sellPop,.waveBanner{font-family:${F11}!important;text-shadow:${HARD}!important}
.cycleBanner{color:${BLUE}!important;font-size:${fx(36)}!important}
.cycleBanner small,.combo small{text-shadow:${HARD}!important;font-size:${fx(12)}!important}
.enhBanner{font-size:${fx(24)}!important}
.enhTag{border-radius:0!important;box-shadow:0 0 0 ${px(1)} ${K[0]}!important;background:${K[1]}!important;font-size:${fx(12)}!important}
.cvEdge,.cvBridge{border-radius:0!important}
.slideArrow span{border-radius:0!important;font-size:${fx(12)}!important;background:${K[1]}!important}
#pickBar{${fr('card_gold',[3,3,3,3])}font-size:${fx(12)}!important;color:${W}}
#worthBox{border-radius:0!important;background:${K[1]}!important;box-shadow:0 0 0 ${px(1)} ${K[0]}!important;border-width:${px(1)}!important}
#worthBox b{text-shadow:${DROP}!important;font-size:${fx(24)}!important}
#worthBox .k{font-size:${fx(12)}!important}
#worthBox .nm{font-size:${fx(12)}!important}

/* ================= 주사위 독 ================= */
#diceCard #trayWrap{${fr('slot',[2,2,2,2])}}
#msg{font-size:${fx(12)}!important;color:${G[4]}!important}
#diceCard #bRoll,#diceCard #bEnh{font-size:${fx(12)}!important;line-height:1.6!important;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${px(2)}}
#diceCard #bRoll small,#diceCard #bEnh small{font-size:${fx(12)}!important;display:flex!important;align-items:center;gap:${px(2)};margin-top:0!important;flex-wrap:wrap;justify-content:center}
#bRoll>.pxi:first-child,#bEnh>.pxi:first-child{--pxs:2}
#bRoll.both{${fr('btn',[2,2,3,2])}}
.modeRow{font-size:${fx(12)}!important}
#enhBox{border:0!important;background:none!important;border-radius:0!important}

/* ================= 전투 화면 위 HUD ================= */
#hud .hStage{${fr('hud',[3,3,3,3])}padding:${px(3)} ${px(10)} ${px(4)}!important;align-items:center!important}
#hud .hStage .k{font-size:${fx(12)}!important;color:${P[4]}!important;letter-spacing:${fx(2)}!important}
#hud .hStage b{font-size:${fx(36)}!important;color:${W}!important;text-shadow:${DROP},${px(1)} ${px(2)} 0 ${K[0]}}
#hud .hStage .of{font-size:${fx(12)}!important;color:${P[4]}!important}
#hud .hStage .nm{font-size:${fx(12)}!important;color:${G[4]}!important;display:inline-flex;align-items:center;gap:${px(1)}}
#hTrack{gap:${px(1)}!important}
#hTrack i{${fr('slot',[1,1,1,1])}width:${px(13)}!important;height:${px(13)}!important;opacity:.6;transform:none!important}
#hTrack i.done{opacity:.3}
#hTrack i.now{${fr('card_gold',[2,2,2,2])}opacity:1}
#hTrack i.boss:not(.now){${src('card_red')}} #hTrack i.shop:not(.now){${src('card_teal')}}
#hud .hPill{${fr('pill',[2,2,2,2])}padding:${px(2)} ${px(7)}!important;gap:${px(3)}!important;min-width:0!important}
#hud .hPill .ico{display:flex;font-size:0!important}
#hud .hPill .ico .pxi{--pxs:2}
#hud .hPill b{font-size:${fx(24)}!important;text-shadow:${DROP},${px(1)} ${px(2)} 0 ${K[0]}}
#hud .hPill.base b{color:${R[4]}!important} #hud .hPill.gold b{color:${G[4]}!important}
#hud .hPill .k{font-size:${fx(12)}!important;color:${P[4]}!important}
#hud .hPill.bump b{transform:translateY(-${px(2)})!important}
#hud .hCost{${fr('pill',[2,2,2,2])}font-size:${fx(12)}!important;color:${P[5]}!important;padding:${px(1)} ${px(5)}!important}
#relicBar{gap:${px(2)}!important}
#relicBar i{${fr('slot',[2,2,2,2])}width:${px(20)}!important;height:${px(20)}!important}
#relicBar i .pxi{--pxs:2}
#relicBar i.new{animation:pxNew .6s steps(4) both}
@keyframes pxNew{0%{transform:translateY(-${px(6)})}50%{transform:translateY(${px(1)})}100%{transform:none}}
#bDps{${fr('pill',[2,2,2,2])}font-size:${fx(12)}!important;display:inline-flex;align-items:center;gap:${px(2)};padding:${px(2)} ${px(6)}!important}
#bDps:hover{${src('panel_light')}}
#bDps.on{${src('card_teal')}color:${W}!important}
#bSound{${fr('btn',[2,2,3,2])}display:flex;align-items:center;justify-content:center;font-size:0!important}
#bSound:hover{${src('btn_h')}} #bSound:active{${src('btn_p')}}
#bSound.off{${src('btn_d')}}
#bSound .pxi{--pxs:2}
#res{${fr('tooltip',[2,2,2,2])}font-size:${fx(12)}!important;color:${W};padding:${px(4)} ${px(9)}!important;line-height:1.6}
#res .pxi{margin:0 1px}
#gameBanner{font-size:${fx(48)}!important;text-shadow:${HARD}!important;letter-spacing:${fx(2)}!important}
#gameBanner small{font-size:${fx(24)}!important;text-shadow:${HARD}!important;display:flex!important;align-items:center;justify-content:center;gap:${px(2)}}
#gameBanner.win{color:${G[4]}!important} #gameBanner.lose{color:${R[4]}!important} #gameBanner.boss{color:${G[3]}!important} #gameBanner.round{color:${BLUE}!important;font-size:${fx(60)}!important}
#gameBanner .pxi{--pxs:2}

/* ================= 결속 · 딜량 · 전투 현황 ================= */
.syn{${fr('pill',[2,2,2,2])}gap:${px(3)}!important;padding:${px(2)} ${px(5)} ${px(2)} ${px(3)}!important;opacity:.6}
.syn.on{opacity:1}
.syn.on.t-war{${src('card_war')}} .syn.on.t-mage{${src('card_mage')}} .syn.on.t-arch{${src('card_arch')}} .syn.on.t-cler{${src('card_cler')}}
.syn .ic{display:flex;width:auto!important}
.syn .ic .pxi{--pxs:2}
.syn .n{font-size:${fx(24)}!important;text-shadow:${DROP}}
.syn .dots{gap:${px(1)}!important}
.syn .dots i{width:${px(6)}!important;height:${px(6)}!important;border:0!important;border-radius:0!important;background:url(${UI}dot_off.png) 0 0/100% 100%!important;box-shadow:none!important;image-rendering:pixelated}
.syn .dots i.on{background-image:url(${UI}dot_on.png)!important}
.syn .nx{font-size:${fx(10)}!important;font-family:${F9}!important;color:${P[4]}!important}
.syn.bump{animation:pxNew .5s steps(4) both}
#dps{${fr('tooltip',[3,3,3,3])}}
#dps .dTab{gap:${px(1)}!important;padding:${px(3)} ${px(3)} 0!important;border-bottom:${px(1)} solid ${K[0]}}
#dps .dTab button{${fr('tab',[2,2,0,2])}color:${P[4]}!important;font-size:${fx(12)}!important}
#dps .dTab button:hover{${src('tab')}color:${W}!important}
#dps .dTab button.on{${src('tab_on')}color:${W}!important}
#dps .dSum{font-size:${fx(12)}!important;border-bottom:${px(1)} solid ${K[2]}!important}
#dps .pic{${fr('slot',[2,2,2,2])}}
#dps .pic .pxi{--pxs:2}
#dps .pic img:not(.pxi){image-rendering:pixelated;object-fit:contain!important}
#dps .dRow.t2 .pic{${src('card_mage')}} #dps .dRow.t3 .pic{${src('card_gold')}}
#dps .top{font-size:${fx(12)}!important}
#dps .top .v{font-size:${fx(12)}!important}
#dps .top .ps,#dps .top .nm i{font-size:${fx(10)}!important;font-family:${F9}!important}
#dps .bar{height:${px(5)}!important;${fr('bar_trough',[1,1,1,1])}padding:0;overflow:hidden}
#dps .bar i{border-radius:0!important;background:url(${UI}bar_hp.png) 0 0/100% 100% repeat-x!important;image-rendering:pixelated}
#dps.t-taken .bar i{background-image:url(${UI}bar_ally.png)!important}
#dps.t-heal .bar i{background-image:url(${UI}bar_life.png)!important}
#dps.t-dealt .bar i{background-image:url(${UI}bar_xp.png)!important}
#dps .empty{font-size:${fx(12)}!important}
/* 전투 현황: 하늘 띠에 얇은 한 줄 [아군 | 막대 | 적군] — 전장 아트 px(--ap) 기준이라 전장 크기를 따라감 */
#hpWar{${fr('panel',[2,2,2,2])}width:calc(var(--ap) * 340)!important;bottom:calc(100% + var(--ap) * 36)!important;padding:${px(2)} ${px(4)}!important;
  display:none;grid-template-columns:1fr calc(var(--ap) * 150) 1fr;align-items:center;gap:${px(3)}}
#hpWar.show{display:grid!important;animation:none!important}
#hpWar .hwTop{display:contents}
#hpWar .hwTitle{display:none!important}
#hpWar .hwSide{font-size:${fx(12)}!important;min-width:0!important;display:inline-flex;align-items:center;gap:${px(1)};white-space:nowrap;text-shadow:${DROP}}
#hpWar .hwSide.a{grid-column:1;justify-content:flex-end;color:${BLUE}!important} #hpWar .hwSide.e{grid-column:3;justify-content:flex-start;color:${R[4]}!important}
#hpWar .hwSide .pxi{--pxs:1}
#hpWar .hwSide small{font-size:${fx(10)}!important;font-family:${F9}!important;opacity:.8;margin:0 ${px(1)}!important}
#hpWar .hwBar{grid-column:2;grid-row:1;${fr('bar_trough',[1,1,1,1])}height:${px(7)}!important;overflow:hidden}
#hpWar .hwA{background:url(${UI}bar_ally.png) 0 0/100% 100%!important;image-rendering:pixelated}
#hpWar .hwE{background:url(${UI}bar_enemy.png) 0 0/100% 100%!important;image-rendering:pixelated}
#hpWar .hwA::after,#hpWar .hwE::after{display:none!important}
#hpWar .hwMid{width:${px(1)}!important;margin-left:0!important;background:${W}!important;box-shadow:${px(1)} 0 0 ${K[0]},-${px(1)} 0 0 ${K[0]}!important}
#hpWar .hwPct{display:none!important}
#hpWar.win{${src('card_gold')}} #hpWar.lose{${src('card_red')}}
#sellZone{${fr('card_gold',[3,3,3,3])}color:${G[4]}!important;font-size:${fx(12)}!important;gap:${px(1)}!important}
#sellZone b{font-size:${fx(24)}!important;color:${G[4]}!important;text-shadow:${DROP}}
#sellZone small{font-size:${fx(10)}!important;font-family:${F9}!important;color:${P[5]}!important}
#sellZone.over{${src('btn_gold_h')}color:${G[0]}!important}
#sellZone.over b,#sellZone.over small{color:${G[0]}!important;text-shadow:none}
#sellZone .pxi{--pxs:2}
#bench{${fr('panel',[2,2,2,2])}}
#bench .bInfo{font-size:${fx(12)}!important}
#bench .bInfo b{font-size:${fx(12)}!important}

/* ================= 상점 · 보상 · 끝 화면 · 승급 (창) ================= */
#shopPanel{${fr('modal_teal',[5,5,5,5])}padding:${px(8)} ${px(10)} ${px(9)}!important}
#shopPanel h2,#draft h2{font-size:${fx(24)}!important;display:flex;align-items:center;justify-content:center;gap:${px(3)};text-shadow:${DROP},${px(1)} ${px(2)} 0 ${K[0]}}
#shopPanel h2{color:${T[4]}!important}
#shopPanel h2 .pxi,#draft h2 .pxi{--pxs:2}
#shopPanel .sub,#draft .sub{font-size:${fx(12)}!important;color:${P[5]}!important}
.offer,.dcard{${fr('card',[3,3,3,3])}transition:none!important}
.offer:hover,.dcard:hover{${src('card_gold')}}
.dcard:hover{transform:translateY(-${px(3)})!important}
.offer .ic,.dcard .ic{${fr('slot',[2,2,2,2])}width:${px(30)}!important;height:${px(30)}!important}
.offer .ic .pxi,.dcard .ic .pxi{--pxs:3}
.offer .nm,.dcard .nm{font-size:${fx(12)}!important;color:${W}!important}
.offer .tag,.dcard .rt{border-radius:0!important;font-size:${fx(10)}!important;font-family:${F9}!important;border-width:${px(1)}!important;padding:0 ${px(3)}!important;background:${K[1]}}
.offer .ds,.dcard .ds{font-size:${fx(12)}!important;color:${P[5]}!important}
.offer .ds .pxi,.dcard .ds .pxi{vertical-align:-.25em}
.offer button{display:flex;align-items:center;justify-content:center;gap:${px(2)};font-size:${fx(12)}!important}
.offer.sold{opacity:.5}
#shopPanel .reroll,#shopPanel .leave,#draft .skip{font-size:${fx(12)}!important;display:inline-flex;align-items:center;gap:${px(2)}}
#draft{backdrop-filter:none!important;background:${K[0]}b3!important}
#draft.picking{background:none!important}
#draft .dpanel{${fr('modal_purple',[5,5,5,5])}padding:${px(8)} ${px(10)} ${px(9)}!important}
#draft.relic .dpanel{${src('modal')}}
#draft h2{color:${VIO}!important} #draft.relic h2{color:${G[4]}!important}
#gameEnd{backdrop-filter:none!important;background:${K[0]}cc!important}
#gameEnd .panel{${fr('modal',[5,5,5,5])}padding:${px(10)} ${px(14)}!important}
#gameEnd h2{font-size:${fx(36)}!important;display:flex;align-items:center;justify-content:center;gap:${px(3)};text-shadow:${DROP},${px(1)} ${px(2)} 0 ${K[0]}}
#gameEnd h2 .pxi{--pxs:3}
#gameEnd.win h2{color:${G[4]}!important} #gameEnd.lose h2{color:${R[4]}!important}
#gameEnd p{font-size:${fx(12)}!important}
#gameEnd button{font-size:${fx(12)}!important}
#promo{backdrop-filter:none!important;background:${K[0]}b3!important}
#promo .panel{${fr('modal',[5,5,5,5])}}
#promo h2{font-size:${fx(24)}!important;letter-spacing:0!important;color:${G[4]}!important;text-shadow:${DROP},${px(1)} ${px(2)} 0 ${K[0]}!important}
#promo .sub,#promo .node span,#promo .opt .ds{font-size:${fx(12)}!important}
#promo .node{${fr('card',[3,3,3,3])}}
#promo .node.cur{${src('card_teal')}}
#promo .node .np,#promo .opt .op{border-radius:0!important;image-rendering:pixelated;border-color:${K[0]}!important}
#promo .opt{${fr('card',[3,3,3,3])}transition:none!important}
#promo .opt:hover{${src('card_gold')}transform:translateX(${px(2)})!important}
#promo .opt .nm{font-size:${fx(12)}!important}
#promo .opt .nm kbd,#promo .opt .nx i{border-radius:0!important}
#promo .opt .nx .xp{border-radius:0!important;image-rendering:pixelated}

/* ================= 툴팁 (tooltip.js) ================= */
#tip{${fr('tooltip',[3,3,3,3])}color:${P[5]}!important;line-height:1.5!important}
#tip.enemy{${src('card_red')}} #tip.epic{${src('card_gold')}}
#tip .hd img{border-radius:0!important;image-rendering:pixelated;border-color:${K[0]}!important}
#tip .tag,#tip .enh i,#tip .live,#tip .abTip .ch{border-radius:0!important}
#tip .grid{border-radius:0!important;background:${K[2]}!important;box-shadow:inset 0 0 0 ${px(1)} ${K[0]}}
#tip .abIc{${fr('slot',[2,2,2,2])}}
#tip .abIc.mana{${src('card_mage')}} #tip .abIc.passive{${src('card_gold')}}
#tip .abIc:hover,#tip .abIc:focus-visible{${src('btn_gold_h')}}
#tip .abIc .bd{border-radius:0!important;font-family:${F9}!important}
#tip .abTip{${fr('tooltip',[3,3,3,3])}}
#tip .abSec{border-top-color:${K[3]}!important}

/* ================= 설정 서랍 ================= */
#drawerBack{background:${K[0]}99!important}
#drawer{background:${K[1]} url(${UI}bg.png) repeat!important;background-size:${px(8)} ${px(8)}!important;border-left:${px(2)} solid ${K[0]}!important;box-shadow:-${px(1)} 0 0 ${P[3]} inset!important;font-size:${fx(12)}!important}
#drawer .dHead h3{font-size:${fx(24)}!important;display:flex;align-items:center;gap:${px(3)};color:${W};text-shadow:${DROP},${px(1)} ${px(2)} 0 ${K[0]}}
#drawer .dHead h3 .pxi{--pxs:2}
#drawer .dHead button{display:flex;align-items:center;justify-content:center}
#drawer .dTabs{gap:${px(1)}!important;border-bottom:${px(1)} solid ${K[0]}!important;box-shadow:0 ${px(1)} 0 ${P[2]}}
#drawer .dTabs button{${fr('tab',[2,2,0,2])}font-size:${fx(12)}!important;color:${P[4]}!important;display:flex;flex-direction:column;align-items:center;gap:${px(1)};padding:${px(3)} ${px(1)}!important}
#drawer .dTabs button:hover{color:${W}!important}
#drawer .dTabs button.on{${src('tab_on')}color:${W}!important}
#drawer .dTabs button .pxi{--pxs:2}
#drawer .dCard{${fr('panel',[3,3,3,3])}}
#drawer .dCard h4{font-size:${fx(12)}!important;color:${T[4]}!important;border-bottom:${px(1)} solid ${K[2]};padding-bottom:${px(2)};text-shadow:${DROP}}
#drawer .dCard h4 small{font-size:${fx(10)}!important;font-family:${F9}!important;color:${P[4]}!important;font-weight:400!important}
#drawer .dNote{font-size:${fx(12)}!important}
#drawer .dWide,#drawer #bEdit{font-size:${fx(12)}!important;display:flex;align-items:center;justify-content:center;gap:${px(2)}}
#drawer code{background:${K[0]};color:${G[4]};padding:0 ${px(1)}}
.keys{font-size:${fx(12)}!important;color:${P[5]}!important}
.keys td{border-bottom:${px(1)} solid ${K[2]}!important}
.keys kbd,.dvG kbd,#promo kbd{${fr('key',[1,1,2,1])}color:${W}!important;padding:0 ${px(3)} ${px(1)}!important;font-size:${fx(12)}!important}
#drawer .dList{font-size:${fx(12)}!important;color:${P[5]}!important}
#drawer .dList li::marker{color:${G[3]}}
.setRow{border-bottom:${px(1)} solid ${K[2]}!important}
.setName b{font-size:${fx(12)}!important;color:${W}!important}
.setName small{font-size:${fx(12)}!important;color:${P[4]}!important}
.setVal input,#drawer select,.modeRow select,#balEd input.n,#balEd input.t,#balEd textarea,#balEd select,#spawnPick input{${fr('field',[2,2,2,2])}color:${W}!important;font-size:${fx(12)}!important;outline:none!important}
.setVal input:focus,#drawer select:focus,#balEd input:focus,#balEd textarea:focus,#spawnPick input:focus{${src('slot')}box-shadow:0 0 0 ${px(1)} ${T[3]}!important}
.setRow.changed .setVal input,#balEd input.n.chg{color:${G[4]}!important;box-shadow:0 0 0 ${px(1)} ${G[2]}!important}
.setVal .u{font-size:${fx(12)}!important}
.setReset{display:flex!important;align-items:center;justify-content:center}
.setReset .pxi{--pxs:1}
select option{background:${K[1]};color:${W}}
/* 슬라이더 */
input[type=range].setRange{-webkit-appearance:none;appearance:none;background:transparent;height:${px(8)}!important}
input[type=range].setRange::-webkit-slider-runnable-track{height:${px(4)};background:${K[0]};border:0;box-shadow:inset 0 ${px(1)} 0 ${K[0]},0 ${px(1)} 0 ${P[2]},inset 0 -${px(1)} 0 ${K[2]}}
input[type=range].setRange::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:${px(8)};height:${px(12)};margin-top:-${px(4)};background:url(${UI}thumb.png) 0 0/100% 100%;image-rendering:pixelated;border:0;cursor:pointer}
.setRow.changed input[type=range].setRange::-webkit-slider-runnable-track{background:${T[1]}}

/* ================= 개발 도구 · 밸런스 편집기 · 소환 고르기 ================= */
#devPanel{${fr('card_gold',[3,3,3,3])}}
#devPanel .hd{border-bottom:${px(1)} solid ${K[0]}!important}
#devPanel .hd b{font-size:${fx(24)}!important;color:${G[4]}!important}
.dvG h5{font-size:${fx(12)}!important;color:${G[4]}!important}
.dvG button,#cheatSlot .dvG button{font-size:${fx(12)}!important}
#devToast{${fr('card_gold',[2,2,2,2])}font-size:${fx(12)}!important}
#devBadge{font-size:${fx(12)}!important;display:flex;align-items:center;gap:${px(1)}}
#spawnPick{${fr('modal',[5,5,5,5])}font-size:${fx(12)}!important}
#spawnPick .card{${fr('card',[3,3,3,3])}}
#spawnPick .card:hover{${src('card_gold')}}
#spawnPick .card img,#spawnPick .card .ic{border-radius:0!important;image-rendering:pixelated}
#spawnPick .card .ic .pxi{--pxs:3}
#spawnPick .card span,#spawnPick .grp{font-size:${fx(12)}!important}
#spawnPick .card i,#spawnPick .card em{border-radius:0!important}
#balBack{background:${K[0]}b3!important}
#balEd{${fr('panel',[3,3,3,3])}background:none!important;font-size:${fx(12)}!important}
#balEd::before{content:'';position:absolute;inset:${px(2)};background:${K[1]};z-index:-1}
#balEd .bh,#balEd .info{border-bottom:${px(1)} solid ${K[0]}!important}
#balEd .bh h3{font-size:${fx(24)}!important;display:flex;align-items:center;gap:${px(2)}}
#balEd .tabs button{${fr('tab',[2,2,0,2])}font-size:${fx(12)}!important;color:${P[4]}!important}
#balEd .tabs button.on{${src('tab_on')}color:${W}!important}
#balEd th{background:${K[1]}!important;font-size:${fx(12)}!important;border-bottom:${px(1)} solid ${K[0]}!important}
#balEd td{border-bottom:${px(1)} solid ${K[2]}!important}
#balEd tr.grp td{background:${K[2]}!important;font-size:${fx(12)}!important;color:${T[4]}!important}
#balEd tr.det td{background:${K[0]}!important}
#balEd .nm .ic{display:flex;justify-content:center}
#balEd .tier,#balEd .chip{border-radius:0!important}
#balEd .more,#balEd .act{font-size:${fx(12)}!important}
#balEd .bh .x{display:flex;align-items:center;justify-content:center}
#editBox{border-top:${px(1)} solid ${K[2]}!important}
#editTools .brush,#editTools .preset,#bEdit{font-size:${fx(12)}!important}
#editTools .brush{display:inline-flex!important;align-items:center}
#editTools .brush.sel{${src('btn_gold')}color:${G[0]}!important}
#editTools .row{font-size:${fx(12)}!important}

/* ================= 게임 UI (ui_game.py 그림) — 위 규칙을 덮어씀 =================
 *  바탕 = 던전 벽돌 · 보드·주사위 독 = 금 꺾쇠 나무 틀 · 보드 칸 = 깎은 돌 타일(직군 색 홈) · 머리글 = 주사위 눈
 *  굴리기 버튼 = 두꺼운 판 버튼 (흰 = 행 · 검정 = 열 · 금 = 강화) */
body{background:${K[1]} url(${UI}bg_dungeon.png) repeat!important;background-size:${px(32)} ${px(32)}!important}
#top{background:${K[0]}!important;box-shadow:0 ${px(1)} 0 ${G[2]},0 ${px(2)} 0 ${K[0]}!important}
#boardCard,#diceCard{${fr('frame_wood',[8,8,8,8])}}
#boardCard h3{${fr('ribbon',[3,10,5,10])}align-self:center!important;color:${W}!important;text-shadow:${DROP},${px(1)} ${px(1)} 0 ${R[1]}!important;
  padding:0 ${px(4)}!important;margin:-${px(5)} 0 ${px(2)}!important;min-height:${px(15)};box-shadow:none!important;gap:${px(3)}!important;position:relative}
#boardCard h3 #deckInfo{color:${R[5]}!important;margin-left:${px(4)}} #boardCard h3 #deckInfo b{color:${W}!important}
/* 칸 = 돌 타일 */
#board{gap:${px(1)}!important}
#board .cell{${fr('tile',[2,2,2,2])}color:${W};transition:none!important}
#board .cell[data-t=war]{${src('tile_war')}} #board .cell[data-t=mage]{${src('tile_mage')}} #board .cell[data-t=arch]{${src('tile_arch')}} #board .cell[data-t=cler]{${src('tile_cler')}}
#board .cell[data-t=war].rowLive,#board .cell[data-t=war].colLive{${src('tile_war_on')}}
#board .cell[data-t=mage].rowLive,#board .cell[data-t=mage].colLive{${src('tile_mage_on')}}
#board .cell[data-t=arch].rowLive,#board .cell[data-t=arch].colLive{${src('tile_arch_on')}}
#board .cell[data-t=cler].rowLive,#board .cell[data-t=cler].colLive{${src('tile_cler_on')}}
#board .cell.cross{${src('tile_cross')}background:none!important;box-shadow:none!important;transform:translateY(-${px(2)})!important}
#board .cell.spent{${src('tile_spent')}background:none!important;box-shadow:none!important}
#board .cell.hasMod{box-shadow:none!important}
#board .cell.hasMod::after{content:'';position:absolute;inset:${px(3)};box-shadow:inset 0 0 0 ${px(1)} var(--mc,${G[3]});pointer-events:none}
#board .cell small{display:none!important}  /* 직군은 문양 + 홈 색으로 (범례에 이름) */
#board .cell>.pxi{--pxs:var(--boardIco,3)!important;filter:drop-shadow(${px(1)} ${px(1)} 0 ${K[0]})}
#board .cell.spent>.pxi{filter:grayscale(1) brightness(.6)!important;opacity:.6}
/* 머리글 = 주사위 눈 (행 흰 · 열 검정) */
#boardWrap .hdr{font-size:0!important;color:transparent!important;background:transparent no-repeat center/${px(15)} ${px(15)}!important;box-shadow:none!important;image-rendering:pixelated}
#boardWrap .colHdr{height:${px(15)}!important;transform:translateY(calc(24px - ${px(16)}))}
#boardWrap .rowHdr{width:${px(15)}!important;transform:translateX(calc(34px - ${px(17)}))}
#boardWrap .rowHdr[data-n="1"]{background-image:url(${UI}die_w1.png)!important} #boardWrap .rowHdr.on[data-n="1"]{background-image:url(${UI}die_w1_on.png)!important}
#boardWrap .colHdr[data-n="1"]{background-image:url(${UI}die_b1.png)!important} #boardWrap .colHdr.on[data-n="1"]{background-image:url(${UI}die_b1_on.png)!important}
#boardWrap .rowHdr[data-n="2"]{background-image:url(${UI}die_w2.png)!important} #boardWrap .rowHdr.on[data-n="2"]{background-image:url(${UI}die_w2_on.png)!important}
#boardWrap .colHdr[data-n="2"]{background-image:url(${UI}die_b2.png)!important} #boardWrap .colHdr.on[data-n="2"]{background-image:url(${UI}die_b2_on.png)!important}
#boardWrap .rowHdr[data-n="3"]{background-image:url(${UI}die_w3.png)!important} #boardWrap .rowHdr.on[data-n="3"]{background-image:url(${UI}die_w3_on.png)!important}
#boardWrap .colHdr[data-n="3"]{background-image:url(${UI}die_b3.png)!important} #boardWrap .colHdr.on[data-n="3"]{background-image:url(${UI}die_b3_on.png)!important}
#boardWrap .rowHdr[data-n="4"]{background-image:url(${UI}die_w4.png)!important} #boardWrap .rowHdr.on[data-n="4"]{background-image:url(${UI}die_w4_on.png)!important}
#boardWrap .colHdr[data-n="4"]{background-image:url(${UI}die_b4.png)!important} #boardWrap .colHdr.on[data-n="4"]{background-image:url(${UI}die_b4_on.png)!important}
#boardWrap .rowHdr[data-n="5"]{background-image:url(${UI}die_w5.png)!important} #boardWrap .rowHdr.on[data-n="5"]{background-image:url(${UI}die_w5_on.png)!important}
#boardWrap .colHdr[data-n="5"]{background-image:url(${UI}die_b5.png)!important} #boardWrap .colHdr.on[data-n="5"]{background-image:url(${UI}die_b5_on.png)!important}
#boardWrap .rowHdr[data-n="6"]{background-image:url(${UI}die_w6.png)!important} #boardWrap .rowHdr.on[data-n="6"]{background-image:url(${UI}die_w6_on.png)!important}
#boardWrap .colHdr[data-n="6"]{background-image:url(${UI}die_b6.png)!important} #boardWrap .colHdr.on[data-n="6"]{background-image:url(${UI}die_b6_on.png)!important}
#boardWrap .colHdr.on,#boardWrap .rowHdr.on{transform:none;filter:drop-shadow(0 0 0 ${G[4]})}
#boardWrap .colHdr.on{transform:translateY(calc(24px - ${px(18)}))!important}
#boardWrap .rowHdr.on{transform:translateX(calc(34px - ${px(19)}))!important}
.legend,#legend{background:${K[0]};padding:${px(1)} ${px(4)};box-shadow:0 0 0 ${px(1)} ${WD2};color:${P[5]}!important}
/* 주사위 독: 트레이 = 작은 나무 틀 · 버튼 = 판 */
#diceCard{grid-template-columns:minmax(0,1.3fr) minmax(0,1.4fr) minmax(0,1.3fr)!important}
#diceCard #trayWrap{${fr('frame_wood_s',[5,5,5,5])}}
${btn('#diceCard #bRoll','plq_ivory',K[1])}
${btn('#diceCard #bRoll.dark','plq_dark',W)}
${btn('#diceCard #bRoll.both','plq_ivory',K[1])}
${btn('#diceCard #bEnh','plq_gold',G[0])}
#diceCard #bRoll,#diceCard #bEnh{border-width:${px(6)} ${px(6)} ${px(9)} ${px(6)}!important;font-size:${fx(24)}!important;line-height:1.3!important;font-weight:700;white-space:normal!important;word-break:keep-all;overflow-wrap:normal;padding:0 ${px(2)}!important;min-width:0!important;overflow:hidden}
#diceCard #bRoll:active:not(:disabled),#diceCard #bEnh:active:not(:disabled){padding-top:${px(3)}!important}
#diceCard #bRoll>.pxi:first-child,#diceCard #bEnh>.pxi:first-child{--pxs:3;filter:drop-shadow(${px(1)} ${px(1)} 0 ${K[0]})}
#diceCard #bRoll small,#diceCard #bEnh small{font-size:${fx(12)}!important;opacity:.85}
#diceCard #bRoll.dark small{color:${P[5]}}
#diceCard #bRoll .costTag,#diceCard #bEnh .costTag{font-size:${fx(12)}!important}
/* 전투 시작 버튼 */
${btn('#bFight','plq_red',W)}
#bFight{border-width:${px(3)} ${px(5)} ${px(6)} ${px(5)}!important;font-size:${fx(17)}!important;padding:${px(1)} ${px(4)}!important}
/* HUD 값 = 쇠판 */
#hud .hPill,#hud .hCost,#bDps{${src('plate_iron')}}
#hud .hStage{${src('frame_wood_s')}border-width:${px(5)}!important;border-image-width:${px(7)}!important}
/* 전장이 왼쪽 독을 꽉 채우므로 HUD는 하늘 띠 안에 작게 · 서로 겹치지 않게: 스테이지 리본(위 왼쪽) → 그 아래 직군 결속 · 오른쪽 기지·골드·비용 → 딜량 */
#hud .hStage b{font-size:${fx(28)}!important}
#hud .hPill b{font-size:${fx(20)}!important}
#synBar{top:108px!important;gap:${px(1)}!important}
#dps{top:250px!important}
#bench{${fr('frame_wood_s',[5,5,5,5])}}
`);

  // ---- index.html에 박힌 이모지 → 픽셀 아이콘 (글자 노드만 — 각 모듈이 다시 그리는 곳은 그 모듈이 처리) ----
  function iconize(root, s){
    if(!root || !App.pxIcons) return;
    const walk=document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {acceptNode:n=>/SCRIPT|STYLE|OPTION|SELECT|TEXTAREA/.test(n.parentNode.nodeName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT});
    const list=[]; while(walk.nextNode()) list.push(walk.currentNode);
    for(const t of list){
      const esc=t.nodeValue.replace(/[&<>]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
      const html=App.pxIcons(esc, s); if(html===esc) continue;
      const span=document.createElement('span'); span.className='pxt'; span.innerHTML=html; t.replaceWith(...span.childNodes);
    }
  }
  const $=App.$;
  // 상단 바 · HUD · 보드 제목 · 서랍 (정적 HTML)
  iconize($('top')); iconize(document.querySelector('#hud .hStage')); document.querySelectorAll('#hud .hPill .ico').forEach(e=>iconize(e));
  const h3=document.querySelector('#boardCard h3'); if(h3) iconize(h3);
  iconize($('drawer'));
  // 부팅이 끝난 뒤(모듈이 서랍 안 칸을 채운 뒤) 한 번 더 — 치트·편집 버튼 글자
  App.onBoot(()=>{ ['cheatSlot','editSlot','balanceSlot','modeSlot','levelSlot'].forEach(id=>iconize($(id))); });
  App.pxUI={ iconize, frame:fr };
})();
