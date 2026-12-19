export const bounds = { minX: -25, maxX: 25, minZ: -15, maxZ: 18 };
export const farmRoadX = 16;
export const farmSpawn = { x: farmRoadX, z: 7 };
export const farmBuildingYaw = -Math.PI / 2;
export const farmhouse = { x: 21.1, z: -3.8, w: 2.4, d: 2.9 };
export const farmTrailer = { x: 21.1, z: -12.4, w: 2.05, d: 2.16 };
export const stations = {
  well: { x: 13, z: -3.8, reach: 2.4 },
  trailer: { x: farmTrailer.x - 1.08, z: farmTrailer.z - .42, reach: 2.5, frontYaw: farmBuildingYaw },
};
export function withinStationReach(player, station) {
  const dx=player.x-station.x, dz=player.z-station.z;
  return Math.hypot(dx,dz)<=station.reach
    && (station.frontYaw===undefined||dx*Math.sin(station.frontYaw)+dz*Math.cos(station.frontYaw)>=0);
}
export const orchardSeedPack = 4;
export const canTiers = [{ capacity: 6 }, { capacity: 10, cost: 45 }, { capacity: 14, cost: 90 }];
export const botCost = 150;
export const soilCost = 95;
export const sprinklerCost = 50;
export const starterWheatOrder = { units: 2, payout: sprinklerCost };
export function isStarterBed(site, index, orchard = false) {
  return index < 8 && (orchard || site.x > 0);
}
export const bedLowering = .26;
export const bedTop = .65-bedLowering;
export const maxPlayerLift = 1.8;
export const maxDevFlightHeight = 35;
export const bedFootprint = { halfWidth: 1.55, halfDepth: 1.30 };
const innerColumns = [-9.6, -4.1, 4.1, 9.6];
const outerColumns = [-20.6, -15.1, 15.1, 20.6];
const innerRows = [1, -4.8];
const outerRows = [6.8, 12.6];
export const bedSites = [
  ...innerRows.flatMap(z => innerColumns.map(x => ({ x, z }))),
  ...outerRows.flatMap(z => innerColumns.map(x => ({ x, z }))),
  ...[...innerRows, ...outerRows].flatMap(z => outerColumns.map(x => ({ x, z }))),
  ...innerColumns.map(x=>({x,z:-10.6})),
];
export const expansionCost = 100;
export const farmhandLimit = 10;
export const farmhandHireCost = 500;
export const farmhandWage = 15;
export const farmDayMs = 5 * 60 * 1000;
export const seasonDays = 3;
export const yearDays = seasonDays * 4;
const seasons = ['Spring', 'Summer', 'Autumn', 'Winter'];
const seasonMs = seasonDays * farmDayMs;
const yearMs = yearDays * farmDayMs;
const winterStart = 3 * seasonMs;

export function farmSeason(start, now) {
  const elapsed = Math.max(0, now - start);
  const inYear = elapsed % yearMs;
  const index = Math.floor(inYear / seasonMs);
  const inSeason = inYear % seasonMs;
  return {
    name: seasons[index],
    day: Math.floor(inSeason / farmDayMs) + 1,
    year: Math.floor(elapsed / yearMs) + 1,
    winter: index === 3,
    snow: index === 3 ? Math.min(1,inSeason / (.8 * farmDayMs))
      : index === 0 && elapsed >= yearMs ? Math.max(0,1-inSeason / (.45 * farmDayMs)) : 0,
  };
}

// Crop deadlines run on a clock that excludes every winter.
export function cropTime(start, now) {
  const elapsed = Math.max(0,now-start);
  return start + Math.floor(elapsed/yearMs)*winterStart + Math.min(elapsed%yearMs,winterStart);
}
export const farmhandWalkSpeed = 2.2;

