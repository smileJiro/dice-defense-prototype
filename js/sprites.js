'use strict';
/* sprites.js — 전투 캐릭터 픽셀 스프라이트 재생 (진형 타일 · 전투 화면)
 *  · 그림: art/sprites/<key>.png — 32×32 프레임, 가로 4프레임 × 세로 4동작 (idle · walk · attack · skill)
 *    만들기: pixel-art/sprites/build.py (그림은 오른쪽을 봄 → 왼쪽을 볼 땐 좌우 반전)
 *  · 키: 아군 = 직업 id(2차·3차 24종 — 그림이 없으면 직군 그림) · 적 = 종류 키 · 소환수 = demon
 *    단계가 오를수록 비주얼이 강해짐 (2차 색·상징 장비 · 3차 장식·큰 무기·빛 입자·직업 색 외곽선 — pixel-art/sprites/build.py)
 *  · 반복 동작(idle · walk)은 기본 동작, 한 번 동작(attack · skill)은 끝나면 기본 동작으로 돌아감
 *  제공: App.sprites = { key(ref), make(key, {flip}) → 요소, base(el, 'idle'|'walk'), play(el, 'attack'|'skill', speed) }
 *  이 파일을 빼면 battle.js · combat-view.js가 초상화·아이콘 타일로 그림 (예전 일러스트 카드 방식) */
(()=>{
  const ROW={idle:0, walk:1, attack:2, skill:3}, MS={idle:190, walk:120, attack:85, skill:130}, LOOP={idle:true, walk:true};
  const HAS=new Set(['war','mage','arch','cler','goblin','skeleton','cultist','orcboss','demon',
    'knight','berserker','paladin','guardian','swordsaint','warlord','pyro','frost','archmage','inferno','frostlord','chrono',
    'sniper','ranger','hawkeye','shadow','storm','arbalest','healer','judge','archbishop','lifebinder','crusader','exorcist']);
  App.injectCSS(`
.spr{position:absolute;left:0;top:0;width:100%;height:100%;background-repeat:no-repeat;background-size:400% 400%;image-rendering:pixelated;pointer-events:none}
.spr.flip{transform:scaleX(-1)}`);
  const live=new Set();
  function key(ref){
    if(!ref) return null;
    if(ref.summon) return HAS.has(ref.summon) ? ref.summon : 'demon';
    if(ref.k) return HAS.has(ref.k) ? ref.k : null;
    if(ref.job && HAS.has(ref.job)) return ref.job;
    return HAS.has(ref.type) ? ref.type : null;
  }
  function make(k, opt={}){
    const el=document.createElement('div'); el.className='spr'+(opt.flip?' flip':'');
    el.style.backgroundImage=`url(art/sprites/${k}.png)`;
    el._s={base:'idle', anim:'idle', t0:performance.now()+Math.random()*400, speed:1};
    live.add(el); frame(el, performance.now()); return el;
  }
  function frame(el, now){
    const s=el._s; let k=Math.floor((now-s.t0)*s.speed/MS[s.anim]);
    if(!LOOP[s.anim] && k>=4){ s.anim=s.base; s.t0=now; s.speed=1; k=0; }
    k=((k%4)+4)%4;
    el.style.backgroundPosition=`${k/3*100}% ${ROW[s.anim]/3*100}%`;
  }
  function base(el, a){ if(!el || !el._s || el._s.base===a) return; el._s.base=a; if(LOOP[el._s.anim]){ el._s.anim=a; el._s.t0=performance.now(); } }
  function play(el, a, speed){ if(!el || !el._s) return; el._s.anim=a; el._s.t0=performance.now(); el._s.speed=speed||1; }
  function tick(now){
    for(const el of live){ if(!el.isConnected){ live.delete(el); continue; } frame(el, now); }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  // 미리 불러 두기
  App.onBoot(()=>{ for(const k of HAS){ const im=new Image(); im.src=`art/sprites/${k}.png`; } });
  App.sprites={ key, make, base, play };
})();
