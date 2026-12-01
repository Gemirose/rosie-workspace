// Emberwild: gathering, crafting and building. Every way the player turns the island's
// raw stuff into tools, shelter and dinner lives here. Recipes come from the
// data-driven RECIPES table in config.js; this file only executes them.
import { RECIPES, EAT_BERRY_HUNGER, EAT_COOKED_HUNGER, EAT_MEAT_HUNGER, BANDAGE_HEAL } from './config.js';
import { addItem, countItem, hasCost, payCost } from './entities.js';
import { nearestNode, nearestStructure, isLand } from './world.js';
import { burst } from './particles.js';
import { sfx } from './audio.js';

const PLACEABLE = RECIPES.filter((r) => r.placeable).map((r) => r.id);

export function gatherNearest(game, particles) {
  const { player, world } = game;
  const node = nearestNode(world, player.x, player.y, 96);
  if (!node) return 'nothing';
  if (node.kind === 'tree') {
    node.hitsLeft -= 1;
    node.shake = 1; // the trunk shudders under the axe (rendered in render.js)
    game.shake = 3;
    sfx.chop();
    burst(particles, node.x, node.y - 14, '#a9743c', 7, 110); // wood chips fly
    if (node.hitsLeft <= 0) {
      addItem(player, 'wood', 3);
      player.gathered += 3;
      game.floatText(player.x, player.y - 30, '+3 🪵 Wood', '#e8b25c');
    } else {
      addItem(player, 'wood', 1);
      player.gathered += 1;
      game.floatText(player.x, player.y - 30, '+1 🪵', '#e8b25c');
    }
    return 'tree';
  }
  if (node.kind === 'rock') {
    node.hitsLeft -= 1;
    game.shake = 3;
    sfx.mine();
    burst(particles, node.x, node.y - 8, '#9aa0a8', 7, 120); // stone shards
    if (node.hitsLeft <= 0) {
      addItem(player, 'stone', 3);
      player.gathered += 3;
      game.floatText(player.x, player.y - 30, '+3 🪨 Stone', '#c9ced6');
    } else {
      addItem(player, 'stone', 1);
      player.gathered += 1;
      game.floatText(player.x, player.y - 30, '+1 🪨', '#c9ced6');
    }
    return 'rock';
  }
  if (node.kind === 'bush') {
    if (node.berries <= 0) return 'empty';
    node.berries -= 1; // the bush visibly empties as you pick
    node.regrow = 0;
    addItem(player, 'berry', 2);
    player.gathered += 2;
    sfx.pickup();
    burst(particles, node.x, node.y - 8, '#5d8a44', 5, 70); // leaves scatter
    game.floatText(player.x, player.y - 30, '+2 🫐 Berries', '#b79bff');
    return 'bush';
  }
  return 'nothing';
}

export function gatherFiber(game) {
  const { player, world } = game;
  // Fiber comes from the grass: stand in it, not anywhere on the island.
  let nearGrass = false;
  for (const tuft of world.tufts) {
    if (Math.hypot(tuft.x - player.x, tuft.y - player.y) < 90) { nearGrass = true; break; }
  }
  if (!nearGrass) {
    game.toast('Stand in the grass to gather fiber');
    sfx.denied();
    return 'none';
  }
  addItem(player, 'fiber', 1);
  player.gathered += 1;
  sfx.pickup();
  game.floatText(player.x, player.y - 30, '+1 🌿 Fiber', '#9ed06a');
  return 'fiber';
}

export function eatItem(game, item) {
  const { player } = game;
  if (countItem(player, item) <= 0) return false;
  if (item === 'berry') player.hunger = Math.min(100, player.hunger + EAT_BERRY_HUNGER);
  if (item === 'cooked') player.hunger = Math.min(100, player.hunger + EAT_COOKED_HUNGER);
  if (item === 'meat') player.hunger = Math.min(100, player.hunger + EAT_MEAT_HUNGER);
  player.inv[item] -= 1;
  player.ate += 1;
  sfx.eat();
  game.floatText(player.x, player.y - 30, item === 'cooked' ? 'Yum! +45 🍗' : item === 'berry' ? '+18 🫐' : '+12 🍖', '#ffd34d');
  return true;
}

