import {buildDefender} from '/defender.js';
import * as T from '/three.js';
import { areas, worldOffsets, worldBounds, worldGrid, terrainHeight, stations, maxDevFlightHeight, bedSites, isStarterBed, bedLowering, bedTop, bedFootprint, farmRoads, farmRoadX, farmSpawn, farmhouse, farmTrailer, farmBuildingYaw, withinStationReach, farmDayMs, farmSeason, cropTime, farmhandWalkSpeed, cityStations, winterMarket, marketStalls, loadingDock, orchardTrail, orchardSites, orchardStations, placementReach, structureFootprint, crateFootprint, shedFootprint, storageAccess, contractHubAccess, contractPodFlightMs, insectTypes, insectPosition, venomEffectMs, mistCannonOffset, mistEffectMs } from '/farm-config.js';
import { buildDistricts, sign } from '/areas.js';

const scene = new T.Scene();
scene.background = new T.Color('#a88384');
scene.fog = new T.FogExp2('#c2a29e', .016);
const camera = new T.PerspectiveCamera(59, 1, .05, 225);
camera.rotation.order = 'YXZ';
const renderer = new T.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
renderer.setClearColor('#a88384');
document.querySelector('#viewport').prepend(renderer.domElement);
const key = new T.DirectionalLight('#acaeff', .48);
key.position.set(10, 4, -7);

const mats = new Map();
const cube = new T.BoxGeometry();
function material(color, lit = false) {
  const key = color + lit;
  if (!mats.has(key)) mats.set(key, lit ? new T.MeshBasicMaterial({color}) : new T.MeshStandardMaterial({color, roughness: .83}));
  return mats.get(key);
}
function box(parent, x,y,z,w,h,d,color,lit=false) {
  const mesh = new T.Mesh(cube,material(color,lit));
  mesh.position.set(x,y,z);
  mesh.scale.set(w,h,d);
  parent.add(mesh);
  return mesh;
}
const toolScene = new T.Scene();
const toolCamera = new T.OrthographicCamera(-2,2,1,-1,.1,20);
toolCamera.position.z=6;
const shotgunCamera = new T.PerspectiveCamera(T.MathUtils.radToDeg(2*Math.atan(1/3.5)),1,.1,20);
shotgunCamera.position.z=3.5;
toolScene.add(new T.HemisphereLight('#f1e9ff','#624659',2.35));
const toolLight=new T.DirectionalLight('#ffe4c3',2.1);
toolLight.position.set(-2,4,5);
toolScene.add(toolLight);

const toolRig=new T.Group();
toolScene.add(toolRig);
toolRig.scale.setScalar(.87);
const arm=new T.Group();
arm.position.set(.18,-.19,0);
arm.rotation.z=.54;
toolRig.add(arm);
box(arm,0,-.16,0,.25,.63,.24,'#51416d');
box(arm,0,.12,0,.28,.11,.27,'#72638a');
box(arm,0,.25,0,.24,.23,.24,'#c28d6e');
box(arm,-.105,.27,.075,.089,.16,.13,'#dfaa81');
box(arm,.01,-.11,.128,.17,.047,.02,'#71cbb7',true);

const tools={harvest:new T.Group(),water:new T.Group(),defend:new T.Group()};
for(const tool of Object.values(tools))toolRig.add(tool);
const multiTool=tools.harvest;
multiTool.rotation.set(0,-.26,.38);
const toolAlloy='#344356', toolTrim='#73899c', toolBlue='#32dfff', toolCore='#c6fbff';
box(multiTool,0,.35,-.06,.085,.94,.09,toolAlloy);
box(multiTool,0,.09,-.06,.108,.42,.113,'#242c3e');
for(let i=0;i<5;i++)box(multiTool,0,-.07+i*.075,-.06,.113,.021,.118,'#41526a');
for(const y of [-.15,.30,.69])box(multiTool,0,y,-.06,.13,.04,.13,toolTrim);
box(multiTool,0,.50,-.008,.032,.31,.018,toolBlue,true);
box(multiTool,0,.50,-.112,.032,.31,.018,toolBlue,true);
box(multiTool,0,.835,-.06,.17,.19,.178,'#45576e');
box(multiTool,0,.835,.038,.091,.093,.026,'#1f304b');
box(multiTool,0,.835,.056,.045,.044,.017,toolCore,true);
box(multiTool,0,.835,-.16,.069,.065,.016,toolBlue,true);

// The hoe keeps its downturned tooth, with a powered edge along the lip.
box(multiTool,-.16,.865,-.06,.36,.105,.13,toolAlloy);
box(multiTool,-.155,.919,-.06,.30,.025,.10,toolTrim);
box(multiTool,-.304,.810,-.06,.102,.163,.135,toolTrim).rotation.z=-.18;
box(multiTool,-.316,.737,-.06,.119,.026,.145,toolBlue,true).rotation.z=-.18;
for(const z of [.009,-.129])box(multiTool,-.159,.869,z,.22,.022,.014,toolBlue,true);

function multiToolPlate(points,depth,z,color,lit=false,bevel=0){
  const shape=new T.Shape();
  shape.moveTo(...points[0]);
  for(const point of points.slice(1))shape.lineTo(...point);
  shape.closePath();
  const mesh=new T.Mesh(new T.ExtrudeGeometry(shape,{
    depth,bevelEnabled:bevel>0,bevelSize:bevel,bevelThickness:bevel,bevelSegments:1,steps:1,
  }),material(color,lit));
  mesh.position.z=z;
  multiTool.add(mesh);
}
multiToolPlate([[.05,.78],[.17,.77],[.33,.66],[.37,.71],[.38,.95],[.33,1.01],[.17,.94],[.05,.91]],
  .073,-.098,toolAlloy,false,.012);
multiToolPlate([[.31,.665],[.35,.647],[.402,.697],[.426,.817],[.418,.936],[.365,1.025],[.326,1.008],[.365,.927],[.374,.819],[.359,.724]],
  .092,-.107,toolBlue,true,.006);
multiToolPlate([[.386,.688],[.402,.701],[.424,.817],[.416,.935],[.391,.975],[.395,.931],[.405,.818]],
  .105,-.114,toolCore,true);
for(const z of [-.113,-.018]){
  multiToolPlate([[.102,.821],[.212,.806],[.262,.759],[.279,.770],[.23,.827],[.104,.848]],
    .008,z,toolBlue,true);
  box(multiTool,.240,.910,z+.004,.040,.030,.019,toolTrim).rotation.z=.25;
}

// A small additive halo travels with the energized cutting edge.
const glowCanvas=document.createElement('canvas');
glowCanvas.width=glowCanvas.height=64;
const glowContext=glowCanvas.getContext('2d');
const edgeGlow=glowContext.createRadialGradient(32,32,1,32,32,31);
edgeGlow.addColorStop(0,'rgba(32,201,255,.55)');
edgeGlow.addColorStop(.35,'rgba(25,183,255,.23)');
edgeGlow.addColorStop(1,'rgba(0,130,255,0)');
glowContext.fillStyle=edgeGlow;
glowContext.fillRect(0,0,64,64);
const edgeHalo=new T.Sprite(new T.SpriteMaterial({
  map:new T.CanvasTexture(glowCanvas),blending:T.AdditiveBlending,transparent:true,depthWrite:false,depthTest:false,
}));
edgeHalo.position.set(.383,.836,-.06);
edgeHalo.scale.set(.24,.54,1);
multiTool.add(edgeHalo);

const can=tools.water;
can.rotation.y=-.37;
box(can,-.18,.14,-.061,.48,.43,.30,'#4b94b4');
box(can,-.18,.30,-.061,.49,.084,.31,'#83b7ca');
box(can,-.18,-.08,-.061,.49,.07,.31,'#367290');
box(can,-.20,.08,.097,.41,.12,.032,'#6fb4c9');
box(can,.07,.45,-.04,.075,.29,.075,'#aac0c4');
box(can,-.08,.59,-.04,.33,.067,.075,'#aac0c4');
box(can,-.23,.50,-.04,.067,.17,.075,'#8eacb7');
box(can,-.15,.34,-.056,.26,.04,.20,'#243650');
const spout=box(can,-.50,.31,-.07,.10,.43,.12,'#69a4bb');
spout.rotation.z=.62;
box(can,-.625,.493,-.07,.16,.095,.17,'#afcdd4').rotation.z=.62;

const shotgun=tools.defend;
shotgun.position.set(-.08,.07,0);
shotgun.rotation.order='YXZ';
box(shotgun,0,-.15,-.062,.23,.46,.22,'#844d39');
box(shotgun,0,-.33,-.053,.25,.10,.23,'#453544');
box(shotgun,0,.12,-.07,.27,.26,.21,'#5e6074');
box(shotgun,0,.34,-.035,.25,.24,.16,'#a76a45');
box(shotgun,0,.11,.043,.17,.024,.018,'#e1b983');
const barrelShape=new T.CylinderGeometry(1,1,1,8);
for(const side of [-1,1]){
  const x=side*.079;
  cone(shotgun,barrelShape,x,.61,-.09,.071,.69,.071,'#737f95');
  cone(shotgun,barrelShape,x,.941,-.09,.076,.072,.076,'#aab7c4');
  cone(shotgun,barrelShape,x,.979,-.09,.052,.006,.052,'#222538');
}
box(shotgun,0,.65,-.093,.033,.49,.049,'#3f4354');
box(shotgun,0,.88,.004,.038,.064,.028,'#f1ad73',true);

let heldTool=null, toolActionAt=-Infinity, toolStep=0;
let aimHeld=false, aimBlend=0;
const slashDuration=340, slashRecovery=570, slashContact=.59;
const slashIdle=[0,0,0,0,0,-.26];
// X travel, lift, pitch, wrist yaw, roll, and the tool's own yaw.
const chopLeft=[
  [.32,[-.07,.42,-.43,.19,-.37,Math.PI+.16]],
  [slashContact,[.62,.13,.20,-.32,.80,Math.PI-.08]],
  [.67,[.69,.07,.26,-.38,.91,Math.PI-.12]],
  [1,[1,-.27,.36,-.54,1.13,Math.PI-.24]],
];
const chopRight=[
  [.32,[1.05,.32,-.52,-.02,.42,1.38]],
  [slashContact,[.35,.11,-.22,.44,-.83,1.26]],
  [.67,[.28,.05,-.16,.49,-.93,1.24]],
  [1,[-.04,-.23,-.09,.50,-1.13,1.08]],
];
let slash=null, queuedSlash=null;

