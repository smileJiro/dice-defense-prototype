'use strict';
/* sim-bot.js — 밸런싱 S10 '소환만 하는 봇' (docs/balance/README.md · targets.md 2장 PvE 목표의 기준)
 *  화면 없이 한 판(3라운드 · 전투 18번)을 흉내 냄 — 실제 게임 흐름과 같은 규칙만 씀:
 *   · 골드: 시작 START_GOLD · 전투마다 이기든 지든 +STAGE_GOLD (game.js) · 소환 COST.summon (상점·강화 주사위는 안 씀)
 *   · 소환: 보드 칸 수 비율대로 직군이 나옴 (좌표 주사위 = 36칸 중 무작위 한 칸), 진형이 가득 차면 소환하지 않음
 *   · 같은 유닛 3마리 → 다음 차수로 전직 (직업은 두 갈래 중 무작위), 3차가 마지막 (battle.js · promote.js 규칙)
 *   · 배치: 전사 → 성직자 → 궁수 → 마법사 순으로 앞열부터 (앞열 = 적과 맞닿은 열)
 *   · 진 전투: 기지 체력 −(남은 적 수, 최소 1) — 0이 되면 그 판은 끝 (완주 실패)
 *  골드가 승패와 상관없이 들어오므로 레벨마다 봇 팀은 앞 전투 결과와 무관 → 레벨별 배율을 따로 맞출 수 있음
 *  제공: App.sim.bot = { teams(o) 레벨마다 봇 팀 목록, play(o) 판 결과 모음 }
 *  필요: App.sim · App.units · App.enemies · App.game(COST 등, 없으면 기본값) · App.board(칸 수, 없으면 직군 균등) · App.Rng */
(()=>{
  const ORDER=['war','cler','arch','mage']; // 배치 우선순위 (앞열부터)

  function cfg(){
    const G=App.game || {};
    return { cost:(G.COST && G.COST.summon) || 3, startGold:10, stageGold:10, baseHp:20,
      levels:App.enemies.LEVELS.map((L,i)=>i), dims:(App.battle && App.battle.dims()) || {cols:8, rows:5, ally:5} };
  }
  // 보드 칸 수 비율로 직군 뽑기
  function classPicker(rng){
    const n=(App.board && App.board.counts) ? App.board.counts() : {war:9, mage:9, arch:9, cler:9};
    const keys=Object.keys(n).filter(k=>n[k]>0), tot=keys.reduce((a,k)=>a+n[k],0);
    return ()=>{ let x=rng.next()*tot; for(const k of keys){ x-=n[k]; if(x<0) return k; } return keys[keys.length-1]; };
  }
  // 합성: 같은 (직군·직업·단계) 3마리 → 다음 차수 (직업은 두 갈래 중 무작위)
  function merge(units, rng){
    for(let again=true; again;){
      again=false; const g={};
      for(const u of units){ if(u.tier>=3) continue; const k=u.type+'|'+(u.job||'')+'|'+u.tier; (g[k]=g[k]||[]).push(u); }
      for(const k in g){ const a=g[k]; if(a.length<3) continue;
        const [keep, ...rest]=a.slice(0,3); for(const r of rest) units.splice(units.indexOf(r),1);
        const kids=App.units.children(keep.type, keep.job); keep.tier++; const next=kids.length ? kids[rng.int(kids.length)] : null; if(next) keep.job=typeof next==='string' ? next : next.id; // children() = 직업 ID 목록
        again=true; break; }
    }
  }
  // 앞열(ally-1)부터, 가운데 줄부터 채움
  function place(units, dims){
    const rows=[...Array(dims.rows).keys()].sort((a,b)=>Math.abs(a-(dims.rows-1)/2)-Math.abs(b-(dims.rows-1)/2));
    const slots=[]; for(let c=dims.ally-1;c>=0;c--) for(const r of rows) slots.push(r*dims.ally+c);
    const sorted=[...units].sort((a,b)=>ORDER.indexOf(a.type)-ORDER.indexOf(b.type) || b.tier-a.tier);
    return sorted.map((u,i)=>({job:u.job||u.type, tier:u.tier, slot:slots[i]}));
  }
  // 레벨마다 봇 팀 (seed 하나 = 한 판). 반환: [레벨][판] = allies 배열
  function teams(o={}){
    const C=cfg(), runs=o.runs||100, base=o.seed||11000, out=C.levels.map(()=>[]), max=C.dims.ally*C.dims.rows;
    for(let s=0;s<runs;s++){
      const rng=App.Rng.create(base+s), pickClass=classPicker(rng), units=[]; let gold=C.startGold;
      for(const lv of C.levels){
        while(gold>=C.cost && units.length<max){ gold-=C.cost; units.push({type:pickClass(), job:null, tier:1}); merge(units, rng); }
        out[lv].push(place(units, C.dims));
        gold+=C.stageGold;
      }
    }
    return out;
  }
  // 판 결과: 레벨별 승률(기지 체력과 상관없이 모두 싸움) · 완주율(기지 체력 규칙 적용) · 전투 시간
  function play(o={}){
    const C=cfg(), T=o.teams||teams(o), runs=T[0].length, base=(o.seed||11000)+50000;
    const lv=C.levels.map(()=>({win:0, n:0, time:0, timeout:0, left:0}));
    const hp=Array(runs).fill(C.baseHp), alive=Array(runs).fill(true);
    for(const i of C.levels){
      for(let s=0;s<runs;s++){
        const r=App.sim.run(App.sim.setup({allies:T[i][s], level:i}), base+i*1000+s);
        const L=lv[i]; L.n++; L.time+=r.time; if(r.timeout) L.timeout++;
        if(r.win) L.win++;
        else { const left=r.units.filter(u=>u.side==='enemy' && !u.summon && u.endHp>0).length; L.left+=left; if(alive[s]){ hp[s]-=Math.max(1,left); if(hp[s]<=0) alive[s]=false; } }
      }
    }
    return { runs, levels:lv.map((L,i)=>({lv:i, round:App.enemies.LEVELS[i].round, boss:!!App.enemies.LEVELS[i].boss, win:L.win/L.n, time:L.time/L.n, timeout:L.timeout/L.n, left:L.left/L.n})),
      clear:alive.filter(Boolean).length/runs, hpLeft:hp.filter(h=>h>0).reduce((a,b)=>a+b,0)/Math.max(1,alive.filter(Boolean).length) };
  }
  App.sim=App.sim||{}; App.sim.bot={ teams, play, merge, place };
})();
