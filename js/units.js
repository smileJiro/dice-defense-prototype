'use strict';
/* units.js — 캐릭터 모델: 데이터(data/units.js)를 읽어 쓰는 클래스와 등록부
 *  Job       아군 직업 정의 (읽기 전용 보기) — id · type · tier · parent · name · ico · img · role · desc · stats · attack · abilities(어빌리티 id 목록) · children()
 *  EnemyDef  적군·소환수 정의 — id · name · src · w · h · facing · role · epic · desc · stats · attack · abilities
 *  Unit      진형에 있는 아군 유닛 하나 — uid · type · job · tier · enh · slot · granted(아이템 등으로 더 받은 어빌리티) …
 *            / def(직업 정의) · name · ico · img · tier · stats() · abilityIds() (직업 어빌리티 + 받은 어빌리티)
 *            (battle.js가 소환 때 App.units.make로 만듦. 합성·승급·강화는 필드만 바꿈)
 *  덮어쓰기: 밸런스 편집기에서 고친 값은 원본 데이터 위에 '변경분'으로 덮어써서 저장 (localStorage) — 새로 열어도 유지
 *  보냄: units:changed {path} (데이터가 바뀜 → 툴팁·편집기 등 다시 그리기) · unit:abilities {u} (유닛이 어빌리티를 받거나 잃음)
 *  제공: App.units = { Job, EnemyDef, Unit, make(o), job(id), jobs(), enemy(id), enemies(), summon(id), summons(), rules(), children(type, job),
 *                     grant(u, abilityId, source) · revoke(u, abilityId)   ← 아이템이 유닛에 능력을 붙이는 자리
 *                     set(path, value), get(path), patch(), defaults(), applyPatch(p), resetAll(), reset(path) }
 *        attributes() → 엑셀 능력치 정보 {source, generated, missing, unknown}
 *        tags() → 직군 태그 사전 {id: {name, axis, desc}} · tagNames(def) → 그 직업·적의 태그 이름 목록 (예: ['원거리','딜러','광역'])
 *  필요: App.data.units (data/units.js) · App.data.attributes (data/attributes.js — 엑셀에서 만든 능력치) · App.data.abilities (data/abilities.js) */
