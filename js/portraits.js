'use strict';
/* portraits.js — 직업별 초상화 (전투 화면 캐릭터에만 사용, 소환 보드는 직군 아이콘 그대로)
 *  그림 경로는 데이터(data/units.js jobs[].img). 그림: art/px/portraits/<id>.png — 픽셀 스프라이트의 대기 동작에서 잘라 낸 흉상 (64×64, 보스 128×128)
 *  다시 만들기: pixel-art/pipeline/portraits.py
 *  제공: App.portrait(type, job) → 이미지 경로 (job이 없으면 기본 직군 그림, 그림이 없으면 null)
 *  이 파일을 빼면 전투 화면도 아이콘으로 표시됨
 *  필요: App.units (units.js) */
(()=>{
  // 픽셀 초상화(art/px/portraits — 스프라이트에서 잘라 낸 흉상)는 어디서 보이든 또렷하게 (부드러운 확대 금지)
  App.injectCSS(`img[src*="art/px/"]{image-rendering:pixelated}`);
  App.portrait=(type, job)=>{
    const J=(job && App.units.job(job)) || App.units.job(type);
    return J ? J.img : null;
  };
  // 미리 불러 두기 (처음 출전·승급 때 깜빡임 방지)
  App.onBoot(()=>{ for(const J of App.units.jobs()) if(J.img){ const im=new Image(); im.src=J.img; } });
})();
