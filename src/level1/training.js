// Opt-in training layer. Does nothing unless the page is opened with ?mode=training.
// Strike flight, combat, camera, and HUD stay on the existing path when this flag is off.
const trainingParams=new URLSearchParams(location.search);
const trainingActive=trainingParams.get('mode')==='training';
if(trainingActive){

// Single tuning block. Speeds are knots. Distances use the strike world's 6 ft per unit.
const TRAIN={
 kt:1.687809857,          // ft/s per knot
 g:32.174,                // ft/s^2
 altDatumFt:400,          // added to world Y before converting to feet, so the desert floor reads above zero
 spawn:{x:0,z:2600,agl:240},
 yoke:{
  pitchRise:.18, pitchSpring:.16, rollRise:.14, rollSpring:.13,
  pitchExpo:1.35, rollExpo:1.28,
  pitchRate:.11, rollRate:.30,   // rad/s at the reference speed, full deflection
  refKias:120
 },
 stability:{pitchGain:.55, speedGain:.0018, maxRate:.045},
 sr22:{
  id:'SR22', jet:false,
  vs0:64, vs1:74, vx:88, vy:108, vg:92, vno:176, vne:205, vfe:110,
  startKias:120, startPower:.64,
  thrust:18.2, prop:.42, vRefFps:210,
  drag0:0.00020, induced:98000,
  powerTau:.28, maxTurnBank:1.15
 },
 sf50:{
  id:'SF50', jet:true,
  vs0:67, vs1:84, vx:91, vy:140, vg:114, vno:250, vne:250, vmo:250, vfe:150,
  startKias:160, startPower:.62,
  thrust:18, prop:0, vRefFps:280,
  drag0:0.00016, induced:2800,
  powerTau:.85, maxTurnBank:1.05
 }
};

const trainAlpine=trainingParams.get('world')==='alpine';
let trainJet=trainingParams.get('aircraft')==='sf50';
let profile=trainJet?TRAIN.sf50:TRAIN.sr22;
let trainPower=profile.startPower, trainPowerCmd=profile.startPower, trainTrim=0;
let trainTas=profile.startKias, trainIas=profile.startKias, trainVsFpm=0, trainAltFt=0, trainSimDt=0;
let trainYokePitch=0, trainYokeRoll=0, trainPfd=true, trainPrevAlt=null, trainClock=0, trainFrameMs=0;
let trainAudio=null, trainOsc=null, trainGain=null, trainAlienHud=null;
const trainOpenedAt=performance.now();
const trainCanvas=document.getElementById('trainingPfdCanvas');
const trainCtx=trainCanvas?trainCanvas.getContext('2d'):null;
const trainPfdEl=document.getElementById('trainingPfd');
const trainForward=new THREE.Vector3(), trainRight=new THREE.Vector3(), trainUp=new THREE.Vector3();
const trainPowerUI=document.createElement('div');
trainPowerUI.id='trainingPower';
trainPowerUI.innerHTML='<button id="touchPowerUp" type="button" aria-label="Increase power">PWR+</button><button id="touchPowerDown" type="button" aria-label="Decrease power">PWR−</button>';
document.body.appendChild(trainPowerUI);

function trainSigma(altFt){
 const h=Math.max(0,altFt)*0.3048, t=288.15-0.0065*h;
 return Math.pow(Math.max(.2,t/288.15),4.256);
}
function trainUnits(tasKt){return tasKt*TRAIN.kt/FEET_PER_UNIT;}
function trainAltNow(){return (ship.position.y+TRAIN.altDatumFt)*FEET_PER_UNIT;}
function trainShape(v,expo){const a=Math.min(1,Math.abs(v));return Math.sign(v)*Math.pow(a,expo);}
function trainAttitude(){
 trainForward.set(0,0,-1).applyQuaternion(ship.quaternion);
 trainRight.set(1,0,0).applyQuaternion(ship.quaternion);
 trainUp.set(0,1,0).applyQuaternion(ship.quaternion);
 return {
  pitch:Math.asin(THREE.MathUtils.clamp(trainForward.y,-1,1)),
  bank:Math.atan2(-trainRight.y,trainUp.y),
  heading:(THREE.MathUtils.radToDeg(Math.atan2(trainForward.x,-trainForward.z))+360)%360
 };
}
function trainLoad(bank,pitchCmd){
 const coordinated=1/Math.max(.28,Math.cos(bank));
 return coordinated+Math.max(0,pitchCmd)*.35;
}
function trainStallIas(n){return profile.vs1*Math.sqrt(Math.max(1,n));}
function trainHideCombat(){
 enemyAlive=false; enemy.visible=false;
 if(launchSite)launchSite.visible=false;
 if(rocket)rocket.visible=false;
 if(rocketFlame)rocketFlame.visible=false;
 for(const site of sam.sites)if(site.group)site.group.visible=false;
 if(typeof alienTargets!=='undefined'&&alienTargets.length&&typeof alienRemoveAll==='function')alienRemoveAll();
 if(!trainAlienHud)trainAlienHud=[...document.body.children].find(el=>el.textContent&&el.textContent.startsWith('ALIENS'))||null;
 if(trainAlienHud)trainAlienHud.hidden=true;
 speedField.visible=false;
}
function trainEnsureAudio(){
 if(!audioCtx||audioCtx.state!=='running'||trainOsc)return;
 trainOsc=audioCtx.createOscillator(); trainGain=audioCtx.createGain();
 trainOsc.type='sawtooth'; trainGain.gain.value=0;
 const filter=audioCtx.createBiquadFilter(); filter.type='lowpass'; filter.frequency.value=420;
 trainOsc.connect(filter); filter.connect(trainGain); trainGain.connect(audioCtx.destination); trainOsc.start();
}
function trainAudioTick(){
 if(!trainGain||!audioCtx)return;
 const target=crashed?0:.012+trainPower*.016;
 trainGain.gain.setTargetAtTime(target,audioCtx.currentTime,.08);
 trainOsc.frequency.setTargetAtTime((profile.jet?92:68)+trainPower*(profile.jet?70:46)+trainTas*.04,audioCtx.currentTime,.1);
}
function trainReset(){
 clearSamNetwork();
 if(typeof v44ClearFirestorm==='function')v44ClearFirestorm();
 profile=trainJet?TRAIN.sf50:TRAIN.sr22;
 setWorldTheme(trainAlpine);
 const x=trainAlpine?0:TRAIN.spawn.x, z=trainAlpine?500:TRAIN.spawn.z;
 ship.position.set(x,terrainHeight(x,z)+TRAIN.spawn.agl,z);
 ship.quaternion.identity();
 trainPower=trainPowerCmd=profile.startPower; trainTrim=0;
 trainTas=profile.startKias; trainIas=profile.startKias;
 trainYokePitch=trainYokeRoll=0; trainPrevAlt=null; trainVsFpm=0;
 speed=trainUnits(trainTas); burner=0; turboBurst=0; pitchRate=rollRate=0;
 crashed=false; missionComplete=false; playerHP=3;
 crashUI.style.display='none'; completeUI.style.display='none';
 const cx=Math.round(x/620)*620, cz=Math.round(z/620)*620;
 rebuildTerrain(cx,cz); positionDistantRidges(cx,cz);
 for(const m of scenery)place(m,true,trainAlpine);
 trainHideCombat();
 camera.position.copy(ship.position).add(new THREE.Vector3(0,5.2,16));
 resetCameraFrame();
 releaseInputs();
 mission.phase='flight'; missionElapsed=0;
 briefing.hidden=false; document.body.dataset.state='flight'; document.body.dataset.mode='training';
 radio.hidden=true;
 updateWorld(); updateCamera(1/60); renderer.render(scene,camera);
}
function trainFlight(dt){
 if(crashed||missionComplete)return;
 trainSimDt+=dt;
 const keyPitch=(keys.ArrowDown?1:0)-(keys.ArrowUp?1:0);
 const keyRoll=(keys.ArrowRight?1:0)-(keys.ArrowLeft?1:0);
 const pitchCmd=touchState.active?touchAxis(-touchState.y,1):keyPitch;
 const rollCmd=touchState.active?touchAxis(touchState.x,1):keyRoll;
 if(keys.KeyW||keys.Equal)trainPowerCmd=Math.min(1,trainPowerCmd+dt*.32);
 if(keys.KeyS||keys.Minus)trainPowerCmd=Math.max(0,trainPowerCmd-dt*.32);
 trainPower=THREE.MathUtils.lerp(trainPower,trainPowerCmd,1-Math.exp(-dt/profile.powerTau));
 const y=TRAIN.yoke;
 trainYokePitch=THREE.MathUtils.lerp(trainYokePitch,pitchCmd,1-Math.exp(-dt/(pitchCmd?y.pitchRise:y.pitchSpring)));
 trainYokeRoll=THREE.MathUtils.lerp(trainYokeRoll,rollCmd,1-Math.exp(-dt/(rollCmd?y.rollRise:y.rollSpring)));
 const att=trainAttitude();
 const n=trainLoad(att.bank,Math.max(0,trainYokePitch));
 const stallIas=trainStallIas(n);
 const stalled=trainIas<stallIas;
 const authority=THREE.MathUtils.clamp(trainIas/y.refKias,.42,1.2)*(stalled?.45:1);
 pitchRate=trainShape(trainYokePitch,y.pitchExpo)*y.pitchRate*authority+(stalled?-.22:0);
 rollRate=trainShape(trainYokeRoll,y.rollExpo)*y.rollRate*authority;
 if(!pitchCmd&&!stalled){
  const trimIas=profile.jet?108+trainPower*68:78+trainPower*66;
  const speedPitch=THREE.MathUtils.clamp((trimIas-trainIas)*TRAIN.stability.speedGain,-.07,.07);
  pitchRate+=THREE.MathUtils.clamp((trainTrim+speedPitch-att.pitch)*TRAIN.stability.pitchGain,-TRAIN.stability.maxRate,TRAIN.stability.maxRate);
 }
 ship.rotateX(pitchRate*dt);
 ship.rotateZ(-rollRate*dt);
 const banked=trainAttitude();
 const tasFps=Math.max(40,trainTas*TRAIN.kt);
 const turnRate=TRAIN.g*Math.tan(THREE.MathUtils.clamp(banked.bank,-profile.maxTurnBank,profile.maxTurnBank))/tasFps;
 ship.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(worldUp,-turnRate*dt));
 ship.quaternion.normalize();
 const flown=trainAttitude();
 const nNow=trainLoad(flown.bank,Math.max(0,trainYokePitch));
 const q=tasFps*tasFps;
 const thrust=trainPower*profile.thrust*(profile.prop?THREE.MathUtils.lerp(1,profile.vRefFps/Math.max(tasFps,50),profile.prop):1);
 const drag=profile.drag0*q+profile.induced*nNow*nNow/Math.max(q,900);
 const accel=thrust-drag-TRAIN.g*Math.sin(flown.pitch);
 trainTas=THREE.MathUtils.clamp(trainTas+accel*dt/TRAIN.kt,38,profile.vne+12);
 trainAltFt=trainAltNow();
 trainIas=trainTas*Math.sqrt(trainSigma(trainAltFt));
 if(trainIas>profile.vne)trainTas-=dt*6;
 speed=trainUnits(trainTas);
 ship.position.addScaledVector(trainForward.set(0,0,-1).applyQuaternion(ship.quaternion).normalize(),speed*dt);
 if(trainIas<trainStallIas(nNow))ship.position.y-=(trainStallIas(nNow)-trainIas)*.28*dt;
 const floor=terrainHeight(ship.position.x,ship.position.z)+3;
 if(ship.position.y<floor){ship.position.y=floor;crashNow(trainIas<profile.vs1?'STALL':'TERRAIN IMPACT');return;}
 checkObstacleCollision();
}
function trainCamera(dt){
 camF.set(0,0,-1).applyQuaternion(ship.quaternion).normalize();
 const alt=Math.max(0,ship.position.y-terrainHeight(ship.position.x,ship.position.z));
 const a=1-Math.exp(-dt/.08);
 camPos.copy(ship.position).addScaledVector(camF,-15.5).addScaledVector(worldUp,4.6);
 camera.position.lerp(camPos,a);
 camera.position.y=Math.max(camera.position.y,terrainHeight(camera.position.x,camera.position.z)+4);
 look.copy(ship.position).addScaledVector(camF,34).addScaledVector(worldUp,-6);
 camera.lookAt(look);
 const bank=trainAttitude().bank;
 camera.rotateZ(-bank*.08);
 const rush=THREE.MathUtils.clamp((70-alt)/70,0,1);
 camera.fov=THREE.MathUtils.lerp(camera.fov,62+rush*2.2,1-Math.exp(-dt/.18));
 camera.updateProjectionMatrix(); sky.position.copy(camera.position);
}
function trainTape(c,x,y,w,h,value,step,format){
 c.save(); c.beginPath(); c.rect(x,y,w,h); c.clip();
 c.fillStyle='rgba(8,10,9,.42)'; c.fillRect(x,y,w,h);
 const px=h/ (step*8);
 const base=Math.floor(value/step)*step;
 c.font='11px ui-monospace,Menlo,monospace'; c.textAlign='center'; c.fillStyle='#efe8d6';
 for(let i=-5;i<=5;i++){
  const mark=base+i*step, yy=y+h/2-(mark-value)*px;
  c.strokeStyle='rgba(239,232,214,.55)'; c.beginPath(); c.moveTo(x+w-8,yy); c.lineTo(x+w,yy); c.stroke();
  if(mark% (step*2)===0) c.fillText(format(mark),x+w/2-2,yy+3);
 }
 c.restore();
 c.strokeStyle='rgba(239,232,214,.35)'; c.strokeRect(x,y,w,h);
 c.fillStyle='rgba(8,10,9,.72)'; c.fillRect(x-2,y+h/2-9,w+4,18);
 c.fillStyle='#f6f1e4'; c.font='13px ui-monospace,Menlo,monospace'; c.textAlign='center';
 c.fillText(format(Math.round(value)),x+w/2,y+h/2+4);
}
function drawTrainPfd(){
 if(!trainCtx)return;
 const c=trainCtx, W=trainCanvas.width, H=trainCanvas.height;
 c.clearRect(0,0,W,H);
 const att=trainAttitude();
 const ias=trainIas, alt=trainAltFt, hdg=att.heading;
 // Airspeed tape and V-speed marks.
 const ax=8, ay=28, aw=78, ah=140;
 trainTape(c,ax,ay,aw,ah,ias,10,v=>String(Math.round(v)));
 const marks=profile.jet
  ?[[profile.vs0,'#f4f0e4'],[profile.vmo,'#e7b2a0']]
  :[[profile.vs0,'#f4f0e4'],[profile.vs1,'#f4f0e4'],[profile.vno,'#e7d7a4'],[profile.vne,'#e7b2a0']];
 c.save(); c.beginPath(); c.rect(ax,ay,aw,ah); c.clip();
 for(const [mark,color] of marks){
  const yy=ay+ah/2-(mark-ias)*(ah/80);
  c.fillStyle=color; c.fillRect(ax,yy-1,7,2);
 }
 c.restore();
 c.fillStyle=ias<trainStallIas(1)+6?'#e7c7a4':ias>profile.vno?'#e7c7a4':'#d9d3c2';
 c.font='9px ui-monospace,Menlo,monospace'; c.textAlign='left'; c.fillText('IAS',ax,18);
 // Attitude indicator.
 const cx=250, cy=104, rad=62;
 c.save();
 c.beginPath(); c.arc(cx,cy,rad,0,Math.PI*2); c.clip();
 c.translate(cx,cy); c.rotate(-att.bank);
 c.translate(0,att.pitch*rad*2.15);
 c.fillStyle='#6e8eaa'; c.fillRect(-rad*2,-rad*3,rad*4,rad*3);
 c.fillStyle='#8a6238'; c.fillRect(-rad*2,0,rad*4,rad*3);
 c.strokeStyle='#f4efe2'; c.lineWidth=1.5; c.beginPath(); c.moveTo(-rad*2,0); c.lineTo(rad*2,0); c.stroke();
 c.font='9px ui-monospace,Menlo,monospace'; c.textAlign='center'; c.fillStyle='#f4efe2';
  for(const deg of [-20,-10,-5,5,10,20]){
  const y=-THREE.MathUtils.degToRad(deg)*rad*2.15;
  const half=deg%10===0?22:12;
  c.beginPath(); c.moveTo(-half,y); c.lineTo(half,y); c.stroke();
  if(deg%10===0){c.fillText(String(Math.abs(deg)),-half-10,y+3); c.fillText(String(Math.abs(deg)),half+10,y+3);}
 }
 c.restore();
 c.strokeStyle='rgba(239,232,214,.4)'; c.beginPath(); c.arc(cx,cy,rad,0,Math.PI*2); c.stroke();
 c.save(); c.translate(cx,cy);
 for(const deg of [-60,-45,-30,-20,-10,0,10,20,30,45,60]){
  const a=THREE.MathUtils.degToRad(deg-90), inner=deg%30===0?rad+2:rad+5;
  c.strokeStyle='rgba(239,232,214,.7)'; c.beginPath(); c.moveTo(Math.cos(a)*inner,Math.sin(a)*inner); c.lineTo(Math.cos(a)*(rad+10),Math.sin(a)*(rad+10)); c.stroke();
 }
 c.rotate(-att.bank); c.fillStyle='#f0e2b8'; c.beginPath(); c.moveTo(0,-rad-1); c.lineTo(-4,-rad-8); c.lineTo(4,-rad-8); c.fill();
 c.restore();
 c.strokeStyle='#f0e2b8'; c.lineWidth=2;
 c.beginPath(); c.moveTo(cx-20,cy); c.lineTo(cx-7,cy); c.moveTo(cx+7,cy); c.lineTo(cx+20,cy); c.stroke();
 c.fillStyle='#d9d3c2'; c.font='9px ui-monospace,Menlo,monospace'; c.textAlign='center';
 c.fillText(String(Math.round(hdg)%360).padStart(3,'0'),cx,22);
 c.fillText(profile.id,cx,H-6);
 // Altitude tape and VSI.
 const lx=412, ly=28, lw=78, lh=140;
 trainTape(c,lx,ly,lw,lh,alt,100,v=>String(Math.round(v)));
 c.fillStyle='#d9d3c2'; c.textAlign='left'; c.font='9px ui-monospace,Menlo,monospace'; c.fillText('ALT',lx,18);
 const vx=508, vw=16;
 c.strokeStyle='rgba(239,232,214,.35)'; c.strokeRect(vx,ly,vw,lh);
 const vs=THREE.MathUtils.clamp(trainVsFpm,-2000,2000);
 const vy=ly+lh/2-(vs/2000)*(lh/2);
 c.fillStyle='#f0e2b8'; c.fillRect(vx+3,Math.min(vy,ly+lh/2),vw-6,Math.abs(vy-(ly+lh/2)));
 c.fillStyle='#d9d3c2'; c.fillText('VS',vx-2,18);
 c.fillStyle='#f6f1e4'; c.textAlign='left'; c.font='11px ui-monospace,Menlo,monospace';
 const vsText=(trainVsFpm>0?'+':'')+String(Math.round(trainVsFpm/10)*10);
 c.fillText(vsText,vx-8,ly+lh+14);
 c.fillStyle='#d9d3c2'; c.font='9px ui-monospace,Menlo,monospace';
 c.fillText('PWR '+String(Math.round(trainPower*100)).padStart(2,'0'),8,H-6);
}
function trainInstruments(){
 const now=performance.now();
 trainFrameMs=trainClock?now-trainClock:16;
 trainClock=now;
 const dt=Math.max(trainSimDt,1/120);
 trainSimDt=0;
 trainHideCombat();
 trainEnsureAudio(); trainAudioTick();
 trainAltFt=trainAltNow();
 trainIas=trainTas*Math.sqrt(trainSigma(trainAltFt));
 if(trainPrevAlt==null)trainPrevAlt=trainAltFt;
 const instant=(trainAltFt-trainPrevAlt)/dt*60;
 trainVsFpm=THREE.MathUtils.lerp(trainVsFpm,instant,1-Math.exp(-dt/.28));
 trainPrevAlt=trainAltFt;
 if(trainPfdEl)trainPfdEl.hidden=!trainPfd;
 if(trainPfd)drawTrainPfd();
 if(!briefing.hidden&&(missionElapsed>=1.2||performance.now()-trainOpenedAt>1600))briefing.hidden=true;
}
function bindTrainPower(id,code){
 const b=document.getElementById(id); if(!b)return;
 const set=down=>{keys[code]=down;b.classList.toggle('active',down);};
 b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);set(true);audio();});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(type,()=>set(false));
}

