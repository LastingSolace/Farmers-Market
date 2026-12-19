import {manageCrew,tickSpecialists} from './crew.mjs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tickRaid, fireShot, swingHoe, startRaid, healPlayers, tickTrailBeetle } from './raids.mjs';
import { createExchange, tickExchange, tradeExchange } from './exchange.mjs';
import { storageCapacity, shedTiers, contractTiers, bulkSeedPrice, bulkSeedCount, bulkSeedSizes, areas, cityStations, winterMarket, marketStalls, loadingDock, worldArea, worldBounds, worldOffsets, stations, farmSpawn, withinStationReach, orchardSeedPack, canTiers, botCost, soilCost, sprinklerCost, starterWheatOrder, bedSites, isStarterBed, expansionCost, playerMaxHealth, maxPlayerLift, maxDevFlightHeight, bedFootprint, farmhandLimit, farmhandHireCost, farmhandWage, farmDayMs, cropTime, farmSeason, farmhandWalkSpeed, marketIntervalMs, orchardCrops, orchardTrail, orchardDryWeather, orchardDryMultiplier, orchardCropHandlesDryWeather, orchardSites, orchardStations, placementIssue, shotgunCost, shellPack, shellPackCost, defenses, defenseFootprint, crateCost, farmRoadX, farmShed, contractHubFootprint, contractHubAccess, contractPodFlightMs, cropInventories, availableCropStock, storageSpecs, storageAccess, crateFootprint, crateLoad } from './public/farm-config.js';

const crops = [
  { name: 'Wheat', color: '#f2c969', growthHours: 5, price: 18, seedCost: 5 },
  { name: 'Carrots', seedName: 'Carrot', color: '#fe9569', growthHours: 7, price: 24, seedCost: 8 },
  { name: 'Tomatoes', seedName: 'Tomato', color: '#ff6b8f', growthHours: 9, price: 31, seedCost: 12 },
  { name: 'Cotton', color: '#d7bcff', growthHours: 12, price: 39, seedCost: 20 },
];
function newPlot(site) {
  return { ...site, crop: null, ready: 0, watered: false, auto: null, tilled: false, sprinkler: false, defenses: {} };
}
const lands = {
  farm: { sites: bedSites, stations, crops, perennial: false },
  orchard: { sites: orchardSites, stations: orchardStations, crops: orchardCrops, perennial: true },
};
function newLand(sites, seeds, orchard = false) {
  return {
    plots: sites.map((site, i) => isStarterBed(site, i, orchard) ? newPlot(site) : null),
    seeds, stock: [0,0,0,0], kits: 0, sprinklers: 0, enrichedSoil: false, farmhands: [], defenseKits: { fence: 0, mist: 0 }, structures: [], raid: { insects: [], damage: 0 },
  };
}
const rooms = new Map();
const devTools = process.env.NEON_DEV_TOOLS === '1';
const saveDirectory=process.env.NEON_SAVE_DIR
  ? resolve(process.env.NEON_SAVE_DIR)
  : fileURLToPath(new URL('./.saves/',import.meta.url));
mkdirSync(saveDirectory,{recursive:true});
const lastSaved=new WeakMap();
function roomPath(code){
  return resolve(saveDirectory,code+'.json');
}
function findRoom(code){
  if(rooms.has(code))return rooms.get(code);
  try{
    const room=JSON.parse(readFileSync(roomPath(code),'utf8'));
    rooms.set(code,room);
    return room;
  }catch(error){
    if(error.code!=='ENOENT')throw error;
    return null;
  }
}
function saveRoom(code,room,now){
  const path=roomPath(code);
  writeFileSync(path+'.tmp',JSON.stringify(room),{mode:0o600});
  renameSync(path+'.tmp',path);
  lastSaved.set(room,now);
}
function getRoom(code) {
  const saved=findRoom(code);
  if(saved)return saved;
  rooms.set(code, {
    ...newLand(bedSites, [10,0,0,0]), start: Date.now(), credits: 25, lesson: 0, shotgun: false, shells: 0,
    orchard: newLand(orchardSites, [0,0,0,0], true),
    exchange: createExchange(crops), players: {},
  });
  return rooms.get(code);
}
function price(base, crop, tick) {
  return base + Math.round(7 * Math.sin(tick * 1.37 + crop * 2.1));
}
function tickLand(room, land, config, now) {
  const growingNow = cropTime(room.start,now);
  const dryWind=config.perennial&&orchardDryWeather(room.start,now);
  for (const plot of land.plots) {
    if (!plot) continue;
    if (plot.auto !== null) {
      if (plot.crop !== null && plot.ready && growingNow >= plot.ready) harvest(land, config, plot);
      if (plot.crop === null && land.seeds[plot.auto] > 0) {
        land.seeds[plot.auto] -= 1;
        plot.crop = plot.auto;
        plot.tilled = true;
      }
    }
    if (plot.crop === null) continue;
    const irrigated = plot.auto !== null || plot.sprinkler;
    if (!plot.ready) startGrowth(land, config, plot, growingNow, irrigated, dryWind);
    else if (irrigated) waterCrop(plot, growingNow);
  }
  const reserved = new Set(land.farmhands
    .filter(hand => now < hand.nextStep && hand.targetIndex !== null)
    .map(hand => hand.targetIndex));
  for (const hand of land.farmhands) workFarmhand(room, land, config, hand, reserved, now);
}
const contractHour = farmDayMs / 24;
function refillContractOffers(board, now, tier=0) {
  const scale=contractTiers[tier].multiplier;
  board.offers=crops.map((crop,index)=>{
    const units=(4+2*Math.floor(Math.random()*3))*scale;
    return {
      id:now*10+index, crop:index, units,
      reward:units*(crop.price+14),
      hours:24+index*4+(units/scale-4)*3+Math.ceil(Math.log2(scale))*12,
    };
  });
}

