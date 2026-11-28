'use strict';
/* combat.js — 자동 전투 엔진 (화면을 직접 그리지 않음: 상태 계산 + 이벤트만)
 *  · 칸 기반: 모든 유닛은 그리드 칸을 차지함 (c,r = 왼쪽 위 칸, w = 크기 — 에픽 2×2는 w=2). 한 칸에는 한 유닛만
 *    이동은 상하좌우 이웃 칸으로 한 칸씩 (이동할 칸은 출발 때 미리 차지), 길은 빈칸만 따라 찾음(BFS)
 *    화면용 좌표 x,y(칸 가운데, 이동 중엔 두 칸 사이를 보간)는 연출 모듈이 씀
 *  · 사거리 = 칸 거리 (가로·세로 중 큰 쪽, 대각선 이웃도 1칸). 사거리 1 = 바로 옆 칸
 *  · 적은 배치 자리(칸)를 처음부터 차지해 두고, 오른쪽 화면 밖에서 대형 그대로 부드럽게 걸어 들어옴 (칸 단위 아님)
 *    (그동안 적은 공격 안 함, 화면 밖이면 표적도 안 됨, 아군은 진형을 지킨 채 사거리 안의 적만 공격)
 *  · 매 행동: 상태 이상 → 표적 고르기 → 사거리 밖이면 한 칸 이동 → 사거리 안이면 쿨다운마다 기본 공격
 *  · 공격 방식·능력치·어빌리티는 데이터(data/units.js · data/abilities.js) — 공격: 근접 / 투사체 / 회복 + 광역·치명타·둔화·화상·다중·관통 옵션
 *  · 어빌리티: 전투원마다 어빌리티 시스템(abilities.js)이 있고, 전투 시점(시작·공격·맞힘·맞음·처치·쓰러짐·주기·체력 비율·마나 가득)마다 전달
 *  · 마나: 마나 어빌리티가 있으면 최대 마나 = 능력치 mana. 기본 공격 성공(회복 포함) +manaPerHit, 초당 +manaPerSec → 가득 차면 자동 사용 (기절 중엔 멈춤)
 *  · 상태 이상: 둔화·화상·기절(stun — 이동·공격·마나 멈춤) · 소환: 어빌리티가 같은 편 전투원을 빈칸에 만듦
 *  · 피해 = 공격력 × 배율 × armorK / (armorK + 방어)   (armorK = data rules.armorK, 기본 60)
 *  · 한쪽이 전멸하면 끝. 제한 시간이 지나면 패배
 *  받음: (없음 — start()를 부르면 시작)
 *  보냄: combat:start {fighters} · combat:tick {t} · combat:attack {src, dst, atk} · combat:shot {src, dst, from, to, dur, atk}
 *        combat:hit {src, dst, dmg, crit, atk, splash} · combat:heal {src, dst, amt, atk} · combat:status {dst, key, on}
 *        combat:death {f} · combat:arrive {f} (적이 배치 자리에 도착) · combat:end {win, time, alive} · combat:buff {dst, buff} · combat:spawn {f, src} (소환) · (abilities.js) combat:ability · combat:skillfx
 *  제공: App.combat = { start(), stop(), running(), fighters(), speed(), cfg, _step(dt), occupied(c,r) }
 *  필요: App.battle(유닛·그리드 크기) · App.stats(능력치) · App.units(직업·적 정의) / 있으면 사용: App.enemies.placed() · App.abilities(어빌리티) */
