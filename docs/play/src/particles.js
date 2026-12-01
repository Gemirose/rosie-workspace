// Emberwild: the ParticleSystem. One pooled store for every spark, chip, ember,
// smoke puff, splash ring and floating label, so a busy night never allocates
// per-frame garbage: dead particles return to the pool and are handed out again.
export function createParticles() {
  return { list: [], pool: [] };
}

function obtain(sys, fields) {
  const p = sys.pool.pop() || {};
  Object.assign(p, fields);
  sys.list.push(p);
  return p;
}

// A radial burst of debris: wood chips, stone shards, leaf flecks, hit sparks.
export function burst(sys, x, y, color, n, speed) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = (speed || 90) * (0.4 + Math.random() * 0.8);
    obtain(sys, {
      kind: 'chip', x, y,
      vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30,
      life: 0.5 + Math.random() * 0.4, maxLife: 0.9,
      color, size: 2 + Math.random() * 3, text: null,
    });
  }
}

// Fire embers: small, bright, rising and flickering out.
export function ember(sys, x, y) {
  obtain(sys, {
    kind: 'ember',
    x: x + (Math.random() - 0.5) * 16, y: y - 6,
    vx: (Math.random() - 0.5) * 14, vy: -34 - Math.random() * 30,
    life: 0.7 + Math.random() * 0.7, maxLife: 1.4,
    color: Math.random() < 0.5 ? '#ffb347' : '#ff8a3c', size: 1.6 + Math.random() * 1.8, text: null,
  });
}

// Smoke: slow grey puffs that swell and drift with the wind as they climb.
export function smoke(sys, x, y, big) {
  obtain(sys, {
    kind: 'smoke',
    x: x + (Math.random() - 0.5) * 10, y: y - 14,
    vx: 7 + Math.random() * 6, vy: -26 - Math.random() * 14,
    life: 1.8 + Math.random() * 1.4, maxLife: 3.2,
    color: '#c9cdd4', size: (big ? 13 : 8) + Math.random() * 7, text: null,
  });
}

// A rain splash ring where a drop lands.
export function splash(sys, x, y) {
  obtain(sys, {
    kind: 'ring', x, y, vx: 0, vy: 0,
    life: 0.45, maxLife: 0.45, color: '#cfe4f2', size: 2, text: null,
  });
}

export function floatText(sys, x, y, text, color) {
  obtain(sys, {
    kind: 'text', x, y, vx: 0, vy: -46,
    life: 1.1, maxLife: 1.1, text, color: color || '#ffffff', size: 15,
  });
}

export function updateParticles(sys, dt) {
  const list = sys.list;
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    p.life -= dt;
    if (p.life <= 0) {
      list.splice(i, 1);
      if (sys.pool.length < 600) sys.pool.push(p);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'chip') p.vy += 60 * dt; // debris falls
    if (p.kind === 'smoke') { p.vx += 4 * dt; p.size += 7 * dt; } // smoke swells and drifts
    if (p.kind === 'ring') p.size += 26 * dt; // splash rings expand
  }
  // Hard cap so a particle storm can never eat the frame budget.
  while (list.length > 700) sys.pool.push(list.shift());
}
