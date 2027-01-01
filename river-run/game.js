import * as THREE from '../vendor/three.module.js';


// Original silhouette studies. Dimensions are in scene units, purely illustrative.
function makeCivilAirframe(THREE,jet=false){
 const T=THREE, root=new T.Group(), pi=Math.PI, sin=Math.sin, cos=Math.cos;
 const mix=(a,b,t)=>a+(b-a)*t, V=(x,y,z)=>new T.Vector3(x,y,z);
 const paint=(color,roughness=.33,metalness=.13)=>new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide});
 const white=paint(0xf5f3ed),carbon=paint(0x212830,.32,.33),silver=paint(0x989b9d,.23,.71),
  line=paint(0x5e6261),dark=paint(0x07090c,.83,0),accent=paint(0xf65916,.31,.05),
  glass=paint(0x122635,.15,.43),glint=paint(0x3c5263,.19,.3);
 const red=new T.MeshBasicMaterial({color:0xff2710}),green=new T.MeshBasicMaterial({color:0x00f8a4}),
 lamp=new T.MeshBasicMaterial({color:0xfffed7});
 const moving=[], batch=new Map();
 // Gather static geometry by finish, maintaining seamless normals at panel joins.
 function part(parent,g,m){
  if(parent!==root){const obj=new T.Mesh(g,m); parent.add(obj);return obj;}
  if(!batch.has(m))batch.set(m,{v:[],n:[],i:[]});
  const b=batch.get(m),base=b.v.length/3;
  for(const n of g.attributes.position.array)b.v.push(n);
  for(const n of g.attributes.normal.array)b.n.push(n);
  if(g.index){for(const i of g.index.array)b.i.push(i+base);}
  else for(let i=0;i<g.attributes.position.count;i++)b.i.push(base+i);
  g.dispose();
 }
 function geometry(v,n,i){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex(i);
  if(n)g.setAttribute('normal',new T.Float32BufferAttribute(n,3));else g.computeVertexNormals();
  return g;
 }
 function patch(m,nu,nv,pt,reverse=false,parent=root){
  const v=[],i=[];
  for(let a=0;a<=nu;a++)for(let b=0;b<=nv;b++){
   const p=pt(a/nu,b/nv);v.push(p.x,p.y,p.z);
   if(a&&b){
    const d=v.length/3-1,c=d-1,h=d-nv-1,k=h-1;
    if(reverse)i.push(k,d,c,k,h,d);else i.push(k,c,d,k,d,h);
   }
  }
  part(parent,geometry(v,null,i),m);
 }
 function oval(m,x,y,z,w,h,d,parent=root){
  part(parent,new T.SphereGeometry(1,20,12).scale(w,h,d).translate(x,y,z),m);
 }
 function tube(m,r,...path){
  const curve=new T.CatmullRomCurve3(path);
  part(root,new T.TubeGeometry(curve,path.length*2,r,6,false),m);
 }
 // Fuselage stations, from spinner or radome to tail cone. Z, radius, roof, belly.
 const stations=jet?
 [[-3.86,.006,-.1,-.12],[-3.65,.27,.09,-.31],[-3.18,.52,.29,-.49],[-2.52,.675,.55,-.61],[-1.72,.75,.86,-.67],[-.98,.77,.95,-.68],[.15,.738,.9,-.61],[1,.64,.72,-.49],[1.95,.463,.46,-.27],[3,.26,.325,-.036],[3.85,.097,.287,.143],[4.07,.008,.24,.215]]:
 [[-2.91,.185,.13,-.21],[-2.74,.366,.25,-.354],[-2.39,.45,.32,-.462],[-1.73,.497,.38,-.491],[-1.48,.515,.442,-.5],[-.83,.58,.819,-.519],[-.31,.581,.86,-.5],[.34,.541,.777,-.426],[1.1,.419,.53,-.272],[2.12,.24,.337,-.058],[3.21,.118,.26,.061],[3.61,.028,.188,.141]];
 function section(z){
  let i=1;while(i<stations.length-1&&stations[i][0]<z)i++;
  const a=stations[i-1],b=stations[i],prev=stations[Math.max(0,i-2)],next=stations[Math.min(stations.length-1,i+1)];
  const dz=b[0]-a[0],t=(z-a[0])/dz;
  return [1,2,3].map(k=>mix(a[k],b[k],t*t*(3-2*t))+t*(1-t)*dz*((1-t)*(b[k]-prev[k])/(b[0]-prev[0])-t*(next[k]-a[k])/(next[0]-a[0])));
 }
 function skin(z,angle,raise=0){
  const [w,t,b]=section(z);
  return V((w+raise)*sin(angle),(b+t)*.5+((t-b)*.5+raise)*cos(angle),z);
 }
 patch(white,100,56,(u,v)=>skin(mix(stations[0][0],stations.at(-1)[0],u),2*pi*v));
 function windowPanel(side,start,end,a,b,slant){
  function surface(u,v,lift){
   const f=.09*(1-Math.sqrt(Math.max(0,1-Math.pow(Math.abs(v*2-1),6))));
   const z=mix(start+f,end-f,u)+slant*(1-v);
   return skin(z,side*mix(a,b,v),lift);
  }
  patch(glass,16,12,(u,v)=>surface(u,v,.013),side<0);
  patch(glint,16,2,(u,v)=>surface(u,.055+.045*v,.016),side<0);
 }
 const spinner=new T.Group(); root.add(spinner);
 for(const s of [-1,1]){
  if(jet){
   windowPanel(s,-2.56,-1.62,.026,1.41,.60);
   windowPanel(s,-1.58,-.87,.73,1.43,.29);
   windowPanel(s,-.74,.15,.74,1.43,.12);
   windowPanel(s,.23,.9,.77,1.42,.04);
  }else{
   windowPanel(s,-1.53,-.99,.029,1.52,.39);
   windowPanel(s,-.94,-.03,.63,1.54,.24);
   windowPanel(s,.046,.845,.69,1.52,.015);
   windowPanel(s,.98,1.35,.015,1.14,-.015);
  }
  const stripe=(u,v)=>skin(mix(jet?-3.36:-2.62,jet?3.87:3.27,u),
   s*(1.68+.39*sin(pi*u)-.69*Math.pow(u,4)+v*(.45-.19*u)),.012);
  patch(carbon,70,7,stripe,s<0);
  patch(accent,70,3,(u,v)=>stripe(u,-.39+.26*v),s<0);
  patch(line,1,26,(u,v)=>skin((jet?-2.69:-1.66)+.011*u,s*pi*v,.006),s<0);
  if(!jet){
   // Faired tricycle undercarriage.
   tube(white,.046,V(.81*s,-.27,.24),V(1.02*s,-.79,.34),V(1.17*s,-.97,.37));
   oval(dark,s*1.17,-1.03,.36,.079,.159,.156);
   oval(white,s*1.17,-.962,.407,.118,.141,.354);
  }
 }
 if(!jet){
  tube(silver,.045,V(0,-.37,-2.09),V(0,-1.01,-1.9));
  oval(dark,0,-1.035,-1.93,.073,.147,.15);
  oval(white,0,-.981,-1.9,.097,.114,.286);
  oval(carbon,0,-.04,-2.939,.215,.215,.315);
  spinner.position.set(0,-.04,-2.962);
  for(let k=0;k<3;k++){
   const blade=new T.Group();blade.rotation.z=k*2*pi/3;spinner.add(blade);
   oval(carbon,0,.636,0,.089,.587,.023,blade);
   oval(white,0,1.15,0,.043,.06,.025,blade);
  }
  const blur=new T.Mesh(new T.CircleGeometry(1.21,64),new T.MeshBasicMaterial({color:0x7b8488,transparent:true,opacity:.10,side:T.DoubleSide,depthWrite:false}));spinner.add(blur);
 }else{
  // Dorsal engine, annular intake lip, stepped outlet and inset core.
  oval(carbon,0,.709,1.382,.36,.452,.969);
  const rings=[[.245,.313],[.298,.39],[.51,.443],[1.135,.469],[1.87,.401],[2.27,.332],[2.33,.339],[2.48,.287],[2.48,.249],[2.01,.209]];
  for(let i=1;i<rings.length;i++){
   const [a,r]=rings[i-1],[b,h]=rings[i];
   patch([null,silver,carbon,white,white,carbon,silver,silver,carbon,dark][i],1,44,
    (u,v)=>V(mix(r,h,u)*sin(2*pi*v),1.139+mix(r,h,u)*cos(2*pi*v),mix(a,b,u)));
  }
  oval(dark,0,1.139,.317,.356,.356,.048);
  oval(dark,0,1.139,2.017,.224,.224,.024);
  oval(carbon,0,1.139,2.109,.088,.088,.133);
 }
 // Tapered airfoils with rolled leading edges, split flaps and hinged controls.
 function foil(side,origin,span,rootChord,tipChord,sweep,cant,kind){
  const main=kind==='main', rudder=kind==='rudder', finish=kind==='fin'||rudder;
  const c=cos(cant),h=sin(cant);
  const cut=main?.51:.14, hinge=.739;
  function point(u,v,face=1,extra=0){
   const chord=mix(rootChord,tipChord,v),t=Math.sqrt(Math.max(0,u))*(1-u)*chord*(main?.156:.118);
   const y=face*(t+.005+extra)+(main?.018:0)*sin(pi*u)*chord;
   const x=v*span,z=origin.z+sweep*v+chord*u;
   return V(origin.x+side*(c*x-h*y),origin.y+h*x+c*y,z);
  }
  const pivot=point(hinge,cut,0),axis=point(hinge,1,0).sub(pivot).normalize();
  const flap=new T.Group();flap.position.copy(pivot);root.add(flap);
  moving.push({flap,axis,side,kind});
  for(const face of [-1,1]){
   const rev=side*face<0;
   const panel=(m,a,b,start,end,e=0,n=8)=>{
    patch(m,n,4,(u,v)=>point(mix(a,b,u),mix(start,end,v),face,e),rev);
   };
   patch(white,18,8,(u,v)=>point(hinge*u*u,v,face),rev);
   panel(white,hinge,1,0,cut);
   panel(white,hinge,1,.957,1);
   panel(line,hinge-.008,hinge+.006,main?.14:cut,.96,.003,1);
   panel(line,hinge,1,cut-.005,cut,.003);
   panel(line,hinge,1,.955,.961,.003);
   patch(white,7,6,(u,v)=>point(mix(hinge,1,u),mix(cut,.957,v),face).sub(pivot),rev,flap);
   if(finish){
    panel(carbon,.008,.728,.54,.903,.006,22);
    panel(accent,.008,.728,.758,.847,.009,22);
   }else if(main){
    panel(carbon,.01,.721,.921,1,.005,22);
    panel(accent,.01,.721,.878,.906,.006,22);
   }
  }
  patch(white,14,1,(u,v)=>point(u,1,v*2-1),side>0);
  if(main){
   const p=point(.21,1,0);
   oval(side<0?red:green,p.x,p.y,p.z,.051,.042,.094);
   const q=point(.87,1,0);oval(lamp,q.x,q.y,q.z,.032,.027,.045);
   if(jet)tube(white,.032,point(.25,1,0),V(side*5.26,.243,1.362),V(side*5.29,.474,1.62));
  }
 }
 for(const s of [-1,1]){
  if(jet){
   foil(s,V(0,-.348,-.942),5.228,1.997,.567,2.114,.082,'main');
   foil(s,V(s*.096,.184,2.044),2.221,1.636,.533,1.685,.79,'fin');
  }else{
   foil(s,V(0,-.327,-.949),5.21,1.623,.677,.88,.084,'main');
   foil(s,V(0,.118,2.441),1.676,.921,.395,.57,.067,'tail');
  }
 }
 if(!jet)foil(1,V(0,.148,2.012),1.442,1.476,.55,1.168,pi/2,'rudder');
 oval(lamp,0,jet?.231:.164,jet?4.064:3.611,.035,.031,.05);
 for(const [m,b] of batch)root.add(new T.Mesh(geometry(b.v,b.n,b.i),m));
 root.userData.animate=(dt,rollStick=0,pitchStick=0,power=.64)=>{
  if(!jet)spinner.rotation.z+=dt*(26+power*71);
  for(const {flap,axis,side,kind} of moving){
   const amount=kind==='main'?-.3*rollStick:kind==='rudder'?.095*rollStick:-.26*pitchStick*side;
   flap.quaternion.setFromAxisAngle(axis,amount);
  }
 };
 return root;
}