function tickContracts(room, now) {
  const board=room.contractBoard??={offer:null,offers:[]};
  const order=board.offer;
  if(order&&!order.accepted)board.offer=null;
  if(order?.accepted&&cropTime(room.start,now)>=order.deadline){
    board.last={crop:order.crop,result:'expired'};
    board.pod={phase:'launch',at:now};
    board.offer=null;
  }
  if(!board.offer&&!board.offers?.length)refillContractOffers(board,now,room.contractTier??0);
}

function consumeContractStock(room,crop,units){
  if(availableCropStock(room,crop)<units)return false;
  for(const inventory of cropInventories(room)){
    const count=Math.min(units,inventory.stock[crop]);
    inventory.stock[crop]-=count;
    units-=count;
    if(!units)break;
  }
  return true;
}

function handleCropContract(room, player, type, id, now) {
  const hub=room.structures.find(structure=>structure.kind==='contractHub');
  const atHq=player.area==='city'&&withinStationReach(player,cityStations.farmerHq)&&player.y<=1.25;
  const atHub=player.area==='farm'&&hub&&near(player,contractHubAccess(hub))&&player.y<=1.25;
  if(!atHq&&!atHub){
    return "Visit the Homestead contract hub or Farmer's HQ.";
  }
  const board = room.contractBoard;
  const clock=cropTime(room.start,now);
  if(type==='acceptCropContract'){
    if(board.offer)return 'Finish or let your active contract expire first.';
    const selected=board.offers.find(offer=>offer.id===id);
    if(!selected)return 'That crop contract is no longer available.';
    const order=board.offer={...selected,accepted:true,deadline:clock+selected.hours*contractHour};
    board.offers=[];
    const previousLaunchAt=board.pod?.phase==='launch'&&now<board.pod.at+contractPodFlightMs?board.pod.at:null;
    board.pod={phase:'landing',at:previousLaunchAt===null?now:previousLaunchAt+contractPodFlightMs,previousLaunchAt};
    return 'Contract accepted. Harvest ' + order.units + ' ' + crops[order.crop].name.toLowerCase() + ' at the Homestead.';
  }
  if(!atHub)return 'Deliver crops to the cargo pod at the Homestead contract hub.';
  const order=board.offer;
  if(!order||order.id!==id||clock>=order.deadline)return 'That crop contract is no longer available.';
  if(board.pod?.phase==='landing'&&now<board.pod.at+contractPodFlightMs)return 'Wait for the cargo pod to land.';
  if(player.courierCargo?.id===order.id){
    player.courierCargo=null;
  }else{
    if(room.stock[order.crop]<order.units)return 'Bring '+order.units+' crops in crew inventory to the cargo pod.';
    room.stock[order.crop]-=order.units;
  }
  room.credits += order.reward;
  board.last = { crop: order.crop, result: 'delivered', reward: order.reward };
  board.pod = { phase:'launch', at:now };
  board.offer = null;
  refillContractOffers(board,now,room.contractTier??0);
  return 'Contract fulfilled. Earned ' + order.reward + ' CR.';
}

function placeFarmShed(room) {
  const existing=room.structures.find(structure=>structure.kind==='shed');
  const previousSite={x:27,z:1.8};
  if(existing&&(existing.x!==previousSite.x||existing.z!==previousSite.z))return;
  const placed=[...room.plots,...room.structures.filter(structure=>structure!==existing)];
  const roadside=[farmShed.z,6,10.2,14.4].map(z=>({x:farmShed.x,z}));
  const site=roadside.find(point=>!placementIssue('farm',point,storageSpecs.shed.footprint,{x:farmRoadX,z:point.z},placed,[]));
  if(existing){
    if(site)Object.assign(existing,site);
  }else{
    room.structures.push({kind:'shed', ...(site??previousSite), seeds:[0,0,0,0], stock:[0,0,0,0]});
  }
}
function placeContractHub(room) {
  if(room.structures.some(structure=>structure.kind==='contractHub'))return;
  const shed=room.structures.find(structure=>structure.kind==='shed');
  const placed=[...room.plots,...room.structures];
  const sites=[shed.z+5.5,shed.z-5.5,6,10,14].map(z=>({x:farmRoadX+5.5,z}));
  const site=sites.find(point=>!placementIssue('farm',point,contractHubFootprint,{x:point.x-4,z:point.z},placed,[]));
  room.structures.push({kind:'contractHub',...(site??{x:28.3,z:shed.z<10?shed.z+5.5:shed.z-5.5})});
}
function tickCourier(room,now){
  const courier=room.specialists?.courier;
  if(!courier)return;
  const order=room.contractBoard?.offer;
  if(courier.cargo&&courier.cargo.id!==order?.id){
    room.stock[courier.cargo.crop]+=courier.cargo.units;
    courier.cargo=null;
  }
  const dt=Math.min(1,Math.max(0,(now-(courier.lastStep??now))/1000));
  courier.lastStep=now;
  if(!courier.enabled||courier.waitingForWages)return;
  const shed=room.structures.find(s=>s.kind==='shed');
  const hub=room.structures.find(s=>s.kind==='contractHub');
  if(!shed||!hub||!order)return;
  const source=storageAccess(shed),destination=contractHubAccess(hub);
  courier.x??=source.x;courier.z??=source.z;
  const target=courier.cargo?destination:source;
  const dx=target.x-courier.x,dz=target.z-courier.z,distance=Math.hypot(dx,dz);
  if(distance>.15){
    const step=Math.min(distance,dt*farmhandWalkSpeed);
    courier.x+=dx/distance*step;courier.z+=dz/distance*step;
    courier.yaw=Math.atan2(dx,dz);
    return;
  }
  if(!courier.cargo){
    if(shed.stock[order.crop]<order.units)return;
    shed.stock[order.crop]-=order.units;
    courier.cargo={id:order.id,crop:order.crop,units:order.units};
    return;
  }
  const runner={area:'farm',x:courier.x,z:courier.z,y:0,courierCargo:courier.cargo};
  const message=handleCropContract(room,runner,'deliverCropContract',order.id,now);
  if(message.startsWith('Contract fulfilled.'))courier.cargo=null;
}
function tickRoom(room, now) {
  while(room.plots.length<bedSites.length)room.plots.push(null);
  room.tractor??={x:worldOffsets.farm.x+farmSpawn.x-4,z:worldOffsets.farm.z+farmSpawn.z+5,yaw:0,rider:null};
  if(room.tractor.rider&&(!room.players[room.tractor.rider]||now-room.players[room.tractor.rider].seen>10000)){
    const rider=room.players[room.tractor.rider];
    if(rider)rider.onTractor=false;
    room.tractor.rider=null;
  }
  placeFarmShed(room);
  placeContractHub(room);
  const tick = Math.floor((now - room.start) / marketIntervalMs);
  room.prices = crops.map((crop, i) => price(crop.price, i, tick));
  room.orchard.prices = orchardCrops.map((crop, i) => price(crop.price, i, tick));
  tickExchange(room, crops, tick, marketIntervalMs, now);
  tickSpecialists(room,crops,now);
  tickContracts(room, now);
  tickCourier(room,now);
  tickLand(room, room, lands.farm, now);
  tickLand(room, room.orchard, lands.orchard, now);
  tickRaid(room, room, 'farm', now);
  tickRaid(room, room.orchard, 'orchard', now);
  tickTrailBeetle(room, now);
  healPlayers(room,now);

}
const wellStop = config => ({ x: config.stations.well.x, z: config.stations.well.z + 1.8 });
const farmhandTasks = [
  { name: 'Harvesting', tool: 'harvest', allowed: (plot, now) => plot.crop !== null && plot.ready > 0 && plot.ready <= now },
  { name: 'Planting', tool: 'plant', allowed: (plot, now, crop) => plot.crop === null && plot.tilled && crop !== -1 },
  { name: 'Tilling', tool: 'harvest', allowed: plot => plot.crop === null && !plot.tilled },
  { name: 'Watering', tool: 'water', allowed: (plot, now, crop, hand) => plot.crop !== null && !plot.watered && plot.ready > now && hand.water > 0 },
];