function blendSlashPose(from,to,t){
  const eased=t*t*(3-2*t);
  return from.map((value,i)=>T.MathUtils.lerp(value,to[i],eased));
}
function slashPose(time){
  if(!slash)return slashIdle;
  const progress=T.MathUtils.clamp((time-slash.at)/slashDuration,0,1);
  const poses=slash.to===1?chopLeft:chopRight;
  if(progress===1){
    const recovery=T.MathUtils.clamp((time-slash.at-slashDuration)/slashRecovery,0,1);
    return blendSlashPose(poses.at(-1)[1],slashIdle,recovery);
  }
  let [previousTime,previousPose]=[0,slash.from];
  for(const [at,pose] of poses){
    if(progress<=at)return blendSlashPose(previousPose,pose,(progress-previousTime)/(at-previousTime));
    previousTime=at;
    previousPose=pose;
  }
}
function startSlash(time,onStrike){
  document.dispatchEvent(new Event('multi-tool-swing'));
  const from=slashPose(time);
  slash={at:time,from,to:from[0]>.16?0:1,onStrike};
  toolActionAt=-Infinity;
}
export function swingMultiTool(onStrike){
  if(heldTool!=='harvest'||!engaged||busy)return;
  const now=performance.now();
  if(slash&&(slash.onStrike||now-slash.at<slashDuration)){
    queuedSlash??=onStrike;
    return;
  }
  if(!queuedSlash)startSlash(now,onStrike);
}
function clearSlash(){
  slash=null;
  queuedSlash=null;
}
export function holdTool(tool){
  if(tool===heldTool)return;
  heldTool=Object.hasOwn(tools,tool)?tool:null;
  clearAim();
  clearSlash();
  toolActionAt=-Infinity;
  for(const [name,model] of Object.entries(tools))model.visible=name===heldTool;
}
export function animateHeldTool(tool){
  if(tool!==heldTool)return;
  if(tool==='harvest')clearSlash();
  toolActionAt=performance.now();
}
function drawHeldTool(time,dt,moving){
  if(!engaged||busy)return;
  const shift=pose.area==='city'?state?.players[self]?.dockShift:null;
  const carrying=shift?.carried!=null;
  dockCarry.visible=carrying;
  toolRig.visible=!carrying;
  if(carrying){
    dockCarry.position.y=-1.02+(moving?Math.sin(time*.011)*.025:0);
    renderer.autoClear=false;
    renderer.clearDepth();
    renderer.render(toolScene,toolCamera);
    renderer.autoClear=true;
    return;
  }
  if(!heldTool||ridingTractor())return;
  if(slash?.onStrike&&time-slash.at>=slashDuration*slashContact){
    const onStrike=slash.onStrike;
    slash.onStrike=null;
    onStrike();
  }
  if(queuedSlash&&time-slash.at>=slashDuration){
    const onStrike=queuedSlash;
    queuedSlash=null;
    startSlash(time,onStrike);
  }
  if(moving)toolStep+=dt*9;
  const aim=heldTool==='defend'?aimBlend:0;
  const bob=moving?Math.sin(toolStep)*.026*(1-.8*aim):0;
  const age=Math.max(0,time-toolActionAt);
  let lift=0, turn=0, tilt=0, yaw=-.12, sweep=0;
  if(heldTool==='harvest'){
    const farmSwing=Math.sin(Math.min(1,age/410)*Math.PI);
    const [travel,height,pitch,wristYaw,roll,bladeYaw]=slashPose(time);
    sweep=travel;
    lift=height-.31*farmSwing;
    tilt=pitch;
    yaw+=wristYaw;
    turn=roll+.68*farmSwing;
    multiTool.rotation.y=bladeYaw;
  }else if(heldTool==='water'){
    const pour=Math.sin(Math.min(1,age/750)*Math.PI);
    lift=.18*pour;
    turn=.39*pour;
  }else{
    const kick=Math.exp(-age/90);
    lift=.15*kick;
    turn=-.22*kick;
    tilt=-.28*kick;
  }
  // The barrel geometry runs along local Y. Pitch it into the scene.
  shotgun.rotation.set(
    T.MathUtils.lerp(-1.23,-1.46,aim),
    T.MathUtils.lerp(.46,.07,aim),
    T.MathUtils.lerp(.12,0,aim)
  );
  toolRig.position.set(T.MathUtils.lerp(camera.aspect-.32,.14,aim)+bob*.55-sweep*(camera.aspect*1.58),-.87+bob+lift+aim*.48,0);
  toolRig.rotation.set(tilt,yaw,turn+bob*.7);
  renderer.autoClear=false;
  renderer.clearDepth();
  renderer.render(toolScene,heldTool==='defend'?shotgunCamera:toolCamera);
  renderer.autoClear=true;
}
function batch(parent, geometry) {
  const groups = new Map();
  for (const mesh of parent.children) {
    if (!mesh.isMesh || mesh.geometry !== geometry) continue;
    if (!groups.has(mesh.material)) groups.set(mesh.material, []);
    groups.get(mesh.material).push(mesh);
  }
  for (const [mat, meshes] of groups) {
    if (meshes.length < 2) continue;
    const instances = new T.InstancedMesh(geometry, mat, meshes.length);
    meshes.forEach((mesh, index) => {
      mesh.updateMatrix();
      instances.setMatrixAt(index, mesh.matrix);
    });
    parent.remove(...meshes);
    parent.add(instances);
  }
}
let seed = 458;
function rand() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
const sky = new T.Mesh(new T.SphereGeometry(170,32,20),new T.ShaderMaterial({
  side:T.BackSide, depthWrite:false, toneMapped:false,
  uniforms:{
    horizon:{value:new T.Color('#c9b1a7')}, zenith:{value:new T.Color('#699bd7')},
    sunDir:{value:new T.Vector3(0,1,0)}, moonDir:{value:new T.Vector3(0,-1,0)},
    day:{value:1}, clearSky:{value:1}, twilight:{value:0},
  },
  vertexShader:`varying vec3 direction;
    void main(){ direction=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader:`
    varying vec3 direction;
    uniform vec3 horizon,zenith,sunDir,moonDir;
    uniform float day,clearSky,twilight;
    void main(){
      vec3 d=normalize(direction);
      vec3 color=mix(horizon,zenith,smoothstep(0.,.72,d.y));
      float sunDot=max(0.,dot(d,sunDir));
      color+=vec3(.38,.13,.032)*pow(sunDot,12.)*twilight*clearSky;
      color+=vec3(1.,.76,.36)*(smoothstep(.9994,.99972,sunDot)+pow(sunDot,70.)*.15)*day*clearSky;
      float moonDot=max(0.,dot(d,moonDir));
      color+=vec3(.46,.62,.85)*(smoothstep(.99953,.99976,moonDot)+.13*pow(moonDot,92.))*(1.-day)*clearSky;
      vec2 uv=vec2(atan(d.z,d.x)*.15915494+.5,asin(d.y)*.31830989+.5)*vec2(380.,190.);
      float star=fract(sin(dot(floor(uv),vec2(127.1,311.7)))*43758.5453);
      float pin=(1.-smoothstep(.07,.22,length(fract(uv)-.5)));
      color+=vec3(.62,.73,.94)*pin*step(.993,star)*(1.-day)*clearSky*smoothstep(.04,.34,d.y);
      gl_FragColor=vec4(color,1.);
      #include <colorspace_fragment>
    }`,
}));
sky.renderOrder=-100;
sky.frustumCulled=false;
scene.add(sky);

function terrainTexture(base, specks, repeats) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle=base;
  ctx.fillRect(0,0,128,128);
  for(let i=0;i<2400;i++){
    ctx.fillStyle=specks[Math.floor(rand()*specks.length)];
    ctx.fillRect(Math.floor(rand()*128),Math.floor(rand()*128),1+Math.floor(rand()*4),1+Math.floor(rand()*3));
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.repeat.set(...repeats);
  map.magFilter=T.NearestFilter;
  map.anisotropy=renderer.capabilities.getMaxAnisotropy();
  return map;
}
const grassTexture=terrainTexture('#338d94',['#409da3','#52a9af','#2c7c85','#388b96','#63b3b8'],[10,10]);
const soilTexture=terrainTexture('#b89767',['#caa875','#ac8e66','#ceae7e','#b89d72'],[1,1]);
const soilMaterial=new T.MeshStandardMaterial({map:soilTexture,roughness:1});
function path(x,z,w,d,height=-.018) {
  const geometry=new T.PlaneGeometry(w,d);
  const uv=geometry.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*w,uv.getY(i)*d);
  const surface=new T.Mesh(geometry,soilMaterial);
  surface.rotation.x=-Math.PI/2;
  surface.position.set(x,height,z);
  scene.add(surface);
}
farmRoads.farm.forEach(({x,z,w,d},i)=>path(x,z,w*2,d*2,i===0?-.018:-.015));
for(let i=0;i<185;i++){
  const x=(rand()-.5)*51,z=-19+rand()*38;
  if(farmRoads.farm.some(road=>Math.abs(x-road.x)<road.w+.15&&Math.abs(z-road.z)<road.d+.15))continue;
  if(bedSites.some(bed=>Math.abs(bed.z-z)<1.45&&Math.abs(bed.x-x)<1.75))continue;
  const colors=['#50876c','#6a9b6d','#346e5b','#84a675'];
  const c=colors[i%colors.length];
  for(let j=-1;j<=1;j++){
    const blade=box(scene,x+j*.07,.09,z+j*.035,.032,.12+rand()*.19,.035,c);
    blade.rotation.z=-j*.27;
  }
  if(i%5===0)box(scene,x,.23,z,.085,.058,.082,['#e5af65','#c983bb','#e2c9a0'][i%3]);
}
function cone(parent,geometry,x,y,z,sx,sy,sz,color) {
  const part=new T.Mesh(geometry,material(color));
  part.position.set(x,y,z);
  part.scale.set(sx,sy,sz);
  parent.add(part);
  return part;
}
const shadeCanvas=document.createElement('canvas');
shadeCanvas.width=shadeCanvas.height=64;
const shadeContext=shadeCanvas.getContext('2d');
const shade=shadeContext.createRadialGradient(32,32,5,32,32,31);
shade.addColorStop(0,'rgba(0,0,0,.51)');
shade.addColorStop(.68,'rgba(0,0,0,.31)');
shade.addColorStop(1,'rgba(0,0,0,0)');
shadeContext.fillStyle=shade;
shadeContext.fillRect(0,0,64,64);
// Fog on a translucent shadow would tint its black pixels toward the sky,
// brightening dark terrain at night. Blend a black mask over the lit ground.
const shadowMaterial=new T.MeshBasicMaterial({
  map:new T.CanvasTexture(shadeCanvas),transparent:true,depthWrite:false,fog:false,toneMapped:false,
});
const shadowGeometry=new T.PlaneGeometry();
function groundShade(x,z,w,d,parent=scene,elevation=0){
  const shadow=new T.Mesh(shadowGeometry,shadowMaterial);
  shadow.position.set(x,elevation-.007,z);
  shadow.rotation.x=-Math.PI/2;
  shadow.scale.set(w,d,1);
  parent.add(shadow);
}
const canopy=new T.IcosahedronGeometry(1,1);
const trunk=new T.CylinderGeometry(.65,1,1,7);
const treePalettes=[
  ['#193b32','#285647','#3c7661','#62a082','#86bc91'],
  ['#321841','#69358b','#a35bc8','#c784e7','#ebadff'],
  ['#5a2725','#ae4b29','#e66d2c','#ff973c','#ffd36a'],
];
const treeLeafMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:1});
const treeCrowns=new Map();
const voxel=.09;
const voxelFaces=[
  {n:[1,0,0],u:[0,1,0],v:[0,0,1]}, {n:[-1,0,0],u:[0,0,1],v:[0,1,0]},
  {n:[0,1,0],u:[0,0,1],v:[1,0,0]}, {n:[0,-1,0],u:[1,0,0],v:[0,0,1]},
  {n:[0,0,1],u:[1,0,0],v:[0,1,0]}, {n:[0,0,-1],u:[0,1,0],v:[1,0,0]},
];

function treeCrown(type){
  if(treeCrowns.has(type))return treeCrowns.get(type);
  // Overlapping leaf clusters form one stepped, hollow shell per palette.
  const lobes=[
    [0,.44,0,.29,.26,.29],[-.38,.20,-.08,.29,.23,.26],
    [.34,.18,.15,.32,.22,.26],[.05,.17,-.35,.33,.23,.27],
    [-.15,.08,.36,.35,.20,.29],[.36,.32,-.19,.26,.22,.25],
    [-.26,.36,.19,.26,.23,.26],[.06,.25,.08,.48,.30,.44],
  ];
  const cells=new Map();
  for(let y=-2;y<=8;y++)for(let x=-8;x<=8;x++)for(let z=-8;z<=8;z++){
    let lobe=-1, closest=1;
    for(const [i,[cx,cy,cz,w,h,d]] of lobes.entries()){
      const distance=((x*voxel-cx)/w)**2+((y*voxel-cy)/h)**2+((z*voxel-cz)/d)**2;
      if(distance<closest){closest=distance;lobe=i;}
    }
    if(lobe>=0)cells.set(`${x},${y},${z}`,{x,y,z,lobe});
  }
  const position=[], normal=[], color=[];
  const shades=treePalettes[type].map(hex=>new T.Color(hex));
  const corners=[[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]];
  for(const {x,y,z,lobe} of cells.values()){
    const center=[x,y,z];
    for(const [face,{n,u,v}] of voxelFaces.entries()){
      if(cells.has(`${x+n[0]},${y+n[1]},${z+n[2]}`))continue;
      const fleck=Math.abs(x*41+y*83+z*61+face*13)%19;
      const brightness=n[1]<0?0:n[1]>0?3:y<1?1:2;
      const shade=shades[T.MathUtils.clamp(brightness+(fleck<3?1:fleck>15?-1:0)+(lobe===0&&n[1]>=0?1:0),0,4)];
      for(const [a,b] of corners){
        for(let axis=0;axis<3;axis++)position.push((center[axis]+(n[axis]+a*u[axis]+b*v[axis])*.5)*voxel);
        normal.push(...n);
        color.push(shade.r,shade.g,shade.b);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(color,3));
  treeCrowns.set(type,geometry);
  return geometry;
}
function addTreeCrown(parent,x,y,z,size,type,angle){
  const crown=new T.Mesh(treeCrown(type),treeLeafMaterial);
  crown.position.set(x,y,z);
  crown.scale.setScalar(size);
  crown.rotation.y=angle;
  parent.add(crown);
}
function barkSegment(parent,from,to,width,color){
  const base=new T.Vector3(...from), end=new T.Vector3(...to);
  const direction=end.clone().sub(base);
  const midpoint=base.clone().addScaledVector(direction,.5);
  const mesh=box(parent,midpoint.x,midpoint.y,midpoint.z,width,direction.length()+width*.3,width,color);
  mesh.quaternion.setFromUnitVectors(T.Object3D.DEFAULT_UP,direction.normalize());
}

function tree(x,z,size,type,parent=scene,elevation=parent===scene
  ? terrainHeight(x+worldOffsets.farm.x,z+worldOffsets.farm.z) : 0) {
  const angle=(x*1.71+z*.83)%Math.PI;
  const point=(dx,y,dz)=>[
    x+(dx*Math.cos(angle)-dz*Math.sin(angle))*size,
    elevation+y*size,
    z+(dx*Math.sin(angle)+dz*Math.cos(angle))*size,
  ];
  groundShade(x+size*.19,z+size*.16,size*1.55,size*1.35,parent,elevation);
  const base=point(0,.04,0), bend=point(-.055,.30,.04), fork=point(.045,.53,0);
  barkSegment(parent,base,bend,size*.15,'#52332e');
  barkSegment(parent,bend,fork,size*.11,'#78452f');
  for(const [dx,dz] of [[-.20,-.03],[.17,.12],[.08,-.19]]){
    barkSegment(parent,point(0,.135,0),point(dx,.02,dz),size*.085,'#56382f');
  }
  for(const [i,[dx,h,dz]] of [[-.29,.74,.04],[.27,.76,.12],[.10,.71,-.24],[-.14,.70,.28]].entries()){
    const elbow=point(dx*.51,.59,dz*.4);
    barkSegment(parent,fork,elbow,size*.073,'#603a2c');
    barkSegment(parent,elbow,point(dx,h,dz),size*.047,i%2?'#754633':'#936144');
  }
  barkSegment(parent,point(-.046,.09,.073),point(-.068,.29,.105),size*.025,'#a46a45');
  addTreeCrown(parent,x,elevation+size*.65,z,size,type,angle);
}
function batchTrees(parent){
  for(const geometry of treeCrowns.values())batch(parent,geometry);
}
for(const [x,z,s,c] of [[-26,-3,3.9,0],[26,-4,4.1,1],[-13,-10,4.4,1],[10,-16,4.5,2],[-3.6,-16,4.3,1],[4.6,-16,4.5,0],[-17,-19,5.2,2],[15,-21,5.5,0],[-8,-24,4.6,0],[7,-26,4.3,1],[-26,9,4.4,0],[26,10,4.3,2]]) tree(x,z,s,c);
for(let i=0;i<22;i++){
  const x=(rand()-.5)*90;
  if(Math.abs(x-farmRoadX)<4)continue;
  tree(x,-25-rand()*19,2.6+rand()*2.3,i%3);
}

// Farmhouse.
const houseModel=new T.Group();
houseModel.position.set(farmhouse.x,0,farmhouse.z);
houseModel.rotation.y=farmBuildingYaw;
scene.add(houseModel);
groundShade(.44,.32,7.5,6,houseModel);
box(houseModel,0,.14,0,5.5,.3,4.1,'#797c6c');
box(houseModel,0,1.34,0,5.05,2.45,3.75,'#c5baa2');
for(let i=0;i<8;i++)box(houseModel,0,.39+i*.29,1.886,5.05,.03,.035,'#ad9e87');
for(const side of [-1,1]){
  const roof=box(houseModel,side*1.38,3.04,0,3.12,.19,4.34,'#394c57');
  roof.rotation.z=-side*.40;
  const trim=box(houseModel,side*1.38,3.025,2.19,3.1,.105,.06,'#729d9c');
  trim.rotation.z=-side*.40;
}
const gableShape=new T.Shape();
gableShape.moveTo(-2.56,0);
gableShape.lineTo(2.56,0);
gableShape.lineTo(0,1.08);
gableShape.closePath();
const gable=new T.Mesh(new T.ShapeGeometry(gableShape),new T.MeshStandardMaterial({color:'#aa9e87',side:T.DoubleSide}));
gable.position.set(0,2.51,1.89);
houseModel.add(gable);
box(houseModel,-1.43,3.65,-.74,.52,1.31,.55,'#746461');
box(houseModel,-1.43,4.31,-.74,.66,.16,.68,'#544f52');
box(houseModel,0,.96,1.91,.95,1.76,.13,'#424c51');
box(houseModel,0,.96,1.98,.72,1.56,.04,'#536368');
box(houseModel,.25,.89,2.01,.066,.075,.04,'#e6cb83');
box(houseModel,0,.12,2.18,1.33,.21,.51,'#958776');
for(const dx of [-1.54,1.54]){
  box(houseModel,dx,1.41,1.925,.99,1.0,.09,'#53636a');
  box(houseModel,dx,1.41,1.982,.77,.77,.03,'#f5c97e',true);
  box(houseModel,dx,1.41,2.01,.79,.055,.035,'#83725d');
  box(houseModel,dx,1.41,2.01,.052,.78,.035,'#83725d');
}

batch(houseModel,cube);

// Roadside produce trailer and a small well near the access road.
const wheel=new T.CylinderGeometry(1,1,1,12);
function buildTrailer(parent,tx,tz){
  groundShade(tx+.25,tz+.15,5.4,3.3,parent);
  box(parent,tx,1.36,tz,3.96,1.79,2,'#7c9291');
  box(parent,tx,2.29,tz,3.54,.23,1.91,'#b8c4b3');
  box(parent,tx,1.88,tz+1.016,3.94,.15,.05,'#d0d0b9');
  box(parent,tx,1.15,tz+1.02,3.94,.15,.05,'#617a7a');
  box(parent,tx-.42,1.51,tz+1.044,2.35,.94,.06,'#465051');
  box(parent,tx-.42,1.48,tz+1.084,2.13,.72,.035,'#d8ae71',true);
  box(parent,tx-.42,1.05,tz+1.18,2.44,.11,.45,'#80674f');
  for(let i=0;i<9;i++){
    const awning=box(parent,tx-1.55+i*.28,2.01,tz+1.32,.28,.075,.67,i%2?'#c8c5a6':'#678786');
    awning.rotation.x=.28;
  }
  for(const dx of [-1.16,1.16]){
    cone(parent,wheel,tx+dx,.40,tz+1.03,.39,.25,.39,'#373e44').rotation.x=Math.PI/2;
    cone(parent,wheel,tx+dx,.40,tz+1.18,.17,.075,.17,'#97aaa1').rotation.x=Math.PI/2;
  }
  for (let i=0;i<4;i++)box(parent,tx-1.26+i*.44,1.15,tz+1.17,.26,.14,.23,['#aa614d','#97a45a','#b78250','#aa614d'][i]);
}
const trailerModel=new T.Group();
trailerModel.position.set(farmTrailer.x,0,farmTrailer.z);
trailerModel.rotation.y=farmBuildingYaw;
scene.add(trailerModel);
buildTrailer(trailerModel,0,0);
batch(trailerModel,cube);
batch(trailerModel,wheel);
const {x:wellX,z:wellZ}=stations.well;
function buildWell(parent,wellX,wellZ){
  cone(parent,wheel,wellX,.27,wellZ,.62,.56,.62,'#829088');
  cone(parent,wheel,wellX,.56,wellZ,.66,.13,.66,'#a8a995');
  cone(parent,wheel,wellX,.635,wellZ,.49,.025,.49,'#4f777c');
  for(const side of [-1,1])box(parent,wellX+side*.51,1.0,wellZ,.1,1.23,.1,'#6d5949');
  for(const side of [-1,1]){
    const roof=box(parent,wellX+side*.32,1.66,wellZ,.72,.13,.93,'#435f61');
    roof.rotation.z=-side*.33;
  }
  box(parent,wellX,1.23,wellZ,.025,.48,.025,'#c7b18b');
  cone(parent,wheel,wellX,.95,wellZ,.12,.17,.12,'#73867c');
}
buildWell(scene,wellX,wellZ);

for(const [x,y,z,s] of [[-27,13,-58,1],[24,18,-67,1.4],[7,10,-51,.74],[-8,20,-63,.86]]){
  for(let i=0;i<6;i++)cone(scene,canopy,x+(i-2.5)*2.25*s,y+Math.sin(i*2)*.42,z,3.05*s,(.49+rand()*.49)*s,1.59*s,'#f0d4bb');
}
for(const geometry of [cube,canopy,wheel])batch(scene,geometry);
batchTrees(scene);
const districts = buildDistricts({box,batch,cube,tree,batchTrees,cone,canopy,terrainTexture});
const scenes = { farm:scene, city:districts.city.scene, orchard:districts.orchard.scene };
const worldScene=new T.Scene();
worldScene.fog=new T.FogExp2('#dec09c',.010);
for(const [area,region] of Object.entries(scenes)){
  const {x,z}=worldOffsets[area];
  region.position.set(x,0,z);
  worldScene.add(region);
}

const terrainMaterial=new T.MeshStandardMaterial({map:grassTexture,vertexColors:true,roughness:1});
const meadowTint=new T.Color('#ffffff'), sunridgeTint=new T.Color('#bce4e5'), scrubTint=new T.Color('#b2dadd');
const terrainTiles=[];
const landscape=new T.Group();
worldScene.add(landscape);
for(let row=0;row<worldGrid.rows;row++){
  for(let column=0;column<worldGrid.columns;column++){
    const {tileSize}=worldGrid;
    const x=worldBounds.minX+(column+.5)*tileSize;
    const z=worldBounds.minZ+(row+.5)*tileSize;
    const groundGeometry=new T.PlaneGeometry(tileSize,tileSize,32,32);
    groundGeometry.rotateX(-Math.PI/2);
    const positions=groundGeometry.getAttribute('position');
    const normals=groundGeometry.getAttribute('normal');
    const normal=new T.Vector3();
    const colors=[];
    for(let index=0;index<positions.count;index++){
      const wx=x+positions.getX(index), wz=z+positions.getZ(index);
      positions.setY(index,terrainHeight(wx,wz));
      normal.set(terrainHeight(wx-.3,wz)-terrainHeight(wx+.3,wz),.6,
        terrainHeight(wx,wz-.3)-terrainHeight(wx,wz+.3)).normalize();
      normals.setXYZ(index,normal.x,normal.y,normal.z);
      const sunridge=Math.exp(-((wx/48)**2+((wz-133)/24)**2));
      const scrub=.35+.25*Math.sin(wx*.025+wz*.032);
      const tint=meadowTint.clone().lerp(scrubTint,scrub).lerp(sunridgeTint,sunridge);
      colors.push(tint.r,tint.g,tint.b);
    }
    groundGeometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    const tile=new T.Mesh(groundGeometry,terrainMaterial);
    tile.position.set(x,-.03,z);
    worldScene.add(tile);
    terrainTiles.push(tile);
    if(column===2&&(row===0||row===2||row===4))continue;
    for(const [dx,dz] of [[-13,-11],[12,9]]){
      const treeX=x+dx, treeZ=z+dz+Math.sin(column*2+row)*5;
      if(Math.abs(treeX)<20 || Math.abs(treeZ)<35&&Math.abs(treeX)<57)continue;
      tree(treeX,treeZ,3.4+((row+column)%3)*.65,(row+column)%3,landscape,terrainHeight(treeX,treeZ));
    }
  }
}
batchTrees(landscape);

const grassRoadPoints=[];
function connectRoad(points){
  const curve=new T.CatmullRomCurve3(points.map(([x,z])=>new T.Vector3(x,-.015,z)));
  const steps=100, length=curve.getLength(), positions=[], uvs=[], indices=[];
  for(let i=0;i<=steps;i++){
    const point=curve.getPointAt(i/steps), tangent=curve.getTangentAt(i/steps);
    grassRoadPoints.push({x:point.x,z:point.z});
    for(const side of [-1,1]){
      const x=point.x+side*tangent.z*1.65, z=point.z-side*tangent.x*1.65;
      positions.push(x,terrainHeight(x,z)+.035,z);
      uvs.push((side+1)*1.65,i*length/steps);
    }
    if(i<steps){
      const j=i*2;
      indices.push(j,j+2,j+1,j+1,j+2,j+3);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  worldScene.add(new T.Mesh(geometry,soilMaterial));
}
connectRoad([[0,-102],[0,-92],[8,-70],[6,-49],[0,-33],[0,-29]]);
connectRoad([[0,29],[0,33],[-9,50],[-8,68],[0,82],[0,87]]);
// Instanced tapered blades sway on the GPU, with their roots anchored.
const grassWind={value:0};
const tallGrassMaterial=new T.MeshStandardMaterial({color:'#b9f4f2',roughness:1,side:T.DoubleSide});
tallGrassMaterial.onBeforeCompile=shader=>{
  shader.uniforms.grassTime=grassWind;
  shader.vertexShader='uniform float grassTime;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    vec3 grassRoot=instanceMatrix[3].xyz;
    float bend=position.y*position.y;
    float wind=sin(grassTime*1.7+grassRoot.x*.19+grassRoot.z*.12)*.13
      +sin(grassTime*3.1+grassRoot.z*.7)*.035;
    transformed.x+=wind*bend;
    transformed.z+=wind*.45*bend;
  `);
};
const grassBlade=new T.BufferGeometry();
grassBlade.setAttribute('position',new T.Float32BufferAttribute([
  -.055,0,0,.055,0,0,-.032,.48,0,.032,.48,0,.025,1,0,
],3));
grassBlade.setIndex([0,1,2,1,3,2,2,3,4]);
grassBlade.computeVertexNormals();
const grassDummy=new T.Object3D();
const grassColor=new T.Color();
for(let row=0;row<5;row++)for(let column=0;column<5;column++){
  const points=[];
  for(let sample=0;sample<12000;sample++){
    const x=-150+column*60+rand()*60,z=-150+row*60+rand()*60;
    if(Math.abs(x)<31&&Math.abs(z)<31)continue;
    if(grassRoadPoints.some(point=>Math.hypot(x-point.x,z-point.z)<2.4))continue;
    let clear=true;
    for(const area of ['farm','orchard']){
      const offset=worldOffsets[area],lx=x-offset.x,lz=z-offset.z;
      const limits=areas[area].bounds;
      if(lx>limits.minX-.4&&lx<limits.maxX+.4&&lz>limits.minZ-.4&&lz<limits.maxZ+.4)clear=false;
      if((farmRoads[area]??[]).some(road=>Math.abs(lx-road.x)<road.w+.65&&Math.abs(lz-road.z)<road.d+.65))clear=false;
      if(area==='farm'&&lx>10&&lx<28&&lz>-17&&lz<6)clear=false;
      if((area==='farm'?bedSites:orchardSites).some(bed=>Math.abs(lx-bed.x)<2&&Math.abs(lz-bed.z)<1.8))clear=false;
    }
    if(!clear||Math.sin(x*.13+Math.sin(z*.12))*Math.cos(z*.11)<-.2)continue;
    points.push({x,z});
  }
  const grass=new T.InstancedMesh(grassBlade,tallGrassMaterial,points.length);
  for(let i=0;i<points.length;i++){
    const {x,z}=points[i];
    grassDummy.position.set(x,terrainHeight(x,z)-.015,z);
    grassDummy.rotation.set(0,rand()*Math.PI*2,0);
    grassDummy.scale.set(.7+rand()*.8,.35+rand()*.65,1);
    grassDummy.updateMatrix();grass.setMatrixAt(i,grassDummy.matrix);
    grassColor.setHSL(.48+rand()*.035,.48+rand()*.18,.29+rand()*.17);
    grass.setColorAt(i,grassColor);
  }
  grass.computeBoundingSphere();
  worldScene.add(grass);
}
districts.city.ambient.visible=false;
districts.city.sun.visible=false;
worldScene.add(key,districts.orchard.ambient,districts.orchard.sun);

const tractorModel=new T.Group();
worldScene.add(tractorModel);
box(tractorModel,0,.65,0,1.3,.34,2.2,'#d5a75f');
box(tractorModel,0,1.0,-.65,1.08,.58,1.1,'#579ba0');
box(tractorModel,0,1.12,-1.22,.81,.25,.025,'#304751');
for(const side of [-1,1]){
  box(tractorModel,side*.45,1.18,-1.24,.18,.1,.035,'#eddfb3',true);
  box(tractorModel,side*.66,1.02,.7,.35,.12,1.1,'#579ba0');
  box(tractorModel,side*.57,1.64,.95,.065,1.1,.065,'#344953');
}
box(tractorModel,0,2.20,.45,1.55,.10,1.7,'#d5a75f');
box(tractorModel,0,1.02,.50,.58,.18,.56,'#343545');
box(tractorModel,0,1.29,.80,.58,.50,.12,'#343545');
box(tractorModel,.42,1.42,-.7,.08,1,.08,'#344953');
const tractorWheels=[];
for(const side of [-1,1])for(const rear of [false,true]){
  const radius=rear?.57:.38;
  const tire=new T.Mesh(new T.CylinderGeometry(radius,radius,.27,16),material('#252d38'));
  tire.rotation.z=Math.PI/2;tire.position.set(side*.78,radius,rear?.73:-.86);
  tractorModel.add(tire);tractorWheels.push(tire);
  const hub=new T.Mesh(new T.CylinderGeometry(radius*.48,radius*.48,.29,12),material('#c3ac7e'));
  tire.add(hub);
}
const steering=new T.Mesh(new T.TorusGeometry(.19,.025,6,16),material('#303942'));
steering.position.set(0,1.36,-.02);steering.rotation.x=-.5;tractorModel.add(steering);
export function ridingTractor(){return Boolean(state?.players[self]?.onTractor);}
export function nearTractor(){
  if(!state?.tractor)return false;
  const offset=worldOffsets[pose.area];
  return Math.hypot(pose.x+offset.x-state.tractor.x,pose.z+offset.z-state.tractor.z)<3.5;
}
const lighting={
  ...districts.orchard,dayAmbient:2.25,nightAmbient:.8,direct:1.8,
  dayHorizon:new T.Color('#bed2dd'),nightHorizon:new T.Color('#37365b'),twilightHorizon:new T.Color('#eca583'),
};
const dayZenith=new T.Color('#638fcd'),nightZenith=new T.Color('#111b39');
const snowSky=new T.Color('#aab3c9');
const daylightColor=new T.Color('#fff1db'), duskColor=new T.Color('#ffb684'), moonColor=new T.Color('#a8baff');
const dayAmbientColor=new T.Color('#e5edff'), nightAmbientColor=new T.Color('#aab8ff');
function updateDaylight(activeScene,elapsed,winter){
  const angle=((elapsed%farmDayMs)/farmDayMs-.25)*Math.PI*2;
  const altitude=Math.sin(angle);
  const light=T.MathUtils.smoothstep(altitude,-.13,.31);
  const twilight=1-T.MathUtils.smoothstep(Math.abs(altitude),.03,.39);
  const {ambient,sun,dayAmbient,nightAmbient,direct,dayHorizon,nightHorizon,twilightHorizon}=lighting;
  const uniforms=sky.material.uniforms;
  if(sky.parent!==activeScene)activeScene.add(sky);
  sky.position.copy(camera.position);
  uniforms.sunDir.value.set(Math.cos(angle),altitude,-.36).normalize();
  uniforms.moonDir.value.copy(uniforms.sunDir.value).negate();
  uniforms.day.value=light;
  uniforms.twilight.value=twilight;
  uniforms.clearSky.value=winter?.24:1;
  uniforms.horizon.value.copy(nightHorizon).lerp(dayHorizon,light).lerp(twilightHorizon,twilight*.67);
  uniforms.zenith.value.copy(nightZenith).lerp(dayZenith,light);
  if(winter){
    uniforms.horizon.value.lerp(snowSky,.28*light);
    uniforms.zenith.value.lerp(snowSky,.5*light);
  }
  activeScene.fog.color.copy(uniforms.horizon.value);
  ambient.color.copy(nightAmbientColor).lerp(dayAmbientColor,light);
  ambient.intensity=T.MathUtils.lerp(nightAmbient,dayAmbient,light);
  sun.position.copy(uniforms.sunDir.value).multiplyScalar(24);
  sun.position.y=Math.max(2,sun.position.y);
  sun.color.copy(moonColor).lerp(daylightColor,light).lerp(duskColor,twilight*.62);
  sun.intensity=(.25*(1-light)+direct*light)*(winter?.7:1);
  key.intensity=T.MathUtils.lerp(.14,.48,light);
  shadowMaterial.opacity=T.MathUtils.lerp(.38,1,light);
}
const cityStationTargets=Object.entries(cityStations).map(([name,door])=>{
  const hit=box(scenes.city,door.x,door.centerY??1.19,door.z,door.width,door.height??1.84,door.depth??.08,'#000');
  hit.rotation.y=door.yaw;
  hit.visible=false;
  hit.userData.station=name;
  if(name.startsWith('dockCrate'))hit.userData.dockCrate=Number(name.at(-1));
  return hit;
});
const marketScene=new T.Group();
scenes.city.add(marketScene);
marketScene.visible=false;
for(const stall of Object.values(marketStalls)){
  const {x,z,color,label}=stall;
  box(marketScene,x,.53,z,2.6,1.05,1.1,'#765545');
  for(const side of [-1,1])box(marketScene,x+side*1.18,1.55,z,.11,1.2,.11,'#996f54');
  box(marketScene,x,2.18,z,2.9,.18,1.6,color);
  sign(marketScene,x,1.87,z+.59,label,2.5,.48,color);
  sign(marketScene,x,1.87,z-.59,label,2.5,.48,color).rotation.y=Math.PI;
}
const dock=scenes.city;
box(dock,12.3,.025,14.3,15.9,.07,8.5,'#534c61');
box(dock,12.6,1.36,18.65,14,.34,1.3,'#544656');
box(dock,12.6,2.76,17.15,14,.19,3.5,'#454c62');
sign(dock,12.6,3.15,15.35,'NEON CITY LOADING DOCK',7,.62,'#f5d296').rotation.y=Math.PI;
districts.city.obstacles.push({x:12.6,z:18.65,w:7,d:.65});
const dockSlots=loadingDock.crates.map((spot,index)=>{
  const model=new T.Group();
  model.position.set(spot.x,0,spot.z);
  dock.add(model);
  box(model,0,.43,0,1.1,.82,.88,'#76574a');
  for(const z of [-.43,.43])for(const x of [-.43,.43])box(model,x,.44,z,.09,.82,.06,'#bf9b6d');
  const labels=loadingDock.bays.map(bay=>sign(model,0,.51,.464,bay.label.toUpperCase(),.87,.28,bay.color));
  model.visible=false;
  return {model,labels};
});
const dockBays=loadingDock.bays.map(bay=>{
  box(dock,bay.x,.067,bay.z-.3,2.4,.06,2.65,'#3c374c');
  for(const side of [-1,1]){
    box(dock,bay.x+side*1.13,.095,bay.z-.3,.09,.018,2.64,bay.color);
    box(dock,bay.x+side*1.25,1.35,18.45,.13,2.7,.13,'#73758e');
  }
  sign(dock,bay.x,2.36,17.5,bay.label.toUpperCase(),1.9,.39,bay.color).rotation.y=Math.PI;
  const crate=box(dock,bay.x,.45,bay.z,.97,.72,.82,bay.color);
  crate.visible=false;
  return crate;
});
const desk=loadingDock.desk;
box(dock,desk.x,.48,desk.z,1.45,.92,.74,'#4f4c66');
box(dock,desk.x,.96,desk.z,1.52,.1,.8,'#948296');
box(dock,desk.x+.25,1.1,desk.z,.33,.24,.24,'#9ae8b5',true);
sign(dock,desk.x,1.33,desk.z-.42,'SHIFT DESK',1.45,.31,'#f5d296').rotation.y=Math.PI;
sign(dock,desk.x,1.33,desk.z+.42,'SHIFT DESK',1.45,.31,'#f5d296');
districts.city.obstacles.push({x:desk.x,z:desk.z,w:.76,d:.4});

const dockCarry=new T.Group();
toolScene.add(dockCarry);
dockCarry.rotation.set(.09,-.19,0);
box(dockCarry,0,.2,0,.84,.42,.48,'#76574a');
for(const side of [-1,1])box(dockCarry,side*.35,.2,.24,.065,.42,.04,'#c29b71');
const cargoPlate=box(dockCarry,0,.24,.252,.39,.135,.02,'#f5d296');
function updateLoadingDock(shift){
  dockSlots.forEach(({model,labels},index)=>{
    model.visible=Boolean(shift&&!shift.sorted[index]&&shift.carried!==index);
    labels.forEach((label,bay)=>{label.visible=shift?.order[index]===bay;});
  });
  dockBays.forEach((crate,bay)=>{crate.visible=Boolean(shift?.sorted[shift.order.indexOf(bay)]);});
  if(shift?.carried!=null) cargoPlate.material=material(loadingDock.bays[shift.order[shift.carried]].color);
}
const orchardMap=scenes.orchard;
const orchardTrailerZ=orchardStations.trailer.z-1.08;
buildTrailer(orchardMap,orchardStations.trailer.x+.42,orchardTrailerZ);
buildWell(orchardMap,orchardStations.well.x,orchardStations.well.z);
sign(orchardMap,orchardStations.trailer.x+.42,2.53,orchardTrailerZ+1.03,'ORCHARD SUPPLY',3.5,.43,'#f3cf8c');
districts.orchard.obstacles.push(
  {x:orchardStations.trailer.x+.42,z:orchardTrailerZ,w:2.16,d:1.16},
  {x:orchardStations.well.x,z:orchardStations.well.z,w:.79,d:.79}
);
function stationTargets(parent, points) {
  return Object.entries(points).map(([station,point])=>{
    const isWell=station==='well';
    const hit=box(parent,point.x,isWell?.87:1.56,point.z,isWell?1.34:2.5,isWell?1.74:1.1,isWell?1.34:.36,'#000');
    hit.visible=false;
    hit.rotation.y=point.frontYaw??0;
    hit.userData.station=station;
    return hit;
  });
}
const obstacles=[
  farmhouse,
  {...farmTrailer,w:1.16},
  {x:wellX,z:wellZ,w:.79,d:.79},
];
const foliage = new T.IcosahedronGeometry(1,0);
function leaf(parent,x,y,z,sx,sy,sz,color) {
  const mesh = new T.Mesh(foliage,material(color));
  mesh.position.set(x,y,z); mesh.scale.set(sx,sy,sz); parent.add(mesh);
  return mesh;
}
const bedSoil={
  dry: { surface:material('#8c634f'), furrow:material('#73513f') },
  watered: { surface:material('#4c3432'), furrow:material('#3b2928') },
};
const packedEarthGrain=terrainTexture('#ded6cc',['#afa49b','#c5b9ae','#f7eee4','#e8ded2'],[1,1]);
for(const moisture of Object.values(bedSoil)){
  const packed=moisture.surface.clone();
  packed.map=packedEarthGrain;
  packed.bumpMap=packedEarthGrain;
  packed.bumpScale=.026;
  packed.roughness=1;
  moisture.packed=packed;
}
function buildBedShell(bed,orchard){
  box(bed,0,.19,0,3.08,.38,2.55,orchard?'#4e3935':'#332538');
  const soil=box(bed,0,.39,0,2.81,.1,2.27,'#8c634f');
  for(const side of [-1,1]) {
    box(bed,side*1.47,.47,0,.12,.19,2.55,orchard?'#b38b63':'#ad748e');
    box(bed,0,.47,side*1.21,3.04,.19,.12,orchard?'#b38b63':'#ad748e');
    for(const end of [-1,1]) box(bed,side*1.39,.33,end*1.14,.32,.65,.31,'#634557');
  }
  const stripe=[];
  for(const side of [-1,1]){
    stripe.push(box(bed,0,.26,side*1.29,2.38,.045,.025,'#f077ba',true));
    stripe.push(box(bed,side*1.56,.26,0,.025,.045,1.98,'#f077ba',true));
  }
  return { soil, stripe };
}
function buildBeds(parent,sites,orchard=false){
  return sites.map(({x,z},i)=>{
      const bed = new T.Group();bed.position.set(x,-bedLowering,z);parent.add(bed);
      const { soil, stripe }=buildBedShell(bed,orchard);
      const furrows = new T.Group();
      bed.add(furrows);
      for(let row=-3;row<=3;row++) box(furrows,row*.35,.446,0,.19,.03,2.12,'#73513f');
      furrows.visible=false;
      const hit=box(bed,0,.55,0,3.04,1.1,2.53,'#000');
      hit.visible=false;hit.userData.index=i;
      bed.visible=isStarterBed({x,z},i,orchard);
      return {bed,soil,stripe,furrows,hit,x,z,key:''};
  });
}
const fields={
  farm:{beds:buildBeds(scene,bedSites),stationTargets:stationTargets(scene,stations),stations},
  orchard:{beds:buildBeds(orchardMap,orchardSites,true),stationTargets:stationTargets(orchardMap,orchardStations),stations:{...orchardStations,trailCache:orchardTrail.cache}},
};
const cropModels = new Map();
const stemGeometry = new T.CylinderGeometry(1,1,1,5);
const rootGeometry = new T.CylinderGeometry(.46,1,1,6);
const upAxis = new T.Vector3(0,1,0);
const stalkColor = '#246169';
const teal = '#148a83';
const mint = '#30b9a4';
function stalk(parent,from,to,radius,color=stalkColor) {
  const a=new T.Vector3(...from),b=new T.Vector3(...to);
  const center=a.clone().lerp(b,.5);
  const mesh=cone(parent,stemGeometry,center.x,center.y,center.z,radius,a.distanceTo(b),radius,color);
  mesh.quaternion.setFromUnitVectors(upAxis,b.sub(a).normalize());
}
function frond(parent,from,to,width,color) {
  const a=new T.Vector3(...from),b=new T.Vector3(...to);
  const center=a.clone().lerp(b,.5);
  const mesh=leaf(parent,center.x,center.y,center.z,width,a.distanceTo(b)*.64,width*.44,color);
  mesh.quaternion.setFromUnitVectors(upAxis,b.sub(a).normalize());
}
function cropModel(crop,stage) {
  const key=crop+':'+stage;
  if(cropModels.has(key))return cropModels.get(key);
  const model=new T.Group();
  // Each plant grows out of a small biotech collar, as in the inventory sprites.
  cone(model,stemGeometry,0,.032,0,.125,.064,.125,'#34394c');
  cone(model,stemGeometry,0,.051,0,.128,.018,.128,'#b647ce',true);
  cone(model,stemGeometry,0,.073,0,.105,.03,.105,'#667787');
  const shoot=new T.Group();
  model.add(shoot);
  shoot.position.y=.074;
  const growth=[.22,.36,.57,.78,1][stage];
  shoot.scale.setScalar(growth);
  const hub=[0,.34,0];
  if(crop===0){
    for(const [x,y,z] of [[-.15,.59,0],[.15,.65,.02],[-.11,.76,.06],[.11,.87,-.04],[0,.99,.01]]){
      stalk(shoot,[0,0,0],[x,y,z],.014);
      frond(shoot,[x*.45,y*.45,z*.45],[x*1.18,y*.60,z+.065],.043,teal);
      if(stage>=2){
        for(let i=0;i<4;i++){
          const level=y+i*.047;
          for(const side of [-1,1]){
            const grain=leaf(shoot,x+side*.028,level,z,.043,.068,.037,i%2?'#e4a230':'#ffd754');
            grain.rotation.z=-side*.38;
          }
        }
        stalk(shoot,[x,y+.12,z],[x+.018,y+.25,z],.009,'#ffd761');
      }
    }
  }else if(crop===1){
    for(const [x,y,z] of [[-.11,.37,.01],[.1,.35,.085],[.04,.42,-.09]]){
      if(stage>=2){
        cone(shoot,rootGeometry,x,y*.48,z,.057,y*.94,.057,'#ff8a27').rotation.z=Math.PI;
        cone(shoot,stemGeometry,x,y*.92,z,.046,.027,.046,'#ffb547');
      }
      const neck=[x,y,z];
      stalk(shoot,[x,0,z],neck,.015);
      for(const [dx,dz] of [[-.08,.035],[.09,.02],[.035,-.075]]){
        const joint=[x+dx*.48,y+.17,z+dz*.48];
        const tip=[x+dx,y+.32,z+dz];
        stalk(shoot,neck,tip,.011);
        frond(shoot,joint,[tip[0]-.065,y+.24,tip[2]],.044,teal);
        frond(shoot,joint,[tip[0]+.037,y+.38,tip[2]],.045,mint);
      }
    }
  }else{
    const cotton=crop===3;
    stalk(shoot,[0,0,0],[.035,.96,-.005],.024,cotton?'#4c405d':stalkColor);
    const branches=[[-.20,.35,.08],[.19,.48,.11],[-.15,.68,-.09],[.17,.80,-.045],[.025,.97,.025]];
    for(const [i,tip] of branches.entries()){
      const [x,y,z]=tip;
      stalk(shoot,[0,y-.17,0],tip,.017,cotton?'#655173':stalkColor);
      frond(shoot,[0,y-.12,0],[x*.88,y-.07,z+.16],.077,i%2?teal:mint);
      frond(shoot,hub,[x*.8,.29,z-.12],.058,teal);
      if(stage<2)continue;
      if(cotton){
        leaf(shoot,x,y,z,.088,.065,.078,'#757699');
        for(const [dx,dy,dz] of [[-.043,.037,0],[.043,.038,0],[0,.076,-.027],[0,.035,.042]]){
          leaf(shoot,x+dx,y+dy,z+dz,.057,.049,.052,dy>.05?'#fff9ff':'#dedcf4');
        }
      }else{
        if(i===4)continue;
        leaf(shoot,x,y-.061,z,.098,.09,.09,i%2?'#fa453a':'#dc282e');
        leaf(shoot,x+.029,y-.034,z+.038,.046,.04,.037,'#ff6b54');
        leaf(shoot,x,y+.016,z,.060,.022,.052,'#2a8e71').rotation.y=i;
      }
    }
  }
  model.updateMatrixWorld(true);
  const batches=new Map();
  model.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const key=mesh.geometry.id+':'+mesh.material.id;
    if(!batches.has(key))batches.set(key,{geometry:mesh.geometry,material:mesh.material,matrices:[]});
    batches.get(key).matrices.push(mesh.matrixWorld.clone());
  });
  cropModels.set(key,batches);
  return batches;
}
function growModels(parent,crop,stage) {
  const placements=[];
  const position=new T.Vector3();
  const rotation=new T.Quaternion();
  const scale=new T.Vector3();
  for(let row=0;row<6;row++)for(let col=0;col<4;col++){
    const n=row*4+col;
    position.set((row-2.5)*.43+Math.sin(n*4.9)*.035,.466,(col-1.5)*.53+Math.cos(n*2.6)*.04);
    rotation.setFromAxisAngle(upAxis,n*2.399);
    scale.setScalar(.79+.13*Math.sin(n*1.7)**2);
    placements.push(new T.Matrix4().compose(position,rotation,scale));
  }
  const transform=new T.Matrix4();
  for(const {geometry,material,matrices} of cropModel(crop,stage).values()){
    const mesh=new T.InstancedMesh(geometry,material,placements.length*matrices.length);
    let index=0;
    for(const placement of placements)for(const matrix of matrices){
      mesh.setMatrixAt(index++,transform.multiplyMatrices(placement,matrix));
    }
    parent.add(mesh);
  }
}
const orchardFruitColors=['#ed4b47','#f6a52d','#a5c74e','#a85aab'];
function growFruitTree(parent,plot,stage){
  const crop=plot.crop;
  const scale=plot.established?1:[.32,.48,.67,.85,1][stage];
  const plant=new T.Group();
  plant.position.y=.46;
  plant.scale.setScalar(scale);
  parent.add(plant);
  cone(plant,trunk,0,.55,0,.16,1.1,.16,'#795242');
  for(const [i,[x,y,z]] of [[0,1.65,0],[-.53,1.32,.08],[.52,1.39,-.05],[.05,1.32,.48],[-.04,1.47,-.47]].entries()){
    stalk(plant,[0,.6,0],[x,y,z],.06,'#795242');
    addTreeCrown(plant,x,y-.11,z,.81,0,i*1.7);
    if(!plot.ready||stage<2)continue;
    const fruitSize=stage===2?.075:.128;
    for(const side of [-1,1]){
      const fx=x+side*.26, fy=y-.24, fz=z+.42;
      leaf(plant,fx,fy,fz,fruitSize,fruitSize*(crop===2?1.35:1),fruitSize,orchardFruitColors[crop]);
      if(crop===2)leaf(plant,fx,fy+.10,fz,fruitSize*.62,fruitSize*.8,fruitSize*.62,orchardFruitColors[crop]);
      stalk(plant,[fx,fy+.08,fz],[fx+.025,fy+.16,fz-.02],.012,'#6d583a');
    }
  }
}
const fieldEffects={
  till:{color:'#dca16d',duration:920,count:18},
  pest:{color:'#acc36d',duration:1050,count:22},
  plant:{color:'#ffe399',duration:850,count:14},
  water:{color:'#74dbff',duration:1100,count:22},
};
function animateBed(bed,effect,now){
  const style=effect&&fieldEffects[effect.kind];
  const age=style?(now-effect.at)/style.duration:1;
  if(age<0||age>=1){
    if(bed.particles)bed.particles.visible=false;
    return;
  }
  if(!bed.particles){
    bed.particles=new T.Group();
    bed.bed.add(bed.particles);
    for(let i=0;i<22;i++)leaf(bed.particles,0,0,0,1,1,1,'#ffffff');
  }
  bed.particles.visible=true;
  for(const [i,p] of bed.particles.children.entries()){
    const time=(age-i*.012)*1.28;
    p.visible=i<style.count&&time>=0&&time<=1;
    if(!p.visible)continue;
    const angle=i*2.399;
    const radius=.3+(i%7)*.14;
    const size=(1-.5*time)*(.038+(i%3)*.012);
    const x=Math.cos(angle)*radius,z=Math.sin(angle)*radius*.75;
    p.material=material(style.color,effect.kind!=='till');
    if(effect.kind==='water'){
      p.position.set(x,.48+(1-time*time)*(1.15+(i%4)*.12),z);
      p.scale.set(size*.42,size*1.9,size*.42);
      p.rotation.set(-.15,0,-.14);
    }else{
      const seed=effect.kind==='plant';
      p.position.set(x*(seed?1:.35+time),.48+Math.sin(Math.PI*time)*(seed?.43:.75),z*(seed?1:.35+time));
      p.scale.set(size,size*(seed?.58:1),size);
      p.rotation.set(time*4,angle,time*5);
    }
  }
}
const snowPatches=Array.from({length:28},(_,i)=>{
  const row=Math.floor(i/7), col=i%7;
  return {x:(col-3)*.385,y:.443,z:(row-1.5)*.52,width:.40,depth:.54,
    threshold:((row*13+col*7)%17)/34,color:(row+col)%3?'#dfedfa':'#c9e2f0'};
});
for(const side of [-1,1]){
  snowPatches.push({x:side*1.47,y:.558,z:0,width:.11,depth:2.24,threshold:.38,color:'#dfedfa'});
  snowPatches.push({x:0,y:.558,z:side*1.21,width:2.51,depth:.115,threshold:.46,color:'#dfedfa'});
}
const snowPatchTransform=new T.Object3D();
function updateBedSnow(item,amount){
  const progress=Math.round(amount*100);
  if(item.snowProgress===progress)return;
  item.snowProgress=progress;
  if(!item.snow){
    if(!progress)return;
    item.snow=new T.InstancedMesh(cube,material('#ffffff'),snowPatches.length);
    item.snow.instanceMatrix.setUsage(T.DynamicDrawUsage);
    item.snow.frustumCulled=false;
    snowPatches.forEach((patch,index)=>item.snow.setColorAt(index,new T.Color(patch.color)));
    item.bed.add(item.snow);
  }
  item.snow.visible=progress>0;
  if(!progress)return;
  snowPatches.forEach(({x,y,z,width,depth,threshold},index)=>{
    const coverage=T.MathUtils.clamp((progress/100-threshold)*2.1,0,1);
    snowPatchTransform.position.set(x,y,z);
    snowPatchTransform.scale.set(width*coverage,.068*coverage,depth*coverage);
    snowPatchTransform.updateMatrix();
    item.snow.setMatrixAt(index,snowPatchTransform.matrix);
  });
  item.snow.instanceMatrix.needsUpdate=true;
}

