'use strict';
/* sim-bot.js — 밸런싱 봇: 화면 없이 한 판(3라운드 · 전투 18번)을 덱빌딩 규칙 그대로 흉내 냄 (docs/design/08-deckbuilding.md)
 *  게임 모듈의 규칙 함수를 그대로 씀 (규칙이 바뀌면 봇도 같이 바뀜):
 *   · 보드 = App.board.Board (시작 덱 직군별 9칸) · 체인 = Board.group + App.board.linked(조커 등 'chain:link' 훅)
 *   · 덱 순환 = App.deck.slide(소진 노드면 미끄러짐) · RESHUFFLE_AT · shuffleKeep(고정 각인은 제자리)
 *   · 소환 가치 = App.chainWorth.compute (각인 · 유물 'chain:worth' 훅) → App.battle.split (9마다 3차 · 3마다 2차)
 *   · 같은 유닛 3기 → 다음 차수 (전직은 이미 있는 직업 쪽으로 — 합성이 이어지게) · 직군 결속은 전투 엔진이 'unit:stats'로
 *   · 골드: 시작 10 · 전투마다 +10 (이기든 지든) · 굴림 COST.summon · 각인 ◆골드 · 보상 건너뛰기 +3
 *   · 보상(전투마다 3장 중 1장): strategy — 'none' 늘 건너뜀 · 'focus' 한 직군에 집중 · 'imprint' 각인 위주
 *   · 상점·강화 주사위·유물은 쓰지 않음 — 보스 뒤 유물 고르기는 건너뛰기(+8G), 계산하는 동안 지금 화면의 유물 효과는 끔
 *  골드가 승패와 상관없이 들어오므로 레벨마다 봇 팀은 앞 전투 결과와 무관 → 레벨별 배율을 따로 맞출 수 있음
 *  제공: App.sim.bot = { teams(o) → {teams:[레벨][판], stats}, play(o) 판 결과 모음, Deck }
 *  필요: App.sim · App.board · App.deck · App.chainWorth · App.battle(split) · App.units · App.enemies · App.items · App.Rng */