function walkFarmhand(hand, target, distance, aisleX=0) {
  const sameAisle = hand.z === target.z;
  // Farmhands follow the center aisle between rows and ignore structure collision.
  const axis = sameAisle || hand.x !== aisleX ? 'x' : 'z';
  const goal = sameAisle ? target.x : axis === 'x' ? aisleX : target.z;
  const delta = goal - hand[axis];
  const travel = Math.min(Math.abs(delta), distance);
  if (travel) {
    hand.yaw = axis === 'x' ? Math.sign(delta) * Math.PI / 2 : delta > 0 ? 0 : Math.PI;
    hand[axis] = travel === Math.abs(delta) ? goal : hand[axis] + Math.sign(delta) * travel;
  }
  return hand.x === target.x && hand.z === target.z;
}

function deliverFarmhandCrop(land, config, hand, distance) {
  const shed=land.structures.find(structure=>structure.kind==='shed');
  if(!shed)return;
  const door=storageAccess(shed);
  const crop=config.crops[hand.carriedCrop].name.toLowerCase();
  hand.task='Carrying '+crop+' to the shed';
  if(!walkFarmhand(hand,{x:door.x-.75,z:door.z},distance,farmRoadX))return;
  if(crateLoad(shed)>=storageCapacity(shed)){
    hand.task='Waiting at full shed';
    return;
  }
  shed.stock[hand.carriedCrop]+=1;
  delete hand.carriedCrop;
  hand.task='Deposited '+crop;
}

function workFarmhand(room, land, config, hand, reserved, now) {
  if (now < hand.nextStep) return;
  const distance = Math.min(1000, now - hand.lastStep) / 1000 * farmhandWalkSpeed;
  hand.lastStep = now;
  hand.nextStep = now + 250;
  hand.targetIndex = null;
  if (now >= hand.nextWage) {
    if (room.credits < farmhandWage) {
      hand.task = 'Waiting for wages';
      return;
    }
    room.credits -= farmhandWage;
    hand.nextWage = now + farmDayMs;
  }
  if(hand.carriedCrop!=null){
    deliverFarmhandCrop(land,config,hand,distance);
    return;
  }
  const shed = land.structures.find(structure => structure.kind === 'shed') ?? null;
  const crop = (hand.plantPriority ?? [0,1,2,3]).find(index=>shed?.seeds[index]>0) ?? -1;
  const growingNow = cropTime(room.start,now);
  for (const task of farmhandTasks) {
    let nearest = null;
    let shortest = Infinity;
    for (const [index, plot] of land.plots.entries()) {
      if (!plot || reserved.has(index) || plot.auto !== null || !task.allowed(plot, growingNow, crop, hand)) continue;
      const {maxZ}=areas[hand.area].bounds;
      const target = { x: plot.x, z: plot.z + 2 <= maxZ ? plot.z + 2 : plot.z - 2 };
      const length = hand.z === target.z ? Math.abs(hand.x - target.x)
        : Math.abs(hand.x) + Math.abs(hand.z - target.z) + Math.abs(target.x);
      if (length >= shortest) continue;
      shortest = length;
      nearest = { index, target };
    }
    if (!nearest) continue;
    hand.task = task.name;
    hand.targetIndex = nearest.index;
    reserved.add(nearest.index);
    if (walkFarmhand(hand, nearest.target, distance)) {
      action(room, hand, { type: 'farm', index: nearest.index, tool: task.tool, crop }, now, shed);
      hand.targetIndex = null;
      hand.nextStep = now + 900;
      hand.lastStep = hand.nextStep;
    }
    return;
  }
  const needsSeeds=crop===-1&&land.plots.some(plot=>plot?.tilled&&plot.crop===null&&plot.auto===null);
  hand.task=needsSeeds?(shed?'Waiting for shed seeds':'Waiting for a storage shed'):'Idle';
  if (hand.water < canTiers[hand.canTier].capacity) {
    hand.task = 'Refilling at the well';
    if (walkFarmhand(hand, wellStop(config), distance)) {
      action(room, hand, { type: 'refill' }, now);
      hand.nextStep = now + 900;
      hand.lastStep = hand.nextStep;
    }
  }
}