function makeStickLab(root, onLost) {
  root.classList.add('sticklab');
  root.innerHTML = `
    <style>
      .sticklab{display:grid;gap:11px;font:inherit;line-height:1.4;color:inherit;min-width:0;color-scheme:dark}
      .sticklab .sl-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
      .sticklab .sl-row strong{flex:1;min-width:110px}
      .sticklab .sl-note{font-size:13px;opacity:.85;overflow-wrap:anywhere}
      .sticklab [hidden]{display:none!important}
      .sticklab button,.sticklab select{font:inherit;font-size:13px;letter-spacing:0;text-transform:none;cursor:pointer;color:inherit;background:#242625;border:1px solid #ffffff38;border-radius:6px;padding:7px 10px;max-width:100%}
      .sticklab button:not(:disabled):hover,.sticklab button:focus-visible,.sticklab select:focus-visible{border-color:#ff7139}
      .sticklab button:disabled{cursor:default;opacity:.45}
      .sticklab input{accent-color:#ff7139;margin:0}
      .sticklab .sl-axis{display:grid;grid-template-columns:46px 76px 1fr auto;align-items:center;gap:9px;font-size:13px}
      .sticklab .sl-axis label{display:flex;align-items:center;gap:5px}
      .sticklab .sl-track{background:#ffffff25;border-radius:5px;height:5px;position:relative}
      .sticklab .sl-track:before{content:"";position:absolute;left:50%;height:11px;top:-3px;width:1px;background:#ffffff65}
      .sticklab .sl-track i{position:absolute;left:50%;width:9px;top:-2px;height:9px;border-radius:100%;background:#ff7139;transform:translateX(-50%)}
      .sticklab .sl-settings{display:grid;gap:10px;min-width:0}
      .sticklab .sl-go:not(:disabled){background:#ff7139;color:#171614;font-weight:650}
    </style>
    <div class="sl-row"><strong>Joystick</strong><button type="button" data-connect>Find controller</button></div>
    <div class="sl-note" role="status" data-note>Plug in the stick, press a button on it, then find the controller.</div>
    <div class="sl-settings" hidden>
      <select aria-label="Controller" data-device></select>
      ${['Roll'].map(s => `<div class="sl-axis"><span>${s}</span><select aria-label="${s} axis"></select>
        <div class="sl-track" aria-hidden="true"><i></i></div><label><input aria-label="Invert ${s.toLowerCase()}" type="checkbox">Invert</label></div>`).join('')}
      <div class="sl-row"><button type="button" data-center>Set center</button><button type="button" class="sl-go" data-enable disabled>Enable joystick</button></div>
      <div class="sl-note" data-guide>Release the stick and set center. Calibration lasts for this session.</div>
    </div>`;
  const find = s => root.querySelector(s);
  const connect=find('[data-connect]'), note=find('[data-note]'), settings=find('.sl-settings');
  const device=find('[data-device]'), center=find('[data-center]'), enable=find('[data-enable]'), guide=find('[data-guide]');
  const rows = Array.from(root.querySelectorAll('.sl-axis'), el => ({
    axis:el.querySelector('select'), invert:el.querySelector('input'), dot:el.querySelector('i')
  }));
  let selected=null, neutral=null, enabled=false, moved=0;
  const pads = () => {
    try {return Array.from(navigator.getGamepads()).filter(p => p && p.connected !== false && p.axes.length>=1);}
    catch {return [];}
  };
  const read = () => selected && pads().find(p => p.index===selected.index && p.id===selected.id && p.axes.length===selected.count);
  function lose() {
    const was=enabled;
    enabled=false; selected=null; neutral=null;
    settings.hidden=true; connect.disabled=false; connect.textContent='Find controller';
    for(const el of [device,center,...rows.flatMap(r=>[r.axis,r.invert])])el.disabled=false;
    enable.textContent='Enable joystick'; enable.disabled=true;
    note.textContent='Controller unavailable. Reconnect, press a button and find it again.';
    if (was) onLost();
  }
  function reset() {
    neutral=null; moved=0; enable.disabled=true;
    center.disabled=false;
    guide.textContent='Release the stick and set center. Calibration lasts for this session.';
  }
  function choose() {
    const p=pads().find(p => p.index===Number(device.value));
    if(!p){lose();return;}
    selected={index:p.index,id:p.id,count:p.axes.length};
    rows.forEach(({axis,invert},i) => {
      axis.replaceChildren(...Array.from(p.axes,(_,j)=>new Option('Axis '+j,String(j))));
      axis.value=String(i); invert.checked=false;
    });
    settings.hidden=false; note.textContent='Choose the axis that moves as you bank left and right.';
    reset();
  }
  connect.onclick=()=>{
    const available=pads();
    if(!available.length){
      note.textContent=!navigator.getGamepads?'Controller input unavailable in this browser. Keyboard controls remain active.':'No controller visible. Press a button on the stick and try again.';
      return;
    }
    device.replaceChildren(...available.map(p=>new Option(p.id || 'Controller '+(p.index+1),String(p.index))));
    connect.textContent='Rescan'; choose();
  };
  device.onchange=choose;
  for(const r of rows) r.axis.onchange=r.invert.onchange=reset;
  center.onclick=()=>{
    const p=read(); if(!p){lose();return;}
    reset();
    const values=rows.map(r=>p.axes[+r.axis.value]);
    if(!values.every(v=>Number.isFinite(v) && Math.abs(v)<.5)){
      guide.textContent='The roll axis is far from center. Check the mapping and release the stick.';return;
    }
    neutral=values;
    guide.textContent='Move left and right, then return to center. The marker should follow the stick.';
  };
  enable.onclick=()=>{
    if(!read()){lose();return;}
    if(!enabled && (!neutral || moved!==3 || enable.disabled))return;
    enabled=!enabled;
    for(const el of [device,center,connect,...rows.flatMap(r=>[r.axis,r.invert])])el.disabled=enabled;
    enable.textContent=enabled?'Disable joystick':'Enable joystick';
    guide.textContent=enabled?'Joystick active for banking. Speed and height are automatic.':'Return to center to enable again.';
    if(!enabled)enable.disabled=true;
  };
  function poll() {
    if(!selected)return null;
    const p=read();
    if(!p){lose();return null;}
    const values=rows.map(({axis,invert,dot},i)=>{
      const n=neutral?neutral[i]:0, delta=p.axes[+axis.value]-n;
      const v=delta/(delta>0?1-n:1+n)*(invert.checked?-1:1);
      const value=Math.sign(v)*Math.min(1,Math.max(0,(Math.abs(v)-.055)/.945));
      dot.style.left=(50+50*value)+'%';
      if(neutral && Math.abs(value)>.32)moved|=1<<(2*i+(value>0?1:0));
      return value;
    });
    if(!values.every(Number.isFinite)){lose();return null;}
    if(!enabled && moved===3) {
      const centered=values.every(v=>v===0);
      const message=centered?'Enable if moving the stick right moved the marker right.':'Return the stick to center to enable.';
      if(guide.textContent!==message)guide.textContent=message;
      enable.disabled=!centered;
    }
    return enabled?{roll:values[0]}:null;
  }
  return {poll,status:()=>enabled?'Joystick active':selected?'Joystick setup':'Joystick off'};
}


