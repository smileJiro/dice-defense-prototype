'use strict';
/* abilities.js — 어빌리티 시스템 (GAS 구조를 본뜸)
 *  Ability        능력 하나의 정의 (GA). 데이터(data/abilities.js)에서 만들고, 코드가 필요한 특수 능력은 상속해서 등록
 *                 canActivate(spec, on, ctx, api) → 발동 조건 검사 · activate(spec, ctx, api) → 효과 실행
 *  AbilitySpec    전투원에게 '부여된' 능력 하나의 상태 (재발동 대기 · 횟수 · 한 번 썼는지) — GAS의 FGameplayAbilitySpec
 *  AbilitySystem  전투원 한 명의 능력 관리자 (GAS의 ASC): 부여(give) · 회수(remove) · 시점 전달(handle) · 틱(tick) · 마나 능력 사용(cast)
 *  효과(EFFECTS)·대상(TARGETS)은 표 — 새 효과·대상은 함수 하나 추가 (GAS의 Gameplay Effect·Target Data 역할)
 *  능력을 바꾸는 법: 캐릭터 데이터의 abilities 목록 / 유닛에 부여(App.units.grant — 아이템) / 정의 자체는 data/abilities.js
 *  combat.js가 전투원마다 new AbilitySystem(f, ids)를 만들고 시점마다 handle(on, ctx, api), 매 틱 tick(dt, api)를 부름
 *   api = 전투 엔진 기능 { emit, rng, now, friends, foes, cellDist, damage, heal, addStatus, buff, mana, summon, scale, purge, later, dash } — 무작위는 api.rng만 (재현성), 이벤트는 api.emit으로 (헤드리스 시뮬레이션은 게임 이벤트 버스로 안 나감)
 *  보냄: combat:ability {src, ability} (능력 발동) · combat:skillfx {src, fx, targets, center, radius, delay, area, target(대상 방식), width(선 폭)} (연출용 — 판정 범위 표시)
 *  제공: App.abilities = { Ability, AbilitySpec, AbilitySystem, TRIGGERS, EFFECTS, TARGETS, get(id), all(), register(id, Class), check(def), checkList(ids) }
 *  필요: App.data.abilities (data/abilities.js) */
