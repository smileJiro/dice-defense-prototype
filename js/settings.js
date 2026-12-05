'use strict';
/* settings.js — 다른 모듈이 App.setting()으로 등록한 값을 설정 패널에 보여줌
 *  각 설정은 group이 같은 칸([data-group="..."])에 들어감 — 해당 칸이 없으면 #settings에
 *  한 줄: [이름 · 설명] ………… [값 입력칸 + 단위] [↺ 기본값]  /  아래에 넓은 슬라이더
 *  슬라이더 범위 밖 값(최대 numMax)은 값 입력칸에 직접 입력. 기본값과 다르면 값이 강조됨
 *  (이 파일을 빼면 패널만 사라지고, 각 기능은 저장된 값/기본값으로 그대로 동작)
 *  설정 정의(App.setting): {key, label, min, max, step, def, numMax, group, unit, hint} */
(()=>{
  const $=App.$;
  App.injectCSS(`
.setRow{padding:12px 0;border-bottom:1px solid #222b38}
.setRow:last-child{border-bottom:0}
.setTop{display:flex;align-items:center;gap:12px}
.setName{flex:1;min-width:0}
.setName b{display:block;font-size:19px;color:#e8ecf2;font-weight:700}
.setName small{display:block;font-size:15px;color:var(--muted);margin-top:2px;line-height:1.35}
.setVal{display:flex;align-items:center;gap:6px}
.setVal input{width:96px;text-align:right;background:#0e1319;color:#fff;border:1px solid #3a4658;border-radius:9px;padding:8px 10px;font:700 19px "Segoe UI","Malgun Gothic",sans-serif}
.setVal input:focus{outline:2px solid var(--accent);border-color:transparent}
.setVal .u{font-size:16px;color:var(--muted);min-width:34px}
.setRow.changed .setVal input{border-color:var(--accent);color:var(--accent)}
.setReset{font-size:18px;width:46px;height:42px;padding:0;opacity:.35}
.setRow.changed .setReset{opacity:1}
.setRange{width:100%;margin:12px 0 2px;height:28px;accent-color:var(--accent);cursor:pointer}`);

  function show(s){
    const v=App.settings.val[s.key], r=$('set_'+s.key), n=$('num_'+s.key); if(!r) return;
    r.value=Math.min(s.max,v); if(document.activeElement!==n) n.value=v;
    r.closest('.setRow').classList.toggle('changed', +v!==+s.def);
  }
  function row(s){
    return `<div class="setRow" data-key="${s.key}">
      <div class="setTop"><div class="setName"><b>${s.label}</b>${s.hint?`<small>${s.hint}</small>`:''}</div>
        <div class="setVal"><input type="number" id="num_${s.key}" min="0" max="${s.numMax??s.max}" step="${s.step}"><span class="u">${s.unit||''}</span></div>
        <button class="setReset" id="def_${s.key}" title="기본값 ${s.def}${s.unit||''}으로">${App.glyph ? App.glyph('↺') : '↺'}</button></div>
      <input class="setRange" type="range" id="set_${s.key}" min="${s.min}" max="${s.max}" step="${s.step}"></div>`;
  }
  App.onBoot(()=>{
    const fallback=$('settings');
    const slots=new Map(); // 묶음 → 칸
    for(const s of App.settings.list){
      const box=(s.group && document.querySelector(`[data-group="${s.group}"]`)) || fallback; if(!box) continue;
      if(!slots.has(box)) slots.set(box, []); slots.get(box).push(s);
    }
    for(const [box, list] of slots) box.innerHTML=list.map(row).join('');
    if(fallback && !fallback.innerHTML.trim()) fallback.closest('.dCard') && (fallback.closest('.dCard').style.display='none');
    for(const s of App.settings.list){
      if(!$('set_'+s.key)) continue;
      $('set_'+s.key).oninput=e=>App.setSetting(s.key, e.target.value);
      const n=$('num_'+s.key);
      n.onchange=e=>App.setSetting(s.key, e.target.value);
      n.onkeydown=e=>{ if(e.key==='Enter') n.blur(); e.stopPropagation(); }; // 입력 중 단축키(Space·E 등)가 게임에 가지 않게
      $('def_'+s.key).onclick=()=>App.setSetting(s.key, s.def);
      show(s);
    }
  });
  App.on('settings:changed', ({key})=>{ const s=App.settings.list.find(x=>x.key===key); if(s && $('set_'+key)) show(s); });
})();
