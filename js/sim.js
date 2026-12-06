'use strict';
/* sim.js — 밸런싱 시뮬레이션 (헤드리스 실행기 · 지표 수집 · 보존 법칙 검사 · 통계)   ← docs/balance 7장 구조의 최소판
 *  · 전투는 combat.js 엔진을 '자기 인스턴스'로 만들어 돌림 → 게임 화면·진행(골드·스테이지)·소리와 상관없음 (헤드리스)
 *  · 지표는 전투 이벤트만 보고 계산 (엔진 내부를 몰라도 됨 — 이벤트 계약: combat.js 첫머리)
 *  · 같은 setup + 같은 시드 = 같은 결과. 결과에는 시드와 데이터 지문(dataHash)이 남음
 *
 *  쓰는 법 (콘솔 · 개발 도구):
 *   const setup = App.sim.setup({ allies:[{job:'knight', tier:2, slot:4}, …], level:3 })   // level = enemies.js 레벨 번호(0부터)
 *   App.sim.run(setup, 1234)                    → 한 판 결과 { seed, win, timeout, time, units:[유닛별 지표], team, invariants }
 *   App.sim.runMany(setup, {count:400, base:1}) → { n, win:{p, lo, hi}, time:{mean, lo, hi}, units:{평균 지표}, invalid, dataHash }
 *   App.sim.deterministic(setup, seed)          → 같은 시드로 두 번 돌려 결과가 완전히 같은지
 *   App.sim.stats.wilson(k, n) · bootstrap(xs) · diffWilson(k1,n1,k2,n2) · sampleSize(halfWidth)
 *   App.sim.tagCheck() → 태그와 스탯 경향이 어긋난 것 목록 [{id, tags, tag, key, value, band}] (빈 배열 = 모두 일치 · 기준 data/balance-targets.js tagBands)
 *   S1 허수아비: App.sim.dummyRun(job, {tier, T}) · manaRate(job) 초당 마나 · manaFor(job, 횟수, {T:30}) 목표 횟수가 되는 최대 마나 · castsIn(job, 최대 마나)
 *
 *  유닛 지표 (docs/balance 4.1 정의 — 이름이 같으면 계산법도 항상 같음):
 *   dmgDealt 실제로 깎은 체력(넘친 피해 제외, 소환수 몫은 시전자에게도 summonDealt로) · overkill · dmgTaken 실제로 잃은 체력 · mitigated 방어로 줄인 양
 *   guardTaken 대신 맞은 양 · healDone 유효 회복(과잉 제외) · overheal · ccStun 기절 건 시간 · ccSlow 둔화 건 시간×강도 · buffDealt 내 공격력 버프 덕에 남이 늘린 피해
 *   kills · casts · firstCast · survival 생존 시간 · splashDealt 광역(주변 피해) · abilityDealt {어빌리티 id: 피해}
 *  보존 법칙 (매 판 자동 — 하나라도 깨지면 그 판은 invalid, 지표 수집 버그 신호):
 *   ① 편마다: 실제로 잃은 체력 합 = 시작 체력 합 + 회복 합 − 끝 체력 합   ② 모든 피해·회복에 출처(src)가 있음   ③ 버프 귀속 합 ≤ 피해 합
 *  필요: App.combat.create · App.stats · App.units · App.enemies(LEVELS) · App.Rng */
