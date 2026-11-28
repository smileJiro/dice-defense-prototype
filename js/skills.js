'use strict';
/* skills.js — 패시브 실행기 (데이터 주도: data/units.js의 passives를 읽어 전투 중에 실행)
 *  패시브 = { name, desc, on(언제), value, chance, cooldown, once, do:[{effect, target, ...}] }  ← 형식 설명은 data/units.js 맨 위
 *  combat.js가 전투 시점마다 fire(f, on, ctx, api)를 부르고, 매 틱 tick(f, dt, api)를 부름
 *   api = 전투 엔진 기능 { friends(f), foes(f), cellDist(a,b), damage(src,dst,atk), heal(src,dst,amt), addStatus(f,key,v), buff(f,b) }
 *  새 '언제'·'효과'·'대상'은 아래 표에 함수 하나씩 추가하면 됨 (데이터 쪽은 이름만 쓰면 됨)
 *  보냄: combat:skill {src, passive}   (패시브가 발동함 → 연출·딜량 표시가 쓰면 됨)
 *  제공: App.skills = { TRIGGERS, EFFECTS, TARGETS, fire(f, on, ctx, api), tick(f, dt, api), check(passives) → 오류 글 목록 } */
(()=>{
  // 언제 (data의 on)
  const TRIGGERS={
    battleStart:'전투 시작', attack:'기본 공격할 때', hit:'내 공격이 맞았을 때', damaged:'피해를 받았을 때',
    kill:'적을 쓰러뜨렸을 때', allyDeath:'아군이 쓰러졌을 때', death:'내가 쓰러질 때', every:'value초마다', hpBelow:'체력 비율이 value 아래로',
  };
  // 대상 (data의 target) → 전투원 목록
  const TARGETS={
    self:      (f)=>[f],
    target:    (f, ctx)=>ctx.target && ctx.target.alive ? [ctx.target] : [],
    allies:    (f, ctx, e, api)=>api.friends(f),
    alliesNear:(f, ctx, e, api)=>api.friends(f).filter(o=>o!==f && api.cellDist(f,o)<=(e.radius??1)),
    allyLowest:(f, ctx, e, api)=>{ const l=api.friends(f); return l.length ? [l.reduce((a,b)=>b.hp/b.maxHp<a.hp/a.maxHp?b:a)] : []; },
    foes:      (f, ctx, e, api)=>api.foes(f),
    foesNear:  (f, ctx, e, api)=>api.foes(f).filter(o=>api.cellDist(f,o)<=(e.radius??1)),
  };
  // 효과 (data의 effect)
  const EFFECTS={
    buff:  (f, t, e, ctx, api)=>api.buff(t, {stat:e.stat, mul:e.mul??1, add:e.add??0, dur:e.dur||0, src:f}),
    heal:  (f, t, e, ctx, api)=>{ const amt = e.amount ?? (e.ratio!=null ? t.maxHp*e.ratio : (e.dmgRatio!=null ? (ctx.dmg||0)*e.dmgRatio : 0)); if(amt>0) api.heal(f, t, amt); },
    damage:(f, t, e, ctx, api)=>api.damage(f, t, {mul:e.mul??1, impact:e.impact||'hit', fromSkill:true}),
    status:(f, t, e, ctx, api)=>{
      if(e.status==='slow') api.addStatus(t, 'slow', {mul:e.mul??0.7, t:e.dur??1});
      else if(e.status==='burn') api.addStatus(t, 'burn', {dps:f.atk*(e.ratio??0.2), t:e.dur??2, acc:0, src:f}); },
    revive:(f, t, e, ctx)=>{ if(!ctx.dying || t!==f) return; t.hp=Math.max(1, Math.round(t.maxHp*(e.hpRatio??0.3))); ctx.revived=true; },
  };

  function run(f, p, ctx, api){
    for(const e of (p.do||[])){
      const pick=TARGETS[e.target||'self'], fx=EFFECTS[e.effect]; if(!pick || !fx) continue;
      for(const t of pick(f, ctx, e, api)) fx(f, t, e, ctx, api);
    }
    App.emit('combat:skill', {src:f, passive:p});
  }
  function state(f, i){ f.sk=f.sk||[]; return f.sk[i] || (f.sk[i]={cd:0, used:false, t:0, done:false}); }
  // 전투 시점 하나 → 이 전투원의 패시브 중 on이 맞는 것 실행
  function fire(f, on, ctx, api){
    const ps=f.passives; if(!ps || !ps.length) return;
    for(let i=0;i<ps.length;i++){
      const p=ps[i]; if(p.on!==on) continue;
      const s=state(f,i);
      if(on==='hpBelow'){ if(s.done || !(f.hp/f.maxHp < (p.value??0.5))) continue; s.done=true; }
      if(p.once && s.used) continue;
      if(s.cd>0) continue;
      if((p.chance??1)<1 && Math.random()>=p.chance) continue;
      s.used=true; s.cd=p.cooldown||0;
      run(f, p, ctx||{}, api);
    }
  }
  // 매 틱: 재발동 대기 줄이기 · 'every' 주기 발동
  function tick(f, dt, api){
    const ps=f.passives; if(!ps || !ps.length) return;
    for(let i=0;i<ps.length;i++){
      const p=ps[i], s=state(f,i);
      if(s.cd>0) s.cd-=dt;
      if(p.on==='every' && (p.value||0)>0){ s.t+=dt; while(s.t>=p.value){ s.t-=p.value; if(!(p.once && s.used)){ s.used=true; run(f, p, {}, api); } } }
    }
  }
  // 데이터 검사 (밸런스 편집기에서 저장 전에) → 문제 글 목록 (비면 정상)
  function check(list){
    const err=[]; if(!Array.isArray(list)) return ['패시브는 배열([ ... ])이어야 해요'];
    list.forEach((p,i)=>{ const at=`${i+1}번(${p && p.name || '이름 없음'})`;
      if(!p || typeof p!=='object'){ err.push(`${at}: 객체가 아니에요`); return; }
      if(!TRIGGERS[p.on]) err.push(`${at}: on '${p.on}' — 가능: ${Object.keys(TRIGGERS).join(', ')}`);
      if(!Array.isArray(p.do) || !p.do.length) err.push(`${at}: do 효과 목록이 비었어요`);
      else p.do.forEach((e,j)=>{ if(!EFFECTS[e.effect]) err.push(`${at} 효과 ${j+1}: effect '${e.effect}' — 가능: ${Object.keys(EFFECTS).join(', ')}`);
        if(e.target && !TARGETS[e.target]) err.push(`${at} 효과 ${j+1}: target '${e.target}' — 가능: ${Object.keys(TARGETS).join(', ')}`); });
    });
    return err;
  }
  App.skills={ TRIGGERS, EFFECTS, TARGETS, fire, tick, check };
})();