function advance(room, step) {
  if (room.lesson === step) room.lesson += 1;
}
function startGrowth(land, config, plot, now, watered = false, dryWind = false) {
  const hours = config.crops[plot.crop].growthHours;
  plot.watered = watered;
  plot.growthTime = hours * farmDayMs / 24 * (land.enrichedSoil ? .8 : 1) * (watered ? 1 : 2);
  plot.dryWindPenalty = !watered && dryWind && !orchardCropHandlesDryWeather(plot.crop);
  if (plot.dryWindPenalty) plot.growthTime *= orchardDryMultiplier;
  plot.ready = now + plot.growthTime;
}
function waterCrop(plot, now) {
  if (plot.watered || plot.ready <= now) return;
  plot.watered = true;
  const divisor = 2 * (plot.dryWindPenalty ? orchardDryMultiplier : 1);
  plot.dryWindPenalty = false;
  plot.growthTime /= divisor;
  plot.ready = now + (plot.ready - now) / divisor;
}
function harvest(land, config, plot, carrier) {
  if(carrier)carrier.carriedCrop=plot.crop;
  else land.stock[plot.crop] += 1;
  if (config.perennial) plot.established = true;
  else {
    plot.crop = null;
    plot.tilled = false;
  }
  plot.ready = 0;
  plot.watered = false;
}
function near(player, station) {
  return withinStationReach(player,station);
}
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (now - room.touched > 3600000) rooms.delete(code);
    else tickRoom(room, now);
  }
}, 1000).unref();

function movePlayer(player, body) {
  const offset=worldOffsets[player.area];
  const x=Math.max(worldBounds.minX,Math.min(worldBounds.maxX,body.x+offset.x));
  const z=Math.max(worldBounds.minZ,Math.min(worldBounds.maxZ,body.z+offset.z));
  player.area=worldArea(x,z);
  player.x=x-worldOffsets[player.area].x;
  player.z=z-worldOffsets[player.area].z;
  player.y=Number.isFinite(body.y)?Math.max(0,Math.min(devTools?maxDevFlightHeight:maxPlayerLift,body.y)):0;
}

function consumeBuildKit(room, inventory, key, cost, allowPurchase) {
  if (inventory[key]>0) {
    inventory[key] -= 1;
    return '';
  }
  if (!allowPurchase) return 'No kit available. Select it again in the build wheel to buy one.';
  if (room.credits<cost) return 'Insufficient crew credits.';
  room.credits -= cost;
  return '';
}

function advanceStarterDelivery(room) {
  advance(room, 4);
  if (room.sprinklers || room.plots.some(bed => bed?.sprinkler)) advance(room, 5);
  if (room.plots.some(bed => bed?.sprinkler)) advance(room, 6);
}

function workLoadingDock(room, player, station) {
  if (player.area!=='city' || typeof station!=='string' || !station.startsWith('dock')
    || !Object.hasOwn(cityStations,station) || !near(player,cityStations[station]) || player.y>1.25) {
    return 'Walk up to the loading dock station.';
  }
  const shift=player.dockShift;
  if(station==='dockDesk'){
    if(!shift){
      const order=loadingDock.bays.map((_,index)=>index);
      for(let i=order.length-1;i>0;i--){
        const j=Math.floor(Math.random()*(i+1));
        [order[i],order[j]]=[order[j],order[i]];
      }
      player.dockShift={order,sorted:order.map(()=>false),carried:null};
      return 'Shift started. Carry each crate to its matching bay.';
    }
    if(!shift.sorted.every(Boolean))return 'Sort all four crates before checking in.';
    room.credits+=loadingDock.pay;
    delete player.dockShift;
    return 'Shift complete. Earned '+loadingDock.pay+' CR.';
  }
  if(!shift)return 'Check in at the loading dock desk first.';
  const index=Number(station.at(-1));
  if(station.startsWith('dockCrate')){
    if(shift.carried!==null)return 'Deliver the crate you are carrying first.';
    if(shift.sorted[index])return 'That crate is already sorted.';
    shift.carried=index;
    return 'Picked up '+loadingDock.bays[shift.order[index]].label+'.';
  }
  if(shift.carried===null)return 'Pick up a labeled crate first.';
  const destination=shift.order[shift.carried];
  if(destination!==index)return 'This crate goes to '+loadingDock.bays[destination].label+'.';
  shift.sorted[shift.carried]=true;
  shift.carried=null;
  return shift.sorted.every(Boolean)?'All four crates sorted. Return to the desk for your pay.':'Crate sorted.';
}