const snowSpan=36, snowHeight=13;
const snowSeeds=Array.from({length:700},(_,i)=>[
  (i*.6180339)%1,(i*.7548776)%1,(i*.5698403)%1,.75+(i%13)*.047,
]);
const snowPositions=new Float32Array(snowSeeds.length*3);
const snowGeometry=new T.BufferGeometry();
const snowAttribute=new T.BufferAttribute(snowPositions,3);
snowAttribute.setUsage(T.DynamicDrawUsage);
snowGeometry.setAttribute('position',snowAttribute);
const snowfall=new T.Points(snowGeometry,new T.PointsMaterial({
  color:'#effaff',size:.082,transparent:true,opacity:.82,depthWrite:false,
}));
snowfall.frustumCulled=false;
function renderSnow(scene,winter,time){
  snowfall.visible=winter;
  if(!winter)return;
  if(snowfall.parent!==scene)scene.add(snowfall);
  const seconds=time/1000;
  const wrap=(value,span)=>value-span*Math.floor(value/span);
  for(const [i,[x,y,z,speed]] of snowSeeds.entries()){
    snowPositions[i*3]=camera.position.x-snowSpan/2+wrap(x*snowSpan+seconds*.48-camera.position.x,snowSpan);
    snowPositions[i*3+2]=camera.position.z-snowSpan/2+wrap(z*snowSpan+Math.sin(seconds+i*.3)*.7-camera.position.z,snowSpan);
    snowPositions[i*3+1]=terrainHeight(snowPositions[i*3],snowPositions[i*3+2])+wrap(y*snowHeight-seconds*speed,snowHeight);
  }
  snowAttribute.needsUpdate=true;
}
function updateBed(item, plot, now, orchard) {
  const start = plot.growthTime || 1;
  const stage = !plot.ready ? 0 : Math.max(1,Math.min(4,Math.ceil((1-(plot.ready-now)/start)*4)));
  item.furrows.visible=plot.tilled;
  const moisture=plot.watered?bedSoil.watered:bedSoil.dry;
  const surface=plot.tilled||plot.crop!=null?moisture.surface:moisture.packed;
  if(item.soil.material!==surface){
    item.soil.material=surface;
    for(const furrow of item.furrows.children)furrow.material=moisture.furrow;
  }
  const key = [plot.crop,stage,plot.auto,plot.sprinkler,plot.established,plot.defenses?.fence,plot.defenses?.mist].join();
  if (key===item.key) return;
  item.key=key;
  if (item.plants) {
    for(const mesh of item.plants.children) if(mesh.isInstancedMesh) mesh.dispose();
    item.bed.remove(item.plants);
  }
  const plants = new T.Group();item.plants=plants;item.bed.add(plants);
  buildBedAttachments(plants,plot);
  if(plot.crop===null) return;
  if(orchard)growFruitTree(plants,plot,stage);
  else growModels(plants,plot.crop,stage);
}
function buildBedAttachments(plants,plot){
  if(plot.auto!==null) {
    box(plants,1.28,.75,-1,.32,.42,.35,'#89779e');
    box(plants,1.28,.96,-1,.22,.05,.22,'#8af0cd',true);
  }
  if(plot.sprinkler){
    box(plants,-1.12,.64,.92,.13,.42,.13,'#76949b');
    box(plants,-1.12,.86,.92,.32,.09,.12,'#4ac4d3',true);
  }
  if(plot.defenses?.fence){
    for(const side of [-1,1]){
      for(const end of [-1,1]){
        box(plants,side*1.42,.65,end*1.02,.11,.40,.11,'#46597b');
        box(plants,side*1.42,.854,end*1.02,.16,.065,.16,'#6cf0f0',true);
      }
      box(plants,side*1.42,.75,0,.024,.024,2.04,'#81f4ff',true);
    }
    box(plants,0,.75,-1.02,2.83,.024,.023,'#81f4ff',true);
  }
  if(plot.defenses?.mist){
    const {x,z}=mistCannonOffset;
    box(plants,x,.62,z,.31,.32,.32,'#465870');
    box(plants,x,.86,z,.45,.25,.38,'#656780');
    box(plants,x,.86,z+.2,.28,.13,.07,'#99dd68',true);
    box(plants,x,.71,z-.19,.24,.42,.13,'#748757');
  }
}

