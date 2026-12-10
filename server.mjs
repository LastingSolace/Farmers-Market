import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { tickRaid, fireShot, swingHoe, startRaid } from './raids.mjs';
import { createExchange, tickExchange, tradeExchange } from './exchange.mjs';
import { areas, stations, seedPack, canTiers, botCost, soilCost, sprinklerCost, firstSaleBonus, bedSites, starterBedCount, expansionCost, bedFootprint, farmhandHireCost, farmhandWage, farmDayMs, farmhandWalkSpeed, marketIntervalMs, orchardCrops, orchardSites, orchardStations, placementIssue, shotgunCost, shellPack, shellPackCost, defenses, defenseFootprint } from './public/farm-config.js';

const crops = [
  { name: 'Wheat', color: '#f2c969', growthHours: 5, price: 18, seedCost: 8 },
  { name: 'Carrots', color: '#fe9569', growthHours: 7, price: 24, seedCost: 11 },
  { name: 'Tomatoes', color: '#ff6b8f', growthHours: 9, price: 31, seedCost: 14 },
  { name: 'Cotton', color: '#d7bcff', growthHours: 12, price: 39, seedCost: 17 },
];
function newPlot(site) {
  return { ...site, crop: null, ready: 0, watered: false, auto: null, tilled: false, sprinkler: false, defenses: {} };
}
const lands = {
  farm: { sites: bedSites, stations, crops, perennial: false },
  orchard: { sites: orchardSites, stations: orchardStations, crops: orchardCrops, perennial: true },
};
function newLand(sites, seeds) {
  return {
    plots: sites.map((site, i) => i < starterBedCount ? newPlot(site) : null),
    seeds, stock: [0,0,0,0], kits: 0, sprinklers: 0, enrichedSoil: false, farmhand: null, defenseKits: { fence: 0, mist: 0 }, structures: [], raid: { insects: [], damage: 0 },
  };
}
const rooms = new Map();
const devTools = process.env.NEON_DEV_TOOLS === '1';
function getRoom(code) {
  if (!rooms.has(code)) rooms.set(code, {
    ...newLand(bedSites, [10,0,0,0]), start: Date.now(), credits: 25, lesson: 0, shotgun: false, shells: 0,
    orchard: newLand(orchardSites, [0,0,0,0]),
    delivered: [0,0,0,0], rival: [0,0,0,0], jamUntil: 0, rivalDelay: 0, exchange: createExchange(crops), players: {},
  });
  return rooms.get(code);
}
function price(base, crop, tick) {
  return base + Math.round(7 * Math.sin(tick * 1.37 + crop * 2.1));
}
function tickLand(room, land, config, now) {
  for (const plot of land.plots) {
    if (!plot) continue;
    if (plot.auto !== null) {
      if (plot.crop !== null && plot.ready && now >= plot.ready) harvest(land, config, plot);
      if (plot.crop === null && land.seeds[plot.auto] > 0) {
        land.seeds[plot.auto] -= 1;
        plot.crop = plot.auto;
        plot.tilled = true;
      }
    }
    if (plot.crop === null) continue;
    const irrigated = plot.auto !== null || plot.sprinkler;
    if (!plot.ready) startGrowth(land, config, plot, now, irrigated);
    else if (irrigated) waterCrop(plot, now);
  }
  if (land.farmhand) workFarmhand(room, land, config, now);
}
function tickRoom(room, now) {
  const tick = Math.floor((now - room.start) / marketIntervalMs);
  room.prices = crops.map((crop, i) => price(crop.price, i, tick));
  room.orchard.prices = orchardCrops.map((crop, i) => price(crop.price, i, tick));
  room.nextMarket = room.start + (tick + 1) * marketIntervalMs;
  tickExchange(room, crops, tick, marketIntervalMs, now);
  tickLand(room, room, lands.farm, now);
  tickLand(room, room.orchard, lands.orchard, now);
  tickRaid(room, room, 'farm', now);
  tickRaid(room, room.orchard, 'orchard', now);
  const activeSeconds = Math.max(0, (now - room.start - 60000 - room.rivalDelay) / 1000);
  crops.forEach((_, i) => {
    if (room.delivered[i] > 0) return;
    const pace = 50 + i * 23;
    room.rival[i] = Math.min(4 + i * 2, Math.max(room.rival[i], Math.floor(activeSeconds / pace)));
  });
}
const wellStop = config => ({ x: config.stations.well.x, z: config.stations.well.z + 1.8 });
const farmhandTasks = [
  { name: 'Harvesting', tool: 'harvest', allowed: (plot, now) => plot.crop !== null && plot.ready > 0 && plot.ready <= now },
  { name: 'Planting', tool: 'plant', allowed: (plot, now, crop) => plot.crop === null && plot.tilled && crop !== -1 },
  { name: 'Tilling', tool: 'harvest', allowed: plot => plot.crop === null && !plot.tilled },
  { name: 'Watering', tool: 'water', allowed: (plot, now, crop, hand) => plot.crop !== null && !plot.watered && plot.ready > now && hand.water > 0 },
];

