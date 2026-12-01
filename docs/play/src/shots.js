// Emberwild: screenshot staging. Opening the game with ?shot=<name>&seed=<n> drops the
// player into a ready-made scene, so the screenshots are real renders of the game's own
// code in states a player can genuinely reach. The four shots tell the run's story:
// a living wilderness, terror after dark, a stronghold rising, and the final storm.
import { addItem, createWolf } from './entities.js';
import { SurvivalDirector } from './director.js';
import { WORLD_W, WORLD_H } from './config.js';

// Staged scenes stay near the middle of the island so the camera frames the player
// instead of a world edge — except the storm, which plays out under the ship.
function nearestToCenter(nodes, alive) {
  let best = null;
  let bestD = Infinity;
  for (const n of nodes) {
    if (alive && n.hitsLeft !== undefined && n.hitsLeft <= 0) continue;
    if (alive && n.berries !== undefined && n.berries <= 0) continue;
    const d = Math.hypot(n.x - WORLD_W / 2, n.y - WORLD_H / 2);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

function setWeather(world, type, intensity) {
  world.weather = { type, intensity };
  world.weatherBase = { type, intensity };
}

function frame(game) {
  game.camera.x = game.player.x - 640;
  game.camera.y = game.player.y - 360;
}

// Announce the staged day properly: the director's own toast and dawn note for
// that day replace whatever the boot sequence queued.
function announce(game) {
  game.toasts = [];
  SurvivalDirector.onDawn(game);
}

export function applyShot(game, name, seed) {
  const { player, world } = game;
  world.seed = seed || world.seed;
  const placeNear = (dx, dy) => ({ x: player.x + dx, y: player.y + dy });

  if (name === 'day') {
    // Beat 1 — the living wilderness. Day 1, late afternoon: the player mid-chop
    // beside a laden berry bush, pockets filling, the craft panel waking up.
    world.day = 1;
    world.dayTime = 0.40;
    setWeather(world, 'clear', 0);
    addItem(player, 'wood', 6);
    addItem(player, 'stone', 4);
    addItem(player, 'berry', 3);
    addItem(player, 'fiber', 2);
    const tree = nearestToCenter(world.trees, true);
    if (tree) { player.x = tree.x - 62; player.y = tree.y + 34; tree.hitsLeft = 1; }
    const bush = nearestToCenter(world.bushes, true);
    if (bush) { bush.x = player.x + 150; bush.y = player.y - 70; bush.berries = 4; }
    const rock = nearestToCenter(world.rocks, true);
    if (rock) { rock.x = player.x - 170; rock.y = player.y - 110; }
    player.facing = Math.atan2((tree ? tree.y : player.y) - player.y, (tree ? tree.x : player.x) - player.x);
    player.swing = 0.75; // caught mid-swing
    announce(game);
    frame(game);
    return true;
  }

  if (name === 'night') {
    // Beat 2 — terror after dark. Day 2's fog has rolled in; inside the campfire's
    // glow the player stands spear-ready while three wolves pace the light's edge.
    world.day = 2;
    world.dayTime = 0.72;
    setWeather(world, 'fog', 0.7);
    player.hasSpear = true;
    player.hp = 88;
    addItem(player, 'wood', 8);
    addItem(player, 'stone', 5);
    addItem(player, 'meat', 2);
    addItem(player, 'cooked', 1);
    const fire = { kind: 'campfire', x: player.x + 30, y: player.y - 70, fuel: 240, lit: true, flicker: 1, strength: 1 };
    world.campfires.push(fire);
    world.spikes.push({ kind: 'spikes', x: player.x + 170, y: player.y + 80, armed: true, hits: 0 });
    // Wolves start on the glow's edge; the PredatorAI's CIRCLE state takes over
    // from the first frame and keeps them pacing there.
    const ring = 268;
    game.wolves = [0.4, 2.5, 4.4].map((a) => {
      const w = createWolf(fire.x + Math.cos(a) * ring, fire.y + Math.sin(a) * ring);
      w.state = 'circle';
      return w;
    });
    player.facing = 0.5;
    announce(game);
    frame(game);
    return true;
  }

  if (name === 'build') {
    // Beat 3 — the stronghold. Day 4, golden hour: a working camp (shelter, fire,
    // stocked chest, meat on the rack, spikes out) — and the beacon's placement
    // ghost hovering over clear ground, cost and all, because the ship is coming.
    world.day = 4;
    world.dayTime = 0.46;
    setWeather(world, 'overcast', 0.5);
    player.hasSpear = true;
    addItem(player, 'wood', 20);
    addItem(player, 'stone', 10);
    addItem(player, 'berry', 4);
    addItem(player, 'fiber', 6);
    addItem(player, 'meat', 2);
    addItem(player, 'cooked', 1);
    world.campfires.push({ kind: 'campfire', x: player.x - 130, y: player.y - 70, fuel: 70, lit: true, flicker: 1, strength: 1 });
    world.shelters.push({ kind: 'shelter', x: player.x + 170, y: player.y - 60 });
    world.chests.push({ kind: 'chest', x: player.x - 60, y: player.y + 110, store: { wood: 12, stone: 5 } });
    world.racks.push({ kind: 'rack', x: player.x + 90, y: player.y + 120, meat: 2, ready: 1, timer: 30 });
    world.spikes.push({ kind: 'spikes', x: player.x - 210, y: player.y + 40, armed: true, hits: 0 });
    world.spikes.push({ kind: 'spikes', x: player.x + 250, y: player.y + 70, armed: true, hits: 0 });
    // Stage the placement ghost on open ground within building reach.
    game.placing = 'beacon';
    announce(game);
    frame(game);
    game.input.mouseX = player.x + 185 - game.camera.x;
    game.input.mouseY = player.y + 195 - game.camera.y;
    return true;
  }

  if (name === 'storm') {
    // Beat 4 — the final storm. Day 5, night, under the rescue ship's light on the
    // north-east shore: the beacon burns, the camp huddles around it, and the pack
    // comes through the rain anyway. Lightning is held mid-flash (a real storm
    // state, frozen) so the moment reads.
    world.day = 5;
    world.dayTime = 0.72;
    setWeather(world, 'storm', 1);
    world.wet = 1; // the ground is already soaked through — puddles mirror the lightning
    world.stormHold = true;
    world.lightningT = 0.8;
    world.lightningTimer = 0.5;
    player.x = 1980;
    player.y = 470;
    player.hasSpear = true;
    player.hp = 82;
    player.hunger = 64;
    player.warmth = 58;
    player.wetness = 72;
    addItem(player, 'wood', 9);
    addItem(player, 'stone', 4);
    addItem(player, 'berry', 2);
    addItem(player, 'fiber', 3);
    addItem(player, 'cooked', 2);
    const beacon = { kind: 'beacon', x: player.x - 120, y: player.y - 130, lit: true, fuel: 170, flicker: 1, strength: 1 };
    world.beacons.push(beacon);
    game.beaconLit = true;
    world.campfires.push({ kind: 'campfire', x: player.x + 90, y: player.y + 60, fuel: 90, lit: true, flicker: 1, strength: 0.7 });
    world.shelters.push({ kind: 'shelter', x: player.x - 190, y: player.y + 90 });
    world.chests.push({ kind: 'chest', x: player.x + 170, y: player.y - 40, store: { wood: 6 } });
    world.spikes.push({ kind: 'spikes', x: player.x + 40, y: player.y - 170, armed: true, hits: 0 });
    // The pack presses closer than in earlier cuts — three pacing the beacon's
    // glow and a fourth already committed, mid-lunge through the rain.
    const spots = [placeNear(265, -150), placeNear(285, 110), placeNear(-250, -175)];
    game.wolves = spots.map((s) => {
      const w = createWolf(s.x, s.y);
      w.state = 'track';
      return w;
    });
    const lunger = createWolf(player.x + 120, player.y + 205);
    lunger.state = 'attack';
    game.wolves.push(lunger);
    player.facing = -0.4;
    announce(game);
    frame(game);
    return true;
  }

  if (name === 'gather') {
    // Dawn foraging (kept from v1 for dev captures): berries, fiber and a rock in
    // reach, morning light.
    world.day = 1;
    world.dayTime = 0.08;
    setWeather(world, 'clear', 0);
    addItem(player, 'wood', 2);
    addItem(player, 'berry', 3);
    const bush = nearestToCenter(world.bushes, true);
    if (bush) { player.x = bush.x - 70; player.y = bush.y + 40; bush.berries = 4; }
    const rock = nearestToCenter(world.rocks, true);
    if (rock) { rock.x = player.x + 150; rock.y = player.y - 90; }
    frame(game);
    return true;
  }

  return false;
}
