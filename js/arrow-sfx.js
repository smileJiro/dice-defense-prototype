'use strict';
/* arrow-sfx.js — 화살표 전투 효과음 (실험 exp/grid-arrow · combat-sfx.js 대신) — docs/design/11-arrow-fx.md
 *  화살표 규칙을 그대로 따름: 소리도 '속성'이 아니라 '행동 + 세기'로 나눔 → 눈(화살표)과 귀(소리)가 같은 말을 함
 *   쏘기      휙 (근접은 낮고 짧게 · 원거리는 높고 길게) — 아주 작게, 많이 나도 안 시끄럽게
 *   맞음      세기 1 = 퍽 · 세기 2(스킬 · 보스) = 쿵 · 세기 3(치명타) = 쾅 + 팅 (금속성 울림)
 *   처치      깨지며 터짐 (적을 쓰러뜨리면 더 크게, 보스는 아주 크게)
 *   회복 ●    맑은 3음 상승 · 강화 ◇ 반짝임 · 제어 ✕ 지직 · 광역 끝 원 = 둥 하고 퍼짐 · 돌진 = 날카로운 휙 · 메테오 = 떨어지기 전 예고음
 *  겹침: audio.js의 maxVoices · minGap · 밀도 보정 + 여기서 같은 순간(1프레임)의 맞음 소리는 가장 센 것 하나만
 *  레이어 'combat' (설정 '볼륨: 전투'). 좌우 위치 = 소리 난 칸의 가로 위치
 *  받음: combat:start · combat:attack · combat:shot · combat:hit · combat:heal · combat:buff · combat:status · combat:skillfx · combat:dash · combat:death · combat:end
 *  필요: App.audio (없으면 아무것도 안 함) */
