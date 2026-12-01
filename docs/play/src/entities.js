// Emberwild: the living things. The player with their survival vitals (health, hunger,
// warmth — and wetness, which couples the WeatherSystem into those vitals), the
// FireAndHeatSystem that prices warmth, and the wolves, whose PredatorAI is an
// explicit state machine: WANDER · TRACK · STALK · CIRCLE · ATTACK · RETREAT.
import {
  WORLD_W, WORLD_H, PLAYER_SPEED, PLAYER_MAX_HP, PLAYER_MAX_HUNGER,
  PLAYER_MAX_WARMTH, HUNGER_DRAIN_PER_S, HUNGER_STARVE_DPS, COLD_DRAIN_PER_S,
  FIRE_WARM_RADIUS, BEACON_WARM_RADIUS, AXE_ATTACK_DAMAGE, SPEAR_DAMAGE,
  ATTACK_RANGE, ATTACK_COOLDOWN_MS, WETNESS_MAX, WETNESS_RAIN_PER_S,
  WETNESS_DRY_FIRE_PER_S, WETNESS_DRY_SHELTER_PER_S, WETNESS_DRY_AIR_PER_S,
  WOLF_HP, WOLF_SPEED_DAY, WOLF_SPEED_NIGHT, WOLF_ATTACK_COOLDOWN_MS,
} from './config.js';
import { clamp, dist, angleTo, range } from './random.js';
import { isLand, isNight, nearestStructure, heatSources, fireGlow, WeatherSystem } from './world.js';
import { burst, floatText } from './particles.js';

export function createPlayer(x, y) {
  return {
    x, y, vx: 0, vy: 0, radius: 20,
    facing: 0, // radians, where the player looks / swings
    moving: false,
    hp: PLAYER_MAX_HP, hunger: PLAYER_MAX_HUNGER, warmth: PLAYER_MAX_WARMTH,
    wetness: 0, // 0..100, soaked to the skin at 100
    inv: { wood: 0, stone: 0, berry: 0, fiber: 0, meat: 0, cooked: 0 },
    hasSpear: false,
    attackCooldown: 0,
    swing: 0, // 0..1 swing animation progress
    hurtFlash: 0,
    steps: 0,
    wolvesSlain: 0,
    gathered: 0,
    built: 0,
    ate: 0,
  };
}

export function addItem(player, item, n) {
  player.inv[item] = clamp((player.inv[item] || 0) + n, 0, 99);
}

export function countItem(player, item) {
  return player.inv[item] || 0;
}

export function hasCost(player, cost) {
  return Object.entries(cost).every(([item, n]) => (player.inv[item] || 0) >= n);
}

export function payCost(player, cost) {
  for (const [item, n] of Object.entries(cost)) player.inv[item] -= n;
}

// ---------------------------------------------------------------------------
// The FireAndHeatSystem: one place that answers "is this point warm?" — a lit
// campfire warms a small ring, a lit beacon a much bigger one, and either one
// dries wet clothes and slowly mends the player standing in its glow.
// ---------------------------------------------------------------------------
export const FireAndHeatSystem = {
  // The strongest heat source covering a point, or null.
  heatAt(world, x, y) {
    let best = null;
    for (const fire of heatSources(world)) {
      const radius = fire.kind === 'beacon' ? BEACON_WARM_RADIUS : FIRE_WARM_RADIUS;
      const d = Math.hypot(fire.x - x, fire.y - y);
      if (d < radius && (!best || d < best.d)) best = { fire, d, radius };
    }
    return best;
  },
};

export function updateNeeds(player, world, dt) {
  player.hunger = clamp(player.hunger - HUNGER_DRAIN_PER_S * dt, 0, PLAYER_MAX_HUNGER);
  if (player.hunger <= 0) {
    player.hp = clamp(player.hp - HUNGER_STARVE_DPS * dt, 0, PLAYER_MAX_HP);
  }

  const night = isNight(world);
  const heat = FireAndHeatSystem.heatAt(world, player.x, player.y);
  const sheltered = !!nearestStructure(world, player.x, player.y, 88, ['shelter']);
  const raining = WeatherSystem.isRaining(world);

  // Wetness: rain soaks an unsheltered survivor; fire and shelter dry them again.
  if (raining && !sheltered) {
    player.wetness = clamp(player.wetness + WETNESS_RAIN_PER_S * world.weather.intensity * dt, 0, WETNESS_MAX);
  } else if (heat) {
    player.wetness = clamp(player.wetness - WETNESS_DRY_FIRE_PER_S * dt, 0, WETNESS_MAX);
  } else if (sheltered) {
    player.wetness = clamp(player.wetness - WETNESS_DRY_SHELTER_PER_S * dt, 0, WETNESS_MAX);
  } else {
    player.wetness = clamp(player.wetness - WETNESS_DRY_AIR_PER_S * dt, 0, WETNESS_MAX);
  }

  // Warmth: cold bites at night and in the storm; wet clothes make it bite up to
  // twice as hard. Firelight reverses it and heals a little, as before.
  const wetMult = 1 + (player.wetness / WETNESS_MAX) * 0.9;
  const coldNow = night || world.weather.type === 'storm';
  if (heat) {
    player.warmth = clamp(player.warmth + 12 * dt, 0, PLAYER_MAX_WARMTH);
    if (player.hp > 0 && player.hp < PLAYER_MAX_HP) {
      player.hp = clamp(player.hp + 1.2 * dt, 0, PLAYER_MAX_HP);
    }
  } else if (coldNow) {
    player.warmth = clamp(player.warmth - COLD_DRAIN_PER_S * wetMult * dt, 0, PLAYER_MAX_WARMTH);
    if (player.warmth <= 0) player.hp = clamp(player.hp - 3 * dt, 0, PLAYER_MAX_HP);
  } else {
    player.warmth = clamp(player.warmth + 4 * dt, 0, PLAYER_MAX_WARMTH);
  }
}

