'use strict';
/* sprites.js — 픽셀 스프라이트 재생 (진형 타일 · 대기석 · 전투 화면)
 *  · 그림: art/px/units/<직업 id>.png · art/px/enemies/<적 id>.png — 가로 4프레임 × 세로 4동작 (idle · walk · attack · skill)
 *    프레임 128×128 (큰 몬스터 256×256 — BIG). 그림은 오른쪽을 봄 → 왼쪽을 볼 땐 좌우 반전
 *    만들기: pixel-art/pxfx/build.mjs (pixelfx 리그 — 같은 골격·팔레트·3/4 시점, docs/art/pixel-style.md). 발바닥 (58, 118) · 보스 (128, 236)
 *  · 크기는 이 모듈이 정하지 않음: 요소 크기를 '프레임 px × 아트 px(--ap)'로 두면 정수배로 또렷하게 보임 (pixel-stage.js)
 *  · 반복 동작(idle · walk)은 기본 동작, 한 번 동작(attack · skill)은 끝나면 기본 동작으로 돌아감
 *  제공: App.sprites = { key(ref), make(key, {flip}) → 요소, base(el, 'idle'|'walk'), play(el, 'attack'|'skill', speed), size(key) → 프레임 px, url(key) }
 *  이 파일을 빼면 battle.js · combat-view.js가 초상화·아이콘 타일로 그림 */
(()=>{
  const ROW={idle:0, walk:1, attack:2, skill:3}, MS={idle:200, walk:120, attack:85, skill:130}, LOOP={idle:true, walk:true};
  const UNITS=['war','mage','arch','cler','knight','berserker','paladin','guardian','swordsaint','warlord','pyro','frost','archmage','inferno','frostlord','chrono',
    'sniper','ranger','hawkeye','shadow','storm','arbalest','healer','judge','archbishop','lifebinder','crusader','exorcist'];
  const ENEMIES=['goblin','skeleton','cultist','orcboss','demon','wolf','shaman','golem','lich','ooze','ooze_small','crusher'];
  const BIG=new Set(['orcboss','golem','lich','ooze','crusher']);
  const HAS=new Set([...UNITS, ...ENEMIES]);
  const url=k=>ENEMIES.includes(k) ? `art/px/enemies/${k}.png` : `art/px/units/${k}.png`;
  const size=k=>BIG.has(k) ? 256 : 128;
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
    const el=document.createElement('div'); el.className='spr'+(opt.flip?' flip':''); el.dataset.k=k;
    el.style.backgroundImage=`url(${url(k)})`;
    el._s={base:'idle', anim:'idle', t0:performance.now()-Math.random()*800, speed:1, f:-1, r:-1};
    live.add(el); frame(el, performance.now()); return el;
  }
  function frame(el, now){
    const s=el._s; let k=Math.floor((now-s.t0)*s.speed/MS[s.anim]);
    if(!LOOP[s.anim] && k>=4){ s.anim=s.base; s.t0=now; s.speed=1; k=0; }
    k=((k%4)+4)%4; const r=ROW[s.anim];
    if(k===s.f && r===s.r) return; s.f=k; s.r=r;
    el.style.backgroundPosition=`${k/3*100}% ${r/3*100}%`;
  }
  function base(el, a){ if(!el || !el._s || el._s.base===a) return; el._s.base=a; if(LOOP[el._s.anim]){ el._s.anim=a; el._s.t0=performance.now(); } }
  function play(el, a, speed){ if(!el || !el._s) return; el._s.anim=a; el._s.t0=performance.now(); el._s.speed=speed||1; frame(el, performance.now()); }
  function tick(now){
    for(const el of live){ if(!el.isConnected){ live.delete(el); continue; } frame(el, now); }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  App.onBoot(()=>{ for(const k of HAS){ const im=new Image(); im.src=url(k); } }); // 미리 불러 두기
  App.sprites={ key, make, base, play, size, url, BIG };
})();
