'use strict';
/* portraits.js — 직업별 초상화 (전투 화면 캐릭터에만 사용, 소환 보드는 직군 아이콘 그대로)
 *  그림 경로는 데이터(data/units.js jobs[].img). 그림: art/{직군}_{직업}.png (192×192)
 *  원본은 프로젝트의 assets/ 아틀라스(직군별 4열×2행)이고, 잘라 낸 파일은 scratchpad의 crop_atlas.ps1로 다시 만들 수 있음
 *  제공: App.portrait(type, job) → 이미지 경로 (job이 없으면 기본 직군 그림, 그림이 없으면 null)
 *  이 파일을 빼면 전투 화면도 아이콘으로 표시됨
 *  필요: App.units (units.js) */
(()=>{
  App.portrait=(type, job)=>{
    const J=(job && App.units.job(job)) || App.units.job(type);
    return J ? J.img : null;
  };
  // 미리 불러 두기 (처음 출전·승급 때 깜빡임 방지)
  App.onBoot(()=>{ for(const J of App.units.jobs()) if(J.img){ const im=new Image(); im.src=J.img; } });
})();