function keepInWorld(e) {
  e.x = clamp(e.x, 50, WORLD_W - 50);
  e.y = clamp(e.y, 50, WORLD_H - 50);
}

export function movePlayer(player, input, dt, world) {
  let mx = 0;
  let my = 0;
  if (input.isDown('w', 'ArrowUp')) my -= 1;
  if (input.isDown('s', 'ArrowDown')) my += 1;
  if (input.isDown('a', 'ArrowLeft')) mx -= 1;
  if (input.isDown('d', 'ArrowRight')) mx += 1;
  const len = Math.hypot(mx, my);
  player.moving = len > 0;
  if (len > 0) {
    mx /= len;
    my /= len;
    player.x += mx * PLAYER_SPEED * dt;
    player.y += my * PLAYER_SPEED * dt;
    player.steps += dt * 9;
    player.facing = Math.atan2(my, mx);
  }
  // The island's water stops the player; the beach is the edge of the world.
  if (!isLand(player.x, player.y, 6)) {
    const cx = WORLD_W / 2;
    const cy = WORLD_H / 2;
    const nx = (player.x - cx) / (WORLD_W / 2 - 76);
    const ny = (player.y - cy) / (WORLD_H / 2 - 76);
    const k = 1 / Math.max(Math.abs(nx), Math.abs(ny), 0.001);
    player.x = cx + nx * k * (WORLD_W / 2 - 76) * 0.999;
    player.y = cy + ny * k * (WORLD_H / 2 - 76) * 0.999;
  }
  keepInWorld(player);
  if (player.attackCooldown > 0) player.attackCooldown -= dt * 1000;
  if (player.swing > 0) player.swing = Math.max(0, player.swing - dt * 3.2);
  if (player.hurtFlash > 0) player.hurtFlash -= dt * 3;
}

export function playerAttackDamage(player) {
  return player.hasSpear ? SPEAR_DAMAGE : AXE_ATTACK_DAMAGE;
}

export function tryPlayerAttack(player, wolves, world, particles, onHit) {
  if (player.attackCooldown > 0) return false;
  player.attackCooldown = ATTACK_COOLDOWN_MS;
  player.swing = 1;
  const reach = ATTACK_RANGE + (player.hasSpear ? 26 : 0);
  const hx = player.x + Math.cos(player.facing) * reach * 0.6;
  const hy = player.y + Math.sin(player.facing) * reach * 0.6;
  let hitSomething = false;
  for (const wolf of wolves) {
    if (wolf.hp <= 0) continue;
    if (dist(hx, hy, wolf.x, wolf.y) < reach * 0.75 + 18) {
      wolf.hp -= playerAttackDamage(player);
      wolf.hurtFlash = 1;
      // Knockback: a solid hit shoves the wolf back and breaks its nerve.
      wolf.x += Math.cos(player.facing) * 18;
      wolf.y += Math.sin(player.facing) * 18;
      wolf.state = wolf.hp < WOLF_HP * 0.3 ? 'retreat' : 'track';
      burst(particles, wolf.x, wolf.y, '#e8e0d0', 8, 120);
      floatText(particles, wolf.x, wolf.y - 24, `-${playerAttackDamage(player)}`, '#ffd34d');
      hitSomething = true;
      if (wolf.hp <= 0) onHit(wolf);
    }
  }
  return hitSomething;
}

// ---------------------------------------------------------------------------
// The PredatorAI: an explicit state machine.
//   WANDER  — daylight drifting, no interest in the player
//   TRACK   — night: closing on the player through the dark
//   STALK   — close but cautious, creeping the last stretch
//   CIRCLE  — the player is inside firelight: orbit the glow's edge, waiting
//   ATTACK  — in range and off cooldown: bite (returns 'attack')
//   RETREAT — hurt badly or bitten by a spike trap: run, recover, come back
// Firelight is a wall to a wolf — unless the wolf is bold, or the storm night
// makes the whole pack desperate.
// ---------------------------------------------------------------------------
export const WOLF_STATES = ['wander', 'track', 'stalk', 'circle', 'attack', 'retreat'];