export function canCraft(game, recipe) {
  const { player, world } = game;
  if (!hasCost(player, recipe.cost)) return { ok: false, why: 'Not enough materials' };
  if (recipe.nearFire) {
    const fire = nearestStructure(world, player.x, player.y, 170, ['campfire']);
    if (!fire || !fire.lit) return { ok: false, why: 'Need a lit campfire nearby' };
  }
  if (recipe.id === 'spear' && player.hasSpear) return { ok: false, why: 'Already have a spear' };
  if (recipe.unique && recipe.id === 'beacon' && world.beacons.length > 0) {
    return { ok: false, why: 'The beacon is already built' };
  }
  return { ok: true };
}

export function craft(game, recipeId) {
  const { player } = game;
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return false;
  const check = canCraft(game, recipe);
  if (!check.ok) {
    game.toast(check.why);
    sfx.denied();
    return false;
  }
  if (PLACEABLE.includes(recipe.id)) {
    // Buildings enter placement mode without paying: the cost is paid only when the
    // building is actually placed, so cancelling costs nothing.
    game.placing = recipe.id;
    sfx.click();
    game.toast(`${recipe.name}: click a spot to build it (right-click to cancel)`);
    return true;
  }
  payCost(player, recipe.cost);
  if (recipe.id === 'cooked') {
    addItem(player, 'cooked', 1);
    game.floatText(player.x, player.y - 30, '+1 🍗 Cooked Meat', '#f2a94c');
    sfx.craft();
    return true;
  }
  if (recipe.id === 'bandage') {
    player.hp = Math.min(100, player.hp + BANDAGE_HEAL);
    game.floatText(player.x, player.y - 30, `+${BANDAGE_HEAL} ❤️`, '#ff7b7b');
    sfx.craft();
    return true;
  }
  if (recipe.id === 'spear') {
    player.hasSpear = true;
    game.floatText(player.x, player.y - 30, 'Spear crafted! 🔱', '#dfe6ec');
    sfx.craft();
    return true;
  }
  return true;
}

// Could a building of this kind stand at (x, y)? Shared by placement and by the
// translucent preview ghost, so what you see is exactly what you get.
export function placementCheck(game, kind, x, y) {
  const { player } = game;
  const recipe = RECIPES.find((r) => r.id === kind);
  if (!recipe) return { ok: false, why: '' };
  if (!isLand(x, y, 12)) return { ok: false, why: 'Too close to the water' };
  if (Math.hypot(x - player.x, y - player.y) > 280) return { ok: false, why: 'Too far away' };
  if (!hasCost(player, recipe.cost)) return { ok: false, why: 'Not enough materials' };
  return { ok: true, why: '' };
}

// Buildings are paid for when they are placed, never when their placement starts:
// cancelling a placement (right-click) costs nothing.
export function placeBuilding(game, x, y) {
  const { player, world } = game;
  const kind = game.placing;
  if (!kind) return false;
  const recipe = RECIPES.find((r) => r.id === kind);
  if (!recipe) { game.placing = null; return false; }
  const check = placementCheck(game, kind, x, y);
  if (!check.ok) {
    game.toast(check.why === 'Too far away' ? 'Too far away — build near yourself' : check.why === 'Too close to the water' ? 'Too close to the water — build on land' : 'Not enough materials any more');
    sfx.denied();
    if (check.why === 'Not enough materials') game.placing = null;
    return false;
  }
  payCost(player, recipe.cost);
  if (kind === 'campfire') world.campfires.push({ kind, x, y, fuel: 240, lit: true, flicker: 1, strength: 1 });
  if (kind === 'shelter') world.shelters.push({ kind, x, y });
  if (kind === 'spikes') world.spikes.push({ kind, x, y, armed: true, hits: 0 });
  if (kind === 'beacon') world.beacons.push({ kind, x, y, lit: false, fuel: 0, flicker: 1, strength: 0 });
  if (kind === 'chest') world.chests.push({ kind, x, y, store: {} });
  if (kind === 'rack') world.racks.push({ kind, x, y, meat: 0, ready: 0, timer: 0 });
  player.built += 1;
  game.placing = null;
  sfx.build();
  burst(game.particles, x, y, '#c9b18a', 12, 90); // a puff of dust as it goes up
  game.floatText(x, y - 34, `${recipe.name} built!`, '#ffd34d');
  if (kind === 'beacon') game.toast('🗼 Beacon built! Press F beside it with 2 wood to light the signal fire');
  return true;
}