function walkFarmhand(hand, target, distance) {
  const sameAisle = hand.z === target.z;
  // Route between rows via the unobstructed center road.
  const axis = sameAisle || hand.x !== 0 ? 'x' : 'z';
  const goal = sameAisle ? target.x : axis === 'x' ? 0 : target.z;
  const delta = goal - hand[axis];
  const travel = Math.min(Math.abs(delta), distance);
  if (travel) {
    hand.yaw = axis === 'x' ? Math.sign(delta) * Math.PI / 2 : delta > 0 ? 0 : Math.PI;
    hand[axis] = travel === Math.abs(delta) ? goal : hand[axis] + Math.sign(delta) * travel;
  }
  return hand.x === target.x && hand.z === target.z;
}

function workFarmhand(room, land, config, now) {
  const hand = land.farmhand;
  if (now < hand.nextStep) return;
  const distance = Math.min(1000, now - hand.lastStep) / 1000 * farmhandWalkSpeed;
  hand.lastStep = now;
  hand.nextStep = now + 250;
  if (now >= hand.nextWage) {
    if (room.credits < farmhandWage) {
      hand.task = 'Waiting for wages';
      return;
    }
    room.credits -= farmhandWage;
    hand.nextWage = now + farmDayMs;
  }
  const crop = land.seeds.findIndex(count => count > 0);
  for (const task of farmhandTasks) {
    let nearest = null;
    let shortest = Infinity;
    for (const [index, plot] of land.plots.entries()) {
      if (!plot || plot.auto !== null || !task.allowed(plot, now, crop, hand)) continue;
      const target = { x: plot.x, z: plot.z + 2 };
      const length = hand.z === target.z ? Math.abs(hand.x - target.x)
        : Math.abs(hand.x) + Math.abs(hand.z - target.z) + Math.abs(target.x);
      if (length >= shortest) continue;
      shortest = length;
      nearest = { index, target };
    }
    if (!nearest) continue;
    hand.task = task.name;
    if (walkFarmhand(hand, nearest.target, distance)) {
      action(room, hand, { type: 'farm', index: nearest.index, tool: task.tool, crop }, now);
      hand.nextStep = now + 900;
      hand.lastStep = hand.nextStep;
    }
    return;
  }
  hand.task = 'Idle';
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
function startGrowth(land, config, plot, now, watered = false) {
  const hours = config.crops[plot.crop].growthHours;
  plot.watered = watered;
  plot.growthTime = hours * farmDayMs / 24 * (land.enrichedSoil ? .8 : 1) * (watered ? 1 : 2);
  plot.ready = now + plot.growthTime;
}
function waterCrop(plot, now) {
  if (plot.watered || plot.ready <= now) return;
  plot.watered = true;
  plot.growthTime /= 2;
  plot.ready = now + (plot.ready - now) / 2;
}
function harvest(land, config, plot) {
  land.stock[plot.crop] += 2;
  if (config.perennial) plot.established = true;
  else plot.crop = null;
  plot.ready = 0;
  plot.watered = false;
}
function near(player, station) {
  return Math.hypot(player.x - station.x, player.z - station.z) <= station.reach;
}
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (now - room.touched > 3600000) rooms.delete(code);
    else tickRoom(room, now);
  }
}, 1000).unref();

function walkThroughExit(player) {
  const origin = player.area;
  for (const [destination, exit] of Object.entries(areas[origin].exits)) {
    const beyondSign = (exit.z - player.z) * Math.cos(exit.facing) >= .15;
    if (!beyondSign || Math.abs(player.x - exit.x) > 1.65) continue;
    const arrival = areas[destination].exits[origin];
    player.area = destination;
    player.x = arrival.x;
    player.z = arrival.z + Math.cos(arrival.facing) * 3.4;
    player.arrivalYaw = (arrival.facing + Math.PI) % (2 * Math.PI);
    return 'Arrived at ' + areas[destination].name + '.';
  }
  return '';
}