(()=>{
  // ---- 발동 시점 (on) ----
  const TRIGGERS={
    cast:'마나가 가득 차면 (액티브)', battleStart:'전투 시작', attack:'기본 공격할 때', hit:'기본 공격이 맞았을 때', damaged:'피해를 받았을 때',
    kill:'적을 쓰러뜨렸을 때', allyDeath:'아군이 쓰러졌을 때', death:'내가 쓰러질 때', allyDying:'아군이 쓰러지려 할 때 (부활 가능)', every:'value초마다', hpBelow:'체력 비율이 value 아래로', always:'항상 (scale 효과)',
  };
  // ---- 대상 (effect.target) → 전투원 목록 ----
  const byLowHp=(a,b)=>a.hp/a.maxHp-b.hp/b.maxHp;
  function limit(list, e){ if(e.sort==='lowestHp') list=[...list].sort(byLowHp); return e.count ? list.slice(0, e.count) : list; }
  // 가장 먼 적 (화면 밖에서 걸어 들어오는 적 제외) — 선을 긋는 스킬의 도착점. ctx.dest · ctx.center에 남김
  function farthest(f, ctx, api){ if(ctx.dest && ctx.dest.alive) return ctx.dest; const fs=api.foes(f); if(!fs.length) return null;
    const d=o=>Math.hypot(o.x-f.x, o.y-f.y); const t=fs.reduce((a,b)=>d(b)>d(a)?b:a); ctx.dest=t; ctx.center={x:t.x, y:t.y}; return t; }
  const TARGETS={
    self:      (f)=>[f],
    farthestFoe:(f, ctx, e, api)=>{ const t=farthest(f, ctx, api); return t ? [t] : []; },
    // 시전자 → 가장 먼 적까지 그은 선 위(폭 width칸, 기본 0.6)에 몸이 걸친 모든 적
    foesPath:  (f, ctx, e, api)=>{ const t=farthest(f, ctx, api); if(!t) return [];
                 const dx=t.x-f.x, dy=t.y-f.y, L=Math.hypot(dx,dy)||1, ux=dx/L, uy=dy/L, w=e.width??0.6;
                 return api.foes(f).filter(o=>{ const px=o.x-f.x, py=o.y-f.y, along=px*ux+py*uy, off=Math.abs(px*uy-py*ux); return along>=-0.3 && along<=L+0.3 && off<=w+o.w/2; }); },
    target:    (f, ctx)=>{ const t=ctx.target || f.target; return t && t.alive ? [t] : []; },
    allies:    (f, ctx, e, api)=>limit(api.friends(f).filter(o=>e.includeSelf || o!==f), e),
    alliesNear:(f, ctx, e, api)=>limit(api.friends(f).filter(o=>(e.includeSelf || o!==f) && api.cellDist(f,o)<=(e.radius??1)), e),
    allyLowest:(f, ctx, e, api)=>{ const l=api.friends(f); return l.length ? [l.reduce((a,b)=>byLowHp(b,a)<0?b:a)] : []; },
    foes:      (f, ctx, e, api)=>limit(api.foes(f), e),
    foesNear:  (f, ctx, e, api)=>limit(api.foes(f).filter(o=>api.cellDist(f,o)<=(e.radius??1)), e),
    front:     (f, ctx, e, api)=>{ const dir=f.side==='ally'?1:-1, col=dir>0 ? f.c+f.w : f.c-1, R=e.radius??1;
                 ctx.center={x:col+0.5, y:f.r+f.w/2}; return api.foes(f).filter(o=>o.c<=col && col<o.c+o.w && o.r+o.w-1>=f.r-R && o.r<=f.r+f.w-1+R); },
    foesArea:  (f, ctx, e, api)=>{ const R=e.radius??1, fs=api.foes(f); if(!fs.length) return [];
                 if(!ctx.area){ let best=null, n=-1; for(const o of fs){ const k=fs.filter(p=>Math.abs(p.c-o.c)<=R && Math.abs(p.r-o.r)<=R).length; if(k>n){ n=k; best=o; } }
                   ctx.area={c:best.c, r:best.r, R}; ctx.center={x:best.c+0.5, y:best.r+0.5}; }
                 const A=ctx.area; return fs.filter(p=>p.c+p.w-1>=A.c-A.R && p.c<=A.c+A.R && p.r+p.w-1>=A.r-A.R && p.r<=A.r+A.R); },
  };
  // ---- 효과 (effect.effect) ----
  const later=(e, api, fn)=>e.delay ? api.later(e.delay, fn) : fn();
  const EFFECTS={
    buff:  (f, t, e, ctx, api)=>api.buff(t, {stat:e.stat, mul:e.mul??1, add:e.add??0, dur:e.dur||0, src:f, ability:ctx.ability}),
    heal:  (f, t, e, ctx, api)=>{ const amt = e.amount ?? (e.ratio!=null ? t.maxHp*e.ratio : e.dmgRatio!=null ? (ctx.dmg||0)*e.dmgRatio : e.healMul!=null ? (f.heal||f.atk)*e.healMul : e.atkMul!=null ? f.atk*e.atkMul : 0); if(amt>0) api.heal(f, t, amt, ctx.ability); },
    damage:(f, t, e, ctx, api)=>later(e, api, ()=>{ if(t.alive) api.damage(f, t, {mul:e.mul??1, impact:e.impact||'hit', fromSkill:true, ability:ctx.ability}); }),
    status:(f, t, e, ctx, api)=>later(e, api, ()=>{ if(!t.alive) return;
      if(e.status==='slow') api.addStatus(t, 'slow', {mul:e.mul??0.7, t:e.dur??1, src:f});
      else if(e.status==='burn') api.addStatus(t, 'burn', {dps:f.atk*(e.ratio??0.2), t:e.dur??2, acc:0, src:f, ability:ctx.ability});
      else if(e.status==='stun') api.addStatus(t, 'stun', {t:e.dur??1, src:f});
      else if(e.status==='airborne') api.addStatus(t, 'airborne', {t:e.dur??1, src:f}); // 에어본: 기절처럼 이동·공격·마나가 멈추고, 화면에서는 공중에 뜸
      else if(e.status==='guard' && t!==f) api.addStatus(t, 'guard', {t:e.dur||Infinity, by:f, ratio:e.ratio??0.3, src:f}); }), // guard: 대상이 받는 피해의 ratio를 시전자가 대신 받음
    // 부활: 'death'(내가 쓰러질 때 → 자신) · 'allyDying'(아군이 쓰러지려 할 때 → 그 아군, target:'target')
    revive:(f, t, e, ctx)=>{ if(!ctx.dying || ctx.revived || (t!==f && t!==ctx.dyingUnit)) return; t.hp=Math.max(1, Math.round(t.maxHp*(e.hpRatio??0.3))); ctx.revived=true; ctx.reviver=f; ctx.reviveAbility=ctx.ability; },
    // 강화 지우기: 대상의 버프(능력치 증가)를 모두 없앰
    purge: (f, t, e, ctx, api)=>api.purge(t),
    mana:  (f, t, e, ctx, api)=>api.mana(t, e.full ? Infinity : (e.amount||0)),
    summon:(f, t, e, ctx, api)=>api.summon(f, e.unit, e.max??1),
    scale: (f, t, e, ctx, api)=>api.scale(t, {stat:e.stat, max:e.max??1}),
    // 돌진: 대상 바로 옆 빈 자리로 순간 이동 (delay 초 뒤 — 대상이 그새 쓰러졌으면 가장 먼 적에게)
    dash:  (f, t, e, ctx, api)=>later(e, api, ()=>{ if(!f.alive) return; let to=t; if(!to.alive){ ctx.dest=null; to=farthest(f, ctx, api); } if(to) api.dash(f, to, ctx.ability); }),
    // 소환 보드 흔적 (보스): 엔진은 보드를 만지지 않고 이벤트만 — 모으는 동안 'charge', delay초 뒤 시전자가 살아 있으면 'land' (board-hazards.js가 보드에 붙임)
    //  {kind:'ooze', count, delay} — 모으는 중에 쓰러지면 취소
    // 보스 주사위 내려찍기: 주사위(1~전장 행 수)로 행을 정함 → delay초 모음(api.charge — 기절·에어본에 끊김) → 그 행에 몸이 걸친 적 모두 공격력 ×mul + 기절 stun초
    slam:  (f, t, e, ctx, api)=>{ const rows=api.dims().rows, face=1+Math.floor(api.rng()*rows), row=face-1;
      api.charge(f, e.delay||2.5, {ability:ctx.ability, kind:'slam', row, face, breakStun:e.breakStun||0}, ()=>{
        const hit=api.foes(f).filter(o=>o.r<=row && row<o.r+(o.w||1));
        for(const o of hit){ api.damage(f, o, {mul:e.mul??2, impact:'hit', fromSkill:true, ability:ctx.ability}); if(o.alive && e.stun) api.addStatus(o, 'stun', {t:e.stun, src:f}); }
        api.emit('combat:slam', {src:f, row, face, targets:hit, ability:ctx.ability}); }); },
    board: (f, t, e, ctx, api)=>{ const d={src:f, kind:e.kind, count:e.count||1, delay:e.delay||0, ability:ctx.ability};
      api.emit('combat:board', {...d, stage:'charge'});
      later(e, api, ()=>{ if(f.alive) api.emit('combat:board', {...d, stage:'land'}); }); },
  };

  // ---- Ability: 능력 하나의 정의 (데이터를 감싸는 클래스. 특수 능력은 상속해서 canActivate·activate를 바꿈) ----
  class Ability{
    constructor(id, def){ this.id=id; this.def=def||{}; }
    get name(){ return this.def.name || this.id; }  get desc(){ return this.def.desc || ''; }  get icon(){ return this.def.icon || '◆'; }
    get on(){ return this.def.on; }                  get tags(){ return this.def.tags || []; }
    get usesMana(){ return this.on==='cast'; }       get isPassive(){ return !this.usesMana; }
    canActivate(spec, on, ctx, api){ // api.rng = 전투의 시드 난수 (재현성)
      const d=this.def, f=spec.owner;
      if(d.on!==on) return false;
      if(on==='hpBelow'){ if(spec.done || !(f.hp/f.maxHp < (d.value??0.5))) return false; spec.done=true; }
      if(d.every>1){ spec.n++; if(spec.n % d.every) return false; } // N번째마다
      if(d.once && spec.used) return false;
      if(spec.cd>0) return false;
      if((d.chance??1)<1 && (api ? api.rng() : Math.random())>=d.chance) return false;
      return true;
    }
    activate(spec, ctx, api){
      ctx.ability=this.id; // 이 어빌리티가 만든 피해·회복·상태 이상에 id를 붙임 (어빌리티별 지표)
      const f=spec.owner;
      for(const e of (this.def.effects||[])){
        const pick=TARGETS[e.target||'self'], fx=EFFECTS[e.effect]; if(!pick || !fx) continue;
        const ts=pick(f, ctx, e, api);
        for(const t of ts) fx(f, t, e, ctx, api);
        if(e.fx) api.emit('combat:skillfx', {src:f, fx:e.fx, targets:ts, center:ctx.center||null, radius:e.radius??1, delay:e.delay||0, area:ctx.area||null, target:e.target||'self', width:e.width});
      }
      if(this.on!=='always') api.emit('combat:ability', {src:f, ability:this});
    }
  }
  // ---- AbilitySpec: 전투원에게 부여된 능력 하나 + 그 상태 ----
  class AbilitySpec{
    constructor(ability, owner, source){ this.ability=ability; this.owner=owner; this.source=source||'job'; this.cd=0; this.used=false; this.n=0; this.t=0; this.done=false; }
    commit(){ const d=this.ability.def; this.used=true; this.cd=d.cooldown||0; }
  }
  // ---- AbilitySystem: 전투원 한 명의 능력 관리자 ----
  class AbilitySystem{
    constructor(owner, ids){ this.owner=owner; this.specs=[]; (ids||[]).forEach(x=>this.give(typeof x==='string'?x:x.id, x.source)); }
    give(id, source){ const A=get(id); if(!A){ console.warn('없는 어빌리티:', id); return null; } const s=new AbilitySpec(A, this.owner, source); this.specs.push(s); return s; }
    remove(id){ const i=this.specs.findIndex(s=>s.ability.id===id); if(i>=0) this.specs.splice(i,1); }
    has(id){ return this.specs.some(s=>s.ability.id===id); }
    get manaSpec(){ return this.specs.find(s=>s.ability.usesMana) || null; } // 마나 능력은 첫 번째 하나만
    get empty(){ return !this.specs.length; }
    handle(on, ctx, api){
      if(on==='cast'){ const s=this.manaSpec; if(s){ s.commit(); s.ability.activate(s, ctx||{}, api); } return; }
      for(const s of this.specs){ if(s.ability.canActivate(s, on, ctx||{}, api)){ s.commit(); s.ability.activate(s, ctx||{}, api); } }
    }
    tick(dt, api){
      for(const s of this.specs){
        if(s.cd>0) s.cd-=dt;
        const d=s.ability.def;
        if(d.on==='every' && (d.value||0)>0){ s.t+=dt; while(s.t>=d.value){ s.t-=d.value; if(!(d.once && s.used)){ s.commit(); s.ability.activate(s, {}, api); } } }
      }
    }
  }

  // ---- 등록부: 데이터 정의는 Ability로, 특수 능력은 register(id, 상속한 클래스) ----
  const custom=new Map(), cache=new Map();
  const data=()=>(App.units && App.units.data().abilities) || (App.data && App.data.abilities) || {}; // 밸런스 편집기 변경분이 반영된 데이터
  function get(id){
    const d=data()[id]; if(!d && !custom.has(id)) return null;
    let a=cache.get(id); if(a && a.def===d) return a;
    const C=custom.get(id) || Ability; a=new C(id, d); cache.set(id, a); return a;
  }
  const all=()=>[...new Set([...Object.keys(data()), ...custom.keys()])].map(get).filter(Boolean);
  function register(id, Cls){ custom.set(id, Cls); cache.delete(id); }

  // ---- 데이터 검사 (밸런스 편집기) ----
  function check(d){
    const err=[]; if(!d || typeof d!=='object' || Array.isArray(d)) return ['어빌리티는 객체여야 해요'];
    if(!TRIGGERS[d.on]) err.push(`on '${d.on}' — 가능: ${Object.keys(TRIGGERS).join(', ')}`);
    if(!Array.isArray(d.effects) || !d.effects.length) err.push('effects 효과 목록이 비었어요');
    else d.effects.forEach((e,j)=>{
      if(!EFFECTS[e.effect]) err.push(`효과 ${j+1}: effect '${e.effect}' — 가능: ${Object.keys(EFFECTS).join(', ')}`);
      if(e.target && !TARGETS[e.target]) err.push(`효과 ${j+1}: target '${e.target}' — 가능: ${Object.keys(TARGETS).join(', ')}`);
      if(e.effect==='summon' && !(App.units && App.units.summon(e.unit))) err.push(`효과 ${j+1}: 소환 unit '${e.unit}'이 data/units.js summons에 없어요`); });
    return err;
  }
  function checkList(ids){ if(!Array.isArray(ids)) return ['어빌리티 목록은 배열이어야 해요 (예: ["meteor"])']; return ids.filter(id=>!get(id)).map(id=>`없는 어빌리티: ${id}`); }

  App.abilities={ Ability, AbilitySpec, AbilitySystem, TRIGGERS, EFFECTS, TARGETS, get, all, register, check, checkList };
})();