// The F key: one verb, resolved by whatever stands nearest — light the beacon,
// tend a fire, work the chest or the drying rack, or sleep in a shelter.
export function interact(game) {
  const { player, world } = game;

  const beacon = nearestStructure(world, player.x, player.y, 130, ['beacon']);
  if (beacon) {
    if (!beacon.lit) {
      if (countItem(player, 'wood') >= 2) {
        player.inv.wood -= 2;
        beacon.lit = true;
        beacon.fuel = 420;
        sfx.fire();
        game.toast('🔥 The signal fire roars to life! The ship will see it');
        return 'beacon';
      }
      game.toast('Need 2 wood to light the beacon');
      sfx.denied();
      return 'denied';
    }
    if (countItem(player, 'wood') >= 1) {
      player.inv.wood -= 1;
      beacon.fuel += 240;
      sfx.fire();
      game.toast('Added wood to the signal fire');
      return 'beacon';
    }
    game.toast('The signal fire burns bright');
    return 'beacon';
  }

  const fire = nearestStructure(world, player.x, player.y, 120, ['campfire']);
  if (fire) {
    if (!fire.lit) {
      if (countItem(player, 'wood') >= 2) {
        player.inv.wood -= 2;
        fire.lit = true;
        fire.fuel = 180;
        sfx.fire();
        game.toast('Campfire relit! 🔥');
        return 'refuel';
      }
      game.toast('Need 2 wood to relight the fire');
      sfx.denied();
      return 'denied';
    }
    if (countItem(player, 'wood') >= 1) {
      player.inv.wood -= 1;
      fire.fuel += 90;
      sfx.fire();
      game.toast('Added wood to the fire (+90s)');
      return 'refuel';
    }
    game.toast('The fire burns. (Wood refuels it)');
    return 'fire';
  }

  const chest = nearestStructure(world, player.x, player.y, 110, ['chest']);
  if (chest) {
    const carrying = ['wood', 'stone', 'berry', 'fiber', 'meat', 'cooked'].filter((k) => (player.inv[k] || 0) > 0);
    const stored = Object.keys(chest.store).filter((k) => chest.store[k] > 0);
    if (carrying.length > 0) {
      for (const k of carrying) {
        chest.store[k] = (chest.store[k] || 0) + player.inv[k];
        player.inv[k] = 0;
      }
      sfx.click();
      game.toast('🧰 Stashed everything in the chest (F again, empty-handed, to take it back)');
      return 'chest';
    }
    if (stored.length > 0) {
      for (const k of stored) {
        addItem(player, k, chest.store[k]);
        chest.store[k] = 0;
      }
      sfx.pickup();
      game.toast('🧰 Took everything back from the chest');
      return 'chest';
    }
    game.toast('The chest is empty');
    return 'chest';
  }

  const rack = nearestStructure(world, player.x, player.y, 110, ['rack']);
  if (rack) {
    if (countItem(player, 'meat') > 0) {
      const n = countItem(player, 'meat');
      player.inv.meat = 0;
      rack.meat += n;
      sfx.click();
      game.toast(`🎏 Hung ${n} raw meat on the rack — ready in ~40 s each`);
      return 'rack';
    }
    if (rack.ready > 0) {
      addItem(player, 'cooked', rack.ready);
      game.floatText(player.x, player.y - 30, `+${rack.ready} 🍗 Dried Meat`, '#f2a94c');
      rack.ready = 0;
      sfx.pickup();
      return 'rack';
    }
    game.toast(rack.meat > 0 ? `🎏 ${rack.meat} meat drying…` : 'The rack is empty — bring raw meat');
    return 'rack';
  }

  const shelter = nearestStructure(world, player.x, player.y, 110, ['shelter']);
  if (shelter) {
    if (world.dayTime >= 0.55 && world.dayTime < 0.92) {
      // Sleeping skips the night and heals — but not on the storm night, and not
      // while freezing or starving: the body refuses, and says why.
      if (world.day >= 5) {
        game.toast('⛈️ The storm is too loud — you cannot sleep tonight!');
        sfx.denied();
        return 'denied';
      }
      if (player.warmth < 25) {
        game.toast('🥶 Too cold to sleep — warm up by a fire first');
        sfx.denied();
        return 'denied';
      }
      if (player.hunger < 15) {
        game.toast('🍖 Too hungry to sleep — eat something first');
        sfx.denied();
        return 'denied';
      }
      world.dayTime = 0.94;
      player.hp = Math.min(100, player.hp + 60);
      player.hunger = Math.max(5, player.hunger - 15);
      player.wetness = Math.max(0, player.wetness - 60);
      sfx.dawn();
      game.toast('You slept through the night. +60 ❤️');
      return 'sleep';
    }
    game.toast('You can only sleep at night');
    return 'denied';
  }
  return 'none';
}
