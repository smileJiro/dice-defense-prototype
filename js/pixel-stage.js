'use strict';
/* pixel-stage.js — 픽셀 퍼펙트 전장 (exp/pixel-full)
 *  · 전장은 고정 아트 해상도 512×384 (art/px/world/battlefield.png). 화면에는 정수배 S로만 키움 → 픽셀이 고르게 또렷함
 *    S = 전투 화면(기기 픽셀)에 전장 + 대기석이 꽉 차는 배율 (정수가 아니어도 됨 — 왼쪽 독을 빈 띠 없이 채움)
 *  · 아트 1px의 CSS 크기 --ap = S / (화면 배율 --uiz × devicePixelRatio). 스프라이트·칸·대기석 크기는 모두 --ap의 배수
 *  · 그리드 영역 (아트 px): x 14~498 · y 140~360 → 11열 × 5줄, 칸 44px (간격 없음)
 *  · 캐릭터(128px 프레임)는 발바닥(y118)이 칸 아래쪽(칸 위에서 36px)에 오도록 칸 밖으로 크게 서고, 줄 순서대로 겹침
 *  · 대기석은 전장 아래 띠: 칸 36×56 — 캐릭터의 머리·상반신만 보이는 흉상
 *  보냄: stage:scale {S, ap}     제공: App.pixelStage = { S(), ap(), snap(v) 아트 px 격자에 맞춘 CSS px }
 *  필요: #battle · .stage · #allyGrid · #bench (battle.js), App.uiZ (uiscale.js) */
