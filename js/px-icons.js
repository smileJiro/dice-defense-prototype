'use strict';
/* px-icons.js — 픽셀 아이콘 (이모지·기호 글자 대신)
 *  그림: art/px/icons/<이름>.png (16×16, 팔레트 램프만) — pixel-art/pipeline/ui_icons.py가 만듦 (목록·설명: art/px/icons/icons.json)
 *  크기: 아트 1px = 기기 픽셀 k개 (정수 — 흐려지지 않게). k는 화면 배율(--uiz)에 맞춰 정함 → CSS 변수 --pxi (아트 1px의 CSS 길이)
 *        App.icon(name, s)의 s = 배수 (1 = 16기기px 정도 · 2 · 3 · 4)
 *  제공: App.icon(name, s=1, cls='') → '<img class="pxi" …>' HTML (모르는 이름이면 '')
 *        App.iconFor(glyph) → 아이콘 이름 | null   (예: '⚔' → 'swords', '♞' → 'knight')
 *        App.glyph(glyph, s) → 아이콘이 있으면 <img>, 없으면 글자 그대로 (HTML 이스케이프)
 *        App.pxIcons(html, s) → HTML 문자열 속 아는 기호를 아이콘으로 바꿈 (태그 안 속성 글자는 그대로)
 *        App.ICON_GLYPHS = { glyph: name } 표
 *  App.say · App.sayMore 문구도 pxIcons를 거침 (결과 문구의 이모지가 픽셀 아이콘으로)
 *  ※ core.js·uiscale.js 바로 다음에 불러옴. 이 파일을 빼면 App.icon이 빈 글자 → 각 모듈은 원래 글자를 씀 */
(()=>{
  const DIR='art/px/icons/';
  // 기호 → 아이콘 이름 (︎·️ 변형 선택자는 무시)
  const MAP={
    // 직군 · 직업 (data/units.js ico)
    '♟':'war', '✶':'mage', '➳':'arch', '☥':'cler',
    '♞':'knight', '☠':'berserker', '⚜':'paladin', '♖':'guardian', '✢':'swordsaint', '♚':'warlord',
    '☼':'pyro', '❆':'frost', '✹':'archmage', '♨':'inferno', '✻':'frostlord', '⧗':'chrono',
    '⌖':'sniper', '⇉':'ranger', '◉':'hawkeye', '☽':'shadow', '⋙':'storm', '⇥':'arbalest',
    '✙':'healer', '⚖':'scales', '✟':'archbishop', '✿':'lifebinder', '⛨':'crusader', '❂':'exorcist',
    '😈':'demon', '👹':'enemy',
    // 게임 정보 · 화면
    '💰':'gold', '🏰':'castle', '❤':'heart', '♥':'heart', '⚙':'gear', '🎲':'dice', '🧩':'board', '🎮':'play',
    '🔊':'sound_on', '🔇':'sound_off', '✨':'fx', '🛠':'tools', '❓':'help', '🔀':'shuffle', '📋':'clipboard', '✕':'close',
    '🔗':'chain', '📍':'pin', '◆':'diamond', '⧉':'twin', '⚡':'bolt', '🔥':'fire', '⚔':'swords', '🛒':'shop',
    '👑':'crown', '🏆':'trophy', '💀':'skull', '🛡':'def', '📊':'chart', '🔄':'reroll', '⏳':'time', '🎯':'target',
    '🌱':'seed', '🔔':'bell', '💎':'gem', '🃏':'card', '✦':'sparkle', '◐':'mimic', '✣':'spread', '🦎':'mimic',
    '♻':'recycle', '⬆':'arrow_up', '⚪':'die_white', '⚫':'die_black', '↺':'reset', '✏':'pencil', '✔':'check',
    '⚠':'warning', '▶':'next', '↔':'swap',
    // 속성 · 어빌리티에 쓰이는 기호 (data/abilities.js — 비슷한 그림)
    '🏹':'arch', '➶':'arch', '💧':'drop', '🌊':'drop', '💨':'wind', '🌪':'wind', '🩸':'blood', '❄':'ice', '🧊':'ice',
    '🌿':'life', '☄':'fire', '👁':'eye', '⛓':'chain', '✚':'healer', '🌑':'dark', '🦇':'dark', '💫':'fx', '📯':'bell',
    '⛪':'cler', '🙏':'holy', '🔩':'gear', '✝':'crusader',
  };
  const NAMES=new Set(Object.values(MAP).concat(['atk','def','armor','mana','spd','range','hp','base','phys','fire','ice','holy','dark','time','life',
    'star','coins','bag','die_gold','relic','eye','flower','arrow_r','shield','battle','boss','win','lose','awaken','wild','joker','anchor','regen',
    'guard','armed','promote','clone','balance','cheat','settings','bow','sound','mute','logo','link','cycle','heal','judge']));
  const VS=/[︎️]/g;
  const strip=g=>String(g||'').replace(VS,'');
  const esc=s=>String(s).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

  // 아트 1px = 기기 픽셀 k개 (정수). 1080p(배율 약 0.74~0.84)에서 k=1 → 아이콘 1배 = 16기기px
  function scale(){
    const z=App.uiZ ? App.uiZ() : 1, k=Math.max(1, Math.round(z*1.3));
    document.documentElement.style.setProperty('--pxi', (k/z)+'px');
  }
  App.injectCSS(`
.pxi{display:inline-block;width:calc(var(--pxi,1px) * 16 * var(--pxs,1));height:calc(var(--pxi,1px) * 16 * var(--pxs,1));image-rendering:pixelated;vertical-align:middle;flex-shrink:0;-webkit-user-drag:none;user-select:none;pointer-events:none}
.pxi.inl{vertical-align:-.28em}`);

  function icon(name, s, cls){
    if(!name || !NAMES.has(name)) return '';
    const sz=+s>0 ? +s : 1;
    return `<img class="pxi${cls?' '+cls:''}" src="${DIR}${name}.png" alt="" draggable="false"${sz!==1?` style="--pxs:${sz}"`:''}>`;
  }
  const iconFor=g=>MAP[strip(g).trim()] || null;
  function glyph(g, s, cls){ const n=iconFor(g); return n ? icon(n, s, cls) : esc(strip(g)); }
  // 문자열 속 기호 → 아이콘 (태그 밖 글자만)
  const keys=Object.keys(MAP).sort((a,b)=>b.length-a.length).map(k=>k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
  const RE=new RegExp(`(${keys.join('|')})[\\uFE0E\\uFE0F]?`, 'gu');
  function pxIcons(html, s){
    if(html==null) return html;
    return String(html).split(/(<[^>]*>)/).map(part=> part.startsWith('<') ? part : part.replace(RE, (m, g)=>icon(MAP[g], s, 'inl'))).join('');
  }

  App.icon=icon; App.iconFor=iconFor; App.glyph=glyph; App.pxIcons=pxIcons; App.ICON_GLYPHS=MAP;
  // 결과 문구(#res)도 픽셀 아이콘으로
  const say=App.say, sayMore=App.sayMore;
  if(say) App.say=(html, ...a)=>say(pxIcons(html), ...a);
  if(sayMore) App.sayMore=(html, ...a)=>sayMore(pxIcons(html), ...a);
  scale();
  App.on('ui:scale', scale);
})();