// Local sound design. Nothing is allocated or played before a user gesture.
function makeRiverSound(){
 let ctx,bus,noise,wind,slip,prop,exhaust,fan,spool,core,rumble;
 let muted=false,running=false,active=false,failed=false,idle=0,thrust=-1,previousJet=null;
 const unit=x=>Math.max(0,Math.min(1,Number.isFinite(x)?x:0));
 const follow=(param,value,tau=.045)=>param.setTargetAtTime(value,ctx.currentTime,tau);
 function filter(type,freq,q){
  const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=freq;f.Q.value=q;return f;
 }
 function loop(buffer,hz,q,pan){
  const src=ctx.createBufferSource(),tone=filter('bandpass',hz,q),vol=ctx.createGain();
  src.buffer=buffer;src.loop=true;vol.gain.value=0;src.connect(tone);tone.connect(vol);
  if(pan&&ctx.createStereoPanner){const p=ctx.createStereoPanner();p.pan.value=pan;vol.connect(p);p.connect(bus)}
  else vol.connect(bus);
  src.start(0,Math.random()*buffer.duration);
  return (level,center,rate=1)=>{follow(vol.gain,level);follow(tone.frequency,center,.09);follow(src.playbackRate,rate,.075)};
 }
 function build(){
  bus=ctx.createGain();bus.gain.value=0;
  const sub=filter('highpass',35,.65),roof=filter('lowpass',7600,.61),limit=ctx.createDynamicsCompressor();
  limit.threshold.value=-13;limit.knee.value=7;limit.ratio.value=5;limit.attack.value=.004;limit.release.value=.17;
  bus.connect(sub);sub.connect(roof);roof.connect(limit);limit.connect(ctx.destination);
  const sr=ctx.sampleRate;
  noise=ctx.createBuffer(1,3*sr,sr);
  const w=noise.getChannelData(0);for(let i=0;i<w.length;i++)w[i]=Math.random()*2-1;
  // Uneven firing strengths across six cylinders, with short exhaust pressure tails.
  const cycle=ctx.createBuffer(1,Math.round(sr*2.4),sr),data=cycle.getChannelData(0);
  const strength=[.89,.73,1,.79,.92,.7];
  for(let i=0;i<288;i++){
   const start=Math.round(i*data.length/288+Math.random()*.00016*sr);
   const h=strength[i%6]*(.9+Math.random()*.1);
   for(let j=0;j<sr*.020;j++){
    const t=j/sr;
    data[(start+j)%data.length]+=h*(1-Math.exp(-t*5800))*Math.exp(-t*348)*
      (.77*Math.cos(1130*t)+.17*Math.cos(2220*t)+.06*w[j+137*i]);
   }
  }
  prop=loop(cycle,130,.67,0);exhaust=loop(noise,195,.87,-.12);
  rumble=loop(noise,85,.79,.09);
  fan=loop(noise,514,.78,.09);spool=loop(noise,1290,11,-.11);core=loop(noise,2750,1.8,0);
  wind=loop(noise,965,.59,-.55);slip=loop(noise,1045,.61,.55);
 }
 function resume(){try{if(ctx.state!=='running')ctx.resume().catch(()=>{})}catch{}}
 function sync(){
  if(!ctx||failed)return;
  const next=running&&!muted;
  if(next===active)return;
  active=next;clearTimeout(idle);
  if(active)resume();
  bus.gain.cancelScheduledValues(ctx.currentTime);follow(bus.gain,active?.68:0,active?.043:.016);
  if(!active)idle=setTimeout(()=>{if(!active&&ctx.state==='running')ctx.suspend().catch(()=>{})},160);
 }
 function unlock(){
  if(failed)return;
  try{
   if(!ctx){
    const AC=window.AudioContext||window.webkitAudioContext;
    if(!AC){failed=true;return}
    ctx=new AC();build();active=true;
   }
   if(!muted){resume();if(!running)active=true}
   sync();
  }catch{failed=true;try{ctx?.close().catch(()=>{})}catch{}}
 }
 function setMuted(b){muted=!!b;sync()}
 function update(dt,state){
  running=!!state.running;sync();if(!active||!ctx||failed)return;
  const jet=!!state.jet,p=unit(state.power),v=unit(state.speed/235),turn=unit(Math.abs(state.bank)/1.4);
  if(previousJet!==jet)thrust=p;
  previousJet=jet;
  thrust+=(p-thrust)*(1-Math.exp(-unit(dt)/(jet?.46:.105)));
  const x=thrust,rpm=.60+.48*Math.sqrt(x)+.037*v;
  const air=(.022+.204*v*v)*(1+.22*turn);
  prop(jet?0:.22+.30*x,116+71*x,rpm);
  exhaust(jet?0:.095+.24*x,178+103*x);
  rumble(.11+.23*x+.06*turn,71+49*x);
  fan(jet?.074+.212*x:0,265+458*x);
  spool(jet?.025+.103*x:0,604+1167*x);
  core(jet?.009+.034*x:0,1630+1980*x);
  wind(air,390+1170*v);slip(air*.97,428+1250*v);
 }
 function pass(quality,side){
  if(!ctx||failed||!active||ctx.state!=='running')return;
  const q=unit(quality),s=2*unit((side+1)/2)-1,t=ctx.currentTime+.005;
  function hit(delay,attack,length,level,from,to,width,pan){
   const src=ctx.createBufferSource(),f=filter('bandpass',from,width),env=ctx.createGain();
   src.buffer=noise;src.connect(f);f.connect(env);
   const t0=t+delay,end=t0+length;
   f.frequency.setValueAtTime(from,t0);f.frequency.exponentialRampToValueAtTime(to,end);
   env.gain.setValueAtTime(0,t0);env.gain.linearRampToValueAtTime(level,t0+attack);
   env.gain.exponentialRampToValueAtTime(.0001,end);
   if(ctx.createStereoPanner){const p=ctx.createStereoPanner();p.pan.setValueAtTime(.19*pan,t0);p.pan.linearRampToValueAtTime(pan,end);env.connect(p);p.connect(bus)}
   else env.connect(bus);
   src.start(t0,Math.random()*2);src.stop(end+.008);
  }
  hit(0,.035,.44,.28+.18*Math.abs(s),1120,105,.66,s);
  hit(.008,.029,.27,.053+.035*q,3370,430,.72,-s*.67);
  if(q>0){
   const tap=.058+.115*q;
   hit(.045,.001,.037,tap,2900,1230,1.2,0);
   hit(.052,.001,.066,tap*1.64,793,451,1.05,0);
  }
 }
 return {unlock,setMuted,update,pass};
}


// Sky and atmospheric rendering adapted from the Emberwing training study (PR 18).

const $=id=>document.getElementById(id);
const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(62,innerWidth/innerHeight,.09,18000);
scene.fog=new THREE.FogExp2(0xb6c1c7,.00018);
const renderer=new THREE.WebGLRenderer({canvas:$('world'),antialias:true,powerPreference:'high-performance'});
renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.98;
const sky=new THREE.Mesh(new THREE.SphereGeometry(15000,48,32),new THREE.MeshBasicMaterial());
const sun=new THREE.DirectionalLight(0xffdfae,3.6);
const hemi=new THREE.HemisphereLight(0xdce9ec,0x435766,1.65);
sun.position.set(-200,240,-520);
const bounce=new THREE.DirectionalLight(0xfff6e5,1.2);bounce.position.set(1,2,2);
const ship=new THREE.Group();
scene.add(sky,sun,hemi,bounce,ship);
const worldUp=new THREE.Vector3(0,1,0),camF=new THREE.Vector3(),camPos=new THREE.Vector3(),look=new THREE.Vector3();
let worldIndex=1,alpineTerrain=true,tempestTerrain=false,terrainHeight;
let FEET_PER_UNIT=6,missionComplete=false,crashed=false,pitchRate=0,rollRate=0,speed=0;
let keys={},input={pitch:0,roll:0};


const landHashCache=new Map();
function hashLand(a,b){const key=a*1048576+b;let v=landHashCache.get(key);if(v!==undefined)return v;const n=Math.sin(a*127.1+b*311.7)*43758.5453123;v=n-Math.floor(n);if(landHashCache.size>32768)landHashCache.clear();landHashCache.set(key,v);return v;}
function noiseLand(x,z){
  const ix=Math.floor(x),iz=Math.floor(z),fx=x-ix,fz=z-iz,u=fx*fx*(3-2*fx),v=fz*fz*(3-2*fz);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(hashLand(ix,iz),hashLand(ix+1,iz),u),THREE.MathUtils.lerp(hashLand(ix,iz+1),hashLand(ix+1,iz+1),u),v);
}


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
float cloudField(vec2 p){float n=fbm(p);return smoothstep(realm>1.5?.36:realm>.5?.53:.56,realm>1.5?.69:.72,n);}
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
  vec3 col=mix(skyHorizon,skyTop,pow(max(h,0.),.48));
  col+=sunTint*(pow(sd,12.)*.085+pow(sd,150.)*.31+pow(sd,900.)*.56+smoothstep(.99976,.99985,sd)*8.);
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
  fragmentShader:`varying vec3 ray;${atmosphereGLSL}void main(){gl_FragColor=vec4(skyLight(normalize(ray)),1.);#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`.replace(';#include',';\n#include')});