(()=>{
  const KEY='coordDice.balance', V='︎'; // V: 아이콘을 컬러 이모지가 아닌 글자 모양으로
  const D=App.data.units;
  D.abilities=App.data.abilities||{}; // 어빌리티 정의도 같은 저장소에 (밸런스 편집기 변경분·되돌리기를 같이 씀)
  const clone=o=>JSON.parse(JSON.stringify(o));
  // 능력치 채우기: 엑셀(data/CharacterAttributeSet.xlsx) → data/attributes.js (tools/sync-attributes.cmd가 만듦)
  //  엑셀에 없는 직업·적은 능력치 0 + 경고, 엑셀에만 있는 ID도 경고 (units.js에 정의를 먼저 추가해야 함)
  const ZERO={hp:1, atk:0, def:0, aspd:1, range:1, heal:0, mana:0};
  const GROUPS=['jobs','enemies','summons']; // 엑셀 시트 Ally · Enemy · Summon
  const attr={ source:null, generated:null, missing:[], unknown:[] };
  (function applyAttributes(){
    const A=App.data.attributes;
    if(A){ attr.source=A.source; attr.generated=A.generated;
      if(A.rules) for(const k in A.rules) D.rules[k] = typeof A.rules[k]==='object' ? {...A.rules[k]} : A.rules[k]; // armorK · manaPerHit · manaPerSec
      D.tiers=clone(A.tiers||{}); D.classes=clone(A.classes||{}); // 단계 기초 · 직군 추가 (엑셀 Tier · Class 시트)
      for(const g of GROUPS){ const src=A[g]||{}; D[g]=D[g]||{};
        for(const id in D[g]){ if(src[id]) D[g][id].stats={...src[id]}; else if(!D[g][id].stats) attr.missing.push(id); } // (엑셀에 없고 데이터에 임시 능력치가 있으면 그것을 씀)
        for(const id in src) if(!D[g][id]) attr.unknown.push(id); } }
    else console.warn('data/attributes.js가 없어요 — 엑셀 능력치를 불러오지 못해 기본값(0)으로 시작해요');
    // 없으면 기본값: 직업 추가치 0 · 적 ZERO · 소환수 단계별 ZERO · 단계 기초 ZERO
    const NONE={hp:0, atk:0, def:0, aspd:0, range:0, heal:0, mana:0};
    for(const g of GROUPS) for(const id in (D[g]||{})) if(!D[g][id].stats) D[g][id].stats = g==='jobs' ? {...NONE} : g==='enemies' ? {...ZERO} : {1:{...ZERO}, 2:{...ZERO}, 3:{...ZERO}};
    D.tiers=D.tiers||{}; for(const t of [1,2,3]) if(!D.tiers[t]) D.tiers[t]={...ZERO, mana:undefined};
    D.classes=D.classes||{};
    if(D.rules.armorK==null) D.rules.armorK=60;
    if(attr.missing.length) console.warn('엑셀에 능력치가 없는 ID:', attr.missing.join(', '));
    if(attr.unknown.length) console.warn('엑셀에만 있고 게임 데이터(data/units.js)에는 없는 ID:', attr.unknown.join(', '));
  })();
  const DEF=clone(D); // 원본 (되돌리기·변경분 계산용)

  // ---- 클래스 ----
  class Job{
    constructor(id, d){ this.id=id; this.d=d; }
    get type(){ return this.d.type; }
    get parent(){ return this.d.parent || null; }
    get tier(){ return !this.parent ? 1 : (this.parent===this.type ? 2 : 3); }
    get isBase(){ return this.tier===1; }
    get name(){ return this.d.name; }
    get ico(){ const i=this.d.ico||''; return i.endsWith(V) ? i : i+V; }
    get img(){ return this.d.img || null; }
    get role(){ return this.d.role || ''; }
    get desc(){ return this.d.desc || ''; }
    // 능력치 = 단계 기초(Tier) + 직군 추가(Class) + 직업 추가(Ally) — 단계 = 전직 차수 (1차 기본 직군 · 2차 직업 · 3차 직업)
    //  statsAt(tier): 그 단계의 최종 스탯. 직업 추가치는 자기 단계에서만 (전직을 고르기 전 상태 = 기초 + 직군). 최대 마나는 직업 값 그대로
    //  stats: 자기 단계의 최종 스탯 · parts(tier): 세 부분을 따로 (편집기·툴팁용)
    get stats(){ return this.statsAt(this.tier); }
    parts(tier){ const D2=App.units.data(), t=(D2.tiers||{})[tier]||{}, c=((D2.classes||{})[this.type]||{})[tier]||{}, j=(tier===this.tier) ? (this.d.stats||{}) : {}; return {tier:t, cls:c, job:j}; }
    statsAt(tier){ const p=this.parts(tier), o={}; for(const k of STAT_KEYS) o[k]=Math.round(((p.tier[k]||0)+(p.cls[k]||0)+(p.job[k]||0))*1e6)/1e6; o.mana=(this.d.stats||{}).mana||0; return o; } // (소수 오차 정리)
    get attack(){ return this.d.attack || DEF_ATK; }
    get abilities(){ return this.d.abilities || []; }
    get castType(){ return this.d.castType || null; } // 스킬 사용 유형: many · normal · burst (마나 어빌리티 있는 직업)
    get tags(){ return this.d.tags || []; } // 직군 태그 id 목록 (data/units.js tags — 스탯 경향의 기준, docs/design/13-tags.md)
    children(){ return jobs().filter(j=>j.parent===this.id); }
  }
  class EnemyDef{
    constructor(id, d){ this.id=id; this.d=d; }
    get name(){ return this.d.name; } get src(){ return this.d.src; } get w(){ return this.d.w||1; } get h(){ return this.d.h||1; }
    get facing(){ return this.d.facing; } get role(){ return this.d.role||''; } get epic(){ return !!this.d.epic; } get desc(){ return this.d.desc||''; }
    // 적: 단계 없음 (stats 그대로) · 소환수: 단계별 (statsAt — 시전자 단계)
    get stats(){ const s=this.d.stats||{}; return s[1] && typeof s[1]==='object' ? s[1] : s; } statsAt(tier){ const s=this.d.stats||{}; return s[tier] || this.stats; }
    get attack(){ return this.d.attack || DEF_ATK; } get abilities(){ return this.d.abilities || []; }
    get ico(){ return this.d.ico || ''; } get color(){ return this.d.color || ''; }
    get tags(){ return this.d.tags || []; }
  }
  const DEF_ATK={kind:'melee', fx:'slash', impact:'hit'};
  const STAT_KEYS=['hp','atk','def','aspd','range','heal'];
  class Unit{
    // tier = 전직 단계 (1차 기본 직군 · 2차 · 3차). 직업이 있으면 그 직업의 단계, 없으면(기본 직군 · 전직 고르는 중) 저장한 값
    constructor(o){ Object.assign(this, o); this.enh=this.enh||[]; this.tier=this.tier||1; this.job=this.job||null; this.granted=this.granted||[]; const d=this.job && job(this.job); if(d) this.tier=d.tier; }
    get def(){ return job(this.job || this.type); }  // 지금 직업 정의 (직업이 없으면 기본 직군)
    get name(){ const d=this.def; return d ? d.name : this.type; }
    get ico(){ const d=this.def; return d ? d.ico : '?'; }
    get img(){ const d=this.def; return d ? d.img : null; }
    stats(){ return App.stats ? App.stats.ally(this) : null; }
    // 이 유닛이 전투에서 가질 어빌리티: 직업 어빌리티 + 받은 어빌리티(아이템 등) — [{id, source}]
    abilityIds(){ const d=this.def; return [...(d ? d.abilities : []).map(id=>({id, source:'job'})), ...this.granted]; }
  }

  // ---- 등록부 (데이터가 바뀌어도 같은 객체를 돌려주도록 캐시) ----
  const jobCache=new Map(), enCache=new Map();
  function job(id){ if(!id || !D.jobs[id]) return null; let j=jobCache.get(id); if(!j || j.d!==D.jobs[id]){ j=new Job(id, D.jobs[id]); jobCache.set(id,j); } return j; }
  function jobs(){ return Object.keys(D.jobs).map(job); }
  function enemy(id){ if(!id || !D.enemies[id]) return null; let e=enCache.get(id); if(!e || e.d!==D.enemies[id]){ e=new EnemyDef(id, D.enemies[id]); enCache.set(id,e); } return e; }
  function enemies(){ return Object.keys(D.enemies).map(enemy); }
  const smCache=new Map();
  function summon(id){ if(!id || !D.summons || !D.summons[id]) return null; let e=smCache.get(id); if(!e || e.d!==D.summons[id]){ e=new EnemyDef(id, D.summons[id]); smCache.set(id,e); } return e; }
  const summons=()=>Object.keys(D.summons||{}).map(summon);
  // 유닛에 어빌리티 부여 / 회수 (아이템·유물 등) — 다음 전투부터 반영
  function grant(u, id, source){ if(!u || !(App.abilities && App.abilities.get(id))) return false; u.granted=u.granted||[]; u.granted.push({id, source:source||'item'}); App.emit('unit:abilities', {u}); return true; }
  function revoke(u, id){ if(!u || !u.granted) return false; const i=u.granted.findIndex(g=>g.id===id); if(i<0) return false; u.granted.splice(i,1); App.emit('unit:abilities', {u}); return true; }
  // 승급 갈래: 직업 없음(기본 직군) → 2차 직업들, 직업 있음 → 그 직업의 3차 직업들
  const children=(type, jobId)=>jobs().filter(j=>j.type===type && j.parent===(jobId||type)).map(j=>j.id);
  const make=o=>o instanceof Unit ? o : new Unit(o);

  // ---- 경로로 읽고 쓰기 ('jobs.war.stats.hp') ----
  function walk(root, path, create){ const ks=path.split('.'); let o=root; for(let i=0;i<ks.length-1;i++){ if(o[ks[i]]==null){ if(!create) return [null]; o[ks[i]]={}; } o=o[ks[i]]; } return [o, ks[ks.length-1]]; }
  function get(path, root=D){ const [o,k]=walk(root, path, false); return o ? o[k] : undefined; }
  function set(path, value){ const [o,k]=walk(D, path, true); o[k]=clone(value); save(); App.emit('units:changed', {path}); }
  function reset(path){ const v=get(path, DEF); if(v===undefined){ const [o,k]=walk(D, path, false); if(o) delete o[k]; } else { const [o,k]=walk(D, path, true); o[k]=clone(v); } save(); App.emit('units:changed', {path}); }

  // ---- 변경분 (원본과 다른 값만) ----
  const isObj=v=>v && typeof v==='object' && !Array.isArray(v);
  function diff(a, b){ // a 원본, b 지금 → 다른 부분만 (배열은 통째로 비교)
    if(isObj(a) && isObj(b)){ const out={}; let any=false;
      for(const k of new Set([...Object.keys(a), ...Object.keys(b)])){ if(!(k in b)) continue; const d=diff(a[k], b[k]); if(d!==undefined){ out[k]=d; any=true; } }
      return any ? out : undefined; }
    return JSON.stringify(a)===JSON.stringify(b) ? undefined : clone(b);
  }
  function merge(dst, p){ for(const k in p){ if(isObj(p[k]) && isObj(dst[k])) merge(dst[k], p[k]); else dst[k]=clone(p[k]); } }
  const patch=()=>diff(DEF, D) || {};
  function save(){ try{ const p=patch(); if(Object.keys(p).length) localStorage.setItem(KEY, JSON.stringify(p)); else localStorage.removeItem(KEY); }catch(e){} }
  function applyPatch(p){ if(!isObj(p)) throw new Error('JSON 객체가 아니에요'); for(const k of Object.keys(p)) if(!['rules','tiers','classes','jobs','enemies','summons','abilities'].includes(k)) throw new Error(`모르는 항목: ${k} (rules · tiers · classes · jobs · enemies · summons · abilities만)`);
    merge(D, p); save(); App.emit('units:changed', {path:'*'}); }
  function resetAll(){ for(const k of Object.keys(D)) delete D[k]; Object.assign(D, clone(DEF)); save(); App.emit('units:changed', {path:'*'}); }

  // 저장해 둔 변경분 적용 (부팅 전에 — 첫 계산부터 반영)
  try{ const s=localStorage.getItem(KEY); if(s) merge(D, JSON.parse(s)); }catch(e){ console.warn('밸런스 변경분을 읽지 못했어요', e); }

  App.units={ Job, EnemyDef, Unit, make, job, jobs, enemy, enemies, summon, summons, grant, revoke, rules:()=>D.rules, children,
    get, set, reset, patch, defaults:()=>DEF, applyPatch, resetAll, data:()=>D, attributes:()=>attr,
    tags:()=>D.tags||{}, tagNames:def=>((def && def.tags)||[]).map(t=>((D.tags||{})[t]||{}).name||t) };
})();
