'use strict';
/* shop.js — 상점 스테이지 화면 (라운드의 4번째 스테이지)
 *  지금(2단계)은 자리만: 상점 안내 + '다음 스테이지' 버튼. 상점에서도 소환·강화·판매·배치 정비는 가능
 *  3단계에서 여기에 진열대(유물 · 액티브 아이템 · 소환 보드 커스텀 아이템)를 붙임
 *  받음: game:phase {phase}     부름: App.game.next()
 *  필요: #battleWrap · App.game(game.js) */
(()=>{
  const $=App.$;
  App.injectCSS(`
#shopPanel{position:absolute;left:50%;top:150px;transform:translateX(-50%);z-index:9;width:620px;max-width:calc(100% - 40px);padding:22px 26px;border-radius:18px;
  background:rgba(14,19,26,.94);border:2px solid #5ce07a;box-shadow:0 18px 50px rgba(0,0,0,.6);text-align:center;display:none}
#shopPanel.show{display:block;animation:shopIn .3s cubic-bezier(.2,1.4,.4,1)}
@keyframes shopIn{0%{opacity:0;transform:translate(-50%,20px) scale(.92)}100%{opacity:1;transform:translateX(-50%)}}
#shopPanel h2{margin:0 0 6px;font-size:38px;color:#7dffb0}
#shopPanel p{margin:0 0 6px;font-size:19px;color:#c3ccd9;line-height:1.5}
#shopPanel .soon{margin:14px 0 18px;padding:14px;border-radius:12px;border:1px dashed #3a4658;color:#8792a3;font-size:17px}
#shopPanel button{font-size:21px;font-weight:800;padding:14px 34px;background:linear-gradient(#7dffb0,#3fbf78);color:#0f2a1a;border-color:#c9ffdf}`);
  App.onBoot(()=>{
    const w=$('battleWrap'); if(!w) return;
    w.insertAdjacentHTML('beforeend', `<div id="shopPanel"><h2>🛒 상점</h2>
      <p>잠시 숨을 고르는 스테이지예요. 소환 · 강화 · 판매 · 진형 정비를 하고 다음 스테이지로 넘어가세요.</p>
      <div class="soon">유물 · 액티브 아이템 · 소환 보드 커스텀 아이템 진열대는 다음 단계에서 추가돼요</div>
      <button id="bShopLeave">다음 스테이지 ▶</button></div>`);
    $('bShopLeave').onclick=()=>{ if(App.game) App.game.next(); };
  });
  App.on('game:phase', ({phase})=>{ const p=$('shopPanel'); if(p) p.classList.toggle('show', phase==='shop'); });
})();
