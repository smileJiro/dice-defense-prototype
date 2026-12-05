'use strict';
/* sell.js — 기물 판매: 전투 화면 유닛을 끌어서 '판매' 칸에 놓으면 팔고 골드를 받음
 *  판매 가격: 1차 1G · 2차 2G · 3차 3G (아래 PRICE 표 — 'sell:price' 훅으로 유물이 바꿀 수 있음)
 *  판매 칸은 유닛을 끄는 동안에만 나타남 (전투 화면 왼쪽 아래). 끄는 유닛의 판매 가격을 미리 보여줌
 *  전투 중에는 끌 수 없으므로 판매도 안 됨 (battle.js 드래그 잠금)
 *  받음: unit:dragstart · unit:dragend · unit:drop     보냄: unit:sold {u, price} · gold:add {n, reason}
 *  필요: App.battle(battle.js) / 골드 처리는 game.js가 gold:add를 받아서 (없으면 판매만 됨) */
(()=>{
  const $=App.$;
  const PRICE={1:1, 2:2, 3:3}; // 체인 가치로 2·3차가 싸게 나오므로 판매는 자리 정리용 (소환 비용 3G를 넘지 않음)
  const AWK_PRICE=[0, 6, 15]; // 각성 Ⅰ · Ⅱ
  const priceOf=u=>Math.round(App.hooks.run('sell:price', u.awk ? AWK_PRICE[u.awk] : (PRICE[u.tier]||1), {u})); // 'sell:price' 훅: 유물 등이 판매 가격을 바꿈
  App.sell={ PRICE, priceOf };
  App.injectCSS(`
#sellZone{position:absolute;left:14px;bottom:14px;z-index:7;width:150px;height:96px;border-radius:14px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;
  background:rgba(40,20,14,.88);border:2px dashed #e0a24a;color:#ffd27a;font-weight:800;font-size:15px;box-shadow:0 8px 24px rgba(0,0,0,.5);
  opacity:0;transform:translateY(16px) scale(.9);pointer-events:none;transition:opacity .15s,transform .15s,background .12s}
#sellZone small{font-size:16px;color:#e8c89a;font-weight:600}
#sellZone b{font-size:22px;color:#ffd84a}
body.unitDragging #sellZone{opacity:1;transform:none;pointer-events:auto}
#sellZone.over{background:rgba(120,60,20,.95);border-style:solid;border-color:#ffd84a;transform:scale(1.06)}
.sellPop{position:absolute;z-index:9;pointer-events:none;font-weight:900;font-size:22px;color:#ffd84a;text-shadow:0 0 8px #000,0 2px 0 #000;transform:translate(-50%,-50%);animation:sellPop .9s ease-out forwards}
@keyframes sellPop{0%{opacity:0;transform:translate(-50%,-30%) scale(.6)}25%{opacity:1;transform:translate(-50%,-70%) scale(1.2)}100%{opacity:0;transform:translate(-50%,-160%) scale(1)}}`);

  App.onBoot(()=>{
    const w=$('battleWrap'); if(!w) return;
    w.insertAdjacentHTML('beforeend', `<div id="sellZone" data-drop="sell">${App.glyph ? App.glyph('💰', 2) : '💰'} 판매<b id="sellPrice">+0G</b><small>여기에 놓으면 팔아요</small></div>`);
  });
  App.on('unit:dragstart', ({u})=>{ const p=$('sellPrice'); if(p) p.textContent=`+${priceOf(u)}G`; });
  App.on('unit:drop', ({u, zone})=>{
    if(zone!=='sell') return;
    const price=priceOf(u), z=$('sellZone'), w=$('battleWrap');
    if(!App.battle.remove(u.uid)) return;
    App.emit('unit:sold', {u, price});
    App.emit('gold:add', {n:price, reason:'sell'});
    if(z && w){ const zr=z.getBoundingClientRect(), wr=w.getBoundingClientRect(), e=document.createElement('div'); e.className='sellPop'; e.textContent=`+${price}G`;
      e.style.left=App.local(zr.left-wr.left+zr.width/2)+'px'; e.style.top=App.local(zr.top-wr.top)+'px'; w.appendChild(e); setTimeout(()=>e.remove(), 950); }
    App.say(`💰 ${u.tier}차 유닛을 팔아 <b style="color:#ffd84a">${price}골드</b>를 받았어요`);
  });
})();
