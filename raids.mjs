import { areas, insectPosition, raidWarningMs, mistCannonOffset, mistEffectMs, aimedInsect, hoeTarget, defenses } from './public/farm-config.js';

function nextRaid(now) {
  return now + 160000 + Math.floor(Math.random() * 60000);
}

function applyDefenses(land, now) {
  const raid = land.raid;
  const structures = land.structures ?? [];
  const fences = structures.filter(item => item.defense === 'fence');
  for (const insect of raid.insects) {
    if (insect.slowed || now < insect.leavesAt) continue;
    const at = insectPosition(insect, now);
    const bedFence = land.plots[insect.index]?.defenses?.fence
      && Math.hypot(at.x - insect.toX, at.z - insect.toZ) <= 2.5;
    const nearFence = fences.some(fence => {
      const dx = Math.abs(at.x - fence.x), dz = Math.abs(at.z - fence.z);
      const along = fence.turned ? dz : dx, across = fence.turned ? dx : dz;
      return Math.hypot(Math.max(0, along - defenses.fence.halfWidth), across) <= 1.25;
    });
    if (!bedFence && !nearFence) continue;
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
    raid.mist.push({ id: target.insect.id, x, z, height: standalone ? 1.18 : .85, toX: target.at.x, toZ: target.at.z, at: now });
    raid.insects = raid.insects.filter(insect => insect !== target.insect);
  }
}

export function tickRaid(room, land, area, now) {
  const raid = land.raid;
  raid.nextAt ??= nextRaid(now);
  raid.mist = (raid.mist ?? []).filter(pulse => now - pulse.at < mistEffectMs);
  const crewPresent = Object.values(room.players).some(player => player.area === area && now - player.seen <= 7000);
  if (!crewPresent) {
    if (raid.insects.length) {
      raid.insects = [];
      raid.nextAt = nextRaid(now);
    }
    return;
  }
  if (raid.insects.length) {
    applyDefenses(land, now);
    for (const insect of raid.insects) {
      if (insect.arrivesAt > now) continue;
      const plot = land.plots[insect.index];
      if (!plot || plot.crop === null) continue;
      if (area === 'farm') plot.crop = null;
      plot.ready = 0;
      plot.effect = { kind: 'pest', at: now };
      raid.damage += 1;
    }
    raid.insects = raid.insects.filter(insect => insect.arrivesAt > now);
    if (!raid.insects.length) {
      raid.result = raid.damage ? `Raid over · ${raid.damage} ${raid.damage===1?'plot':'plots'} damaged` : 'Raid repelled · Crops safe';
      raid.resultUntil = now + 7000;
      raid.nextAt = nextRaid(now);
    }
    return;
  }
  if (now >= raid.nextAt) startRaid(land, area, now);
}

export function startRaid(land, area, now, allowEmptyBeds = false) {
  const raid = land.raid;
  if (raid.insects.length) return false;
  const sites = land.plots.flatMap((plot, index) => plot ? [{ plot, index }] : []);
  const planted = sites.filter(({ plot }) => plot.crop !== null);
  const targets = planted.length || !allowEmptyBeds ? planted : sites;
  if (!targets.length) return false;
  const bounds = areas[area].bounds;
  const first = Math.floor(Math.random() * targets.length);
  raid.damage = 0;
  raid.insects = Array.from({ length: Math.min(3, targets.length) }, (_, i) => {
    const {plot,index} = targets[(first+i)%targets.length];
    const fromX = plot.x < 0 ? bounds.minX + 1.5 : bounds.maxX - 1.5;
    const fromZ = Math.min(bounds.maxZ-.5, plot.z + 4);
    const leavesAt = now + raidWarningMs + i * 1800;
    return {
      id: now + ':' + i, index, fromX, fromZ,
      toX: plot.x, toZ: plot.z,
      leavesAt, arrivesAt: leavesAt + 14000 + Math.abs(fromX-plot.x)*230,
    };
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
  const insect = aimedInsect(land.raid.insects, player, body, now, 14, 1.05);
  return insect ? stopInsect(land.raid, insect, now) : 'Shot missed.';
}

export function swingHoe(land, player, aim, now) {
  if ((player.nextHoeSwing ?? 0) > now) return '';
  const insect = hoeTarget(land.raid.insects, player, aim, now);
  if (!insect) return 'Insect moved out of reach.';
  player.nextHoeSwing = now + 240;
  insect.health = (insect.health ?? 2) - 1;
  return insect.health > 0 ? 'Insect hit · One more strike' : stopInsect(land.raid, insect, now);
}

function stopInsect(raid, insect, now) {
  raid.insects = raid.insects.filter(target => target !== insect);
  if (!raid.insects.length) {
    raid.result = raid.damage ? 'Raid repelled · Some crops damaged' : 'Raid repelled · Crops safe';
    raid.resultUntil = now + 7000;
    raid.nextAt = nextRaid(now);
  }
  return 'Insect stopped.';
}
