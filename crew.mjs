import {farmDayMs,farmhandWage,storageCapacity,bulkSeedPrice,crateLoad,storageSpecs,cityStations,withinStationReach} from './public/farm-config.js';

export const specialists={
  courier:{name:'Courier',cost:1500},
  manager:{name:'Operations Manager',cost:2500},
  defender:{name:'Raid defender',cost:1500},
};
function migrateCrew(room){
  const crew=room.specialists;
  if(!crew||crew.manager||(!crew.buyer&&!crew.seller))return;
  crew.manager={values:crew.buyer?.values??[0,0,0,0],limits:crew.seller?.values??[0,0,0,0],
    priority:[0,1,2,3],enabled:Boolean(crew.buyer?.enabled||crew.seller?.enabled),nextAt:0};
  delete crew.buyer;
  delete crew.seller;
}
export function manageCrew(room,player,body){
  if(player.area!=='city'||!withinStationReach(player,cityStations.farmerHq))return "Visit Farmer's HQ.";
  migrateCrew(room);
  if(body.type==='fireEmployee'){
    if(body.role==='farmhand'){
      if(!['farm','orchard'].includes(body.area))return 'Choose a farmhand.';
      const land=body.area==='orchard'?room.orchard:room;
      if(!Number.isInteger(body.index)||!land.farmhands[body.index])return 'That farmhand is no longer employed.';
      const [hand]=land.farmhands.splice(body.index,1);
      if(hand.carriedCrop!=null){
        const shed=land.structures.find(s=>s.kind==='shed');
        const destination=shed&&crateLoad(shed)<storageCapacity(shed)?shed:land;
        destination.stock[hand.carriedCrop]+=1;
      }
      return 'Farmhand fired. Hiring cost forfeited.';
    }
    if(body.role==='courier'&&room.specialists?.courier){
      const cargo=room.specialists.courier.cargo;
      if(cargo)room.stock[cargo.crop]+=cargo.units;
      delete room.specialists.courier;
      return 'Courier fired. Hiring cost forfeited.';
    }
    if(body.role==='manager'&&room.specialists?.manager){
      delete room.specialists.manager;
      return 'Operations Manager fired. Hiring cost forfeited.';
    }
    if(body.role==='defender'&&room.specialists?.defender){
      const defenders=[room.specialists.defender,...(room.defenders??[])];
      if(!Number.isInteger(body.index)||!defenders[body.index])return 'That defender is no longer employed.';
      defenders.splice(body.index,1);
      if(defenders.length)room.specialists.defender=defenders.shift();
      else delete room.specialists.defender;
      room.defenders=defenders;
      return 'Raid defender fired. Hiring cost forfeited.';
    }
    return 'That employee is no longer employed.';
  }
  const spec=specialists[body.role];
  if(!spec)return 'Choose a crew role.';
  room.specialists??={};
  if(body.type==='hireSpecialist'){
    if(room.specialists[body.role]&&body.role!=='defender')return 'This crew member is already hired.';
    room.defenders??=[];
    if(body.role==='defender'&&room.specialists.defender&&room.defenders.length>=4)return 'All five defender slots are filled.';
    if(room.credits<spec.cost)return 'Insufficient crew credits.';
    room.credits-=spec.cost;
    const hired={values:[0,0,0,0],limits:[0,0,0,0],priority:[0,1,2,3],enabled:true,nextAt:0,nextWage:Date.now()+farmDayMs};
    if(body.role==='defender'&&room.specialists.defender)room.defenders.push(hired);
    else room.specialists[body.role]=hired;
    return spec.name+' hired.';
  }
  const worker=room.specialists[body.role];
  if(!worker)return 'Hire this crew member first.';
  if(!Array.isArray(body.values)||body.values.length!==4||body.values.some(n=>!Number.isSafeInteger(n)||n<0||n>1000000))return 'Enter four whole numbers from 0 to 1,000,000.';
  if(body.role==='manager'){
    if(!Array.isArray(body.limits)||body.limits.length!==4||body.limits.some(n=>!Number.isSafeInteger(n)||n<0||n>1000000)
      ||!Array.isArray(body.priority)||body.priority.length!==4||new Set(body.priority).size!==4||body.priority.some(n=>!Number.isInteger(n)||n<0||n>3))return 'Enter valid sale limits and unique buying priorities.';
    worker.limits=body.limits;
    worker.priority=body.priority;
  }
  worker.values=body.values;
  worker.enabled=body.enabled===true;
  if(body.role==='defender')for(const defender of room.defenders??[])defender.enabled=worker.enabled;
  return spec.name+' settings saved.';
}
export function tickSpecialists(room,crops,now){
  migrateCrew(room);
  const workers=room.specialists;
  if(!workers)return;
  for(const worker of [...Object.values(workers),...(room.defenders??[])]){
    worker.nextWage??=now+farmDayMs;
    worker.waitingForWages=false;
    if(now>=worker.nextWage){
      if(room.credits<farmhandWage){worker.waitingForWages=true;continue;}
      room.credits-=farmhandWage;
      worker.nextWage=now+farmDayMs;
    }
  }
  const shed=room.structures.find(s=>s.kind==='shed');
  const seller=workers.manager;
  if(seller?.enabled&&!seller.waitingForWages&&now>=seller.nextAt){
    seller.nextAt=now+5000;
    if(shed)for(let crop=0;crop<4;crop++){
      const limit=seller.limits[crop];
      if(!limit||room.prices[crop]<limit)continue;
      const units=Math.floor(shed.stock[crop]/100)*100;
      shed.stock[crop]-=units;
      room.credits+=units*room.prices[crop];
    }
  }
  const buyer=workers.manager;
  if(buyer?.enabled&&!buyer.waitingForWages&&now>=(buyer.buyAt??0)){
    buyer.buyAt=now+5000;
    if(shed)for(const crop of buyer.priority){
      const needed=Math.max(0,buyer.values[crop]-shed.seeds[crop]);
      const units=Math.floor(Math.min(needed,storageCapacity(shed)-crateLoad(shed))/10)*10;
      if(!units)continue;
      const affordable=Math.floor(room.credits/bulkSeedPrice(crops[crop],10))*10;
      const count=Math.min(units,affordable);
      if(!count)continue;
      room.credits-=bulkSeedPrice(crops[crop],count);
      shed.seeds[crop]+=count;
    }
  }
}
