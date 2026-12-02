'use strict';
/* combat.js — 자동 전투 엔진 (화면을 직접 그리지 않음: 상태 계산 + 이벤트만)
 *  · 엔진은 팩토리: App.combat.create({emit}) → 독립된 전투 인스턴스. 게임 화면용 인스턴스 하나(App.combat)는 게임 이벤트 버스로 내보내고,
 *    밸런싱 시뮬레이션(sim.js)은 자기 인스턴스를 만들어 화면·진행 모듈과 상관없이(헤드리스) 수천 판을 돌림
 *  · 재현성: 전투 안의 모든 무작위는 시드 난수(rng.js) 하나만 씀 → 같은 구성 + 같은 시드 = 같은 결과. 쓴 시드는 combat:start · 결과에 남음
 *  · [실험 exp/free-field] 자유 필드: 위치는 연속 좌표 x,y (단위 = 예전 칸 하나). 표적 쪽으로 곧장 걸어가고, 서로 겹치면 밀어 냄 (docs/design/10-free-field.md)
 *    거리 = 몸 가장자리 사이 거리를 칸 단위로 올림 (맞닿음·대각선 이웃 = 1). 아래 '칸 기반' 설명은 예전 그리드 판 기준
 *  · (예전) 칸 기반: 모든 유닛은 그리드 칸을 차지함 (c,r = 왼쪽 위 칸, w = 크기 — 에픽 2×2는 w=2). 한 칸에는 한 유닛만
 *    이동은 상하좌우 이웃 칸으로 한 칸씩 (이동할 칸은 출발 때 미리 차지), 길은 빈칸만 따라 찾음(BFS)
 *    화면용 좌표 x,y(칸 가운데, 이동 중엔 두 칸 사이를 보간)는 연출 모듈이 씀
 *  · 사거리 = 칸 거리 (가로·세로 중 큰 쪽, 대각선 이웃도 1칸). 사거리 1 = 바로 옆 칸
 *  · 적은 웨이브로 들어옴: 웨이브마다 적이 설 칸(지정 칸이 비었으면 그 칸, 아니면 가장 가까운 빈칸 — 그리드 어디든)을 먼저 차지하고, 오른쪽 화면 밖에서 걸어 들어옴
 *    다음 웨이브 = 필드의 적이 모두 쓰러지거나 waveGap초가 지나면. 빈칸이 없으면 자리가 날 때까지 대기. 웨이브 수 제한 없음
 *    마지막 웨이브까지 모두 쓰러뜨리면 승리. 제한 시간 = timeLimit + waveTime × (웨이브 수 − 1)
 *    (그동안 적은 공격 안 함, 화면 밖이면 표적도 안 됨, 아군은 진형을 지킨 채 사거리 안의 적만 공격)
 *  · 매 행동: 상태 이상 → 표적 고르기 → 사거리 밖이면 한 칸 이동 → 사거리 안이면 쿨다운마다 기본 공격
 *  · 공격 방식·능력치·어빌리티는 데이터(data/units.js · data/abilities.js) — 공격: 근접 / 투사체 / 회복 + 광역·치명타·둔화·화상·다중·관통 옵션
 *  · 어빌리티: 전투원마다 어빌리티 시스템(abilities.js)이 있고, 전투 시점(시작·공격·맞힘·맞음·처치·쓰러짐·주기·체력 비율·마나 가득)마다 전달
 *  · 마나: 마나 어빌리티가 있으면 최대 마나 = 능력치 mana. 기본 공격 성공(회복 포함) +manaPerHit, 초당 +manaPerSec → 가득 차면 자동 사용 (기절 중엔 멈춤)
 *  · 상태 이상: 둔화·화상·기절(stun — 이동·공격·마나 멈춤)·대신 맞기(guard) · 소환: 어빌리티가 같은 편 전투원을 빈칸에 만듦
 *  · 피해 = 공격력 × 배율 × armorK / (armorK + 방어)   (armorK = data rules.armorK, 기본 60)
 *  · 한쪽이 전멸하면 끝. 제한 시간이 지나면 패배
 *  보냄 (밸런싱 측정용 필드 포함 — docs/balance 7.2 전투 이벤트 계약):
 *   combat:dash {f, from, to, target, ability} (돌진 — 순간 이동) · combat:start {fighters, seed} · combat:tick {t} · combat:attack {src, dst, atk} · combat:shot {src, dst, from, to, dur, atk}
 *   combat:hit {src, dst, dmg, lost, overkill, raw, mitigated, crit, atk, ability, splash, dot, guard, guardFor, buffParts}
 *      dmg = 계산된 피해(화면 숫자) · lost = 실제로 깎인 체력(넘친 피해 제외) · overkill = 넘친 피해 · raw = 방어 전 피해 · mitigated = 방어로 줄인 양
 *      guard = 수호자가 대신 받은 몫(guardFor = 원래 맞을 아군) · buffParts = [[버프 시전자, 그 버프 덕에 늘어난 피해]] (공격력 버프만)
 *   combat:heal {src, dst, amt, want, overheal, atk, ability} · combat:status {dst, key, on, src, dur, mul}
 *   combat:buff {dst, buff} · combat:cast {f, t, ability} (마나 어빌리티 사용) · combat:death {f, by} · combat:revive {f, by}
 *   combat:spawn {f, src, wave?} (소환수 · 다음 웨이브 적) · combat:wave {n, total} · combat:purge {dst} · combat:arrive {f} · combat:end {win, time, timeout, alive, pending(아직 안 나온 적 수), wavesLeft(시작 안 한 웨이브 수), seed}
 *   (abilities.js) combat:ability {src, ability} · combat:skillfx {…}
 *  제공: App.combat = { start(setup?), stop(), running(), fighters(), speed(), cfg, _step(dt), occupied(c,r), seed(),
 *                       create({emit}) → 엔진 인스턴스 { start(setup), step(dt), stop(), running(), fighters(), state() }, liveSetup() }
 *   setup = { dims:{cols, rows, ally}, allies:[{type, job, tier, enh, slot | c,r, abilities?, uid?}], enemies:[{k, col?, row?, w, scale, hpMul?, atkMul?, stats?, noEnter?, abilities?}] (1 웨이브), waves?:[[…같은 형식…], …] (2 웨이브부터), waveGap?, seed? }
 *           (enemies의 stats·noEnter는 실험용 — 허수아비 같은 고정 상대)
 *           (생략하면 지금 게임 화면의 진형·적 배치 = liveSetup())
 *  필요: App.stats(능력치) · App.units(직업·적 정의) · App.Rng(rng.js) / 있으면 사용: App.battle · App.enemies.placed() · App.abilities(어빌리티) */