(()=>{
  const AU=App.audio; if(!AU) return;
  const {tone, noise}=AU.synth, Lr='combat';
  const def=(name, o, build)=>AU.define(name, {layer:Lr, ...o, build});

  // ---- 쏘기 ----
  def('a.launch', {maxVoices:4, minGap:0.035, vary:.1}, (c,out,t,o)=>{
    noise(c,out,t,0.09*o.len,1600*o.pitch,0.16,'bandpass',5200*o.pitch,1.6,0.008);  // 휙 (위로 쓸어 올림)
    tone(c,out,t,700*o.pitch,0.05,0.025,'triangle',1100*o.pitch); return 0.1*o.len; });
  // ---- 맞음 (세기 3단계) ----
  def('a.hit1', {maxVoices:6, minGap:0.025, vary:.12}, (c,out,t,o)=>{
    tone(c,out,t,170*o.pitch,0.08,0.34,'sine',70);                                    // 퍽 (몸통)
    noise(c,out,t,0.03,4500,0.22,'highpass',3000,0.8,0.001);                          // 딱 (닿는 순간)
    noise(c,out,t,0.06,1200*o.pitch,0.2,'bandpass',500,1.4); return 0.1; });
  def('a.hit2', {maxVoices:4, minGap:0.05, vary:.08, priority:2}, (c,out,t,o)=>{
    tone(c,out,t,120*o.pitch,0.18,0.5,'sine',42);                                     // 쿵
    noise(c,out,t,0.08,2200*o.pitch,0.34,'bandpass',900,1.2,0.001);                   // 짝 (갈라짐)
    noise(c,out,t+0.02,0.2,700,0.22,'lowpass',120,0.7); return 0.24; });
  def('a.hit3', {maxVoices:2, minGap:0.07, priority:3}, (c,out,t,o)=>{
    tone(c,out,t,105*o.pitch,0.24,0.6,'sine',36);                                     // 쾅
    noise(c,out,t,0.1,3000,0.45,'bandpass',1200,1.1,0.001);
    tone(c,out,t+0.012,1650*o.pitch,0.22,0.09,'square',2150);                         // 팅 (금속성 울림)
    tone(c,out,t+0.012,2480*o.pitch,0.32,0.06,'sine',2480);
    noise(c,out,t+0.03,0.25,6000,0.12,'highpass',9000,0.7); return 0.36; });
  // ---- 처치 ----
  def('a.kill', {maxVoices:3, minGap:0.06, priority:3, vary:.06}, (c,out,t,o)=>{
    tone(c,out,t,90*o.pitch,0.32,0.5,'sine',32);                                      // 둥
    noise(c,out,t,0.35,3200*o.pitch,0.3,'highpass',1800,0.8,0.002);                   // 깨짐
    tone(c,out,t+0.01,620*o.pitch,0.22,0.08,'triangle',160); return 0.4; });
  def('a.kill_boss', {maxVoices:1, minGap:0.5, priority:4}, (c,out,t)=>{
    tone(c,out,t,60,1.1,0.75,'sine',24); tone(c,out,t,180,0.9,0.25,'sawtooth',45,0.01);
    noise(c,out,t,0.9,1800,0.45,'lowpass',90,0.6,0.003); noise(c,out,t+0.05,0.5,5000,0.18,'highpass',2500,0.7); return 1.2; });
  // ---- 회복 · 강화 · 제어 ----
  def('a.heal', {maxVoices:2, minGap:0.12, vary:.03}, (c,out,t,o)=>{
    [0,4,7].forEach((s,i)=>tone(c,out,t+i*0.045,988*o.pitch*Math.pow(2,s/12),0.26,0.06,'sine',null,0.01)); return 0.4; });
  def('a.buff', {maxVoices:2, minGap:0.15}, (c,out,t,o)=>{
    tone(c,out,t,700*o.pitch,0.3,0.05,'triangle',1400*o.pitch,0.02); tone(c,out,t,706*o.pitch,0.3,0.04,'triangle',1412*o.pitch,0.02);
    noise(c,out,t+0.05,0.25,7000,0.05,'highpass',9000,0.6); return 0.35; });
  def('a.ctrl', {maxVoices:3, minGap:0.06, vary:.06, priority:2}, (c,out,t,o)=>{
    tone(c,out,t,980*o.pitch,0.14,0.08,'square',140);                                 // 지직
    noise(c,out,t,0.1,3200,0.16,'bandpass',1400,4); tone(c,out,t+0.06,140,0.1,0.1,'sine',90); return 0.18; });
  // ---- 스킬 연출 ----
  def('a.area', {maxVoices:2, minGap:0.1, priority:3}, (c,out,t,o)=>{
    noise(c,out,t,0.38,900*o.pitch,0.42,'lowpass',110,0.7,0.004);                     // 둥 하고 퍼짐
    tone(c,out,t,72*o.pitch,0.38,0.5,'sine',34); return 0.42; });
  def('a.warn', {maxVoices:1, minGap:0.3, priority:2}, (c,out,t,o)=>{
    tone(c,out,t,320,o.len,0.06,'sine',960,0.05); tone(c,out,t,323,o.len,0.04,'triangle',968,0.05); return o.len; }); // 떨어지기 전 예고 (점점 높아짐)
  def('a.dash', {maxVoices:2, minGap:0.08}, (c,out,t,o)=>{
    noise(c,out,t,0.13,700,0.3,'bandpass',5200,2,0.004); tone(c,out,t+0.08,260,0.06,0.12,'triangle',120); return 0.16; });
  // ---- 시작 · 결과 (combat-sfx.js와 같은 소리) ----
  def('a.start', {maxVoices:1, minGap:0.5, priority:3}, (c,out,t)=>{
    [0,0.18].forEach(d=>{ tone(c,out,t+d,196,0.35,0.22,'sawtooth',null,0.04); tone(c,out,t+d,294,0.35,0.14,'sawtooth',null,0.04); });
    tone(c,out,t+0.36,392,0.6,0.25,'sawtooth',null,0.05); tone(c,out,t+0.36,587,0.6,0.15,'sawtooth',null,0.05); noise(c,out,t+0.36,0.4,300,0.3,'lowpass',90); return 1; });
  def('a.win', {maxVoices:1, minGap:1, priority:4}, (c,out,t)=>{
    [523,659,784,1047].forEach((f,i)=>{ tone(c,out,t+i*0.11,f,0.5,0.16,'square'); tone(c,out,t+i*0.11,f*2,0.3,0.05,'sine'); });
    [1047,1319,1568].forEach(f=>tone(c,out,t+0.5,f,0.9,0.1,'triangle',null,0.03)); return 1.4; });
  def('a.lose', {maxVoices:1, minGap:1, priority:4}, (c,out,t)=>{
    [440,392,349,262].forEach((f,i)=>tone(c,out,t+i*0.18,f,0.5,0.15,'triangle',f*0.97)); tone(c,out,t+0.72,131,1,0.3,'sine',100); return 1.7; });

  // ---- 이벤트 연결 ----
  const pan=f=>{ const d=App.battle && App.battle.dims(); return d && f && f.x!=null ? Math.max(-1, Math.min(1, (f.x/d.cols*2-1)*0.7)) : 0; };
  const play=(n, o)=>AU.play(n, o);
  App.on('combat:start', ()=>play('a.start'));
  App.on('combat:end', ({win})=>play(win?'a.win':'a.lose', {delay:0.25}));
  // 쏘기: 근접 낮고 짧게 · 원거리 높고 길게 (적은 조금 낮게 — 진영을 귀로도 구분)
  const enemyPitch=s=>s && s.side==='enemy' ? 0.82 : 1;
  App.on('combat:attack', ({src, atk})=>{ if(atk.kind==='melee') play('a.launch', {pan:pan(src), pitch:0.72*enemyPitch(src), len:0.8, vol:.7}); });
  App.on('combat:shot', ({src})=>play('a.launch', {pan:pan(src), pitch:1.18*enemyPitch(src), len:1.3, vol:.6}));
  // 맞음: 같은 프레임에 여러 개면 가장 센 것 하나만 (광역 한 방이 소리 폭탄이 되지 않게)
  let frame=null;
  App.on('combat:hit', ({src, dst, crit, atk, splash, dot, ability})=>{
    if(dot) return;
    const power=crit ? 3 : ((ability && atk.fromSkill) || (src && src.ref && src.ref.epic)) ? 2 : 1;
    if(!frame){ frame={power, dst, n:0}; requestAnimationFrame(()=>{ const f=frame; frame=null;
      play(f.power===3?'a.hit3':f.power===2?'a.hit2':'a.hit1', {pan:pan(f.dst), vol:Math.min(1.25, 0.85+0.12*f.n), pitch:f.dst && f.dst.side==='ally' ? 0.9 : 1}); }); }
    else { frame.n++; if(power>frame.power){ frame.power=power; frame.dst=dst; } }
  });
  App.on('combat:death', ({f})=>{ if(f.ref && f.ref.epic) { play('a.kill_boss', {pan:pan(f)}); AU.duck && AU.duck('board', .4, .6); } else play('a.kill', {pan:pan(f), pitch:f.side==='enemy'?1:0.8, vol:f.side==='enemy'?1:0.8}); });
  App.on('combat:heal', ({src, dst, amt, maxHpUp})=>{ if(maxHpUp) return; if(src===dst && amt < dst.maxHp*0.05) return; play('a.heal', {pan:pan(dst), vol:.8}); });
  App.on('combat:buff', ({dst})=>play('a.buff', {pan:pan(dst), vol:.7}));
  App.on('combat:status', ({dst, key, on, refresh})=>{ if(on && !refresh && (key==='stun' || key==='airborne')) play('a.ctrl', {pan:pan(dst)}); });
  App.on('combat:skillfx', ({fx, center, delay, src})=>{
    if(fx==='meteor'){ const d=delay||0.7; play('a.warn', {len:d/Math.max(0.1, App.combat.speed())}); play('a.area', {pan:pan(center), delay:d/Math.max(0.1, App.combat.speed())}); }
    else if(fx==='blast' || fx==='frost') play('a.area', {pan:pan(center||src)});
  });
  App.on('combat:dash', ({f})=>play('a.dash', {pan:pan(f)}));
})();
