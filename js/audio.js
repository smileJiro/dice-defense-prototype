'use strict';
/* audio.js — 사운드 매니저 (소리를 직접 정하지 않음: 레이어 · 보이스 관리 · 블렌딩만)
 *
 *  레이어(버스): master → bgm(배경음) / sfx(효과음) → board(주사위·보드) · combat(전투) / ui
 *    각 레이어 볼륨은 따로 조절 (설정 슬라이더 '볼륨: …', 나중에 옵션 화면은 App.audio.setVolume(layer, 0~1)만 부르면 됨)
 *    master 끝에 컴프레서(리미터)를 둬서 여러 소리가 한꺼번에 나도 갈라지지 않고 부드럽게 눌림
 *
 *  겹침 처리 (같은 소리가 몰릴 때 자연스럽게 섞이도록)
 *    minGap   같은 소리를 이 간격(초)보다 빨리 또 부르면 새로 내지 않고, 울리고 있는 소리를 살짝 키워 '합쳐진' 느낌으로
 *    maxVoices 같은 소리가 동시에 이 개수를 넘으면 가장 오래된 것을 짧게 페이드아웃하고 교체
 *    밀도 보정 같은 소리가 이미 n개 울리는 중이면 새 소리는 1/√(1+0.7n) 만큼 작게 → 합친 크기가 폭발하지 않음
 *    변주     매번 음높이·크기를 조금씩 흔들어 같은 소리 반복이 기계적으로 들리지 않게 (vary)
 *    전체 상한 MAX_VOICES를 넘으면 우선순위(priority)가 낮고 오래된 소리부터 교체
 *    duck     큰 소리(승리, 보스 강타 등) 때 다른 레이어를 잠깐 줄임
 *
 *  소리 정의: App.audio.define(name, {layer, build, src, maxVoices, minGap, priority, vol, vary})
 *    build(ctx, out, t, o) — out에 노드를 연결해 소리를 만들고 길이(초)를 돌려줌 (합성음). App.audio.synth의 tone·noise를 쓰면 편함
 *    src — 오디오 파일 경로 (나중에 실제 효과음 파일로 바꿀 때. 불러오기 전/실패 시 build로 대신)
 *  재생: App.audio.play(name, {vol, pitch, pan, delay})
 *  제공: App.audio = { define, play, setVolume, getVolume, setMuted(bool), isMuted(), duck, unlock, synth, LAYERS, ctx(), bus(layer), stats() }
 *  보냄: audio:mute {muted}
 *  보냄: audio:ready {ctx} — 소리가 처음 켜졌을 때 (배경음 모듈이 이때 연주 시작)
 *  ※ 브라우저 정책상 첫 클릭·키 입력 뒤에 소리가 켜짐 (자동으로 처리) */
