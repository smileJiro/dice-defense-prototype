'use strict';
/* combat.js — 자동 전투 엔진 (화면을 직접 그리지 않음: 상태 계산 + 이벤트만)
 *  · 좌표는 전투 그리드 칸 단위 (x = 열, y = 줄, 칸 가운데 = +0.5). 2×2 적은 크기 w=2
 *  · 매 틱: 상태 이상 → 표적 고르기 → 사거리 밖이면 표적 쪽으로 이동(겹치면 서로 밀어냄) → 사거리 안이면 쿨다운마다 기본 공격
 *  · 공격 방식은 attacks.js 표 (근접 / 투사체 / 회복 + 광역·치명타·둔화·화상·다중·관통 옵션)
 *  · 피해 = 공격력 × 배율 × 60 / (60 + 방어)
 *  · 한쪽이 전멸하면 끝. 제한 시간이 지나면 패배
 *  받음: (없음 — start()를 부르면 시작)
 *  보냄: combat:start {fighters} · combat:tick {t} · combat:attack {src, dst, atk} · combat:shot {src, dst, from, to, dur, atk}
 *        combat:hit {src, dst, dmg, crit, atk, splash} · combat:heal {src, dst, amt, atk} · combat:status {dst, key, on}
 *        combat:death {f} · combat:end {win, time, alive}
 *  제공: App.combat = { start(), stop(), running(), fighters(), speed(), cfg, _step(dt) }
 *  필요: App.battle(유닛·그리드 크기) · App.stats(능력치) · App.attacks(공격 정의) / 있으면 사용: App.enemies.placed() */
