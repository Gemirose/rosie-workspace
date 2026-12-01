// Emberwild: tuning constants. One clear job: every number the game balances on lives here,
// so the rest of the code reads like rules instead of magic numbers.
export const VIEW_W = 1280;
export const VIEW_H = 720;

export const WORLD_W = 2600;
export const WORLD_H = 1800;
export const TILE = 52;

// A full day lasts 100 seconds of play: 55 s of daylight, a short dusk, 35 s of night, dawn.
export const DAY_LENGTH_MS = 100000;
export const NIGHT_START = 0.55; // fraction of the day when dusk begins
export const NIGHT_END = 0.92; // fraction when dawn breaks
export const WIN_DAY = 6; // survive until the dawn of day 6 and the rescue boat comes
export const TOTAL_NIGHTS = 5;

// The unified art palette (GPT art direction): every colour the renderer reaches for
// comes from here, so dawn, dusk, night and storm all grade from one family.
export const PALETTE = {
  midnightForest: '#172B39',
  pine: '#31574B',
  pineDark: '#24443A',
  meadow: '#748E59',
  meadowDark: '#5C7445',
  sand: '#BBA47C',
  sandDark: '#A68F63',
  ember: '#E98B3B',
  firelight: '#F4D9A0',
  stormOcean: '#446F80',
  oceanDay: '#3D7CA8',
  danger: '#A94740',
  ivory: '#E8E1D1',
  panel: 'rgba(16,22,18,0.78)',
};

// The SurvivalDirector's script: one entry per day, data-driven. Weather and threat
// escalate together so the five nights feel authored, not random.
export const DAY_EVENTS = [
  null,
  { weather: 'clear', intensity: 0.0, threat: 0.35, title: 'The Awakening', note: 'Explore the island, gather resources and raise a camp before dark.' },
  { weather: 'fog', intensity: 0.7, threat: 0.65, title: 'The Hunt', note: 'Fog rolls in off the sea. The wolves are tracking you now.' },
  { weather: 'rain', intensity: 0.75, threat: 0.8, title: 'The Downpour', note: 'Rain soaks you to the bone and weakens open fires. Shelter matters.' },
  { weather: 'overcast', intensity: 0.5, threat: 1.0, title: 'The Warning', note: 'A ship on the horizon! Build a signal beacon so it sees you tomorrow.' },
  { weather: 'storm', intensity: 1.0, threat: 1.5, title: 'The Long Night', note: 'The storm hits with the dark. No sleep tonight — hold the fire!' },
];

export const PLAYER_SPEED = 235;
export const PLAYER_RADIUS = 20;
export const PLAYER_MAX_HP = 100;
export const PLAYER_MAX_HUNGER = 100;
export const PLAYER_MAX_WARMTH = 100;
export const HUNGER_DRAIN_PER_S = 0.55;
export const HUNGER_STARVE_DPS = 4;
export const COLD_DRAIN_PER_S = 7;
export const FIRE_WARM_RADIUS = 190;
export const BEACON_WARM_RADIUS = 280;
export const PLAYER_LIGHT_RADIUS = 150;
export const INTERACT_RANGE = 92;

// Wetness: rain soaks the player, wet clothes drain warmth far faster, fire dries them.
export const WETNESS_MAX = 100;
export const WETNESS_RAIN_PER_S = 9; // at full rain intensity, unsheltered
export const WETNESS_DRY_FIRE_PER_S = 16;
export const WETNESS_DRY_SHELTER_PER_S = 9;
export const WETNESS_DRY_AIR_PER_S = 2.2;
export const FIRE_RAIN_FUEL_MULT = 2.2; // exposed fires burn fuel this much faster in rain

export const AXE_DAMAGE = 1; // hits to fell a tree / break a rock
export const TREE_HITS = 3;
export const ROCK_HITS = 3;
export const SPEAR_DAMAGE = 34;
export const AXE_ATTACK_DAMAGE = 12;
export const ATTACK_RANGE = 78;
export const ATTACK_COOLDOWN_MS = 380;

