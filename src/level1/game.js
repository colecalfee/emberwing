// Preserved V38 flight/render/audio core with V39 air combat. Mission/UI ownership removed.
import * as THREE from '../../vendor/three.module.js';
const scene=new THREE.Scene(),haze=new THREE.Color(0xb8745d);scene.background=haze;scene.fog=new THREE.FogExp2(haze,.00094);const camera=new THREE.PerspectiveCamera(66,innerWidth/innerHeight,.1,3200),renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.setSize(innerWidth,innerHeight);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.13;renderer.domElement.tabIndex=0;document.body.prepend(renderer.domElement);
const sky=new THREE.Mesh(new THREE.SphereGeometry(2500,32,18),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms:{top:{value:new THREE.Color(0x20172f)},hor:{value:new THREE.Color(0xbb684f)},low:{value:new THREE.Color(0xf2aa68)},sunDir:{value:new THREE.Vector3(-.58,.17,-.79).normalize()},sunCol:{value:new THREE.Color(0xffd19b)}},vertexShader:'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',fragmentShader:'uniform vec3 top;uniform vec3 hor;uniform vec3 low;uniform vec3 sunDir;uniform vec3 sunCol;varying vec3 d;void main(){float h=d.y;vec3 c=mix(hor,top,smoothstep(.02,.72,h));c=mix(low,c,smoothstep(-.28,.14,h));float horizon=exp(-pow(abs(h)/.065,2.0));c+=sunCol*horizon*.09;float sd=max(dot(normalize(d),normalize(sunDir)),0.0);float halo=pow(sd,18.0)*.23+pow(sd,90.0)*.72;float disc=smoothstep(.99935,.99986,sd);c+=sunCol*(halo+disc*1.35);gl_FragColor=vec4(c,1.0);}'}));scene.add(sky);const hemi=new THREE.HemisphereLight(0xffd6bd,0x241a22,1.85);scene.add(hemi);const sun=new THREE.DirectionalLight(0xffbd76,6.4);sun.position.set(-520,260,-650);scene.add(sun);
let alpineTerrain=false;function terrainHeight(x,z){if(alpineTerrain){const broad=Math.sin(x*.00255)*42+Math.cos(z*.00285)*36+Math.sin((x+z)*.00145)*32,valley=Math.pow(Math.abs(Math.sin((x-z)*.00215)+Math.cos((x+z)*.0017))*.5,2.1)*112,knife=Math.pow(Math.abs(Math.sin(x*.0045+Math.cos(z*.0021))),4)*38;return broad+valley+knife-76}const base=Math.sin(x*.0047)*18+Math.cos(z*.0058)*16+Math.sin((x+z)*.0022)*20+Math.abs(Math.sin(x*.0098+Math.sin(z*.0032)*1.7))*23+Math.sin((x-z)*.014)*Math.cos((x+z)*.011)*5-48,d=Math.hypot(x,z),t=Math.max(0,Math.min(1,(d-1100)/1200)),wild=t*t*(3-2*t),ridge=Math.pow(Math.abs(Math.sin(x*.0027)+Math.cos(z*.0034))*.5,2.25)*150+Math.pow(Math.abs(Math.sin((x-z)*.0041)),3)*58;return base+wild*ridge}
let tempestTerrain=false;const terrainHeightBase=terrainHeight;terrainHeight=function(x,z){if(tempestTerrain)return-54+Math.sin(x*.012+z*.004)*2.8+Math.cos(z*.016-x*.003)*2.1+Math.sin((x+z)*.028)*.65;return terrainHeightBase(x,z)};
const size=6400,seg=200,ggeo=new THREE.PlaneGeometry(size,size,seg,seg);ggeo.rotateX(-Math.PI/2);const gp=ggeo.attributes.position,baseXZ=new Float32Array(gp.count*2),gc=new Float32Array(gp.count*3);for(let i=0;i<gp.count;i++){baseXZ[i*2]=gp.getX(i);baseXZ[i*2+1]=gp.getZ(i)}ggeo.setAttribute('color',new THREE.BufferAttribute(gc,3));const c1=new THREE.Color(0x43282d),c2=new THREE.Color(0x8f4639),c3=new THREE.Color(0xc86a43),c4=new THREE.Color(0xf3c282),cc=new THREE.Color();let tcx=0,tcz=0;const ground=new THREE.Mesh(ggeo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.98}));scene.add(ground);function rebuildTerrain(cx,cz){tcx=cx;tcz=cz;for(let i=0;i<gp.count;i++){const lx=baseXZ[i*2],lz=baseXZ[i*2+1],x=lx+cx,z=lz+cz,y=terrainHeight(x,z);gp.setXYZ(i,lx,y,lz);const n=THREE.MathUtils.clamp((y+90)/132,0,1);cc.copy(c1).lerp(c2,Math.min(1,n*1.45));if(n>.42)cc.lerp(c3,(n-.42)*1.55);if(n>.72)cc.lerp(c4,(n-.72)*2.25);gc[i*3]=cc.r;gc[i*3+1]=cc.g;gc[i*3+2]=cc.b}gp.needsUpdate=true;ggeo.attributes.color.needsUpdate=true;ggeo.computeVertexNormals();ground.position.set(cx,0,cz)}rebuildTerrain(0,0);
const worldUp=new THREE.Vector3(0,1,0),tmpF=new THREE.Vector3(),tmpR=new THREE.Vector3(),CITY_RADIUS=620,MOUNTAIN_START=900,rockMat=new THREE.MeshStandardMaterial({color:0x5a3433,roughness:1}),sandMat=new THREE.MeshStandardMaterial({color:0xb47756,roughness:.92}),cityDarkMat=new THREE.MeshStandardMaterial({color:0x70463d,roughness:.82}),cityGlassMat=new THREE.MeshStandardMaterial({color:0x29343b,roughness:.24,metalness:.5}),peakDarkMat=new THREE.MeshStandardMaterial({color:0x3b252a,roughness:.96,metalness:.02,flatShading:true}),peakMat=new THREE.MeshStandardMaterial({color:0x744036,roughness:.94,metalness:.02,flatShading:true}),peakLightMat=new THREE.MeshStandardMaterial({color:0xc27b52,roughness:.88,metalness:.03,flatShading:true}),farRidgeMat=new THREE.MeshStandardMaterial({color:0x76514d,roughness:1,flatShading:true}),scenery=[],distantRidges=[];function heading(){tmpF.set(0,0,-1).applyQuaternion(ship.quaternion);tmpF.y=0;return tmpF.lengthSq()>.001?tmpF.normalize():tmpF.set(0,0,-1)}function aroundPoint(m,minR,maxR,avoidLane=false){const f=heading().clone(),r=tmpR.crossVectors(f,worldUp).normalize();for(let tries=0;tries<12;tries++){const a=Math.random()*Math.PI*2,d=minR+Math.sqrt(Math.random())*(maxR-minR),dx=Math.cos(a)*d,dz=Math.sin(a)*d,along=dx*f.x+dz*f.z,side=dx*r.x+dz*r.z;if(avoidLane&&along>0&&along<1000&&Math.abs(side)<420)continue;const x=ship.position.x+dx,z=ship.position.z+dz;m.position.set(x,terrainHeight(x,z)+m.userData.raise,z);return}const side=(Math.random()<.5?-1:1)*minR*.9,x=ship.position.x-f.x*minR+r.x*side,z=ship.position.z-f.z*minR+r.z*side;m.position.set(x,terrainHeight(x,z)+m.userData.raise,z)}function place(m,initial=false,alpine=false){const alpineMode=initial?alpine:!!worldIndex;if(m.userData.city){if(initial){m.visible=!alpine;if(alpine){m.position.set(99999,-99999,99999);return}const a=Math.random()*Math.PI*2,d=80+Math.sqrt(Math.random())*CITY_RADIUS,x=Math.cos(a)*d,z=Math.sin(a)*d;m.position.set(x,terrainHeight(x,z)+m.userData.raise,z);return}const cityActive=!worldIndex;m.visible=cityActive;if(!cityActive)return;aroundPoint(m,320,1180,false);return}m.visible=true;if(m.userData.mountain){aroundPoint(m,alpineMode?680:820,alpineMode?1550:1700,true);return}aroundPoint(m,initial?180:260,alpineMode?1380:1550,false)}for(let i=0;i<135;i++){const h=5+Math.random()*26,sx=4+Math.random()*8,sz=4+Math.random()*7,m=new THREE.Mesh(new THREE.DodecahedronGeometry(1),rockMat);m.scale.set(sx,h,sz);m.userData.raise=h*.8;m.userData.collisionR=Math.max(sx,sz)+3;m.userData.collisionH=h*.9;scene.add(m);scenery.push(m)}function makeCityTower(){const g=new THREE.Group(),h=10+Math.random()*30,w=10+Math.random()*25,d=10+Math.random()*24,body=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),sandMat);g.add(body);if(Math.random()>.2){const ch=2+Math.random()*7,cap=new THREE.Mesh(new THREE.BoxGeometry(w*(.5+Math.random()*.22),ch,d*(.5+Math.random()*.22)),cityDarkMat);cap.position.y=h/2+ch/2;g.add(cap)}if(Math.random()>.34){const band=new THREE.Mesh(new THREE.BoxGeometry(w*1.015,.65,d*1.015),cityGlassMat);band.position.y=(Math.random()-.15)*h*.3;g.add(band)}g.userData.raise=h/2;g.userData.collisionR=Math.hypot(w,d)*.42+2;g.userData.collisionH=h*.52;g.userData.city=true;return g}for(let i=0;i<70;i++){const m=makeCityTower();scene.add(m);scenery.push(m)}for(let i=0;i<20;i++){const h=35+Math.random()*55,top=18+Math.random()*20,bottom=32+Math.random()*35,m=new THREE.Mesh(new THREE.CylinderGeometry(top,bottom,h,7),rockMat);m.scale.z=.6+Math.random()*.8;m.userData.raise=h/2;m.userData.collisionR=bottom*Math.max(1,m.scale.z)*.78;m.userData.collisionH=h*.52;scene.add(m);scenery.push(m)}function crag(){const g=new THREE.ConeGeometry(1,1,7,5),p=g.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i)+.5,weather=.82+Math.random()*.32+(1-y)*.09;p.setX(i,p.getX(i)*weather);p.setZ(i,p.getZ(i)*(.78+Math.random()*.42));p.setY(i,p.getY(i)+(Math.random()-.5)*.06)}p.needsUpdate=true;g.computeVertexNormals();return g}function makeMountain(){const g=new THREE.Group(),h=150+Math.random()*170,b=82+Math.random()*85,axis=Math.random()*Math.PI,ridgeX=Math.cos(axis),ridgeZ=Math.sin(axis);for(let j=0;j<6;j++){const main=j===2,ch=h*(main?1:.38+Math.random()*.4),cb=b*(main?.68:.3+Math.random()*.25),mat=main?peakLightMat:j===1||j===3?peakMat:peakDarkMat,m=new THREE.Mesh(crag(),mat),along=(j-2.5)*b*.13,cross=(Math.random()-.5)*b*.18;m.scale.set(cb,ch,cb*(.58+Math.random()*.42));m.position.set(ridgeX*along-ridgeZ*cross,(ch-h)/2,ridgeZ*along+ridgeX*cross);m.rotation.y=axis+(Math.random()-.5)*.45;g.add(m)}g.userData.raise=h/2;g.userData.collisionR=b*1.05;g.userData.collisionH=h*.5;g.userData.mountain=true;return g}for(let i=0;i<34;i++){const m=makeMountain();scene.add(m);scenery.push(m)}function makeDistantRidge(){const g=new THREE.Group(),baseH=190+Math.random()*190;for(let j=0;j<5;j++){const h=baseH*(.55+Math.random()*.65),w=90+Math.random()*115,m=new THREE.Mesh(new THREE.ConeGeometry(1,1,6,2),farRidgeMat);m.scale.set(w,h,w*(.48+Math.random()*.35));m.position.set((j-2)*92+(Math.random()-.5)*45,(h-baseH)/2,(Math.random()-.5)*65);m.rotation.y=Math.random()*Math.PI;g.add(m)}g.userData.raise=baseH/2;return g}for(let i=0;i<16;i++){const m=makeDistantRidge();scene.add(m);distantRidges.push(m)}function positionDistantRidges(cx,cz){const n=distantRidges.length;for(let i=0;i<n;i++){const a=i/n*Math.PI*2+(i%3)*.08,r=1650+(i%4)*155,x=cx+Math.cos(a)*r,z=cz+Math.sin(a)*r,m=distantRidges[i];m.position.set(x,terrainHeight(x,z)+m.userData.raise-35,z);m.rotation.y=-a+Math.PI/2+(i%2?-.16:.14)}}positionDistantRidges(0,0);
const snowGeo=new THREE.BufferGeometry(),snowPos=new Float32Array(1560);for(let i=0;i<snowPos.length;i+=3){snowPos[i]=(Math.random()-.5)*1100;snowPos[i+1]=(Math.random()-.5)*360;snowPos[i+2]=(Math.random()-.5)*1100}snowGeo.setAttribute('position',new THREE.BufferAttribute(snowPos,3));const snow=new THREE.Points(snowGeo,new THREE.PointsMaterial({color:0xffffff,size:1.15,transparent:true,opacity:.72,depthWrite:false}));snow.visible=false;scene.add(snow);
let snowStamp=performance.now();function updateAlpineSnow(){const now=performance.now(),dt=Math.min((now-snowStamp)/1000,.04);snowStamp=now;const rush=58+speed*.52+burner*34;for(let i=0;i<snowPos.length;i+=3){snowPos[i]+=dt*10;snowPos[i+1]-=dt*(17+burner*5);snowPos[i+2]+=dt*rush;if(snowPos[i]>550)snowPos[i]-=1100;if(snowPos[i+1]<-180)snowPos[i+1]+=360;if(snowPos[i+2]>90)snowPos[i+2]-=1100}snowGeo.attributes.position.needsUpdate=true;snow.position.copy(camera.position);snow.quaternion.copy(camera.quaternion);snow.material.opacity=.6+burner*.18;snow.material.size=1.05+burner*.35}
const precipitationBase=updateAlpineSnow;updateAlpineSnow=function(){precipitationBase();if(worldIndex===2){snow.material.size=.42+burner*.1;snow.material.opacity=.82}};
const speedCount=72,speedGeo=new THREE.BufferGeometry(),speedPos=new Float32Array(speedCount*6);function resetSpeedStreak(i,deep=false){const o=i*6,a=Math.random()*Math.PI*2,r=18+Math.sqrt(Math.random())*58,x=Math.cos(a)*r,y=Math.sin(a)*r,z=-(deep?20+Math.random()*195:190+Math.random()*35),len=3+Math.random()*8;speedPos[o]=speedPos[o+3]=x;speedPos[o+1]=speedPos[o+4]=y;speedPos[o+2]=z;speedPos[o+5]=z-len}for(let i=0;i<speedCount;i++)resetSpeedStreak(i,true);speedGeo.setAttribute('position',new THREE.BufferAttribute(speedPos,3));const speedMat=new THREE.LineBasicMaterial({color:0xffe6b8,transparent:true,opacity:.05,depthWrite:false,fog:false,blending:THREE.AdditiveBlending}),speedField=new THREE.LineSegments(speedGeo,speedMat);speedField.frustumCulled=false;scene.add(speedField);function updateSpeedFX(dt){const thrust=THREE.MathUtils.clamp((speed-CRUISE_SPEED)/(TURBO_SPEED-CRUISE_SPEED),0,1),travel=(70+speed*.58+thrust*145)*dt;for(let i=0;i<speedCount;i++){const o=i*6;speedPos[o+2]+=travel;speedPos[o+5]+=travel;if(speedPos[o+5]>-6)resetSpeedStreak(i)}speedGeo.attributes.position.needsUpdate=true;speedMat.opacity=.045+thrust*.26+burner*.045;speedField.position.copy(camera.position);speedField.quaternion.copy(camera.quaternion)}
function plate(points,t=.28){const n=points.length,v=[],idx=[];for(const y of[-t/2,t/2])for(const p of points)v.push(p[0],y,p[1]);for(let i=1;i<n-1;i++)idx.push(n,n+i,n+i+1,0,i+1,i);for(let i=0;i<n;i++){const j=(i+1)%n;idx.push(i,j,n+j,i,n+j,n+i)}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setIndex(idx);g.computeVertexNormals();return g}
function makeShip(enemy=false){const g=new THREE.Group(),hull=new THREE.MeshStandardMaterial({color:enemy?0x11161c:0x242a2f,roughness:enemy?.32:.24,metalness:enemy?.55:.78}),wing=new THREE.MeshStandardMaterial({color:enemy?0x1d252d:0x4c555a,roughness:enemy?.43:.3,metalness:enemy?.4:.65}),pts=enemy?[[-.5,-3],[-4,.6],[-3,2],[0,1.1],[3,2],[4,.6],[.5,-3]]:[[-.8,-3.5],[-3,-1.6],[-8.5,.5],[-7.5,3],[-3.2,2.2],[0,1.2],[3.2,2.2],[7.5,3],[8.5,.5],[3,-1.6],[.8,-3.5]];g.add(new THREE.Mesh(plate(pts),wing));const body=new THREE.Mesh(new THREE.CylinderGeometry(enemy?.7:1.05,enemy?1:1.4,enemy?6.5:9,8),hull);body.rotation.x=Math.PI/2;g.add(body);const nose=new THREE.Mesh(new THREE.ConeGeometry(enemy?.75:1.1,enemy?3:4,8),hull);nose.rotation.x=-Math.PI/2;nose.position.z=enemy?-4.6:-6.2;g.add(nose);const canopy=new THREE.Mesh(new THREE.SphereGeometry(enemy?.6:.9,12,8),new THREE.MeshStandardMaterial({color:enemy?0x071117:0x03131d,metalness:enemy?.8:.92,roughness:enemy?.1:.06}));canopy.scale.set(.8,.42,1.6);canopy.position.set(0,.72,enemy?-1.7:-2.1);g.add(canopy);g.userData.plumes=[];g.userData.engines=[];if(!enemy){for(const x of[-2.6,2.6]){const fin=new THREE.Mesh(new THREE.BoxGeometry(.22,1.55,2.45),wing);fin.position.set(x,.72,2);fin.rotation.z=x<0?.12:-.12;g.add(fin)}const spine=new THREE.Mesh(new THREE.BoxGeometry(.72,.22,4.6),hull);spine.position.set(0,.36,.35);g.add(spine)}const xs=enemy?[-1.35,1.35]:[-5,-1.7,1.7,5];if(enemy)g.userData.hitMats=[hull,wing];for(const x of xs){const e=new THREE.Mesh(new THREE.SphereGeometry(enemy?.25:.38,8,6),new THREE.MeshBasicMaterial({color:enemy?0x6dd8ff:0xff9a43,transparent:!enemy,opacity:enemy?1:.9,blending:enemy?THREE.NormalBlending:THREE.AdditiveBlending,depthWrite:enemy}));e.position.set(x,0,3.35);g.add(e);if(!enemy){g.userData.engines.push(e);const p=new THREE.Mesh(new THREE.ConeGeometry(.34,3.4,8),new THREE.MeshBasicMaterial({color:0xff8a3b,transparent:true,opacity:.76,blending:THREE.AdditiveBlending,depthWrite:false}));p.rotation.x=-Math.PI/2;p.position.set(x,0,4.9);g.add(p);g.userData.plumes.push(p)}}return g}
const ship=makeShip(),enemy=makeShip(true);scene.add(ship,enemy);for(const m of scenery)place(m,true);
function updateWorld(){if(worldIndex){snow.position.copy(ship.position);snow.rotation.x+=.00015;snow.rotation.y+=.0003}if(Math.abs(ship.position.x-tcx)>620||Math.abs(ship.position.z-tcz)>620){const nx=Math.round(ship.position.x/620)*620,nz=Math.round(ship.position.z/620)*620;rebuildTerrain(nx,nz);positionDistantRidges(nx,nz)}const cityActive=!worldIndex;for(const m of scenery){const dx=m.position.x-ship.position.x,dz=m.position.z-ship.position.z,d2=dx*dx+dz*dz;if(m.userData.city){if(!cityActive){m.visible=false;continue}m.visible=true;if(d2>1250*1250)place(m);continue}if(d2>1750*1750)place(m)}if(worldIndex===2){const now=performance.now();if(now>tempestFlashAt){tempestFlashAt=now+3200+Math.random()*6200;sun.intensity=13;flashScreen(.16);chirp(48,.22,.035);setTimeout(()=>{if(worldIndex===2)sun.intensity=3.1},95)}}}
const hud=document.getElementById('hud'),capture=document.getElementById('capture'),reticle=document.getElementById('reticle'),targetUI=document.getElementById('target'),flash=document.getElementById('flash'),crashUI=document.getElementById('crash'),completeUI=document.getElementById('complete');
function flashScreen(v=.16){flash.style.transition='none';flash.style.opacity=v;requestAnimationFrame(()=>{flash.style.transition='opacity .18s';flash.style.opacity='0'})}function confirmHit(lethal=false){const base=lockState===2?.82:1,peak=lethal?1.38:1.22;reticle.animate([{transform:`translate(-50%,-50%) scale(${base})`,filter:'brightness(1)'},{transform:`translate(-50%,-50%) scale(${base*peak})`,filter:'brightness(2.8) drop-shadow(0 0 8px #fff)'},{transform:`translate(-50%,-50%) scale(${base})`,filter:'brightness(1)'}],{duration:lethal?170:105,easing:'ease-out'})}function formatTime(t){const m=Math.floor(t/60),s=t-m*60;return`${String(m).padStart(2,'0')}:${s.toFixed(1).padStart(4,'0')}`}function loadBest(){try{const v=parseFloat(localStorage.getItem('emberwingBest'));return Number.isFinite(v)?v:Infinity}catch{return Infinity}}function saveBest(t){try{localStorage.setItem('emberwingBest',String(t))}catch{}}function gradeFor(t){return t<145?'S':t<190?'A':t<250?'B':'C'}
const FEET_PER_UNIT=6,MISSION_KILLS=3,CRUISE_SPEED=195,TURBO_SPEED=240;let worldIndex=0,worldTravel=0,speed=CRUISE_SPEED,burner=0,pitchRate=0,rollRate=0,crashed=false,missionComplete=false,missionCompleteTimer=0,kills=0,enemyAlive=true,firstTarget=true,enemyTime=0,enemyVel=new THREE.Vector3(),lastEnemy=new THREE.Vector3(),enemyCourse=new THREE.Vector3(0,0,-1),respawn=0,seeker=false,lockState=0,lockTimer=0,lastLock=0,missile=null,missileRearm=0,audioCtx=null,lockOsc=null,lockGain=null,pulseClock=0,rangeFeet=0,displayRangeFeet=0,closureFps=0,lastRangeWorld=0,enemyHP=3,enemyMaxHP=3,gunClock=0,gunKick=0,gunSalvo=0,lastGunHit=-1,speedFXClock=0,hitKick=0,smokeClock=0,dangerCooldown=0,groundNear=false,obstacleNear=false,enemyNear=false,camBank=0,camTargetBias=0,camClosureFov=0,propulsionLatch=false,lastForwardTap=0,turboBurst=0,missionElapsed=0,citySplit=0,alpineSplit=0,finalTime=0,bestTime=loadBest(),enemyRole='ROOKIE',killSlow=0,enemyAttackState=0,enemyAttackTimer=0,enemyBurstClock=0,enemyBurstShots=0,enemyTailTimer=0,enemyCounter=0,enemyManeuverCooldown=0,enemyReaimTimer=0,enemyLockReacted=false,playerHP=3,playerInvuln=0,hostileNearCooldown=0,guideX=innerWidth*.5,guideY=innerHeight*.42,guideSide=1;const keys={},tracers=[],combatFX=[];
let hostileMissile=null,hostileLock=0,hostileLockStage=0,hostileLaunchDelay=0,hostileMissileCooldown=4,playerInitiativeUntil=-99,initiativeKind='';const updateWorldBase=updateWorld;updateWorld=function(){updateWorldBase();if(worldIndex)updateAlpineSnow()};const aroundPointBase=aroundPoint;aroundPoint=function(m,minR,maxR,avoidLane=false){if(!avoidLane||!worldIndex)return aroundPointBase(m,minR,maxR,avoidLane);const f=heading().clone(),r=tmpR.crossVectors(f,worldUp).normalize(),lane=210;for(let tries=0;tries<12;tries++){const a=Math.random()*Math.PI*2,d=minR+Math.sqrt(Math.random())*(maxR-minR),dx=Math.cos(a)*d,dz=Math.sin(a)*d,along=dx*f.x+dz*f.z,side=dx*r.x+dz*r.z;if(along>0&&along<1000&&Math.abs(side)<lane)continue;const x=ship.position.x+dx,z=ship.position.z+dz;m.position.set(x,terrainHeight(x,z)+m.userData.raise,z);return}const side=(Math.random()<.5?-1:1)*lane*1.35,x=ship.position.x-f.x*minR+r.x*side,z=ship.position.z-f.z*minR+r.z*side;m.position.set(x,terrainHeight(x,z)+m.userData.raise,z)}
function setWorldTheme(alpine){tempestTerrain=false;ground.material.roughness=.98;ground.material.metalness=0;alpineTerrain=alpine;worldIndex=alpine?1:0;haze.setHex(alpine?0xaec5cf:0xb8745d);scene.background=haze;scene.fog.color.copy(haze);scene.fog.density=alpine?.00112:.00094;c1.setHex(alpine?0x2e4658:0x43282d);c2.setHex(alpine?0x5f7b8c:0x8f4639);c3.setHex(alpine?0xa7bac3:0xc86a43);c4.setHex(alpine?0xf3f4ed:0xf3c282);rockMat.color.setHex(alpine?0x455b68:0x5a3433);sandMat.color.setHex(alpine?0x748995:0xb47756);cityDarkMat.color.setHex(alpine?0x526775:0x70463d);cityGlassMat.color.setHex(alpine?0x1d3442:0x29343b);peakDarkMat.color.setHex(alpine?0x334a5b:0x3b252a);peakMat.color.setHex(alpine?0x647d8d:0x744036);peakLightMat.color.setHex(alpine?0xdce5e6:0xc27b52);farRidgeMat.color.setHex(alpine?0x7892a0:0x76514d);sky.material.uniforms.top.value.setHex(alpine?0x344f67:0x20172f);sky.material.uniforms.hor.value.setHex(alpine?0x91aebb:0xbb684f);sky.material.uniforms.low.value.setHex(alpine?0xe6eef1:0xf2aa68);sky.material.uniforms.sunDir.value.set(alpine?-.46:-.58,alpine?.22:.17,alpine?-.86:-.79).normalize();sky.material.uniforms.sunCol.value.setHex(alpine?0xffe6b8:0xffd19b);hemi.color.setHex(alpine?0xe8f5ff:0xffd6bd);hemi.groundColor.setHex(alpine?0x263a4a:0x241a22);hemi.intensity=alpine?2.05:1.85;sun.color.setHex(alpine?0xffdfae:0xffbd76);sun.intensity=alpine?5.7:6.4;snow.material.color.setHex(0xffffff);snow.visible=alpine;if(alpine)snowStamp=performance.now();speedMat.color.setHex(alpine?0xffffff:0xffe6b8);;;document.body.classList.toggle('alpine',alpine)}
const setWorldThemeIdentity=setWorldTheme;setWorldTheme=function(alpine){setWorldThemeIdentity(alpine);;}
function audio(){if(!audioCtx){audioCtx=new (window.AudioContext||window.webkitAudioContext)();lockOsc=audioCtx.createOscillator();lockGain=audioCtx.createGain();lockOsc.frequency.value=980;lockGain.gain.value=0;lockOsc.connect(lockGain).connect(audioCtx.destination);lockOsc.start()}if(audioCtx.state==='suspended')audioCtx.resume()}function chirp(freq=700,dur=.055,gain=.032,delay=0){if(!audioCtx||audioCtx.state!=='running')return;const o=audioCtx.createOscillator(),g=audioCtx.createGain(),t=audioCtx.currentTime+delay;o.type='square';o.frequency.value=freq;g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(gain,t+.006);g.gain.exponentialRampToValueAtTime(.0001,t+dur);o.connect(g).connect(audioCtx.destination);o.start(t);o.stop(t+dur+.02)}function silence(){pulseClock=0;if(lockGain&&audioCtx)lockGain.gain.setTargetAtTime(0,audioCtx.currentTime,.02)}function setSeeker(on){seeker=on;lockState=lockTimer=lastLock=0;enemyLockReacted=false;silence();if(on){chirp(540,.05,.035);chirp(760,.07,.032,.055);announce('TRACK REQUEST')}else{chirp(430,.065,.025);if(!missile)announce('TRACK COLD')}}
function dangerPulse(kind,strength=.45){if(dangerCooldown>0)return;dangerCooldown=kind==='enemy'?.48:.26;hitKick=Math.max(hitKick,strength);flashScreen(.02+strength*.025);if(kind==='enemy'){chirp(118,.075,.032);chirp(920,.04,.022,.012)}else if(kind==='ground'){chirp(72,.085,.022);chirp(360,.055,.016,.014)}else{chirp(92,.075,.027);chirp(610,.045,.019,.01)}}
function updateDanger(dt){dangerCooldown=Math.max(0,dangerCooldown-dt);if(crashed||missionComplete||missionCompleteTimer>0)return;const alt=ship.position.y-terrainHeight(ship.position.x,ship.position.z),low=alt<18&&speed>130;if(low&&!groundNear)dangerPulse('ground',.38);groundNear=low?true:alt<28&&groundNear;let closeObstacle=false;for(const m of scenery){if(!m.visible)continue;const dx=ship.position.x-m.position.x,dz=m.position.z-ship.position.z,r=m.userData.collisionR||0,gap=Math.hypot(dx,dz)-r,vertical=Math.abs(ship.position.y-m.position.y)<(m.userData.collisionH||8)+18;if(vertical&&gap>1.5&&gap<20){closeObstacle=true;break}}if(closeObstacle&&!obstacleNear)dangerPulse('obstacle',.52);obstacleNear=closeObstacle;const eclose=enemyAlive&&enemy.position.distanceTo(ship.position)<30;if(eclose&&!enemyNear)dangerPulse('enemy',.68);enemyNear=eclose}
function crashNow(reason='TERRAIN IMPACT'){if(crashed)return;crashed=true;camTargetBias=camClosureFov=0;cancelEnemyAttack(99);silence();crashUI.innerHTML=`FLIGHT TERMINATED<small>${reason}<br>PRESS R TO REINITIALIZE</small>`;crashUI.style.display='grid';flashScreen(.45)}
function flashEnemyHit(){for(const m of enemy.userData.hitMats||[]){m.emissive.setHex(0xffffff);m.emissiveIntensity=2.8}setTimeout(()=>{for(const m of enemy.userData.hitMats||[]){m.emissive.setHex(0x000000);m.emissiveIntensity=1}},44)}
function spawnImpactFX(pos,lethal=false,sound=true){const n=lethal?14:8;for(let i=0;i<n;i++){const mesh=new THREE.Mesh(new THREE.SphereGeometry(.1+Math.random()*.14,5,4),new THREE.MeshBasicMaterial({color:i%3?0xffd4a0:0xffffff,transparent:true,opacity:1,blending:THREE.AdditiveBlending,depthWrite:false}));mesh.position.copy(pos).add(new THREE.Vector3((Math.random()-.5)*3,(Math.random()-.5)*2.2,(Math.random()-.5)*3));scene.add(mesh);const v=new THREE.Vector3(Math.random()-.5,Math.random()-.15,Math.random()-.5).normalize().multiplyScalar(14+Math.random()*24).addScaledVector(enemyVel,.08),life=lethal?.34:.23;combatFX.push({mesh,v,life,maxLife:life,smoke:false})}flashEnemyHit();confirmHit(lethal);hitKick=Math.min(1,hitKick+(lethal?.78:.38));if(sound){chirp(820,.018,.025);chirp(126,.058,.04,.003)}}
function spawnDamageSmoke(){const mesh=new THREE.Mesh(new THREE.SphereGeometry(.78+Math.random()*.42,7,5),new THREE.MeshBasicMaterial({color:worldIndex?0x26343d:0x291d1b,transparent:true,opacity:.32,depthWrite:false}));mesh.position.copy(enemy.position).add(new THREE.Vector3((Math.random()-.5)*2.4,(Math.random()-.5)*1.5,(Math.random()-.5)*2.4));scene.add(mesh);const v=enemyVel.clone().multiplyScalar(.16).add(new THREE.Vector3((Math.random()-.5)*2.5,3+Math.random()*3,(Math.random()-.5)*2.5)),life=.78+Math.random()*.22;combatFX.push({mesh,v,life,maxLife:life,smoke:true,baseOpacity:.32,grow:1.15})}
function spawnKillDebris(pos,velocity){for(let i=0;i<4;i++){const mesh=new THREE.Mesh(new THREE.BoxGeometry(.7+Math.random()*1.2,.18+Math.random()*.35,1.1+Math.random()*1.8),new THREE.MeshStandardMaterial({color:i%2?0x1a2025:0x34383c,roughness:.5,metalness:.55}));mesh.position.copy(pos).add(new THREE.Vector3((Math.random()-.5)*3,(Math.random()-.5)*2,(Math.random()-.5)*3));mesh.rotation.set(Math.random()*Math.PI,Math.random()*Math.PI,Math.random()*Math.PI);scene.add(mesh);const v=velocity.clone().multiplyScalar(.72+Math.random()*.18).add(new THREE.Vector3((Math.random()-.5)*30,4+Math.random()*18,(Math.random()-.5)*30)),life=1.5+Math.random()*.65;combatFX.push({mesh,v,life,maxLife:life,debris:true,spin:new THREE.Vector3((Math.random()-.5)*9,(Math.random()-.5)*10,(Math.random()-.5)*9)})}for(let i=0;i<5;i++){const mesh=new THREE.Mesh(new THREE.SphereGeometry(1.2+Math.random()*.75,7,5),new THREE.MeshBasicMaterial({color:worldIndex?0x202c33:0x241917,transparent:true,opacity:.38,depthWrite:false}));mesh.position.copy(pos).add(new THREE.Vector3((Math.random()-.5)*4,(Math.random()-.5)*3,(Math.random()-.5)*4));scene.add(mesh);const v=velocity.clone().multiplyScalar(.18).add(new THREE.Vector3((Math.random()-.5)*4,2+Math.random()*4,(Math.random()-.5)*4)),life=1.35+Math.random()*.65;combatFX.push({mesh,v,life,maxLife:life,smoke:true,baseOpacity:.38,grow:.72})}}
function spawnMissileTrail(pos,velocity){const mesh=new THREE.Mesh(new THREE.SphereGeometry(.52+Math.random()*.28,6,4),new THREE.MeshBasicMaterial({color:worldIndex?0xe8f1f3:0xd9b08b,transparent:true,opacity:.23,depthWrite:false}));mesh.position.copy(pos).add(new THREE.Vector3((Math.random()-.5)*.35,(Math.random()-.5)*.35,(Math.random()-.5)*.35));scene.add(mesh);const v=velocity.clone().multiplyScalar(.08).add(new THREE.Vector3((Math.random()-.5)*.5,.3+Math.random()*.8,(Math.random()-.5)*.5)),life=.95+Math.random()*.25;combatFX.push({mesh,v,life,maxLife:life,smoke:true,baseOpacity:.23,grow:.8})}
function updateCombatFX(dt){smokeClock-=dt;if(enemyAlive&&enemyHP<enemyMaxHP&&enemyHP/enemyMaxHP<=.7&&smokeClock<=0){spawnDamageSmoke();smokeClock=enemyHP/enemyMaxHP<=.4?.055:.095}for(let i=combatFX.length-1;i>=0;i--){const fx=combatFX[i];fx.life-=dt;fx.mesh.position.addScaledVector(fx.v,dt);if(fx.smoke){const k=1+dt*(fx.grow||1.15);fx.mesh.scale.multiplyScalar(k);fx.mesh.material.opacity=(fx.baseOpacity??.32)*THREE.MathUtils.clamp(fx.life/fx.maxLife,0,1);fx.v.multiplyScalar(Math.exp(-dt*1.25));fx.v.y+=dt*2.3}else if(fx.debris){fx.v.y-=18*dt;fx.mesh.rotation.x+=fx.spin.x*dt;fx.mesh.rotation.y+=fx.spin.y*dt;fx.mesh.rotation.z+=fx.spin.z*dt}else{fx.v.y-=16*dt;fx.mesh.material.opacity=THREE.MathUtils.clamp(fx.life/fx.maxLife,0,1)}if(fx.life<=0){scene.remove(fx.mesh);fx.mesh.geometry.dispose();fx.mesh.material.dispose();combatFX.splice(i,1)}}}
function removeMissile(){if(!missile)return;missile.mesh.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){if(Array.isArray(o.material))for(const m of o.material)m.dispose();else o.material.dispose()}});scene.remove(missile.mesh);missile=null}
function spawnEnemy(first=false){firstTarget=first&&kills===0;const roles=worldIndex===2?['SKIMMER','CLIMBER','ACE']:worldIndex?['SKIMMER','CLIMBER','ACE']:['ROOKIE','SKIMMER','CLIMBER'];enemyRole=roles[Math.min(kills,2)];enemyAlive=true;enemy.visible=true;enemyTime=0;enemyHP=firstTarget?3:5;enemyMaxHP=enemyHP;smokeClock=0;for(const m of enemy.userData.hitMats||[]){m.emissive.setHex(0x000000);m.emissiveIntensity=1}const f=heading().clone(),r=new THREE.Vector3().crossVectors(f,worldUp).normalize(),dist=firstTarget?165:enemyRole==='ACE'?250:220+kills*15,side=firstTarget?12:(Math.random()>.5?1:-1)*(enemyRole==='SKIMMER'?135:enemyRole==='ACE'?150:105);enemy.position.copy(ship.position).addScaledVector(f,dist).addScaledVector(r,side);enemy.position.y=Math.max(ship.position.y+8,terrainHeight(enemy.position.x,enemy.position.z)+(worldIndex?62:48));enemyCourse.copy(f);enemy.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,-1),enemyCourse);lastEnemy.copy(enemy.position);lastRangeWorld=enemy.position.distanceTo(ship.position);rangeFeet=displayRangeFeet=lastRangeWorld*FEET_PER_UNIT;closureFps=0;enemyTailTimer=enemyCounter=enemyManeuverCooldown=enemyReaimTimer=0;enemyLockReacted=false;resetEnemyAttack(enemyRole==='ACE'?1.05:enemyRole==='CLIMBER'?1.45:99);announce(firstTarget&&!worldIndex?'BANDIT AHEAD':`${enemyRole} INBOUND`)}
const spawnEnemyBase=spawnEnemy;function enemySpawnClear(p){if(p.y<terrainHeight(p.x,p.z)+28)return false;for(const m of scenery){if(!m.visible)continue;const dx=p.x-m.position.x,dz=p.z-m.position.z,r=(m.userData.collisionR||8)+24;if(dx*dx+dz*dz<r*r&&Math.abs(p.y-m.position.y)<(m.userData.collisionH||8)+18)return false}return true}spawnEnemy=function(first=false){spawnEnemyBase(first);if(enemySpawnClear(enemy.position))return;const f=heading().clone(),r=new THREE.Vector3().crossVectors(f,worldUp).normalize(),clearance=enemyRole==='SKIMMER'?(worldIndex?50:40):enemyRole==='CLIMBER'?(worldIndex?108:88):enemyRole==='ACE'?(worldIndex?82:68):(worldIndex?68:54),baseDist=firstTarget?165:enemyRole==='ACE'?250:220+kills*15;for(let i=0;i<16;i++){const dist=baseDist+(i%4)*14-(i<4?0:8),side=(i%2?-1:1)*((firstTarget?12:(enemyRole==='SKIMMER'?135:enemyRole==='ACE'?150:105))+Math.floor(i/2)*16),candidate=ship.position.clone().addScaledVector(f,dist).addScaledVector(r,side);candidate.y=Math.max(ship.position.y+8,terrainHeight(candidate.x,candidate.z)+clearance);if(!enemySpawnClear(candidate))continue;enemy.position.copy(candidate);lastEnemy.copy(candidate);lastRangeWorld=candidate.distanceTo(ship.position);rangeFeet=displayRangeFeet=lastRangeWorld*FEET_PER_UNIT;closureFps=0;return}function liftAboveObstacles(p){let y=Math.max(p.y,terrainHeight(p.x,p.z)+clearance);for(const m of scenery){if(!m.visible)continue;const dx=p.x-m.position.x,dz=p.z-m.position.z,rad=(m.userData.collisionR||8)+24;if(dx*dx+dz*dz<rad*rad)y=Math.max(y,m.position.y+(m.userData.collisionH||8)+18)}p.y=y;return p}const tryPlace=p=>{if(!enemySpawnClear(p))return false;enemy.position.copy(p);lastEnemy.copy(p);lastRangeWorld=p.distanceTo(ship.position);rangeFeet=displayRangeFeet=lastRangeWorld*FEET_PER_UNIT;closureFps=0;return true};const primary=liftAboveObstacles(ship.position.clone().addScaledVector(f,baseDist));if(tryPlace(primary))return;for(let i=1;i<=12;i++){for(const sign of[1,-1]){const p=liftAboveObstacles(ship.position.clone().addScaledVector(f,baseDist).addScaledVector(r,sign*(40+i*28)));if(tryPlace(p))return}}for(let i=1;i<=10;i++){for(const sign of[1,-1]){const p=liftAboveObstacles(ship.position.clone().addScaledVector(f,baseDist+60+i*20).addScaledVector(r,sign*(120+i*35)));if(tryPlace(p))return}}}
function geometry(){if(!enemyAlive)return{state:0,hard:false,onscreen:false,dist:0,d:999,trackR:0};const dist=enemy.position.distanceTo(ship.position),p=enemy.position.clone().project(camera),onscreen=p.z>-1&&p.z<1&&Math.abs(p.x)<1.1&&Math.abs(p.y)<1.1;if(!onscreen||dist>1100)return{state:0,hard:false,onscreen:false,dist,d:999,trackR:0};const sx=(p.x*.5+.5)*innerWidth,sy=(-p.y*.5+.5)*innerHeight,rx=innerWidth*.5,ry=innerHeight*.42,d=Math.hypot(sx-rx,sy-ry),v=Math.min(innerWidth,innerHeight),trackR=v*(firstTarget?.39:.34),lockR=v*(firstTarget?.31:.27);return{state:d<trackR?1:0,hard:d<lockR,onscreen,dist,d,trackR}}
function makeTracer(side,salvo){const localMuzzle=new THREE.Vector3(side*4.8,-.13,-2.5),forward=new THREE.Vector3(0,0,-1).applyQuaternion(ship.quaternion).normalize(),start=ship.position.clone().add(localMuzzle.clone().applyQuaternion(ship.quaternion)),dir=forward.clone();if(enemyAlive){const range=start.distanceTo(enemy.position),lead=enemy.position.clone().addScaledVector(enemyVel,range/640*.55),assisted=lead.sub(start).normalize();if(range<300&&forward.angleTo(assisted)<.11)dir.lerp(assisted,.34).normalize()}const material=new THREE.MeshBasicMaterial({color:0xffe3a0,transparent:true,opacity:1,blending:THREE.AdditiveBlending,depthWrite:false}),bolt=new THREE.Mesh(new THREE.SphereGeometry(.48,8,6),material);bolt.scale.set(.24,.24,5.2);bolt.position.copy(start);bolt.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,-1),dir);scene.add(bolt);tracers.push({mesh:bolt,velocity:dir.multiplyScalar(640+speed*.3),age:0,life:.85,salvo,friendly:true,near:false});const flare=new THREE.Mesh(new THREE.SphereGeometry(.9,8,6),new THREE.MeshBasicMaterial({color:0xffe6bd,transparent:true,opacity:1,blending:THREE.AdditiveBlending,depthWrite:false}));flare.scale.set(.32,.32,1.2);flare.position.copy(localMuzzle);ship.add(flare);setTimeout(()=>{ship.remove(flare);flare.geometry.dispose();flare.material.dispose()},48)}
function fireGun(){if(crashed||missionComplete||missionCompleteTimer>0)return;gunSalvo++;makeTracer(-1,gunSalvo);makeTracer(1,gunSalvo);gunKick=Math.min(1,gunKick+.65);flashScreen(.035);chirp(175,.035,.03);chirp(88,.05,.02,.006)}
function makeEnemyTracer(){if(!enemyAlive||crashed)return;const forward=new THREE.Vector3(0,0,-1).applyQuaternion(enemy.quaternion).normalize(),start=enemy.position.clone().addScaledVector(forward,4.8),range=start.distanceTo(ship.position),shipForward=new THREE.Vector3(0,0,-1).applyQuaternion(ship.quaternion).normalize(),lead=ship.position.clone().addScaledVector(shipForward,speed*(range/540)*.56),right=new THREE.Vector3().crossVectors(forward,worldUp).normalize(),up=new THREE.Vector3().crossVectors(right,forward).normalize(),nearBias=Math.random()<.72,sideError=nearBias?(Math.random()<.5?-1:1)*(6+Math.random()*(enemyRole==='ACE'?8:11)):(Math.random()-.5)*4,verticalError=(Math.random()-.5)*(nearBias?8:4);lead.addScaledVector(right,sideError).addScaledVector(up,verticalError);const dir=lead.sub(start).normalize(),material=new THREE.MeshBasicMaterial({color:0xff6545,transparent:true,opacity:.95,blending:THREE.AdditiveBlending,depthWrite:false}),bolt=new THREE.Mesh(new THREE.SphereGeometry(.42,8,6),material);bolt.scale.set(.55,.55,4.2);bolt.position.copy(start);bolt.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,-1),dir);scene.add(bolt);tracers.push({mesh:bolt,velocity:dir.multiplyScalar(enemyRole==='ACE'?565:530),age:0,life:1.15,salvo:0,friendly:false,near:false});chirp(146,.028,.012)}
function enemyLOS(){const a=enemy.position,b=ship.position,dx=b.x-a.x,dz=b.z-a.z,len2=dx*dx+dz*dz;for(let i=1;i<=5;i++){const t=i/6,x=THREE.MathUtils.lerp(a.x,b.x,t),y=THREE.MathUtils.lerp(a.y,b.y,t),z=THREE.MathUtils.lerp(a.z,b.z,t);if(y<terrainHeight(x,z)+10)return false}for(const m of scenery){if(!m.visible||!m.userData.collisionR)continue;const u=THREE.MathUtils.clamp(((m.position.x-a.x)*dx+(m.position.z-a.z)*dz)/Math.max(len2,.001),0,1);if(u<=.04||u>=.96)continue;const x=a.x+dx*u,z=a.z+dz*u,r=(m.userData.collisionR||0)+5;if((x-m.position.x)**2+(z-m.position.z)**2>r*r)continue;const y=THREE.MathUtils.lerp(a.y,b.y,u);if(Math.abs(y-m.position.y)<(m.userData.collisionH||8)+10)return false}return true}
function enemyFireSolution(){if(!enemyAlive||crashed||missionComplete||missionCompleteTimer>0||enemyTime<1.25||(enemyRole!=='CLIMBER'&&enemyRole!=='ACE'))return false;const toShip=ship.position.clone().sub(enemy.position),range=toShip.length();if(range<(enemyRole==='ACE'?72:82)||range>(enemyRole==='ACE'?520:440))return false;const forward=new THREE.Vector3(0,0,-1).applyQuaternion(enemy.quaternion).normalize(),aim=toShip.multiplyScalar(1/Math.max(range,.001));if(forward.dot(aim)<(enemyRole==='ACE'?.91:.94))return false;return enemyLOS()}
function resetEnemyAttack(delay=1.4){enemyAttackState=3;enemyAttackTimer=delay;enemyBurstClock=0;enemyBurstShots=0}
function cancelEnemyAttack(delay=.85){enemyAttackState=3;enemyAttackTimer=delay;enemyBurstClock=0;enemyBurstShots=0}
function hostileNearMiss(){if(hostileNearCooldown>0||crashed)return;hostileNearCooldown=.22;hitKick=Math.max(hitKick,.3);flashScreen(.035);chirp(96,.045,.025);chirp(1180,.028,.018,.006)}
function hitPlayer(damage=1){if(playerInvuln>0||crashed)return;playerHP-=damage;playerInvuln=.52;hitKick=Math.max(hitKick,damage>1?1.15:.86);flashScreen(damage>1?.42:.27);chirp(68,.12,.055);chirp(230,.085,.034,.018);if(playerHP<=0){playerHP=0;announce('AIRFRAME FAILURE');crashNow('SHOT DOWN')}else announce(playerHP===1?'AIRFRAME CRITICAL':'AIRFRAME HIT')}
function updateEnemyAttack(dt){playerInvuln=Math.max(0,playerInvuln-dt);hostileNearCooldown=Math.max(0,hostileNearCooldown-dt);const eligible=enemyAlive&&!crashed&&!missionComplete&&missionCompleteTimer<=0;if(!eligible){if(enemyAttackState===1||enemyAttackState===2)cancelEnemyAttack(1);return}if(enemyAttackState===3){enemyAttackTimer-=dt;if(enemyAttackTimer<=0)enemyAttackState=0;return}const solution=enemyFireSolution();if(enemyAttackState===0){if(solution){enemyAttackState=1;enemyAttackTimer=enemyRole==='ACE'?.42:.95;hitKick=Math.max(hitKick,.08);chirp(310,.055,.026);chirp(860,.055,.024,.16)}return}if(!solution){cancelEnemyAttack(.75);return}if(enemyAttackState===1){enemyAttackTimer-=dt;if(enemyAttackTimer<=0){enemyAttackState=2;enemyBurstClock=0;enemyBurstShots=0;chirp(1320,.04,.027)}return}if(enemyAttackState===2){enemyBurstClock-=dt;const maxShots=enemyRole==='ACE'?3:2,spacing=enemyRole==='ACE'?.095:.115;if(enemyBurstShots<maxShots&&enemyBurstClock<=0){makeEnemyTracer();enemyBurstShots++;enemyBurstClock=spacing}if(enemyBurstShots>=maxShots&&enemyBurstClock<=0){enemyAttackState=3;enemyAttackTimer=enemyRole==='ACE'?1.65:4.8}}}
const updateEnemyAttackBase=updateEnemyAttack;updateEnemyAttack=function(dt){const previousState=enemyAttackState;updateEnemyAttackBase(dt);if(previousState===0&&enemyAttackState===1)announce('BREAK — HOSTILE GUNS')}
function fireMissile(){if(crashed||missionComplete||missionCompleteTimer>0||!enemyAlive||missile||missileRearm>0||lockState!==2)return;const m=new THREE.Group(),body=new THREE.Mesh(new THREE.CylinderGeometry(.16,.2,2.4,8),new THREE.MeshStandardMaterial({color:0xe8ded0,metalness:.35,roughness:.45}));body.rotation.x=Math.PI/2;m.add(body);const flame=new THREE.Mesh(new THREE.ConeGeometry(.14,1.4,8),new THREE.MeshBasicMaterial({color:0xff7b31,transparent:true,opacity:.9}));flame.rotation.x=-Math.PI/2;flame.position.z=1.7;flame.visible=false;m.add(flame);m.position.copy(ship.position).add(new THREE.Vector3(5,-.2,-1.5).applyQuaternion(ship.quaternion));m.quaternion.copy(ship.quaternion);scene.add(m);const forward=new THREE.Vector3(0,0,-1).applyQuaternion(ship.quaternion);missile={mesh:m,flame,v:forward.multiplyScalar(speed*.9).addScaledVector(worldUp,-18),life:4.7,guided:true,age:0,trailClock:0,ignited:false,igniteAt:.09};missileRearm=1.2;announce('WEAPON FREE');chirp(175,.075,.045);chirp(62,.11,.033,.012);setSeeker(false)}
function removeHostileMissile(){if(!hostileMissile)return;hostileMissile.mesh.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){if(Array.isArray(o.material))for(const m of o.material)m.dispose();else o.material.dispose()}});scene.remove(hostileMissile.mesh);hostileMissile=null}
function resetHostileThreat(delay=4){removeHostileMissile();hostileLock=0;hostileLockStage=0;hostileLaunchDelay=0;hostileMissileCooldown=delay}
function hostileMissileBurst(pos){for(let i=0;i<12;i++){const mesh=new THREE.Mesh(new THREE.SphereGeometry(.14+Math.random()*.24,5,4),new THREE.MeshBasicMaterial({color:i%3?0xff5738:0xffffff,transparent:true,opacity:.92,blending:THREE.AdditiveBlending,depthWrite:false}));mesh.position.copy(pos).add(new THREE.Vector3((Math.random()-.5)*2.4,(Math.random()-.5)*2.4,(Math.random()-.5)*2.4));scene.add(mesh);const v=new THREE.Vector3(Math.random()-.5,Math.random()-.5,Math.random()-.5).normalize().multiplyScalar(18+Math.random()*25),life=.28+Math.random()*.18;combatFX.push({mesh,v,life,maxLife:life,smoke:false})}}
function hostileLockSolution(){if((worldIndex===0&&!mission.detected)||enemyRole!=='ACE'||!enemyAlive||crashed||missionComplete||missionCompleteTimer>0||enemyTime<.85)return false;const toShip=ship.position.clone().sub(enemy.position),range=toShip.length();if(range<115||range>760)return false;const forward=new THREE.Vector3(0,0,-1).applyQuaternion(enemy.quaternion).normalize();return forward.dot(toShip.multiplyScalar(1/Math.max(range,.001)))>.68&&enemyLOS()}
function playerBreakingLock(){const up=worldUp.clone().applyQuaternion(ship.quaternion),bank=Math.abs(Math.atan2(up.x,up.y)),pulling=keys.ArrowUp||keys.ArrowDown;return bank>.52&&(pulling||burner>.52)}
function launchHostileMissile(){const m=new THREE.Group(),body=new THREE.Mesh(new THREE.CylinderGeometry(.17,.22,2.7,8),new THREE.MeshStandardMaterial({color:0x2b3036,metalness:.55,roughness:.38})),tip=new THREE.Mesh(new THREE.ConeGeometry(.2,.7,8),new THREE.MeshBasicMaterial({color:0xff4b32})),flame=new THREE.Mesh(new THREE.ConeGeometry(.18,1.8,8),new THREE.MeshBasicMaterial({color:0xff3b24,transparent:true,opacity:.95,blending:THREE.AdditiveBlending,depthWrite:false}));body.rotation.x=Math.PI/2;tip.rotation.x=-Math.PI/2;tip.position.z=-1.7;flame.rotation.x=-Math.PI/2;flame.position.z=2.1;m.add(body,tip,flame);const forward=new THREE.Vector3(0,0,-1).applyQuaternion(enemy.quaternion).normalize();m.position.copy(enemy.position).addScaledVector(forward,5.4);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,-1),forward);scene.add(m);hostileMissile={mesh:m,v:forward.multiplyScalar(292),life:6.4,age:0,trailClock:0,warnClock:0,near:false};hostileLock=0;hostileLockStage=0;hostileLaunchDelay=0;hostileMissileCooldown=4.8;announce('MISSILE INBOUND · '+clockBearing(enemy.position)+" O'CLOCK — BREAK");flashScreen(.12);chirp(1120,.08,.045);chirp(1480,.12,.04,.09)}
function updateHostileMissileFlight(dt){const h=hostileMissile;h.life-=dt;h.age+=dt;h.trailClock-=dt;h.warnClock-=dt;if(h.warnClock<=0){chirp(980,.045,.026);h.warnClock=.38}if(h.trailClock<=0){spawnMissileTrail(h.mesh.position,h.v);h.trailClock=.035}const previous=h.mesh.position.clone(),shipForward=new THREE.Vector3(0,0,-1).applyQuaternion(ship.quaternion).normalize(),up=worldUp.clone().applyQuaternion(ship.quaternion),bank=Math.abs(Math.atan2(up.x,up.y)),hardBreak=THREE.MathUtils.clamp((bank-.58)/.38,0,1)*((keys.ArrowUp||keys.ArrowDown)?1:.25),lead=ship.position.clone().addScaledVector(shipForward,speed*.10),desired=lead.sub(h.mesh.position).normalize().multiplyScalar(348),turn=1-Math.exp(-dt*(3.35*(1-hardBreak*.52)));h.v.lerp(desired,turn);h.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,-1),h.v.clone().normalize());h.mesh.position.addScaledVector(h.v,dt);const travel=h.mesh.position.clone().sub(previous),toShip=ship.position.clone().sub(previous),u=THREE.MathUtils.clamp(toShip.dot(travel)/Math.max(travel.lengthSq(),.001),0,1),closest=previous.clone().addScaledVector(travel,u),hit=closest.distanceToSquared(ship.position)<49;if(!h.near&&!hit&&closest.distanceToSquared(ship.position)<400){h.near=true;hostileNearMiss()}let blocked=h.mesh.position.y<=terrainHeight(h.mesh.position.x,h.mesh.position.z)+1;for(const m of scenery){if(blocked||!m.visible)continue;const dx=h.mesh.position.x-m.position.x,dz=h.mesh.position.z-m.position.z,r=(m.userData.collisionR||0)+1;if(dx*dx+dz*dz<r*r&&Math.abs(h.mesh.position.y-m.position.y)<(m.userData.collisionH||8)+1)blocked=true}if(hit){const p=h.mesh.position.clone();removeHostileMissile();hostileMissileBurst(p);hitKick=Math.max(hitKick,1);flashScreen(.34);chirp(58,.15,.06);hitPlayer();return}if(blocked||h.life<=0){
 const p=h.mesh.position.clone();removeHostileMissile();hostileMissileBurst(p);
 if(enemyAlive&&enemyRole==='ACE'){
  playerInitiativeUntil=missionElapsed+2.45;initiativeKind='bandit';
  duelState('extend');duel.speed=Math.min(duel.speed,TURBO_SPEED-12);
  cancelEnemyAttack(2.6);resetHostileThreat(3.4);
  announce('BANDIT OVERSHOOT — FOX');
 }else announce(blocked?'MISSILE DEFEATED':'MISSILE EVADED');
 chirp(430,.07,.035);chirp(690,.08,.025,.06);
}}
function updateHostileThreat(dt){hostileMissileCooldown=Math.max(0,hostileMissileCooldown-dt);if(hostileMissile){if(crashed||missionComplete||missionCompleteTimer>0){removeHostileMissile();return}updateHostileMissileFlight(dt);return}const solution=hostileMissileCooldown<=0&&hostileLockSolution(),breaking=solution&&playerBreakingLock();if(!solution||breaking){if(hostileLockStage&&hostileLock>.22){announce('LOCK BROKEN');chirp(520,.06,.035);chirp(760,.07,.025,.05);hostileMissileCooldown=Math.max(hostileMissileCooldown,1.1)}hostileLock=Math.max(0,hostileLock-dt*2.5);hostileLockStage=0;hostileLaunchDelay=0;return}hostileLock=Math.min(1,hostileLock+dt/.95);if(hostileLockStage===0){hostileLockStage=1;announce('MISSILE TRACK — BANK + PULL');chirp(620,.055,.03);chirp(830,.055,.027,.12)}if(hostileLock>=1&&hostileLockStage===1){hostileLockStage=2;hostileLaunchDelay=.72;announce('MISSILE LOCK — BREAK');flashScreen(.09);chirp(1080,.07,.045);chirp(1320,.1,.04,.08)}if(hostileLockStage===2){hostileLaunchDelay-=dt;if(hostileLaunchDelay<=0)launchHostileMissile()}}
const updateEnemyAttackWithCue=updateEnemyAttack;updateEnemyAttack=function(dt){updateEnemyAttackWithCue(dt);updateHostileThreat(dt)}
function explode(){if(!enemyAlive)return;const deathPos=enemy.position.clone(),deathVel=enemyVel.clone();enemyAlive=false;enemy.visible=false;camTargetBias=camClosureFov=0;cancelEnemyAttack(.9);spawnKillDebris(deathPos,deathVel);kills++;const cleared=kills>=MISSION_KILLS;if(cleared&&worldIndex===0)citySplit=missionElapsed;if(cleared&&worldIndex===1)alpineSplit=missionElapsed-citySplit;if(cleared&&worldIndex===2)finalTime=missionElapsed;killSlow=cleared?.48:.16;hitKick=Math.max(hitKick,.92);;;announce(cleared?`THEATER CLEAR · ${formatTime(worldIndex===0?citySplit:worldIndex===1?alpineSplit:missionElapsed-citySplit-alpineSplit)}`:'CONTACT DESTROYED');flashScreen(.35);chirp(56,.13,.05);chirp(310,.07,.028,.025);for(let i=0;i<28;i++){const s=new THREE.Mesh(new THREE.SphereGeometry(.18+Math.random()*.45,5,4),new THREE.MeshBasicMaterial({color:0xff6a2a,transparent:true,opacity:.85}));s.position.copy(deathPos).add(new THREE.Vector3((Math.random()-.5)*8,(Math.random()-.5)*8,(Math.random()-.5)*8));scene.add(s);setTimeout(()=>{scene.remove(s);s.geometry.dispose();s.material.dispose()},100+Math.random()*140)}respawn=cleared?0:1.05;missionCompleteTimer=cleared?.95:0;targetUI.style.opacity='0';lockState=lockTimer=0;enemyLockReacted=false;silence()}
const explodeBase=explode;explode=function(){const aceThreat=enemyAlive&&enemyRole==='ACE';explodeBase();if(aceThreat&&!enemyAlive)resetHostileThreat(4)}
function checkObstacleCollision(){}
function clearSpawnCorridor(){const f=heading().clone(),r=new THREE.Vector3().crossVectors(f,worldUp).normalize();for(const m of scenery){if(!m.visible)continue;const rel=m.position.clone().sub(ship.position),along=rel.dot(f);if(along<-45||along>280)continue;const side=rel.dot(r),safe=(m.userData.collisionR||8)+38;if(Math.abs(side)>=safe)continue;const push=(side<0?-1:1)*(safe-Math.abs(side)+20);m.position.addScaledVector(r,push);m.position.y=terrainHeight(m.position.x,m.position.z)+m.userData.raise}}
function deployAlpine(){kills=0;missionCompleteTimer=0;worldTravel=0;setWorldTheme(true);ship.position.set(0,terrainHeight(0,330)+74,330);ship.quaternion.identity();speed=CRUISE_SPEED;burner=turboBurst=lastForwardTap=0;pitchRate=rollRate=camBank=0;seeker=false;lockState=lockTimer=lastLock=0;missileRearm=0;killSlow=0;enemyRole='SKIMMER';playerHP=3;playerInvuln=hostileNearCooldown=0;enemyAttackState=enemyAttackTimer=enemyBurstClock=enemyBurstShots=enemyTailTimer=enemyCounter=enemyManeuverCooldown=enemyReaimTimer=0;enemyLockReacted=false;guideX=innerWidth*.5;guideY=innerHeight*.42;guideSide=1;dangerCooldown=0;groundNear=obstacleNear=enemyNear=false;for(const k in keys)keys[k]=false;silence();removeMissile();for(const t of tracers){scene.remove(t.mesh);t.mesh.geometry.dispose();t.mesh.material.dispose()}tracers.length=0;gunClock=gunKick=gunSalvo=hitKick=0;lastGunHit=-1;;;rebuildTerrain(0,0);positionDistantRidges(0,0);for(const m of scenery)place(m,true,true);clearSpawnCorridor();camera.position.set(0,ship.position.y+5.3,342);flashScreen(.75);announce('ALPINE INTERCEPT');chirp(520,.1,.04);chirp(780,.14,.04,.09);spawnEnemy(true)}
let tempestFlashAt=0;function setTempestTheme(){tempestTerrain=true;alpineTerrain=false;worldIndex=2;haze.setHex(0x07131d);scene.background=haze;scene.fog.color.setHex(0x0a1b27);scene.fog.density=.00138;ground.material.roughness=.32;ground.material.metalness=.48;c1.setHex(0x02070d);c2.setHex(0x071724);c3.setHex(0x0e3448);c4.setHex(0x397f9b);rockMat.color.setHex(0x071018);sandMat.color.setHex(0x102735);cityDarkMat.color.setHex(0x050a0f);cityGlassMat.color.setHex(0x16394a);peakDarkMat.color.setHex(0x020508);peakMat.color.setHex(0x071018);peakLightMat.color.setHex(0x183342);farRidgeMat.color.setHex(0x03070b);sky.material.uniforms.top.value.setHex(0x00030a);sky.material.uniforms.hor.value.setHex(0x102b3d);sky.material.uniforms.low.value.setHex(0x1c5268);sky.material.uniforms.sunDir.value.set(-.22,.42,-.88).normalize();sky.material.uniforms.sunCol.value.setHex(0x9ee8ff);hemi.color.setHex(0x83bdd1);hemi.groundColor.setHex(0x010407);hemi.intensity=1.15;sun.color.setHex(0xb9edff);sun.intensity=3.1;snow.visible=true;snow.material.color.setHex(0xbdefff);snow.material.opacity=.82;speedMat.color.setHex(0x9fe9ff);;;document.body.classList.remove('alpine');tempestFlashAt=performance.now()+1800}
function deployTempest(){resetHostileThreat(3.4);kills=0;missionCompleteTimer=0;worldTravel=0;setTempestTheme();ship.position.set(0,terrainHeight(0,330)+58,330);ship.quaternion.identity();speed=CRUISE_SPEED;burner=turboBurst=lastForwardTap=0;pitchRate=rollRate=camBank=0;seeker=false;lockState=lockTimer=lastLock=0;missileRearm=0;killSlow=0;enemyRole='SKIMMER';playerHP=3;playerInvuln=hostileNearCooldown=0;enemyAttackState=enemyAttackTimer=enemyBurstClock=enemyBurstShots=enemyTailTimer=enemyCounter=enemyManeuverCooldown=enemyReaimTimer=0;enemyLockReacted=false;guideX=innerWidth*.5;guideY=innerHeight*.42;guideSide=1;dangerCooldown=0;groundNear=obstacleNear=enemyNear=false;for(const k in keys)keys[k]=false;silence();removeMissile();for(const t of tracers){scene.remove(t.mesh);t.mesh.geometry.dispose();t.mesh.material.dispose()}tracers.length=0;gunClock=gunKick=gunSalvo=hitKick=0;lastGunHit=-1;;;rebuildTerrain(0,0);positionDistantRidges(0,0);for(const m of scenery)place(m,true,true);clearSpawnCorridor();camera.position.set(0,ship.position.y+5.3,342);flashScreen(.9);announce('TEMPEST SEA');chirp(92,.18,.045);chirp(410,.14,.025,.12);spawnEnemy(true)}
const deployAlpineIdentity=deployAlpine;deployAlpine=function(){deployAlpineIdentity();camTargetBias=camClosureFov=0;propulsionLatch=false;;;};const deployTempestIdentity=deployTempest;deployTempest=function(){deployTempestIdentity();camTargetBias=camClosureFov=0;propulsionLatch=false;;;}
function updateFlight(dt){if(crashed||missionComplete||missionCompleteTimer>0)return;turboBurst=Math.max(0,turboBurst-dt);const pi=(keys.ArrowDown?1:0)-(keys.ArrowUp?1:0),ri=(keys.ArrowRight?1:0)-(keys.ArrowLeft?1:0),ab=keys.KeyZ||keys.ShiftLeft||keys.ShiftRight||turboBurst>0,range=enemyAlive?enemy.position.distanceTo(ship.position):999,closeFactor=enemyAlive?THREE.MathUtils.clamp((range-42)/115,.18,1):1;burner=THREE.MathUtils.lerp(burner,ab?1:0,1-Math.exp(-dt/(ab?.1:.2)));const preUp=worldUp.clone().applyQuaternion(ship.quaternion),preBank=Math.atan2(preUp.x,preUp.y),pullDemand=Math.abs(pi)*THREE.MathUtils.smoothstep(Math.abs(preBank),.26,.78),targetSpeed=CRUISE_SPEED-pullDemand*14+burner*(TURBO_SPEED-CRUISE_SPEED)*closeFactor;speed=THREE.MathUtils.lerp(speed,targetSpeed,1-Math.exp(-dt/.14));;;const engineFlicker=1+Math.sin(performance.now()*.027)*.045+Math.sin(performance.now()*.061)*.018;for(const e of ship.userData.engines){e.scale.setScalar(.94+burner*.34+engineFlicker*.045);e.material.opacity=.78+burner*.2;e.material.color.setRGB(1,.47+burner*.14,.16+burner*.05)}for(const p of ship.userData.plumes){p.scale.z=(1.05+burner*1.95)*engineFlicker;p.material.opacity=.66+burner*.32}pitchRate=THREE.MathUtils.lerp(pitchRate,pi*(1.08+pullDemand*.42),1-Math.exp(-dt/(pullDemand>.1?.105:.17)));rollRate=THREE.MathUtils.lerp(rollRate,ri*2.2,1-Math.exp(-dt/.09));ship.rotateX(pitchRate*dt);ship.rotateZ(-rollRate*dt);tmpF.set(0,0,-1).applyQuaternion(ship.quaternion).normalize();const up=worldUp.clone().applyQuaternion(ship.quaternion),bank=Math.atan2(up.x,up.y),combatPull=Math.abs(pi)*THREE.MathUtils.smoothstep(Math.abs(bank),.26,.78),turnAssist=(Math.asin(Math.sin(bank))*.72+ri*.18)*(1+combatPull*.72);if(combatPull>.001)ship.rotateX(pitchRate*dt*combatPull*.22);if(!ri)ship.rotateZ(bank*.62*dt);if(!pi)ship.rotateX(-tmpF.y*.3*dt);ship.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(worldUp,-turnAssist*dt));tmpF.set(0,0,-1).applyQuaternion(ship.quaternion).normalize();ship.position.addScaledVector(tmpF,speed*dt);worldTravel+=speed*dt;const floor=terrainHeight(ship.position.x,ship.position.z)+3;if(ship.position.y<floor){ship.position.y=floor;crashNow();return}checkObstacleCollision()}
const updateFlightIdentity=updateFlight;updateFlight=function(dt){updateFlightIdentity(dt);;;if(burner>.62&&!propulsionLatch){propulsionLatch=true;chirp(46,.20,.065);chirp(92,.13,.045,.012);chirp(520,.07,.026,.03)}else if(burner<.18)propulsionLatch=false}
function steerAroundObstacles(pos,dir,clearance){const steer=new THREE.Vector3(),right=new THREE.Vector3().crossVectors(dir,worldUp).normalize(),fwd=dir.clone().normalize(),samples=[70,150,240];for(const m of scenery){if(!m.visible)continue;const mountain=!!m.userData.mountain,lookAhead=mountain?380:230,to=m.position.clone().sub(pos);to.y=0;const along=to.dot(fwd);if(along<=-12||along>lookAhead)continue;const lateral=to.clone().addScaledVector(fwd,-along),safe=(m.userData.collisionR||8)+(mountain?62:26),lateralDist=lateral.length(),height=(m.userData.collisionH||8)+(mountain?52:16);let threat=0;if(lateralDist<safe&&pos.y<m.position.y+height){threat=Math.max(threat,(1-Math.max(0,along)/lookAhead)*(1-lateralDist/safe))}for(const s of samples){if(s>lookAhead)break;const px=pos.x+fwd.x*s,pz=pos.z+fwd.z*s,py=pos.y+fwd.y*s*0.35;const dx=px-m.position.x,dz=pz-m.position.z,d2=dx*dx+dz*dz;if(d2<(safe*safe)&&py<m.position.y+height){const prox=1-Math.sqrt(d2)/safe,near=(1-s/lookAhead);threat=Math.max(threat,prox*near*(mountain?1.15:1))}}if(threat<=0)continue;const side=right.dot(to)>=0?-1:1;steer.addScaledVector(right,side*((mountain?.85:.6)+threat*(mountain?1.65:1.2)));steer.y+=(mountain?.22:.08)+threat*(mountain?.78:.38)}for(const s of[90,180,270]){const sx=pos.x+fwd.x*s,sz=pos.z+fwd.z*s,need=terrainHeight(sx,sz)+clearance;const predY=pos.y+fwd.y*s*0.4;if(predY<need)steer.y+=THREE.MathUtils.clamp((need-predY)/90,.12,.85)*(1-s/320)}steer.y=THREE.MathUtils.clamp(steer.y,-.16,.72);const out=fwd.clone().add(steer);if(out.lengthSq()<.0001)return fwd;return out.normalize()}function separateEnemyFromObstacles(){for(const m of scenery){if(!m.visible)continue;const mountain=!!m.userData.mountain,dx=enemy.position.x-m.position.x,dz=enemy.position.z-m.position.z,r=(m.userData.collisionR||8)+(mountain?10:6),d2=dx*dx+dz*dz;if(d2<r*r&&enemy.position.y<m.position.y+(m.userData.collisionH||8)+(mountain?14:8)){const d=Math.sqrt(d2),nx=d>.001?dx/d:1,nz=d>.001?dz/d:0;enemy.position.x=m.position.x+nx*r;enemy.position.z=m.position.z+nz*r;enemy.position.y=Math.max(enemy.position.y,terrainHeight(enemy.position.x,enemy.position.z)+(mountain?28:22))}}}
function updateEnemy(dt){if(!enemyAlive){if(kills>=MISSION_KILLS)return;respawn-=dt;if(respawn<=0)spawnEnemy(false);return}lastEnemy.copy(enemy.position);enemyTime+=dt;enemyManeuverCooldown=Math.max(0,enemyManeuverCooldown-dt);enemyReaimTimer=Math.max(0,enemyReaimTimer-dt);if(!seeker||(lockState===0&&lockTimer<.02))enemyLockReacted=false;const role=enemyRole,range=enemy.position.distanceTo(ship.position),enemyForward=new THREE.Vector3(0,0,-1).applyQuaternion(enemy.quaternion).normalize(),toPlayer=ship.position.clone().sub(enemy.position),toPlayerDir=toPlayer.lengthSq()>.001?toPlayer.normalize():enemyForward.clone(),playerBehind=enemyForward.dot(toPlayerDir)<-.38&&range<320;if(role!=='ACE'&&enemyCounter<=0&&enemyReaimTimer<=0&&range>275&&enemyForward.dot(toPlayerDir)<.1){enemyCourse.lerp(toPlayerDir,.35).normalize();enemyReaimTimer=1.6;}if(role==='ACE'&&seeker&&lockState===1&&lockTimer>.2&&!enemyLockReacted){enemyLockReacted=true;if(enemyManeuverCooldown<=0&&Math.random()<.7){enemyCounter=Math.max(enemyCounter,1.18);enemyManeuverCooldown=3.6;enemyTailTimer=0;announce('ACE BREAKING LOCK');chirp(760,.045,.026);chirp(410,.06,.022,.055)}}if((role==='CLIMBER'||role==='ACE')&&playerBehind&&enemyCounter<=0){enemyTailTimer+=dt;if(enemyTailTimer>(role==='ACE'?.75:1.05)){enemyCounter=role==='ACE'?1.45:1.15;enemyTailTimer=0}}else enemyTailTimer=Math.max(0,enemyTailTimer-dt*1.8);enemyCounter=Math.max(0,enemyCounter-dt);const r=new THREE.Vector3().crossVectors(enemyForward,worldUp).normalize(),weaveFreq=role==='ROOKIE'?.7:role==='SKIMMER'?1.35:role==='CLIMBER'?.95:1.55,baseWeaveAmp=role==='ROOKIE'?.045:role==='SKIMMER'?.28:role==='CLIMBER'?.16:.36,damageFrac=enemyHP/Math.max(enemyMaxHP,1),damaged=damageFrac<=.4,wobble=damaged?1.15+Math.sin(enemyTime*5.5)*.28:1,weaveAmp=baseWeaveAmp*wobble,weave=Math.sin(enemyTime*weaveFreq)*weaveAmp,clearance=role==='SKIMMER'?(worldIndex?50:40):role==='CLIMBER'?(worldIndex?108:88):role==='ACE'?(worldIndex?82:68):(worldIndex?68:54),desiredAlt=terrainHeight(enemy.position.x,enemy.position.z)+clearance,altBias=THREE.MathUtils.clamp((desiredAlt-enemy.position.y)/170,-.15,.18),roleClimb=role==='CLIMBER'?Math.sin(enemyTime*.9)*.15:role==='ACE'?Math.sin(enemyTime*1.4)*.09:Math.sin(enemyTime*.7)*(firstTarget?.02:.045),climb=roleClimb+altBias,intent=enemyCourse.clone().addScaledVector(r,weave).addScaledVector(worldUp,climb).normalize();if(enemyCounter>0){const breakSide=Math.sin(enemyTime*3.0)>=0?1:-1;if(role==='CLIMBER'){const vertical=Math.sin(enemyTime*2.8)*.34;intent.copy(enemyForward).addScaledVector(r,breakSide*.24).addScaledVector(worldUp,vertical+.08).normalize()}else{intent.copy(enemyForward).lerp(toPlayerDir,.36).addScaledVector(r,breakSide*.28).addScaledVector(worldUp,Math.sin(enemyTime*2.6)*.16).normalize()}}const dir=steerAroundObstacles(enemy.position,intent,clearance),q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,-1),dir),baseTurn=role==='ROOKIE'?.65:role==='SKIMMER'?1.08:role==='CLIMBER'?1.18:1.38,turnRate=(baseTurn+(enemyCounter>0?(role==='ACE'?.68:.36):0))*(damaged?.9:1);enemy.quaternion.slerp(q,1-Math.exp(-dt*turnRate));const base=role==='ROOKIE'?108:role==='SKIMMER'?116:role==='CLIMBER'?120:126,escape=range<52?(52-range)*.38:0,cap=role==='ROOKIE'?122:role==='SKIMMER'?128:role==='CLIMBER'?132:136,enemySpeed=Math.min(base+escape+(firstTarget?0:kills*1.5),cap);enemy.position.addScaledVector(new THREE.Vector3(0,0,-1).applyQuaternion(enemy.quaternion),enemySpeed*dt);const floor=terrainHeight(enemy.position.x,enemy.position.z)+16;if(enemy.position.y<floor)enemy.position.y=floor;separateEnemyFromObstacles();enemyVel.copy(enemy.position).sub(lastEnemy).divideScalar(Math.max(dt,.001))}