(()=>{
  const speed=App.setting({key:'combatSpd', label:'전투 속도 (배)', min:0.5, max:4, step:0.25, def:1, numMax:10});
  // 조정 값 (한곳에 모음)
  const cfg={ move:1.4, sep:0.45, retarget:0.5, timeLimit:90, meleeDelay:0.12, startStagger:0.4, splashMul:0.6, projSpeed:9, armorK:60 };
  let S=null, raf=0, last=0, acc=0, fid=1;
  const DT=1/60;

  // ---- 참가자 만들기 ----
  function fighter(side, s, pos, ref){
    return { id:fid++, side, ref, name:ref.name, hp:s.hp, maxHp:s.hp, atk:s.atk, def:s.def||0, aspd:s.aspd||1, range:s.range||1, heal:s.heal||0,
      x:pos.x, y:pos.y, w:pos.w||1, alive:true, cd:Math.random()*cfg.startStagger, target:null, retarget:0,
      atkDef:ref.atkDef, st:{} };
  }
  function build(){
    const d=App.battle.dims(), fs=[];
    for(const u of App.battle.units()){
      const s=App.stats.ally(u); if(!s) continue;
      const c=u.slot%d.ally, r=Math.floor(u.slot/d.ally);
      const J=u.job && App.jobs ? App.jobs.info(u.job) : null, T=App.board.TYPES[u.type];
      fs.push(fighter('ally', s, {x:c+0.5, y:r+0.5, w:1}, {u, uid:u.uid, type:u.type, job:u.job, star:u.star, name:J?J.name:T.name, atkDef:App.attacks.of(u.type,u.job)}));
    }
    const placed=App.enemies && App.enemies.placed ? App.enemies.placed() : [];
    for(const p of placed){
      const s=App.stats.enemy(p.k); if(!s) continue;
      fs.push(fighter('enemy', s, {x:p.col+p.w/2, y:p.row+p.h/2, w:p.w}, {k:p.k, name:s.name, epic:!!s.epic, atkDef:App.attacks.enemy(p.k)}));
    }
    return fs;
  }

  // ---- 거리 ----
  const half=f=>f.w/2;
  const dist=(a,b)=>Math.hypot(a.x-b.x, a.y-b.y);
  const gap=(a,b)=>dist(a,b)-half(a)-half(b);           // 가장자리 사이 거리 (맞닿으면 0)
  const inRange=(a,b,range)=>gap(a,b) <= (range ?? a.range)-1+0.12; // 사거리 1 = 바로 옆 칸
  const foes=f=>S.fs.filter(o=>o.alive && o.side!==f.side);
  const friends=f=>S.fs.filter(o=>o.alive && o.side===f.side);
  const slowMul=f=>f.st.slow ? f.st.slow.mul : 1;

  function pickTarget(f){
    const list=foes(f); if(!list.length) return null;
    const how=(f.atkDef && f.atkDef.pick) || 'nearest';
    if(how==='farthest'){ const inR=list.filter(o=>inRange(f,o)); const pool=inR.length?inR:list; return pool.reduce((a,b)=>dist(f,b)>dist(f,a)?b:a); }
    if(how==='lowest'){ const inR=list.filter(o=>inRange(f,o)); if(inR.length) return inR.reduce((a,b)=>b.hp/b.maxHp<a.hp/a.maxHp?b:a); }
    return list.reduce((a,b)=>gap(f,b)<gap(f,a)?b:a);
  }

  // ---- 피해·회복·상태 ----
  function damage(src, dst, atk, mul, splash){
    if(!dst.alive) return;
    let m=(atk.mul||1)*mul, crit=false;
    if(!splash && atk.crit && Math.random()<atk.crit.chance){ m*=atk.crit.mul; crit=true; }
    const dmg=Math.max(1, Math.round(src.atk*m*cfg.armorK/(cfg.armorK+dst.def)));
    dst.hp-=dmg;
    App.emit('combat:hit', {src, dst, dmg, crit, atk, splash:!!splash});
    if(atk.slow) addStatus(dst,'slow',{mul:atk.slow.mul, t:atk.slow.dur});
    if(atk.burn) addStatus(dst,'burn',{dps:src.atk*atk.burn.ratio, t:atk.burn.dur, acc:0, src});
    if(dst.hp<=0) kill(dst);
  }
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
      if(key==='burn'){ s.acc+=s.dps*dt; if(s.acc>=1){ const n=Math.floor(s.acc); s.acc-=n; f.hp-=n; App.emit('combat:hit', {src:s.src, dst:f, dmg:n, dot:true, atk:{impact:'fire'}}); if(f.hp<=0){ kill(f); return; } } }
      if(s.t<=0){ delete f.st[key]; App.emit('combat:status', {dst:f, key, on:false}); }
    }
  }
  function kill(f){ if(!f.alive) return; f.alive=false; f.hp=0; App.emit('combat:death', {f}); }

  // ---- 공격 ----
  function later(t, fn){ S.later.push({t:S.t+t, fn}); }
  function attack(f, tgt){
    let atk=f.atkDef || {kind:'melee'};
    if(atk.kind==='heal'){
      const hurt=friends(f).filter(o=>o.hp<o.maxHp && inRange(f,o));
      if(hurt.length){
        const dst=hurt.reduce((a,b)=>b.hp/b.maxHp<a.hp/a.maxHp?b:a), amt=f.heal||f.atk;
        App.emit('combat:attack', {src:f, dst, atk});
        heal(f, dst, atk, amt);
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
    const targets=[tgt]; // 다중 사격: 가까운 다른 적도
    if((atk.multi||1)>1){ const rest=foes(f).filter(o=>o!==tgt && inRange(f,o)).sort((a,b)=>gap(f,a)-gap(f,b)); targets.push(...rest.slice(0,atk.multi-1)); }
    App.emit('combat:attack', {src:f, dst:tgt, atk});
    for(const t of targets){
      const dur=Math.max(0.08, dist(f,t)/sp);
      App.emit('combat:shot', {src:f, dst:t, from:{x:f.x,y:f.y}, to:{x:t.x,y:t.y}, dur, atk});
      later(dur, ()=>hitArea(f, {x:t.x, y:t.y}, atk, t.alive?t:null)); // 쏜 뒤 시전자가 쓰러져도 날아간 투사체는 맞음
    }
  }

  // ---- 이동 ----
  function moveToward(f, tgt, dt){
    const dx=tgt.x-f.x, dy=tgt.y-f.y, L=Math.hypot(dx,dy); if(L<1e-4) return;
    const v=cfg.move*slowMul(f)*dt/(f.w>1?1.3:1);
    f.x+=dx/L*v; f.y+=dy/L*v;
  }
  function separate(){
    const al=S.fs.filter(f=>f.alive);
    for(let i=0;i<al.length;i++) for(let j=i+1;j<al.length;j++){
      const a=al[i], b=al[j], need=(a.w+b.w)*cfg.sep, dx=b.x-a.x, dy=b.y-a.y, d=Math.hypot(dx,dy);
      if(d>=need) continue;
      const ux=d>1e-4?dx/d:(Math.random()-.5), uy=d>1e-4?dy/d:(Math.random()-.5), push=(need-d);
      const wa=b.w/(a.w+b.w), wb=a.w/(a.w+b.w); // 큰 유닛은 덜 밀림
      a.x-=ux*push*wa; a.y-=uy*push*wa; b.x+=ux*push*wb; b.y+=uy*push*wb;
    }
    for(const f of al){ const h=half(f); f.x=App.clamp(f.x, h, S.cols-h); f.y=App.clamp(f.y, h, S.rows-h); }
  }

  // ---- 한 틱 ----
  function step(dt){
    if(!S || S.ended) return;
    S.t+=dt;
    for(let i=S.later.length-1;i>=0;i--) if(S.later[i].t<=S.t){ const l=S.later.splice(i,1)[0]; l.fn(); }
    for(const f of S.fs){
      if(!f.alive) continue;
      tickStatus(f, dt); if(!f.alive) continue;
      f.retarget-=dt;
      if(!f.target || !f.target.alive || f.retarget<=0){ f.target=pickTarget(f); f.retarget=cfg.retarget; }
      const t=f.target; if(!t) continue;
      f.cd-=dt*slowMul(f);
      // 회복형은 사거리 안에 다친 아군이 있으면 멈춰서 회복
      const healing=f.atkDef && f.atkDef.kind==='heal' && friends(f).some(o=>o.hp<o.maxHp && inRange(f,o));
      if(healing || inRange(f,t)){ if(f.cd<=0){ f.cd=1/f.aspd; attack(f,t); } }
      else moveToward(f, t, dt);
    }
    separate();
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
    const d=App.battle.dims(), fs=build();
    if(!fs.some(f=>f.side==='ally') || !fs.some(f=>f.side==='enemy')) return false;
    S={t:0, fs, later:[], cols:d.cols, rows:d.rows, ended:false};
    App.emit('combat:start', {fighters:fs});
    last=performance.now(); acc=0; raf=requestAnimationFrame(loop);
    return true;
  }
  function stop(){ if(S && !S.ended) end(false); }
  App.combat={ start, stop, running:()=>!!(S && !S.ended), fighters:()=>S?S.fs:[], speed, cfg, _step:step };
})();
