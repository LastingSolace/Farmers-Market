import { farmShed, farmhandWalkSpeed, areas, farmSpawn, orchardTrail, insectPosition, raidWarningMs, mistCannonOffset, mistEffectMs, aimedInsect, hoeTarget, defenses, insectTypes, playerMaxHealth, venomFlightMs, venomEffectMs } from './public/farm-config.js';

function nextRaid(now) {
  return now + 160000 + Math.floor(Math.random() * 60000);
}

function applyDefenses(land, now) {
  const raid = land.raid;
  const structures = land.structures ?? [];
  const fences = structures.filter(item => item.defense === 'fence');
  for (const insect of raid.insects) {
    if (insect.kind==='flyer' || insect.slowed || now < insect.leavesAt) continue;
    const at = insectPosition(insect, now);
    const bedFence = land.plots[insect.index]?.defenses?.fence
      && Math.hypot(at.x - insect.toX, at.z - insect.toZ) <= 2.5;
    const nearFence = fences.some(fence => {
      const dx = Math.abs(at.x - fence.x), dz = Math.abs(at.z - fence.z);
      const along = fence.turned ? dz : dx, across = fence.turned ? dx : dz;
      return Math.hypot(Math.max(0, along - defenses.fence.halfWidth), across) <= 1.25;
    });
    if (!bedFence && !nearFence) continue;
    if (insect.kind==='mantis') {
      insect.slowed = true;
      continue;
    }
    const remaining = Math.max(700, insect.arrivesAt - now);
    Object.assign(insect, { fromX: at.x, fromZ: at.z, leavesAt: now, arrivesAt: now + remaining * 3, slowed: true });
  }
  const cannons = [...structures.filter(item => item.defense === 'mist'), ...land.plots.filter(plot => plot?.defenses?.mist)];
  for (const cannon of cannons) {
    if ((cannon.mistReadyAt ?? 0) > now) continue;
    const standalone = cannon.defense === 'mist';
    const x = cannon.x + (standalone ? 0 : mistCannonOffset.x);
    const z = cannon.z + (standalone ? 0 : mistCannonOffset.z);
    let target = null;
    let closest = 4.8;
    for (const insect of raid.insects) {
      if (now < insect.leavesAt) continue;
      const at = insectPosition(insect, now);
      const distance = Math.hypot(at.x - x, at.z - z);
      if (distance > closest) continue;
      target = { insect, at };
      closest = distance;
    }
    if (!target) continue;
    cannon.mistReadyAt = now + 7000;
    raid.mist.push({ id: target.insect.id, x, z, height: standalone ? 1.18 : .85, toX: target.at.x, toY: target.at.y, toZ: target.at.z, at: now });
    raid.insects = raid.insects.filter(insect => insect !== target.insect);
  }
}

function damagePlot(raid,land,area,index,now) {
  const plot = land.plots[index];
  if (!plot || plot.crop === null) return;
  if (area === 'farm') {
    plot.crop = null;
    plot.tilled = false;
    plot.watered = false;
  }
  plot.ready = 0;
  plot.effect = { kind:'pest', at:now };
  raid.damage += 1;
}

function moveInsect(insect,at,target,now,duration) {
  Object.assign(insect,{fromX:at.x,fromZ:at.z,toX:target.x,toZ:target.z,leavesAt:now,arrivesAt:now+duration});
}

function flyOverBeds(insect,land,area,now) {
  if(now<insect.arrivesAt)return true;
  if(insect.departing)return false;
  const at=insectPosition(insect,now);
  const plot=land.plots[insect.index];
  if(plot){
    land.raid.venom.push({
      id:`${insect.id}:${insect.index}`, index:insect.index,
      x:at.x,y:at.y,z:at.z,toX:plot.x,toZ:plot.z,at:now,landsAt:now+venomFlightMs,
    });
  }
  const next=insect.targets.shift();
  if(next!==undefined){
    insect.index=next;
    const target=land.plots[next];
    moveInsect(insect,at,target,now,Math.max(1900,Math.hypot(target.x-at.x,target.z-at.z)*380));
  }else{
    const {minX,maxX}=areas[area].bounds;
    const x=at.x<0?minX-4:maxX+4;
    moveInsect(insect,at,{x,z:at.z-4},now,3600);
    insect.departing=true;
    insect.index=null;
  }
  return true;
}