(()=>{
  const speed=App.setting({key:'combatSpd', label:'전투 속도', unit:'배', hint:'자동 전투가 흘러가는 빠르기', group:'전투', min:0.5, max:4, step:0.25, def:1, numMax:10});
  // 조정 값 (한곳에 모음)
  //  cellTime: 한 칸 이동 시간(초, 에픽은 bigMul배) · enterSpeed: 입장 걷기 속도(칸/초) · enterGap: 그리드 오른쪽 끝에서 몇 칸 바깥에서 출발
  //  manaLock: 스킬을 쓴 뒤 마나가 다시 차지 않는 시간(초) — 서로 마나를 채워 주는 스킬끼리 무한 반복 방지
  const cfg={ cellTime:0.5, bigMul:1.5, enterSpeed:2.2, enterGap:3, retarget:0.5, timeLimit:90, meleeDelay:0.12, startStagger:0.4, splashMul:0.6, projSpeed:9, armorK:60, manaLock:1, manaPerHit:5, manaPerSec:1 };
  let S=null, raf=0, last=0, acc=0, fid=1;
  const DT=1/60;
  const rule=k=>{ const R=App.units && App.units.rules(); return R && R[k]!=null ? R[k] : cfg[k]; }; // 데이터(엑셀 Rules) 값 → 없으면 cfg

  // ---- 전투원 ----
  //  능력치 = 기본값(b) × 버프(buffs: 스킬이 거는 능력치 변화) × 비례 증가(scales: 잃은 체력 비율). 없으면 기본값 그대로
  //  ref = 원본 정보 (아군: u·uid·type·job·star / 적: k·epic / 소환수: summon·owner), atkDef = 기본 공격 정의, asc = 어빌리티 시스템(abilities.js — 받은 어빌리티 목록)
  //  마나: 액티브 스킬(on:'cast')이 있을 때만 — 최대 마나 = 능력치 mana. 기본 공격 성공 +manaPerHit, 초당 +manaPerSec, 가득 차면 스킬 사용
  class Fighter{
    constructor(side, s, cell, ref, def, abilityIds){
      this.id=fid++; this.side=side; this.ref=ref; this.name=ref.name;
      this.b={ atk:s.atk, def:s.def||0, aspd:s.aspd||1, range:s.range||1, heal:s.heal||0 };
      this.hp=s.hp; this.maxHp=s.hp; this.buffs=[]; this.scales=[];
      this.c=cell.c; this.r=cell.r; this.w=cell.w||1; this.mv=null; this.alive=true;
      this.cd=Math.random()*cfg.startStagger; this.target=null; this.retarget=0;
      this.atkDef=def.attack; this.st={};
      this.asc = App.abilities ? new App.abilities.AbilitySystem(this, abilityIds || def.abilities || []) : null; // 어빌리티 시스템 (GAS의 ASC)
      // 최대 마나: 캐릭터 능력치 mana → 0이면(예: 아이템으로 받은 마나 어빌리티) 어빌리티의 mana → 없으면 100
      const ms=this.asc && this.asc.manaSpec; this.maxMana = ms ? ((s.mana>0 ? s.mana : ms.ability.def.mana) || 100) : 0;
      this.mana=0; this.manaLock=0;
      syncXY(this);
    }
    stat(k){
      let v=this.b[k];
      if(this.buffs.length){ let m=1, a=0; for(const x of this.buffs) if(x.stat===k){ m*=x.mul; a+=x.add; } v=v*m+a; }
      if(this.scales.length) for(const x of this.scales) if(x.stat===k) v*=1+x.max*Math.max(0, 1-this.hp/this.maxHp);
      if(k==='range') return Math.max(1, Math.round(v));
      if(k==='def') return Math.max(0, v);
      return v;
    }
    get atk(){ return this.stat('atk'); }   get def(){ return this.stat('def'); }   get aspd(){ return this.stat('aspd'); }
    get range(){ return this.stat('range'); } get heal(){ return this.stat('heal'); }
  }
  function build(){
    const d=App.battle.dims(), fs=[];
    for(const u of App.battle.units()){
      const s=App.stats.ally(u), J=App.units.job(u.job || u.type); if(!s || !J) continue;
      fs.push(new Fighter('ally', s, {c:u.slot%d.ally, r:Math.floor(u.slot/d.ally), w:1}, {u, uid:u.uid, type:u.type, job:u.job, star:u.star, name:J.name}, J, u.abilityIds ? u.abilityIds() : J.abilities));
    }
    const placed=App.enemies && App.enemies.placed ? App.enemies.placed() : [];
    // 적: 배치 자리(목표 칸)는 처음부터 차지해 두고, 화면 오른쪽 밖에서 대형 그대로 부드럽게 걸어 들어옴 (칸 단위 아님)
    const shift=(d.cols-d.ally)+cfg.enterGap;
    for(const p of placed){
      const s0=App.stats.enemy(p.k), E=App.units.enemy(p.k); if(!s0 || !E) continue;
      const sc=p.scale||1, s={...s0, hp:s0.hp*sc, atk:s0.atk*sc}; // 스테이지 배율 (enemies.js LEVELS의 scale)
      const f=new Fighter('enemy', s, {c:p.col, r:p.row, w:p.w}, {k:p.k, name:E.name, epic:E.epic}, E);
      f.entering=true; f.enterX=f.x; f.x+=shift; fs.push(f);
    }
    return fs;
  }

  // ---- 칸 점유 ----
  const key=(c,r)=>c+','+r;
  const inGrid=(c,r)=>c>=0 && r>=0 && c<S.cols && r<S.rows;
  function cellsOf(c,r,w){ const out=[]; for(let y=r;y<r+w;y++) for(let x=c;x<c+w;x++) out.push([x,y]); return out; }
  function occupy(f, c, r){ for(const [x,y] of cellsOf(c,r,f.w)) if(inGrid(x,y)) S.occ.set(key(x,y), f.id); }
  function release(f, c, r){ for(const [x,y] of cellsOf(c,r,f.w)) if(S.occ.get(key(x,y))===f.id) S.occ.delete(key(x,y)); }
  // (c,r)에 f가 설 수 있나: 그리드 안(입장 중이면 오른쪽 밖 허용)이고 다른 유닛이 차지하지 않음
  function free(f, c, r, allowOutside){
    for(const [x,y] of cellsOf(c,r,f.w)){
      if(y<0 || y>=S.rows || x<0) return false;
      if(x>=S.cols){ if(allowOutside) continue; return false; }
      const o=S.occ.get(key(x,y)); if(o!=null && o!==f.id) return false;
    }
    return true;
  }
  function syncXY(f){ f.x=f.c+f.w/2; f.y=f.r+f.w/2; }

  // ---- 거리 (칸) ----
  const span=(a0,aw,b0,bw)=>Math.max(0, b0-(a0+aw-1), a0-(b0+bw-1)); // 두 구간 사이 칸 수 (맞닿으면 1)
  const cellDistAt=(c,r,w,b)=>Math.max(span(c,w,b.c,b.w), span(r,w,b.r,b.w));
  const cellDist=(a,b)=>cellDistAt(a.c,a.r,a.w,b);
  const inRange=(a,b,range)=>cellDist(a,b) <= (range ?? a.range);
  const dist=(a,b)=>Math.hypot(a.x-b.x, a.y-b.y); // 화면 좌표 거리 (투사체 시간·광역 범위)
  const half=f=>f.w/2;
  const visible=o=>!(o.entering && o.x-half(o) >= S.cols); // 아직 화면 밖(그리드 오른쪽 바깥)에 있는 적은 노리지 않음
  const foes=f=>S.fs.filter(o=>o.alive && o.side!==f.side && visible(o));
  const friends=f=>S.fs.filter(o=>o.alive && o.side===f.side);
  const slowMul=f=>f.st.slow ? f.st.slow.mul : 1;

  function pickTarget(f){
    const list=foes(f); if(!list.length) return null;
    const how=(f.atkDef && f.atkDef.pick) || 'nearest';
    const near=(a,b)=>cellDist(f,b)<cellDist(f,a) || (cellDist(f,b)===cellDist(f,a) && dist(f,b)<dist(f,a)) ? b : a;
    if(how==='farthest'){ const inR=list.filter(o=>inRange(f,o)); const pool=inR.length?inR:list; return pool.reduce((a,b)=>dist(f,b)>dist(f,a)?b:a); }
    if(how==='lowest'){ const inR=list.filter(o=>inRange(f,o)); if(inR.length) return inR.reduce((a,b)=>b.hp/b.maxHp<a.hp/a.maxHp?b:a); }
    return list.reduce(near);
  }

  // ---- 길 찾기: 빈칸만 지나 '표적이 사거리 안에 드는 칸'까지 가는 첫 한 칸 (상하좌우) ----
  const DIRS=[[-1,0],[1,0],[0,-1],[0,1]];
  function nextStep(f, goals){
    const start=key(f.c,f.r), prev=new Map([[start,null]]), q=[[f.c,f.r]];
    const ok=(c,r)=>goals.some(g=>cellDistAt(c,r,f.w,g)<=f.range);
    while(q.length){
      const [c,r]=q.shift();
      if((c!==f.c || r!==f.r) && ok(c,r)){ // 도착 → 첫 걸음까지 거슬러 올라감
        let k=key(c,r), p=prev.get(k); while(p && p!==start){ k=p; p=prev.get(k); } const [x,y]=k.split(',').map(Number); return {c:x, r:y};
      }
      for(const [dc,dr] of DIRS){ const nc=c+dc, nr=r+dr, k=key(nc,nr); if(prev.has(k) || !free(f,nc,nr,false)) continue; prev.set(k, key(c,r)); q.push([nc,nr]); }
    }
    return null;
  }
  function startMove(f, c, r, dur){
    release(f, f.c, f.r); occupy(f, c, r); // 도착할 칸은 출발 때 미리 차지 (다른 유닛이 못 들어오게)
    f.mv={c0:f.c, r0:f.r, c1:c, r1:r, t:0, dur}; f.c=c; f.r=r;
  }
  function tickMove(f, dt){
    const m=f.mv; m.t+=dt*slowMul(f);
    const k=Math.min(1, m.t/m.dur), h=f.w/2;
    f.x=m.c0+(m.c1-m.c0)*k+h; f.y=m.r0+(m.r1-m.r0)*k+h;
    if(k>=1){ f.mv=null; syncXY(f); return true; }
    return false;
  }

  // ---- 피해·회복·상태 ----
  const armorK=()=>{ const R=App.units && App.units.rules(); return (R && R.armorK) || cfg.armorK; };
  function damage(src, dst, atk, mul, splash){
    if(!dst.alive) return;
    let m=(atk.mul||1)*mul, crit=false;
    if(!splash && atk.crit && Math.random()<atk.crit.chance){ m*=atk.crit.mul; crit=true; }
    const K=armorK(), dmg=Math.max(1, Math.round(src.atk*m*K/(K+dst.def)));
    dst.hp-=dmg;
    App.emit('combat:hit', {src, dst, dmg, crit, atk, splash:!!splash});
    if(atk.slow) addStatus(dst,'slow',{mul:atk.slow.mul, t:atk.slow.dur});
    if(atk.burn) addStatus(dst,'burn',{dps:src.atk*atk.burn.ratio, t:atk.burn.dur, acc:0, src});
    // 패시브: 내 공격이 맞음 / 피해를 받음 / 체력 비율 (패시브가 만든 피해는 '맞음'을 다시 부르지 않음 — 무한 반복 방지)
    if(!atk.fromSkill){ if(!splash) gainMana(src, rule('manaPerHit')); skill(src, 'hit', {target:dst, dmg}); }
    if(dst.alive){ skill(dst, 'damaged', {target:src, dmg}); skill(dst, 'hpBelow'); }
    if(dst.hp<=0) kill(dst, src);
  }
  // ---- 마나 ----
  function gainMana(f, n){ if(!f || !f.alive || f.maxMana<=0 || f.manaLock>0 || f.st.stun) return; f.mana=Math.min(f.maxMana, f.mana+n); }
  function cast(f){ f.mana=0; f.manaLock=cfg.manaLock; skill(f, 'cast', {target:f.target}); }
  // ---- 소환: 시전자 가까운 빈칸에 같은 편 전투원을 만듦 ----
  function summon(src, id, max){
    const D=App.units && App.units.summon(id); if(!D || !src.alive) return;
    if(S.fs.filter(o=>o.alive && o.owner===src && o.ref.summon===id).length>=max) return;
    let best=null, bd=1e9;
    for(let r=0;r<S.rows;r++) for(let c=0;c<S.cols;c++){ if(S.occ.has(key(c,r))) continue; const d=Math.max(Math.abs(c-src.c), Math.abs(r-src.r))+(src.side==='ally'?-c*0.01:c*0.01); if(d<bd){ bd=d; best={c,r}; } }
    if(!best) return;
    const R=App.units.rules(), sm=R.starMul[src.ref.star||1] ?? 1, s={...D.stats};
    for(const k of R.starStats) if(s[k]) s[k]*=sm;
    const f=new Fighter(src.side, s, {c:best.c, r:best.r, w:1}, {summon:id, name:D.name, ico:D.ico, color:D.color, star:src.ref.star||1, owner:src}, D, D.abilities);
    f.owner=src; occupy(f, f.c, f.r); S.fs.push(f);
    App.emit('combat:spawn', {f, src});
    skill(f, 'always'); skill(f, 'battleStart');
  }
  // 어빌리티가 쓰는 전투 엔진 기능 (abilities.js의 효과 함수들이 부름)
  const api={
    friends:f=>friends(f), foes:f=>foes(f), cellDist:(a,b)=>cellDist(a,b),
    later:(t, fn)=>later(t, fn),
    mana:(f, n)=>{ if(f.maxMana>0 && f.alive && f.manaLock<=0) f.mana=Math.min(f.maxMana, f.mana+n); }, // 막 스킬을 쓴 대상은 안 참
    summon:(src, id, max)=>summon(src, id, max),
    scale:(f, x)=>{ if(x.stat) f.scales.push(x); },
    damage:(src, dst, atk)=>damage(src, dst, atk, 1, true),
    heal:(src, dst, amt)=>heal(src, dst, {impact:'heal', fromSkill:true}, amt),
    addStatus:(f, k, v)=>addStatus(f, k, v),
    buff:(f, b)=>{ if(!f.alive || !b.stat) return;
      if(b.stat==='hp'){ const a=f.maxHp*(b.mul-1)+b.add; f.maxHp+=a; f.hp=Math.max(1, f.hp+a); App.emit('combat:heal', {src:b.src, dst:f, amt:Math.max(0,a), atk:{impact:'heal'}}); return; }
      f.buffs.push({stat:b.stat, mul:b.mul, add:b.add, t:b.dur>0 ? b.dur : Infinity}); App.emit('combat:buff', {dst:f, buff:b}); },
  };
  function skill(f, on, ctx){ if(f && f.asc && !f.asc.empty) f.asc.handle(on, ctx, api); } // 어빌리티 시스템에 전투 시점 전달
  function tickBuffs(f, dt){ if(!f.buffs.length) return; for(const b of f.buffs) b.t-=dt; f.buffs=f.buffs.filter(b=>b.t>0); }
  function hitArea(src, center, atk, mainDst){
    if(mainDst) damage(src, mainDst, atk, 1, false);
    if(atk.splash){
      for(const o of foes(src)) if(o!==mainDst && Math.hypot(o.x-center.x,o.y-center.y)-half(o) <= atk.splash) damage(src, o, atk, atk.splashMul ?? cfg.splashMul, true);
    }
  }
  function heal(src, dst, atk, amt){
    if(!dst.alive) return; const a=Math.min(Math.round(amt), dst.maxHp-dst.hp); if(a<=0) return;
    dst.hp+=a; App.emit('combat:heal', {src, dst, amt:a, atk});
  }
  function addStatus(f, key, v){ const had=!!f.st[key]; f.st[key]=v; if(!had) App.emit('combat:status', {dst:f, key, on:true}); }
  function tickStatus(f, dt){
    for(const key of Object.keys(f.st)){
      const s=f.st[key]; s.t-=dt;
      if(key==='burn'){ s.acc+=s.dps*dt; if(s.acc>=1){ const n=Math.floor(s.acc); s.acc-=n; f.hp-=n; App.emit('combat:hit', {src:s.src, dst:f, dmg:n, dot:true, atk:{impact:'fire'}}); skill(f, 'hpBelow'); if(f.hp<=0){ kill(f, s.src); if(!f.alive) return; } } }
      if(s.t<=0){ delete f.st[key]; App.emit('combat:status', {dst:f, key, on:false}); }
    }
  }
  function kill(f, by){
    if(!f.alive) return;
    if(f.asc && !f.asc.empty){ const ctx={dying:true, target:by}; skill(f, 'death', ctx); if(ctx.revived){ App.emit('combat:heal', {src:f, dst:f, amt:f.hp, atk:{impact:'heal'}}); return; } } // 부활 스킬
    f.alive=false; f.hp=0; release(f, f.c, f.r); if(f.mv) release(f, f.mv.c0, f.mv.r0); App.emit('combat:death', {f});
    if(by && by.alive) skill(by, 'kill', {target:f});
    for(const o of S.fs) if(o.alive && o.side===f.side && o.asc && !o.asc.empty) skill(o, 'allyDeath', {target:f});
  }

  // ---- 공격 ----
  function later(t, fn){ S.later.push({t:S.t+t, fn}); }
  function attack(f, tgt){
    skill(f, 'attack', {target:tgt});
    let atk=f.atkDef || {kind:'melee'};
    if(atk.kind==='heal'){
      const hurt=friends(f).filter(o=>o.hp<o.maxHp && inRange(f,o));
      if(hurt.length){
        const dst=hurt.reduce((a,b)=>b.hp/b.maxHp<a.hp/a.maxHp?b:a), amt=f.heal||f.atk;
        App.emit('combat:attack', {src:f, dst, atk});
        heal(f, dst, atk, amt); gainMana(f, rule('manaPerHit')); // 회복도 '공격 성공'
        if(atk.splash) for(const o of friends(f)) if(o!==dst && dist(o,dst)<=atk.splash+0.01) heal(f, o, atk, amt*0.6);
        return;
      }
      atk=atk.fallback || {kind:'shot', proj:'holy', impact:'holy'};
    }
    if(atk.kind==='melee'){
      App.emit('combat:attack', {src:f, dst:tgt, atk});
      later(cfg.meleeDelay, ()=>{ if(f.alive) hitArea(f, {x:tgt.x, y:tgt.y}, atk, tgt.alive?tgt:null); });
      return;
    }
    // 투사체
    const sp=atk.projSpeed||cfg.projSpeed;
    if(atk.pierce){
      const dx=tgt.x-f.x, dy=tgt.y-f.y, L=Math.hypot(dx,dy)||1, ux=dx/L, uy=dy/L, len=f.range+0.5;
      const to={x:f.x+ux*len, y:f.y+uy*len}, dur=len/sp;
      App.emit('combat:attack', {src:f, dst:tgt, atk});
      App.emit('combat:shot', {src:f, dst:null, from:{x:f.x,y:f.y}, to, dur, atk});
      for(const o of foes(f)){
        const px=o.x-f.x, py=o.y-f.y, along=px*ux+py*uy, off=Math.abs(px*uy-py*ux);
        if(along>0 && along<=len && off<=half(o)+0.15) later(along/sp, ()=>damage(f, o, atk, 1, false));
      }
      return;
    }
    const targets=[tgt]; // 다중 사격: 사거리 안의 가까운 다른 적도
    if((atk.multi||1)>1){ const rest=foes(f).filter(o=>o!==tgt && inRange(f,o)).sort((a,b)=>cellDist(f,a)-cellDist(f,b)); targets.push(...rest.slice(0,atk.multi-1)); }
    App.emit('combat:attack', {src:f, dst:tgt, atk});
    for(const t of targets){
      const dur=Math.max(0.08, dist(f,t)/sp);
      App.emit('combat:shot', {src:f, dst:t, from:{x:f.x,y:f.y}, to:{x:t.x,y:t.y}, dur, atk});
      later(dur, ()=>hitArea(f, {x:t.x, y:t.y}, atk, t.alive?t:null)); // 쏜 뒤 시전자가 쓰러져도 날아간 투사체는 맞음
    }
  }

  // ---- 입장 (적): 목표 칸까지 일정한 속도로 부드럽게 걸어 들어옴 (목표 칸은 이미 차지해 둠) ----
  function tickEnter(f, dt){
    f.x-=cfg.enterSpeed*slowMul(f)*dt;
    if(f.x<=f.enterX){ f.x=f.enterX; f.entering=false; App.emit('combat:arrive', {f}); }
  }

  // ---- 한 틱 ----
  function step(dt){
    if(!S || S.ended) return;
    S.t+=dt;
    for(let i=S.later.length-1;i>=0;i--) if(S.later[i].t<=S.t){ const l=S.later.splice(i,1)[0]; l.fn(); }
    const enemiesEntering=S.fs.some(o=>o.alive && o.entering);
    for(const f of S.fs){
      if(!f.alive) continue;
      tickStatus(f, dt); if(!f.alive) continue;
      if(f.st.stun) continue;                        // 기절: 이동·공격·마나 회복 멈춤
      tickBuffs(f, dt); if(f.asc && !f.asc.empty) f.asc.tick(dt, api);
      if(f.maxMana>0){ if(f.manaLock>0) f.manaLock-=dt; else gainMana(f, rule('manaPerSec')*dt);
        if(f.mana>=f.maxMana && !f.entering && foes(f).length) cast(f); if(!f.alive) continue; } // 마나가 차면 스킬 자동 사용
      if(f.mv && !tickMove(f, dt)) continue;      // 한 칸 이동 중 (도착 전엔 다른 행동 안 함)
      if(f.entering){ tickEnter(f, dt); continue; }  // 걸어 들어오는 중: 공격 안 함
      f.retarget-=dt;
      if(!f.target || !f.target.alive || !visible(f.target) || f.retarget<=0){ f.target=pickTarget(f); f.retarget=cfg.retarget; }
      const t=f.target;
      f.cd-=dt*slowMul(f);
      // 회복형은 사거리 안에 다친 아군이 있으면 그 자리에서 회복
      const healing=f.atkDef && f.atkDef.kind==='heal' && friends(f).some(o=>o.hp<o.maxHp && inRange(f,o));
      if(healing || (t && inRange(f,t))){ if(f.cd<=0){ f.cd=1/f.aspd; attack(f,t); } continue; }
      if(!t) continue;
      if(f.side==='ally' && enemiesEntering) continue; // 적이 다 들어올 때까지 아군은 진형 유지
      // 사거리 밖: 표적 쪽으로 한 칸 (표적까지 길이 막혔으면 다른 적 아무나 → 그래도 없으면 대기)
      const nx=nextStep(f, [t]) || nextStep(f, foes(f));
      if(nx) startMove(f, nx.c, nx.r, cfg.cellTime*(f.w>1?cfg.bigMul:1));
    }
    App.emit('combat:tick', {t:S.t});
    const a=S.fs.some(f=>f.alive && f.side==='ally'), e=S.fs.some(f=>f.alive && f.side==='enemy');
    if(!a || !e || S.t>=cfg.timeLimit) end(a && !e);
  }
  function end(win){
    S.ended=true; cancelAnimationFrame(raf); raf=0;
    App.emit('combat:end', {win, time:S.t, alive:S.fs.filter(f=>f.alive)});
  }
  function loop(now){
    if(!S || S.ended) return;
    const dt=Math.min(0.1, (now-last)/1000)*speed(); last=now; acc+=dt;
    while(acc>=DT && S && !S.ended){ step(DT); acc-=DT; }
    if(S && !S.ended) raf=requestAnimationFrame(loop);
  }
  function start(){
    if(S && !S.ended) return false;
    const d=App.battle.dims();
    S={t:0, fs:[], later:[], cols:d.cols, rows:d.rows, ended:false, occ:new Map()};
    const fs=build();
    if(!fs.some(f=>f.side==='ally') || !fs.some(f=>f.side==='enemy')){ S=null; return false; }
    S.fs=fs; fs.forEach(f=>occupy(f, f.c, f.r));
    fs.forEach(f=>{ skill(f, 'always'); skill(f, 'battleStart'); });
    App.emit('combat:start', {fighters:fs});
    last=performance.now(); acc=0; raf=requestAnimationFrame(loop);
    return true;
  }
  function stop(){ if(S && !S.ended) end(false); }
  App.combat={ start, stop, running:()=>!!(S && !S.ended), fighters:()=>S?S.fs:[], speed, cfg, _step:step,
    occupied:(c,r)=>S ? (S.occ.get(key(c,r)) ?? null) : null };
})();
