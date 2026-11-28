'use strict';
/* stats.js — 유닛 능력치 계산 (툴팁 표시와 전투 엔진 combat.js가 같이 씀)
 *  아군 = 직업 1성 능력치(data/units.js jobs[].stats) × 성급 배율(rules.starMul, rules.starStats에만) → 강화 효과(rules.enh) → 훅(unit:stats)
 *  적군 = data/units.js enemies[].stats (스테이지 배율은 combat.js가 곱함)
 *  수치는 data/units.js 또는 게임 안의 밸런스 편집기에서 고침 — 이 파일에는 수치가 없음
 *  제공: App.stats = { ally(u), enemy(key), base(u) }
 *  필요: App.units (units.js) */
(()=>{
  const KEYS=['hp','atk','def','aspd','range','heal','mana']; // mana = 최대 마나 (성급 배율 안 곱함)
  // 직업 + 성급만 반영한 값 (강화·훅 전) — 툴팁에서 '보정으로 오른 값' 표시 기준
  function base(u){
    const J=App.units.job(u.job || u.type); if(!J) return null;
    const R=App.units.rules(), sm=R.starMul[u.star||1] ?? 1, s={};
    for(const k of KEYS) s[k]=J.stats[k] || 0;
    for(const k of R.starStats) if(s[k]) s[k]*=sm;
    s.role=J.role;
    return s;
  }
  function ally(u){
    const s=base(u); if(!s) return null;
    const R=App.units.rules();
    for(const k of (u.enh||[])){ const e=R.enh[k]; if(!e) continue;
      if(e.mul) for(const m in e.mul) if(m in s) s[m]*=e.mul[m];
      if(e.add) for(const a in e.add) if(a in s) s[a]+=e.add[a]; }
    s.range=Math.max(1,s.range); s.def=Math.max(0,s.def);
    const h=App.hooks ? App.hooks.run('unit:stats', s, {u}) : s; // 유물 등이 능력치를 바꾸는 자리 (훅)
    h.dps=h.atk*h.aspd;
    return h;
  }
  function enemy(key){ const E=App.units.enemy(key); if(!E) return null; const d=E.d;
    return {...d, ...E.stats, w:E.w, h:E.h, epic:E.epic, dps:(E.stats.atk||0)*(E.stats.aspd||0)}; }
  App.stats={ ally, enemy, base };
})();