function buildDefenseModel(model,defense){
  if(defense==='fence'){
    const post='#40415d', rail='#536378', glow='#85fff1';
    for(const x of [-1.4,1.4]){
      box(model,x,.08,0,.30,.16,.44,rail);
      box(model,x,.67,0,.16,1.27,.19,post);
      box(model,x,1.33,0,.23,.10,.24,glow,true);
    }
    box(model,0,.30,0,2.78,.11,.10,rail);
    for(const y of [.57,.87,1.16]){
      box(model,0,y,0,2.78,.048,.045,glow,true);
    }
  }else{
    box(model,0,.12,0,1.28,.24,1.28,'#39384e');
    box(model,0,.53,0,.59,.63,.59,'#53566d');
    box(model,0,.32,0,.71,.065,.71,'#9feb94',true);
    for(const x of [-.36,.36]){
      box(model,x,.67,-.17,.24,.57,.34,'#54896a');
      box(model,x,1.01,-.17,.20,.12,.22,'#a3da94',true);
    }
    box(model,0,.91,0,.64,.18,.53,'#646b85');
    const turret=new T.Group();
    turret.position.y=1.15;
    model.add(turret);
    box(turret,0,0,.03,.54,.36,.58,'#5a648a');
    box(turret,0,.04,.33,.35,.20,.55,'#444969');
    box(turret,0,.04,.59,.40,.26,.084,'#a3da94',true);
    box(turret,0,.04,.637,.26,.13,.02,'#26364b');
    return turret;
  }
}
function buildCrateModel(model){
  const {halfWidth:w,halfDepth:d}=crateFootprint;
  box(model,0,.28,0,w*2,.54,d*2,'#42405a');
  box(model,0,.57,0,w*2,.10,d*2,'#6c677d');
  box(model,0,.045,0,w*2,.09,d*2,'#303047');
  for(const x of [-.40,.40]){
    box(model,x,.36,d-.033,.11,.50,.065,'#8793a6');
    box(model,x,.624,0,.11,.025,d*2,'#8793a6');
  }
  box(model,0,.40,d-.012,.26,.13,.024,'#25263b');
  box(model,0,.419,d+.003,.16,.025,.018,'#9af4ce',true);
}
function buildShedModel(model){
  const {halfWidth:w,halfDepth:d}=shedFootprint;
  const timber='#785950', trim='#b89c7a', roof='#455965';
  box(model,0,.1,0,w*2,.2,d*2,'#626867');
  box(model,0,1.16,0,w*2,2.12,d*2,timber);
  for(const side of [-1,1]){
    const panel=box(model,0,2.43,side*.96,w*2+.36,.16,2.13,roof);
    panel.rotation.x=side*.24;
    for(const end of [-1,1])box(model,side*(w-.05),1.17,end*(d-.055),.18,2.25,.18,trim);
  }
  box(model,-w-.025,1.02,0,.08,1.92,1.5,'#463c41');
  for(const side of [-1,1]){
    box(model,-w-.085,1.01,side*.34,.08,1.75,.62,'#5d4350');
    box(model,-w-.13,1.05,side*.12,.04,.18,.05,'#d9b68b');
    box(model,-w-.045,1.45,side*1.19,.05,.49,.46,'#f1c786',true);
  }
  sign(model,-w-.09,2.07,0,'STORAGE',1.43,.28,'#a8dfbc').rotation.y=-Math.PI/2;
  box(model,-w-.2,.092,0,.42,.18,1.6,'#768274');
}

