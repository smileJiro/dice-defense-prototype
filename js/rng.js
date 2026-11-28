'use strict';
/* rng.js — 시드 고정 난수 (밸런싱 시뮬레이션의 재현성: 같은 시드 = 같은 결과)
 *  전투 안의 모든 무작위(시작 공격 지연 · 치명타 · 확률 발동)는 이 난수만 씀 — Math.random을 직접 쓰지 않음
 *  알고리즘: mulberry32 (32비트 정수 상태, 빠르고 분포가 고름). Unity 쪽도 같은 알고리즘을 쓰면 같은 시드로 같은 수열
 *  제공: App.Rng = { create(seed) → { seed, next() 0~1, int(n) 0~n-1 }, randomSeed(), hash(text) → 32비트 정수 (데이터 지문용) } */
(()=>{
  function create(seed){
    let s=(seed>>>0) || 1;
    const next=()=>{ s=(s+0x6D2B79F5)>>>0; let t=s; t=Math.imul(t^(t>>>15), t|1); t^=t+Math.imul(t^(t>>>7), t|61); return ((t^(t>>>14))>>>0)/4294967296; };
    return { seed:seed>>>0, next, int:n=>Math.floor(next()*n) };
  }
  const randomSeed=()=>(Math.random()*4294967296)>>>0; // 시드를 안 줬을 때만 (게임 플레이) — 결과에는 쓴 시드가 남음
  function hash(text){ let h=0x811c9dc5; for(let i=0;i<text.length;i++){ h^=text.charCodeAt(i); h=Math.imul(h, 0x01000193); } return h>>>0; } // FNV-1a
  App.Rng={ create, randomSeed, hash };
})();