// Assisted game. Preserve Emberwing's coordinated-turn relation and scene scale.
// The engine holds speed and height here. Stick travel commands a bank angle.
const rad=Math.PI/180, deg=1/rad, dt=1/120;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const lerp=(a,b,t)=>a+(b-a)*t;
const profiles=[
 {name:'SR22',kts:120,max:32,rate:32,power:.64},
 {name:'Vision Jet',kts:150,max:39,rate:37,power:.67}
];
const gates=[
 {d:176,x:-3,w:48}, {d:508,x:-98,w:45}, {d:848,x:-66,w:43},
 {d:1194,x:6,w:42},{d:1575,x:-106,w:40},{d:1970,x:-32,w:38}
];
const endD=gates[5].d+48;
const fresh=()=>({x:0,d:0,h:0,b:0,t:0,yoke:0,axis:0});
const speedFor=p=>p.kts*1.687809857/6;
function flyStep(f,u,p){
 const speed=speedFor(p);
 const cmd=clamp((u*p.max-f.b*deg)/5.6,-1,1);
 f.axis=u;
 f.yoke+=(cmd-f.yoke)*(1-Math.exp(-dt/(cmd?.09:.065)));
 const old=f.b;
 f.b+=Math.sign(f.yoke)*Math.pow(Math.abs(f.yoke),1.12)*p.rate*rad*dt;
 const dh=32.174*Math.tan((old+f.b)*.5)/(speed*6)*dt;
 f.x+=Math.sin(f.h+.5*dh)*speed*dt;
 f.d+=Math.cos(f.h+.5*dh)*speed*dt;f.h+=dh;
 f.t+=dt;
}
function interp(a,b,p){
 const r={};for(const k in a)r[k]=lerp(a[k],b[k],p);return r;
}
function atTime(track,t){
 if(!track.length)return fresh();
 if(t<=0)return track[0];
 if(t>=track.at(-1).t)return track.at(-1);
 let l=0,r=track.length-1;
 while(r-l>1){let k=(r+l)>>1;if(track[k].t<=t)l=k;else r=k}
 return interp(track[l],track[r],clamp((t-track[l].t)/(track[r].t-track[l].t),0,1));
}
function crossing(a,b,g){return interp(a,b,clamp((g.d-a.d)/Math.max(1e-8,b.d-a.d),0,1))}
function evaluateGate(f,g){
 const offset=f.x-g.x,dist=Math.abs(offset),clean=dist<=g.w,center=dist<=g.w*.24;
 const points=clean?Math.round(100-50*Math.pow(dist/g.w,1.4)):0;
 return {t:f.t,offset,clean,center,points,bank:f.b*deg,heading:f.h*deg};
}
const timings=[
 [3.2,7.181684,10.450461,13.243195,18.325359,23.472489,27.83425,29.340501,31.595025,39.024492,41.544785,49.853296,53.471857,56.855594],
 [2.385256,6.724457,7.679130,11.385701,14.759484,19.925298,22.049857,25.14257,25.64257,31.380773,32.825507,40.720041,42.936358,46.211678]
];
const demoInputs=[0,-1,0,1,0,1,0,-1,0,-1,0,1,0,-1,0];
function makeDemo(idx){
 const f=fresh(),track=[{...f}],hits=[];
 let phase=0;
 for(let j=0;j<10000&&f.d<endD;j++){
  while(phase<timings[idx].length&&f.t>=timings[idx][phase]-1e-6)phase++;
  const prev={...f};
  flyStep(f,demoInputs[phase],profiles[idx]);
  if(j%4===3||f.d>=endD)track.push({...f});
  const g=gates[hits.length];
  if(g&&f.d>=g.d)hits.push(evaluateGate(crossing(prev,f,g),g));
 }
 return {track,hits,jet:idx,finish:true,demo:true};
}
const demos=[makeDemo(0),makeDemo(1)];
function courseX(d){
 const a=demos[0].track;
 if(d<0)return -.00025*d*d;
 if(d>=endD)return -32+160*Math.sin((d-endD)/290)*Math.min(1,(d-endD)/160);
 let i=0,j=a.length-1;
 while(j-i>1){let k=(i+j)>>1;if(a[k].d<=d)i=k;else j=k}
 return lerp(a[i].x,a[j].x,(d-a[i].d)/(a[j].d-a[i].d));
}
const riverX=z=>courseX(500-z)+10*Math.sin(z*.014)+5*Math.cos(z*.032)+.8*Math.cos(z*.11);
const riverWidth=z=>29+6*Math.cos(z*.025)+4*Math.sin(z*.061)+48*Math.exp(-(((z+450)/180)**2))+86*Math.exp(-(((z+1550)/220)**2));
function atDistance(track,d){
 if(d<=0)return track[0];
 let l=0,r=track.length-1;
 if(d>=track[r].d)return track[r];
 while(r-l>1){const j=(l+r)>>1;if(track[j].d<=d)l=j;else r=j}
 return interp(track[l],track[r],(d-track[l].d)/(track[r].d-track[l].d));
}
function guidance(f,i,prev=0){
 const ref=atDistance(demos[i].track,f.d);
 const correction=(ref.x-f.x)/4.8 + 2.35*(ref.h-f.h)*deg;
 const angle=clamp(ref.axis*profiles[i].max+correction,-profiles[i].max,profiles[i].max);
 const bias=prev===0?6:3;
 if(Math.abs(angle)<bias)return 0;
 // Give a digital input room to unwind after the player releases.
 if(Math.abs(angle)<profiles[i].max-3&&Math.sign(f.b)===Math.sign(angle)&&Math.abs(f.b*deg)>=Math.abs(angle)+(prev===0?-2:4))return 0;
 return Math.sign(angle);
}


