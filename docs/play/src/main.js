// Emberwild: the game loop and the state machine. Title → playing → paused → game over
// or rescued. This file wires input, world, entities, crafting and rendering together.
//
// The eight systems, one file each:
//   config.js    — every tuning number, the palette, the recipes, the day script
//   world.js     — the island: terrain, weather, fire, the day/night clock
//   entities.js  — the player and the wolves (the PredatorAI state machine)
//   craft.js     — gathering, eating, building, sleeping: verbs on the world
//   director.js  — SurvivalDirector: each day's weather, threat and objective
//   particles.js — embers, smoke, rain splashes, floating text
//   render.js    — everything the eye sees, incl. the LightingRenderer
//   shots.js     — staged scenes for the four story screenshots
import { VIEW_W, VIEW_H, WORLD_W, WORLD_H, WIN_DAY, WOLF_DAMAGE, WOLF_SPAWN_PER_NIGHT, WOLF_SPAWN_EXTRA_PER_DAY, RECIPES } from './config.js';
import { clamp, makeRng, range } from './random.js';
import { createInput } from './input.js';
import { createWorld, updateWorld, isNight, isSand } from './world.js';
import {
  createPlayer, createWolf,
  movePlayer, updateNeeds, tryPlayerAttack, updateWolf, addItem,
} from './entities.js';
import { createParticles, burst, floatText, ember, smoke, splash, updateParticles } from './particles.js';
import { SurvivalDirector } from './director.js';
import { gatherNearest, gatherFiber, eatItem, craft, placeBuilding, interact, canCraft } from './craft.js';
import { drawWorld, drawHUD, drawTitle, drawPaused, drawEnd } from './render.js';
import { applyShot } from './shots.js';
import { sfx, unlockAudio, toggleMute } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 20261201);
const rng = makeRng(seed);

const game = {
  state: 'title', // title | playing | paused | over
  won: false,
  world: createWorld(seed),
  player: null,
  wolves: [],
  particles: createParticles(),
  input: createInput(canvas),
  camera: { x: 0, y: 0 },
  toasts: [],
  subToast: null,
  footprints: [],
  beaconLit: false,
  placing: null,
  craftButtons: [],
  shake: 0,
  stars: [],
  lastTime: 0,
  nightCounted: 0,
  spawnQueue: 0,
};

for (let i = 0; i < 130; i++) {
  game.stars.push({ x: Math.random() * VIEW_W, y: Math.random() * VIEW_H * 0.6, phase: Math.random() * 6.28 });
}

game.player = createPlayer(game.world.spawn.x, game.world.spawn.y);
game.floatText = (x, y, text, color) => floatText(game.particles, x, y, text, color);
game.toast = (text) => {
  game.toasts.push({ text, life: 2.6 });
  if (game.toasts.length > 3) game.toasts.shift();
};
game.canCraft = (recipe) => canCraft(game, recipe);
SurvivalDirector.onDawn(game); // day 1's orders: clear skies, a gentle threat

function resetGame() {
  game.world = createWorld(seed + Math.floor(Math.random() * 100000));
  game.player = createPlayer(game.world.spawn.x, game.world.spawn.y);
  game.wolves = [];
  game.particles = createParticles();
  game.toasts = [];
  game.subToast = null;
  game.footprints = [];
  game.beaconLit = false;
  game.placing = null;
  game.state = 'playing';
  game.won = false;
  game.nightCounted = 0;
  game.spawnQueue = 0;
  SurvivalDirector.onDawn(game);
  game.camera.x = game.player.x - VIEW_W / 2;
  game.camera.y = game.player.y - VIEW_H / 2;
}

function startShot() {
  game.state = 'playing';
  game.camera.x = game.player.x - VIEW_W / 2;
  game.camera.y = game.player.y - VIEW_H / 2;
  if (shotName) applyShot(game, shotName, seed);
}

function spawnWolves(n) {
  const { player } = game;
  for (let i = 0; i < n; i++) {
    const a = range(rng, 0, Math.PI * 2);
    const d = range(rng, 520, 700);
    let x = clamp(player.x + Math.cos(a) * d, 60, WORLD_W - 60);
    let y = clamp(player.y + Math.sin(a) * d, 60, WORLD_H - 60);
    const wolf = createWolf(x, y);
    wolf.state = 'track';
    wolf.bold = Math.random() < 0.15; // a few wolves will brave the firelight
    game.wolves.push(wolf);
  }
  if (n > 0) {
    sfx.growl();
    game.toast(`🐺 ${n} ${n === 1 ? 'wolf' : 'wolves'} stalk out of the dark…`);
  }
}