export const worldGrid = { columns: 5, rows: 5, tileSize: 60 };
const halfWorld = worldGrid.tileSize * worldGrid.columns / 2;
const halfTile = worldGrid.tileSize / 2;
export const worldOffsets = {
  farm: { x: -farmRoadX, z: -120 },
  city: { x: 0, z: 0 },
  orchard: { x: 0, z: 107 },
};
export const worldBounds = { minX: -halfWorld, maxX: halfWorld, minZ: -halfWorld, maxZ: halfWorld };
export function worldCell(x,z) {
  const column=Math.max(0,Math.min(worldGrid.columns-1,Math.floor((x-worldBounds.minX)/worldGrid.tileSize)));
  const row=Math.max(0,Math.min(worldGrid.rows-1,Math.floor((z-worldBounds.minZ)/worldGrid.tileSize)));
  return String.fromCharCode(65+column)+(row+1);
}
export function worldArea(x,z) {
  if(z < -3*halfTile)return 'farm';
  if(Math.abs(x)<=halfTile&&z>=-halfTile&&z<halfTile)return 'city';
  return 'orchard';
}

const levelGround = [
  [-43,13,-139,-101], // Homestead and its buildable land
  [-53,53,-30,43], // Streets and buildings
  [-24,24,84,152], // Orchard, supply stations, and beetle trail
];
const terrainFeatures = [
  [-70,-101,26,27,12], [53,-103,24,29,13], [-59,-46,22,28,9], [51,-48,27,28,12],
  [-75,23,29,34,10], [82,21,30,33,11], [-62,106,25,29,13], [57,106,23,25,10],
  [9,-70,17,17,5], [1,-48,17,10,-2.7], [-10,64,18,16,5.2], [1,48,16,9,-2.6],
];
export function terrainHeight(x,z) {
  let blend=1;
  for(const [minX,maxX,minZ,maxZ] of levelGround){
    const distance=Math.hypot(Math.max(minX-x,0,x-maxX),Math.max(minZ-z,0,z-maxZ));
    const t=Math.min(1,distance/16);
    blend=Math.min(blend,t*t*(3-2*t));
  }
  if(blend===0)return 0;
  let height=1.35*Math.sin(x*.07+z*.045)+1.2*Math.cos(z*.061-x*.039);
  for(const [cx,cz,rx,rz,amount] of terrainFeatures){
    height+=amount*Math.exp(-(((x-cx)/rx)**2+((z-cz)/rz)**2));
  }
  return height*blend*.65;
}

export const areas = {
  farm: { name: 'Homestead', bounds },
  city: { name: 'Neon City', bounds: { minX: -30, maxX: 30, minZ: -30, maxZ: 30 } },
  orchard: { name: 'Sunridge Orchard', bounds: { minX: -20, maxX: 20, minZ: -21, maxZ: 43 } },
};

export const monsangoBuilding={x:11.1,z:-16.4,width:9.6,depth:8.5};
export const bulkSeedCount=10;
export const bulkSeedSizes=[10,100,1000];
export function bulkSeedPrice(crop,units=bulkSeedCount){
  return Math.round(crop.seedCost*units*.8);
}
export const exchangeBuilding = { x: 10.3, z: 5.4, width: 8.1, depth: 8 };
export const storefrontDoorColumn = .10;
export const farmerHqBuilding = { x: -9.7, z: 6, width: 7.1, depth: 8 };
export const farmerHqName = "Farmer's HQ";
function streetDoor({x,z,width,depth}){
  const facing=-Math.sign(x);
  return {
    x:x+facing*(width/2+.20),
    z:z-facing*depth*storefrontDoorColumn,
    yaw:facing*Math.PI/2,
    width:depth*.163,
    reach:3,
  };
}
export const exchangeDoor = streetDoor(exchangeBuilding);
export const loadingDock = {
  pay:40,
  desk:{ x:5.4, z:14.4, reach:2.6, yaw:0, width:1.5, height:1.7, centerY:.85, depth:.8 },
  crates:[8.2,11.4,14.6,17.8].map(x=>({x,z:11.3,reach:2.35,yaw:0,width:1.2,height:1,centerY:.5,depth:1.05})),
  bays:[
    {label:'Grain',color:'#e8b65b'},
    {label:'Produce',color:'#85c984'},
    {label:'Textiles',color:'#d9a3ee'},
    {label:'Supplies',color:'#81c9ed'},
  ].map((bay,index)=>({...bay,x:8.2+index*3.2,z:17.5,reach:2.65,yaw:Math.PI,width:1.75,height:2.1,centerY:1.08,depth:.25})),
};
export function winterMarket(start,now){
  const season=farmSeason(start,now);
  const hour=Math.floor(Math.max(0,now-start)*24/farmDayMs)%24;
  const open=season.winter&&season.day===1&&hour>=18;
  return {year:season.year,open,late:hour>=21,forecast:season.name==='Autumn'&&season.day===3};
}
export const marketStalls={
  baker:{x:7,z:8,label:'Winter Bakery',color:'#edb469',pay:80},
  noodles:{x:17,z:8,label:'Noodle Stall',color:'#eb8598',pay:105},
};
export const cityStations = {
  ...Object.fromEntries(Object.entries(marketStalls).map(([key,stall])=>[key,{...stall,reach:2.8,width:2.6,height:2,depth:1.1,yaw:0}])) ,
  monsango:streetDoor(monsangoBuilding),
  exchange:exchangeDoor,
  farmerHq:streetDoor(farmerHqBuilding),
  dockDesk:loadingDock.desk,
  ...Object.fromEntries(loadingDock.crates.map((spot,index)=>['dockCrate'+index,spot])),
  ...Object.fromEntries(loadingDock.bays.map((spot,index)=>['dockBay'+index,spot])),
};
export const exchangeLots = [100, 1000, 10000];
export const marketIntervalMs = 45000;