function chasePlayer(insect,crew,area,now) {
  if(now>=insect.endsAt)return false;
  const at=insectPosition(insect,now);
  const last=insect.lastPursuit??insect.leavesAt;
  if(now-last<160)return true;
  insect.lastPursuit=now;
  let target=null, distance=Infinity;
  for(const player of crew){
    if((player.respawnAt??-Infinity)+4500>now)continue;
    const range=Math.hypot(player.x-at.x,player.z-at.z);
    if(range<distance){target=player;distance=range;}
  }
  if(!target)return true;
  if(distance<=1.65&&(target.y??0)<1.15&&now>=(insect.nextAttack??0)){
    insect.nextAttack=now+1650;
    insect.attackAt=now;
    target.health=Math.max(0,(target.health??playerMaxHealth)-5);
    target.hurtAt=now;
    if(target.health===0){
      Object.assign(target,{
        ...(area==='farm'?farmSpawn:{x:0,z:10}),y:0,arrivalYaw:0,
        health:playerMaxHealth,respawnAt:now,
      });
    }
  }
  const step=Math.min(Math.max(0,distance-1.35),insect.slowed?.32:.82);
  const ratio=distance?step/distance:0;
  const goal={x:at.x+(target.x-at.x)*ratio,z:at.z+(target.z-at.z)*ratio};
  moveInsect(insect,at,goal,now,250);
  insect.heading=Math.atan2(target.x-at.x,target.z-at.z);
  return true;
}

export function tickTrailBeetle(room, now) {
  const {nest}=orchardTrail;
  const land=room.orchard;
  if(land.trail?.cleared)return;
  const crew=Object.values(room.players).filter(player=>player.area==='orchard'
    && now-player.seen<=7000 && (player.y??0)<2 && Math.hypot(player.x-nest.x,player.z-nest.z)<6);
  if(!crew.length){
    if(land.trail)land.trail.insects=[];
    return;
  }
  const trail=land.trail??={insects:[],impacts:[]};
  trail.impacts=trail.impacts.filter(impact=>now-impact.at<1000);
  if(!trail.insects.length){
    trail.insects.push({id:'trail-beetle',kind:'beetle',health:insectTypes.beetle.health,
      fromX:nest.x,fromZ:nest.z,toX:nest.x,toZ:nest.z,leavesAt:now,arrivesAt:now+250});
  }
  chasePlayer(trail.insects[0],crew,'orchard',now);
}

function raidActive(raid,now) {
  return raid.insects.length>0 || (raid.venom??[]).some(shot=>!shot.resolved||shot.landsAt>now);
}

function finishRaid(raid,now) {
  raid.result=raid.damage?`Raid over · ${raid.damage} ${raid.damage===1?'plot':'plots'} damaged`:'Raid repelled · Crops safe';
  raid.resultUntil=now+7000;
  raid.nextAt=nextRaid(now);
}