(()=>{
  const speed=App.setting({key:'combatSpd', label:'전투 속도', unit:'배', hint:'자동 전투가 흘러가는 빠르기', group:'전투', min:0.5, max:4, step:0.25, def:1, numMax:10});
  // 조정 값 (한곳에 모음)
  //  cellTime: 한 칸 이동 시간(초, 에픽은 bigMul배) · enterSpeed: 입장 걷기 속도(칸/초) · enterGap: 그리드 오른쪽 끝에서 몇 칸 바깥에서 출발
  //  manaLock: 스킬을 쓴 뒤 마나가 다시 차지 않는 시간(초) — 서로 마나를 채워 주는 스킬끼리 무한 반복 방지
  const cfg={ cellTime:0.5, bigMul:1.5, enterSpeed:2.2, enterGap:3, retarget:0.5, timeLimit:90, waveTime:30, waveGap:14, meleeDelay:0.12, startStagger:0.4, splashMul:0.6, projSpeed:9, armorK:60, manaLock:1, manaPerHit:5, manaPerSec:1 };
  const DT=1/60;
  const rule=k=>{ const R=App.units && App.units.rules(); return R && R[k]!=null ? R[k] : cfg[k]; }; // 데이터(엑셀 Rules) 값 → 없으면 cfg
  const armorK=()=>rule('armorK');

  // 지금 게임 화면의 진형·적 배치 → setup
  function liveSetup(){
    const E=App.enemies;
    return { dims:App.battle.dims(), allies:App.battle.fieldUnits ? App.battle.fieldUnits() : App.battle.units(), /* 대기석 유닛은 전투에 안 나감 */ enemies:E && E.placed ? E.placed() : [], waves:E && E.laterWaves ? E.laterWaves() : [], waveGap:E && E.waveGap ? E.waveGap() : undefined };
  }

  // ================= 엔진 인스턴스 =================
  function create(opt){
    const emit = (opt && opt.emit) || ((ev, d)=>App.emit(ev, d));
    let S=null, fid=1;

    // ---- 전투원 ----
    //  능력치 = 기본값(b) × 버프(buffs: 스킬이 거는 능력치 변화) × 비례 증가(scales: 잃은 체력 비율). 없으면 기본값 그대로
    //  ref = 원본 정보 (아군: u·uid·type·job·tier / 적: k·epic / 소환수: summon·owner), atkDef = 기본 공격 정의, asc = 어빌리티 시스템
    class Fighter{
      constructor(side, s, cell, ref, def, abilityIds){
        this.id=fid++; this.side=side; this.ref=ref; this.name=ref.name;
        this.b={ atk:s.atk, def:s.def||0, aspd:s.aspd||1, range:s.range||1, heal:s.heal||0 };
        this.hp=s.hp; this.maxHp=s.hp; this.buffs=[]; this.scales=[];
        this.c=cell.c; this.r=cell.r; this.w=cell.w||1; this.mv=null; this.moving=false; this.alive=true;
        this.cd=S.rng.next()*cfg.startStagger; this.target=null; this.retarget=0;
        this.atkDef=def.attack; this.st={};
        this.asc = App.abilities ? new App.abilities.AbilitySystem(this, abilityIds || def.abilities || []) : null; // 어빌리티 시스템 (GAS의 ASC)
        // 최대 마나: 캐릭터 능력치 mana → 0이면(예: 아이템으로 받은 마나 어빌리티) 어빌리티의 mana → 없으면 100
        const ms=this.asc && this.asc.manaSpec; this.maxMana = ms ? ((s.mana>0 ? s.mana : ms.ability.def.mana) || 100) : 0;
        this.mana=0; this.manaLock=0; this.spawnT=S ? S.t : 0;
        syncXY(this); if(cell.x!=null){ this.x=cell.x; this.y=cell.y; syncCR(this); }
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
    function build(setup){
      const d=setup.dims, fs=[];
      for(const u of (setup.allies||[])){
        const s0=App.stats.ally(u, {team:setup.allies}), J=App.units.job(u.job || u.type); if(!s0 || !J) continue;
        const s=u.statsOverride ? {...s0, ...u.statsOverride} : s0; // 실험용 능력치 덮어쓰기 (예: 최대 마나 측정)
        const cell = u.x!=null ? {c:Math.floor(u.x), r:Math.floor(u.y), w:1, x:u.x, y:u.y} : u.slot!=null ? {c:u.slot%d.ally, r:Math.floor(u.slot/d.ally), w:1} : {c:u.c, r:u.r, w:1};
        const ids = u.abilityIds ? u.abilityIds() : (u.abilities || J.abilities);
        fs.push(new Fighter('ally', s, cell, {u, uid:u.uid, type:u.type, job:u.job, tier:u.tier||1, awk:u.awk||0, name:J.name}, J, ids));
      }
      return fs; // 적(1 웨이브)은 start에서 아군 칸을 차지한 뒤 빈칸에 놓음 (spawnEnemy)
    }
    // ---- 적 놓기 (웨이브) ----
    //  지정 칸(col,row)이 비었으면 그 칸, 아니면 지정 칸에서 가장 가까운 빈칸 (지정이 없으면 오른쪽 열·가운데 줄부터) — 그리드 어디든
    // 자유 필드: 지정 칸(col,row)의 가운데가 비었으면 그 자리, 아니면 가장 가까운 빈 자리 (지정이 없으면 오른쪽 열·가운데 줄부터)
    const GAP=0.7; // 겹침 간격 (칸) — 그림 크기(칸의 0.94배)에 맞춤 (battle.js GAP과 같게)
    function roomAt(x, y, w, skip){ for(const o of S.fs){ if(!o.alive || o===skip) continue; const tx=o.entering ? o.enterX : o.x; if(Math.hypot(tx-x, o.y-y) < GAP*(w+o.w)/2) return false; } return true; }
    function findCell(w, pc, pr){
      const want = pc!=null && pr!=null ? {x:pc+w/2, y:pr+w/2} : null;
      const cands=[];
      for(let r=0;r+w<=S.rows;r++) for(let c=0;c+w<=S.cols;c++){ cands.push({x:c+w/2, y:r+w/2}); cands.push({x:c+w/2+0.5, y:r+w/2+0.5}); }
      const score=p=> want ? Math.hypot(p.x-want.x, p.y-want.y) - p.x*0.01 : (S.cols-p.x)*10 + Math.abs(p.y-S.rows/2);
      cands.sort((a,b)=>score(a)-score(b));
      const p=cands.find(p=>p.x+w/2<=S.cols+0.01 && p.y+w/2<=S.rows+0.01 && roomAt(p.x, p.y, w)); if(!p) return null;
      return {c:Math.round(p.x-w/2), r:Math.round(p.y-w/2), w, x:p.x, y:p.y};
    }
    function spawnEnemy(p, wave){
      const E=App.units.enemy(p.k), s0=p.stats ? {...p.stats} : App.stats.enemy(p.k); if(!s0 || !E) return true; // (없는 적은 건너뜀) p.stats: 실험용 능력치 덮어쓰기 (예: 허수아비)
      const w=p.w||E.w, cell=findCell(w, p.col, p.row); if(!cell) return false; // 빈칸 없음 → 대기열
      const sc=p.scale||1, s={...s0, hp:s0.hp*sc*(p.hpMul||1), atk:s0.atk*sc*(p.atkMul||1)}; // 스테이지 배율 (enemies.js LEVELS의 scale · hpMul · atkMul)
      const f=new Fighter('enemy', s, cell, {k:p.k, name:E.name, epic:E.epic, wave}, E, p.abilities);
      occupy(f, f.c, f.r); f.wave=wave;
      if(!p.noEnter){ f.entering=true; f.enterX=f.x; f.x=S.cols+cfg.enterGap+w/2+(f.r%2)*0.6; } // noEnter: 처음부터 자리에 (실험용)
      S.fs.push(f);
      if(wave>1){ emit('combat:spawn', {f, src:null, wave}); skill(f, 'always'); skill(f, 'battleStart'); }
      return true;
    }
    const pendingCount=()=>S.queue.length+S.waves.reduce((a,w)=>a+w.length,0);
    function tickWaves(){
      // 대기열(빈칸이 없어 못 나온 적) 다시 시도
      for(let i=0;i<S.queue.length;){ if(spawnEnemy(S.queue[i].p, S.queue[i].wave)) S.queue.splice(i,1); else i++; }
      if(!S.waves.length) return;
      const onField=S.fs.some(o=>o.alive && o.side==='enemy' && !o.ref.summon);
      if((!onField && !S.queue.length) || S.t-S.waveT>=S.gap){
        const list=S.waves.shift(); S.waveN++; S.waveT=S.t;
        emit('combat:wave', {n:S.waveN, total:S.waveTotal});
        for(const p of list) if(!spawnEnemy(p, S.waveN)) S.queue.push({p, wave:S.waveN});
      }
    }

    // ---- 칸 점유 ----
    const key=(c,r)=>c+','+r;
    const inGrid=(c,r)=>c>=0 && r>=0 && c<S.cols && r<S.rows;
    function cellsOf(c,r,w){ const out=[]; for(let y=r;y<r+w;y++) for(let x=c;x<c+w;x++) out.push([x,y]); return out; }
    function occupy(f, c, r){ /* 자유 필드: 칸 점유 없음 */ }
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
    function syncCR(f){ f.c=Math.round(f.x-f.w/2); f.r=Math.round(f.y-f.w/2); } // 어빌리티의 칸 기준 범위(3×3 등)용 근사 칸

    // ---- 거리 (칸) ----
    const span=(a0,aw,b0,bw)=>Math.max(0, b0-(a0+aw-1), a0-(b0+bw-1)); // 두 구간 사이 칸 수 (맞닿으면 1)
    const cellDistAt=(c,r,w,b)=>Math.max(span(c,w,b.c,b.w), span(r,w,b.r,b.w));
    // 걸어 들어오는 적은 도착할 칸을 미리 차지하고 있으므로, 거리는 그 칸이 아니라 지금 보이는 위치(x)로 잼
    //  (도착 칸으로 재면 사거리 1칸 근접 유닛이 아직 몇 칸 밖에서 걸어오는 적을 때리던 문제)
    // 자유 필드: 몸 가장자리 사이 거리(칸)를 올림 — 맞닿음(가운데 1칸)·대각선 이웃(1.41칸) = 1, 몸이 겹치면 0
    const gapOf=(a,b)=>Math.hypot(a.x-b.x, a.y-b.y) - (a.w-1)/2 - (b.w-1)/2;
    const cellDist=(a,b)=>Math.max(0, Math.ceil(gapOf(a,b)-0.45));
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
    // 공격력 버프 귀속: 공격자에게 걸린 '다른 전투원이 준' 공격력 곱 버프들이 이번 피해의 몇을 만들었나 → [[시전자, 양]]
    function buffParts(src, lost){
      if(!src || !src.buffs.length || lost<=0) return null;
      const bs=src.buffs.filter(b=>b.stat==='atk' && b.mul>1 && b.src && b.src!==src); if(!bs.length) return null;
      let tot=1, logSum=0; for(const b of src.buffs) if(b.stat==='atk' && b.mul>0) tot*=b.mul;
      if(tot<=1) return null;
      const bonus=lost*(1-1/tot); for(const b of bs) logSum+=Math.log(b.mul);
      return bs.map(b=>[b.src, bonus*Math.log(b.mul)/Math.log(tot)]);
    }
    // 체력을 깎고 실제로 깎인 양(lost)·넘친 양(overkill)을 돌려줌 (체력 0 아래는 넘친 피해)
    function takeHp(f, n){ const before=Math.max(0, f.hp), lost=Math.min(n, before); f.hp-=n; return {lost, overkill:n-lost}; }
    function damage(src, dst, atk, mul, splash){
      if(!dst.alive) return;
      let m=(atk.mul||1)*mul, crit=false;
      if(!splash && atk.crit && S.rng.next()<atk.crit.chance){ m*=atk.crit.mul; crit=true; }
      const K=armorK(), raw=src.atk*m; let dmg=Math.max(1, Math.round(raw*K/(K+dst.def)));
      const mitigated=Math.max(0, Math.round(raw)-dmg);
      // 대신 맞기(guard): 지켜 주는 아군이 피해의 일부를 받음
      const g=dst.st.guard; if(g && g.by && g.by.alive && g.by!==dst){ const part=Math.round(dmg*g.ratio); if(part>0){ dmg=Math.max(1, dmg-part); const r=takeHp(g.by, part);
        emit('combat:hit', {src, dst:g.by, dmg:part, lost:r.lost, overkill:r.overkill, raw:part, mitigated:0, atk:{impact:'hit'}, ability:atk.ability||null, splash:true, guard:true, guardFor:dst, buffParts:buffParts(src, r.lost)});
        if(g.by.hp<=0) kill(g.by, src); } }
      const r=takeHp(dst, dmg);
      emit('combat:hit', {src, dst, dmg, lost:r.lost, overkill:r.overkill, raw, mitigated, crit, atk, ability:atk.ability||null, splash:!!splash, buffParts:buffParts(src, r.lost)});
      if(atk.slow) addStatus(dst,'slow',{mul:atk.slow.mul, t:atk.slow.dur, src});
      if(atk.burn) addStatus(dst,'burn',{dps:src.atk*atk.burn.ratio, t:atk.burn.dur, acc:0, src});
      // 어빌리티: 내 공격이 맞음 / 피해를 받음 / 체력 비율 (어빌리티가 만든 피해는 '맞음'을 다시 부르지 않음 — 무한 반복 방지)
      if(!atk.fromSkill){ if(!splash) gainMana(src, rule('manaPerHit')); skill(src, 'hit', {target:dst, dmg}); }
      if(dst.alive){ skill(dst, 'damaged', {target:src, dmg}); skill(dst, 'hpBelow'); }
      if(dst.hp<=0) kill(dst, src);
    }
    // ---- 마나 ----
    function gainMana(f, n){ if(!f || !f.alive || f.maxMana<=0 || f.manaLock>0 || f.st.stun || f.st.airborne) return; f.mana=Math.min(f.maxMana, f.mana+n); }
    function cast(f){ const ms=f.asc && f.asc.manaSpec; f.mana=0; f.manaLock=cfg.manaLock; emit('combat:cast', {f, t:S.t, ability:ms ? ms.ability.id : null}); skill(f, 'cast', {target:f.target}); }
    // ---- 소환: 시전자 가까운 빈칸에 같은 편 전투원을 만듦 ----
    function summon(src, id, max){
      const D=App.units && App.units.summon(id); if(!D || !src.alive) return;
      if(S.fs.filter(o=>o.alive && o.owner===src && o.ref.summon===id).length>=max) return;
      let best=null;
      for(let rad=1; rad<4 && !best; rad+=0.5) for(let k=0;k<12;k++){ const a=(src.side==='ally'?0:Math.PI)+k/12*Math.PI*2, x=src.x+Math.cos(a)*rad, y=src.y+Math.sin(a)*rad;
        if(x<0.5 || x>S.cols-0.5 || y<0.5 || y>S.rows-0.4 || !roomAt(x, y, 1)) continue; best={c:Math.round(x-0.5), r:Math.round(y-0.5), x, y}; break; }
      if(!best) best={c:src.c, r:src.r, x:src.x+(src.side==='ally'?0.6:-0.6), y:src.y+0.3};
      const s={...D.statsAt(src.ref.tier||1)}; // 소환수 능력치 = 시전자 단계 줄 (엑셀 Summon 시트)
      const f=new Fighter(src.side, s, {c:best.c, r:best.r, w:1, x:best.x, y:best.y}, {summon:id, name:D.name, ico:D.ico, color:D.color, tier:src.ref.tier||1, owner:src}, D, D.abilities);
      f.owner=src; occupy(f, f.c, f.r); S.fs.push(f);
      emit('combat:spawn', {f, src});
      skill(f, 'always'); skill(f, 'battleStart');
    }
    // 어빌리티가 쓰는 전투 엔진 기능 (abilities.js의 효과 함수들이 부름)
    const api={
      emit:(ev, d)=>emit(ev, d), rng:()=>S.rng.next(), now:()=>S.t,
      friends:f=>friends(f), foes:f=>foes(f), cellDist:(a,b)=>cellDist(a,b),
      later:(t, fn)=>later(t, fn),
      mana:(f, n)=>{ if(f.maxMana>0 && f.alive && f.manaLock<=0) f.mana=Math.min(f.maxMana, f.mana+n); }, // 막 스킬을 쓴 대상은 안 참
      summon:(src, id, max)=>summon(src, id, max),
      // 돌진 (자유 필드): 대상 몸 바로 앞(시전자 쪽)으로 순간 이동 — 그 자리가 막혔으면 대상 둘레의 빈 자리
      dash:(f, to, ability)=>{ if(!f.alive || !to || !to.alive) return;
        const dx=f.x-to.x, dy=f.y-to.y, L=Math.hypot(dx,dy)||1, R=(f.w+to.w)/2*0.95, base=Math.atan2(dy/L, dx/L);
        let best=null; for(let k=0;k<12 && !best;k++){ const a=base+(k%2?1:-1)*Math.ceil(k/2)*Math.PI/6, x=to.x+Math.cos(a)*R, y=to.y+Math.sin(a)*R;
          if(x<f.w/2 || x>S.cols-f.w/2 || y<f.w/2 || y>S.rows-f.w/2+0.1) continue; if(roomAt(x, y, f.w, f)) best={x, y}; }
        if(!best) best={x:to.x+dx/L*R, y:to.y+dy/L*R};
        const from={x:f.x, y:f.y}; f.x=best.x; f.y=best.y; syncCR(f);
        f.target=to; f.retarget=cfg.retarget; f.cd=Math.min(f.cd, 0.15); f.face=to.x>=f.x?1:-1;
        emit('combat:dash', {f, from, to:{x:f.x, y:f.y}, target:to, ability:ability||null}); },
      scale:(f, x)=>{ if(x.stat) f.scales.push(x); },
      purge:f=>{ if(f.buffs.length){ f.buffs=[]; emit('combat:purge', {dst:f}); } },
      damage:(src, dst, atk)=>damage(src, dst, atk, 1, true),
      heal:(src, dst, amt, ability)=>heal(src, dst, {impact:'heal', fromSkill:true, ability:ability||null}, amt),
      addStatus:(f, k, v)=>addStatus(f, k, v),
      buff:(f, b)=>{ if(!f.alive || !b.stat) return;
        if(b.stat==='hp'){ const a=f.maxHp*(b.mul-1)+b.add; f.maxHp+=a; f.hp=Math.max(1, f.hp+a); emit('combat:heal', {src:b.src, dst:f, amt:Math.max(0,a), want:Math.max(0,a), overheal:0, atk:{impact:'heal'}, ability:b.ability||null, maxHpUp:true}); return; }
        f.buffs.push({stat:b.stat, mul:b.mul, add:b.add, t:b.dur>0 ? b.dur : Infinity, src:b.src||null, ability:b.ability||null}); emit('combat:buff', {dst:f, buff:b}); },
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
      if(!dst.alive) return; const want=Math.round(amt), a=Math.min(want, dst.maxHp-dst.hp); if(a<=0) return;
      dst.hp+=a; emit('combat:heal', {src, dst, amt:a, want, overheal:want-a, atk, ability:atk.ability||null});
    }
    // 상태 이상: v.src = 건 전투원 (측정용) · 처음 걸릴 때만 'on' 이벤트 (다시 걸리면 지속만 갱신)
    function addStatus(f, key, v){ const had=!!f.st[key]; f.st[key]=v; if(!had) emit('combat:status', {dst:f, key, on:true, src:v.src||null, dur:v.t, mul:v.mul}); else emit('combat:status', {dst:f, key, on:true, refresh:true, src:v.src||null, dur:v.t, mul:v.mul}); }
    function tickStatus(f, dt){
      for(const key of Object.keys(f.st)){
        const s=f.st[key]; s.t-=dt;
        if(key==='burn'){ s.acc+=s.dps*dt; if(s.acc>=1){ const n=Math.floor(s.acc); s.acc-=n; const r=takeHp(f, n);
          emit('combat:hit', {src:s.src, dst:f, dmg:n, lost:r.lost, overkill:r.overkill, raw:n, mitigated:0, dot:true, atk:{impact:'fire'}, ability:s.ability||null});
          skill(f, 'hpBelow'); if(f.hp<=0){ kill(f, s.src); if(!f.alive) return; } } }
        if(s.t<=0){ delete f.st[key]; emit('combat:status', {dst:f, key, on:false}); }
      }
    }
    function kill(f, by){
      if(!f.alive) return;
      // 부활: 내 어빌리티(death) → 같은 편의 어빌리티(allyDying) 순서로 기회를 줌
      const ctx={dying:true, target:by, dyingUnit:f};
      if(f.asc && !f.asc.empty) skill(f, 'death', ctx);
      if(!ctx.revived) for(const o of S.fs){ if(o!==f && o.alive && o.side===f.side && o.asc && !o.asc.empty){ const c2={...ctx, target:f}; skill(o, 'allyDying', c2); if(f.hp>0){ ctx.revived=true; ctx.reviver=c2.reviver; ctx.reviveAbility=c2.reviveAbility; break; } } }
      if(ctx.revived){ emit('combat:heal', {src:ctx.reviver||f, dst:f, amt:f.hp, want:f.hp, overheal:0, atk:{impact:'heal'}, ability:ctx.reviveAbility||null, revive:true}); emit('combat:revive', {f, by:ctx.reviver||f}); return; }
      f.alive=false; f.hp=0; f.deathT=S.t; release(f, f.c, f.r); if(f.mv) release(f, f.mv.c0, f.mv.r0); emit('combat:death', {f, by:by||null});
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
          emit('combat:attack', {src:f, dst, atk});
          heal(f, dst, atk, amt); gainMana(f, rule('manaPerHit')); // 회복도 '공격 성공'
          if(atk.splash) for(const o of friends(f)) if(o!==dst && dist(o,dst)<=atk.splash+0.01) heal(f, o, atk, amt*(atk.splashHeal ?? 0.6)); // 광역 회복: 주변 아군은 splashHeal 배 (기본 0.6)
          return;
        }
        atk=atk.fallback || {kind:'shot', proj:'holy', impact:'holy'};
      }
      if(atk.kind==='melee'){
        emit('combat:attack', {src:f, dst:tgt, atk});
        later(cfg.meleeDelay, ()=>{ if(f.alive) hitArea(f, {x:tgt.x, y:tgt.y}, atk, tgt.alive?tgt:null); });
        return;
      }
      // 투사체
      const sp=atk.projSpeed||cfg.projSpeed;
      if(atk.pierce){
        const dx=tgt.x-f.x, dy=tgt.y-f.y, L=Math.hypot(dx,dy)||1, ux=dx/L, uy=dy/L, len=f.range+0.5;
        const to={x:f.x+ux*len, y:f.y+uy*len}, dur=len/sp;
        emit('combat:attack', {src:f, dst:tgt, atk});
        emit('combat:shot', {src:f, dst:null, from:{x:f.x,y:f.y}, to, dur, atk});
        for(const o of foes(f)){
          const px=o.x-f.x, py=o.y-f.y, along=px*ux+py*uy, off=Math.abs(px*uy-py*ux);
          if(along>0 && along<=len && off<=half(o)+0.15) later(along/sp, ()=>damage(f, o, atk, 1, false));
        }
        return;
      }
      const targets=[tgt]; // 다중 사격: 사거리 안의 가까운 다른 적도
      if((atk.multi||1)>1){ const rest=foes(f).filter(o=>o!==tgt && inRange(f,o)).sort((a,b)=>cellDist(f,a)-cellDist(f,b)); targets.push(...rest.slice(0,atk.multi-1)); }
      emit('combat:attack', {src:f, dst:tgt, atk});
      for(const t of targets){
        const dur=Math.max(0.08, dist(f,t)/sp);
        emit('combat:shot', {src:f, dst:t, from:{x:f.x,y:f.y}, to:{x:t.x,y:t.y}, dur, atk});
        later(dur, ()=>hitArea(f, {x:t.x, y:t.y}, atk, t.alive?t:null)); // 쏜 뒤 시전자가 쓰러져도 날아간 투사체는 맞음
      }
    }

    // ---- 입장 (적): 목표 칸까지 일정한 속도로 부드럽게 걸어 들어옴 (목표 칸은 이미 차지해 둠) ----
    function tickEnter(f, dt){
      f.x-=cfg.enterSpeed*slowMul(f)*dt;
      if(f.x<=f.enterX){ f.x=f.enterX; f.entering=false; emit('combat:arrive', {f}); }
    }

    // ---- 겹침 밀어 내기: 몸이 겹친 두 전투원을 서로 반대로 조금씩 (입장 중인 적·기절은 제외) ----
    function separate(){
      const L=S.fs.filter(f=>f.alive && !f.entering);
      for(let i=0;i<L.length;i++) for(let j=i+1;j<L.length;j++){
        const a=L[i], b=L[j], need=GAP*(a.w+b.w)/2, dx=b.x-a.x, dy=b.y-a.y, d=Math.hypot(dx,dy);
        if(d>=need) continue;
        const ux=d>1e-4 ? dx/d : (a.id<b.id?1:-1), uy=d>1e-4 ? dy/d : 0.3, push=(need-d)*0.5;
        const wa=a.moving?1:0.35, wb=b.moving?1:0.35, k=wa+wb;           // 걷는 쪽이 더 많이 비켜 감
        a.x-=ux*push*2*wa/k; a.y-=uy*push*2*wa/k; b.x+=ux*push*2*wb/k; b.y+=uy*push*2*wb/k;
      }
      for(const f of L){ f.x=Math.max(f.w/2, Math.min(S.cols-f.w/2, f.x)); f.y=Math.max(f.w/2, Math.min(S.rows-f.w/2+0.1, f.y)); }
    }
    // ---- 한 틱 ----
    function step(dt){
      if(!S || S.ended) return;
      S.t+=dt;
      for(let i=S.later.length-1;i>=0;i--) if(S.later[i].t<=S.t){ const l=S.later.splice(i,1)[0]; l.fn(); }
      tickWaves();
      const enemiesEntering=S.waveN===1 && S.fs.some(o=>o.alive && o.entering); // 첫 웨이브가 다 들어올 때까지만 아군이 진형을 지킴
      for(const f of S.fs){
        if(!f.alive) continue;
        tickStatus(f, dt); if(!f.alive) continue;
        if(f.st.stun || f.st.airborne) continue;      // 기절·에어본: 이동·공격·마나 회복 멈춤
        tickBuffs(f, dt); if(f.asc && !f.asc.empty) f.asc.tick(dt, api);
        if(f.maxMana>0){ if(f.manaLock>0) f.manaLock-=dt; else gainMana(f, rule('manaPerSec')*dt);
          if(f.mana>=f.maxMana && !f.entering && foes(f).length) cast(f); if(!f.alive) continue; } // 마나가 차면 스킬 자동 사용
        f.moving=false;
        if(f.entering){ tickEnter(f, dt); continue; }  // 걸어 들어오는 중: 공격 안 함
        f.retarget-=dt;
        if(!f.target || !f.target.alive || !visible(f.target) || f.retarget<=0){ f.target=pickTarget(f); f.retarget=cfg.retarget; }
        const t=f.target;
        if(t) f.face=t.x>=f.x?1:-1; // 바라보는 방향 (화면 연출용)
        f.cd-=dt*slowMul(f);
        // 회복형은 사거리 안에 다친 아군이 있으면 그 자리에서 회복
        const healing=f.atkDef && f.atkDef.kind==='heal' && friends(f).some(o=>o.hp<o.maxHp && inRange(f,o));
        if(healing || (t && inRange(f,t))){ if(f.cd<=0){ f.cd=1/f.aspd; attack(f,t); } continue; }
        if(!t) continue;
        if(f.side==='ally' && enemiesEntering) continue; // 적이 다 들어올 때까지 아군은 진형 유지
        // 사거리 밖: 표적 쪽으로 한 칸 (표적까지 길이 막혔으면 다른 적 아무나 → 그래도 없으면 대기)
        // 자유 필드: 표적 쪽으로 곧장 걸어감 (속도 = 1칸 / cellTime, 에픽은 bigMul배 느림). 겹침은 아래에서 밀어 냄
        const sp=1/(cfg.cellTime*(f.w>1?cfg.bigMul:1))*slowMul(f), dx=t.x-f.x, dy=t.y-f.y, L=Math.hypot(dx,dy)||1;
        f.x+=dx/L*sp*dt; f.y+=dy/L*sp*dt; f.moving=true; f.face=dx>=0?1:-1;
      }
      separate();
      for(const f of S.fs) if(f.alive && !f.entering) syncCR(f);
      emit('combat:tick', {t:S.t});
      const a=S.fs.some(f=>f.alive && f.side==='ally'), e=S.fs.some(f=>f.alive && f.side==='enemy') || pendingCount()>0;
      if(!a || !e || S.t>=S.limit) end(a && !e, a && e);
    }
    function end(win, timeout){
      S.ended=true; S.win=!!win; S.timeout=!!timeout;
      emit('combat:end', {win:!!win, time:S.t, timeout:!!timeout, alive:S.fs.filter(f=>f.alive), pending:pendingCount(), wavesLeft:S.waves.length, seed:S.seed});
    }
    // setup 생략 → 게임 화면의 진형·적 배치. seed 생략 → 무작위 시드 (쓴 시드는 seed()·combat:start·combat:end에 남음)
    function start(setup){
      if(S && !S.ended) return false;
      setup=setup || liveSetup();
      const d=setup.dims, seed=setup.seed!=null ? setup.seed>>>0 : App.Rng.randomSeed();
      const waves=(setup.waves||[]).filter(w=>w && w.length);
      S={t:0, fs:[], later:[], cols:d.cols, rows:d.rows, ended:false, occ:new Map(), seed, rng:App.Rng.create(seed),
        waves:waves.map(w=>w.slice()), queue:[], waveN:1, waveT:0, waveTotal:1+waves.length, gap:setup.waveGap||cfg.waveGap};
      S.limit=cfg.timeLimit+cfg.waveTime*(S.waveTotal-1);
      fid=1;
      const fs=build(setup);
      S.fs=fs; fs.forEach(f=>occupy(f, f.c, f.r));
      for(const p of (setup.enemies||[])) if(!spawnEnemy(p, 1)) S.queue.push({p, wave:1});
      if(!fs.some(f=>f.side==='ally') || !S.fs.some(f=>f.side==='enemy')){ S=null; return false; }
      S.fs.forEach(f=>{ skill(f, 'always'); skill(f, 'battleStart'); });
      emit('combat:start', {fighters:S.fs, seed, waves:S.waveTotal});
      return true;
    }
    function stop(){ if(S && !S.ended) end(false, false); }
    return { start, step, stop, running:()=>!!(S && !S.ended), fighters:()=>S?S.fs:[], state:()=>S, seed:()=>S?S.seed:null,
      occupied:(c,r)=>S ? (S.occ.get(key(c,r)) ?? null) : null };
  }

  // ================= 게임 화면용 인스턴스 (실시간 진행) =================
  const live=create();
  let raf=0, last=0, acc=0;
  function loop(now){
    if(!live.running()) { raf=0; return; }
    const dt=Math.min(0.1, (now-last)/1000)*speed(); last=now; acc+=dt;
    while(acc>=DT && live.running()){ live.step(DT); acc-=DT; }
    raf = live.running() ? requestAnimationFrame(loop) : 0;
  }
  function start(setup){
    if(!live.start(setup)) return false;
    last=performance.now(); acc=0; cancelAnimationFrame(raf); raf=requestAnimationFrame(loop);
    return true;
  }
  function stop(){ live.stop(); cancelAnimationFrame(raf); raf=0; }
  App.combat={ start, stop, running:live.running, fighters:live.fighters, speed, cfg, _step:live.step, occupied:live.occupied, seed:live.seed,
    create, liveSetup };
})();
