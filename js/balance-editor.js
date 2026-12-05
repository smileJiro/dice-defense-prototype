'use strict';
/* balance-editor.js — 밸런스 편집기 (게임 안에서 캐릭터 데이터를 고치는 표)
 *  설정 → ⚖ 밸런스 탭 또는 Shift+E로 열기. 아군 직업 · 적군 · 공통 규칙 3개 탭
 *  · 숫자 칸을 고치면 바로 데이터(App.units)에 반영 → 다음 전투부터 적용, 브라우저에 자동 저장 (새로 열어도 유지)
 *  · 원본(data/units.js)과 다른 칸은 노란색 — 칸을 더블클릭하면 원본 값으로 되돌림
 *  · 탭: 아군 직업 · 적군·소환수 · 어빌리티(GA 정의) · 공통 규칙(방어·마나·강화)
 *  · 행의 ▾ 상세: 이름·역할·설명, 기본 공격(JSON), 어빌리티 목록(id — 고르기로 추가) — 적용 전에 abilities.js로 검사
 *  · 능력치 원본은 엑셀(data/CharacterAttributeSet.xlsx) — 📋 엑셀용 복사로 지금 표를 엑셀 시트(A3)에 붙여넣으면 확정
 *  · 내보내기: 변경분 / 전체 데이터 JSON (복사 + 파일 저장) → 공격·어빌리티 목록은 data/units.js, 어빌리티 정의는 data/abilities.js에 옮기면 확정
 *  · 가져오기: JSON 붙여넣기 (변경분·전체 둘 다 됨)
 *  필요: App.units (units.js) · App.stats (미리보기) / 있으면 사용: App.abilities(어빌리티 검사) · App.dev(단축키 등록) · #balanceSlot(설정 탭) */
