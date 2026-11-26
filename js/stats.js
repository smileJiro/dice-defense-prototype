'use strict';
/* stats.js — 유닛 능력치 계산 (임시 수치 · 툴팁 표시와 전투 엔진 combat.js가 같이 씀)
 *  아군 = 직군 기본값 × 성급 배율 × 직업 보정 + 강화 효과
 *  적군 = enemies.js의 ENEMIES 표 값
 *  제공: App.stats = { ally(u), enemy(key), STAR_MUL, BASE, JOB_MOD }
 *  수치는 아래 표만 고치면 됨 */
(()=>{
  // 1성 기본값. aspd = 초당 공격 횟수, range = 칸 수, heal = 회복량(성직자 계열)
  const BASE={
    war: {hp:600, atk:45, def:20, aspd:1.0, range:1, role:'근접'},
    mage:{hp:320, atk:70, def:6,  aspd:0.7, range:3, role:'마법 · 광역'},
    arch:{hp:380, atk:55, def:8,  aspd:1.2, range:4, role:'원거리'},
    cler:{hp:420, atk:25, def:12, aspd:0.8, range:3, role:'지원 · 회복', heal:40},
  };
  const STAR_MUL={1:1, 2:1.8, 3:3.2}; // 체력·공격·회복에 곱함
  // 직업 보정: 곱하기(hp, atk, aspd, heal) / 더하기(def, range). role은 덮어씀
  const JOB_MOD={
    knight:{hp:1.3, def:+15, atk:0.9, role:'탱커'},          berserker:{atk:1.35, aspd:1.15, def:-6, role:'근접 딜러'},
    paladin:{hp:1.4, def:+25, heal:30, role:'탱커 · 회복'},   guardian:{hp:1.7, def:+35, atk:0.7, role:'탱커 · 보호'},
    swordsaint:{atk:1.5, aspd:1.5, role:'근접 딜러'},          warlord:{atk:1.3, hp:1.2, role:'근접 · 아군 강화'},
    pyro:{atk:1.25, role:'마법 · 광역 화염'},                 frost:{atk:1.05, role:'마법 · 둔화'},
    archmage:{atk:1.7, range:+1, role:'마법 · 대폭발'},       inferno:{atk:1.45, aspd:1.1, role:'마법 · 지속 화상'},
    frostlord:{atk:1.35, role:'마법 · 광역 빙결'},            chrono:{atk:1.1, aspd:1.2, role:'마법 · 행동 지연'},
    sniper:{atk:1.5, aspd:0.7, range:+2, role:'원거리 · 저격'}, ranger:{atk:0.9, aspd:1.6, role:'원거리 · 연사'},
    hawkeye:{atk:2.0, aspd:0.7, range:+3, role:'원거리 · 치명타'}, shadow:{atk:1.6, range:+2, role:'원거리 · 후열 우선'},
    storm:{atk:1.0, aspd:2.0, role:'원거리 · 다중 사격'},     arbalest:{atk:1.5, aspd:1.2, role:'원거리 · 관통'},
    healer:{heal:1.6, role:'지원 · 회복'},                    judge:{atk:1.8, role:'지원 · 신성 공격'},
    archbishop:{heal:2.2, range:+1, role:'지원 · 광역 회복'}, lifebinder:{heal:1.7, role:'지원 · 부활'},
    crusader:{atk:2.0, hp:1.5, def:+12, range:-2, role:'근접 · 신성 공격'}, exorcist:{atk:1.6, role:'지원 · 강화 해제'},
  };
  // 강화(enhance.js 키) → 효과
  const ENH={ atk:{atk:1.3}, hp:{hp:1.5}, spd:{aspd:1.3}, armor:{def:+5} };

  function ally(u){
    const b=BASE[u.type]; if(!b) return null;
    const sm=STAR_MUL[u.star||1]||1, s={...b, hp:b.hp*sm, atk:b.atk*sm, heal:b.heal?b.heal*sm:0};
    const mods=[u.job && JOB_MOD[u.job], ...(u.enh||[]).map(k=>ENH[k])].filter(Boolean);
    for(const m of mods){
      for(const k of ['hp','atk','aspd']) if(m[k]) s[k]*=m[k];
      if(m.heal){ s.heal = s.heal ? s.heal*m.heal : (m.heal>5 ? m.heal*sm : 0); } // 회복 없는 직군에 회복 부여(값)는 그대로, 배율은 곱함
      for(const k of ['def','range']) if(m[k]) s[k]+=m[k];
      if(m.role) s.role=m.role;
    }
    s.range=Math.max(1,s.range); s.def=Math.max(0,s.def);
    const h=App.hooks ? App.hooks.run('unit:stats', s, {u}) : s; // 유물 등이 능력치를 바꾸는 자리 (훅)
    h.dps=h.atk*h.aspd;
    return h;
  }
  function enemy(key){ const e=App.enemies && App.enemies.ENEMIES[key]; if(!e) return null; return {...e, dps:(e.atk||0)*(e.aspd||0)}; }
  App.stats={ ally, enemy, STAR_MUL, BASE, JOB_MOD };
})();
