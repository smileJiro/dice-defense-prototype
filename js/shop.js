'use strict';
/* shop.js — 상점 스테이지 화면 (라운드의 4번째 스테이지)
 *  진열대: 상점에 들어올 때마다 덱 변형 카드(집중·각인 — node-cards.js · deck-nodes.js) SLOTS-1장 + 유물(relics.js) 1개. 🔄 다시 진열 REROLL골드
 *  구매: 골드를 내고(App.game.spend) → 아이템을 바로 얻음(item.acquire)
 *        노드 아이템은 소환 보드에서 노드를 클릭해 변환 — 취소하면 환불하고 다시 살 수 있음
 *  한 번 산 상품은 품절. 상점에서도 소환·강화·판매·진형 정비 가능 → '다음 스테이지 ▶'로 나감
 *  받음: game:phase {phase} · gold:changed     부름: App.game.next() / spend() / refund()
 *  필요: #battleWrap · App.game(game.js) · App.items(items.js) */
(()=>{
  const $=App.$;
  const PX=h=>App.pxIcons ? App.pxIcons(h) : h; // 픽셀 아이콘 (px-icons.js) — 없으면 글자 그대로
  const SLOTS=4, REROLL=2, RARITY={ common:60, uncommon:30, rare:10 }; // 진열: 덱 변형 카드 SLOTS-1장(희귀도 확률) + 유물 1개 · 다시 진열 REROLL골드
  let offers=[], busy=false; // offers: [{item, sold}]
  App.injectCSS(`
#shopPanel{position:absolute;left:50%;top:120px;transform:translateX(-50%);z-index:9;width:1040px;max-width:calc(100% - 40px);padding:20px 24px 22px;border-radius:18px;
  background:rgba(14,19,26,.95);border:2px solid #5ce07a;box-shadow:0 18px 50px rgba(0,0,0,.6);text-align:center;display:none;transition:opacity .2s}
#shopPanel.show{display:block;animation:shopIn .3s cubic-bezier(.2,1.4,.4,1)}
#shopPanel.picking{opacity:.35;pointer-events:none}
@keyframes shopIn{0%{opacity:0;transform:translate(-50%,20px) scale(.92)}100%{opacity:1;transform:translateX(-50%)}}
#shopPanel h2{margin:0 0 4px;font-size:38px;color:#7dffb0}
#shopPanel .sub{margin:0 0 14px;font-size:18px;color:#c3ccd9}
#shopPanel .shelf{display:grid;grid-template-columns:repeat(${SLOTS},1fr);gap:14px;margin-bottom:16px}
.offer{display:flex;flex-direction:column;align-items:center;gap:8px;padding:16px 14px;border-radius:14px;background:#18202b;border:2px solid #2e3744;text-align:center}
.offer:hover{border-color:var(--oc)}
.offer .ic{width:72px;height:72px;border-radius:16px;display:flex;align-items:center;justify-content:center;font-size:40px;color:var(--oc);background:#0f141b;border:2px solid var(--oc);box-shadow:0 0 18px -4px var(--oc)}
.offer .nm{font-size:21px;font-weight:800;color:#e8ecf2}
.offer .tag{font-size:13px;color:var(--oc);border:1px solid var(--oc);border-radius:6px;padding:1px 8px}
.offer .ds{font-size:16px;color:#aeb8c6;line-height:1.45;min-height:46px}
.offer button{width:100%;font-size:19px;font-weight:800;padding:10px;background:linear-gradient(#f5c451,#c79a2e);color:#2a1e05;border-color:#ffe08a}
.offer button:disabled{background:#2a313c;color:#8792a3;border-color:#3a4658}
.offer.sold{opacity:.45}
.offer.sold button{background:#2a313c;color:#8792a3}
#shopPanel .acts{display:flex;gap:14px;justify-content:center}
#shopPanel .reroll{font-size:19px;font-weight:800;padding:14px 24px;background:#232c39;color:#c3ccd9;border-color:#3a4658}
#shopPanel .leave{font-size:21px;font-weight:800;padding:14px 34px;background:linear-gradient(#7dffb0,#3fbf78);color:#0f2a1a;border-color:#c9ffdf}`);

  const KIND={ node:'덱 변형', relic:'유물', active:'액티브' };
  const gold=()=>App.game ? App.game.state().gold : 0;
  function stock(){ // 덱 변형 카드 SLOTS-1장(장마다 희귀도를 먼저 굴림) + 아직 없는 유물 1개
    const all=App.items ? App.items.all() : [], nodes=all.filter(i=>i.kind==='node'), relics=all.filter(i=>i.kind==='relic' && !(App.relics && App.relics.has(i.relic)));
    const pick=[];
    for(let k=0;k<SLOTS-(relics.length?1:0);k++){
      let x=Math.random()*100, rar='common'; for(const r in RARITY){ x-=RARITY[r]; if(x<0){ rar=r; break; } }
      let cand=nodes.filter(i=>i.rarity===rar && !pick.includes(i)); if(!cand.length) cand=nodes.filter(i=>!pick.includes(i)); if(!cand.length) break;
      pick.push(cand[Math.floor(Math.random()*cand.length)]);
    }
    if(relics.length) pick.push(relics[Math.floor(Math.random()*relics.length)]);
    offers=pick.map(item=>({item, sold:false}));
  }
  function reroll(){ if(busy) return; if(!App.game.spend(REROLL, 'shop:reroll')){ App.say(`💰 골드가 부족해요 — 다시 진열 ${REROLL}G`); return; } stock(); render(); }
  function render(){
    const shelf=$('shopShelf'); if(!shelf) return;
    shelf.innerHTML = offers.length ? offers.map((o,i)=>{ const it=o.item, can=!o.sold && it.canBuy(gold());
      return `<div class="offer${o.sold?' sold':''}" style="--oc:${it.color||'#ffd84a'}"><div class="ic">${App.glyph ? App.glyph(it.icon, 3) : it.icon}</div><div class="nm">${it.name}</div><span class="tag">${KIND[it.kind]||it.kind}</span>
        <div class="ds">${PX(it.desc)}</div><button data-i="${i}" ${can?'':'disabled'}>${o.sold?'구매 완료':PX(`💰 ${it.price}G`)}</button></div>`; }).join('')
      : '<div class="sub">진열할 상품이 없어요</div>';
    shelf.querySelectorAll('button[data-i]').forEach(b=>b.onclick=()=>buy(+b.dataset.i));
  }
  async function buy(i){
    const o=offers[i]; if(!o || o.sold || busy) return;
    if(!App.game.spend(o.item.price, 'shop:'+o.item.id)){ App.say(`💰 골드가 부족해요 — ${o.item.name} ${o.item.price}G`); return; }
    busy=true; $('shopPanel').classList.add('picking'); const runNow=App.game.run();
    const ok=await o.item.acquire();
    if(App.game.run()!==runNow){ busy=false; return; } // 그사이 새 판 → 환불하지 않음
    busy=false; $('shopPanel').classList.remove('picking');
    if(ok){ o.sold=true; App.say(`🛒 <b>${o.item.name}</b> 사용 완료`); }
    else { App.game.refund(o.item.price, 'shop:cancel'); App.say(`<span style="color:var(--muted)">${o.item.name} 구매를 취소하고 ${o.item.price}G를 돌려받았어요</span>`); }
    render();
  }
  // 테스트용: 상점 스테이지가 아니어도 지금 바로 상점 열기 (닫으면 스테이지는 그대로)
  let devOpen=false;
  function openHere(){ const p=$('shopPanel'); if(!p) return; devOpen=true; stock(); render(); p.classList.add('show'); $('bShopLeave').innerHTML='상점 닫기 (테스트)'; }
  function closeHere(){ const p=$('shopPanel'); devOpen=false; if(p) p.classList.remove('show'); if($('bShopLeave')) $('bShopLeave').innerHTML=PX('다음 스테이지 ▶'); }
  App.shop={ offers:()=>offers, buy, reroll, restock:()=>{ stock(); render(); }, openHere, closeHere };

  App.onBoot(()=>{
    const w=$('battleWrap'); if(!w) return;
    w.insertAdjacentHTML('beforeend', PX(`<div id="shopPanel"><h2>🛒 상점</h2>
      <p class="sub">덱 변형 카드는 사는 즉시 오른쪽 소환 보드에서 노드를 클릭해 적용 · 유물은 이번 판 내내 효과. 소환·강화·판매·진형 정비도 할 수 있어요</p>
      <div class="shelf" id="shopShelf"></div>
      <div class="acts"><button class="reroll" id="bShopReroll">🔄 다시 진열 (💰${REROLL}G)</button><button class="leave" id="bShopLeave">다음 스테이지 ▶</button></div></div>`));
    $('bShopReroll').onclick=reroll;
    $('bShopLeave').onclick=()=>{ if(busy) return; if(App.nodeTarget && App.nodeTarget.active()) return; if(devOpen) return closeHere(); if(App.game) App.game.next(); };
  });
  App.on('game:phase', ({phase})=>{ const p=$('shopPanel'); if(!p) return; if(devOpen) closeHere(); const show=phase==='shop'; if(show && !p.classList.contains('show')){ stock(); render(); } p.classList.toggle('show', show); });
  App.on('gold:changed', render);
})();
