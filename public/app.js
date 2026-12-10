import {pose, updateWorld, frameListener, currentBed, currentGround, showPlacement, currentStation, engage, setBusy, setLookSensitivity, holdTool, animateHeldTool, swingMultiTool} from '/world.js';
import { seedPack, canTiers, botCost, soilCost, sprinklerCost, firstSaleBonus, bedSites, expansionCost, farmhandHireCost, farmhandWage, farmDayMs, areas, orchardCrops, orchardSites, bedFootprint, placementReach, placementIssue, shotgunCost, shellPack, shellPackCost, defenses, defenseFootprint, hoeTarget } from '/farm-config.js';
import { createExchangeView } from '/exchange.js';

const $ = selector => document.querySelector(selector);
const id = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2,'0')).join('');
const params = new URLSearchParams(location.search);
const initialRoom = (params.get('room') || '').toUpperCase();
let code = /^[A-Z0-9]{4,12}$/.test(initialRoom) ? initialRoom : id.slice(0,6).toUpperCase();
let name = localStorage.getItem('acre-name') || 'Grower';
let state, active = 'farm', equipped = 0, entered = false, request = Promise.resolve();
let session = 0, polling = false, noticeTimer, lastTarget = '';
const glyphs = ['✳','◆','●','✿'];
const lobby = $('#lobby');
const shop = $('#shop');
let shopPage='supplies';
const exchangeDialog=$('#exchange');
const exchangeView=createExchangeView(exchangeDialog,send);
const settings=$('#settings');
const operationsMenu=$('#operations-menu');
const buildMenu=$('#build-menu');
const buildItems=[
  { name:'Grow bed', icon:'▤', type:'buyPlot', footprint:bedFootprint, count:land=>Math.min(land.plots.filter(plot=>!plot).length,Math.floor(state.credits/expansionCost)) },
  { name:'Move grow bed', icon:'↔', type:'movePlot', footprint:bedFootprint, count:land=>land.plots.filter(Boolean).length },
  { name:'Sprinkler', icon:'♒', type:'installSprinkler', count:land=>land.sprinklers, accepts:plot=>!plot.sprinkler&&plot.auto===null },
  { name:'Grow bot', icon:'⚙', type:'auto', count:land=>land.kits, accepts:plot=>plot.auto===null },
  ...Object.entries(defenses).map(([defense,item])=>({
    name:item.name, icon:defense==='fence'?'ϟ':'◈', type:'installDefense', defense,
    count:land=>land.defenseKits?.[defense]??0, footprint:item,
  })),
];
let blueprint=null, movingBed=null, placing=false, turned=false;
function clearPlacement(){
  blueprint=null;
  movingBed=null;
  showPlacement();
}
const botCrop={farm:0,orchard:0};
const buildButtons=buildItems.map((item,index)=>{
  const button=document.createElement('button');
  button.type='button';
  button.className='build-slot';
  const angle=index*2*Math.PI/buildItems.length;
  button.style.setProperty('--x',(50+34*Math.sin(angle))+'%');
  button.style.setProperty('--y',(50-34*Math.cos(angle))+'%');
  button.innerHTML=`<span class="build-icon" aria-hidden="true">${item.icon}</span><strong>${item.name}</strong><span class="build-count"></span>`;
  button.addEventListener('click',()=>{
    blueprint=item;
    turned=false;
    movingBed=null;
    resumeGame(buildMenu);
  });
  $('#build-items').append(button);
  return button;
});
function renderBuildWheel(){
  const land=currentLand();
  buildButtons.forEach((button,index)=>{
    const item=buildItems[index];
    const count=item.count(land);
    const awaitingServer=item.defense ? !(state.freePlacement>=3) : item.footprint&&!state.freePlacement;
    button.disabled=!count||awaitingServer;
    button.setAttribute('aria-pressed',String(item===blueprint));
    const label=awaitingServer?'Available after server update':`${count} available`+(item.type==='buyPlot'?` · ${expansionCost} CR`:'');
    if(button.lastElementChild.textContent!==label)button.lastElementChild.textContent=label;
  });
  const crop=localCrops()[botCrop[pose.area]];
  const hint=`Grow bots use ${crop.name} seeds. Equip a seed to change the crop.`;
  if($('#build-bot-hint').textContent!==hint)$('#build-bot-hint').textContent=hint;
}
function placementFor(index){
  const land=currentLand();
  if(blueprint.type==='movePlot'&&!movingBed){
    return {issue:'Aim at the grow bed you want to move.', picking:true};
  }
  if(blueprint.footprint){
    const aim=currentGround();
    const {defense,footprint}=blueprint;
    const point=aim&&{x:aim.x,z:aim.z,defense,turned};
    const peers=Object.entries(state.players).filter(([key])=>key!==id).map(([,peer])=>peer);
    const size=defense ? defenseFootprint(defense,turned) : footprint;
    let issue=placementIssue(pose.area,point,size,pose,[...land.plots,...(land.structures??[])],peers,movingBed?.index);
    if(movingBed){
      const original=land.plots[movingBed.index];
      if(original?.x!==movingBed.x||original?.z!==movingBed.z)issue='That bed moved. Select it again.';
      else if(state.freePlacement===true&&Math.hypot(pose.x-original.x,pose.z-original.z)>placementReach)issue='Stay close to the bed you are moving.';
      else if(land.raid.insects.some(insect=>insect.index===movingBed.index))issue='This bed is under attack.';
    }
    return {kind:defense??'ground',point,issue,index:movingBed?.index};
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
  if(placing||!item.count(land))return;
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
    const next=await send({type,defense,index:placement.index,crop:botCrop[area],area,x,z,...ground});
    if(blueprint===item&&/ built\.$| installed\.|^Grow bed moved\.$/.test(next?.message??'')){
      clearPlacement();
    }
  } finally {
    placing=false;
  }
}
const operations=$('.ops');
const layout=$('.layout');
const viewport=$('#viewport');
const sensitivity=$('#mouse-sensitivity');
const resumeView=$('#resume-view');
const devCredits=$('#dev-credits');
const creditAmount=$('#credit-amount');
const devStatus=$('#dev-action-status');
const startRaidButton=$('#dev-start-raid');