export function createWolf(x, y) {
  return {
    x, y, hp: WOLF_HP, maxHp: WOLF_HP,
    state: 'wander',
    speed: WOLF_SPEED_NIGHT,
    attackCooldown: 0,
    wanderAngle: range(Math.random, 0, Math.PI * 2),
    wanderTimer: 0,
    circleDir: Math.random() < 0.5 ? -1 : 1,
    circleTimer: range(Math.random, 2, 5),
    bold: false, // set at spawn: bold wolves charge through firelight
    hurtFlash: 0,
    howlTimer: range(Math.random, 2, 8),
  };
}

// The lit fire whose glow currently shelters the player, if any.
function shelteringFire(world, player) {
  for (const fire of heatSources(world)) {
    if (Math.hypot(fire.x - player.x, fire.y - player.y) < fireGlow(fire) * 0.92) return fire;
  }
  return null;
}

export function updateWolf(wolf, player, world, dt, spikes) {
  if (wolf.hp <= 0) return null;
  const night = isNight(world);
  const d = dist(wolf.x, wolf.y, player.x, player.y);
  const threat = world.day >= 5 ? 1.25 : 1;
  wolf.speed = (night ? WOLF_SPEED_NIGHT : WOLF_SPEED_DAY) * threat;
  if (wolf.hurtFlash > 0) wolf.hurtFlash -= dt * 4;
  if (wolf.attackCooldown > 0) wolf.attackCooldown -= dt * 1000;
  wolf.howlTimer -= dt;
  wolf.circleTimer -= dt;

  // Spike traps bite wolves that blunder onto them.
  for (const spike of spikes) {
    if (spike.armed && dist(wolf.x, wolf.y, spike.x, spike.y) < 34) {
      spike.armed = false;
      spike.hits = (spike.hits || 0) + 1;
      wolf.hp -= 30;
      wolf.hurtFlash = 1;
      wolf.state = 'retreat';
      if (wolf.hp <= 0) return null;
    }
  }

  if (wolf.hp < WOLF_HP * 0.3 && wolf.state !== 'retreat') wolf.state = 'retreat';

  const stormRage = world.weather.type === 'storm';
  const fire = night ? shelteringFire(world, player) : null;

  if (wolf.state === 'retreat') {
    const a = angleTo(player.x, player.y, wolf.x, wolf.y);
    wolf.x += Math.cos(a) * wolf.speed * 0.85 * dt;
    wolf.y += Math.sin(a) * wolf.speed * 0.85 * dt;
    if (d > 520) wolf.state = 'wander';
  } else if (night && fire && !wolf.bold && !stormRage) {
    // CIRCLE: pace the edge of the glow, never quite stepping in.
    wolf.state = 'circle';
    const glowR = fireGlow(fire);
    const a = angleTo(fire.x, fire.y, wolf.x, wolf.y);
    const orbit = a + wolf.circleDir * dt * 0.55;
    const targetR = glowR + 26 + Math.sin(world.timeMs / 900 + wolf.circleDir * 3) * 10;
    wolf.x = fire.x + Math.cos(orbit) * targetR;
    wolf.y = fire.y + Math.sin(orbit) * targetR;
    if (wolf.circleTimer <= 0) {
      wolf.circleTimer = range(Math.random, 3, 6);
      if (Math.random() < 0.3) wolf.circleDir *= -1;
    }
    // If the player steps out of the light, the pack is on them again.
    if (d < 60 && wolf.attackCooldown <= 0) {
      wolf.attackCooldown = WOLF_ATTACK_COOLDOWN_MS;
      wolf.state = 'attack';
      keepInWorld(wolf);
      return 'attack';
    }
  } else if (night && d < 640) {
    // TRACK, then STALK for the last stretch, then ATTACK.
    wolf.state = d < 150 ? 'stalk' : 'track';
    const speed = wolf.state === 'stalk' ? wolf.speed * 0.55 : wolf.speed;
    const a = angleTo(wolf.x, wolf.y, player.x, player.y);
    wolf.x += Math.cos(a) * speed * dt;
    wolf.y += Math.sin(a) * speed * dt;
    if (d < 46 && wolf.attackCooldown <= 0) {
      wolf.attackCooldown = WOLF_ATTACK_COOLDOWN_MS;
      wolf.state = 'attack';
      keepInWorld(wolf);
      return 'attack';
    }
  } else {
    // WANDER: daylight drift, or a night wolf still too far to smell the player.
    wolf.state = 'wander';
    wolf.wanderTimer -= dt;
    if (wolf.wanderTimer <= 0) {
      wolf.wanderTimer = range(Math.random, 2, 5);
      wolf.wanderAngle = range(Math.random, 0, Math.PI * 2);
    }
    wolf.x += Math.cos(wolf.wanderAngle) * wolf.speed * 0.4 * dt;
    wolf.y += Math.sin(wolf.wanderAngle) * wolf.speed * 0.4 * dt;
  }
  keepInWorld(wolf);
  return null;
}

// The named system the code outline shows: PredatorAI.update drives every wolf.
export const PredatorAI = { update: updateWolf, STATES: WOLF_STATES };