(()=>{
  const $=App.$, AW=512, AH=384, BH=72, GAP=4, CELL=44;
  let S=2, ap=1;
  const A=n=>`calc(${n} * var(--ap))`;
  App.injectCSS(`
#battleWrap #battle{border:0;border-radius:0;background:#0c0d12 url(art/px/world/battlefield_ext.png) 0 0/${A(64)} ${A(64)} repeat;image-rendering:pixelated}
#battleWrap #battle::before{content:'';position:absolute;inset:0;background:rgba(6,7,12,.35);pointer-events:none}
#battleWrap #battle .stage{inset:auto;left:var(--sx,0);top:var(--sy,0);transform:none;width:${A(AW)};height:${A(AH)};border-radius:0;
  background:#2a3a2a url(art/px/world/battlefield.png) 0 0/100% 100% no-repeat;image-rendering:pixelated;
  box-shadow:0 0 0 ${A(1)} #12101c,0 0 0 ${A(3)} #3b3550,0 0 0 ${A(4)} #12101c}
#battleWrap #battle .stage .field{left:${A(14)};top:${A(140)};width:${A(484)};height:${A(220)};right:auto;bottom:auto;display:block;container-type:normal}
#battleWrap #battle #bFight{top:${A(-72)}} /* 전투 시작: 산 위 하늘 (스테이지 리본 아래 · 나무와 진형을 가리지 않게) */
#battleWrap #res{bottom:calc(${A(BH+GAP+10)} + 2px)} /* 결과 문구: 대기석 위 (전장 아래쪽) */
#allyGrid{--cell:${A(CELL)};gap:0;width:${A(484)};height:${A(220)}}
#allyGrid .slot,#allyGrid .ecell{position:relative;border:0;border-radius:0;background:url(art/px/world/cell.png) 0 0/400% 100% no-repeat;image-rendering:pixelated;transition:none}
#allyGrid.dragging .slot{background-color:transparent;background-position:66.667% 0}
#allyGrid.dragging .ecell{opacity:.45}
#allyGrid .slot.over{background-color:transparent;box-shadow:none;background-position:33.333% 0}
#allyGrid.fighting .slot,#allyGrid.fighting .ecell{background-color:transparent}
/* 진형 타일: 그림만 (상자 없음). 128px 프레임을 아트 px 그대로 — 발바닥 = 칸 위에서 36px */
.bu.hasSpr{animation:none}
.bu.hasSpr::before{left:${A(8)};right:auto;width:${A(28)};bottom:${A(4)};height:${A(8)};border-radius:0;background:url(art/px/misc/shadow.png) 0 0/100% 100% no-repeat;image-rendering:pixelated}
#allyGrid .bu.hasSpr .sprBox{left:${A(-36)};top:${A(-82)};width:${A(128)};height:${A(128)}}
.bu.hasSpr small{display:none}
.bu.hasSpr .st,.bu.hasSpr.t2 .spr,.bu.hasSpr.t3 .spr{filter:none}
.bu.hasSpr .st{top:auto;bottom:${A(-2)};left:${A(2)};font-size:${A(7)};line-height:1;padding:${A(1)} ${A(2)};background:#12101c;color:#ffd06a;border-radius:0;letter-spacing:0;text-shadow:none;z-index:3}
.bu.hasSpr .x{top:auto;bottom:${A(-2)};right:${A(2)};font-size:${A(7)};line-height:1;padding:${A(1)} ${A(2)};background:#12101c;text-shadow:none}
.bu.hasSpr.awk1 .spr{filter:drop-shadow(${A(1)} 0 0 #ff7a2a) drop-shadow(${A(-1)} 0 0 #ff7a2a) drop-shadow(0 ${A(1)} 0 #ff7a2a) drop-shadow(0 ${A(-1)} 0 #ff7a2a)}
.bu.hasSpr.awk2 .spr{filter:drop-shadow(${A(1)} 0 0 #b98cff) drop-shadow(${A(-1)} 0 0 #b98cff) drop-shadow(0 ${A(1)} 0 #b98cff) drop-shadow(0 ${A(-1)} 0 #b98cff)}
.bu.hasSpr.new .sprBox{animation:pxLand .36s steps(4) both}
@keyframes pxLand{0%{transform:translateY(${A(-24)})}50%{transform:translateY(${A(2)})}100%{transform:none}}
.bu.mergeHit{animation:pxMerge .5s steps(5)}
@keyframes pxMerge{0%,40%{filter:brightness(2.4)}100%{filter:none}}
/* 대기석: 전장 바로 아래 띠 */
#battleWrap #battle #bench{left:0;right:auto;top:${A(AH + GAP)};bottom:auto;width:${A(AW)};height:${A(BH)};padding:${A(4)} ${A(6)};gap:${A(6)};border-radius:0;
  background:#1d1b2a;border:0;box-shadow:inset 0 0 0 ${A(1)} #12101c,inset 0 0 0 ${A(2)} #3b3550;container-type:normal}
#bench .bInfo{font-size:${A(9)};gap:${A(2)}} #bench .bInfo b{font-size:${A(10)}}
#bench .bSlots{gap:${A(2)};justify-content:flex-start;container-type:normal}
#bench .slot{position:relative;width:${A(32)};height:${A(56)};aspect-ratio:auto;border-radius:0;border:0;overflow:hidden;background:#151320;box-shadow:inset 0 0 0 ${A(1)} #2b283b;transition:none}
#bench.dragging .slot{background:#232036;box-shadow:inset 0 0 0 ${A(1)} #ffd06a}
#bench .slot.over{background:#2e2944;box-shadow:inset 0 0 0 ${A(2)} #ffd06a}
#bench .bu.hasSpr::before{display:none}
#bench .bu.hasSpr .sprBox{left:${A(-42)};top:${A(-64)};width:${A(128)};height:${A(128)}} /* 캐릭터 전신이 칸 안에 (발바닥 = 칸 위에서 54px) */
#bench .bu.hasSpr .st{bottom:${A(1)}}
/* 전투 타일 (combat-view.js가 위치를 아트 px 격자에 맞춰 줌) */
.cf.sp.summon .body{background:none;box-shadow:none;border:0} /* 소환수(악마 등)도 그림이 있으면 예전 보라 상자 배경을 끔 */
.cf.sp .body::before{left:${A(44)};right:auto;width:${A(28)};bottom:auto;top:${A(114)};height:${A(8)};border-radius:0;background:url(art/px/misc/shadow.png) 0 0/100% 100% no-repeat;image-rendering:pixelated}
.cf.sp.fl:not(.big) .body::before{left:${A(56)}} .cf.sp.fl:not(.big) .bars{left:${A(56)}}
.cf.sp.big .body::before{left:${A(100)};width:${A(56)};top:${A(228)};height:${A(14)}}
.cf.sp .bars{left:${A(44)};right:auto;width:${A(28)};top:${A(56)};gap:${A(1)}} /* 머리 위 (캐릭터 키 약 50px — 발바닥 y118) */
.cf.sp.big .bars{left:${A(96)};width:${A(64)};top:${A(118)}}
.cf.sp .abil{bottom:auto;top:${A(36)};margin:0} .cf.sp.big .abil{top:${A(98)}} /* 스킬 이름표: 머리 바로 위 */
.cf.sp .hpb{height:${A(4)};border-radius:0;background:#12101c;box-shadow:0 0 0 ${A(1)} #12101c}
.cf.sp .hpb i{background:#6fefa0;transition:none} .cf.sp.enemy .hpb i{background:#ff6b5e}
.cf.sp .mpb{height:${A(2)};border-radius:0;background:#12101c;box-shadow:0 0 0 ${A(1)} #12101c}
.cf.sp .mpb i{background:#6fd0ff}
.cf.sp.t2 .spr,.cf.sp.t3 .spr,.cf.sp.epic .spr{filter:none}
.cf.sp.awk1 .spr{filter:drop-shadow(${A(1)} 0 0 #ff7a2a) drop-shadow(${A(-1)} 0 0 #ff7a2a) drop-shadow(0 ${A(1)} 0 #ff7a2a) drop-shadow(0 ${A(-1)} 0 #ff7a2a)}
.cf.sp.awk2 .spr{filter:drop-shadow(${A(1)} 0 0 #b98cff) drop-shadow(${A(-1)} 0 0 #b98cff) drop-shadow(0 ${A(1)} 0 #b98cff) drop-shadow(0 ${A(-1)} 0 #b98cff)}
.cf.sp.burn .spr{filter:drop-shadow(0 ${A(-1)} 0 #ff8a52) drop-shadow(${A(1)} 0 0 #ff8a52)}
.cf.sp.guard .spr{filter:drop-shadow(${A(1)} 0 0 #6fd0ff) drop-shadow(${A(-1)} 0 0 #6fd0ff)}
.cf.sp.walk .body{animation:none}
.cf.sp.airborne .body{animation:pxAir 1s steps(10)}
.flyUnit{width:64px;height:64px;border-radius:0;background:none;box-shadow:none;color:#fff;font-size:28px}
.flyUnit img{object-fit:contain;border-radius:0;image-rendering:pixelated}
.mergeStar{font-family:"Galmuri11","Galmuri9",sans-serif;font-weight:400;-webkit-font-smoothing:none;text-shadow:2px 0 #12101c,-2px 0 #12101c,0 2px #12101c,0 -2px #12101c;animation-timing-function:steps(8)}
.waveBanner{font-family:"Galmuri11","Galmuri9",sans-serif;font-weight:400;-webkit-font-smoothing:none;text-shadow:3px 0 #12101c,-3px 0 #12101c,0 3px #12101c,0 -3px #12101c,0 6px #12101c;animation-timing-function:steps(12)}
.cf .abil{font-family:"Galmuri11","Galmuri9",sans-serif;font-weight:400;border-radius:0;box-shadow:0 0 0 2px #12101c;background:#1d1b2a;border:2px solid #6fd0ff;-webkit-font-smoothing:none}
.cf.enemy .abil{border-color:#ff6b5e;box-shadow:0 0 0 2px #12101c}
@keyframes pxAir{0%{transform:none}25%{transform:translateY(${A(-26)})}60%{transform:translateY(${A(-20)})}100%{transform:none}}`);

  function fit(){
    const b=$('battle'); if(!b) return;
    const z=App.uiZ ? App.uiZ() : 1, dpr=devicePixelRatio||1, dev=z*dpr;   // CSS px → 기기 px
    const r=b.getBoundingClientRect(), W=r.width*dpr, H=r.height*dpr;          // 기기 px
    const need=AH+GAP+BH;
    // 전투 화면을 꽉 채움: 전장 + 대기석이 들어가는 가장 큰 배율 (정수가 아니어도 — 빈 띠를 남기는 것보다 낫다. 아트 1px이 2·3px로 섞일 수 있음)
    S=Math.min(W/AW, H/need); ap=S/dev;
    const sx=Math.round((W-AW*S)/2), sy=Math.max(0, Math.round(H-need*S-2*dpr)); // 아래에 붙임 — 위쪽 남는 공간은 HUD(스테이지·기지·골드)가 씀
    const w=b.parentElement||b;  // #battleWrap — 결과 문구(#res)도 아트 px로 배치하려고 바깥에 둠
    w.style.setProperty('--ap', ap+'px'); w.style.setProperty('--S', S);
    w.style.setProperty('--sx', sx/dev+'px'); w.style.setProperty('--sy', sy/dev+'px');
    App.emit('stage:scale', {S, ap});
  }
  App.onBoot(()=>{ fit(); requestAnimationFrame(fit); });
  addEventListener('resize', ()=>requestAnimationFrame(fit));
  App.on('ui:scale', ()=>requestAnimationFrame(fit));
  App.pixelStage={ S:()=>S, ap:()=>ap, snap:v=>Math.round(v/ap)*ap };
})();
