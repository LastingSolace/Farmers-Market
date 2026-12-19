import {createSoundEffects} from '/sound.js';
import {ridingTractor, nearTractor, pose, updateWorld, frameListener, currentBed, currentGround, showPlacement, currentStation, currentFarmhand, currentCrate, engage, setBusy, setLookSensitivity, holdTool, animateHeldTool, swingMultiTool, isAirborne, isFlying, setDevFlightEnabled} from '/world.js';
import { storageCapacity, shedTiers, contractTiers, bulkSeedPrice, bulkSeedCount, bulkSeedSizes, worldOffsets, worldCell, winterMarket, marketStalls, loadingDock, contractPodFlightMs, orchardSeedPack, canTiers, botCost, soilCost, sprinklerCost, starterWheatOrder, expansionCost, farmhandLimit, farmhandHireCost, farmhandWage, farmDayMs, seasonDays, farmSeason, cropTime, areas, orchardCrops, orchardTrail, orchardDryWeather, orchardCropHandlesDryWeather, playerMaxHealth, bedFootprint, placementReach, placementIssue, shotgunCost, shellPack, shellPackCost, defenses, defenseFootprint, crateCost, storageSpecs, crateFootprint, crateLoad, availableCropStock, crewNetWorth, hoeTarget } from '/farm-config.js';
import { createExchangeView } from '/exchange.js';