function wolfKilled(wolf) {
  const { player } = game;
  player.wolvesSlain += 1;
  addItem(player, 'meat', 2);
  burst(game.particles, wolf.x, wolf.y, '#ff8a7a', 14, 140);
  game.floatText(wolf.x, wolf.y - 30, '+2 🍖 Raw Meat', '#ff9a8a');
  sfx.wolfDie();
  game.wolves = game.wolves.filter((w) => w !== wolf);
}

function update(dt) {
  const { player, world, input } = game;
  updateWorld(world, dt * 1000, rng);
  if (world.nightFell) {
    sfx.night();
    game.nightCounted += 1;
    // The director scales each night's pack by the day's scripted threat.
    const base = WOLF_SPAWN_PER_NIGHT + Math.min(3, (world.day - 1) * WOLF_SPAWN_EXTRA_PER_DAY);
    game.spawnQueue = Math.max(1, Math.round(base * SurvivalDirector.threat(world)));
  }
  if (world.dawned) {
    sfx.dawn();
    if (world.day >= WIN_DAY) {
      game.won = true;
      game.state = 'over';
      sfx.win();
      return;
    }
    SurvivalDirector.onDawn(game);
  }
  // Wolves trickle in through the night instead of all at once.
  if (game.spawnQueue > 0 && isNight(world)) {
    game.spawnTimer = (game.spawnTimer || 0) - dt;
    if (game.spawnTimer <= 0) {
      game.spawnTimer = 9;
      game.spawnQueue -= 1;
      spawnWolves(1);
    }
  }

  // Aim with the mouse.
  const wx = input.mouseX + game.camera.x;
  const wy = input.mouseY + game.camera.y;
  player.facing = Math.atan2(wy - player.y, wx - player.x);

  movePlayer(player, input, dt, world);
  updateNeeds(player, world, dt);
  if (player.hp <= 0) {
    game.state = 'over';
    game.won = false;
    sfx.lose();
    return;
  }

  // Click: a craft button first (even while placing), then place a building,
  // then attack / gather.
  if (input.consumeClick()) {
    unlockAudio();
    if (handleCraftClick(input.clickedX, input.clickedY)) {
      // handled
    } else if (game.placing) {
      placeBuilding(game, wx, wy);
    } else if (game.state === 'playing') {
      const hitWolf = tryPlayerAttack(player, game.wolves, world, game.particles, wolfKilled);
      if (hitWolf) {
        sfx.wolfHit();
      } else {
        const got = gatherNearest(game, game.particles);
        if (got === 'nothing') {
          // A swing at thin air still feels like a swing.
          player.swing = 1;
          player.attackCooldown = 300;
        }
      }
    }
  }
  if (input.consumeRightClick()) game.placing = null;

  // Keys.
  if (input.isDown('e')) {
    if (!game.eHeld) {
      game.eHeld = true;
      gatherNearest(game, game.particles);
    }
  } else game.eHeld = false;
  if (input.isDown('f')) {
    if (!game.fHeld) {
      game.fHeld = true;
      interact(game);
    }
  } else game.fHeld = false;
  if (input.isDown('b')) {
    if (!game.bHeld) {
      game.bHeld = true;
      if (!eatItem(game, 'cooked')) eatItem(game, 'berry');
    }
  } else game.bHeld = false;
  if (input.isDown('g')) {
    if (!game.gHeld) {
      game.gHeld = true;
      gatherFiber(game);
    }
  } else game.gHeld = false;
  for (let i = 0; i < RECIPES.length; i++) {
    const key = String(i + 1);
    if (input.isDown(key)) {
      if (!game[`craft${i}Held`]) {
        game[`craft${i}Held`] = true;
        craft(game, RECIPES[i].id);
      }
    } else game[`craft${i}Held`] = false;
  }
  if (input.isDown('m')) {
    if (!game.mHeld) {
      game.mHeld = true;
      game.toast(toggleMute() ? '🔇 Sound off' : '🔊 Sound on');
    }
  } else game.mHeld = false;
  if (input.isDown('Escape')) {
    if (!game.escHeld) {
      game.escHeld = true;
      game.state = 'paused';
    }
  } else game.escHeld = false;

  // Wolves.
  for (const wolf of [...game.wolves]) {
    const result = updateWolf(wolf, player, world, dt, world.spikes);
    if (wolf.hp <= 0) {
      wolfKilled(wolf);
      continue;
    }
    if (result === 'attack') {
      player.hp = clamp(player.hp - WOLF_DAMAGE, 0, 100);
      player.hurtFlash = 1;
      game.shake = 5;
      burst(game.particles, player.x, player.y, '#ff5a5a', 8, 110);
      game.floatText(player.x, player.y - 30, `-${WOLF_DAMAGE} ❤️`, '#ff7b7b');
      sfx.hurt();
    }
    if (wolf.howlTimer <= 0 && isNight(world)) {
      wolf.howlTimer = range(rng, 6, 14);
      sfx.growl();
    }
  }

  // The ParticleSystem's ambient life: fire embers and smoke, rain splashes,
  // sand footprints, and the director's dawn note ticking down.
  for (const fire of [...world.campfires, ...world.beacons]) {
    if (!fire.lit) continue;
    const strength = fire.strength == null ? 1 : fire.strength;
    if (Math.random() < 0.55 * strength) ember(game.particles, fire.x, fire.y - 8);
    if (Math.random() < (fire.kind === 'beacon' ? 0.55 : 0.2) * strength + 0.04) {
      smoke(game.particles, fire.x, fire.y - (fire.kind === 'beacon' ? 44 : 12), fire.kind === 'beacon');
    }
  }
  if (world.rain > 0.1) {
    const n = Math.round(world.rain * 3);
    for (let i = 0; i < n; i++) {
      splash(game.particles, game.camera.x + Math.random() * VIEW_W, game.camera.y + Math.random() * VIEW_H);
    }
  }
  if (player.moving && isSand(player.x, player.y)) {
    player.footTimer = (player.footTimer || 0) - dt;
    if (player.footTimer <= 0) {
      player.footTimer = 0.16;
      game.footprints.push({ x: player.x, y: player.y + 15, rot: player.facing, life: 6 });
    }
  }
  for (const fp of game.footprints) fp.life -= dt;
  game.footprints = game.footprints.filter((fp) => fp.life > 0);
  if (game.subToast) {
    game.subToast.life -= dt;
    if (game.subToast.life <= 0) game.subToast = null;
  }
  if (!game.beaconLit && world.beacons.some((b) => b.lit)) game.beaconLit = true;

  updateParticles(game.particles, dt);
  for (const toast of game.toasts) toast.life -= dt;
  game.toasts = game.toasts.filter((t) => t.life > 0);
  if (game.shake > 0) game.shake = Math.max(0, game.shake - dt * 22);

  // Camera follows the player, clamped to the island.
  const tx = clamp(player.x - VIEW_W / 2, 0, WORLD_W - VIEW_W);
  const ty = clamp(player.y - VIEW_H / 2, 0, WORLD_H - VIEW_H);
  game.camera.x += (tx - game.camera.x) * Math.min(1, dt * 5);
  game.camera.y += (ty - game.camera.y) * Math.min(1, dt * 5);
}