export const WOLF_HP = 60;
export const WOLF_SPEED_DAY = 55;
export const WOLF_SPEED_NIGHT = 165;
export const WOLF_DAMAGE = 7;
export const WOLF_ATTACK_COOLDOWN_MS = 1100;
export const WOLF_SPAWN_PER_NIGHT = 3;
export const WOLF_SPAWN_EXTRA_PER_DAY = 1;

export const TREE_COUNT = 46;
export const ROCK_COUNT = 26;
export const BUSH_COUNT = 22;
export const FLOWER_COUNT = 90;
export const GRASS_TUFT_COUNT = 240;
// Seeded ground detail: pebbles, fallen leaves, moss, branches, shoreline shells.
export const DECOR_COUNTS = { pebble: 170, leaf: 120, moss: 95, branch: 34, shell: 40 };

export const INVENTORY_SLOTS = 8;
export const STACK_MAX = 99;

export const ITEM_DEFS = {
  wood: { name: 'Wood', icon: '🪵', color: '#a9743c' },
  stone: { name: 'Stone', icon: '🪨', color: '#9aa0a8' },
  berry: { name: 'Berries', icon: '🫐', color: '#7b5cff' },
  fiber: { name: 'Fiber', icon: '🌿', color: '#7fae4c' },
  meat: { name: 'Raw Meat', icon: '🍖', color: '#d96a5f' },
  cooked: { name: 'Cooked Meat', icon: '🍗', color: '#e8a34c' },
  spear: { name: 'Spear', icon: '🔱', color: '#cfd6dd' },
};

// Data-driven recipes: the crafting system consumes this table, so a recipe is
// declared once — cost, category and gameplay effects — and never hardcoded twice.
export const RECIPES = [
  { id: 'campfire', name: 'Campfire', icon: '🔥', category: 'survival', cost: { wood: 5, stone: 3 }, hint: 'Light + warmth', effects: { heatRadius: 190, lightRadius: 235, repelsPredators: true }, placeable: true },
  { id: 'shelter', name: 'Shelter', icon: '⛺', category: 'construction', cost: { wood: 8, fiber: 4 }, hint: 'Sleep + rain cover', effects: { rainProtection: 0.95, warmthBonus: 0.25, allowsSleeping: true }, placeable: true },
  { id: 'spikes', name: 'Spike Trap', icon: '🪤', category: 'defence', cost: { wood: 4, stone: 2 }, hint: 'Hurts wolves', effects: { damage: 30 }, placeable: true },
  { id: 'beacon', name: 'Signal Beacon', icon: '🗼', category: 'rescue', cost: { wood: 16, stone: 8, fiber: 4 }, hint: 'Signal the ship', effects: { lightRadius: 340, smokeEmission: 3, rescueSignal: true }, placeable: true, unique: true },
  { id: 'chest', name: 'Storage Chest', icon: '🧰', category: 'construction', cost: { wood: 6, stone: 2 }, hint: 'Stash your surplus (F)', effects: { storage: true }, placeable: true },
  { id: 'rack', name: 'Drying Rack', icon: '🎏', category: 'survival', cost: { wood: 6, fiber: 3 }, hint: 'Dries raw meat (F)', effects: { driesMeat: true, drySeconds: 40 }, placeable: true },
  { id: 'spear', name: 'Spear', icon: '🔱', category: 'weapon', cost: { wood: 3, stone: 2 }, hint: 'Long reach', effects: { damage: 34, reachBonus: 26 } },
  { id: 'cooked', name: 'Cook Meat', icon: '🍗', category: 'food', cost: { meat: 1 }, nearFire: true, hint: 'Near a campfire', effects: { hunger: 45 } },
  { id: 'bandage', name: 'Bandage', icon: '🩹', category: 'survival', cost: { fiber: 3 }, hint: 'Heal 30 HP', effects: { heal: 30 } },
];

export const EAT_BERRY_HUNGER = 18;
export const EAT_COOKED_HUNGER = 45;
export const EAT_MEAT_HUNGER = 12;
export const BANDAGE_HEAL = 30;
export const SHELTER_HEAL = 60;
export const FIRE_HEAL_PER_S = 1.2;