(()=>{
  const ORDER=['war','cler','arch','mage']; // 배치 우선순위 (앞열부터)
  function cfg(){
    const G=App.game || {};
    return { cost:(G.COST && G.COST.summon) || 3, startGold:10, stageGold:(G.STAGE_GOLD)||10, baseHp:20, skipGold:3, relicSkipGold:8, layout:(G.ROUND_LAYOUT)||['battle','battle','battle','shop','battle','battle','boss'],
      levels:App.enemies.LEVELS.map((L,i)=>i).filter(i=>App.enemies.LEVELS[i].alt==null), /* 보스 교체 후보는 따로 */ dims:(App.battle && App.battle.dims()) || {cols:11, rows:5, ally:11}, reshuffle:App.deck.RESHUFFLE_AT };
  }

  // ---- 덱 (보드 + 소진 상태) ----
  class Deck {
    constructor(rng, start){
      const B=App.board; this.rng=rng; this.n=B.N; this.model=new B.Board(B.N); this.used=new Set(); this.cycles=0;
      const a=start ? [...start] : Object.keys(B.TYPES).flatMap(k=>Array(B.N*B.N/4).fill(k));
      for(let i=a.length-1;i>0;i--){ const j=rng.int(i+1); [a[i],a[j]]=[a[j],a[i]]; }
      a.forEach((k,i)=>this.model.set(Math.floor(i/B.N), i%B.N, new B.Cell(k)));
    }
    fresh(r,c){ return !this.used.has(r*this.n+c); }
    freshCount(){ return this.n*this.n-this.used.size; }
    counts(){ return this.model.counts(); }
    cell(r,c){ return this.model.get(r,c); }
    set(r,c,patch){ const cl=this.model.get(r,c); this.model.set(r,c, cl.with(patch)); }
    group(r,c){ return this.model.group(r, c, App.board.linked, (y,x)=>this.fresh(y,x)); }
    // 굴림 한 번: 좌표 → 미끄러짐 → 체인 → 가치 → 소진 · 전파 · 골드 → 필요하면 순환
    roll(){
      const s=App.deck.slide(this.model, this.rng.int(this.n), this.rng.int(this.n), (y,x)=>this.fresh(y,x));
      const g=this.group(s.r, s.c), type=this.cell(s.r,s.c).type;
      const cells=g.map(x=>({r:x.r, c:x.c, d:x.d, cell:this.cell(x.r,x.c)}));
      const res=App.chainWorth.compute({type, n:g.length, cells});
      let gold=0;
      for(const p of cells){ if(p.cell.has('gold')) gold+=(App.cellMods ? App.cellMods.GOLD_CELL : 2); if(!p.cell.has('regen')) this.used.add(p.r*this.n+p.c); }
      for(const p of cells) if(p.cell.has('spread')) for(const [y,x] of this.model.neighbors(p.r,p.c)) this.set(y,x,{type:p.cell.type});
      let cycled=false; if(this.freshCount()<App.deck.RESHUFFLE_AT){ this.cycle(); cycled=true; }
      return { type, n:g.length, worth:res.worth, tiers:res.tiers, enh:res.enh, gold, cycled };
    }
    cycle(){
      const cells=[...Array(this.n)].map((_,r)=>[...Array(this.n)].map((_,c)=>this.cell(r,c)));
      const out=App.deck.shuffleKeep(cells, cl=>cl.has('anchor'), ()=>this.rng.next());
      out.forEach((row,r)=>row.forEach((cl,c)=>this.model.set(r,c,cl))); this.used.clear(); this.cycles++;
    }
  }

  // ---- 유닛 · 전직 · 합성 ----
  const kids=(type, job)=>App.units.children(type, job).map(k=>typeof k==='string' ? k : k.id);
  function chooseJob(units, type, job, tier, rng){ // 다음 차수 직업: 같은 (직군·직업·단계) 유닛이 가장 많은 쪽 (합성이 이어지게), 같으면 무작위
    const ks=kids(type, job); if(!ks.length) return job;
    const score=k=>units.filter(u=>u.type===type && u.job===k && u.tier===tier).length;
    const best=Math.max(...ks.map(score)), tied=ks.filter(k=>score(k)===best); return tied[rng.int(tied.length)];
  }
  // 반환: 자동 판매된 골드 (자리가 없을 때 — 필드 상한 + 대기석이 가득) · 아니면 0
  function spawn(units, type, tier, enh, rng, max){
    if(units.length>=max) return App.sell ? App.sell.priceOf({tier:Math.min(3,tier), awk:Math.max(0,tier-3)}) : 1;
    let job=null;
    const awk=Math.max(0, tier-3); tier=Math.min(3, tier); // (단계 4·5 = 3차 각성)
    if(tier>=2) job=chooseJob(units, type, null, 2, rng); if(tier>=3) job=chooseJob(units, type, job, 3, rng);
    units.push({type, job, tier, awk, enh:[...enh]}); merge(units, rng); return 0;
  }
  function merge(units, rng){
    for(let again=true; again;){
      again=false; const g={};
      for(const u of units){ if(u.tier>=3 && (u.awk||0)>=2) continue; const k=u.type+'|'+(u.job||'')+'|'+u.tier+'|'+(u.awk||0); (g[k]=g[k]||[]).push(u); }
      for(const k in g){ const a=g[k]; if(a.length<3) continue;
        const [keep, ...rest]=a.slice(0,3); for(const r of rest) units.splice(units.indexOf(r),1);
        keep.enh=[...new Set([...keep.enh, ...rest.flatMap(r=>r.enh)])];
        if(keep.tier>=3) keep.awk=(keep.awk||0)+1; else { keep.tier++; keep.job=chooseJob(units, keep.type, keep.job, keep.tier, rng); }
        again=true; break; }
    }
  }
  const level=u=>(u.awk ? 3+u.awk : u.tier);
  // 필드에 낼 유닛 = 단계 높은 순으로 cap기 (나머지는 대기석 — 전투에 안 나감), 배치는 직군 순서대로 앞열부터
  function place(units, dims, cap){
    const slots=App.battle && App.battle.deployOrder ? App.battle.deployOrder(dims) : (()=>{ const rows=[...Array(dims.rows).keys()].sort((a,b)=>Math.abs(a-(dims.rows-1)/2)-Math.abs(b-(dims.rows-1)/2)); const o=[]; for(let c=dims.ally-1;c>=0;c--) for(const r of rows) o.push(r*dims.ally+c); return o; })(); // (게임과 같은 자동 배치 순서)
    const pick=[...units].sort((a,b)=>level(b)-level(a)).slice(0, cap ?? units.length);
    const sorted=pick.sort((a,b)=>ORDER.indexOf(a.type)-ORDER.indexOf(b.type) || b.tier-a.tier || (b.awk||0)-(a.awk||0));
    return sorted.map((u,i)=>({job:u.job||u.type, tier:u.tier, awk:u.awk||0, enh:u.enh, slot:slots[i]}));
  }

  // ---- 보상 (3장 중 1장) ----
  const RAR={ common:70, uncommon:25, rare:5 };
  function offers(deck, rng){
    const pool=App.items.all().filter(i=>i.kind==='node'), cnt=deck.counts(), out=[];
    const w=it=>it.group==='focus' && it.type ? 1+2*((cnt[it.type]||0)/36) : 1;
    for(let k=0;k<3;k++){
      let x=rng.next()*100, rar='common'; for(const r in RAR){ x-=RAR[r]; if(x<0){ rar=r; break; } }
      let cand=pool.filter(i=>i.rarity===rar && !out.includes(i)); if(!cand.length) cand=pool.filter(i=>!out.includes(i)); if(!cand.length) break;
      const tw=cand.reduce((a,i)=>a+w(i),0); let y=rng.next()*tw, pick=cand[0]; for(const i of cand){ y-=w(i); if(y<0){ pick=i; break; } } out.push(pick);
    }
    return out;
  }
  const IMPRINT_PRI=['amp','twin','wild','spread','regen','armed','guard','gold','anchor']; // (동화는 봇 덱이 따라가기를 흉내 내지 않으므로 고르지 않음)
  const modOf=it=>it.mod || ({'node-joker':'wild','node-mimic':'mimic','node-spread':'spread'})[it.id];
  function draft(deck, strategy, main, rng){
    if(strategy==='none') return 'skip';
    const offer=offers(deck, rng), cnt=deck.counts();
    let pick=null;
    if(strategy==='focus'){ pick=offer.find(i=>i.group==='focus' && i.type===main && i.id.startsWith('bigfocus')) || offer.find(i=>i.group==='focus' && i.type===main); }
    if(!pick){ const im=offer.filter(i=>i.group==='imprint').sort((a,b)=>IMPRINT_PRI.indexOf(modOf(a))-IMPRINT_PRI.indexOf(modOf(b))); pick=im[0] || null; }
    if(!pick) return 'skip';
    const cells=[]; deck.model.forEach((cl,r,c)=>cells.push({r,c,cl}));
    if(pick.group==='focus'){
      const n=pick.id.startsWith('bigfocus') ? 3 : 2, T=pick.type;
      // 그 직군 칸과 맞닿은 칸부터 바꿈 (덩어리를 키움)
      const adj=p=>deck.model.neighbors(p.r,p.c).filter(([y,x])=>deck.cell(y,x).type===T).length;
      cells.filter(p=>p.cl.type!==T).sort((a,b)=>adj(b)-adj(a) || rng.next()-0.5).slice(0,n).forEach(p=>deck.set(p.r,p.c,{type:T}));
    } else {
      const key=modOf(pick), target=strategy==='focus' ? main : Object.entries(cnt).sort((a,b)=>b[1]-a[1])[0][0];
      const cand=cells.filter(p=>!p.cl.has(key)).sort((a,b)=>(b.cl.type===target)-(a.cl.type===target) || rng.next()-0.5);
      const ex=['wild','mimic','spread'].includes(key) ? ['wild','mimic','spread'].filter(m=>m!==key) : [];
      cand.slice(0, pick.count||1).forEach(p=>deck.set(p.r, p.c, {addMod:key, removeMod:ex}));
    }
    return pick.id;
  }

  // ---- 레벨마다 봇 팀 ----
  function teams(o={}){
    if(App.relics) App.relics.mute(true); // 지금 화면의 유물이 봇 계산에 끼지 않게
    try{ return teamsRaw(o); } finally { if(App.relics) App.relics.mute(false); }
  }
  function teamsRaw(o){
    const C=cfg(), runs=o.runs||100, base=o.seed||11000, strategy=o.strategy||'focus', out=C.levels.map(()=>[]), slotsN=C.dims.ally*C.dims.rows;
    // 필드 상한(라운드별) + 대기석 — 게임과 같은 규칙 (docs/design/09-bench-cap.md). o.noCap = 예전처럼 25칸 전부
    const CAPS=o.noCap ? [slotsN,slotsN,slotsN] : ((App.game && App.game.FIELD_CAP) || [6,8,10]), BENCH=o.noCap ? 0 : (o.bench ?? ((App.battle && App.battle.BENCH) || 8));
    const st={ summons:0, cells:0, worth:0, cycles:0, worthHist:{}, end:{1:0,2:0,3:0}, units:0, picks:{}, made:0, sold:0, soldGold:0, manualSold:0, field:C.levels.map(()=>0), bench:C.levels.map(()=>0), awk:0 };
    for(let s=0;s<runs;s++){
      const rng=App.Rng.create(base+s), deck=new Deck(rng), units=[]; let gold=C.startGold, lv=0;
      const main=o.main || ORDER[rng.int(4)];
      for(let r=1;r<=3;r++) for(const type of C.layout){
        if(type==='shop'){ continue; } // (상점은 쓰지 않음 — 굴림은 전투 스테이지 준비 때)
        const cap=Math.min(slotsN, CAPS[r-1]), max=Math.min(slotsN+BENCH, cap+BENCH);
        // 자리가 가득이면 짝 없는 가장 약한 유닛을 팔아 자리를 만든 뒤 굴림 (사람도 그렇게 함 — 짝이 있는 재료는 남김)
        const keyOf=u=>u.type+'|'+(u.job||'')+'|'+u.tier+'|'+(u.awk||0);
        const sellJunk=()=>{ const cnt={}; units.forEach(u=>cnt[keyOf(u)]=(cnt[keyOf(u)]||0)+1); const junk=units.filter(u=>cnt[keyOf(u)]<2 && level(u)<=2).sort((a,b)=>level(a)-level(b))[0]; if(!junk) return false;
          units.splice(units.indexOf(junk),1); const p=App.sell ? App.sell.priceOf(junk) : 1; gold+=p; st.manualSold++; return true; };
        while(gold>=C.cost && (units.length<max || sellJunk())){ gold-=C.cost; const x=deck.roll(); gold+=x.gold;
          st.summons++; st.cells+=x.n; st.worth+=x.worth; st.worthHist[x.worth]=(st.worthHist[x.worth]||0)+1;
          for(const t of x.tiers){ st.made++; const sold=spawn(units, x.type, t, x.enh, rng, max); if(sold){ st.sold++; st.soldGold+=sold; gold+=sold; } } }
        out[lv].push(place(units, C.dims, cap)); st.field[lv]+=Math.min(cap, units.length); st.bench[lv]+=Math.max(0, units.length-cap); lv++;
        gold+=C.stageGold;
        if(type==='boss'){ gold+=C.relicSkipGold; continue; } // 보스 뒤 보상은 유물 고르기 — 봇은 유물을 쓰지 않으므로 건너뛰기 골드
        const p=draft(deck, strategy, main, rng); st.picks[p]=(st.picks[p]||0)+1; if(p==='skip') gold+=C.skipGold;
      }
      st.cycles+=deck.cycles; units.forEach(u=>{ st.end[u.tier]++; if(u.awk) st.awk++; }); st.units+=units.length;
    }
    return { teams:out, stats:{ runs, strategy, perStageSummons:st.summons/runs/18, avgChain:st.cells/st.summons, avgWorth:st.worth/st.summons, cyclesPerRun:st.cycles/runs,
      endUnits:st.units/runs, endTiers:{1:st.end[1]/runs, 2:st.end[2]/runs, 3:st.end[3]/runs}, endAwakened:st.awk/runs, worthHist:st.worthHist, picks:st.picks,
      autosoldPct:st.made ? st.sold/st.made : 0, manualSoldPerRun:st.manualSold/runs, autosoldGoldPerRun:st.soldGold/runs, fieldByLevel:st.field.map(x=>+(x/runs).toFixed(1)), benchByLevel:st.bench.map(x=>+(x/runs).toFixed(1)) } };
  }
  // 판 결과: 레벨별 승률(기지 체력과 상관없이 모두 싸움) · 완주율(기지 체력 규칙 적용) · 전투 시간
  function play(o={}){
    const C=cfg(), T=o.teams || teams(o), tm=T.teams, runs=tm[0].length, base=(o.seed||11000)+50000;
    const lv=C.levels.map(()=>({win:0, n:0, time:0, timeout:0}));
    const hp=Array(runs).fill(C.baseHp), alive=Array(runs).fill(true);
    for(const i of C.levels){
      for(let s=0;s<runs;s++){
        const r=App.sim.run(App.sim.setup({allies:tm[i][s], level:i}), base+i*1000+s);
        const L=lv[i]; L.n++; L.time+=r.time; if(r.timeout) L.timeout++;
        if(r.win) L.win++;
        else { const left=r.units.filter(u=>u.side==='enemy' && !u.summon && u.endHp>0).length+(r.wavesLeft||0); if(alive[s]){ hp[s]-=(App.game && App.game.lossDamage ? App.game.lossDamage(left) : Math.max(1,left)); if(hp[s]<=0) alive[s]=false; } }
      }
    }
    return { runs, stats:T.stats, levels:lv.map((L,i)=>({lv:i, win:+(L.win/L.n).toFixed(3), time:+(L.time/L.n).toFixed(1), timeout:+(L.timeout/L.n).toFixed(3)})),
      clear:alive.filter(Boolean).length/runs };
  }
  App.sim=App.sim||{}; App.sim.bot={ teams, play, Deck, merge, place, offers };
})();