const deployAlpineBase=deployAlpine;deployAlpine=function(){crashed=false;crashUI.style.display='none';deployAlpineBase()};const updateMissionBase=updateMission;updateMission=function(dt){if(crashed)return;updateMissionBase(dt)}
function updateRange(dt){if(!enemyAlive){rangeFeet=displayRangeFeet=closureFps=0;return}const d=enemy.position.distanceTo(ship.position),instantClosure=(lastRangeWorld-d)/Math.max(dt,.001)*FEET_PER_UNIT;lastRangeWorld=d;rangeFeet=d*FEET_PER_UNIT;displayRangeFeet=THREE.MathUtils.lerp(displayRangeFeet,rangeFeet,1-Math.exp(-dt/.055));closureFps=THREE.MathUtils.lerp(closureFps,instantClosure,1-Math.exp(-dt/.22))}


function updateWeapons(dt){missileRearm=Math.max(0,missileRearm-dt);gunClock-=dt;if(keys.Space&&gunClock<=0){fireGun();gunClock=.09}for(let i=tracers.length-1;i>=0;i--){const t=tracers[i],previous=t.mesh.position.clone();t.age+=dt;t.mesh.position.addScaledVector(t.velocity,dt);t.mesh.material.opacity=THREE.MathUtils.clamp((t.life-t.age)/.12,0,1);const travel=t.mesh.position.clone().sub(previous),targetPos=t.friendly===false?ship.position:(enemyAlive?enemy.position:null),toTarget=targetPos?targetPos.clone().sub(previous):null,u=toTarget?THREE.MathUtils.clamp(toTarget.dot(travel)/Math.max(travel.lengthSq(),.001),0,1):0,closest=previous.clone().addScaledVector(travel,u),d2=targetPos?closest.distanceToSquared(targetPos):Infinity,friendlyHit=t.friendly!==false&&enemyAlive&&d2<36,hostileHit=t.friendly===false&&!crashed&&playerInvuln<=0&&d2<25,hostileNear=t.friendly===false&&!t.near&&d2<225&&!hostileHit,expired=t.age>=t.life||t.mesh.position.y<terrainHeight(t.mesh.position.x,t.mesh.position.z);if(hostileNear){t.near=true;hostileNearMiss()}if(friendlyHit||hostileHit||expired){scene.remove(t.mesh);t.mesh.geometry.dispose();t.mesh.material.dispose();tracers.splice(i,1)}if(friendlyHit&&t.salvo!==lastGunHit){lastGunHit=t.salvo;enemyHP--;const lethal=enemyHP<=0;spawnImpactFX(enemy.position.clone(),lethal);flashScreen(lethal?.15:.065);announce(lethal?'GUN KILL':'HIT');if(lethal)explode()}if(hostileHit)hitPlayer()}if(!missile)return;missile.life-=dt;missile.age+=dt;missile.trailClock-=dt;if(!missile.ignited&&missile.age>=missile.igniteAt){missile.ignited=true;missile.flame.visible=true;missile.v.normalize().multiplyScalar(232);chirp(520,.045,.032);chirp(94,.07,.03,.004)}if(missile.ignited&&missile.trailClock<=0){spawnMissileTrail(missile.mesh.position,missile.v);missile.trailClock=.026}const missilePrevious=missile.mesh.position.clone();if(enemyAlive&&missile.guided&&missile.ignited){const desired=enemy.position.clone().addScaledVector(enemyVel,.14).sub(missile.mesh.position).normalize().multiplyScalar(294),turn=1-Math.exp(-dt*4.8);missile.v.lerp(desired,turn);missile.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,-1),missile.v.clone().normalize())}missile.mesh.position.addScaledVector(missile.v,dt);const missileTravel=missile.mesh.position.clone().sub(missilePrevious),missileToEnemy=enemyAlive?enemy.position.clone().sub(missilePrevious):null,missileU=missileToEnemy?THREE.MathUtils.clamp(missileToEnemy.dot(missileTravel)/Math.max(missileTravel.lengthSq(),.001),0,1):0;if(enemyAlive&&missilePrevious.addScaledVector(missileTravel,missileU).distanceToSquared(enemy.position)<81){removeMissile();enemyHP-=4;const lethal=enemyHP<=0;spawnImpactFX(enemy.position.clone(),lethal,false);hitKick=Math.min(1,hitKick+.58);flashScreen(lethal?.23:.12);chirp(72,.115,.05);chirp(390,.06,.032,.012);announce(lethal?'MISSILE KILL':'MISSILE HIT');if(lethal)explode();else{lockState=lockTimer=lastLock=0;enemyLockReacted=false;silence()}return}if(missile.life<=0)removeMissile()}
const updateWeaponsBase=updateWeapons;updateWeapons=function(dt){if(crashed)return;updateWeaponsBase(dt);if(lastGunHit<0)return;for(let i=tracers.length-1;i>=0;i--){const t=tracers[i];if(t.friendly===false||t.salvo>lastGunHit)continue;scene.remove(t.mesh);t.mesh.geometry.dispose();t.mesh.material.dispose();tracers.splice(i,1)}}
const spectacle=new THREE.Group();scene.add(spectacle);const cloudMat=new THREE.MeshBasicMaterial({color:0xf4d5c2,transparent:true,opacity:.09,depthWrite:false,fog:true}),cloudGeo=new THREE.IcosahedronGeometry(1,2),clouds=[];for(let i=0;i<24;i++){const g=new THREE.Group();for(let j=0;j<3;j++){const puff=new THREE.Mesh(cloudGeo,cloudMat);puff.position.set((j-1)*32+(Math.random()-.5)*18,(Math.random()-.5)*10,(Math.random()-.5)*25);puff.scale.set(48+Math.random()*65,14+Math.random()*22,34+Math.random()*55);g.add(puff)}const a=Math.random()*Math.PI*2,r=520+Math.random()*1200;g.position.set(Math.cos(a)*r,75+Math.random()*210,Math.sin(a)*r);g.userData.drift=.8+Math.random()*1.8;spectacle.add(g);clouds.push(g)}
const oceanUniforms={time:{value:0},storm:{value:0}};const ocean=new THREE.Mesh(new THREE.PlaneGeometry(3800,3800,120,120),new THREE.ShaderMaterial({transparent:true,depthWrite:false,fog:false,uniforms:oceanUniforms,vertexShader:'uniform float time;varying float wave;varying vec3 wp;void main(){vec3 p=position;float w=sin(p.x*.018+time*1.1)*2.2+cos(p.z*.023-time*.86)*1.55+sin((p.x+p.z)*.008+time*.55)*2.4;p.y+=w;wave=w;vec4 world=modelMatrix*vec4(p,1.);wp=world.xyz;gl_Position=projectionMatrix*viewMatrix*world;}',fragmentShader:'uniform float time;uniform float storm;varying float wave;varying vec3 wp;void main(){float bands=.5+.5*sin(wp.x*.035+wp.z*.026+time*1.4);float crest=smoothstep(3.0,5.5,wave)*(.35+.35*bands);vec3 deep=vec3(.006,.026,.043),cold=vec3(.035,.18,.24),flash=vec3(.34,.72,.82);vec3 c=mix(deep,cold,.18+bands*.12+crest);c=mix(c,flash,storm*.32);gl_FragColor=vec4(c,.9);}'}));ocean.geometry.rotateX(-Math.PI/2);ocean.position.y=-51.8;ocean.visible=false;spectacle.add(ocean);
function darkMetal(color=0x111a20){return new THREE.MeshStandardMaterial({color,roughness:.43,metalness:.74})}const launchSite=new THREE.Group(),towerMat=darkMetal(0x222b2e),beaconMat=new THREE.MeshBasicMaterial({color:0xff7238});for(let i=0;i<4;i++){const leg=new THREE.Mesh(new THREE.BoxGeometry(4,170,4),towerMat);leg.position.set((i<2?-1:1)*22,0,(i%2?-1:1)*18);launchSite.add(leg)}for(let y=-75;y<85;y+=28){const deck=new THREE.Mesh(new THREE.BoxGeometry(52,2,42),towerMat);deck.position.y=y;launchSite.add(deck)}const towerBeacon=new THREE.Mesh(new THREE.SphereGeometry(2.2,8,6),beaconMat);towerBeacon.position.y=91;launchSite.add(towerBeacon);launchSite.position.set(-650,terrainHeight(-650,-760)+92,-760);spectacle.add(launchSite);
const rocket=new THREE.Group(),rocketBody=new THREE.Mesh(new THREE.CylinderGeometry(3.2,4.2,48,12),new THREE.MeshStandardMaterial({color:0xd7dcda,metalness:.58,roughness:.28})),rocketNose=new THREE.Mesh(new THREE.ConeGeometry(3.3,13,12),rocketBody.material),rocketFlame=new THREE.Mesh(new THREE.ConeGeometry(4,42,10),new THREE.MeshBasicMaterial({color:0xff6a27,transparent:true,opacity:.88,blending:THREE.AdditiveBlending,depthWrite:false}));rocketNose.position.y=30;rocketFlame.position.y=-43;rocketFlame.rotation.x=Math.PI;rocket.add(rocketBody,rocketNose,rocketFlame);rocket.position.set(-650,terrainHeight(-650,-760)+32,-760);rocket.scale.setScalar(.7);spectacle.add(rocket);
const platform=new THREE.Group(),platformMat=darkMetal(0x071117);for(const x of[-52,52])for(const z of[-42,42]){const leg=new THREE.Mesh(new THREE.CylinderGeometry(4,7,88,8),platformMat);leg.position.set(x,-38,z);platform.add(leg)}const platformDeck=new THREE.Mesh(new THREE.BoxGeometry(150,12,112),platformMat);platform.add(platformDeck);for(const x of[-48,0,48]){const mast=new THREE.Mesh(new THREE.CylinderGeometry(2,3,75,8),platformMat);mast.position.set(x,42,0);platform.add(mast);const light=new THREE.Mesh(new THREE.SphereGeometry(2.4,8,6),beaconMat);light.position.set(x,80,0);platform.add(light)}platform.position.set(620,-42,-880);platform.visible=false;spectacle.add(platform);
const contrails=[];for(let i=0;i<5;i++){const pts=[],y=210+i*35;for(let j=0;j<22;j++)pts.push(new THREE.Vector3(-1200+j*120,y+Math.sin(j*.35+i)*7,-650-i*170));const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:0xf5fbff,transparent:true,opacity:.18-i*.018}));line.visible=false;spectacle.add(line);contrails.push(line)}
const vaporMat=new THREE.MeshBasicMaterial({color:0xe9fbff,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide}),vaporL=new THREE.Mesh(new THREE.PlaneGeometry(13,5),vaporMat.clone()),vaporR=new THREE.Mesh(new THREE.PlaneGeometry(13,5),vaporMat.clone());vaporL.position.set(-5.2,.05,1.8);vaporR.position.set(5.2,.05,1.8);vaporL.rotation.x=vaporR.rotation.x=Math.PI/2;ship.add(vaporL,vaporR);
const edgeMat=new THREE.MeshBasicMaterial({color:0xa9eaff,transparent:true,opacity:.34,blending:THREE.AdditiveBlending}),leftEdge=new THREE.Mesh(new THREE.BoxGeometry(6.6,.055,.11),edgeMat),rightEdge=new THREE.Mesh(new THREE.BoxGeometry(6.6,.055,.11),edgeMat.clone());leftEdge.position.set(-5.2,.08,.75);rightEdge.position.set(5.2,.08,.75);leftEdge.rotation.y=-.21;rightEdge.rotation.y=.21;ship.add(leftEdge,rightEdge);const navCold=new THREE.Mesh(new THREE.SphereGeometry(.19,8,6),new THREE.MeshBasicMaterial({color:0x73dcff})),navWarm=new THREE.Mesh(new THREE.SphereGeometry(.19,8,6),new THREE.MeshBasicMaterial({color:0xff6a36}));navCold.position.set(-8.15,.12,.7);navWarm.position.set(8.15,.12,.7);ship.add(navCold,navWarm);const heatRings=[];for(const x of[-5,-1.7,1.7,5]){const ring=new THREE.Mesh(new THREE.TorusGeometry(.48,.055,6,18),new THREE.MeshBasicMaterial({color:0xffb05a,transparent:true,opacity:.18,blending:THREE.AdditiveBlending,depthWrite:false}));ring.position.set(x,0,6.7);ring.rotation.x=Math.PI/2;ship.add(ring);heatRings.push(ring)}
let v34AudioReady=false,v34EngineGain,v34EngineOsc,v34TurbineGain,v34TurbineOsc,v34WindGain;const audioV34Base=audio;audio=function(){audioV34Base();if(v34AudioReady||!audioCtx)return;v34AudioReady=true;v34EngineOsc=audioCtx.createOscillator();v34EngineGain=audioCtx.createGain();v34EngineOsc.type='sawtooth';v34EngineOsc.frequency.value=43;v34EngineGain.gain.value=.0001;v34EngineOsc.connect(v34EngineGain).connect(audioCtx.destination);v34EngineOsc.start();v34TurbineOsc=audioCtx.createOscillator();v34TurbineGain=audioCtx.createGain();v34TurbineOsc.type='sine';v34TurbineOsc.frequency.value=128;v34TurbineGain.gain.value=.0001;v34TurbineOsc.connect(v34TurbineGain).connect(audioCtx.destination);v34TurbineOsc.start();const buffer=audioCtx.createBuffer(1,audioCtx.sampleRate*2,audioCtx.sampleRate),data=buffer.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*.34;const noise=audioCtx.createBufferSource(),filter=audioCtx.createBiquadFilter();v34WindGain=audioCtx.createGain();noise.buffer=buffer;noise.loop=true;filter.type='bandpass';filter.frequency.value=720;filter.Q.value=.55;v34WindGain.gain.value=.0001;noise.connect(filter).connect(v34WindGain).connect(audioCtx.destination);noise.start()};
function updateV34Spectacle(){const t=performance.now()*.001;oceanUniforms.time.value=t;oceanUniforms.storm.value=worldIndex===2?THREE.MathUtils.clamp((sun.intensity-3.1)/10,0,1):0;ocean.visible=worldIndex===2;ocean.position.x=ship.position.x;ocean.position.z=ship.position.z;launchSite.visible=worldIndex===0;rocket.visible=worldIndex===0&&missionElapsed>8&&missionElapsed<52;if(rocket.visible){rocket.position.y=terrainHeight(-650,-760)+32+Math.pow(Math.max(0,missionElapsed-8),1.48)*5.5;rocketFlame.scale.y=.76+Math.sin(t*35)*.18}platform.visible=worldIndex===2;for(const line of contrails)line.visible=worldIndex===1;cloudMat.color.setHex(worldIndex===2?0x244c60:worldIndex===1?0xe3edf0:0xf4c8ae);cloudMat.opacity=worldIndex===2?.16:worldIndex===1?.14:.075;for(const g of clouds){g.position.x+=g.userData.drift*(worldIndex===2?2.4:1);if(g.position.x-ship.position.x>1750)g.position.x-=3400;if(g.position.x-ship.position.x<-1750)g.position.x+=3400;if(g.position.z-ship.position.z>1750)g.position.z-=3400;if(g.position.z-ship.position.z<-1750)g.position.z+=3400;g.position.y=terrainHeight(g.position.x,g.position.z)+(worldIndex===2?125:worldIndex===1?170:210)}const up=worldUp.clone().applyQuaternion(ship.quaternion),bank=Math.abs(Math.atan2(up.x,up.y)),pull=keys.ArrowUp||keys.ArrowDown,vapor=THREE.MathUtils.clamp((bank-.28)/.7,0,1)*(pull?1:.18)*THREE.MathUtils.clamp((speed-112)/48,0,1);vaporL.material.opacity=0;vaporR.material.opacity=0;vaporL.scale.x=vaporR.scale.x=1+vapor*.55;const navPulse=.55+.45*Math.sin(t*5.4);navCold.scale.setScalar(.8+navPulse*.55);navWarm.scale.setScalar(.8+navPulse*.55);edgeMat.opacity=.25+burner*.34;rightEdge.material.opacity=.25+burner*.34;for(let i=0;i<heatRings.length;i++){const ring=heatRings[i],phase=(t*7+i*.21)%1;ring.position.z=6.3+phase*(2.8+burner*3.5);ring.scale.setScalar(.65+phase*(.75+burner*.55));ring.material.opacity=(1-phase)*(.08+burner*.3)}towerBeacon.material.opacity=.5+.5*Math.sin(t*5);if(v34AudioReady&&audioCtx){const now=audioCtx.currentTime;v34EngineOsc.frequency.setTargetAtTime(40+speed*.12+burner*18,now,.08);v34EngineGain.gain.setTargetAtTime(crashed||missionComplete?.0001:.012+burner*.021,now,.12);v34TurbineOsc.frequency.setTargetAtTime(105+speed*.9+burner*120,now,.07);v34TurbineGain.gain.setTargetAtTime(crashed||missionComplete?.0001:.004+burner*.012,now,.1);v34WindGain.gain.setTargetAtTime(crashed||missionComplete?.0001:.007+Math.max(0,speed-110)*.00012+(worldIndex===2?.006:0),now,.15)}}
const updateWorldV34Base=updateWorld;updateWorld=function(){updateWorldV34Base();updateV34Spectacle()};
const CAM_TARGET_BIAS_MAX=0,CAM_TARGET_RANGE=560,CAM_TARGET_TAU=.3,CAM_TARGET_LOSS_TAU=.14,CAM_CLOSURE_FOV_MAX=0,CAM_CLOSURE_THRESHOLD=180,camF=new THREE.Vector3(),camPos=new THREE.Vector3(),look=new THREE.Vector3(),camRight=new THREE.Vector3(),camEnemyDir=new THREE.Vector3(),camEnemyOffset=new THREE.Vector3();function legacyCamera(dt){gunKick*=Math.exp(-dt/.065);hitKick*=Math.exp(-dt/.075);camF.set(0,0,-1).applyQuaternion(ship.quaternion).normalize();const up=worldUp.clone().applyQuaternion(ship.quaternion),bank=Math.atan2(up.x,up.y),pi=(keys.ArrowDown?1:0)-(keys.ArrowUp?1:0),combatPull=Math.abs(pi)*THREE.MathUtils.smoothstep(Math.abs(bank),.26,.78),alt=Math.max(0,ship.position.y-terrainHeight(ship.position.x,ship.position.z)),velocity=THREE.MathUtils.clamp((speed-CRUISE_SPEED)/(TURBO_SPEED-CRUISE_SPEED),0,1),lowAir=THREE.MathUtils.clamp((115-alt)/115,0,1);scene.fog.density=(worldIndex?.00102:.00086)+lowAir*(worldIndex?.00028:.00017);speedFXClock+=dt*(2+velocity*8);camBank=THREE.MathUtils.lerp(camBank,bank,1-Math.exp(-dt/.19));camPos.copy(ship.position).addScaledVector(camF,-11.2-velocity*2.5-combatPull*4.2).addScaledVector(worldUp,5.3+combatPull*1.7);camera.position.lerp(camPos,1-Math.exp(-dt/(combatPull>.08?.16:.12)));camRight.crossVectors(camF,worldUp).normalize();look.copy(ship.position).addScaledVector(camF,42+velocity*11+combatPull*5).addScaledVector(worldUp,-12.5+combatPull*2.4).addScaledVector(camRight,-bank*combatPull*3.2);let desiredBias=0,desiredClosureFov=0;if(enemyAlive&&!crashed&&!missionComplete&&missionCompleteTimer<=0){camEnemyDir.copy(enemy.position).sub(ship.position);const range=camEnemyDir.length();if(range>.001){camEnemyDir.multiplyScalar(1/range);const ahead=camF.dot(camEnemyDir),rangeInfluence=1-THREE.MathUtils.smoothstep(range,170,CAM_TARGET_RANGE),edgeInfluence=THREE.MathUtils.clamp((1-ahead)/.92,0,1),visibleInfluence=THREE.MathUtils.smoothstep(ahead,-.18,.48);desiredBias=CAM_TARGET_BIAS_MAX*rangeInfluence*edgeInfluence*visibleInfluence*(.22+combatPull*.78);desiredClosureFov=CAM_CLOSURE_FOV_MAX*rangeInfluence*THREE.MathUtils.clamp((closureFps-CAM_CLOSURE_THRESHOLD)/950,0,1)}}const biasTau=desiredBias>camTargetBias?CAM_TARGET_TAU:CAM_TARGET_LOSS_TAU;camTargetBias=THREE.MathUtils.lerp(camTargetBias,desiredBias,1-Math.exp(-dt/biasTau));camClosureFov=THREE.MathUtils.lerp(camClosureFov,desiredClosureFov,1-Math.exp(-dt/.18));if(camTargetBias>.0001){camEnemyOffset.copy(enemy.position).sub(look);if(camEnemyOffset.length()>90)camEnemyOffset.setLength(90);look.addScaledVector(camEnemyOffset,camTargetBias)}camera.lookAt(look);camera.rotateZ(-camBank*.075);if(velocity>.08){const shake=velocity*.018;camera.translateX(Math.sin(speedFXClock*17)*shake);camera.translateY(Math.sin(speedFXClock*23)*shake*.65)}if(hitKick>.01){camera.translateX(Math.sin(speedFXClock*61)*hitKick*.075);camera.translateY(Math.sin(speedFXClock*47)*hitKick*.05)}camera.fov=THREE.MathUtils.lerp(camera.fov,66+velocity*8.5+combatPull*5.5+THREE.MathUtils.clamp((80-alt)/80,0,1)*2.5+gunKick*1.4+hitKick*.65+camClosureFov,1-Math.exp(-dt/(combatPull>.08?.16:.13)));camera.updateProjectionMatrix();sky.position.copy(camera.position)}
function reset(){ship.position.set(0,terrainHeight(0,330)+62,330);ship.quaternion.identity();worldTravel=0;speed=CRUISE_SPEED;burner=turboBurst=lastForwardTap=0;pitchRate=rollRate=camBank=camTargetBias=camClosureFov=0;propulsionLatch=false;crashed=false;missionComplete=false;missionCompleteTimer=0;kills=0;missionElapsed=citySplit=alpineSplit=finalTime=0;killSlow=0;enemyRole='ROOKIE';playerHP=3;playerInvuln=hostileNearCooldown=0;enemyAttackState=enemyAttackTimer=enemyBurstClock=enemyBurstShots=enemyTailTimer=enemyCounter=enemyManeuverCooldown=enemyReaimTimer=0;enemyLockReacted=false;guideX=innerWidth*.5;guideY=innerHeight*.42;guideSide=1;setWorldTheme(false);dangerCooldown=0;groundNear=obstacleNear=enemyNear=false;for(const k in keys)keys[k]=false;;;seeker=false;lockState=lockTimer=lastLock=0;missileRearm=0;silence();removeMissile();for(const t of tracers){scene.remove(t.mesh);t.mesh.geometry.dispose();t.mesh.material.dispose()}tracers.length=0;for(const fx of combatFX){scene.remove(fx.mesh);fx.mesh.geometry.dispose();fx.mesh.material.dispose()}combatFX.length=0;gunClock=gunKick=gunSalvo=hitKick=0;lastGunHit=-1;crashUI.style.display='none';completeUI.style.display='none';rebuildTerrain(0,0);positionDistantRidges(0,0);for(const m of scenery)place(m,true,false);clearSpawnCorridor();camera.position.set(0,ship.position.y+5.3,342);spawnEnemy(true)}
const resetBase=reset;reset=function(){setWorldTheme(false);resetBase()};function key(e,down){if(down&&missionComplete){e.preventDefault();reset();return}if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','KeyZ','KeyX','Space','KeyR'].includes(e.code)){e.preventDefault();if(down)audio();keys[e.code]=down;if(down&&e.code==='ArrowUp'&&!e.repeat){const now=performance.now();if(lastForwardTap&&now-lastForwardTap<310){turboBurst=1.5;lastForwardTap=0;announce('TURBO');chirp(160,.045,.035);chirp(620,.07,.03,.025)}else lastForwardTap=now}if(e.code==='KeyX'&&!e.repeat){if(down){if(!missile&&missileRearm<=0)setSeeker(true)}else if(seeker){if(lockState===2&&!missile&&missileRearm<=0)fireMissile();else setSeeker(false)}}if(down&&e.code==='Space'&&!e.repeat){fireGun();gunClock=.09}if(down&&e.code==='KeyR')reset();;}}addEventListener('keydown',e=>key(e,true),{capture:true});addEventListener('keyup',e=>key(e,false),{capture:true});addEventListener('blur',()=>{for(const k in keys)keys[k]=false;if(seeker)setSeeker(false)});renderer.domElement.addEventListener('pointerdown',()=>{audio();renderer.domElement.focus();;});
const resetWithHostileCleanup=reset;reset=function(){resetHostileThreat(4);resetWithHostileCleanup();};const deployAlpineWithHostileReset=deployAlpine;deployAlpine=function(){resetHostileThreat(3.4);deployAlpineWithHostileReset()};// Distant Thunder: a continuous flight landscape, not a ring of decorative rocks.
const lowPower=matchMedia('(pointer:coarse)').matches||innerWidth<700;
renderer.setPixelRatio(Math.min(devicePixelRatio,lowPower?1.15:1.25));
renderer.toneMappingExposure=.94;
camera.far=30000;camera.updateProjectionMatrix();sky.scale.setScalar(10);
renderer.shadowMap.enabled=!lowPower;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
Object.assign(sun.shadow.camera,{left:-240,right:240,top:240,bottom:-240,near:1,far:2200});
sun.shadow.bias=-.0003;sun.shadow.normalBias=1.2;scene.add(sun.target);
const landHashCache=new Map();
function hashLand(a,b){const key=a*1048576+b;let v=landHashCache.get(key);if(v!==undefined)return v;const n=Math.sin(a*127.1+b*311.7)*43758.5453123;v=n-Math.floor(n);if(landHashCache.size>32768)landHashCache.clear();landHashCache.set(key,v);return v;}
function noiseLand(x,z){
  const ix=Math.floor(x),iz=Math.floor(z),fx=x-ix,fz=z-iz,u=fx*fx*(3-2*fx),v=fz*fz*(3-2*fz);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(hashLand(ix,iz),hashLand(ix+1,iz),u),THREE.MathUtils.lerp(hashLand(ix,iz+1),hashLand(ix+1,iz+1),u),v);
}
let worldSeconds=0;
function seaHeight(x,z,t=worldSeconds){return -54+Math.sin(x*.021+z*.013+.9*Math.sin(x*.0017+z*.0031)+t*.92)*2.1+Math.sin(x*-.012+z*.032+.7*Math.cos(x*.0023-z*.0019)-t*1.17)*1.2+Math.sin(x*.045+z*.023+t*1.6)*.45;}
terrainHeight=function(x,z){
  if(tempestTerrain)return seaHeight(x,z);
  const warp=(noiseLand(x*.0006,z*.0006)-.5)*520,
    cross=x-480*Math.sin(z*.00025)-warp*.25,
    basin=Math.exp(-Math.pow((z+2300)/2300,2)),west=cross<0,
    nearEdge=alpineTerrain?(west?320:480+basin*300):(west?460+basin*220:850+basin*1450),
    width=alpineTerrain?(west?1200:1550):(west?680:1800),
    walls=THREE.MathUtils.smoothstep(Math.abs(cross),nearEdge,nearEdge+width),
    ridge=1-Math.abs(noiseLand((x+warp)*.0009,z*.00065)*2-1),
    detail=noiseLand(x*.004,z*.003),fine=noiseLand(x*.018,z*.017),
    height=alpineTerrain?(west?1180:1650):(west?690:420),
    shoulder=alpineTerrain?Math.pow(ridge,2.1):THREE.MathUtils.smoothstep(ridge,.18,.86),
    mountain=walls*(180+shoulder*height),
    floor=-55+noiseLand(x*.0018,z*.0014)*30+detail*8+fine*1.4;
  // A steep western escarpment opens into a basin; the eastern shoulder is
  // lower and farther away. Alpine retains a narrower, asymmetric glacial pass.
  return floor+mountain*(.92+detail*.12);

};
// Recompose existing buildings as one grounded installation. Buildings stay
// at their world positions instead of recycling through the dogfight corridor.
for(let i=scenery.length-1;i>=0;i--){const m=scenery[i];if(!m.userData.city){scene.remove(m);scenery.splice(i,1);}}
// Keep one small off-axis installation as a scale cue, but leave the authored
// flight floor and north breakout visually empty. The landscape, not prop noise,
// should carry the route.
for(const m of scenery.splice(14))scene.remove(m);
const cityPositions=scenery.map((m,i)=>{
  const hangar=i<6,row=hangar?Math.floor(i/3):Math.floor((i-6)/4),col=hangar?i%3:(i-6)%4;
  const x=hangar?850+col*92:835+col*54,z=hangar?-7520-row*118:-7770-row*62;
  m.scale.set(hangar?1.55:.64,hangar?.4:.56,hangar?1.2:.7);
  m.userData.raise*=m.scale.y;m.userData.collisionH*=m.scale.y;m.userData.collisionR*=Math.max(m.scale.x,m.scale.z);
  return [x,z];
});
const placeBeforeReview=place;
place=function(m,...args){const i=scenery.indexOf(m);if(i<0||!m.userData.city)return placeBeforeReview(m,...args);const [x,z]=cityPositions[i];m.position.set(x,terrainHeight(x,z)+m.userData.raise,z);m.visible=worldIndex===0;};
for(const m of distantRidges)scene.remove(m);distantRidges.length=0;
for(const g of clouds)g.visible=false;
for(const line of contrails)line.visible=false;
leftEdge.visible=rightEdge.visible=vaporL.visible=vaporR.visible=false;
for(const ring of heatRings)ring.visible=false;
for(const plane of [ship,enemy])plane.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;if(o.material.isMeshStandardMaterial){o.material.roughness=.52;o.material.metalness=.36;}}});
for(const p of ship.userData.plumes){p.geometry.scale(.7,.7,.7);}
for(const m of scenery)m.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
launchSite.userData.collisionR=38;launchSite.userData.collisionH=98;
platform.userData.collisionR=99;platform.userData.collisionH=85;
const structureObstacles=[launchSite,platform],allObstacles=[...scenery,...structureObstacles];
function collisionObjects(){return allObstacles;}
checkObstacleCollision=function(){for(const m of collisionObjects()){
  if(!m.visible)continue;const dx=ship.position.x-m.position.x,dz=ship.position.z-m.position.z,r=(m.userData.collisionR||0)+3;
  if(dx*dx+dz*dz<r*r&&Math.abs(ship.position.y-m.position.y)<(m.userData.collisionH||8)+2){crashNow();return;}
}};
const avoidV37=steerAroundObstacles;
steerAroundObstacles=function(pos,dir,clearance){
  const out=avoidV37(pos,dir,clearance);
  for(const m of structureObstacles){if(!m.visible)continue;const dx=m.position.x-pos.x,dz=m.position.z-pos.z,along=dx*out.x+dz*out.z;
    if(along>0&&along<320&&Math.hypot(dx-out.x*along,dz-out.z*along)<m.userData.collisionR+32&&pos.y<m.position.y+m.userData.collisionH+24){out.y+=.9;out.normalize();}}
  return out;
};
const separateV37=separateEnemyFromObstacles;
separateEnemyFromObstacles=function(){separateV37();for(const m of structureObstacles){if(!m.visible)continue;const dx=enemy.position.x-m.position.x,dz=enemy.position.z-m.position.z,r=m.userData.collisionR+8;if(dx*dx+dz*dz<r*r&&Math.abs(enemy.position.y-m.position.y)<m.userData.collisionH+8){const d=Math.hypot(dx,dz)||1;enemy.position.x=m.position.x+(dx||1)/d*r;enemy.position.z=m.position.z+dz/d*r;}}};
const weather={realm:{value:0},time:{value:0},sunDir:{value:new THREE.Vector3(-.48,.24,-.84).normalize()},
  skyTop:{value:new THREE.Color()},skyHorizon:{value:new THREE.Color()},sunTint:{value:new THREE.Color()},
  fogTint:{value:scene.fog.color},density:{value:.00018}};