export function tickRaid(room, land, area, now) {
  const raid = land.raid;
  raid.nextAt ??= nextRaid(now);
  raid.mist = (raid.mist ?? []).filter(pulse => now - pulse.at < mistEffectMs);
  raid.impacts = (raid.impacts ?? []).filter(impact => now - impact.at < 1000);
  raid.venom ??= [];
  const crew=Object.values(room.players).filter(player=>player.area===area&&now-player.seen<=7000);
  const defenders=area==='farm'?[room.specialists?.defender,...(room.defenders??[])]:[];
  for(const [index,defender] of defenders.entries()){
    if(!defender)continue;
    const dt=Math.min(.5,Math.max(0,(now-(defender.lastMove??now))/1000));
    defender.lastMove=now;
    defender.x??=farmShed.x-5+index;
    defender.z??=farmShed.z+3;
    if(!defender.enabled||defender.waitingForWages){defender.aimAt=null;continue;}
    let target=raid.insects.find(insect=>insect.id===defender.targetId&&now>=insect.leavesAt);
    if(!target){
      target=raid.insects.filter(insect=>now>=insect.leavesAt)
        .sort((a,b)=>{
          const pa=insectPosition(a,now),pb=insectPosition(b,now);
          return Math.hypot(pa.x-defender.x,pa.z-defender.z)-Math.hypot(pb.x-defender.x,pb.z-defender.z);
        })[0];
      defender.targetId=target?.id;defender.aimAt=null;
    }
    const phase=now*.00009+index*Math.PI*.4;
    const goal=target?insectPosition(target,now):{x:farmShed.x-5+Math.sin(phase)*3,z:farmShed.z+Math.cos(phase)*5};
    const dx=goal.x-defender.x,dz=goal.z-defender.z,distance=Math.hypot(dx,dz);
    const range=Math.hypot(distance,(goal.y??.75)-1.2);
    if(distance>.1)defender.yaw=Math.atan2(dx,dz);
    if(!target||range>28){
      defender.aimAt=null;defender.combat='approaching';
      const step=Math.min(distance,dt*farmhandWalkSpeed);
      if(distance){defender.x+=dx/distance*step;defender.z+=dz/distance*step;}
      continue;
    }
    defender.target={id:target.id,...goal,until:now+2100};
    defender.combat='aiming';
    defender.aimAt??=now;
    if(now-defender.aimAt<700||now<(defender.nextAt??0))continue;
    defender.shotAt=now;defender.combat='firing';defender.nextAt=now+2000;
    damageInsect(raid,target,5,now);
  }
  const active=raidActive(raid,now);
  if(!crew.length){
    if(active){
      raid.insects=[];
      raid.venom=[];
      raid.nextAt=nextRaid(now);
    }
    return;
  }
  if(active){
    applyDefenses(land,now);
    for(const shot of raid.venom){
      if(shot.resolved||shot.landsAt>now)continue;
      damagePlot(raid,land,area,shot.index,now);
      shot.resolved=true;
    }
    raid.insects=raid.insects.filter(insect=>{
      if(now<insect.leavesAt)return true;
      if(insect.kind==='flyer')return flyOverBeds(insect,land,area,now);
      if(insect.kind==='mantis')return chasePlayer(insect,crew,area,now);
      if(insect.arrivesAt>now)return true;
      damagePlot(raid,land,area,insect.index,now);
      return false;
    });
    if(!raidActive(raid,now))finishRaid(raid,now);
  }else if(now>=raid.nextAt)startRaid(land,area,now,{shotgun:room.shotgun});
  raid.venom=raid.venom.filter(shot=>!shot.resolved||now-shot.landsAt<venomEffectMs);
}

export function healPlayers(room,now) {
  for(const player of Object.values(room.players)){
    const raid=player.area==='farm'?room.raid:player.area==='orchard'?room.orchard.raid:null;
    const active=raid&&raidActive(raid,now)||player.area==='orchard'&&room.orchard.trail?.insects.length>0
      &&Math.hypot(player.x-orchardTrail.nest.x,player.z-orchardTrail.nest.z)<6;
    const elapsed=now-(player.healthAt??now);
    if(!active&&!player.raidActive){
      player.health=Math.min(playerMaxHealth,(player.health??playerMaxHealth)+elapsed*.005);
    }
    player.healthAt=now;
    player.raidActive=Boolean(active);
  }
}

