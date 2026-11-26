'use strict';
/* bgm.js — 배경음 (WebAudio 합성, 외부 파일 없음). 'bgm' 레이어 → 설정의 '볼륨: 배경음'으로 조절
 *  분위기: 다크 판타지의 잔잔한 하프·패드 위에 쓸쓸하지만 따뜻한 플루트 선율 (A단조, 68 BPM, 16마디 반복)
 *  악기: 패드(부드러운 화음) · 베이스 · 하프(8분음 아르페지오) · 선율(비브라토 플루트) + 잔향(긴 홀 리버브)
 *  반복할 때마다 조금씩 달라짐: 하프 패턴 · 선율 꾸밈음 · 두 번째 바퀴부터 종소리 겹침
 *  전투 중에는 낮은 북과 하프가 조금 더 또렷해지고, 끝나면 다시 잔잔하게 돌아옴
 *  곡을 바꾸려면 아래 SONG 표(화음·선율)만 고치면 됨
 *  받음: audio:ready(연주 시작) · combat:start / combat:end(긴장감)
 *  필요: App.audio (audio.js) */
(()=>{
  const AU=App.audio; if(!AU) return;
  const BPM=68, BEAT=60/BPM, BAR=4*BEAT, LOOKAHEAD=0.6;
  const A3=57; // MIDI 기준
  const hz=m=>440*Math.pow(2,(m-69)/12);

  // ---- 곡: 마디마다 화음(패드·하프 음) · 베이스 · 선율 [MIDI, 박자] (0 = 쉼) ----
  const CH={
    Am:{pad:[57,60,64], bass:45}, F:{pad:[57,60,65], bass:41}, C:{pad:[55,60,64], bass:48}, G:{pad:[55,59,62], bass:43},
    Dm:{pad:[57,62,65], bass:38}, E:{pad:[56,59,64], bass:40}, Em:{pad:[55,59,64], bass:40},
  };
  const SONG=[
    // A 부분 — 질문하듯 올라갔다 내려옴
    ['Am', [[69,1.5],[71,.5],[72,1],[76,1]]],
    ['F',  [[77,2],[76,1],[72,1]]],
    ['C',  [[76,1.5],[74,.5],[72,1],[67,1]]],
    ['G',  [[74,3],[0,1]]],
    ['Am', [[69,1.5],[71,.5],[72,1],[76,1]]],
    ['F',  [[81,2],[79,1],[77,1]]],
    ['Dm', [[77,1.5],[76,.5],[74,1],[69,1]]],
    ['E',  [[68,1],[71,1],[76,2]]],
    // B 부분 — 높이 펼쳤다가 처음으로 돌아갈 준비
    ['F',  [[72,1],[77,1],[81,2]]],
    ['G',  [[79,1.5],[77,.5],[76,1],[74,1]]],
    ['Em', [[76,2],[71,1],[67,1]]],
    ['Am', [[69,3],[0,1]]],
    ['Dm', [[74,1],[77,1],[81,1.5],[79,.5]]],
    ['Am', [[76,2],[72,1],[69,1]]],
    ['F',  [[77,1.5],[76,.5],[74,1],[72,1]]],
    ['E',  [[71,2],[68,1],[0,1]]],
  ];
  const ARP=[[0,1,2,1,0,1,2,3],[0,2,1,2,3,2,1,2],[0,1,2,3,2,1,2,1]]; // 하프 8분음 패턴 (3 = 첫 음 한 옥타브 위)

  let ctx=null, out=null, wet=null, dry=null, timer=0, nextBar=0, barIdx=0, loop=0, tension=0, tensionTarget=0;

  // ---- 잔향: 긴 홀 (잡음을 지수로 줄인 임펄스) ----
  function reverb(c, sec){
    const n=Math.floor(c.sampleRate*sec), b=c.createBuffer(2,n,c.sampleRate);
    for(let ch=0;ch<2;ch++){ const d=b.getChannelData(ch); for(let i=0;i<n;i++) d[i]=(Math.random()*2-1)*Math.pow(1-i/n, 3.2); }
    const cv=c.createConvolver(); cv.buffer=b; return cv;
  }
  function setup(){
    ctx=AU.ctx(); const bus=AU.bus('bgm'); if(!ctx || !bus) return false;
    out=ctx.createGain(); out.gain.value=0; out.connect(bus);
    out.gain.setTargetAtTime(1.8, ctx.currentTime, 2.5); // 처음엔 천천히 커짐 (1.8 = 효과음과 맞춘 기본 크기)
    const rv=reverb(ctx, 4.2); wet=ctx.createGain(); wet.gain.value=0.55; rv.connect(wet); wet.connect(out);
    dry=ctx.createGain(); dry.gain.value=0.75; dry.connect(out);
    dry._send=ctx.createGain(); dry._send.gain.value=1; dry._send.connect(rv);
    return true;
  }
  // 소리 하나를 건조음 + 잔향으로 보냄
  function route(node, send){ node.connect(dry); const s=ctx.createGain(); s.gain.value=send; node.connect(s); s.connect(dry._send); }

  // ---- 악기 ----
  function pad(m, t, dur, v){
    const g=ctx.createGain(), lp=ctx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=700+tension*500; lp.Q.value=0.4;
    g.gain.setValueAtTime(0.0001,t); g.gain.linearRampToValueAtTime(v,t+1.6); g.gain.setValueAtTime(v,t+dur-0.2); g.gain.linearRampToValueAtTime(0.0001,t+dur+1.8);
    [-7,7].forEach(cents=>{ const o=ctx.createOscillator(); o.type='sawtooth'; o.frequency.value=hz(m); o.detune.value=cents; o.connect(lp); o.start(t); o.stop(t+dur+2); });
    lp.connect(g); route(g, 0.8);
  }
  function bass(m, t, dur, v){
    const o=ctx.createOscillator(), g=ctx.createGain(); o.type='sine'; o.frequency.value=hz(m);
    g.gain.setValueAtTime(0.0001,t); g.gain.linearRampToValueAtTime(v,t+0.3); g.gain.exponentialRampToValueAtTime(v*0.4,t+dur); g.gain.exponentialRampToValueAtTime(0.0001,t+dur+0.8);
    o.connect(g); route(g, 0.3); o.start(t); o.stop(t+dur+0.9);
  }
  function harp(m, t, v){
    const g=ctx.createGain(), lp=ctx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=2600+tension*1200;
    g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(v,t+0.006); g.gain.exponentialRampToValueAtTime(0.0001,t+1.6);
    [['triangle',1,1],['sine',2,0.35]].forEach(([type,mul,amp])=>{ const o=ctx.createOscillator(), a=ctx.createGain(); o.type=type; o.frequency.value=hz(m)*mul; a.gain.value=amp; o.connect(a); a.connect(lp); o.start(t); o.stop(t+1.7); });
    lp.connect(g); route(g, 0.7);
  }
  function flute(m, t, dur, v){
    const o=ctx.createOscillator(), o2=ctx.createOscillator(), g=ctx.createGain(), lfo=ctx.createOscillator(), lg=ctx.createGain();
    o.type='sine'; o2.type='triangle'; o.frequency.value=hz(m); o2.frequency.value=hz(m);
    lfo.frequency.value=4.8; lg.gain.value=hz(m)*0.006; lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency); // 비브라토
    const a2=ctx.createGain(); a2.gain.value=0.25; o2.connect(a2);
    const end=t+dur*0.95;
    g.gain.setValueAtTime(0.0001,t); g.gain.linearRampToValueAtTime(v,t+0.09); g.gain.setValueAtTime(v*0.85,Math.max(t+0.1,end-0.12)); g.gain.linearRampToValueAtTime(0.0001,end+0.35);
    o.connect(g); a2.connect(g); route(g, 0.9);
    [o,o2,lfo].forEach(x=>{ x.start(t); x.stop(end+0.4); });
  }
  function bell(m, t, v){
    [[1,1],[2.76,0.3],[5.4,0.12]].forEach(([mul,amp])=>{ const o=ctx.createOscillator(), g=ctx.createGain(); o.type='sine'; o.frequency.value=hz(m)*mul;
      g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(v*amp,t+0.004); g.gain.exponentialRampToValueAtTime(0.0001,t+2.4/mul+0.4); o.connect(g); route(g,1); o.start(t); o.stop(t+3); });
  }
  function drum(t, v){
    const o=ctx.createOscillator(), g=ctx.createGain(); o.type='sine'; o.frequency.setValueAtTime(90,t); o.frequency.exponentialRampToValueAtTime(38,t+0.4);
    g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(v,t+0.01); g.gain.exponentialRampToValueAtTime(0.0001,t+0.7);
    o.connect(g); route(g, 0.4); o.start(t); o.stop(t+0.75);
  }

  // ---- 한 마디 예약 ----
  const human=()=>(Math.random()-.5)*0.018; // 사람이 친 듯 살짝 어긋남
  function scheduleBar(t){
    const [name, mel]=SONG[barIdx], ch=CH[name];
    ch.pad.forEach(m=>pad(m, t, BAR, 0.022));
    bass(ch.bass, t, BAR, 0.12);
    // 하프: 패턴은 바퀴마다 바뀜, 전투 중엔 조금 크게
    const pat=ARP[(loop+Math.floor(barIdx/4))%ARP.length], notes=[...ch.pad, ch.pad[0]+12].map(m=>m+12);
    pat.forEach((k,i)=>harp(notes[k], t+i*BEAT/2+human(), (i%2?0.045:0.06)*(1+tension*0.5)));
    // 선율: 첫 바퀴의 처음 두 마디는 쉬고 반주만 (도입)
    if(!(loop===0 && barIdx<2)){
      let bt=0;
      mel.forEach(([m,b],i)=>{
        if(m){
          const s=t+bt*BEAT+human();
          flute(m, s, b*BEAT, 0.075);
          if(loop>0 && b>=1.5 && Math.random()<0.6) bell(m+12, s, 0.035); // 두 번째 바퀴부터 긴 음에 종소리
          if(loop>0 && b>=2 && Math.random()<0.25) flute(m+(Math.random()<.5?2:-1), s+b*BEAT*0.5, b*BEAT*0.18, 0.04); // 가끔 꾸밈음
        }
        bt+=b;
      });
    }
    if(tension>0.05){ drum(t, 0.35*tension); drum(t+2*BEAT, 0.25*tension); if(barIdx%2) drum(t+3.5*BEAT, 0.15*tension); }
    barIdx=(barIdx+1)%SONG.length; if(barIdx===0) loop++;
  }
  function tick(){
    if(!ctx) return;
    tension+=(tensionTarget-tension)*0.25;
    if(AU.getVolume('bgm')===0 || AU.getVolume('master')===0){ nextBar=Math.max(nextBar, ctx.currentTime+0.1); return; } // 꺼져 있으면 연주 안 함
    if(nextBar<ctx.currentTime) nextBar=ctx.currentTime+0.1; // 탭이 멈췄다 돌아오면 박자 다시 맞춤
    while(nextBar < ctx.currentTime+LOOKAHEAD){ scheduleBar(nextBar); nextBar+=BAR; }
  }
  function start(){
    if(timer || !setup()) return;
    nextBar=ctx.currentTime+0.3; barIdx=0; loop=0;
    timer=setInterval(tick, 150); tick();
  }
  App.on('audio:ready', start);
  if(AU.ctx() && AU.ctx().state==='running') start();
  App.on('combat:start', ()=>{ tensionTarget=1; });
  App.on('combat:end', ()=>{ tensionTarget=0; });
  App.bgm={ start, SONG, CH };
})();
