import * as T from '/three.js';
import {farmRoads, orchardTrail, monsangoBuilding, farmerHqBuilding, farmerHqName, exchangeBuilding, storefrontDoorColumn} from '/farm-config.js';

export function buildDistricts({box, batch, cube, tree, batchTrees, cone, canopy, terrainTexture}) {
  const city = new T.Scene();
  city.background = new T.Color('#34203f');
  city.fog = new T.FogExp2('#5a2b58', .021);
  const cityAmbient=new T.HemisphereLight('#e2b9df', '#41314c', 2.1);
  city.add(cityAmbient);
  const streetLight = new T.DirectionalLight('#ffd6a5', 1.22);
  streetLight.position.set(-10, 13, 8);
  city.add(streetLight);

  const glowCanvas=document.createElement('canvas');
  glowCanvas.width=glowCanvas.height=64;
  const glowCtx=glowCanvas.getContext('2d');
  const glow=glowCtx.createRadialGradient(32,32,1,32,32,32);
  glow.addColorStop(0,'rgba(255,203,125,.49)');
  glow.addColorStop(.42,'rgba(255,170,96,.22)');
  glow.addColorStop(1,'rgba(255,142,91,0)');
  glowCtx.fillStyle=glow;
  glowCtx.fillRect(0,0,64,64);
  const glowTexture=new T.CanvasTexture(glowCanvas);
  glowTexture.colorSpace=T.SRGBColorSpace;
  const glowMaterial=new T.MeshBasicMaterial({map:glowTexture,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
  const glowPlane=new T.PlaneGeometry();
  function lightPool(x,z,w,d,y=.117){
    const mesh=new T.Mesh(glowPlane,glowMaterial);
    mesh.rotation.x=-Math.PI/2;
    mesh.position.set(x,y,z);
    mesh.scale.set(w,d,1);
    city.add(mesh);
  }
  const sidewalk=terrainTexture('#5a4655',['#604c59','#54414f','#68515c'],[8,104]);
  const pavingMat=new T.MeshStandardMaterial({map:sidewalk,roughness:1});
  function brickWall(w,h,d,base){
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=64;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#50404c';
    ctx.fillRect(0,0,64,64);
    for(let row=0;row<8;row++)for(let col=-1;col<4;col++){
      const light=48+((row*17+(col+1)*13)%11)*3;
      ctx.fillStyle=`hsl(0 0% ${light}%)`;
      ctx.fillRect(col*16+(row%2)*8,row*8,15,7);
    }
    const textures=[d,w].map(width=>{
      const map=new T.CanvasTexture(canvas);
      map.colorSpace=T.SRGBColorSpace;
      map.wrapS=map.wrapT=T.RepeatWrapping;
      map.repeat.set(width/3,h/2.5);
      map.magFilter=T.NearestFilter;
      return new T.MeshStandardMaterial({map,color:base,roughness:1});
    });
    return [textures[0],textures[0],textures[1],textures[1],textures[1],textures[1]];
  }
  function windowRow(facade,width,y,floor){
    for(let i=0;i<5;i++){
      const x=(i-2)*width*.174;
      const warm=(i+floor*2)%5!==1;
      box(facade,x,y,.045,width*.105,1.16,.1,'#2b263b');
      box(facade,x,y,.105,width*.076,.92,.029,warm?['#e79860','#ffd49a','#bf7768'][(i+floor)%3]:'#514461',warm);
      box(facade,x,y,.128,.036,.93,.029,'#5c4a56');
      box(facade,x,y-.03,.128,width*.075,.038,.029,'#5c4a56');
      box(facade,x,y-.59,.13,width*.14,.105,.24,'#8c6c65');
    }
  }
  function storefront(x,z,w,h,hasDoor,accent,label,sideFacing){
    const facade=new T.Group();
    facade.position.set(x,0,z);
    if(sideFacing)facade.rotation.y=sideFacing*Math.PI/2;
    city.add(facade);
    const panels=[-.30,-.10,storefrontDoorColumn,.30];
    box(facade,0,1.16,.075,w*.78,2.30,.14,'#3c3043');
    panels.forEach((column,i)=>{
      const x=column*w;
      box(facade,x,1.19,.165,w*.163,1.84,.035,i===2&&hasDoor?'#92706f':i%3===0?'#ffc17f':'#e6a06f',true);
      box(facade,x,1.47,.194,w*.161,.037,.029,'#765151');
      box(facade,x-.035,1.18,.195,.042,1.84,.024,'#987365');
      if(i!==2||!hasDoor){
        for(const y of [.66,.92])box(facade,x,y,.196,w*.14,.076,.026,'#9e675b');
      }else box(facade,x+.15,.99,.20,.034,.16,.035,'#edd09a',true);
    });
    const canopyWidth=w*.82;
    for(let i=0;i<11;i++){
      const stripe=box(facade,(i-5)*canopyWidth/11,2.34,.44,canopyWidth/11+.006,.09,.77,i%2?'#dbc196':accent);
      stripe.rotation.x=-.19;
      box(facade,(i-5)*canopyWidth/11,2.24,.82,canopyWidth/11+.006,.12,.06,i%2?'#a8866f':accent);
    }
    if(label)sign(facade,0,2.91,.13,label,w*.76,.57,accent);
    for(let y=4.04,floor=0;y<h-.55;y+=1.76,floor++){
      windowRow(facade,w,y,floor);
      box(facade,0,y-.68,.055,w,.085,.15,'#8b6d72');
      if(floor%2===0){
        box(facade,0,y-.57,.32,w*.64,.10,.59,'#5b4858');
        box(facade,0,y-.12,.57,w*.64,.045,.042,'#786478');
        for(let j=-5;j<=5;j++)box(facade,j*w*.057,y-.35,.56,.028,.41,.035,'#625066');
      }
    }
    for(const offset of [-.43,.43]){
      box(facade,w*offset,1.9,.24,.11,.31,.16,'#5b4256');
      box(facade,w*offset,1.91,.34,.06,.19,.05,'#ffe0a6',true);
    }
    if(sideFacing)lightPool(x+sideFacing*.95,z,3.8,w*.81);
    else lightPool(x,z+1.04,w*.82,4.2,.022);
    batch(facade,cube);
  }

  const cobbleCanvas=document.createElement('canvas');
  cobbleCanvas.width=cobbleCanvas.height=256;
  const cobbleContext=cobbleCanvas.getContext('2d');
  cobbleContext.fillStyle='#53474b';
  cobbleContext.fillRect(0,0,256,256);
  const stoneColors=['#9d8680','#a18c83','#8e7b79','#ad9589','#95847f'];
  for(let row=0;row<8;row++)for(let column=-1;column<5;column++){
    const x=column*64+(row%2)*32,y=row*32;
    cobbleContext.fillStyle=stoneColors[(row*3+column+5)%stoneColors.length];
    cobbleContext.beginPath();
    cobbleContext.roundRect(x+2,y+2,60,28,5);
    cobbleContext.fill();
    cobbleContext.strokeStyle='#beaaa0';
    cobbleContext.lineWidth=1;
    cobbleContext.beginPath();cobbleContext.moveTo(x+7,y+4);
    cobbleContext.lineTo(x+55,y+4);cobbleContext.stroke();
    cobbleContext.strokeStyle='#756366';
    cobbleContext.beginPath();cobbleContext.moveTo(x+6,y+28);
    cobbleContext.lineTo(x+56,y+28);cobbleContext.stroke();
  }
  function cobbleMaterial(width,length){
    const map=new T.CanvasTexture(cobbleCanvas);
    map.colorSpace=T.SRGBColorSpace;
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.repeat.set(width/2.4,length/2.4);
    map.anisotropy=8;
    return new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.025,roughness:.95});
  }
  box(city,0,-.18,0,47,.34,56,'#282738');
  box(city,0,-.025,0,7,.05,60,'#ffffff').material=cobbleMaterial(7,60);
  box(city,0,-.028,-7,43,.056,5,'#ffffff').material=cobbleMaterial(43,5);
  for(const side of [-1,1]){
    box(city,side*4.5,.04,-5,2,.14,42,'#50485c').material=pavingMat;
    for(const z of [-18,-10,0,8]){
      box(city,side*4.1,1.55,z,.13,3.1,.13,'#55566e');
      box(city,side*3.64,3.03,z,.98,.14,.2,'#646281');
      box(city,side*3.45,2.93,z,.46,.05,.19,'#ffd799',true);
      lightPool(side*4.3,z,5,5);
    }
  }
  const cityObstacles=[];
  const buildings=[
    [farmerHqBuilding.x,farmerHqBuilding.z,farmerHqBuilding.width,7.8,farmerHqBuilding.depth,'#9b5e58','#d6a07b',farmerHqName.toUpperCase()],
    [exchangeBuilding.x,exchangeBuilding.z,exchangeBuilding.width,9.6,exchangeBuilding.depth,'#8f635c','#80ecdf','EXCHANGE'],
    [-10.5,-16,8.8,12.8,8,'#76546c','#e68eb6','TRANSIT'],
    [monsangoBuilding.x,monsangoBuilding.z,monsangoBuilding.width,11.7,monsangoBuilding.depth,'#6a607d','#a9df93','MONSANGO'],
    [-18,4,5.4,13.3,9,'#43445f','#ad8fdd'],
    [19,5,5.8,14.1,10,'#413d5f','#cf8cae'],
    [-18.6,-15.4,5.4,16,8.5,'#43445f','#8cb3dc'],
    [19,-15.4,5.4,17,8.5,'#484364','#d29bdc'],
  ];
  for(const [x,z,w,h,d,base,accent,label] of buildings){
    box(city,x,h/2,z,w,h,d,base).material=brickWall(w,h,d,base);
    const front=z+d/2, towardStreet=-Math.sign(x);
    const streetSide=x+towardStreet*w/2;
    box(city,x,.14,z,w+.22,.28,d+.22,'#4a3a4a');
    box(city,x,h-.35,z,w+.25,.23,d+.2,'#756070');
    box(city,x,h+.35,z,w*.56,.7,d*.55,'#463a56');
    const hasStreetDoor=label==='MONSANGO'||label==='EXCHANGE'||label===farmerHqName.toUpperCase();
    storefront(x,front,w,h,!hasStreetDoor,accent,label,0);
    storefront(streetSide,z,d,h,hasStreetDoor,accent,label,towardStreet);
    if(label){
      const marker=sign(city,streetSide+towardStreet*.16,4.0,z+d*.34,label==='EXCHANGE'?'CR':label===farmerHqName.toUpperCase()?'HQ':label.slice(0,2),.78,1.28,accent);
      marker.rotation.y=towardStreet*Math.PI/2;
    }
    cityObstacles.push({x,z,w:w/2+.16,d:d/2+.23});
  }
  for(const z of [9.75,2.6,-12.1]){
    for(let i=0;i<18;i++){
      const x=(i-8.5)*.59, y=3.75+Math.pow(x/5.2,2)*.86;
      box(city,x,y,z,.085,.112,.074,i%6===0?'#f6a8cd':'#ffe4ac',true);
      if(i>0){
        const px=x-.59, py=3.75+Math.pow(px/5.2,2)*.86;
        const cable=box(city,(x+px)/2,(y+py)/2+.06,z,Math.hypot(.59,y-py),.022,.023,'#513647');
        cable.rotation.z=Math.atan2(y-py,.59);
      }
    }
  }
  for(const [x,z] of [[-5.7,-2],[5.7,-2],[-5.7,-11.6],[5.7,-11.6]]){
    box(city,x,.29,z,1.5,.58,1.45,'#5b506d');
    cone(city,canopy,x,.95,z,.61,.70,.62,'#516f72');
    box(city,x,.53,z+.74,1.3,.047,.04,'#ae8c8a');
    for(const dx of [-.44,0,.44]){
      box(city,x+dx,.64,z+.43,.19,.14,.20,'#72826f');
      box(city,x+dx,.75,z+.43,.075,.086,.085,'#e6ac9c');
    }
    cityObstacles.push({x,z,w:.83,d:.83});
  }

  const orchard = new T.Scene();
  orchard.background = new T.Color('#ecbb92');
  orchard.fog = new T.FogExp2('#dec09c',.017);
  const orchardAmbient=new T.HemisphereLight('#fff0cc','#78916a',2.15);
  orchard.add(orchardAmbient);
  const orchardSun = new T.DirectionalLight('#ffd199',2.2);
  orchardSun.position.set(-10,16,-9);
  orchard.add(orchardSun);
  farmRoads.orchard.forEach(({x,z,w,d},i)=>box(orchard,x,-.022-i*.001,z,w*2,.025,d*2,i===0?'#bc9b69':'#b79969'));
  box(orchard,0,-.015,26.5,1.05,.012,16,'#ab905f');
  for(const [x,z] of [[-9,36],[-13,30],[-8,23],[-15,20],[14,39],[15,31],[13,22],[16,16]]){
    tree(x,z,2.6+(Math.abs(x)%3)*.3,2,orchard);
  }
  const {x:cacheX,z:cacheZ}=orchardTrail.cache;
  box(orchard,cacheX,.3,cacheZ,.80,.60,.61,'#68482e');
  box(orchard,cacheX,.62,cacheZ,.87,.13,.68,'#cd985e');
  box(orchard,cacheX,.44,cacheZ+.32,.19,.19,.04,'#f2d88c',true);
  const orchardObstacles=[];
  for(const x of [-17,-14,14,17])for(const z of [-16,-10,-1,5]){
    tree(x,z,2.6+(Math.abs(x)+Math.abs(z))%3*.28,x<0?1:2,orchard);
    for(let i=0;i<5;i++){
      const angle=i*2.4;
      const radius=.9+i*.14;
      cone(orchard,canopy,x+Math.cos(angle)*radius,2.25+(i%3)*.25,z+Math.sin(angle)*radius,.16,.17,.16,x<0?'#d85042':'#f0ad4c');
    }
    orchardObstacles.push({x,z,w:.5,d:.5});
  }

  for(const x of [-19.5,19.5]){
    for(let z=-19;z<=10;z+=2.8){
      box(orchard,x,.43,z,.14,.86,.14,'#826348');
      box(orchard,x,.49,z+1.4,.095,.12,2.8,'#ac875e');
    }
  }
  for(const [x,z] of [[-3.4,8],[3.5,8],[-3.4,-5],[3.5,-5]]){
    box(orchard,x,.22,z,.68,.44,.67,'#956747');
    box(orchard,x,.41,z,.72,.12,.69,'#b38d5e');
    for(const dx of [-.2,0,.2])cone(orchard,canopy,x+dx,.51,z,.094,.088,.09,x<0?'#d45040':'#edaf50');
    orchardObstacles.push({x,z,w:.43,d:.43});
  }

  batch(city,cube);
  for(const geometry of [cube,canopy])batch(orchard,geometry);
  batchTrees(orchard);
  return {city:{scene:city,obstacles:cityObstacles,ambient:cityAmbient,sun:streetLight},orchard:{scene:orchard,obstacles:orchardObstacles,ambient:orchardAmbient,sun:orchardSun}};
}

export function sign(scene,x,y,z,text,width,height,color){
  const canvas=document.createElement('canvas');
  canvas.width=512;
  canvas.height=96;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#211a2c';
  ctx.fillRect(0,0,512,96);
  ctx.strokeStyle=color;
  ctx.lineWidth=4;
  ctx.strokeRect(3,3,506,90);
  ctx.fillStyle=color;
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.font='bold 39px monospace';
  ctx.fillText(text,256,49,480);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  const board=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map}));
  board.position.set(x,y,z);
  scene.add(board);
  return board;
}