(()=>{
  const DT=1/60;
  // ---------- 통계 (순수 함수) ----------
  const stats={
    // 비율의 95% Wilson 구간
    wilson(k, n, z=1.96){ if(!n) return {p:0, lo:0, hi:0, n}; const p=k/n, d=1+z*z/n, c=p+z*z/(2*n), h=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n)); return {p, lo:Math.max(0,(c-h)/d), hi:Math.min(1,(c+h)/d), n}; },
    // 두 비율의 차이 구간 (Newcombe 방식: 각 Wilson 구간으로) — 0을 포함하면 '차이 없음'
    diffWilson(k1,n1,k2,n2){ const a=stats.wilson(k1,n1), b=stats.wilson(k2,n2), d=a.p-b.p;
      return {d, lo:d-Math.sqrt((a.p-a.lo)**2+(b.hi-b.p)**2), hi:d+Math.sqrt((a.hi-a.p)**2+(b.p-b.lo)**2)}; },
    mean:xs=>xs.length ? xs.reduce((a,b)=>a+b,0)/xs.length : 0,
    // 평균의 부트스트랩 95% 구간 (재표본 R번 — 재현되도록 고정 시드)
    bootstrap(xs, R=1000, seed=7){ if(xs.length<2) return {mean:stats.mean(xs), lo:stats.mean(xs), hi:stats.mean(xs)}; const rng=App.Rng.create(seed), ms=[];
      for(let r=0;r<R;r++){ let s=0; for(let i=0;i<xs.length;i++) s+=xs[rng.int(xs.length)]; ms.push(s/xs.length); } ms.sort((a,b)=>a-b);
      return {mean:stats.mean(xs), lo:ms[Math.floor(R*0.025)], hi:ms[Math.floor(R*0.975)]}; },
    // 승률을 ±halfWidth로 재려면 몇 판 (최악 p=0.5 기준)
    sampleSize:(halfWidth, z=1.96)=>Math.ceil(z*z*0.25/(halfWidth*halfWidth)),
    // 다중 비교 보정 (Benjamini–Hochberg): p값 목록 → 유의한지 목록
    bh(ps, q=0.05){ const idx=ps.map((p,i)=>[p,i]).sort((a,b)=>a[0]-b[0]); let k=-1; idx.forEach(([p],r)=>{ if(p<=q*(r+1)/ps.length) k=r; }); const out=ps.map(()=>false); for(let r=0;r<=k;r++) out[idx[r][1]]=true; return out; },
  };

  // ---------- 데이터 지문 (어떤 수치로 낸 결과인지) ----------
  function dataHash(){ const D=App.units.data(); return App.Rng.hash(JSON.stringify({jobs:D.jobs, enemies:D.enemies, summons:D.summons, rules:D.rules, abilities:D.abilities})).toString(16); }

  // ---------- setup 만들기 ----------
  //  allies: [{job, tier, slot | c,r, enh, abilities}] (job만 써도 됨 — 직군은 데이터에서 찾음)
  //  enemies: [{k, col, row, w, scale}] 또는 level: 레벨 번호 (enemies.js LEVELS의 배치·배율 그대로)
  function setup(o){
    const dims=o.dims || (App.battle ? App.battle.dims() : {cols:11, rows:5, ally:11});
    const allies=(o.allies||[]).map((a,i)=>{ const J=App.units.job(a.job || a.type); if(!J) throw new Error('없는 직업: '+(a.job||a.type));
      return { type:J.type, job:J.isBase?null:J.id, tier:a.tier||J.tier, awk:a.awk||0, /* 단계 = 전직 차수 (생략하면 직업의 차수) */ enh:a.enh||[], slot:a.slot, c:a.c, r:a.r, abilities:a.abilities, statsOverride:a.statsOverride, uid:a.uid ?? (9000+i) }; });
    let enemies=o.enemies, waves=o.waves, waveGap=o.waveGap;
    if(!enemies && o.level!=null){ const L=App.enemies.LEVELS[o.level]; if(!L) throw new Error('없는 레벨: '+o.level);
      const W=App.enemies.wavesOf(o.level, {cols:dims.cols, scale:o.scale}); enemies=W[0]; waves=W.slice(1); waveGap=L.gap; } // 레벨의 웨이브 그대로 (enemies.js)
    return { dims, allies, enemies:enemies||[], waves:waves||[], waveGap, seed:o.seed };
  }

  // ---------- 한 판 ----------
  function run(setupObj, seed, opt={}){
    const H={}; const on=(ev,fn)=>{ (H[ev]=H[ev]||[]).push(fn); };
    const emit=(ev,d)=>{ const l=H[ev]; if(l) for(const fn of l) fn(d); };
    const eng=App.combat.create({emit});
    // ---- 지표 수집 (이벤트만 봄) ----
    const U=new Map(); // fighter id → 지표
    const side={ally:{start:0, heal:0, lost:0}, enemy:{start:0, heal:0, lost:0}};
    const inv={noSrc:0, buffOver:0};
    let totalLost=0, totalBuff=0;
    const row=f=>{ let r=U.get(f.id); if(!r){ r={id:f.id, side:f.side, name:f.name, job:f.ref.job||f.ref.type||f.ref.k||f.ref.summon, type:f.ref.type||null, tier:f.ref.tier||null, summon:!!f.ref.summon,
        owner:f.owner?f.owner.id:null, dmgDealt:0, overkill:0, dmgTaken:0, mitigated:0, guardTaken:0, healDone:0, overheal:0, ccStun:0, ccSlow:0, buffDealt:0, kills:0, casts:0, firstCast:null,
        survival:0, splashDealt:0, summonDealt:0, abilityDealt:{}, hitsDealt:0, startHp:f.maxHp}; U.set(f.id, r); side[f.side].start+=f.maxHp; } return r; };
    on('combat:start', ({fighters})=>fighters.forEach(row));
    on('combat:spawn', ({f})=>row(f));
    on('combat:hit', d=>{
      if(!d.src) inv.noSrc++;
      const s=d.src ? row(d.src) : null, t=row(d.dst);
      t.dmgTaken+=d.lost; if(d.guard) t.guardTaken+=d.lost; else t.mitigated+=d.mitigated||0;
      side[d.dst.side].lost+=d.lost; totalLost+=d.lost;
      if(s){ s.dmgDealt+=d.lost; s.overkill+=d.overkill||0; s.hitsDealt++; if(d.splash && !d.guard) s.splashDealt+=d.lost;
        if(d.ability) s.abilityDealt[d.ability]=(s.abilityDealt[d.ability]||0)+d.lost;
        if(d.src.owner){ const o=row(d.src.owner); o.summonDealt+=d.lost; } }
      if(d.buffParts) for(const [b, amt] of d.buffParts){ row(b).buffDealt+=amt; totalBuff+=amt; }
    });
    on('combat:heal', d=>{ if(!d.src) inv.noSrc++; const t=row(d.dst); side[d.dst.side].heal+=d.amt; if(d.src){ const s=row(d.src); s.healDone+=d.amt; s.overheal+=d.overheal||0; } });
    on('combat:status', d=>{ if(!d.on || !d.src) return; const s=row(d.src);
      if(d.key==='stun') s.ccStun+=d.dur||0; else if(d.key==='slow') s.ccSlow+=(d.dur||0)*(1-(d.mul??1)); });
    on('combat:cast', ({f, t})=>{ const r=row(f); r.casts++; if(r.firstCast==null) r.firstCast=t; });
    on('combat:death', ({f, by})=>{ if(by){ const k=by.owner || by; row(k).kills++; } });
    let endInfo=null; on('combat:end', d=>{ endInfo=d; });

    const sObj={...setupObj, seed};
    if(!eng.start(sObj)) return { seed, invalid:true, reason:'전투를 시작할 수 없음 (아군·적 중 한쪽이 없음)' };
    const maxSteps=Math.ceil(((opt.maxTime ?? eng.state().limit)+5)/DT); // (웨이브가 많으면 제한 시간도 김) // opt.maxTime: 실험용으로 이 시간에서 멈춤
    let n=0; while(eng.running() && n<maxSteps && !(opt.maxTime!=null && eng.state().t>=opt.maxTime)){ eng.step(DT); n++; }
    if(opt.inspect) opt.inspect(eng.state()); // 실험용: 끝난 상태 들여다보기 (예: 남은 마나)
    const S=eng.state();
    // 생존 시간 · 끝 체력
    const endHp={ally:0, enemy:0};
    for(const f of S.fs){ const r=row(f); r.survival=(f.alive ? S.t : (f.deathT ?? S.t)) - (f.spawnT||0); r.endHp=Math.max(0, f.hp); endHp[f.side]+=Math.max(0, f.hp); }
    // ---- 보존 법칙 ----
    const errs=[];
    for(const k of ['ally','enemy']){ const x=side[k], expect=x.start+x.heal-endHp[k]; if(Math.abs(expect-x.lost)>1+1e-6*x.start) errs.push(`${k}: 잃은 체력 ${x.lost.toFixed(1)} ≠ 시작+회복−끝 ${expect.toFixed(1)}`); }
    if(inv.noSrc) errs.push(`출처 없는 피해·회복 ${inv.noSrc}건`);
    if(totalBuff>totalLost+1e-6) errs.push(`버프 귀속(${totalBuff.toFixed(1)}) > 전체 피해(${totalLost.toFixed(1)})`);
    const units=[...U.values()];
    const allies=units.filter(u=>u.side==='ally' && !u.summon);
    const team={ dmgDealt:allies.reduce((a,u)=>a+u.dmgDealt+u.summonDealt,0), dmgTaken:allies.reduce((a,u)=>a+u.dmgTaken,0), healDone:allies.reduce((a,u)=>a+u.healDone,0) };
    const startAlly=allies.reduce((a,u)=>a+u.startHp,0), endAlly=allies.reduce((a,u)=>a+(u.endHp||0),0);
    return { seed, win:!!(endInfo && endInfo.win), timeout:!!(endInfo && endInfo.timeout), time:S.t, pending:endInfo ? endInfo.pending||0 : 0, wavesLeft:endInfo ? endInfo.wavesLeft||0 : 0, remainHpPct: endInfo && endInfo.win && startAlly ? endAlly/startAlly : 0,
      units, team, invariants:{ok:!errs.length, errors:errs} };
  }

  // ---------- 여러 판 ----------
  function runMany(setupObj, opt={}){
    const count=opt.count||200, base=opt.base??1, results=[];
    for(let i=0;i<count;i++) results.push(run(setupObj, (base+i)>>>0));
    const valid=results.filter(r=>!r.invalid && r.invariants.ok);
    const wins=valid.filter(r=>r.win).length;
    // 아군 유닛(자리 순서)별 평균 지표
    const byKey=new Map();
    for(const r of valid) r.units.filter(u=>u.side==='ally' && !u.summon).forEach((u,i)=>{ const k=i+':'+u.job; const a=byKey.get(k)||[]; a.push(u); byKey.set(k,a); });
    const M=['dmgDealt','summonDealt','dmgTaken','mitigated','guardTaken','healDone','overheal','ccStun','ccSlow','buffDealt','kills','casts','survival','splashDealt'];
    const units=[...byKey.entries()].map(([k, us])=>{ const o={slot:+k.split(':')[0], job:k.split(':')[1], n:us.length};
      for(const m of M) o[m]=stats.mean(us.map(u=>u[m])); const fc=us.map(u=>u.firstCast).filter(x=>x!=null); o.firstCast=fc.length?stats.mean(fc):null; o.castRate=fc.length/us.length; return o; });
    return { n:valid.length, invalid:results.length-valid.length, invalidSamples:results.filter(r=>r.invalid || !r.invariants.ok).slice(0,3).map(r=>({seed:r.seed, why:r.reason||r.invariants.errors})),
      win:stats.wilson(wins, valid.length), timeoutRate:valid.filter(r=>r.timeout).length/(valid.length||1),
      time:stats.bootstrap(valid.map(r=>r.time)), remainHpPct:stats.bootstrap(valid.filter(r=>r.win).map(r=>r.remainHpPct)),
      units, dataHash:dataHash(), seeds:{base, count} };
  }

  // ---------- 결정성 ----------
  function deterministic(setupObj, seed=1){
    const strip=r=>JSON.stringify({w:r.win, t:r.time, u:r.units.map(u=>[u.id,u.dmgDealt,u.dmgTaken,u.healDone,u.kills,u.casts,u.survival])});
    return strip(run(setupObj, seed))===strip(run(setupObj, seed));
  }

  // ---------- S1 허수아비 실험 (docs/balance 3장) ----------
  //  유닛 하나를 앞줄에 두고 바로 앞 칸에 죽지 않고 공격도 안 하는 허수아비 → T초 동안 혼자 칠 때의 순수 성능
  //  (화면 밖 입장 없음 · 이동 없음 → 전투 길이·진형과 상관없이 직업끼리 같은 조건)
  function dummySetup(job, o={}){
    const dims=o.dims || (App.battle ? App.battle.dims() : {cols:11, rows:5, ally:11}), r=Math.floor(dims.rows/2), c=Math.min(dims.ally, 5)-1; // 시전자는 왼쪽 5열째, 허수아비는 바로 오른쪽 칸
    return setup({ dims, allies:[{job, tier:o.tier, c, r, statsOverride:o.statsOverride}], /* tier 생략 = 직업의 단계 */
      enemies:[{ k:'goblin', col:c+1, row:r, w:1, noEnter:true, abilities:[], stats:{hp:1e9, atk:0, def:o.def||0, aspd:0.0001, range:1, mana:0} }] });
  }
  function dummyRun(job, o={}){ const T=o.T||30; return run(dummySetup(job, o), o.seed??1, {maxTime:T, inspect:o.inspect}); }
  // 마나 획득 속도 (초당): 마나를 다 못 채우게(최대 마나 아주 큼) T초 동안 친 뒤 모인 마나 / T — 시드 여러 개 평균 (시작 공격 지연이 무작위)
  function manaRate(job, o={}){
    const T=o.T||30, seeds=o.seeds||5; let sum=0;
    for(let s=1;s<=seeds;s++){ let m=0; dummyRun(job, {...o, T, seed:s, statsOverride:{mana:99999}, inspect:S=>{ const f=S.fs.find(x=>x.side==='ally'); m=f ? f.mana : 0; }}); sum+=m/T; }
    return sum/seeds;
  }
  // 목표 '전투당 사용 횟수'가 되는 최대 마나: 기준 전투 T초에 n번 → 한 번 주기 T/n = 채우는 시간(최대 마나 / 속도) + 쓴 뒤 잠금(manaLock)
  //  최대 마나 = 속도 × (T/n − 잠금), step 단위로 내림.  mana 어빌리티가 없는 직업은 null
  function manaFor(job, casts, o={}){
    const J=App.units.job(job); if(!J) return null;
    const hasMana=J.abilities.some(id=>{ const a=App.abilities && App.abilities.get(id); return a && a.usesMana; }); if(!hasMana) return null;
    const T=o.T||30, lock=App.combat.cfg.manaLock, step=o.step||5, r=manaRate(job, o);
    const raw=r*(T/casts - lock);
    return { job, rate:+r.toFixed(2), raw:+raw.toFixed(1), mana:Math.max(step, Math.floor(raw/step)*step) }; // 내림: 기준 전투 안에 목표 횟수를 확실히 채우게
  }
  // 확인: 그 최대 마나로 허수아비 T초 동안 실제 사용 횟수 (시드 평균)
  function castsIn(job, mana, o={}){ const seeds=o.seeds||5; let c=0; for(let s=1;s<=seeds;s++){ const r=dummyRun(job, {...o, seed:s, statsOverride:{mana}}); const u=r.units.find(x=>x.side==='ally' && !x.summon); c+=u ? u.casts : 0; } return c/seeds; }

  // ---- 직군 태그 ↔ 스탯 경향 검사 (docs/design/13-tags.md) ----
  function tagCheck(){
    const B=(App.data.balanceTargets||{}).tagBands; if(!B) return [{error:'balance-targets.js에 tagBands가 없음'}];
    const D=App.units.data(), out=[], dps=s=>(s.atk||0)*(s.aspd||0);
    const judge=(id, tags, s, ref, bands)=>{
      if(!tags.length){ out.push({id, tags:'', tag:'-', key:'tags', value:0, band:'태그 없음'}); return; }
      const v={ ...s, hpRel:s.hp/ref.hp, dpsRel:dps(s)/dps(ref) };
      for(const [key, band] of Object.entries(bands)){ if(!key.split('+').every(t=>tags.includes(t))) continue;
        for(const [k, [lo, hi]] of Object.entries(band)){ const x=v[k]||0; if(x<lo-1e-9 || x>hi+1e-9) out.push({id, tags:tags.join(','), tag:key, key:k, value:+x.toFixed(3), band:[lo, hi]}); } }
    };
    for(const j of App.units.jobs()) judge(j.id, j.tags, j.stats, D.tiers[j.tier], B.ally);
    for(const S of App.units.summons()) for(const t of [1,2,3]) judge(S.id+'@'+t, S.tags, S.statsAt(t), D.tiers[t], B.ally);
    const goblin=App.units.enemy('goblin').stats, orc=App.units.enemy('orcboss').stats;
    for(const e of App.units.enemies()) judge(e.id, e.tags, e.stats, e.epic ? orc : goblin, B.enemy);
    return out;
  }
  App.sim={ setup, run, runMany, deterministic, stats, dataHash, dummySetup, dummyRun, manaRate, manaFor, castsIn, tagCheck };
})();