function action(room, player, body, now) {
  const { type, index, crop } = body;
  if (!type) return '';
  const area = player.area ?? 'farm';
  const config = lands[area] ?? lands.farm;
  const land = area === 'orchard' ? room.orchard : room;
  const plot = land.plots[index];
  const validCrop = Number.isInteger(crop) && config.crops[crop];
  if (area === 'city' && [
    'hireFarmhand','refill','buyPlot','movePlot','seedPack','canUpgrade','botKit','soilUpgrade',
    'sprinklerKit','farm','auto','installSprinkler',
  ].includes(type)) return 'Visit the Homestead or orchard to do that.';
  if (type === 'swingHoe') {
    if (area === 'city') return 'Visit the Homestead or orchard to do that.';
    return swingHoe(land, player, body, now);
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
    if (!land.defenseKits[key]) return 'Buy a kit at the supply trailer first.';
    const structure = { x: body.placeX, z: body.placeZ, defense: key, turned: key==='fence'&&body.turned===true };
    const peers = Object.values(room.players).filter(peer => now - peer.seen <= 7000);
    const issue = placementIssue(area, structure, defenseFootprint(key,structure.turned), player, [...land.plots,...land.structures], peers);
    if (issue) return issue;
    land.defenseKits[key] -= 1;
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
    if (land.raid.insects.length) return 'An insect raid is already in progress here.';
    return startRaid(land, area, now, true) ? 'Insect raid started.' : 'Build a grow bed first.';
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
    if (!near(player, config.stations.trailer)) return 'Move closer to the trailer.';
    if (land.farmhand) return 'Your crew already has a farmhand.';
    if (room.credits < farmhandHireCost) return 'Insufficient crew credits.';
    room.credits -= farmhandHireCost;
    land.farmhand = {
      area, x: config.stations.trailer.x, z: wellStop(config).z, yaw: Math.PI,
      canTier: 0, water: canTiers[0].capacity, task: 'Idle',
      nextWage: now + farmDayMs, lastStep: now, nextStep: now,
    };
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
      if (land.raid.insects.some(insect => insect.index === index)) return 'Fend off the insects targeting this bed before moving it.';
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
    if (!near(player, config.stations.trailer)) return 'Move closer to the trailer.';
    if (type === 'seedPack' && !validCrop) return 'Select a seed.';
    const nextCan = canTiers[player.canTier + 1];
    if (type === 'canUpgrade' && !nextCan) return 'Your watering can is fully upgraded.';
    if (type === 'soilUpgrade' && land.enrichedSoil) return 'The farm already has enriched soil.';
    const cost = { seedPack: validCrop?.seedCost, canUpgrade: nextCan?.cost, botKit: botCost, soilUpgrade: soilCost, sprinklerKit: sprinklerCost }[type];
    if (room.credits < cost) return 'Insufficient crew credits.';
    room.credits -= cost;
    if (type === 'seedPack') {
      land.seeds[crop] += seedPack;
      return 'Bought ' + seedPack + ' ' + (validCrop.seedName ?? validCrop.name).toLowerCase() + ' seeds.';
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
    if (!plot || Math.hypot(plot.x - player.x, plot.z - player.z) > 3.5) return 'Move closer to the grow bed.';
    if (type === 'installSprinkler') {
      if (plot.sprinkler || plot.auto !== null) return 'This bed already has irrigation equipment.';
      if (!land.sprinklers) return 'Buy a sprinkler kit at the trailer.';
      land.sprinklers -= 1;
      plot.sprinkler = true;
      if (plot.crop !== null) waterCrop(plot, now);
      advance(land, 6);
      return 'Sprinkler installed. This bed waters new crops automatically.';
    }
    if (type === 'auto') {
      if (!validCrop || plot.auto !== null) return 'This bed already has a grow bot.';
      if (!land.kits) return 'Buy a grow bot kit at the trailer.';
      land.kits -= 1;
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
      if (!land.seeds[crop]) return 'No seeds left. Buy more at the trailer.';
      land.seeds[crop] -= 1;
      plot.crop = crop;
      plot.effect = { kind: 'plant', at: now };
      advance(land, 1);
      startGrowth(land, config, plot, now, plot.sprinkler);
      if (plot.sprinkler) {
        advance(land, 2);
        return config.crops[crop].name + ' planted and watered by sprinkler.';
      }
      return config.crops[crop].name + ' planted. Water it to grow twice as fast.';
    }
    if (plot.ready > now) {
      if (body.tool !== 'water') return 'This crop is still growing.';
      if (plot.watered) return 'This crop has already been watered.';
      if (!player.water) return 'Your can is empty. Refill it at the well.';
      player.water -= 1;
      plot.effect = { kind: 'water', at: now };
      waterCrop(plot, now);
      advance(land, 2);
      return 'Irrigation started.';
    }
    if (body.tool !== 'harvest') return 'Equip the Multi-tool to harvest.';
    const name = config.crops[plot.crop].name;
    harvest(land, config, plot);
    if(config.perennial)startGrowth(land, config, plot, now, plot.sprinkler);
    advance(land, 2);
    advance(land, 3);
    return 'Harvested 2 ' + name.toLowerCase() + '.';
  }
  if (type === 'jam') {
    if (room.jamUntil > now) return 'The rival relay is already jammed.';
    if (room.credits < 35) return 'You need 35 credits to jam the relay.';
    room.credits -= 35;
    room.rival = room.rival.map((value, i) => value >= 4 + i * 2 ? value : Math.max(0, value - 2));
    room.rivalDelay += 60000;
    room.jamUntil = now + 60000;
    return 'Rival relay jammed for 60 seconds.';
  }
  if (!validCrop) return 'Select a crop.';
  if (type === 'deliver') {
    const quantity = 4 + 2 * crop;
    if (room.delivered[crop] || room.rival[crop] >= quantity) return 'This contract has closed.';
    if (room.stock[crop] < quantity) return 'Your crew needs ' + quantity + ' units.';
    room.stock[crop] -= quantity;
    room.credits += quantity * (crops[crop].price + 14);
    room.delivered[crop] = quantity;
    return 'Contract fulfilled.';
  }
  if (type === 'sell' || type === 'sellAll') {
    const available = land.stock[crop];
    if (!available) return 'Your crew has no stock to sell.';
    const units = type === 'sellAll' ? available : 1;
    const proceeds = units * land.prices[crop];
    room.credits += proceeds;
    land.stock[crop] -= units;
    if (land.lesson === 4) {
      room.credits += firstSaleBonus;
      advance(room, 4);
      if (room.sprinklers || room.plots.some(bed => bed?.sprinkler)) advance(room, 5);
      if (room.plots.some(bed => bed?.sprinkler)) advance(room, 6);
      return 'First sale complete. Earned a ' + firstSaleBonus + ' CR bonus.';
    }
    return 'Sold ' + units + ' ' + validCrop.name.toLowerCase() + ' for ' + proceeds + ' CR.';
  }
  return '';
}

const staticFiles = {
  '/': ['public/index.html','text/html'], '/style.css': ['public/style.css','text/css'],
  '/app.js': ['public/app.js','text/javascript'],
  '/farm-config.js': ['public/farm-config.js','text/javascript'],
  '/exchange.js': ['public/exchange.js','text/javascript'],
  '/areas.js': ['public/areas.js','text/javascript'],
  '/world.js': ['public/world.js','text/javascript'],
  ...Object.fromEntries(['hoe','can','wheat','carrots','tomatoes','cotton','apples','oranges','pears','figs','shotgun'].map(icon => [
    '/icons/' + icon + '.png', ['public/icons/' + icon + '.png', 'image/png'],
  ])),
  '/three.js': ['node_modules/three/build/three.module.js','text/javascript'],
  '/three.core.js': ['node_modules/three/build/three.core.js','text/javascript'],
};
createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  try {
    if (path === '/api/game' && req.method === 'POST') {
      let raw = '';
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 4096) return res.writeHead(413).end();
      }
      const body = JSON.parse(raw);
      if (!/^[A-Z0-9]{4,12}$/.test(body.room ?? '') || !/^[a-z0-9-]{8,50}$/.test(body.id ?? '')) return res.writeHead(400).end();
      const now = Date.now();
      const room = getRoom(body.room);
      room.touched = now;
      tickRoom(room, now);
      let player = room.players[body.id];
      if (!player) player = room.players[body.id] = { area: 'farm', x: 0, z: 7, arrivalYaw: 0, water: canTiers[0].capacity, canTier: 0 };
      const sameArea = (body.area ?? 'farm') === player.area;
      const { bounds } = areas[player.area];
      let arrivalMessage = '';
      if (sameArea && Number.isFinite(body.x) && Number.isFinite(body.z)) {
        player.x = Math.max(bounds.minX, Math.min(bounds.maxX, body.x));
        player.z = Math.max(bounds.minZ, Math.min(bounds.maxZ, body.z));
        arrivalMessage = walkThroughExit(player);
      }
      player.name = String(body.name || 'Grower').trim().slice(0,20) || 'Grower';
      player.seen = now;
      const message = arrivalMessage || (sameArea ? action(room, player, body, now) : '');
      const players = Object.fromEntries(Object.entries(room.players).filter(([, peer]) => now - peer.seen <= 7000));
      return res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
        .end(JSON.stringify({ ...room, players, crops, now, message, devTools, freePlacement: 3 }));
    }
    const file = staticFiles[path];
    if (!file) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': file[1] }).end(await readFile(new URL(file[0], import.meta.url)));
  } catch {
    if (!res.headersSent) res.writeHead(400);
    res.end();
  }
}).listen(Number(process.env.PORT || 3000), '0.0.0.0');
