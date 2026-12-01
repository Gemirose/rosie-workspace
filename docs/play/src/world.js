// Emberwild: the island itself. Terrain, resource nodes, built structures, the day/night
// clock and the WeatherSystem. The world is generated once from a seed (seeded world
// generation: the same seed always grows the same island) and then lives on its own.
import {
  WORLD_W, WORLD_H, TILE, DAY_LENGTH_MS, NIGHT_START, NIGHT_END,
  TREE_COUNT, ROCK_COUNT, BUSH_COUNT, FLOWER_COUNT, GRASS_TUFT_COUNT, DECOR_COUNTS,
  TREE_HITS, ROCK_HITS, FIRE_RAIN_FUEL_MULT,
} from './config.js';
import { makeRng, range, rangeInt, clamp, lerp } from './random.js';

export function createWorld(seed) {
  const rng = makeRng(seed);
  const world = {
    seed,
    day: 1,
    dayTime: 0.12, // fraction of the current day, 0 = dawn
    trees: [],
    rocks: [],
    bushes: [],
    flowers: [],
    tufts: [],
    decor: [], // pebbles, fallen leaves, moss patches, branches, shoreline shells
    foam: [], // precomputed shoreline points where waves break white
    puddles: [], // fixed low spots that hold rainwater once the ground is wet
    campfires: [],
    shelters: [],
    spikes: [],
    beacons: [],
    chests: [],
    racks: [],
    // The WeatherSystem's live state and the director's standing order for the day.
    weather: { type: 'clear', intensity: 0 },
    weatherBase: { type: 'clear', intensity: 0 },
    lightningT: 0, // 0..1, a lightning flash's brightness right now
    lightningTimer: 4,
    stormHold: false, // screenshot staging: hold a flash (a real storm state, frozen)
    rain: 0, // derived mirror of the weather for the renderer: intensity when raining
    wet: 0, // how soaked the ground is, 0..1 — another renderer mirror, trails the rain
    rainTimer: 0,
    timeMs: 0,
  };

  function randomLandPoint(margin) {
    const m = margin || 90;
    const cx = WORLD_W / 2;
    const cy = WORLD_H / 2;
    for (let tries = 0; tries < 60; tries++) {
      const x = range(rng, m, WORLD_W - m);
      const y = range(rng, m, WORLD_H - m);
      if (isLand(x, y, 26)) return { x, y };
    }
    return { x: cx, y: cy };
  }

  function scatter(list, count, make) {
    for (let i = 0; i < count; i++) {
      const p = randomLandPoint(110);
      list.push(make(p.x, p.y));
    }
  }

  // Trees grow in groves, not on a grid: a handful of seeded grove centres pull
  // most trees into clusters, the rest scatter as lone sentinels. Each tree also
  // gets a canopy variant so a grove reads as individuals, not stamps.
  const groves = [];
  for (let i = 0; i < 12; i++) {
    const p = randomLandPoint(190);
    groves.push({ x: p.x, y: p.y, r: range(rng, 90, 190) });
  }
  for (let i = 0; i < TREE_COUNT; i++) {
    let p;
    if (i % 5 !== 4 && groves.length) {
      const g = groves[i % groves.length];
      p = null;
      for (let tries = 0; tries < 24 && !p; tries++) {
        const x = g.x + range(rng, -g.r, g.r);
        const y = g.y + range(rng, -g.r, g.r) * 0.8;
        if (isLand(x, y, 26)) p = { x, y };
      }
      if (!p) p = randomLandPoint(110);
    } else {
      p = randomLandPoint(110);
    }
    world.trees.push({
      kind: 'tree', x: p.x, y: p.y, hitsLeft: TREE_HITS, sway: rng() * Math.PI * 2,
      size: range(rng, 0.85, 1.2), shake: 0, variant: rangeInt(rng, 0, 2),
    });
  }
  scatter(world.rocks, ROCK_COUNT, (x, y) => ({
    kind: 'rock', x, y, hitsLeft: ROCK_HITS, size: range(rng, 0.8, 1.25), tone: rangeInt(rng, 0, 2),
  }));
  scatter(world.bushes, BUSH_COUNT, (x, y) => ({
    kind: 'bush', x, y, berries: rangeInt(rng, 2, 4), regrow: 0, size: range(rng, 0.9, 1.15),
  }));
  scatter(world.flowers, FLOWER_COUNT, (x, y) => ({
    x, y, color: ['#e86a8a', '#f2c94c', '#ffffff', '#c084fc'][rangeInt(rng, 0, 3)], phase: rng() * 6.28,
  }));
  scatter(world.tufts, GRASS_TUFT_COUNT, (x, y) => ({
    x, y, phase: rng() * 6.28, tall: range(rng, 6, 13),
  }));

  // Ground detail, all from the same seeded stream: the island floor is varied
  // but reproducible, never re-rolled per frame.
  const decorKinds = [
    ['pebble', DECOR_COUNTS.pebble, '#8d939c'],
    ['leaf', DECOR_COUNTS.leaf, '#b5763e'],
    ['moss', DECOR_COUNTS.moss, '#4a6b35'],
    ['branch', DECOR_COUNTS.branch, '#6b4a2b'],
  ];
  for (const [kind, count, color] of decorKinds) {
    for (let i = 0; i < count; i++) {
      const p = randomLandPoint(80);
      world.decor.push({ kind, x: p.x, y: p.y, color, size: range(rng, 3, 8), rot: range(rng, 0, Math.PI) });
    }
  }
  // Shells and driftwood gather on the sand ring instead.
  for (let i = 0; i < DECOR_COUNTS.shell; i++) {
    for (let tries = 0; tries < 40; tries++) {
      const x = range(rng, 70, WORLD_W - 70);
      const y = range(rng, 70, WORLD_H - 70);
      if (isSand(x, y)) {
        world.decor.push({ kind: 'shell', x, y, color: '#efe6d0', size: range(rng, 3, 6), rot: range(rng, 0, Math.PI) });
        break;
      }
    }
  }
  // Shoreline foam points: sampled once along the waterline so waves can break
  // in the same places every frame.
  for (let i = 0; i < 110; i++) {
    const a = (i / 110) * Math.PI * 2;
    const rx = WORLD_W / 2 - 46;
    const ry = WORLD_H / 2 - 46;
    world.foam.push({
      x: WORLD_W / 2 + Math.cos(a) * rx * range(rng, 0.99, 1.03),
      y: WORLD_H / 2 + Math.sin(a) * ry * range(rng, 0.99, 1.03),
      phase: rng() * 6.28, size: range(rng, 14, 30),
    });
  }

  // Rain puddles: low spots scattered over the grass at creation. They hold no
  // water until the ground soaks (world.wet), then mirror the sky and ring
  // with ripples while it rains — drawn only, never simulated.
  for (let i = 0; i < 26; i++) {
    const p = randomLandPoint(130);
    world.puddles.push({ x: p.x, y: p.y, r: range(rng, 24, 58), phase: rng() * 6.28 });
  }

  // A few berry bushes and a tree near the spawn clearing so the first minutes teach gathering.
  world.spawn = { x: WORLD_W / 2, y: WORLD_H / 2 };
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.6;
    world.bushes.push({
      kind: 'bush', x: world.spawn.x + Math.cos(a) * 190, y: world.spawn.y + Math.sin(a) * 150,
      berries: 3, regrow: 0, size: 1,
    });
  }
  return world;
}