function buildContractHub(model){
  const terminal=new T.Group();
  terminal.position.z=-1.6;
  model.add(terminal);
  const steel='#526577', trim='#788e9c';
  box(terminal,-1.47,.99,0,2.73,1.98,3.05,steel);
  box(terminal,-1.47,2.02,0,2.82,.13,3.14,trim);
  for(const z of [-1.38,-1.12,-.87,.87,1.12,1.38]){
    box(terminal,-2.87,1.03,z,.09,1.75,.072,trim);
  }
  box(terminal,-2.87,.88,0,.10,1.56,1.30,'#283a4d');
  box(terminal,-2.93,1.1,.31,.026,.26,.29,'#8deacc',true);
  sign(terminal,-2.95,1.81,0,'CONTRACT HUB',1.89,.31,'#9de6d4').rotation.y=-Math.PI/2;
  box(terminal,-.62,2.47,-.93,.075,.88,.075,'#9ba8b2');
  box(terminal,-.62,2.75,-.93,.076,.067,.53,'#9ba8b2');
  box(terminal,-.62,2.92,-.93,.11,.13,.11,'#f69386',true);
  box(model,1.42,.09,1.7,2.85,.16,3.1,'#414953');
  for(const side of [-1,1]){
    box(model,1.42+side*1.23,.18,1.7,.055,.02,2.7,'#91dbd7',true);
    box(model,1.42,.18,1.7+side*1.3,2.46,.02,.055,'#91dbd7',true);
  }
  const pod=new T.Group();
  pod.position.set(1.42,0,1.7);
  pod.visible=false;
  model.add(pod);
  cone(pod,wheel,0,.84,0,.57,1.45,.57,'#718697');
  cone(pod,wheel,0,.31,0,.59,.18,.59,'#364556');
  const nose=new T.CylinderGeometry(.21,.56,.40,12);
  cone(pod,nose,0,1.75,0,1,1,1,'#a1b4c0');
  for(const side of [-1,1]){
    box(pod,side*.58,.57,0,.17,.61,.36,'#4b6578');
    box(pod,side*.51,1.1,0,.065,.48,.18,'#87f0dc',true);
  }
  box(pod,0,.95,.57,.59,.71,.07,'#3a5267');
  box(pod,0,1.09,.61,.33,.08,.022,'#8af3dd',true);
  const flame=cone(pod,canopy,0,-.44,0,.27,1.03,.27,'#a6ffec');
  flame.material=material('#a6ffec',true);
  return {pod,flame};
}
function animateContractPod(board,now){
  const hub=fields.farm.structures?.find(item=>item.type==='contractHub');
  if(!hub)return;
  const {pod,flame}=hub.flight;
  const motion=board?.pod;
  const queuedLanding=motion?.phase==='landing'&&now<motion.at;
  const started=queuedLanding?motion.previousLaunchAt:motion?.at;
  const progress=T.MathUtils.clamp((now-(started??0))/contractPodFlightMs,0,1);
  const launching=(motion?.phase==='launch'||queuedLanding)&&progress<1;
  const landing=motion?.phase==='landing'&&!queuedLanding&&progress<1;
  pod.visible=Boolean(board?.offer?.accepted||launching);
  const rise=launching?progress*progress:landing?(1-progress)**2:0;
  pod.position.y=.18+52*rise;
  pod.rotation.z=Math.sin(progress*Math.PI)*(launching?.15:landing?-.09:0);
  flame.visible=launching||landing;
  flame.scale.y=.95+Math.sin(now*.08)*.18;
}

