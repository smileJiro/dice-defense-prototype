'use strict';
/* synergy.js — 직군 결속: 진형에 같은 직군 유닛이 많을수록 그 직군 전체가 강해짐 (docs/design/08-deckbuilding.md 8.9)
 *  · 유닛 수(차수와 상관없음, 소환수 제외)가 LEVELS(2·4·6기)를 넘을 때마다 한 단계 — 유물 '결속의 깃발'이면 1·3·5기
 *  · 효과는 'unit:stats' 훅으로 (전투 엔진은 진형 전체를 ctx.team으로 넘김 · 툴팁은 지금 진형)
 *  · 화면: 전투 화면 왼쪽에 직군별 결속 칩 (지금 수 · 단계 점 · 다음 단계까지)
 *  받음: unit:added · unit:merged · unit:removed · unit:cleared · relic:added · game:run
 *  제공: App.synergy = { LEVELS, BONUS, counts(team), level(type, team), levels() }
 *  필요: App.hooks · App.board(TYPES) / 있으면 App.battle(지금 진형) · App.relics */
(()=>{
  const $=App.$;
  const LEVELS=[2,4,6];
  // 단계별 배율 (곱하기 — 0.15 = +15%)
  const BONUS={
    war: [{hp:.15},{hp:.35},{hp:.60}],
    mage:[{atk:.15},{atk:.35},{atk:.60}],
    arch:[{aspd:.12},{aspd:.25},{aspd:.45}],
    cler:[{heal:.20, hp:.10},{heal:.45, hp:.20},{heal:.80, hp:.35}],
  };
  const NAME={hp:'체력', atk:'공격력', aspd:'공격 속도', heal:'회복량'};
  const steps=()=> App.relics && App.relics.has('banner') ? LEVELS.map(x=>x-1) : LEVELS;
  function counts(team){ const n={}; for(const u of (team || (App.battle ? (App.battle.fieldUnits ? App.battle.fieldUnits() : App.battle.units()) : []))) /* 대기석은 결속에 안 셈 */{ if(!u || u.summon) continue; n[u.type]=(n[u.type]||0)+1; } return n; }
  function levelOf(k){ const L=steps(); let lv=0; for(const x of L) if(k>=x) lv++; return lv; }
  const level=(type, team)=>levelOf(counts(team)[type]||0);
  const desc=(type, lv)=>{ const b=BONUS[type][lv-1]; return Object.entries(b).map(([k,v])=>`${NAME[k]} +${Math.round(v*100)}%`).join(' · '); };

  App.hooks.on('unit:stats', (s, {u, team, raw})=>{
    if(!u || !BONUS[u.type] || raw) return s; const lv=level(u.type, team); if(!lv) return s;
    const b=BONUS[u.type][lv-1]; for(const k in b) if(k in s) s[k]*=1+b[k];
    return s;
  }, 20);

  // ---- 화면 ----
  App.injectCSS(`
#synBar{position:absolute;left:16px;top:84px;z-index:6;display:flex;flex-direction:column;gap:8px;pointer-events:auto}
.syn{display:flex;align-items:center;gap:8px;padding:6px 12px 6px 8px;border-radius:12px;background:rgba(10,14,20,.82);border:1px solid #2e3744;opacity:.55;min-width:150px;cursor:help;transition:opacity .2s,border-color .2s,box-shadow .2s}
.syn.on{opacity:1;border-color:var(--sc);box-shadow:0 0 14px -4px var(--sc)}
.syn .ic{font-size:24px;width:30px;text-align:center;color:var(--sc)}
.syn .n{font-size:24px;font-weight:900;color:#e8ecf2;min-width:22px}
.syn .dots{display:flex;gap:4px}
.syn .dots i{width:12px;height:12px;border-radius:50%;background:#2a3340;border:1px solid #3a4658}
.syn .dots i.on{background:var(--sc);border-color:var(--sc);box-shadow:0 0 6px var(--sc)}
.syn .nx{font-size:14px;color:#8f9aab}
.syn.bump{animation:synBump .5s cubic-bezier(.2,1.6,.4,1)}
@keyframes synBump{0%{transform:scale(1.25)}100%{transform:scale(1)}}`);
  const COLOR={ war:'#ff8a6a', mage:'#8fb4ff', arch:'#7dffb0', cler:'#ffe48a' };
  let last={};
  function render(){
    const w=$('battleWrap'); if(!w || !App.board) return;
    let bar=$('synBar'); if(!bar){ bar=document.createElement('div'); bar.id='synBar'; w.appendChild(bar); }
    const n=counts(), L=steps();
    bar.innerHTML=Object.keys(BONUS).map(t=>{ const k=n[t]||0, lv=levelOf(k), T=App.board.TYPES[t], next=L.find(x=>x>k);
      const tip=`${T.name} 결속 — ${L.map((x,i)=>`${x}기: ${desc(t,i+1)}`).join(' / ')}`;
      return `<div class="syn t-${t} ${lv?'on':''} ${lv>(last[t]||0)?'bump':''}" style="--sc:${COLOR[t]}" title="${tip}"><span class="ic">${App.glyph ? App.glyph(T.ico, 2) : T.ico}</span><span class="n">${k}</span>
        <span class="dots">${L.map((x,i)=>`<i class="${i<lv?'on':''}"></i>`).join('')}</span><span class="nx">${next?`${next}기에 다음`:'최대'}</span></div>`; }).join('');
    last=Object.fromEntries(Object.keys(BONUS).map(t=>[t, levelOf(n[t]||0)]));
  }
  ['unit:added','unit:merged','unit:removed','unit:cleared','unit:moved','relic:added','game:run'].forEach(e=>App.on(e, ()=>setTimeout(render, 0)));
  App.onBoot(render);
  App.synergy={ LEVELS, BONUS, counts, level, levels:steps };
})();
