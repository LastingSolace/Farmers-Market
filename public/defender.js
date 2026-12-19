import * as T from '/three.js';

// Low segment counts preserve the silhouette without dense overlapping surfaces.
const sphere=new T.SphereGeometry(1,6,3);
const cylinder=new T.CylinderGeometry(1,1,1,5);
const materials={
  suit:new T.MeshStandardMaterial({color:'#17212b',roughness:.86}),
  armor:new T.MeshStandardMaterial({color:'#364653',roughness:.38,metalness:.45}),
  edge:new T.MeshStandardMaterial({color:'#647884',roughness:.36,metalness:.55}),
  black:new T.MeshStandardMaterial({color:'#0c141d',roughness:.5,metalness:.3}),
  visor:new T.MeshStandardMaterial({color:'#102a38',roughness:.15,metalness:.75}),
  light:new T.MeshStandardMaterial({color:'#8be8e6',emissive:'#59d4d7',emissiveIntensity:.65,roughness:.3}),
  amber:new T.MeshStandardMaterial({color:'#e7b76c',emissive:'#b57f28',emissiveIntensity:.25}),
};
function oval(parent,at,size,material){
  const mesh=new T.Mesh(sphere,materials[material]);
  mesh.position.set(...at);
  mesh.scale.set(...size);
  parent.add(mesh);
  return mesh;
}
function link(parent,a,b,radius,material){
  const from=new T.Vector3(...a),to=new T.Vector3(...b);
  const mesh=new T.Mesh(cylinder,materials[material]);
  mesh.position.copy(from).add(to).multiplyScalar(.5);
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),to.sub(from).normalize());
  mesh.scale.set(radius,new T.Vector3(...a).distanceTo(new T.Vector3(...b)),radius);
  parent.add(mesh);
  return mesh;
}
function plate(parent,at,width,height,depth,material){
  const shape=new T.Shape();
  const w=width/2,h=height/2,r=Math.min(width,height)*.22;
  shape.moveTo(-w+r,-h);shape.lineTo(w-r,-h);
  shape.quadraticCurveTo(w,-h,w,-h+r);shape.lineTo(w,h-r);
  shape.quadraticCurveTo(w,h,w-r,h);shape.lineTo(-w+r,h);
  shape.quadraticCurveTo(-w,h,-w,h-r);shape.lineTo(-w,-h+r);
  shape.quadraticCurveTo(-w,-h,-w+r,-h);
  const bevel=Math.min(depth*.28,.018);
  const geometry=new T.ExtrudeGeometry(shape,{depth:Math.max(.005,depth-bevel*2),steps:1,bevelEnabled:false,bevelSegments:1,bevelSize:bevel,bevelThickness:bevel,curveSegments:1});
  geometry.translate(0,0,-depth/2+bevel);
  geometry.computeVertexNormals();
  const mesh=new T.Mesh(geometry,materials[material]);
  mesh.position.set(...at);
  parent.add(mesh);
  return mesh;
}
function batchArmor(root,excluded=[]){
  root.updateMatrixWorld(true);
  const inverse=root.matrixWorld.clone().invert();
  const batches=new Map();
  root.traverse(mesh=>{
    if(!mesh.isMesh||!mesh.visible||excluded.some(group=>group===mesh||group.children.includes(mesh)))return;
    const geometry=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone();
    geometry.applyMatrix4(inverse.clone().multiply(mesh.matrixWorld));
    const batch=batches.get(mesh.material)??[];
    batch.push({mesh,geometry});
    batches.set(mesh.material,batch);
  });
  for(const [material,parts] of batches){
    const geometry=new T.BufferGeometry();
    for(const attribute of ['position','normal']){
      const arrays=parts.map(part=>part.geometry.attributes[attribute].array);
      const combined=new Float32Array(arrays.reduce((sum,array)=>sum+array.length,0));
      let offset=0;
      for(const array of arrays){combined.set(array,offset);offset+=array.length;}
      geometry.setAttribute(attribute,new T.BufferAttribute(combined,3));
    }
    for(const part of parts){part.mesh.removeFromParent();part.geometry.dispose();}
    root.add(new T.Mesh(geometry,material));
  }
}
export function buildDefender(body,legs,hit){
  for(const child of [...body.children])if(!legs.includes(child)&&child!==hit)body.remove(child);
  // Human proportions, layered plates and visible flexible joints.
  oval(body,[0,.94,0],[.225,.32,.145],'suit');
  oval(body,[0,.68,0],[.20,.15,.145],'black');
  plate(body,[0,1.04,.13],.43,.30,.12,'armor');
  for(const side of [-1,1]){
    const chest=plate(body,[side*.112,1.075,.208],.19,.19,.04,'edge');
    chest.rotation.z=side*-.13;
    plate(body,[side*.11,.91,.16],.17,.095,.055,'armor');
    oval(body,[side*.292,1.10,0],[.115,.125,.13],'armor');
    plate(body,[side*.318,1.13,.103],.14,.16,.055,'edge').rotation.z=side*.24;
    plate(body,[side*.32,1.19,.14],.065,.025,.012,'amber');
    oval(body,[side*.155,.69,.10],[.075,.13,.07],'armor');
  }
  for(let i=0;i<3;i++)plate(body,[0,.84-i*.053,.14],.25-i*.016,.038,.045,'armor');
  plate(body,[0,.68,.164],.25,.075,.06,'edge');
  for(const side of [-1,1]){
    const collar=oval(body,[side*.13,1.20,-.015],[.09,.048,.14],'armor');
    collar.rotation.z=side*.22;
    const shoulder=oval(body,[side*.315,1.075,-.015],[.105,.13,.115],'edge');
    shoulder.rotation.z=side*.26;
    for(let segment=0;segment<3;segment++){
      const rib=plate(body,[side*(.20-segment*.012),.94-segment*.055,.105],.07,.035,.045,'black');
      rib.rotation.y=side*.6;
    }
    plate(body,[side*.075,1.04,.24],.045,.012,.012,'black');
  }
  plate(body,[0,1.09,.24],.035,.055,.015,'light');
  link(body,[0,1.2,0],[0,1.3,0],.074,'black');
  oval(body,[0,1.43,0],[.157,.207,.145],'armor');
  oval(body,[0,1.445,.08],[.139,.15,.106],'black');
  oval(body,[0,1.48,.137],[.12,.064,.052],'visor');
  plate(body,[0,1.49,.185],.16,.017,.012,'light');
  // Swept brow and crown panels add a layered helmet silhouette.
  for(const side of [-1,1]){
    const crown=oval(body,[side*.07,1.56,-.012],[.066,.073,.115],'edge');
    crown.rotation.z=side*-.18;
    const brow=plate(body,[side*.072,1.525,.16],.13,.04,.035,'armor');
    brow.rotation.z=side*.12;
    for(let vent=0;vent<3;vent++){
      plate(body,[side*.113,1.365+vent*.021,.151],.028,.009,.01,'black').rotation.z=side*-.22;
    }
  }
  const jaw=plate(body,[0,1.346,.14],.17,.10,.075,'armor');
  jaw.rotation.x=.25;
  for(const side of [-1,1]){
    oval(body,[side*.145,1.43,-.005],[.043,.10,.073],'edge');
    plate(body,[side*.115,1.35,.115],.05,.13,.06,'armor').rotation.z=side*-.35;
  }
  plate(body,[0,1.02,-.19],.29,.34,.15,'armor');
  for(const side of [-1,1]){
    oval(body,[side*.145,1.01,-.19],[.055,.15,.06],'edge');
    plate(body,[side*.07,1.10,-.275],.025,.11,.012,'light').rotation.y=Math.PI;
  }
  link(body,[.12,1.16,-.21],[.15,1.7,-.24],.012,'black');
  oval(body,[.15,1.7,-.24],[.015,.018,.015],'amber');
  // Arms hold the rifle at low ready across the torso.
  for(const [shoulder,elbow,hand] of [
    [[-.27,1.08,0],[-.30,.88,.15],[-.04,.85,.32]],
    [[.27,1.08,0],[.34,.88,.14],[.22,.92,.40]],
  ]){
    link(body,shoulder,elbow,.075,'suit');
    oval(body,elbow,[.083,.08,.08],'black');
    link(body,elbow,hand,.072,'armor');
    oval(body,hand,[.068,.065,.07],'black');
    const cuff=oval(body,hand,[.073,.079,.076],'edge');
    cuff.position.lerp(new T.Vector3(...elbow),.28);
  }
  for(const leg of legs){
    leg.clear();
    oval(leg,[0,-.21,0],[.083,.25,.085],'suit');
    oval(leg,[0,-.14,.035],[.098,.19,.08],'armor');
    plate(leg,[0,-.31,.09],.15,.13,.055,'edge');
    oval(leg,[0,-.45,0],[.083,.17,.085],'armor');
    for(const side of [-1,1]){
      oval(leg,[side*.066,-.31,0],[.026,.044,.047],'black');
      const shin=oval(leg,[side*.039,-.43,.054],[.04,.135,.049],'edge');
      shin.rotation.z=side*-.08;
    }
    for(let rib=0;rib<3;rib++)plate(leg,[0,-.26-rib*.018,-.075],.10,.008,.009,'black');
    plate(leg,[0,-.45,.075],.12,.16,.045,'edge');
    oval(leg,[0,-.56,.055],[.10,.075,.17],'black');
    plate(leg,[0,-.555,.13],.15,.065,.12,'armor').rotation.x=.2;
  }
  const rifle=new T.Group();
  body.add(rifle);
  rifle.position.set(.06,.91,.35);
  rifle.rotation.set(.08,0,.57);
  // The barrel follows local X, visibly across the chest.
  plate(rifle,[0,0,0],.38,.12,.10,'black');
  plate(rifle,[.07,.025,.015],.27,.075,.11,'armor');
  plate(rifle,[-.26,-.015,0],.19,.11,.07,'armor');
  link(rifle,[.19,.015,0],[.58,.015,0],.022,'edge');
  link(rifle,[.54,.015,0],[.62,.015,0],.035,'black');
  plate(rifle,[.27,.02,0],.20,.085,.085,'armor');
  plate(rifle,[-.03,-.11,0],.075,.19,.075,'black').rotation.z=-.2;
  plate(rifle,[-.13,-.085,0],.045,.12,.05,'armor').rotation.z=.2;
  link(rifle,[-.08,.09,0],[.07,.09,0],.026,'black');
  oval(rifle,[.075,.09,0],[.014,.02,.02],'light');
  for(let i=0;i<5;i++)plate(rifle,[.19+i*.028,.02,.049],.012,.045,.009,'black');
  plate(rifle,[.04,.015,.066],.075,.012,.008,'light');
  batchArmor(rifle);
  const flash=new T.Mesh(new T.OctahedronGeometry(.075),new T.MeshBasicMaterial({color:'#ffe3a1'}));
  flash.position.set(.68,.015,0);flash.scale.set(1.8,.7,.7);flash.visible=false;rifle.add(flash);
  body.userData.rifle=rifle;body.userData.muzzleFlash=flash;
  batchArmor(body,[...legs,hit,rifle,flash]);
  for(const leg of legs)batchArmor(leg);

}