function syncStructures(field,parent,structures){
  field.structures??=[];
  field.structures.forEach(({model},i)=>{
    if(i>=structures.length)model.removeFromParent();
  });
  field.structures.length=structures.length;
  structures.forEach((structure,i)=>{
    const {defense,kind,x,z,turned}=structure;
    const type=kind??defense;
    let item=field.structures[i];
    if(item?.type!==type){
      item?.model.removeFromParent();
      const model=new T.Group();
      let turret, hit, flight;
      if(type==='crate'){
        buildCrateModel(model);
        hit=box(model,0,.32,0,crateFootprint.halfWidth*2,.64,crateFootprint.halfDepth*2,'#000');
        hit.visible=false;
        hit.userData.crate=i;
      }else if(type==='shed'){
        buildShedModel(model);
        hit=box(model,-shedFootprint.halfWidth,1.07,0,.25,2.02,1.55,'#000');
        hit.visible=false;
        hit.userData.crate=i;
      }else if(type==='contractHub'){
        flight=buildContractHub(model);
        hit=box(model,-2.9,1,-1.6,.25,2,1.55,'#000');
        hit.visible=false;
        hit.userData.contractHub=i;
        hit.userData.station='contractHub';
      }else turret=buildDefenseModel(model,defense);
      parent.add(model);
      field.structures[i]=item={model,turret,type,hit,flight};

    }
    item.model.position.set(x,0,z);
    item.model.rotation.y=turned?Math.PI/2:0;
  });
}
const holograms=new Map();
const hologramMaterial=new T.MeshBasicMaterial({
  color:0x75ffe1, transparent:true, opacity:.27, depthWrite:false,
  polygonOffset:true, polygonOffsetFactor:-1,
});
const hologramEdge=new T.LineBasicMaterial({color:0x75ffe1,transparent:true,opacity:.8});
let activeHologram;
export function showPlacement(kind,point,valid){
  if(activeHologram)activeHologram.visible=false;
  if(!kind||!point)return;
  if(!holograms.has(kind)){
    const model=new T.Group();
    if(kind==='ground'){
      const shell=new T.Group();shell.position.y=-bedLowering;model.add(shell);
      buildBedShell(shell,false);
    }
    else if(kind==='crate')buildCrateModel(model);
    else if(kind==='fence'||kind==='mist')buildDefenseModel(model,kind);
    else buildBedAttachments(model,{
      auto:kind==='auto'?0:null,
      sprinkler:kind==='installSprinkler',
    });
    const parts=[];
    model.traverse(part=>{if(part.isMesh)parts.push(part);});
    for(const part of parts){
      part.material=hologramMaterial;
      part.add(new T.LineSegments(new T.EdgesGeometry(part.geometry),hologramEdge));
    }
    holograms.set(kind,model);
  }
  activeHologram=holograms.get(kind);
  const scene=scenes[pose.area];
  if(activeHologram.parent!==scene)scene.add(activeHologram);
  activeHologram.position.set(point.x,.025,point.z);
  activeHologram.rotation.y=point.turned?Math.PI/2:0;
  const color=valid?0x75ffe1:0xff667e;
  hologramMaterial.color.setHex(color);
  hologramEdge.color.setHex(color);
  activeHologram.visible=true;
}
const trailCacheHit=box(orchardMap,orchardTrail.cache.x,.4,orchardTrail.cache.z,.88,.8,.68,'#000');
trailCacheHit.visible=false;
trailCacheHit.userData.station='trailCache';
export const pose={area:'farm',...farmSpawn,y:0,yaw:0,pitch:-.26};
const jumpSpeed=5.8, gravity=15;
let verticalSpeed=0, grounded=true;
let flightEnabled=false, flying=false, lastSpace=-Infinity, flightLanding=null;
export function setDevFlightEnabled(enabled){
  flightEnabled=enabled;
  if(!enabled&&flying)stopFlight();
}
export function isFlying(){return flying;}
function stopFlight(){
  flying=false;
  if(flightLanding)Object.assign(pose,flightLanding);
  flightLanding=null;
  verticalSpeed=0;
}
const keys=new Set();
const pointer = new T.Raycaster();
const farmhandActors=[];
function renderFarmhands(parent,hands,dt){
  for(let i=farmhandActors.length-1;i>=0;i--){
    const actor=farmhandActors[i];
    if(i>=hands.length||actor?.body.parent!==parent||actor?.variant!==hands[i].variant){
      actor?.body.removeFromParent();
      farmhandActors[i]=null;
    }
  }
  farmhandActors.length=hands.length;
  hands.forEach((hand,i)=>renderFarmhand(parent,hand,i,dt));
}
function renderFarmhand(parent,hand,index,dt){
  let farmhandActor=farmhandActors[index];
  if(!farmhandActor){
    const body=new T.Group();
    parent.add(body);
    body.position.set(hand.x,0,hand.z);
    const female=hand.variant==='female';
    const defender=hand.role==='defender';
    const shirt=defender?'#647780':female?'#f5ece5':'#dfede9';
    const denim=defender?'#303c51':female?'#216688':'#217d96';
    const trim=defender?'#f1bf75':female?'#49b8db':'#51c7d3';
    const hair=female?'#823d37':'#50352e';
    const skin='#d69470';
    // Faces and bib pockets point along local +Z, matching the walking rig.
    box(body,0,.94,0,female?.38:.44,.43,.27,shirt);
    box(body,0,.80,0,.39,.25,.31,denim);
    box(body,0,.98,.142,.25,.27,.049,denim);
    box(body,0,.968,.171,.112,.083,.016,trim);
    for(const side of [-1,1]){
      box(body,side*.127,1.10,.136,.046,.22,.058,denim);
      box(body,side*.127,1.025,.17,.031,.035,.012,'#ecb06f');
      box(body,side*.232,1.017,0,.122,.23,.22,shirt);
      box(body,side*.252,.815,.012,.092,.258,.10,skin);
      box(body,side*.252,.681,.023,.112,.079,.115,'#ecac80');
    }
    box(body,0,1.182,.015,.13,.13,.12,skin);
    box(body,0,1.36,.028,.295,.255,.254,skin);
    box(body,0,1.354,.165,.051,.048,.035,'#e9a07a');
    box(body,0,1.296,.16,.058,.016,.019,'#925348');
    for(const side of [-1,1]){
      box(body,side*.067,1.396,.16,.032,.028,.016,'#263040');
      box(body,side*.146,1.354,.038,.048,.066,.069,skin);
    }
    box(body,0,1.436,-.056,.301,.167,.168,hair);
    if(female){
      box(body,0,1.322,-.116,.295,.254,.096,hair);
      box(body,-.142,1.292,.033,.059,.257,.17,hair);
      box(body,.142,1.345,.003,.059,.182,.125,'#ae5143');
      box(body,0,1.51,-.018,.326,.114,.265,'#53394e');
      box(body,0,1.468,.03,.367,.034,.329,'#754b5a');
      box(body,.05,1.526,.123,.106,.041,.015,'#e5bb94');
    }else{
      box(body,-.092,1.48,.084,.144,.049,.123,hair);
      box(body,0,1.517,-.025,.296,.104,.254,'#444655');
      box(body,0,1.475,.132,.285,.04,.18,'#65505a');
      box(body,0,1.483,.23,.213,.018,.032,'#9c644e');
    }
    box(body,.34,.62,.04,.17,.16,.2,'#435c79');
    box(body,.34,.725,.04,.052,.10,.10,trim);
    const legs=[-.125,.125].map(x=>{
      const knee=new T.Group();
      knee.position.set(x,.62,0);
      body.add(knee);
      box(knee,0,-.25,0,.166,.51,.194,denim);
      box(knee,0,-.11,.101,.091,.122,.018,trim);
      box(knee,0,-.53,.044,.173,.125,.248,'#71463d');
      box(knee,0,-.59,.045,.178,.042,.257,'#3b333f');
      return knee;
    });
    const basket=new T.Group();
    basket.position.set(-.33,.63,.12);
    body.add(basket);
    box(basket,0,0,0,.24,.18,.25,'#805641');
    box(basket,0,.094,0,.25,.045,.26,'#b2825c');
    const hit=box(body,0,.85,0,.74,1.7,.65,'#000');
    hit.visible=false;
    if(!defender&&hand.role!=='courier')hit.userData.farmhand=index;
    if(defender)buildDefender(body,legs,hit);
    farmhandActors[index]=farmhandActor={body,legs,basket,hit,stride:0,variant:hand.variant};
  }
  const {body,legs,basket}=farmhandActor;
  if(hand.role==='defender'){
    const rifle=body.userData.rifle;
    if(rifle){
      const aiming=hand.combat==='aiming'||hand.combat==='firing';
      const pitch=hand.target?Math.atan2((hand.target.y??.75)-1.2,Math.hypot(hand.target.x-hand.x,hand.target.z-hand.z)):0;
      const blend=1-Math.exp(-dt*10);
      rifle.rotation.y=T.MathUtils.lerp(rifle.rotation.y,aiming?-Math.PI/2:0,blend);
      rifle.rotation.z=T.MathUtils.lerp(rifle.rotation.z,aiming?0:.57,blend);
      rifle.rotation.x=T.MathUtils.lerp(rifle.rotation.x,aiming?-pitch:.08,blend);
      const age=Date.now()+(state?.offset??0)-(hand.shotAt??-Infinity);
      rifle.position.z=.35-(age>=0&&age<220?.06*Math.sin(age/220*Math.PI):0);
      body.userData.muzzleFlash.visible=age>=0&&age<350;
    }
  }

  basket.visible=hand.carriedCrop!=null;
  const dx=hand.x-body.position.x;
  const dz=hand.z-body.position.z;
  const remaining=Math.hypot(dx,dz);
  // Cap visual catch-up so delayed updates can't make the farmhand lurch forward.
  const travel=Math.min(remaining,farmhandWalkSpeed*1.15*dt);
  if(remaining>0){
    body.position.x+=dx*travel/remaining;
    body.position.z+=dz*travel/remaining;
  }
  const turn=hand.yaw-body.rotation.y;
  const angle=Math.atan2(Math.sin(turn),Math.cos(turn));
  body.rotation.y+=angle*Math.min(1,dt*9);
  farmhandActor.stride+=travel*8;
  legs.forEach((leg,i)=>{
    const swing=travel>0?Math.sin(farmhandActor.stride+i*Math.PI)*.43:0;
    leg.rotation.x=T.MathUtils.lerp(leg.rotation.x,swing,Math.min(1,dt*14));
  });
}
const mistBursts=new Map();
function renderMist(parent,pulses,now){
  const active=new Set();
  for(const pulse of pulses??[]){
    const age=(now-pulse.at)/mistEffectMs;
    if(age<0||age>=1)continue;
    active.add(pulse.id);
    if(!mistBursts.has(pulse.id)){
      const group=new T.Group();
      const haze=new T.MeshBasicMaterial({color:'#a5e579',transparent:true,depthWrite:false});
      for(let i=0;i<14;i++)group.add(new T.Mesh(foliage,haze));
      parent.add(group);
      mistBursts.set(pulse.id,{group,haze});
    }
    const {group,haze}=mistBursts.get(pulse.id);
    haze.opacity=(1-age)*.49;
    for(const [i,puff] of group.children.entries()){
      const path=Math.min(1,age*2.5)*(1-i*.052);
      const drift=age*(.2+i*.027);
      const size=.075+age*.25+(i%5)*.025;
      puff.position.set(
        T.MathUtils.lerp(pulse.x,pulse.toX,path)+Math.sin(i*3)*drift,
        T.MathUtils.lerp(pulse.height??.85,pulse.toY??.76,path)+Math.sin(i*1.5)*drift+.25*age,
        T.MathUtils.lerp(pulse.z,pulse.toZ,path)+Math.cos(i*2)*drift
      );
      puff.scale.set(size, size*.76, size);
    }
  }
  for(const [id,{group,haze}] of mistBursts)if(!active.has(id)){
    group.removeFromParent();
    haze.dispose();
    mistBursts.delete(id);
  }
}
const insectSplashes=new Map();
const splatterColors=['#dffcae','#a9e96c','#7eba4f','#63914e'];
const splatterDuration=360;
function renderInsectSplashes(parent,impacts,time){
  const present=new Set(impacts?.map(impact=>impact.id));
  for(const [id,{group}] of insectSplashes){
    if(!present.has(id)||group.parent!==parent){
      group.removeFromParent();
      insectSplashes.delete(id);
    }
  }
  for(const {id,x,y,z} of impacts??[]){
    if(!insectSplashes.has(id)){
      const group=new T.Group();
      group.position.set(x,y??.84,z);
      parent.add(group);
      for(let i=0;i<10;i++)box(group,0,0,0,1,1,1,splatterColors[i%splatterColors.length],true);
      insectSplashes.set(id,{group,started:time});
    }
    const {group,started}=insectSplashes.get(id);
    const t=(time-started)/splatterDuration;
    group.visible=t<1;
    if(!group.visible)continue;
    group.children.forEach((pixel,i)=>{
      const angle=i*2.4;
      const radius=.10+t*(.36+(i%5)*.075);
      pixel.position.set(Math.cos(angle)*radius,(.52+i%3*.11)*t-.64*t*t,Math.sin(angle)*radius);
      pixel.rotation.set(i+t*4,i*.5,t*6);
      pixel.scale.setScalar((.036+i%4*.015)*Math.sqrt(1-t));
    });
  }
}
const venomEffects=new Map();
function renderVenom(parent,shots,now){
  const active=new Set();
  for(const shot of shots??[]){
    if(now<shot.at||now>=shot.landsAt+venomEffectMs)continue;
    active.add(shot.id);
    if(!venomEffects.has(shot.id)){
      const group=new T.Group();
      for(let i=0;i<6;i++)box(group,0,0,0,1,1,1,i%2?'#abf35d':'#d1fa7e',true);
      parent.add(group);
      venomEffects.set(shot.id,group);
    }
    const group=venomEffects.get(shot.id);
    if(group.parent!==parent)parent.add(group);
    const flight=shot.landsAt-shot.at;
    const splash=Math.max(0,(now-shot.landsAt)/venomEffectMs);
    group.children.forEach((part,i)=>{
      const progress=T.MathUtils.clamp((now-shot.at)/flight-i*.043,0,1);
      const scale=(i===0?.21:.10)*(1-splash);
      part.scale.setScalar(scale);
      part.position.set(
        T.MathUtils.lerp(shot.x,shot.toX,progress)+Math.cos(i*2.4)*splash*.6,
        T.MathUtils.lerp(shot.y,.52,progress*progress)+Math.sin(Math.PI*splash)*.35,
        T.MathUtils.lerp(shot.z,shot.toZ,progress)+Math.sin(i*2.4)*splash*.6
      );
      part.rotation.set(now*.006+i,i,now*.008);
    });
  }
  for(const [id,group] of venomEffects)if(!active.has(id)){
    group.removeFromParent();
    venomEffects.delete(id);
  }
}

