'use strict';
/* sound-toggle.js — 소리 켜기/끄기 버튼 (전투 화면 왼쪽 위). 끄면 모든 레이어가 꺼지고, 다시 켜면 볼륨 설정 그대로 돌아옴
 *  상태는 브라우저에 기억됨. 단축키 M
 *  받음: audio:mute     필요: App.audio (없으면 버튼을 만들지 않음) / #battleWrap이 없으면 화면 왼쪽 위에 고정 */
(()=>{
  const AU=App.audio; if(!AU) return;
  const $=App.$;
  App.injectCSS(`
#bSound{position:absolute;left:12px;top:12px;z-index:7;width:58px;height:50px;padding:0;font-size:26px;line-height:1;border-radius:9px;background:rgba(14,19,26,.82);border:1px solid #3a4658;backdrop-filter:blur(3px)}
#bSound:hover{border-color:#8fb4ff}
#bSound.off{color:#8792a3;border-color:#5a3a3e}
body>#bSound{position:fixed;top:56px}
#battleWrap #battleHud{left:60px}`);
  function sync(){ const b=$('bSound'); if(!b) return; const m=AU.isMuted(); b.innerHTML=App.glyph ? App.glyph(m?'🔇':'🔊', 2) : (m?'🔇':'🔊'); b.classList.toggle('off', m); b.title=m?'소리 켜기 (M)':'소리 끄기 (M)'; }
  function toggle(){ AU.unlock(); AU.setMuted(!AU.isMuted()); }
  App.onBoot(()=>{
    const b=document.createElement('button'); b.id='bSound'; b.onclick=e=>{ e.stopPropagation(); toggle(); b.blur(); };
    ($('battleWrap')||document.body).appendChild(b); sync();
    addEventListener('keydown', e=>{ if((e.key==='m'||e.key==='M') && !e.repeat && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) toggle(); });
  });
  App.on('audio:mute', sync);
})();
