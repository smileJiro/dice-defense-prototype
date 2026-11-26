'use strict';
/* enemies.js — 적군 배치 (전투 화면 그리드의 적군 칸 위)
 *  그림: art/enemy_*.png (원본 assets/몬스터 아틀라스, scratchpad의 crop_monsters.ps1로 다시 만들 수 있음)
 *  그림은 오른쪽을 보고 있음 → 적군은 왼쪽을 보도록 좌우반전 (App.img의 facing/want)
 *  에픽 몬스터는 2×2 칸 차지. 단계(LEVELS)는 아래 표만 고치면 됨. 좌표는 적군 영역 기준: 열 0 = 아군과 맞닿은 앞열
 *  필요: App.battle(battle.js)의 grid()/dims(), 단계 선택은 #levelSlot이 있으면 그 자리에 (예: 설정 서랍)
 *  보냄: level:changed {index, level}
 *  제공: App.enemies = { ENEMIES, LEVELS, setLevel(i), placed(), refresh() } */
(()=>{
  const $=App.$, WANT='left'; // 적군이 화면에서 바라볼 방향
  const ENEMIES={
    // 능력치는 임시 (툴팁 표시용): hp 체력 · atk 공격 · def 방어 · aspd 초당 공격 · range 사거리(칸)
    goblin:  {name:'고블린',    src:'art/enemy_goblin.png',   w:1, h:1, facing:'right', role:'근접', hp:520, atk:40, def:10, aspd:1.2, range:1, desc:'빠르게 달려들어 단검으로 찌름'},
    skeleton:{name:'해골 궁수', src:'art/enemy_skeleton.png', w:1, h:1, facing:'right', role:'원거리', hp:300, atk:50, def:4, aspd:0.9, range:4, desc:'뒤에서 화살로 약한 아군을 노림'},
    cultist: {name:'광신도',    src:'art/enemy_cultist.png',  w:1, h:1, facing:'right', role:'마법', hp:340, atk:65, def:5, aspd:0.6, range:3, desc:'불꽃 마법으로 주변 칸까지 태움'},
    orcboss: {name:'오크 대장', src:'art/enemy_orcboss.png',  w:2, h:2, facing:'right', role:'에픽', hp:4200, atk:120, def:30, aspd:0.6, range:1, epic:true, desc:'망치로 내려쳐 주변 아군을 함께 때림 · 체력이 절반 아래면 분노'},
  };
  // 단계 설계 (임시): [종류, 열, 줄]. 열 0 = 앞열(아군 쪽), 줄 0 = 맨 위. 적군 영역 = 3열 × 5줄 기준
  const LEVELS=[
    { name:'1단계 · 정찰대', desc:'고블린 둘이 앞을 막고 해골 궁수가 뒤에서 쏨',
      units:[['goblin',0,1],['goblin',0,3],['skeleton',2,2]] },
    { name:'2단계 · 광신도의 의식', desc:'고블린이 양 끝을 지키고, 광신도 둘이 가운데서 마법, 궁수가 뒤를 받침',
      units:[['goblin',0,0],['goblin',0,4],['cultist',1,1],['cultist',1,3],['skeleton',2,2]] },
    { name:'3단계 · 오크 대장', desc:'에픽 오크 대장(2×2)을 고블린 둘이 앞에서 호위, 양 뒤 모서리에 궁수와 광신도', boss:true,
      units:[['orcboss',1,1],['goblin',0,1],['goblin',0,2],['cultist',2,0],['skeleton',2,4]] },
  ];
  App.enemies={ ENEMIES, LEVELS };
  let level=2; try{ const v=+localStorage.getItem('coordDice.level'); if(LEVELS[v]) level=v; }catch(e){}

  App.injectCSS(`
#enemyLayer{position:absolute;inset:0;display:grid;grid-template-columns:repeat(var(--cols),1fr);grid-template-rows:repeat(var(--rows),1fr);gap:4px;pointer-events:none;z-index:2}
#allyGrid{position:relative}
.en{position:relative;border-radius:9px;overflow:hidden;pointer-events:auto;background:radial-gradient(circle at 50% 35%,#5a2a2e,#2a1214 75%);border:2px solid #b24a52;box-shadow:0 4px 0 rgba(0,0,0,.4),inset 0 0 18px rgba(0,0,0,.6);animation:enIn .45s cubic-bezier(.2,1.4,.4,1) both}
.en img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.en small{position:absolute;left:0;right:0;bottom:6px;text-align:center;font-size:clamp(9px,calc(1.1vh / var(--uiz,1)),12px);font-weight:700;color:#ffd9d9;text-shadow:0 1px 2px #000,0 0 4px #000;white-space:nowrap}
.en .hp{position:absolute;left:8%;right:8%;bottom:2px;height:4px;border-radius:2px;background:rgba(0,0,0,.6);overflow:hidden}
.en .hp i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#ff5d5d,#e23a3a)}
.en .role{position:absolute;top:3px;right:4px;font-size:9px;padding:0 4px;border-radius:4px;background:rgba(0,0,0,.6);color:#ffb3b3}
.en.epic{border:3px solid #ffb23e;box-shadow:0 0 0 2px rgba(0,0,0,.6),0 0 26px 6px rgba(255,90,40,.45),inset 0 0 30px rgba(0,0,0,.6);animation:enIn .55s cubic-bezier(.2,1.4,.4,1) both,epicPulse 2.4s ease-in-out .6s infinite}
.en.epic small{font-size:clamp(12px,calc(1.6vh / var(--uiz,1)),17px);bottom:10px;color:#ffe2a8}
.en.epic .hp{height:6px;bottom:3px}
.en.epic .role{font-size:11px;background:#ffb23e;color:#2a1405;font-weight:800;letter-spacing:1px}
@keyframes enIn{0%{opacity:0;transform:translateX(30px) scale(.85)}100%{opacity:1;transform:none}}
@keyframes epicPulse{50%{box-shadow:0 0 0 2px rgba(0,0,0,.6),0 0 40px 12px rgba(255,90,40,.65),inset 0 0 30px rgba(0,0,0,.6)}}
.levelRow select{width:100%;background:#11151a;color:var(--text);border:1px solid var(--line);border-radius:6px;padding:5px 6px;font:inherit}
.levelRow .d{font-size:11px;color:var(--muted);margin-top:4px;line-height:1.5}`);

  function render(){
    const g=App.battle && App.battle.grid(); if(!g) return;
    const {cols, rows, ally}=App.battle.dims(), ew=cols-ally;
    let layer=$('enemyLayer'); if(!layer){ layer=document.createElement('div'); layer.id='enemyLayer'; g.appendChild(layer); }
    const L=LEVELS[level], used=new Set();
    placed=[];
    layer.innerHTML=L.units.map(([k,c,r],i)=>{
      const e=ENEMIES[k]; if(!e) return '';
      if(c<0 || r<0 || c+e.w>ew || r+e.h>rows) return ''; // 영역 밖
      const cells=[]; for(let y=r;y<r+e.h;y++) for(let x=c;x<c+e.w;x++) cells.push(y*ew+x);
      if(cells.some(x=>used.has(x))) return ''; cells.forEach(x=>used.add(x)); // 겹침
      placed.push({k, col:ally+c, row:r, w:e.w, h:e.h}); // 전투 엔진용: 그리드 전체 기준 칸 좌표
      return `<div class="en${e.epic?' epic':''}" data-k="${k}" style="grid-column:${ally+c+1} / span ${e.w};grid-row:${r+1} / span ${e.h};animation-delay:${i*0.08}s">
        ${App.img(e.src,{facing:e.facing, want:WANT})}<span class="role">${e.epic?'EPIC':e.role}</span><small>${e.name}</small><div class="hp"><i></i></div></div>`;
    }).join('');
    const cnt=$('battleCount'); if(cnt) cnt.textContent=`${L.name}${L.boss?' · 보스':''} — 적 ${L.units.length}`;
    App.emit('level:changed', {index:level, level:L});
  }
  function setLevel(i){ if(!LEVELS[i]) return; level=i; try{ localStorage.setItem('coordDice.level', i); }catch(e){} render(); if($('levelDesc')) $('levelDesc').textContent=LEVELS[i].desc; }
  App.enemies.setLevel=setLevel;
  let placed=[];
  App.enemies.placed=()=>placed.map(p=>({...p})); // 지금 배치된 적 [{k, col, row, w, h}] (combat.js가 전투 시작 때 읽음)
  App.enemies.refresh=render;                     // 전투가 끝난 뒤 다시 배치

  App.onBoot(()=>{
    render();
    const slot=$('levelSlot'); if(!slot) return;
    slot.innerHTML=`<div class="levelRow"><select id="levelSel">${LEVELS.map((L,i)=>`<option value="${i}" ${i===level?'selected':''}>${L.name}</option>`).join('')}</select><div class="d" id="levelDesc">${LEVELS[level].desc}</div></div>`;
    $('levelSel').onchange=e=>setLevel(+e.target.value);
  });
})();