const farmEquipment=[
  {name:'Multi-tool', icon:'hoe', tool:'harvest'},
  {name:'Watering can', icon:'can', tool:'water'},
  ...['Wheat','Carrots','Tomatoes','Cotton'].map((name,crop)=>({name:name+' seeds',icon:name.toLowerCase(),tool:'plant',crop})),
];
const orchardEquipment=[
  ...farmEquipment.slice(0,2),
  ...orchardCrops.map(({seedName,icon},crop)=>({name:seedName+' seeds',icon,tool:'plant',crop})),
];
function currentLand(){
  return pose.area==='orchard'?state?.orchard:state;
}
function multiToolHasTarget(){
  return state&&pose.area!=='city'&&equipment[equipped].tool==='harvest'
    &&hoeTarget(currentLand().raid.insects,pose,pose,Date.now()+state.offset);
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
function farmTime(timestamp){
  const minutes=Math.floor(Math.max(0,timestamp-state.start)*1440/farmDayMs);
  const day=Math.floor(minutes/1440)+1;
  const hours=String(Math.floor(minutes/60)%24).padStart(2,'0');
  const minute=String(minutes%60).padStart(2,'0');
  return `Day ${day} · ${hours}:${minute}`;
}
function renderFarmClock(){
  const clock=$('#farm-clock');
  const payday=$('#farm-payday');
  clock.parentElement.hidden=false;
  clock.textContent=farmTime(state.now);
  const hand=[state.farmhand,state.orchard?.farmhand].filter(Boolean).sort((a,b)=>a.nextWage-b.nextWage)[0];
  payday.hidden=!hand;
  if(hand){
    const due=hand.nextWage<=state.now;
    payday.textContent=due?`Wages due · ${farmhandWage} CR`:`Next wage · ${farmTime(hand.nextWage)} · ${farmhandWage} CR`;
    payday.classList.toggle('wages-due',due);
  }
}
function send(action={}) {
  const epoch = session;
  request = request.then(async () => {
    if(epoch!==session) return;
    try {
      const response=await fetch('/api/game',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({room:code,id,name,x:pose.x,z:pose.z,area:pose.area,...action}),
        signal:AbortSignal.timeout(4500),
      });
      if(!response.ok) throw new Error('Farm link disconnected');
      const next=await response.json();
      if(epoch!==session) return;
      state={...next,offset:next.now-Date.now()};
      $('#status').textContent='FARM LINK ONLINE';
      $('#roomTag').textContent=code;
      $('#credits').textContent=state.credits+' CR';
      devCredits.hidden=!state.devTools;
      creditAmount.placeholder=String(state.credits);
      const previousArea=pose.area;
      updateWorld(state,id);
      if(pose.area!==previousArea){
        clearPlacement();
        if(buildMenu.open){
          buildMenu.close();
          closeGameMenu();
        }
      }
      if(buildMenu.open)renderBuildWheel();
      renderHotbar();
      renderFarmClock();
      renderRaidAlert();
      renderLesson();
      if(action.type==='shootInsect'&&['Insect stopped.','Shot missed.'].includes(state.message)){
        animateHeldTool('defend');
        $('#shot-flash').animate([{opacity:.88},{opacity:0}],{duration:180});
      }
      if(action.type==='farm'){
        if(state.message==='Bed tilled.'||state.message.startsWith('Harvested '))animateHeldTool('harvest');
        if(state.message==='Irrigation started.')animateHeldTool('water');
      }
      if(state.message){
        if(action.type==='exchangeOrder'&&exchangeDialog.open)exchangeView.message.textContent=state.message;
        else if(action.type==='setCredits'||action.type==='startRaid')devStatus.textContent=state.message;
        else if(shop.open)$('#shop-message').textContent=state.message;
        else notify(state.message);
      }
      if(shop.open)renderShop();
      if(exchangeDialog.open)exchangeView.render(state);
      $('#map-area').textContent=areas[pose.area].name;
      renderPanel();
      return next;
    } catch {
      if(epoch===session){
        $('#status').textContent='RECONNECTING';
        if(action.type){
          const message='Farm link interrupted. Check the shared state before retrying.';
          if(action.type==='exchangeOrder'&&exchangeDialog.open)exchangeView.message.textContent=message;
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
const lessons=[
  ['Till a grow bed','Walk up to a bed. Equip the Multi-tool [1], aim at the soil, and left click.'],
  ['Plant your first crop','Equip wheat seeds [3] and left-click a tilled bed.'],
  ['Water your wheat','Equip the watering can [2] and left-click the bed to speed up growth. Dry crops still grow.'],
  ['Harvest the wheat','When the crop ripens, equip the Multi-tool [1] and left-click the bed.'],
  ['Make your first sale',`Press Tab to open Operations, then open Market and sell wheat for a ${firstSaleBonus} CR first-sale bonus.`],
  ['Buy a sprinkler',`Aim at the trailer counter and press E. Buy a sprinkler kit for ${sprinklerCost} CR.`],
  ['Install the sprinkler','Press B, select Sprinkler, then aim at a grow bed and left click.'],
];
function renderLesson(){
  const panel=$('#field-notes');
  panel.hidden=pose.area==='orchard';
  if(panel.dataset.step===String(state.lesson))return;
  panel.dataset.step=state.lesson;
  const lesson=lessons[state.lesson];
  panel.innerHTML=lesson
    ? `<small>CREW OBJECTIVE · ${state.lesson+1}/${lessons.length}</small><strong>${lesson[0]}</strong><p>${lesson[1]}</p>`
    : '<small>STARTER OBJECTIVES COMPLETE</small><strong>Watering is automated</strong><p>Plant another crop in the sprinkler bed, or check Contracts for your next shipment.</p>';
}
function renderRaidAlert(){
  const alert=$('#raid-alert');
  const raid=pose.area==='city'?null:currentLand()?.raid;
  let label='';
  if(raid?.insects.length){
    const arriving=raid.insects.every(insect=>state.now<insect.leavesAt);
    label=arriving?'Insect raid approaching':`Crop raid · ${raid.insects.length} ${raid.insects.length===1?'insect':'insects'}`;
  }else if(raid?.resultUntil>state.now){
    label=raid.result;
  }
  alert.hidden=!label;
  if(alert.textContent!==label)alert.textContent=label;
}
function renderPanel(){
  if(!state)return;
  const land=currentLand();
  const {stock,prices,plots}=land;
  const {credits,delivered,rival}=state;
  const crops=localCrops();
  const seconds=Math.max(0,Math.ceil((state.nextMarket-state.now)/1000));
  let html;
  if(active==='farm'){
    const built=plots.filter(Boolean);
    const installed=built.filter(p=>p.auto!==null).length;
    const hand=land.farmhand;
    html=`<h2 class="section-title">CREW INVENTORY</h2><div class="inventory">${crops.map((c,i)=>`<div><strong style="color:${c.color}">${stock[i]}</strong><small>${c.name}</small></div>`).join('')}</div>
      <h2 class="section-title">FARMHAND</h2>
      ${hand
        ? `<div class="card"><div class="row"><strong>${hand.task}</strong><span class="chip">WATER ${hand.water}/${canTiers[hand.canTier].capacity}</span></div>
          <p>${farmhandWage} CR / day · <span id="farmhand-wage"></span></p></div>`
        : `<div class="card"><p>Hire at the trailer for ${farmhandHireCost} CR. Wages are ${farmhandWage} CR per farm day.</p></div>`}
      <h2 class="section-title">AUTOMATION</h2>
      <div class="card"><div class="row"><strong>Sprinkler</strong><span class="chip">${land.sprinklers} kits</span></div>
      <p>Install from the build wheel [B]. The sprinkler waters new crops automatically.</p></div>
      <div class="card"><div class="row"><strong>Grow bot</strong><span class="chip">${land.kits} kits</span></div>
      <p>Uses crew seeds and its own water supply. Equip a seed to assign it, then install with the build wheel [B]. ${installed}/${built.length} installed.</p>
      </div><h2 class="section-title">FIELD GUIDE</h2><div class="card"><p>Approach a bed and aim at it. Equip seeds to plant, the can to water, or the Multi-tool to till and harvest. Left-click the bed to use the equipped item. Buy seeds at the trailer and refill your can at the well. Each harvest yields 2 units.${pose.area==='orchard'?' Trees regrow after picking. Water them to halve the remaining wait.':''}</p></div>`;
  } else if(active==='contracts'){
    html=`<h2 class="section-title">OPEN CONTRACTS</h2>${state.crops.map((c,i)=>{
      const qty=4+2*i;
      const closed=delivered[i]||rival[i]>=qty;
      return `<div class="card"><div class="row"><strong>${c.name} shipment</strong><span class="chip">${qty*(c.price+14)} CR</span></div>
       <p>Crew stock ${state.stock[i]}/${qty} · Rival ${rival[i]}/${qty}</p>
       ${control(delivered[i]?'Fulfilled':closed?'Rival won':'Deliver '+qty+' units','deliver',i,closed||state.stock[i]<qty,true)}
       <div class="track"><span style="width:${100*rival[i]/qty}%"></span></div></div>`;
    }).join('')}
    <h2 class="section-title">RIVAL OPERATIONS</h2><div class="card"><div class="row"><strong>Jam NPC farm relay</strong><span class="chip">35 CR</span></div><p>Removes 2 units of rival progress on open contracts and delays replenishment.</p>
    ${control(state.jamUntil>state.now?'Relay jammed':'Jam relay','jam',0,credits<35||state.jamUntil>state.now)}</div>`;
  } else {
    html=`<h2 class="section-title">CROP SALES</h2><p class="helper">Next price update in <span id="market-timer"></span>s.</p>
      ${crops.map((c,i)=>`<div class="card"><div class="row"><strong style="color:${c.color}">${glyphs[i]} ${c.name}</strong><span class="chip">${prices[i]} CR / unit</span></div><p>${stock[i]} in stock</p><div class="row">${control('Sell 1','sell',i,!stock[i])}${control('Sell all','sellAll',i,!stock[i])}</div></div>`).join('')}`;
  }
  const panel=$('#panel');
  if(panel.dataset.render!==html){
    const focused=panel.contains(document.activeElement)?document.activeElement.dataset:null;
    const selector=focused?.action?`[data-action="${focused.action}"][data-index="${focused.index}"]`:null;
    panel.innerHTML=html;
    panel.dataset.render=html;
    if(selector)panel.querySelector(selector)?.focus({preventScroll:true});
  }
  const timer=panel.querySelector('#market-timer');
  if(timer)timer.textContent=seconds;
  const wage=panel.querySelector('#farmhand-wage');
  if(wage){
    const left=Math.max(0,Math.ceil((land.farmhand.nextWage-state.now)/1000));
    wage.textContent=left?`Next wage in ${Math.floor(left/60)}:${String(left%60).padStart(2,'0')}`:'Wages due';
  }
}
function renderShop(){
  const land=currentLand();
  const {seeds,kits,enrichedSoil}=land;
  const {credits}=state;
  const crops=localCrops();
  const sites=pose.area==='orchard'?orchardSites:bedSites;
  $('#shop-title').textContent=pose.area==='orchard'?'Orchard trailer':'Farm trailer';
  const player=state.players[id];
  const built=land.plots.filter(Boolean).length;
  const nextCan=canTiers[player.canTier+1];
  $('#shop-balance').textContent=`${credits} CR · WATER ${player.water}/${canTiers[player.canTier].capacity}`;
  shop.querySelectorAll('[data-shop-page]').forEach(button=>{
    button.setAttribute('aria-pressed',String(button.dataset.shopPage===shopPage));
  });
  const html=shopPage==='defense'
    ? `    <div class="card row"><div><strong>Shotgun</strong><p>Defend crops from giant insects. Equip in slot 7.</p></div>
      ${control(state.shotgun?'Owned':'Buy · '+shotgunCost+' CR','buyShotgun',0,state.shotgun||credits<shotgunCost)}</div>
    <div class="card row"><div><strong>Shells ×${shellPack}</strong><p>${state.shells} in crew supply.</p></div>
      ${control('Buy · '+shellPackCost+' CR','buyShells',0,credits<shellPackCost)}</div>
    ${Object.entries(defenses).map(([key,item])=>`<div class="card row"><div><strong>${item.name}</strong>
      <p>${item.description} ${land.defenseKits?.[key] ?? 0} in stock. Install from the build wheel [B].</p></div>
      ${control('Buy · '+item.cost+' CR','buyDefense',key,credits<item.cost)}</div>`).join('')}`
    : `<div class="shop-column"><h3 class="section-title">SEED PACKS · ${seedPack} SEEDS EACH</h3>
    ${crops.map((c,i)=>`<div class="card row"><div><strong style="color:${c.color}">${c.seedName??c.name} seeds</strong><p>${seeds[i]} in crew stock · ${c.growthHours}h watered</p></div>
      ${control('Buy · '+c.seedCost+' CR','seedPack',i,credits<c.seedCost)}</div>`).join('')}
    <h3 class="section-title">FARM CREW</h3>
    <div class="card row"><div><strong>Farmhand</strong><p>${farmhandWage} CR per ${farmDayMs/60000}-minute farm day. Uses crew seed stock and carries his own can.</p></div>
      ${control(land.farmhand?'Hired':'Hire · '+farmhandHireCost+' CR','hireFarmhand',0,Boolean(land.farmhand)||credits<farmhandHireCost)}</div>
    </div><div class="shop-column"><h3 class="section-title">UPGRADES</h3>
    <div class="card row"><div><strong>Sprinkler kit</strong><p>${land.sprinklers} available to install. Waters one bed.</p></div>
      ${control('Buy · '+sprinklerCost+' CR','sprinklerKit',0,credits<sprinklerCost)}</div>
    <div class="card row"><div><strong>Watering can</strong><p>${nextCan?'Increase capacity to '+nextCan.capacity+' charges.':'Max capacity · 14 charges'}</p></div>
      ${control(nextCan?'Upgrade · '+nextCan.cost+' CR':'Maxed','canUpgrade',0,!nextCan||credits<nextCan.cost)}</div>
    <div class="card row"><div><strong>Grow bot kit</strong><p>${kits} kits in crew stock. Install from the build wheel [B].</p></div>
      ${control('Buy · '+botCost+' CR','botKit',0,credits<botCost)}</div>
    <div class="card row"><div><strong>Enriched soil</strong><p>New growth cycles finish 20% sooner across the farm.</p></div>
      ${control(enrichedSoil?'Installed':'Upgrade · '+soilCost+' CR','soilUpgrade',0,enrichedSoil||credits<soilCost)}</div>
    <h3 class="section-title">FARM EXPANSION</h3>
    <div class="card row"><div><strong>Additional grow bed</strong><p>${built} / ${sites.length} built. Place a grow bed on open farmland for ${expansionCost} CR using the build wheel [B].</p></div></div></div>`;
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
  const button=event.target.closest('button[data-action]');
  if(!button)return;
  const {action,index}=button.dataset;
  if(action==='buyDefense')send({type:action,defense:index});
  else send({type:action,crop:Number(index)});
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
$('#shop-close').addEventListener('click',()=>shop.close());
shop.addEventListener('close',()=>{
  setBusy(false);
  $('#viewport').focus();
  notify('Click the farm view to resume mouse look.');
});

$('#panel').addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!button)return;
  const type=button.dataset.action,index=Number(button.dataset.index);
  if(type)send({type,index,crop:index});
});
document.querySelectorAll('.tab').forEach(button=>button.addEventListener('click',()=>{
  active=button.dataset.tab;
  document.querySelectorAll('.tab').forEach(b=>{
    b.classList.toggle('active',b===button);
    b.setAttribute('aria-pressed',String(b===button));
  });
  renderPanel();
}));
function launch(){
  entered=true;
  operationsMenu.append(operations);
  layout.classList.add('playing');
  $('#launch').hidden=true;
  $('#hotbar').hidden=false;
  $('#crosshair').hidden=false;
  engage();
}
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
  if(settings.open||buildMenu.open||operationsMenu.open||shop.open||exchangeDialog.open||lobby.open)return;
  creditAmount.value=state?.credits??'';
  devStatus.textContent='';
  settings.showModal();
  setBusy(true);
}
function openOperations(){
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
  if(entered&&!settings.open&&!buildMenu.open&&!operationsMenu.open&&!shop.open&&!exchangeDialog.open&&!lobby.open)resumeView.hidden=false;
});
$('#enter').addEventListener('click',event=>{event.stopPropagation();launch();});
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
    const {yaw,pitch,area,x,z}=pose;
    send({type:'swingHoe',yaw,pitch,area,x,z});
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
    send({type:'shootInsect',yaw:pose.yaw,pitch:pose.pitch});
  }else if(multiToolHasTarget()){
    slashWithMultiTool();
  }else if(index>=0&&!currentStation()){
    send({type:'farm',index,tool,crop,area,x,z});
  }else if(tool==='harvest'){
    slashWithMultiTool();
  }
});
$('#viewport').addEventListener('wheel',event=>{
  if(!entered||lobby.open||shop.open||exchangeDialog.open||event.ctrlKey||!event.deltaY)return;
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
  if(lobby.open||shop.open||exchangeDialog.open||settings.open||operationsMenu.open||buildMenu.open||event.repeat||['INPUT','TEXTAREA'].includes(event.target.tagName))return;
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
  if(event.code==='Space'&&!blueprint&&equipment[equipped].tool==='harvest'&&document.pointerLockElement===viewport){
    event.preventDefault();
    slashWithMultiTool();
    return;
  }
  if(event.code==='KeyR'&&blueprint?.defense==='fence'&&!placing){
    event.preventDefault();
    turned=!turned;
  }
  if(event.code.startsWith('Arrow')&&document.activeElement===$('#viewport'))event.preventDefault();
  if(event.code==='KeyE'){
    const station=currentStation();
    if(station==='well')send({type:'refill'});
    else if(station==='trailer')openShop();
    else if(station==='exchange'&&state?.exchange){
      exchangeView.message.textContent='';
      exchangeView.render(state);
      exchangeDialog.showModal();
      setBusy(true);
    }

  }
});
$('#crew').addEventListener('click',()=>{
  setBusy(true);$('#room').value=code;$('#name').value=name;lobby.showModal();
});
$('#close').addEventListener('click',()=>lobby.close());
lobby.addEventListener('close',()=>setBusy(false));
$('#lobbyForm').addEventListener('submit',event=>{
  event.preventDefault();
  code=$('#room').value.toUpperCase();
  name=$('#name').value.trim()||'Grower';
  localStorage.setItem('acre-name',name);
  params.set('room',code);
  history.replaceState(null,'','?'+params);
  session+=1;
  state=null;
  clearPlacement();
  lobby.close();
  send();
});
frameListener((index,station)=>{
  if(!state||!entered){showPlacement();return;}
  const land=currentLand();
  const plot=land?.plots[index];
  let label=pose.area==='farm'?'City north · Orchard south':'Explore '+areas[pose.area].name;
  if(station==='well')label='[E] Refill watering can';
  if(station==='trailer')label=pose.area==='orchard'?'[E] Open orchard trailer':'[E] Open farm trailer';
  if(station==='exchange')label='[E] Open the Exchange';
  if(plot){
    const item=equipment[equipped];
    const cropName=localCrops()[plot.crop ?? item.crop]?.name;
    const remaining=Math.max(0,Math.ceil((plot.ready-Date.now()-state.offset)*1440/farmDayMs));
    const time=remaining>=60?`${Math.floor(remaining/60)}h ${remaining%60}m`:`${remaining}m`;
    if(plot.auto!==null)label=plot.crop===null&&!land.seeds[plot.auto]?'Grow bot waiting for seeds':'Grow bot active';
    else if(plot.crop===null&&!plot.tilled)label=item.tool==='harvest'?'[Left click] Till bed':'Equip the Multi-tool to till [1]';
    else if(plot.crop===null)label=item.tool==='plant'?`[Left click] Plant ${cropName}`:'Equip seeds to plant [3–6]';
    else if(remaining&&!plot.watered&&item.tool==='water')label=`[Left click] Water ${cropName} · ${time} left`;
    else if(remaining)label=`${cropName} · ${plot.watered?'Watered':'Dry'} · ${time} left`;
    else label=item.tool==='harvest'?`[Left click] Harvest ${cropName}`:'Equip the Multi-tool to harvest [1]';
  }
  if(equipment[equipped].tool==='defend'&&pose.area!=='city'&&!station)label='Hold right click to aim · Left click to fire';
  if(blueprint){
    const name=(blueprint.type==='movePlot'?'Grow bed':blueprint.name)+(blueprint.type==='auto'?` · ${localCrops()[botCrop[pose.area]].name}`:'');
    const preview=placementFor(index);
    const available=blueprint.count(land)>0;
    if(!buildMenu.open&&document.pointerLockElement===viewport){
      showPlacement(preview.kind,preview.point,available&&!preview.issue);
    }else showPlacement();
    label=placing?`Placing ${name}…`:!available?`${name} unavailable`
      :preview.picking&&plot?'[Left click] Pick up grow bed'
      :preview.issue?`${name} · ${preview.issue}`:`[Left click] Place ${name}`;
    if(blueprint.defense==='fence')label+=' · [R] Rotate';
    label+=' · [Right click] Cancel';
  }else if(multiToolHasTarget()){
    label='[Left click / Space] Slash insect · Swing again to combo';
  }else if(plot&&buildItems.some(item=>item.accepts?.(plot)&&item.count(land))){
    label+=' · [B] Build wheel';
  }
  if(!blueprint)showPlacement();
  const key=index+' '+label;
  if(key!==lastTarget){
    lastTarget=key;
    $('#prompt').hidden=!label;
    $('#prompt').textContent=label;
    if(active==='farm')renderPanel();
  }
});
setInterval(()=>{
  if(polling)return;
  polling=true;
  send().finally(()=>{polling=false;});
  $('#coords').textContent='X '+pose.x.toFixed(1)+'  /  Z '+pose.z.toFixed(1);
},450);
params.set('room',code);
history.replaceState(null,'','?'+params);
send();