// Alpine stands. All lighting on the branches is baked into the vertex colors.
// Four contiguous sections let the renderer drop terrain behind the pilot.
function addWoods(THREE,scene,terrainHeight,riverX,riverWidth){
  const T=THREE, tau=2*Math.PI;
  let seed=361729;
  function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const group=new T.Group();group.name='Alpine forest';scene.add(group);
  const stoneAndFir=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  // A tiny generated contact mask, shared by every stand and boulder.
  const bytes=new Uint8Array(32*32*4);
  for(let y=0;y<32;y++)for(let x=0;x<32;x++){
    const i=(y*32+x)*4,u=(x-15.5)/15.5,v=(y-15.5)/15.5;
    bytes[i]=bytes[i+1]=bytes[i+2]=255;
    bytes[i+3]=Math.round(255*Math.pow(Math.max(0,1-u*u-v*v),1.65));
  }
  const tex=new T.DataTexture(bytes,32,32);tex.magFilter=tex.minFilter=T.LinearFilter;tex.needsUpdate=true;
  const shade=new T.MeshBasicMaterial({map:tex,color:0x071710,opacity:.44,side:T.DoubleSide,
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  let verts,tints,flat,uv;
  function face(a,b,c,col,lo,hi,warm=0){
    verts.push(...a,...b,...c);
    const r=col[0]*(1+.37*warm),g=col[1],bl=col[2]*(1-.30*warm);
    tints.push(r*lo,g*lo,bl*lo,r*lo,g*lo,bl*lo,r*hi,g*hi,bl*hi);
  }
  function shadow(x,y,z,r,h,dx,dz,edge){
    const len=Math.min(h*.43+r*.96,edge*.56),w=Math.min(r*1.7,edge*.57);
    if(len<.1)return;
    function site(u,v){
      // The long axis falls away from the sun toward the viewer.
      const a=u*w,b=v*len+.64*len,X=.86*a+.51*b,Z=-.51*a+.86*b;
      return [x+X,y+.24+dx*X+dz*Z,z+Z];
    }
    const a=site(-1,-1),b=site(-1,1),c=site(1,1),d=site(1,-1);
    flat.push(...a,...b,...c,...a,...c,...d);uv.push(0,0,0,1,1,1,0,0,1,1,1,0);
  }
  function pine(x,y,z,r,h,col,sun){
    const yaw=rand()*tau,lean=(rand()-.5)*r*.4;
    // An irregular lower skirt shades the second, narrower crown.
    for(let tier=0;tier<2;tier++){
      const n=tier?3:4,phase=yaw+tier*.85,rad=tier?r*.82:r;
      const tip=[x+lean*(tier?1:.66),y+(tier?1:.73)*h,z+lean*.42];
      const rim=[];
      for(let j=0;j<n;j++){
        const angle=phase+j*tau/n,sz=rad*(.89+.23*rand());
        rim.push([x+lean*tier*.3+sz*Math.cos(angle),y+h*((tier?.32:-.015)+rand()*.09),z+sz*Math.sin(angle)]);
      }
      for(let j=0;j<n;j++){
        const az=phase+(j+.5)*tau/n;
        const lit=Math.max(0,Math.cos(az+2.1))*.92;
        const f=sun*(.63+lit*.72);
        face(rim[j],rim[(j+1)%n],tip,col,(tier?.79:.43)*f,(tier?1.95:1.16)*f,lit+.14);
      }
    }
  }
  function stone(x,y,z,r,h){
    const col=rand()<.55?[.129,.147,.148]:[.201,.184,.151],yaw=rand()*tau;
    const rim=[],top=[x+(rand()-.5)*r*.74,y+h,z-r*.22];
    for(let j=0;j<5;j++){
      const a=yaw+j*tau/5;
      rim.push([x+r*Math.cos(a),y+h*(.10+rand()*.44),z+r*.76*Math.sin(a)]);
    }
    const foot=[x,y-h*1.2,z];
    for(let j=0;j<5;j++){
      const k=(j+1)%5,lit=Math.max(0,Math.cos(yaw+(j+.5)*tau/5+2.1));
      face(rim[j],rim[k],top,col,.57+lit*.71,.91+lit*.83,lit);
      face(rim[j],rim[k],foot,col,.4+lit*.41,.14,lit);
    }
  }
  function batch(points,attrs,kind){
    if(!points.length)return;
    const geom=new T.BufferGeometry();
    geom.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geom.setAttribute(kind?'uv':'color',new T.Float32BufferAttribute(attrs,kind?2:3));
    geom.computeBoundingSphere();
    const mesh=new T.Mesh(geom,kind?shade:stoneAndFir);mesh.name=kind?'Contact shade':'Spruce and stone';
    group.add(mesh);
  }
  for(let sector=0;sector<4;sector++){
    verts=[];tints=[];flat=[];uv=[];
    for(let strip=0;strip<9;strip++)for(const side of [-1,1]){
      let trees=0,rocks=0;
      const left=620-sector*875-strip*875/9;
      for(let j=0;j<22;j++){
        const rocky=j>=18,cz=left-rand()*875/9;
        const shore=riverWidth(cz)+7;
        const distance=rocky?2+rand()**3*215:7+rand()**1.7*520;
        const cx=riverX(cz)+side*(shore+distance);
        const size=rocky?6+rand()*19:14+rand()*44;
        const species=rand(),col=species<.15?[.088,.125,.047]:species<.43?[.031,.078,.062]:[.032,.061,.038];
        const light=.62+rand()*.79;
        const count=rocky?4:9+Math.floor(11*rand());
        for(let k=0;k<count;k++){
          if(rocky?rocks>=11:trees>=134)break;
          const a=rand()*tau,d=Math.sqrt(rand())*size;
          const x=cx+d*Math.sin(a),z=cz+d*1.55*Math.cos(a);
          if(z>620||z< -2880||Math.abs(x)>700)continue;
          const edge=Math.abs(x-riverX(z))-riverWidth(z);
          if(edge<7)continue;
          const y=terrainHeight(x,z);
          if(!Number.isFinite(y)||y<.22||y>330)continue;
          const dx=(terrainHeight(x+3,z)-y)/3,dz=(terrainHeight(x,z+3)-y)/3;
          const slope=dx*dx+dz*dz;
          if(slope>(rocky?1:.52))continue;
          if(rocky){
            const r=.84+rand()**2*4.4,h=r*(.56+rand()*.54);
            stone(x,y-.15,z,r,h);rocks++;
            if(slope<.23)shadow(x,y,z,r,h,dx,dz,edge);
          }else{
            const h=5+(3*rand()+8*rand())*(1-y*.0013),r=Math.max(1,Math.min(3,h*(.15+rand()*.075)));
            pine(x,y-.45-r*Math.sqrt(slope)*.54,z,r,h,col,light*(.81+rand()*.42));trees++;
            if(slope<.24)shadow(x,y,z,r,h,dx,dz,edge);
          }
        }
      }
    }
    batch(verts,tints,false);batch(flat,uv,true);
  }
  return group;
}


const height=72, models=[makeCivilAirframe(THREE,false),makeCivilAirframe(THREE,true)];
ship.add(...models);
const pylonSets=[], courseObjects=new THREE.Group();
scene.add(courseObjects);
const V3=THREE.Vector3;
function createWorld(){
 weather.realm.value=1;
 weather.skyTop.value.setHex(0x204f70);weather.skyHorizon.value.setHex(0xffbc78);
 weather.sunTint.value.setHex(0xffd499);weather.sunDir.value.set(.24,.155,-.94).normalize();
 weather.density.value=.00022;scene.fog.color.setHex(0xbab6a3);scene.fog.density=.00062;
 hemi.color.setHex(0xd8e8f4);hemi.groundColor.setHex(0x747068);hemi.intensity=1.38;
 sun.position.set(420,430,-940);sun.intensity=4;sun.color.setHex(0xffcd91);
 bounce.intensity=.91;renderer.toneMappingExposure=1.05;
 const smooth=THREE.MathUtils.smoothstep;
 terrainHeight=(x,z)=>{
  const cx=riverX(z),w=riverWidth(z),r=Math.abs(x-cx),d=r-w;
  const a=noiseLand(x*.004,z*.004),b=noiseLand(x*.022,z*.022);
  if(d<-6&&z> -2250)return -8;
  const shore=clamp(d/9,-1,1)*2+smooth(d,0,65)*(a*12+b*3);
  const ridge=Math.abs(x+.12*cx+100*Math.cos(.003*z)+65);
  const toe=smooth(ridge,210,720)*(42+180*a**2);
  const cliff=smooth(ridge,440,1960);
  const hill=noiseLand(x*.0014,z*.0017);
  const spire=1-Math.abs(2*noiseLand(x*.001,z*.0011)-1);
  const h=shore+toe+cliff*(175+910*hill+490*spire*spire+112*a+62*b);
  return h+smooth(-z,2600,5900)*(120+hill*535+275*spire+60*a);
 };
 const mat=new THREE.ShaderMaterial({uniforms:weather,vertexShader:`
  varying vec3 point; varying vec3 nrm;
  void main(){point=position;nrm=normal;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
  fragmentShader:atmosphereGLSL+`
  varying vec3 point; varying vec3 nrm;
  void main(){
   vec3 n=normalize(nrm);vec3 eye=normalize(cameraPosition-point);
   float dist=length(cameraPosition-point);
   vec2 p=point.xz;
   float fine=noise2(p*.29),mid=noise2(p*.025),mass=noise2(p*.005);
   float veining=.5+.5*cos(point.y*.21+p.x*.029+mid*2.+mass*9.);
   float grass=smoothstep(.06,.82,mid*.43+mass*.46+fine*.11);
   vec3 meadow=mix(vec3(.024,.055,.044),vec3(.181,.21,.078),grass);
   vec3 granite=mix(vec3(.037,.051,.068),vec3(.24,.194,.155),.46*mass+.22*mid+.20*veining+.12*fine);
   vec3 ground=mix(meadow,granite,max(1.-smoothstep(.58,.92,n.y),smoothstep(32.,175.,point.y)));
   float ice=smoothstep(495.,875.,point.y+mass*163.+mid*78.);
   ice*=smoothstep(.28,.85,n.y+.30*mid+.13*fine);
   ground=mix(ground,vec3(.76,.83,.88)*(.84+.23*mid),ice);
   ground=mix(vec3(.42,.323,.18)*(.72+.35*fine),ground,smoothstep(.08,2.8,point.y+mid*.44));
   float diffuse=max(0.,dot(n,normalize(vec3(.82,.42,-.49))));
   float beams=pow(max(0.,dot(-eye,sunDir)),9.);
   vec3 col=ground*(vec3(.42,.52,.66)+diffuse*vec3(1.83,1.48,1.20))*(.77+.24*fine+.16*mid);
   float cloud=noise2(p*.002+vec2(.13,.15));
   col*=.65+.44*smoothstep(.2,.67,cloud);
   float air=1.-exp(-dist*.000265);
   vec3 fog=mix(vec3(.17,.26,.37),vec3(.94,.57,.30),.45*beams+.12);
   col=mix(col,fog,air)+beams*sunTint*(1.-exp(-dist*.00083))*.125;
   gl_FragColor=vec4(col,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`});
 const nx=292,nz=360,g=new THREE.PlaneGeometry(2,2,nx,nz);
 const p=g.attributes.position;
 for(let i=0;i<p.count;i++){
   const a=p.getX(i),b=-p.getY(i),x=a*440+1280*a**3+6580*a**11-54,z=-815+b*1430+b**5*1280+b**11*6100;
   p.setXYZ(i,x,terrainHeight(x,z),z);
 }
 g.computeVertexNormals();const ground=new THREE.Mesh(g,mat);scene.add(ground);
 const water=new THREE.Mesh(new THREE.PlaneGeometry(2500,6000,1,1),new THREE.ShaderMaterial({
  uniforms:weather,vertexShader:`varying vec3 point; void main(){point=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);}`,
  fragmentShader:atmosphereGLSL+`
  varying vec3 point;
  void main(){
   vec2 p=point.xz;
   vec3 v=normalize(cameraPosition-point);
   float ripple=noise2(vec2(p.x*.33,p.y*1.91-time*.67));
   float drift=noise2(vec2(p.x*.074,p.y*.165-time*.17));
   vec3 n=normalize(vec3((drift-.5)*.07,1.,(ripple-.5)*.17));
   vec3 reflected=reflect(-v,n);float gloss=pow(1.-abs(v.y),3.);
   float sunDot=clamp(dot(reflected,sunDir),0.,1.);
   vec3 water=mix(vec3(.007,.12,.142),vec3(.031,.266,.235),drift);
   vec3 col=mix(water,vec3(.19,.343,.43),.66*gloss+.11*ripple)+sunTint*(pow(sunDot,64.)*.26+pow(sunDot,890.)*1.25);
   col=mix(col,vec3(.42,.53,.59),1.-exp(-length(cameraPosition-point)*.00065));
   gl_FragColor=vec4(col,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`}));
 water.rotation.x=-Math.PI/2;water.position.z=-1180;scene.add(water);
 addWoods(THREE,scene,terrainHeight,riverX,riverWidth);
 for(const [i,gate] of gates.entries())addGate(i,gate);
}
function addGate(i,g){
 const grp=new THREE.Group();grp.position.set(g.x,0,500-g.d);courseObjects.add(grp);
 const paint=(color,e=0)=>new THREE.MeshStandardMaterial({color,roughness:.64,emissive:color,emissiveIntensity:e});
 const flame=paint(0xff561a,.38),snow=paint(0xfff9e5,.33),slate=paint(0x252d34,.13);
 pylonSets.push({grp,flame,snow,gate:g});
 function stand(side){
  const x=side*(g.w+3.9);
  for(const [y1,y2,r1,r2,m] of [[-11,5,6.3,6.3,slate],[5,8,6.1,6.1,snow],[8,49,5.9,4.5,flame],[49,52,4.5,4.37,slate],[52,58,4.37,4.15,snow],[58,82,4.15,3.25,flame],[82,86,3.25,3.1,snow],[86,91,3.1,2.91,flame],[91,96,2.91,2.68,snow],[96,101,2.68,2.48,flame],[101,101.6,2.48,2.38,slate]]){
   const ob=new THREE.Mesh(new THREE.CylinderGeometry(r2,r1,y2-y1,16),m);
   ob.position.set(x,(y1+y2)*.5,0);grp.add(ob)
  }
  const light=new THREE.Mesh(new THREE.SphereGeometry(.88,10,6),new THREE.MeshBasicMaterial({color:0xffecd0}));light.position.set(x,102,0);grp.add(light);
  const tip=new THREE.Mesh(new THREE.ConeGeometry(2.2,4,3),snow);tip.rotation.z=side*Math.PI/2;tip.position.set(x-side*6,height,0);grp.add(tip);
 }
 stand(-1);stand(1);
}
let currentPlane=0;
function aircraft(idx){currentPlane=idx;models[0].visible=!idx;models[1].visible=!!idx}
function markerState(d,active){
 for(const [j,obj] of pylonSets.entries()){
  const delta=obj.gate.d-d;
  obj.grp.visible=delta>-32&&delta<940;
  if(!obj.grp.visible)continue;
  const now=j===active;
  obj.flame.color.setHex(now?0xff4b09:0xe56830);
  obj.flame.emissiveIntensity=now?.62:.06;
  obj.snow.emissiveIntensity=now?.45:.09;
 }
}
const camAim=new V3();
function cameraShot(f,intro=false,replay=false){
 const wide=camera.aspect>1.1;
 courseObjects.visible=!intro;
 if(intro){
  const d=wide?Math.max(.94,1.41/camera.aspect):Math.max(1.24,.98/camera.aspect);
  ship.position.set(-53,253,430);
  ship.rotation.set(.055,.68,.10,'YXZ');
  camera.position.copy(ship.position).add(camAim.set(-1.28,2.55,14.02).multiplyScalar(d));
  camera.lookAt(ship.position);camera.fov=41.5;camera.setViewOffset(innerWidth,innerHeight,wide?-innerWidth*.16:0,innerHeight*(wide?.01:.161),innerWidth,innerHeight);
 }else{
  camera.clearViewOffset();
  const z=500-f.d;
  ship.position.set(f.x,height,z);
  ship.rotation.set(0,-f.h,-f.b,'YXZ');
  const b=Math.sin(f.h),c=Math.cos(f.h);
  const follow=Math.max(1,.86/camera.aspect);
  const far=19.8*follow;
  camera.position.set(f.x-far*b,height+5.6*follow,z+far*c);
  camAim.set(f.x+60*b,height-5.5,z-60*c);
  camera.lookAt(camAim);camera.rotateZ(-f.b*.13);camera.fov=(currentPlane?65:61)+Math.abs(f.b)*2;
 }
 camera.updateProjectionMatrix();sky.position.copy(camera.position);
}
function drawFrame(f,home=false,seconds=0,index=0){
 weather.time.value=f.t;
 if(!home)markerState(f.d,index);
 models[currentPlane].userData.animate(seconds,f.yoke,0,profiles[currentPlane].power);
 cameraShot(f,home);
 renderer.render(scene,camera);
}


const text=(id,value)=>{const node=$(id);if(node.textContent!==String(value))node.textContent=value};
const visible=(id,b)=>{if($(id).hidden===b)$(id).hidden=!b};
const click=(id,fn)=>$(id).addEventListener('click',()=>{$(id).blur();fn()});
const two=n=>String(n).padStart(2,'0');
const total=hits=>hits.reduce((sum,h)=>sum+(h.skipped?0:h.points),0);
const count=hits=>hits.filter(h=>h.clean&&!h.skipped).length;
const meter=(t)=>Math.floor(t/60)+':'+two(Math.floor(t)%60);
const context=makeRiverSound(),sheet=$('sheet');
let pathsOn=false;
let state='home',muted=false,guide=true,active=0,held=new Set(),device=null,dragging=null,
 last=0,acc=0,steps=0,film=null,filmTime=0,filmRate=1,filmPlay=false,filmReturn='home',filmFrom=0,
 flight=fresh(),run=null,results=null,practice=false,stamp=0,advice=0,tell=0,tellUntil=0,
 chosen=0,menuPage='',subpage='',menuOrigin='',record=false,framesSpent=0,frameTimes=[],oldUI='';
const pad=makeStickLab($('pad'),()=>{if(state==='fly')pause('Stick disconnected. Reconnect in Controls or switch to the keyboard.')});
const records=[null,null];
for(let i=0;i<2;i++){
 try{
  const o=JSON.parse(localStorage.getItem('emberwing.river.01.'+i));
  if(Number.isInteger(o)&&o>=0&&o<=600)records[i]=o;
 }catch{}
}
function release(){
 held.clear();dragging=null;for(const id of ['left','right'])$(id).classList.remove('held');
}
function steer(){
 const keyboard=+held.has('right')-+held.has('left');
 return keyboard||dragging?.axis||device?.roll||0;
}
function changeMode(m){
 state=m;pathsOn=false;visible('predict',false);visible('predLabel',false);document.body.dataset.view=m;last=acc=0;oldUI='';release();
 visible('home',m==='home');visible('flight',m==='fly'||m==='film');
 visible('pause',m==='fly');visible('exit',m==='film');visible('setup',m!=='film');
 visible('film',m==='film');visible('manual',m==='fly');
 visible('director',false);visible('cue',false);
 text('feedback','');tellUntil=0;advice=0;stamp=-1;
 context.update(0,{running:false});
}
function resize(){
 camera.aspect=innerWidth/innerHeight;
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.55,Math.sqrt(2170000/(innerWidth*innerHeight))));
 renderer.setSize(innerWidth,innerHeight,false);
 camera.updateProjectionMatrix();framesSpent=0;frameTimes=[];
}
function drawStatic(){
 if(state==='home')drawFrame(fresh(),true);
 else if(state==='film')renderFilm(0);
 else if(run){drawFrame(flight,false,0,run.hits.length);if(state==='fly')paintHUD(flight,run.hits,0)}
}
function closeDialog(){
 if(sheet.open)sheet.close();
 if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
 menuPage='';last=0;acc=0;
}
function dialog(which,caption){
 release();menuPage=which;subpage=which;text('context',caption);
 for(const s of sheet.querySelectorAll('section'))s.hidden=s.id!==which;
 if(!sheet.open)sheet.showModal();
 sheet.scrollTop=0;last=0;
 context.update(0,{running:false});
}
function home(idx=active){
 closeDialog();changeMode('home');active=idx;aircraft(idx);
 $('prop').setAttribute('aria-pressed',String(!idx));$('jet').setAttribute('aria-pressed',String(!!idx));
 const p=profiles[idx];text('spec',p.name+'  /  '+p.kts+' kt  /  '+(idx?'~50 sec':'~1 min'));
 visible('best',records[idx]!==null);text('best','Best  '+(records[idx]??0)+' / 600');
 resize();drawStatic();
}
function start(){
 closeDialog();changeMode('fly');context.unlock();practice=false;
 run={track:[fresh()],jet:active,hits:[],finish:false,practice:false};
 flight=fresh();steps=0;last=0;drawStatic();
}
function controls(){
 menuOrigin=menuPage;dialog('controls','How to play');
}
function dismissControls(){
 if(menuOrigin==='paused')pause();else{closeDialog();if(state==='fly')context.unlock()}
}
function pause(msg=''){
 if(state!=='fly')return;
 text('reason',msg||profiles[active].name+'  ·  '+count(run.hits)+' gates cleared  ·  '+total(run.hits)+' points');
 dialog('paused','River Run  /  '+meter(flight.t));
}
function resume(){closeDialog();context.unlock()}
function closeSheet(){
 if(menuPage==='controls')dismissControls();
 else if(menuPage==='paused')resume();
 else if(menuPage==='debrief')home();
}
function toggleSound(){
 muted=!muted;context.setMuted(muted);if(!muted)context.unlock();
 $('audio').setAttribute('aria-label',muted?'Enable sound':'Mute sound');
 $('waves').setAttribute('d',muted?'M16 9L22 15M22 9L16 15':'M16 8Q19 12 16 16M19 5Q25 12 19 19');
}
function toggleCoach(){
 guide=!guide;$('coach').setAttribute('aria-pressed',String(guide));text('coach',guide?'Guide on':'Guide off');
 visible('director',guide);stamp=-1;
}
function feedback(str,end){text('feedback',str);tellUntil=end}
function driveStep(axis){
 const f=flight,was={...f};flyStep(f,axis,profiles[active]);steps++;
 const i=run.hits.length,g=gates[i];
 if(g&&f.d>=g.d){
  const hit=evaluateGate(crossing(was,f,g),g);run.hits.push(hit);
  const value=hit.clean?(hit.center?'Bullseye':'Through')+'  +'+hit.points:'Wide '+(hit.offset<0?'left':'right');
  feedback(value,f.t+1.45);context.pass(hit.points/100,clamp(hit.offset/g.w,-1,1));
 }
 if(steps%4===0)run.track.push({...f});
 const off=(Math.abs(f.x-courseX(f.d))>314||Math.abs(f.h)>1.31||terrainHeight(f.x,500-f.d)>height-7);
 if(off||f.d>=endD||f.t>97){
  if(run.track.at(-1).t<f.t)run.track.push({...f});
  run.finish=f.d>=endD;
  endRun();return false;
 }
 return true;
}
function fromHere(src,time,borrowed){
 const t=clamp(time,0,src.track.at(-1).t);
 const f=atTime(src.track,t);
 const history=src.track.filter(q=>q.t<t).map(q=>({...q}));
 history.push({...f});
 const past=src.hits.filter(h=>h.t<=t).map(h=>({...h,skipped:borrowed||h.skipped}));
 closeDialog();changeMode('fly');context.unlock();
 active=src.jet;aircraft(active);steps=0;
 practice=borrowed||!!src.practice||t>0;
 run={hits:past,track:history,jet:active,finish:false,practice};
 flight={...f};last=acc=0;drawStatic();
}
function rewind(){
 if(state!=='fly'||!run)return;
 fromHere(run,Math.max(0,flight.t-6),false);
 feedback(flight.t<.01?'Back to the start':'Rewound  ·  practice',flight.t+1.3);
}
function endRun(){
 results=run;changeMode('review');record=false;
 if(run.finish&&!run.practice&&(records[active]===null||total(run.hits)>records[active])){
  record=true;records[active]=total(run.hits);
  try{localStorage.setItem('emberwing.river.01.'+active,JSON.stringify(records[active]))}catch{}
 }
 let bad=run.hits.findIndex(h=>!h.skipped&&!h.clean);
 if(bad<0&&!run.finish)bad=Math.min(5,run.hits.length);
 if(bad<0)bad=run.hits.reduce((w,h,i)=>!h.skipped&&(!run.hits[w]||run.hits[w].skipped||h.points<run.hits[w].points)?i:w,0);
 chosen=bad;drawFrame(flight,false,0,run.hits.length);report();
}
function report(){
 changeMode('review');
 const checked=results.hits.filter(h=>!h.skipped),skip=results.hits.length-checked.length;
 const n=count(checked),all=n===6;
 const header=!results.finish?'Off course':all?'Six through.':n===6-skip?'Clean finish.':(n>=4?'Almost there.':n===0?'Find your line.':'Run complete.');
 text('headline',header);text('context',profiles[results.jet].name+'  /  '+(results.practice?'Practice':record?'Personal best':'River Run'));
 $('numbers').innerHTML='<span>'+n+' / '+(6-skip)+' gates</span><span>'+total(checked)+' pts</span><span>'+meter(results.track.at(-1).t)+'</span>';
 $('chapters').replaceChildren();
 for(let i=0;i<6;i++){
  const h=results.hits[i],b=document.createElement('button');b.type='button';
  b.innerHTML=two(i+1)+'<small>'+(!h||h.skipped?'—':h.clean?h.points:'Miss')+'</small>';
  b.className=h&&!h.skipped&&!h.clean?'miss':'';b.setAttribute('aria-label','Review gate '+(i+1));
  b.onclick=()=>selectGate(i);$('chapters').append(b);
 }
 selectGate(chosen);dialog('debrief',$('context').textContent);
}
function selectGate(i){
 chosen=i;const h=results.hits[i];
 Array.from($('chapters').children).forEach((b,j)=>b.classList.toggle('active',j===i));
 const g=gates[i],side=h?.offset<0?'left':'right',opposite=side==='left'?'right':'left';
 let hint='';
 if(!h||h.skipped)hint='Try gate '+(i+1)+' from the demo approach. Watch the heading change as you bank, then release to level the wings.';
 else{
  const diff=Math.abs(h.offset),dir=Math.abs(h.heading)<1?'straight ahead':h.heading>0?'right':'left';
  const pct=Math.round(100*diff/g.w);
  if(h.center)hint='You centered gate '+(i+1)+'. '+(Math.abs(h.bank)>5?'You were still turning at '+Math.round(Math.abs(h.bank))+'° of bank as you crossed.':'Your wings were nearly level. Your heading at the gate was '+heading(h.heading)+'.');
  else if(!h.clean)hint='You passed '+side+' of gate '+(i+1)+'. '+(dir===side?'Your nose was still pointing '+side+'. Start banking '+opposite+' sooner on the next try.':dir===opposite?'Your nose was pointed back toward the gate. Try starting the correction earlier.':'Level wings kept your heading. Aim '+opposite+' earlier to move back across.');
  else hint='You crossed gate '+(i+1)+' at '+pct+'% of the distance from center to the '+side+' pylon. Try a short input to the '+opposite+' earlier in the bend.';
 }
 text('lesson',hint);
 text('practice','Practice gate '+(i+1)+' from the demo  →');
 renderMap(i);
}
function renderMap(i){
 const c=$('trace').getContext('2d'),all=results.track;
 const half=Math.max(114,...all.map(f=>Math.abs(f.x+49)));
 c.clearRect(0,0,880,210);c.save();
 // Rotate the chart to put the start at left. Pilot's right points down the page.
 const X=d=>28+d*822/endD,Y=x=>105+(x+49)*85/half;
 function path(data,color,width,dash=[]){
  c.lineWidth=width;c.lineJoin='round';c.lineCap='round';c.strokeStyle=color;c.beginPath();c.setLineDash(dash);
  data.forEach((f,j)=>j?c.lineTo(X(f.d),Y(f.x)):c.moveTo(X(f.d),Y(f.x)));c.stroke();c.setLineDash([]);
 }
 const river=[];for(let d=0;d<endD;d+=6)river.push({d,x:riverX(500-d)});
 path(river,'#244249',30);
 for(const [j,g] of gates.entries()){
  const x=X(g.d);
  if(i===j){c.fillStyle='#ffa45f19';c.fillRect(x-20,0,40,210)}
  c.fillStyle=j===i?'#ffb983':'#719099';
  for(const s of [-1,1]){c.beginPath();c.arc(x,Y(g.x+g.w*s),5,0,Math.PI*2);c.fill()}
 }
 path(demos[results.jet].track,'#ff7238',4,[10,8]);path(all,'#fff9ec',4);
 c.restore();
}
function replay(src,startAt=0,back='home',playing=true){
 closeDialog();changeMode('film');film=src;active=src.jet;aircraft(active);context.unlock();
 filmReturn=back;filmTime=startAt;pathsOn=!playing;filmPlay=playing;filmRate=1;last=0;
 $('timeline').max=src.track.at(-1).t;
 text('replayName',src.demo?'Demo  /  '+profiles[active].name:'Your run  /  '+profiles[active].name);text('rate','1×');
 renderFilm(0);
}
function renderFilm(delta){
 const f=atTime(film.track,filmTime),hits=film.hits.filter(h=>h.t<=f.t);
 drawFrame(f,false,delta,hits.length);paintHUD(f,hits,delta);
 const end=film.track.at(-1).t;
 text('replayTime',meter(filmTime)+' / '+meter(end));
 $('timeline').value=filmTime;
 predict(f);text('play',filmPlay?'Pause':filmTime>=end-.01?'Restart':'Play');
 $('take').disabled=f.d>=gates[5].d||filmTime>=end-.02;
}
// Branch the very same fixed-step simulation at any replay sample.
function predict(f){
 const show=pathsOn&&!filmPlay&&f.d<gates.at(-1).d;
 visible('predict',show);visible('predLabel',show);
 $('paths').disabled=f.d>=gates.at(-1).d;
 $('paths').setAttribute('aria-pressed',String(show));
 if(!show)return;
 const canvas=$('predict'),scale=Math.min(2,devicePixelRatio||1);
 canvas.width=innerWidth*scale;canvas.height=innerHeight*scale;
 const c=canvas.getContext('2d');c.scale(scale,scale);
 const g=gates.find(g=>g.d>f.d);
 const dir=Math.abs(f.axis)>.2?Math.sign(f.axis):Math.abs(f.b)>.04?Math.sign(f.b):(g.x<f.x?-1:1);
 const pt=new THREE.Vector3();
 for(const axis of [dir,0]){
  const s={...f};
  c.beginPath();let first=true;
  for(let k=0;k<480;k++){
   flyStep(s,axis,profiles[active]);
   if(k%4!==3||k<40)continue;
   pt.set(s.x,height,500-s.d).project(camera);
   const px=(pt.x*.5+.5)*innerWidth,py=(.5-.5*pt.y)*innerHeight;
   if(first)c.moveTo(px,py);else c.lineTo(px,py);
   first=false;
  }
  const color=axis?'#ff702f':'#fffdf3';c.lineCap='round';c.strokeStyle='#0d142573';c.lineWidth=6;c.stroke();
  c.strokeStyle=color;c.lineWidth=3;c.stroke();
  c.beginPath();c.arc((pt.x*.5+.5)*innerWidth,(.5-.5*pt.y)*innerHeight,5,0,Math.PI*2);c.fillStyle=color;c.fill();c.strokeStyle='#0d142599';c.lineWidth=1.5;c.stroke();
  text(axis?'holdHead':'freeHead',(axis?(dir>0?'Hold right  ':'Hold left  '):'Release  ')+heading(s.h*deg));
 }
}

function exitReplay(){if(filmReturn==='review')report();else home()}
function togglePlay(){
 if(filmTime>=film.track.at(-1).t-.01)filmTime=0;
 filmPlay=!filmPlay;pathsOn=!filmPlay;last=0;if(filmPlay)context.unlock();renderFilm(0);
}
function takeOver(){if(!$('take').disabled)fromHere(film,filmTime,!!film.demo)}
function lesson(i){
 const demo=demos[active],g=demo.hits[i];
 replay(demo,Math.max(0,g.t-(i===0?4.8:7.5)),'review',false);
 text('director','Gate '+(i+1)+' approach  ·  Take control when ready.');
}
const progress=[];
for(const g of gates){const i=document.createElement('i');progress.push(i);$('gates').append(i)}
const point=new THREE.Vector3();
function heading(h){return String(((Math.round(h)%360)+360)%360).padStart(3,'0')+'°'}
function instruments(f){
 const bank=f.b*deg;const b=Math.round(Math.abs(bank));
 text('angle',b<1?'0°':b+'° '+(bank>0?'R':'L'));
 text('kt',profiles[active].kts);text('heading',heading(f.h*deg));
 const c=$('arc').getContext('2d');
 c.setTransform(2,0,0,2,170,175);c.clearRect(-85,-88,170,88);c.lineCap='round';
 for(let i=-60;i<=60;i+=5){
  c.save();c.rotate(i*rad);c.strokeStyle=i%15===0?'#fff':'#ddd9';c.lineWidth=i%15===0?1.8:1.1;c.beginPath();c.moveTo(0,-83);c.lineTo(0,i%15===0?-73:-79);c.stroke();c.restore();
 }
 c.save();c.rotate(f.b);c.beginPath();c.moveTo(0,-86);c.lineTo(6,-69);c.lineTo(-6,-69);c.closePath();c.fillStyle='#ff7338';c.fill();c.restore();
}
function paintHUD(f,hits,delta){
 const n=hits.length,g=gates[n];
 const key=n+'-'+total(hits)+'-'+state;
 if(oldUI!==key){
  oldUI=key;progress.forEach((e,i)=>e.className=i===n?'next':!hits[i]||hits[i].skipped?'':hits[i].center?'exact':hits[i].clean?'ok':'fail');
  text('gateCount',n===6?'Finish':(state==='fly'&&practice?'Practice ':'Gate ')+two(n+1)+' / 06');
  text('score',total(hits)+' pts')
 }
 if(state==='fly')instruments(f);
 if(f.t>tellUntil)text('feedback','');
 visible('cue',!!g&&g.d-f.d>16);
 if(g&&g.d-f.d>16){
  point.set(g.x,height,500-g.d).project(camera);
  const off=Math.abs(point.x)>.87;
  $('cue').classList.toggle('off',off);
  $('cue').style.left=(50+clamp(point.x,-.82,.82)*50)+'%';
  $('cue').style.top=(50-clamp(point.y,-.21,.52)*50)+'%';
  $('cue').lastElementChild.textContent=off?(point.x<0?'← Gate':'Gate →'):'';
 }
 if(state==='film'){
  visible('director',true);
  const dir=f.b>0?'right':'left',bank=Math.abs(f.b*deg);
  const desc=Math.abs(f.axis)>.15?'Banking '+(f.axis>0?'right':'left')+'  ·  '+Math.round(bank)+'°':bank>3?'Released  ·  rolling level':'Wings level  ·  heading '+heading(f.h*deg);
  text('director',filmTime>=film.track.at(-1).t-.01?'Replay complete  ·  scrub back to fly a bend':desc);
 }else{
  visible('director',guide&&!!g);
  if(guide&&g&&(stamp<0||f.t-stamp>.22)){
   stamp=f.t;advice=guidance(f,active,advice);
   const coarse=matchMedia('(pointer:coarse)').matches;
   const msg=advice===-1?'←  Bank left':advice===1?'Bank right  →':Math.abs(f.b)>3*rad?'Release  ·  roll level':f.t<3?(device?'Use your stick to bank':coarse?'Hold the arrows to bank':'Hold ← or → to bank'):'Wings level';
   text('director',msg)
  }
 }
}
function update(now){
 requestAnimationFrame(update);device=pad.poll();
 if(sheet.open||document.hidden||state==='home'||state==='review'||(state==='film'&&!filmPlay)){last=0;context.update(0,{running:false});return}
 const seconds=last?clamp((now-last)/1000,0,.1):0;
 if(last&&framesSpent<55){
  frameTimes.push(now-last);framesSpent++;
  if(framesSpent===20||framesSpent===48){
   const median=frameTimes.slice(-16).sort((a,b)=>a-b)[8],scale=renderer.getPixelRatio();
   if(median>27&&scale>.71)renderer.setPixelRatio(Math.max(.7,scale*.75));
  }
 }
 last=now;
 let show;
 if(state==='film'){
  filmTime=Math.min(filmTime+seconds*filmRate,film.track.at(-1).t);
  if(filmTime>=film.track.at(-1).t){filmPlay=false;pathsOn=false;}
  renderFilm(seconds*filmRate);show=atTime(film.track,filmTime);
 }else{
  const axis=steer();acc+=seconds;
  while(acc>dt-1e-9){acc-=dt;if(!driveStep(axis))return}
  drawFrame(flight,false,seconds,run.hits.length);paintHUD(flight,run.hits,seconds);show=flight;
 }
 context.update(seconds,{running:state==='fly'||filmPlay,jet:!!active,power:profiles[active].power+.12*Math.abs(show.b),speed:profiles[active].kts,bank:show.b});
}
click('prop',()=>home(0));click('jet',()=>home(1));click('brand',()=>home());
click('start',start);click('watch',()=>replay(demos[active]));click('audio',toggleSound);click('setup',controls);
click('close',closeSheet);click('okay',dismissControls);click('pause',()=>pause());click('settings',controls);
click('resume',resume);click('hangar',()=>home());click('retry',start);click('again',start);
click('rewind',rewind);click('coach',toggleCoach);click('practice',()=>lesson(chosen));click('leave',()=>home());
click('review',()=>replay(results,Math.max(0,(results.hits[chosen]?.t??results.track.at(-1).t)-5),'review'));
click('exit',exitReplay);click('play',togglePlay);click('take',takeOver);
click('rate',()=>{filmRate=filmRate===1?.5:filmRate===.5?2:1;text('rate',filmRate+'×')});
click('paths',()=>{pathsOn=!pathsOn;filmPlay=false;renderFilm(0)});
$('timeline').oninput=()=>{filmPlay=false;pathsOn=true;filmTime=+$('timeline').value;renderFilm(0)};
sheet.addEventListener('cancel',e=>{e.preventDefault();closeSheet()});
for(const id of ['left','right']){
 const btn=$(id);
 btn.onpointerdown=e=>{e.preventDefault();if(state!=='fly')return;
 btn.setPointerCapture(e.pointerId);held.add(id);btn.classList.add('held')};
 btn.onpointerup=btn.onlostpointercapture=btn.onpointercancel=()=>{held.delete(id);btn.classList.remove('held')};
}
$('world').onpointerdown=e=>{
 if(state!=='fly'||e.button!==0||dragging)return;
 e.preventDefault();$('world').setPointerCapture(e.pointerId);dragging={id:e.pointerId,x:e.clientX,axis:0};
};
$('world').onpointermove=e=>{if(dragging?.id===e.pointerId)dragging.axis=clamp((e.clientX-dragging.x)/74,-1,1)};
$('world').onpointerup=$('world').onpointercancel=$('world').onlostpointercapture=e=>{if(dragging?.id===e.pointerId)dragging=null};
addEventListener('keydown',e=>{
 if(e.metaKey||e.altKey||e.ctrlKey||e.isComposing)return;
 const k=e.code;
 if(sheet.open){
  if(menuPage==='paused'&&k==='Space'&&!e.repeat){e.preventDefault();resume()}
  return;
 }
 if(e.target.matches?.('a,button,input,select')&&(k==='Space'||k==='Enter'||e.target.matches('input'))&&k!=='Escape')return;
 if(!['ArrowLeft','ArrowRight','KeyA','KeyD','Space','Enter','KeyR','KeyZ','KeyG','Escape','KeyM'].includes(k))return;
 e.preventDefault();if(e.repeat)return;
 if(k==='KeyM'){toggleSound();return}
 if(state==='home'){if(k==='Enter'||k==='Space')start();else if(k.startsWith('Arrow'))home(1-active);return}
 if(state==='film'){
  if(k==='Enter')takeOver();
  if(k==='Space')togglePlay();
  if(k==='Escape')exitReplay();return;
 }
 if(state!=='fly')return;
 if(k==='Space'||k==='Escape')pause();
 if(k==='KeyR')start();
 if(k==='KeyZ')rewind();
 if(k==='KeyG')toggleCoach();
 if(k==='ArrowLeft'||k==='KeyA')held.add('left');
 if(k==='ArrowRight'||k==='KeyD')held.add('right');
});
addEventListener('keyup',e=>{
 if(e.code==='ArrowLeft'||e.code==='KeyA')held.delete('left');
 if(e.code==='ArrowRight'||e.code==='KeyD')held.delete('right');
});
function focusLost(){
 release();
 if(sheet.open)return;
 if(state==='fly')pause('Flight paused while you were away.');
 if(state==='film'){filmPlay=false;pathsOn=true;predict(atTime(film.track,filmTime));text('play','Play');context.update(0,{running:false})}
}
addEventListener('blur',focusLost);document.addEventListener('visibilitychange',()=>{if(document.hidden)focusLost()});
addEventListener('resize',()=>{resize();drawStatic()});
function init(){
 createWorld();home(0);$('loading').hidden=true;
 window.emberwing=Object.freeze({snapshot:()=>({state,menu:menuPage,aircraft:profiles[active].name,practice,guide,muted,stick:pad.status(),flight:{...flight},hits:run?.hits.map(g=>({...g}))||[],filmTime,filmPlay,score:run?total(run.hits):0})});
 requestAnimationFrame(update);
}
init();