function buildFlyer(body){
  leaf(body,0,.75,0,.31,.24,.62,'#756263');
  leaf(body,0,.76,.48,.29,.25,.31,'#9f745e');
  leaf(body,0,.69,.68,.19,.10,.17,'#b2e86b');
  const wings=[];
  for(const side of [-1,1]){
    box(body,side*.13,.84,.68,.13,.14,.11,'#f5cc76',true);
    const wing=new T.Group();
    wing.position.set(side*.16,.9,.12);
    body.add(wing);
    const panel=leaf(wing,side*.35,0,-.22,.52,.039,.30,'#98bcaf');
    panel.rotation.y=side*.49;
    box(wing,side*.37,.027,-.26,.62,.017,.05,'#d2eee1',true).rotation.y=side*.49;
    wings.push({wing,side});
  }
  return {wings};
}

function buildMantis(body){
  leaf(body,0,.65,-.32,.26,.27,.53,'#557853').rotation.x=-.29;
  leaf(body,0,.98,.02,.20,.57,.22,'#81a26a').rotation.x=.28;
  leaf(body,0,1.45,.32,.34,.23,.21,'#a9bd78');
  const arms=[],legs=[];
  for(const side of [-1,1]){
    box(body,side*.24,1.51,.46,.13,.098,.08,'#ebee83',true);
    box(body,side*.14,1.68,.35,.04,.39,.047,'#7b8e60').rotation.z=-side*.34;
    for(const z of [-.43,-.04]){
      const limb=new T.Group();
      limb.position.set(side*.17,.60,z);
      body.add(limb);
      box(limb,side*.22,-.10,0,.50,.07,.07,'#708a5a').rotation.z=-side*.43;
      box(limb,side*.42,-.35,.07,.07,.49,.075,'#496d51').rotation.z=side*.20;
      legs.push({limb,side,phase:z*6+side});
    }
    const arm=new T.Group();
    body.add(arm);
    arm.position.set(side*.19,1.19,.21);
    box(arm,side*.12,-.14,.15,.09,.35,.14,'#719561').rotation.z=side*.55;
    box(arm,side*.22,-.02,.30,.116,.33,.10,'#a6c67b').rotation.x=-.40;
    box(arm,side*.21,.14,.36,.081,.19,.078,'#c6d586').rotation.z=side*.4;
    arms.push(arm);
  }
  return {arms,legs};
}

