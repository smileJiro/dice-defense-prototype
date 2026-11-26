'use strict';
/* drawer.js — 설정 패널 열기/닫기 + 탭
 *  ⚙ 설정 버튼으로 열고, ✕ · Esc · 바깥(어두운 배경) 클릭으로 닫음. 마지막으로 본 탭은 브라우저에 기억
 *  탭 버튼(data-tab) ↔ 내용(section[data-pane]) — 내용은 index.html, 설정 슬라이더는 settings.js가 채움
 *  필요: #drawer, #drawerBack, #bDrawer (없으면 아무것도 안 함) */
(()=>{
  const $=App.$;
  let tab='play'; try{ tab=localStorage.getItem('coordDice.drawerTab')||tab; }catch(e){}
  function show(t){
    const d=$('drawer'); if(!d) return;
    if(!d.querySelector(`[data-pane="${t}"]`)) t='play';
    tab=t; try{ localStorage.setItem('coordDice.drawerTab', t); }catch(e){}
    d.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('on', b.dataset.tab===t));
    d.querySelectorAll('[data-pane]').forEach(s=>s.classList.toggle('on', s.dataset.pane===t));
  }
  function open(v){ const d=$('drawer'), bk=$('drawerBack'); if(!d) return; const on = v ?? !d.classList.contains('open'); d.classList.toggle('open', on); if(bk) bk.classList.toggle('open', on); }
  App.drawer={ open, show };
  App.onBoot(()=>{
    const d=$('drawer'); if(!d) return;
    d.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>show(b.dataset.tab));
    if($('bDrawer')) $('bDrawer').onclick=()=>open();
    if($('bDrawerClose')) $('bDrawerClose').onclick=()=>open(false);
    if($('drawerBack')) $('drawerBack').onclick=()=>open(false);
    addEventListener('keydown', e=>{ if(e.key==='Escape' && d.classList.contains('open')) open(false); });
    show(tab);
  });
})();
