'use strict';
/* devtools.js — 테스트용 명령 모음 (개발 도구 매니저)
 *
 *  DevTools 클래스 하나가 테스트 명령을 모아 둠 → 패널 버튼 · 단축키 · 콘솔(App.dev.run('id'))로 실행
 *   · ` (백틱) : 개발 도구 패널 열기/닫기 — 묶음별 버튼, 단축키 표시
 *   · Shift + 글자 : 명령 바로 실행 (게임 단축키보다 먼저 가로채서 겹치지 않음. 입력칸에 쓰는 중엔 무시)
 *   · Shift + 노드 클릭 : 그 노드에서 바로 소환 (주사위 없이 결과 지정 — 노드 효과 시험용)
 *   · 설정창(⚙)의 '🛠 치트' 탭에도 같은 명령 목록 (cheatSlot 칸이 있으면)
 *  다른 모듈도 자기 명령을 등록할 수 있음: App.dev.register({id, group, name, key:'Shift+X', run(), desc})
 *  게임 코드는 이 파일을 몰라도 됨 — index.html에서 이 파일 한 줄을 빼면 개발 도구만 사라짐
 *  필요: 없음 (있는 모듈만 씀: App.game · App.battle · App.board · App.items · App.combat · App.enh …) */
(()=>{
  const $=App.$;
  class DevTools {
    constructor(){ this.cmds=new Map(); this.keys=new Map(); this.open=false; this.log=[]; }
    register(cmd){ // {id, group, name, key?, desc?, run}
      this.cmds.set(cmd.id, cmd); if(cmd.key) this.keys.set(cmd.key.toLowerCase(), cmd.id); if(this.booted) this.render(); return this;
    }
    async run(id, ...args){
      const c=this.cmds.get(id); if(!c) return console.warn('[dev] 없는 명령', id);
      try{ const r=await c.run(...args); this.toast(`🛠 ${c.name}${typeof r==='string'?' — '+r:''}`); return r; }
      catch(e){ console.error('[dev]', id, e); this.toast(`⚠ ${c.name} 실패: ${e.message}`); }
    }
    list(){ return [...this.cmds.values()]; }
    toggle(v){ this.open = v ?? !this.open; $('devPanel').classList.toggle('show', this.open); if(this.open) this.render(); }
    // 명령 목록을 그리는 곳: ` 패널(#devBody) + 설정창 '치트' 탭(#cheatSlot, 있으면)
    render(){
      const groups={}; for(const c of this.cmds.values()) (groups[c.group||'기타']=groups[c.group||'기타']||[]).push(c);
      const html=Object.entries(groups).map(([g,list])=>`<div class="dvG"><h5>${g}</h5>${list.map(c=>`<button data-id="${c.id}" title="${c.desc||''}">${App.pxIcons ? App.pxIcons(c.name) : c.name}${c.key?`<kbd>${c.key.replace('Shift+','⇧')}</kbd>`:''}</button>`).join('')}</div>`).join('');
      for(const box of [$('devBody'), $('cheatSlot')]){ if(!box) continue; box.innerHTML=html; box.querySelectorAll('button[data-id]').forEach(b=>b.onclick=()=>this.run(b.dataset.id)); }
    }
    toast(msg){ const t=$('devToast'); if(!t) return; t.textContent=msg; if(App.pxIcons) t.innerHTML=App.pxIcons(t.innerHTML); t.classList.remove('show'); void t.offsetWidth; t.classList.add('show'); }
  }
  const dev=new DevTools();
  App.dev=dev;

  App.injectCSS(`
#devPanel{position:fixed;left:16px;top:60px;bottom:16px;z-index:60;width:520px;display:none;flex-direction:column;border-radius:16px;background:rgba(12,16,23,.97);border:2px solid #ff9f43;box-shadow:0 20px 60px rgba(0,0,0,.6)}
#devPanel.show{display:flex}
#devPanel .hd{display:flex;align-items:center;justify-content:space-between;padding:14px 18px;border-bottom:1px solid #2e3744}
#devPanel .hd b{font-size:24px;color:#ffbf7a} #devPanel .hd small{font-size:15px;color:var(--muted);margin-left:8px}
#devPanel .hd button{font-size:20px;width:46px;height:42px;padding:0}
#devBody{overflow:auto;padding:10px 16px 18px}
.dvG h5{margin:12px 0 8px;font-size:17px;color:#ffbf7a}
.dvG button{display:inline-flex;align-items:center;gap:8px;margin:0 8px 8px 0;font-size:17px;padding:9px 12px}
.dvG button:hover{border-color:#ffbf7a}
#cheatSlot .dvG h5{font-size:20px;margin:16px 0 10px} #cheatSlot .dvG:first-child h5{margin-top:0}
#cheatSlot .dvG button{font-size:19px;padding:11px 15px} #cheatSlot .dvG kbd{font-size:16px}
.dvG kbd{font-family:inherit;font-size:14px;padding:1px 7px;border-radius:6px;background:#2a313c;border:1px solid #3a4658;color:#ffd9b0}
#devToast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:61;padding:10px 20px;border-radius:12px;background:rgba(40,24,8,.95);border:1px solid #ff9f43;color:#ffd9b0;font-size:18px;font-weight:700;opacity:0;pointer-events:none}
#devToast.show{animation:devToast 1.8s ease-out}
@keyframes devToast{0%{opacity:0;transform:translate(-50%,10px)}10%{opacity:1;transform:translateX(-50%)}80%{opacity:1}100%{opacity:0}}
#devBadge{position:fixed;left:12px;bottom:10px;z-index:59;font-size:17px;color:#ffbf7a;opacity:.65;pointer-events:none}`);

  // ---------------- 도우미 ----------------
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const G=()=>App.game, st=()=>App.game && App.game.state();
  const rnd=n=>Math.floor(Math.random()*n);
  const TYPES=()=>Object.keys(App.board.TYPES);
  const undo=[]; // 보드 되돌리기용 스냅숏 (개발 명령이 보드를 바꾸기 전에 저장)
  const keep=()=>{ undo.push(App.board.snapshot()); if(undo.length>20) undo.shift(); };
  function summonAt(r, c, keys){ // 주사위 없이 이 노드를 결과로 (보드 연출·노드 효과·소환 그대로)
    if(App.dice && App.dice.rolling) return '주사위가 굴러가는 중';
    App.emit('result', {r:r+1, c:c+1, type:App.board.type(r,c)}); if(keys && keys.length) App.emit('enh:apply', {r:r+1, c:c+1, keys});
    return `${r+1}행 ${c+1}열 ${App.board.TYPES[App.board.type(r,c)].name}`;
  }
  function endBattle(win){
    if(!App.combat) return '전투 모듈 없음';
    if(!App.combat.running()){
      if(st() && st().type==='shop') return '상점에서는 전투 없음';
      if(!App.battle.units().length) App.battle.units().push({uid:990000+rnd(9999), type:'war', job:null, tier:1, n:1, enh:[], slot:4});
      if(!App.request('battle') || !App.combat.start()) return '전투를 시작할 수 없음';
    }
    for(const f of App.combat.fighters()) if(f.side===(win?'enemy':'ally')) f.alive=false;
    App.combat._step(1/60); return win?'승리':'패배';
  }
  async function skipTo(pred, max=25){ for(let k=0;k<max;k++){ const s=st(); if(!s || s.phase==='over') return '게임 종료 상태'; if(pred(s)) return s.id; if(App.combat && App.combat.running()) App.combat.stop(); await sleep(10); G().next(); await sleep(20); } return '못 찾음'; }

  // ---------------- 기본 명령 ----------------
  const R=c=>dev.register(c);
  // 진행
  R({id:'win',  group:'진행', name:'전투 즉시 승리', key:'Shift+W', desc:'전투 중이면 적 전멸, 아니면 지금 진형으로 시작해서 바로 승리', run:()=>endBattle(true)});
  R({id:'lose', group:'진행', name:'전투 즉시 패배', key:'Shift+L', run:()=>endBattle(false)});
  R({id:'next', group:'진행', name:'다음 스테이지로 건너뛰기', key:'Shift+N', desc:'전투 없이 넘어감', run:async()=>{ if(App.combat && App.combat.running()) App.combat.stop(); await sleep(10); G().next(); return st().id; }});
  R({id:'shopHere', group:'진행', name:'상점 바로 열기 (지금 스테이지에서)', key:'Shift+S', desc:'상점 스테이지까지 가지 않고 바로 상점 — 닫으면 스테이지 그대로', run:()=>{ if(!App.shop) return '상점 모듈 없음'; App.shop.openHere(); return '열림'; }});
  R({id:'shop', group:'진행', name:'다음 상점 스테이지로 이동', run:()=>skipTo(s=>s.type==='shop')});
  R({id:'boss', group:'진행', name:'다음 보스로', key:'Shift+B', run:()=>skipTo(s=>s.type==='boss')});
  R({id:'round',group:'진행', name:'다음 라운드로', key:'Shift+O', run:()=>{ const r=st().round; return skipTo(s=>s.round>r); }});
  R({id:'restart', group:'진행', name:'새 판 시작', key:'Shift+R', run:()=>{ G().restart(); return '1-1'; }});
  R({id:'hp', group:'진행', name:'기지 체력 +10', key:'Shift+H', run:()=>{ G().run().hp+=10; G().refund(0,'dev'); return '기지 '+G().run().hp; }});
  // 경제
  R({id:'gold', group:'경제', name:'골드 +50', key:'Shift+G', run:()=>{ G().refund(50,'dev'); return st().gold+'G'; }});
  R({id:'gold0', group:'경제', name:'골드 0으로', run:()=>{ G().spend(st().gold,'dev'); return '0G'; }});
  // 소환
  R({id:'summon', group:'소환', name:'무작위 노드에서 소환', key:'Shift+Q', run:()=>summonAt(rnd(App.board.N), rnd(App.board.N))});
  TYPES().forEach((k,i)=>R({id:'summon-'+k, group:'소환', name:`${App.board.TYPES[k].ico} ${App.board.TYPES[k].name} 소환`, key:'Shift+'+'ZXCV'[i], run:()=>{
    const cells=[]; App.board.model().forEach((cl,r,c)=>{ if(cl.type===k) cells.push([r,c]); }); if(!cells.length) return '보드에 없음'; const [r,c]=cells[rnd(cells.length)]; return summonAt(r,c); }}));
  R({id:'summon3', group:'소환', name:'3성 유닛 소환 (승급 ×2)', key:'Shift+T', run:()=>summonAt(rnd(App.board.N), rnd(App.board.N), ['promote','promote'])});
  R({id:'clone', group:'소환', name:'복제+승급 소환', run:()=>summonAt(rnd(App.board.N), rnd(App.board.N), ['clone','promote'])});
  R({id:'clear', group:'소환', name:'진형 비우기', key:'Shift+K', run:()=>{ App.battle.clear(); return '유닛 0'; }});
  R({id:'enh', group:'소환', name:'강화 무작위 충전 (무료)', key:'Shift+Y', run:()=>{ App.emit('die:settled', {i:2, val:1+rnd(6)}); return '충전'; }});
  R({id:'grantAb', group:'소환', name:'무작위 유닛에 무작위 어빌리티 부여 (아이템 시험)', key:'Shift+M', desc:'App.units.grant — 다음 전투부터', run:()=>{ const us=App.battle.units(), all=App.abilities ? App.abilities.all() : []; if(!us.length || !all.length) return '유닛 없음'; const u=us[rnd(us.length)], a=all[rnd(all.length)]; App.units.grant(u, a.id, 'dev'); return `${u.name||u.type} ← ${a.icon} ${a.name}`; }});
  // 보드
  R({id:'shuffle', group:'보드', name:'보드 균등 섞기', key:'Shift+F', run:()=>{ keep(); App.board.shuffle('dev'); return '섞음'; }});
  R({id:'undo', group:'보드', name:'보드 되돌리기', key:'Shift+U', desc:'개발 명령으로 바꾸기 전 보드로', run:()=>{ const s=undo.pop(); if(!s) return '되돌릴 것 없음'; App.board.restore(s,'dev-undo'); return `남은 ${undo.length}`; }});
  R({id:'mono', group:'보드', name:'보드 전부 한 직군', run:()=>{ keep(); const k=TYPES()[rnd(4)]; App.board.setGrid([...Array(App.board.N)].map(()=>Array(App.board.N).fill(k)),'dev'); return App.board.TYPES[k].name; }});
  R({id:'clearmods', group:'보드', name:'노드 속성 모두 지우기', run:()=>{ keep(); return App.board.transform(cl=>cl.mods.length?{mods:[]}:null,'dev')+'개'; }});
  // 아이템: 등록된 아이템을 무료로 바로 사용 (노드 아이템은 노드 클릭)
  App.onBoot(()=>{ (App.items ? App.items.all() : []).forEach((it,i)=>R({id:'item-'+it.id, group:'아이템 (무료)', name:`${it.icon} ${it.name}`, key:i<3?'Shift+'+'IJP'[i]:null, run:async()=>{ keep(); return (await it.acquire()) ? '사용' : '취소'; }})); });
  // 전투
  R({id:'speed', group:'전투', name:'전투 속도 1배 ↔ 4배', key:'Shift+A', run:()=>{ const v=App.settings.val.combatSpd>=4?1:4; App.setSetting('combatSpd', v); return v+'배'; }});
  R({id:'fx', group:'전투', name:'보드 연출 속도 1배 ↔ 3배', run:()=>{ const v=App.settings.val.fxSpeed>=3?1:3; App.setSetting('fxSpeed', v); return v+'배'; }});

  // ---------------- 입력 ----------------
  const typing=()=>/INPUT|SELECT|TEXTAREA/.test(document.activeElement && document.activeElement.tagName);
  addEventListener('keydown', e=>{
    if(typing()) return;
    if(e.code==='Backquote' && !e.shiftKey){ e.preventDefault(); e.stopImmediatePropagation(); dev.toggle(); return; }
    if(!e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
    const letter=/^Key([A-Z])$/.exec(e.code); if(!letter) return;
    const id=dev.keys.get(('shift+'+letter[1]).toLowerCase()); if(!id) return;
    e.preventDefault(); e.stopImmediatePropagation(); dev.run(id); // 게임 단축키(E·F·D·M …)보다 먼저 처리
  }, true);
  App.onBoot(()=>{
    document.body.insertAdjacentHTML('beforeend', (App.pxIcons || (h=>h))(`<div id="devPanel"><div class="hd"><span><b>🛠 개발 도구</b><small>\` 열기/닫기 · ⇧+글자 바로 실행 · ⇧+노드 클릭 = 그 노드에서 소환</small></span><button id="bDevClose">✕</button></div><div id="devBody"></div></div>
      <div id="devToast"></div><div id="devBadge">🛠 \` 개발 도구</div>`));
    $('bDevClose').onclick=()=>dev.toggle(false);
    dev.booted=true; dev.render(); // 설정창 '치트' 탭에도 목록 표시 (이후 등록되는 명령도 자동 반영)
    const b=$('board'); if(b) b.addEventListener('click', e=>{ // Shift+노드 클릭 → 그 노드에서 소환
      if(!e.shiftKey || (App.nodeTarget && App.nodeTarget.active())) return;
      const el=e.target.closest('.cell'), m=el && /^c(\d+)_(\d+)$/.exec(el.id); if(!m) return;
      e.stopPropagation(); dev.toast('🛠 '+summonAt(+m[1], +m[2]));
    }, true);
  });
})();
