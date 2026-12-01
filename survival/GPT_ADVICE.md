# GPT advice for Emberwild v2 (from ChatGPT consult, 2026-12-01 07:16–07:21 CST)
Conversation: https://chatgpt.com/c/6b0e03e5-6908-83ee-9a93-4dbe54a13d00
Judging recap: AI pairwise blind rounds on 4 screenshots (1280×720) + code outline; 1,566 entries; top 200 by dev rating reach the final heat. Deadline 2026-12-02 06:00 CST.

## Core judgment
Don't add the most features — look the most complete/atmospheric/interconnected in 4 screenshots. Current weakness: shots 1 (midday gathering) and 4 (dawn foraging) show the same thing; half the visual submission is wasted. The 4 shots must tell a story:
1. A living wilderness (Day 1 late afternoon: dense forest, coastline, wildlife, flowers, water reflections, crafting UI visible)
2. Terror after dark (Day 2: bright orange campfire, deep blue shadows, glowing wolf eyes, sparks, ground fog, player holding spear)
3. A survivor's stronghold (Day 4: developed camp — shelter, fire, storage, drying rack, spikes, paths; building UI open)
4. The final storm (Day 5: heavy rain, lightning, rough waves, signal fire, several wolves approaching, rescue boat silhouette in the distance)

## Scoped v2 build list (highest impact per effort; skip the rest)
1. **Dynamic lighting** (biggest win): offscreen lighting buffer ~640×360 upscaled; time-of-day ambient layer; destination-out soft radial cuts for fire/player; warm firelight via screen/lighter composite; emissive wolf eyes + embers; HUD drawn after lighting (always readable); night must keep cool ambient visibility — never pitch black.
2. **Terrain/vegetation detail + contact shadows**: seeded (deterministic) procedural variation — grass patches, soil, leaves, moss, pebbles, flowers, fallen branches, shoreline debris; trees = overlapping foliage blobs + trunk + directional highlight/shadow; rocks with light/dark faces; soft ellipse contact shadow under every entity.
3. **Unified color grading**: palette — midnight forest #172B39, pine #31574B, meadow #748E59, sand #BBA47C, ember orange #E98B3B, firelight #F4D9A0, storm ocean #446F80, danger red #A94740, interface ivory #E8E1D1. Per-time-of-day tint overlay.
4. **Weather system (interconnected, not just particles)**: types clear/overcast/fog/rain/storm with continuous intensity; rain streaks + splash rings + lightning flashes (storm); wetness stat rises in rain → warmth drains faster → exposed campfire weakens (smaller radius/flicker) → shelter protects. Fog reduces visibility radius.
5. **Day-event director** (data-driven DAY_EVENTS): D1 clear threat 0.35 · D2 fog 0.65 · D3 rain 0.80 · D4 overcast 1.00 (distant ship silhouette appears; objective: build signal beacon) · D5 storm 1.50 (more/faster wolves) · D6 dawn rescue (existing win). Sleep requires shelter/warmth/hunger OK; final night cannot be slept through.
6. **New structures**: signal beacon (wood 16, stone 8, fiber 4; big light radius + smoke column; required objective on D4–D5, boosts rescue ending), storage chest (extra storage), drying rack (food preservation, visual). Palisade only if collision cost is low — optional.
7. **Wolf AI state machine**: WANDER/TRACK/STALK/CIRCLE/ATTACK/RETREAT — wolves circle the firelight edge before rushing; fire repels (they keep out of light radius unless storm night / very hungry). Glowing eyes at night.
8. **HUD polish**: unmistakable "DAY 0X / 05" counter, objective line ("Build a signal beacon"), consistent panels (8–12px radius, ivory text), illustrated icons; crafting panel open in shots 1 and 3 only.
9. **Juice that reads in stills**: campfire embers + smoke particles, gathering debris bursts + floating "+3 Wood" text, tree shake on chop, berry bush visibly depletes, spear swing arc, wolf hit flash + knockback, building placement preview (translucent footprint, green/red validity, cost tooltip), grass sway, waves with white foam on the shoreline, footprints on sand.
10. **Code-outline wins (cheap)**: data-driven RECIPES table (name/category/cost/effects) consumed by the crafting system; named systems in code (WeatherSystem, SurvivalDirector, PredatorAI, LightingRenderer, ParticleSystem, FireAndHeatSystem, ObjectiveTracker); seeded world generation; object-pooled particles.

## Deliberately SKIP (GPT + time): seasons, skill tree, farming, boss creature, large animal roster, fishing (only if everything above is done early).

## Screenshot production
Playtest headless (existing dev/ Playwright scripts, adapt as needed): full win path, sleep path, game-over path, storm night, beacon build — zero JS errors. Capture 15–20 candidates via deterministic seed + debug capture states (legitimate achievable game states only), pick the best 4 matching the story beats above, 1280×720 JPEG. Verify legibility at 640×360 too.