(()=>{
  const $=App.$, U=()=>App.units;
  App.injectCSS(`
#balEd{position:fixed;inset:28px;z-index:70;display:none;flex-direction:column;background:#10151c;border:1px solid #3a4658;border-radius:18px;box-shadow:0 30px 80px rgba(0,0,0,.7);font-size:18px;color:#e8ecf2}
#balEd.open{display:flex}
#balBack{position:fixed;inset:0;z-index:69;background:rgba(0,0,0,.55);display:none}
#balBack.open{display:block}
#balEd .bh{display:flex;align-items:center;gap:14px;padding:16px 22px 12px;border-bottom:1px solid #2a3442;flex-wrap:wrap}
#balEd .bh h3{margin:0;font-size:28px;margin-right:8px}
#balEd .tabs{display:flex;gap:6px}
#balEd .tabs button{font-size:18px;font-weight:700;padding:10px 18px;border-radius:10px;background:#18202b;color:#aeb8c6;border:1px solid #2e3744}
#balEd .tabs button.on{background:#1f3a35;color:#fff;border-color:#36c2ad}
#balEd .sp{flex:1}
#balEd .bh .act{font-size:16px;padding:9px 14px}
#balEd .bh .x{font-size:24px;width:50px;height:46px;padding:0}
#balEd .info{padding:8px 22px;font-size:15px;color:#8792a3;border-bottom:1px solid #1d252f}
#balEd .info b{color:#ffd84a}
#balEd .bb{flex:1;overflow:auto;padding:10px 22px 24px}
#balEd table{border-collapse:separate;border-spacing:0;width:100%}
#balEd th{position:sticky;top:0;z-index:1;background:#10151c;font-size:15px;color:#8792a3;font-weight:700;text-align:right;padding:8px 6px;border-bottom:2px solid #2a3442;white-space:nowrap}
#balEd th.l,#balEd td.l{text-align:left}
#balEd th.pv{color:#7cc4ff}
#balEd td{padding:4px 6px;border-bottom:1px solid #1d252f;text-align:right;white-space:nowrap}
#balEd tr.grp td{background:#151c25;color:#36c2ad;font-weight:800;font-size:17px;padding:10px 8px;text-align:left}
#balEd tr.row:hover td{background:#141b24}
#balEd .nm{display:flex;align-items:center;gap:8px}
#balEd .nm .ic{width:30px;text-align:center;font-size:20px}
#balEd .nm small{font-size:13px;color:#8792a3}
#balEd .tier{font-size:12px;padding:1px 7px;border-radius:6px;border:1px solid #3a4658;color:#aeb8c6}
#balEd input.n{width:86px;font-size:17px;text-align:right;padding:6px 8px;background:#0c1117;color:#e8ecf2;border:1px solid #2e3744;border-radius:7px}
#balEd input.n:focus{outline:none;border-color:#36c2ad}
#balEd input.n.chg{background:#3a3210;border-color:#ffd84a;color:#ffe9a0}
#balEd td.pv{color:#7cc4ff;font-variant-numeric:tabular-nums}
#balEd .more{font-size:14px;padding:6px 10px}
#balEd .more.has{border-color:#ffd84a;color:#ffd84a}
#balEd tr.det td{background:#0d1218;padding:12px 14px 16px;text-align:left;white-space:normal}
#balEd .detG{display:grid;grid-template-columns:1fr 1fr;gap:14px}
#balEd .detG label{display:block;font-size:14px;color:#8792a3;margin-bottom:4px}
#balEd .detG input.t{width:100%;font-size:16px;padding:6px 8px;background:#0c1117;color:#e8ecf2;border:1px solid #2e3744;border-radius:7px;box-sizing:border-box}
#balEd textarea{width:100%;min-height:150px;box-sizing:border-box;font:14px/1.45 Consolas,monospace;background:#0c1117;color:#cfe;border:1px solid #2e3744;border-radius:8px;padding:8px 10px;resize:vertical}
#balEd textarea.chg{border-color:#ffd84a}
#balEd .msg{font-size:14px;margin-top:6px;min-height:18px;white-space:pre-wrap}
#balEd .msg.err{color:#ff8a80} #balEd .msg.ok{color:#7dffb0}
#balEd .rules{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:16px}
#balEd .rules .card{background:#18202b;border:1px solid #2e3744;border-radius:14px;padding:14px 16px}
#balEd .rules h4{margin:0 0 10px;color:#36c2ad;font-size:19px}
#balEd .rules .kv{display:flex;align-items:center;justify-content:space-between;margin:6px 0}
#balEd .help{font-size:14px;color:#8792a3;line-height:1.6;margin-top:10px}
#balEd .help code{color:#ffd84a}
#balImp{position:absolute;inset:80px 15% auto;z-index:2;background:#18202b;border:1px solid #36c2ad;border-radius:14px;padding:16px;display:none;box-shadow:0 20px 60px rgba(0,0,0,.7)}
#balImp.open{display:block}
#balImp textarea{min-height:300px}
#balImp .row{display:flex;gap:10px;justify-content:flex-end;margin-top:10px}
#balEd .chips{display:inline-flex;flex-wrap:wrap;gap:4px;margin:2px 0 6px}
#balEd .chips.in{margin:0;vertical-align:middle}
#balEd .chip{font-size:13px;padding:2px 8px;border-radius:7px;background:#1b2330;border:1px solid #3a4658;color:#e8ecf2;white-space:nowrap}
#balEd .chip.mana{border-color:#3d8bff;color:#bfe0ff}
#balEd .chip.bad{border-color:#ff8a80;color:#ff8a80}
#balEd .none{font-size:13px;color:#5d6878}`);

  const STATS={ jobs:['hp','atk','def','aspd','range','heal','mana'], enemies:['hp','atk','def','aspd','range','mana'] };
  const LBL={hp:'체력', atk:'공격', def:'방어', aspd:'공속', range:'사거리', heal:'회복', mana:'마나'};
  const STEP={hp:10, atk:1, def:1, aspd:0.05, range:1, heal:1, mana:5};
  const TYPE_NM={war:'⚔ 전사 계열', mage:'🔥 마법사 계열', arch:'🏹 궁수 계열', cler:'✙ 성직자 계열'};
  let tab='base', tier=1, openRow=null;
  const fmt=v=>v>=100 ? Math.round(v).toLocaleString() : (Math.round(v*10)/10).toString();
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const def=p=>U().get(p, U().defaults());
  const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
  const changedCount=()=>{ let n=0; (function w(o){ for(const k in o){ if(o[k] && typeof o[k]==='object' && !Array.isArray(o[k])) w(o[k]); else n++; } })(U().patch()); return n; };
  const AB=()=>App.abilities;
  // 어빌리티 칩 (아이콘·이름, 마나 어빌리티는 파란 테두리)
  const chips=ids=>(ids||[]).map(id=>{ const a=AB() && AB().get(id); return a ? `<span class="chip${a.usesMana?' mana':''}" title="${esc(a.desc)}">${App.glyph ? App.glyph(a.icon) : a.icon} ${esc(a.name)}</span>` : `<span class="chip bad">${esc(id)}?</span>`; }).join('') || '<span class="none">없음</span>';

  // ---- 숫자 칸 ----
  function numCell(path, step){ const v=U().get(path), d=def(path), chg=!same(v,d);
    return `<td><input class="n${chg?' chg':''}" type="number" step="${step}" data-p="${path}" value="${v??0}" title="${chg?`원본 ${d} — 더블클릭하면 되돌림`:''}"></td>`; }
  // 미리보기: 그 직업 단계의 최종 체력 · 초당 피해(회복형은 초당 회복)
  function preview(jobId){
    const J=U().job(jobId), s=App.stats.ally({type:J.type, job:J.isBase?null:jobId, tier:J.tier, enh:[]}, {team:[], raw:true});
    const healer=J.attack.kind==='heal';
    return `<td class="pv">${fmt(s.hp)}</td><td class="pv">${fmt(s.atk)}</td><td class="pv">${fmt(healer ? s.heal*s.aspd : s.dps)}${healer?' <small>회복</small>':''}</td>`;
  }
  // 행 상세: 이름·역할·설명 · 기본 공격 JSON · 어빌리티 목록
  function rowDetail(kind, id){
    const base=`${kind}.${id}`, d=U().get(base), D=def(base)||{};
    const a=JSON.stringify(d.attack||{}, null, 1), ab=JSON.stringify(d.abilities||[]);
    const txt=(k,l)=>`<div><label>${l}</label><input class="t" data-p="${base}.${k}" value="${esc(d[k])}"${same(d[k],D[k])?'':' style="border-color:#ffd84a"'}></div>`;
    const opts=AB() ? AB().all().map(x=>`<option value="${x.id}">${x.icon} ${esc(x.name)} (${x.id})</option>`).join('') : '';
    return `<tr class="det"><td colspan="20"><div class="detG">
      ${kind==='summons' ? `${txt('name','이름')}${txt('ico','표시 글자')}` : `${txt('name','이름')}${txt('role','역할 (툴팁)')}<div style="grid-column:1/-1">${txt('desc','설명')}</div>`}
      <div><label>기본 공격 (JSON) — 필드 설명은 data/units.js 맨 위</label><textarea data-j="${base}.attack" class="${same(d.attack,D.attack)?'':'chg'}">${esc(a)}</textarea>
        <button class="more" data-apply="${base}.attack">공격 적용</button> <button class="more" data-reset="${base}.attack">원본으로</button><div class="msg" data-m="${base}.attack"></div></div>
      <div><label>어빌리티 목록 — 정의는 '어빌리티' 탭 (data/abilities.js). 마나 어빌리티는 첫 번째 하나만 씀</label>
        <div class="chips">${chips(d.abilities)}</div>
        <input class="t" data-j="${base}.abilities" value="${esc(ab)}"${same(d.abilities,D.abilities)?'':' style="border-color:#ffd84a"'}>
        <div style="display:flex;gap:6px;margin-top:6px"><select data-addsel="${base}.abilities" style="flex:1">${opts}</select><button class="more" data-addab="${base}.abilities">+ 추가</button></div>
        <button class="more" data-apply="${base}.abilities">목록 적용</button> <button class="more" data-reset="${base}.abilities">원본으로</button><div class="msg" data-m="${base}.abilities"></div></div>
    </div></td></tr>`;
  }
  function abilityCell(kind, X){
    const k=`${kind}.${X.id}`, extra=!same(U().get(`${k}.attack`), def(`${k}.attack`)) || !same(X.abilities, def(`${k}.abilities`));
    return `<td class="l"><button class="more${extra?' has':''}" data-row="${k}">${esc(X.attack.name||X.attack.kind)} ${openRow===k?'▴':'▾'}</button> <span class="chips in">${chips(X.abilities)}</span></td>`;
  }
  // 직업 탭: 직업 추가치(+, 음수 가능)와 최대 마나를 고침 → 오른쪽에 최종 값 (기초 + 직군 + 직업)
  function jobsTable(){
    const keys=STATS.jobs;
    let h=`<table><tr><th class="l">직업 <small style="color:#ffd84a">직업 추가치 (+) — 최종 = 기초 + 직군 + 직업</small></th>${keys.map(k=>`<th>${k==='mana'?'최대 마나':'+'+LBL[k]}</th>`).join("")}<th class="pv">= 체력</th><th class="pv">= 공격</th><th class="pv">= 초당</th><th class="l">공격 · 어빌리티</th></tr>`;
    let grp='';
    for(const J of U().jobs()){
      if(J.type!==grp){ grp=J.type; h+=`<tr class="grp"><td colspan="20">${TYPE_NM[grp]||grp}</td></tr>`; }
      const P=U().job(J.parent), pre=J.tier===1?'':(J.tier===2?'└ ':'&nbsp;&nbsp;&nbsp;└ ');
      h+=`<tr class="row"><td class="l"><div class="nm">${pre}<span class="ic">${App.glyph ? App.glyph(J.ico) : J.ico}</span><b>${esc(J.name)}</b><span class="tier">${J.tier===1?"1차 기본 직군":J.tier+"차 직업"}</span>${P&&J.tier===3?`<small>← ${esc(P.name)}</small>`:''}</div></td>
        ${keys.map(k=>numCell(`jobs.${J.id}.stats.${k}`, STEP[k])).join('')}${preview(J.id)}${abilityCell('jobs', J)}</tr>`;
      if(openRow===`jobs.${J.id}`) h+=rowDetail('jobs', J.id);
    }
    return h+'</table>';
  }
  // 기초·직군 탭: 단계 기초(Tier) · 직군 추가(Class, 단계별) — 여기를 고치면 그 단계·직군의 모든 직업이 같이 바뀜
  function baseTable(){
    const keys=['hp','atk','def','aspd','range','heal'], CL={war:'⚔ 전사', mage:'🔥 마법사', arch:'🏹 궁수', cler:'✙ 성직자'};
    let h=`<p class="help" style="margin-top:0">최종 스탯 = <b>단계 기초</b> + <b>직군 추가</b> + 직업 추가(직업 탭). 단계 = 전직 차수 (1차 기본 직군 · 2차 · 3차 — 같은 유닛 3개로 전직). 전직을 고르기 전 잠깐 상태는 기초 + 직군만.</p>
      <table><tr><th class="l">단계 기초 (모든 캐릭터의 바닥)</th>${keys.map(k=>`<th>${LBL[k]}</th>`).join('')}</tr>`;
    for(const t of [1,2,3]) h+=`<tr class="row"><td class="l"><b>${t}차</b></td>${keys.map(k=>numCell(`tiers.${t}.${k}`, STEP[k])).join('')}</tr>`;
    h+=`</table><table style="margin-top:14px"><tr><th class="l">직군 추가 (+, 음수 가능) <button class="more" data-x="tsvClass">📋 Class 시트용</button></th>${keys.map(k=>`<th>+${LBL[k]}</th>`).join('')}<th class="pv">= 체력</th><th class="pv">= 공격</th></tr>`;
    for(const cl of Object.keys(CL)){ h+=`<tr class="grp"><td colspan="20">${CL[cl]}</td></tr>`;
      for(const t of [1,2,3]){ const B=U().data().tiers[t]||{}, C=(U().data().classes[cl]||{})[t]||{};
        h+=`<tr class="row"><td class="l">${t}차</td>${keys.map(k=>numCell(`classes.${cl}.${t}.${k}`, STEP[k])).join('')}<td class="pv">${fmt((B.hp||0)+(C.hp||0))}</td><td class="pv">${fmt((B.atk||0)+(C.atk||0))}</td></tr>`; } }
    return h+'</table>';
  }
  function enemiesTable(){
    const keys=STATS.enemies;
    let h=`<table><tr><th class="l">적 · 소환수</th>${keys.map(k=>`<th>${LBL[k]}</th>`).join('')}<th class="pv">초당 피해</th><th class="l">공격 · 어빌리티</th></tr><tr class="grp"><td colspan="20">👹 적군</td></tr>`;
    for(const E of U().enemies()){
      h+=`<tr class="row"><td class="l"><div class="nm"><img src="${E.src}" style="width:34px;height:34px;border-radius:6px;transform:scaleX(-1)"><b>${esc(E.name)}</b>${E.epic?'<span class="tier">에픽 2×2</span>':''}</div></td>
        ${keys.map(k=>numCell(`enemies.${E.id}.stats.${k}`, STEP[k])).join('')}<td class="pv">${fmt(E.stats.atk*E.stats.aspd)}</td>${abilityCell('enemies', E)}</tr>`;
      if(openRow===`enemies.${E.id}`) h+=rowDetail('enemies', E.id);
    }
    const sk=STATS.jobs; h+=`<tr class="grp"><td colspan="20">😈 소환수 ${tier}차 (어빌리티 summon으로 나옴 · 시전자 단계의 줄을 씀) — 체력 · 공격 · 방어 · 공속 · 사거리 · 회복 · 마나 <button class="more" data-x="tsvSummon">📋 Summon 시트용</button></td></tr>`;
    for(const M of U().summons()){
      h+=`<tr class="row"><td class="l"><div class="nm"><span class="ic">${M.ico}</span><b>${esc(M.name)}</b><span class="tier">${M.id}</span></div></td>
        ${sk.map(k=>numCell(`summons.${M.id}.stats.${tier}.${k}`, STEP[k])).join('')}<td class="pv">${fmt(M.statsAt(tier).atk*M.statsAt(tier).aspd)}</td>${abilityCell('summons', M)}</tr>`;
      if(openRow===`summons.${M.id}`) h+=rowDetail('summons', M.id);
    }
    return h+`</table><p class="help">스테이지마다 적 체력·공격에 곱하는 배율은 enemies.js의 레벨 표(LEVELS.scale)에 있어요.</p>`;
  }
  // 어빌리티 탭: 정의 목록 + 쓰는 캐릭터 + 정의 JSON 편집
  function abilitiesTable(){
    const users=id=>[...U().jobs(), ...U().enemies(), ...U().summons()].filter(X=>X.abilities.includes(id)).map(X=>X.name);
    let h=`<p class="help" style="margin-top:0">어빌리티 하나 = 능력 하나 (GAS의 Gameplay Ability). 캐릭터는 id 목록만 가지므로 여러 직업이 같이 쓰거나 바꿔 끼울 수 있어요.
      아이템은 유닛에 어빌리티를 더 붙여요 (App.units.grant). 형식은 data/abilities.js 맨 위.
      <button class="more" data-x="newab">+ 새 어빌리티</button></p>
      <table><tr><th class="l">어빌리티</th><th class="l">id</th><th class="l">발동</th><th class="l">설명</th><th class="l">쓰는 캐릭터</th><th></th></tr>`;
    for(const a of (AB() ? AB().all() : [])){
      const k=`abilities.${a.id}`, chg=!same(U().get(k), def(k));
      h+=`<tr class="row"><td class="l"><div class="nm"><span class="ic">${a.icon}</span><b>${esc(a.name)}</b></div></td><td class="l"><small>${a.id}</small></td>
        <td class="l"><span class="chip${a.usesMana?' mana':''}">${a.usesMana?'마나 (액티브)':(AB().TRIGGERS[a.on]||a.on)}</span></td>
        <td class="l" style="white-space:normal;max-width:520px">${esc(a.desc)}</td><td class="l" style="white-space:normal">${users(a.id).join(', ')||'<span class="none">없음</span>'}</td>
        <td><button class="more${chg?' has':''}" data-row="${k}">정의 ${openRow===k?'▴':'▾'}</button></td></tr>`;
      if(openRow===k) h+=`<tr class="det"><td colspan="20"><label style="font-size:14px;color:#8792a3">정의 (JSON)</label>
        <textarea data-j="${k}" class="${chg?'chg':''}" style="min-height:220px">${esc(JSON.stringify(U().get(k), null, 1))}</textarea>
        <button class="more" data-apply="${k}">정의 적용</button> <button class="more" data-reset="${k}">원본으로</button><div class="msg" data-m="${k}"></div>
        <div class="help">on: ${Object.entries(AB().TRIGGERS).map(([x,v])=>`<code>${x}</code> ${v}`).join(' · ')}<br>
          effect: ${Object.keys(AB().EFFECTS).map(x=>`<code>${x}</code>`).join(' ')} · target: ${Object.keys(AB().TARGETS).map(x=>`<code>${x}</code>`).join(' ')}</div></td></tr>`;
    }
    return h+'</table>';
  }
  function rulesPane(){
    const R=U().rules(), enh=JSON.stringify(R.enh, null, 1), dEnh=def('rules.enh');
    const n=(p,step)=>`<div class="kv"><span>${p.label}</span>${numCell(p.path, step).replace(/^<td>|<\/td>$/g,'')}</div>`;
    return `<div class="rules">
      <div class="card"><h4>피해 공식</h4>${n({label:'방어 상수 armorK', path:'rules.armorK'},1)}
        <p class="help">피해 = 공격력 × 배율 × armorK ÷ (armorK + 방어)<br>armorK가 클수록 방어 효과가 약해져요</p></div>
      <div class="card"><h4>마나</h4>${n({label:'기본 공격 성공 시 manaPerHit', path:'rules.manaPerHit'},1)}${n({label:'초당 manaPerSec', path:'rules.manaPerSec'},0.5)}
        <p class="help">최대 마나(능력치 mana)까지 차면 마나 어빌리티를 자동 사용 → 0으로. 쓴 뒤 1초 동안·기절 중엔 안 참</p></div>
      <div class="card" style="grid-column:1/-1"><h4>강화 주사위 효과</h4>
        <textarea data-j="rules.enh" class="${same(R.enh,dEnh)?'':'chg'}">${esc(enh)}</textarea>
        <button class="more" data-apply="rules.enh">적용</button> <button class="more" data-reset="rules.enh">원본으로</button><div class="msg" data-m="rules.enh"></div>
        <p class="help">면 키(atk·hp·spd·armor) → <code>{mul:{능력치:배율}, add:{능력치:더할 값}}</code> · 면에 쓰인 설명 글(예: '공격력 +30%')은 enhance.js에 있어요</p></div>
    </div>`;
  }
  function render(){
    const ed=$('balEd'); if(!ed || !ed.classList.contains('open')) return;
    const sc=ed.querySelector('.bb').scrollTop;
    ed.querySelectorAll('.tabs [data-t]').forEach(b=>b.classList.toggle('on', b.dataset.t===tab));
    ed.querySelector('#balTier').style.display = tab==='enemies' ? '' : 'none'; // (소환수만 단계별로 골라 편집 — 직업은 자기 단계 하나)
    const n=changedCount();
    const A=U().attributes(), warn=[...A.missing.map(i=>i+' 없음'), ...A.unknown.map(i=>i+' 모름')];
    ed.querySelector('.info').innerHTML = `능력치 원본: 엑셀 <b>data/CharacterAttributeSet.xlsx</b> (변환 ${A.generated||'안 됨'})`
      + (warn.length ? ` · <span style="color:#ff8a80">엑셀 ID 확인: ${warn.join(', ')}</span>` : '')
      + ` · 원본과 다른 값 <b class="cnt">${n}</b>곳 — 브라우저에 자동 저장, <b>다음 전투부터</b> 반영 · 노란 칸 더블클릭 = 원본으로`;
    ed.querySelector('.bb').innerHTML = tab==='base' ? baseTable() : tab==='jobs' ? jobsTable() : tab==='enemies' ? enemiesTable() : tab==='abilities' ? abilitiesTable() : rulesPane();
    ed.querySelector('.bb').scrollTop=sc;
    syncSlot();
  }
  // 설정 탭의 요약
  function syncSlot(){ const s=$('balanceSum'); if(s){ const n=changedCount(); s.textContent = n ? `원본(엑셀·data/units.js)과 다른 값 ${n}곳 (브라우저에 저장됨)` : '원본(엑셀·data/units.js) 그대로예요'; } }

  // ---- 내보내기 · 가져오기 ----
  function download(name, text){ try{ const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([text], {type:'application/json'})); a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href), 2000); }catch(e){} }
  // 엑셀용 복사: 엑셀 시트와 같은 열 순서(탭 구분) — Ally·Enemy 시트의 A3 칸을 고르고 붙여넣으면 능력치가 바뀜
  //  Ally·Summon 시트는 소환수마다 1·2·3차 세 줄 (id · tier · 참고 열 · 능력치)
  async function copyTSV(which){
    const KO={war:'전사', mage:'마법사', arch:'궁수', cler:'성직자'}, num=v=>+(+v).toFixed(6);
    // Ally: id · class · tier · parent · name · +능력치 6 · 최대 마나 (직업 추가치)  /  Tier: id · tier · 능력치  /  Class: id · tier · name · +능력치
    const B6=['hp','atk','def','aspd','range','heal'], D=U().data(), TAB='\t', NL='\n';
    const ally=U().jobs().map(J=>[J.id, J.type, J.tier, J.parent||'-', J.name, ...B6.map(k=>num((J.d.stats||{})[k]||0)), num((J.d.stats||{}).mana||0)].join(TAB)).join(NL);
    const tierT=[1,2,3].map(t=>['tier'+t, t, ...B6.map(k=>num((D.tiers[t]||{})[k]||0))].join(TAB)).join(NL);
    const classT=['war','mage','arch','cler'].flatMap(cl=>[1,2,3].map(t=>[cl, t, KO[cl], ...B6.map(k=>num(((D.classes[cl]||{})[t]||{})[k]||0))].join(TAB))).join(NL);
    const summon=U().summons().flatMap(M=>[1,2,3].map(st=>[M.id, st, M.name, ...STATS.jobs.map(k=>num(M.statsAt(st)[k]||0))].join('\t'))).join('\n');
    const en=U().enemies().map(E=>[E.id, E.name, ...STATS.enemies.map(k=>num(E.stats[k]||0))].join('\t')).join('\n');
    const R=U().rules(), rules=[`armorK\t${R.armorK}`, `manaPerHit\t${R.manaPerHit}`, `manaPerSec\t${R.manaPerSec}`].join('\n');
    const sheet = which || (tab==='enemies' ? 'Enemy' : tab==='rules' ? 'Rules' : tab==='base' ? 'Tier' : 'Ally');
    const text = {Ally:ally, Tier:tierT, Class:classT, Summon:summon, Enemy:en, Rules:rules}[sheet];
    try{ await navigator.clipboard.writeText(text); App.say(`📋 ${sheet} 시트용 표를 복사했어요 — 엑셀 ${sheet} 시트의 A3 칸을 고르고 붙여넣기(Ctrl+V)`); }
    catch(e){ download(`attributes-${sheet}.tsv`, text); App.say('📋 클립보드를 쓸 수 없어 파일로 저장했어요'); }
  }
  async function exportJSON(full){
    const data = full ? U().data() : U().patch(), text=JSON.stringify(data, null, 1);
    let copied=false; try{ await navigator.clipboard.writeText(text); copied=true; }catch(e){}
    download(full ? 'units-data.json' : 'balance-patch.json', text);
    App.say(`⚖ ${full?'전체 데이터':'변경분'} JSON을 ${copied?'복사하고 ':''}파일로 저장했어요`);
  }
  function openImport(v){ const d=$('balImp'); d.classList.toggle('open', v); if(v){ d.querySelector('textarea').value=''; d.querySelector('.msg').textContent=''; d.querySelector('textarea').focus(); } }
  function doImport(){
    const d=$('balImp'), m=d.querySelector('.msg');
    try{ const p=JSON.parse(d.querySelector('textarea').value); U().applyPatch(p); openImport(false); App.say('⚖ JSON을 가져와 적용했어요'); }
    catch(e){ m.className='msg err'; m.textContent='가져오지 못했어요: '+e.message; }
  }
  // JSON 칸 적용
  function applyJSON(path){
    const ed=$('balEd'), ta=ed.querySelector(`[data-j="${path}"]`), m=ed.querySelector(`[data-m="${path}"]`);
    let v; try{ v=JSON.parse(ta.value); }catch(e){ m.className='msg err'; m.textContent='JSON 문법 오류: '+e.message; return; }
    const fail=err=>{ if(!err.length) return false; m.className='msg err'; m.textContent=err.join(' / '); return true; };
    if(path.endsWith('.abilities') && AB() && fail(AB().checkList(v))) return;
    if(/^abilities[.][^.]+$/.test(path) && AB() && fail(AB().check(v))) return;
    if(path.endsWith('.attack') && (!v || typeof v!=='object' || Array.isArray(v) || !['melee','shot','heal'].includes(v.kind))){ m.className='msg err'; m.textContent="공격은 객체이고 kind가 'melee' · 'shot' · 'heal' 중 하나여야 해요"; return; }
    U().set(path, v);
  }
  // 새 어빌리티 틀 (어빌리티 탭의 '+ 새 어빌리티')
  const NEW_AB={ name:'새 어빌리티', icon:'✦', tags:['active'], desc:'설명', on:'cast', effects:[{effect:'damage', target:'target', mul:1.5}] };

  function open(v){
    const ed=$('balEd'); if(!ed) return; const on=v ?? !ed.classList.contains('open');
    ed.classList.toggle('open', on); $('balBack').classList.toggle('open', on);
    if(on){ if(App.drawer) App.drawer.open(false); render(); } else openImport(false);
  }
  App.balance={ open, render, exportJSON };

  App.onBoot(()=>{
    document.body.insertAdjacentHTML('beforeend', `<div id="balBack"></div><div id="balEd" role="dialog" aria-label="밸런스 편집기">
      <div class="bh"><h3>⚖ 밸런스 편집기</h3>
        <div class="tabs"><button data-t="base">기초·직군</button><button data-t="jobs">아군 직업</button><button data-t="enemies">적군 · 소환수</button><button data-t="abilities">어빌리티</button><button data-t="rules">공통 규칙</button></div>
        <select id="balTier" title="편집할 단계 (단계마다 스탯이 따로)"><option value="1">1차 편집·미리보기</option><option value="2">2차 편집·미리보기</option><option value="3">3차 편집·미리보기</option></select>
        <span class="sp"></span>
        <button class="act" data-x="tsv" title="지금 능력치 표를 복사 → 엑셀 Ally·Enemy 시트 A3 칸에 붙여넣기">📋 엑셀용 복사</button><button class="act" data-x="patch">⤓ 변경분 내보내기</button><button class="act" data-x="full">⤓ 전체 내보내기</button><button class="act" data-x="import">⤒ 가져오기</button><button class="act" data-x="reset">↺ 모두 되돌리기</button>
        <button class="x" data-x="close" title="닫기 (Esc)">✕</button></div>
      <div class="info"></div><div class="bb"></div>
      <div id="balImp"><b>JSON 가져오기</b> <span style="color:#8792a3;font-size:15px">— 변경분이나 전체 데이터를 붙여넣으세요 (rules · jobs · enemies · summons · abilities)</span>
        <textarea></textarea><div class="msg"></div><div class="row"><button class="more" data-x="impCancel">취소</button><button class="more" data-x="impOk">적용</button></div></div></div>`);
    const ed=$('balEd');
    $('balBack').onclick=()=>open(false);
    ed.querySelector('#balTier').onchange=e=>{ tier=+e.target.value; render(); };
    ed.addEventListener('click', e=>{
      const b=e.target.closest('button'); if(!b) return;
      if(b.dataset.t){ tab=b.dataset.t; openRow=null; render(); return; }
      if(b.dataset.row){ openRow = openRow===b.dataset.row ? null : b.dataset.row; render(); return; }
      if(b.dataset.apply){ applyJSON(b.dataset.apply); return; }
      if(b.dataset.reset){ U().reset(b.dataset.reset); return; }
      if(b.dataset.addab){ const sel=ed.querySelector(`[data-addsel="${b.dataset.addab}"]`), inp=ed.querySelector(`[data-j="${b.dataset.addab}"]`); let l=[]; try{ l=JSON.parse(inp.value); }catch(e){} if(sel && sel.value && !l.includes(sel.value)) l.push(sel.value); inp.value=JSON.stringify(l); applyJSON(b.dataset.addab); return; }
      const x=b.dataset.x;
      if(x==='close') open(false);
      else if(x==='newab'){ const id=(prompt('새 어빌리티 id (영어 소문자·숫자·_)','my_ability')||'').trim(); if(!/^[a-z][a-z0-9_]*$/.test(id)) return; if(AB() && AB().get(id)){ App.say('이미 있는 id예요'); return; } U().set('abilities.'+id, NEW_AB); openRow='abilities.'+id; render(); }
      else if(x==='patch') exportJSON(false);
      else if(x==='full') exportJSON(true);
      else if(x==='tsv') copyTSV();
      else if(x==='tsvSummon') copyTSV('Summon');
      else if(x==='tsvClass') copyTSV('Class');
      else if(x==='import') openImport(true);
      else if(x==='impCancel') openImport(false);
      else if(x==='impOk') doImport();
      else if(x==='reset'){ if(confirm('밸런스 편집기에서 고친 값을 모두 원본(data/units.js)으로 되돌릴까요?')) U().resetAll(); }
    });
    // 숫자 · 글자 칸: 바뀌면 바로 반영 / 더블클릭 = 원본으로
    //  (숫자 칸은 표를 다시 그리지 않고 그 칸·그 행 미리보기만 고침 → Tab으로 다음 칸 이동이 끊기지 않게)
    ed.addEventListener('change', e=>{ const t=e.target; if(!t.dataset || !t.dataset.p) return;
      if(t.classList.contains('n')){ const v=parseFloat(t.value); if(!isFinite(v)){ t.value=U().get(t.dataset.p); return; } if(/^(tiers|classes)[.]/.test(t.dataset.p)){ U().set(t.dataset.p, v); return; } soft=true; U().set(t.dataset.p, v); soft=false; refreshCell(t); } // 기초·직군은 여러 직업에 영향 → 표 전체 다시
      else U().set(t.dataset.p, t.value); });
    ed.addEventListener('dblclick', e=>{ const t=e.target; if(t.dataset && t.dataset.p && t.classList.contains('chg')) U().reset(t.dataset.p); });
    // 편집기가 열려 있는 동안 게임 단축키(Space·E·F·D·M …)는 막음 — Esc는 편집기 닫기
    ed.addEventListener('keydown', e=>{ if(e.key!=='Escape') e.stopPropagation(); });
    addEventListener('keydown', e=>{
      if(!ed.classList.contains('open')) return;
      if(e.key==='Escape'){ e.stopImmediatePropagation(); if($('balImp').classList.contains('open')) openImport(false); else open(false); return; }
      if(!ed.contains(e.target)) e.stopImmediatePropagation();
    }, true);
    // 설정 → 밸런스 탭
    const slot=$('balanceSlot');
    if(slot){ slot.innerHTML=`<button class="dWide" id="bBalance">⚖ 밸런스 편집기 열기 <small style="opacity:.7">(Shift+E)</small></button><p class="dNote" id="balanceSum"></p>
      <div style="display:flex;gap:8px;margin-top:8px"><button style="flex:1;font-size:16px;padding:10px" id="bBalExp">⤓ 변경분 내보내기</button><button style="flex:1;font-size:16px;padding:10px" id="bBalFull">⤓ 전체 내보내기</button></div>`;
      $('bBalance').onclick=()=>open(true); $('bBalExp').onclick=()=>exportJSON(false); $('bBalFull').onclick=()=>exportJSON(true); syncSlot(); }
  });
  // 데이터가 바뀌면 (편집기·가져오기·되돌리기) 다시 그림 — 숫자 칸을 고치는 중이면 그 칸 포커스는 유지 안 해도 됨 (change 이후)
  let soft=false;
  App.on('units:changed', ()=>{ if(soft) return; render(); syncSlot(); });
  function refreshCell(t){
    const p=t.dataset.p, d=def(p), chg=!same(U().get(p), d);
    t.classList.toggle('chg', chg); t.title = chg ? `원본 ${d} — 더블클릭하면 되돌림` : '';
    const m=/^jobs\.([^.]+)\./.exec(p), tr=t.closest('tr');
    if(m && tr){ const pv=tr.querySelectorAll('td.pv'); if(pv.length===3){ const tmp=document.createElement("tbody"); tmp.innerHTML=`<tr>${preview(m[1])}</tr>`; const nw=tmp.querySelectorAll("td"); for(let i=0;i<3;i++) pv[i].innerHTML=nw[i].innerHTML; } }
    const em=/^enemies\.([^.]+)\./.exec(p); if(em && tr){ const E=U().enemy(em[1]), c=tr.querySelector('td.pv'); if(c) c.textContent=fmt(E.stats.atk*E.stats.aspd); }
    const n=changedCount(), b=$('balEd').querySelector('.info b.cnt'); if(b) b.textContent=n;
    syncSlot();
  }
  if(App.dev) App.dev.register({id:'balance', group:'밸런스', name:'⚖ 밸런스 편집기 열기', key:'Shift+E', run:()=>{ open(); return '열기/닫기'; }});
})();
