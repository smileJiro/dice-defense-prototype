'use strict';
/* awaken.js — 각성: 3차 다음 단계 (같은 3차 직업 3기 → 각성 Ⅰ, 각성 Ⅰ 3기 → 각성 Ⅱ — 합성 규칙은 battle.js)
 *  · 능력치: 체력·공격력·회복량 × MUL[각성] ('unit:stats' 훅, 결속·유물보다 먼저) — 직업·어빌리티는 그대로 (스킬 피해·회복은 공격력·회복량을 따라 커짐)
 *  · 모습: 불꽃 테두리 (각성 Ⅰ = 붉은 불꽃, 각성 Ⅱ = 보랏빛 흰 불꽃) — 진형 타일(.bu.awk1·2)과 전투 타일(.cf.awk1·2) 모두, 타일 안으로 불씨가 피어오름
 *  · 각성하는 순간: 타일에서 불꽃 기둥 + 불씨 폭발 + 화면 번쩍임 (unit:awakened)
 *  받음: unit:awakened {u}     제공: App.awaken = { MUL }
 *  필요: App.hooks · battle.js(합성) / 이 파일을 빼면 각성은 표시·능력치 없이 합성만 됨 */
(()=>{
  const $=App.$;
  const MUL=[1, 1.8, 3.4]; // 각성 0·Ⅰ·Ⅱ의 체력·공격력·회복량 배율 (각성 Ⅰ은 3차 3기분 가치 27 → 체력×공격 약 3.2배)
  App.hooks.on('unit:stats', (s, {u, raw})=>{ const a=u && u.awk || 0; if(!a || raw) return s; const m=MUL[a]||1; s.hp*=m; s.atk*=m; if(s.heal) s.heal*=m; return s; }, -10);

  App.injectCSS(`
@property --fa{syntax:'<angle>';inherits:false;initial-value:0deg}
@keyframes fireSpin{to{--fa:360deg}}
@keyframes fireGlow1{0%{box-shadow:0 0 10px 2px rgba(255,90,0,.75),0 0 24px 6px rgba(255,160,0,.35)}100%{box-shadow:0 0 18px 5px rgba(255,130,0,.95),0 0 38px 12px rgba(255,60,0,.5)}}
@keyframes fireGlow2{0%{box-shadow:0 0 14px 4px rgba(170,90,255,.85),0 0 30px 10px rgba(255,120,220,.4)}100%{box-shadow:0 0 22px 7px rgba(220,170,255,1),0 0 48px 16px rgba(140,60,255,.55)}}
@keyframes embers{0%{background-position:0 120%,30% 140%,60% 110%,85% 130%,45% 160%}100%{background-position:6% -40%,24% -20%,66% -50%,80% -30%,50% -10%}}
/* 불꽃 테두리 — 진형 타일 · 전투 타일 */
.bu.awk1,.cf.awk1 .body{border:5px solid transparent!important;border-image:conic-gradient(from var(--fa),#ff2a00,#ff9a00,#ffe36b,#ff6a00,#ff2a00,#ffb000,#ff2a00) 1;animation:fireSpin 1.3s linear infinite,fireGlow1 .45s ease-in-out infinite alternate}
.bu.awk2,.cf.awk2 .body{border:6px solid transparent!important;border-image:conic-gradient(from var(--fa),#7a2cff,#c08cff,#ffffff,#ff6ad5,#7a2cff,#e0c0ff,#7a2cff) 1;animation:fireSpin .9s linear infinite,fireGlow2 .35s ease-in-out infinite alternate}
/* 타일 안으로 피어오르는 불씨 */
.bu.awk1::after,.bu.awk2::after,.cf.awk1 .body::after,.cf.awk2 .body::after{content:'';position:absolute;inset:0;z-index:1;pointer-events:none;mix-blend-mode:screen;background-repeat:no-repeat;
  background-image:radial-gradient(circle,rgba(255,200,80,.95) 0 2px,transparent 3px),radial-gradient(circle,rgba(255,120,30,.9) 0 2px,transparent 3px),radial-gradient(circle,rgba(255,230,140,.9) 0 1.5px,transparent 2.5px),radial-gradient(circle,rgba(255,90,0,.85) 0 2.5px,transparent 3.5px),radial-gradient(ellipse at 50% 100%,rgba(255,110,0,.45),transparent 60%);
  background-size:14px 14px,12px 12px,10px 10px,16px 16px,100% 70%;animation:embers 1.6s linear infinite}
.bu.awk2::after,.cf.awk2 .body::after{background-image:radial-gradient(circle,rgba(255,255,255,.95) 0 2px,transparent 3px),radial-gradient(circle,rgba(200,140,255,.95) 0 2px,transparent 3px),radial-gradient(circle,rgba(255,150,230,.9) 0 1.5px,transparent 2.5px),radial-gradient(circle,rgba(150,90,255,.9) 0 2.5px,transparent 3.5px),radial-gradient(ellipse at 50% 100%,rgba(160,90,255,.5),transparent 60%);animation-duration:1.1s}
.bu .st.awk{color:#ffb347;font-weight:900;text-shadow:0 0 6px #ff5a00,0 0 2px #000}
.bu.awk2 .st.awk,.cf.awk2 .st.awk{color:#e6c8ff;text-shadow:0 0 6px #9a4cff,0 0 2px #000}
/* 각성 문구 · 각성 순간 */
.mergeStar.awk{font-size:46px;color:#ffcf6a;text-shadow:0 0 14px #ff5a00,0 0 30px #ff2a00,0 3px 0 #000}
.awkPillar{position:absolute;z-index:9;pointer-events:none;transform:translate(-50%,-100%);border-radius:40% 40% 10% 10%;
  background:linear-gradient(to top,rgba(255,80,0,.95),rgba(255,170,0,.8) 40%,rgba(255,240,170,.5) 75%,transparent);filter:blur(2px);animation:awkPillar .9s ease-out forwards}
.awkPillar.v2{background:linear-gradient(to top,rgba(140,60,255,.95),rgba(220,160,255,.85) 40%,rgba(255,255,255,.6) 75%,transparent)}
@keyframes awkPillar{0%{opacity:0;height:0}25%{opacity:1}100%{opacity:0;height:var(--h)}}
.awkSpark{position:absolute;z-index:10;width:8px;height:8px;border-radius:50%;pointer-events:none;background:var(--c);box-shadow:0 0 10px 3px var(--c);animation:awkSpark .9s cubic-bezier(.15,.7,.3,1) forwards}
@keyframes awkSpark{0%{transform:translate(-50%,-50%) scale(1.3);opacity:1}100%{transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy))) scale(.2);opacity:0}}
body.awkFlash::after{content:'';position:fixed;inset:0;z-index:90;pointer-events:none;background:radial-gradient(circle at 30% 50%,rgba(255,230,160,.8),var(--afc,rgba(255,90,0,.45)) 45%,transparent 80%);animation:chainFlash .8s ease-out forwards}
@keyframes chainFlash{0%{opacity:1}100%{opacity:0}}`);

  // 각성 순간: 그 타일에서 불꽃 기둥 + 불씨 폭발 + 화면 번쩍임
  App.on('unit:awakened', ({u})=>{
    const wrap=$('battle'), tile=document.querySelector(`#allyGrid .bu[data-uid="${u.uid}"], #bench .bu[data-uid="${u.uid}"]`); if(!wrap || !tile) return;
    const wb=wrap.getBoundingClientRect(), tb=tile.getBoundingClientRect(), L=v=>App.local(v);
    const cx=L(tb.left-wb.left+tb.width/2), bottom=L(tb.bottom-wb.top), w=L(tb.width), v2=(u.awk||0)>1;
    const p=document.createElement('div'); p.className='awkPillar'+(v2?' v2':''); Object.assign(p.style, {left:cx+'px', top:bottom+'px', width:(w*0.9)+'px'}); p.style.setProperty('--h', (w*3.2)+'px');
    wrap.appendChild(p); setTimeout(()=>p.remove(), 950);
    const cols=v2 ? ['#ffffff','#c08cff','#ff6ad5','#7a2cff'] : ['#ffe36b','#ff9a00','#ff4a00','#ffd0a0'];
    for(let i=0;i<22;i++){ const a=Math.random()*Math.PI*2, d=w*(0.6+Math.random()*1.4), s=document.createElement('div'); s.className='awkSpark';
      Object.assign(s.style, {left:cx+'px', top:(bottom-L(tb.height)/2)+'px'}); s.style.setProperty('--c', cols[i%cols.length]); s.style.setProperty('--dx', Math.cos(a)*d+'px'); s.style.setProperty('--dy', (Math.sin(a)*d-w*0.5)+'px');
      wrap.appendChild(s); setTimeout(()=>s.remove(), 950); }
    document.body.style.setProperty('--afc', v2 ? 'rgba(150,80,255,.5)' : 'rgba(255,90,0,.45)');
    document.body.classList.remove('awkFlash'); void document.body.offsetWidth; document.body.classList.add('awkFlash'); setTimeout(()=>document.body.classList.remove('awkFlash'), 850);
  });

  App.awaken={ MUL };
})();
