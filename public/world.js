import * as T from '/three.js';
import { areas, stations, bedSites, starterBedCount, bedFootprint, farmhandWalkSpeed, exchangeDoor, orchardSites, orchardStations, placementReach, defenseFootprint, insectPosition, mistCannonOffset, mistEffectMs } from '/farm-config.js';
import { buildDistricts, sign } from '/areas.js';

const scene = new T.Scene();
scene.background = new T.Color('#a88384');
scene.fog = new T.FogExp2('#c2a29e', .016);
const camera = new T.PerspectiveCamera(59, 1, .05, 130);
camera.rotation.order = 'YXZ';
const renderer = new T.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
renderer.setClearColor('#a88384');
document.querySelector('#viewport').prepend(renderer.domElement);
scene.add(new T.HemisphereLight('#d9ebff','#5b6651', 2.0));
const sun = new T.DirectionalLight('#ffe0b3', 2.0);
sun.position.set(-8, 12, -14);
scene.add(sun);
const key = new T.DirectionalLight('#acaeff', .48);
key.position.set(10, 4, -7);
scene.add(key);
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
  if(!heldTool||!engaged||busy)return;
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
const sky = new T.Mesh(new T.SphereGeometry(105, 32, 20),new T.ShaderMaterial({
  side:T.BackSide, fog:false, depthWrite:false,
  vertexShader:`varying vec3 direction;
    void main(){ direction=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader:`varying vec3 direction;
    void main(){
      vec3 d=normalize(direction);
      float t=clamp(d.y,0.,1.);
      vec3 sky=mix(vec3(.88,.67,.55),vec3(.19,.40,.60),smoothstep(0.,.68,t));
      sky=mix(sky,vec3(.59,.63,.74),smoothstep(.01,.16,t)*(1.-smoothstep(.17,.45,t))*.54);
      float sun=dot(d,normalize(vec3(-.36,.19,-1.)));
      sky=mix(sky,vec3(1.,.83,.59),pow(max(sun,0.),16.)*.28);
      sky=mix(sky,vec3(1.,.91,.67),smoothstep(.9972,.9983,sun));
      gl_FragColor=vec4(sky,1.);
    }`,
}));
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
const grassTexture=terrainTexture('#42735e',['#48836a','#578367','#3d6959','#386b5f','#73976c'],[24,24]);
const ground=new T.Mesh(new T.PlaneGeometry(150,150),new T.MeshStandardMaterial({map:grassTexture,roughness:1}));
ground.rotation.x=-Math.PI/2;
ground.position.set(0,-.03,-24);
scene.add(ground);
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
path(0,-5,3.4,80);
path(0,-8.6,49,2.1,-.015);
path(0,3.9,49,1.7,-.015);
for(let i=0;i<185;i++){
  const x=(rand()-.5)*51,z=-19+rand()*38;
  if(Math.abs(x)<1.85||Math.abs(z+8.6)<1.2||Math.abs(z-3.9)<1)continue;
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
shade.addColorStop(0,'rgba(24,39,38,.51)');
shade.addColorStop(.68,'rgba(24,39,38,.31)');
shade.addColorStop(1,'rgba(24,39,38,0)');
shadeContext.fillStyle=shade;
shadeContext.fillRect(0,0,64,64);
const shadowMaterial=new T.MeshBasicMaterial({map:new T.CanvasTexture(shadeCanvas),transparent:true,depthWrite:false});
const shadowGeometry=new T.PlaneGeometry();
function groundShade(x,z,w,d,parent=scene){
  const shadow=new T.Mesh(shadowGeometry,shadowMaterial);
  shadow.position.set(x,-.007,z);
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

function tree(x,z,size,type,parent=scene) {
  const angle=(x*1.71+z*.83)%Math.PI;
  const point=(dx,y,dz)=>[
    x+(dx*Math.cos(angle)-dz*Math.sin(angle))*size,
    y*size,
    z+(dx*Math.sin(angle)+dz*Math.cos(angle))*size,
  ];
  groundShade(x+size*.19,z+size*.16,size*1.55,size*1.35,parent);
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
  addTreeCrown(parent,x,size*.65,z,size,type,angle);
}
function batchTrees(parent){
  for(const geometry of treeCrowns.values())batch(parent,geometry);
}
for(const [x,z,s,c] of [[-26,-3,3.9,0],[26,-4,4.1,1],[-13,-10,4.4,1],[12,-13,4.5,2],[-3.6,-16,4.3,1],[4.6,-16,4.5,0],[-17,-19,5.2,2],[15,-21,5.5,0],[-8,-24,4.6,0],[7,-26,4.3,1],[-26,9,4.4,0],[26,10,4.3,2]]) tree(x,z,s,c);
for(let i=0;i<22;i++){
  const x=(rand()-.5)*90;
  if(Math.abs(x)<4)continue;
  tree(x,-25-rand()*19,2.6+rand()*2.3,i%3);
}

// Sunridge's first rows are visible from the homestead road.
for(const [row,z] of [21,27.5,34].entries()){
  for(const side of [-1,1]){
    for(const [column,x] of [5.2,10.4,16.3,22.5,29].entries()){
      const stagger=row%2===0?0:1.25;
      const height=2.9+((row*3+column*2)%5)*.32;
      const color=side<0?(column===3?1:2):(column===2?1:0);
      tree(side*(x+stagger),z+Math.sin(column*2+row)*.7,height,color);
    }
  }
}
// Farmhouse.
const farmX=-6.9, farmZ=-13.1;
groundShade(farmX+.44,farmZ+.32,7.5,6);
box(scene,farmX,.14,farmZ,5.5,.3,4.1,'#797c6c');
box(scene,farmX,1.34,farmZ,5.05,2.45,3.75,'#c5baa2');
for(let i=0;i<8;i++)box(scene,farmX,.39+i*.29,farmZ+1.886,5.05,.03,.035,'#ad9e87');
for(const side of [-1,1]){
  const roof=box(scene,farmX+side*1.38,3.04,farmZ,3.12,.19,4.34,'#394c57');
  roof.rotation.z=-side*.40;
  const trim=box(scene,farmX+side*1.38,3.025,farmZ+2.19,3.1,.105,.06,'#729d9c');
  trim.rotation.z=-side*.40;
}
const gableShape=new T.Shape();
gableShape.moveTo(-2.56,0);
gableShape.lineTo(2.56,0);
gableShape.lineTo(0,1.08);
gableShape.closePath();
const gable=new T.Mesh(new T.ShapeGeometry(gableShape),new T.MeshStandardMaterial({color:'#aa9e87',side:T.DoubleSide}));
gable.position.set(farmX,2.51,farmZ+1.89);
scene.add(gable);
box(scene,farmX-1.43,3.65,farmZ-.74,.52,1.31,.55,'#746461');
box(scene,farmX-1.43,4.31,farmZ-.74,.66,.16,.68,'#544f52');
box(scene,farmX,.96,farmZ+1.91,.95,1.76,.13,'#424c51');
box(scene,farmX,.96,farmZ+1.98,.72,1.56,.04,'#536368');
box(scene,farmX+.25,.89,farmZ+2.01,.066,.075,.04,'#e6cb83');
box(scene,farmX,.12,farmZ+2.18,1.33,.21,.51,'#958776');
for(const dx of [-1.54,1.54]){
  box(scene,farmX+dx,1.41,farmZ+1.925,.99,1.0,.09,'#53636a');
  box(scene,farmX+dx,1.41,farmZ+1.982,.77,.77,.03,'#f5c97e',true);
  box(scene,farmX+dx,1.41,farmZ+2.01,.79,.055,.035,'#83725d');
  box(scene,farmX+dx,1.41,farmZ+2.01,.052,.78,.035,'#83725d');
}

// Roadside produce trailer and a small well near the access road.
const wheel=new T.CylinderGeometry(1,1,1,12);
const tx=7.7,tz=-12.4;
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
buildTrailer(scene,tx,tz);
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

// A quiet skyline sits beyond the orchard and the access road.
for(let i=0;i<43;i++){
  const x=(rand()-.5)*92,z=-56-rand()*30,w=1.7+rand()*3.4,d=1.4+rand()*3;
  const h=3+rand()*11;
  box(scene,x,h/2-.04,z,w,h,d,['#63657a','#6c687d','#585e75'][i%3]);
  if(i%4===0){
    box(scene,x,h+.35,z,.17,.86,.17,'#73718b');
    box(scene,x,h+.78,z,.23,.13,.23,'#eb99b2',true);
  }
  for(let row=1;row<h-1;row+=1.65){
    if(rand()<.38)continue;
    box(scene,x,row,z+d/2+.02,w*.7,.078,.038,i%2?'#bca2b8':'#9bc2be',true);
  }
}
for(const [x,y,z,s] of [[-27,13,-58,1],[24,18,-67,1.4],[7,10,-51,.74],[-8,20,-63,.86]]){
  for(let i=0;i<6;i++)cone(scene,canopy,x+(i-2.5)*2.25*s,y+Math.sin(i*2)*.42,z,3.05*s,(.49+rand()*.49)*s,1.59*s,'#f0d4bb');
}
for(const geometry of [cube,canopy,wheel])batch(scene,geometry);
batchTrees(scene);
const districts = buildDistricts({box,batch,cube,tree,batchTrees,cone,canopy,terrainTexture});
const scenes = { farm:scene, city:districts.city.scene, orchard:districts.orchard.scene };
for(const [origin,area] of Object.entries(areas)){
  const map=scenes[origin];
  for(const [destination,exit] of Object.entries(area.exits)){
    const color=destination==='city'?'#f38fd1':destination==='orchard'?'#f3cf8c':'#c5f78c';
    const board=sign(map,exit.x,2.32,exit.z,areas[destination].name.toUpperCase(),3.85,.72,color);
    board.rotation.y=exit.facing;
    for(const side of [-1,1]){
      box(map,exit.x+side*1.82,1.02,exit.z,.11,2.04,.12,'#685269');
      box(map,exit.x+side*1.82,.22,exit.z,.22,.44,.23,color,true);
    }
  }
}
const exchangeHit=box(scenes.city,exchangeDoor.x,1.18,exchangeDoor.z,4.7,2.36,.18,'#000');
exchangeHit.visible=false;
exchangeHit.userData.station='exchange';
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
    hit.userData.station=station;
    return hit;
  });
}
const obstacles=[
  {x:farmX,z:farmZ,w:2.9,d:2.15},
  {x:tx,z:tz,w:2.16,d:1.16},
  {x:wellX,z:wellZ,w:.79,d:.79},
];
const foliage = new T.IcosahedronGeometry(1,0);
function leaf(parent,x,y,z,sx,sy,sz,color) {
  const mesh = new T.Mesh(foliage,material(color));
  mesh.position.set(x,y,z); mesh.scale.set(sx,sy,sz); parent.add(mesh);
  return mesh;
}
function buildBedShell(bed,orchard){
  box(bed,0,.19,0,3.08,.38,2.55,orchard?'#4e3935':'#332538');
  box(bed,0,.39,0,2.81,.1,2.27,'#5a3d43');
  for(const side of [-1,1]) {
    box(bed,side*1.47,.47,0,.12,.19,2.55,orchard?'#b38b63':'#ad748e');
    box(bed,0,.47,side*1.21,3.04,.19,.12,orchard?'#b38b63':'#ad748e');
    for(const end of [-1,1]) box(bed,side*1.39,.33,end*1.14,.32,.65,.31,'#634557');
  }
  const stripe=box(bed,0,.26,1.29,2.38,.045,.025,'#f077ba',true);
  return stripe;
}
function buildBeds(parent,sites,orchard=false){
  return sites.map(({x,z},i)=>{
      const bed = new T.Group();bed.position.set(x,0,z);parent.add(bed);
      const stripe=buildBedShell(bed,orchard);
      const furrows = new T.Group();
      bed.add(furrows);
      for(let row=-3;row<=3;row++) box(furrows,row*.35,.446,0,.19,.03,2.12,'#45303b');
      furrows.visible=false;
      const hit=box(bed,0,.55,0,3.04,1.1,2.53,'#000');
      hit.visible=false;hit.userData.index=i;
      bed.visible=i<starterBedCount;
      return {bed,stripe,furrows,hit,x,z,key:''};
  });
}
const fields={
  farm:{beds:buildBeds(scene,bedSites),stationTargets:stationTargets(scene,stations),stations},
  orchard:{beds:buildBeds(orchardMap,orchardSites,true),stationTargets:stationTargets(orchardMap,orchardStations),stations:orchardStations},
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
function updateBed(item, plot, now, orchard) {
  const start = plot.growthTime || 1;
  const stage = !plot.ready ? 0 : Math.max(1,Math.min(4,Math.ceil((1-(plot.ready-now)/start)*4)));
  item.furrows.visible=plot.tilled;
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
function syncStructures(field,parent,structures){
  field.structures??=[];
  field.structures.forEach(({model},i)=>{
    if(i>=structures.length)model.removeFromParent();
  });
  field.structures.length=structures.length;
  structures.forEach((structure,i)=>{
    const {defense,x,z,turned}=structure;
    let item=field.structures[i];
    if(item?.defense!==defense){
      item?.model.removeFromParent();
      const model=new T.Group();
      const turret=buildDefenseModel(model,defense);
      parent.add(model);
      field.structures[i]=item={model,turret,defense};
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
    if(kind==='ground')buildBedShell(model,false);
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
export const pose={area:'farm',x:0,z:7,yaw:0,pitch:-.26};
const keys=new Set();
const pointer = new T.Raycaster();
let farmhandActor;
function renderFarmhand(parent,hand,dt){
  if(!hand){
    if(farmhandActor)farmhandActor.body.removeFromParent();
    farmhandActor=null;
    return;
  }
  if(farmhandActor?.body.parent!==parent){
    farmhandActor?.body.removeFromParent();
    const body=new T.Group();
    parent.add(body);
    body.position.set(hand.x,0,hand.z);
    box(body,0,.91,0,.49,.57,.33,'#b3874c');
    box(body,0,.99,.177,.19,.21,.035,'#725334');
    box(body,0,1.36,0,.33,.32,.31,'#cba280');
    box(body,0,1.51,0,.52,.07,.46,'#805838');
    box(body,0,1.59,0,.34,.12,.31,'#a97742');
    box(body,0,1.37,.16,.24,.053,.035,'#34394c');
    for(const side of [-1,1])box(body,side*.28,.91,0,.13,.44,.14,'#526e65');
    box(body,.33,.60,.04,.19,.17,.22,'#4a9ab1');
    box(body,.33,.72,.04,.045,.10,.13,'#90bcca');
    const legs=[-.125,.125].map(x=>{
      const knee=new T.Group();
      knee.position.set(x,.62,0);
      body.add(knee);
      box(knee,0,-.25,0,.19,.51,.23,'#43505b');
      box(knee,0,-.55,.045,.21,.11,.29,'#342a31');
      return knee;
    });
    farmhandActor={body,legs,stride:0};
  }
  const {body,legs}=farmhandActor;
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
        (pulse.height??.85)+Math.sin(i*1.5)*drift+.25*age,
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
      beetles.set(key,{body,legs});
    }
    const {body,legs}=beetles.get(key);
    const {x,z}=insectPosition(insect,now);
    body.position.set(x,Math.sin(now*.01)*.026,z);
    body.rotation.y=Math.atan2(insect.toX-insect.fromX,insect.toZ-insect.fromZ);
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
let state, self, selected=-1, groundPoint=null, station=null, engaged=false, busy=false, onFrame=()=>{};
let lookSensitivity=1;
export function setLookSensitivity(value){lookSensitivity=value;}
export function updateWorld(next,id){
  const player=next.players[id];
  if(player&&player.area!==pose.area){
    Object.assign(pose,{area:player.area,x:player.x,z:player.z,yaw:player.arrivalYaw,pitch:-.07});
    clearAim();
    selected=-1;
    groundPoint=null;
    showPlacement();
    station=null;
    keys.clear();
    for(const body of peers.values())body.removeFromParent();
    peers.clear();
    for(const {body} of beetles.values())body.removeFromParent();
    beetles.clear();
    scenes[pose.area].updateMatrixWorld(true);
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
      item.bed.position.set(plot.x,0,plot.z);
      item.bed.updateMatrixWorld(true);
      field.targets.push(item.hit);
    });
  }
  state=next;
  self=id;
}
export function frameListener(callback){onFrame=callback;}
export function currentBed(){return selected;}
export function currentGround(){return groundPoint;}
export function currentStation(){return station;}
export function engage(){engaged=true;viewport.focus();viewport.requestPointerLock?.()?.catch(()=>{});}
export function setBusy(value){busy=value;keys.clear();if(value){clearAim();clearSlash();}if(value && document.pointerLockElement) document.exitPointerLock();}
window.addEventListener('keydown',e=>{if(engaged&&!busy)keys.add(e.code);});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',()=>{keys.clear();clearAim();});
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
  const {bounds}=areas[pose.area];
  const field=fields[pose.area];
  const beds=field?.beds??[];
  const land=pose.area==='orchard'?state?.orchard:state;
  if (engaged && !busy) {
    if(keys.has('ArrowLeft'))pose.yaw+=dt*1.7;
    if(keys.has('ArrowRight'))pose.yaw-=dt*1.7;
    if(keys.has('ArrowUp'))pose.pitch=Math.min(1.3,pose.pitch+dt);
    if(keys.has('ArrowDown'))pose.pitch=Math.max(-1.34,pose.pitch-dt);
    const f=Number(keys.has('KeyW'))-Number(keys.has('KeyS'));
    const s=Number(keys.has('KeyD'))-Number(keys.has('KeyA'));
    const speed=(keys.has('ShiftLeft')?6.7:4.2)*dt/(Math.hypot(f,s)||1);
    const x=pose.x+(-Math.sin(pose.yaw)*f+Math.cos(pose.yaw)*s)*speed;
    const z=pose.z+(-Math.cos(pose.yaw)*f-Math.sin(pose.yaw)*s)*speed;
    const clear=(x,z)=>(!beds.some(b=>b.bed.visible&&Math.abs(b.x-x)<bedFootprint.halfWidth&&Math.abs(b.z-z)<bedFootprint.halfDepth))
      &&!(land?.structures??[]).some(item=>{
        const footprint=defenseFootprint(item.defense,item.turned);
        return Math.abs(item.x-x)<footprint.halfWidth&&Math.abs(item.z-z)<footprint.halfDepth;
      })
      &&!(pose.area==='farm'?obstacles:districts[pose.area].obstacles).some(o=>Math.abs(o.x-x)<o.w&&Math.abs(o.z-z)<o.d);
    if(clear(x,pose.z))pose.x=T.MathUtils.clamp(x,bounds.minX,bounds.maxX);
    if(clear(pose.x,z))pose.z=T.MathUtils.clamp(z,bounds.minZ,bounds.maxZ);
  }
  camera.position.set(pose.x,engaged?1.68:2.65,pose.z);
  camera.rotation.set(pose.pitch,pose.yaw,0);
  camera.updateMatrixWorld();
  pointer.setFromCamera(new T.Vector2(),camera);
  const activeTargets=field?.targets??(pose.area==='city'?[exchangeHit]:[]);
  const target=pointer.intersectObjects(activeTargets)[0]?.object.userData;
  const bed=beds[target?.index];
  selected=bed&&Math.hypot(bed.x-pose.x,bed.z-pose.z)<=3.5?target.index:-1;
  const {direction,origin}=pointer.ray;
  const floorDistance=-origin.y/direction.y;
  groundPoint=field&&direction.y<-.01
    ? pointer.ray.at(Math.min(floorDistance,placementReach/Math.hypot(direction.x,direction.z)),new T.Vector3())
    : null;
  const point=target?.station==='exchange'?exchangeDoor:field?.stations[target?.station];
  station=point&&Math.hypot(point.x-pose.x,point.z-pose.z)<=point.reach?target.station:null;
  if(state) {
    const now=Date.now()+state.offset;
    if(field&&land)land.plots.forEach((plot,i)=>{
      if(!plot)return;
      const bed=beds[i];
      updateBed(bed,plot,now,pose.area==='orchard');
      animateBed(bed,plot.effect,now);
      bed.stripe.material=material(i===selected?'#c2ff91':plot.auto!==null?'#8af0cd':'#f077ba',true);
    });
    renderFarmhand(activeScene,field&&land?.farmhand,dt);
    renderRaid(activeScene,field&&land?.raid,now);
    renderMist(activeScene,field&&land?.raid?.mist,now);
    for(const {turret,model} of field?.structures??[]){
      if(!turret)continue;
      const pulse=land.raid.mist?.find(effect=>effect.x===model.position.x&&effect.z===model.position.z);
      if(pulse)turret.rotation.y=Math.atan2(pulse.toX-pulse.x,pulse.toZ-pulse.z);
    }
    for(const [id,p] of Object.entries(state.players)){
      if(id===self||p.area!==pose.area)continue;
      if(!peers.has(id)){
        const body=new T.Group();activeScene.add(body);
        box(body,0,.81,0,.5,.76,.34,'#634889');
        box(body,0,1.35,0,.35,.34,.35,'#a185ad');
        box(body,0,1.37,.18,.29,.07,.025,'#8bffe1',true);
        for(const s of [-1,1])box(body,s*.13,.28,0,.19,.55,.22,'#3b3154');
        peers.set(id,body);body.position.set(p.x,0,p.z);
      }
      const body=peers.get(id);
      body.position.lerp(new T.Vector3(p.x,0,p.z),Math.min(1,dt*8));
    }
    for(const [id,body] of peers)if(state.players[id]?.area!==pose.area){body.removeFromParent();peers.delete(id);}
  }
  onFrame(selected,station);
  renderer.render(activeScene,camera);
  drawHeldTool(time,dt,pose.x!==previousX||pose.z!==previousZ);
});