export const orchardCrops = [
  { name: 'Apples', seedName: 'Apple', color: '#ff756b', growthHours: 10, price: 32, seedCost: 18, icon: 'apples' },
  { name: 'Oranges', seedName: 'Orange', color: '#ffb45a', growthHours: 12, price: 39, seedCost: 22, icon: 'oranges' },
  { name: 'Pears', seedName: 'Pear', color: '#c7df75', growthHours: 14, price: 46, seedCost: 26, icon: 'pears' },
  { name: 'Figs', seedName: 'Fig', color: '#d3a0ed', growthHours: 16, price: 54, seedCost: 30, icon: 'figs' },
];
export function cropInventories(land){
  return [land,...(land.structures??[]).filter(item=>storageSpecs[item.kind])];
}
export function availableCropStock(land,crop){
  return cropInventories(land).reduce((total,inventory)=>total+inventory.stock[crop],0);
}
function inventoryValue(land,crops){
  const inventories=cropInventories(land);
  const carried=(land.farmhands??[]).reduce((total,hand)=>total+(land.prices[hand.carriedCrop]??0),0);
  return carried+inventories.reduce((total,inventory)=>total+crops.reduce((value,crop,i)=>
    value+inventory.seeds[i]*crop.seedCost*.25+inventory.stock[i]*land.prices[i],0),0);
}

export function crewNetWorth(state){
  const exchangeValue=state.exchange?.positions.reduce((total,position,i)=>{
    const price=state.exchange.quotes[i]??0;
    const future=position.future;
    const equity=future?future.margin+future.side*(price*future.units-future.entryValue):0;
    return total+position.shares*price+equity;
  },0)??0;
  return state.credits+exchangeValue+inventoryValue(state,state.crops)
    +(state.orchard?inventoryValue(state.orchard,orchardCrops):0);
}

export const orchardTrail = {
  startZ: 15,
  nest: { x: 0, z: 26 },
  cache: { x: -2, z: 24, reach: 2.4 },
  appleSeeds: 4,
  orangeSeeds: 4,
};
export const orchardDryMultiplier = 1.5;
export function orchardDryWeather(start, now) {
  const hour = ((Math.max(0, now - start) % farmDayMs) / farmDayMs) * 24;
  return hour >= 12 && hour < 18 && !farmSeason(start, now).winter;
}
export function orchardCropHandlesDryWeather(crop) {
  return crop === 1 || crop === 3;
}

export const orchardSites = [3,-3,-10,-17].flatMap(z=>
  [-10,-4.8,4.8,10].map(x=>({x,z}))
);
export const orchardStations = {
  well: { x: -5.7, z: 10, reach: 2.4 },
  trailer: { x: 6.8, z: 9.4, reach: 2.5 },
};