function action(room, player, body, now, farmhandShed) {
  let { type } = body;
  const { index, crop } = body;
  const hqHire=type==='hireHqFarmhand';
  if(hqHire){
    if(player.area!=='city'||!withinStationReach(player,cityStations.farmerHq))return "Visit Farmer's HQ.";
    type='hireFarmhand';
  }
  if(type==='rideTractor'){
    const tractor=room.tractor;
    const id=body.id;
    if(tractor.rider===id){tractor.rider=null;player.onTractor=false;return 'Dismounted tractor.';}
    if(tractor.rider)return 'The tractor is already occupied.';
    const offset=worldOffsets[player.area];
    if(Math.hypot(player.x+offset.x-tractor.x,player.z+offset.z-tractor.z)>3.5||player.y>1.25)return 'Walk up to the tractor.';
    tractor.rider=id;player.onTractor=true;player.y=0;
    return 'Tractor mounted · E to dismount';
  }
  if (!type) return '';
  if(type==='fireEmployee'||type==='hireSpecialist'||type==='configureSpecialist')return manageCrew(room,player,body);
  if(type==='upgradeShed'){
    if(player.area!=='city'||!withinStationReach(player,cityStations.farmerHq))return "Visit Farmer's HQ.";
    const shed=room.structures.find(structure=>structure.kind==='shed');
    if(!shed)return 'Build a storage shed first.';
    const tier=(shed.storageTier??0)+1;
    const next=shedTiers[tier];
    if(!next)return 'The storage shed is fully upgraded.';
    if(body.tier!==tier)return 'Review the current shed upgrade.';
    if(room.credits<next.cost)return 'Insufficient crew credits.';
    room.credits-=next.cost;
    shed.storageTier=tier;
    return 'Storage shed expanded to '+next.capacity.toLocaleString()+' items.';
  }
  if(type==='upgradeContracts'){
    if(player.area!=='city'||!withinStationReach(player,cityStations.farmerHq))return "Visit Farmer's HQ.";
    const tier=room.contractTier??0;
    const next=contractTiers[tier+1];
    if(!next)return 'Contract capacity is fully upgraded.';
    if(body.tier!==tier+1)return 'Review the current contract upgrade.';
    if(room.credits<next.cost)return 'Insufficient crew credits.';
    room.credits-=next.cost;
    room.contractTier=tier+1;
    const board=room.contractBoard??={offer:null,offers:[]};
    if(!board.offer)refillContractOffers(board,now,room.contractTier);
    return next.name+' contracts unlocked.';
  }
  if(type==='buyBulkSeeds'){
    if(player.area!=='city'||!withinStationReach(player,cityStations.monsango))return 'Visit the Monsango counter.';
    if(!Number.isInteger(crop)||!crops[crop])return 'Select a seed variety.';
    const units=body.units??bulkSeedCount;
    if(!bulkSeedSizes.includes(units))return 'Choose 10, 100, or 1000 seeds.';
    const cost=bulkSeedPrice(crops[crop],units);
    if(room.credits<cost)return 'Insufficient crew credits.';
    const shed=room.structures.find(structure=>structure.kind==='shed');
    if(!shed)return 'A storage shed is needed for Monsango deliveries.';
    if(crateLoad(shed)+units>storageCapacity(shed))return 'The storage shed needs room for '+units+' seeds.';
    room.credits-=cost;
    shed.seeds[crop]+=units;
    return units+' '+crops[crop].name.toLowerCase()+' seeds delivered to the storage shed.';
  }
  if(type==='marketSale'||type==='marketHaul'){
    const market=winterMarket(room.start,now);
    const key=body.station;
    if(!market.open)return 'The Winter Night Market is closed.';
    if(!Object.hasOwn(marketStalls,key)||player.area!=='city'||!withinStationReach(player,cityStations[key]))return 'Walk up to a market stall.';
    if(type==='marketHaul'){
      if(key==='baker'){
        if(player.marketCrate===market.year)return 'Take your crate to the noodle stall.';
        player.marketCrate=market.year;
        return 'Crate collected. Carry it to the noodle stall.';
      }
      if(player.marketCrate!==market.year)return 'Collect a crate at the bakery first.';
      delete player.marketCrate;
      room.credits+=8;
      return 'Crate delivered · +8 CR';
    }
    if((key==='noodles')!==market.late)return 'This buyer is off shift.';
    room.marketSales??={};
    if(room.marketSales[key]===market.year)return 'This order is filled.';
    if(!consumeContractStock(room,0,4))return 'The buyer needs 4 wheat.';
    room.marketSales[key]=market.year;
    room.credits+=marketStalls[key].pay;
    return 'Wheat delivered · +'+marketStalls[key].pay+' CR';
  }
  if (type==='dockJob')return workLoadingDock(room,player,body.station);
  const area = hqHire?'farm':player.area ?? 'farm';
  const config = lands[area] ?? lands.farm;
  const land = area === 'orchard' ? room.orchard : room;
  const plot = land.plots[index];
  const validCrop = Number.isInteger(crop) && config.crops[crop];
  if(type==='setFarmhandPriority'){
    const hand=Number.isInteger(index)&&area!=='city'?land.farmhands[index]:null;
    const {priority}=body;
    if(!hand||!Array.isArray(priority)||priority.length!==config.crops.length
      ||new Set(priority).size!==priority.length||priority.some(crop=>!Number.isInteger(crop)||!config.crops[crop])){
      return 'Choose a valid farmhand crop order.';
    }
    hand.plantPriority=priority;
    return 'Planting priority updated.';
  }
  if (area === 'city' && [
    'hireFarmhand','refill','buyPlot','movePlot','buildCrate','crateTransfer','seedPack','canUpgrade','botKit','soilUpgrade',
    'sprinklerKit','farm','auto','installSprinkler',
  ].includes(type)) return 'Visit the Homestead or orchard to do that.';
  if (type === 'swingHoe') {
    if (area === 'city') return 'Visit the Homestead or orchard to do that.';
    return swingHoe(land, player, body, now);
  }
  if (type === 'claimTrailCache') {
    if (area !== 'orchard' || !near(player, orchardTrail.cache)) return 'Move closer to the trail cache.';
    if (land.trail?.claimed) return 'Your crew collected this cache.';
    if (!land.trail?.cleared) return 'Defeat the trail beetle to collect the cache.';
    land.trail.claimed = true;
    land.seeds[0] += orchardTrail.appleSeeds;
    land.seeds[1] += orchardTrail.orangeSeeds;
    return 'Trail cache collected · 4 apple seeds and 4 orange seeds.';
  }
  if (type === 'deliverStarterWheat') {
    if (area !== 'farm' || !near(player, stations.trailer)) return 'Deliver the wheat to the Homestead trailer.';
    if (room.starterWheatDelivered) return 'Your crew already filled the starter wheat order.';
    const { units, payout } = starterWheatOrder;
    if (!consumeContractStock(room,0,units)) return 'The starter order needs ' + units + ' wheat in Homestead inventory or storage.';
    room.credits += payout;
    room.starterWheatDelivered = true;
    if (room.lesson === 4) advanceStarterDelivery(room);
    return 'Starter wheat order filled. Earned ' + payout + ' CR. Press B to buy and place a sprinkler.';
  }
  if (type === 'buildCrate') {
    if (room.credits < crateCost) return 'Insufficient crew credits.';
    const crate = { kind:'crate', x:body.placeX, z:body.placeZ, seeds:[0,0,0,0], stock:[0,0,0,0] };
    const peers = Object.values(room.players).filter(peer => now - peer.seen <= 7000);
    const issue = placementIssue(area, crate, crateFootprint, player, [...land.plots,...land.structures], peers);
    if (issue) return issue;
    room.credits -= crateCost;
    land.structures.push(crate);
    return 'Storage crate built.';
  }
  if (type === 'crateTransfer') {
    const crate = land.structures[body.crate];
    const storage = storageSpecs[crate?.kind];
    if (!storage || !near(player, storageAccess(crate))) return 'Move closer to the storage entrance.';
    const label = storage.label.toLowerCase();
    const {category,direction,all} = body;
    if (!validCrop || !['seeds','stock'].includes(category) || !['store','take'].includes(direction)) return 'Select an item to move.';
    if(body.units!==undefined&&(!Number.isSafeInteger(body.units)||body.units<=0))return 'Select a valid stack size.';
    const storing = direction === 'store';
    const source = storing ? land[category] : crate[category];
    const destination = storing ? crate[category] : land[category];
    const space = storing ? storageCapacity(crate)-crateLoad(crate) : Infinity;
    if (!source[crop]) return 'No items to move.';
    if (space <= 0) return storage.label + ' is full.';
    const amount = Math.min(space,source[crop],body.units??(all === true ? source[crop] : 1));
    source[crop] -= amount;
    destination[crop] += amount;
    return storing ? `Stored ${amount} in the ${label}.` : `Took ${amount} from the ${label}.`;
  }
  if (type === 'shootInsect') {
    if (area === 'city') return 'The shotgun is for crop defense on the farm.';
    return fireShot(room, land, player, body, now);
  }
  if (type === 'buyDefense' || type === 'installDefense') {
    if (area === 'city') return 'Visit the Homestead or orchard to do that.';
    const key = body.defense;
    if (!Object.hasOwn(defenses, key)) return 'Select a defense kit.';
    const defense = defenses[key];
    if (type === 'buyDefense') {
      if (!near(player, config.stations.trailer)) return 'Move closer to a supply trailer.';
      if (room.credits < defense.cost) return 'Insufficient crew credits.';
      room.credits -= defense.cost;
      land.defenseKits[key] += 1;
      return defense.name + ' kit purchased.';
    }
    const structure = { x: body.placeX, z: body.placeZ, defense: key, turned: key==='fence'&&body.turned===true };
    const peers = Object.values(room.players).filter(peer => now - peer.seen <= 7000);
    const issue = placementIssue(area, structure, defenseFootprint(key,structure.turned), player, [...land.plots,...land.structures], peers);
    if (issue) return issue;
    const kitIssue = consumeBuildKit(room, land.defenseKits, key, defense.cost, body.buyMissingKit===true);
    if (kitIssue) return kitIssue;
    land.structures.push(structure);
    return defense.name + ' installed.';
  }
  if (type === 'buyShotgun' || type === 'buyShells') {
    if (area === 'city' || !near(player, config.stations.trailer)) return 'Move closer to a supply trailer.';
    const weapon = type === 'buyShotgun';
    if (weapon && room.shotgun) return 'Your crew already has a shotgun.';
    const cost = weapon ? shotgunCost : shellPackCost;
    if (room.credits < cost) return 'Insufficient crew credits.';
    room.credits -= cost;
    if (weapon) {
      room.shotgun = true;
      return 'Shotgun purchased. Equip it in slot 7.';
    }
    room.shells += shellPack;
    return 'Bought ' + shellPack + ' shells.';
  }
  if (type === 'exchangeOrder') return tradeExchange(room, player, body, crops, now);
  if (type === 'startRaid') {
    if (!devTools) return 'Developer tools are disabled.';
    if (area === 'city') return 'Visit the Homestead or orchard to start a raid.';
    if (land.raid.insects.length || land.raid.venom?.some(shot=>!shot.resolved)) return 'An insect raid is already in progress here.';
    return startRaid(land, area, now, {allowEmptyBeds:true,shotgun:room.shotgun}) ? 'Insect raid started.' : 'Build at least three grow beds first.';
  }
  if (type === 'setCredits') {
    if (!devTools) return 'Developer tools are disabled.';
    if (!Number.isSafeInteger(body.credits) || body.credits < 0 || body.credits > 1000000000) {
      return 'Enter a whole number from 0 to 1,000,000,000.';
    }
    room.credits = body.credits;
    return 'Crew credits set to ' + room.credits + ' CR.';
  }
  if (type === 'hireFarmhand') {
    if (!hqHire&&!near(player, config.stations.trailer)) return 'Move closer to the trailer.';
    const slot = land.farmhands.length;
    if (slot >= farmhandLimit) return 'All farmhand slots are filled.';
    if (room.credits < farmhandHireCost) return 'Insufficient crew credits.';
    room.credits -= farmhandHireCost;
    land.farmhands.push({
      variant: Math.random() < .5 ? 'female' : 'male',
      area, x: config.stations.trailer.x + (slot % 5) * .55,
      z: wellStop(config).z + Math.floor(slot / 5) * .55, yaw: Math.PI,
      canTier: 0, water: canTiers[0].capacity, task: 'Idle', targetIndex: null,
      nextWage: now + farmDayMs, lastStep: now, nextStep: now,
    });
    return 'Farmhand hired.';
  }
  if (type === 'refill') {
    if (!near(player, config.stations.well)) return 'Move closer to the well.';
    player.water = canTiers[player.canTier].capacity;
    return 'Watering can refilled.';
  }
  if (type === 'buyPlot' || type === 'movePlot') {
    const moving = type === 'movePlot';
    const siteIndex = moving ? index : land.plots.indexOf(null);
    if (moving) {
      if (!plot || plot.x !== body.fromX || plot.z !== body.fromZ) return 'That bed moved. Select it again.';
      if (land.raid.insects.some(insect => insect.index === index || insect.targets?.includes(index)) || land.raid.venom?.some(shot=>!shot.resolved&&shot.index===index)) return 'Fend off the insects targeting this bed before moving it.';
    } else {
      if (siteIndex < 0) return 'Every grow bed is already built.';
      if (room.credits < expansionCost) return 'Insufficient crew credits.';
    }
    const point = { x: body.placeX, z: body.placeZ };
    const peers = Object.values(room.players).filter(peer => now - peer.seen <= 7000);
    const issue = placementIssue(area, point, bedFootprint, player, [...land.plots,...land.structures], peers, moving ? index : -1);
    if (issue) return issue;
    if (moving) {
      Object.assign(plot, point);
      return 'Grow bed moved.';
    }
    room.credits -= expansionCost;
    land.plots[siteIndex] = newPlot(point);
    return 'Grow bed ' + (siteIndex + 1) + ' built.';
  }
  if (['seedPack', 'canUpgrade', 'botKit', 'soilUpgrade', 'sprinklerKit'].includes(type)) {
    if (!hqHire&&!near(player, config.stations.trailer)) return 'Move closer to the trailer.';
    if (type === 'seedPack' && !validCrop) return 'Select a seed.';
    const nextCan = canTiers[player.canTier + 1];
    if (type === 'canUpgrade' && !nextCan) return 'Your watering can is fully upgraded.';
    if (type === 'soilUpgrade' && land.enrichedSoil) return 'The farm already has enriched soil.';
    const cost = { seedPack: validCrop?.seedCost, canUpgrade: nextCan?.cost, botKit: botCost, soilUpgrade: soilCost, sprinklerKit: sprinklerCost }[type];
    if (room.credits < cost) return 'Insufficient crew credits.';
    room.credits -= cost;
    if (type === 'seedPack') {
      const quantity = area === 'orchard' ? orchardSeedPack : 1;
      land.seeds[crop] += quantity;
      const seed = (validCrop.seedName ?? validCrop.name).toLowerCase();
      return 'Bought ' + quantity + ' ' + seed + (quantity === 1 ? ' seed.' : ' seeds.');
    }
    if (type === 'canUpgrade') {
      player.canTier += 1;
      return 'Watering can upgraded. Refill it at the well.';
    }
    if (type === 'sprinklerKit') {
      land.sprinklers += 1;
      advance(land, 5);
      return 'Sprinkler kit purchased.';
    }
    if (type === 'botKit') {
      land.kits += 1;
      return 'Grow bot kit added to crew inventory.';
    }
    land.enrichedSoil = true;
    return 'Enriched soil installed across the farm.';
  }
  if (type === 'farm' || type === 'auto' || type === 'installSprinkler') {
    const growingNow = cropTime(room.start,now);
    if (!plot || Math.hypot(plot.x - player.x, plot.z - player.z) > 3.5) return 'Move closer to the grow bed.';
    if (type === 'installSprinkler') {
      if (plot.sprinkler || plot.auto !== null) return 'This bed already has irrigation equipment.';
      const kitIssue = consumeBuildKit(room, land, 'sprinklers', sprinklerCost, body.buyMissingKit===true);
      if (kitIssue) return kitIssue;
      advance(land, 5);
      plot.sprinkler = true;
      if (plot.crop !== null) waterCrop(plot, growingNow);
      advance(land, 6);
      return 'Sprinkler installed. This bed waters new crops automatically.';
    }
    if (type === 'auto') {
      if (!validCrop || plot.auto !== null) return 'This bed already has a grow bot.';
      const kitIssue = consumeBuildKit(room, land, 'kits', botCost, body.buyMissingKit===true);
      if (kitIssue) return kitIssue;
      plot.auto = crop;
      return 'Grow bot installed.';
    }
    if (plot.auto !== null) return 'Grow bot is tending this bed.';
    if (plot.crop === null) {
      if (!plot.tilled) {
        if (body.tool !== 'harvest') return 'Equip the Multi-tool to till this bed.';
        plot.tilled = true;
        plot.effect = { kind: 'till', at: now };
        advance(land, 0);
        return 'Bed tilled.';
      }
      if (body.tool !== 'plant' || !validCrop) return 'Equip seeds to plant.';
      const seeds=farmhandShed===undefined?land.seeds:farmhandShed?.seeds;
      if (!seeds?.[crop]) return farmhandShed===undefined?'No seeds left. Buy more at the trailer.':'No seeds in the storage shed.';
      seeds[crop] -= 1;
      plot.crop = crop;
      plot.effect = { kind: 'plant', at: now };
      advance(land, 1);
      startGrowth(land, config, plot, growingNow, plot.sprinkler, config.perennial&&orchardDryWeather(room.start,now));
      if (plot.sprinkler) advance(land, 2);
      if (farmSeason(room.start,now).winter) return config.crops[plot.crop].name + ' planted. Growth resumes in spring.';
      if (plot.sprinkler) {
        return config.crops[crop].name + ' planted and watered by sprinkler.';
      }
      return config.crops[crop].name + ' planted. Water it to grow twice as fast.';
    }
    if (plot.ready > growingNow) {
      if (body.tool !== 'water') return farmSeason(room.start,now).winter ? 'Growth is paused until spring.' : 'This crop is still growing.';
      if (plot.watered) return 'This crop has already been watered.';
      if (!player.water) return 'Your can is empty. Refill it at the well.';
      player.water -= 1;
      plot.effect = { kind: 'water', at: now };
      waterCrop(plot, growingNow);
      advance(land, 2);
      return 'Irrigation started.';
    }
    if (body.tool !== 'harvest') return 'Equip the Multi-tool to harvest.';
    const name = config.crops[plot.crop].name;
    const starterWheat = area === 'farm' && plot.crop === 0 && !room.starterWheatDelivered;
    harvest(land, config, plot, farmhandShed?player:undefined);
    if(config.perennial)startGrowth(land, config, plot, growingNow, plot.sprinkler, config.perennial&&orchardDryWeather(room.start,now));
    advance(land, 2);
    advance(land, 3);
    if (area === 'farm' && room.lesson === 4 && room.starterWheatDelivered) advanceStarterDelivery(room);
    const orderReady = starterWheat && availableCropStock(room,0) >= starterWheatOrder.units;
    return 'Harvested 1 unit of ' + name.toLowerCase() + '.' + (orderReady ? ' Deliver wheat at the trailer for ' + starterWheatOrder.payout + ' CR.' : '');
  }
  if (type === 'acceptCropContract' || type === 'deliverCropContract') {
    return handleCropContract(room, player, type, index, now);
  }

  return '';
}