(()=>{
  const MAX_VOICES=28;
  // 레이어 표: 부모 · 기본 볼륨(%) · 설정 이름
  const LAYERS={
    master:{parent:null,     def:80, label:'볼륨: 전체', hint:'모든 소리'},
    bgm:   {parent:'master', def:60, label:'볼륨: 배경음', hint:'잔잔한 배경 음악'},
    sfx:   {parent:'master', def:80, label:'볼륨: 효과음', hint:'주사위·보드 + 전투 효과음 전체'},
    board: {parent:'sfx',    def:90, label:'볼륨: 주사위·보드', hint:'굴림·커서·체인·강화 소리'},
    combat:{parent:'sfx',    def:80, label:'볼륨: 전투', hint:'공격·명중·회복·승패 소리'},
    ui:    {parent:'master', def:80, label:'볼륨: UI', hint:'버튼 등 (아직 소리 없음)'},
  };
  const vol={}; for(const k in LAYERS) vol[k]=App.setting({key:'vol_'+k, label:LAYERS[k].label.replace('볼륨: ',''), unit:'%', hint:LAYERS[k].hint, group:'소리', min:0, max:100, step:5, def:LAYERS[k].def, numMax:100});

  let ctx=null, buses={}, comp=null, noiseBuf=null;
  const defs={}, voices=[], last={};
  const now=()=>ctx ? ctx.currentTime : 0;

  function init(){
    if(ctx) return true;
    const C=window.AudioContext||window.webkitAudioContext; if(!C) return false;
    try{ ctx=new C(); }catch(e){ return false; }
    comp=ctx.createDynamicsCompressor();
    comp.threshold.value=-16; comp.knee.value=14; comp.ratio.value=5; comp.attack.value=0.004; comp.release.value=0.22;
    comp.connect(ctx.destination);
    for(const k in LAYERS){ buses[k]=ctx.createGain(); }
    for(const k in LAYERS){ const p=LAYERS[k].parent; buses[k].connect(p ? buses[p] : comp); }
    applyVolumes();
    // 1초 분량 흰 잡음 (매번 만들지 않고 재사용)
    noiseBuf=ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const ch=noiseBuf.getChannelData(0); for(let i=0;i<ch.length;i++) ch[i]=Math.random()*2-1;
    for(const n in defs) if(defs[n].src) load(defs[n]);
    return true;
  }
  let readySent=false;
  function ready(){ if(!readySent && ctx.state==='running'){ readySent=true; App.emit('audio:ready', {ctx}); } }
  function unlock(){ if(!init()) return; if(ctx.state==='suspended') ctx.resume().then(ready, ()=>{}); else ready(); }
  ['pointerdown','keydown'].forEach(ev=>addEventListener(ev, unlock, {capture:true}));

  // ---- 볼륨 ----
  const curve=p=>Math.pow(p/100, 1.6); // 슬라이더(%) → 들리는 크기에 가깝게
  // 음소거: 볼륨 값은 그대로 두고 전체 레이어만 끔 (브라우저에 기억)
  let muted=false; try{ muted=localStorage.getItem('coordDice.muted')==='1'; }catch(e){}
  const level=k=>(k==='master' && muted) ? 0 : curve(vol[k]());
  function applyVolumes(){ if(!ctx) return; for(const k in LAYERS) buses[k].gain.setTargetAtTime(level(k), now(), 0.03); }
  function setMuted(m){ muted=!!m; try{ localStorage.setItem('coordDice.muted', muted?'1':'0'); }catch(e){} applyVolumes(); App.emit('audio:mute', {muted}); }
  function setVolume(layer, v01){ if(LAYERS[layer]) App.setSetting('vol_'+layer, Math.round(App.clamp(v01,0,1)*100)); }
  function getVolume(layer){ return LAYERS[layer] ? vol[layer]()/100 : 0; }
  App.on('settings:changed', ({key})=>{ if(String(key).startsWith('vol_')) applyVolumes(); });
  // 덕킹: layer 볼륨을 amount배로 잠깐 낮췄다가 dur초에 걸쳐 되돌림
  function duck(layer, amount, dur){
    if(!ctx || !buses[layer]) return; const g=buses[layer].gain, t=now(), v=level(layer);
    g.cancelScheduledValues(t); g.setTargetAtTime(v*amount, t, 0.02); g.setTargetAtTime(v, t+0.08, (dur||0.4)/3);
  }

  // ---- 파일 소리 (선택) ----
  function load(d){
    if(d.buf || d.loading || !ctx) return; d.loading=true;
    fetch(d.src).then(r=>r.arrayBuffer()).then(b=>ctx.decodeAudioData(b)).then(buf=>{ d.buf=buf; }).catch(()=>{ d.failed=true; });
  }

  // ---- 보이스 관리 ----
  function release(v, fade){
    if(v.dead) return; v.dead=true; const t=now();
    try{ v.gain.gain.cancelScheduledValues(t); v.gain.gain.setTargetAtTime(0, t, (fade||0.03)/3); }catch(e){}
    setTimeout(()=>{ try{ v.gain.disconnect(); }catch(e){} }, ((fade||0.03)*1000)+60);
  }
  function prune(){ const t=now(); for(let i=voices.length-1;i>=0;i--){ const v=voices[i]; if(v.dead || v.end<t){ if(!v.dead){ v.dead=true; setTimeout(()=>{ try{ v.gain.disconnect(); }catch(e){} }, 50); } voices.splice(i,1); } } }

  function define(name, d){ defs[name]={layer:'sfx', maxVoices:4, minGap:0.03, priority:1, vol:1, vary:0.04, ...d, name}; if(ctx && d.src) load(defs[name]); }

  function play(name, o={}){
    const d=defs[name]; if(!d || !ctx || ctx.state!=='running') return null;
    if(o.delay){ setTimeout(()=>play(name, {...o, delay:0}), o.delay*1000); return null; }
    prune();
    const t=now(), same=voices.filter(v=>v.name===name);
    // 1) 너무 촘촘하면 새로 내지 않고 울리는 소리를 살짝 키움 (합쳐짐)
    if(last[name]!=null && t-last[name] < d.minGap){
      const v=same[same.length-1];
      if(v && !v.dead){ const g=v.gain.gain, cur=g.value; g.setTargetAtTime(Math.min(cur*1.15, v.peak*1.6), t, 0.01); }
      return null;
    }
    // 2) 같은 소리 동시 개수 제한 → 가장 오래된 것 교체
    while(same.length>=d.maxVoices){ release(same.shift(), 0.04); }
    // 3) 전체 상한 → 우선순위 낮고 오래된 것부터
    const alive=voices.filter(v=>!v.dead);
    if(alive.length>=MAX_VOICES){
      const victim=alive.filter(v=>v.prio<=d.priority).sort((a,b)=>a.prio-b.prio || a.t0-b.t0)[0];
      if(!victim) return null; release(victim, 0.04);
    }
    // 4) 밀도 보정 + 변주
    const n=same.filter(v=>!v.dead).length, vary=o.vary ?? d.vary;
    const peak=(o.vol ?? 1)*d.vol/Math.sqrt(1+0.7*n)*(1+(Math.random()*2-1)*vary*1.5);
    const pitch=(o.pitch ?? 1)*(1+(Math.random()*2-1)*vary);
    const g=ctx.createGain(); g.gain.value=peak;
    let out=g;
    if(o.pan && ctx.createStereoPanner){ const p=ctx.createStereoPanner(); p.pan.value=App.clamp(o.pan,-1,1); g.connect(p); p.connect(buses[d.layer]||buses.sfx); }
    else g.connect(buses[d.layer]||buses.sfx);
    let len=0.3;
    try{
      if(d.buf){ const s=ctx.createBufferSource(); s.buffer=d.buf; s.playbackRate.value=pitch; s.connect(out); s.start(t); len=d.buf.duration/pitch; }
      else if(d.build) len=d.build(ctx, out, t, {pitch, ...o}) || 0.3;
    }catch(e){ console.warn('[audio]', name, e); }
    const v={name, prio:d.priority, t0:t, end:t+len+0.05, gain:g, peak};
    voices.push(v); last[name]=t;
    return v;
  }

  // ---- 합성 도우미 (out에 연결) ----
  const synth={
    // 사인·사각 등 음: f→f1로 미끄러짐, 짧게 올라갔다(attack) 지수로 사라짐
    tone(c, out, t, f, dur, v, type, f1, attack){
      const o=c.createOscillator(), g=c.createGain(), a=attack||0.004;
      o.type=type||'sine'; o.frequency.setValueAtTime(f, t); if(f1) o.frequency.exponentialRampToValueAtTime(Math.max(20,f1), t+dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002,v), t+a); g.gain.exponentialRampToValueAtTime(0.0001, t+dur);
      o.connect(g); g.connect(out); o.start(t); o.stop(t+dur+0.03); return dur;
    },
    // 잡음: 필터(bandpass/lowpass/highpass) 주파수 f→f1로 훑음
    noise(c, out, t, dur, f, v, ftype, f1, q, attack){
      const s=c.createBufferSource(); s.buffer=noiseBuf; s.loop=true; s.loopStart=Math.random()*0.5;
      const fl=c.createBiquadFilter(); fl.type=ftype||'bandpass'; fl.frequency.setValueAtTime(f, t); if(f1) fl.frequency.exponentialRampToValueAtTime(Math.max(20,f1), t+dur); fl.Q.value=q||1;
      const g=c.createGain(), a=attack||0.003;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002,v), t+a); g.gain.exponentialRampToValueAtTime(0.0001, t+dur);
      s.connect(fl); fl.connect(g); g.connect(out); s.start(t, Math.random()*0.5); s.stop(t+dur+0.03); return dur;
    },
  };

  App.audio={ define, play, setVolume, getVolume, duck, unlock, synth, LAYERS, setMuted, isMuted:()=>muted,
    ctx:()=>ctx, bus:layer=>buses[layer]||null, // 음악처럼 보이스 관리 없이 직접 연주하는 모듈용 (audio:ready 뒤에 사용)
    stats:()=>{ prune(); return {state:ctx?ctx.state:'none', voices:voices.length, byName:voices.reduce((m,v)=>(m[v.name]=(m[v.name]||0)+1,m),{})}; } };
})();