export const shotgunCost = 120;
export const shellPack = 6;
export const shellPackCost = 24;
export const playerMaxHealth = 100;
export const insectTypes = {
  beetle: { health:10, height:.76 },
  flyer: { health:5, height:4.35 },
  mantis: { health:10, height:1.22 },
};
export const venomFlightMs = 720;
export const venomEffectMs = 500;
export const raidWarningMs = 15000;
export function insectPosition(insect, now) {
  const t = Math.min(1, Math.max(0, (now - insect.leavesAt) / (insect.arrivesAt - insect.leavesAt)));
  return {
    x: insect.fromX + (insect.toX - insect.fromX) * t,
    z: insect.fromZ + (insect.toZ - insect.fromZ) * t,
    y: (insectTypes[insect.kind]??insectTypes.beetle).height,
  };
}

export function aimedInsect(insects, player, aim, now, range, radius, reach = Infinity) {
  if (!Number.isFinite(aim.yaw) || !Number.isFinite(aim.pitch)) return null;
  const horizontal = Math.cos(aim.pitch);
  const direction = [-Math.sin(aim.yaw)*horizontal, Math.sin(aim.pitch), -Math.cos(aim.yaw)*horizontal];
  let nearest = null;
  let best = range;
  for (const insect of insects) {
    if (now < insect.leavesAt) continue;
    const location = insectPosition(insect, now);
    const dx = location.x-player.x, dz = location.z-player.z;
    const offset=worldOffsets[player.area];
    const rise=offset?terrainHeight(location.x+offset.x,location.z+offset.z)
      -terrainHeight(player.x+offset.x,player.z+offset.z):0;
    const dy = location.y+rise-(1.68+(player.y ?? 0));
    const along = dx*direction[0]+dy*direction[1]+dz*direction[2];
    if (Math.hypot(dx,dy,dz) > reach || along < 0 || along >= best) continue;
    if (Math.hypot(dx-along*direction[0],dy-along*direction[1],dz-along*direction[2])>radius) continue;
    nearest = insect;
    best = along;
  }
  return nearest;
}

export function hoeTarget(insects, player, aim, now) {
  return aimedInsect(insects.filter(insect=>insect.kind!=='flyer'), player, aim, now, 2.6, .65, 2.6);
}

export const defenses = {
  fence: { name: 'Electric fence', cost: 85, halfWidth: 1.55, halfDepth: .22, description: 'Slows insects that pass near the fence.' },
  mist: { name: 'Pesticide cannon', cost: 240, halfWidth: .64, halfDepth: .64, description: 'Repels insects within 4.8 m, then recharges.' },
};
export function defenseFootprint(defense, turned) {
  const {halfWidth,halfDepth}=defenses[defense];
  return turned?{halfWidth:halfDepth,halfDepth:halfWidth}:{halfWidth,halfDepth};
}
export const crateCost = 40;
export const crateCapacity = 48;
export const crateFootprint = { halfWidth: .57, halfDepth: .47 };
export const crateReach = 2.8;
export const contractHubFootprint = { halfWidth:3.15, halfDepth:3.35 };
export const contractPodFlightMs = 3400;
export function contractHubAccess(hub){
  return {x:hub.x-2.9,z:hub.z-1.6,reach:3,frontYaw:-Math.PI/2};
}
export const farmShed = { x: farmRoadX + 3.7, z: 1.8 };
export const shedFootprint = { halfWidth: 1.55, halfDepth: 1.85 };
export const storageSpecs = {
  crate: { label:'Storage crate', capacity:crateCapacity, footprint:crateFootprint },
  shed: { label:'Storage shed', capacity:10000, footprint:shedFootprint },
};
export function storageAccess(storage) {
  if(storage.kind==='shed')return { x:storage.x-shedFootprint.halfWidth, z:storage.z, reach:2.6, frontYaw:-Math.PI/2 };
  return { x:storage.x, z:storage.z, reach:crateReach };
}
export function structureFootprint(item) {
  if(item.kind==='contractHub')return contractHubFootprint;
  if(storageSpecs[item.kind])return storageSpecs[item.kind].footprint;
  return item.defense ? defenseFootprint(item.defense,item.turned) : bedFootprint;
}
export function crateLoad(crate) {
  return [...crate.seeds,...crate.stock].reduce((sum,count)=>sum+count,0);
}
export const mistCannonOffset = { x: 1.16, z: .78 };
export const mistEffectMs = 900;