const beetles=new Map();
function renderRaid(parent,raid,now){
  const present=new Set();
  for(const insect of raid?.insects??[]){
    if(now<insect.leavesAt)continue;
    const key=insect.id;
    present.add(key);
    if(!beetles.has(key)){
      const body=new T.Group();
      parent.add(body);
      const kind=insect.kind??'beetle';
      let animation;
      if(kind==='flyer')animation=buildFlyer(body);
      else if(kind==='mantis')animation=buildMantis(body);
      else {
        leaf(body,0,.64,0,.55,.43,.66,'#50364f');
        leaf(body,-.19,.82,-.07,.30,.32,.57,'#824773');
        leaf(body,.19,.82,-.07,.30,.32,.57,'#9c527c');
        leaf(body,0,.59,.57,.36,.27,.32,'#3f344a');
        for(const side of [-1,1]){
          const eye=box(body,side*.14,.69,.81,.115,.076,.075,'#eaff80',true);
          eye.rotation.y=side*.28;
          const feeler=box(body,side*.19,.82,.83,.041,.34,.05,'#a07183');
          feeler.rotation.z=-side*.38;
        }
        const legs=[];
        for(const side of [-1,1])for(let i=0;i<3;i++){
          const limb=new T.Group();
          limb.position.set(side*.36,.49,(i-1)*.31);
          body.add(limb);
          const upper=box(limb,side*.17,.024,0,.36,.075,.07,'#6c5268');
          upper.rotation.z=side*.18;
          const foot=box(limb,side*.38,-.23,0,.077,.50,.078,'#48394e');
          foot.rotation.z=side*.27;
          legs.push({limb,side,phase:i*Math.PI*.82+(side===1?Math.PI:0)});
        }
        animation={legs};
      }
      const healthBar=new T.Group();
      healthBar.position.y=kind==='mantis'?2.05:1.39;
      body.add(healthBar);
      box(healthBar,0,0,0,1.02,.126,.019,'#201a2d',true);
      const healthFill=box(healthBar,0,0,.015,.92,.068,.012,'#acee78',true);
      beetles.set(key,{body,...animation,healthBar,healthFill});
    }
    const {body,legs=[],wings=[],arms=[],healthBar,healthFill}=beetles.get(key);
    const {x,y,z}=insectPosition(insect,now);
    const kind=insect.kind??'beetle';
    const elevation=terrainHeight(x+parent.position.x,z+parent.position.z);
    body.position.set(x,elevation+(kind==='flyer'?y-.75:0)+Math.sin(now*.01)*(kind==='flyer'?.09:.026),z);
    body.rotation.y=insect.heading??Math.atan2(insect.toX-insect.fromX,insect.toZ-insect.fromZ);
    for(const {wing,side} of wings)wing.rotation.z=side*Math.sin(now*.034)*.68;
    const strike=T.MathUtils.clamp((now-(insect.attackAt??-Infinity))/440,0,1);
    for(const arm of arms)arm.rotation.x=-Math.sin(Math.PI*strike)*1.18;
    healthBar.quaternion.copy(body.quaternion).invert().multiply(camera.quaternion);
    const max=insectTypes[kind].health;
    const fraction=T.MathUtils.clamp((insect.health??max)/max,0,1);
    healthFill.scale.x=.92*fraction;
    healthFill.position.x=-.46*(1-fraction);
    healthFill.material=material(fraction>.5?'#acee78':fraction>.2?'#ffc864':'#ff7183',true);
    for(const {limb,side,phase} of legs)limb.rotation.y=Math.sin((insect.slowed?(now-insect.leavesAt)*.003+insect.leavesAt*.009:now*.009)+phase)*.34*side;
  }
  for(const [key,{body}] of beetles)if(!present.has(key)){
    body.removeFromParent();
    beetles.delete(key);
  }
}
const peers=new Map();
const viewport=document.querySelector('#viewport');
function clearAim(){
  aimHeld=false;
  viewport.classList.remove('aiming');
}
viewport.addEventListener('mousedown',event=>{
  if(event.button!==2||heldTool!=='defend'||!engaged||busy||pose.area==='city'||document.pointerLockElement!==viewport)return;
  event.preventDefault();
  aimHeld=true;
  viewport.classList.add('aiming');
});
viewport.addEventListener('contextmenu',event=>{
  if(engaged&&document.pointerLockElement===viewport)event.preventDefault();
});
window.addEventListener('mouseup',event=>{if(event.button===2)clearAim();});
window.addEventListener('pointercancel',clearAim);
document.addEventListener('pointerlockchange',()=>{
  if(document.pointerLockElement!==viewport){clearAim();clearSlash();}
});
let selectedFarmhand=null;
let state, self, selected=-1, groundPoint=null, station=null, selectedCrate=null, engaged=false, busy=false, onFrame=()=>{};
let lookSensitivity=1;
export function setLookSensitivity(value){lookSensitivity=value;}
export function updateWorld(next,id,restorePosition=false){
  const player=next.players[id];
  const respawned=player?.respawnAt&&player.respawnAt!==state?.players[id]?.respawnAt;
  const crossing=player&&!restorePosition&&!respawned&&player.area!==pose.area;
  if(crossing){
    const oldOffset=worldOffsets[pose.area], newOffset=worldOffsets[player.area];
    const dx=oldOffset.x-newOffset.x, dz=oldOffset.z-newOffset.z;
    pose.x+=dx;
    pose.z+=dz;
    if(flightLanding){
      flightLanding.x+=dx;
      flightLanding.z+=dz;
    }
    pose.area=player.area;
  }else if(player&&(restorePosition||player.area!==pose.area||respawned)){
    Object.assign(pose,{area:player.area,x:player.x,y:0,z:player.z,yaw:player.arrivalYaw,pitch:-.07});
    clearAim();
    flying=false;
    flightLanding=null;
    lastSpace=-Infinity;
    verticalSpeed=0;
    grounded=true;
    selected=-1;
    groundPoint=null;
    showPlacement();
    station=null;
    selectedCrate=null;
    keys.clear();
    for(const body of peers.values())body.removeFromParent();
    peers.clear();
    for(const {body} of beetles.values())body.removeFromParent();
    beetles.clear();
    worldScene.updateMatrixWorld(true);
  }
  for(const [area,field] of Object.entries(fields)){
    const land=area==='orchard'?next.orchard:next;
    const previous=area==='orchard'?state?.orchard:state;
    if(land)syncStructures(field,scenes[area],land.structures??[]);
    if(!land||(!land.plots.some((plot,i)=>{
      const old=previous?.plots[i];
      return plot?.x!==old?.x||plot?.z!==old?.z;
    })&&field.targets))continue;
    field.targets=[...field.stationTargets];
    field.beds.forEach((item,index)=>{
      const plot=land.plots[index];
      item.bed.visible=Boolean(plot);
      if(!plot)return;
      item.x=plot.x;
      item.z=plot.z;
      item.bed.position.set(plot.x,-bedLowering,plot.z);
      item.bed.updateMatrixWorld(true);
      field.targets.push(item.hit);
    });
  }
  state=next;
  self=id;
  marketScene.visible=winterMarket(state.start,state.now).open;
  updateLoadingDock(player?.dockShift);
}
export function frameListener(callback){onFrame=callback;}
export function currentBed(){return selected;}
export function currentGround(){return groundPoint;}
export function currentStation(){return station;}
export function currentFarmhand(){return selectedFarmhand;}
export function currentCrate(){return selectedCrate;}
export function engage(){engaged=true;viewport.focus();viewport.requestPointerLock?.()?.catch(()=>{});}
export function setBusy(value){busy=value;keys.clear();lastSpace=-Infinity;if(value){clearAim();clearSlash();}if(value && document.pointerLockElement) document.exitPointerLock();}
export function isAirborne(){return !grounded;}
window.addEventListener('keydown',event=>{
  if(!engaged||busy)return;
  if(event.code==='Space'){
    if(document.pointerLockElement!==viewport)return;
    event.preventDefault();
    keys.add('Space');
    if(event.repeat)return;
    const now=performance.now();
    if(flightEnabled&&now-lastSpace<=300){
      lastSpace=-Infinity;
      if(flying)stopFlight();
      else{
        flying=true;
        grounded=false;
        verticalSpeed=0;
      }
      return;
    }
    lastSpace=now;
    if(grounded&&!flying){
      verticalSpeed=jumpSpeed;
      grounded=false;
    }
    return;
  }
  keys.add(event.code);
});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',()=>{keys.clear();lastSpace=-Infinity;clearAim();});
document.addEventListener('mousemove',e=>{
  if(document.pointerLockElement!==viewport||busy)return;
  const speed=lookSensitivity*(1-.3*aimBlend);
  pose.yaw-=e.movementX*.0024*speed;
  pose.pitch=T.MathUtils.clamp(pose.pitch-e.movementY*.0021*speed,-1.34,1.3);
});
const resize = new ResizeObserver(()=>{
  const {clientWidth:w,clientHeight:h}=viewport;
  if(!w||!h)return;
  renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
  toolCamera.left=-camera.aspect;
  toolCamera.right=camera.aspect;
  toolCamera.updateProjectionMatrix();
  shotgunCamera.aspect=w/h;
  shotgunCamera.updateProjectionMatrix();
});
resize.observe(viewport);
let last=performance.now();
renderer.setAnimationLoop(time=>{
  const dt=Math.min(.05,(time-last)/1000);last=time;
  const aimTarget=aimHeld?1:0;
  if(aimBlend!==aimTarget){
    aimBlend=T.MathUtils.lerp(aimBlend,aimTarget,1-Math.exp(-dt*17));
    if(Math.abs(aimBlend-aimTarget)<.002)aimBlend=aimTarget;
    camera.zoom=1+aimBlend*.25;
    camera.updateProjectionMatrix();
  }
  const previousX=pose.x,previousZ=pose.z;
  const activeScene=scenes[pose.area];
  const offset=worldOffsets[pose.area];
  const field=fields[pose.area];
  const beds=field?.beds??[];
  const land=pose.area==='orchard'?state?.orchard:state;
  const overBed=(x,z)=>beds.some(b=>b.bed.visible
    &&Math.abs(b.x-x)<bedFootprint.halfWidth&&Math.abs(b.z-z)<bedFootprint.halfDepth);
  const blocked=(x,z)=>(land?.structures??[]).some(item=>{
    const footprint=structureFootprint(item);
    return Math.abs(item.x-x)<footprint.halfWidth&&Math.abs(item.z-z)<footprint.halfDepth;
  })||(pose.area==='farm'?obstacles:districts[pose.area].obstacles).some(o=>Math.abs(o.x-x)<o.w&&Math.abs(o.z-z)<o.d);
  if (engaged && !busy && (!flying||document.pointerLockElement===viewport)) {
    if(keys.has('ArrowLeft'))pose.yaw+=dt*1.7;
    if(keys.has('ArrowRight'))pose.yaw-=dt*1.7;
    if(keys.has('ArrowUp'))pose.pitch=Math.min(1.3,pose.pitch+dt);
    if(keys.has('ArrowDown'))pose.pitch=Math.max(-1.34,pose.pitch-dt);
    const f=Number(keys.has('KeyW'))-Number(keys.has('KeyS'));
    const s=Number(keys.has('KeyD'))-Number(keys.has('KeyA'));
    const fast=keys.has('ShiftLeft');
    const speed=(ridingTractor()?10.5:flying?9:fast?6.7:4.2)*dt/(Math.hypot(f,s)||1);
    const x=pose.x+(-Math.sin(pose.yaw)*f+Math.cos(pose.yaw)*s)*speed;
    const z=pose.z+(-Math.cos(pose.yaw)*f-Math.sin(pose.yaw)*s)*speed;
    const clear=(x,z)=>ridingTractor()?!blocked(x,z):flying&&pose.y>=2||(pose.y>=bedTop||!overBed(x,z))&&!blocked(x,z);
    if(flying&&!blocked(pose.x,pose.z))flightLanding={x:pose.x,z:pose.z};
    if(clear(x,pose.z))pose.x=T.MathUtils.clamp(x,worldBounds.minX-offset.x,worldBounds.maxX-offset.x);
    if(clear(pose.x,z))pose.z=T.MathUtils.clamp(z,worldBounds.minZ-offset.z,worldBounds.maxZ-offset.z);
    if(flying&&!blocked(pose.x,pose.z))flightLanding=null;
  }
  if(flying){
    if(!busy&&document.pointerLockElement===viewport){
      const vertical=Number(keys.has('Space'))-Number(keys.has('ShiftLeft')||keys.has('ShiftRight'));
      const floor=blocked(pose.x,pose.z)?2:overBed(pose.x,pose.z)?bedTop:0;
      pose.y=T.MathUtils.clamp(pose.y+vertical*6*dt,floor,maxDevFlightHeight);
    }
  }else if(engaged){
    const floor=pose.y>=bedTop&&overBed(pose.x,pose.z)?bedTop:0;
    pose.y+=verticalSpeed*dt-gravity*dt*dt*.5;
    verticalSpeed-=gravity*dt;
    grounded=pose.y<=floor;
    if(grounded){
      pose.y=floor;
      verticalSpeed=0;
    }
  }
  const worldX=pose.x+offset.x, worldZ=pose.z+offset.z;
  camera.position.set(worldX,terrainHeight(worldX,worldZ)+(ridingTractor()?2.0:engaged?1.68+pose.y:2.65),worldZ);
  camera.rotation.set(pose.pitch,pose.yaw,0);
  camera.updateMatrixWorld();
  pointer.setFromCamera(new T.Vector2(),camera);
  const activeTargets=field
    ? [...(field.targets??[]),...farmhandActors.filter(actor=>actor?.body.parent===activeScene&&actor.hit.userData.farmhand!==undefined).map(actor=>actor.hit),...(pose.area==='orchard'?[trailCacheHit]:[]),...(field.structures??[]).flatMap(item=>item.hit?[item.hit]:[])]
    : cityStationTargets.filter(hit=>marketScene.visible||!Object.hasOwn(marketStalls,hit.userData.station)).filter(hit=>hit.userData.dockCrate===undefined||dockSlots[hit.userData.dockCrate].model.visible);
  const target=pointer.intersectObjects(activeTargets)[0]?.object.userData;
  const hand=farmhandActors[target?.farmhand]?.body.position;
  selectedFarmhand=hand&&Math.hypot(hand.x-pose.x,hand.z-pose.z)<=3?target.farmhand:null;
  const bed=beds[target?.index];
  selected=bed&&Math.hypot(bed.x-pose.x,bed.z-pose.z)<=3.5?target.index:-1;
  const {direction}=pointer.ray;
  groundPoint=null;
  if(field&&direction.y<-.01){
    const reach=placementReach/Math.hypot(direction.x,direction.z);
    pointer.far=reach;
    groundPoint=pointer.intersectObjects(terrainTiles,false)[0]?.point
      ?? pointer.ray.at(reach,new T.Vector3());
    pointer.far=Infinity;
  }
  if(groundPoint){
    groundPoint.x-=offset.x;
    groundPoint.z-=offset.z;
  }
  const crate=land?.structures?.[target?.crate];
  selectedCrate=crate&&withinStationReach(pose,storageAccess(crate))?target.crate:null;
  const hub=land?.structures?.[target?.contractHub];
  const point=hub?contractHubAccess(hub):(field?.stations??cityStations)[target?.station];
  station=selectedFarmhand!==null?'farmhand':selectedCrate!==null?'crate':point&&withinStationReach(pose,point)?target.station:null;
  if(state) {
    const now=Date.now()+state.offset;
    animateContractPod(state.contractBoard,now);
    const season=farmSeason(state.start,now);
    updateDaylight(worldScene,Math.max(0,now-state.start),season.winter);
    const growingNow=cropTime(state.start,now);
    renderSnow(worldScene,season.winter,time);
    grassWind.value=time*.001;
    for(const [area,region] of Object.entries(fields)){
      const regionLand=area==='orchard'?state.orchard:state;
      regionLand.plots.forEach((plot,i)=>{
        if(!plot)return;
        const bed=region.beds[i];
        updateBed(bed,plot,growingNow,area==='orchard');
        updateBedSnow(bed,season.snow);
        animateBed(bed,plot.effect,now);
        for(const stripe of bed.stripe)stripe.material=material(area===pose.area&&i===selected?'#c2ff91':plot.auto!==null?'#8af0cd':'#f077ba',true);
      });
    }
    const hands=field?[...(land?.farmhands??[])]:[];
    const defenders=pose.area==='farm'?[state.specialists?.defender,...(state.defenders??[])]:[];
    for(const [patrolIndex,defender] of defenders.entries()){
    if(defender?.enabled&&!defender.waitingForWages){
      const x=defender.x??farmSpawn.x,z=defender.z??farmSpawn.z;
      hands.push({role:'defender',variant:'defender',x,z,yaw:defender.yaw??0,
        combat:defender.combat,shotAt:defender.shotAt,target:defender.target});

    }
    }
    const courier=pose.area==='farm'?state.specialists?.courier:null;
    if(courier?.enabled&&!courier.waitingForWages&&Number.isFinite(courier.x)){
      hands.push({role:'courier',variant:'courier',x:courier.x,z:courier.z,yaw:courier.yaw??0,carriedCrop:courier.cargo?.crop});
    }
    renderFarmhands(activeScene,hands,dt);
    const trail=pose.area==='orchard'?land?.trail:null;
    renderRaid(activeScene,trail?{insects:[...land.raid.insects,...trail.insects]}:field&&land?.raid,now);
    renderVenom(activeScene,field&&land?.raid?.venom,now);
    renderMist(activeScene,field&&land?.raid?.mist,now);
    renderInsectSplashes(activeScene,trail?[...(land.raid.impacts??[]),...trail.impacts]:field&&land?.raid?.impacts,time);
    for(const {turret,model} of field?.structures??[]){
      if(!turret)continue;
      const pulse=land.raid.mist?.find(effect=>effect.x===model.position.x&&effect.z===model.position.z);
      if(pulse)turret.rotation.y=Math.atan2(pulse.toX-pulse.x,pulse.toZ-pulse.z);
    }
    for(const [id,p] of Object.entries(state.players)){
      if(id===self)continue;
      const peerOffset=worldOffsets[p.area];
      const x=p.x+peerOffset.x, z=p.z+peerOffset.z;
      const y=(p.y??0)+terrainHeight(x,z);
      if(!peers.has(id)){
        const body=new T.Group();worldScene.add(body);
        box(body,0,.81,0,.5,.76,.34,'#634889');
        box(body,0,1.35,0,.35,.34,.35,'#a185ad');
        box(body,0,1.37,.18,.29,.07,.025,'#8bffe1',true);
        for(const s of [-1,1])box(body,s*.13,.28,0,.19,.55,.22,'#3b3154');
        peers.set(id,body);body.position.set(x,y,z);
      }
      const body=peers.get(id);
      body.position.lerp(new T.Vector3(x,y,z),Math.min(1,dt*8));
    }
    for(const [id,body] of peers)if(!state.players[id]){body.removeFromParent();peers.delete(id);}
  }
  onFrame(selected,station);
  if(state?.tractor){
    const vehicle=state.tractor;
    const offset=worldOffsets[pose.area];
    const x=ridingTractor()?pose.x+offset.x:vehicle.x,z=ridingTractor()?pose.z+offset.z:vehicle.z;
    tractorModel.position.set(x,terrainHeight(x,z),z);
    tractorModel.rotation.y=(ridingTractor()?pose.yaw:vehicle.yaw);
    for(const wheel of tractorWheels)wheel.rotation.x-=Math.hypot(pose.x-previousX,pose.z-previousZ)*(ridingTractor()?1:0);
  }
  renderer.render(worldScene,camera);
  drawHeldTool(time,dt,pose.x!==previousX||pose.z!==previousZ);
});
