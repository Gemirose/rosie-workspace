// Emberwild: the SurvivalDirector and the ObjectiveTracker. The director runs the
// five-day script from DAY_EVENTS — each dawn it hands the WeatherSystem its orders,
// scales the predator threat, and announces the day — so the island escalates like a
// story instead of a dice roll. The tracker always knows the one thing the player
// should be doing next, and the HUD prints it.
import { DAY_EVENTS, WIN_DAY } from './config.js';
import { WeatherSystem } from './world.js';

export const SurvivalDirector = {
  eventFor(day) {
    return DAY_EVENTS[Math.min(day, DAY_EVENTS.length - 1)] || DAY_EVENTS[1];
  },

  threat(world) {
    return SurvivalDirector.eventFor(world.day).threat;
  },

  // Called once at every dawn (and once when a run starts, for day 1).
  onDawn(game) {
    const { world } = game;
    const ev = SurvivalDirector.eventFor(world.day);
    if (!ev || world.day >= WIN_DAY) return;
    WeatherSystem.setBase(world, ev.weather, ev.intensity);
    game.toast(`🌅 Day ${world.day} — ${ev.title}`);
    game.subToast = { text: ev.note, life: 6 };
    if (world.day === 4) game.toast('🚢 A ship on the horizon! Build a signal beacon 🔥');
    if (world.day === 5) game.toast('⛈️ The Long Night: the storm and the pack together. Hold on!');
  },
};

export const ObjectiveTracker = {
  current(game) {
    const { world, player } = game;
    const beacon = world.beacons[0];
    if (world.day <= 1) return '🌲 Gather wood & stone — raise a campfire before dark';
    if (world.day === 2) return '☁ Fog: keep the fire lit and a spear in hand';
    if (world.day === 3) return '🌧️ Rain: stay dry by the fire or under a shelter';
    if (world.day === 4) {
      if (!beacon) return '🚢 Build a signal beacon (16🪵 8🪨 4🌿) — the ship must see you';
      if (!beacon.lit) return '🔥 Light the beacon with F (2 wood) — the ship is watching';
      return '✅ Signal lit — one more night. Stock the fire and rest';
    }
    if (world.day >= 5) {
      if (beacon && !beacon.lit) return '🔥 Light the beacon! The storm is here — survive to dawn';
      return '⛈️ The Long Night — survive the storm until dawn';
    }
    void player;
    return 'Survive until dawn of Day 6';
  },
};