const noiseGLSL=`
float hash21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float n=0.,a=.5;for(int i=0;i<5;i++){n+=noise2(p)*a;p=mat2(.8,-.6,.6,.8)*p*2.03+17.1;a*=.5;}return n;}
`;
const atmosphereGLSL=`
uniform float realm,time,density;uniform vec3 skyTop,skyHorizon,sunTint,sunDir,fogTint;
${noiseGLSL}
float cloudField(vec2 p){float n=fbm(p);return smoothstep(realm>1.5?.36:realm>.5?.49:.56,realm>1.5?.69:.72,n);}
// Broad angular cloud masses keep the horizon stable in every flight attitude.
float tempestCloud(vec2 p){return noise2(p)*.6+noise2(p*2.07+13.2)*.27+noise2(p*4.13-8.1)*.13;}
vec3 tempestSky(vec3 ray){
  float h=max(ray.y,0.),sd=max(dot(ray,sunDir),0.);
  vec2 p=ray.xz/(.28+h)*1.45+vec2(time*.0009,0.);
  float n=tempestCloud(p),detail=fbm(p*4.8+7.);
  float front=ray.x+.18+h*.6+(n-.5)*1.25+(detail-.5)*.32;
  float cover=smoothstep(-.25,.10,front);
  vec3 clear=mix(skyHorizon,skyTop,pow(h,.42));
  clear+=sunTint*(pow(sd,18.)*.26+pow(sd,180.)*.42);
  vec3 cloud=mix(vec3(.014,.022,.031),vec3(.105,.128,.15),n*.42+detail*.58);
  float rim=exp(-pow((front+.15)*12.,2.));
  cloud+=sunTint*rim*(.08+pow(sd,8.)*.26);
  vec3 col=mix(clear,cloud,cover);
  // A luminous, low opening under the front gives the ocean a distant vanishing plane.
  float horizon=exp(-h*35.);
  vec3 horizonColor=mix(fogTint,vec3(.39,.39,.34),pow(sd,10.)*.62);
  col=mix(col,horizonColor,horizon*.86);
  col+=sunTint*smoothstep(.99994,.99998,sd)*(1.-cover)*2.;
  return col;
}
vec3 skyLight(vec3 ray){
  if(realm>1.5)return tempestSky(ray);
  float h=ray.y,sd=max(dot(ray,sunDir),0.);
  vec3 col=mix(skyHorizon,skyTop,pow(max(h,0.),.32));
  col+=sunTint*(pow(sd,12.)*.085+pow(sd,150.)*.18+smoothstep(.99993,.99997,sd)*5.);
  if(h>.015){
    vec2 p=ray.xz/max(h,.018)*1.15+vec2(time*.002,0.);
    float cloud=cloudField(p),lit=cloudField(p+sunDir.xz*.35),thick=cloudField(p+vec2(.04,.025));
    vec3 shadow=realm>1.5?vec3(.045,.064,.081):mix(skyHorizon,vec3(.34,.38,.4),.35);
    vec3 light=realm>1.5?vec3(.36,.42,.44):vec3(.91,.89,.81);
    vec3 cl=mix(shadow,light,clamp(.28+(cloud-lit)*1.6,0.,1.));
    cl+=sunTint*pow(sd,12.)*max(cloud-thick,0.)*2.;
    col=mix(col,cl,cloud*smoothstep(.025,.16,h)*(realm>1.5?.9:.48));
  }
  return col;
}
vec3 aerial(vec3 col,vec3 p){vec3 ray=p-cameraPosition;float dist=length(ray);float air=exp(-max((p.y+cameraPosition.y)*.5,0.)/1500.);float amount=1.-exp(-dist*density*air*(.65+.5*smoothstep(400.,6500.,dist)));vec3 tint=fogTint+sunTint*pow(max(dot(normalize(ray),sunDir),0.),8.)*.09;return mix(col,tint,amount);}
`;
sky.material.dispose();sky.material=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{...weather,
  // Kept for the protected theme functions; the new palette is applied afterward.
  top:{value:new THREE.Color()},hor:{value:new THREE.Color()},low:{value:new THREE.Color()},sunCol:{value:new THREE.Color()}},
  vertexShader:'varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec3 ray;${atmosphereGLSL}void main(){gl_FragColor=vec4(skyLight(normalize(ray)),1.);#include <tonemapping_fragment>\n#include <colorspace_fragment>}`.replace(';#include',';\n#include')});
