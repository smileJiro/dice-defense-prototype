'use strict';
/* draft.js — 전투 보상: 덱 변형 카드 3장 중 1장 (docs/design/08-deckbuilding.md 8.6)
 *  · 전투가 끝나면(이기든 지든) 결과 문구 뒤에 보상 창 → 1장 고르면 바로 소환 보드에 적용 (노드를 클릭해 고르는 카드는 고르는 동안 창이 비켜 줌)
 *  · 노드 고르기를 취소하면 다시 3장으로 돌아옴. 건너뛰기 = +SKIP_GOLD골드
 *  · 보스를 이기면 카드 대신 유물 3개 중 1개 (relics.js)
 *  · 카드 풀 = 상점과 같은 아이템 풀(App.items, kind 'node' — node-cards.js · deck-nodes.js). 장마다 희귀도를 먼저 굴림 (일반 70 · 고급 25 · 희귀 5)
 *    집중 카드는 보드에 이미 많은 직군일수록 조금 더 자주 나옴 (집중 덱을 밀어 줌)
 *  제공: App.draft = { roll(n), RARITY }     필요: App.game.after(game.js) · App.items · #battleWrap / 있으면 App.relics */
(()=>{
  const $=App.$;
  const PX=h=>App.pxIcons ? App.pxIcons(h) : h; // 픽셀 아이콘 (px-icons.js) — 없으면 글자 그대로
  const RARITY={ common:70, uncommon:25, rare:5 }, SKIP_GOLD=3, RELIC_SKIP_GOLD=8;
  const RNAME={ common:'일반', uncommon:'고급', rare:'희귀' }, RCOL={ common:'#aeb8c6', uncommon:'#5cc8ff', rare:'#ffd84a' };
  App.injectCSS(`
#draft{position:absolute;inset:0;z-index:19;display:none;align-items:center;justify-content:center;background:rgba(5,8,12,.62);backdrop-filter:blur(2px)}
#draft.show{display:flex}
#draft.picking{background:none;backdrop-filter:none;pointer-events:none}
#draft.picking .dpanel{opacity:0;transform:translateY(30px)}
#draft .dpanel{width:960px;max-width:calc(100% - 40px);padding:22px 26px 24px;border-radius:20px;background:linear-gradient(#1b2330,#121821);border:2px solid #c58cff;box-shadow:0 20px 60px rgba(0,0,0,.65);text-align:center;transition:opacity .2s,transform .2s;animation:draftIn .35s cubic-bezier(.2,1.4,.4,1)}
#draft.relic .dpanel{border-color:#ffd84a}
@keyframes draftIn{0%{opacity:0;transform:scale(.9) translateY(20px)}100%{opacity:1;transform:none}}
#draft h2{margin:0 0 4px;font-size:40px;color:#e6c8ff}
#draft.relic h2{color:#ffd84a}
#draft .sub{margin:0 0 16px;font-size:18px;color:#c3ccd9}
#draft .cards{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-bottom:16px}
.dcard{display:flex;flex-direction:column;align-items:center;gap:8px;padding:18px 14px;border-radius:16px;background:#18202b;border:2px solid #2e3744;cursor:pointer;transition:transform .12s,border-color .12s,box-shadow .12s}
.dcard:hover{transform:translateY(-6px);border-color:var(--oc);box-shadow:0 10px 30px -6px var(--oc)}
.dcard .ic{width:84px;height:84px;border-radius:18px;display:flex;align-items:center;justify-content:center;font-size:46px;color:var(--oc);background:#0f141b;border:2px solid var(--oc);box-shadow:0 0 22px -4px var(--oc)}
.dcard .nm{font-size:23px;font-weight:800;color:#e8ecf2}
.dcard .rt{font-size:14px;font-weight:700;color:var(--rc);border:1px solid var(--rc);border-radius:6px;padding:1px 10px}
.dcard .ds{font-size:17px;color:#aeb8c6;line-height:1.45}
#draft .skip{font-size:19px;padding:12px 28px;background:#232c39;color:#c3ccd9;border-color:#3a4658}`);

  function roll(n){
    const pool=App.items ? App.items.all().filter(i=>i.kind==='node') : []; const out=[];
    const cnt=App.board ? App.board.counts() : {}, total=Object.values(cnt).reduce((a,b)=>a+b,0)||1;
    const weight=it=>it.group==='focus' && it.type ? 1+2*((cnt[it.type]||0)/total) : 1;
    for(let k=0;k<n;k++){
      let x=Math.random()*100, rar='common'; for(const r in RARITY){ x-=RARITY[r]; if(x<0){ rar=r; break; } }
      let cand=pool.filter(i=>i.rarity===rar && !out.includes(i)); if(!cand.length) cand=pool.filter(i=>!out.includes(i)); if(!cand.length) break;
      const tw=cand.reduce((a,i)=>a+weight(i),0); let y=Math.random()*tw, pick=cand[0]; for(const i of cand){ y-=weight(i); if(y<0){ pick=i; break; } }
      out.push(pick);
    }
    return out;
  }

  let done=null;
  function close(v){ const d=$('draft'); if(d) d.className=''; const f=done; done=null; if(f) f(v); }
  function show({title, sub, cls, cards, skipLabel, onSkip}){
    return new Promise(res=>{
      done=res; const d=$('draft');
      d.className='show '+(cls||'');
      d.innerHTML=`<div class="dpanel"><h2>${PX(title)}</h2><p class="sub">${sub}</p><div class="cards">${cards.map((c,i)=>`<div class="dcard" data-i="${i}" style="--oc:${c.color||'#c58cff'};--rc:${RCOL[c.rarity]||'#aeb8c6'}">
        <div class="ic">${App.glyph ? App.glyph(c.icon, 3) : c.icon}</div><div class="nm">${c.name}</div><span class="rt">${c.tag||RNAME[c.rarity]||''}</span><div class="ds">${PX(c.desc)}</div></div>`).join('')}</div>
        <button class="skip" id="bDraftSkip">${skipLabel}</button></div>`;
      d.querySelectorAll('.dcard').forEach(el=>el.onclick=async ()=>{
        const c=cards[+el.dataset.i]; d.classList.add('picking');
        const ok=await c.take(); if(!done) return; // (그사이 새 판)
        if(ok) close(c); else d.classList.remove('picking');
      });
      $('bDraftSkip').onclick=()=>{ onSkip(); close(null); };
    });
  }
  async function cardPick(){
    if(done) return; // 이미 보상 창이 열려 있음 (개발 단축키 등)
    const items=roll(3); if(!items.length) return;
    const pick=await show({ title:'⚔ 전투 보상 — 덱을 깎으세요', sub:'카드 한 장을 고르면 바로 소환 보드에 적용돼요. 노드를 고르는 카드는 오른쪽 보드에서 클릭하세요',
      cards:items.map(it=>({icon:it.icon, name:it.name, desc:it.desc, color:it.color, rarity:it.rarity, take:()=>it.acquire()})),
      skipLabel:`건너뛰기 (+${SKIP_GOLD}G)`, onSkip:()=>App.emit('gold:add', {n:SKIP_GOLD, reason:'draft:skip'}) });
    if(pick) App.say(`🃏 <b>${pick.name}</b> 적용`);
  }
  async function relicPick(){
    if(done) return;
    const offer=App.relics.offer(3); if(!offer.length) return cardPick();
    const pick=await show({ title:'👑 보스 격파 — 유물을 고르세요', sub:'유물은 이번 판이 끝날 때까지 계속 효과가 있어요', cls:'relic',
      cards:offer.map(d=>({icon:d.icon, name:d.name, desc:d.desc, color:'#ffd84a', rarity:'rare', tag:'유물', take:async ()=>App.relics.add(d.id)})),
      skipLabel:`건너뛰기 (+${RELIC_SKIP_GOLD}G)`, onSkip:()=>App.emit('gold:add', {n:RELIC_SKIP_GOLD, reason:'draft:skip'}) });
    if(pick) App.say(`✨ 유물 <b>${pick.icon} ${pick.name}</b>`);
  }

  if(App.game && App.game.after) App.game.after(async ({stage, win})=> (stage.type==='boss' && win && App.relics) ? relicPick() : cardPick());
  App.on('game:run', ()=>{ if(App.nodeTarget && App.nodeTarget.active()) App.nodeTarget.cancel(); close(null); });
  App.onBoot(()=>{ const w=$('battleWrap'); if(w) w.insertAdjacentHTML('beforeend', '<div id="draft"></div>'); });
  App.draft={ roll, RARITY, open:()=>cardPick(), relic:()=>relicPick() };
  App.onBoot(()=>{ if(App.dev){ App.dev.register({id:'draft', group:'덱빌딩', name:'🃏 전투 보상 창 열기', key:'Shift+I', run:()=>{ cardPick(); return '열림'; }}); App.dev.register({id:'relicPick', group:'덱빌딩', name:'👑 유물 고르기 창 열기', key:'Shift+P', run:()=>{ if(App.relics) relicPick(); return '열림'; }}); } });
})();