const cropIcons = ['wheat','carrots','tomatoes','cotton','apples','oranges','pears','figs'];
const staticFiles = {
  '/sound.js':['public/sound.js','text/javascript'],
  '/audio/background.mp3':['public/audio/background.mp3','audio/mpeg'],
  '/defender.js':['./public/defender.js','application/javascript'],
  '/': ['public/index.html','text/html'], '/style.css': ['public/style.css','text/css'],
  '/app.js': ['public/app.js','text/javascript'],
  '/farm-config.js': ['public/farm-config.js','text/javascript'],
  '/exchange.js': ['public/exchange.js','text/javascript'],
  '/areas.js': ['public/areas.js','text/javascript'],
  '/world.js': ['public/world.js','text/javascript'],
  ...Object.fromEntries(['hoe','can','shotgun',...cropIcons,...cropIcons.map(crop=>'seed-'+crop)].map(icon => [
    '/icons/' + icon + '.png', ['public/icons/' + icon + '.png', 'image/png'],
  ])),
  '/three.js': ['node_modules/three/build/three.module.js','text/javascript'],
  '/three.core.js': ['node_modules/three/build/three.core.js','text/javascript'],
};
createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const {pathname:path}=url;
  try {
    if(path==='/api/room'&&req.method==='GET'){
      const code=url.searchParams.get('room')??'';
      if(!/^[A-Z0-9]{4,12}$/.test(code))return res.writeHead(400).end();
      const room=findRoom(code);
      if(!room)return res.writeHead(404,{'Cache-Control':'no-store'}).end();
      const day=Math.floor(Math.max(0,Date.now()-room.start)/farmDayMs)+1;
      return res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'})
        .end(JSON.stringify({day}));
    }
    if (path === '/api/game' && req.method === 'POST') {
      let raw = '';
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 4096) return res.writeHead(413).end();
      }
      const body = JSON.parse(raw);
      if (!/^[A-Z0-9]{4,12}$/.test(body.room ?? '') || !/^[a-z0-9-]{8,50}$/.test(body.id ?? '')) return res.writeHead(400).end();
      const now = Date.now();
      const existing=findRoom(body.room);
      if(body.requireSaved===true&&!existing)return res.writeHead(404).end();
      if(body.newGame===true&&existing)return res.writeHead(409).end();
      const room=existing??getRoom(body.room);
      room.touched = now;
      tickRoom(room, now);
      let player = room.players[body.id];
      if (!player) player = room.players[body.id] = { area: 'farm', ...farmSpawn, arrivalYaw: 0, water: canTiers[0].capacity, canTier: 0, health: playerMaxHealth, healthAt: now };
      const respawning = player.respawnAt && body.respawnAt !== player.respawnAt;
      const sameArea = !respawning && (body.area ?? 'farm') === player.area;
      const arrivalMessage = respawning ? 'Knocked out · Returned to the farm entrance.' : '';
      if (sameArea && Number.isFinite(body.x) && Number.isFinite(body.z)) {
        movePlayer(player,body);
        if(player.onTractor&&room.tractor.rider===body.id){
          const offset=worldOffsets[player.area];
          room.tractor.x=player.x+offset.x;room.tractor.z=player.z+offset.z;
          if(Number.isFinite(body.tractorYaw))room.tractor.yaw=body.tractorYaw;
          player.y=0;
        }
      }
      player.name = String(body.name || 'Grower').trim().slice(0,20) || 'Grower';
      player.seen = now;
      const message = arrivalMessage || (sameArea && (body.area ?? 'farm') === player.area ? action(room, player, body, now) : '');
      if(!existing||body.type||now-(lastSaved.get(room)??-Infinity)>=5000)saveRoom(body.room,room,now);
      const players = Object.fromEntries(Object.entries(room.players).filter(([, peer]) => now - peer.seen <= 7000));
      return res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
        .end(JSON.stringify({ ...room, players, crops, now, message, devTools, freePlacement: 5 }));
    }
    const file = staticFiles[path];
    if (!file) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': file[1] }).end(await readFile(new URL(file[0], import.meta.url)));
  } catch {
    if (!res.headersSent) res.writeHead(400);
    res.end();
  }
}).listen(Number(process.env.PORT || 3000), '0.0.0.0');