// The island is an ellipse of grass ringed by sand, then water. A point is land when it is
// inside the grass ellipse; sand is the band just outside it.
export function isLand(x, y, pad) {
  const p = pad || 0;
  const nx = (x - WORLD_W / 2) / (WORLD_W / 2 - 70 - p);
  const ny = (y - WORLD_H / 2) / (WORLD_H / 2 - 70 - p);
  return nx * nx + ny * ny <= 1;
}

export function isSand(x, y) {
  return !isLand(x, y, 0) && isLand(x, y, -46);
}

export function dayFraction(world) {
  return world.dayTime;
}

export function isNight(world) {
  return world.dayTime >= NIGHT_START && world.dayTime < NIGHT_END;
}

export function isDusk(world) {
  return world.dayTime >= NIGHT_START - 0.06 && world.dayTime < NIGHT_START;
}

// 0 = pitch dark, 1 = full daylight. Smooth in and out of the night.
export function daylight(world) {
  const t = world.dayTime;
  if (t < NIGHT_START - 0.06) return 1;
  if (t < NIGHT_START) return lerp(1, 0.16, (t - (NIGHT_START - 0.06)) / 0.06);
  if (t < NIGHT_END) return 0.16;
  if (t < NIGHT_END + 0.05) return lerp(0.16, 1, (t - NIGHT_END) / 0.05);
  return 1;
}