function handleCraftClick(x, y) {
  for (const btn of game.craftButtons) {
    if (x >= btn.x && x <= btn.x + btn.w && y >= btn.y && y <= btn.y + btn.h) {
      craft(game, btn.id);
      return true;
    }
  }
  return false;
}

function render() {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  if (game.shake > 0) {
    ctx.translate((Math.random() - 0.5) * game.shake, (Math.random() - 0.5) * game.shake);
  }
  const cam = { x: Math.round(game.camera.x), y: Math.round(game.camera.y) };
  drawWorld(ctx, game, cam);
  ctx.restore();
  if (game.state === 'title') drawTitle(ctx, game);
  else if (game.state === 'paused') drawPaused(ctx);
  else if (game.state === 'over') drawEnd(ctx, game);
  else drawHUD(ctx, game);
}

function frame(time) {
  const dt = Math.min(0.05, (time - game.lastTime) / 1000 || 0.016);
  game.lastTime = time;
  if (game.state === 'playing') update(dt);
  else if (game.state === 'title') {
    game.world.timeMs += dt * 1000;
    if (game.input.consumeClick()) {
      unlockAudio();
      startShot();
    }
  } else if (game.state === 'paused') {
    if (game.input.consumeClick() || game.input.isDown('Escape')) {
      game.state = 'playing';
      game.input.keys.delete('Escape');
    }
  } else if (game.state === 'over') {
    if (game.input.consumeClick() || game.input.isDown('r')) {
      unlockAudio();
      resetGame();
    }
  }
  render();
  requestAnimationFrame(frame);
}

// A staged screenshot opens straight into play, no title screen in the way.
if (shotName) {
  game.state = 'playing';
  applyShot(game, shotName, seed);
  game.camera.x = clamp(game.player.x - VIEW_W / 2, 0, WORLD_W - VIEW_W);
  game.camera.y = clamp(game.player.y - VIEW_H / 2, 0, WORLD_H - VIEW_H);
}
// A read-only handle for play-testing from the console (harmless in the shipped game).
window.__emberwild = game;
requestAnimationFrame(frame);
