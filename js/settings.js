'use strict';
/* settings.js — 다른 모듈이 App.setting()으로 등록한 값을 슬라이더 패널로 보여줌
 *  (이 파일을 빼면 패널만 사라지고, 각 기능은 저장된 값/기본값으로 그대로 동작)
 *  필요: #settings */
(()=>{
  const $=App.$;
  App.injectCSS(`
#settings{margin-top:10px;display:flex;flex-direction:column;gap:6px}
.setRow{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--muted)}
.setRow label{width:118px;flex-shrink:0}
.setRow input[type=range]{flex:1;accent-color:var(--accent)}
.setRow input[type=number]{width:62px;background:#11151a;color:var(--text);border:1px solid var(--line);border-radius:6px;padding:3px 4px;font:inherit}
.setRow button{padding:3px 8px;font-size:12px}`);

  function show(s){ const v=App.settings.val[s.key]; $('set_'+s.key).value=Math.min(s.max,v); $('num_'+s.key).value=v; }
  App.onBoot(()=>{
    const box=$('settings'); if(!box) return;
    // 슬라이더 범위 밖 값은 숫자 칸에 직접 입력 (최대 numMax)
    box.innerHTML=App.settings.list.map(s=>`<div class="setRow"><label for="set_${s.key}">${s.label}</label><input type="range" id="set_${s.key}" min="${s.min}" max="${s.max}" step="${s.step}"><input type="number" id="num_${s.key}" min="0" max="${s.numMax??s.max}" step="${s.step}"><button id="def_${s.key}" title="기본값 ${s.def}">기본</button></div>`).join('');
    for(const s of App.settings.list){
      $('set_'+s.key).oninput=e=>App.setSetting(s.key, e.target.value);
      $('num_'+s.key).onchange=e=>App.setSetting(s.key, e.target.value);
      $('def_'+s.key).onclick=()=>App.setSetting(s.key, s.def);
      show(s);
    }
  });
  App.on('settings:changed', ({key})=>{ const s=App.settings.list.find(x=>x.key===key); if(s && $('set_'+key)) show(s); });
})();