document.body.dataset.mode='training';
document.title='Emberwing — Training';
briefing.querySelector('.eyebrow').textContent='EMBERWING // TRAINING';
briefing.querySelector('h1').textContent=trainAlpine?'ALPINE CIRCUIT':'DESERT CIRCUIT';
briefing.querySelector('.orders').textContent='FREE FLIGHT · POWER FOR SPEED · PITCH FOR PATH';
const trainControls=briefing.querySelector('.controls.desktop');
if(trainControls)trainControls.textContent='ARROWS FLY · W / S POWER · [ ] TRIM · I INSTRUMENTS · P AIRCRAFT · R RESET';
if(typeof firstFlightReleased!=='undefined')firstFlightReleased=true;
if(firstFlightUI)firstFlightUI.hidden=true;
document.body.dataset.onboarding='false';

const trainKey=key;
key=function(e,down){
 if(['KeyW','KeyS','Equal','Minus','BracketLeft','BracketRight','KeyI','KeyP'].includes(e.code)){
  e.preventDefault();
  if(e.code==='KeyW'||e.code==='KeyS'||e.code==='Equal'||e.code==='Minus')keys[e.code]=down;
  if(down&&!e.repeat&&e.code==='BracketLeft')trainTrim=THREE.MathUtils.clamp(trainTrim-.015,-.16,.2);
  if(down&&!e.repeat&&e.code==='BracketRight')trainTrim=THREE.MathUtils.clamp(trainTrim+.015,-.16,.2);
  if(down&&!e.repeat&&e.code==='KeyI')trainPfd=!trainPfd;
  if(down&&!e.repeat&&e.code==='KeyP'){trainJet=!trainJet;trainReset();}
  return;
 }
 if(e.code==='Space'||e.code==='KeyX'||e.code==='ShiftLeft'||e.code==='ShiftRight'){e.preventDefault();return;}
 trainKey(e,down);
};
bindTrainPower('touchPowerUp','KeyW');
bindTrainPower('touchPowerDown','KeyS');

updateFlight=trainFlight;
updateCamera=trainCamera;
updateMission=function(){};
updateEnemy=function(){};
updateEnemyAttack=function(){};
updateSamNetwork=function(){};
updateWeapons=function(){};
updateTargeting=function(){};
updateGuidance=function(){};
updateBanditCue=function(){};
updateInstruments=trainInstruments;
const trainSpectacle=updateV34Spectacle;
updateV34Spectacle=function(){trainSpectacle();trainHideCombat();};
reset=trainReset;
trainReset();
window.emberwingTrain=Object.freeze({step:(dt,held={})=>{for(const code of ['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','KeyW','KeyS'])keys[code]=!!held[code];trainFlight(dt);trainInstruments();},snapshot:()=>({
 aircraft:profile.id,kias:trainIas,tas:trainTas,altFt:trainAltFt,vsFpm:trainVsFpm,power:trainPower,trim:trainTrim,
 pfd:trainPfd,heading:trainAttitude().heading,pitch:trainAttitude().pitch,bank:trainAttitude().bank,
 stalled:trainIas<trainStallIas(trainLoad(trainAttitude().bank,0)),frameMs:trainFrameMs,crashed,position:ship.position.toArray()
})});
}