const landMaterial=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.96});
landMaterial.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,weather);
  shader.vertexShader='varying vec3 landWorld,landNormal;\n'+shader.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nlandWorld=(modelMatrix*vec4(transformed,1.)).xyz;landNormal=normalize(mat3(modelMatrix)*normal);');
  shader.fragmentShader='varying vec3 landWorld,landNormal;\n'+atmosphereGLSL+'\nfloat landFbm(vec2 p){return noise2(p)*.57+noise2(p*2.03+17.1)*.29+noise2(p*4.12+29.3)*.14;}\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    float macro=landFbm(landWorld.xz*.002),grain=noise2(landWorld.xz*.065),slope=1.-max(normalize(landNormal).y,0.);
    float layers=.5+.5*sin(landWorld.y*.11+macro*13.);
    vec3 rock=mix(vec3(.16,.105,.067),vec3(.46,.32,.18),macro);
    rock*=.86+grain*.1+layers*.08;float wash=pow(noise2(landWorld.xz*.007+vec2(macro*2.,0.)),3.);rock=mix(rock,vec3(.36,.29,.2),wash*.5);
    if(realm>.5){rock=mix(vec3(.11,.15,.17),vec3(.3,.34,.34),macro);float snowline=140.+macro*210.;float snow=smoothstep(snowline,snowline+170.,landWorld.y);snow*=smoothstep(.25,.85,normalize(landNormal).y+grain*.24);rock=mix(rock,vec3(.82,.87,.86)*(.9+grain*.06),snow);}
    diffuseColor.rgb=rock;`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
float surfaceNoise=noise2(landWorld.xz*.075)*.035;vec3 qx=dFdx(vViewPosition),qy=dFdy(vViewPosition);vec3 sx=cross(qy,normal),sy=cross(normal,qx);float det=dot(qx,sx);normal=normalize(abs(det)*normal-sign(det)*(dFdx(surfaceNoise)*sx+dFdy(surfaceNoise)*sy));`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>','gl_FragColor.rgb=aerial(gl_FragColor.rgb,landWorld);');
  // Fog belongs in linear space before output conversion.
  shader.fragmentShader=shader.fragmentShader.replace('gl_FragColor.rgb=aerial(gl_FragColor.rgb,landWorld);','').replace('#include <tonemapping_fragment>','gl_FragColor.rgb=aerial(gl_FragColor.rgb,landWorld);\n#include <tonemapping_fragment>');
};
ground.material.dispose();ground.material=landMaterial;ground.receiveShadow=true;
const farGeo=new THREE.PlaneGeometry(28000,28000,160,160);farGeo.rotateX(-Math.PI/2);
const farPos=farGeo.attributes.position,farBase=new Float32Array(farPos.array),farIndices=[];
// A coarse outer mesh shares the same height function; overlap is sunk slightly.
for(let z=0;z<160;z++)for(let x=0;x<160;x++){
  const i=z*161+x,cx=farBase[i*3]+87.5,cz=farBase[i*3+2]+87.5;
  if(Math.abs(cx)<2800&&Math.abs(cz)<2800)continue;
  farIndices.push(i,i+161,i+1,i+1,i+161,i+162);
}
farGeo.setIndex(farIndices);const farLand=new THREE.Mesh(farGeo,landMaterial);scene.add(farLand);
const rebuildV37=rebuildTerrain;
rebuildTerrain=function(cx,cz){if(tempestTerrain){tcx=cx;tcz=cz;return;}rebuildV37(cx,cz);ggeo.computeBoundingSphere();
  for(let i=0;i<farPos.count;i++){const x=farBase[i*3]+cx,z=farBase[i*3+2]+cz;farPos.setY(i,terrainHeight(x,z)-4);}
  farPos.needsUpdate=true;farGeo.computeVertexNormals();farGeo.computeBoundingSphere();farLand.position.set(cx,0,cz);
};
// World-space swells do not swim with the camera. Analytic normals carry the
// moving specular response; finer capillary waves fade out with distance.
ocean.geometry.dispose();ocean.geometry=new THREE.PlaneGeometry(6400,6400,200,200);ocean.geometry.rotateX(-Math.PI/2);
ocean.material.dispose();ocean.material=new THREE.ShaderMaterial({uniforms:weather,vertexShader:`uniform float time;varying vec3 wp;void main(){vec4 w=modelMatrix*vec4(position,1.);w.y=-54.+sin(w.x*.021+w.z*.013+.9*sin(w.x*.0017+w.z*.0031)+time*.92)*2.1+sin(w.x*-.012+w.z*.032+.7*cos(w.x*.0023-w.z*.0019)-time*1.17)*1.2+sin(w.x*.045+w.z*.023+time*1.6)*.45;wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader:`varying vec3 wp;${atmosphereGLSL}
void main(){
  float phaseA=wp.x*.0017+wp.z*.0031,phaseB=wp.x*.0023-wp.z*.0019;
  float a=wp.x*.021+wp.z*.013+.9*sin(phaseA)+time*.92,b=wp.x*-.012+wp.z*.032+.7*cos(phaseB)-time*1.17,c=wp.x*.045+wp.z*.023+time*1.6;
  vec3 V=normalize(cameraPosition-wp);float dist=length(cameraPosition-wp);
  float small=exp(-dist*.0012);
  vec2 wind=vec2(wp.x*.17+wp.z*.037,wp.z*.25-wp.x*.028)+vec2(time*.13,-time*.19);
  small*=1.-smoothstep(.3,1.4,max(length(dFdx(wind)),length(dFdy(wind))));
  float grainX=noise2(wind)-noise2(wind+vec2(.7,0.));
  float grainZ=noise2(wind+vec2(0.,.7))-noise2(wind+vec2(.7,.7));
  float slopeX=cos(a)*2.1*(.021+.00153*cos(phaseA))+cos(b)*1.2*(-.012-.00161*sin(phaseB))+cos(c)*.02025;
  float slopeZ=cos(a)*2.1*(.013+.00279*cos(phaseA))+cos(b)*1.2*(.032+.00133*sin(phaseB))+cos(c)*.01035;
  float resolve=exp(-dist*.0009),seaPatch=noise2(wp.xz*.008+time*.007);
  vec3 N=normalize(vec3(-slopeX*resolve*.6+grainX*.13*small,1.,-slopeZ*resolve*.6+grainZ*.11*small));
  vec3 reflection=reflect(-V,N);reflection.y=abs(reflection.y);
  float fresnel=.035+.965*pow(1.-max(dot(N,V),0.),5.);
  // The same storm front appears in the reflection; no screen-space reflection pass.
  vec3 reflected=mix(tempestSky(reflection),mix(fogTint,skyTop,pow(reflection.y,.4)),.22);
  float rough=.24+seaPatch*.12;vec3 H=normalize(V+sunDir);float ndh=max(dot(N,H),0.),alpha=rough*rough;
  float spec=alpha*alpha/(3.14159*pow(ndh*ndh*(alpha*alpha-1.)+1.,2.));
  vec3 deep=mix(vec3(.003,.012,.017),vec3(.013,.03,.035),seaPatch);
  vec3 col=mix(deep,reflected,fresnel*.86+.12)+sunTint*min(spec*.0007,.18);
  // Sparse broken crest flecks, filtered out before they alias in the distance.
  float crest=smoothstep(-51.5,-50.7,wp.y)*smoothstep(.68,.82,noise2(wind*.47));
  col=mix(col,vec3(.26,.31,.31),crest*small*.22);
  gl_FragColor=vec4(aerial(col,wp),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`});
ocean.frustumCulled=false;
const farSea=new THREE.Mesh(farGeo.clone(),ocean.material);farSea.geometry.setIndex(farIndices);scene.add(farSea);farSea.frustumCulled=false;
const themeV37=setWorldTheme,tempestV37=setTempestTheme;
function applyDistantTheme(){
  const realm=worldIndex;weather.realm.value=realm;
  const palettes=[{top:0x243d50,horizon:0xc3b9a4,fog:0xaab0aa,sun:0xffe5c2,density:.00023},
    {top:0x243d52,horizon:0xc5cfd0,fog:0x9dabb3,sun:0xffedcf,density:.00018},
    {top:0x273845,horizon:0x9da5a2,fog:0x788b91,sun:0xf1dfbb,density:.00022}];
  const p=palettes[realm];weather.skyTop.value.setHex(p.top);weather.skyHorizon.value.setHex(p.horizon);weather.sunTint.value.setHex(p.sun);
  scene.fog.color.setHex(p.fog);scene.fog.density=p.density;weather.density.value=p.density;
  weather.sunDir.value.set(realm===2?-.32:-.48,realm===1?.36:realm===2?.085:.24,realm===2?-.94:-.84).normalize();
  hemi.color.setHex(realm===2?0xb0c0cc:0xdce9ec);hemi.groundColor.setHex(realm===0?0x715441:0x435766);hemi.intensity=realm===2?1.25:realm===0?1.15:1.55;
  sun.color.setHex(p.sun);sun.intensity=realm===2?3.1:3.5;
  if(realm===2)snow.material.color.setHex(0xc7d2d6);
  sandMat.color.setHex(0x9b8d75);cityDarkMat.color.setHex(0x61625c);rockMat.color.setHex(0x655849);
  ground.visible=farLand.visible=realm!==2;farSea.visible=realm===2;
  launchSite.position.y=terrainHeight(-650,-760)+92;
  rebuildTerrain(tcx,tcz);
}
setWorldTheme=function(a){themeV37(a);applyDistantTheme();};
setTempestTheme=function(){tempestV37();applyDistantTheme();};
const updateWorldDistant=updateWorld;
updateWorld=function(){
  worldSeconds=performance.now()*.001;weather.time.value=worldSeconds;
  updateWorldDistant();
  for(const g of clouds)g.visible=false;for(const line of contrails)line.visible=false;
  ground.visible=farLand.visible=worldIndex!==2;farSea.visible=worldIndex===2;farSea.position.set(ocean.position.x,0,ocean.position.z);
  // Move the shadow camera before the render pass, never from onBeforeRender.
  sun.position.copy(ship.position).addScaledVector(weather.sunDir.value,1200);sun.target.position.copy(ship.position);sun.target.updateMatrixWorld();
  ocean.position.set(Math.round(ship.position.x/140)*140,0,Math.round(ship.position.z/140)*140);
  scene.fog.density=weather.density.value;
};
applyDistantTheme();
// Exhaust geometry is built on the aircraft Z axis, so lengthening it under
// thrust cannot accidentally flatten the cone into a sideways paddle.
for(const p of ship.userData.plumes){p.geometry.dispose();p.geometry=new THREE.ConeGeometry(.24,2.5,16);p.geometry.rotateX(Math.PI/2);p.rotation.set(0,0,0);p.position.z=4.5;p.material.opacity=.4;}
const nozzleMat=new THREE.MeshStandardMaterial({color:0x313b41,roughness:.55,metalness:.65});
for(const plane of [ship,enemy]){
  const xs=plane===ship?[-5,-1.7,1.7,5]:[-1.35,1.35];
  for(const x of xs){const tube=new THREE.Mesh(new THREE.CylinderGeometry(.42,.36,1.6,16,1,true),nozzleMat);tube.rotation.x=Math.PI/2;tube.position.set(x,0,2.85);tube.castShadow=true;plane.add(tube);}
  const tail=new THREE.Mesh(new THREE.ConeGeometry(plane===ship?1.4:1,2.4,24),nozzleMat);tail.geometry.rotateX(Math.PI/2);tail.position.z=plane===ship?5.5:4.3;tail.castShadow=true;plane.add(tail);
}
const squalls=[];
for(const [x,z,w,h] of [[1600,-4200,3400,1100],[4200,-6900,4200,1450]]){
  const curtain=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:weather,
    vertexShader:'varying vec2 uvRain;varying vec3 rainWorld;void main(){uvRain=uv;vec4 w=modelMatrix*vec4(position,1.);rainWorld=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader:`varying vec2 uvRain;varying vec3 rainWorld;${noiseGLSL}uniform float time;void main(){float edge=sin(uvRain.x*3.14159);float veil=smoothstep(0.,.15,uvRain.y)*(1.-smoothstep(.72,1.,uvRain.y));float streak=noise2(vec2(uvRain.x*45.+uvRain.y*3.,uvRain.y*2.+time*.03));float alpha=edge*edge*veil*(.07+streak*.11);gl_FragColor=vec4(.22,.27,.29,alpha);\n#include <colorspace_fragment>}`
  }));curtain.position.set(x,-54+h*.5,z);scene.add(curtain);squalls.push(curtain);
}
const updateWeatherBase=updateWorld;
updateWorld=function(){updateWeatherBase();for(const curtain of squalls)curtain.visible=worldIndex===2;if(worldIndex===2){snow.material.opacity=.32;snow.material.size=.28+burner*.04;}};

for(const x of [-4.8,4.8]){const barrel=new THREE.Mesh(new THREE.CylinderGeometry(.12,.17,2,12),nozzleMat);barrel.rotation.x=Math.PI/2;barrel.position.set(x,-.13,-1.5);barrel.castShadow=true;ship.add(barrel);}
// Soft precipitation avoids the square point sprites visible in the old build.
const moistureCanvas=document.createElement('canvas');moistureCanvas.width=moistureCanvas.height=32;
const moistureContext=moistureCanvas.getContext('2d'),moistureGradient=moistureContext.createRadialGradient(16,16,1,16,16,16);
moistureGradient.addColorStop(0,'rgba(255,255,255,1)');moistureGradient.addColorStop(.3,'rgba(255,255,255,.7)');moistureGradient.addColorStop(1,'rgba(255,255,255,0)');moistureContext.fillStyle=moistureGradient;moistureContext.fillRect(0,0,32,32);
snow.material.map=new THREE.CanvasTexture(moistureCanvas);snow.material.needsUpdate=true;

// Player presentation only. Flight transform, collision and weapon origins stay pinned.
// Replace the old assembly with a continuous, low-profile experimental airframe.
for(const child of [...ship.children]){ship.remove(child);child.traverse(o=>{if(o.geometry)o.geometry.dispose();});}
ship.userData.engines=[];ship.userData.plumes=[];
const airframeControls=[];
const prototypeHull=new THREE.MeshStandardMaterial({color:0x343d42,roughness:.56,metalness:.42});
const prototypeWing=new THREE.MeshStandardMaterial({color:0x414b51,roughness:.61,metalness:.34});
const prototypeEdge=new THREE.MeshStandardMaterial({color:0x687176,roughness:.48,metalness:.55});
const prototypeControl=new THREE.MeshStandardMaterial({color:0x39444b,roughness:.53,metalness:.4});
const prototypeHot=new THREE.MeshStandardMaterial({color:0x292e32,roughness:.57,metalness:.66});
const prototypeGlass=new THREE.MeshStandardMaterial({color:0x101a21,roughness:.17,metalness:.72});
for(const m of [prototypeHull,prototypeWing,prototypeEdge,prototypeHot,prototypeGlass,prototypeControl])m.userData.prototype=true;
// Broad composite bays and a narrow leading-edge treatment, with no textures or extra draws.
for(const material of [prototypeHull,prototypeWing,prototypeControl]){
 material.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 airframePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nairframePoint=position;');
  shader.fragmentShader='varying vec3 airframePoint;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   float panelBay=smoothstep(-3.9,-3.84,airframePoint.z)*(1.-smoothstep(.75,.81,airframePoint.z));
   float shoulder=smoothstep(.8,1.5,abs(airframePoint.x));
   roughnessFactor=clamp(roughnessFactor+panelBay*.035-shoulder*.025,.3,.75);
  `).replace('#include <color_fragment>',`#include <color_fragment>
   float panelTone=smoothstep(-3.9,-3.84,airframePoint.z)*(1.-smoothstep(.75,.81,airframePoint.z));
   diffuseColor.rgb*=1.-panelTone*.045;
   float leadingZ=abs(airframePoint.x)<2.?1.72131*abs(airframePoint.x)-8.14262:.91150*abs(airframePoint.x)-6.523;
   float edgeBand=(1.-smoothstep(.035,.10,abs(airframePoint.z-leadingZ)))*smoothstep(1.8,2.2,abs(airframePoint.x));
   diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.18,edgeBand);
  `);
 };
 material.customProgramCacheKey=()=> 'emberwing-composite-v1';
}
function airframeMesh(geometry,material,name){const m=new THREE.Mesh(geometry,material);m.name=name;m.castShadow=material.isMeshStandardMaterial===true;m.receiveShadow=material.isMeshStandardMaterial===true;ship.add(m);return m;}
// Eight-point sections carry a crisp chine from the needle nose into the wing roots.
function airframeLoft(stations,material,name){
  const v=[],idx=[];
  for(const [z,w,top,bottom] of stations){
    for(const [x,y] of [[0,top],[w*.58,top*.83],[w,top*.14],[w*.88,bottom*.68],[0,bottom],[-w*.88,bottom*.68],[-w,top*.14],[-w*.58,top*.83]])v.push(x,y,z);
  }
  for(let j=0;j<stations.length-1;j++)for(let i=0;i<8;i++){const a=j*8+i,b=j*8+(i+1)%8,c=a+8,d=b+8;idx.push(a,c,b,b,c,d);}
  for(let i=1;i<7;i++){idx.push(0,i,i+1);const b=(stations.length-1)*8;idx.push(b,b+i+1,b+i);}
  const g=new THREE.BufferGeometry();
  if(material===prototypeHull){
    // Separate the longitudinal panels at the chines while smoothing along the nose.
    const panels=[],faces=[];
    for(let side=0;side<8;side++){const base=panels.length/3;for(let j=0;j<stations.length;j++)for(const k of [side,(side+1)%8])panels.push(...v.slice((j*8+k)*3,(j*8+k)*3+3));for(let j=0;j<stations.length-1;j++){const a=base+j*2;faces.push(a,a+2,a+1,a+1,a+2,a+3);}}
    // Keep both ends closed with independent normals.
    for(const end of [0,stations.length-1]){const base=panels.length/3;panels.push(...v.slice(end*24,end*24+24));for(let i=1;i<7;i++)faces.push(...(end?[base,base+i+1,base+i]:[base,base+i,base+i+1]));}
    g.setAttribute('position',new THREE.Float32BufferAttribute(panels,3));g.setIndex(faces);
  }else{g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setIndex(idx);}
  g.computeVertexNormals();return airframeMesh(g,material,name);
}
airframeLoft([[-10.8,.025,.015,-.015],[-8.5,.46,.16,-.13],[-6.4,.92,.36,-.29],[-4.4,1.42,.65,-.43],[-2,2.08,.78,-.48],[.6,2.48,.64,-.44],[2.8,2.22,.42,-.29],[4.5,1.84,.17,-.16]],prototypeHull,'Blended chine fuselage');
// Closed, tapered lifting surfaces: broad planes with thin intentional edges.
function airframeSurface(points,thickness,material,name){
 const v=[],idx=[],n=points.length;
 for(const side of [-1,1])for(let i=0;i<n;i++){const p=points[i];v.push(p[0],p[1]+side*thickness[i]/2,p[2]);}
 const outline=points.map(p=>new THREE.Vector2(p[0],p[2]));
 for(const t of THREE.ShapeUtils.triangulateShape(outline,[])){const [a,b,c]=t.map(i=>points[i]);if((b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2])<0)t.reverse();idx.push(...[...t].reverse(),...t.map(i=>i+n));}
 const area=points.reduce((sum,p,i)=>{const q=points[(i+1)%n];return sum+p[0]*q[2]-q[0]*p[2];},0);
 for(let i=0;i<n;i++){const j=(i+1)%n,wall=[i,i+n,j,j,i+n,j+n];if(area<0)wall.reverse();idx.push(...wall);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setIndex(idx);const crisp=g.toNonIndexed();g.dispose();crisp.computeVertexNormals();
 // Average only faces on the same skin; never round the knife edges into the underside.
 const pos=crisp.attributes.position,norm=crisp.attributes.normal,skinVertices=new Map();
 const skinCount=THREE.ShapeUtils.triangulateShape(outline,[]).length*6;
 for(let i=0;i<skinCount;i++){const key=[pos.getX(i),pos.getY(i),pos.getZ(i),norm.getY(i)>0?1:-1].join(',');if(!skinVertices.has(key))skinVertices.set(key,[]);skinVertices.get(key).push(i);}
 for(const ids of skinVertices.values()){const avg=new THREE.Vector3();for(const i of ids)avg.add(new THREE.Vector3().fromBufferAttribute(norm,i));avg.normalize();for(const i of ids)norm.setXYZ(i,avg.x,avg.y,avg.z);}
 crisp.computeBoundingSphere();return airframeMesh(crisp,material,name);
}
function hingeSurface(mesh,start,end,side,kind){
 const pivot=new THREE.Group();pivot.name=kind+' hinge';pivot.position.copy(start);
 ship.remove(mesh);mesh.position.sub(start);pivot.add(mesh);ship.add(pivot);
 const axis=end.clone().sub(start).normalize();if(axis.x<0)axis.negate();
 airframeControls.push({pivot,axis,side,kind,angle:0});
}
for(const s of [-1,1]){
 // Cut the elevon out of the wing: moving surfaces have real clearance, not an overlay.
 airframeSurface([[s*.78,.16,-6.8],[s*2.0,.15,-4.7],[s*7.65,-.08,.45],[s*7.25,-.05,1.28],[s*6.88,-.031,1.456],[s*6.88,.005,.955],[s*2.975,.22,2.675],[s*2.975,.17,3.30],[s*1.18,.3,2.5]], [.15,.35,.035,.035,.045,.045,.10,.21,.42],prototypeWing,'Swept diamond wing');
 const elevon=airframeSurface([[s*3.025,.22,2.72],[s*6.85,.005,.995],[s*6.85,-.03,1.47],[s*3.025,.17,3.288]],[.095,.04,.035,.075],prototypeControl,'Flush elevon');
 hingeSurface(elevon,new THREE.Vector3(s*3.025,.22,2.72),new THREE.Vector3(s*6.85,.005,.995),s,'elevon');
 const tail=airframeSurface([[s*1.62,.38,.4],[s*3.05,1.75,2.55],[s*3.18,1.77,3.3],[s*2.05,.3,4.48]],[.14,.055,.035,.13],prototypeWing,'Canted ruddervator');
 hingeSurface(tail,new THREE.Vector3(s*1.835,.34,2.44),new THREE.Vector3(s*3.115,1.76,2.925),s,'tail');
 // A recessed dark inlet blends beneath each shoulder, without external pods.
 airframeLoft([[-3.45,.42,.24,-.24],[-2.85,.55,.31,-.32],[1.7,.6,.31,-.3],[4.1,.5,.22,-.22]],prototypeHot,'Engine channel').position.set(s*1.48,-.2,0);
 const nozzle=airframeMesh(new THREE.CylinderGeometry(.47,.53,.7,12,1,true),prototypeHot,'Titanium nozzle');nozzle.rotation.x=Math.PI/2;nozzle.position.set(s*1.48,-.17,4.22);nozzle.scale.z=.7;
 const rim=airframeMesh(new THREE.TorusGeometry(.455,.035,4,16),prototypeEdge,'Nozzle lip');rim.position.set(s*1.48,-.17,4.58);rim.scale.y=.7;
 const recess=airframeMesh(new THREE.CircleGeometry(.425,20),new THREE.MeshBasicMaterial({color:0x090c0e}),'Dark exhaust throat');recess.position.set(s*1.48,-.17,4.40);recess.scale.y=.7;
 const glow=airframeMesh(new THREE.CircleGeometry(.34,20),new THREE.MeshBasicMaterial({color:0xffbd80,transparent:true,opacity:.20,blending:THREE.AdditiveBlending,depthWrite:false}),'Recessed engine heat');glow.position.set(s*1.48,-.17,4.42);glow.scale.y=.7;ship.userData.engines.push(glow);
 const pg=new THREE.ConeGeometry(.32,2.5,16,1,true);pg.rotateX(Math.PI/2);pg.translate(0,0,1.25);
 const plume=airframeMesh(pg,new THREE.MeshBasicMaterial({color:0xffc58d,transparent:true,opacity:.35,blending:THREE.AdditiveBlending,depthWrite:false}),'Tapered exhaust');plume.position.set(s*1.48,-.17,4.6);ship.userData.plumes.push(plume);
 const barrel=airframeMesh(new THREE.CylinderGeometry(.10,.14,1.05,10),prototypeHot,'Recessed cannon');barrel.rotation.x=Math.PI/2;barrel.position.set(s*4.8,-.13,-1.975);
}
const cockpit=airframeLoft([[-6.7,.025,.39,.31],[-5.55,.46,.91,.33],[-4.25,.58,1.13,.44],[-2.9,.47,1.04,.52],[-1.75,.025,.79,.55]],prototypeGlass,'Smoked teardrop canopy');
const prototypeSpeedBase=updateSpeedFX;
updateSpeedFX=function(dt){
 prototypeSpeedBase(dt);
 const response=1-Math.exp(-Math.max(0,dt)/.115);
 for(const surface of airframeControls){
  const demand=surface.kind==='elevon'?pitchRate*.12-rollRate*surface.side*.065:pitchRate*.075-rollRate*surface.side*.025;
  const target=crashed||missionComplete?0:THREE.MathUtils.clamp(demand,-.18,.18);
  surface.angle=THREE.MathUtils.lerp(surface.angle,target,response);
  surface.pivot.quaternion.setFromAxisAngle(surface.axis,surface.angle);
 }
 for(const e of ship.userData.engines){e.scale.set(1,.7,1);e.material.opacity=.20+burner*.64;}
 for(const p of ship.userData.plumes){p.material.opacity=.21+burner*.66;p.scale.x=p.scale.y=.78+burner*.22;}
};

const resetAirframeBase=reset;
reset=function(){resetAirframeBase();for(const s of airframeControls){s.angle=0;s.pivot.quaternion.identity();}};

// V38 presentation only: studio-like sky reflection on the existing airframes.
// A tiny static environment is filtered once, without a per-frame render pass.
const airframeSky=document.createElement('canvas');airframeSky.width=256;airframeSky.height=128;
const airframeContext=airframeSky.getContext('2d'),airframeGradient=airframeContext.createLinearGradient(0,0,0,128);
for(const [stop,color] of [[0,'#637b90'],[.38,'#b3bec1'],[.49,'#ded8c8'],[.54,'#555b5a'],[1,'#242b32']])airframeGradient.addColorStop(stop,color);
airframeContext.fillStyle=airframeGradient;airframeContext.fillRect(0,0,256,128);
const airframeMap=new THREE.CanvasTexture(airframeSky);airframeMap.mapping=THREE.EquirectangularReflectionMapping;airframeMap.colorSpace=THREE.SRGBColorSpace;
const airframePMREM=new THREE.PMREMGenerator(renderer),airframeEnvironment=airframePMREM.fromEquirectangular(airframeMap);
airframeMap.dispose();airframePMREM.dispose();
for(const plane of [ship,enemy])plane.traverse(o=>{
  if(!o.isMesh||!o.material.isMeshStandardMaterial)return;
  const m=o.material;m.envMap=airframeEnvironment.texture;m.envMapIntensity=.72;
  if(m.userData.prototype){m.envMapIntensity=m===prototypeGlass?.8:.58;m.needsUpdate=true;return;}
  const glass=o.geometry.type==='SphereGeometry';
  m.roughness=glass?.13:.39;m.metalness=glass?.76:.48;
  if(plane===ship&&!glass)m.color.lerp(new THREE.Color(0x626b70),.32);
  m.needsUpdate=true;
});
// Feather the existing exhaust surface so it reads as heat, not a solid cone.
for(const plume of ship.userData.plumes){
  plume.material.color.setHex(0xffc58d);
  plume.material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 exhaustUV;\n'+shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nexhaustUV=uv;');
    shader.fragmentShader='varying vec2 exhaustUV;\n'+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a*=pow(1.-exhaustUV.y,1.8)*.46;');
  };
  plume.material.needsUpdate=true;
}
// Keep the center of the view clear; reuse the existing streak buffer.
speedGeo.setDrawRange(0,72);speedMat.color.setHex(0xc9d7dc);
const cinematicSpeedBase=updateSpeedFX;
updateSpeedFX=function(dt){
  cinematicSpeedBase(dt);speedMat.opacity*=.62;
  for(const e of ship.userData.engines)e.material.color.setRGB(1,.68,.4);
};
// A single brief flash accompanies the existing impact particles and cleanup.
const cinematicImpactBase=spawnImpactFX;
spawnImpactFX=function(pos,lethal=false,sound=true){
  cinematicImpactBase(pos,lethal,sound);
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:snow.material.map,color:0xffead1,transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));
  mesh.position.copy(pos);mesh.quaternion.copy(camera.quaternion);mesh.scale.setScalar(lethal?13:5);scene.add(mesh);
  const life=lethal?.12:.065;combatFX.push({mesh,v:new THREE.Vector3(),life,maxLife:life,smoke:false});
};

// Transport the camera right vector through vertical flight. Never interpolate
// wrapped Euler angles: +PI and -PI are the same attitude, not a full turn apart.
const viewRight=new THREE.Vector3(1,0,0),viewForward=new THREE.Vector3(),viewUp=new THREE.Vector3(),
  horizonRight=new THREE.Vector3(),viewMatrix=new THREE.Matrix4(),viewRotation=new THREE.Quaternion(),
  shipUpCamera=new THREE.Vector3(),camSegment=new THREE.Vector3();
function updateCamera(dt){
  gunKick*=Math.exp(-dt/.065);hitKick*=Math.exp(-dt/.075);
  camF.set(0,0,-1).applyQuaternion(ship.quaternion).normalize();
  shipUpCamera.copy(worldUp).applyQuaternion(ship.quaternion);
  const cameraShipRight=new THREE.Vector3(1,0,0).applyQuaternion(ship.quaternion);
  const bank=Math.atan2(-cameraShipRight.y,shipUpCamera.y),pi=(keys.ArrowDown?1:0)-(keys.ArrowUp?1:0),
    pull=Math.abs(pi)*THREE.MathUtils.smoothstep(Math.abs(bank),.26,.78),
    alt=Math.max(0,ship.position.y-terrainHeight(ship.position.x,ship.position.z)),
    velocity=THREE.MathUtils.clamp((speed-CRUISE_SPEED)/(TURBO_SPEED-CRUISE_SPEED),0,1),a=1-Math.exp(-dt/.075);
  speedFXClock+=dt*(2+velocity*8);
  camBank=THREE.MathUtils.lerp(camBank,Math.sin(bank)*.055,1-Math.exp(-dt/.19));
  camPos.copy(ship.position).addScaledVector(camF,-12.4-velocity*4.2-pull*1.3-Math.max(0,1/camera.aspect-1)*12).addScaledVector(worldUp,4.8+pull*.45);
  camera.position.lerp(camPos,a);
  // Keep the chase camera out of terrain and out of the aircraft during reversals.
  camSegment.copy(camera.position).sub(ship.position);
  if(camSegment.lengthSq()<100)camera.position.copy(ship.position).addScaledVector(camF,-12).addScaledVector(worldUp,5);
  camera.position.y=Math.max(camera.position.y,terrainHeight(camera.position.x,camera.position.z)+4);
  for(const m of collisionObjects()){
    if(!m.visible)continue;
    const r=(m.userData.collisionR||0)+3,dx=camera.position.x-m.position.x,dz=camera.position.z-m.position.z;
    if(dx*dx+dz*dz<r*r&&Math.abs(camera.position.y-m.position.y)<(m.userData.collisionH||8)+3)
      camera.position.y=m.position.y+(m.userData.collisionH||8)+4;
  }
  look.copy(ship.position).addScaledVector(camF,42+velocity*11+pull*5).addScaledVector(worldUp,-10+pull*2.4);
  viewForward.copy(look).sub(camera.position).normalize();
  viewRight.addScaledVector(viewForward,-viewRight.dot(viewForward));
  if(viewRight.lengthSq()<.001)viewRight.set(1,0,0).applyQuaternion(ship.quaternion);
  viewRight.normalize();
  horizonRight.crossVectors(viewForward,worldUp);
  if(horizonRight.lengthSq()>.002){
    horizonRight.normalize();
    const rollError=Math.atan2(camSegment.crossVectors(viewRight,horizonRight).dot(viewForward),viewRight.dot(horizonRight));
    viewRight.applyAxisAngle(viewForward,THREE.MathUtils.clamp(rollError,-dt*1.5,dt*1.5)*(1-Math.pow(Math.abs(viewForward.y),8))).normalize();
  }
  viewUp.crossVectors(viewRight,viewForward).normalize();
  viewMatrix.makeBasis(viewRight,viewUp,camSegment.copy(viewForward).negate());
  viewRotation.setFromRotationMatrix(viewMatrix);
  viewRotation.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),-camBank));
  camera.quaternion.slerp(viewRotation,1-Math.exp(-dt/.09));
  const groundRush=THREE.MathUtils.clamp((105-alt)/105,0,1),shake=(velocity*.038+groundRush*.014)*(crashed?0:1);
  if(shake>.002){camera.translateX(Math.sin(speedFXClock*31)*shake);camera.translateY(Math.sin(speedFXClock*43)*shake*.72);}
  camera.fov=THREE.MathUtils.lerp(camera.fov,66+velocity*20+pull*2+groundRush*3.5+gunKick*.6+hitKick*.4,1-Math.exp(-dt/.15));
  camera.updateProjectionMatrix();sky.position.copy(camera.position);
}

function resetCameraFrame(){viewRight.set(1,0,0);camBank=0;camera.quaternion.identity();camera.fov=66;camera.lookAt(look.copy(ship.position).add(new THREE.Vector3(0,-10,-42)));}
const resetCameraBase=reset;reset=function(){resetCameraBase();resetCameraFrame();};
const alpineCameraBase=deployAlpine;deployAlpine=function(){alpineCameraBase();resetCameraFrame();};
const tempestCameraBase=deployTempest;deployTempest=function(){tempestCameraBase();resetCameraFrame();};

// One simulation for touch and keyboard. Pointer capture prevents stuck guns
// when a thumb slides off a button; cancellation and blur release every input.
const touchState={x:0,y:0,active:false};let touchPitchInput=0,touchRollInput=0;
const touchUI=document.createElement('div');touchUI.id='touchControls';
touchUI.innerHTML='<div id="stick" aria-label="Flight joystick"><span id="stickDot"></span></div><button id="touchFire" aria-label="Cannon">FIRE</button><button id="touchMissile" aria-label="Hold to lock, release to fire missile">TRACK</button><button id="touchBoost" aria-label="Afterburner">BOOST</button><button id="touchReset" aria-label="Restart">RESET</button>';
document.body.appendChild(touchUI);
const stick=document.getElementById('stick'),stickDot=document.getElementById('stickDot');let stickPointer=null;
function releaseTouch(){touchState.active=false;touchState.x=touchState.y=0;touchPitchInput=touchRollInput=0;stickPointer=null;stickDot.style.transform='';for(const k of ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','KeyZ','KeyX'])keys[k]=false;if(seeker)setSeeker(false);for(const b of touchUI.querySelectorAll('button'))b.classList.remove('active');}
function moveStick(e){const r=stick.getBoundingClientRect();touchState.x=THREE.MathUtils.clamp((e.clientX-r.left-r.width/2)/55,-1,1);touchState.y=THREE.MathUtils.clamp((e.clientY-r.top-r.height/2)/55,-1,1);stickDot.style.transform=`translate(${touchState.x*35}px,${touchState.y*35}px)`;}
stick.addEventListener('pointerdown',e=>{audio();stickPointer=e.pointerId;stick.setPointerCapture(e.pointerId);touchState.active=true;moveStick(e);});
stick.addEventListener('pointermove',e=>{if(e.pointerId===stickPointer)moveStick(e);});
for(const type of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(type,()=>{touchState.active=false;touchState.x=touchState.y=0;stickPointer=null;stickDot.style.transform='';for(const k of ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'])keys[k]=false;});
for(const [id,code] of [['touchFire','Space'],['touchMissile','KeyX'],['touchBoost','KeyZ'],['touchReset','KeyR']]){
  const b=document.getElementById(id);let held=false;
  b.addEventListener('pointerdown',e=>{e.preventDefault();held=true;b.setPointerCapture(e.pointerId);b.classList.add('active');key({code,repeat:false,preventDefault(){}},true);});
  b.addEventListener('pointerup',()=>{if(held){held=false;key({code,repeat:false,preventDefault(){}},false);}b.classList.remove('active');});
  for(const type of ['pointercancel','lostpointercapture'])b.addEventListener(type,()=>{if(held){held=false;keys[code]=false;if(code==='KeyX'&&seeker)setSeeker(false);}b.classList.remove('active');});
}
addEventListener('blur',releaseTouch);document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseTouch();});
function touchAxis(v,max){const a=Math.abs(v),dead=.18;if(a<=dead)return 0;const n=(a-dead)/(1-dead);return Math.sign(v)*Math.pow(n,1.6)*max;}
function updateTouchFlight(){if(!touchState.active)return;keys.ArrowLeft=keys.ArrowRight=keys.ArrowUp=keys.ArrowDown=false;}
let metricsSeconds=0,metricsFrames=0,flightFps=0;
function updateFlightMetrics(dt){metricsSeconds+=dt;metricsFrames++;if(metricsSeconds>1){flightFps=metricsFrames/metricsSeconds;metricsSeconds=metricsFrames=0;}}



// Player-only attitude integration. No target, lock, hostile or camera state is read here.
const flightLocalRate=new THREE.Vector3(),flightStep=new THREE.Quaternion(),flightRight=new THREE.Vector3(),flightUp=new THREE.Vector3();
updateFlight=function(dt){
 if(crashed||missionComplete||missionCompleteTimer>0)return;
 turboBurst=Math.max(0,turboBurst-dt);
 const keyPi=(keys.ArrowDown?1:0)-(keys.ArrowUp?1:0),keyRi=(keys.ArrowRight?1:0)-(keys.ArrowLeft?1:0);
 const targetTouchPitch=touchState.active?touchAxis(-touchState.y,.66):0,targetTouchRoll=touchState.active?touchAxis(touchState.x,.62):0;
 touchPitchInput=THREE.MathUtils.lerp(touchPitchInput,targetTouchPitch,1-Math.exp(-dt/.11));
 touchRollInput=THREE.MathUtils.lerp(touchRollInput,targetTouchRoll,1-Math.exp(-dt/.10));
 const pi=touchState.active?touchPitchInput:keyPi,ri=touchState.active?touchRollInput:keyRi,ab=keys.KeyZ||keys.ShiftLeft||keys.ShiftRight||turboBurst>0;
 burner=THREE.MathUtils.lerp(burner,ab?1:0,1-Math.exp(-dt/(ab?.1:.2)));
 speed=THREE.MathUtils.lerp(speed,CRUISE_SPEED-Math.abs(pi)*10+burner*(TURBO_SPEED-CRUISE_SPEED),1-Math.exp(-dt/.14));
 ;;
 const flicker=1+Math.sin(performance.now()*.027)*.045+Math.sin(performance.now()*.061)*.018;
 for(const e of ship.userData.engines){e.scale.setScalar(.94+burner*.34+flicker*.045);e.material.opacity=.78+burner*.2;}
 for(const p of ship.userData.plumes){p.scale.z=(1.05+burner*1.95)*flicker;p.material.opacity=.66+burner*.32;}
 pitchRate=THREE.MathUtils.lerp(pitchRate,pi*1.25,1-Math.exp(-dt/.17));
 rollRate=THREE.MathUtils.lerp(rollRate,ri*2.2,1-Math.exp(-dt/.09));
 // Integrate both local axes together: no extra pitch and no world-yaw correction during a pull.
 flightLocalRate.set(pitchRate,0,-rollRate);const angularSpeed=flightLocalRate.length();
 if(angularSpeed>1e-8){flightStep.setFromAxisAngle(flightLocalRate.multiplyScalar(1/angularSpeed),angularSpeed*dt);ship.quaternion.multiply(flightStep);}
 tmpF.set(0,0,-1).applyQuaternion(ship.quaternion).normalize();
 flightRight.set(1,0,0).applyQuaternion(ship.quaternion);flightUp.set(0,1,0).applyQuaternion(ship.quaternion);
 const horizontal=Math.hypot(tmpF.x,tmpF.z),bank=Math.atan2(-flightRight.y,flightUp.y);
 // Keep one continuous turn model: bank coordination fades smoothly as local pitch takes over,
 // but never disappears completely during a hard pull.
 const pullBlend=THREE.MathUtils.clamp(Math.abs(pitchRate)/1.25,0,1);
 const coordinationGain=THREE.MathUtils.lerp(1,.28,pullBlend);
 if(horizontal>.001&&coordinationGain>.001){
  flightStep.setFromAxisAngle(worldUp,-(Math.sin(bank)*.55+ri*.18)*horizontal*dt*coordinationGain);
  ship.quaternion.premultiply(flightStep);
 }
 // Neutral settling fades in only after commanded rates have decayed, avoiding a release/reversal handoff.
 const settleGain=(!pi&&!ri)?THREE.MathUtils.clamp(1-Math.max(Math.abs(pitchRate)/.55,Math.abs(rollRate)/1.0),0,1):0;
 if(settleGain>0){
  ship.rotateZ(Math.sin(bank)*.62*horizontal*dt*settleGain);
  ship.rotateX(-tmpF.y*.3*dt*settleGain);
 }
 ship.quaternion.normalize();tmpF.set(0,0,-1).applyQuaternion(ship.quaternion).normalize();
 ship.position.addScaledVector(tmpF,speed*dt);worldTravel+=speed*dt;
 const floor=terrainHeight(ship.position.x,ship.position.z)+3;if(ship.position.y<floor){ship.position.y=floor;crashNow();return;}checkObstacleCollision();
};

// Geometry-led encounters. Player handling, weapons, terrain and airframe stay pinned.
let enemyDetected=false,contactLostTime=0;
const duel={state:'extend',age:0,pursuit:0,close:0,cooldown:0,side:1,reversed:false,merged:false,pressure:0,speed:112,
 course:new THREE.Vector3(0,0,-1),forward:new THREE.Vector3(),playerForward:new THREE.Vector3(),toPlayer:new THREE.Vector3(),right:new THREE.Vector3(),intent:new THREE.Vector3(),aim:new THREE.Vector3(),q:new THREE.Quaternion()};
function duelState(state){
 const previous=duel.state;duel.state=state;duel.age=0;duel.merged=false;duel.reversed=false;duel.course.copy(duel.forward);
 if(state==='extend'&&previous!=='extend')duel.course.applyAxisAngle(worldUp,duel.side*.95).normalize();
 if(state==='break'){duel.pursuit=duel.close=0;duel.cooldown=12;duel.side*=-1;}
 if(state==='engage'&&enemyDetected)announce('BANDIT TURNING IN');
 if(state==='break'&&enemyDetected)announce('BANDIT BREAKING');
 if(state==='extend'&&enemyDetected&&(previous==='press'||previous==='break'))announce('BANDIT EXTENDING');
}
const spawnDuelBase=spawnEnemy;
spawnEnemy=function(first=false){spawnDuelBase(first);duel.forward.set(0,0,-1).applyQuaternion(enemy.quaternion);duelState('extend');duel.course.copy(duel.forward);duel.close=duel.pursuit=duel.pressure=duel.cooldown=0;duel.speed=enemyRole==='ROOKIE'?108:118;duel.side=(kills+worldIndex)%2?1:-1;resetEnemyAttack(first?4:2.5);};
const inactiveDuelBase=updateEnemy;
updateEnemy=function(dt){
 if(!enemyAlive){inactiveDuelBase(dt);return;}
 if(crashed||missionComplete||missionCompleteTimer>0)return;
 lastEnemy.copy(enemy.position);enemyTime+=dt;duel.age+=dt;duel.cooldown=Math.max(0,duel.cooldown-dt);
 const f=duel.forward.set(0,0,-1).applyQuaternion(enemy.quaternion).normalize();
 const pf=duel.playerForward.set(0,0,-1).applyQuaternion(ship.quaternion).normalize();
 const to=duel.toPlayer.copy(ship.position).sub(enemy.position),range=to.length();to.multiplyScalar(1/Math.max(range,.001));
 const initiativeActive=enemyRole==='ACE'&&playerInitiativeUntil>missionElapsed;
 const facing=f.dot(to),behind=pf.dot(to),tail=range<240&&range>25&&facing<-.45&&behind<-.55;
 duel.pursuit=tail?duel.pursuit+dt:Math.max(0,duel.pursuit-dt*.45);
 duel.pressure=behind>.55&&facing>.65&&range<460?duel.pressure+dt:Math.max(0,duel.pressure-dt*2);
 duel.close=range<140?duel.close+dt:Math.max(0,duel.close-dt*.5);
 if(duel.close>2.1&&duel.state!=='break'&&duel.state!=='extend')duelState('break');
 if(duel.pursuit>(enemyRole==='ROOKIE'?3.6:2.8)&&duel.cooldown<=0&&duel.state!=='break'&&duel.state!=='extend')duelState('break');
 if(duel.state==='extend'&&duel.age>(enemyRole==='ACE'?(initiativeActive?2.15:.48):(firstTarget?3.8:3.1))&&(range>(enemyRole==='ACE'?(initiativeActive?235:180):420)||duel.age>(enemyRole==='ACE'?(initiativeActive?2.75:1.1):9)))duelState('engage');
 if(duel.state==='engage'){
  if(range<100)duel.merged=true;
  if(duel.pressure>.35)duelState('press');
  else if((duel.merged&&range>210&&facing<-.15)||(enemyDetected&&duel.age>(enemyRole==='ACE'?4.2:5.6)&&range>520)){duelState('extend');duel.side*=-1;}
 }
 if(duel.state==='break'&&duel.age>(enemyRole==='ACE'?.52:1.65))duelState(enemyRole==='ACE'?'engage':'extend');
 if(duel.state==='press'&&(duel.age>(enemyRole==='ACE'?8.5:4.5)||(duel.age>2.2&&(range>(enemyRole==='ACE'?980:540)||behind<-.62))))duelState('extend');
 const intent=duel.intent,right=duel.right.crossVectors(pf,worldUp).normalize();
 let targetSpeed=enemyRole==='ROOKIE'?CRUISE_SPEED:enemyRole==='ACE'?TURBO_SPEED-4:CRUISE_SPEED+10,turn=enemyRole==='ROOKIE'?.9:enemyRole==='ACE'?1.82:1.12;
 if(duel.state==='extend'){
  intent.copy(duel.course);
  if(initiativeActive){targetSpeed=TURBO_SPEED-12;turn=.96;}else targetSpeed+=enemyRole==='ACE'?4:26;
 }else if(duel.state==='break'){
  right.crossVectors(duel.course,worldUp).normalize();
  intent.copy(duel.course).multiplyScalar(.2).addScaledVector(right,duel.side);
  targetSpeed=enemyRole==='ROOKIE'?CRUISE_SPEED-18:CRUISE_SPEED-10;turn=1.45;
 }else{
  // A lateral offset creates an oblique merge; fade it near contact so passes stay close.
  const offset=duel.state==='engage'?duel.side*Math.min(95,range*.23):0;
  duel.aim.copy(ship.position).addScaledVector(pf,Math.min(range/(targetSpeed+speed),.65)*speed).addScaledVector(right,offset);
  intent.copy(duel.aim).sub(enemy.position);
  if(duel.state==='engage'&&behind>.3&&range>400)targetSpeed=CRUISE_SPEED+18;
  if(duel.state==='press'){targetSpeed=enemyRole==='ACE'?Math.min(TURBO_SPEED+6,Math.max(TURBO_SPEED-4,speed+(range>160?18:6))):Math.min(TURBO_SPEED-6,Math.max(CRUISE_SPEED+8,speed+(range>160?22:-3)));turn=enemyRole==='ACE'?2.05:1.25;}
 }
 const clearance=enemyRole==='SKIMMER'?42:enemyRole==='CLIMBER'?90:62;
 // Stay in the player's altitude band; a climber's modest high-side pass is bounded.
 const altitude=Math.max(terrainHeight(enemy.position.x,enemy.position.z)+clearance,ship.position.y+(enemyRole==='CLIMBER'&&duel.state==='engage'?55:8));
 intent.normalize();intent.y=THREE.MathUtils.clamp((altitude-enemy.position.y)/210,-.28,.34);intent.normalize();
 const dir=steerAroundObstacles(enemy.position,intent,clearance);
 duel.q.setFromUnitVectors(new THREE.Vector3(0,0,-1),dir);
 // Bounded angular speed prevents instantaneous flips at the merge.
 enemy.quaternion.rotateTowards(duel.q,turn*dt);
 duel.speed=THREE.MathUtils.lerp(duel.speed,targetSpeed,1-Math.exp(-dt/.65));
 enemy.position.addScaledVector(duel.forward.set(0,0,-1).applyQuaternion(enemy.quaternion),duel.speed*dt);
 enemy.position.y=Math.max(enemy.position.y,terrainHeight(enemy.position.x,enemy.position.z)+16);
 separateEnemyFromObstacles();enemyVel.copy(enemy.position).sub(lastEnemy).divideScalar(Math.max(dt,.001));
 enemyCourse.copy(duel.forward);
};
// Existing tracers/damage, with a longer warning and breathing room for the easier roles.
enemyFireSolution=function(){
 if(!enemyAlive||crashed||missionComplete||missionCompleteTimer>0||enemyTime<3||duel.state==='extend'||duel.state==='break')return false;
 const aim=ship.position.clone().sub(enemy.position),range=aim.length();
 if(range<80||range>(enemyRole==='ACE'?500:420))return false;
 const forward=new THREE.Vector3(0,0,-1).applyQuaternion(enemy.quaternion);
 return forward.dot(aim.multiplyScalar(1/Math.max(range,.001)))>(enemyRole==='ACE'?.94:.97)&&enemyLOS();
};


// Selected V40 installation, V41/V42 SAMs, V43/V44 impact effects. No mission wrappers.
for(const child of [...launchSite.children])launchSite.remove(child);
const launchSteel=new THREE.MeshStandardMaterial({color:0x4b5458,roughness:.74,metalness:.42});
const launchDark=new THREE.MeshStandardMaterial({color:0x2e3539,roughness:.82,metalness:.28});
const launchConcrete=new THREE.MeshStandardMaterial({color:0x8b8272,roughness:.96,metalness:.02});
const launchTank=new THREE.MeshStandardMaterial({color:0x7d817c,roughness:.72,metalness:.24});
const launchBeaconMat=new THREE.MeshBasicMaterial({color:0xe9a05e});
function launchBox(w,h,d,x,y,z,mat=launchSteel){
 const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;launchSite.add(m);return m;
}
function launchCylinder(rt,rb,h,x,y,z,mat=launchTank,rotZ=0){
 const m=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,14),mat);m.position.set(x,y,z);m.rotation.z=rotZ;m.castShadow=true;m.receiveShadow=true;launchSite.add(m);return m;
}
function launchBeacon(x,y,z,r=1.25){const m=new THREE.Mesh(new THREE.SphereGeometry(r,8,6),launchBeaconMat);m.position.set(x,y,z);launchSite.add(m);return m;}
const launchGround=-90;
// Broad concrete pad and service apron establish scale from miles out.
launchBox(166,4,112,0,launchGround+2,0,launchConcrete);
launchBox(118,2,26,0,launchGround+3,67,launchConcrete);
// Twin gantry towers with chunky vertical mass and sparse catwalks.
for(const x of[-34,34]){
 launchBox(8,104,8,x,launchGround+52,0,launchDark);
 launchBox(3.5,100,3.5,x-9,launchGround+50,0,launchSteel);
 launchBox(3.5,100,3.5,x+9,launchGround+50,0,launchSteel);
 for(const y of[launchGround+18,launchGround+42,launchGround+66])launchBox(25,3,5,x,y,0,launchSteel);
 launchBeacon(x,launchGround+106,0,1.4);
}
launchBox(86,6,14,0,launchGround+84,0,launchSteel);
launchBox(68,3,10,0,launchGround+52,0,launchDark);
// Central launch cradle / service core.
launchBox(18,25,18,0,launchGround+14,-6,launchDark);
launchBox(22,3,18,0,launchGround+27,-3,launchSteel);
// Tanks, hangar and instrumentation mast make the complex asymmetrical and authored.
for(const x of[-61,61])launchCylinder(10,10,30,x,launchGround+15,25,launchTank);
launchBox(38,17,28,-59,launchGround+8.5,-42,launchConcrete);
launchBox(40,2.5,30,-59,launchGround+18,-42,launchDark);
launchBox(2.5,54,2.5,66,launchGround+27,-34,launchDark);
launchBox(13,2,3,66,launchGround+48,-34,launchSteel);
launchBeacon(66,launchGround+55,-34,1.2);
for(const z of[-30,-8,14,36])launchBeacon(0,launchGround+5,z,.7);

const samConcrete=new THREE.MeshStandardMaterial({color:0x4a4943,roughness:.96,metalness:.05});
const samSteel=new THREE.MeshStandardMaterial({color:0x333b3d,roughness:.58,metalness:.58});
const samDark=new THREE.MeshStandardMaterial({color:0x171d20,roughness:.72,metalness:.42});
const samLightMat=new THREE.MeshBasicMaterial({color:0xff7b3c});
function makeSamSite(dx,dz,index){
 const g=new THREE.Group(),pad=new THREE.Mesh(new THREE.CylinderGeometry(16,19,1.7,12),samConcrete);
 pad.position.y=.85;g.add(pad);
 const bunker=new THREE.Mesh(new THREE.BoxGeometry(19,5.5,12),samDark);bunker.position.set(-7,3.5,4);g.add(bunker);
 const pedestal=new THREE.Mesh(new THREE.CylinderGeometry(3.3,4.5,4,10),samSteel);pedestal.position.set(6,2.4,-3);g.add(pedestal);
 const rack=new THREE.Group();rack.position.set(6,6,-3);rack.rotation.x=-.16;g.add(rack);
 for(const x of[-3.2,-1.05,1.05,3.2]){
  const tube=new THREE.Mesh(new THREE.CylinderGeometry(.52,.62,9.5,8),samSteel);
  tube.rotation.x=Math.PI/2;tube.position.set(x,0,-1.2);rack.add(tube);
 }
 const mast=new THREE.Mesh(new THREE.CylinderGeometry(.3,.48,16,7),samSteel);mast.position.set(-10,8,-4);g.add(mast);
 const light=new THREE.Mesh(new THREE.SphereGeometry(.7,8,6),samLightMat.clone());light.position.set(-10,16.4,-4);g.add(light);
 const x=launchSite.position.x+dx,z=launchSite.position.z+dz,y=terrainHeight(x,z);
 g.position.set(x,y+.1,z);g.rotation.y=index*.72-.34;scene.add(g);
 return{group:g,position:new THREE.Vector3(x,y+10,z),disabled:false,light,index,lock:0,stage:0,cooldown:index*.12,lastCue:-99,hotUntil:-99};
}
function disposeOwnTree(root){
 if(!root)return;
 root.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material&&!Object.values({samConcrete,samSteel,samDark,samLightMat}).includes(o.material)){try{o.material.dispose()}catch{}}});
 scene.remove(root);
}
function disposeSamMissile(h){if(!h)return;h.mesh.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)try{o.material.dispose()}catch{}});scene.remove(h.mesh)}
function syncSamMissileAlias(){sam.missile=sam.missiles[0]||null}
function removeSamMissile(target=null){if(target){const i=sam.missiles.indexOf(target);if(i>=0)sam.missiles.splice(i,1);disposeSamMissile(target)}else{for(const h of sam.missiles)disposeSamMissile(h);sam.missiles.length=0}syncSamMissileAlias()}
function clearSamNetwork(){removeSamMissile();for(const s of sam.sites){s.group.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material&&!([samConcrete,samSteel,samDark].includes(o.material)))try{o.material.dispose()}catch{}});scene.remove(s.group)}sam.sites.length=0;sam.lock=0;sam.stage=0;sam.site=null;sam.lastLaunch=-99}
function setupSamNetwork(){clearSamNetwork();const specs=[[-560,510],[540,190],[120,-520]];sam.sites=specs.map((p,i)=>makeSamSite(p[0],p[1],i));sam.lock=0;sam.stage=0;sam.site=null;sam.lastCue=-99;sam.lastLaunch=-99}
function samLineClear(site){const a=site.position,b=ship.position;for(let i=1;i<=9;i++){const t=i/10,x=THREE.MathUtils.lerp(a.x,b.x,t),z=THREE.MathUtils.lerp(a.z,b.z,t),y=THREE.MathUtils.lerp(a.y,b.y,t);if(terrainHeight(x,z)+18>y)return false}return true}
function launchSam(site){if(sam.missiles.length>=(mission.destroyed?2:1)||missionElapsed-sam.lastLaunch<.75)return;samLaunchBurst(site);const m=new THREE.Group(),body=new THREE.Mesh(new THREE.CylinderGeometry(.19,.26,3.2,8),new THREE.MeshStandardMaterial({color:0xc9c5b6,metalness:.38,roughness:.44}));body.rotation.x=Math.PI/2;m.add(body);const nose=new THREE.Mesh(new THREE.ConeGeometry(.25,.75,8),new THREE.MeshBasicMaterial({color:0xff633a}));nose.rotation.x=-Math.PI/2;nose.position.z=-1.95;m.add(nose);const flame=new THREE.Mesh(new THREE.ConeGeometry(.23,2.1,8),new THREE.MeshBasicMaterial({color:0xff6b31,transparent:true,opacity:.94,blending:THREE.AdditiveBlending,depthWrite:false}));flame.rotation.x=-Math.PI/2;flame.position.z=2.45;m.add(flame);const start=site.position.clone().addScaledVector(worldUp,4),initial=ship.position.clone().addScaledVector(worldUp,95).sub(start).normalize();m.position.copy(start);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,-1),initial);scene.add(m);const h={mesh:m,v:initial.multiplyScalar(238),life:8,trail:0,warn:0,smoke:0,near:false,site};sam.missiles.push(h);syncSamMissileAlias();sam.lastLaunch=missionElapsed;site.lock=0;site.stage=0;site.hotUntil=missionElapsed+2.4;site.cooldown=mission.destroyed?1.05:(site.index===2?6.5:1.55);sam.site=site;announce('SAM LAUNCH — '+clockBearing(start)+" O'CLOCK");flashScreen(.1);chirp(1060,.07,.045);chirp(1450,.11,.04,.07)}
function updateOneSamMissile(h,dt){h.life-=dt;h.trail-=dt;h.warn-=dt;h.smoke-=dt;if(h.warn<=0){chirp(960,.04,.024);h.warn=.36}if(h.trail<=0){spawnMissileTrail(h.mesh.position,h.v);h.trail=.035}if(h.smoke<=0){spawnV43SamSmoke(h.mesh.position,h.v);h.smoke=.065}const previous=h.mesh.position.clone(),up=worldUp.clone().applyQuaternion(ship.quaternion),bank=Math.abs(Math.atan2(up.x,up.y));const defensive=THREE.MathUtils.clamp((bank-.55)/.45,0,1)*((keys.ArrowUp||keys.ArrowDown)?1:.25)*(burner>.48?1:.7);const lead=ship.position.clone().addScaledVector(new THREE.Vector3(0,0,-1).applyQuaternion(ship.quaternion),speed*.09),desired=lead.sub(h.mesh.position).normalize().multiplyScalar(mission.destroyed?326:308),turnRate=(mission.destroyed?3.05:2.78)*(1-defensive*.58);h.v.lerp(desired,1-Math.exp(-dt*turnRate));h.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,-1),h.v.clone().normalize());h.mesh.position.addScaledVector(h.v,dt);const travel=h.mesh.position.clone().sub(previous),toShip=ship.position.clone().sub(previous),u=THREE.MathUtils.clamp(toShip.dot(travel)/Math.max(.001,travel.lengthSq()),0,1),closest=previous.clone().addScaledVector(travel,u),hit=closest.distanceToSquared(ship.position)<72;if(!h.near&&!hit&&closest.distanceToSquared(ship.position)<440){h.near=true;hostileNearMiss()}const sceneryHit=scenerySegmentHit(previous,h.mesh.position,1.5,2,false),blocked=h.mesh.position.y<=terrainHeight(h.mesh.position.x,h.mesh.position.z)+4||!!sceneryHit;if(hit&&!blocked){const p=h.mesh.position.clone();removeSamMissile(h);hostileMissileBurst(p);hitKick=Math.max(hitKick,1.15);flashScreen(.42);chirp(48,.18,.075);hitPlayer();return}if(blocked||h.life<=0){
 const p=sceneryHit||h.mesh.position.clone(),site=h.site;removeSamMissile(h);hostileMissileBurst(p);
 if(blocked&&site&&!site.disabled){
  site.hotUntil=missionElapsed+3.25;
  site.cooldown=Math.max(site.cooldown||0,3.1);
  site.stage=Math.max(site.stage||0,2);
  site.lock=Math.min(site.lock||0,.28);
  announce('SAM EXPOSED — COUNTER');
 }else announce('SAM EVADED');
 chirp(430,.06,.032);chirp(690,.075,.024,.05);
}}
function updateSamMissiles(dt){for(const h of [...sam.missiles])updateOneSamMissile(h,dt);syncSamMissileAlias()}
function samExposure(s){
 if(s.disabled)return null;
 const agl=Math.max(0,ship.position.y-terrainHeight(ship.position.x,ship.position.z)),range=s.position.distanceTo(ship.position),maxRange=s.range||(mission.destroyed?1550:1900);
 if(range>maxRange||!samLineClear(s))return null;
 // The valley floor is the radar-clean kill lane. Low flight only buys safety when the pilot
 // deliberately tucks toward authored terrain; dead-center penetration is fast but exposed.
 const crossTrack=Math.abs(ship.position.x-valleyCenter(ship.position.z));
 const clutter=.30+.70*THREE.MathUtils.smoothstep(agl,16,95);
 const centerLane=1+.68*(1-THREE.MathUtils.smoothstep(crossTrack,110,310));
 const terrainTuck=.70+.30*THREE.MathUtils.smoothstep(crossTrack,210,430);
 const highExposure=1+THREE.MathUtils.smoothstep(agl,105,195)*1.05;
 const rangeQuality=THREE.MathUtils.clamp(1-(range/maxRange)*.24,.74,1);
 return{site:s,range,agl,exposure:clutter*centerLane*terrainTuck*highExposure*rangeQuality}
}
function updateSamNetwork(dt){
 if(mission.phase==='briefing'||worldIndex!==0||crashed||missionComplete||missionCompleteTimer>0){removeSamMissile();return}
 updateSamMissiles(dt);

 // Preserve the new open-air approach. The first battery can be seen waking on the ridge,
 // but the network does not begin accumulating a real track until the aircraft reaches
 // the valley mouth. Once armed, retreating does not magically reset the encounter.
 if(!mission.destroyed&&!mission.ingressArmed&&ship.position.z>=950){
  for(const s of sam.sites){
   if(s.disabled)continue;
   s.cooldown=Math.max(0,(s.cooldown||0)-dt);
   s.lock=Math.max(0,(s.lock||0)-dt*1.8);
   s.stage=0;
  }
  sam.site=null;sam.lock=0;sam.stage=0;
  return;
 }

 let leadSite=null,leadScore=-1;
 for(const s of sam.sites){
  if(s.disabled)continue;
  s.cooldown=Math.max(0,(s.cooldown||0)-dt);
  const c=samExposure(s);
  if(!c){
   s.lock=Math.max(0,(s.lock||0)-dt*(mission.detected?.88:1.25));
   if(s.lock<=.02)s.stage=0;
  }else{
   const baseLock=mission.destroyed?.82:(s.index===0?1.08:(s.index>=3?.94:1.02));
   s.lock=Math.min(1,(s.lock||0)+dt/baseLock*c.exposure);
   if(s.stage===0){
    s.stage=1;
    if(missionElapsed-sam.lastCue>1.15){announce(c.agl<70?'RADAR SEARCH — STAY IN THE TERRAIN':'RADAR SEARCH — GET LOW / USE TERRAIN');sam.lastCue=missionElapsed}
    chirp(520,.045,.026);s.lastCue=missionElapsed;
   }else if(s.lock>.46&&s.stage===1){
    s.stage=2;
    if(missionElapsed-sam.lastCue>.7){announce('RADAR TRACK — BREAK LINE OF SIGHT');sam.lastCue=missionElapsed}
    chirp(690,.05,.03);chirp(910,.05,.026,.1);s.lastCue=missionElapsed;
   }
   if(s.lock>=1&&s.cooldown<=0&&sam.missiles.length<(mission.destroyed?2:1)&&missionElapsed-sam.lastLaunch>=.55)launchSam(s);
  }
  const score=(s.stage||0)*2+(s.lock||0);
  if(score>leadScore){leadScore=score;leadSite=s}
 }
 sam.site=leadSite&&leadSite.stage?leadSite:null;sam.lock=leadSite?.lock||0;sam.stage=leadSite?.stage||0;
}

const effects={samTrail:[],launchFx:[],launchFxActive:false,launchFxAge:0};
const samTrailGeo=new THREE.IcosahedronGeometry(1,1);

function spawnV43SamSmoke(pos,velocity){
 const mat=new THREE.MeshBasicMaterial({color:0xd9d7ce,transparent:true,opacity:.52,depthWrite:false,fog:true});
 const mesh=new THREE.Mesh(samTrailGeo,mat);mesh.position.copy(pos);mesh.scale.setScalar(2.4+Math.random()*.9);scene.add(mesh);
 const life=4.2+Math.random()*1.15;
 effects.samTrail.push({mesh,life,maxLife:life,v:velocity.clone().multiplyScalar(.012).add(new THREE.Vector3((Math.random()-.5)*.7,.7+Math.random()*.8,(Math.random()-.5)*.7))});
}

function updateV43SamSmoke(dt){
 for(let i=effects.samTrail.length-1;i>=0;i--){
  const p=effects.samTrail[i];p.life-=dt;p.mesh.position.addScaledVector(p.v,dt);
  p.v.multiplyScalar(Math.exp(-dt*.55));p.v.y+=dt*.2;
  const age=1-p.life/p.maxLife,scale=1+age*2.7;p.mesh.scale.multiplyScalar(1+dt*.31);
  p.mesh.material.opacity=.52*Math.pow(Math.max(0,p.life/p.maxLife),1.25);
  if(p.life<=0){scene.remove(p.mesh);p.mesh.material.dispose();effects.samTrail.splice(i,1);}
 }
}

function samLaunchBurst(site){
 const pos=site.position.clone().addScaledVector(worldUp,3);
 const flash=new THREE.PointLight(0xffa05d,58,360,1.8);flash.position.copy(pos);scene.add(flash);
 const core=new THREE.Mesh(new THREE.SphereGeometry(2.5,10,8),new THREE.MeshBasicMaterial({color:0xffb16e,transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false}));
 core.position.copy(pos);scene.add(core);
 effects.launchFx.push({kind:'samflash',mesh:core,light:flash,life:.48,maxLife:.48});
 for(let i=0;i<12;i++)spawnV43SamSmoke(pos.clone().add(new THREE.Vector3((Math.random()-.5)*4,Math.random()*4,(Math.random()-.5)*4)),new THREE.Vector3((Math.random()-.5)*5,10+Math.random()*6,(Math.random()-.5)*5));
}

function spawnLaunchClimax(pos){
 effects.launchFxActive=true;effects.launchFxAge=0;
 const flashMat=new THREE.MeshBasicMaterial({color:0xffe1a8,transparent:true,opacity:1,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false});
 const flash=new THREE.Mesh(new THREE.SphereGeometry(1,18,12),flashMat);flash.position.copy(pos);scene.add(flash);
 const light=new THREE.PointLight(0xff8a42,165,1050,1.55);light.position.copy(pos).addScaledVector(worldUp,20);scene.add(light);
 effects.launchFx.push({kind:'primary',mesh:flash,light,life:1.05,maxLife:1.05});

 const ring=new THREE.Mesh(new THREE.RingGeometry(8,10,64),new THREE.MeshBasicMaterial({color:0xffa65b,transparent:true,opacity:.76,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,toneMapped:false}));
 ring.rotation.x=-Math.PI/2;ring.position.set(pos.x,terrainHeight(pos.x,pos.z)+2,pos.z);scene.add(ring);
 effects.launchFx.push({kind:'shock',mesh:ring,life:1.35,maxLife:1.35});

 // Heavy gantry fragments — enough to sell destruction without feature soup.
 for(let i=0;i<15;i++){
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(2+Math.random()*5,.7+Math.random()*2,4+Math.random()*10),new THREE.MeshStandardMaterial({color:i%3?0x24292b:0x4b4039,roughness:.72,metalness:.5}));
  mesh.position.copy(pos).add(new THREE.Vector3((Math.random()-.5)*36,7+Math.random()*30,(Math.random()-.5)*32));scene.add(mesh);
  const dir=new THREE.Vector3((Math.random()-.5)*1.1,.42+Math.random()*.95,(Math.random()-.5)*1.1).normalize();
  effects.launchFx.push({kind:'debris',mesh,v:dir.multiplyScalar(28+Math.random()*65),spin:new THREE.Vector3((Math.random()-.5)*7,(Math.random()-.5)*9,(Math.random()-.5)*7),life:3.6+Math.random()*1.8,maxLife:5});
 }
 // Blacken and wound the gantry rather than simply making the whole installation disappear.
 for(let i=0;i<launchSite.children.length;i++){
  const child=launchSite.children[i];
  if(i%5===1)child.rotation.z+=(i%2?1:-1)*(.025+Math.random()*.035);
 }
 hitKick=Math.max(hitKick,1.35);flashScreen(.92);
 chirp(46,.28,.075);chirp(118,.22,.055,.06);chirp(310,.13,.035,.13);
}

function updateLaunchClimax(dt){
 for(let i=effects.launchFx.length-1;i>=0;i--){
  const fx=effects.launchFx[i];fx.life-=dt;const t=1-THREE.MathUtils.clamp(fx.life/fx.maxLife,0,1);
  if(fx.kind==='primary'){
   fx.mesh.scale.setScalar(5+110*Math.pow(t,.58));fx.mesh.material.opacity=Math.pow(1-t,2.1);
   if(fx.light)fx.light.intensity=165*Math.pow(1-t,1.7);
  }else if(fx.kind==='shock'){
   fx.mesh.scale.setScalar(1+18*t);fx.mesh.material.opacity=.74*Math.pow(1-t,1.4);
  }else if(fx.kind==='samflash'){
   fx.mesh.scale.setScalar(1+8*t);fx.mesh.material.opacity=.9*Math.pow(1-t,2);
   if(fx.light)fx.light.intensity=58*Math.pow(1-t,1.8);
  }else if(fx.kind==='debris'){
   fx.v.y-=21*dt;fx.mesh.position.addScaledVector(fx.v,dt);
   fx.mesh.rotation.x+=fx.spin.x*dt;fx.mesh.rotation.y+=fx.spin.y*dt;fx.mesh.rotation.z+=fx.spin.z*dt;
   const floor=terrainHeight(fx.mesh.position.x,fx.mesh.position.z)+.6;
   if(fx.mesh.position.y<floor){fx.mesh.position.y=floor;fx.v.multiplyScalar(.25);fx.v.y=Math.abs(fx.v.y)*.12;fx.spin.multiplyScalar(.35);}
  }
  if(fx.life<=0){
   if(fx.light)scene.remove(fx.light);scene.remove(fx.mesh);
   if(fx.mesh.geometry)fx.mesh.geometry.dispose();if(fx.mesh.material)fx.mesh.material.dispose();
   effects.launchFx.splice(i,1);
  }
 }
}

const firestorm={fires:[],secondaries:[],fireAge:0,firestorm:false,egressWarn:0};
const v44FireGeo=new THREE.IcosahedronGeometry(1,1),v44SmokeGeo=new THREE.IcosahedronGeometry(1,1);

function v44MakeFire(pos,scale=1,intensity=1){
 const flameMat=new THREE.MeshBasicMaterial({
  color:0xff6a24,transparent:true,opacity:.9,
  blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false
 });
 const flame=new THREE.Mesh(v44FireGeo,flameMat);
 flame.position.copy(pos);flame.scale.set(5*scale,3.5*scale,5*scale);scene.add(flame);
 const light=new THREE.PointLight(0xff6427,34*intensity,320*scale,1.65);
 light.position.copy(pos).addScaledVector(worldUp,5*scale);scene.add(light);
 const smokeMat=new THREE.MeshBasicMaterial({color:0x17191a,transparent:true,opacity:.42,depthWrite:false,fog:true});
 const smoke=new THREE.Mesh(v44SmokeGeo,smokeMat);
 smoke.position.copy(pos).addScaledVector(worldUp,8*scale);smoke.scale.setScalar(6*scale);scene.add(smoke);
 firestorm.fires.push({flame,light,smoke,phase:Math.random()*10,scale,intensity});
}

function v44SecondaryBlast(pos,scale=1){
 const mat=new THREE.MeshBasicMaterial({
  color:0xffcf87,transparent:true,opacity:1,
  blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false
 });
 const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,14,10),mat);
 mesh.position.copy(pos);scene.add(mesh);
 const light=new THREE.PointLight(0xff8c42,95*scale,650*scale,1.6);
 light.position.copy(pos).addScaledVector(worldUp,8);scene.add(light);
 firestorm.secondaries.push({mesh,light,life:.7,maxLife:.7,scale});
 flashScreen(.28*scale);hitKick=Math.max(hitKick,.45*scale);
 chirp(58,.14,.045);chirp(190,.08,.025,.035);
}

function v44IgniteComplex(origin){
 firestorm.firestorm=true;firestorm.fireAge=0;firestorm.egressWarn=0;
 // Fire pockets across fuel/service areas and launch cradle.
 const points=[
  [-26,3,-8,1.1], [24,4,6,.95], [-54,3,24,.82],
  [52,4,27,.8], [4,5,-28,1.25], [0,14,5,1.0]
 ];
 for(const [dx,dy,dz,s] of points){
  const p=origin.clone().add(new THREE.Vector3(dx,dy,dz));
  p.y=Math.max(p.y,terrainHeight(p.x,p.z)+2);
  v44MakeFire(p,s,1.0+s*.25);
 }
 // Delayed secondary fuel / ordnance cooks off while the player is already leaving.
 firestorm.secondaries.push({pending:true,at:.9,pos:origin.clone().add(new THREE.Vector3(-48,5,22)),scale:.8});
 firestorm.secondaries.push({pending:true,at:2.05,pos:origin.clone().add(new THREE.Vector3(35,10,-12)),scale:1.05});
 firestorm.secondaries.push({pending:true,at:3.6,pos:origin.clone().add(new THREE.Vector3(4,18,8)),scale:.72});
}

function v44UpdateFirestorm(dt){
 if(!firestorm.firestorm)return;
 firestorm.fireAge+=dt;

 // Persistent rolling fire and smoke remain as geographic memory during egress.
 for(const f of firestorm.fires){
  const pulse=.78+.22*Math.sin(firestorm.fireAge*8.2+f.phase);
  f.flame.scale.set(5*f.scale*pulse,3.7*f.scale*(.9+pulse*.18),5*f.scale*pulse);
  f.flame.material.opacity=.72+.2*pulse;
  f.light.intensity=34*f.intensity*(.72+.28*pulse);
  f.smoke.position.y+=dt*(1.8+.8*f.scale);
  f.smoke.position.x+=Math.sin(firestorm.fireAge*.28+f.phase)*dt*.45;
  f.smoke.scale.multiplyScalar(1+dt*.018);
  f.smoke.material.opacity=Math.max(.16,.42-firestorm.fireAge*.006);
 }

 for(let i=firestorm.secondaries.length-1;i>=0;i--){
  const s=firestorm.secondaries[i];
  if(s.pending){
   if(firestorm.fireAge>=s.at){
    v44SecondaryBlast(s.pos,s.scale);
    firestorm.secondaries.splice(i,1);
   }
   continue;
  }
  s.life-=dt;const t=1-THREE.MathUtils.clamp(s.life/s.maxLife,0,1);
  s.mesh.scale.setScalar((5+72*Math.pow(t,.62))*s.scale);
  s.mesh.material.opacity=Math.pow(1-t,2.2);
  s.light.intensity=95*s.scale*Math.pow(1-t,1.7);
  if(s.life<=0){
   scene.remove(s.mesh);scene.remove(s.light);s.mesh.geometry.dispose();s.mesh.material.dispose();
   firestorm.secondaries.splice(i,1);
  }
 }

}

function v44ClearFirestorm(){
 for(const f of firestorm.fires){
  scene.remove(f.flame);scene.remove(f.light);scene.remove(f.smoke);
  f.flame.geometry.dispose();f.flame.material.dispose();
  f.smoke.geometry.dispose();f.smoke.material.dispose();
 }
 firestorm.fires.length=0;
 for(const s of firestorm.secondaries){
  if(s.pending)continue;
  scene.remove(s.mesh);scene.remove(s.light);
  if(s.mesh){s.mesh.geometry.dispose();s.mesh.material.dispose();}
 }
 firestorm.secondaries.length=0;firestorm.firestorm=false;firestorm.fireAge=0;firestorm.egressWarn=0;
}

const vaporGeo=new THREE.IcosahedronGeometry(1,1);const v43VaporMat=new THREE.MeshBasicMaterial({color:0xd8d2c4,transparent:true,opacity:.12,depthWrite:false,fog:true});
effects.vapor=[];
for(let i=0;i<7;i++){const mesh=new THREE.Mesh(vaporGeo,v43VaporMat.clone());scene.add(mesh);effects.vapor.push({mesh,phase:i/7,seed:i*2.17});}
function updateLaunchVapor(){
 const active=worldIndex===0&&!mission.destroyed;
 const t=performance.now()*.001;
 for(const puff of effects.vapor){
  puff.mesh.visible=active;if(!active)continue;
  const phase=(puff.phase+t*.035)%1;
  const sway=Math.sin(t*.24+puff.seed)*5;
  puff.mesh.position.set(launchSite.position.x+8+sway,launchSite.position.y-40+phase*92,launchSite.position.z+4+Math.cos(t*.19+puff.seed)*4);
  const s=4.5+phase*11;puff.mesh.scale.set(s,s*.72,s);
  puff.mesh.material.opacity=.12*(1-phase)*(.7+.3*Math.sin(t*.8+puff.seed));
 }
}

// One owner for Level 1 geography, targeting and lifecycle. North is negative Z.
const LEVEL={startZ:2300,entryZ:-3000,targetX:-300,targetZ:-5700,exitZ:-8500};
// Three authored entrances share the same mission. Only the first selection is random;
// subsequent resets rotate, so adjacent runs never repeat an entrance.
const ENTRY_PATTERNS=Object.freeze([
 // Skim the western apron; the closing western wall invites a gentle rightward correction.
 {id:'LOW_WEST',z:2300,side:-1150,agl:42,aimZ:100,aimSide:-210,aimAgl:42,bank:.10,speed:218},
 // An elevated, nearly central approach gives time to read the ridge and choose a line.
 {id:'HIGH_CENTER',z:2400,side:0,agl:180,aimZ:650,aimSide:-20,aimAgl:110,bank:0,speed:222},
 // Cross from the eastern apron, then roll toward north as the valley mouth comes around.
 {id:'EAST_SWEEP',z:2300,side:850,agl:115,aimZ:650,aimSide:-110,aimAgl:90,bank:-.12,speed:222}
]);
function loadEntryRun(){try{const raw=sessionStorage.getItem('emberwingEntryRun'),v=Number(raw);return raw!==null&&Number.isInteger(v)&&v>=0&&v<ENTRY_PATTERNS.length?v:-1}catch{return -1}}
function saveEntryRun(v){try{sessionStorage.setItem('emberwingEntryRun',String(v))}catch{}}
let entryRun=loadEntryRun();
// Level 1 is one authored mission, not a hidden difficulty lottery.
// The player should be able to learn this valley, understand its threat geometry, and improve by mastery.
const MISSION_VARIANTS=Object.freeze([
 {id:'VALLEY',sam:[1250,1600,1740,1950,2000],cooldown:2.8,bandit:{trigger:340,z:80,side:260,alt:108,delay:.30},escape:{trigger:-6000,z:-6600,side:-620,alt:155,delay:1.3}}
]);
let missionRun=-1;
const mission={phase:'flight',penetrated:false,detected:false,detectClock:0,ingressArmed:false,approachCue:false,destroyed:false,hp:8,lastSalvo:-1,bandit:false,secondBandit:false,escapeBandit:false,selected:'air',messageUntil:0,lastMessage:-10,hitAt:0,variant:0,entry:'LOW_WEST',introUntil:1.55};
let banditReattackClock=0,banditPass=0;
function activeVariant(){return MISSION_VARIANTS[Math.max(0,mission.variant)%MISSION_VARIANTS.length];}
const sam={sites:[],missiles:[],missile:null,lock:0,stage:0,cooldown:0,site:null,lastCue:-99,lastLaunch:-99,smokeClock:0};
const briefing=document.getElementById('briefing'),deploy=document.getElementById('deploy'),radio=document.getElementById('radio');
const compass=document.getElementById('compass'),banditCue=document.getElementById('banditCue'),health=document.getElementById('health'),runTimeUI=document.getElementById('runTime'),runBestUI=document.getElementById('runBest');
let banditKnown=false,banditCueActive=false,banditCueX=0,banditCueY=0,banditRearSide=1;
const banditCueLocal=new THREE.Vector3(),banditCueProjected=new THREE.Vector3(),banditCueInverse=new THREE.Quaternion();
const terrainPulse=(v,c,r,p=4)=>Math.exp(-Math.pow(Math.abs((v-c)/r),p));
const terrainLobe=(x,z,cx,cz,rx,rz,p=4)=>Math.exp(-Math.pow(Math.abs((x-cx)/rx),p)-Math.pow(Math.abs((z-cz)/rz),p));
const valleyCenter=z=>{
 // Keep the authored opening dogleg, then deliberately bleed out the inherited sine-wave wander.
 // The second half settles onto one west/northwest strike axis instead of reversing direction after each beat.
 const openingBlend=THREE.MathUtils.smoothstep(z,-2000,-400);
 const inherited=-320*Math.sin((2600-z)/1800)*(.22+.78*openingBlend);
 const attackAxis=-285*terrainPulse(z,-4800,3300);
 const terminalCommit=-95*terrainPulse(z,-5200,1500);
 const escapeAxis=-90*terrainPulse(z,-6600,1700);
 return inherited-170*terrainPulse(z,220,920)+attackAxis+terminalCommit+escapeAxis;
};
const inheritedTerrain=terrainHeight;
terrainHeight=function(x,z){
 if(worldIndex!==0)return inheritedTerrain(x,z);
 const center=valleyCenter(z),d=Math.abs(x-center);
 const entry=THREE.MathUtils.smoothstep(z,1800,3800);
 const throat=terrainPulse(z,-2150,720);
 const basin=terrainPulse(z,-5650,1050);
 // Hold the valley closed through the escape beat, then release it quickly into northern air.
 const opening=1-THREE.MathUtils.smoothstep(z,-7350,-6500);
 // The mission begins outside the valley. Give the aircraft a broad apron of air,
 // then let the walls close progressively as the player reaches the first ridge.
 const ingressOpen=THREE.MathUtils.smoothstep(z,420,2200);
 const half=440-throat*225+basin*300+opening*1080+ingressOpen*980;
 const floor=-40+entry*205+noiseLand(x*.002,z*.0018)*11+4*Math.sin(z/590);
 const wall=THREE.MathUtils.smoothstep(d,half,half+720);
 // Quiet the generic skyline so the four authored masses own the silhouette.
 const ridge=330+105*noiseLand(x*.0007,z*.0005)+throat*180;
 const foothills=THREE.MathUtils.smoothstep(d,half*.76,half+135)*(30+throat*24);
 const ingressWallWeight=1-ingressOpen*.72;

 // 1. THE RIDGE CHOICE — the eastern wall ends in a long, blade-shaped spur.
 // Its low western toe can be cut closely; the wider west arc stays below the SAM shelf.
 const escarpment=480*terrainLobe(x,z,valleyCenter(220)+625,220,345,940,4);
 const escarpmentCrown=340*terrainLobe(x,z,valleyCenter(120)+525,120,175,570,5);
 const escarpmentToe=115*terrainLobe(x,z,valleyCenter(-40)+330,-40,180,660,4);
 const ridgeSpur=145*terrainLobe(x,z,valleyCenter(-100)+125,-100,130,320,4);
 const westernShelf=35*terrainLobe(x,z,valleyCenter(120)-550,120,300,740,4);

 // 2. THE NARROW THROAT — staggered sheer buttresses, with a low continuous slot.
 // The west prow arrives first; the taller east face fills the forward view on entry.
 const throatWest=365*terrainLobe(x,z,valleyCenter(-1950)-380,-1950,260,700,5);
 const throatEast=525*terrainLobe(x,z,valleyCenter(-2350)+365,-2350,245,760,5);

 // Past the throat, a long shoulder creates the first real line-choice in Level 1.
 // WEST of it is the radar-shadow route: longer and closer to terrain, but the eastern
 // batteries lose line of sight. EAST / inside is the direct attack line: faster, open,
 // and deliberately exposed. The spine is low enough to cross, so this is a commitment,
 // not a wall or a forced tunnel.
 // A shallow saddle preserves the shoulder silhouette without exposing a low western
 // aircraft to the approach battery; climbing above the spine still gives up that cover.
 const shadowSaddle=1-.25*terrainPulse(z,-3650,200);
 const shadowSpine=225*shadowSaddle*terrainLobe(x,z,valleyCenter(-3700)-175,-3700,155,1120,4);
 const shadowCrown=105*shadowSaddle*terrainLobe(x,z,valleyCenter(-3950)-190,-3950,95,760,5);

 // 3. THE BASIN REVEAL — the shadow spine terminates in one monumental shoulder.
 // The target sits behind this mass from the masked western line, then appears at once
 // when the pilot rounds its north face. The eastern side remains the quicker exposed cut.
 const headland=500*terrainLobe(x,z,valleyCenter(-4850)-140,-4850,190,420,4);
 const headlandCrown=300*terrainLobe(x,z,valleyCenter(-4850)-140,-4850,110,300,5);
 // A low western wing prevents the safest wall-hug from seeing around the monument early.
 // It does not close the route: the masked line stays low and wide enough to fly, but the
 // launch complex only appears after the pilot has physically rounded the shoulder.
 const headlandWing=260*terrainLobe(x,z,valleyCenter(-4920)-300,-4920,160,360,4);
 const basinRim=220*terrainLobe(x,z,valleyCenter(-5750)+820,-5750,420,770,4);

 // 4. THE NORTH BREAKOUT — hug the inside of a western fin, then leave its blunt nose.
 // The inner foot stays low; the outer crest gives cover a distinct, readable silhouette.
 const breakoutSpine=255*terrainLobe(x,z,valleyCenter(-6420)-440,-6420,300,760);
 const breakoutCrest=285*terrainLobe(x,z,valleyCenter(-6300)-505,-6300,155,570,5);
 const breakoutGate=150*terrainLobe(x,z,valleyCenter(-6560)+640,-6560,390,430,4);

 return floor+foothills+wall*ridge*(1-opening*.84)*ingressWallWeight+escarpment+escarpmentCrown+escarpmentToe+ridgeSpur+westernShelf+throatWest+throatEast+shadowSpine+shadowCrown+headland+headlandCrown+headlandWing+basinRim+breakoutSpine+breakoutCrest+breakoutGate;
};
function lineClear(a,b,clearance=3){
 const steps=Math.max(10,Math.ceil(a.distanceTo(b)/40));
 for(let i=1;i<steps;i++){const t=i/steps,x=THREE.MathUtils.lerp(a.x,b.x,t),z=THREE.MathUtils.lerp(a.z,b.z,t);if(terrainHeight(x,z)+clearance>THREE.MathUtils.lerp(a.y,b.y,t))return false;}
 return true;
}
function scenerySegmentHit(a,b,padding=0,verticalPad=0,majorOnly=false){
 const dx=b.x-a.x,dz=b.z-a.z,len2=dx*dx+dz*dz;
 if(len2<.001)return null;
 for(const m of scenery){
  if(!m.visible||!m.userData.collisionR)continue;
  const r0=m.userData.collisionR||0,h0=m.userData.collisionH||8;
  if(majorOnly&&!m.userData.mountain&&r0<18&&h0<28)continue;
  const u=THREE.MathUtils.clamp(((m.position.x-a.x)*dx+(m.position.z-a.z)*dz)/len2,0,1);
  if(u<=.025||u>=.975)continue;
  const x=a.x+dx*u,z=a.z+dz*u,r=r0+padding;
  if((x-m.position.x)**2+(z-m.position.z)**2>r*r)continue;
  const y=THREE.MathUtils.lerp(a.y,b.y,u);
  if(Math.abs(y-m.position.y)>h0+verticalPad)continue;
  return new THREE.Vector3(x,y,z);
 }
 return null;
}
samLineClear=site=>lineClear(site.position,ship.position,6)&&!scenerySegmentHit(site.position,ship.position,5,8,true);
function clockBearing(pos){const p=pos.clone().sub(ship.position).applyQuaternion(ship.quaternion.clone().invert());return ((Math.round(Math.atan2(p.x,-p.z)*6/Math.PI)+12)%12)||12;}
function announce(text){
 if(mission.phase!=='flight')return;
 const message=/SAM LAUNCH/.test(text)?'MISSILE INBOUND · '+(sam.site?clockBearing(sam.site.position)+" O'CLOCK":'BREAK'):/BANDIT OVERSHOOT/.test(text)?'BANDIT OVERSHOOT · FOX':/SAM EXPOSED/.test(text)?'SAM EXPOSED · COUNTER':/MISSILE INBOUND/.test(text)?text:/RADAR TRACK|SAM TRACK/.test(text)?'SAM TRACKING':/BANDIT AHEAD|(?:ROOKIE|SKIMMER|CLIMBER|ACE) INBOUND/.test(text)?'BANDIT · '+clockBearing(enemy.position)+" O'CLOCK":/HOSTILE GUNS/.test(text)?'HOSTILE GUNS · BREAK':/TARGET DESTROYED/.test(text)?'TARGET DESTROYED · EXIT NORTH':null;
 if(!message)return;
 if(/BANDIT|HOSTILE GUNS/.test(message))banditKnown=true;
 const gap=/OVERSHOOT|EXPOSED/.test(message)?.35:/TARGET|INBOUND|BANDIT|HOSTILE GUNS/.test(message)?1.1:4;
 if(missionElapsed-mission.lastMessage<gap)return;
 mission.lastMessage=missionElapsed;mission.messageUntil=missionElapsed+2.6;radio.textContent=message;radio.dataset.tone=/TARGET DESTROYED|OVERSHOOT|EXPOSED/.test(message)?'status':'threat';
}
function releaseInputs(){for(const k in keys)keys[k]=false;releaseTouch();silence();}
addEventListener('blur',releaseInputs);document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseInputs();});
const firstFlightUI=document.getElementById('firstFlight');
const firstFlightCount=document.getElementById('firstFlightCount');
const firstFlightDesktop=document.body.dataset.firstFlight==='true'&&innerWidth>700;
let firstFlightReleased=!firstFlightDesktop,firstFlightStarting=false;
function beginFirstFlight(){
 if(!firstFlightDesktop||firstFlightReleased||firstFlightStarting)return;
 firstFlightStarting=true;firstFlightUI.classList.add('departing');
 const steps=['3','2','1'];let i=0;
 setTimeout(()=>{
  firstFlightUI.hidden=true;firstFlightCount.hidden=false;
  const advance=()=>{
   const value=steps[i];firstFlightCount.textContent=value;
   firstFlightCount.classList.remove('pulse');void firstFlightCount.offsetWidth;firstFlightCount.classList.add('pulse');
   if(value==='1'){
    setTimeout(()=>{
     firstFlightCount.hidden=true;firstFlightCount.classList.remove('pulse');firstFlightReleased=true;document.body.dataset.onboarding='false';clock.getDelta();renderer.domElement.focus();
    },540);
    return;
   }
   i+=1;setTimeout(advance,540);
  };
  advance();
 },190);
}
// Base flight/audio/rendering stay intact. There is no simulated time during briefing.
const flightKey=key;
key=function(e,down){
 if(firstFlightDesktop&&!firstFlightReleased){
  if(down&&e.code==='Enter'){e.preventDefault();beginFirstFlight();}
  return;
 }
 if(mission.phase==='briefing'){if(down&&(e.code==='Enter'||e.code==='Space')){e.preventDefault();if(!deploy.disabled)startMission();}return;}
 if(e.code==='KeyR'&&down){e.preventDefault();if(!e.repeat)reset();return;}
 if(e.metaKey||e.ctrlKey){releaseInputs();return;}
 flightKey(e,down);
};
function startMission(){
 if(mission.phase!=='briefing')return;
 releaseInputs();mission.phase='flight';missionElapsed=0;clock.getDelta();
 audio();updateWorld();updateCamera(1/60);renderer.render(scene,camera);
 document.body.dataset.state='flight';briefing.hidden=true;renderer.domElement.focus();
}
deploy.addEventListener('click',startMission);
const compassMarks=[];
for(let deg=0;deg<360;deg+=30){const mark=document.createElement('span');mark.textContent=({0:'N',90:'E',180:'S',270:'W'})[deg]||'·';mark.dataset.north=deg===0?'true':'false';compass.appendChild(mark);compassMarks.push({mark,deg});}
const objectiveItems=[...document.querySelectorAll('#objectives li')];
function updateObjectives(){
 const completed=[mission.penetrated,mission.destroyed,missionComplete];
 const active=completed.findIndex(done=>!done);
 objectiveItems.forEach((item,i)=>{
  const done=String(completed[i]),isActive=String(i===active);
  if(item.dataset.done!==done)item.dataset.done=done;
  if(item.dataset.active!==isActive)item.dataset.active=isActive;
  item.setAttribute('aria-label',item.textContent.replace('✓','').trim()+(completed[i]?' — complete':i===active?' — active':' — pending'));
 });
}
function updateInstruments(){
 updateObjectives();
 const f=heading(),headingDeg=THREE.MathUtils.radToDeg(Math.atan2(f.x,-f.z));
 for(const {mark,deg} of compassMarks){const delta=((deg-headingDeg+540)%360)-180;mark.hidden=Math.abs(delta)>66;mark.style.transform=`translateX(${delta*1.7}px)`;}
 radio.hidden=missionElapsed>mission.messageUntil;
 runTimeUI.textContent=formatTime(missionElapsed);
 const hasBest=Number.isFinite(bestTime);runBestUI.hidden=!hasBest;if(hasBest)runBestUI.textContent='BEST '+formatTime(bestTime);
 health.textContent='▰'.repeat(playerHP)+'▱'.repeat(3-playerHP);
 health.setAttribute('aria-label',`Hull ${playerHP} of 3`);
}
function projectedGeometry(pos,maxRange){
 const dist=pos.distanceTo(ship.position),p=pos.clone().project(camera),onscreen=p.z>-1&&p.z<1&&Math.abs(p.x)<1&&Math.abs(p.y)<1;
 const trackR=Math.min(innerWidth,innerHeight)*.28;
 if(!onscreen||dist>maxRange||!lineClear(ship.position,pos))return {state:0,hard:false,onscreen:false,dist,d:99999,trackR};
 const d=Math.hypot(p.x*.5*innerWidth,(-p.y*.5+.08)*innerHeight);
 return {state:d<trackR?1:0,hard:d<trackR*.7,onscreen,dist,d,trackR};
}
function hideBanditCue(){banditCueActive=false;if(banditCue)banditCue.hidden=true;}
function updateBanditCue(dt){
 if(!banditCue||!enemyAlive||crashed||missionComplete){hideBanditCue();return;}
 banditCueInverse.copy(camera.quaternion).invert();
 banditCueLocal.copy(enemy.position).sub(camera.position).applyQuaternion(banditCueInverse);
 banditCueProjected.copy(enemy.position).project(camera);
 const behind=banditCueLocal.z>0;
 const seenNow=!behind&&Math.abs(banditCueProjected.x)<=.98&&Math.abs(banditCueProjected.y)<=.96;
 if(seenNow)banditKnown=true;
 if(!banditKnown){hideBanditCue();return;}
 const offscreen=behind||Math.abs(banditCueProjected.x)>1.02||Math.abs(banditCueProjected.y)>1.02;
 const reacquired=!behind&&Math.abs(banditCueProjected.x)<.96&&Math.abs(banditCueProjected.y)<.94;
 if((!banditCueActive&&!offscreen)||(banditCueActive&&reacquired)){hideBanditCue();return;}
 let dx,dy;
 if(!behind){dx=banditCueProjected.x;dy=-banditCueProjected.y;}
 else{
  const azimuth=Math.atan2(banditCueLocal.x,-banditCueLocal.z);
  const elevation=Math.atan2(banditCueLocal.y,Math.hypot(banditCueLocal.x,banditCueLocal.z));
  let lateral=Math.sin(azimuth);
  if(Math.abs(lateral)>.20)banditRearSide=Math.sign(lateral)||banditRearSide;
  else lateral=banditRearSide*.20;
  dx=lateral;dy=-Math.sin(elevation)*1.25;
 }
 if(Math.abs(dx)<.001&&Math.abs(dy)<.001)dx=banditRearSide*.20;
 const cx=innerWidth*.5,cy=innerHeight*.5,inset=Math.max(22,Math.min(30,Math.min(innerWidth,innerHeight)*.035));
 const halfW=Math.max(1,cx-inset),halfH=Math.max(1,cy-inset),edgeScale=1/Math.max(Math.abs(dx),Math.abs(dy),.0001);
 const targetX=cx+dx*edgeScale*halfW,targetY=cy+dy*edgeScale*halfH;
 const wasVisible=!banditCue.hidden,follow=wasVisible?1-Math.exp(-dt*18):1;
 banditCueX=THREE.MathUtils.lerp(wasVisible?banditCueX:targetX,targetX,follow);banditCueY=THREE.MathUtils.lerp(wasVisible?banditCueY:targetY,targetY,follow);
 const range=enemy.position.distanceTo(ship.position),close=1-THREE.MathUtils.smoothstep(range,180,1250),opacity=.34+close*.28;
 const angle=THREE.MathUtils.radToDeg(Math.atan2(targetY-cy,targetX-cx));
 banditCue.hidden=false;banditCueActive=true;banditCue.style.left=banditCueX+'px';banditCue.style.top=banditCueY+'px';banditCue.style.opacity=opacity.toFixed(3);banditCue.style.transform=`translate(-50%,-50%) rotate(${angle.toFixed(1)}deg)`;
 banditCue.dataset.rear=behind?'true':'false';
}
const STRIKE_LOCK_RANGE=700,SAM_COUNTER_RANGE=700;
const airGeometry=geometry;
geometry=function(){
 const air=enemyAlive?airGeometry():{state:0,hard:false,d:99999,onscreen:false};
 const ground=mission.destroyed?{state:0,hard:false,d:99999,onscreen:false}:projectedGeometry(rocket.position,STRIKE_LOCK_RANGE);
 let next=ground.state&&(!air.state||ground.d<air.d)?'ground':'air',best=next==='ground'?ground:air;
 for(const site of sam.sites){
  if(site.disabled)continue;
  const retaliatory=site.stage>=2||missionElapsed<(site.hotUntil||-99);
  if(!retaliatory)continue;
  const candidate=projectedGeometry(site.position,SAM_COUNTER_RANGE);
  if(candidate.state&&(!best.state||candidate.d<best.d)){next='sam:'+site.index;best=candidate;}
 }
 if(next!==mission.selected){lockState=lockTimer=lastLock=0;mission.selected=next;}
 return best;
};
function updateTargeting(dt){
 if(!seeker){lockState=lockTimer=lastLock=0;capture.hidden=true;reticle.className='';silence();return;}
 const t=geometry();capture.hidden=false;
 const airReversal=mission.selected==='air'&&playerInitiativeUntil>missionElapsed;
 const counterSite=selectedSam(),samReversal=!!counterSite&&missionElapsed<(counterSite.hotUntil||-99);
 const qualified=t.state&&!keys.Space,need=mission.selected==='ground'?.72:(mission.selected.startsWith('sam:')?(samReversal?.34:.78):(airReversal?.22:(firstTarget?.3:.55)));
 lockTimer=qualified?Math.min(1,lockTimer+dt*(t.hard?1.8:1)):Math.max(0,lockTimer-dt*.7);
 lockState=qualified?(lockTimer>=need?2:1):0;
 if(lockState===2&&lastLock!==2){chirp(980,.09,.045);chirp(1240,.12,.035,.07);}
 lastLock=lockState;reticle.className=capture.className=lockState===2?'lock':lockState===1?'track':'';
 if(audioCtx&&lockGain){lockGain.gain.setTargetAtTime(lockState===2?.022:0,audioCtx.currentTime,.03);}
}
function updateGuidance(){
 // Only a requested weapon designation gets a bracket. No permanent objective marker.
 const site=selectedSam();
 const pos=site&&!site.disabled?site.position:mission.selected==='ground'?rocket.position:mission.selected==='air'&&enemyAlive?enemy.position:null;
 const guideRange=mission.selected==='ground'?STRIKE_LOCK_RANGE:mission.selected.startsWith('sam:')?SAM_COUNTER_RANGE:1350;
 if(!seeker||!pos||!projectedGeometry(pos,guideRange).onscreen){targetUI.hidden=true;return;}
 const p=pos.clone().project(camera);targetUI.hidden=false;targetUI.style.opacity='.75';
 targetUI.style.left=(p.x*.5+.5)*innerWidth+'px';targetUI.style.top=(-p.y*.5+.5)*innerHeight+'px';
 targetUI.className=lockState===2?'lock':'';
}
function selectedSam(){return mission.selected.startsWith('sam:')?sam.sites[Number(mission.selected.slice(4))]:null;}
const airFireMissile=fireMissile;
fireMissile=function(){
 if(mission.selected==='air'){airFireMissile();return;}
 const site=selectedSam();
 if(crashed||(site?site.disabled:mission.destroyed)||missile||missileRearm>0||lockState!==2)return;
 const mesh=new THREE.Group(),body=new THREE.Mesh(new THREE.CylinderGeometry(.16,.2,2.4,8),new THREE.MeshStandardMaterial({color:0xe8ded0,metalness:.35,roughness:.45})),flame=new THREE.Mesh(new THREE.ConeGeometry(.14,1.4,8),new THREE.MeshBasicMaterial({color:0xff7b31}));
 body.rotation.x=Math.PI/2;flame.rotation.x=-Math.PI/2;flame.position.z=1.7;flame.visible=false;mesh.add(body,flame);
 mesh.position.copy(ship.position).add(new THREE.Vector3(5,-.2,-1.5).applyQuaternion(ship.quaternion));mesh.quaternion.copy(ship.quaternion);scene.add(mesh);
 missile={mesh,flame,v:new THREE.Vector3(0,0,-1).applyQuaternion(ship.quaternion).multiplyScalar(speed*.9).addScaledVector(worldUp,-16),life:6,guided:false,age:0,trailClock:0,ignited:false,igniteAt:.09,strikeTarget:true,site,targetPos:(site?site.position:rocket.position).clone()};
 missileRearm=1.2;setSeeker(false);chirp(175,.075,.045);
};
function disableSam(site){
 if(site.disabled)return;
 site.disabled=true;site.light.visible=false;
 site.group.rotation.z=.12;
 site.group.traverse(o=>{if(o.isMesh&&o.material){o.material=o.material.clone();o.material.color?.multiplyScalar(.28);}});
 if(sam.site===site){sam.site=null;sam.lock=0;sam.stage=0;}
 spawnImpactFX(site.position.clone(),true);v44MakeFire(site.position.clone(),.65,.45);
 lockState=lockTimer=lastLock=0;setSeeker(false);
}
function segmentDistance(a,b,p){const d=b.clone().sub(a),u=THREE.MathUtils.clamp(p.clone().sub(a).dot(d)/Math.max(.001,d.lengthSq()),0,1);return a.clone().addScaledVector(d,u).distanceTo(p);}
function destroyTarget(){
 if(mission.destroyed)return;
 mission.destroyed=true;mission.hitAt=missionElapsed;mission.hp=0;rocket.visible=rocketFlame.visible=false;
 spawnLaunchClimax(rocket.position.clone());v44IgniteComplex(rocket.position.clone());
 announce('TARGET DESTROYED');
 mission.detected=true;
 sam.lastLaunch=Math.min(sam.lastLaunch,missionElapsed-.62);
 for(const site of sam.sites){
  if(site.disabled)continue;
  site.cooldown=Math.min(site.cooldown||0,.28);
  site.hotUntil=missionElapsed+3.2;
  site.lock=Math.max(site.lock||0,.38);
  site.stage=Math.max(site.stage||0,1);
 }
 lockState=lockTimer=0;setSeeker(false);
 if(enemyAlive){
  enemyRole='ACE';
  const escapeRange=enemy.position.distanceTo(ship.position);
  if(escapeRange>720){
   const f=heading().clone(),r=new THREE.Vector3().crossVectors(f,worldUp).normalize(),rear=ship.position.clone().addScaledVector(f,-430).addScaledVector(r,duel.side*150);
   rear.y=Math.max(terrainHeight(rear.x,rear.z)+95,ship.position.y+45);enemy.position.copy(rear);
   const intercept=ship.position.clone().addScaledVector(f,220).sub(enemy.position).normalize();
   enemy.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,-1),intercept);enemyCourse.copy(intercept);duel.forward.copy(intercept);
  }
  duelState('engage');duel.speed=Math.max(duel.speed,TURBO_SPEED+4);enemyTime=Math.max(enemyTime,.8);resetEnemyAttack(.28);resetHostileThreat(.5);announce('BANDIT · SIX O\'CLOCK');
 }else if(!mission.escapeBandit){mission.escapeBandit=true;spawnDefender(true);}
}
const airWeapons=updateWeapons;
updateWeapons=function(dt){
 if(!mission.destroyed){
  for(let i=tracers.length-1;i>=0;i--){const t=tracers[i];if(t.friendly===false)continue;const end=t.mesh.position.clone().addScaledVector(t.velocity,dt);
   if(segmentDistance(t.mesh.position,end,rocket.position)<14&&lineClear(t.mesh.position,rocket.position,0)){
    scene.remove(t.mesh);t.mesh.geometry.dispose();t.mesh.material.dispose();tracers.splice(i,1);
    if(t.salvo!==mission.lastSalvo){mission.lastSalvo=t.salvo;mission.hp--;spawnImpactFX(rocket.position.clone(),false);if(mission.hp<=0)destroyTarget();}
   }
  }
 }
 const strike=missile?.strikeTarget?missile:null;
 // The air weapon updater must never steer or resolve a ground missile against a fighter.
 if(strike)missile=null;
 airWeapons(dt);
 if(!strike)return;
 missile=strike;strike.life-=dt;strike.age+=dt;strike.trailClock-=dt;
 if(strike.age>=strike.igniteAt){strike.ignited=true;strike.flame.visible=true;const aim=strike.targetPos.clone().sub(strike.mesh.position).normalize().multiplyScalar(305);strike.v.lerp(aim,1-Math.exp(-dt*5.6));}
 const before=strike.mesh.position.clone();strike.mesh.position.addScaledVector(strike.v,dt);strike.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,-1),strike.v.clone().normalize());
 if(strike.trailClock<=0){spawnMissileTrail(strike.mesh.position,strike.v);strike.trailClock=.04;}
 const hit=(strike.site?!strike.site.disabled:!mission.destroyed)&&segmentDistance(before,strike.mesh.position,strike.targetPos)<14&&lineClear(before,strike.targetPos,0);
 if(hit){removeMissile();if(strike.site)disableSam(strike.site);else destroyTarget();}
 else if(strike.life<=0||!lineClear(before,strike.mesh.position,0)||strike.mesh.position.y<terrainHeight(strike.mesh.position.x,strike.mesh.position.z)+2){hostileMissileBurst(strike.mesh.position.clone());removeMissile();}
};
// Bandit kills have no mission authority; the pilot can press through with every defender alive.
const airKill=explode;
explode=function(){airKill();missionCompleteTimer=0;respawn=999999;};
function spawnDefender(escape=false){
 const spec=escape?activeVariant().escape:activeVariant().bandit;
 spawnEnemy(!escape);
 // Defenders are strike-path interrupters, not chase bait. Spawn them off-axis and aim through
 // the player's future flight path so the first merge demands a bank/pull decision.
 enemyRole='ACE';
 const z=spec.z,x=valleyCenter(z)+spec.side;
 enemy.position.set(x,terrainHeight(x,z)+spec.alt,z);
 const crossingPoint=ship.position.clone().addScaledVector(heading(),escape?300:500);
 const direction=crossingPoint.sub(enemy.position).normalize();
 enemy.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,-1),direction);enemyCourse.copy(direction);duel.forward.copy(direction);duelState('engage');
 duel.speed=escape?TURBO_SPEED+6:TURBO_SPEED;
 enemyDetected=true;enemyTime=0;resetEnemyAttack(Math.min(spec.delay,escape?.38:.30));lastEnemy.copy(enemy.position);
 banditReattackClock=escape?.9:1.2;
}
// Level 1 bandits should be able to punish a straight strike line. Keep terrain LOS authoritative,
// but widen the firing solution enough that an oblique crossing pass is a real threat.
enemyFireSolution=function(){
 if(!enemyAlive||crashed||missionComplete||missionCompleteTimer>0||enemyTime<.35||duel.state==='extend'||duel.state==='break')return false;
 const aim=ship.position.clone().sub(enemy.position),range=aim.length();
 if(range<50||range>(mission.destroyed?820:760))return false;
 const forward=new THREE.Vector3(0,0,-1).applyQuaternion(enemy.quaternion).normalize();
 const cone=mission.destroyed?.78:.82;
 return forward.dot(aim.multiplyScalar(1/Math.max(range,.001)))>cone&&enemyLOS();
};
// The authored ACE is persistent pressure, not a one-pass cutscene. Once it has crossed the player
// and opened enough separation, bend it back toward a predicted intercept so it keeps making readable
// attack runs without teleporting or becoming a permanent tail chase.
const level1EnemyUpdate=updateEnemy;
updateEnemy=function(dt){
 level1EnemyUpdate(dt);
 if(worldIndex!==0||!enemyAlive||enemyRole!=='ACE'||crashed||missionComplete)return;
 banditReattackClock=Math.max(0,banditReattackClock-dt);
 if(banditReattackClock>0)return;
 const toShip=ship.position.clone().sub(enemy.position),range=toShip.length();
 if(range<360)return;
 const forward=new THREE.Vector3(0,0,-1).applyQuaternion(enemy.quaternion).normalize();
 if(forward.dot(toShip.clone().normalize())>-.18)return;
 const playerForward=heading().clone(),right=new THREE.Vector3().crossVectors(playerForward,worldUp).normalize();
 const side=(banditPass%2?1:-1)*(mission.destroyed?85:120);
 const lead=ship.position.clone().addScaledVector(playerForward,mission.destroyed?250:340).addScaledVector(right,side);
 lead.y=Math.max(terrainHeight(lead.x,lead.z)+(mission.destroyed?72:82),ship.position.y+15);
 enemyCourse.copy(lead.sub(enemy.position).normalize());duel.forward.copy(enemyCourse);duel.side*=-1;duelState('engage');
 banditPass++;banditReattackClock=mission.destroyed?1.15:1.55;
 resetEnemyAttack(mission.destroyed?.30:.42);
 announce('BANDIT AHEAD');
};
function updateMission(dt){
 if(crashed||missionComplete)return;
 const variant=activeVariant();
 // Invisible spatial activation only paces opponents; nothing gates the target or route.
 if(ship.position.z<=LEVEL.entryZ)mission.penetrated=true;
 // The approach should turn into danger in layers, not through one invisible switch.
 // First the eastern battery wakes visually; then its radar is allowed to search; only then
 // does detection accelerate the fighter commitment.
 const firstSam=sam.sites[0];
 if(!mission.approachCue&&ship.position.z<1325){
  mission.approachCue=true;
  chirp(330,.055,.018);chirp(430,.07,.015,.09);
 }
 if(firstSam&&!firstSam.disabled){
  if(mission.approachCue&&!mission.ingressArmed){
   const pulse=.82+.72*(.5+.5*Math.sin(missionElapsed*5.4));
   firstSam.light.visible=true;firstSam.light.scale.setScalar(pulse);
  }else firstSam.light.scale.setScalar(1);
 }
 if(!mission.ingressArmed&&ship.position.z<950)mission.ingressArmed=true;
 const watched=mission.ingressArmed&&sam.stage>=1&&!!sam.site;
 mission.detectClock=watched?Math.min(1.2,mission.detectClock+dt):Math.max(0,mission.detectClock-dt*2.4);
 if(mission.ingressArmed&&!mission.detected&&(mission.detectClock>=.72||sam.stage>=2||!!sam.missile))mission.detected=true;
 // Good masking can postpone the merge, but not erase it. A clean run gets several seconds
 // of geography first; a detected run brings the defender in sooner.
 if(!mission.bandit&&mission.ingressArmed&&(mission.detected||ship.position.z<variant.bandit.trigger)){
  mission.detected=true;mission.bandit=true;spawnDefender();
 }
 if(mission.destroyed&&!mission.escapeBandit&&!enemyAlive){mission.escapeBandit=true;spawnDefender(true);}
 if(mission.destroyed&&ship.position.z<=LEVEL.exitZ){
  missionComplete=true;mission.phase='complete';finalTime=missionElapsed;releaseInputs();removeSamMissile();removeHostileMissile();
  const previousBest=bestTime,newBest=finalTime<previousBest;
  if(newBest){bestTime=finalTime;saveBest(finalTime);}
  const delta=Number.isFinite(previousBest)&&!newBest?finalTime-previousBest:null;
  const bestLine=newBest?`NEW BEST · ${formatTime(bestTime)}`:`PB ${formatTime(bestTime)}${delta!==null?` · +${delta.toFixed(1)}`:''}`;
  audioCtx?.suspend();document.body.dataset.state='complete';completeUI.style.display='grid';
  completeUI.innerHTML=`<div><small>EMBERWING / LEVEL 01</small><h1>EXTRACTED</h1><div class="runTime">${formatTime(finalTime)}</div><small class="${newBest?'best new':'best'}">${bestLine}</small><p>Target destroyed. Aircraft recovered.</p><small>HULL ${playerHP}/3</small><button id="again">FLY AGAIN</button></div>`;
  document.getElementById('again').addEventListener('click',reset);chirp(330,.12,.03);chirp(660,.18,.035,.1);
 }
}
// Keep the vehicle on its pad; no inherited timed liftoff can remove the assignment.
const worldSpectacle=updateV34Spectacle;
updateV34Spectacle=function(){worldSpectacle();rocket.position.set(LEVEL.targetX,terrainHeight(LEVEL.targetX,LEVEL.targetZ)+34,LEVEL.targetZ);rocket.visible=!mission.destroyed;rocketFlame.visible=false;updateLaunchVapor();};
const flightCrash=crashNow;
crashNow=function(reason){flightCrash(reason);audioCtx?.suspend();releaseInputs();};
const roadMaterial=new THREE.MeshStandardMaterial({color:0x655d4c,roughness:1});
const serviceRoad=new THREE.Mesh(new THREE.BufferGeometry(),roadMaterial);scene.add(serviceRoad);

// The launch assignment reads as one severe object in the basin: part weapon,
// part future ruin. Keep the rocket mechanically legible inside a monolithic frame.
towerMat.color.setHex(0x3f403b);towerMat.roughness=.92;towerMat.metalness=.08;
beaconMat.color.setHex(0xff523f);beaconMat.transparent=true;beaconMat.opacity=.78;
const relicStoneMat=new THREE.MeshStandardMaterial({color:0x8e897e,roughness:.98,metalness:0});
const relicVoidMat=new THREE.MeshStandardMaterial({color:0x141817,roughness:.86,metalness:.08});
const launchRelic=new THREE.Group();launchRelic.name='Launch relic shell';launchSite.add(launchRelic);
function relicSlab(w,h,d,x,y,z,mat=relicStoneMat){
 const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
 mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;launchRelic.add(mesh);return mesh;
}
relicSlab(98,11,78,0,-85,1);
const relicLeft=relicSlab(14,154,19,-37,-8,1),relicRight=relicSlab(14,154,19,37,-8,1);
relicLeft.rotation.z=-.024;relicRight.rotation.z=.024;
relicSlab(84,12,19,0,64,1);
relicSlab(58,126,4,0,-10,-14,relicVoidMat);
relicSlab(44,4,8,0,20,-8,relicStoneMat);
function seatServiceRoad(){
 const positions=[],indices=[];
 for(let i=0;i<=60;i++){
  const roadStart=LEVEL.targetZ+500,z=roadStart-i*34,t=i/60,x=THREE.MathUtils.lerp(valleyCenter(roadStart)-55,LEVEL.targetX+105,t);
  for(const side of [-1,1]){const sx=x+side*4;positions.push(sx,terrainHeight(sx,z)+.55,z);}
  if(i<60){const a=i*2;indices.push(a,a+1,a+2,a+1,a+3,a+2);}
 }
 serviceRoad.geometry.dispose();serviceRoad.geometry=new THREE.BufferGeometry();
 serviceRoad.geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));serviceRoad.geometry.setIndex(indices);serviceRoad.geometry.computeVertexNormals();
}
const baseReset=reset;
reset=function(){
 clearSamNetwork();v44ClearFirestorm();
 for(const p of effects.samTrail){scene.remove(p.mesh);p.mesh.material.dispose();}effects.samTrail.length=0;
 for(const fx of effects.launchFx){scene.remove(fx.mesh);if(fx.light)scene.remove(fx.light);fx.mesh.geometry.dispose();fx.mesh.material.dispose();}effects.launchFx.length=0;
 baseReset();
 playerInitiativeUntil=-99;initiativeKind='';banditReattackClock=0;banditPass=0;
 banditKnown=false;banditRearSide=1;banditCueX=banditCueY=0;hideBanditCue();
 missionRun=(missionRun+1)%MISSION_VARIANTS.length;
 Object.assign(mission,{phase:'flight',penetrated:false,detected:false,detectClock:0,ingressArmed:false,approachCue:false,destroyed:false,hp:8,lastSalvo:-1,bandit:false,secondBandit:false,escapeBandit:false,selected:'air',messageUntil:0,lastMessage:-10,hitAt:0,variant:missionRun,introUntil:1.55});
 const variant=activeVariant();
 enemyAlive=false;enemy.visible=false;respawn=999999;missionCompleteTimer=0;
 entryRun=entryRun<0?Math.floor(Math.random()*ENTRY_PATTERNS.length):(entryRun+1)%ENTRY_PATTERNS.length;saveEntryRun(entryRun);
 const entry=ENTRY_PATTERNS[entryRun],x=valleyCenter(entry.z)+entry.side;
 const aimX=valleyCenter(entry.aimZ)+entry.aimSide,startY=terrainHeight(x,entry.z)+entry.agl,aimY=terrainHeight(aimX,entry.aimZ)+entry.aimAgl;
 ship.position.set(x,startY,entry.z);
 // Each run enters on a different authored vector, then converges into the same learnable valley.
 const entryForward=new THREE.Vector3(aimX-x,aimY-startY,entry.aimZ-entry.z).normalize();
 ship.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,-1),entryForward);
 ship.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,-1),entry.bank));
 speed=entry.speed;burner=0;mission.entry=entry.id;
 launchSite.position.set(LEVEL.targetX,terrainHeight(LEVEL.targetX,LEVEL.targetZ)+90,LEVEL.targetZ);launchSite.scale.setScalar(1);
 for(const child of launchSite.children)child.rotation.z=0;
 rocket.scale.setScalar(1);rocket.position.set(LEVEL.targetX,terrainHeight(LEVEL.targetX,LEVEL.targetZ)+34,LEVEL.targetZ);rocket.visible=true;
 // Overlapping threat envelopes: opening shelf, mid-valley, approach, terminal defense, escape battery.
 const specs=[[valleyCenter(-50)+560,-50],[valleyCenter(-1450)-500,-1450],[valleyCenter(-4250)+380,-4250],[valleyCenter(-5300)+470,-5300],[-560,-6400]];
 sam.sites=specs.map(([sx,z],i)=>makeSamSite(sx-launchSite.position.x,z-LEVEL.targetZ,i));
 variant.sam.forEach((range,i)=>sam.sites[i].range=range);
 sam.cooldown=variant.cooldown;sam.smokeClock=0;seatServiceRoad();
 rebuildTerrain(0,Math.round(entry.z/620)*620);positionDistantRidges(0,Math.round(entry.z/620)*620);
 for(const m of scenery)place(m,true,false);clearSpawnCorridor();
 camera.position.copy(ship.position).addScaledVector(entryForward,-16).addScaledVector(worldUp,6.4);resetCameraFrame();
 // Start the existing chase camera on this entrance's heading, including the oblique sweep.
 camera.lookAt(look.copy(ship.position).addScaledVector(entryForward,42).addScaledVector(worldUp,-10));viewRight.set(1,0,0).applyQuaternion(camera.quaternion);
 releaseInputs();audioCtx?.suspend();missionElapsed=0;briefing.hidden=false;document.body.dataset.state='flight';radio.hidden=true;targetUI.hidden=true;capture.hidden=true;
 updateWorld();updateCamera(1/60);renderer.render(scene,camera);
 updateObjectives();deploy.disabled=true;renderer.domElement.focus();
};
const clock=new THREE.Clock();
function loop(){
 requestAnimationFrame(loop);const rawDt=Math.min(clock.getDelta(),.033);
 if(document.hidden)return;
 if(!firstFlightReleased){renderer.render(scene,camera);return;}
 if(mission.phase!=='flight')return;
 const dt=rawDt*(killSlow>0?.42:1);killSlow=Math.max(0,killSlow-rawDt);
 if(!crashed)missionElapsed+=rawDt;
 if(!briefing.hidden&&missionElapsed>=mission.introUntil)briefing.hidden=true;
 if(!crashed){updateTouchFlight();updateFlight(dt);updateDanger(dt);updateWorld();if(enemyAlive)updateEnemy(dt);updateEnemyAttack(dt);updateSamNetwork(dt);updateMission(dt);updateRange(dt);updateCamera(dt);updateSpeedFX(dt);updateCombatFX(dt);updateWeapons(dt);updateV43SamSmoke(dt);updateLaunchClimax(dt);v44UpdateFirestorm(dt);updateTargeting(dt);updateGuidance();updateBanditCue(dt);updateInstruments();}
 renderer.render(scene,camera);
}
reset();
if(firstFlightDesktop){
 firstFlightReleased=false;firstFlightStarting=false;firstFlightUI.hidden=false;firstFlightCount.hidden=true;briefing.hidden=true;document.body.dataset.onboarding='true';
}
requestAnimationFrame(loop);
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
// Read-only diagnostics support repeatable browser verification without an alternate simulation.
window.emberwing=Object.freeze({snapshot:()=>({phase:mission.phase,variant:activeVariant().id,entry:mission.entry,position:ship.position.toArray(),forward:new THREE.Vector3(0,0,-1).applyQuaternion(ship.quaternion).toArray(),quaternion:ship.quaternion.toArray(),speed,altitude:ship.position.y-terrainHeight(ship.position.x,ship.position.z),elapsed:missionElapsed,destroyed:mission.destroyed,hp:playerHP,target:rocket.position.toArray(),targetHP:mission.hp,selected:mission.selected,lock:lockState,seeker,missile:!!missile,crashed,complete:missionComplete,bandit:enemyAlive,banditPosition:enemyAlive?enemy.position.toArray():null,sams:sam.sites.map(s=>s.position.toArray()),samMissile:sam.missiles.length>0,samMissiles:sam.missiles.length,samTracking:sam.stage,samTracks:sam.sites.map(s=>s.stage||0),samDisabled:sam.sites.map(s=>s.disabled),samTrail:effects.samTrail.length,banditRange:enemyAlive?enemy.position.distanceTo(ship.position):null,banditPasses:banditPass,banditKnown,banditCue:banditCueActive&&!banditCue.hidden?[Math.round(banditCueX),Math.round(banditCueY),banditCue.dataset.rear==='true']:null,geometry:projectedGeometry(rocket.position,STRIKE_LOCK_RANGE)}),height:terrainHeight,center:valleyCenter});


// Level 1 bandit flow: target opportunity first, threat second.
// The first ingress defender is staged visibly in the forward hemisphere so the
// player gets a clean guns decision before the ACE is allowed to become a pursuit problem.
let banditOfferActive=false,banditOfferClock=0;
const banditOfferDir=new THREE.Vector3(),banditOfferForward=new THREE.Vector3(),banditOfferRight=new THREE.Vector3(),banditOfferQ=new THREE.Quaternion();
const banditMissLead=new THREE.Vector3(),banditMissRight=new THREE.Vector3();

const banditFlowSpawnDefender=spawnDefender;
spawnDefender=function(escape=false){
 if(escape){banditOfferActive=false;banditFlowSpawnDefender(true);return;}
 const spec=activeVariant().bandit;
 spawnEnemy(true);
 enemyRole='ACE';
 const f=banditOfferForward.copy(heading()).normalize(),r=banditOfferRight.crossVectors(f,worldUp).normalize();
 const side=(entryRun%2?1:-1)*125;
 // Put the jet where the player can actually see and shoot it: roughly 11/1 o'clock,
 // not on a crossing vector that immediately flashes through six.
 enemy.position.copy(ship.position).addScaledVector(f,390).addScaledVector(r,side);
 enemy.position.y=Math.max(terrainHeight(enemy.position.x,enemy.position.z)+82,ship.position.y+18);
 banditOfferDir.copy(f).addScaledVector(r,-Math.sign(side)*.23).normalize();
 enemy.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,-1),banditOfferDir);
 enemyCourse.copy(banditOfferDir);duel.forward.copy(banditOfferDir);duel.course.copy(banditOfferDir);
 duel.state='extend';duel.age=0;duel.speed=185;duel.side=-Math.sign(side)||1;
 enemyDetected=true;enemyTime=0;enemyHP=enemyMaxHP=2;lastEnemy.copy(enemy.position);
 resetEnemyAttack(3.2);resetHostileThreat(3.2);
 banditOfferActive=true;banditOfferClock=2.65;banditReattackClock=2.8;
 announce('BANDIT AHEAD');
};

// During the opening offer, fly one legible crossing arc. Do not run the duel AI yet:
// no snap turn, no six-o'clock teleport, no hostile shot before the player has had a chance.
const banditFlowEnemyUpdate=updateEnemy;
updateEnemy=function(dt){
 if(!(banditOfferActive&&worldIndex===0&&enemyAlive&&!mission.destroyed&&!crashed&&!missionComplete)){
  banditFlowEnemyUpdate(dt);return;
 }
 lastEnemy.copy(enemy.position);enemyTime+=dt;banditOfferClock-=dt;
 const floor=terrainHeight(enemy.position.x,enemy.position.z)+70;
 const desiredY=Math.max(floor,ship.position.y+12);
 banditOfferDir.y=THREE.MathUtils.lerp(banditOfferDir.y,THREE.MathUtils.clamp((desiredY-enemy.position.y)/360,-.08,.10),1-Math.exp(-dt/.38));
 banditOfferDir.normalize();
 banditOfferQ.setFromUnitVectors(new THREE.Vector3(0,0,-1),banditOfferDir);
 enemy.quaternion.rotateTowards(banditOfferQ,.72*dt);
 duel.speed=THREE.MathUtils.lerp(duel.speed,188,1-Math.exp(-dt/.45));
 enemy.position.addScaledVector(banditOfferForward.set(0,0,-1).applyQuaternion(enemy.quaternion),duel.speed*dt);
 enemy.position.y=Math.max(enemy.position.y,terrainHeight(enemy.position.x,enemy.position.z)+18);
 separateEnemyFromObstacles();
 enemyVel.copy(enemy.position).sub(lastEnemy).divideScalar(Math.max(dt,.001));
 enemyCourse.copy(banditOfferForward);duel.forward.copy(banditOfferForward);
 if(banditOfferClock>0)return;
 banditOfferActive=false;

 // Missing the opening shot still creates a dangerous intercept, but not a mathematically
 // perfect merge. Aim through the near-future path with only a small energy advantage so a
 // real lateral break or terrain mask can spoil the pass without making straight flight safe.
 const playerForward=heading().clone(),right=banditMissRight.crossVectors(playerForward,worldUp).normalize();
 banditMissLead.copy(ship.position).addScaledVector(playerForward,175).addScaledVector(right,duel.side*78);
 banditMissLead.y=Math.max(terrainHeight(banditMissLead.x,banditMissLead.z)+72,ship.position.y+10);
 enemyCourse.copy(banditMissLead.sub(enemy.position).normalize());
 duel.forward.copy(enemyCourse);duel.course.copy(enemyCourse);duelState('engage');
 // Hand the bandit into combat with retained energy, not an arcade speed jump.
 // The duel AI can build speed from here, but the player should see acceleration rather than teleportation.
 duel.speed=Math.max(duel.speed,CRUISE_SPEED+8);
 banditReattackClock=.6;
 resetEnemyAttack(.6);resetHostileThreat(1.2);
};

// Make cannon work feel generous without turning it into an aimbot. If the bandit is
// already near the nose, bend new tracers a little harder toward a short lead point.
const banditFlowMakeTracer=makeTracer;
makeTracer=function(side,salvo){
 const before=tracers.length;
 banditFlowMakeTracer(side,salvo);
 if(worldIndex!==0||!enemyAlive||mission.destroyed)return;
 const leadPoint=enemy.position.clone().addScaledVector(enemyVel,.10);
 for(let i=before;i<tracers.length;i++){
  const t=tracers[i];if(t.friendly===false)continue;
  const desired=leadPoint.clone().sub(t.mesh.position),range=desired.length();
  if(range<30||range>560)continue;
  desired.normalize();const current=t.velocity.clone().normalize(),angle=current.angleTo(desired);
  if(angle>.17)continue;
  const assist=THREE.MathUtils.lerp(.58,.30,THREE.MathUtils.smoothstep(range,140,560));
  const speedNow=t.velocity.length();t.velocity.copy(current.lerp(desired,assist).normalize().multiplyScalar(speedNow));
  t.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,-1),t.velocity.clone().normalize());
 }
};

const banditFlowReset=reset;
reset=function(){banditOfferActive=false;banditOfferClock=0;banditFlowReset();};



// Alien encounter: isolated from the canonical bandit and SAM mission.
// All enemies are original geometric designs; Space fires the cannon.
const alienTargets=[];
let alienKills=0,alienBossSpawned=false,alienShotClock=0;
const alienDark=new THREE.MeshStandardMaterial({color:0x151b23,metalness:.77,roughness:.32});
const alienBlack=new THREE.MeshStandardMaterial({color:0x090b10,metalness:.42,roughness:.62});
const alienEye=new THREE.MeshBasicMaterial({color:0xff3d26});
const alienGreen=new THREE.MeshBasicMaterial({color:0x9aff79});
const alienHUD=document.createElement('div');
alienHUD.style.cssText='position:fixed;top:72px;right:22px;z-index:9;pointer-events:none;color:#f3dbc0;font:12px monospace;letter-spacing:2px;text-align:right;text-shadow:0 2px 7px #17101c';
alienHUD.textContent='ALIENS 0 / 3';document.body.appendChild(alienHUD);
function alienPart(group,geometry,material,x=0,y=0,z=0){
 const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);group.add(mesh);return mesh;
}
function alienCreate(boss=false){
 const g=new THREE.Group();
 if(!boss){
  alienPart(g,new THREE.SphereGeometry(6,12,8),alienDark);
  const disc=alienPart(g,new THREE.CylinderGeometry(12,12,2.2,16),alienDark,0,-1,0);
  disc.rotation.z=.08;
  alienPart(g,new THREE.SphereGeometry(2.1,8,6),alienGreen,-3,1,-5);
  alienPart(g,new THREE.SphereGeometry(2.1,8,6),alienGreen,3,1,-5);
  for(const x of[-9,9])alienPart(g,new THREE.ConeGeometry(2,5,6),alienDark,x,-4,0).rotation.z=Math.PI;
 }else{
  // Towering black-armored space tyrant: helmet, cape, red visor, chest reactor.
  alienPart(g,new THREE.ConeGeometry(24,57,4),alienBlack,0,-13,12).rotation.y=Math.PI/4;
  alienPart(g,new THREE.BoxGeometry(25,32,16),alienDark,0,13,0);
  alienPart(g,new THREE.SphereGeometry(15,12,8),alienBlack,0,37,0);
  alienPart(g,new THREE.BoxGeometry(26,4,6),alienEye,0,39,-12);
  alienPart(g,new THREE.ConeGeometry(15,19,4),alienBlack,0,28,-7).rotation.x=Math.PI;
  alienPart(g,new THREE.BoxGeometry(8,8,2),alienEye,0,15,-9);
  for(const x of[-19,19]){
   alienPart(g,new THREE.BoxGeometry(10,32,10),alienDark,x,11,0);
   alienPart(g,new THREE.BoxGeometry(11,20,11),alienBlack,x/2,-13,0);
  }
  const cape=alienPart(g,new THREE.ConeGeometry(27,63,4),alienBlack,0,-3,14);
  cape.rotation.y=Math.PI/4;cape.scale.z=.45;
 }
 scene.add(g);return g;
}
function alienRemoveAll(){
 for(const a of alienTargets){scene.remove(a.mesh);a.mesh.traverse(o=>{if(o.geometry)o.geometry.dispose();});}
 alienTargets.length=0;alienKills=0;alienBossSpawned=false;alienShotClock=0;
 alienHUD.textContent='ALIENS 0 / 3';
}
function alienSpawn(boss=false,index=0){
 const g=alienCreate(boss),f=heading().clone().normalize(),r=new THREE.Vector3().crossVectors(f,worldUp).normalize();
 const distance=boss?460:210+index*74,side=boss?0:[-38,45,-22][index];
 g.position.copy(ship.position).addScaledVector(f,distance).addScaledVector(r,side);
 g.position.y=Math.max(ship.position.y+(boss?24:8),terrainHeight(g.position.x,g.position.z)+(boss?100:70));
 g.rotation.y=Math.atan2(-f.x,-f.z);
 const a={mesh:g,boss,hp:boss?7:2,origin:g.position.clone(),time:index*1.7,alive:true};
 alienTargets.push(a);if(boss){alienBossSpawned=true;announce('BLACK TITAN INBOUND');}
}
function alienUpdate(dt){
 if(crashed||missionComplete||mission.phase!=='flight')return;
 alienShotClock=Math.max(0,alienShotClock-dt);
 for(const a of alienTargets){
  if(!a.alive)continue;
  a.time+=dt;
  a.mesh.position.y=a.origin.y+Math.sin(a.time*(a.boss?.65:1.6))*(a.boss?5:8);
  a.mesh.rotation.z=Math.sin(a.time*.8)*(a.boss?.035:.13);
 }
 if(!keys.Space||alienShotClock>0)return;
 alienShotClock=.12;
 // Require an enemy in the nose cone, with limited aim assist for child-friendly combat.
 const forward=heading().clone().normalize();
 let chosen=null,best=Infinity;
 for(const a of alienTargets){
  if(!a.alive)continue;
  const to=a.mesh.position.clone().sub(ship.position),range=to.length();
  if(range>800||range<15)continue;
  const angle=forward.angleTo(to.normalize());
  const cone=a.boss?.16:.115;
  if(angle<cone&&angle<best){chosen=a;best=angle;}
 }
 if(!chosen)return;
 chosen.hp--;
 chirp(chosen.boss?130:550,.09,.045);
 flashScreen(.065);confirmHit(chosen.hp<=0);
 chosen.mesh.scale.multiplyScalar(chosen.hp>0?.975:1);
 if(chosen.hp>0){announce(chosen.boss?'TITAN HIT':'ALIEN HIT');return;}
 chosen.alive=false;scene.remove(chosen.mesh);
 spawnKillDebris(chosen.mesh.position.clone(),new THREE.Vector3());
 if(chosen.boss){alienHUD.textContent='BLACK TITAN DESTROYED';announce('BLACK TITAN DESTROYED');}
 else{alienKills++;alienHUD.textContent='ALIENS '+alienKills+' / 3';announce('ALIEN DESTROYED');
  if(alienKills===3&&!alienBossSpawned)alienSpawn(true);
 }
}
const alienUpdateWeaponsBase=updateWeapons;
updateWeapons=function(dt){alienUpdateWeaponsBase(dt);alienUpdate(dt);};
const alienResetBase=reset;
reset=function(){alienRemoveAll();alienResetBase();for(let i=0;i<3;i++)alienSpawn(false,i);};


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
