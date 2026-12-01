// Emberwild: everything the eye sees. Canvas 2D, drawn fresh every frame: the island
// and its seeded detail, the creatures, the WeatherSystem's rain, fog and lightning,
// the LightingRenderer's dynamic night, and the HUD. No images, no fonts from the
// network — every pixel is drawn by this file from the one PALETTE.
import { VIEW_W, VIEW_H, WORLD_W, WORLD_H, TILE, ITEM_DEFS, RECIPES, PALETTE, DAY_EVENTS, TOTAL_NIGHTS } from './config.js';
import { clamp, lerp } from './random.js';
import { isLand, isSand, daylight, tileShade, patchNoise, isNight, fireGlow } from './world.js';
import { ObjectiveTracker } from './director.js';
import { placementCheck } from './craft.js';

// The rescue ship waits on the north-east water from Day 4 on.
const SHIP = { x: 2270, y: 250 };

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function contactShadow(ctx, sx, sy, rx, ry) {
  ctx.fillStyle = 'rgba(10,16,10,0.22)';
  ctx.beginPath();
  ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function bar(ctx, x, y, w, h, frac, fill, label, icon) {
  ctx.fillStyle = 'rgba(10,14,10,0.72)';
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = fill;
  if (frac > 0.01) {
    roundRect(ctx, x + 2, y + 2, (w - 4) * clamp(frac, 0, 1), h - 4, (h - 4) / 2);
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.ivory;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${icon} ${label}`, x + 10, y + h / 2 + 0.5);
}

// ---------------------------------------------------------------------------
// Terrain: palette-graded tiles, seeded decor, shoreline foam.
// ---------------------------------------------------------------------------
function drawTerrain(ctx, game, cam) {
  const { world } = game;
  const light = daylight(world);
  const x0 = Math.max(0, Math.floor(cam.x / TILE) - 1);
  const y0 = Math.max(0, Math.floor(cam.y / TILE) - 1);
  const x1 = Math.min(Math.ceil(WORLD_W / TILE), Math.ceil((cam.x + VIEW_W) / TILE) + 1);
  const y1 = Math.min(Math.ceil(WORLD_H / TILE), Math.ceil((cam.y + VIEW_H) / TILE) + 1);
  for (let gy = y0; gy < y1; gy++) {
    for (let gx = x0; gx < x1; gx++) {
      const px = gx * TILE - cam.x;
      const py = gy * TILE - cam.y;
      const cx = gx * TILE + TILE / 2;
      const cy = gy * TILE + TILE / 2;
      const shade = tileShade(gx, gy);
      if (isLand(cx, cy, 0)) {
        // Broad seeded patches carry the ground now — the per-tile hash only
        // whispers on top — so the grass reads as meadow, not checkerboard.
        // Worn dirt shows through on the high patches, and the spawn clearing
        // is trampled bare where feet pass all day.
        const patch = patchNoise(gx, gy);
        const shade = 0.25 * tileShade(gx, gy) + 0.75 * patch;
        let r = lerp(94, 116, shade);
        let g = lerp(108, 128, shade);
        let b = lerp(72, 88, shade);
        const dirt = Math.max(0, (patchNoise(gx + 90, gy + 90) - 0.64) / 0.36);
        const camp = Math.max(0, 1 - Math.hypot(cx - world.spawn.x, cy - world.spawn.y) / 175);
        const worn = Math.min(1, dirt * dirt * 0.85 + camp * camp * 0.9);
        if (worn > 0.02) {
          r = lerp(r, 134, worn);
          g = lerp(g, 109, worn);
          b = lerp(b, 75, worn);
        }
        ctx.fillStyle = `rgb(${Math.floor(r)},${Math.floor(g)},${Math.floor(b)})`;
        ctx.fillRect(px, py, TILE + 1, TILE + 1);
      } else if (isSand(cx, cy)) {
        const s = Math.floor(lerp(-14, 10, shade));
        ctx.fillStyle = `rgb(${187 + s},${164 + s},${124 + s})`;
        ctx.fillRect(px, py, TILE + 1, TILE + 1);
      } else {
        // Water: day-blue to storm-slate, with a slow moving sheen.
        const storm = world.weather.type === 'storm' ? world.weather.intensity : 0;
        const r = Math.floor(lerp(lerp(38, 68, storm), 16, 1 - light));
        const gg = Math.floor(lerp(lerp(104, 111, storm), 34, 1 - light));
        const b = Math.floor(lerp(lerp(152, 128, storm), 62, 1 - light));
        ctx.fillStyle = `rgb(${r},${gg},${b})`;
        ctx.fillRect(px, py, TILE + 1, TILE + 1);
        const wave = Math.sin(world.timeMs / 900 + (gx + gy) * 1.3) * 6;
        ctx.fillStyle = 'rgba(255,255,255,0.13)';
        ctx.fillRect(px, py + 10 + wave, TILE, 2);
      }
    }
  }

  // Shoreline foam: white lace where the waves break, breathing with the swell.
  ctx.strokeStyle = 'rgba(240,248,250,0.5)';
  ctx.lineWidth = 2;
  for (const f of world.foam) {
    const sx = f.x - cam.x;
    const sy = f.y - cam.y;
    if (sx < -40 || sx > VIEW_W + 40 || sy < -40 || sy > VIEW_H + 40) continue;
    const pulse = 0.55 + 0.45 * Math.sin(world.timeMs / 1100 + f.phase);
    ctx.globalAlpha = 0.28 + 0.3 * pulse;
    ctx.beginPath();
    ctx.arc(sx, sy, f.size * (0.8 + 0.25 * pulse), 0.15, Math.PI - 0.15);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Seeded ground detail: pebbles, fallen leaves, moss, branches, shells.
  for (const d of world.decor) {
    const sx = d.x - cam.x;
    const sy = d.y - cam.y;
    if (sx < -16 || sx > VIEW_W + 16 || sy < -16 || sy > VIEW_H + 16) continue;
    if (d.kind === 'pebble') {
      ctx.fillStyle = '#8d939c';
      ctx.beginPath();
      ctx.ellipse(sx, sy, d.size, d.size * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.beginPath();
      ctx.ellipse(sx - d.size * 0.25, sy - d.size * 0.2, d.size * 0.4, d.size * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.kind === 'leaf') {
      ctx.fillStyle = d.color;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.ellipse(sx, sy, d.size, d.size * 0.45, d.rot, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (d.kind === 'moss') {
      ctx.fillStyle = 'rgba(58,84,44,0.5)';
      ctx.beginPath();
      ctx.ellipse(sx, sy, d.size * 2.1, d.size * 1.2, d.rot, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.kind === 'branch') {
      ctx.strokeStyle = '#6b4a2b';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(sx - Math.cos(d.rot) * d.size * 1.6, sy - Math.sin(d.rot) * d.size * 1.6);
      ctx.lineTo(sx + Math.cos(d.rot) * d.size * 1.6, sy + Math.sin(d.rot) * d.size * 1.6);
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(d.rot + 0.7) * d.size, sy + Math.sin(d.rot + 0.7) * d.size);
      ctx.stroke();
    } else if (d.kind === 'shell') {
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.arc(sx, sy, d.size, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,100,70,0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  // Grass tufts swaying in the wind, and wildflowers.
  for (const tuft of world.tufts) {
    const sx = tuft.x - cam.x;
    const sy = tuft.y - cam.y;
    if (sx < -20 || sx > VIEW_W + 20 || sy < -20 || sy > VIEW_H + 20) continue;
    const wind = world.weather.type === 'storm' ? 5 : 2;
    const sway = Math.sin(world.timeMs / 800 + tuft.phase) * wind;
    ctx.strokeStyle = '#5d8a44';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + sway, sy - tuft.tall);
    ctx.moveTo(sx + 4, sy);
    ctx.lineTo(sx + 4 + sway, sy - tuft.tall * 0.8);
    ctx.stroke();
  }
  for (const f of world.flowers) {
    const sx = f.x - cam.x;
    const sy = f.y - cam.y;
    if (sx < -10 || sx > VIEW_W + 10 || sy < -10 || sy > VIEW_H + 10) continue;
    ctx.fillStyle = f.color;
    ctx.beginPath();
    ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rain puddles: as the ground soaks (world.wet) the low spots fill and
  // mirror the sky — pale by day, dark glass at night — and while it rains,
  // each one rings itself with slow ripples.
  if (world.wet > 0.04) {
    const light = daylight(world);
    for (const p of world.puddles) {
      const sx = p.x - cam.x;
      const sy = p.y - cam.y;
      if (sx < -80 || sx > VIEW_W + 80 || sy < -60 || sy > VIEW_H + 60) continue;
      const fill = world.wet * (0.35 + 0.65 * Math.min(1, p.r / 40));
      ctx.fillStyle = `rgba(${Math.floor(lerp(24, 148, light))},${Math.floor(lerp(34, 178, light))},${Math.floor(lerp(44, 196, light))},${0.5 * fill})`;
      ctx.beginPath();
      ctx.ellipse(sx, sy, p.r, p.r * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(230,242,248,${0.20 * fill})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      if (world.rain > 0.05) {
        for (let k = 0; k < 2; k++) {
          const ph = ((world.timeMs / 1400 + p.phase + k * 0.5) % 1);
          ctx.strokeStyle = `rgba(235,246,250,${0.34 * (1 - ph) * world.rain})`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.ellipse(sx, sy, p.r * (0.25 + 0.65 * ph), p.r * 0.42 * (0.25 + 0.65 * ph), 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }
  }

  // Footprints the player leaves in the sand, fading over seconds.
  if (game.footprints) {
    for (const fp of game.footprints) {
      const sx = fp.x - cam.x;
      const sy = fp.y - cam.y;
      if (sx < -10 || sx > VIEW_W + 10 || sy < -10 || sy > VIEW_H + 10) continue;
      ctx.fillStyle = `rgba(90,74,48,${0.3 * clamp(fp.life / 6, 0, 1)})`;
      ctx.beginPath();
      ctx.ellipse(sx, sy, 4.5, 2.6, fp.rot, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// ---------------------------------------------------------------------------
// The ship, the flora and the built camp: everything that stands on the island.
// ---------------------------------------------------------------------------
// The rescue ship: a dark silhouette on the north-east water from Day 4,
// riding the swell, one warm light burning in its cabin.
function drawShip(ctx, game, cam) {
  const { world } = game;
  if (world.day < 4) return;
  const sx = SHIP.x - cam.x;
  const sy = SHIP.y - cam.y + Math.sin(world.timeMs / 1400) * 4;
  if (sx < -160 || sx > VIEW_W + 160 || sy < -120 || sy > VIEW_H + 120) return;
  ctx.save();
  ctx.fillStyle = 'rgba(13,22,32,0.88)';
  ctx.strokeStyle = 'rgba(200,220,235,0.4)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); // hull
  ctx.moveTo(sx - 74, sy);
  ctx.lineTo(sx + 74, sy);
  ctx.lineTo(sx + 52, sy + 22);
  ctx.lineTo(sx - 52, sy + 22);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillRect(sx - 30, sy - 26, 52, 26); // superstructure
  ctx.fillRect(sx + 34, sy - 44, 6, 44); // mast
  ctx.beginPath(); // bow flag
  ctx.moveTo(sx + 40, sy - 44);
  ctx.lineTo(sx + 58, sy - 38);
  ctx.lineTo(sx + 40, sy - 32);
  ctx.closePath();
  ctx.fillStyle = PALETTE.danger;
  ctx.fill();
  // Cabin light.
  ctx.fillStyle = PALETTE.firelight;
  ctx.beginPath();
  ctx.arc(sx - 12, sy - 14, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(244,217,160,0.25)';
  ctx.beginPath();
  ctx.arc(sx - 12, sy - 14, 9, 0, Math.PI * 2);
  ctx.fill();
  // Wake: two foam lines trailing the hull, breathing with the swell.
  ctx.strokeStyle = 'rgba(240,248,250,0.4)';
  ctx.lineWidth = 2;
  for (const off of [-16, 16]) {
    ctx.beginPath();
    ctx.moveTo(sx + off * 2.6, sy + 24);
    ctx.quadraticCurveTo(sx + off * 1.6, sy + 34 + Math.sin(world.timeMs / 900 + off) * 3, sx + off * 0.7, sy + 46);
    ctx.stroke();
  }
  // Searchlight: from Day 4 the ship sweeps a slow beam across the shore,
  // hunting for a signal — in the storm shot it is the scene's second sun.
  const sweep = Math.sin(world.timeMs / 3400) * 0.85;
  const bx = sx + 37;
  const by = sy - 44;
  const ang = Math.PI * 0.72 + sweep * 0.5;
  const len = 430;
  const grad = ctx.createRadialGradient(bx, by, 0, bx, by, len);
  grad.addColorStop(0, 'rgba(255,244,200,0.30)');
  grad.addColorStop(1, 'rgba(255,244,200,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.arc(bx, by, len, ang - 0.13, ang + 0.13);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawTree(ctx, tree, cam, timeMs) {
  const sx = tree.x - cam.x;
  const sy = tree.y - cam.y;
  if (sx < -90 || sx > VIEW_W + 90 || sy < -90 || sy > VIEW_H + 90) return;
  const s = tree.size;
  const sway = Math.sin(timeMs / 1100 + tree.sway) * 3 * s;
  const shakeX = tree.shake > 0 ? Math.sin(timeMs / 38) * 4.5 * tree.shake : 0;
  const ox = sway + shakeX;
  contactShadow(ctx, sx, sy + 14, 24 * s, 7 * s);
  // Trunk with a shadow side.
  ctx.fillStyle = '#6b4a2b';
  ctx.fillRect(sx - 5 * s, sy - 6, 10 * s, 26);
  ctx.fillStyle = '#54391f';
  ctx.fillRect(sx + 1 * s, sy - 6, 4 * s, 26);
  // Canopy: layered blobs — pine-dark shade low, pine body, meadow highlight high.
  // Three seeded variants shift the tint so neighbouring trees differ; a soft
  // dark outline on the body blob unifies the silhouette against the grass.
  const TINTS = [
    [PALETTE.pineDark, PALETTE.pine, PALETTE.meadow],
    ['#274435', '#38684c', '#79a95c'],
    ['#2c4a34', '#41734f', '#8fae5f'],
  ];
  const [cDark, cBody, cHi] = TINTS[tree.variant || 0];
  const blobs = [
    [cDark, -16, -16, 18], [cDark, 16, -18, 19],
    [cBody, 0, -30, 27], [cBody, -13, -20, 17], [cBody, 14, -22, 18],
    [cHi, -4, -40, 13], [cHi, 8, -34, 10],
  ];
  for (const [color, bx, by, br] of blobs) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(sx + bx * s + ox, sy + by * s, br * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(24,42,26,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sx + ox, sy - 30 * s, 27 * s, Math.PI * 0.95, Math.PI * 1.95);
  ctx.stroke();
  // A damaged tree reads thinner: scuff marks on the trunk.
  if (tree.hitsLeft < 3) {
    ctx.strokeStyle = 'rgba(240,230,200,0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx - 4 * s, sy + 2);
    ctx.lineTo(sx + 3 * s, sy + 8);
    if (tree.hitsLeft < 2) { ctx.moveTo(sx - 3 * s, sy + 10); ctx.lineTo(sx + 4 * s, sy + 15); }
    ctx.stroke();
  }
}

function drawRock(ctx, rock, cam) {
  const sx = rock.x - cam.x;
  const sy = rock.y - cam.y;
  if (sx < -60 || sx > VIEW_W + 60 || sy < -60 || sy > VIEW_H + 60) return;
  const s = rock.size;
  contactShadow(ctx, sx, sy + 10, 24 * s, 6 * s);
  ctx.fillStyle = ['#8d939c', '#7d838c', '#9aa0a8'][rock.tone];
  ctx.beginPath();
  ctx.moveTo(sx - 22 * s, sy + 10);
  ctx.lineTo(sx - 14 * s, sy - 14 * s);
  ctx.lineTo(sx + 6 * s, sy - 20 * s);
  ctx.lineTo(sx + 22 * s, sy - 6 * s);
  ctx.lineTo(sx + 18 * s, sy + 12);
  ctx.closePath();
  ctx.fill();
  // The light-facing facet, and a shadowed base facet.
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath();
  ctx.moveTo(sx - 14 * s, sy - 14 * s);
  ctx.lineTo(sx + 6 * s, sy - 20 * s);
  ctx.lineTo(sx + 2 * s, sy - 6 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(20,26,34,0.22)';
  ctx.beginPath();
  ctx.moveTo(sx + 2 * s, sy - 6 * s);
  ctx.lineTo(sx + 22 * s, sy - 6 * s);
  ctx.lineTo(sx + 18 * s, sy + 12);
  ctx.lineTo(sx - 4 * s, sy + 10);
  ctx.closePath();
  ctx.fill();
}

function drawBush(ctx, bush, cam) {
  const sx = bush.x - cam.x;
  const sy = bush.y - cam.y;
  if (sx < -60 || sx > VIEW_W + 60 || sy < -60 || sy > VIEW_H + 60) return;
  const s = bush.size;
  contactShadow(ctx, sx, sy + 8, 20 * s, 6 * s);
  ctx.fillStyle = PALETTE.pineDark;
  ctx.beginPath();
  ctx.arc(sx - 10 * s, sy, 14 * s, 0, Math.PI * 2);
  ctx.arc(sx + 10 * s, sy, 14 * s, 0, Math.PI * 2);
  ctx.arc(sx, sy - 10 * s, 15 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.meadow;
  ctx.beginPath();
  ctx.arc(sx - 6 * s, sy - 12 * s, 9 * s, 0, Math.PI * 2);
  ctx.arc(sx + 8 * s, sy - 8 * s, 8 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7b5cff';
  for (let i = 0; i < bush.berries; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.5;
    ctx.beginPath();
    ctx.arc(sx + Math.cos(a) * 11 * s, sy + Math.sin(a) * 8 * s - 4, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFlame(ctx, sx, sy, scale, flicker) {
  const fl = flicker || 1;
  ctx.fillStyle = PALETTE.ember;
  ctx.beginPath();
  ctx.moveTo(sx, sy - 30 * scale * fl);
  ctx.quadraticCurveTo(sx + 12 * scale, sy - 8 * scale, sx, sy + 4 * scale);
  ctx.quadraticCurveTo(sx - 12 * scale, sy - 8 * scale, sx, sy - 30 * scale * fl);
  ctx.fill();
  ctx.fillStyle = PALETTE.firelight;
  ctx.beginPath();
  ctx.moveTo(sx, sy - 17 * scale * fl);
  ctx.quadraticCurveTo(sx + 7 * scale, sy - 4 * scale, sx, sy + 4 * scale);
  ctx.quadraticCurveTo(sx - 7 * scale, sy - 4 * scale, sx, sy - 17 * scale * fl);
  ctx.fill();
}

// A fire's fuel, readable at a glance: a slim gauge that drains from amber to
// red — under a fifth left it pulses and names the seconds, because "the fire
// is dying" should be something the player sees before they feel it.
function fuelGauge(ctx, sx, sy, frac) {
  const f = clamp(frac, 0, 1);
  const w = 44;
  ctx.fillStyle = 'rgba(10,14,10,0.66)';
  roundRect(ctx, sx - w / 2, sy, w, 7, 3.5);
  ctx.fill();
  ctx.fillStyle = f > 0.35 ? '#f2a94c' : '#e5484d';
  if (f > 0.02) {
    roundRect(ctx, sx - w / 2 + 1.5, sy + 1.5, (w - 3) * f, 4, 2);
    ctx.fill();
  }
}

function drawStructures(ctx, game, cam) {
  const { world } = game;
  for (const fire of world.campfires) {
    const sx = fire.x - cam.x;
    const sy = fire.y - cam.y;
    if (sx < -90 || sx > VIEW_W + 90 || sy < -90 || sy > VIEW_H + 90) continue;
    contactShadow(ctx, sx, sy + 10, 30, 8);
    ctx.fillStyle = '#8d939c';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(sx + Math.cos(a) * 20, sy + Math.sin(a) * 14, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#6b4a2b';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(sx - 14, sy + 8);
    ctx.lineTo(sx + 14, sy - 6);
    ctx.moveTo(sx + 14, sy + 8);
    ctx.lineTo(sx - 14, sy - 6);
    ctx.stroke();
    if (fire.lit) {
      const strength = fire.strength == null ? 1 : fire.strength;
      ctx.fillStyle = 'rgba(255,170,40,0.30)';
      ctx.beginPath();
      ctx.arc(sx, sy - 8, 26 * (fire.flicker || 1) * strength + 6, 0, Math.PI * 2);
      ctx.fill();
      drawFlame(ctx, sx, sy, 0.55 + 0.45 * strength, fire.flicker);
      fuelGauge(ctx, sx, sy - 52, fire.fuel / 240);
    } else {
      ctx.fillStyle = '#cfd6dd';
      ctx.font = '13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('out — press F with 2 wood', sx, sy - 30);
    }
  }
  for (const sh of world.shelters) {
    const sx = sh.x - cam.x;
    const sy = sh.y - cam.y;
    if (sx < -80 || sx > VIEW_W + 80 || sy < -80 || sy > VIEW_H + 80) continue;
    contactShadow(ctx, sx, sy + 15, 38, 9);
    ctx.fillStyle = '#b5763e';
    ctx.beginPath();
    ctx.moveTo(sx - 34, sy + 16);
    ctx.lineTo(sx, sy - 30);
    ctx.lineTo(sx + 34, sy + 16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8a5a2e';
    ctx.beginPath();
    ctx.moveTo(sx - 12, sy + 16);
    ctx.lineTo(sx, sy - 8);
    ctx.lineTo(sx + 12, sy + 16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f2e3c2';
    ctx.beginPath();
    ctx.arc(sx, sy - 34, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const sp of world.spikes) {
    const sx = sp.x - cam.x;
    const sy = sp.y - cam.y;
    if (sx < -60 || sx > VIEW_W + 60 || sy < -60 || sy > VIEW_H + 60) continue;
    contactShadow(ctx, sx, sy + 9, 22, 6);
    ctx.fillStyle = sp.armed ? '#c9a06a' : '#7a6a55';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(sx + i * 12 - 6, sy + 10);
      ctx.lineTo(sx + i * 12, sy - 16);
      ctx.lineTo(sx + i * 12 + 6, sy + 10);
      ctx.closePath();
      ctx.fill();
    }
  }
  for (const b of world.beacons) {
    const sx = b.x - cam.x;
    const sy = b.y - cam.y;
    if (sx < -110 || sx > VIEW_W + 110 || sy < -130 || sy > VIEW_H + 110) continue;
    contactShadow(ctx, sx, sy + 14, 44, 10);
    // Stone ring.
    ctx.fillStyle = '#8d939c';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(sx + Math.cos(a) * 30, sy + Math.sin(a) * 20, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    // The pyre: three tiers of crossed logs rising to a platform.
    ctx.strokeStyle = '#6b4a2b';
    ctx.lineWidth = 7;
    for (let tier = 0; tier < 3; tier++) {
      const w = 30 - tier * 7;
      const yy = sy + 8 - tier * 13;
      ctx.beginPath();
      ctx.moveTo(sx - w, yy);
      ctx.lineTo(sx + w, yy - 5);
      ctx.moveTo(sx + w, yy);
      ctx.lineTo(sx - w, yy - 5);
      ctx.stroke();
    }
    ctx.fillStyle = '#54391f';
    ctx.fillRect(sx - 20, sy - 42, 40, 6);
    if (b.lit) {
      // The beacon's flame lives and dies by its fuel: a starved signal fire
      // shrinks and gutters, a fed one towers — the storm shot's whole stakes
      // in one number the eye can read.
      const fuelFrac = clamp(b.fuel / 400, 0, 1);
      const flameScale = 1.5 * (0.45 + 0.55 * fuelFrac) * (b.strength == null ? 1 : 0.6 + 0.4 * b.strength);
      ctx.fillStyle = 'rgba(255,170,40,0.30)';
      ctx.beginPath();
      ctx.arc(sx, sy - 46, 34 * (b.flicker || 1) * (0.5 + 0.5 * fuelFrac), 0, Math.PI * 2);
      ctx.fill();
      drawFlame(ctx, sx, sy - 38, flameScale, b.flicker);
      fuelGauge(ctx, sx, sy - 96, fuelFrac);
    } else {
      ctx.fillStyle = PALETTE.ivory;
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('unlit — F + 2 wood', sx, sy - 58);
    }
  }
  for (const c of world.chests) {
    const sx = c.x - cam.x;
    const sy = c.y - cam.y;
    if (sx < -60 || sx > VIEW_W + 60 || sy < -60 || sy > VIEW_H + 60) continue;
    contactShadow(ctx, sx, sy + 12, 26, 7);
    const stored = Object.values(c.store || {}).reduce((a, n) => a + n, 0);
    ctx.fillStyle = '#8a5a2e';
    roundRect(ctx, sx - 22, sy - 8, 44, 22, 4);
    ctx.fill();
    ctx.fillStyle = '#a9743c';
    roundRect(ctx, sx - 22, sy - 16, 44, 12, 5);
    ctx.fill();
    ctx.fillStyle = '#d8c26a';
    ctx.fillRect(sx - 3, sy - 10, 6, 10);
    if (stored > 0) {
      ctx.fillStyle = PALETTE.ivory;
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`🧰 ${stored}`, sx, sy - 24);
    }
  }
  for (const r of world.racks) {
    const sx = r.x - cam.x;
    const sy = r.y - cam.y;
    if (sx < -70 || sx > VIEW_W + 70 || sy < -70 || sy > VIEW_H + 70) continue;
    contactShadow(ctx, sx, sy + 12, 30, 7);
    ctx.strokeStyle = '#6b4a2b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(sx - 24, sy + 12);
    ctx.lineTo(sx - 24, sy - 24);
    ctx.moveTo(sx + 24, sy + 12);
    ctx.lineTo(sx + 24, sy - 24);
    ctx.moveTo(sx - 26, sy - 22);
    ctx.lineTo(sx + 26, sy - 22);
    ctx.stroke();
    // Hanging strips: raw pink, dried brown.
    const strips = Math.min(5, r.meat + r.ready);
    for (let i = 0; i < strips; i++) {
      const hx = sx - 18 + i * 9;
      ctx.fillStyle = i < r.ready ? '#a9713c' : '#d96a5f';
      ctx.fillRect(hx, sy - 21, 5, 13);
    }
    if (r.meat + r.ready === 0) {
      ctx.fillStyle = 'rgba(232,225,209,0.75)';
      ctx.font = '11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('drying rack', sx, sy + 26);
    } else if (r.meat > 0) {
      // Drying progress: the rack is working, and the bar says how long is left.
      ctx.fillStyle = 'rgba(10,14,10,0.66)';
      roundRect(ctx, sx - 20, sy + 20, 40, 6, 3);
      ctx.fill();
      ctx.fillStyle = '#a9713c';
      roundRect(ctx, sx - 18.5, sy + 21.5, 37 * clamp((r.timer || 0) / 40, 0, 1), 3, 1.5);
      ctx.fill();
    }
  }
}

function drawPlayer(ctx, game, cam) {
  const player = game.player;
  const timeMs = game.world.timeMs;
  const sx = player.x - cam.x;
  const sy = player.y - cam.y;
  const bob = player.moving ? Math.sin(player.steps) * 2 : 0;
  ctx.save();
  if (player.hurtFlash > 0) ctx.globalAlpha = 0.6 + 0.4 * Math.sin(timeMs / 40);
  contactShadow(ctx, sx, sy + 18, 16, 6);
  // The spear swing reads as a bright arc in front of the player.
  if (player.swing > 0.15) {
    const reach = 62 + (player.hasSpear ? 26 : 0);
    ctx.fillStyle = `rgba(255,246,220,${0.30 * player.swing})`;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 4);
    ctx.arc(sx, sy - 4, reach, player.facing - 1.0, player.facing + 1.0);
    ctx.closePath();
    ctx.fill();
  }
  // Cloak body (a soaked cloak hangs darker).
  ctx.fillStyle = player.wetness > 55 ? '#2e4f3c' : '#3e6b4f';
  ctx.beginPath();
  ctx.moveTo(sx - 13, sy + 16);
  ctx.quadraticCurveTo(sx - 15, sy - 6 + bob, sx, sy - 12 + bob);
  ctx.quadraticCurveTo(sx + 15, sy - 6 + bob, sx + 13, sy + 16);
  ctx.closePath();
  ctx.fill();
  // Hooded head.
  ctx.fillStyle = '#f2c9a0';
  ctx.beginPath();
  ctx.arc(sx, sy - 16 + bob, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2f5a3d';
  ctx.beginPath();
  ctx.arc(sx, sy - 18 + bob, 11, Math.PI, 0);
  ctx.fill();
  // Eyes look where the player faces.
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.arc(sx + Math.cos(player.facing) * 4 - 3, sy - 16 + bob + Math.sin(player.facing) * 2, 1.8, 0, Math.PI * 2);
  ctx.arc(sx + Math.cos(player.facing) * 4 + 3, sy - 16 + bob + Math.sin(player.facing) * 2, 1.8, 0, Math.PI * 2);
  ctx.fill();
  // Breath vapour on cold nights: a small cloud leaves the hood every few
  // seconds, drifts the way the player faces and thins out — the cold is
  // visible before the warmth bar says so.
  if (isNight(game.world) || player.warmth < 45) {
    for (let k = 0; k < 2; k++) {
      const ph = ((timeMs / 2800 + k * 0.5 + 0.13) % 1);
      if (ph > 0.55) continue;
      const t = ph / 0.55;
      const bx = sx + Math.cos(player.facing) * (9 + t * 13);
      const by = sy - 14 + bob + Math.sin(player.facing) * t * 5 - t * 7;
      ctx.fillStyle = `rgba(235,244,250,${0.30 * (1 - t) * (0.4 + 0.6 * t)})`;
      ctx.beginPath();
      ctx.ellipse(bx, by, 2.5 + t * 6.5, 1.8 + t * 4.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Tool in hand: spear or axe, swung on attack.
  const swingA = player.swing > 0 ? Math.sin(player.swing * Math.PI) * 1.1 : 0;
  const ta = player.facing + swingA - 0.5;
  const hx = sx + Math.cos(ta) * 22;
  const hy = sy - 2 + bob + Math.sin(ta) * 22;
  ctx.strokeStyle = player.hasSpear ? '#cfd6dd' : '#8a5a2e';
  ctx.lineWidth = player.hasSpear ? 3 : 4;
  ctx.beginPath();
  ctx.moveTo(sx + Math.cos(ta) * 8, sy + Math.sin(ta) * 8);
  ctx.lineTo(hx, hy);
  ctx.stroke();
  if (player.hasSpear) {
    ctx.fillStyle = '#e8edf2';
    ctx.beginPath();
    ctx.moveTo(hx + Math.cos(ta) * 10, hy + Math.sin(ta) * 10);
    ctx.lineTo(hx + Math.cos(ta + 2.6) * 6, hy + Math.sin(ta + 2.6) * 6);
    ctx.lineTo(hx + Math.cos(ta - 2.6) * 6, hy + Math.sin(ta - 2.6) * 6);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = '#9aa0a8';
    ctx.beginPath();
    ctx.arc(hx, hy, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Survival state, worn where the eye already is: a small pill over the
  // player's head names what the simulation is doing to them right now —
  // sheltered, drying out, warming up — computed from the same distances and
  // meters the rules use, so the label never lies.
  let status = null;
  for (const sh of game.world.shelters) {
    if (Math.hypot(sh.x - player.x, sh.y - player.y) < 95) { status = '🏠 Sheltered'; break; }
  }
  if (!status) {
    let nearFire = false;
    for (const f of [...game.world.campfires, ...game.world.beacons]) {
      if (f.lit && Math.hypot(f.x - player.x, f.y - player.y) < 130) { nearFire = true; break; }
    }
    if (nearFire && player.wetness > 15) status = '♨️ Drying off';
    else if (nearFire && player.warmth < 55) status = '🔥 Warming up';
    else if (player.wetness > 55) status = '💧 Soaked — warmth draining';
  }
  if (status) {
    ctx.font = 'bold 11.5px system-ui, sans-serif';
    const tw = ctx.measureText(status).width + 16;
    ctx.fillStyle = 'rgba(10,14,10,0.66)';
    roundRect(ctx, sx - tw / 2, sy - 52, tw, 19, 9.5);
    ctx.fill();
    ctx.fillStyle = PALETTE.ivory;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(status, sx, sy - 42);
    ctx.textBaseline = 'alphabetic';
  }
  ctx.restore();
}

function drawWolf(ctx, wolf, cam, player) {
  const sx = wolf.x - cam.x;
  const sy = wolf.y - cam.y;
  if (sx < -70 || sx > VIEW_W + 70 || sy < -70 || sy > VIEW_H + 70) return;
  const hunting = ['track', 'stalk', 'circle', 'attack'].includes(wolf.state);
  const dir = hunting ? (player.x >= wolf.x ? 1 : -1) : (Math.cos(wolf.wanderAngle) >= 0 ? 1 : -1);
  wolf.faceDir = dir;
  ctx.save();
  if (wolf.hurtFlash > 0) ctx.globalAlpha = 0.7;
  // Posture is the wolf's body language, and it is honest: a stalking wolf
  // sinks low and flat, a circling one stays tall and patient, and an attack
  // telegraphs — the body rocks back a beat before it lunges.
  const low = wolf.state === 'stalk' || wolf.state === 'track';
  const bodyY = sy + (low ? 4 : 0) + (wolf.state === 'attack' ? -1 : 0);
  const bodyRy = low ? 10 : 13;
  const lunge = wolf.state === 'attack' ? dir * 5 : 0;
  contactShadow(ctx, sx, sy + 12, 18, 5);
  ctx.fillStyle = wolf.state === 'retreat' ? '#9aa0a8' : '#82878e';
  ctx.beginPath();
  ctx.ellipse(sx + lunge, bodyY, 24, bodyRy, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,20,24,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  if (wolf.state === 'attack') {
    // Raised hackles along the spine: the pounce is coming and the eye knows it.
    ctx.strokeStyle = '#5a5e63';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const px = sx + lunge - 14 + i * 7;
      ctx.moveTo(px, bodyY - bodyRy + 2);
      ctx.lineTo(px + 3, bodyY - bodyRy - 5);
    }
    ctx.stroke();
  }
  const hx = sx + lunge + dir * 22;
  const headY = bodyY - (low ? 1 : 4);
  ctx.beginPath();
  ctx.arc(hx, headY, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(hx - 6, headY - 8);
  ctx.lineTo(hx - 3, headY - 16);
  ctx.lineTo(hx + 1, headY - 8);
  ctx.moveTo(hx + 4, headY - 8);
  ctx.lineTo(hx + 7, headY - 16);
  ctx.lineTo(hx + 10, headY - 7);
  ctx.fill();
  ctx.fillStyle = '#54575c';
  ctx.beginPath();
  ctx.ellipse(hx + dir * 10, headY + 2, 6, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#6e7278';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(sx + lunge - dir * 22, bodyY);
  ctx.quadraticCurveTo(sx + lunge - dir * 34, bodyY - 6, sx + lunge - dir * 30, bodyY - (low ? 8 : 14));
  ctx.stroke();
  // Eyes (the emissive pass in the LightingRenderer makes them burn at night).
  ctx.fillStyle = '#ffd34d';
  ctx.beginPath();
  ctx.arc(hx + dir * 3 - 3, headY - 2, 2, 0, Math.PI * 2);
  ctx.arc(hx + dir * 3 + 4, headY - 2, 2, 0, Math.PI * 2);
  ctx.fill();
  // A landed hit flashes the whole body white for a beat.
  if (wolf.hurtFlash > 0) {
    ctx.globalAlpha = clamp(wolf.hurtFlash, 0, 1) * 0.65;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(sx + lunge, bodyY, 24, bodyRy, 0, 0, Math.PI * 2);
    ctx.arc(hx, headY, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (wolf.hp < wolf.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(sx - 20, sy - 30, 40, 5);
    ctx.fillStyle = '#e5484d';
    ctx.fillRect(sx - 19, sy - 29, 38 * (wolf.hp / wolf.maxHp), 3);
  }
  ctx.restore();
}

function drawParticles(ctx, particles, cam) {
  for (const p of particles.list) {
    const sx = p.x - cam.x;
    const sy = p.y - cam.y;
    const a = clamp(p.life / p.maxLife, 0, 1);
    if (p.kind === 'text') {
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.font = `bold ${p.size}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(p.text, sx, sy);
    } else if (p.kind === 'smoke') {
      ctx.globalAlpha = 0.16 * a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(sx, sy, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'ring') {
      ctx.globalAlpha = 0.55 * a;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(sx, sy, p.size, p.size * 0.45, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === 'ember') {
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(sx, sy, p.size * (0.6 + 0.4 * a), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(sx, sy, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------------------
// The LightingRenderer: dynamic light on a half-resolution buffer (640×360,
// upscaled smooth). Ambient darkness follows the sun and the weather; firelight
// and the player's own glow are cut out of it with destination-out; a warm
// composite pass then lays the fire-glow back over the world; finally the
// emissive pass makes wolf eyes burn through the dark. Night is a deep blue,
// never pitch black — the island always stays readable.
// ---------------------------------------------------------------------------
export const LightingRenderer = {
  buffer: null,

  effectiveDarkness(world) {
    const light = daylight(world);
    const w = world.weather;
    const cloud = w.type === 'overcast' ? 0.4 * w.intensity
      : w.type === 'rain' ? 0.5 * w.intensity
      : w.type === 'storm' ? 0.75 * w.intensity
      : w.type === 'fog' ? 0.25 * w.intensity : 0;
    let dark = (1 - light * (1 - cloud)) * 0.82;
    dark -= world.lightningT * 0.45; // a lightning flash lifts the whole scene
    return clamp(dark, 0, 0.84);
  },

  draw(ctx, game, cam) {
    const { world } = game;
    const darkness = LightingRenderer.effectiveDarkness(world);
    const foggy = world.weather.type === 'fog' ? world.weather.intensity : 0;
    if (darkness < 0.03 && foggy < 0.05) return;
    if (!LightingRenderer.buffer) {
      LightingRenderer.buffer = document.createElement('canvas');
      LightingRenderer.buffer.width = VIEW_W / 2;
      LightingRenderer.buffer.height = VIEW_H / 2;
    }
    const off = LightingRenderer.buffer;
    const octx = off.getContext('2d');
    const S = 0.5;
    octx.clearRect(0, 0, off.width, off.height);
    octx.globalCompositeOperation = 'source-over';
    octx.fillStyle = `rgba(10,18,38,${darkness})`;
    octx.fillRect(0, 0, off.width, off.height);
    octx.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r, a) => {
      const g = octx.createRadialGradient(x * S, y * S, 0, x * S, y * S, r * S);
      g.addColorStop(0, `rgba(0,0,0,${a})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      octx.fillStyle = g;
      octx.beginPath();
      octx.arc(x * S, y * S, r * S, 0, Math.PI * 2);
      octx.fill();
    };
    const p = game.player;
    const visShrink = foggy > 0 ? 1 - 0.35 * foggy : 1;
    hole(p.x - cam.x, p.y - cam.y, 165 * visShrink, 0.95);
    for (const fire of [...world.campfires, ...world.beacons]) {
      if (fire.lit) hole(fire.x - cam.x, fire.y - cam.y, fireGlow(fire), 0.97);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, 0, 0, VIEW_W, VIEW_H);

    // Warm composite: firelight laid back over the dark in its own colour.
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const fire of [...world.campfires, ...world.beacons]) {
      if (!fire.lit) continue;
      const sx = fire.x - cam.x;
      const sy = fire.y - cam.y;
      const r = fireGlow(fire) * 0.95;
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
      const strength = fire.kind === 'beacon' ? 0.34 : 0.26;
      g.addColorStop(0, `rgba(255,166,66,${strength})`);
      g.addColorStop(0.55, `rgba(233,139,59,${strength * 0.45})`);
      g.addColorStop(1, 'rgba(233,139,59,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Emissive pass: wolf shapes haunt the dark — a faint cool silhouette so the
    // pack reads as bodies, not just eyes — and the eyes themselves burn.
    if (darkness > 0.25) {
      for (const wolf of game.wolves) {
        if (wolf.hp <= 0) continue;
        const sx = wolf.x - cam.x;
        const sy = wolf.y - cam.y;
        if (sx < -40 || sx > VIEW_W + 40 || sy < -40 || sy > VIEW_H + 40) continue;
        ctx.fillStyle = 'rgba(168,180,192,0.13)';
        const low = wolf.state === 'stalk' || wolf.state === 'track';
        const dir0 = wolf.faceDir || 1;
        const lunge = wolf.state === 'attack' ? dir0 * 5 : 0;
        const bodyY = sy + (low ? 4 : 0);
        ctx.beginPath();
        ctx.ellipse(sx + lunge, bodyY, 25, low ? 10 : 13, 0, 0, Math.PI * 2);
        ctx.fill();
        const dir = wolf.faceDir || 1;
        const hx = sx + lunge + dir * 22;
        const headY = bodyY - (low ? 1 : 4);
        ctx.fillStyle = 'rgba(255,211,77,0.28)';
        ctx.beginPath();
        ctx.arc(hx + dir * 3, headY - 2, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffe27a';
        ctx.beginPath();
        ctx.arc(hx + dir * 3 - 3, headY - 2, 2.1, 0, Math.PI * 2);
        ctx.arc(hx + dir * 3 + 4, headY - 2, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  },
};

// ---------------------------------------------------------------------------
// Weather and grade overlays: colour grade by hour, rain, fog, lightning.
// ---------------------------------------------------------------------------
function drawGrade(ctx, game) {
  const { world } = game;
  const t = world.dayTime;
  let tint = null;
  if (t < 0.16) tint = 'rgba(244,217,160,0.07)'; // dawn gold
  else if (t > 0.47 && t < 0.60) tint = 'rgba(233,139,59,0.10)'; // dusk ember
  else if (isNight(world)) tint = 'rgba(23,43,57,0.10)'; // night blue
  if (tint) { ctx.fillStyle = tint; ctx.fillRect(0, 0, VIEW_W, VIEW_H); }
  if (world.weather.type === 'storm') {
    ctx.fillStyle = `rgba(68,111,128,${0.13 * world.weather.intensity})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  } else if (world.weather.type === 'overcast' || world.weather.type === 'rain') {
    ctx.fillStyle = `rgba(110,122,134,${0.07 * world.weather.intensity})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  // Vignette: the frame's edges fall off a breath, so the eye lands in the
  // middle of the scene where the story is.
  const vg = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
  vg.addColorStop(0, 'rgba(8,10,14,0)');
  vg.addColorStop(1, 'rgba(8,10,14,0.20)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function drawRain(ctx, game) {
  const rain = game.world.rain;
  if (rain < 0.05) return;
  const storm = game.world.weather.type === 'storm';
  ctx.strokeStyle = `rgba(180,200,230,${0.4 * rain})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  const n = Math.floor((storm ? 150 : 90) * rain);
  for (let i = 0; i < n; i++) {
    const x = (i * 173 + game.world.timeMs * 0.35) % (VIEW_W + 40) - 20;
    const y = (i * 97 + game.world.timeMs * 0.9) % (VIEW_H + 40) - 20;
    ctx.moveTo(x, y);
    ctx.lineTo(x - (storm ? 9 : 4), y + (storm ? 20 : 14));
  }
  ctx.stroke();
}

function drawFog(ctx, game, cam) {
  const { world } = game;
  if (world.weather.type !== 'fog') return;
  const inten = world.weather.intensity;
  const p = game.player;
  const px = p.x - cam.x;
  const py = p.y - cam.y;
  const vis = 430 - 170 * inten;
  const g = ctx.createRadialGradient(px, py, vis * 0.45, px, py, vis * 1.5);
  g.addColorStop(0, 'rgba(186,198,208,0)');
  g.addColorStop(1, `rgba(186,198,208,${0.5 * inten})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Drifting fog banks.
  ctx.fillStyle = `rgba(200,210,218,${0.10 * inten})`;
  for (let i = 0; i < 5; i++) {
    const fx = ((i * 331 + world.timeMs * 0.012 * (1 + i * 0.3)) % (VIEW_W + 300)) - 150;
    const fy = 120 + i * 120 + Math.sin(world.timeMs / 2600 + i * 2.1) * 26;
    ctx.beginPath();
    ctx.ellipse(fx, fy, 190, 42, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawLightning(ctx, game) {
  const t = game.world.lightningT;
  if (t <= 0.02) return;
  ctx.fillStyle = `rgba(235,242,255,${0.30 * t})`;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function drawPlacementGhost(ctx, game, cam) {
  if (!game.placing) return;
  const recipe = RECIPES.find((r) => r.id === game.placing);
  if (!recipe) return;
  const mx = game.input.mouseX + cam.x;
  const my = game.input.mouseY + cam.y;
  const check = placementCheck(game, game.placing, mx, my);
  const radius = game.placing === 'beacon' ? 46 : game.placing === 'shelter' ? 40 : 34;
  const sx = mx - cam.x;
  const sy = my - cam.y;
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = check.ok ? 'rgba(110,220,110,0.35)' : 'rgba(220,80,80,0.35)';
  ctx.beginPath();
  ctx.arc(sx, sy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = check.ok ? '#7be07b' : '#ff7b7b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sx, sy, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const cost = Object.entries(recipe.cost).map(([k, n]) => `${n}${ITEM_DEFS[k].icon}`).join(' ');
  ctx.fillText(`${recipe.icon} ${recipe.name} — ${cost}`, sx, sy - radius - 16);
  // The ghost shows its own shape, not just a disc: the recipe's icon stands
  // in the middle at building size, so the shot reads "under construction".
  ctx.globalAlpha = 0.85;
  ctx.font = `${Math.floor(radius * 1.05)}px system-ui, sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.fillText(recipe.icon, sx, sy + 2);
  ctx.textBaseline = 'alphabetic';
  ctx.globalAlpha = 0.9;
  if (!check.ok) {
    ctx.fillStyle = '#ff9a9a';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText(check.why, sx, sy + radius + 18);
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// HUD: ivory panels, an unmistakable DAY counter, weather, the objective.
// ---------------------------------------------------------------------------
const WEATHER_LABEL = {
  clear: ['☀️', 'Clear'], overcast: ['☁️', 'Overcast'], fog: ['☁', 'Fog'],
  rain: ['🌧️', 'Rain'], storm: ['⛈️', 'STORM'],
};

export function drawHUD(ctx, game) {
  const { player, world } = game;
  const ev = DAY_EVENTS[Math.min(world.day, TOTAL_NIGHTS)] || DAY_EVENTS[1];
  const [wIcon, wLabel] = WEATHER_LABEL[world.weather.type] || WEATHER_LABEL.clear;

  // Top-left panel: the day counter, the clock, the weather, the day's title.
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, 12, 12, 322, 92, 12);
  ctx.fill();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.ivory;
  ctx.font = 'bold 25px system-ui, sans-serif';
  ctx.fillText(`DAY ${String(Math.min(world.day, TOTAL_NIGHTS)).padStart(2, '0')} / 0${TOTAL_NIGHTS}`, 24, 36);
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  const clock = `${String(Math.floor(6 + world.dayTime * 18) % 24).padStart(2, '0')}:${String(Math.floor(((6 + world.dayTime * 18) % 1) * 60)).padStart(2, '0')}`;
  ctx.fillText(`${wIcon} ${wLabel} · ${clock}`, 24, 64);
  ctx.fillStyle = PALETTE.ember;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(isNight(world) ? `🌙 Night — ${ev.title}` : `☀️ Day — ${ev.title}`, 24, 88);
  // Day-progress ring at the panel's corner: the sun (or moon) rides the
  // dial and the arc fills as the day burns down toward the night.
  const ringX = 302;
  const ringY = 34;
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(ringX, ringY, 14, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = isNight(world) ? '#a8c8ff' : '#ffd94d';
  ctx.beginPath();
  ctx.arc(ringX, ringY, 14, -Math.PI / 2, -Math.PI / 2 + world.dayTime * Math.PI * 2);
  ctx.stroke();
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(isNight(world) ? '🌙' : '☀️', ringX, ringY + 1);
  ctx.textAlign = 'left';

  // Vital bars under the clock panel.
  let by = 114;
  bar(ctx, 12, by, 300, 24, player.hp / 100, '#e5484d', `${Math.ceil(player.hp)} / 100`, '❤️'); by += 30;
  bar(ctx, 12, by, 300, 24, player.hunger / 100, '#f2a94c', `${Math.ceil(player.hunger)} / 100`, '🍖'); by += 30;
  bar(ctx, 12, by, 300, 24, player.warmth / 100, '#4da3ff', `${Math.ceil(player.warmth)} / 100`, '🔥'); by += 30;
  if (player.wetness > 4) {
    bar(ctx, 12, by, 300, 24, player.wetness / 100, '#57b7d6', `Wet ${Math.ceil(player.wetness)}% — dry by a fire`, '💧');
    by += 30;
  }
  if (player.hunger <= 25) {
    ctx.fillStyle = '#ffb020';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('⚠️ Hungry! Eat berries (B) or cooked meat', 16, by + 8);
    by += 22;
  }
  if (isNight(world) && player.warmth <= 30) {
    ctx.fillStyle = '#7ab8ff';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('🥶 Cold! Get near a campfire', 16, by + 8);
    by += 22;
  }

  // Objective line, top-center, from the ObjectiveTracker.
  const obj = ObjectiveTracker.current(game);
  ctx.font = 'bold 15px system-ui, sans-serif';
  const objW = ctx.measureText(obj).width + 30;
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, (VIEW_W - objW) / 2, 12, objW, 32, 16);
  ctx.fill();
  ctx.fillStyle = PALETTE.ivory;
  ctx.textAlign = 'center';
  ctx.fillText(obj, VIEW_W / 2, 29);
  // The director's dawn note lingers under the objective.
  if (game.subToast && game.subToast.life > 0) {
    const note = game.subToast.text;
    ctx.font = '13px system-ui, sans-serif';
    const nw = ctx.measureText(note).width + 26;
    ctx.globalAlpha = clamp(game.subToast.life / 1.5, 0, 1);
    ctx.fillStyle = 'rgba(8,12,8,0.6)';
    roundRect(ctx, (VIEW_W - nw) / 2, 50, nw, 26, 13);
    ctx.fill();
    ctx.fillStyle = '#e8e8e8';
    ctx.fillText(note, VIEW_W / 2, 64);
    ctx.globalAlpha = 1;
  }

  // Craft panel, right side — one row per data-driven recipe.
  const panelX = VIEW_W - 218;
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, panelX, 12, 206, 34 + RECIPES.length * 48, 12);
  ctx.fill();
  ctx.fillStyle = PALETTE.ivory;
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('🛠️ Craft & Build', panelX + 12, 30);
  game.craftButtons = [];
  RECIPES.forEach((recipe, i) => {
    const y = 46 + i * 48;
    const can = game.canCraft(recipe);
    ctx.fillStyle = can.ok ? 'rgba(120,190,90,0.9)' : 'rgba(90,90,90,0.75)';
    roundRect(ctx, panelX + 8, y, 190, 40, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(`${recipe.icon} ${recipe.name}  [${i + 1}]`, panelX + 16, y + 14);
    ctx.font = '11.5px system-ui, sans-serif';
    ctx.fillStyle = '#e8e8e8';
    const cost = Object.entries(recipe.cost).map(([k, n]) => `${n} ${ITEM_DEFS[k].icon}`).join(' ');
    ctx.fillText(`${cost} — ${recipe.hint}`, panelX + 16, y + 30);
    game.craftButtons.push({ x: panelX + 8, y, w: 190, h: 40, id: recipe.id });
  });

  // Inventory hotbar, bottom-center.
  const items = ['wood', 'stone', 'berry', 'fiber', 'meat', 'cooked'];
  const slotW = 86;
  const barW = items.length * slotW + (items.length - 1) * 6;
  const barX = (VIEW_W - barW) / 2;
  const barY = VIEW_H - 64;
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, barX - 10, barY - 26, barW + 20, 84, 12);
  ctx.fill();
  ctx.fillStyle = PALETTE.ivory;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('🎒 Inventory — B eat · F use / light / sleep · E gather · Click chop / attack', VIEW_W / 2, barY - 12);
  items.forEach((key, i) => {
    const x = barX + i * (slotW + 6);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    roundRect(ctx, x, barY, slotW, 46, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    roundRect(ctx, x, barY, slotW, 46, 8);
    ctx.stroke();
    const def = ITEM_DEFS[key];
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(def.icon, x + 18, barY + 25);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`×${player.inv[key] || 0}`, x + 42, barY + 26);
    ctx.fillStyle = '#d8d8d8';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(def.name, x + 6, barY + 40);
    ctx.textAlign = 'center';
  });
  if (player.hasSpear) {
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('🔱', barX + barW + 26, barY + 25);
    ctx.fillStyle = '#d8d8d8';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText('Spear', barX + barW + 26, barY + 40);
  }

  // Toasts.
  ctx.textAlign = 'center';
  ctx.font = '14px system-ui, sans-serif';
  game.toasts.forEach((toast, i) => {
    const a = clamp(toast.life / 1.2, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(8,12,8,0.75)';
    const w = ctx.measureText(toast.text).width + 24;
    roundRect(ctx, (VIEW_W - w) / 2, VIEW_H - 150 - i * 30, w, 24, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(toast.text, VIEW_W / 2, VIEW_H - 137 - i * 30);
    ctx.globalAlpha = 1;
  });

  // Minimap, bottom-left.
  const mw = 150;
  const mh = 104;
  const mx = 12;
  const my = VIEW_H - mh - 12;
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, mx, my, mw, mh, 10);
  ctx.fill();
  const sx = mw / WORLD_W;
  const sy = mh / WORLD_H;
  ctx.fillStyle = '#4a7a3a';
  ctx.beginPath();
  ctx.ellipse(mx + mw / 2, my + mh / 2, (mw / 2 - 8) * 0.96, (mh / 2 - 8) * 0.96, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const fire of world.campfires) {
    if (!fire.lit) continue;
    ctx.fillStyle = '#ff9a2a';
    ctx.beginPath();
    ctx.arc(mx + fire.x * sx, my + fire.y * sy, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const b of world.beacons) {
    ctx.fillStyle = b.lit ? '#ffb347' : '#c9b18a';
    ctx.fillRect(mx + b.x * sx - 2.5, my + b.y * sy - 2.5, 5, 5);
  }
  for (const wolf of game.wolves) {
    if (wolf.hp <= 0) continue;
    ctx.fillStyle = '#ff5a5a';
    ctx.beginPath();
    ctx.arc(mx + wolf.x * sx, my + wolf.y * sy, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(mx + player.x * sx, my + player.y * sy, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('🗺️ Map', mx + 6, my + 13);
}

export function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(6,10,20,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('🔥 EMBERWILD', VIEW_W / 2, 150);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('Five nights. One island. No second chances.', VIEW_W / 2, 196);
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = '#e8e8e8';
  const lines = [
    '🌲 Chop trees · ⛏️ Mine stone · 🫐 Pick berries · 🌿 Gather fiber',
    '🛠️ Raise a campfire, a shelter, a chest and a drying rack',
    '🌦️ Weather turns: fog, rain that soaks you, a final storm',
    '🐺 At night the pack circles your firelight. Stay warm, stay fed.',
    '🗼 On Day 4 a ship passes — light a signal beacon and go home.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 246 + i * 29));
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText('WASD move · Mouse aim · Click chop / attack · E gather · F use / light / sleep', VIEW_W / 2, 428);
  ctx.fillText('B eat · 1–9 craft · M mute · Esc pause', VIEW_W / 2, 456);
  const pulse = 0.7 + 0.3 * Math.sin(game.world.timeMs / 300);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('▶ Click anywhere to start', VIEW_W / 2, 524);
  ctx.globalAlpha = 1;
  void game;
}

export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(6,10,20,0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText('⏸ Paused', VIEW_W / 2, VIEW_H / 2 - 10);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('Esc or click to keep playing', VIEW_W / 2, VIEW_H / 2 + 30);
}

export function drawEnd(ctx, game) {
  ctx.fillStyle = game.won ? 'rgba(10,26,14,0.72)' : 'rgba(20,6,8,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = game.won ? '#ffd94d' : '#ff8a8a';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.fillText(game.won ? '🎉 RESCUED!' : '💀 You did not survive', VIEW_W / 2, 190);
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px system-ui, sans-serif';
  const p = game.player;
  const stats = [
    `You survived ${game.world.day - 1} day${game.world.day - 1 === 1 ? '' : 's'} on Emberwild`,
    `🐺 Wolves defeated: ${p.wolvesSlain}   🌲 Gathered: ${p.gathered}   🛠️ Built: ${p.built}   🍗 Eaten: ${p.ate}`,
    game.won
      ? (game.beaconLit ? 'The boat saw your signal fire and took you home. 🔥' : 'The boat spotted your camp at dawn and took you home.')
      : 'The island keeps your campfire burning without you.',
  ];
  stats.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 250 + i * 34));
  const pulse = 0.7 + 0.3 * Math.sin(game.world.timeMs / 300);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('Press R or click to play again', VIEW_W / 2, 420);
  ctx.globalAlpha = 1;
}

export function drawWorld(ctx, game, cam) {
  drawTerrain(ctx, game, cam);
  drawShip(ctx, game, cam);
  drawStructures(ctx, game, cam);
  for (const tree of game.world.trees) if (tree.hitsLeft > 0) drawTree(ctx, tree, cam, game.world.timeMs);
  for (const rock of game.world.rocks) if (rock.hitsLeft > 0) drawRock(ctx, rock, cam);
  for (const bush of game.world.bushes) drawBush(ctx, bush, cam);
  for (const wolf of game.wolves) if (wolf.hp > 0) drawWolf(ctx, wolf, cam, game.player);
  drawPlayer(ctx, game, cam);
  drawGrade(ctx, game);
  LightingRenderer.draw(ctx, game, cam);
  drawParticles(ctx, game.particles, cam);
  drawPlacementGhost(ctx, game, cam);
  drawRain(ctx, game);
  drawFog(ctx, game, cam);
  drawLightning(ctx, game);
}
