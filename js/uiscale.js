'use strict';
/* uiscale.js — 화면 전체 배율 (브라우저 배율 100%에서도 화면 전체가 한눈에 들어오게)
 *  · 기준 화면(배율 적용 전 px)이 창에 꼭 맞도록 <html>에 CSS zoom을 줌
 *    높이는 DESIGN_H, 너비는 MIN_W까지 좁아져도 배치가 깨지지 않음 (전투 화면·보드가 남는 너비를 나눠 씀)
 *    → 배율 = min(창 너비 / MIN_W, 창 높이 / DESIGN_H). 예) 1920×960 창 → 약 0.74배
 *  · 창이 아주 작아도 잘리지 않게 MIN을 낮게 둠 (브라우저 배율을 바꿔도 창 크기가 바뀐 것과 같아 화면 전체가 맞춰짐)
 *  · 설정 '화면 배율 (%, 0=자동)'으로 직접 정할 수도 있음
 *  · CSS에서 쓰는 변수: --uiz (현재 배율). 화면 높이는 calc(100vh / var(--uiz))로 맞춤
 *  · 다른 모듈은 마우스 좌표·getBoundingClientRect 값을 style에 쓸 때 App.local(v)로 나눔
 *  보냄: ui:scale {z}     제공: App.uiZ() (core.js의 기본값 1을 바꿔 끼움)
 *  ※ core.js 바로 다음에 불러와야 처음 그릴 때부터 배율이 맞음 */
(()=>{
  const MIN_W=2200, DESIGN_H=1290, MIN=0.25, MAX=1.5;
  const pct=App.setting({key:'uiScale', label:'화면 배율', unit:'%', hint:'0 = 창 크기에 맞춰 자동. 글씨가 작으면 숫자를 올려 보세요', group:'화면', min:0, max:150, step:5, def:0, numMax:300});
  let z=1;
  function calc(){
    const p=pct();
    return p>0 ? p/100 : App.clamp(Math.min(innerWidth/MIN_W, innerHeight/DESIGN_H), MIN, MAX);
  }
  let busy=false;
  function apply(force){
    const nz=Math.round(calc()*1000)/1000;
    if(!force && nz===z) return;
    z=nz;
    const r=document.documentElement; r.style.zoom=z; r.style.setProperty('--uiz', z);
    App.emit('ui:scale', {z});
    if(!busy){ busy=true; dispatchEvent(new Event('resize')); busy=false; } // 캔버스·그리드가 새 크기로 다시 맞추도록
  }
  App.uiZ=()=>z;
  apply(true);
  addEventListener('resize', ()=>{ if(!busy) apply(false); });
  App.on('settings:changed', ({key})=>{ if(key==='uiScale') apply(true); });
})();