export function startRaid(land, area, now, {allowEmptyBeds=false, shotgun=false} = {}) {
  const raid=land.raid;
  if(raidActive(raid,now))return false;
  const sites=land.plots.flatMap((plot,index)=>plot?[{plot,index}]:[]);
  const waveSize=Math.floor(sites.length/3);
  if(!waveSize)return false;
  const planted=sites.filter(({plot})=>plot.crop!==null);
  const targets=planted.length||!allowEmptyBeds?planted:sites;
  if(!targets.length)return false;
  const bounds=areas[area].bounds;
  const directions=['north','east','south','west'];
  const approaches=directions.filter(direction=>direction!==raid.approach);
  raid.approach=area==='farm'?approaches[Math.floor(Math.random()*approaches.length)]:null;
  const first=Math.floor(Math.random()*targets.length);
  const ordered=[...targets.slice(first),...targets.slice(0,first)];
  const spawn=(kind,{plot,index},i,offset)=>{
    let fromX=plot.x<0?bounds.minX+1.5:bounds.maxX-1.5;
    let fromZ=Math.min(bounds.maxZ-.5,plot.z+4);
    if(raid.approach){
      const eastWest=raid.approach==='east'||raid.approach==='west';
      fromX=eastWest?(raid.approach==='west'?bounds.minX+1.5:bounds.maxX-1.5):plot.x;
      fromZ=eastWest?plot.z:(raid.approach==='north'?bounds.minZ+1.5:bounds.maxZ-1.5);
    }
    const travel=raid.approach?Math.hypot(fromX-plot.x,fromZ-plot.z):Math.abs(fromX-plot.x);
    const leavesAt=now+raidWarningMs+offset;
    return {
      id:`${now}:${i}`,kind,index,fromX,fromZ,health:insectTypes[kind].health,
      toX:plot.x,toZ:plot.z,leavesAt,arrivesAt:leavesAt+14000+travel*230,
    };
  };
  raid.damage=0;
  raid.resultUntil=0;
  raid.venom=[];
  let flyerIncluded=false;
  raid.insects=Array.from({length:waveSize},(_,i)=>{
    const flyer=shotgun&&!flyerIncluded&&Math.random()<.25;
    const kind=flyer?'flyer':Math.random()<.10?'mantis':'beetle';
    const insect=spawn(kind,ordered[i%ordered.length],i,i*1800);
    if(kind==='flyer'){
      flyerIncluded=true;
      const second=ordered[(i+1)%ordered.length];
      const next=second.index!==insect.index?second:sites.find(site=>site.index!==insect.index);
      insect.targets=next?[next.index]:[];
      const travel=raid.approach?Math.hypot(insect.toX-insect.fromX,insect.toZ-insect.fromZ):Math.abs(insect.toX-insect.fromX);
      insect.arrivesAt=insect.leavesAt+8500+travel*110;
    }else if(kind==='mantis'){
      insect.index=null;
      insect.toX=insect.fromX;
      insect.toZ=insect.fromZ;
      insect.arrivesAt=insect.leavesAt+250;
      insect.endsAt=insect.leavesAt+44000;
    }
    return insect;
  });
  return true;
}

export function fireShot(room, land, player, body, now) {
  if (!room.shotgun) return 'Buy a shotgun at a supply trailer first.';
  if (!room.shells) return 'Out of shells. Restock at a supply trailer.';
  if ((player.nextShot ?? 0) > now) return '';
  if (!Number.isFinite(body.yaw) || !Number.isFinite(body.pitch)) return '';
  player.nextShot = now + 650;
  room.shells -= 1;
  const insect = aimedInsect([...land.raid.insects,...(land.trail?.insects??[])], player, body, now, 14, 1.05);
  return insect ? damageInsect(land.trail?.insects.includes(insect)?land.trail:land.raid, insect, 5, now) : 'Shot missed.';
}

export function swingHoe(land, player, aim, now) {
  if ((player.nextHoeSwing ?? 0) > now) return '';
  const insect = hoeTarget([...land.raid.insects,...(land.trail?.insects??[])], player, aim, now);
  if (!insect) return 'Insect moved out of reach.';
  player.nextHoeSwing = now + 240;
  return damageInsect(land.trail?.insects.includes(insect)?land.trail:land.raid, insect, 2, now);
}

function damageInsect(raid, insect, damage, now) {
  const {health:maxHealth}=insectTypes[insect.kind]??insectTypes.beetle;
  insect.health = Math.max(0, (insect.health ?? maxHealth) - damage);
  const {x,y,z} = insectPosition(insect, now);
  raid.impacts ??= [];
  raid.impacts.push({id: `${insect.id}:${insect.health}`, x, y, z, at: now});
  if (insect.health === 0) return stopInsect(raid, insect, now);
  return `Insect hit · ${insect.health}/${maxHealth} HP`;
}

function stopInsect(raid, insect, now) {
  raid.insects = raid.insects.filter(target => target !== insect);
  if(insect.id==='trail-beetle'){
    raid.cleared=true;
    return 'Insect stopped. The trail cache is unlocked.';
  }
  if (!raidActive(raid,now))finishRaid(raid,now);
  return 'Insect stopped.';
}
