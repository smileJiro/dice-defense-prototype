'use strict';
/* portraits.js — 직업별 초상화 (전투 화면 캐릭터에만 사용, 소환 보드는 직군 아이콘 그대로)
 *  그림: art/{직군}_{직업}.png (192×192). 원본은 프로젝트의 assets/ 아틀라스(직군별 4열×2행)이고,
 *        잘라 낸 파일은 scratchpad의 crop_atlas.ps1로 다시 만들 수 있음
 *        아틀라스 칸 배치: 1행 = 기본, 2차A, 3차A1, 3차A2 / 2행 = (빈칸), 2차B, 3차B1, 3차B2
 *  제공: App.portrait(type, job) → 이미지 경로 (job이 없으면 기본 직군 그림)
 *  이 파일을 빼면 전투 화면도 아이콘으로 표시됨 */
(()=>{
  const BASE='art/';
  const KNOWN={
    war: ['base','knight','paladin','guardian','berserker','swordsaint','warlord'],
    mage:['base','pyro','archmage','inferno','frost','frostlord','chrono'],
    arch:['base','sniper','hawkeye','shadow','ranger','storm','arbalest'],
    cler:['base','healer','archbishop','lifebinder','judge','crusader','exorcist'],
  };
  App.portrait=(type, job)=>{
    const list=KNOWN[type]; if(!list) return null;
    const k = job && list.includes(job) ? job : 'base';
    return `${BASE}${type}_${k}.png`;
  };
  // 미리 불러 두기 (처음 출전·승급 때 깜빡임 방지)
  App.onBoot(()=>{ for(const t in KNOWN) for(const k of KNOWN[t]){ const im=new Image(); im.src=`${BASE}${t}_${k}.png`; } });
})();
