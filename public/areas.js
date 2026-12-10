import * as T from '/three.js';

export function buildDistricts({box, batch, cube, tree, batchTrees, cone, canopy, terrainTexture}) {
  const city = new T.Scene();
  city.background = new T.Color('#19172c');
  city.fog = new T.FogExp2('#221d38', .027);
  city.add(new T.HemisphereLight('#b9b8ff', '#39255c', 2.4));
  const streetLight = new T.DirectionalLight('#d6a4ff', 1.35);
  streetLight.position.set(-10, 13, 8);
  city.add(streetLight);

  box(city,0,-.18,-5,100,.34,100,'#282738');
  box(city,0,-.025,-5,7,.05,47,'#363144');
  box(city,0,-.028,-7,43,.056,5,'#3b3047');
  for(const side of [-1,1]){
    box(city,side*4.5,.04,-5,2,.14,42,'#50485c');
    box(city,side*3.5,.03,-5,.035,.05,41,'#9e7acc',true);
    box(city,side*1.15,.009,-7,16,.018,.055,'#6d4e86');
    for(let z=-22;z<16;z+=3.2){
      if(Math.abs(z+7)>2.8)box(city,0,.01,z,.1,.014,1.35,'#b59b89');
    }
    for(const z of [-18,-10,0,8]){
      box(city,side*4.1,1.55,z,.13,3.1,.13,'#55566e');
      box(city,side*3.64,3.03,z,.98,.14,.2,'#646281');
      box(city,side*3.45,2.93,z,.46,.035,.13,'#adf3f0',true);
    }
  }
  for(let i=0;i<8;i++)box(city,(i-3.5)*.79,.016,-4.6,.44,.018,1.36,'#9c8eaa');
  const cityObstacles=[];
  const buildings=[
    [-9.7,6,7.1,7.8,8,'#59446f','#f1a0c9','CONTRACT HALL'],
    [10.3,5.4,8.1,9.6,8,'#3d536e','#80ecdf','EXCHANGE'],
    [-10.5,-16,8.8,12.8,8,'#4e425e','#e68eb6','TRANSIT'],
    [11.1,-16.4,9.6,11.7,8.5,'#454765','#a5b5fa','ARCADE'],
    [-18,4,5.4,13.3,9,'#43445f','#ad8fdd'],
    [19,5,5.8,14.1,10,'#413d5f','#cf8cae'],
    [-18.6,-15.4,5.4,16,8.5,'#43445f','#8cb3dc'],
    [19,-15.4,5.4,17,8.5,'#484364','#d29bdc'],
  ];
  for(const [x,z,w,h,d,base,accent,label] of buildings){
    box(city,x,h/2,z,w,h,d,base);
    const front=z+d/2;
    box(city,x,.14,z,w+.22,.28,d+.22,'#343345');
    box(city,x,h-.35,z,w+.25,.23,d+.2,'#514d69');
    box(city,x,h+.35,z,w*.56,.7,d*.55,'#393752');
    box(city,x+w*.33,h/2,front+.025,.045,h*.83,.08,accent,true);
    for(let y=4;y<h-.6;y+=1.15){
      for(let i=0;i<5;i++){
        if((i+Math.floor(y))%4===0)continue;
        box(city,x+(i-2)*w*.14,y,front+.035,w*.09,.29,.05,
          (i+Math.floor(y))%2?accent:'#636c8a',true);
      }
    }
    const streetSide=x>0?x-w/2:x+w/2;
    for(let y=4;y<h-.6;y+=1.15)for(let i=-2;i<=2;i++){
      if((i+Math.floor(y))%4===0)continue;
      box(city,streetSide-Math.sign(x)*.033,y,z+i*d*.15,.05,.22,d*.09,accent,true);
    }
    box(city,x,1.13,front+.12,w*.57,2.25,.19,'#29293d');
    for(const dx of [-1.14,1.14])box(city,x+dx,.95,front+.225,.58,1.38,.05,'#5a577e');
    box(city,x,2.35,front+.46,w*.7,.14,.95,accent,true);
    if(label){
      sign(city,x,2.93,front+.07,label,w*.76,.61,accent);
      const sideSign=sign(city,streetSide-Math.sign(x)*.052,2.95,z,label,d*.65,.63,accent);
      sideSign.rotation.y=-Math.sign(x)*Math.PI/2;
    }
    cityObstacles.push({x,z,w:w/2+.16,d:d/2+.23});
  }
  for(let i=0;i<23;i++){
    const x=(i-11)*4.5;
    const z=-33-(i%4)*6.4;
    const height=6+(i*17)%20;
    box(city,x,height/2,z,3.8,height,5.3,i%2?'#3a3457':'#393951');
    for(let y=2;y<height;y+=1.65)box(city,x,y,z+2.67,2.35,.10,.035,i%2?'#a05d94':'#697ab4',true);
  }
  for(const [x,z] of [[-5.7,-2],[5.7,-2],[-5.7,-11.6],[5.7,-11.6]]){
    box(city,x,.29,z,1.5,.58,1.45,'#5b506d');
    cone(city,canopy,x,.95,z,.61,.70,.62,'#516f72');
    box(city,x,.53,z+.74,1.3,.047,.04,'#a37fbb',true);
    cityObstacles.push({x,z,w:.83,d:.83});
  }

  const orchard = new T.Scene();
  orchard.background = new T.Color('#ecbb92');
  orchard.fog = new T.FogExp2('#dec09c',.017);
  orchard.add(new T.HemisphereLight('#fff0cc','#78916a',2.15));
  const orchardSun = new T.DirectionalLight('#ffd199',2.2);
  orchardSun.position.set(-10,16,-9);
  orchard.add(orchardSun);
  const grass=terrainTexture('#628553',['#73935a','#658a58','#83a465','#53774c'],[16,16]);
  const meadow=new T.Mesh(new T.PlaneGeometry(100,100),new T.MeshStandardMaterial({map:grass,roughness:1}));
  meadow.rotation.x=-Math.PI/2;
  meadow.position.set(0,-.03,-7);
  orchard.add(meadow);
  box(orchard,0,-.022,-4,3.05,.025,41,'#bc9b69');
  box(orchard,0,-.023,-6,38,.025,1.5,'#b79969');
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
  for(let i=0;i<13;i++)tree((i-6)*4,-24-(i%3)*4,3.2+(i%4)*.57,i%3,orchard);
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
  return {city:{scene:city,obstacles:cityObstacles},orchard:{scene:orchard,obstacles:orchardObstacles}};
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