// Ground structures share these placement rules on the client and server.
export const placementReach = 5;
const orchardTrees = [-17,-14,14,17].flatMap(x=>
  [-16,-10,-1,5].map(z=>({x,z,w:.5,d:.5}))
);
export const farmRoads = {
  farm: [
    {x:farmRoadX,z:.25,w:1.7,d:17.75}, {x:20.25,z:-8.4,w:4.25,d:1.05},
  ],
  orchard: [
    {x:0,z:-1.5,w:1.525,d:19.5}, {x:0,z:-6,w:19,d:.75},
    {x:0,z:50,w:1.5,d:15}, {x:4.5,z:35,w:6,d:1.5},
    {x:9,z:26.5,w:1.5,d:8.5}, {x:4.5,z:18,w:6,d:1.5},
  ],
};
const placementBlockers = {
  farm: [
    farmhouse, {...farmTrailer,x:farmTrailer.x-.9},
    {x:stations.well.x,z:stations.well.z,w:1.25,d:1.25},
    {x:-13,z:-10,w:.8,d:.8}, {x:10,z:-16,w:.8,d:.8},
  ],
  orchard: [
    {x:7.22,z:9.22,w:2.16,d:2.06},
    {x:orchardStations.well.x,z:orchardStations.well.z,w:1.25,d:1.25},
    {x:-19.5,z:-4,w:.2,d:15}, {x:19.5,z:-4,w:.2,d:15},
    ...orchardTrees,
    ...[[-3.4,8],[3.5,8],[-3.4,-5],[3.5,-5]].map(([x,z])=>({x,z,w:.43,d:.43})),
  ],
};

export function placementIssue(area, point, footprint, player, placed, peers, ignoreIndex = -1) {
  const limits = areas[area]?.bounds;
  if (!placementBlockers[area] || !Number.isFinite(point?.x) || !Number.isFinite(point?.z)) return 'Aim at open farmland.';
  const {x,z} = point;
  const {halfWidth:w,halfDepth:d} = footprint;
  if (Math.hypot(x-player.x,z-player.z)>placementReach+.001) return 'Move closer to the placement.';
  if (x-w<limits.minX || x+w>limits.maxX || z-d<limits.minZ || z+d>limits.maxZ) return 'Stay inside the farm boundary.';
  const overlaps = (other, width, depth, gap) =>
    Math.abs(x-other.x)<w+width+gap && Math.abs(z-other.z)<d+depth+gap;
  if (area==='orchard' && z+d>orchardTrail.startZ) return 'Keep the orchard trail clear.';
  if (farmRoads[area].some(road=>overlaps(road,road.w,road.d,0))) return 'Keep roads clear.';
  if (placementBlockers[area].some(o=>overlaps(o,o.w,o.d,.05))) return 'Keep buildings and scenery clear.';
  const occupied = placed.some((item,i)=>{
    if (!item || i===ignoreIndex) return false;
    const other = structureFootprint(item);
    const touchingBeds=footprint===bedFootprint&&item.kind===undefined&&item.defense===undefined;
    const gap = touchingBeds ? -.000001 : point.defense==='fence'&&item.defense==='fence' ? -.000001 : .08;
    return overlaps(item,other.halfWidth,other.halfDepth,gap);
  });
  if (occupied) return 'Structures are too close together.';
  if (overlaps(player,0,0,.25)||peers.some(peer=>peer.area===area&&overlaps(peer,0,0,.25))) return 'Clear the placement area.';
  return '';
}

export const contractTiers=[
  {name:'Local',multiplier:1,cost:0},
  {name:'Regional',multiplier:3,cost:500},
  {name:'Commercial',multiplier:10,cost:2000},
  {name:'Industrial',multiplier:30,cost:8000},
];

export const shedTiers=[
  {capacity:10000,cost:0},
  {capacity:25000,cost:1500},
  {capacity:50000,cost:4000},
  {capacity:100000,cost:10000},
];
export function storageCapacity(container){
  return container?.kind==='shed'
    ?shedTiers[container.storageTier??0].capacity
    :storageSpecs[container?.kind]?.capacity??0;
}
