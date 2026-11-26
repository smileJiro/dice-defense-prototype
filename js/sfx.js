'use strict';
/* sfx.js — 주사위·보드 효과음 (소리 정의 + 이벤트 연결). 재생·겹침 처리는 audio.js(사운드 매니저)가 맡음
 *  모든 소리는 'board' 레이어 → 설정의 '볼륨: 주사위·보드'로 따로 조절. 이 파일을 빼면 이 소리들만 사라짐
 *  받음: roll:start(휙) · cursor:move(룰렛 틱, cursor.js가 없으면 die:live) · die:impact(부딪힘) · die:settled · result · chain:step · chain · enh:impact
 *  필요: App.audio (없으면 아무것도 안 함) */
(()=>{
  const AU=App.audio; if(!AU) return;
  const {tone, noise}=AU.synth;
  const def=(name, o, build)=>AU.define(name, {layer:'board', vary:0, ...o, build});
  const CHAIN_NOTES=[523,659,784,988,1175,1397,1568,1760];

  def('b.whoosh', {maxVoices:2, minGap:0.05}, (c,out,t)=>noise(c,out,t,0.22,1200,0.15));
  def('b.tick',   {maxVoices:2, minGap:0.02}, (c,out,t)=>tone(c,out,t,900,0.03,0.05,'square'));
  def('b.impact', {maxVoices:4, minGap:0.025, vary:.05}, (c,out,t,o)=>{ const v=o.strength; noise(c,out,t,0.06,1200,v); tone(c,out,t,170,0.07,v*0.6,'triangle',90); return 0.08; });
  def('b.result', {maxVoices:1, minGap:0.1}, (c,out,t)=>{ tone(c,out,t,880,0.12,0.12); tone(c,out,t+0.07,1320,0.18,0.12); return 0.26; });
  def('b.chainStart', {maxVoices:2}, (c,out,t)=>noise(c,out,t,0.05,1800,0.08));
  def('b.chainStep', {maxVoices:4, minGap:0.02}, (c,out,t,o)=>{ const f=CHAIN_NOTES[Math.min(o.d,7)]; tone(c,out,t,f,0.12,0.11,'triangle'); tone(c,out,t,f*2,0.05,0.05,'square'); noise(c,out,t,0.04,3200,0.08); return 0.13; });
  // 강화 적용 '팡!': 낮은 쿵 + 밝은 파열음 + 순서가 뒤일수록 높아지는 차임 (마지막은 화음)
  def('b.enh', {maxVoices:3, minGap:0.04, priority:2}, (c,out,t,o)=>{
    tone(c,out,t,110,0.35,0.22,'sine',38); noise(c,out,t,0.18,2600,0.22); noise(c,out,t,0.08,700,0.18);
    const base=660*Math.pow(2,(o.power-1)*4/12);
    tone(c,out,t,base,0.18,0.1,'square'); tone(c,out,t+0.045,base*1.5,0.22,0.09,'triangle');
    if(o.final) [1,1.26,1.5,2].forEach((m,k)=>tone(c,out,t+0.09+k*0.04,base*m,0.35,0.08,'sine'));
    return o.final?0.6:0.36; });
  // 연결 피니시: 쿵 + 파열음 + 상승 화음 (연결 수가 많을수록 크게)
  def('b.chain', {maxVoices:1, minGap:0.1, priority:2}, (c,out,t,o)=>{
    const n=o.n, p=Math.min(6,n), base=n>=6?660:n>=4?587:523;
    tone(c,out,t,100,0.3+p*0.03,0.16+p*0.02,'sine',36); noise(c,out,t,0.16,2400,0.14+p*0.02);
    [0,4,7,12].forEach((s,i)=>tone(c,out,t+0.04+i*0.055,base*Math.pow(2,s/12),0.22,0.11,'square'));
    if(n>=4) [1,1.5,2].forEach((m,k)=>tone(c,out,t+0.28+k*0.035,base*2*m,0.45,0.07,'sine'));
    return n>=4?0.8:0.5; });

  let started=false, cursorSeen=false;
  App.on('roll:start', ()=>{ AU.unlock(); AU.play('b.whoosh'); started=false; });
  // 룰렛 틱: 커서가 칸을 옮길 때 (cursor.js가 있으면 그 움직임을, 없으면 주사위 윗면 변화를 따라감)
  App.on('cursor:move', ()=>{ cursorSeen=true; AU.play('b.tick'); });
  App.on('die:live', ()=>{ if(!cursorSeen && started) AU.play('b.tick'); started=true; });
  App.on('die:impact', ({strength})=>AU.play('b.impact', {strength:App.clamp(strength/14,0.05,1)*0.35}));
  App.on('die:settled', ()=>AU.play('b.tick'));
  App.on('result', ()=>AU.play('b.result'));
  App.on('chain:step', ({d})=>AU.play(d===0?'b.chainStart':'b.chainStep', {d}));
  App.on('enh:impact', ({power, final})=>AU.play('b.enh', {power, final}));
  App.on('chain', ({n})=>AU.play('b.chain', {n}));
})();
