export const bounds = { minX: -25, maxX: 25, minZ: -15, maxZ: 18 };
export const stations = {
  well: { x: 3.65, z: -11.35, reach: 2.4 },
  trailer: { x: 7.28, z: -11.32, reach: 2.5 },
};
export const seedPack = 4;
export const canTiers = [{ capacity: 6 }, { capacity: 10, cost: 45 }, { capacity: 14, cost: 90 }];
export const botCost = 150;
export const soilCost = 95;
export const sprinklerCost = 50;
export const firstSaleBonus = 15;
export const starterBedCount = 8;
export const bedFootprint = { halfWidth: 1.62, halfDepth: 1.34 };
const innerColumns = [-9.6, -4.1, 4.1, 9.6];
const outerColumns = [-20.6, -15.1, 15.1, 20.6];
const innerRows = [1, -4.8];
const outerRows = [6.8, 12.6];
export const bedSites = [
  ...innerRows.flatMap(z => innerColumns.map(x => ({ x, z }))),
  ...outerRows.flatMap(z => innerColumns.map(x => ({ x, z }))),
  ...[...innerRows, ...outerRows].flatMap(z => outerColumns.map(x => ({ x, z }))),
];
export const expansionCost = 65;
export const farmhandHireCost = 500;
export const farmhandWage = 15;
export const farmDayMs = 5 * 60 * 1000;
export const farmhandWalkSpeed = 2.2;

export const areas = {
  farm: {
    name: 'Homestead',
    bounds,
    exits: {
      city: { x: 0, z: -14.4, facing: 0 },
      orchard: { x: 0, z: 17.4, facing: Math.PI },
    },
  },
  city: {
    name: 'Neon City',
    bounds: { minX: -21, maxX: 21, minZ: -22, maxZ: 15 },
    exits: { farm: { x: 0, z: 14.3, facing: Math.PI } },
  },
  orchard: {
    name: 'Sunridge Orchard',
    bounds: { minX: -20, maxX: 20, minZ: -21, maxZ: 15 },
    exits: { farm: { x: 0, z: 14.3, facing: Math.PI } },
  },
};

export const exchangeDoor = { x: 10.3, z: 9.72, reach: 3 };
export const exchangeLots = [100, 1000, 10000];
export const marketIntervalMs = 45000;

export const orchardCrops = [
  { name: 'Apples', seedName: 'Apple', color: '#ff756b', growthHours: 10, price: 32, seedCost: 18, icon: 'apples' },
  { name: 'Oranges', seedName: 'Orange', color: '#ffb45a', growthHours: 12, price: 39, seedCost: 22, icon: 'oranges' },
  { name: 'Pears', seedName: 'Pear', color: '#c7df75', growthHours: 14, price: 46, seedCost: 26, icon: 'pears' },
  { name: 'Figs', seedName: 'Fig', color: '#d3a0ed', growthHours: 16, price: 54, seedCost: 30, icon: 'figs' },
];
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
export const raidWarningMs = 5000;
export function insectPosition(insect, now) {
  const t = Math.min(1, Math.max(0, (now - insect.leavesAt) / (insect.arrivesAt - insect.leavesAt)));
  return {
    x: insect.fromX + (insect.toX - insect.fromX) * t,
    z: insect.fromZ + (insect.toZ - insect.fromZ) * t,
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
    const dx = location.x-player.x, dz = location.z-player.z, dy = .76-1.68;
    const along = dx*direction[0]+dy*direction[1]+dz*direction[2];
    if (Math.hypot(dx,dy,dz) > reach || along < 0 || along >= best) continue;
    if (Math.hypot(dx-along*direction[0],dy-along*direction[1],dz-along*direction[2])>radius) continue;
    nearest = insect;
    best = along;
  }
  return nearest;
}

export function hoeTarget(insects, player, aim, now) {
  return aimedInsect(insects, player, aim, now, 2.6, .65, 2.6);
}

export const defenses = {
  fence: { name: 'Electric fence', cost: 85, halfWidth: 1.55, halfDepth: .23, description: 'Slows insects that pass near the fence.' },
  mist: { name: 'Pesticide cannon', cost: 240, halfWidth: .66, halfDepth: .66, description: 'Repels insects within 4.8 m, then recharges.' },
};
export function defenseFootprint(defense, turned) {
  const {halfWidth,halfDepth}=defenses[defense];
  return turned?{halfWidth:halfDepth,halfDepth:halfWidth}:{halfWidth,halfDepth};
}
export const mistCannonOffset = { x: 1.16, z: .78 };
export const mistEffectMs = 900;

// Ground structures share these placement rules on the client and server.
export const placementReach = 5;
const orchardTrees = [-17,-14,14,17].flatMap(x=>
  [-16,-10,-1,5].map(z=>({x,z,w:.5,d:.5}))
);
const placementBlockers = {
  farm: [
    {x:0,z:0,w:1.7,d:30}, {x:0,z:-8.6,w:24.5,d:1.05}, {x:0,z:3.9,w:24.5,d:.85},
    {x:-6.9,z:-13.1,w:2.9,d:2.4}, {x:7.7,z:-11.5,w:2.16,d:2.05},
    {x:stations.well.x,z:stations.well.z,w:1.25,d:1.25},
    {x:-13,z:-10,w:.8,d:.8}, {x:12,z:-13,w:.8,d:.8},
  ],
  orchard: [
    {x:0,z:-4,w:1.525,d:21}, {x:0,z:-6,w:19,d:.75},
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
  if (placementBlockers[area].some(o=>overlaps(o,o.w,o.d,.4))) return 'Keep roads and buildings clear.';
  const occupied = placed.some((item,i)=>{
    if (!item || i===ignoreIndex) return false;
    const other = item.defense ? defenseFootprint(item.defense,item.turned) : bedFootprint;
    const gap = point.defense==='fence'&&item.defense==='fence' ? 0 : .85;
    return overlaps(item,other.halfWidth,other.halfDepth,gap);
  });
  if (occupied) return 'Leave room to walk between structures.';
  if (overlaps(player,0,0,.25)||peers.some(peer=>peer.area===area&&overlaps(peer,0,0,.25))) return 'Clear the placement area.';
  return '';
}