const $ = selector => document.querySelector(selector);
const soundEffects=createSoundEffects();
const id = sessionStorage.getItem('acre-player-id') || Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2,'0')).join('');
sessionStorage.setItem('acre-player-id',id);
const params = new URLSearchParams(location.search);
const initialRoom = (params.get('room') || '').toUpperCase();
const validRoom = /^[A-Z0-9]{4,12}$/;
const invitedRoom = validRoom.test(initialRoom) ? initialRoom : '';
const savedRoom = localStorage.getItem('acre-last-room') || '';
let code = invitedRoom || (validRoom.test(savedRoom) ? savedRoom : '');
let entering = false;
const continueGame = $('#continue-game');
const newGame = $('#new-game');
const homeCrew = $('#home-crew');
const homeStatus = $('#home-status');
let continueSaved = false;
let name = localStorage.getItem('acre-name') || 'Grower';
let state, active = 'inventory', equipped = 0, entered = false, request = Promise.resolve();
let session = 0, polling = false, noticeTimer, lastTarget = '';
const lobby = $('#lobby');
const shop = $('#shop');
let shopPage='supplies', bulkSeedQuantity=10;
const exchangeDialog=$('#exchange');
const farmerHq=$('#farmer-hq');
const contractHub=$('#contract-hub');
const farmhandMenu=$('#farmhand-menu');
const farmhandContent=$('#farmhand-content');
let selectedFarmhand=null, savingFarmhandPriority=false;
const hubContent=$('#contract-hub-content');
const hqPages=Array.from(farmerHq.querySelectorAll('[aria-controls]'));
const exchangeView=createExchangeView(exchangeDialog,send);
const settings=$('#settings');
const operationsMenu=$('#operations-menu');
const buildMenu=$('#build-menu');
let openCrate=null, selectedItem=null, inventoryMessage='', inventoryDrag=null;
const buildItems=[
  { name:'Grow bed', icon:'bed', type:'buyPlot', footprint:bedFootprint, count:land=>Math.min(land.plots.filter(plot=>!plot).length,Math.floor(state.credits/expansionCost)) },
  { name:'Move grow bed', icon:'move', type:'movePlot', footprint:bedFootprint, count:land=>land.plots.filter(Boolean).length },
  { name:'Storage crate', icon:'crate', type:'buildCrate', footprint:crateFootprint, count:()=>Math.floor(state.credits/crateCost) },
  { name:'Sprinkler', icon:'sprinkler', type:'installSprinkler', kitCost:sprinklerCost, count:land=>land.sprinklers, accepts:plot=>!plot.sprinkler&&plot.auto===null },
  { name:'Grow bot', icon:'bot', type:'auto', kitCost:botCost, count:land=>land.kits, accepts:plot=>plot.auto===null },
  ...Object.entries(defenses).map(([defense,item])=>({
    name:item.name, icon:defense, type:'installDefense', defense, kitCost:item.cost,
    count:land=>land.defenseKits?.[defense]??0, footprint:item,
  })),
];
let bedSnapping=false, fenceSnapping=false;
let blueprint=null, movingBed=null, placing=false, turned=false, buyMissingKit=false;
function clearPlacement(){
  blueprint=null;
  buyMissingKit=false;
  movingBed=null;
  showPlacement();
}
const botCrop={farm:0,orchard:0};
const bedIcon='<path d="m5 18 19-8 19 8v11l-19 9-19-9z" fill="#b27e9f"/><path d="m5 18 19 9 19-9-19-8z" fill="#32273d"/><path d="m12 19 13-6m-7 9 14-6m-8 8 14-6" stroke="#d2a6ba"/><path d="m5 21 19 9v5L5 27z" fill="#72516f"/>';
const buildIcons={
  crate:'<path d="m7 17 17-8 17 8v17l-17 7-17-7z" fill="#76849d"/><path d="m7 17 17 7 17-7v17l-17 7-17-7z" fill="#545974"/><path d="M24 24v17m-12-21v16m24-16v16" stroke="#aab6cc" stroke-width="2"/><path d="m18 24 7 3v4l-7-3z" fill="#a4f3ce"/>',

  bed:bedIcon,
  move:`<g transform="translate(3 10) scale(.87)">${bedIcon}</g><path d="M7 13h34M12 8l-5 5 5 5m24-10 5 5-5 5" stroke="#b9fff1" stroke-width="2.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  sprinkler:'<path d="M11 39h26l-6-6H17z" fill="#536781"/><path d="M21 19h6v16h-6z" fill="#9bb3bd"/><path d="M13 17h22v6H13z" fill="#69dbe7"/><path d="M18 15C15 8 10 9 7 13m23 2c3-7 8-6 11-2M13 24l-3 5m25-5 3 5" stroke="#b9fff1" stroke-width="2.4" fill="none" stroke-linecap="round"/>',
  bot:'<path d="M10 34h28v7H10z" fill="#566181"/><path d="M13 18h22v17H13z" fill="#a699cf"/><path d="M9 20h4v11H9zm26 0h4v11h-4zM23 8h3v9h-3z" fill="#7891ae"/><path d="M11 16h26v9H11z" fill="#353752"/><path d="M16 19h5v3h-5zm11 0h5v3h-5zM22 7h5v5h-5z" fill="#94ffdc"/>',
  fence:'<path d="M7 35h9v5H7zm25 0h9v5h-9z" fill="#657991"/><path d="M9 10h5v25H9zm25 0h5v25h-5z" fill="#8193a7"/><path d="M14 15h20m-20 7h20m-20 7h20" stroke="#8effef" stroke-width="2.8"/><path d="M7 7h9v5H7zm25 0h9v5h-9z" fill="#b6fff1"/>',
  mist:'<path d="M8 35h32v6H8z" fill="#5b6483"/><path d="M15 22h18v13H15z" fill="#619c82"/><path d="M12 14h24v12H12z" fill="#8b9dbb"/><path d="M28 15h12v8H28z" fill="#455274"/><path d="M37 14h6v10h-6zM17 31h14v3H17z" fill="#b0f395"/><path d="m41 8 2-2m2 5 2-1" stroke="#d2fab4" stroke-width="2" stroke-linecap="round"/>',
};
const buildItemLayer=$('#build-items');
const buildName=$('#build-name');
const buildDetail=$('#build-detail');
let hoveredBuild=null,focusedBuild=null;
function renderBuildHighlight(){
  const button=hoveredBuild??focusedBuild;
  const name=button?.dataset.name??'Build wheel';
  if(buildName.textContent!==name)buildName.textContent=name;
  const detail=button?.dataset.detail??'';
  if(buildDetail.textContent!==detail)buildDetail.textContent=detail;
}
function wheelPoint(angle,radius){
  return [50+radius*Math.sin(angle),50-radius*Math.cos(angle)];
}
function wedgeOutline(angle,span){
  const samples=Array.from({length:21},(_,i)=>angle+(i/20-.5)*span);
  const outline=[...samples.map(a=>wheelPoint(a,49.7)),...samples.reverse().map(a=>wheelPoint(a,31))];
  return `polygon(${outline.map(point=>point.map(value=>value.toFixed(2)+'%').join(' ')).join(',')})`;
}
function canBuyKit(item){
  return state.freePlacement>=5&&item.kitCost&&state.credits>=item.kitCost;
}
function canPlaceBlueprint(land){
  return blueprint.count(land)>0||(buyMissingKit&&canBuyKit(blueprint));
}
const buildButtons=buildItems.map((item,index)=>{
  const button=document.createElement('button');
  button.type='button';
  button.className='build-slot';
  button.dataset.name=item.name;
  const span=2*Math.PI/buildItems.length;
  const angle=index*span;
  const [x,y]=wheelPoint(angle,40.5);
  button.style.clipPath=wedgeOutline(angle,span-.031);
  button.style.setProperty('--x',x+'%');
  button.style.setProperty('--y',y+'%');
  button.innerHTML=`<svg class="build-icon" viewBox="0 0 48 48" aria-hidden="true">${buildIcons[item.icon]}</svg>`;
  button.addEventListener('pointerenter',()=>{
    hoveredBuild=button;
    renderBuildHighlight();
  });
  button.addEventListener('pointerleave',()=>{
    hoveredBuild=null;
    renderBuildHighlight();
  });
  button.addEventListener('focus',()=>{
    focusedBuild=button;
    renderBuildHighlight();
  });
  button.addEventListener('blur',()=>{
    focusedBuild=null;
    renderBuildHighlight();
  });
  button.addEventListener('click',()=>{
    if(button.getAttribute('aria-disabled')==='true')return;
    blueprint=item;
    buyMissingKit=!item.count(currentLand())&&Boolean(canBuyKit(item));
    turned=false;
    movingBed=null;
    resumeGame(buildMenu);
  });
  buildItemLayer.append(button);
  return button;
});
buildMenu.addEventListener('close',()=>{
  hoveredBuild=focusedBuild=null;
  renderBuildHighlight();
});
function renderBuildWheel(){
  const land=currentLand();
  buildButtons.forEach((button,index)=>{
    const item=buildItems[index];
    const count=item.count(land);
    const awaitingServer=item.type==='buildCrate' ? !(state.freePlacement>=4) : item.defense ? !(state.freePlacement>=3) : item.footprint&&!state.freePlacement;
    button.setAttribute('aria-disabled',String(awaitingServer||(!count&&!canBuyKit(item))));
    button.setAttribute('aria-pressed',String(item===blueprint));
    const crop=item.type==='auto'?localCrops()[botCrop[pose.area]].name:null;
    const detail=awaitingServer?'Available after server update':!count&&item.kitCost&&state.freePlacement>=5
      ? (canBuyKit(item)?`Buy & place · ${item.kitCost} CR`:`Need ${item.kitCost} CR`)+(crop?` · ${crop}`:'')
      :`${count} available`+
      (item.type==='buyPlot'?` · ${expansionCost} CR`:item.type==='buildCrate'?` · ${crateCost} CR`:crop?` · ${crop}`:'');
    button.dataset.detail=detail;
    button.setAttribute('aria-label',`${item.name}, ${detail}`);
  });
  renderBuildHighlight();
}
function placementFor(index){
  const land=currentLand();
  if(blueprint.type==='movePlot'&&!movingBed){
    return {issue:'Aim at the grow bed you want to move.', picking:true};
  }
  if(blueprint.footprint){
    const aim=currentGround();
    const {defense,footprint}=blueprint;
    let point=aim&&{x:aim.x,z:aim.z,defense,turned};
    if(point&&bedSnapping&&['buyPlot','movePlot'].includes(blueprint.type)){
      let closest=1.5,snapped=null;
      for(const [bedIndex,bed] of land.plots.entries()){
        if(!bed||bedIndex===movingBed?.index)continue;
        for(const [dx,dz] of [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]]){
          const candidate={x:bed.x+dx*bedFootprint.halfWidth*2,z:bed.z+dz*bedFootprint.halfDepth*2};
          const distance=Math.hypot(candidate.x-point.x,candidate.z-point.z);
          if(distance<closest){closest=distance;snapped=candidate;}
        }
      }
      if(snapped)point={...point,...snapped};
    }
    if(point&&fenceSnapping&&defense==='fence'){
      const own=defenseFootprint('fence',turned);
      let closest=1.5,snapped=null;
      for(const fence of land.structures??[]){
        if(fence.defense!=='fence')continue;
        const other=defenseFootprint('fence',fence.turned);
        const offsets=Boolean(turned)===Boolean(fence.turned)
          ? turned?[[0,own.halfDepth+other.halfDepth],[0,-own.halfDepth-other.halfDepth]]
            :[[own.halfWidth+other.halfWidth,0],[-own.halfWidth-other.halfWidth,0]]
          :[-1,1].flatMap(x=>[-1,1].map(z=>[x*(own.halfWidth+other.halfWidth),z*(own.halfDepth+other.halfDepth)]));
        for(const [dx,dz] of offsets){
          const candidate={x:fence.x+dx,z:fence.z+dz};
          const distance=Math.hypot(candidate.x-point.x,candidate.z-point.z);
          if(distance<closest){closest=distance;snapped=candidate;}
        }
      }
      if(snapped)point={...point,...snapped};
    }
    const peers=Object.entries(state.players).filter(([key])=>key!==id).map(([,peer])=>peer);
    const size=defense ? defenseFootprint(defense,turned) : footprint;
    let issue=placementIssue(pose.area,point,size,pose,[...land.plots,...(land.structures??[])],peers,movingBed?.index);
    if(movingBed){
      const original=land.plots[movingBed.index];
      if(original?.x!==movingBed.x||original?.z!==movingBed.z)issue='That bed moved. Select it again.';
      else if(state.freePlacement===true&&Math.hypot(pose.x-original.x,pose.z-original.z)>placementReach)issue='Stay close to the bed you are moving.';
      else if(land.raid.insects.some(insect=>insect.index===movingBed.index||insect.targets?.includes(movingBed.index))||land.raid.venom?.some(shot=>!shot.resolved&&shot.index===movingBed.index))issue='This bed is under attack.';
    }
    return {kind:blueprint.type==='buildCrate'?'crate':defense??'ground',point,issue,index:movingBed?.index};
  }
  const plot=land.plots[index];
  return {
    kind:blueprint.type,point:plot,index,
    issue:plot&&blueprint.accepts(plot)?'':'Aim at a compatible grow bed.',
  };
}
async function placeBuild(index){
  const item=blueprint;
  const land=currentLand();
  if(placing||!canPlaceBlueprint(land))return;
  const placement=placementFor(index);
  if(placement.picking){
    const plot=land.plots[index];
    if(plot)movingBed={index,x:plot.x,z:plot.z};
    return;
  }
  if(placement.issue)return;
  const {type,defense}=item;
  const {area,x,z}=pose;
  const ground=item.footprint?{
    placeX:placement.point.x,placeZ:placement.point.z,fromX:movingBed?.x,fromZ:movingBed?.z,turned:placement.point.turned,
  }:{};
  placing=true;
  try {
    const next=await send({type,defense,buyMissingKit,index:placement.index,crop:botCrop[area],area,x,z,...ground});
    if(blueprint===item&&/ built\.$| installed\.|^Grow bed moved\.$/.test(next?.message??'')){
      movingBed=null;
    }
  } finally {
    placing=false;
  }
}
const operations=$('.ops');
const layout=$('.layout');
const viewport=$('#viewport');
const sensitivity=$('#mouse-sensitivity');
const brightness=$('#game-brightness');
const effectsVolume=$('#effects-volume');
effectsVolume.value=String(soundEffects.volume);
$('#effects-volume-value').value=effectsVolume.value+'%';
effectsVolume.addEventListener('input',()=>{
  soundEffects.setVolume(effectsVolume.valueAsNumber);
  $('#effects-volume-value').value=effectsVolume.value+'%';
});
const musicVolume=$('#music-volume');
const backgroundMusic=new Audio('/audio/background.mp3');
backgroundMusic.loop=true;
backgroundMusic.preload='none';
const savedMusicLevel=localStorage.getItem('acre-music-level');
if(savedMusicLevel!==null&&Number.isFinite(Number(savedMusicLevel))){
  musicVolume.value=String(Math.max(0,Math.min(100,Number(savedMusicLevel))));
}else{
  const oldVolume=localStorage.getItem('acre-music-volume');
  if(oldVolume!==null&&Number.isFinite(Number(oldVolume))){
    const level=Math.max(0,Math.min(3,Number(oldVolume)));
    musicVolume.value=String(Math.round(level/.06));
  }
}
function playBackgroundMusic(){
  if(!document.hidden&&backgroundMusic.volume>0&&backgroundMusic.paused){
    backgroundMusic.play().catch(()=>{});
  }
}
function applyMusicVolume(){
  backgroundMusic.volume=musicVolume.valueAsNumber*.0006;
  $('#music-volume-value').value=musicVolume.value+'%';
  if(!backgroundMusic.volume)backgroundMusic.pause();
}
applyMusicVolume();
musicVolume.addEventListener('input',()=>{
  applyMusicVolume();
  localStorage.setItem('acre-music-level',musicVolume.value);
  playBackgroundMusic();
});
document.addEventListener('pointerdown',playBackgroundMusic);
document.addEventListener('keydown',playBackgroundMusic);
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)backgroundMusic.pause();
  else playBackgroundMusic();
});

const resumeView=$('#resume-view');
const devCredits=$('#dev-credits');
const devFlight=$('#dev-flight');
devFlight.checked=localStorage.getItem('acre-dev-flight')==='true';
devFlight.addEventListener('change',()=>{
  localStorage.setItem('acre-dev-flight',String(devFlight.checked));
  setDevFlightEnabled(Boolean(state?.devTools&&devFlight.checked));
});
const creditAmount=$('#credit-amount');
const devStatus=$('#dev-action-status');
const startRaidButton=$('#dev-start-raid');

const farmEquipment=[
  {name:'Multi-tool', icon:'hoe', tool:'harvest'},
  {name:'Watering can', icon:'can', tool:'water'},
  ...['Wheat','Carrots','Tomatoes','Cotton'].map((name,crop)=>({name:name+' seeds',icon:'seed-'+name.toLowerCase(),tool:'plant',crop})),
];
const orchardEquipment=[
  ...farmEquipment.slice(0,2),
  ...orchardCrops.map(({seedName,icon},crop)=>({name:seedName+' seeds',icon:'seed-'+icon,tool:'plant',crop})),
];
function currentLand(){
  return pose.area==='orchard'?state?.orchard:state;
}
function multiToolHasTarget(){
  return state&&pose.area!=='city'&&equipment[equipped].tool==='harvest'
    &&hoeTarget([...currentLand().raid.insects,...(currentLand().trail?.insects??[])],pose,pose,Date.now()+state.offset);
}
function localCrops(){
  return pose.area==='orchard'?orchardCrops:state.crops;
}
let equipment=farmEquipment;
const slots=$('#hotbar-slots');
let hotbarKey='';
function renderHotbar(){
  const orchard=pose.area==='orchard';
  const key=orchard+':'+Boolean(state?.shotgun);
  if(key!==hotbarKey){
    hotbarKey=key;
    equipment=[...(orchard?orchardEquipment:farmEquipment)];
    if(state?.shotgun)equipment.push({name:'Shotgun',icon:'shotgun',tool:'defend'});
    if(equipped>=equipment.length)equipped=0;
    slots.innerHTML=equipment.map((item,i)=>`<button type="button" class="hot-slot" data-slot="${i}" aria-pressed="false"
      title="${item.name} (${i+1})"><kbd>${i+1}</kbd><img src="/icons/${item.icon}.png" alt=""><span class="hot-count"></span></button>`).join('');
  }
  const player=state?.players[id];
  const item=equipment[equipped];
  holdTool(item.tool);
  const label=$('#equipped');
  if(label.textContent!==item.name)label.textContent=item.name;
  Array.from(slots.children).forEach((button,i)=>{
    const data=equipment[i];
    const quantity=i===1?`${player?.water ?? 6}/${canTiers[player?.canTier ?? 0].capacity}`:data.tool==='defend'?String(state.shells):i>=2?String(currentLand()?.seeds[data.crop] ?? 0):'';
    button.setAttribute('aria-pressed',String(equipped===i));
    button.setAttribute('aria-label',data.name+(quantity?', '+quantity:''));
    const counter=button.querySelector('.hot-count');
    if(counter.textContent!==quantity)counter.textContent=quantity;
  });
}
function equip(index){
  equipped=index;
  if(equipment[index].tool==='plant'&&pose.area!=='city')botCrop[pose.area]=equipment[index].crop;
  renderHotbar();
  renderPanel();
}
slots.addEventListener('click',event=>{
  const slot=event.target.closest('[data-slot]');
  if(!slot)return;
  event.stopPropagation();
  equip(Number(slot.dataset.slot));
});
renderHotbar();

function notify(message) {
  $('#notice').textContent = message;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { $('#notice').textContent=''; }, 2900);
}
const hudNumber=new Intl.NumberFormat('en');
function farmTime(timestamp){
  const minutes=Math.floor(Math.max(0,timestamp-state.start)*1440/farmDayMs);
  const hour=Math.floor(minutes/60)%24;
  const minute=String(minutes%60).padStart(2,'0');
  const day=Math.floor(minutes/1440)+1;
  return { hour, label:`Day ${day} · ${hour%12||12}:${minute} ${hour<12?'AM':'PM'}` };
}
function renderDockShift(shift){
  const panel=$('#dock-shift');
  panel.hidden=pose.area!=='city'||!shift;
  if(panel.hidden)return;
  const sorted=shift.sorted.filter(Boolean).length;
  const total=shift.sorted.length;
  $('#dock-progress').textContent=`LOADING DOCK · ${sorted}/${total} SORTED`;
  $('#dock-task').textContent=sorted===total?`Check in at the desk to collect ${loadingDock.pay} CR.`
    :shift.carried===null?'Pick up a labeled crate with E.'
    :`Carry the crate to the ${loadingDock.bays[shift.order[shift.carried]].label} bay and press E.`;
}
function dockPrompt(station){
  const shift=state.players[id]?.dockShift;
  if(station==='dockDesk'){
    if(!shift)return `[E] Start loading dock shift · ${loadingDock.pay} CR`;
    return shift.sorted.every(Boolean)?`[E] Collect shift pay · ${loadingDock.pay} CR`:'Loading dock desk · Sort all four crates';
  }
  const index=Number(station.at(-1));
  if(station.startsWith('dockCrate'))return `[E] Pick up ${loadingDock.bays[shift.order[index]].label} crate`;
  return `[E] ${loadingDock.bays[index].label} loading bay`;
}
function renderFieldHud(){
  $('#field-hud').hidden=false;
  $('#credits').textContent=hudNumber.format(state.credits)+' CR';
  $('#hud-worth').textContent=hudNumber.format(crewNetWorth(state))+' CR';
  const player=state.players[id];
  renderDockShift(player?.dockShift);
  const health=Math.floor(player?.health??playerMaxHealth);
  $('#hud-health').textContent=`${health}/${playerMaxHealth}`;
  const healthMeter=$('#hud-health-meter');
  healthMeter.max=playerMaxHealth;
  healthMeter.value=health;
  healthMeter.classList.toggle('critical',health<=25);
  const capacity=canTiers[player?.canTier??0].capacity;
  const water=player?.water??capacity;
  const waterText=$('#hud-water');
  waterText.textContent=`${water}/${capacity}`;
  waterText.setAttribute('aria-label',`Watering can, ${water} of ${capacity} charges`);
  const pips=$('#hud-water-pips');
  if(pips.children.length!==capacity){
    pips.replaceChildren(...Array.from({length:capacity},()=>document.createElement('i')));
  }
  Array.from(pips.children).forEach((pip,index)=>pip.classList.toggle('filled',index<water));

  const {hour,label}=farmTime(state.now);
  const season=farmSeason(state.start,state.now);
  const period=hour<6||hour>=22?'Night':hour<12?'Morning':hour<18?'Afternoon':'Evening';
  $('#farm-clock').textContent=label;
  $('#hud-weather-icon').textContent=season.winter?'❄':period==='Night'||period==='Evening'?'☾':'☀';
  const orchard=pose.area==='orchard';
  const dryWind=orchard&&orchardDryWeather(state.start,state.now);
  const weather=season.winter?'Snowing':dryWind?'Dry wind':orchard&&hour<12?'Dry wind at noon':`Clear ${period.toLowerCase()}`;
  $('#farm-season').textContent=`Year ${season.year} · ${season.name} ${season.day}/${seasonDays} · ${weather}`;
  const market=winterMarket(state.start,state.now);
  if(market.forecast||season.winter&&season.day===1){
    $('#farm-season').textContent+=market.open?' · Night Market at the city loading dock':market.forecast?' · Tomorrow 6 PM: Winter Night Market seeks wheat':' · Night Market at the city loading dock, 6 PM';
  }
  const payday=$('#farm-payday');
  const hands=[...state.farmhands,...state.orchard.farmhands];
  const nextWage=Math.min(...hands.map(hand=>hand.nextWage));
  payday.hidden=!hands.length;
  if(hands.length){
    const due=nextWage<=state.now;
    const count=hands.filter(hand=>due?hand.nextWage<=state.now:hand.nextWage===nextWage).length;
    const amount=count*farmhandWage;
    payday.textContent=due?`Wages due · ${amount} CR`:`Next wage · ${farmTime(nextWage).label} · ${amount} CR`;
    payday.classList.toggle('wages-due',due);
  }
}
const pendingTransfers=new Set();
function send(action={}) {
  const epoch = session;
  request = request.then(async () => {
    if(epoch!==session) return;
    try {
      const response=await fetch('/api/game',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({room:code,id,name,x:pose.x,y:pose.y,z:pose.z,area:pose.area,tractorYaw:pose.yaw,respawnAt:state?.players[id]?.respawnAt,...action}),
        signal:AbortSignal.timeout(4500),
      });
      if(!response.ok) throw new Error('Farm link disconnected');
      const next=await response.json();
      if(epoch!==session) return;
      const previousState=state;
      soundEffects.events(next,previousState,pose);
      const lastHurt=previousState?.players[id]?.hurtAt??0;
      pendingTransfers.delete(action);
      state={...next,offset:next.now-Date.now()};
      if((state.players[id]?.hurtAt??0)>lastHurt&&entered){
        $('#hurt-flash').animate([{opacity:1},{opacity:0}],{duration:300});
      }
      $('#status').textContent='FARM LINK ONLINE';
      $('#roomTag').textContent=code;
      devCredits.hidden=!state.devTools;
      setDevFlightEnabled(Boolean(state.devTools&&devFlight.checked));
      creditAmount.placeholder=String(state.credits);
      const previousArea=pose.area;
      updateWorld(state,id,!previousState);
      if(pose.area!==previousArea){
        clearPlacement();
        openCrate=null;
        if(farmhandMenu.open){
          farmhandMenu.close();
          closeGameMenu();
        }
        if(buildMenu.open){
          buildMenu.close();
          closeGameMenu();
        }
      }
      if(buildMenu.open)renderBuildWheel();
      renderHotbar();
      renderFieldHud();
      renderRaidAlert();
      renderLesson();
      if(action.type==='shootInsect'&&(['Insect stopped.','Shot missed.'].includes(state.message)||state.message.startsWith('Insect hit · '))){
        animateHeldTool('defend');
        $('#shot-flash').animate([{opacity:.88},{opacity:0}],{duration:180});
      }
      if(action.type==='shootInsect'&&!['Out of shells.','Buy a shotgun at a supply trailer first.'].includes(state.message))soundEffects.effect('shotgun');
      if(action.type==='swingHoe'&&state.message?.startsWith('Insect'))soundEffects.effect('impact');
      if(action.type==='farm'){
        if(state.message==='Bed tilled.'||state.message.startsWith('Harvested ')){animateHeldTool('harvest');soundEffects.effect('impact');}
        if(state.message==='Irrigation started.'){animateHeldTool('water');soundEffects.effect('water');}
      }
      const board=state.contractBoard, previousBoard=previousState?.contractBoard;
      if(board?.offer?.id!==previousBoard?.offer?.id){
        contractMessage='';
      }
      if(entered&&previousBoard?.offer&&!board?.offer&&board?.offers?.length&&!state.message){
        notify('New contracts available at the Homestead hub.');
      }
      if(state.message){
        if(action.type==='acceptCropContract'||action.type==='deliverCropContract'){
          contractMessage=state.message;
          if(contractHub.open&&(state.message.startsWith('Contract accepted.')||state.message.startsWith('Contract fulfilled.'))){
            resumeGame(contractHub);
            notify(state.message);
          }
        }
        else if(action.type==='setFarmhandPriority'&&farmhandMenu.open)$('#farmhand-message').textContent=state.message;
        else if(action.type==='crateTransfer'&&operationsMenu.open)inventoryMessage=state.message;
        else if(action.type==='exchangeOrder'&&exchangeDialog.open)exchangeView.message.textContent=state.message;
        else if(action.type==='setCredits'||action.type==='startRaid')devStatus.textContent=state.message;
        else if(shop.open)$('#shop-message').textContent=state.message;
        else notify(state.message);
      }
      if(shop.open)renderShop();
      if(contractHub.open)renderContractHub();
      if(farmhandMenu.open)renderFarmhandMenu();
      if(farmerHq.open){renderHqUpgrades();renderHqCrew();renderHqContracts();}
      if(exchangeDialog.open)exchangeView.render(state);
      renderPanel();
      return next;
    } catch {
      pendingTransfers.delete(action);
      if(epoch===session){
        $('#status').textContent='RECONNECTING';
        if(action.type){
          const message='Farm link interrupted. Check the shared state before retrying.';
          if(action.type==='acceptCropContract'||action.type==='deliverCropContract'){contractMessage=message;if(contractHub.open)renderContractHub();}
          else if(action.type==='setFarmhandPriority'&&farmhandMenu.open)$('#farmhand-message').textContent=message;
          else if(action.type==='crateTransfer'&&operationsMenu.open){inventoryMessage=message;renderPanel();}
          else if(action.type==='exchangeOrder'&&exchangeDialog.open)exchangeView.message.textContent=message;
          else if(action.type==='setCredits'||action.type==='startRaid')devStatus.textContent=message;
          else if(shop.open)$('#shop-message').textContent=message;
          else notify(message);
        }
      }
    }
  });
  return request;
}
function control(label, action, index, disabled=false, primary=false) {
  return `<button class="${primary?'primary':'outline'}" data-action="${action}" data-index="${index}" ${disabled?'disabled':''}>${label}</button>`;
}
const tutorialCard=$('#tutorial-card');
const tutorialSetting=$('#show-tutorial');
tutorialSetting.checked=localStorage.getItem('acre-show-tutorial')!=='false';
tutorialSetting.addEventListener('change',()=>{
  localStorage.setItem('acre-show-tutorial',String(tutorialSetting.checked));
  if(state)renderLesson();
});
const lessons=[
  ['Till a grow bed','Use WASD to walk to the beds west of the road. Equip the Multi-tool [1], aim at the soil, and left-click.'],
  ['Plant wheat','Equip wheat seeds [3], aim at the tilled soil, and left-click.'],
  ['Water your wheat','Equip the watering can [2] and left-click the planted bed. The soil darkens when watered, and wheat grows twice as fast.'],
  ['Harvest the wheat','Look at the bed to check the time left. Equip the Multi-tool [1] and left-click when it’s ready. You’ll need two wheat for the starter order.'],
  ['Deliver your wheat',`Aim at the Homestead trailer counter and press E. Deliver ${starterWheatOrder.units} wheat for ${starterWheatOrder.payout} CR, enough to buy a sprinkler.`],
  ['Buy and place a sprinkler',`Open the build wheel [B], choose Sprinkler, then aim at a grow bed and left-click to buy and place one for ${sprinklerCost} CR.`],
  ['Install the sprinkler','Open the build wheel [B] and choose Sprinkler. Aim at a grow bed and left-click to install your kit.'],
];
function renderLesson(){
  const panel=$('#field-notes');
  panel.hidden=pose.area!=='farm'||active!=='farm';
  const starterOrder=state.lesson===4&&!state.starterWheatDelivered;
  const wheatNeeded=starterOrder?Math.max(0,starterWheatOrder.units-availableCropStock(state,0)):0;
  const lesson=wheatNeeded
    ? ['Harvest more wheat',`Harvest ${wheatNeeded} more wheat for the starter order.`]
    : lessons[state.lesson];
  tutorialCard.hidden=!tutorialSetting.checked||pose.area!=='farm'||!lesson;
  const stepKey=state.lesson+':'+Boolean(state.starterWheatDelivered)+':'+wheatNeeded;
  if(panel.dataset.step===stepKey)return;
  panel.dataset.step=stepKey;
  const progress=`${state.lesson+1} / ${lessons.length}`;
  if(lesson){
    $('#tutorial-step').textContent='STARTER TUTORIAL · '+progress;
    $('#tutorial-title').textContent=lesson[0];
    $('#tutorial-hint').textContent=lesson[1];
  }
  panel.innerHTML=lesson
    ? `<small>CREW OBJECTIVE · ${progress}</small><strong>${lesson[0]}</strong><p>${lesson[1]}</p>`
    : '<small>STARTER OBJECTIVES COMPLETE</small><strong>Watering is automated</strong><p>Plant another crop in the sprinkler bed, or check Contracts for your next shipment.</p>';
}
function renderRaidAlert(){
  const alert=$('#raid-alert');
  const raid=pose.area==='city'?null:currentLand()?.raid;
  let label='';
  if(raid?.insects.length){
    const countdown=Math.ceil((Math.min(...raid.insects.map(insect=>insect.leavesAt))-state.now)/1000);
    const approach=raid.approach?' from the '+raid.approach:'';
    label=countdown>0?`Insect raid approaching${approach} · ${countdown}s`:`Crop raid · ${raid.insects.length} ${raid.insects.length===1?'insect':'insects'}`;
  }else if(raid?.venom?.some(shot=>!shot.resolved)){
    label='Crop raid · Venom incoming';
  }else if(raid?.resultUntil>state.now){
    label=raid.result;
  }
  alert.hidden=!label;
  if(alert.textContent!==label)alert.textContent=label;
}
const inventorySize=18;
const defaultInventoryOrder=Array.from({length:inventorySize},(_,index)=>index);
function inventoryLayoutKey(){
  return 'acre-inventory-layout:'+code+':'+(pose.area==='orchard'?'orchard':'farm');
}
function inventoryOrder(){
  try{
    const saved=JSON.parse(localStorage.getItem(inventoryLayoutKey()));
    if(Array.isArray(saved)&&saved.length===inventorySize&&new Set(saved).size===inventorySize
      &&saved.every(index=>Number.isInteger(index)&&index>=0&&index<inventorySize))return saved;
  }catch{}
  return [...defaultInventoryOrder];
}
function splitInventoryKey(){return inventoryLayoutKey()+':stacks';}
function splitInventory(){
  try{return JSON.parse(localStorage.getItem(splitInventoryKey()))??{};}catch{return {};}
}
function crewStackCounts(land){
  const splits=splitInventory();
  const remaining=[...land.seeds,...land.stock];
  const allocated={};
  for(const [slot,stack] of Object.entries(splits)){
    if(!Number.isInteger(stack.index)||stack.index<0||stack.index>7||!Number.isInteger(stack.count)||stack.count<=0)continue;
    const count=Math.min(stack.count,remaining[stack.index]);
    if(count){allocated[slot]={index:stack.index,count};remaining[stack.index]-=count;}
  }
  localStorage.setItem(splitInventoryKey(),JSON.stringify(allocated));
  return {allocated,remaining};
}
function previewInventory(land){
  if(!pendingTransfers.size)return land;
  const copy=inventory=>({...inventory,seeds:[...inventory.seeds],stock:[...inventory.stock]});
  const preview={...copy(land),structures:[...(land.structures??[])]};
  const copiedCrates=new Set();
  for(const {area,crate,category,crop,direction,all,units} of pendingTransfers){
    if((area==='orchard')!==(pose.area==='orchard'))continue;
    const original=preview.structures[crate];
    const storage=storageSpecs[original?.kind];
    if(!storage)continue;
    if(!copiedCrates.has(crate)){
      preview.structures[crate]=copy(original);
      copiedCrates.add(crate);
    }
    const container=preview.structures[crate];
    const storing=direction==='store';
    const source=storing?preview:container;
    const destination=storing?container:preview;
    const space=storing?Math.max(0,storageCapacity(container)-crateLoad(container)):Infinity;
    const quantity=Math.min(source[category][crop],space,units??(all?Infinity:1));
    source[category][crop]-=quantity;
    destination[category][crop]+=quantity;
  }
  return preview;
}
function inventoryView(land,crops){
  const crate=land.structures?.[openCrate];
  const entries=['seeds','stock'].flatMap(category=>crops.map((crop,i)=>({
    category,i, icon:(category==='seeds'?'seed-':'')+(crop.icon??crop.name.toLowerCase()), name:category==='seeds'?`${crop.seedName??crop.name} seeds`:crop.name,
  })));
  const slot=(entry,key,count,position=null)=>{
    const at=position===null?'':` data-slot="${position}"`;
    if(!count)return `<span class="item-slot item-empty"${at} aria-hidden="true"></span>`;
    const icon=`/icons/${entry.icon}.png`;
    const art=`<img src="${icon}" alt="" draggable="false"><span>${count}</span>`;
    const label=`${entry.name}, ${count}`;
    return key===null?`<div class="item-slot"${at} draggable="true" aria-label="${label}" title="${label}">${art}<span class="item-sr">${label}</span></div>`
      :`<button type="button" class="item-slot"${at} data-action="selectItem" data-index="${key}" draggable="true" aria-pressed="${selectedItem===key}" aria-label="${label}" title="${label}">${art}</button>`;
  };
  const player=state.players[id];
  const tools=[
    [{icon:'hoe',name:'Multi-tool'},null,1],
    [{icon:'can',name:'Watering can'},null,`${player?.water??6}/${canTiers[player?.canTier??0].capacity}`],
  ];
  const gear=[
    [{icon:'shotgun',name:'Shotgun'},null,state.shotgun?1:0],
    [{icon:'shotgun',name:'Shells'},null,state.shotgun?state.shells:0],
  ];
  const stacks=source=>entries.map((entry,key)=>[entry,key,source[entry.category][entry.i]]);
  const crewItems=[...tools,...stacks(land),...gear];
  const {allocated,remaining}=crewStackCounts(land);
  for(let i=0;i<8;i++)crewItems[i+2][2]=remaining[i];
  const crewGrid=inventoryOrder().map((index,position)=>{
    const split=allocated[index];
    const [entry,key,count]=split?[entries[split.index],split.index,split.count]:crewItems[index]??[];
    return slot(entry,key,count,position);
  }).join('');
  const item=entries[selectedItem];
  const stored=crate?crateLoad(crate):0;
  const storage=storageSpecs[crate?.kind];
  return `<h2 class="section-title">CREW INVENTORY</h2><div class="item-grid" data-inventory="crew">${crewGrid}</div>
    ${crate?`<h2 class="section-title">${storage.label.toUpperCase()} · ${stored} / ${storageCapacity(crate)}</h2>
      <div class="item-grid" data-inventory="storage">${stacks(crate).map(stack=>slot(...stack)).join('')}</div>
`
      :`<p class="helper">${item?`${item.name} · ${land[item.category][item.i]} in crew inventory`:'Drag items to rearrange this inventory. Open a shed or crate with E to transfer stacks.'}</p>`}`;
}
let contractMessage='';
function contractView(atHub=false){
  const {offer,offers=[],last}=state.contractBoard??{};
  const crop=offer&&state.crops[offer.crop];
  const lastCrop=last&&state.crops[last.crop].name;
  const summary=last?(last.result==='delivered'
    ? `<p>Last order: ${lastCrop} delivered for ${last.reward} CR.</p>`
    : `<p>Last order: ${lastCrop} expired.</p>`):'';
  const heading='<h2 class="section-title">CROP CONTRACTS</h2>';
  const note=`<p class="helper">${atHub?'Orders use crew inventory and Homestead storage. Manual delivery requires crops in crew inventory at the Homestead cargo pod. A hired courier delivers from the shed. The contract clock pauses in winter.':'Accept and deliver orders at the contract hub beside the Homestead shed.'}</p>`;
  const pod=state.contractBoard?.pod;
  const landing=pod?.phase==='landing'&&state.now<pod.at+contractPodFlightMs;
  if(!offer){
    const cards=offers.map(order=>`<div class="card">
      <div class="row"><strong>${state.crops[order.crop].name} · ${order.units} units</strong><span class="chip">${order.reward} CR</span></div>
      <p>${order.hours} in-game hours · ${availableCropStock(state,order.crop)} in stock</p>
      ${atHub?control('Accept order','acceptCropContract',order.id,false,true):''}
    </div>`).join('');
    return heading+`<div class="contract-options">${cards}</div>${summary}${note}<p class="helper" role="status">${contractMessage}</p>`;
  }
  const available=availableCropStock(state,offer.crop);
  return heading+`<div class="card">
    <div class="row"><strong>${crop.name} · ${offer.units} units</strong><span class="chip">${offer.reward} CR</span></div>
    <p>Due in <span data-contract-timer>—</span></p>
    <p>Available stock ${available}/${offer.units}</p>
    ${atHub&&pose.area==='farm'?control(landing?'Cargo pod landing…':'Deliver order','deliverCropContract',offer.id,landing||available<offer.units,true):''}
    </div>${summary}${note}<p class="helper" role="status">${contractMessage}</p>`;
}
function contractTime(deadline){
  if(!Number.isFinite(deadline))return '—';
  const remaining=Math.max(0,Math.ceil((deadline-cropTime(state.start,state.now))*1440/farmDayMs));
  const hours=Math.floor(remaining/60);
  return hours?`${hours}h ${remaining%60}m`:`${remaining}m`;
}
function renderPanel(){
  if(!state||inventoryDrag&&operationsMenu.open&&active==='inventory')return;
  const land=currentLand();
  const {plots}=land;
  const crops=localCrops();
  let html;
  if(active==='inventory'){
    html=inventoryView(previewInventory(land),crops);
  }else if(active==='farm'){
    const built=plots.filter(Boolean);
    const installed=built.filter(p=>p.auto!==null).length;
    const hands=land.farmhands;
    html=`<h2 class="section-title">FARMHANDS · ${hands.length} / ${farmhandLimit}</h2>
      ${hands.length
        ? `<div class="card"><p>${hands.length*farmhandWage} CR per farm day for the crew. ${pose.area==='orchard'?'Planting requires a storage shed.':'Store seeds in the shed for farmhands.'}</p>
          ${hands.map((hand,i)=>`<div class="row"><span>Farmhand ${i+1} · ${hand.task}</span><span class="chip">WATER ${hand.water}/${canTiers[hand.canTier].capacity}</span></div>`).join('')}</div>`
        : `<div class="card"><p>Hire at the trailer for ${farmhandHireCost} CR. Wages are ${farmhandWage} CR per farm day.</p></div>`}
      <h2 class="section-title">AUTOMATION</h2>
      <div class="card"><div class="row"><strong>Sprinkler</strong><span class="chip">${land.sprinklers} kits</span></div>
      <p>Install from the build wheel [B]. The sprinkler waters new crops automatically.</p></div>
      <div class="card"><div class="row"><strong>Grow bot</strong><span class="chip">${land.kits} kits</span></div>
      <p>Uses crew seeds and its own water supply. Equip a seed to assign it, then install with the build wheel [B]. ${installed}/${built.length} installed.</p>
      </div><h2 class="section-title">FIELD GUIDE</h2><div class="card"><p>Approach a bed and aim at it. Equip seeds to plant, the can to water, or the Multi-tool to till and harvest. Left-click the bed to use the equipped item. Buy seeds at the trailer and refill your can at the well. Each harvest yields one crop.${pose.area==='orchard'?' Trees regrow after picking. Water them to halve the remaining wait.':''}</p></div>`;
  } else {
    html=contractView();
  }
  const panel=$('#panel');
  if(panel.dataset.render!==html){
    const focused=panel.contains(document.activeElement)?document.activeElement.dataset:null;
    const selector=focused?.action?`[data-action="${focused.action}"][data-index="${focused.index}"]`:null;
    panel.innerHTML=html;
    panel.dataset.render=html;
    if(selector)panel.querySelector(selector)?.focus({preventScroll:true});
  }
  updateContractTimer(panel);
}
function updateContractTimer(container){
  const timer=container.querySelector('[data-contract-timer]');
  if(!timer)return;
  const board=state.contractBoard;
  timer.textContent=contractTime(board?.offer?.deadline);
}
function renderContractHub(){
  const html=contractView(true);
  if(hubContent.dataset.render!==html){
    const action=hubContent.contains(document.activeElement)?document.activeElement.dataset.action:null;
    hubContent.innerHTML=html;
    hubContent.dataset.render=html;
    if(action)hubContent.querySelector(`[data-action="${action}"]:enabled`)?.focus();
  }
  updateContractTimer(hubContent);
}
hubContent.addEventListener('click',event=>{
  const button=event.target.closest('button[data-action]');
  if(button)send({type:button.dataset.action,index:Number(button.dataset.index)});
});
$('#contract-hub-close').addEventListener('click',()=>resumeGame(contractHub));
contractHub.addEventListener('cancel',event=>{
  event.preventDefault();
  contractHub.close();
  closeGameMenu();
  resumeView.hidden=false;
});
function renderFarmhandMenu(){
  const hand=currentLand()?.farmhands?.[selectedFarmhand];
  if(!hand)return;
  const crops=localCrops();
  const carried=crops[hand.carriedCrop];
  const water=`${hand.water}/${canTiers[hand.canTier].capacity}`;
  const inventory=[
    {name:'Watering can',icon:'can',count:water},
    carried&&{name:carried.name,icon:carried.icon??carried.name.toLowerCase(),count:1},
    null,null,
  ];
  const priority=hand.plantPriority??crops.map((_,i)=>i);
  const html=`<h3>Inventory</h3>
    <div class="item-grid farmhand-inventory">${inventory.map(item=>item
      ? `<div class="item-slot" title="${item.name}"><img src="/icons/${item.icon}.png" alt="${item.name}"><span>${item.count}</span></div>`
      : '<div class="item-slot item-empty" aria-label="Empty slot"></div>').join('')}</div>
    <h3>Planting priority</h3>
    <p>Plants the first crop on this list with seeds in the storage shed.</p>
    <ol class="farmhand-priority">${priority.map((crop,index)=>`<li class="row">
      <span>${index+1}. ${crops[crop].name}</span>
      <div>
        <button type="button" class="outline" data-crop="${crop}" data-move="-1" aria-label="Move ${crops[crop].name} up" ${index===0?'disabled':''}>↑</button>
        <button type="button" class="outline" data-crop="${crop}" data-move="1" aria-label="Move ${crops[crop].name} down" ${index===priority.length-1?'disabled':''}>↓</button>
      </div></li>`).join('')}</ol>`;
  if(farmhandContent.dataset.render===html)return;
  const focused=document.activeElement?.dataset;
  farmhandContent.innerHTML=html;
  farmhandContent.dataset.render=html;
  if(focused?.crop!==undefined&&focused.move){
    const buttons=[...farmhandContent.querySelectorAll(`[data-crop="${focused.crop}"]:enabled`)];
    (buttons.find(button=>button.dataset.move===focused.move)??buttons[0])?.focus();
  }
}
function openFarmhandMenu(index){
  if(index===null||!currentLand()?.farmhands?.[index])return;
  selectedFarmhand=index;
  $('#farmhand-title').textContent=`Farmhand ${index+1}`;
  $('#farmhand-message').textContent='';
  renderFarmhandMenu();
  farmhandMenu.showModal();
  setBusy(true);
}
farmhandContent.addEventListener('click',async event=>{
  const button=event.target.closest('button[data-move]');
  const hand=currentLand()?.farmhands?.[selectedFarmhand];
  if(!button||!hand||savingFarmhandPriority)return;
  const priority=[...(hand.plantPriority??localCrops().map((_,i)=>i))];
  const from=priority.indexOf(Number(button.dataset.crop));
  const to=from+Number(button.dataset.move);
  if(from<0||to<0||to>=priority.length)return;
  [priority[from],priority[to]]=[priority[to],priority[from]];
  savingFarmhandPriority=true;
  try {
    await send({type:'setFarmhandPriority',index:selectedFarmhand,priority});
  } finally {
    savingFarmhandPriority=false;
  }
});
$('#farmhand-close').addEventListener('click',()=>resumeGame(farmhandMenu));
farmhandMenu.addEventListener('cancel',event=>{
  event.preventDefault();
  farmhandMenu.close();
  closeGameMenu();
  resumeView.hidden=false;
});
function renderShop(){
  const bulk=pose.area==='city';
  shop.querySelector('.eyebrow').hidden=bulk;
  shop.querySelector('nav').hidden=bulk;
  if(bulk){
    $('#shop-title').textContent='Monsango';
    $('#shop-balance').textContent=state.credits+' CR';
    const shed=state.structures.find(structure=>structure.kind==='shed');
    const space=shed?storageCapacity(shed)-crateLoad(shed):0;
    const quantities=`<div class="bulk-seed-quantities" role="group" aria-label="Seed purchase quantity">${bulkSeedSizes.map(units=>
      `<button type="button" class="outline" data-bulk-quantity="${units}" aria-pressed="${units===bulkSeedQuantity}">${units.toLocaleString()}</button>`).join('')}</div>`;
    const html=quantities+'<p class="bulk-seed-note">Delivered to your storage shed · 20% off trailer prices · '+space.toLocaleString()+' spaces available</p>'+state.crops.map((crop,i)=>{
      const cost=bulkSeedPrice(crop,bulkSeedQuantity);
      return `<div class="card row bulk-seed-card"><div><strong>${crop.name} seeds</strong><p>${(shed?.seeds[i]??0).toLocaleString()} in storage shed</p></div><button type="button" class="outline" data-action="buyBulkSeeds" data-index="${i}" data-units="${bulkSeedQuantity}" ${state.credits<cost||space<bulkSeedQuantity?'disabled':''}>Buy · ${cost.toLocaleString()} CR</button></div>`;
    }).join('');
    const stock=$('#shop-stock');
    if(stock.dataset.render!==html){stock.innerHTML=html;stock.dataset.render=html;}
    return;
  }
  const land=currentLand();
  const {seeds,enrichedSoil}=land;
  const {credits}=state;
  const crops=localCrops();
  $('#shop-title').textContent=pose.area==='orchard'?'Orchard trailer':'Farm trailer';
  const player=state.players[id];
  const nextCan=canTiers[player.canTier+1];
  $('#shop-balance').textContent=`${credits} CR · WATER ${player.water}/${canTiers[player.canTier].capacity}`;
  shop.querySelectorAll('[data-shop-page]').forEach(button=>{
    button.setAttribute('aria-pressed',String(button.dataset.shopPage===shopPage));
  });
  const {units,payout}=starterWheatOrder;
  const order=pose.area==='farm'&&!state.starterWheatDelivered
    ? `<h3 class="section-title">STARTER ORDER</h3>
      <div class="card row"><div><strong>First wheat delivery</strong><p>${Math.min(availableCropStock(land,0),units)}/${units} wheat in stock · ${payout} CR reward</p></div>
      ${control('Deliver wheat','deliverStarterWheat',0,availableCropStock(land,0)<units,true)}</div>`
    : '';
  const seedHeading=pose.area==='orchard'?`SEED PACKS · ${orchardSeedPack} SEEDS EACH`:'SEEDS · 1 PER PURCHASE';
  const html=shopPage==='defense'
    ? `    <div class="card row"><div><strong>Shotgun</strong><p>Defend crops from giant insects. Equip in slot 7.</p></div>
      ${control(state.shotgun?'Owned':'Buy · '+shotgunCost+' CR','buyShotgun',0,state.shotgun||credits<shotgunCost)}</div>
    <div class="card row"><div><strong>Shells ×${shellPack}</strong><p>${state.shells} in crew supply.</p></div>
      ${control('Buy · '+shellPackCost+' CR','buyShells',0,credits<shellPackCost)}</div>`
    : `<div class="shop-column"><h3 class="section-title">${seedHeading}</h3>
    ${crops.map((c,i)=>`<div class="card row"><div><strong style="color:${c.color}">${c.seedName??c.name} seeds</strong><p>${seeds[i]} in crew stock · ${c.growthHours}h watered${pose.area==='orchard'?(orchardCropHandlesDryWeather(i)?' · Dry-wind tolerant':' · Dry wind slows new growth until watered'):''}</p></div>
      ${control('Buy · '+c.seedCost+' CR','seedPack',i,credits<c.seedCost)}</div>`).join('')}
    <h3 class="section-title">FARM CREW</h3>
    <div class="card row"><div><strong>Farmhands · ${land.farmhands.length} / ${farmhandLimit}</strong><p>${farmhandWage} CR each per ${farmDayMs/60000}-minute farm day. Each carries their own can and plants from shed stock.${pose.area==='orchard'?' The orchard has no storage shed.':''}</p></div>
      ${control(land.farmhands.length>=farmhandLimit?'Crew full':'Hire · '+farmhandHireCost+' CR','hireFarmhand',0,land.farmhands.length>=farmhandLimit||credits<farmhandHireCost)}</div>
    </div><div class="shop-column">${order}<h3 class="section-title">UPGRADES</h3>
    <div class="card row"><div><strong>Watering can</strong><p>${nextCan?'Increase capacity to '+nextCan.capacity+' charges.':'Max capacity · 14 charges'}</p></div>
      ${control(nextCan?'Upgrade · '+nextCan.cost+' CR':'Maxed','canUpgrade',0,!nextCan||credits<nextCan.cost)}</div>
    <div class="card row"><div><strong>Enriched soil</strong><p>New growth cycles finish 20% sooner across the farm.</p></div>
      ${control(enrichedSoil?'Installed':'Upgrade · '+soilCost+' CR','soilUpgrade',0,enrichedSoil||credits<soilCost)}</div></div>`;
  const stock=$('#shop-stock');
  if(stock.dataset.render===html)return;
  const focused=stock.contains(document.activeElement)?document.activeElement.dataset:null;
  stock.innerHTML=html;
  stock.dataset.render=html;
  if(focused){
    const button=stock.querySelector(`[data-action="${focused.action}"][data-index="${focused.index}"]`);
    (button?.disabled?$('#shop-close'):button)?.focus({preventScroll:true});
  }
}
function openShop(){
  if(!state)return;
  setBusy(true);
  $('#shop-message').textContent='';
  renderShop();
  shop.showModal();
  $('#shop-close').focus();
}
shop.querySelectorAll('[data-shop-page]').forEach(button=>button.addEventListener('click',()=>{
  shopPage=button.dataset.shopPage;
  renderShop();
}));
$('#shop-stock').addEventListener('click',event=>{
  const quantity=event.target.closest('[data-bulk-quantity]');
  if(quantity){
    bulkSeedQuantity=Number(quantity.dataset.bulkQuantity);
    renderShop();
    $('#shop-stock').querySelector(`[data-bulk-quantity="${bulkSeedQuantity}"]`)?.focus();
    return;
  }
  const button=event.target.closest('button[data-action]');
  if(!button)return;
  const {action,index}=button.dataset;
  send({type:action,crop:Number(index),...(button.dataset.units?{units:Number(button.dataset.units)}:{})});
});
$('#exchange-close').addEventListener('click',()=>{
  exchangeDialog.close();
  setBusy(false);
  engage();
});
exchangeDialog.addEventListener('cancel',event=>{
  event.preventDefault();
  exchangeDialog.close();
  setBusy(false);
  viewport.focus();
  resumeView.hidden=false;
});
function renderHqCrew(){
  const homestead=state.farmhands?.length??0;
  const orchard=state.orchard?.farmhands?.length??0;
  const managerWage=state.specialists?.manager?farmhandWage:0;
  const defenderCount=(state.specialists?.defender?1:0)+(state.defenders?.length??0);
  const defenderWage=defenderCount*farmhandWage;
  const courierWage=state.specialists?.courier?farmhandWage:0;
  const total=(homestead+orchard)*farmhandWage+managerWage+defenderWage+courierWage;
  const payroll=`<strong>Total daily wages · ${total.toLocaleString()} CR</strong><p>Homestead farmhands · ${homestead} × ${farmhandWage} = ${homestead*farmhandWage} CR · Orchard farmhands · ${orchard} × ${farmhandWage} = ${orchard*farmhandWage} CR</p><p>Operations Manager · ${managerWage} CR/day · Raid Defenders (${defenderCount}) · ${defenderWage} CR/day · Courier · ${courierWage} CR/day</p>`;
  const payrollPanel=$('#hq-payroll');
  if(payrollPanel.innerHTML!==payroll)payrollPanel.innerHTML=payroll;
  const panel=$('#hq-crew');
  if(panel.contains(document.activeElement)&&document.activeElement.matches('input,select'))return;
  const specs=[
    ['courier','Courier',1500,'Collects active contract crops from the storage shed and walks them to the cargo pod.'],
    ['manager','Operations Manager',2500,'Restocks shed seeds from Monsango in packs of 10, in your chosen priority order. Sells harvested crops in lots of 100 at your minimum prices. Zero disables buying or selling for that crop.'],
    ['defender','Raid defender',1500,'Defends the Homestead against all raid insects. Approaches targets, aims, then fires within 28 metres. Deals 5 damage every 2 seconds.'],
  ];
  const farmhands=`<div class="card row"><div><strong>Farmhands · ${state.farmhands.length} / ${farmhandLimit}</strong><p>${farmhandWage} CR per farm day each · Works at the Homestead</p></div>
    <button type="button" class="primary" data-hire-farmhand ${state.credits<farmhandHireCost||state.farmhands.length>=farmhandLimit?'disabled':''}>Hire · ${farmhandHireCost} CR</button></div>`;
  const farmhandList=['farm','orchard'].map(area=>{
    const land=area==='farm'?state:state.orchard;
    return (land?.farmhands??[]).map((hand,index)=>`<div class="row"><span>${area==='farm'?'Homestead':'Orchard'} farmhand ${index+1}</span><button type="button" class="outline" data-fire-role="farmhand" data-fire-area="${area}" data-fire-index="${index}">Fire</button></div>`).join('');
  }).join('');
  const html=farmhands+farmhandList+specs.map(([role,name,cost,help])=>{
    const worker=state.specialists?.[role];
    return `<form class="card specialist-form" data-role="${role}"><strong>${name}${role==='defender' ? ` · ${defenderCount} / 5` : ''}</strong><p>${help}</p><p>Daily wages · ${farmhandWage} CR per farm day</p>
      ${worker?`<label><input type="checkbox" name="enabled" ${worker.enabled?'checked':''}> On duty</label>
        ${role!=='manager'?'':`<div class="manager-crops">${state.crops.map((crop,i)=>`<div class="card"><strong>${crop.name}</strong>
          <label>Seed target<input type="number" name="crop${i}" min="0" max="1000000" required value="${worker.values[i]}"></label>
          <label>Minimum sale price · CR<input type="number" name="limit${i}" min="0" max="1000000" required value="${worker.limits[i]}"></label>
          <label>Buying priority<select name="priority${i}">${[0,1,2,3].map(rank=>`<option value="${rank}" ${worker.priority.indexOf(i)===rank?'selected':''}>${rank+1}</option>`).join('')}</select></label></div>`).join('')}</div>`}

        ${role==='defender'&&defenderCount<5?`<button type="button" class="primary" data-hire-specialist="defender" ${state.credits<cost?'disabled':''}>Hire another · ${cost.toLocaleString()} CR</button>`:''}
        ${role==='courier'?'<button type="button" class="outline" data-fire-role="courier">Fire Courier</button>':role==='manager'?'<button type="button" class="outline" data-fire-role="manager">Fire Operations Manager</button>':
          Array.from({length:defenderCount},(_,index)=>`<div class="row"><span>Defender ${index+1}</span><button type="button" class="outline" data-fire-role="defender" data-fire-index="${index}">Fire</button></div>`).join('')}
        ${worker.waitingForWages?'<p>Waiting for wages</p>':''}<button type="submit" class="outline">Save settings</button>`
      :`<button type="button" class="primary" data-hire-specialist="${role}" ${state.credits<cost?'disabled':''}>Hire · ${cost.toLocaleString()} CR</button>`}</form>`;
  }).join('');
  if(panel.dataset.render!==html){panel.innerHTML=html;panel.dataset.render=html;}
}
$('#hq-crew').addEventListener('click',event=>{
  const fire=event.target.closest('[data-fire-role]');
  if(fire){
    const role=fire.dataset.fireRole;
    const cost=role==='farmhand'?farmhandHireCost:role==='manager'?2500:1500;
    const name=role==='farmhand'?'this farmhand':role==='manager'?'the Operations Manager':role==='courier'?'the Courier':'this Raid Defender';
    if(window.confirm(`Fire ${name}? You forfeit the original ${cost.toLocaleString()} CR hiring cost. This employee will leave and their daily wages will stop.`)){
      send({type:'fireEmployee',role,area:fire.dataset.fireArea,index:Number(fire.dataset.fireIndex??0)});
    }
    return;
  }
  if(event.target.closest('[data-hire-farmhand]')){
    send({type:'hireHqFarmhand'});
    return;
  }
  const button=event.target.closest('[data-hire-specialist]');
  if(button)send({type:'hireSpecialist',role:button.dataset.hireSpecialist});
});
$('#hq-crew').addEventListener('submit',event=>{
  event.preventDefault();
  const form=event.target;
  if(form.dataset.role==='manager'&&new Set(state.crops.map((_,i)=>form.elements['priority'+i].value)).size!==4){
    notify('Choose a different buying priority for each crop.');
    return;
  }
  send({type:'configureSpecialist',role:form.dataset.role,enabled:form.elements.enabled.checked,
    values:state.crops.map((_,i)=>Number(form.elements['crop'+i]?.value??0)),
    limits:state.crops.map((_,i)=>Number(form.elements['limit'+i]?.value??0)),
    priority:state.crops.map((_,i)=>i).sort((a,b)=>Number(form.elements['priority'+a]?.value)-Number(form.elements['priority'+b]?.value))});
  document.activeElement.blur();
});
function renderHqUpgrades(){
  const tier=state.contractTier??0;
  const current=contractTiers[tier],next=contractTiers[tier+1];
  const shed=state.structures.find(structure=>structure.kind==='shed');
  const nextShedTier=(shed?.storageTier??0)+1;
  const nextShed=shedTiers[nextShedTier];
  const shedHtml=`<div class="card"><strong>Storage shed · ${storageCapacity(shed).toLocaleString()} items</strong>
    ${nextShed?`<p>Expand capacity to ${nextShed.capacity.toLocaleString()} items.</p><button type="button" class="primary" data-shed-tier="${nextShedTier}" ${!shed||state.credits<nextShed.cost?'disabled':''}>Upgrade · ${nextShed.cost.toLocaleString()} CR</button>`:'<p>Fully upgraded.</p>'}</div>`;
  const html=shedHtml+`<div class="card"><strong>Contract capacity · ${current.name}</strong>
    <p>Orders of ${4*current.multiplier}–${8*current.multiplier} crops. Larger orders pay more and allow longer delivery windows.</p>
    ${next?`<p>${next.name} unlocks ${4*next.multiplier}–${8*next.multiplier} crop orders.</p><button class="primary" data-contract-tier="${tier+1}" ${state.credits<next.cost?'disabled':''}>Upgrade · ${next.cost.toLocaleString()} CR</button>`:'<p>Fully upgraded.</p>'}
    <p>${state.contractBoard?.offer?'The upgrade applies after your active contract ends.':'Upgrading refreshes available contracts.'}</p></div>`;
  const panel=$('#hq-upgrades');
  if(panel.dataset.render!==html){panel.innerHTML=html;panel.dataset.render=html;}
}
$('#hq-upgrades').addEventListener('click',event=>{
  const shedButton=event.target.closest('[data-shed-tier]');
  if(shedButton){send({type:'upgradeShed',tier:Number(shedButton.dataset.shedTier)});return;}
  const button=event.target.closest('[data-contract-tier]');
  if(button)send({type:'upgradeContracts',tier:Number(button.dataset.contractTier)});
});
function renderHqContracts(){
  const panel=$('#hq-contracts');
  const html=contractView(true);
  if(panel.dataset.render!==html){
    const focused=panel.contains(document.activeElement)?document.activeElement.dataset:null;
    panel.innerHTML=html;
    panel.dataset.render=html;
    if(focused?.action)panel.querySelector(`[data-action="${focused.action}"][data-index="${focused.index}"]:enabled`)?.focus();
  }
  updateContractTimer(panel);
}
$('#hq-contracts').addEventListener('click',event=>{
  const button=event.target.closest('button[data-action]');
  if(button)send({type:button.dataset.action,index:Number(button.dataset.index)});
});
function selectHqPage(selected){
  renderHqContracts();
  renderHqUpgrades();
  renderHqCrew();
  for(const button of hqPages){
    button.setAttribute('aria-pressed',String(button===selected));
    document.getElementById(button.getAttribute('aria-controls')).hidden=button!==selected;
  }
}
for(const button of hqPages)button.addEventListener('click',()=>selectHqPage(button));
$('#farmer-hq-close').addEventListener('click',()=>resumeGame(farmerHq));
farmerHq.addEventListener('cancel',event=>{
  event.preventDefault();
  farmerHq.close();
  closeGameMenu();
  resumeView.hidden=false;
});
$('#shop-close').addEventListener('click',()=>shop.close());
shop.addEventListener('close',()=>{
  setBusy(false);
  $('#viewport').focus();
  notify('Click the farm view to resume mouse look.');
});

async function transferInventoryStack(index,direction,all,units,destinationSlot){
  if(openCrate===null)return;
  if(direction==='take'&&destinationSlot===undefined){
    const splits=splitInventory();
    for(const key of Object.keys(splits))if(splits[key].index===index)delete splits[key];
    localStorage.setItem(splitInventoryKey(),JSON.stringify(splits));
  }
  const {area,x,y,z}=pose;
  const transfer={type:'crateTransfer',crate:openCrate,category:index<4?'seeds':'stock',crop:index%4,direction,all,area,x,y,z,...(units?{units}:{})};
  pendingTransfers.add(transfer);
  inventoryMessage='';
  renderPanel();
  const result=await send(transfer);
  if(destinationSlot!==undefined&&result?.message?.startsWith('Took ')){
    const count=Number(result.message.split(' ')[1]);
    const splits=splitInventory();
    splits[inventoryOrder()[destinationSlot]]={index,count};
    localStorage.setItem(splitInventoryKey(),JSON.stringify(splits));
    renderPanel();
  }
}
const inventoryPanel=$('#panel');
function clearInventoryDrag(){
  if(!inventoryDrag)return;
  inventoryDrag=null;
  inventoryPanel.querySelectorAll('.inventory-drop-target').forEach(grid=>grid.classList.remove('inventory-drop-target'));
  renderPanel();
}
inventoryPanel.addEventListener('dragstart',event=>{
  const stack=event.target.closest('.item-slot[draggable="true"]');
  if(!stack||!event.dataTransfer)return;
  const source=stack.closest('[data-inventory]').dataset.inventory;
  inventoryDrag={source,index:Number(stack.dataset.index),slot:Number(stack.dataset.slot),crate:openCrate,layout:inventoryLayoutKey(),count:Number(stack.querySelector("span:not(.item-sr)")?.textContent)};
  event.dataTransfer.effectAllowed='move';
  event.dataTransfer.setData('text/plain',stack.getAttribute('aria-label'));
  inventoryPanel.querySelector('[data-inventory="crew"]').classList.add('inventory-drop-target');
  if(source==='crew'&&Number.isInteger(inventoryDrag.index)){
    inventoryPanel.querySelector('[data-inventory="storage"]')?.classList.add('inventory-drop-target');
  }
});
function inventoryDropTarget(event){
  if(!inventoryDrag||openCrate!==inventoryDrag.crate||inventoryDrag.layout!==inventoryLayoutKey())return null;
  const grid=event.target.closest('[data-inventory]');
  if(!grid)return null;
  if(grid.dataset.inventory!==inventoryDrag.source){
    const target=event.target.closest('[data-slot]');
    const slot=target?Number(target.dataset.slot):undefined;
    if(grid.dataset.inventory==='crew'&&(!target||!target.classList.contains('item-empty')))return null;
    return openCrate!==null&&Number.isInteger(inventoryDrag.index)?{transfer:true,slot}:null;
  }
  if(inventoryDrag.source!=='crew')return null;
  const target=event.target.closest('[data-slot]');
  const slot=Number(target?.dataset.slot);
  return Number.isInteger(slot)&&slot!==inventoryDrag.slot?{slot}:null;
}
inventoryPanel.addEventListener('dragover',event=>{
  if(!inventoryDropTarget(event))return;
  event.preventDefault();
  event.dataTransfer.dropEffect='move';
});
inventoryPanel.addEventListener('drop',event=>{
  const destination=inventoryDropTarget(event);
  if(!destination)return;
  event.preventDefault();
  const drag=inventoryDrag;
  if(destination.transfer){
    clearInventoryDrag();
    if(drag.source==='crew'){
      const splits=splitInventory();
      const key=inventoryOrder()[drag.slot];
      delete splits[key];
      localStorage.setItem(splitInventoryKey(),JSON.stringify(splits));
    }
    transferInventoryStack(drag.index,drag.source==='crew'?'store':'take',true,
      drag.source==='crew'?drag.count:undefined,destination.slot);
    return;
  }
  const order=inventoryOrder();
  const {slot}=destination;
  [order[slot],order[drag.slot]]=[order[drag.slot],order[slot]];
  localStorage.setItem(drag.layout,JSON.stringify(order));
  clearInventoryDrag();
});
window.addEventListener('dragend',clearInventoryDrag);

function useInventoryShortcut(event, all){
  if(!event.ctrlKey||openCrate===null||!operationsMenu.open||active!=='inventory')return false;
  const stack=event.target.closest('button[data-action="selectItem"]');
  const grid=stack?.closest('[data-inventory]');
  if(!grid)return false;
  event.preventDefault();
  transferInventoryStack(Number(stack.dataset.index),grid.dataset.inventory==='crew'?'store':'take',all);
  return true;
}
inventoryPanel.addEventListener('contextmenu',event=>{
  if(event.button===2)useInventoryShortcut(event,false);
});

inventoryPanel.addEventListener('click',event=>{
  if(event.button===0&&useInventoryShortcut(event,true))return;
  const button=event.target.closest('button');
  if(!button)return;
  const type=button.dataset.action,index=Number(button.dataset.index);
  if(type==='selectItem'){
    selectedItem=index;
    renderPanel();
  }else if(['store','storeAll','take','takeAll'].includes(type)&&openCrate!==null){
    transferInventoryStack(index,type.startsWith('store')?'store':'take',type.endsWith('All'));
  }else if(type)send({type,index,crop:index});
});
function setOperationsTab(tab){
  active=tab;
  document.querySelectorAll('.tab').forEach(button=>{
    const selected=button.dataset.tab===tab;
    button.classList.toggle('active',selected);
    button.setAttribute('aria-pressed',String(selected));
  });
  renderLesson();
  renderPanel();
}
document.querySelectorAll('.tab').forEach(button=>button.addEventListener('click',()=>setOperationsTab(button.dataset.tab)));
function launch(){
  entered=true;
  operationsMenu.append(operations);
  layout.classList.add('playing');
  $('#home-screen').hidden=true;
  document.body.classList.remove('at-home');
  document.querySelector('header').inert=false;
  document.querySelector('main').inert=false;
  $('#hotbar').hidden=false;
  $('#crosshair').hidden=false;
  engage();
}
function applyBrightness(){
  viewport.style.setProperty('--game-brightness',String(brightness.valueAsNumber/100));
  $('#brightness-value').value=brightness.value+'%';
}
const savedBrightness=Number(localStorage.getItem('acre-brightness'));
if(savedBrightness>=Number(brightness.min)&&savedBrightness<=Number(brightness.max)){
  brightness.value=String(savedBrightness);
}
applyBrightness();
brightness.addEventListener('input',()=>{
  localStorage.setItem('acre-brightness',brightness.value);
  applyBrightness();
});
function sensitivityKey(){
  return document.fullscreenElement?'acre-sensitivity-fullscreen':'acre-sensitivity-window';
}
function syncSettings(){
  const fullscreen=Boolean(document.fullscreenElement);
  const saved=Number(localStorage.getItem(sensitivityKey()));
  sensitivity.value=saved>=25&&saved<=250?saved:100;
  setLookSensitivity(Number(sensitivity.value)/100);
  $('#sensitivity-value').value=sensitivity.value+'%';
  $('#sensitivity-mode').textContent=fullscreen?'Fullscreen sensitivity is saved separately.':'Windowed sensitivity is saved separately.';
  const label=fullscreen?'⛶ Exit fullscreen':'⛶ Fullscreen';
  $('#fullscreen').textContent=label;
  $('#settings-fullscreen').textContent=label;
}
sensitivity.addEventListener('input',()=>{
  localStorage.setItem(sensitivityKey(),sensitivity.value);
  syncSettings();
});
let switchingFullscreen=false;
async function toggleFullscreen(){
  if(switchingFullscreen)return;
  switchingFullscreen=true;
  if(settings.open){
    settings.close();
    closeGameMenu();
  }
  try{
    // Fullscreen consumes the click's activation, so request mouse capture first.
    if(entered&&document.pointerLockElement!==viewport)engage();
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.body.requestFullscreen();
  }catch{
    notify('Fullscreen is unavailable in this browser view.');
  }finally{
    switchingFullscreen=false;
    resumeView.hidden=!entered||document.pointerLockElement===viewport;
  }
}
$('#fullscreen').addEventListener('click',toggleFullscreen);
$('#settings-fullscreen').addEventListener('click',toggleFullscreen);
document.addEventListener('fullscreenchange',syncSettings);
syncSettings();

devCredits.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!state?.devTools)return;
  const button=devCredits.querySelector('button');
  if(button.disabled)return;
  button.disabled=true;
  devStatus.textContent='';
  await send({type:'setCredits',credits:creditAmount.valueAsNumber});
  button.disabled=false;
});
startRaidButton.addEventListener('click',async ()=>{
  if(!state?.devTools||startRaidButton.disabled)return;
  startRaidButton.disabled=true;
  devStatus.textContent='';
  await send({type:'startRaid'});
  startRaidButton.disabled=false;
});
function openSettings(){
  if(settings.open||buildMenu.open||operationsMenu.open||shop.open||exchangeDialog.open||farmerHq.open||contractHub.open||farmhandMenu.open||lobby.open)return;
  creditAmount.value=state?.credits??'';
  devStatus.textContent='';
  settings.showModal();
  setBusy(true);
}
function openOperations(crate=null){
  if(!state)return;
  openCrate=crate;
  selectedItem=null;
  inventoryMessage='';
  setOperationsTab('inventory');
  operationsMenu.showModal();
  setBusy(true);
  operations.querySelector('.tab.active').focus();
}
function closeGameMenu(){
  setBusy(false);
  if(entered)viewport.focus({preventScroll:true});
}
function resumeGame(menu){
  menu.close();
  closeGameMenu();
  if(entered)engage();
}
for(const [menu,button] of [[settings,$('#settings-resume')],[operationsMenu,$('#operations-resume')]]){
  button.addEventListener('click',()=>resumeGame(menu));
  menu.addEventListener('cancel',event=>{
    event.preventDefault();
    menu.close();
    closeGameMenu();
  });
}
$('#build-cancel').addEventListener('click',()=>{
  clearPlacement();
  resumeGame(buildMenu);
});
buildMenu.addEventListener('cancel',event=>{
  event.preventDefault();
  clearPlacement();
  resumeGame(buildMenu);
});
$('#open-settings').addEventListener('click',openSettings);
let wasLocked=false;
document.addEventListener('pointerlockchange',()=>{
  const locked=document.pointerLockElement===viewport;
  // Browsers can consume Escape while releasing pointer lock.
  if(locked)resumeView.hidden=true;
  else if(wasLocked&&!switchingFullscreen)openSettings();
  wasLocked=locked;
});
document.addEventListener('pointerlockerror',()=>{
  if(entered&&!settings.open&&!buildMenu.open&&!operationsMenu.open&&!shop.open&&!exchangeDialog.open&&!farmerHq.open&&!contractHub.open&&!farmhandMenu.open&&!lobby.open)resumeView.hidden=false;
});

viewport.addEventListener('click',event=>{
  if(entered&&event.button===0&&document.pointerLockElement!==viewport)engage();
});
viewport.addEventListener('mousedown',event=>{
  if(event.button!==2||!blueprint||document.pointerLockElement!==viewport)return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if(placing)return;
  clearPlacement();
  notify('Placement canceled.');
},true);
function slashWithMultiTool(){
  swingMultiTool(()=>{
    if(!multiToolHasTarget()||blueprint||document.pointerLockElement!==viewport)return;
    const {yaw,pitch,area,x,y,z}=pose;
    send({type:'swingHoe',yaw,pitch,area,x,y,z});
  });
}
viewport.addEventListener('mousedown',event=>{
  if(!entered||!state||event.button!==0||document.pointerLockElement!==viewport||event.target.closest('button'))return;
  const index=currentBed();
  if(blueprint){
    placeBuild(index);
    return;
  }
  const {tool,crop}=equipment[equipped];
  const {area,x,z}=pose;
  if(tool==='defend'&&area!=='city'){
    send({type:'shootInsect',yaw:pose.yaw,pitch:pose.pitch,area,x,y:pose.y,z});
  }else if(multiToolHasTarget()){
    slashWithMultiTool();
  }else if(index>=0&&!currentStation()){
    send({type:'farm',index,tool,crop,area,x,z});
  }else if(tool==='harvest'){
    slashWithMultiTool();
  }
});
$('#viewport').addEventListener('wheel',event=>{
  if(!entered||lobby.open||shop.open||exchangeDialog.open||farmerHq.open||contractHub.open||farmhandMenu.open||event.ctrlKey||!event.deltaY)return;
  event.preventDefault();
  const count=equipment.length;
  equip((equipped+Math.sign(event.deltaY)+count)%count);
},{passive:false});
window.addEventListener('keydown',event=>{
  const buildShortcut=event.code==='KeyB'&&!event.ctrlKey&&!event.altKey&&!event.metaKey;
  if(buildMenu.open&&buildShortcut){
    event.preventDefault();
    if(!event.repeat)resumeGame(buildMenu);
    return;
  }
  const operationsShortcut=event.code==='Tab'&&!event.shiftKey&&!event.ctrlKey&&!event.altKey&&!event.metaKey;
  if(operationsMenu.open&&operationsShortcut){
    event.preventDefault();
    if(!event.repeat)resumeGame(operationsMenu);
    return;
  }
  if(lobby.open||shop.open||exchangeDialog.open||farmerHq.open||contractHub.open||farmhandMenu.open||settings.open||operationsMenu.open||buildMenu.open||event.repeat||['INPUT','TEXTAREA'].includes(event.target.tagName))return;
  if(event.code==='KeyH'&&entered&&state&&!event.ctrlKey&&!event.altKey&&!event.metaKey){
    event.preventDefault();
    tutorialSetting.checked=!tutorialSetting.checked;
    tutorialSetting.dispatchEvent(new Event('change'));
    return;
  }
  if(buildShortcut&&entered&&state&&pose.area!=='city'){
    event.preventDefault();
    renderBuildWheel();
    buildMenu.showModal();
    setBusy(true);
    return;
  }
  const settingsShortcut=event.code==='KeyP'||(event.code==='Escape'&&!document.fullscreenElement);
  if(settingsShortcut&&!event.ctrlKey&&!event.altKey&&!event.metaKey&&(entered||document.activeElement===viewport)){
    event.preventDefault();
    openSettings();
    return;
  }
  if(operationsShortcut&&entered&&(document.pointerLockElement===viewport||document.activeElement===viewport)){
    event.preventDefault();
    openOperations();
    return;
  }
  if(/^(Digit|Numpad)[1-7]$/.test(event.code)){
    const index=Number(event.code.at(-1))-1;
    if(index<equipment.length)equip(index);
  }
  if(!entered)return;
  if(event.code==='KeyF'&&!blueprint&&equipment[equipped].tool==='harvest'&&document.pointerLockElement===viewport){
    event.preventDefault();
    slashWithMultiTool();
    return;
  }
  if(event.code==='KeyG'&&blueprint?.defense==='fence'&&!placing){
    event.preventDefault();
    fenceSnapping=!fenceSnapping;
  }
  if(event.code==='KeyG'&&blueprint&&['buyPlot','movePlot'].includes(blueprint.type)&&!placing){
    event.preventDefault();
    bedSnapping=!bedSnapping;
  }
  if(event.code==='KeyR'&&blueprint?.defense==='fence'&&!placing){
    event.preventDefault();
    turned=!turned;
  }
  if(event.code.startsWith('Arrow')&&document.activeElement===$('#viewport'))event.preventDefault();
  if(event.code==='KeyG'&&Object.hasOwn(marketStalls,currentStation())){
    send({type:'marketHaul',station:currentStation()});
  }
  if(event.code==='KeyE'&&(ridingTractor()||nearTractor())){
    event.preventDefault();
    send({type:'rideTractor'});
    return;
  }
  if(event.code==='KeyE'){
    const station=currentStation();
    if(Object.hasOwn(marketStalls,station))send({type:'marketSale',station});
    else if(station==='well')send({type:'refill'});
    else if(station==='trailer'||station==='monsango')openShop();
    else if(station==='trailCache')send({type:'claimTrailCache'});
    else if(station?.startsWith('dock'))send({type:'dockJob',station});
    else if(station==='crate')openOperations(currentCrate());
    else if(station==='farmhand')openFarmhandMenu(currentFarmhand());
    else if(station==='contractHub'){
      contractMessage='';
      renderContractHub();
      contractHub.showModal();
      setBusy(true);
    }
    else if(station==='farmerHq'){
      selectHqPage(hqPages[0]);
      farmerHq.showModal();
      setBusy(true);
      hqPages[0].focus();
    }
    else if(station==='exchange'&&state?.exchange){
      exchangeView.message.textContent='';
      exchangeView.render(state);
      exchangeDialog.showModal();
      setBusy(true);
    }

  }
});
async function refreshContinue(){
  if(!code)return;
  const candidate=code;
  try{
    const response=await fetch('/api/room?room='+candidate,{signal:AbortSignal.timeout(4500)});
    if(!response.ok&&response.status!==404)throw new Error('Room lookup failed');
    const summary=response.ok?await response.json():null;
    if(entered||entering||code!==candidate)return;
    continueSaved=Boolean(summary);
    continueGame.hidden=!summary&&!invitedRoom;
    continueGame.textContent=summary?'Continue · Day '+summary.day:'Join crew · '+candidate;
  }catch{
    if(!entered&&!entering&&code===candidate){
      continueSaved=true;
      continueGame.hidden=false;
      continueGame.textContent='Continue';
    }
  }
}
async function enterRoom(nextCode,action={}){
  if(entering)return;
  entering=true;
  for(const button of [continueGame,newGame,homeCrew])button.disabled=true;
  homeStatus.textContent='';
  const previousCode=code, previousState=state;
  code=nextCode;
  session+=1;
  pendingTransfers.clear();
  state=null;
  openCrate=null;
  contractMessage='';
  clearPlacement();
  const next=await send({...action,x:undefined,y:undefined,z:undefined});
  if(next){
    localStorage.setItem('acre-last-room',code);
    params.set('room',code);
    history.replaceState(null,'','?'+params);
    if(!entered)launch();
  }else{
    code=previousCode;
    state=previousState;
    if(entered)notify('Could not join that room.');
    else homeStatus.textContent='Could not open that game. Please try again.';
  }
  entering=false;
  for(const button of [continueGame,newGame,homeCrew])button.disabled=false;
}
continueGame.addEventListener('click',()=>enterRoom(code,continueSaved?{requireSaved:true}:{}));
newGame.addEventListener('click',()=>{
  const room=Array.from(crypto.getRandomValues(new Uint8Array(6)),byte=>byte.toString(16).padStart(2,'0')).join('').toUpperCase();
  enterRoom(room,{newGame:true});
});
$('#open-patch-notes').addEventListener('click',()=>$('#patch-notes').showModal());
function openCrewRoom(){
  setBusy(true);$('#room').value=code;$('#name').value=name;lobby.showModal();
}
$('#crew').addEventListener('click',openCrewRoom);
homeCrew.addEventListener('click',openCrewRoom);
$('#close').addEventListener('click',()=>lobby.close());
lobby.addEventListener('close',()=>setBusy(false));
$('#lobbyForm').addEventListener('submit',event=>{
  event.preventDefault();
  const nextCode=$('#room').value.toUpperCase();
  name=$('#name').value.trim()||'Grower';
  localStorage.setItem('acre-name',name);
  lobby.close();
  enterRoom(nextCode);
});
let sentJumpHeight=false;
let soundPosition=null;
frameListener((index,station)=>{
  soundEffects.update(state,pose,entered,ridingTractor(),soundPosition);
  soundPosition={x:pose.x,z:pose.z};
  if(!state||!entered){showPlacement();return;}
  const airborne=isAirborne();
  if((airborne&&pose.y>.35&&!sentJumpHeight)||(!airborne&&sentJumpHeight)){
    sentJumpHeight=airborne;
    const {area,x,y,z}=pose;
    send({area,x,y,z});
  }
  const land=currentLand();
  const plot=land?.plots[index];
  const offset=worldOffsets[pose.area];
  const worldZ=pose.z+offset.z;
  const onTrail=pose.area==='orchard'&&pose.z>orchardTrail.startZ;
  const countryside=pose.area==='orchard'&&pose.z<areas.orchard.bounds.minZ;
  const areaName=onTrail?'Sunridge Trail':countryside?'Countryside':areas[pose.area].name;
  const mapArea=$('#map-area');
  if(mapArea.textContent!==areaName)mapArea.textContent=areaName;
  let label=pose.area==='farm'?'Follow the road south to Neon City'
    :countryside?(worldZ<0?'Homestead north · Neon City south':'Neon City north · Sunridge Orchard south')
    :onTrail?'Sunridge Trail · Beetle shortcut':pose.area==='city'?'Loading dock south of the Exchange':'Explore '+areas[pose.area].name;
  if(station==='trailCache')label=land.trail?.claimed?'Trail cache collected':land.trail?.cleared?'[E] Collect trail seeds':'Trail cache · Defeat the beetle';

  if(ridingTractor())label='';
  else if(nearTractor())label='[E] Ride tractor';
  if(station==='well')label='[E] Refill watering can';
  if(station==='trailer'){
    label=pose.area==='orchard'?'[E] Open orchard trailer':'[E] Open farm trailer';
    if(pose.area==='farm'&&!state.starterWheatDelivered)label+=' · Wheat order';
  }
  if(Object.hasOwn(marketStalls,station)){
    const market=winterMarket(state.start,state.now);
    const buyer=marketStalls[station];
    const selling=(station==='noodles')===market.late;
    const order=state.marketSales?.[station]===market.year?'Order filled':selling?`[E] Sell 4 wheat · ${buyer.pay} CR`:station==='noodles'?'Buying at 9 PM':'Buying finished';
    const carrying=state.players[id]?.marketCrate===market.year;
    const haul=station==='baker'?(carrying?'Carry crate to noodle stall':'[G] Collect delivery crate'):(carrying?'[G] Deliver crate · 8 CR':'Crates available at bakery');
    label=`${buyer.label} · ${order} · ${haul}`;
  }
  if(station?.startsWith('dock'))label=dockPrompt(station);
  if(station==='monsango')label='[E] Buy bulk seeds at Monsango';
  if(station==='exchange')label='[E] Open the Exchange';
  if(station==='farmhand')label='[E] Manage farmhand '+(currentFarmhand()+1);
  if(station==='contractHub')label='[E] Open Contract Hub';
  if(station==='farmerHq')label="[E] Open Farmer's HQ";
  if(station==='crate')label='[E] Open '+storageSpecs[land.structures[currentCrate()].kind].label.toLowerCase();
  if(plot){
    const item=equipment[equipped];
    const cropName=localCrops()[plot.crop ?? item.crop]?.name;
    const now=Date.now()+state.offset;
    const winter=farmSeason(state.start,now).winter;
    const remaining=Math.max(0,Math.ceil((plot.ready-cropTime(state.start,now))*1440/farmDayMs));
    const time=remaining>=60?`${Math.floor(remaining/60)}h ${remaining%60}m`:`${remaining}m`;
    if(plot.auto!==null)label=plot.crop===null&&!land.seeds[plot.auto]?'Grow bot waiting for seeds':'Grow bot active';
    else if(plot.crop===null&&!plot.tilled)label=item.tool==='harvest'?'[Left click] Till bed':'Equip the Multi-tool to till [1]';
    else if(plot.crop===null)label=item.tool==='plant'?`[Left click] Plant ${cropName}`:'Equip seeds to plant [3–6]';
    else if(remaining&&!plot.watered&&item.tool==='water')label=`[Left click] Water ${cropName} · ${time} left`;
    else if(remaining)label=`${cropName} · ${plot.watered?'Watered':'Dry'} · ${time} left`;
    else label=item.tool==='harvest'?`[Left click] Harvest ${cropName}`:'Equip the Multi-tool to harvest [1]';
    if(winter&&plot.crop!==null&&remaining)label+=' · Growth paused for winter';
    else if(plot.dryWindPenalty&&remaining)label+=' · Slowed by dry wind';
  }
  if(equipment[equipped].tool==='defend'&&pose.area!=='city'&&!station)label='Hold right click to aim · Left click to fire';
  if(blueprint){
    const name=(blueprint.type==='movePlot'?'Grow bed':blueprint.name)+(blueprint.type==='auto'?` · ${localCrops()[botCrop[pose.area]].name}`:'');
    const preview=placementFor(index);
    const available=canPlaceBlueprint(land);
    const purchase=buyMissingKit&&!blueprint.count(land);
    if(!buildMenu.open&&document.pointerLockElement===viewport){
      showPlacement(preview.kind,preview.point,available&&!preview.issue);
    }else showPlacement();
    label=placing?`Placing ${name}…`:!available?`${name} unavailable`
      :preview.picking&&plot?'[Left click] Pick up grow bed'
      :preview.issue?`${name} · ${preview.issue}` :purchase?`[Left click] Buy & place ${name} · ${blueprint.kitCost} CR`:`[Left click] Place ${name}`;
    if(['buyPlot','movePlot'].includes(blueprint.type))label+=' · [G] Snap '+(bedSnapping?'ON':'OFF');
    if(blueprint.defense==='fence')label+=' · [R] Rotate · [G] Snap '+(fenceSnapping?'ON':'OFF');
    label+=' · [Right click] Cancel';
  }else if(multiToolHasTarget()){
    label='[Left click / F] Slash insect · Swing again to combo';
  }else if(plot&&buildItems.some(item=>item.accepts?.(plot)&&(item.count(land)||canBuyKit(item)))){
    label+=' · [B] Build wheel';
  }
  if(!blueprint)showPlacement();
  if(ridingTractor())label='';
  const key=index+' '+label;
  if(key!==lastTarget){
    lastTarget=key;
    $('#prompt').hidden=ridingTractor()||!label;
    $('#prompt').textContent=label;
    if(active==='farm')renderPanel();
  }
});
let lastPoll=0;
setInterval(()=>{
  const now=performance.now();
  if(!entered||entering||polling||(!isAirborne()&&now-lastPoll<440))return;
  lastPoll=now;
  polling=true;
  send().finally(()=>{polling=false;});
  const offset=worldOffsets[pose.area];
  const x=pose.x+offset.x, z=pose.z+offset.z;
  $('#coords').textContent=worldCell(x,z)+' · X '+x.toFixed(1)+' / Z '+z.toFixed(1)+(isFlying()?'  /  Y '+pose.y.toFixed(1)+' · FLYING':'');
},150);
refreshContinue();
