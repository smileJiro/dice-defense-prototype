'use strict';
/* combat-sfx.js — 전투 효과음 (소리 정의 + 전투 이벤트 연결). 재생·겹침 처리는 audio.js(사운드 매니저)가 맡음
 *  모든 소리는 'combat' 레이어 → 설정의 '볼륨: 전투'로 따로 조절
 *  소리 이름은 attacks.js의 fx / proj / impact 값을 따름 → 나중에 실제 파일로 바꿀 때는 define에 src만 넣으면 됨
 *  좌우 위치(pan): 전투 그리드에서 소리 난 칸의 가로 위치
 *  받음: combat:start · combat:attack · combat:hit · combat:heal · combat:death · combat:end
 *  필요: App.audio (없으면 아무것도 안 함) */
(()=>{
  const AU=App.audio; if(!AU) return;
  const {tone, noise}=AU.synth, L='combat';
  const def=(name, o, build)=>AU.define(name, {layer:L, ...o, build});

  // ---- 휘두르기 ----
  def('c.slash', {maxVoices:4, minGap:0.045, vary:.08}, (c,out,t,o)=>{
    noise(c,out,t,0.13,2400*o.pitch,0.5,'bandpass',6000*o.pitch,1.4,0.02);   // 휙
    tone(c,out,t+0.03,1400*o.pitch,0.06,0.06,'triangle',900); return 0.15; });
  def('c.slash_heavy', {maxVoices:3, minGap:0.08, priority:2}, (c,out,t,o)=>{
    noise(c,out,t,0.2,900*o.pitch,0.5,'bandpass',300,1,0.04);                // 무거운 휙
    tone(c,out,t+0.1,120*o.pitch,0.28,0.55,'sine',45);                         // 쿵
    noise(c,out,t+0.1,0.16,500,0.35,'lowpass',150); return 0.4; });
  def('c.smite', {maxVoices:3, minGap:0.06}, (c,out,t,o)=>{
    noise(c,out,t,0.12,2600*o.pitch,0.35,'bandpass',5000,1.2,0.02);
    [1,2.01,3.02].forEach((m,i)=>tone(c,out,t+0.05,880*o.pitch*m,0.45,0.12/(i+1),'sine')); return 0.5; });
  // ---- 쏘기 ----
  def('c.bow', {maxVoices:4, minGap:0.04, vary:.06}, (c,out,t,o)=>{
    tone(c,out,t,330*o.pitch,0.09,0.22,'triangle',220);                        // 시위 튕김
    noise(c,out,t+0.01,0.1,3500,0.18,'highpass',6000,0.7); return 0.12; });
  def('c.bolt', {maxVoices:3, minGap:0.06}, (c,out,t,o)=>{
    tone(c,out,t,180*o.pitch,0.08,0.35,'square',90);                           // 철컥
    noise(c,out,t,0.06,1500,0.3,'bandpass',800,3); noise(c,out,t+0.03,0.16,4000,0.18,'highpass',7000); return 0.2; });
  def('c.cast_fire', {maxVoices:3, minGap:0.07}, (c,out,t,o)=>{
    noise(c,out,t,0.3,400*o.pitch,0.45,'lowpass',2200,0.8,0.06);               // 화르륵
    tone(c,out,t,160*o.pitch,0.25,0.12,'sawtooth',90,0.03); return 0.32; });
  def('c.cast_frost', {maxVoices:3, minGap:0.07}, (c,out,t,o)=>{
    tone(c,out,t,1800*o.pitch,0.18,0.1,'sine',2600); tone(c,out,t+0.04,2400*o.pitch,0.16,0.07,'triangle',3200);
    noise(c,out,t,0.18,7000,0.12,'highpass',9000); return 0.22; });
  def('c.cast_holy', {maxVoices:3, minGap:0.08}, (c,out,t,o)=>{
    [1,1.25,1.5].forEach((m,i)=>tone(c,out,t+i*0.03,660*o.pitch*m,0.3,0.08,'sine',null,0.03)); return 0.38; });
  def('c.cast_dark', {maxVoices:3, minGap:0.07}, (c,out,t,o)=>{
    tone(c,out,t,240*o.pitch,0.28,0.14,'sawtooth',110,0.03); tone(c,out,t,247*o.pitch,0.28,0.12,'sawtooth',113,0.03);
    noise(c,out,t,0.25,600,0.15,'bandpass',300,2); return 0.3; });
  // ---- 명중 ----
  def('c.hit', {maxVoices:5, minGap:0.03, vary:.1}, (c,out,t,o)=>{
    noise(c,out,t,0.07,1400*o.pitch,0.55,'bandpass',600,1.2);                  // 퍽
    tone(c,out,t,170*o.pitch,0.08,0.3,'sine',80); return 0.1; });
  def('c.hit_fire', {maxVoices:4, minGap:0.05, vary:.08}, (c,out,t,o)=>{
    noise(c,out,t,0.32,1800*o.pitch,0.5,'lowpass',250,0.7);                    // 펑
    tone(c,out,t,90*o.pitch,0.3,0.45,'sine',40); return 0.34; });
  def('c.hit_frost', {maxVoices:4, minGap:0.05, vary:.08}, (c,out,t,o)=>{
    noise(c,out,t,0.12,5000*o.pitch,0.35,'highpass',8000,1);                   // 쨍그랑
    [1,1.5,2.2].forEach((m,i)=>tone(c,out,t+i*0.015,2100*o.pitch*m,0.22,0.07,'triangle')); return 0.25; });
  def('c.hit_holy', {maxVoices:4, minGap:0.05}, (c,out,t,o)=>{
    tone(c,out,t,1320*o.pitch,0.4,0.12,'sine'); tone(c,out,t,1980*o.pitch,0.3,0.06,'sine'); noise(c,out,t,0.08,3000,0.25,'bandpass',1500); return 0.42; });
  def('c.hit_dark', {maxVoices:4, minGap:0.05}, (c,out,t,o)=>{
    tone(c,out,t,140*o.pitch,0.25,0.35,'triangle',60); noise(c,out,t,0.14,700,0.3,'bandpass',300,3); return 0.28; });
  def('c.hit_time', {maxVoices:3, minGap:0.06}, (c,out,t,o)=>{
    tone(c,out,t,900*o.pitch,0.35,0.12,'sine',300); tone(c,out,t+0.05,1350*o.pitch,0.3,0.06,'sine',450); return 0.38; });
  def('c.crit', {maxVoices:2, minGap:0.08, priority:2}, (c,out,t,o)=>{
    tone(c,out,t,1250*o.pitch,0.16,0.18,'square',1600); noise(c,out,t,0.1,4000,0.4,'bandpass',2500,2);
    tone(c,out,t,95,0.22,0.4,'sine',45); return 0.24; });
  def('c.boss', {maxVoices:2, minGap:0.15, priority:3}, (c,out,t,o)=>{
    tone(c,out,t,70*o.pitch,0.6,0.8,'sine',30); noise(c,out,t,0.45,900,0.6,'lowpass',80,0.6);
    noise(c,out,t+0.02,0.2,2500,0.25,'bandpass',800,1); return 0.65; });
  // ---- 회복 · 쓰러짐 ----
  def('c.heal', {maxVoices:2, minGap:0.15, vary:.03}, (c,out,t,o)=>{
    [0,4,7,12].forEach((s,i)=>tone(c,out,t+i*0.05,784*o.pitch*Math.pow(2,s/12),0.3,0.07,'sine',null,0.02)); return 0.5; });
  def('c.death', {maxVoices:3, minGap:0.1, priority:2}, (c,out,t,o)=>{
    tone(c,out,t,420*o.pitch,0.4,0.22,'triangle',90); noise(c,out,t+0.05,0.4,1200,0.3,'lowpass',200,0.7,0.05); return 0.48; });
  def('c.death_epic', {maxVoices:1, minGap:0.5, priority:3}, (c,out,t,o)=>{
    tone(c,out,t,200,1.2,0.5,'sawtooth',40,0.02); tone(c,out,t,60,1.2,0.7,'sine',25); noise(c,out,t,1,600,0.5,'lowpass',60,0.5,0.05); return 1.25; });
  // ---- 시작 · 결과 ----
  def('c.start', {maxVoices:1, minGap:0.5, priority:3}, (c,out,t)=>{
    [0,0.18].forEach((d,i)=>{ tone(c,out,t+d,196,0.35,0.22,'sawtooth',null,0.04); tone(c,out,t+d,294,0.35,0.14,'sawtooth',null,0.04); });
    tone(c,out,t+0.36,392,0.6,0.25,'sawtooth',null,0.05); tone(c,out,t+0.36,587,0.6,0.15,'sawtooth',null,0.05);
    noise(c,out,t+0.36,0.4,300,0.3,'lowpass',90); return 1; });
  def('c.win', {maxVoices:1, minGap:1, priority:4}, (c,out,t)=>{
    [523,659,784,1047].forEach((f,i)=>{ tone(c,out,t+i*0.11,f,0.5,0.16,'square'); tone(c,out,t+i*0.11,f*2,0.3,0.05,'sine'); });
    [1047,1319,1568].forEach(f=>tone(c,out,t+0.5,f,0.9,0.1,'triangle',null,0.03)); return 1.4; });
  def('c.lose', {maxVoices:1, minGap:1, priority:4}, (c,out,t)=>{
    [440,392,349,262].forEach((f,i)=>tone(c,out,t+i*0.18,f,0.5,0.15,'triangle',f*0.97)); tone(c,out,t+0.72,131,1,0.3,'sine',100); return 1.7; });

  // ---- 이벤트 연결 ----
  const pan=f=>{ const d=App.battle && App.battle.dims(); return d && f ? (f.x/d.cols*2-1)*0.7 : 0; };
  const SWING={slash:'c.slash', slash_heavy:'c.slash_heavy', smite:'c.smite'};
  const SHOOT={arrow:'c.bow', bolt:'c.bolt', fire:'c.cast_fire', frost:'c.cast_frost', holy:'c.cast_holy', time:'c.cast_frost', dark:'c.cast_dark'};
  const HIT={hit:'c.hit', fire:'c.hit_fire', frost:'c.hit_frost', holy:'c.hit_holy', dark:'c.hit_dark', time:'c.hit_time'};

  App.on('combat:start', ()=>AU.play('c.start'));
  App.on('combat:attack', ({src, atk})=>{
    if(atk.kind==='heal') return; // 회복은 combat:heal에서
    if(src.ref && src.ref.epic && atk.kind==='melee'){ AU.play('c.slash_heavy', {pan:pan(src), pitch:.8}); return; }
    const name=atk.kind==='melee' ? (SWING[atk.fx]||'c.slash') : (SHOOT[atk.proj]||'c.bow');
    AU.play(name, {pan:pan(src), vol:.75, pitch:atk.proj==='time'?0.6:1});
  });
  App.on('combat:hit', ({src, dst, crit, atk, splash, dot})=>{
    if(dot) return; // 화상 틱은 소리 없음 (너무 잦음)
    const p=pan(dst);
    if(src && src.ref && src.ref.epic && !splash){ AU.play('c.boss', {pan:p}); AU.duck('board', .4, .5); return; }
    AU.play(HIT[atk.impact]||'c.hit', {pan:p, vol:splash?0.45:1});
    if(crit) AU.play('c.crit', {pan:p});
  });
  App.on('combat:heal', ({dst})=>AU.play('c.heal', {pan:pan(dst), vol:.8}));
  App.on('combat:death', ({f})=>AU.play(f.ref && f.ref.epic ? 'c.death_epic' : 'c.death', {pan:pan(f), pitch:f.side==='enemy'?0.85:1}));
  App.on('combat:end', ({win})=>AU.play(win?'c.win':'c.lose', {delay:0.25}));
})();