export function clockLabel(world) {
  const hours = 6 + world.dayTime * 18; // the day runs 06:00 to 24:00
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours % 1) * 60);
  return `Day ${world.day} · ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

// How far a fire's light and predator-repelling glow reach, weakened by rain.
export function fireGlow(fire) {
  const base = fire.kind === 'beacon' ? 340 : 235;
  return base * (fire.flicker || 1) * (fire.strength == null ? 1 : fire.strength);
}

// Every burning heat source: campfires and a lit signal beacon alike.
export function heatSources(world) {
  const out = [];
  for (const f of world.campfires) if (f.lit) out.push(f);
  for (const b of world.beacons) if (b.lit) out.push(b);
  return out;
}

// ---------------------------------------------------------------------------
// The WeatherSystem: eases the live weather toward the director's daily order,
// runs the lightning clock in a storm, and derives everything the renderer and
// the survival rules need (rain intensity, fire strength, splash rate).
// ---------------------------------------------------------------------------
export const WeatherSystem = {
  setBase(world, type, intensity) {
    world.weatherBase = { type, intensity };
  },

  isRaining(world) {
    return (world.weather.type === 'rain' || world.weather.type === 'storm') && world.weather.intensity > 0.05;
  },

  update(world, dt, rng) {
    const w = world.weather;
    const base = world.weatherBase;
    // Type follows the base once intensity has swung most of the way.
    if (w.type !== base.type) {
      w.intensity = Math.max(0, w.intensity - dt * 0.25);
      if (w.intensity <= 0.02) { w.type = base.type; }
    } else {
      const diff = base.intensity - w.intensity;
      w.intensity += clamp(diff, -dt * 0.12, dt * 0.12);
    }
    world.rain = WeatherSystem.isRaining(world) ? w.intensity : 0;
    // Ground wetness trails the rain: minutes to soak through, much longer to
    // dry — the puddles and the sheen on the grass read off this one number.
    world.wet = clamp(world.wet + (world.rain > 0.03 ? dt * 0.09 * (0.35 + world.rain) : -dt * 0.016), 0, 1);

    // Lightning: in a storm, flashes build on their own clock.
    if (w.type === 'storm' && w.intensity > 0.5) {
      world.lightningTimer -= dt;
      if (world.lightningTimer <= 0) {
        world.lightningT = 1;
        world.lightningTimer = range(rng, 2.5, 7.5);
      }
    }
    world.lightningT = Math.max(0, world.lightningT - dt * 2.4);
    if (world.stormHold && w.type === 'storm') world.lightningT = Math.max(world.lightningT, 0.55);

    // Fire strength: rain beats an exposed fire down; a nearby shelter shields it.
    for (const fire of heatSources(world)) {
      let exposed = 1;
      for (const sh of world.shelters) {
        if (Math.hypot(sh.x - fire.x, sh.y - fire.y) < 110) { exposed = 0.25; break; }
      }
      const target = fire.lit ? 1 - 0.5 * world.rain * exposed : 0;
      fire.strength = fire.strength == null ? target : fire.strength + (target - fire.strength) * Math.min(1, dt * 2);
    }
  },
};

export function updateWorld(world, dtMs, rng) {
  world.timeMs += dtMs;
  const dt = dtMs / 1000;
  const prev = world.dayTime;
  world.dayTime += dtMs / DAY_LENGTH_MS;
  if (world.dayTime >= 1) {
    world.dayTime -= 1;
    world.day += 1;
    world.dawned = true;
  } else {
    world.dawned = false;
  }
  if (prev < NIGHT_START && world.dayTime >= NIGHT_START) world.nightFell = true;
  else world.nightFell = false;

  WeatherSystem.update(world, dt, rng);

  // Berry bushes regrow one berry every ~25 seconds.
  for (const bush of world.bushes) {
    if (bush.berries < 4) {
      bush.regrow += dt;
      if (bush.regrow > 25) {
        bush.regrow = 0;
        bush.berries += 1;
      }
    }
  }

  // Trees recover from being shaken by an axe hit.
  for (const tree of world.trees) {
    if (tree.shake > 0) tree.shake = Math.max(0, tree.shake - dt * 2.4);
  }

  // Campfires and the beacon burn fuel; rain makes an exposed fire eat it faster.
  // An unfuelled fire goes out.
  for (const fire of [...world.campfires, ...world.beacons]) {
    if (!fire.lit) continue;
    let exposed = 1;
    for (const sh of world.shelters) {
      if (Math.hypot(sh.x - fire.x, sh.y - fire.y) < 110) { exposed = 0.3; break; }
    }
    const drain = fire.kind === 'beacon' ? 0.55 : 1;
    fire.fuel -= dt * drain * (1 + (FIRE_RAIN_FUEL_MULT - 1) * world.rain * exposed);
    fire.flicker = 0.82 + Math.random() * 0.36;
    if (fire.fuel <= 0) { fire.lit = false; fire.fuel = 0; }
  }

  // The drying rack turns raw meat into keeping food, one piece every 40 s.
  for (const rack of world.racks) {
    if (rack.meat > 0) {
      rack.timer += dt;
      while (rack.timer >= 40 && rack.meat > 0) {
        rack.timer -= 40;
        rack.meat -= 1;
        rack.ready += 1;
      }
    }
  }
}

// Find the nearest resource node of any kind within range of a point.
export function nearestNode(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  const consider = (node) => {
    const d = Math.hypot(node.x - x, node.y - y);
    if (d < bestD) { bestD = d; best = node; }
  };
  for (const t of world.trees) if (t.hitsLeft > 0) consider(t);
  for (const r of world.rocks) if (r.hitsLeft > 0) consider(r);
  for (const b of world.bushes) if (b.berries > 0) consider(b);
  return best;
}

export function nearestStructure(world, x, y, maxDist, kinds) {
  let best = null;
  let bestD = maxDist;
  const consider = (s) => {
    if (kinds && !kinds.includes(s.kind)) return;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bestD) { bestD = d; best = s; }
  };
  for (const f of world.campfires) consider(f);
  for (const s of world.shelters) consider(s);
  for (const s of world.spikes) consider(s);
  for (const b of world.beacons) consider(b);
  for (const c of world.chests) consider(c);
  for (const r of world.racks) consider(r);
  return best;
}

export function tileAt(x, y) {
  const gx = Math.floor(x / TILE);
  const gy = Math.floor(y / TILE);
  return { gx, gy };
}

// Deterministic per-tile grass shade so the ground has texture without storing tiles.
export function tileShade(gx, gy) {
  const h = Math.sin(gx * 12.9898 + gy * 78.233) * 43758.5453;
  return h - Math.floor(h);
}

// Smooth patch noise: the same hash sampled on a coarse lattice and
// interpolated, so the ground varies in broad organic patches — meadows,
// worn dirt, lush dark corners — instead of jumping tile to tile.
export function patchNoise(gx, gy, scale = 6) {
  const fx = gx / scale;
  const fy = gy / scale;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = fx - ix;
  const ty = fy - iy;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const a = tileShade(ix, iy);
  const b = tileShade(ix + 1, iy);
  const c = tileShade(ix, iy + 1);
  const d = tileShade(ix + 1, iy + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

export { clamp };
