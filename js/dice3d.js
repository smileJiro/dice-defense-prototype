'use strict';
/* dice3d.js — 3D 주사위 3개 (Three.js + Rapier 실시간 물리, 결과 = 실제 착지면)
 *  위로 수직 토스, 랜덤 축 회전. 던지지 않는 주사위는 고정. 하나씩 또는 여러 개를 동시에 던질 수 있음
 *  제공: App.dice = { ready, rolling, roll(i), rollMany([i...]) → 성공 여부 }   (i: 0=흰/행, 1=검정/열, 2=금색/강화)
 *        각 주사위는 따로 멈추고 따로 die:settled를 보냄. rolling은 전부 멈추면 false
 *  보냄: dice:ready · roll:start · die:live · die:motion · die:impact · die:settled
 *  설정: toss(던지는 높이) · spin(회전 속도)
 *  필요: #trayWrap 안의 canvas#tray, #msg / lib 폴더의 three, rapier */
(()=>{
  const $=App.$, clamp=App.clamp;
  const TRAY_W=7.5, TRAY_D=5.5, SIZE=1.15, GRAV=50, TRAY_PX=300;
  const tossH = App.setting({key:'toss', label:'던지는 높이', unit:'', hint:'주사위가 위로 솟는 높이 (실제 ±20%)', group:'주사위', min:1, max:12, step:0.5, def:6.5, numMax:30}); // 목표 최고 높이 (실제 ±20%)
  const spin  = App.setting({key:'spin', label:'회전 속도', unit:'', hint:'던질 때 주사위가 도는 빠르기 (방향은 무작위)', group:'주사위', min:0, max:300, step:5,  def:105, numMax:1000}); // rad/s (실제 ±15%, 방향 랜덤)
  const FACE_N=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]], FACE_VAL=[1,6,2,5,3,4]; // BoxGeometry 면 순서 → 눈
  const PIPS={1:[4],2:[0,8],3:[0,4,8],4:[0,2,6,8],5:[0,2,4,6,8],6:[0,2,3,5,6,8]};
  const G={dice:[], acc:0}; // dice[i] = {mesh, body, rolling, still, t, last, w0, pv}
  const api = App.dice = { ready:false, rolling:false, roll };

  App.injectCSS(`
#trayWrap{position:relative;border-radius:10px;overflow:hidden;border:1px solid #2b3a35;background:#10161c}
#tray{display:block;width:100%;height:${TRAY_PX}px}
#msg{position:absolute;top:6px;left:8px;right:8px;font-size:12px;color:#ffd27a;pointer-events:none}`);

  function roundedBox(s, r){
    const N=8, m=3, h=s/2-r, g=new THREE.BoxGeometry(s,s,s,N,N,N), p=g.attributes.position, nrm=g.attributes.normal;
    const remap=x=>{ const i=Math.round((x/s+0.5)*N); if(i<=m) return -s/2+r*(i/m); if(i>=N-m) return s/2-r*((N-i)/m); return -h+(i-m)/(N-2*m)*2*h; };
    const v=new THREE.Vector3(), c=new THREE.Vector3(), d=new THREE.Vector3();
    for(let i=0;i<p.count;i++){ v.set(remap(p.getX(i)),remap(p.getY(i)),remap(p.getZ(i))); c.set(clamp(v.x,-h,h),clamp(v.y,-h,h),clamp(v.z,-h,h)); d.subVectors(v,c);
      if(d.lengthSq()>1e-10){ d.normalize(); v.copy(c).addScaledVector(d,r); nrm.setXYZ(i,d.x,d.y,d.z); } p.setXYZ(i,v.x,v.y,v.z); }
    const uv=g.attributes.uv, gm=t=>(remap(-s/2+t*s)+s/2)/s; for(let i=0;i<uv.count;i++) uv.setXY(i,gm(uv.getX(i)),gm(uv.getY(i)));
    p.needsUpdate=nrm.needsUpdate=uv.needsUpdate=true; return g;
  }
  // 주사위 종류 (순서 = 주사위 번호). 보관 위치(rest)는 처음 놓이는 자리
  const SKINS=[
    {name:'행', bg:'#f6f2e9', edge:'#ddd5c4', pip:'#1b2028', one:'#c8302c', rest:[-1.2,0.6]},
    {name:'열', bg:'#1d2026', edge:'#33373f', pip:'#f2f2f2', one:'#f2f2f2', rest:[1.2,0.6]},
    {name:'강화', bg:'#f2cf6b', edge:'#c79a2e', pip:'#5a3a0e', one:'#5a3a0e', rest:[0,-1.4]},
  ];
  function faceTex(v, sk){
    const cv=document.createElement('canvas'); cv.width=cv.height=256; const g=cv.getContext('2d');
    g.fillStyle=sk.bg; g.fillRect(0,0,256,256);
    g.strokeStyle=sk.edge; g.lineWidth=6; g.strokeRect(10,10,236,236);
    for(let k=0;k<9;k++) if(PIPS[v].includes(k)){ const x=64+(k%3)*64, y=64+Math.floor(k/3)*64, r=v===1?32:22; g.fillStyle=v===1?sk.one:sk.pip; g.beginPath(); g.arc(x,y,r,0,Math.PI*2); g.fill(); }
    const t=new THREE.CanvasTexture(cv); t.encoding=THREE.sRGBEncoding; t.anisotropy=4; return t;
  }
  function topIdx(q){ let best=-9, bi=0; const v=new THREE.Vector3(); for(let i=0;i<6;i++){ v.set(...FACE_N[i]).applyQuaternion(q); if(v.y>best){ best=v.y; bi=i; } } return {i:bi, y:best}; }
  const _q=()=>new THREE.Quaternion();
  function topOf(d){ const r=d.body.rotation(), q=_q().set(r.x,r.y,r.z,r.w); return topIdx(q); }

  function setup(){
    const r=new THREE.WebGLRenderer({canvas:$('tray'), antialias:true});
    r.setPixelRatio(Math.min(2,devicePixelRatio||1)); r.shadowMap.enabled=true; r.shadowMap.type=THREE.PCFSoftShadowMap; r.outputEncoding=THREE.sRGBEncoding;
    const scene=new THREE.Scene(); scene.background=new THREE.Color(0x10161c);
    const cam=new THREE.PerspectiveCamera(38,1,0.1,100);
    scene.add(new THREE.HemisphereLight(0xffffff,0x2a3a30,0.65));
    const dl=new THREE.DirectionalLight(0xffffff,0.85); dl.position.set(-3.5,10,4.5); dl.castShadow=true; dl.shadow.mapSize.set(1024,1024); dl.shadow.bias=-0.0005;
    const sc=dl.shadow.camera; sc.left=sc.bottom=-6; sc.right=sc.top=6; sc.near=0.5; sc.far=30; scene.add(dl);
    const lin=h=>new THREE.Color(h).convertSRGBToLinear();
    const floor=new THREE.Mesh(new THREE.PlaneGeometry(TRAY_W,TRAY_D), new THREE.MeshStandardMaterial({color:lin(0x1d5a44), roughness:0.95})); floor.rotation.x=-Math.PI/2; floor.receiveShadow=true; scene.add(floor);
    const wm=new THREE.MeshStandardMaterial({color:lin(0x6e4b2c), roughness:0.75}), t=0.35, hh=0.6;
    [[0,-TRAY_D/2-t/2,TRAY_W+2*t,t],[0,TRAY_D/2+t/2,TRAY_W+2*t,t],[-TRAY_W/2-t/2,0,t,TRAY_D],[TRAY_W/2+t/2,0,t,TRAY_D]].forEach(([x,z,w,d])=>{ const m=new THREE.Mesh(new THREE.BoxGeometry(w,hh,d),wm); m.position.set(x,hh/2,z); m.castShadow=m.receiveShadow=true; scene.add(m); });
    // 물리: 벽·천장을 높게 (높이 던져도 트레이 밖으로 안 나가게)
    const world=new RAPIER.World({x:0,y:-GRAV,z:0}); world.timestep=1/120;
    const fix=(hx,hy,hz,x,y,z)=>world.createCollider(RAPIER.ColliderDesc.cuboid(hx,hy,hz).setTranslation(x,y,z).setRestitution(0.4).setFriction(0.55));
    const W=TRAY_W, D=TRAY_D, H=12;
    fix(W/2+1,0.5,D/2+1,0,-0.5,0); fix(0.5,H,D/2+1,-W/2-0.5,H,0); fix(0.5,H,D/2+1,W/2+0.5,H,0); fix(W/2+1,H,0.5,0,H,-D/2-0.5); fix(W/2+1,H,0.5,0,H,D/2+0.5); fix(W/2+1,0.5,D/2+1,0,24,0);
    const geom=roundedBox(SIZE, SIZE*0.14), h=SIZE/2, rr=SIZE*0.14;
    SKINS.forEach((sk,i)=>{
      const mesh=new THREE.Mesh(geom, FACE_VAL.map(v=>new THREE.MeshStandardMaterial({map:faceTex(v,sk), roughness:0.42, metalness:i===2?0.25:0.02}))); mesh.castShadow=true; scene.add(mesh);
      const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setLinearDamping(0.35).setAngularDamping(0.6).setCcdEnabled(true).setTranslation(sk.rest[0], h, sk.rest[1]));
      world.createCollider(RAPIER.ColliderDesc.roundCuboid(h-rr,h-rr,h-rr,rr).setMass(1).setRestitution(0.32).setFriction(0.55), body);
      body.setRotation(_q().setFromEuler(new THREE.Euler(0, i*0.6, 0)), true);
      G.dice.push({mesh, body, rolling:false, still:0, t:0, last:null, w0:0, pv:0});
    });
    Object.assign(G,{renderer:r, scene, cam, world});
    resize(); addEventListener('resize', resize);
    $('msg').textContent='';
    sync(); api.ready=true; App.emit('dice:ready');
    requestAnimationFrame(frame);
  }
  function resize(){
    if(!G.renderer) return;
    // 높이: 페이지 CSS가 #tray 높이를 정해 두면 그 값, 아니면 기본 TRAY_PX
    const w=$('trayWrap').clientWidth, h=$('tray').clientHeight||TRAY_PX;
    G.renderer.setPixelRatio(App.clamp((devicePixelRatio||1)*App.uiZ(), 0.5, 2)); // 화면 배율(zoom)까지 곱해 실제 화면 픽셀과 맞춤 → 확대해도 흐리지 않고, 축소하면 덜 그림
    G.renderer.setSize(w,h,false); G.cam.aspect=w/h; G.cam.updateProjectionMatrix();
    // 높이 던진 주사위가 화면 밖으로 덜 나가도록 조금 멀리, 약간 위를 바라봄
    const a=56*Math.PI/180, hf=Math.atan(Math.tan(G.cam.fov*Math.PI/360)*G.cam.aspect), d=Math.max(11,(TRAY_W/2+0.6)/Math.tan(hf)+TRAY_D*0.5);
    G.cam.position.set(0,d*Math.sin(a),d*Math.cos(a)); G.cam.lookAt(0,0.9,-0.2);
  }
  function sync(){ for(const d of G.dice){ const p=d.body.translation(), q=d.body.rotation(); d.mesh.position.set(p.x,p.y,p.z); d.mesh.quaternion.set(q.x,q.y,q.z,q.w); } }

  // 던질 자리: 후보 지점 중 가만히 있는 주사위·이미 고른 자리와 가장 먼 곳 (서로 부딪힐 일 최소화)
  const SPOTS=[[-2.2,0.4],[0,0.4],[2.2,0.4],[-1.2,-1.4],[1.2,-1.4],[-1.2,1.6],[1.2,1.6]];
  function pickSpots(list){
    const taken=G.dice.filter((d,i)=>!list.includes(i)).map(d=>{ const p=d.body.translation(); return [p.x,p.z]; }), out={};
    const sorted=[...list].sort((a,b)=>a-b); // 같이 던질 때 행이 왼쪽, 열이 오른쪽에 오도록 번호 순으로 왼쪽부터
    for(const i of sorted){
      let best=null, bs=-1;
      for(const s of SPOTS){ const m=taken.length? Math.min(...taken.map(t=>Math.hypot(t[0]-s[0],t[1]-s[1]))) : 9; const sc=m - (sorted.length>1 ? Math.abs(s[0]-(-2.2+4.4*sorted.indexOf(i)/Math.max(1,sorted.length-1)))*0.3 : 0); if(sc>bs){ bs=sc; best=s; } }
      out[i]=best; taken.push(best);
    }
    return out;
  }
  // list: 같이 던질 주사위 번호들 ([0] / [1] / [0,1] / [2] ...). 던지지 않는 주사위는 고정 (부딪혀도 눈이 안 바뀜)
  function rollMany(list){
    if(!api.ready || api.rolling || !list.length) return false;
    const r=()=>Math.random()*2-1, spots=pickSpots(list);
    G.dice.forEach((d,i)=>{ const lock=!list.includes(i); d.body.lockTranslations(lock,true); d.body.lockRotations(lock,true); });
    for(const i of list){
      const d=G.dice[i], b=d.body, [sx,sz]=spots[i];
      // 위로 수직 토스, 수평 속도 거의 0
      b.setTranslation({x:sx+r()*0.3, y:0.9, z:sz+r()*0.3}, true);
      b.setRotation(_q().setFromEuler(new THREE.Euler(Math.random()*6.3,Math.random()*6.3,Math.random()*6.3)), true);
      const upV=Math.sqrt(2*GRAV*Math.max(0.2,tossH()))*(0.9+Math.random()*0.2); // 높이 h → 속도 √(2gh)
      b.setLinvel({x:r()*0.5, y:upV, z:r()*0.5}, true);
      const ax=new THREE.Vector3(r(),r(),r()); if(ax.lengthSq()<1e-4) ax.set(1,0,0); ax.normalize().multiplyScalar(spin()*(0.85+Math.random()*0.3));
      b.setAngvel({x:ax.x, y:ax.y, z:ax.z}, true);
      b.wakeUp();
      Object.assign(d, {rolling:true, still:0, t:0, last:null, w0:ax.length(), pv:0});
    }
    api.rolling=true;
    for(const i of list) App.emit('roll:start', {i});
    return true;
  }
  function roll(i){ return rollMany([i]); }
  function step(dt){
    G.acc+=dt; let n=0;
    while(G.acc>=1/120 && n<8){ G.world.step(); G.acc-=1/120; n++; }
    sync();
    G.dice.forEach((d,i)=>{ if(d.rolling) stepDie(d, i, dt); });
  }
  function stepDie(d, i, dt){
    d.t+=dt;
    const v=d.body.linvel(), w=d.body.angvel(), s=Math.hypot(v.x,v.y,v.z), wNow=Math.hypot(w.x,w.y,w.z);
    if(d.pv-s>2.5 && d.t>0.08) App.emit('die:impact', {i, strength:d.pv-s}); d.pv=s;
    const top=topOf(d), val=FACE_VAL[top.i];
    if(val!==d.last){ d.last=val; App.emit('die:live', {i, val}); }
    App.emit('die:motion', {i, val, spinRatio: d.w0>0 ? wNow/d.w0 : 0}); // 매 프레임: 현재 윗면 + 회전 속도 / 던질 때 회전 속도
    if(s<0.08 && wNow<0.25){
      d.still+=dt;
      if(top.y<0.96 && d.still>0.25){ // 모서리로 서면 살짝 튕겨 눕힘
        d.body.applyImpulse({x:(Math.random()-0.5)*1.5,y:2.2,z:(Math.random()-0.5)*1.5}, true);
        d.body.applyTorqueImpulse({x:(Math.random()-0.5)*0.6,y:0,z:(Math.random()-0.5)*0.6}, true); d.still=0;
      } else if(top.y>=0.96 && d.still>0.15) finish(d, i);
    } else d.still=0;
    if(d.rolling && d.t>6) finish(d, i); // 안전장치
  }
  function finish(d, i){
    d.rolling=false;
    if(G.dice.some(x=>x.rolling)){ d.body.lockTranslations(true,true); d.body.lockRotations(true,true); } // 먼저 멈춘 주사위는 나머지가 멈출 때까지 고정 (확정된 눈 보호)
    else { // 전부 멈추면 고정 해제
      G.dice.forEach(x=>{ x.body.lockTranslations(false,true); x.body.lockRotations(false,true); });
      api.rolling=false;
    }
    App.emit('die:settled', {i, val:FACE_VAL[topOf(d).i]});
  }
  api.rollMany=rollMany;
  let last=performance.now();
  function frame(now){
    requestAnimationFrame(frame); // 먼저 다음 프레임을 예약 — 한 프레임에서 오류가 나도 주사위가 멈춘 채로 굳지 않게
    const dt=Math.min(0.05,(now-last)/1000); last=now;
    try{ if(api.rolling) step(dt); G.renderer.render(G.scene,G.cam); }catch(e){ console.error('[dice3d frame]', e); }
  }
  api._step=dt=>{ if(api.rolling) step(dt); }; // (디버그·자동 테스트용: 화면이 숨겨져 프레임이 안 돌 때 수동 진행)

  App.onBoot(()=>{
    try{
      if(!window.THREE || !window.RAPIER) throw new Error('lib 폴더의 라이브러리를 불러오지 못했습니다 (index.html 옆에 lib 폴더가 있어야 합니다)');
      RAPIER.init().then(setup).catch(e=>{ $('msg').textContent='3D 초기화 실패: '+e.message; });
    }catch(e){ $('msg').textContent=e.message; }
  });
})();
