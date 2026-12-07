// src/main.ts
import * as THREE14 from "three";
import * as RAPIER3 from "@dimforge/rapier3d-compat";

// src/config.ts
var CONFIG = {
  /* ───────── 画质分档 ───────── */
  tiers: {
    high: { label: "\u9AD8", dprMax: 2, antialias: true, shadows: true, shadowMap: 2048, shadowExtent: 90, dust: 2600, bits: 460, activeBodies: 400, maxSubSteps: 4, playerLight: true, viewDist: 760, envMap: true, patches: true, props: true, proxyDist: 1100 },
    mid: { label: "\u4E2D", dprMax: 1.5, antialias: false, shadows: true, shadowMap: 1024, shadowExtent: 70, dust: 1400, bits: 240, activeBodies: 280, maxSubSteps: 3, playerLight: true, viewDist: 560, envMap: true, patches: true, props: true, proxyDist: 800 },
    low: { label: "\u4F4E", dprMax: 1, antialias: false, shadows: false, shadowMap: 0, shadowExtent: 50, dust: 650, bits: 100, activeBodies: 160, maxSubSteps: 2, playerLight: false, viewDist: 380, envMap: false, patches: true, props: false, proxyDist: 520 }
  },
  quality: {
    initial: "auto",
    desktopDefault: "high",
    mobileDefault: "mid",
    lowEndDefault: "low",
    autoDown: true,
    downFps: 38,
    windowSec: 2,
    strikes: 2,
    graceSec: 6,
    /** 动态分辨率：在档位之内再微调 DPR（0.65~1.0 倍），比直接降档平滑 */
    dynRes: { enabled: true, min: 0.65, step: 0.05, downMs: 24, upMs: 15, evalSec: 1 }
  },
  /* ───────── 模拟 ───────── */
  sim: { dt: 1 / 60, gravity: -9.81, solverIterations: 8, settleSeconds: 1, collapseTimeout: 45 },
  /* ───────── 求解器 ───────── */
  solver: { designSF: 2.2, rStable: 0.8, uWarn: 0.7, uCreep: 0.9, crushHold: 0.35 },
  /* ───────── 桥接层 ───────── */
  bridge: {
    crushDrop: 0.25,
    omegaBase: 0.05,
    omegaK: 4,
    omegaMax: 0.4,
    cell: 6,
    toughK: [6, 4, 2.5],
    eventThreshK: 1.5,
    impactK: 2e-3,
    impactMinForce: 2e5,
    scatter: 2.5
  },
  /* ───────── 建筑通用参数；各原型在 archetypes 里覆盖 ───────── */
  building: {
    stories: 8,
    nx: 5,
    nz: 4,
    bay: 6,
    storyH: 3.6,
    slabT: 0.3,
    colSize: 0.7,
    wallT: 0.3,
    sillH: 1,
    headerH: 0.9,
    doorBays: [1, 2],
    density: {
      concrete: 2500,
      wall: 1800,
      glass: 25
      /* kg/m² */
    },
    hp: { column: 3e3, slab: 6e3, wall: 450, core: 5e3, pane: 45, light: 40 },
    preDamagedLines: [0],
    preDamagedHp: 0.4,
    style: "brick",
    coreCell: [2, 1]
    // 核心筒所在的开间格（bx, bz）
  },
  /** 可激活（可拆）建筑原型。新增原型 = 在这里加一项 + layout.ts 里已有的参数化生成器 */
  archetypes: {
    oldtown8: { name: "\u8001\u57CE 8 \u5C42\u7816\u6DF7\u697C", stories: 8, storyH: 3.6, style: "brick", preDamagedLines: [0] },
    tower14: { name: "CBD 14 \u5C42\u73BB\u7483\u5854", stories: 14, storyH: 3.8, style: "curtain", preDamagedLines: [0, 4] }
  },
  /* ───────── 开放世界（海岛） ───────── */
  world: {
    seed: 20260,
    seaLevel: -1.6,
    island: { cx: 20, cz: -120, rx: 640, rz: 520 },
    plateau: { x0: -300, x1: 300, z0: -400, z1: 170, blend: 90 },
    // CBD 台地：y=0 的平地，物理地面也是它
    grid: { pitch: 110, street: 18, blockHalf: 46 },
    // 街区间距 / 路宽 / 街区半宽
    terrain: { chunk: 96, res: [36, 18, 8], lodDist: [170, 360], perFrame: 1, skirt: 4 },
    lod: { dormantIn: 300, dormantOut: 380, interactRange: 36, maxActive: 99 },
    spawn: { x: 0, z: 34 },
    waterTexRes: 512,
    bounds: 760,
    wadeDepth: 1,
    // 比海平面再深多少就走不进去
    maxSlope: 1
    // 可攀爬坡度（高度/水平距离）
  },
  /* ───────── 电梯（真实逻辑） ───────── */
  elevator: {
    speed: 2.6,
    accel: 1.15,
    doorTime: 1.2,
    dwell: 3.4,
    levelTol: 0.015,
    hw: 1.15,
    hd: 1.3,
    wallT: 0.25,
    // 井道内半宽/半深、井壁厚
    doorW: 1.1,
    cabinHW: 0.95,
    cabinHD: 1.05,
    cabinH: 2.3,
    pit: 1.2
  },
  /** 扶梯：沿斜面速度（米/秒）；站在上面的玩家被带着走 */
  escalator: { speed: 0.55, width: 1.1, rise: 3.8, run: 6.6, steps: 30 },
  /* ───────── 工具 ───────── */
  tools: {
    reach: 5,
    hammerDamage: 1250,
    hammerCooldown: 0.38,
    maxCharges: 16,
    chargeRadius: 3.6,
    chargeEnergy: 5200,
    delays: [0, 0.4, 0.8, 1.2, 2],
    holdToDetonate: 0.7,
    requireSafeDistance: false,
    safeMargin: 7
  },
  /* ───────── 玩家 / 相机 ───────── */
  player: { eye: 1.65, radius: 0.32, walk: 3.4, sprint: 5.8, accel: 16, step: 0.45, evacSeconds: 1.4 },
  camera: { fovLandscape: 68, fovPortrait: 84, near: 0.08, far: 2200 },
  /* ───────── 输入 ───────── */
  input: { lookSensTouch: 42e-4, lookSensMouse: 22e-4, joyRadius: 58, joyDead: 0.1, joySprintAt: 0.92, touchLeftFrac: 0.45, pitchLimit: 1.45 },
  /* ───────── 视觉 ───────── */
  look: {
    exposure: 1,
    sunIntensity: 3,
    hemiIntensity: 0.55,
    envIntensity: 1,
    fogDensity: 42e-4,
    moodDecaySec: 9,
    shakeDecay: 3.2,
    dustWave: true
  },
  perf: { window: 600, panelHz: 4 }
};

// src/structure-solver.ts
var G = 9.81;
var isSupport = (k) => k === 0 /* Column */ || k === 1 /* Wall */ || k === 2 /* Core */;
var hasCollider = (k) => k !== 5 /* Facade */ && k !== 6 /* Fixture */;
function makeConfig(designSF = 3.33, o = {}) {
  const rFail = 1 / designSF;
  return {
    designSF,
    rFail,
    rStable: rFail * 2.17,
    // designSF=3.33 时即 0.30 / 0.65
    uWarn: 0.7,
    minHullMargin: 0,
    damageCapLoss: 0.6,
    damageStiffLoss: 0.7,
    uCreep: 0.9,
    overloadRate: 1.2,
    recoverRate: 0.4,
    softenRate: 0.8,
    minSoft: 0.25,
    crushHold: 0.3,
    slabMin: 0.35,
    budgetMs: 2.5,
    dirtyBelowFrac: 0.05,
    ...o
  };
}
var DEFAULT_CFG = makeConfig();
function newStory(level) {
  return {
    level,
    y0: Infinity,
    y1: -Infinity,
    supports: [],
    carried: [],
    m: 0,
    mx: 0,
    mz: 0,
    slabM0: 0,
    slabM: 0,
    status: 0 /* Stable */,
    ratio: 1,
    margin: Infinity,
    maxUtil: 0,
    crushHold: 0,
    dtAccum: 0,
    lastVisit: 0,
    inQueue: false,
    detached: false,
    hasOverload: false,
    lastEmitUtil: 0
  };
}
var BuildingGraph = class {
  n;
  // 静态（生成时一次写入；联机时双方用同一 seed 生成，不需要传输）
  kind;
  story;
  pos;
  // xyz × n
  half;
  // xyz × n
  mass;
  cap0;
  hp0;
  // 动态
  hp;
  state;
  soft;
  // 刚度软化 minSoft..1（只降不升，相当于塑性屈服）
  overload;
  // 0..1，到 1 构件压溃
  load;
  // 最近一次求解得到的轴力（N），给结构透视着色
  block;
  // 所属刚体块 id，-1 = 仍在结构上
  stories = [];
  constructor(specs, storyCount) {
    const n = specs.length;
    this.n = n;
    this.kind = new Uint8Array(n);
    this.story = new Uint8Array(n);
    this.pos = new Float32Array(3 * n);
    this.half = new Float32Array(3 * n);
    this.mass = new Float32Array(n);
    this.cap0 = new Float32Array(n);
    this.hp0 = new Float32Array(n);
    this.hp = new Float32Array(n);
    this.state = new Uint8Array(n);
    this.soft = new Float32Array(n).fill(1);
    this.overload = new Float32Array(n);
    this.load = new Float32Array(n);
    this.block = new Int32Array(n).fill(-1);
    for (let k = 0; k < storyCount; k++) this.stories.push(newStory(k));
    specs.forEach((s, i) => {
      this.kind[i] = s.kind;
      this.story[i] = s.story;
      this.pos.set([s.x, s.y, s.z], 3 * i);
      this.half.set([s.hx, s.hy, s.hz], 3 * i);
      this.mass[i] = s.mass;
      this.hp0[i] = s.hp;
      this.hp[i] = s.hp;
      this.cap0[i] = s.cap ?? 4 * s.hx * s.hz;
      const st = this.stories[s.story];
      (isSupport(s.kind) ? st.supports : st.carried).push(i);
      st.y0 = Math.min(st.y0, s.y - s.hy);
      st.y1 = Math.max(st.y1, s.y + s.hy);
      st.m += s.mass;
      st.mx += s.mass * s.x;
      st.mz += s.mass * s.z;
      if (s.kind === 4 /* Slab */) {
        st.slabM0 += s.mass;
        st.slabM += s.mass;
      }
    });
  }
  damage(i) {
    return 1 - this.hp[i] / this.hp0[i];
  }
  /** 节点离开结构（压溃/脱离）时从层聚合里扣除；sign=-1 */
  aggAdd(i, sign) {
    const st = this.stories[this.story[i]];
    const m = this.mass[i] * sign;
    st.m += m;
    st.mx += m * this.pos[3 * i];
    st.mz += m * this.pos[3 * i + 2];
    if (this.kind[i] === 4 /* Slab */) st.slabM += m;
  }
};
var Scratch = class {
  fx = new Float64Array(0);
  fz = new Float64Array(0);
  fw = new Float64Array(0);
  fl = new Float64Array(0);
  fo = new Int32Array(0);
  fa = new Uint8Array(0);
  idx = new Int32Array(0);
  hull = new Int32Array(0);
  ensure(n) {
    if (this.fx.length >= n) return;
    const c = Math.max(n, 256);
    this.fx = new Float64Array(c);
    this.fz = new Float64Array(c);
    this.fw = new Float64Array(c);
    this.fl = new Float64Array(c);
    this.fo = new Int32Array(c);
    this.fa = new Uint8Array(c);
    this.idx = new Int32Array(c);
    this.hull = new Int32Array(2 * c + 2);
  }
};
function convexHull(sc, n) {
  const { fx: fx2, fz, idx, hull } = sc;
  for (let i = 0; i < n; i++) idx[i] = i;
  idx.subarray(0, n).sort((a, b) => fx2[a] - fx2[b] || fz[a] - fz[b]);
  const cross2 = (o, a, b) => (fx2[a] - fx2[o]) * (fz[b] - fz[o]) - (fz[a] - fz[o]) * (fx2[b] - fx2[o]);
  let k = 0;
  for (let i = 0; i < n; i++) {
    while (k >= 2 && cross2(hull[k - 2], hull[k - 1], idx[i]) <= 0) k--;
    hull[k++] = idx[i];
  }
  for (let i = n - 2, t = k + 1; i >= 0; i--) {
    while (k >= t && cross2(hull[k - 2], hull[k - 1], idx[i]) <= 0) k--;
    hull[k++] = idx[i];
  }
  return k - 1;
}
var newResult = () => ({ ratio: 1, maxUtil: 0, margin: Infinity, mode: 0 /* None */, tx: 0, tz: 0, px: 0, pz: 0, cx: 0, cz: 0 });
function hullMargin(sc, k, cx, cz, out) {
  const { fx: fx2, fz, hull } = sc;
  let best = Infinity;
  for (let e = 0; e < k; e++) {
    const a = hull[e], b = hull[(e + 1) % k];
    const ex = fx2[b] - fx2[a], ez = fz[b] - fz[a];
    const len = Math.hypot(ex, ez) || 1e-9;
    const d = (ex * (cz - fz[a]) - ez * (cx - fx2[a])) / len;
    if (d < best) {
      best = d;
      out.tx = ez / len;
      out.tz = -ex / len;
      const t = Math.max(0, Math.min(1, ((cx - fx2[a]) * ex + (cz - fz[a]) * ez) / (len * len)));
      out.px = fx2[a] + t * ex;
      out.pz = fz[a] + t * ez;
    }
  }
  out.margin = best;
}
var capEff = (g, i, cfg) => g.cap0[i] * (1 - cfg.damageCapLoss * g.damage(i));
function solveStory(g, s, W2, Wx, Wz, cfg, sc, out) {
  const st = g.stories[s];
  out.mode = 0 /* None */;
  out.maxUtil = 0;
  out.margin = Infinity;
  out.ratio = 1;
  out.tx = out.tz = out.px = out.pz = 0;
  if (W2 <= 1) return;
  const cx = Wx / W2, cz = Wz / W2;
  out.cx = cx;
  out.cz = cz;
  sc.ensure(4 * st.supports.length);
  let nf = 0, capSum = 0;
  for (const i of st.supports) {
    if (g.state[i] > 1 /* Overloaded */) continue;
    const d = g.damage(i);
    capSum += capEff(g, i, cfg);
    const w = 0.25 * g.cap0[i] * g.soft[i] * (1 - cfg.damageStiffLoss * d);
    const px = g.pos[3 * i], pz = g.pos[3 * i + 2], hx = g.half[3 * i], hz = g.half[3 * i + 2];
    for (let c = 0; c < 4; c++) {
      sc.fx[nf] = px + (c & 1 ? hx : -hx);
      sc.fz[nf] = pz + (c & 2 ? hz : -hz);
      sc.fw[nf] = w;
      sc.fo[nf] = i;
      sc.fa[nf] = 1;
      nf++;
    }
  }
  for (const i of st.supports) g.load[i] = 0;
  if (nf === 0) {
    out.ratio = 0;
    out.mode = 1 /* Crush */;
    return;
  }
  out.ratio = capSum / W2 / cfg.designSF;
  const hk = convexHull(sc, nf);
  hullMargin(sc, hk, cx, cz, out);
  if (out.margin < cfg.minHullMargin) {
    out.mode = 2 /* Overturn */;
    return;
  }
  let active = nf, ok = false;
  for (let it = 0; it < 4 && active >= 3; it++) {
    let K = 0, Sx = 0, Sz = 0;
    for (let j = 0; j < nf; j++) if (sc.fa[j]) {
      K += sc.fw[j];
      Sx += sc.fw[j] * sc.fx[j];
      Sz += sc.fw[j] * sc.fz[j];
    }
    if (K <= 0) break;
    const xc = Sx / K, zc = Sz / K;
    let Ixx = 0, Izz = 0, Ixz = 0;
    for (let j = 0; j < nf; j++) if (sc.fa[j]) {
      const dx = sc.fx[j] - xc, dz = sc.fz[j] - zc, w = sc.fw[j];
      Ixx += w * dx * dx;
      Izz += w * dz * dz;
      Ixz += w * dx * dz;
    }
    const det = Ixx * Izz - Ixz * Ixz;
    if (!(Ixx * Izz > 0) || !(det > 1e-9 * Ixx * Izz)) break;
    const mxp = W2 * (cx - xc), mzp = W2 * (cz - zc);
    const a = W2 / K;
    const b = (mxp * Izz - mzp * Ixz) / det;
    const c = (mzp * Ixx - mxp * Ixz) / det;
    let tension = 0;
    const tol = -1e-4 * (W2 / active);
    for (let j = 0; j < nf; j++) if (sc.fa[j]) {
      const f = sc.fw[j] * (a + b * (sc.fx[j] - xc) + c * (sc.fz[j] - zc));
      sc.fl[j] = f;
      if (f < tol) {
        sc.fa[j] = 0;
        tension++;
      }
    }
    if (tension === 0) {
      ok = true;
      break;
    }
    active -= tension;
  }
  if (!ok) {
    out.mode = 2 /* Overturn */;
    return;
  }
  for (let j = 0; j < nf; j++) if (sc.fa[j] && sc.fl[j] > 0) g.load[sc.fo[j]] += sc.fl[j];
  for (const i of st.supports) {
    if (g.state[i] > 1 /* Overloaded */) continue;
    const u = g.load[i] / Math.max(1, capEff(g, i, cfg));
    if (u > out.maxUtil) out.maxUtil = u;
  }
  if (st.slabM0 > 0 && st.slabM / st.slabM0 < cfg.slabMin) out.mode = 3 /* SlabPunch */;
}
function calibrate(g, cfg = DEFAULT_CFG) {
  const sc = new Scratch(), res = newResult(), S = g.stories.length;
  const suf = new Float64Array(3 * (S + 1));
  for (let k = S - 1; k >= 0; k--) {
    const st = g.stories[k];
    suf[3 * k] = suf[3 * k + 3] + st.m;
    suf[3 * k + 1] = suf[3 * k + 4] + st.mx;
    suf[3 * k + 2] = suf[3 * k + 5] + st.mz;
  }
  for (let s = 0; s < S; s++) {
    solveStory(g, s, suf[3 * s] * G, suf[3 * s + 1] * G, suf[3 * s + 2] * G, cfg, sc, res);
    for (const i of g.stories[s].supports) g.cap0[i] = Math.max(1, g.load[i] * cfg.designSF);
  }
}
var StructureSolver = class {
  constructor(g, cfg = DEFAULT_CFG) {
    this.g = g;
    this.cfg = cfg;
    const S = g.stories.length;
    this.sufM = new Float64Array(S + 1);
    this.sufMx = new Float64Array(S + 1);
    this.sufMz = new Float64Array(S + 1);
    this.refreshSuffix();
  }
  sc = new Scratch();
  res = newResult();
  queue = [];
  events = [];
  sufM;
  sufMx;
  sufMz;
  aggDirty = true;
  tick = 0;
  /* ---- 对外：伤害入口（工具层调用，只在房主执行） ---- */
  markDirty(s) {
    const st = this.g.stories[s];
    if (!st.inQueue && !st.detached && st.status !== 2 /* Failed */) {
      st.inQueue = true;
      this.queue.push(s);
    }
  }
  applyDamage(i, dmg) {
    const g = this.g;
    if (g.state[i] > 1 /* Overloaded */ || dmg <= 0) return;
    g.hp[i] -= dmg;
    if (g.hp[i] <= 0) this.destroyNode(i, "damage");
    else if (isSupport(g.kind[i])) this.markDirty(g.story[i]);
  }
  /** 球形爆破：能量按 (1-d/R)² 衰减；只遍历 y 范围相交的层，不需要空间哈希 */
  applyBlast(cx, cy, cz, R, energy) {
    const g = this.g;
    for (const st of g.stories) {
      if (st.detached || st.y1 < cy - R || st.y0 > cy + R) continue;
      for (const list of [st.supports, st.carried]) for (const i of list) {
        if (g.state[i] > 1 /* Overloaded */) continue;
        const dx = g.pos[3 * i] - cx, dy = g.pos[3 * i + 1] - cy, dz = g.pos[3 * i + 2] - cz;
        const ext = Math.max(g.half[3 * i], g.half[3 * i + 1], g.half[3 * i + 2]);
        const d = Math.max(0, Math.hypot(dx, dy, dz) - ext);
        if (d >= R) continue;
        const f = 1 - d / R;
        this.applyDamage(i, energy * f * f);
      }
    }
  }
  destroyNode(i, cause) {
    const g = this.g;
    if (g.state[i] > 1 /* Overloaded */) return;
    g.state[i] = 3 /* Gone */;
    g.hp[i] = 0;
    g.load[i] = 0;
    g.aggAdd(i, -1);
    this.aggDirty = true;
    this.events.push({ t: "gone", node: i, cause });
    const s = g.story[i];
    this.markDirty(s);
    const mG = g.mass[i] * G;
    for (let k = 0; k < s; k++) if (mG > this.cfg.dirtyBelowFrac * this.sufM[k] * G) this.markDirty(k);
  }
  /* ---- 每帧调度：脏层队列 + 时间预算 ---- */
  update(dt, now = () => performance.now()) {
    if (this.queue.length === 0) return;
    const g = this.g;
    for (const s of this.queue) g.stories[s].dtAccum += dt;
    if (this.aggDirty) this.refreshSuffix();
    const batch = this.queue;
    this.queue = [];
    for (const s of batch) g.stories[s].inQueue = false;
    batch.sort((a, b) => {
      const A = g.stories[a], B = g.stories[b];
      return (A.hasOverload ? 0 : 1) - (B.hasOverload ? 0 : 1) || A.lastVisit - B.lastVisit;
    });
    const t0 = now();
    let i = 0;
    for (; i < batch.length; i++) {
      const s = batch[i];
      if (g.stories[s].detached) continue;
      if (this.visit(s)) this.markDirty(s);
      if (now() - t0 > this.cfg.budgetMs) {
        i++;
        break;
      }
    }
    for (; i < batch.length; i++) this.markDirty(batch[i]);
  }
  /** 取走事件。同一批里若多层同时失稳，只保留最低的那层：它的块已经包含了上面所有层 */
  drain() {
    const e = this.events;
    this.events = [];
    let low = Infinity;
    for (const x of e) if (x.t === "fail" && x.story < low) low = x.story;
    return low === Infinity ? e : e.filter((x) => x.t !== "fail" || x.story === low);
  }
  refreshSuffix() {
    const S = this.g.stories.length;
    for (let k = S - 1; k >= 0; k--) {
      const st = this.g.stories[k];
      this.sufM[k] = this.sufM[k + 1] + st.m;
      this.sufMx[k] = this.sufMx[k + 1] + st.mx;
      this.sufMz[k] = this.sufMz[k + 1] + st.mz;
    }
    this.aggDirty = false;
  }
  /** 访问一层。返回 true = 还需要再算（有预警/过载计时/状态变化） */
  visit(s) {
    const g = this.g, cfg = this.cfg, st = g.stories[s], res = this.res;
    if (st.status === 2 /* Failed */) return false;
    const dt = st.dtAccum;
    st.dtAccum = 0;
    st.lastVisit = ++this.tick;
    const W2 = this.sufM[s] * G;
    solveStory(g, s, W2, this.sufMx[s] * G, this.sufMz[s] * G, cfg, this.sc, res);
    st.ratio = res.ratio;
    st.margin = res.margin;
    st.maxUtil = res.maxUtil;
    if (W2 > 1 && res.ratio < cfg.rFail) st.crushHold += dt;
    else st.crushHold = Math.max(0, st.crushHold - dt);
    let mode = res.mode;
    if (mode === 0 /* None */ && st.crushHold >= cfg.crushHold) mode = 1 /* Crush */;
    if (mode !== 0 /* None */) {
      this.failStory(s, mode);
      return false;
    }
    const changed = this.stepMembers(st, dt);
    const distressed = res.ratio < cfg.rStable || res.maxUtil > cfg.uWarn || st.hasOverload;
    st.status = distressed ? 1 /* Distressed */ : 0 /* Stable */;
    if (distressed && Math.abs(res.maxUtil - st.lastEmitUtil) > 0.05) {
      st.lastEmitUtil = res.maxUtil;
      this.events.push({ t: "stress", story: s, util: res.maxUtil, ratio: res.ratio, margin: res.margin });
    }
    return distressed || changed;
  }
  /** 构件级动力学：超载计时、刚度软化（= 横向荷载重分配）、压溃 */
  stepMembers(st, dt) {
    const g = this.g, cfg = this.cfg;
    let changed = false, any = false;
    const crushed = [];
    for (const i of st.supports) {
      if (g.state[i] > 1 /* Overloaded */) continue;
      const u = g.load[i] / Math.max(1, capEff(g, i, cfg));
      if (u > cfg.uCreep) {
        g.overload[i] = Math.min(1, g.overload[i] + dt * cfg.overloadRate * (u - cfg.uCreep + 0.05));
        g.soft[i] = Math.max(cfg.minSoft, g.soft[i] - cfg.softenRate * dt);
        g.state[i] = 1 /* Overloaded */;
        changed = true;
      } else if (g.overload[i] > 0 && u < cfg.uWarn) {
        g.overload[i] = Math.max(0, g.overload[i] - dt * cfg.recoverRate);
        if (g.overload[i] === 0) g.state[i] = 0 /* Intact */;
        changed = true;
      }
      if (g.overload[i] >= 1) crushed.push(i);
      if (g.overload[i] > 0) any = true;
    }
    st.hasOverload = any && crushed.length < st.supports.length;
    for (const i of crushed) this.destroyNode(i, "crush");
    return changed || crushed.length > 0;
  }
  failStory(s, mode) {
    const st = this.g.stories[s], r = this.res;
    st.status = 2 /* Failed */;
    st.crushHold = 0;
    this.events.push({ t: "fail", story: s, mode, tx: r.tx, tz: r.tz, px: r.px, pz: r.pz, margin: r.margin, cx: r.cx, cz: r.cz });
  }
  /* ---- 与刚体层的衔接点：失稳层以上整块脱离 ---- */
  /**
   * 第 s 层失稳后由刚体层调用。块 = s 层的 carried（楼板/梁/幕墙…）+ s 以上所有层的全部节点。
   * s 层的竖向构件留在原地当"断桩"（仍是静态碰撞体，仍可被砸坏）。
   * 返回脱离的节点 id；它们的状态改为 Detached，聚合量被扣除，上方各层不再参与求解。
   */
  detachBlock(s, blockId) {
    const g = this.g, out = [];
    for (let k = s; k < g.stories.length; k++) {
      const st = g.stories[k];
      const take = (i) => {
        if (g.state[i] > 1 /* Overloaded */) return;
        g.state[i] = 2 /* Detached */;
        g.block[i] = blockId;
        g.aggAdd(i, -1);
        out.push(i);
      };
      st.carried.forEach(take);
      if (k > s) {
        st.supports.forEach(take);
        st.detached = true;
        st.status = 2 /* Failed */;
      }
    }
    this.aggDirty = true;
    this.refreshSuffix();
    for (let k = 0; k < s; k++) this.markDirty(k);
    return out;
  }
  /** 刚体块拆分后，把节点改挂到子块 */
  reassign(nodes, blockId) {
    for (const i of nodes) this.g.block[i] = blockId;
  }
  /** 刚体块溶解为粒子：节点永久消失（不再有碰撞体） */
  retire(nodes) {
    for (const i of nodes) {
      this.g.state[i] = 3 /* Gone */;
      this.g.block[i] = -1;
    }
  }
};

// src/scene.ts
import * as THREE from "three";
var C = (hex) => new THREE.Color(hex);
var PAL = {
  fogCold: C("#4f7d8c"),
  fogGold: C("#b58a54"),
  skyTopCold: C("#0c3446"),
  skyMidCold: C("#2a7a90"),
  skyTopGold: C("#4a3a2c"),
  skyMidGold: C("#9a7448"),
  sunCold: C("#ffd9a0"),
  sunGold: C("#ffa650"),
  hemiSkyCold: C("#6fb4c8"),
  hemiSkyGold: C("#c49a62"),
  hemiGround: C("#1b2a30"),
  rimCold: C("#6fb8d0")
};
var SUN_DIR = new THREE.Vector3(-0.75, 0.42, 0.5).normalize();
function createSceneKit(renderer2, tier2) {
  const L = CONFIG.look;
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(PAL.fogCold.clone(), L.fogDensity);
  scene.background = PAL.fogCold.clone();
  const camera = new THREE.PerspectiveCamera(CONFIG.camera.fovLandscape, 1, CONFIG.camera.near, CONFIG.camera.far);
  camera.rotation.order = "YXZ";
  renderer2.toneMapping = THREE.ACESFilmicToneMapping;
  renderer2.toneMappingExposure = L.exposure;
  renderer2.shadowMap.enabled = true;
  renderer2.shadowMap.type = THREE.PCFSoftShadowMap;
  const sun = new THREE.DirectionalLight(PAL.sunCold.clone(), L.sunIntensity);
  sun.castShadow = tier2.shadows;
  sun.shadow.bias = -4e-4;
  sun.shadow.normalBias = 0.04;
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 520;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(PAL.hemiSkyCold.clone(), PAL.hemiGround.clone(), L.hemiIntensity);
  const rim = new THREE.DirectionalLight(PAL.rimCold.clone(), 0.5);
  rim.position.set(60, 30, -70);
  scene.add(hemi, rim);
  const playerLight = new THREE.PointLight("#9fd8e6", 14, 10, 2);
  scene.add(playerLight);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: PAL.skyTopCold.clone() },
      uMid: { value: PAL.skyMidCold.clone() },
      uFog: { value: PAL.fogCold.clone() },
      uSun: { value: new THREE.Color("#ffcf8a") },
      uSunDir: { value: SUN_DIR.clone() },
      uGold: { value: C("#e2b570") },
      uMood: { value: 0 }
    },
    vertexShader: (
      /* glsl */
      `
      varying vec3 vDir;
      void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`
    ),
    fragmentShader: (
      /* glsl */
      `
      uniform vec3 uTop, uMid, uFog, uSun, uSunDir, uGold; uniform float uMood; varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir); float h = clamp(d.y, -0.3, 1.0);
        vec3 col = mix(uMid, uTop, smoothstep(0.18, 0.95, h));
        col = mix(uFog, col, smoothstep(0.0, 0.32, h));                       // \u5730\u5E73\u7EBF = \u96FE\u8272
        float sd = max(dot(d, normalize(uSunDir)), 0.0);
        col += uSun * (pow(sd, 5.0) * 0.30 + pow(sd, 70.0) * 0.9);
        col = mix(col, uGold, uMood * 0.55 * (1.0 - smoothstep(0.0, 0.7, h) * 0.55));
        col = mix(col, uFog, smoothstep(0.02, -0.18, d.y));                   // \u5730\u5E73\u7EBF\u4EE5\u4E0B = \u96FE\u8272
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
    )
  });
  const skyGeo = new THREE.SphereGeometry(450, 24, 14);
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  scene.add(sky);
  let iblOn = tier2.envMap;
  function setIBL(on) {
    iblOn = on;
    hemi.intensity = on ? 0.2 : L.hemiIntensity;
    if (scene.environment) scene.environmentIntensity = L.envIntensity;
  }
  function captureEnv(r) {
    if (!tier2.envMap) return;
    const pm = new THREE.PMREMGenerator(r);
    const es = new THREE.Scene();
    es.add(new THREE.Mesh(skyGeo, skyMat));
    const rt = pm.fromScene(es, 0, 0.5, 1500);
    scene.environment = rt.texture;
    pm.dispose();
    setIBL(true);
  }
  const fog = scene.fog, u = skyMat.uniforms;
  function setMood(k) {
    k = Math.max(0, Math.min(1, k));
    scene.background.copy(PAL.fogCold).lerp(PAL.fogGold, k);
    fog.color.copy(PAL.fogCold).lerp(PAL.fogGold, k);
    fog.density = L.fogDensity * (1 + 1.1 * k);
    u.uFog.value.copy(fog.color);
    sun.color.copy(PAL.sunCold).lerp(PAL.sunGold, k);
    sun.intensity = L.sunIntensity * (1 - 0.25 * k);
    hemi.color.copy(PAL.hemiSkyCold).lerp(PAL.hemiSkyGold, k);
    renderer2.toneMappingExposure = L.exposure * (1 - 0.08 * k);
    u.uTop.value.copy(PAL.skyTopCold).lerp(PAL.skyTopGold, k);
    u.uMid.value.copy(PAL.skyMidCold).lerp(PAL.skyMidGold, k);
    u.uMood.value = k;
  }
  function applyTier2(t) {
    tier2 = t;
    sun.castShadow = t.shadows;
    const e = t.shadowExtent;
    sun.shadow.camera.left = -e;
    sun.shadow.camera.right = e;
    sun.shadow.camera.top = e;
    sun.shadow.camera.bottom = -e;
    sun.shadow.camera.updateProjectionMatrix();
    if (t.shadows && t.shadowMap !== sun.shadow.mapSize.x) {
      sun.shadow.mapSize.set(t.shadowMap, t.shadowMap);
      const sh = sun.shadow;
      if (sh.map) {
        sh.map.dispose();
        sh.map = null;
      }
    }
    playerLight.visible = t.playerLight;
    setIBL(iblOn && t.envMap);
  }
  function resize2(w, h) {
    camera.aspect = w / h;
    camera.fov = h > w ? CONFIG.camera.fovPortrait : CONFIG.camera.fovLandscape;
    camera.updateProjectionMatrix();
  }
  function follow(px, py, pz) {
    sky.position.copy(camera.position);
    const e = tier2.shadowExtent, texel = tier2.shadowMap > 0 ? 2 * e / tier2.shadowMap : 1;
    const tx = Math.round(px / texel) * texel, tz = Math.round(pz / texel) * texel;
    sun.target.position.set(tx, 0, tz);
    sun.position.set(tx + SUN_DIR.x * 220, SUN_DIR.y * 220, tz + SUN_DIR.z * 220);
    playerLight.position.set(px, py + 1.8, pz);
  }
  applyTier2(tier2);
  setMood(0);
  setIBL(tier2.envMap);
  return { scene, camera, sun, playerLight, setMood, applyTier: applyTier2, resize: resize2, follow, captureEnv, setIBL };
}

// src/materials.ts
import * as THREE3 from "three";

// src/layout.ts
var MAT = { CONCRETE: 0, BRICK: 1, GLASS: 2, METAL: 3, LIGHT: 4 };
function buildLayout(arch = "oldtown8", origin = { x: 0, z: 0 }) {
  const b = { ...CONFIG.building, ...CONFIG.archetypes[arch] };
  const E = CONFIG.elevator;
  const { stories, nx, nz, bay, storyH: h, slabT, colSize: cs, wallT, sillH, headerH } = b;
  const xs = (i) => origin.x + (i - (nx - 1) / 2) * bay;
  const zs = (i) => origin.z + (i - (nz - 1) / 2) * bay;
  const colH = h - slabT;
  const specs = [], matOf = [];
  const push = (s, m) => {
    specs.push(s);
    matOf.push(m);
    return specs.length - 1;
  };
  const colId = [], slabsByStory = [], facade = [], blockersByStory = [];
  const slabLights = [];
  const wallLen = bay - cs;
  const [bx, bz] = b.coreCell;
  const cellX0 = xs(bx), cellX1 = xs(bx + 1), cellZ0 = zs(bz), cellZ1 = zs(bz + 1);
  const ecx = (cellX0 + cellX1) / 2, ecz = (cellZ0 + cellZ1) / 2;
  const wt = E.wallT, hw = E.hw, hd = E.hd, dw = E.doorW / 2;
  const jw = (hw + wt - dw) / 2;
  const frontZ = ecz + hd + wt / 2;
  const anchor = [], coreNodes = [];
  let machineNode = -1;
  for (let s = 0; s < stories; s++) {
    const y0 = s * h, cy = y0 + colH / 2;
    colId.push([]);
    slabsByStory.push([]);
    blockersByStory.push([]);
    const bl = blockersByStory[s];
    for (let ix = 0; ix < nx; ix++) {
      colId[s].push([]);
      for (let iz = 0; iz < nz; iz++) {
        const id = push({ kind: 0 /* Column */, story: s, x: xs(ix), y: cy, z: zs(iz), hx: cs / 2, hy: colH / 2, hz: cs / 2, mass: cs * cs * colH * b.density.concrete, hp: b.hp.column }, MAT.CONCRETE);
        colId[s][ix].push(id);
        bl.push({ minX: xs(ix) - cs / 2, maxX: xs(ix) + cs / 2, minZ: zs(iz) - cs / 2, maxZ: zs(iz) + cs / 2, nodes: [id], story: s });
      }
    }
    const slabRect = (x0, x1, z0, z1) => {
      const id = push({
        kind: 4 /* Slab */,
        story: s,
        x: (x0 + x1) / 2,
        y: y0 + h - slabT / 2,
        z: (z0 + z1) / 2,
        hx: (x1 - x0) / 2,
        hy: slabT / 2,
        hz: (z1 - z0) / 2,
        mass: (x1 - x0) * (z1 - z0) * slabT * b.density.concrete,
        hp: b.hp.slab
      }, MAT.CONCRETE);
      slabsByStory[s].push(id);
      return id;
    };
    for (let ix = 0; ix < nx - 1; ix++) for (let iz = 0; iz < nz - 1; iz++) {
      const x0 = xs(ix), x1 = xs(ix + 1), z0 = zs(iz), z1 = zs(iz + 1);
      if (ix === bx && iz === bz) {
        const ox0 = ecx - hw - wt, ox1 = ecx + hw + wt, oz0 = ecz - hd - wt, oz1 = ecz + hd + wt;
        slabRect(x0, ox0, z0, z1);
        slabRect(ox1, x1, z0, z1);
        slabRect(ox0, ox1, z0, oz0);
        slabRect(ox0, ox1, oz1, z1);
      } else {
        const sid = slabRect(x0, x1, z0, z1);
        const lid = push({ kind: 6 /* Fixture */, story: s, x: (x0 + x1) / 2, y: y0 + h - slabT - 0.05, z: (z0 + z1) / 2, hx: 1.6, hy: 0.03, hz: 0.07, mass: 12, hp: b.hp.light }, MAT.LIGHT);
        slabLights.push([sid, lid]);
      }
    }
    const core = (x, z, hx, hz) => {
      const id = push({ kind: 2 /* Core */, story: s, x, y: cy, z, hx, hy: colH / 2, hz, mass: 4 * hx * hz * colH * b.density.concrete, hp: b.hp.core }, MAT.CONCRETE);
      coreNodes.push(id);
      bl.push({ minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz, nodes: [id], story: s });
      return id;
    };
    anchor.push(core(ecx, ecz - hd - wt / 2, hw + wt, wt / 2));
    core(ecx - hw - wt / 2, ecz, wt / 2, hd);
    core(ecx + hw + wt / 2, ecz, wt / 2, hd);
    core(ecx - dw - jw, frontZ, jw, wt / 2);
    core(ecx + dw + jw, frontZ, jw, wt / 2);
    const headTop = y0 + colH, headBot = y0 + 2.1;
    coreNodes.push(push({ kind: 3 /* Beam */, story: s, x: ecx, y: (headTop + headBot) / 2, z: frontZ, hx: dw, hy: (headTop - headBot) / 2, hz: wt / 2, mass: 2 * dw * (headTop - headBot) * wt * b.density.concrete, hp: b.hp.core }, MAT.CONCRETE));
    const addWall = (side, k) => {
      const alongX = side === "n" || side === "s";
      const ca = alongX ? colId[s][k][side === "n" ? nz - 1 : 0] : colId[s][side === "e" ? nx - 1 : 0][k];
      const cb = alongX ? colId[s][k + 1][side === "n" ? nz - 1 : 0] : colId[s][side === "e" ? nx - 1 : 0][k + 1];
      const cx = alongX ? (xs(k) + xs(k + 1)) / 2 : side === "e" ? xs(nx - 1) : xs(0);
      const cz = alongX ? side === "n" ? zs(nz - 1) : zs(0) : (zs(k) + zs(k + 1)) / 2;
      const door = s === 0 && side === "n" && b.doorBays.includes(k);
      const hx = alongX ? wallLen / 2 : wallT / 2, hz = alongX ? wallT / 2 : wallLen / 2;
      const phx = alongX ? wallLen / 2 : 0.03, phz = alongX ? 0.03 : wallLen / 2;
      const ids = [];
      const part = (p, kind, hgt, yc, mat, ex, ez, mass, hp) => {
        const id = push({ kind, story: s, x: cx, y: yc, z: cz, hx: ex, hy: hgt / 2, hz: ez, mass, hp }, mat);
        ids.push(id);
        facade.push({ node: id, story: s, side, part: p, colA: ca, colB: cb });
      };
      const wmass = (hgt) => wallLen * hgt * wallT * b.density.wall;
      if (b.style === "brick") {
        const gap = colH - sillH - headerH;
        if (!door) {
          part("sill", 5 /* Facade */, sillH, y0 + sillH / 2, MAT.BRICK, hx, hz, wmass(sillH), b.hp.wall);
          part("pane", 6 /* Fixture */, gap, y0 + sillH + gap / 2, MAT.GLASS, phx, phz, wallLen * gap * b.density.glass, b.hp.pane);
        }
        part("header", 5 /* Facade */, headerH, y0 + colH - headerH / 2, MAT.BRICK, hx, hz, wmass(headerH), b.hp.wall);
      } else if (!door) {
        const sp = 0.9, gh = colH - sp;
        part("spandrel", 5 /* Facade */, sp, y0 + sp / 2, MAT.METAL, hx, hz, wallLen * sp * 0.3 * 400, b.hp.wall);
        part("pane", 6 /* Fixture */, gh, y0 + sp + gh / 2, MAT.GLASS, phx, phz, wallLen * gh * b.density.glass, b.hp.pane);
      }
      if (!door) bl.push({ minX: cx - hx, maxX: cx + hx, minZ: cz - hz, maxZ: cz + hz, nodes: ids, story: s });
    };
    for (let k = 0; k < nx - 1; k++) {
      addWall("n", k);
      addWall("s", k);
    }
    for (let k = 0; k < nz - 1; k++) {
      addWall("e", k);
      addWall("w", k);
    }
  }
  machineNode = push({ kind: 5 /* Facade */, story: stories - 1, x: ecx, y: stories * h + 1.3, z: ecz, hx: hw + wt, hy: 1.3, hz: hd + wt, mass: 6e3, hp: 900 }, MAT.CONCRETE);
  const preDamaged = [];
  for (const ix of b.preDamagedLines) for (let iz = 0; iz < nz; iz++) preDamaged.push(colId[0][ix][iz]);
  return {
    arch,
    style: b.style,
    origin,
    specs,
    matOf,
    stories,
    storyH: h,
    slabT,
    colId,
    slabsByStory,
    slabLights,
    facade,
    blockersByStory,
    preDamaged,
    height: stories * h,
    footprint: { minX: xs(0) - cs / 2, maxX: xs(nx - 1) + cs / 2, minZ: zs(0) - cs / 2, maxZ: zs(nz - 1) + cs / 2 },
    elevator: {
      cx: ecx,
      cz: ecz,
      hw,
      hd,
      wallT: wt,
      doorW: E.doorW,
      floors: stories,
      floorY: Array.from({ length: stories }, (_, k) => k * h),
      frontZ,
      panel: { x: ecx + dw + jw * 0.55, z: ecz + hd + wt + 0.03 },
      anchor,
      machineNode,
      coreNodes
    },
    floorY: (k) => k * h
  };
}

// src/textures.ts
import * as THREE2 from "three";
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = a + 1831565813 >>> 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function mk(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")];
}
function tex(c, repeat = true, srgb = true) {
  const t = new THREE2.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE2.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE2.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
function tileNoise(size, cells, r) {
  const g = new Float32Array(cells * cells);
  for (let i = 0; i < g.length; i++) g[i] = r();
  const s = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const fx2 = x / size * cells, fy = y / size * cells;
    const x0 = Math.floor(fx2), y0 = Math.floor(fy), tx = s(fx2 - x0), ty = s(fy - y0);
    const a = g[y0 % cells * cells + x0 % cells], b = g[y0 % cells * cells + (x0 + 1) % cells];
    const c = g[(y0 + 1) % cells * cells + x0 % cells], d = g[(y0 + 1) % cells * cells + (x0 + 1) % cells];
    return (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
  };
}
function concreteTexture(size = 256) {
  const [c, x] = mk(size, size), r = rng(11);
  const n1 = tileNoise(size, 4, r), n2 = tileNoise(size, 16, r);
  const img = x.createImageData(size, size);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const v = 0.74 + 0.16 * n1(i, j) + 0.08 * n2(i, j) + (r() - 0.5) * 0.06;
    const k = (j * size + i) * 4;
    img.data[k] = 150 * v;
    img.data[k + 1] = 166 * v;
    img.data[k + 2] = 174 * v;
    img.data[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return tex(c);
}
function brickTexture(size = 256) {
  const [c, x] = mk(size, size), r = rng(23);
  x.fillStyle = "#7d766c";
  x.fillRect(0, 0, size, size);
  const rows = 10, cols = 4, bh = size / rows, bw = size / cols, m = Math.max(1, size / 128);
  for (let j = 0; j < rows; j++) for (let i = -1; i < cols; i++) {
    const ox = j % 2 * bw / 2, l = 150 + r() * 36 - 18;
    x.fillStyle = `rgb(${l + 22},${l - 18},${l - 52})`;
    x.fillRect(i * bw + ox + m, j * bh + m, bw - 2 * m, bh - 2 * m);
  }
  const img = x.getImageData(0, 0, size, size);
  for (let k = 0; k < img.data.length; k += 4) {
    const d = (r() - 0.5) * 22;
    img.data[k] += d;
    img.data[k + 1] += d;
    img.data[k + 2] += d;
  }
  x.putImageData(img, 0, 0);
  return tex(c);
}
function radialTexture() {
  const [c, x] = mk(64, 64), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.25, "rgba(255,255,255,0.6)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return tex(c, false, false);
}
function dashTexture() {
  const [c, x] = mk(64, 8);
  x.fillStyle = "#f0c15a";
  x.fillRect(0, 0, 36, 8);
  return tex(c);
}
function labelTexture(text) {
  const [c, x] = mk(128, 64);
  x.font = "700 40px ui-monospace, Menlo, monospace";
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.lineWidth = 8;
  x.strokeStyle = "rgba(6,18,24,0.9)";
  x.strokeText(text, 64, 34);
  x.fillStyle = "#f4c968";
  x.fillText(text, 64, 34);
  return tex(c, false);
}
function normalFromHeight(h, size, strength) {
  const [c, x] = mk(size, size), img = x.createImageData(size, size);
  const at = (i, j) => h[(j + size) % size * size + (i + size) % size];
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const dx = at(i + 1, j - 1) + 2 * at(i + 1, j) + at(i + 1, j + 1) - (at(i - 1, j - 1) + 2 * at(i - 1, j) + at(i - 1, j + 1));
    const dz = at(i - 1, j + 1) + 2 * at(i, j + 1) + at(i + 1, j + 1) - (at(i - 1, j - 1) + 2 * at(i, j - 1) + at(i + 1, j - 1));
    let nx = -dx * strength, ny = -dz * strength, nz = 1;
    const l = Math.hypot(nx, ny, nz);
    nx /= l;
    ny /= l;
    nz /= l;
    const k = (j * size + i) * 4;
    img.data[k] = (nx * 0.5 + 0.5) * 255;
    img.data[k + 1] = (ny * 0.5 + 0.5) * 255;
    img.data[k + 2] = (nz * 0.5 + 0.5) * 255;
    img.data[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return tex(c, true, false);
}
function concreteNormal(size = 256) {
  const r = rng(12), n1 = tileNoise(size, 8, r), n2 = tileNoise(size, 32, r), h = new Float32Array(size * size);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    let v = n1(i, j) * 0.6 + n2(i, j) * 0.4 + (r() - 0.5) * 0.15;
    if (i < 2 || j < 2) v -= 0.5;
    h[j * size + i] = v;
  }
  return normalFromHeight(h, size, 2.2);
}
function brickNormal(size = 256) {
  const r = rng(24), n = tileNoise(size, 24, r), h = new Float32Array(size * size);
  const rows = 10, cols = 4, bh = size / rows, bw = size / cols, m = Math.max(1, size / 128);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const row = Math.floor(j / bh), ox = row % 2 * bw / 2;
    const fx2 = ((i - ox) % bw + bw) % bw, fy = j % bh;
    const mortar = fx2 < m || fx2 > bw - m || fy < m || fy > bh - m;
    h[j * size + i] = (mortar ? 0 : 0.8) + n(i, j) * 0.25;
  }
  return normalFromHeight(h, size, 3);
}
function metalTexture() {
  const S = 128, [c, x] = mk(S, S), r = rng(61);
  for (let j = 0; j < S; j++) {
    const v = 150 + (r() - 0.5) * 40;
    x.fillStyle = `rgb(${v * 0.92},${v},${v * 1.04})`;
    x.fillRect(0, j, S, 1);
  }
  return tex(c);
}
function makeFloorDisplay() {
  const [c, x] = mk(128, 64), t = tex(c, false);
  const draw = (floor, dir, out) => {
    x.fillStyle = "#04100f";
    x.fillRect(0, 0, 128, 64);
    x.font = "700 44px ui-monospace, Menlo, monospace";
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.fillStyle = out ? "#ff6a3d" : "#ffb347";
    x.fillText(out ? "--" : String(floor + 1), 64, 34);
    x.fillStyle = "#ffb347";
    if (!out && dir !== 0) {
      x.beginPath();
      const y0 = dir > 0 ? 20 : 46, y1 = dir > 0 ? 32 : 34;
      x.moveTo(14, y1);
      x.lineTo(26, y1);
      x.lineTo(20, y0);
      x.closePath();
      x.fill();
    }
    t.needsUpdate = true;
  };
  draw(0, 0, false);
  return { tex: t, draw };
}

// src/materials.ts
function patchesDisabled() {
  try {
    return localStorage.getItem("ruin.noPatch") === "1";
  } catch {
    return false;
  }
}
function installGrime(m) {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying float vWY; varying vec2 vWXZ;").replace("#include <begin_vertex>", `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec4 gw = modelMatrix * instanceMatrix * vec4(position, 1.0);
        #else
          vec4 gw = modelMatrix * vec4(position, 1.0);
        #endif
        vWY = gw.y; vWXZ = gw.xz;`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vWY; varying vec2 vWXZ;").replace("#include <color_fragment>", `#include <color_fragment>
        { float g = 1.0 - 0.34 * smoothstep(2.4, 0.0, vWY);
          float st = 0.5 + 0.5 * sin(vWXZ.x * 2.9 + vWXZ.y * 2.1 + sin(vWXZ.y * 0.7) * 2.0);
          g *= 1.0 - 0.07 * st * smoothstep(14.0, 0.0, vWY);
          diffuseColor.rgb *= g; }`);
  };
  m.customProgramCacheKey = () => "ruin-grime-v1";
}
var MaterialKit = class {
  concrete;
  brick;
  metal;
  glassWindow;
  glassCurtain;
  light;
  xrayCol = new THREE3.MeshBasicMaterial({ color: 16777215 });
  xraySlab = new THREE3.MeshBasicMaterial({ color: "#3a93a8", wireframe: true, transparent: true, opacity: 0.2, depthWrite: false });
  xrayWall = new THREE3.MeshBasicMaterial({ color: "#c9a45e", wireframe: true, transparent: true, opacity: 0.1, depthWrite: false });
  tex = [];
  lit;
  constructor(tier2) {
    const ct = concreteTexture(256), cn = concreteNormal(256), bt = brickTexture(256), bn = brickNormal(256), mt = metalTexture();
    this.tex.push(ct, cn, bt, bn, mt);
    const ns = new THREE3.Vector2(0.75, 0.75);
    this.concrete = new THREE3.MeshStandardMaterial({ map: ct, normalMap: cn, normalScale: ns, roughness: 0.92, metalness: 0 });
    this.brick = new THREE3.MeshStandardMaterial({ map: bt, normalMap: bn, normalScale: new THREE3.Vector2(1.1, 1.1), roughness: 0.95, metalness: 0 });
    this.metal = new THREE3.MeshStandardMaterial({ map: mt, roughness: 0.34, metalness: 0.85 });
    this.glassWindow = new THREE3.MeshStandardMaterial({ color: "#1d3c46", roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.55, depthWrite: false });
    this.glassCurtain = new THREE3.MeshStandardMaterial({ color: "#2b6677", roughness: 0.07, metalness: 0.92 });
    this.light = new THREE3.MeshStandardMaterial({ color: "#222a2e", emissive: new THREE3.Color("#ffe3ad"), emissiveIntensity: 2.4 });
    this.lit = [this.concrete, this.brick, this.metal, this.glassWindow, this.glassCurtain];
    if (tier2.patches && !patchesDisabled()) {
      installGrime(this.concrete);
      installGrime(this.brick);
    }
    this.setIBL(tier2.envMap);
  }
  /** 有 IBL 时反射强度拉高；没有（低档）则靠半球光，反射强度无意义 */
  setIBL(on) {
    const k = on ? 1 : 0;
    this.concrete.envMapIntensity = 0.45 * k;
    this.brick.envMapIntensity = 0.3 * k;
    this.metal.envMapIntensity = 1.3 * k;
    this.glassWindow.envMapIntensity = 1.5 * k;
    this.glassCurtain.envMapIntensity = 1.9 * k;
    for (const m of this.lit) m.needsUpdate = true;
  }
  /** 材质类 → (正常材质, 透视材质)。幕墙塔的玻璃用镜面，老楼的玻璃用半透明 */
  pair(mat, style) {
    switch (mat) {
      case MAT.BRICK:
        return { normal: this.brick, xray: this.xrayWall, dynColor: true };
      case MAT.GLASS:
        return { normal: style === "curtain" ? this.glassCurtain : this.glassWindow, xray: this.xrayWall, dynColor: false };
      case MAT.METAL:
        return { normal: this.metal, xray: this.xrayWall, dynColor: true };
      case MAT.LIGHT:
        return { normal: this.light, xray: this.xraySlab, dynColor: false };
      default:
        return { normal: this.concrete, xray: this.xraySlab, dynColor: true };
    }
  }
  dispose() {
    for (const m of [...this.lit, this.light, this.xrayCol, this.xraySlab, this.xrayWall]) m.dispose();
    this.tex.forEach((t) => t.dispose());
  }
};

// src/viewmodel.ts
import * as THREE4 from "three";
var ease = (t) => t * t * (3 - 2 * t);
var ViewModel = class {
  scene = new THREE4.Scene();
  root = new THREE4.Group();
  tools = [];
  swingT = -1;
  pending = null;
  punchT = -1;
  holdShake = 0;
  time = 0;
  current = 0;
  constructor() {
    const key = new THREE4.DirectionalLight("#ffd9a0", 2.2);
    key.position.set(-1, 1.4, 1);
    const fill = new THREE4.HemisphereLight("#7cc4d6", "#1b2a30", 0.9);
    this.scene.add(key, fill, this.root);
    const wood = new THREE4.MeshStandardMaterial({ color: "#5a4630", roughness: 0.85 });
    const steel = new THREE4.MeshStandardMaterial({ color: "#9db0ba", roughness: 0.45, metalness: 0.25 });
    const dark = new THREE4.MeshStandardMaterial({ color: "#27343b", roughness: 0.7 });
    const gold = new THREE4.MeshStandardMaterial({ color: "#f0c15a", emissive: "#f0a830", emissiveIntensity: 0.9, roughness: 0.5 });
    const hammer = new THREE4.Group();
    const handle = new THREE4.Mesh(new THREE4.CylinderGeometry(0.022, 0.028, 0.62, 10), wood);
    handle.position.y = 0;
    const head = new THREE4.Mesh(new THREE4.BoxGeometry(0.2, 0.1, 0.1), steel);
    head.position.y = 0.33;
    const band = new THREE4.Mesh(new THREE4.BoxGeometry(0.06, 0.1, 0.11), gold);
    band.position.y = 0.33;
    hammer.add(handle, head, band);
    hammer.position.set(0.3, -0.34, -0.55);
    hammer.rotation.set(-0.35, 0.25, -0.15);
    const charge = new THREE4.Group();
    const body = new THREE4.Mesh(new THREE4.BoxGeometry(0.22, 0.12, 0.08), dark);
    const led = new THREE4.Mesh(new THREE4.SphereGeometry(0.018, 10, 8), gold);
    led.position.set(0.07, 0.04, 0.045);
    const stripe = new THREE4.Mesh(new THREE4.BoxGeometry(0.22, 0.02, 0.085), gold);
    stripe.position.y = -0.03;
    charge.add(body, led, stripe);
    charge.position.set(0.25, -0.26, -0.5);
    charge.rotation.set(0.2, -0.4, 0.1);
    this.tools = [hammer, charge];
    this.tools.forEach((t, i) => {
      t.visible = i === 0;
      this.root.add(t);
    });
  }
  setTool(i) {
    this.current = i;
    this.tools.forEach((t, k) => t.visible = k === i);
  }
  /** 开始挥锤；onHit 在砸下瞬间被调用 */
  swing(onHit) {
    if (this.swingT >= 0) return;
    this.swingT = 0;
    this.pending = onHit;
  }
  isSwinging() {
    return this.swingT >= 0;
  }
  /** 布雷时手往前一送 */
  punch() {
    this.punchT = 0;
  }
  update(dt, camera, walkPhase, speed) {
    this.time += dt;
    this.root.position.copy(camera.position);
    this.root.quaternion.copy(camera.quaternion);
    const t = this.tools[this.current];
    const bobX = Math.sin(walkPhase) * 0.012 * Math.min(1, speed / 3), bobY = Math.abs(Math.cos(walkPhase)) * 0.014 * Math.min(1, speed / 3);
    const idle = Math.sin(this.time * 1.6) * 4e-3;
    let rx = 0, py = 0, pz = 0;
    if (this.swingT >= 0) {
      const dur = 0.34;
      this.swingT += dt;
      const p = Math.min(1, this.swingT / dur);
      if (p < 0.3) rx = 0.9 * ease(p / 0.3);
      else if (p < 0.5) {
        rx = 0.9 - 2.3 * ease((p - 0.3) / 0.2);
        if (this.pending && p >= 0.46) {
          const f = this.pending;
          this.pending = null;
          f();
        }
      } else rx = -1.4 * (1 - ease((p - 0.5) / 0.5));
      if (p >= 1) {
        this.swingT = -1;
        this.pending = null;
      }
    }
    if (this.punchT >= 0) {
      this.punchT += dt;
      const p = Math.min(1, this.punchT / 0.25);
      pz = -0.14 * Math.sin(p * Math.PI);
      if (p >= 1) this.punchT = -1;
    }
    if (this.current === 0) {
      t.position.set(0.3 + bobX, -0.34 + bobY + idle, -0.55);
      t.rotation.set(-0.35 + rx, 0.25, -0.15);
    } else {
      const sh = this.holdShake * (Math.random() - 0.5) * 0.01;
      t.position.set(0.25 + bobX + sh, -0.26 + bobY + idle + sh, -0.5 + pz);
    }
  }
  /** 长按引爆时手部抖动强度 0..1 */
  setHold(p) {
    this.holdShake = p;
  }
};

// src/dust.ts
import * as THREE5 from "three";
var DustSystem = class {
  mesh;
  geo = new THREE5.InstancedBufferGeometry();
  aOrigin;
  aVel;
  aTime;
  aParams;
  mat;
  cap;
  max;
  head = 0;
  dirty = false;
  t0 = performance.now();
  /** 近期发射量累计，main 取走后换算成"浑浊度"情绪 */
  level = 0;
  constructor(maxCap, cap) {
    this.max = maxCap;
    this.cap = Math.min(cap, maxCap);
    const base = new THREE5.PlaneGeometry(1, 1);
    this.geo.index = base.index;
    this.geo.setAttribute("position", base.getAttribute("position"));
    this.geo.setAttribute("uv", base.getAttribute("uv"));
    const mk2 = (n) => {
      const a = new THREE5.InstancedBufferAttribute(new Float32Array(maxCap * n), n);
      a.setUsage(THREE5.DynamicDrawUsage);
      return a;
    };
    this.aOrigin = mk2(3);
    this.aVel = mk2(3);
    this.aTime = mk2(2);
    this.aParams = mk2(3);
    this.geo.setAttribute("aOrigin", this.aOrigin);
    this.geo.setAttribute("aVel", this.aVel);
    this.geo.setAttribute("aTime", this.aTime);
    this.geo.setAttribute("aParams", this.aParams);
    this.geo.instanceCount = this.cap;
    this.mat = new THREE5.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      uniforms: { uTime: { value: 0 }, uGold: { value: new THREE5.Color("#f2c070") }, uCool: { value: new THREE5.Color("#7fa1ab") } },
      vertexShader: (
        /* glsl */
        `
        attribute vec3 aOrigin; attribute vec3 aVel; attribute vec2 aTime; attribute vec3 aParams;
        uniform float uTime; varying vec2 vUv; varying float vT; varying float vSeed;
        void main(){
          float age = uTime - aTime.x;
          float t = age / max(aTime.y, 0.001);
          if (aTime.y <= 0.0 || age < 0.0 || t > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float k = 1.7;
          vec3 p = aOrigin + aVel * (1.0 - exp(-k * age)) / k;                 // \u6307\u6570\u963B\u5C3C\u7684\u4F4D\u79FB\u89E3\u6790\u89E3
          p.y += 0.22 * age;                                                    // \u6D6E\u529B
          p.x += sin(age * 1.3 + aParams.z * 6.2831) * 0.18 * age;            // \u8F7B\u5FAE\u6DA1\u65CB
          p.z += cos(age * 1.1 + aParams.z * 9.0) * 0.18 * age;
          float size = aParams.x * (1.0 + aParams.y * (1.0 - exp(-1.4 * age)));
          vec4 mv = viewMatrix * vec4(p, 1.0);
          mv.xy += position.xy * size;                                          // \u89C6\u7A7A\u95F4 billboard
          gl_Position = projectionMatrix * mv;
          vUv = uv; vT = t; vSeed = aParams.z;
        }`
      ),
      fragmentShader: (
        /* glsl */
        `
        uniform vec3 uGold; uniform vec3 uCool; varying vec2 vUv; varying float vT; varying float vSeed;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y); }
        void main(){
          float d = length(vUv - 0.5) * 2.0;
          float n = vnoise(vUv * 3.5 + vSeed * 17.0);
          float a = smoothstep(1.0, 0.12, d + (n - 0.5) * 0.55);
          float fade = smoothstep(0.0, 0.05, vT) * pow(1.0 - vT, 1.5);
          vec3 col = mix(uGold, uCool, smoothstep(0.12, 0.85, vT)) * (0.72 + 0.4 * n);
          gl_FragColor = vec4(col, a * fade * 0.5);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
      )
    });
    this.mesh = new THREE5.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }
  now() {
    return (performance.now() - this.t0) / 1e3;
  }
  setCapacity(n) {
    this.cap = Math.min(n, this.max);
    this.geo.instanceCount = this.cap;
    this.head %= this.cap;
  }
  takeLevel() {
    const l = this.level;
    this.level = 0;
    return l;
  }
  /** 在 (x,y,z) 发射 count 个粒子 */
  emit(x, y, z, count, o = {}) {
    const speed = o.speed ?? 2.2, up = o.up ?? 0.5, size = o.size ?? 2.2, growth = o.growth ?? 1.6, life = o.life ?? 4.5, spread = o.spread ?? 0.5;
    const t = this.now();
    for (let i = 0; i < count; i++) {
      const k = this.head;
      this.head = (this.head + 1) % this.cap;
      const th = Math.random() * 6.2832, ph = Math.acos(2 * Math.random() - 1), sp = speed * (0.3 + Math.random());
      this.aOrigin.setXYZ(k, x + (Math.random() - 0.5) * spread, y + (Math.random() - 0.5) * spread * 0.6, z + (Math.random() - 0.5) * spread);
      this.aVel.setXYZ(k, Math.sin(ph) * Math.cos(th) * sp, Math.abs(Math.cos(ph)) * sp * up + sp * 0.2, Math.sin(ph) * Math.sin(th) * sp);
      this.aTime.setXY(k, t, life * (0.65 + Math.random() * 0.7));
      this.aParams.setXYZ(k, size * (0.6 + Math.random() * 0.8), growth, Math.random());
    }
    this.level += count;
    this.dirty = true;
  }
  /**
   * 地面冲击波：沿圆环向外高速扩散、贴地、长寿命的大团扬尘。初速很大但被指数阻尼（位移 = v/k），
   * 所以前沿一开始很快、随后迅速减速——和真实楼体落地时"一圈尘浪滚出去"的样子一致。
   */
  emitRing(x, y, z, radius, count, speed = 50, size = 5.5, life = 8) {
    const t = this.now();
    for (let i = 0; i < count; i++) {
      const k = this.head;
      this.head = (this.head + 1) % this.cap;
      const a = i / count * 6.2832 + Math.random() * 0.3, sp = speed * (0.6 + Math.random() * 0.5);
      this.aOrigin.setXYZ(k, x + Math.cos(a) * radius, y + 0.4 + Math.random() * 0.8, z + Math.sin(a) * radius);
      this.aVel.setXYZ(k, Math.cos(a) * sp, 1 + Math.random() * 2, Math.sin(a) * sp);
      this.aTime.setXY(k, t, life * (0.7 + Math.random() * 0.6));
      this.aParams.setXYZ(k, size * (0.7 + Math.random() * 0.7), 1.8, Math.random());
    }
    this.level += count * 0.6;
    this.dirty = true;
  }
  update() {
    this.mat.uniforms.uTime.value = this.now();
    if (this.dirty) {
      this.aOrigin.needsUpdate = this.aVel.needsUpdate = this.aTime.needsUpdate = this.aParams.needsUpdate = true;
      this.dirty = false;
    }
  }
  dispose() {
    this.geo.dispose();
    this.mat.dispose();
  }
};
var Bits = class {
  mesh;
  max;
  cap;
  head = 0;
  px;
  py;
  pz;
  vx;
  vy;
  vz;
  rx;
  ry;
  rz;
  wx;
  wy;
  wz;
  sz;
  life;
  m = new THREE5.Matrix4();
  e = new THREE5.Euler();
  q = new THREE5.Quaternion();
  p = new THREE5.Vector3();
  s = new THREE5.Vector3();
  col = new THREE5.Color();
  mapTex;
  constructor(maxCap, cap) {
    this.max = maxCap;
    this.cap = Math.min(cap, maxCap);
    const f = () => new Float32Array(maxCap);
    [this.px, this.py, this.pz, this.vx, this.vy, this.vz, this.rx, this.ry, this.rz, this.wx, this.wy, this.wz, this.sz, this.life] = [f(), f(), f(), f(), f(), f(), f(), f(), f(), f(), f(), f(), f(), f()];
    this.mapTex = concreteTexture(128);
    this.mesh = new THREE5.InstancedMesh(new THREE5.BoxGeometry(1, 1, 1), new THREE5.MeshStandardMaterial({ map: this.mapTex, roughness: 0.95 }), maxCap);
    this.mesh.instanceMatrix.setUsage(THREE5.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = this.cap;
    this.s.set(0, 0, 0);
    for (let i = 0; i < maxCap; i++) {
      this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0));
      this.mesh.setColorAt(i, this.col.setRGB(1, 1, 1));
    }
  }
  setCapacity(n) {
    this.cap = Math.min(n, this.max);
    this.mesh.count = this.cap;
    this.head %= this.cap;
  }
  emit(x, y, z, n, speed = 5, size = 0.22, glass = false) {
    for (let i = 0; i < n; i++) {
      const k = this.head;
      this.head = (this.head + 1) % this.cap;
      const a = Math.random() * 6.2832, sp = speed * (0.3 + Math.random() * 0.9);
      this.px[k] = x;
      this.py[k] = y;
      this.pz[k] = z;
      this.vx[k] = Math.cos(a) * sp;
      this.vz[k] = Math.sin(a) * sp;
      this.vy[k] = sp * (0.3 + Math.random() * 0.9);
      this.rx[k] = Math.random() * 6;
      this.ry[k] = Math.random() * 6;
      this.rz[k] = Math.random() * 6;
      this.wx[k] = (Math.random() - 0.5) * 14;
      this.wy[k] = (Math.random() - 0.5) * 14;
      this.wz[k] = (Math.random() - 0.5) * 14;
      this.sz[k] = size * (0.4 + Math.random() * 1.2);
      this.life[k] = 5 + Math.random() * 4;
      const v = 0.55 + Math.random() * 0.6;
      if (glass) this.col.setRGB(v * 0.55, v * 1.05, v * 1.1);
      else this.col.setRGB(v, v * 0.98, v * 0.94);
      this.mesh.setColorAt(k, this.col);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  update(dt) {
    let any = false;
    for (let k = 0; k < this.cap; k++) {
      if (this.life[k] <= 0) continue;
      any = true;
      this.life[k] -= dt;
      const sz = this.sz[k];
      if (this.life[k] <= 0) {
        this.mesh.setMatrixAt(k, this.m.makeScale(0, 0, 0));
        continue;
      }
      this.vy[k] -= 9.81 * dt;
      this.px[k] += this.vx[k] * dt;
      this.py[k] += this.vy[k] * dt;
      this.pz[k] += this.vz[k] * dt;
      if (this.py[k] < sz * 0.5) {
        this.py[k] = sz * 0.5;
        this.vy[k] *= -0.3;
        this.vx[k] *= 0.6;
        this.vz[k] *= 0.6;
        this.wx[k] *= 0.5;
        this.wy[k] *= 0.5;
        this.wz[k] *= 0.5;
        if (Math.abs(this.vy[k]) < 0.6) this.vy[k] = 0;
      }
      this.rx[k] += this.wx[k] * dt;
      this.ry[k] += this.wy[k] * dt;
      this.rz[k] += this.wz[k] * dt;
      const shrink = Math.min(1, this.life[k] / 1);
      this.e.set(this.rx[k], this.ry[k], this.rz[k]);
      this.q.setFromEuler(this.e);
      this.p.set(this.px[k], this.py[k], this.pz[k]);
      this.s.setScalar(sz * shrink);
      this.mesh.setMatrixAt(k, this.m.compose(this.p, this.q, this.s));
    }
    if (any) this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mapTex.dispose();
  }
};
var Flashes = class {
  group = new THREE5.Group();
  items = [];
  tex = radialTexture();
  constructor(n = 6) {
    for (let i = 0; i < n; i++) {
      const s = new THREE5.Sprite(new THREE5.SpriteMaterial({ map: this.tex, color: "#ffd28a", blending: THREE5.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
      s.visible = false;
      this.group.add(s);
      this.items.push({ s, t: 1, size: 1 });
    }
  }
  fire(x, y, z, size = 6) {
    const it = this.items.find((i) => i.t >= 1) ?? this.items[0];
    it.t = 0;
    it.size = size;
    it.s.position.set(x, y, z);
    it.s.visible = true;
  }
  update(dt) {
    for (const it of this.items) {
      if (it.t >= 1) continue;
      it.t = Math.min(1, it.t + dt / 0.22);
      it.s.scale.setScalar(it.size * (0.5 + it.t * 1.4));
      it.s.material.opacity = (1 - it.t) * (1 - it.t);
      if (it.t >= 1) it.s.visible = false;
    }
  }
  dispose() {
    this.tex.dispose();
    this.items.forEach((i) => i.s.material.dispose());
  }
};

// src/physics.ts
import * as RAPIER from "@dimforge/rapier3d-compat";
var PhysicsWorld = class {
  world;
  eq;
  bridges = /* @__PURE__ */ new Set();
  stepMs = 0;
  constructor() {
    this.world = new RAPIER.World({ x: 0, y: CONFIG.sim.gravity, z: 0 });
    this.world.timestep = CONFIG.sim.dt;
    const ip = this.world.integrationParameters;
    if ("numSolverIterations" in ip) ip.numSolverIterations = CONFIG.sim.solverIterations;
    this.eq = new RAPIER.EventQueue(true);
    const P = CONFIG.world.plateau, m = 40;
    const w = (P.x1 - P.x0) / 2 + m, d = (P.z1 - P.z0) / 2 + m;
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(w, 1, d).setTranslation((P.x0 + P.x1) / 2, -1, (P.z0 + P.z1) / 2).setFriction(0.9));
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(3e3, 1, 3e3).setTranslation(0, -41, 0).setFriction(0.9));
  }
  attach(b) {
    this.bridges.add(b);
  }
  detach(b) {
    this.bridges.delete(b);
  }
  /** 每个固定步调用一次：步进 → 事件分发 → 各桥接层处理拆块/预算 */
  step() {
    const t0 = performance.now();
    this.world.step(this.eq);
    this.eq.drainContactForceEvents((ev) => {
      const a = ev.collider1(), b = ev.collider2(), f = ev.totalForceMagnitude();
      for (const br of this.bridges) br.onForce(a, b, f);
    });
    for (const br of this.bridges) br.flush();
    this.stepMs = performance.now() - t0;
  }
  dispose() {
    this.world.free();
  }
};

// src/world/world.ts
import * as THREE12 from "three";

// src/escalator.ts
var Escalator = class {
  // 0..1：踏步循环相位（一个踏步间距为 1/steps）
  constructor(s) {
    this.s = s;
    this.slope = s.rise / s.run;
    this.len = Math.hypot(s.run, s.rise);
    this.cosT = s.run / this.len;
  }
  slope;
  cosT;
  len;
  phase = 0;
  /** 世界点 → 沿运行方向 t∈[0,run]、横向偏移 u */
  local(x, z, out) {
    const px = x - this.s.x0, pz = z - this.s.z0;
    out.t = px * this.s.dx + pz * this.s.dz;
    out.u = -px * this.s.dz + pz * this.s.dx;
  }
  tmp = { t: 0, u: 0 };
  contains(x, z) {
    this.local(x, z, this.tmp);
    return this.tmp.t >= 0 && this.tmp.t <= this.s.run && Math.abs(this.tmp.u) <= this.s.width / 2;
  }
  /** 斜面高度；不在覆盖区返回 -Infinity */
  surfaceY(x, z) {
    this.local(x, z, this.tmp);
    if (this.tmp.t < 0 || this.tmp.t > this.s.run || Math.abs(this.tmp.u) > this.s.width / 2) return -Infinity;
    return this.s.y0 + this.tmp.t * this.slope;
  }
  /** 传送带给站立者的水平速度（写入 out） */
  conveyor(x, z, out) {
    if (!this.contains(x, z)) return;
    const v = this.s.speed * this.cosT * (this.s.up ? 1 : -1);
    out.x += this.s.dx * v;
    out.z += this.s.dz * v;
  }
  update(dt) {
    const stepLen = this.len / CONFIG.escalator.steps;
    this.phase = (this.phase + this.s.speed * dt / stepLen) % 1;
  }
  /** 两侧扶手（挡板）矩形：沿运行方向的长条，用轴对齐包围盒近似（扶梯沿 x 或 z 轴摆放时精确） */
  rails() {
    const { x0, z0, dx, dz, run, width } = this.s, h = width / 2 + 0.12, o = 0.12;
    const out = [];
    for (const side of [-1, 1]) {
      const cx = x0 + dx * run / 2 - dz * side * h, cz = z0 + dz * run / 2 + dx * side * h;
      const hx = Math.abs(dx) * run / 2 + Math.abs(dz) * o, hz = Math.abs(dz) * run / 2 + Math.abs(dx) * o;
      out.push({ minX: cx - hx, maxX: cx + hx, minZ: cz - hz, maxZ: cz + hz });
    }
    return out;
  }
};

// src/escalator-view.ts
import * as THREE6 from "three";
var EscalatorView = class {
  constructor(esc, mats2) {
    this.esc = esc;
    const S = esc.s, N = CONFIG.escalator.steps, tread = S.run / N, riser = S.rise / N;
    const sin = S.rise / esc.len, cos = esc.cosT;
    const f = new THREE6.Vector3(S.dx * cos, sin, S.dz * cos), up = new THREE6.Vector3(-S.dx * sin, cos, -S.dz * sin), side = new THREE6.Vector3().crossVectors(up, f);
    this.q.setFromRotationMatrix(new THREE6.Matrix4().makeBasis(side, up, f));
    const dark = new THREE6.MeshStandardMaterial({ color: "#202a2e", roughness: 0.55, metalness: 0.4 });
    const glass = new THREE6.MeshStandardMaterial({ color: "#7fb8c4", roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.32, depthWrite: false });
    this.owned.push(dark, glass);
    const geoStep = new THREE6.BoxGeometry(S.width - 0.1, riser * 1.5, tread * 1.06);
    this.owned.push(geoStep);
    this.steps = new THREE6.InstancedMesh(geoStep, mats2.metal, N);
    this.steps.instanceMatrix.setUsage(THREE6.DynamicDrawUsage);
    this.steps.frustumCulled = false;
    this.steps.castShadow = true;
    this.group.add(this.steps);
    const anchor = (t, u, h) => {
      const base = new THREE6.Vector3(S.x0 + S.dx * t, S.y0 + t * (S.rise / S.run), S.z0 + S.dz * t);
      return base.addScaledVector(side, u).addScaledVector(up, h);
    };
    const place = (geo, mat, t, u, h) => {
      this.owned.push(geo);
      const m = new THREE6.Mesh(geo, mat);
      m.position.copy(anchor(t, u, h));
      m.quaternion.copy(this.q);
      m.castShadow = true;
      this.group.add(m);
      return m;
    };
    const mid = S.run / 2 * (esc.len / S.run);
    void mid;
    for (const sd of [-1, 1]) {
      const u = sd * (S.width / 2 + 0.06);
      place(new THREE6.BoxGeometry(0.06, 0.95, esc.len), glass, S.run / 2, u, 0.5);
      place(new THREE6.BoxGeometry(0.1, 0.08, esc.len), dark, S.run / 2, u, 1);
      place(new THREE6.BoxGeometry(0.14, 0.32, esc.len), dark, S.run / 2, u, -0.1);
    }
    for (const t of [0.15, S.run - 0.15]) place(new THREE6.BoxGeometry(S.width, 0.04, 0.3), mats2.metal, t, 0, 0.02);
    this.update();
  }
  group = new THREE6.Group();
  steps;
  owned = [];
  m4 = new THREE6.Matrix4();
  p = new THREE6.Vector3();
  one = new THREE6.Vector3(1, 1, 1);
  q = new THREE6.Quaternion();
  update() {
    const S = this.esc.s, N = CONFIG.escalator.steps, tread = S.run / N, riser = S.rise / N, ph = this.esc.phase, dirSign = S.up ? 1 : -1;
    for (let i = 0; i < N; i++) {
      let t = ((i + dirSign * ph) % N + N) % N * tread + tread / 2;
      t = Math.min(S.run, Math.max(0, t));
      this.p.set(S.x0 + S.dx * t, S.y0 + t * (S.rise / S.run) - riser * 0.45, S.z0 + S.dz * t);
      this.steps.setMatrixAt(i, this.m4.compose(this.p, this.q, this.one));
    }
    this.steps.instanceMatrix.needsUpdate = true;
  }
  dispose() {
    this.steps.dispose();
    this.owned.forEach((o) => o.dispose());
  }
};

// src/building.ts
import * as THREE8 from "three";

// src/rigid-bridge.ts
import * as RAPIER2 from "@dimforge/rapier3d-compat";
var ZERO = { x: 0, y: 0, z: 0 };
var add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
var sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
var scale = (a, k) => ({ x: a.x * k, y: a.y * k, z: a.z * k });
var cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
var qRot = (q, v) => {
  const u = { x: q.x, y: q.y, z: q.z };
  const t = add(cross(u, v), scale(v, q.w));
  return add(v, scale(cross(u, t), 2));
};
var DEFAULT_BRIDGE = {
  maxActiveBodies: 400,
  crushDrop: 0.25,
  omegaBase: 0.05,
  omegaK: 4,
  omegaMax: 0.4,
  cell: 6,
  toughK: [6, 4, 2.5],
  eventThreshK: 1.5,
  impactK: 2e-3,
  impactMinForce: 2e5,
  scatter: 2.5
};
var RigidBridge = class {
  constructor(world2, solver, cfg = DEFAULT_BRIDGE, rng4 = Math.random) {
    this.world = world2;
    this.solver = solver;
    this.cfg = cfg;
    this.rng = rng4;
    const g = solver.g;
    this.fixed = world2.createRigidBody(RAPIER2.RigidBodyDesc.fixed());
    for (let i = 0; i < g.n; i++) {
      if (!hasCollider(g.kind[i])) continue;
      const d = RAPIER2.ColliderDesc.cuboid(g.half[3 * i], g.half[3 * i + 1], g.half[3 * i + 2]).setTranslation(g.pos[3 * i], g.pos[3 * i + 1], g.pos[3 * i + 2]).setFriction(0.8);
      const c = world2.createCollider(d, this.fixed);
      this.nodeCol.set(i, c);
      this.handleNode.set(c.handle, i);
    }
  }
  eq = new RAPIER2.EventQueue(true);
  /** 粒子/尘埃特效钩子：节点永久消失时调用（渲染层在这里生成碎玻璃、扬尘） */
  onDebris;
  /** 新刚体块诞生（整块脱离 / 拆分出子块）时调用；parent 为 null 表示整块首次脱离。电梯轿厢靠它跟着结构块走 */
  onChunk;
  fixed;
  nodeCol = /* @__PURE__ */ new Map();
  // 节点 → 静态碰撞体
  handleNode = /* @__PURE__ */ new Map();
  // 碰撞体句柄 → 节点
  chunks = /* @__PURE__ */ new Map();
  // 活跃动态块
  frozen = /* @__PURE__ */ new Map();
  // 已冻结成静态碎石的块
  handleChunk = /* @__PURE__ */ new Map();
  pendingFracture = /* @__PURE__ */ new Map();
  // chunkId → 本步最大接触力
  nextId = 1;
  /* ───────── 入口 1：消费求解器事件 ───────── */
  onSolverEvent(ev) {
    if (ev.t === "gone") {
      this.removeStatic(ev.node);
      this.onDebris?.(ev.node);
    } else if (ev.t === "fail") this.spawnBlock(ev);
  }
  /* ───────── 转刚体：何时转、转什么、给什么初速度 ───────── */
  spawnBlock(ev) {
    const id = this.nextId++;
    const nodes = this.solver.detachBlock(ev.story, id);
    if (nodes.length === 0) return;
    for (const i of nodes) this.removeStatic(i);
    const com = this.com(nodes);
    const { lin, ang } = this.handoverVelocity(ev, com);
    this.makeChunk(0, nodes, id, null, lin, ang);
  }
  /**
   * 初始速度 —— 让块"从求解器的判定自然接上物理"，而不是静止后再被重力慢慢拽下去：
   *   · Crush / SlabPunch：整块竖直下落，v = √(2 g · crushDrop)（相当于已经塌陷了一小段）
   *   · Overturn：绕铰点（支撑多边形上离质心最近的边）转动。
   *       ω 方向 = up × 倾倒方向 d；大小 = base + K·(偏心距/力臂)，偏心越大起转越快；
   *       质心线速度 = ω × (质心 − 铰点)，再叠加 30% 的下落速度防止"停在刀口上"。
   */
  handoverVelocity(ev, com) {
    const c = this.cfg, vDrop = Math.sqrt(2 * G * c.crushDrop);
    if (ev.mode !== 2 /* Overturn */) return { lin: { x: 0, y: -vDrop, z: 0 }, ang: ZERO };
    const hy = this.solver.g.stories[ev.story].y1;
    const arm = Math.max(1, com.y - hy);
    const ecc = Math.max(0, -ev.margin) / arm;
    const w = Math.min(c.omegaMax, c.omegaBase + c.omegaK * ecc);
    const ang = scale(cross({ x: 0, y: 1, z: 0 }, { x: ev.tx, y: 0, z: ev.tz }), w);
    const r = { x: com.x - ev.px, y: com.y - hy, z: com.z - ev.pz };
    return { lin: add(cross(ang, r), { x: 0, y: -0.3 * vDrop, z: 0 }), ang };
  }
  /* ───────── 建块：节点 → 少量复合碰撞体 ───────── */
  makeChunk(level, nodes, id, parent, lin, ang) {
    const g = this.solver.g, cfg = this.cfg;
    const com0 = this.com(nodes);
    let pos = com0, rot = { x: 0, y: 0, z: 0, w: 1 };
    if (parent) {
      rot = parent.body.rotation();
      pos = add(parent.body.translation(), qRot(rot, sub(com0, parent.com0)));
    }
    let mass = 0;
    for (const i of nodes) mass += g.mass[i];
    const body = this.world.createRigidBody(
      RAPIER2.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y, pos.z).setRotation(rot).setLinvel(lin.x, lin.y, lin.z).setAngvel(ang).setLinearDamping(0.02).setAngularDamping(0.15).setCcdEnabled(level === 2).setCanSleep(true)
    );
    const chunk = { id, level, body, nodes, mass, com0, handles: [] };
    const thr = cfg.eventThreshK * mass * G;
    for (const d of this.colliderDescs(nodes, com0)) {
      const col = this.world.createCollider(
        d.setActiveEvents(RAPIER2.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(thr),
        body
      );
      chunk.handles.push(col.handle);
      this.handleChunk.set(col.handle, chunk);
    }
    this.chunks.set(id, chunk);
    this.onChunk?.(chunk, parent);
    return chunk;
  }
  /**
   * 碰撞体合并：按 (层, 楼板类/竖向构件类, cell 网格) 分组，每组一个长方体，质量 = 组内节点质量和。
   * 一个 20 层整块通常 < 60 个碰撞体，而不是几千个。幕墙/杂物只加质量，不扩张包围盒。
   */
  colliderDescs(nodes, com0) {
    const g = this.solver.g, cell = this.cfg.cell;
    const grow = (b, i) => {
      const x = g.pos[3 * i], y = g.pos[3 * i + 1], z = g.pos[3 * i + 2];
      const hx = g.half[3 * i], hy = g.half[3 * i + 1], hz = g.half[3 * i + 2];
      if (!b) return { x0: x - hx, y0: y - hy, z0: z - hz, x1: x + hx, y1: y + hy, z1: z + hz };
      b.x0 = Math.min(b.x0, x - hx);
      b.y0 = Math.min(b.y0, y - hy);
      b.z0 = Math.min(b.z0, z - hz);
      b.x1 = Math.max(b.x1, x + hx);
      b.y1 = Math.max(b.y1, y + hy);
      b.z1 = Math.max(b.z1, z + hz);
      return b;
    };
    const groups = /* @__PURE__ */ new Map();
    for (const i of nodes) {
      const key = `${g.story[i]}:${isSupport(g.kind[i]) ? "c" : "s"}:${Math.floor(g.pos[3 * i] / cell)}:${Math.floor(g.pos[3 * i + 2] / cell)}`;
      let grp = groups.get(key);
      if (!grp) {
        grp = { m: 0 };
        groups.set(key, grp);
      }
      grp.m += g.mass[i];
      grp.any = grow(grp.any, i);
      if (hasCollider(g.kind[i])) grp.box = grow(grp.box, i);
    }
    const out = [];
    for (const { m, box, any } of groups.values()) {
      const b = box ?? any;
      out.push(RAPIER2.ColliderDesc.cuboid(
        Math.max(0.05, (b.x1 - b.x0) / 2),
        Math.max(0.05, (b.y1 - b.y0) / 2),
        Math.max(0.05, (b.z1 - b.z0) / 2)
      ).setTranslation((b.x0 + b.x1) / 2 - com0.x, (b.y0 + b.y1) / 2 - com0.y, (b.z0 + b.z1) / 2 - com0.z).setMass(m).setFriction(0.8).setRestitution(0.05));
    }
    return out;
  }
  /* ───────── 入口 2：每步物理 + 接触力事件 ───────── */
  /** 单楼独立运行时用；开放世界里改用 PhysicsWorld.step()（共享一次 world.step） */
  step() {
    this.world.step(this.eq);
    this.eq.drainContactForceEvents((ev) => {
      this.onForce(ev.collider1(), ev.collider2(), ev.totalForceMagnitude());
    });
    this.flush();
  }
  /** 处理本步累积的拆块请求与刚体预算回收 */
  flush() {
    for (const [id, F] of this.pendingFracture) {
      const c = this.chunks.get(id);
      if (c) this.fracture(c, F);
    }
    this.pendingFracture.clear();
    this.reclaim();
  }
  /** 由 PhysicsWorld 在事件分发时调用（多栋楼共享一个世界时，每个桥接层只认自己的碰撞体句柄） */
  onForce(a, b, F) {
    const cfg = this.cfg;
    for (const [x, y] of [[a, b], [b, a]]) {
      const ch = this.handleChunk.get(x);
      if (ch && this.chunks.has(ch.id) && F > cfg.toughK[ch.level] * ch.mass * G)
        this.pendingFracture.set(ch.id, Math.max(F, this.pendingFracture.get(ch.id) ?? 0));
      const node = this.handleNode.get(y);
      if (node !== void 0 && F > cfg.impactMinForce)
        this.solver.applyDamage(node, (F - cfg.impactMinForce) * cfg.impactK);
    }
  }
  /**
   * 拆块：0 整块 → 按层拆；1 层块 → 按 ~3m 网格拆；2 碎块 → 溶解成粒子。
   * 子块速度 = 父块线速度 + ω × r（保持整体运动）+ 随机散射（撞击越狠散得越开）。
   * 名额不够时：质量大的子块优先保留刚体身份，其余直接溶解成粒子（视觉保留、物理放弃）。
   */
  fracture(c, F) {
    const g = this.solver.g, cfg = this.cfg;
    if (c.level === 2) {
      this.dissolve(c);
      return;
    }
    const groups = /* @__PURE__ */ new Map();
    for (const i of c.nodes) {
      const key = c.level === 0 ? `${g.story[i]}` : `${g.story[i]}:${Math.floor(g.pos[3 * i] / 3)}:${Math.floor(g.pos[3 * i + 2] / 3)}`;
      (groups.get(key) ?? groups.set(key, []).get(key)).push(i);
    }
    const mass = (ns) => ns.reduce((s, i) => s + g.mass[i], 0);
    const list = [...groups.values()].sort((a, b) => mass(b) - mass(a));
    const room = Math.max(1, cfg.maxActiveBodies - this.chunks.size + 1);
    const keep = list.slice(0, room), dust = list.slice(room).flat();
    const q = c.body.rotation(), v = c.body.linvel(), w = c.body.angvel();
    const spread = cfg.scatter * Math.min(1, F / (cfg.toughK[c.level] * c.mass * G * 4));
    for (const grp of keep) {
      const id = this.nextId++;
      this.solver.reassign(grp, id);
      const r = qRot(q, sub(this.com(grp), c.com0));
      const rnd = { x: this.rng() - 0.5, y: this.rng() * 0.3, z: this.rng() - 0.5 };
      this.makeChunk(c.level + 1, grp, id, c, add(add(v, cross(w, r)), scale(rnd, 2 * spread)), w);
    }
    if (dust.length) {
      this.solver.retire(dust);
      dust.forEach((i) => this.onDebris?.(i));
    }
    this.removeChunk(c);
  }
  dissolve(c) {
    this.solver.retire(c.nodes);
    c.nodes.forEach((i) => this.onDebris?.(i));
    this.removeChunk(c);
  }
  /** 预算回收：超过 maxActiveBodies 时，先冻结睡眠/慢速块（变静态碎石，仍有碰撞），再溶解最小的碎块 */
  reclaim() {
    if (this.chunks.size <= this.cfg.maxActiveBodies) return;
    const cand = [...this.chunks.values()].filter((c) => c.level > 0).map((c) => {
      const v = c.body.linvel();
      return { c, speed: Math.hypot(v.x, v.y, v.z), sleep: c.body.isSleeping() };
    }).sort((a, b) => Number(b.sleep) - Number(a.sleep) || a.speed - b.speed);
    for (const { c, speed, sleep } of cand) {
      if (this.chunks.size <= this.cfg.maxActiveBodies) break;
      if (sleep || speed < 0.5) this.freeze(c);
      else if (c.level === 2) this.dissolve(c);
    }
  }
  freeze(c) {
    c.body.setBodyType(RAPIER2.RigidBodyType.Fixed, false);
    this.chunks.delete(c.id);
    this.frozen.set(c.id, c);
  }
  /* ───────── 小工具 ───────── */
  removeStatic(i) {
    const c = this.nodeCol.get(i);
    if (!c) return;
    this.world.removeCollider(c, true);
    this.nodeCol.delete(i);
    this.handleNode.delete(c.handle);
  }
  removeChunk(c) {
    for (const h of c.handles) this.handleChunk.delete(h);
    this.world.removeRigidBody(c.body);
    this.chunks.delete(c.id);
  }
  com(nodes) {
    const g = this.solver.g;
    let m = 0, x = 0, y = 0, z = 0;
    for (const i of nodes) {
      const w = g.mass[i];
      m += w;
      x += w * g.pos[3 * i];
      y += w * g.pos[3 * i + 1];
      z += w * g.pos[3 * i + 2];
    }
    return m > 0 ? { x: x / m, y: y / m, z: z / m } : ZERO;
  }
  /** 渲染同步 / 联机快照：只遍历活跃块；睡眠块 isSleeping() 为 true 时不必发送 */
  forEachChunk(cb) {
    for (const c of this.chunks.values()) cb(c, c.body.translation(), c.body.rotation(), c.body.isSleeping());
  }
  /** 含已冻结的碎石块：烘焙成"废墟"时需要全部最终位姿 */
  forEachChunkAll(cb) {
    for (const c of this.chunks.values()) cb(c, c.body.translation(), c.body.rotation());
    for (const c of this.frozen.values()) cb(c, c.body.translation(), c.body.rotation());
  }
  getChunk(id) {
    return this.chunks.get(id) ?? this.frozen.get(id);
  }
  get activeBodies() {
    return this.chunks.size;
  }
  /** 移除本楼在物理世界里的全部东西（静态碰撞体、动态/冻结块、固定刚体），用于"完成任务/重置" */
  dispose() {
    for (const c of this.nodeCol.values()) this.world.removeCollider(c, false);
    this.nodeCol.clear();
    this.handleNode.clear();
    for (const c of this.chunks.values()) this.world.removeRigidBody(c.body);
    for (const c of this.frozen.values()) this.world.removeRigidBody(c.body);
    this.chunks.clear();
    this.frozen.clear();
    this.handleChunk.clear();
    this.pendingFracture.clear();
    this.world.removeRigidBody(this.fixed);
  }
};

// src/elevator.ts
var Elevator = class {
  floors;
  floorY;
  pitY;
  y;
  v = 0;
  door = 0;
  // 0 全关 … 1 全开
  doorState = "closed";
  status = "ok";
  dir = 0;
  car;
  hall;
  // 轿内选层 / 层站呼梯（单按钮集选）
  crashSpeed = 0;
  ev = {};
  dwellT = 0;
  cfg = CONFIG.elevator;
  constructor(floorY, startFloor = 0) {
    this.floors = floorY.length;
    this.floorY = floorY;
    this.pitY = floorY[0] - this.cfg.pit;
    this.y = floorY[startFloor];
    this.car = new Array(this.floors).fill(false);
    this.hall = new Array(this.floors).fill(false);
  }
  /** 平层的楼层（容差内且速度≈0），否则 -1 */
  levelFloor() {
    if (Math.abs(this.v) > 0.05) return -1;
    for (let f = 0; f < this.floors; f++) if (Math.abs(this.y - this.floorY[f]) <= this.cfg.levelTol) return f;
    return -1;
  }
  /** 显示用楼层：最近的层 */
  displayFloor() {
    let best = 0, bd = 1e9;
    for (let f = 0; f < this.floors; f++) {
      const d = Math.abs(this.y - this.floorY[f]);
      if (d < bd) {
        bd = d;
        best = f;
      }
    }
    return best;
  }
  get operational() {
    return this.status === "ok";
  }
  pending(f) {
    return this.car[f] || this.hall[f];
  }
  anyPending() {
    return this.car.some(Boolean) || this.hall.some(Boolean);
  }
  /* ───────────── 按键 ───────────── */
  pressCar(f) {
    this.request(f, true);
  }
  pressHall(f) {
    this.request(f, false);
  }
  request(f, car) {
    if (!this.operational || f < 0 || f >= this.floors) return;
    const lvl = this.levelFloor();
    if (f === lvl) {
      if (this.doorState === "closed" || this.doorState === "closing") this.doorState = "opening";
      else if (this.doorState === "open") this.dwellT = this.cfg.dwell;
      return;
    }
    (car ? this.car : this.hall)[f] = true;
  }
  pressOpen() {
    if (this.operational && this.levelFloor() >= 0) {
      if (this.doorState === "open") this.dwellT = this.cfg.dwell;
      else if (this.doorState !== "opening") this.doorState = "opening";
    }
  }
  pressClose() {
    if (this.operational && this.doorState === "open") this.dwellT = Math.min(this.dwellT, 0.25);
  }
  setStatus(s) {
    if (this.status !== s) {
      this.status = s;
      this.ev.onStatus?.(s);
    }
  }
  /* ───────────── 每个模拟步 ───────────── */
  update(dt, health, doorBlocked) {
    const C3 = this.cfg;
    if (this.status === "detached" || this.status === "wrecked") return;
    if (this.status === "falling") {
      this.v -= 9.81 * dt;
      this.y += this.v * dt;
      if (this.y <= this.pitY) {
        this.y = this.pitY;
        this.crashSpeed = -this.v;
        this.v = 0;
        this.setStatus("wrecked");
        this.ev.onCrash?.(this.crashSpeed);
      }
      return;
    }
    if (this.status === "jammed") return;
    if (!health.machineOk) {
      this.setStatus("falling");
      return;
    }
    if (!health.shaftOk(this.displayFloor())) {
      this.v = 0;
      this.setStatus("jammed");
      return;
    }
    switch (this.doorState) {
      case "opening":
        this.door = Math.min(1, this.door + dt / C3.doorTime);
        if (this.door >= 1) {
          this.doorState = "open";
          this.dwellT = C3.dwell;
        }
        return;
      case "open":
        if (doorBlocked) this.dwellT = Math.max(this.dwellT, 1.2);
        this.dwellT -= dt;
        if (this.dwellT <= 0) this.doorState = "closing";
        return;
      case "closing":
        if (doorBlocked) {
          this.doorState = "opening";
          return;
        }
        this.door = Math.max(0, this.door - dt / C3.doorTime);
        if (this.door <= 0) this.doorState = "closed";
        return;
      case "closed":
        break;
    }
    const lvl = this.levelFloor();
    if (lvl >= 0 && this.pending(lvl)) {
      this.car[lvl] = false;
      this.hall[lvl] = false;
      this.doorState = "opening";
      return;
    }
    const target = this.chooseTarget();
    if (target < 0) {
      this.v = 0;
      if (lvl < 0) this.snapToNearest();
      return;
    }
    const ty = this.floorY[target], dist = ty - this.y, ad = Math.abs(dist);
    const vDes = Math.sign(dist) * Math.min(C3.speed, Math.sqrt(2 * C3.accel * Math.max(0, ad - 2e-3)));
    const dv = vDes - this.v, maxDv = C3.accel * dt;
    this.v += Math.max(-maxDv, Math.min(maxDv, dv));
    this.y += this.v * dt;
    if (ad < 0.01 && Math.abs(this.v) < 0.12) {
      this.y = ty;
      this.v = 0;
      this.car[target] = false;
      this.hall[target] = false;
      this.doorState = "opening";
      this.ev.onArrive?.(target);
    }
  }
  /** SCAN：继续当前方向服务前方请求；前方没有则反向；都没有则停靠 */
  chooseTarget() {
    const stopDist = this.v * this.v / (2 * this.cfg.accel);
    const ahead = (dir) => {
      let best = -1, bd = 1e9;
      for (let f = 0; f < this.floors; f++) {
        if (!this.pending(f)) continue;
        const d = (this.floorY[f] - this.y) * dir;
        if (d < -0.05) continue;
        if (Math.abs(this.v) > 0.3 && d < stopDist - 0.05) continue;
        if (d < bd) {
          bd = d;
          best = f;
        }
      }
      return best;
    };
    if (this.dir === 0) {
      let best = -1, bd = 1e9;
      for (let f = 0; f < this.floors; f++) if (this.pending(f)) {
        const d = Math.abs(this.floorY[f] - this.y);
        if (d < bd) {
          bd = d;
          best = f;
        }
      }
      if (best >= 0) this.dir = this.floorY[best] >= this.y ? 1 : -1;
      return best;
    }
    let t = ahead(this.dir);
    if (t < 0) {
      this.dir = this.dir === 1 ? -1 : 1;
      t = ahead(this.dir);
    }
    if (t < 0) this.dir = 0;
    return t;
  }
  snapToNearest() {
    const f = this.displayFloor();
    if (Math.abs(this.y - this.floorY[f]) < 0.2) this.y += (this.floorY[f] - this.y) * 0.2;
  }
};

// src/elevator-view.ts
import * as THREE7 from "three";

// src/rope.ts
var Rope = class {
  n;
  x;
  y;
  z;
  px;
  py;
  pz;
  free = false;
  seg = 1;
  constructor(n) {
    this.n = n;
    const m = n + 1;
    this.x = new Float32Array(m);
    this.y = new Float32Array(m);
    this.z = new Float32Array(m);
    this.px = new Float32Array(m);
    this.py = new Float32Array(m);
    this.pz = new Float32Array(m);
  }
  /** 把缆摆成 (x,yTop,z) → (x,yBot,z) 的竖直线（完好状态） */
  setStraight(x, z, yTop, yBot) {
    this.seg = Math.max(0.05, (yTop - yBot) / this.n);
    for (let i = 0; i <= this.n; i++) {
      const y = yTop + (yBot - yTop) * (i / this.n);
      this.x[i] = this.px[i] = x;
      this.y[i] = this.py[i] = y;
      this.z[i] = this.pz[i] = z;
    }
  }
  /** 断裂：上端自由；按 whip（m/s）给越靠上越大的横向速度 */
  snap(whipX, whipZ) {
    this.free = true;
    for (let i = 0; i <= this.n; i++) {
      const w = Math.pow(1 - i / this.n, 1.5), dt = 1 / 60;
      this.px[i] = this.x[i] - whipX * w * dt;
      this.pz[i] = this.z[i] - whipZ * w * dt;
    }
  }
  /** pin：下端（i=n）跟随的位置（轿厢顶）；floor：底坑地面高度 */
  step(dt, pin, floor) {
    if (!this.free) return;
    const n = this.n, g = -9.81 * dt * dt, damp = 0.995;
    for (let i = 0; i <= n; i++) {
      const vx = (this.x[i] - this.px[i]) * damp, vy = (this.y[i] - this.py[i]) * damp, vz = (this.z[i] - this.pz[i]) * damp;
      this.px[i] = this.x[i];
      this.py[i] = this.y[i];
      this.pz[i] = this.z[i];
      this.x[i] += vx;
      this.y[i] += vy + g;
      this.z[i] += vz;
    }
    for (let it = 0; it < 8; it++) {
      if (pin) {
        this.x[n] = pin.x;
        this.y[n] = pin.y;
        this.z[n] = pin.z;
      }
      for (let i = 0; i < n; i++) {
        const dx = this.x[i + 1] - this.x[i], dy = this.y[i + 1] - this.y[i], dz = this.z[i + 1] - this.z[i];
        const d = Math.hypot(dx, dy, dz) || 1e-6, k = (d - this.seg) / d;
        const wA = 0.5, wB = pin && i + 1 === n ? 0 : 0.5, sum = wA + wB, a = wA / sum, b = wB / sum;
        this.x[i] += dx * k * a;
        this.y[i] += dy * k * a;
        this.z[i] += dz * k * a;
        this.x[i + 1] -= dx * k * b;
        this.y[i + 1] -= dy * k * b;
        this.z[i + 1] -= dz * k * b;
      }
      for (let i = 0; i <= n; i++) if (this.y[i] < floor) {
        this.y[i] = floor;
        this.py[i] = floor;
      }
    }
  }
  length() {
    let L = 0;
    for (let i = 0; i < this.n; i++) L += Math.hypot(this.x[i + 1] - this.x[i], this.y[i + 1] - this.y[i], this.z[i + 1] - this.z[i]);
    return L;
  }
};

// src/elevator-view.ts
var ElevatorView = class {
  constructor(L, mats2) {
    this.L = L;
    const E = CONFIG.elevator, n = L.floors;
    this.floorAlive = new Array(n).fill(true);
    const box = (w, h, d) => {
      const g = new THREE7.BoxGeometry(w, h, d);
      this.owned.push(g);
      return g;
    };
    const mesh = (g, m, x, y, z) => {
      const o = new THREE7.Mesh(g, m);
      o.position.set(x, y, z);
      o.castShadow = false;
      this.cabin.add(o);
      return o;
    };
    const hw = E.cabinHW, hd = E.cabinHD, H = E.cabinH, dark = new THREE7.MeshStandardMaterial({ color: "#1b2326", roughness: 0.6 });
    this.owned.push(dark);
    mesh(box(hw * 2, 0.06, hd * 2), dark, 0, -0.03, 0);
    mesh(box(hw * 2, 0.05, hd * 2), mats2.metal, 0, H, 0);
    mesh(box(hw * 1.4, 0.02, hd * 1.5), mats2.light, 0, H - 0.03, 0);
    mesh(box(hw * 2, H, 0.05), mats2.metal, 0, H / 2, -hd);
    mesh(box(0.05, H, hd * 2), mats2.metal, -hw, H / 2, 0);
    mesh(box(0.05, H, hd * 2), mats2.metal, hw, H / 2, 0);
    for (const s of [-1, 1]) {
      const l = mesh(box(0.55, 2.1, 0.04), mats2.metal, s * 0.275, 1.05, hd);
      this.leaf.push(l);
    }
    mesh(box(hw * 2, H - 2.1, 0.05), mats2.metal, 0, 2.1 + (H - 2.1) / 2, hd);
    const dm = new THREE7.MeshBasicMaterial({ map: this.disp.tex });
    this.owned.push(dm);
    const dsp = new THREE7.Mesh(new THREE7.PlaneGeometry(0.34, 0.17), dm);
    this.owned.push(dsp.geometry);
    dsp.position.set(hw - 0.03, 1.95, 0.35);
    dsp.rotation.y = -Math.PI / 2;
    this.cabin.add(dsp);
    this.group.add(this.cabin);
    this.landing = new THREE7.InstancedMesh(box(0.55, 2.1, 0.05), mats2.metal, n * 2);
    this.landing.instanceMatrix.setUsage(THREE7.DynamicDrawUsage);
    this.landing.frustumCulled = false;
    this.panels = new THREE7.InstancedMesh(box(0.13, 0.26, 0.04), new THREE7.MeshStandardMaterial({ color: "#ffffff", emissive: "#ffffff", emissiveIntensity: 1 }), n);
    this.owned.push(this.panels.material);
    this.panels.frustumCulled = false;
    for (let f = 0; f < n; f++) {
      this.panels.setMatrixAt(f, this.m4.makeTranslation(L.panel.x, L.floorY[f] + 1.2, L.panel.z));
      this.panels.setColorAt(f, this.col.set("#40525a"));
    }
    this.group.add(this.landing, this.panels);
    const top = L.floorY[n - 1] + E.cabinH + 1.2, bot = L.floorY[0] - E.pit;
    const railM = new THREE7.MeshStandardMaterial({ color: "#59666b", roughness: 0.5, metalness: 0.7 });
    this.owned.push(railM);
    for (const sx of [-1, 1]) {
      const r = new THREE7.Mesh(box(0.06, top - bot, 0.08), railM);
      r.position.set(L.cx + sx * (L.hw - 0.06), (top + bot) / 2, L.cz);
      this.rails.add(r);
    }
    this.cw = new THREE7.Mesh(box(0.7, 1.7, 0.22), dark);
    this.cw.position.set(L.cx, 0, L.cz - L.hd + 0.3);
    this.rails.add(this.cw);
    this.group.add(this.rails);
    this.ropeGeo.setAttribute("position", new THREE7.BufferAttribute(this.ropePos, 3).setUsage(THREE7.DynamicDrawUsage));
    const ropeMat = new THREE7.LineBasicMaterial({ color: "#14181b" });
    this.owned.push(ropeMat, this.ropeGeo);
    const ropeLine = new THREE7.Line(this.ropeGeo, ropeMat);
    ropeLine.frustumCulled = false;
    this.group.add(ropeLine);
    this.rope.setStraight(L.cx, L.cz, L.floorY[n - 1] + E.cabinH + 1.2, L.floorY[0] + E.cabinH);
    this.update(null, null);
  }
  group = new THREE7.Group();
  floorAlive;
  cabin = new THREE7.Group();
  leaf = [];
  landing;
  panels;
  rails = new THREE7.Group();
  cw;
  disp = makeFloorDisplay();
  lastDisp = "";
  lastLanding = "";
  lastHall = "";
  /* 钢缆：完好时每帧摆直（曳引轮→轿厢顶）；坠落/脱离瞬间 snap 成 Verlet 链甩动，下端钉在轿厢顶 */
  rope = new Rope(16);
  ropePos = new Float32Array((this.rope.n + 1) * 3);
  ropeGeo = new THREE7.BufferGeometry();
  ropeFree = false;
  cabinGoneFlag = false;
  owned = [];
  m4 = new THREE7.Matrix4();
  p = new THREE7.Vector3();
  q = new THREE7.Quaternion();
  one = new THREE7.Vector3(1, 1, 1);
  col = new THREE7.Color();
  setFloorAlive(alive) {
    this.floorAlive = alive;
    this.lastLanding = "";
    this.lastHall = "";
  }
  hideCabin() {
    this.cabin.visible = false;
    this.cabinGoneFlag = true;
  }
  update(el, pose, dt = 0) {
    if (!el) return;
    const L = this.L, E = CONFIG.elevator, n = L.floors, intact = el.status === "ok" || el.status === "jammed";
    if (pose) {
      this.cabin.position.copy(pose.pos);
      this.cabin.quaternion.copy(pose.quat);
    } else {
      this.cabin.position.set(L.cx, el.y, L.cz);
      this.cabin.quaternion.identity();
    }
    {
      let tx = L.cx, ty = el.y + E.cabinH, tz = L.cz;
      if (pose) {
        this.p.set(0, E.cabinH, 0).applyQuaternion(pose.quat);
        tx = pose.pos.x + this.p.x;
        ty = pose.pos.y + this.p.y;
        tz = pose.pos.z + this.p.z;
      }
      if (!this.ropeFree && (el.status === "falling" || el.status === "detached")) {
        this.rope.snap(2.4, 1.6);
        this.ropeFree = true;
      }
      if (this.ropeFree) {
        if (dt > 0) this.rope.step(dt, this.cabinGoneFlag ? null : { x: tx, y: ty, z: tz }, el.pitY);
      } else this.rope.setStraight(L.cx, L.cz, L.floorY[n - 1] + E.cabinH + 1.2, ty);
      for (let i = 0; i <= this.rope.n; i++) {
        this.ropePos[3 * i] = this.rope.x[i];
        this.ropePos[3 * i + 1] = this.rope.y[i];
        this.ropePos[3 * i + 2] = this.rope.z[i];
      }
      this.ropeGeo.getAttribute("position").needsUpdate = true;
    }
    for (let i = 0; i < 2; i++) this.leaf[i].position.x = (i === 0 ? -1 : 1) * (0.275 + el.door * 0.55);
    this.rails.visible = intact;
    this.cw.position.y = L.floorY[n - 1] + E.cabinH + 0.9 - el.y + L.floorY[0];
    const key = `${el.displayFloor()}|${el.dir}|${el.status}`;
    if (key !== this.lastDisp) {
      this.lastDisp = key;
      this.disp.draw(el.displayFloor(), el.dir, el.status !== "ok");
    }
    let lvl = -1;
    if (intact) {
      for (let f = 0; f < n; f++) if (Math.abs(el.y - L.floorY[f]) < 0.05) {
        lvl = f;
        break;
      }
    }
    const lk = `${lvl}|${el.door.toFixed(3)}|${this.floorAlive.join("")}`;
    if (lk !== this.lastLanding) {
      this.lastLanding = lk;
      for (let f = 0; f < n; f++) for (let i = 0; i < 2; i++) {
        const d = f === lvl ? el.door : 0, s = i === 0 ? -1 : 1;
        if (!this.floorAlive[f]) {
          this.landing.setMatrixAt(f * 2 + i, this.m4.makeScale(0, 0, 0));
          continue;
        }
        this.p.set(L.cx + s * (0.275 + d * 0.55), L.floorY[f] + 1.05, L.frontZ);
        this.landing.setMatrixAt(f * 2 + i, this.m4.compose(this.p, this.q.identity(), this.one));
      }
      this.landing.instanceMatrix.needsUpdate = true;
    }
    const hk = el.hall.map(Number).join("") + el.status + this.floorAlive.join("");
    if (hk !== this.lastHall) {
      this.lastHall = hk;
      for (let f = 0; f < n; f++) {
        if (!this.floorAlive[f]) {
          this.panels.setMatrixAt(f, this.m4.makeScale(0, 0, 0));
          continue;
        }
        this.panels.setMatrixAt(f, this.m4.makeTranslation(L.panel.x, L.floorY[f] + 1.2, L.panel.z));
        this.panels.setColorAt(f, this.col.set(el.status !== "ok" && el.status !== "detached" ? "#ff4a2a" : el.hall[f] ? "#ffb347" : "#40525a"));
      }
      this.panels.instanceMatrix.needsUpdate = true;
      if (this.panels.instanceColor) this.panels.instanceColor.needsUpdate = true;
    }
  }
  dispose() {
    this.landing.dispose();
    this.panels.dispose();
    this.owned.forEach((o) => o.dispose());
    this.disp.tex.dispose();
  }
};

// src/cabinrider.ts
function qRot2(q, v) {
  const [x, y, z] = v, ux = q.x, uy = q.y, uz = q.z, w = q.w;
  const tx = uy * z - uz * y + w * x, ty = uz * x - ux * z + w * y, tz = ux * y - uy * x + w * z;
  return [x + 2 * (uy * tz - uz * ty), y + 2 * (uz * tx - ux * tz), z + 2 * (ux * ty - uy * tx)];
}
var qInv = (q) => ({ x: -q.x, y: -q.y, z: -q.z, w: q.w });
var CabinRider = class {
  constructor(radius = 0.3, height = 1.75) {
    this.radius = radius;
    this.height = height;
  }
  lx = 0;
  ly = 0;
  lz = 0;
  // 脚底在轿厢局部系的位置
  vx = 0;
  vy = 0;
  vz = 0;
  // 相对轿厢的速度
  grounded = true;
  /** 0 = 正常重量，1 = 完全失重（给镜头/字幕用） */
  weightless = 0;
  /** 此刻玩家感受到的"重力倍数"（1 = 正常，>2 = 被压得喘不过气） */
  gFeel = 1;
  ev = {};
  enter(lx, ly, lz, vy = 0) {
    this.lx = lx;
    this.ly = ly;
    this.lz = lz;
    this.vx = 0;
    this.vy = vy;
    this.vz = 0;
    this.grounded = ly < 0.02;
  }
  /** mx,mz：玩家想沿轿厢局部 x/z 方向走的输入（-1..1），仅在着地时有效 */
  update(dt, f, mx, mz, walk) {
    const gl = qRot2(qInv(f.q), [-f.ax, -9.81 - f.ay, -f.az]);
    const gmag = Math.hypot(gl[0], gl[1], gl[2]);
    this.gFeel = gmag / 9.81;
    this.weightless = Math.max(0, Math.min(1, 1 - gmag / 4));
    if (f.dvY) {
      this.vy -= f.dvY;
      this.grounded = false;
    }
    const r = this.radius, top = f.H - this.height;
    const standing = this.grounded && gl[1] < -3;
    if (standing) {
      const ax = mx * walk * 6, az = mz * walk * 6;
      this.vx += (ax - this.vx) * Math.min(1, 10 * dt);
      this.vz += (az - this.vz) * Math.min(1, 10 * dt);
      this.vy = Math.min(this.vy, 0);
    } else {
      this.vx += gl[0] * dt;
      this.vy += gl[1] * dt;
      this.vz += gl[2] * dt;
      this.vx *= 1 - 0.1 * dt;
      this.vz *= 1 - 0.1 * dt;
    }
    if (!standing && this.grounded) {
      this.vx += gl[0] * dt;
      this.vz += gl[2] * dt;
    }
    this.vy += standing ? 0 : 0;
    this.lx += this.vx * dt;
    this.ly += this.vy * dt;
    this.lz += this.vz * dt;
    const hit = (v, where) => {
      const m = Math.abs(v);
      if (m > 3) this.ev.onImpact?.(m, where);
    };
    if (this.ly < 0) {
      this.ly = 0;
      if (this.vy < 0) {
        hit(this.vy, "floor");
        this.vy = -this.vy * 0.2;
        if (this.vy < 0.4) {
          this.vy = 0;
        }
      }
      this.vx *= 0.8;
      this.vz *= 0.8;
    }
    if (this.ly > top) {
      this.ly = top;
      if (this.vy > 0) {
        hit(this.vy, "ceiling");
        this.vy = -this.vy * 0.2;
      }
    }
    const wx = f.hw - r, wz = f.hd - r;
    if (this.lx > wx) {
      this.lx = wx;
      if (this.vx > 0) {
        hit(this.vx, "wall");
        this.vx = -this.vx * 0.2;
      }
    }
    if (this.lx < -wx) {
      this.lx = -wx;
      if (this.vx < 0) {
        hit(this.vx, "wall");
        this.vx = -this.vx * 0.2;
      }
    }
    if (this.lz > wz) {
      this.lz = wz;
      if (this.vz > 0) {
        hit(this.vz, "wall");
        this.vz = -this.vz * 0.2;
      }
    }
    if (this.lz < -wz) {
      this.lz = -wz;
      if (this.vz < 0) {
        hit(this.vz, "wall");
        this.vz = -this.vz * 0.2;
      }
    }
    this.grounded = this.ly <= 1e-3 && gl[1] < -1;
  }
  /** 脚底世界坐标 */
  world(f, out) {
    const r = qRot2(f.q, [this.lx, this.ly, this.lz]);
    out[0] = f.px + r[0];
    out[1] = f.py + r[1];
    out[2] = f.pz + r[2];
  }
};

// src/building.ts
function boxGeo(w, h, d, texM = 1) {
  const g = new THREE8.BoxGeometry(w, h, d);
  const uv = g.getAttribute("uv");
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) {
    const i = f * 4 + v;
    uv.setXY(i, uv.getX(i) * dims[f][0] / texM, uv.getY(i) * dims[f][1] / texM);
  }
  uv.needsUpdate = true;
  return g;
}
var XR = ["#2fd0d8", "#e8c96a", "#ff6a3d"].map((c) => new THREE8.Color(c));
function utilColor(u, out) {
  const t = Math.max(0, Math.min(1, (u - 0.3) / 0.8));
  if (t < 0.5) out.copy(XR[0]).lerp(XR[1], t * 2);
  else out.copy(XR[1]).lerp(XR[2], (t - 0.5) * 2);
}
function disposeTree(o) {
  o.traverse((n) => {
    const m = n;
    if (m.geometry && !n.isSprite) m.geometry.dispose();
    const mat = m.material;
    if (mat) mat.dispose();
  });
}
var ZERO_M = new THREE8.Matrix4().makeScale(0, 0, 0);
var ONE = new THREE8.Vector3(1, 1, 1);
var IDQ = new THREE8.Quaternion();
var Building = class {
  constructor(env, lot) {
    this.env = env;
    this.lot = lot;
    const L = this.layout = buildLayout(lot.archetype, { x: lot.x, z: lot.z });
    this.graph = new BuildingGraph(L.specs, L.stories);
    this.cfgSolver = makeConfig(CONFIG.solver.designSF, { rStable: CONFIG.solver.rStable, uWarn: CONFIG.solver.uWarn, uCreep: CONFIG.solver.uCreep, crushHold: CONFIG.solver.crushHold });
    this.dmgLoss = this.cfgSolver.damageCapLoss;
    calibrate(this.graph, this.cfgSolver);
    for (const i of L.preDamaged) this.graph.hp[i] *= CONFIG.building.preDamagedHp;
    this.dustScale = env.tier.dust / CONFIG.tiers.mid.dust;
    for (const f2 of L.facade) for (const c of [f2.colA, f2.colB]) {
      const a = this.facadeByColumn.get(c);
      if (a) a.push(f2);
      else this.facadeByColumn.set(c, [f2]);
    }
    for (const [s, l] of L.slabLights) {
      const a = this.lightsBySlab.get(s);
      if (a) a.push(l);
      else this.lightsBySlab.set(s, [l]);
    }
    const g = this.graph, n = g.n;
    for (let i = 0; i < n; i++) if (g.kind[i] === 0 /* Column */ || g.kind[i] === 2 /* Core */) this.columns.push(i);
    this.nodeGroup = new Int16Array(n).fill(-1);
    this.nodeSlot = new Int32Array(n);
    this.hidden = new Uint8Array(n);
    this.tint = new Float32Array(n);
    const byKey = /* @__PURE__ */ new Map();
    for (let i = 0; i < n; i++) {
      const key = `${g.kind[i]}:${L.matOf[i]}:${Math.round(g.half[3 * i] * 100)}:${Math.round(g.half[3 * i + 1] * 100)}:${Math.round(g.half[3 * i + 2] * 100)}`;
      (byKey.get(key) ?? byKey.set(key, []).get(key)).push(i);
      this.tint[i] = 0.9 + i * 2654435761 % 1e3 / 1e3 * 0.18;
    }
    for (const nodes of byKey.values()) {
      const i0 = nodes[0], kind = g.kind[i0], mat = L.matOf[i0];
      const geo = boxGeo(g.half[3 * i0] * 2, g.half[3 * i0 + 1] * 2, g.half[3 * i0 + 2] * 2);
      const pair = env.mats.pair(mat, L.style);
      const mesh = new THREE8.InstancedMesh(geo, pair.normal, nodes.length);
      mesh.instanceMatrix.setUsage(THREE8.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.castShadow = mat !== MAT.LIGHT && mat !== MAT.GLASS;
      mesh.receiveShadow = mat !== MAT.LIGHT;
      const gi = this.groups.length;
      nodes.forEach((i, slot) => {
        this.nodeGroup[i] = gi;
        this.nodeSlot[i] = slot;
        mesh.setMatrixAt(slot, this.m4.makeTranslation(g.pos[3 * i], g.pos[3 * i + 1], g.pos[3 * i + 2]));
        mesh.setColorAt(slot, this.col.setRGB(this.tint[i], this.tint[i], this.tint[i]));
      });
      this.groups.push({ kind, mat, mesh, nodes, normal: pair.normal, xray: pair.xray, dynColor: pair.dynColor });
      this.owned.push(geo);
      this.root.add(mesh);
    }
    this.dirty = new Uint8Array(this.groups.length);
    const E = L.elevator;
    this.elevator = new Elevator(E.floorY, 0);
    this.elevator.ev.onCrash = (sp) => {
      this.pendingDvY = sp;
      this.env.hooks.onCabinCrash(sp, E.cx, this.elevator.y, E.cz);
    };
    this.view = new ElevatorView(E, env.mats);
    this.floorAlive = new Array(E.floors).fill(true);
    this.root.add(this.view.group);
    const gg = this.graph;
    this.health = {
      get machineOk() {
        return gg.state[E.machineNode] <= 1 /* Overloaded */;
      },
      shaftOk: (f2) => {
        const a = E.anchor[f2];
        return gg.state[a] <= 1 /* Overloaded */ && gg.state[a + 1] <= 1 /* Overloaded */ && gg.state[a + 2] <= 1 /* Overloaded */;
      }
    };
    const m = CONFIG.tools.safeMargin, f = L.footprint, x0 = f.minX - m, x1 = f.maxX + m, z0 = f.minZ - m, z1 = f.maxZ + m, dash = dashTexture();
    this.owned.push(dash);
    const rib = (cx, cz, len, rot) => {
      const t = dash.clone();
      t.needsUpdate = true;
      t.repeat.set(len / 1.6, 1);
      const mat = new THREE8.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.85, depthWrite: false });
      this.owned.push(mat, t);
      const geo = new THREE8.PlaneGeometry(len, 0.22);
      this.owned.push(geo);
      const r = new THREE8.Mesh(geo, mat);
      r.rotation.set(-Math.PI / 2, 0, rot);
      r.position.set(cx, 0.16, cz);
      this.ribbon.add(r);
    };
    rib((x0 + x1) / 2, z0, x1 - x0, 0);
    rib((x0 + x1) / 2, z1, x1 - x0, 0);
    rib(x0, (z0 + z1) / 2, z1 - z0, Math.PI / 2);
    rib(x1, (z0 + z1) / 2, z1 - z0, Math.PI / 2);
    this.ribbon.visible = false;
    this.root.add(this.ribbon);
    env.scene.add(this.root);
    this.updateColors(true);
    this.refreshAlive();
    this.view.update(this.elevator, null);
  }
  layout;
  graph;
  elevator;
  root = new THREE8.Group();
  mode = "dormant";
  solver = null;
  bridge = null;
  simTime = 0;
  lastEventTime = -99;
  failed = false;
  times = { solver: 0, physics: 0 };
  cfgSolver;
  view;
  groups = [];
  nodeGroup;
  nodeSlot;
  hidden;
  tint;
  dirty;
  columns = [];
  // Column + Core：透视着色/超载颤抖用
  facadeByColumn = /* @__PURE__ */ new Map();
  lightsBySlab = /* @__PURE__ */ new Map();
  charges = [];
  chargesArmed = false;
  labelCache = /* @__PURE__ */ new Map();
  ribbon = new THREE8.Group();
  owned = [];
  dustScale = 1;
  dmgLoss;
  floorAlive;
  aliveT = 0;
  health;
  riding = false;
  cabinChunk = -1;
  cabinY0 = 0;
  cabinGone = false;
  cabinAnchor = -1;
  /* 事故骑乘（cabinrider）：pendingDvY = 轿厢速度的一次性突变（撞底/安全钳急刹），由 cabinFrame 消费一次 */
  pendingDvY = 0;
  prevChunkVel = new THREE8.Vector3();
  chunkVelOk = false;
  riderSpentStatus = "";
  // 骑乘者在该状态下已交还普通物理 → 同状态不再重启会话（防原地反复接管）
  goneCause = "debris";
  poseP = new THREE8.Vector3();
  poseQ = new THREE8.Quaternion();
  pose = { pos: this.poseP, quat: this.poseQ };
  m4 = new THREE8.Matrix4();
  q = new THREE8.Quaternion();
  v3 = new THREE8.Vector3();
  v3b = new THREE8.Vector3();
  col = new THREE8.Color();
  xray = false;
  hover = -1;
  colorT = 0;
  time = 0;
  trickleT = 0;
  sleepDone = /* @__PURE__ */ new Set();
  prevSpeed = /* @__PURE__ */ new Map();
  lastImpact = /* @__PURE__ */ new Map();
  awake = 0;
  shaking = /* @__PURE__ */ new Set();
  shakeTmp = /* @__PURE__ */ new Set();
  /* ───────────────────────── 模式切换 ───────────────────────── */
  /** 休眠 → 激活：挂上求解器与刚体桥接（静态碰撞体此时才创建），显示安全线 */
  activate() {
    if (this.mode !== "dormant") return;
    const solver = this.solver = new StructureSolver(this.graph, this.cfgSolver);
    const bridge = this.bridge = new RigidBridge(this.env.physics.world, solver, { ...DEFAULT_BRIDGE, ...CONFIG.bridge, maxActiveBodies: this.env.tier.activeBodies });
    bridge.onDebris = (n) => this.dissolveNode(n);
    bridge.onChunk = (c, p) => this.onChunk(c, p);
    this.env.physics.attach(bridge);
    this.mode = "active";
    this.ribbon.visible = true;
    this.failed = false;
  }
  /** 激活 → 废墟：固化最终位姿，拆掉求解器与物理，视觉保留 */
  finish() {
    if (this.mode !== "active" || !this.bridge) return;
    this.bridge.forEachChunkAll((c, pos, rot) => this.writeChunk(c, pos, rot));
    for (let gi = 0; gi < this.groups.length; gi++) this.groups[gi].mesh.instanceMatrix.needsUpdate = true;
    this.env.physics.detach(this.bridge);
    this.bridge.dispose();
    this.bridge = null;
    this.solver = null;
    for (const c of this.charges) {
      this.root.remove(c.obj);
      disposeTree(c.obj);
    }
    this.charges = [];
    this.chargesArmed = false;
    this.ribbon.visible = false;
    this.hover = -1;
    if (this.xray) this.setXray(false);
    this.mode = "ruin";
  }
  setTier(t) {
    this.env.tier = t;
    this.dustScale = t.dust / CONFIG.tiers.mid.dust;
    if (this.bridge) this.bridge.cfg.maxActiveBodies = t.activeBodies;
  }
  /* ───────────────────────── 拾取 ───────────────────────── */
  pick(o, d, maxDist) {
    if (this.mode !== "active") return null;
    const g = this.graph;
    let best = -1, bt = maxDist, bAxis = 0, bSign = 1;
    const oa = [o.x, o.y, o.z], da = [d.x, d.y, d.z];
    for (let i = 0; i < g.n; i++) {
      if (g.state[i] > 1 /* Overloaded */ || this.hidden[i]) continue;
      let t0 = 0, t1 = bt, axis = -1, sign = 1, miss = false;
      for (let a = 0; a < 3; a++) {
        const c = g.pos[3 * i + a], h = g.half[3 * i + a], lo = c - h, hi = c + h;
        if (Math.abs(da[a]) < 1e-9) {
          if (oa[a] < lo || oa[a] > hi) {
            miss = true;
            break;
          }
          continue;
        }
        const inv = 1 / da[a];
        let ta = (lo - oa[a]) * inv, tb = (hi - oa[a]) * inv;
        if (ta > tb) {
          const s = ta;
          ta = tb;
          tb = s;
        }
        if (ta > t0) {
          t0 = ta;
          axis = a;
          sign = da[a] > 0 ? -1 : 1;
        }
        if (tb < t1) t1 = tb;
        if (t1 < t0) {
          miss = true;
          break;
        }
      }
      if (miss || axis < 0 || t0 >= bt) continue;
      bt = t0;
      best = i;
      bAxis = axis;
      bSign = sign;
    }
    if (best < 0) return null;
    const normal = new THREE8.Vector3();
    normal.setComponent(bAxis, bSign);
    return { node: best, point: o.clone().addScaledVector(d, bt), normal, dist: bt };
  }
  setHover(node) {
    this.hover = node;
  }
  /* ───────────────────────── 工具 ───────────────────────── */
  hammer(p) {
    if (!this.solver) return;
    this.solver.applyDamage(p.node, CONFIG.tools.hammerDamage);
    const { x, y, z } = p.point, glass = this.layout.matOf[p.node] === MAT.GLASS;
    this.env.fx.dust.emit(x, y, z, Math.round(7 * this.dustScale), { speed: 1.4, size: 1, life: 2.6, spread: 0.2 });
    this.env.fx.bits.emit(x, y, z, Math.round(5 * this.dustScale), 4, 0.1, glass);
    this.env.hooks.onImpact(x, y, z, 0.5);
  }
  placeCharge(p, delay) {
    if (this.chargesArmed) return "armed";
    if (this.charges.length >= CONFIG.tools.maxCharges) return "full";
    const obj = new THREE8.Group();
    const body = new THREE8.Mesh(boxGeo(0.34, 0.2, 0.12, 0.3), new THREE8.MeshStandardMaterial({ color: "#2a373e", roughness: 0.6 }));
    const led = new THREE8.Mesh(new THREE8.SphereGeometry(0.035, 8, 6), new THREE8.MeshBasicMaterial({ color: "#f4c968" }));
    led.position.set(0.11, 0.06, 0.075);
    const stripe = new THREE8.Mesh(boxGeo(0.34, 0.03, 0.125, 0.3), new THREE8.MeshBasicMaterial({ color: "#d9a640" }));
    stripe.position.y = -0.05;
    const key = delay.toFixed(1);
    let lt = this.labelCache.get(key);
    if (!lt) {
      lt = labelTexture(delay === 0 ? "0" : key + "s");
      this.labelCache.set(key, lt);
    }
    const label = new THREE8.Sprite(new THREE8.SpriteMaterial({ map: lt, transparent: true, depthWrite: false, fog: false }));
    label.scale.set(0.5, 0.25, 1);
    label.position.set(0, 0.28, 0.1);
    obj.add(body, led, stripe, label);
    obj.position.copy(p.point).addScaledVector(p.normal, 0.07);
    obj.quaternion.setFromUnitVectors(new THREE8.Vector3(0, 0, 1), p.normal);
    this.root.add(obj);
    this.charges.push({ pos: obj.position.clone(), delay, fireAt: 0, fired: false, obj, led });
    return "ok";
  }
  get chargeCount() {
    return this.charges.length;
  }
  get armed() {
    return this.chargesArmed;
  }
  get pendingCharges() {
    return this.charges.filter((c) => !c.fired).length;
  }
  detonate() {
    if (this.chargesArmed) return -1;
    const live = this.charges.filter((c) => !c.fired);
    if (live.length === 0) return 0;
    this.chargesArmed = true;
    for (const c of live) c.fireAt = this.simTime + c.delay;
    return live.length;
  }
  tickCharges() {
    if (!this.chargesArmed || !this.solver) return;
    const T2 = CONFIG.tools, fx2 = this.env.fx;
    for (const c of this.charges) {
      if (c.fired || this.simTime < c.fireAt) continue;
      c.fired = true;
      c.obj.visible = false;
      const { x, y, z } = c.pos;
      this.solver.applyBlast(x, y, z, T2.chargeRadius, T2.chargeEnergy);
      const s = this.dustScale;
      fx2.flash.fire(x, y, z, 7);
      fx2.dust.emit(x, y, z, Math.round(46 * s), { speed: 5.5, up: 0.4, size: 2.8, growth: 1.8, life: 5.5, spread: 0.8 });
      fx2.bits.emit(x, y, z, Math.round(16 * s), 9, 0.2);
      this.env.hooks.onBlast(x, y, z);
      this.lastEventTime = this.simTime;
    }
    if (this.charges.every((c) => c.fired)) {
      this.chargesArmed = false;
      for (const c of this.charges) {
        this.root.remove(c.obj);
        disposeTree(c.obj);
      }
      this.charges = [];
    }
  }
  /* ───────────────────────── 模拟步 ───────────────────────── */
  /** 激活态：定时雷 → 求解器 → 事件分发（转刚体）。Rapier 步进由 PhysicsWorld 统一做一次 */
  preStep(dt) {
    this.simTime += dt;
    if (this.mode !== "active" || !this.solver) {
      this.times.solver = 0;
      return this.times;
    }
    this.tickCharges();
    const t0 = performance.now();
    this.solver.update(dt);
    for (const ev of this.solver.drain()) this.handleEvent(ev);
    this.times.solver = performance.now() - t0;
    return this.times;
  }
  /** 电梯：休眠/激活都要跑（玩家可以乘电梯），废墟不跑。px,py,pz 用于门光幕 */
  stepElevator(dt, px, py, pz) {
    if (this.mode === "ruin") return;
    const E = this.layout.elevator;
    const blocked = Math.abs(px - E.cx) < 0.8 && Math.abs(pz - E.frontZ) < 1.2 && Math.abs(py - this.elevator.y) < 1.3;
    const pv = this.elevator.v, wasOk = this.elevator.status === "ok";
    this.elevator.update(dt, this.health, blocked);
    if (wasOk && this.elevator.status === "jammed" && Math.abs(pv) > 0.4) this.pendingDvY = -pv;
  }
  /* ───────────────────────── 事故骑乘（cabinrider 的参考系供给） ───────────────────────── */
  /** 脱离状态下轿厢的当前世界位姿（写进 poseP/poseQ，与画面严格同源）；块不在了返回 false */
  cabinPoseNow() {
    const c = this.bridge?.getChunk(this.cabinChunk);
    if (!c) return false;
    const E = this.layout.elevator, p = c.body.translation(), r = c.body.rotation();
    this.poseQ.set(r.x, r.y, r.z, r.w);
    this.poseP.set(E.cx - c.com0.x, this.cabinY0 - c.com0.y, E.cz - c.com0.z).applyQuaternion(this.poseQ).add(this.v3b.set(p.x, p.y, p.z));
    return true;
  }
  /** 玩家此刻在不在轿厢盒内（按当前轿厢位姿换算到局部系） */
  playerInCabin(px, py, pz) {
    const el = this.elevator, E = this.layout.elevator, C3 = CONFIG.elevator;
    let lx, ly, lz;
    if (el.status === "detached") {
      if (!this.cabinPoseNow()) return false;
      const r = qRot2(qInv({ x: this.poseQ.x, y: this.poseQ.y, z: this.poseQ.z, w: this.poseQ.w }), [px - this.poseP.x, py - this.poseP.y, pz - this.poseP.z]);
      lx = r[0];
      ly = r[1];
      lz = r[2];
    } else {
      lx = px - E.cx;
      ly = py - el.y;
      lz = pz - E.cz;
    }
    return Math.abs(lx) <= C3.cabinHW + 0.35 && Math.abs(lz) <= C3.cabinHD + 0.35 && ly >= -0.8 && ly <= C3.cabinH + 0.8;
  }
  /** 事故骑乘是否成立：轿厢坠落/脱离/已撞毁，或刚发生急停突变，且玩家就在轿厢里 */
  cabinAccidentLive(px, py, pz) {
    if (this.mode === "ruin" || this.cabinGone) return false;
    const st = this.elevator.status;
    if (st !== "falling" && st !== "detached" && st !== "wrecked" && this.pendingDvY === 0) {
      this.riderSpentStatus = "";
      return false;
    }
    if (!this.playerInCabin(px, py, pz)) {
      this.riderSpentStatus = "";
      return false;
    }
    if (this.riderSpentStatus === st) return false;
    return true;
  }
  /** 本帧的轿厢参考系（位姿 + 世界加速度 + 一次性速度突变）；dvY 在此被消费。脱离的块没了返回 null */
  cabinFrame(dt) {
    const el = this.elevator, E = this.layout.elevator, C3 = CONFIG.elevator;
    const f = {
      px: E.cx,
      py: el.y,
      pz: E.cz,
      q: { x: 0, y: 0, z: 0, w: 1 },
      ax: 0,
      ay: 0,
      az: 0,
      dvY: this.pendingDvY,
      hw: C3.cabinHW,
      hd: C3.cabinHD,
      H: C3.cabinH,
      status: el.status
    };
    this.pendingDvY = 0;
    if (el.status === "falling") {
      f.ay = CONFIG.sim.gravity;
      this.chunkVelOk = false;
    } else if (el.status === "detached") {
      const c = this.bridge?.getChunk(this.cabinChunk);
      if (!c || !this.cabinPoseNow()) return null;
      f.px = this.poseP.x;
      f.py = this.poseP.y;
      f.pz = this.poseP.z;
      f.q = { x: this.poseQ.x, y: this.poseQ.y, z: this.poseQ.z, w: this.poseQ.w };
      const v = c.body.linvel();
      if (this.chunkVelOk && dt > 1e-4) {
        const k = 1 / dt;
        let ax = (v.x - this.prevChunkVel.x) * k, ay = (v.y - this.prevChunkVel.y) * k, az = (v.z - this.prevChunkVel.z) * k;
        const m = Math.hypot(ax, ay, az), cap = 80;
        if (m > cap) {
          const s = cap / m;
          ax *= s;
          ay *= s;
          az *= s;
        }
        f.ax = ax;
        f.ay = ay;
        f.az = az;
      }
      this.prevChunkVel.set(v.x, v.y, v.z);
      this.chunkVelOk = true;
    } else this.chunkVelOk = false;
    return f;
  }
  /** 骑乘者已落稳、交还普通物理时调用：同一轿厢状态下不再重启会话 */
  endRiderSession() {
    this.riderSpentStatus = this.elevator.status;
  }
  handleEvent(ev) {
    if (!this.bridge) return;
    if (ev.t === "gone") {
      this.goneCause = ev.cause;
      this.bridge.onSolverEvent(ev);
      this.goneCause = "debris";
      this.afterGone(ev.node);
      this.lastEventTime = this.simTime;
    } else if (ev.t === "fail") {
      this.failed = true;
      this.bridge.onSolverEvent(ev);
      this.env.hooks.onFail(ev);
      this.lastEventTime = this.simTime;
    }
  }
  afterGone(node) {
    const g = this.graph, s = this.solver;
    const fl = this.facadeByColumn.get(node);
    if (fl) for (const f of fl) {
      if (g.state[f.node] > 1 /* Overloaded */) continue;
      if (g.state[f.colA] >= 2 /* Detached */ && g.state[f.colB] >= 2 /* Detached */) s.destroyNode(f.node, "damage");
    }
    const ls = this.lightsBySlab.get(node);
    if (ls) {
      for (const l of ls) if (g.state[l] <= 1 /* Overloaded */) s.destroyNode(l, "damage");
    }
  }
  /** 新刚体块诞生：若电梯轿厢所在层的井壁在这个块里 → 轿厢跟着这个块走 */
  onChunk(c, parent) {
    const el = this.elevator, E = this.layout.elevator;
    if (el.status === "wrecked") return;
    if (parent === null) {
      if (el.status === "detached") return;
      const st = Math.max(0, Math.min(E.floors - 1, Math.floor((el.y + 1) / this.layout.storyH)));
      if (c.nodes.includes(E.anchor[st])) {
        this.cabinChunk = c.id;
        this.cabinY0 = el.y;
        this.cabinAnchor = E.anchor[st];
        el.setStatus("detached");
        this.env.hooks.onCabinDetached();
      }
    } else if (this.cabinChunk === parent.id && c.nodes.includes(this.cabinAnchor)) this.cabinChunk = c.id;
  }
  /* ───────────────────────── 渲染同步 ───────────────────────── */
  writeChunk(c, pos, rot) {
    const g = this.graph;
    this.q.set(rot.x, rot.y, rot.z, rot.w);
    for (const i of c.nodes) {
      if (this.hidden[i]) continue;
      this.v3.set(g.pos[3 * i] - c.com0.x, g.pos[3 * i + 1] - c.com0.y, g.pos[3 * i + 2] - c.com0.z).applyQuaternion(this.q).add(this.v3b.set(pos.x, pos.y, pos.z));
      const gi = this.nodeGroup[i];
      this.groups[gi].mesh.setMatrixAt(this.nodeSlot[i], this.m4.compose(this.v3, this.q, ONE));
      this.dirty[gi] = 1;
    }
  }
  syncVisuals(dt) {
    this.time += dt;
    const g = this.graph;
    this.dirty.fill(0);
    let awake = 0;
    if (this.bridge) {
      this.bridge.forEachChunk((c, pos, rot, sleeping) => {
        if (sleeping) {
          if (this.sleepDone.has(c.id)) return;
          this.sleepDone.add(c.id);
        } else {
          this.sleepDone.delete(c.id);
          awake++;
        }
        this.writeChunk(c, pos, rot);
        if (!sleeping) this.detectImpact(c, pos, rot);
      });
    }
    this.awake = awake;
    this.trickleT -= dt;
    const emit = this.trickleT <= 0;
    if (emit) this.trickleT = 0.14;
    const now = this.shakeTmp;
    now.clear();
    if (this.mode === "active") for (const i of this.columns) {
      if (g.state[i] !== 1 /* Overloaded */ || g.block[i] >= 0 || this.hidden[i]) continue;
      now.add(i);
      const a = 6e-3 + 0.02 * g.overload[i], gi = this.nodeGroup[i];
      this.v3.set(g.pos[3 * i] + (Math.random() - 0.5) * a, g.pos[3 * i + 1], g.pos[3 * i + 2] + (Math.random() - 0.5) * a);
      this.groups[gi].mesh.setMatrixAt(this.nodeSlot[i], this.m4.compose(this.v3, IDQ, ONE));
      this.dirty[gi] = 1;
      if (emit) {
        const hy = g.half[3 * i + 1];
        this.env.fx.dust.emit(g.pos[3 * i], g.pos[3 * i + 1] + (Math.random() < 0.5 ? hy : -hy), g.pos[3 * i + 2], Math.max(1, Math.round(2 * this.dustScale)), { speed: 0.7, size: 0.9, life: 2.4, spread: 0.5 });
      }
    }
    for (const i of this.shaking) if (!now.has(i) && !this.hidden[i] && g.block[i] < 0 && g.state[i] <= 1 /* Overloaded */) {
      const gi = this.nodeGroup[i];
      this.groups[gi].mesh.setMatrixAt(this.nodeSlot[i], this.m4.makeTranslation(g.pos[3 * i], g.pos[3 * i + 1], g.pos[3 * i + 2]));
      this.dirty[gi] = 1;
    }
    this.shakeTmp = this.shaking;
    this.shaking = now;
    const blink = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(this.time * (this.chargesArmed ? 14 : 2.4)));
    for (const c of this.charges) c.led.material.color.set("#f4c968").multiplyScalar(blink);
    this.colorT -= dt;
    if (this.colorT <= 0) {
      if (this.mode === "active" || this.xray) this.updateColors(false);
      this.colorT = this.xray ? 0.05 : 0.083;
    }
    this.aliveT -= dt;
    if (this.aliveT <= 0) {
      this.aliveT = 0.25;
      this.refreshAlive();
    }
    let pose = null;
    if (this.elevator.status === "detached") {
      if (this.cabinPoseNow()) pose = this.pose;
      else if (!this.cabinGone && this.mode === "active") {
        this.cabinGone = true;
        this.view.hideCabin();
      }
    }
    if (!this.cabinGone) this.view.update(this.elevator, pose, dt);
    for (let gi = 0; gi < this.groups.length; gi++) if (this.dirty[gi]) this.groups[gi].mesh.instanceMatrix.needsUpdate = true;
  }
  refreshAlive() {
    const E = this.layout.elevator, g = this.graph;
    for (let f = 0; f < E.floors; f++) {
      const a = E.anchor[f];
      this.floorAlive[f] = g.state[a + 3] <= 1 /* Overloaded */ && g.state[a + 4] <= 1 /* Overloaded */ && g.state[a] <= 1 /* Overloaded */;
    }
    this.view.setFloorAlive(this.floorAlive);
  }
  dissolveNode(i) {
    if (this.hidden[i]) return;
    this.hidden[i] = 1;
    const gi = this.nodeGroup[i];
    this.groups[gi].mesh.setMatrixAt(this.nodeSlot[i], ZERO_M);
    this.dirty[gi] = 1;
    const g = this.graph, kind = g.kind[i], mat = this.layout.matOf[i], fx2 = this.env.fx, s = this.dustScale;
    const x = g.pos[3 * i], y = g.pos[3 * i + 1], z = g.pos[3 * i + 2], big = this.goneCause === "crush" ? 1.5 : 1;
    if (mat === MAT.GLASS) {
      fx2.bits.emit(x, y, z, Math.round(7 * s) + 1, 6, 0.09, true);
      fx2.dust.emit(x, y, z, Math.max(1, Math.round(2 * s)), { speed: 1.8, size: 1.3, life: 3 });
      return;
    }
    if (mat === MAT.LIGHT) {
      fx2.bits.emit(x, y, z, 1, 3, 0.07);
      return;
    }
    const base = kind === 4 /* Slab */ ? 20 : kind === 0 /* Column */ || kind === 2 /* Core */ ? 16 : 7;
    fx2.dust.emit(x, y, z, Math.round(base * big * s), { speed: kind === 4 /* Slab */ ? 3.6 : 2.6, size: kind === 4 /* Slab */ ? 3.2 : 2.2, life: 4.8, spread: 0.9 });
    if (kind !== 5 /* Facade */) fx2.bits.emit(x, y, z, Math.round(4 * s), 5, 0.16);
  }
  /** 刚体块急剧减速 = 撞击：喷尘、溅碎块、抖相机；大块落地再加一圈地面冲击波 */
  detectImpact(c, pos, rot) {
    const v = c.body.linvel(), sp = Math.hypot(v.x, v.y, v.z);
    const prev = this.prevSpeed.get(c.id) ?? sp;
    this.prevSpeed.set(c.id, sp);
    const dv = prev - sp;
    if (dv < 3.5 || c.mass < 6e3) return;
    const last = this.lastImpact.get(c.id) ?? -9;
    if (this.time - last < 0.25) return;
    this.lastImpact.set(c.id, this.time);
    const g = this.graph, i = c.nodes[Math.floor(Math.random() * c.nodes.length)], fx2 = this.env.fx, S = this.dustScale;
    this.q.set(rot.x, rot.y, rot.z, rot.w);
    this.v3.set(g.pos[3 * i] - c.com0.x, g.pos[3 * i + 1] - c.com0.y, g.pos[3 * i + 2] - c.com0.z).applyQuaternion(this.q);
    const x = pos.x + this.v3.x, y = Math.max(0.3, pos.y + this.v3.y), z = pos.z + this.v3.z;
    const s = Math.min(1, dv / 14) * Math.min(1, Math.pow(c.mass / 2e5, 0.25));
    fx2.dust.emit(x, y, z, Math.round((8 + 26 * s) * S), { speed: 3 + 5 * s, size: 2.4 + 1.6 * s, life: 5, spread: 1.5 });
    fx2.bits.emit(x, y, z, Math.round(6 * s * S) + 1, 4 + 6 * s, 0.16);
    if (CONFIG.look.dustWave && s > 0.55 && y < 6) fx2.dust.emitRing(x, 0.2, z, 2 + 6 * s, Math.round((14 + 30 * s) * S), 40 + 30 * s, 5 + 3 * s, 8);
    this.env.hooks.onImpact(x, y, z, s);
    this.lastEventTime = this.simTime;
    if (this.prevSpeed.size > 1500) {
      this.prevSpeed.clear();
      this.lastImpact.clear();
    }
  }
  nodeColor(i, out) {
    const g = this.graph, t = this.tint[i];
    if (this.xray && (g.kind[i] === 0 /* Column */ || g.kind[i] === 2 /* Core */)) {
      if (g.state[i] > 1 /* Overloaded */) {
        out.setRGB(0.16, 0.2, 0.24);
        return;
      }
      utilColor(g.load[i] / Math.max(1, g.cap0[i] * (1 - this.dmgLoss * g.damage(i))), out);
      if (g.state[i] === 1 /* Overloaded */) out.multiplyScalar(1.2 + 0.3 * Math.sin(this.time * 12));
      return;
    }
    const d = g.damage(i), k = t * (1 - 0.62 * d);
    out.setRGB(k * (1 + 0.04 * d), k * (1 - 0.03 * d), k * (1 - 0.1 * d));
    if (g.state[i] === 1 /* Overloaded */) {
      const p = 0.5 + 0.5 * Math.sin(this.time * 9);
      out.r *= 1 + 0.35 * p;
      out.g *= 1 + 0.18 * p;
    }
    if (i === this.hover && !this.xray) {
      out.multiplyScalar(1.45);
      out.r += 0.18;
      out.g += 0.12;
    }
  }
  updateColors(all) {
    for (let gi = 0; gi < this.groups.length; gi++) {
      const G2 = this.groups[gi];
      if (!G2.dynColor || this.mode === "ruin" && !all) continue;
      if (this.xray && G2.kind !== 0 /* Column */ && G2.kind !== 2 /* Core */ && !all) continue;
      for (let s = 0; s < G2.nodes.length; s++) {
        this.nodeColor(G2.nodes[s], this.col);
        G2.mesh.setColorAt(s, this.col);
      }
      if (G2.mesh.instanceColor) G2.mesh.instanceColor.needsUpdate = true;
    }
  }
  setXray(on) {
    this.xray = on;
    for (const G2 of this.groups) {
      G2.mesh.material = on ? G2.xray : G2.normal;
      G2.mesh.castShadow = !on && G2.mat !== MAT.LIGHT && G2.mat !== MAT.GLASS;
    }
    this.updateColors(true);
  }
  /* ───────────────────────── 行走：楼板 / 障碍 / 电梯 ───────────────────────── */
  inFootprint(x, z, m) {
    const f = this.layout.footprint;
    return x >= f.minX - m && x <= f.maxX + m && z >= f.minZ - m && z <= f.maxZ + m;
  }
  /** 楼板（取不高于脚+台阶的最高一层有板处）。无则 -Infinity，由世界回落到地形 */
  groundY(x, z, feetY) {
    if (this.mode === "ruin" || !this.inFootprint(x, z, 0)) return -Infinity;
    const L = this.layout, g = this.graph, step = CONFIG.player.step;
    for (let k = L.stories - 1; k >= 1; k--) {
      const y = k * L.storyH;
      if (y > feetY + step) continue;
      for (const id of L.slabsByStory[k - 1]) {
        if (g.state[id] > 1 /* Overloaded */) continue;
        if (Math.abs(x - g.pos[3 * id]) <= g.half[3 * id] && Math.abs(z - g.pos[3 * id + 2]) <= g.half[3 * id + 2]) return y;
      }
    }
    return -Infinity;
  }
  walls(x, z, feetY, out) {
    if (this.mode === "ruin" || !this.inFootprint(x, z, 1.2)) return;
    const L = this.layout, g = this.graph, s = Math.max(0, Math.min(L.stories - 1, Math.round(feetY / L.storyH)));
    for (const b of L.blockersByStory[s]) for (const n of b.nodes) if (g.state[n] <= 1 /* Overloaded */) {
      out.push(b);
      break;
    }
    this.elevatorWalls(s, out);
  }
  elevatorWalls(s, out) {
    const el = this.elevator, E = this.layout.elevator, C3 = CONFIG.elevator, dw = C3.doorW / 2;
    const intact = el.status === "ok" || el.status === "jammed";
    const atFloor = intact && Math.abs(el.y - E.floorY[s]) < 0.06;
    const o = atFloor ? dw * el.door : 0;
    const leaves = (zc) => {
      if (o < dw - 0.01) {
        out.push({ minX: E.cx - dw, maxX: E.cx - o, minZ: zc - 0.05, maxZ: zc + 0.05 });
        out.push({ minX: E.cx + o, maxX: E.cx + dw, minZ: zc - 0.05, maxZ: zc + 0.05 });
      }
    };
    if (this.floorAlive[s]) leaves(E.frontZ);
    if (intact && (this.riding || atFloor)) {
      const hw = C3.cabinHW, hd = C3.cabinHD;
      out.push({ minX: E.cx - hw - 0.04, maxX: E.cx - hw + 0.04, minZ: E.cz - hd, maxZ: E.cz + hd });
      out.push({ minX: E.cx + hw - 0.04, maxX: E.cx + hw + 0.04, minZ: E.cz - hd, maxZ: E.cz + hd });
      out.push({ minX: E.cx - hw, maxX: E.cx + hw, minZ: E.cz - hd - 0.04, maxZ: E.cz - hd + 0.04 });
      leaves(E.cz + hd);
    }
  }
  /** 玩家在轿厢里 → 轿厢地板高度 */
  rideY(x, z, feetY) {
    const el = this.elevator, E = this.layout.elevator, C3 = CONFIG.elevator;
    const intact = el.status === "ok" || el.status === "jammed";
    if (this.mode !== "ruin" && intact && Math.abs(x - E.cx) < C3.cabinHW - 0.02 && Math.abs(z - E.cz) < C3.cabinHD - 0.02 && Math.abs(feetY - el.y) < 0.5) {
      this.riding = true;
      return el.y;
    }
    this.riding = false;
    return null;
  }
  /** 玩家身在哪一层（按脚下高度取整） */
  playerFloor(y) {
    return Math.max(0, Math.min(this.layout.stories - 1, Math.round(y / this.layout.storyH)));
  }
  /** 呼梯按钮：玩家在该层且离按钮 < 2.4m 时返回楼层，否则 -1（朝向检查在 interact.ts） */
  nearHallPanel(px, py, pz) {
    if (this.mode === "ruin") return -1;
    const E = this.layout.elevator, f = this.playerFloor(py);
    if (Math.abs(py - E.floorY[f]) > 0.7 || !this.floorAlive[f]) return -1;
    const dx = px - E.panel.x, dz = pz - E.panel.z;
    return dx * dx + dz * dz <= 2.4 * 2.4 ? f : -1;
  }
  get panelPos() {
    const E = this.layout.elevator;
    return { x: E.panel.x, y: E.floorY[0] + 1.2, z: E.panel.z };
  }
  get isRiding() {
    return this.riding;
  }
  contains(x, z, m = 0) {
    return this.inFootprint(x, z, m);
  }
  /* ───────────────────────── 查询 ───────────────────────── */
  isSafe(x, z) {
    return !this.inFootprint(x, z, CONFIG.tools.safeMargin);
  }
  isActive() {
    return this.awake > 0 || this.pendingCharges > 0 || this.simTime - this.lastEventTime < 0.6;
  }
  stats() {
    return { bodies: this.bridge?.activeBodies ?? 0, awake: this.awake, charges: this.charges.length };
  }
  dispose() {
    if (this.bridge) {
      this.env.physics.detach(this.bridge);
      this.bridge.dispose();
      this.bridge = null;
    }
    this.env.scene.remove(this.root);
    for (const G2 of this.groups) G2.mesh.dispose();
    for (const c of this.charges) disposeTree(c.obj);
    this.view.dispose();
    this.owned.forEach((d) => d.dispose());
    this.labelCache.forEach((t) => t.dispose());
  }
};

// src/world/activation.ts
var Activation = class {
  constructor(env, plan, scenery) {
    this.env = env;
    this.scenery = scenery;
    this.lots = plan.lots.filter((l) => l.archetype);
    for (const l of this.lots) this.states.set(l.id, "proxy");
  }
  buildings = /* @__PURE__ */ new Map();
  states = /* @__PURE__ */ new Map();
  activeId = null;
  lots;
  /** 每帧：按距离在 proxy ↔ dormant 之间切换（每帧最多一栋） */
  update(px, pz, force = false) {
    const L = CONFIG.world.lod;
    for (const l of this.lots) {
      const st = this.states.get(l.id), d = Math.hypot(l.x - px, l.z - pz);
      if (st === "proxy" && d < L.dormantIn) {
        this.makeDormant(l);
        if (!force) return;
      } else if (st === "dormant" && d > L.dormantOut) {
        this.makeProxy(l);
        if (!force) return;
      }
    }
  }
  makeDormant(l) {
    const b = new Building(this.env, { id: l.id, x: l.x, z: l.z, archetype: l.archetype, name: l.name });
    this.buildings.set(l.id, b);
    b.activate();
    this.states.set(l.id, "active");
    this.scenery.setLotVisible(l.id, false);
  }
  makeProxy(l) {
    this.buildings.get(l.id)?.dispose();
    this.buildings.delete(l.id);
    this.states.set(l.id, "proxy");
    this.scenery.setLotVisible(l.id, true);
  }
  /** 离玩家最近、可接任务的休眠建筑（range 为到楼体投影边缘的距离） */
  nearestOffer(px, pz, range = CONFIG.world.lod.interactRange) {
    let best = null, bd = range;
    for (const [id, b] of this.buildings) {
      if (this.states.get(id) !== "dormant") continue;
      const f = b.layout.footprint, dx = Math.max(f.minX - px, 0, px - f.maxX), dz = Math.max(f.minZ - pz, 0, pz - f.maxZ), d = Math.hypot(dx, dz);
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
    return best;
  }
  /** 接任务：休眠 → 激活。已有激活中的楼则拒绝 */
  activate(id) {
    const b = this.buildings.get(id);
    if (!b || this.states.get(id) !== "dormant") return "missing";
    const act = [...this.states.values()].filter((s) => s === "active").length;
    if (act >= CONFIG.world.lod.maxActive) return "busy";
    b.activate();
    this.states.set(id, "active");
    this.activeId = id;
    return "ok";
  }
  /** 完成任务：激活 → 废墟 */
  finishActive() {
    if (!this.activeId) return false;
    const b = this.buildings.get(this.activeId);
    b.finish();
    this.states.set(this.activeId, "ruin");
    this.activeId = null;
    return true;
  }
  /** 重置地块：丢掉当前状态（含废墟），重新生成一栋全新的休眠建筑 */
  reset(id) {
    const l = this.lots.find((x) => x.id === id);
    if (!l) return;
    this.buildings.get(id)?.dispose();
    this.buildings.delete(id);
    if (this.activeId === id) this.activeId = null;
    this.makeDormant(l);
  }
  active() {
    return this.activeId ? this.buildings.get(this.activeId) ?? null : null;
  }
  all() {
    return [...this.buildings.values()];
  }
  lotOf(id) {
    return this.lots.find((l) => l.id === id);
  }
  dispose() {
    for (const b of this.buildings.values()) b.dispose();
    this.buildings.clear();
  }
};

// src/world/cityplan.ts
function rng2(seed) {
  let a = seed >>> 0;
  return () => {
    a = a + 1831565813 >>> 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
var ZONES = {
  "0,0": "oldtown",
  "-1,0": "oldtown",
  "1,0": "plaza",
  "2,0": "residential",
  "-2,0": "residential",
  "0,-1": "cbd",
  "-1,-1": "cbd",
  "1,-1": "cbd",
  "2,-1": "mall",
  "-2,-1": "residential",
  "0,-2": "cbd",
  "-1,-2": "cbd",
  "1,-2": "cbd",
  "2,-2": "residential",
  "-2,-2": "residential",
  "0,-3": "cbd",
  "-1,-3": "cbd",
  "1,-3": "cbd",
  "2,-3": "park",
  "-2,-3": "park",
  "0,1": "park",
  "-1,1": "park",
  "1,1": "port",
  "2,1": "port",
  "-2,1": "port"
};
function buildCityPlan() {
  const G2 = CONFIG.world.grid, A = CONFIG.archetypes;
  const lots = [], blocks = [];
  const roads = [];
  let n = 0;
  const add2 = (l) => lots.push({ id: `L${n++}`, ...l });
  for (let ix = -2; ix <= 2; ix++) for (let iz = -3; iz <= 1; iz++) {
    const zone = ZONES[`${ix},${iz}`] ?? "park";
    const cx = ix * G2.pitch, cz = iz * G2.pitch;
    blocks.push({ ix, iz, x: cx, z: cz, zone });
    const r = rng2(CONFIG.world.seed + ix * 97 + iz * 211);
    const H = G2.blockHalf - 4;
    if (ix === 0 && iz === 0) {
      add2({ zone, x: 0, z: 0, w: 25, d: 19, floors: 8, storyH: A.oldtown8.storyH, style: "brick", seed: 1, archetype: "oldtown8", name: A.oldtown8.name });
      for (const [dx, dz, w, d] of [[-34, -26, 22, 20], [34, -26, 22, 20], [-34, 28, 22, 18], [34, 28, 22, 18]])
        add2({ zone, x: dx, z: dz, w, d, floors: 3 + Math.floor(r() * 3), storyH: 3.4, style: "brick", seed: Math.floor(r() * 1e6), archetype: null, name: "\u8001\u57CE\u4E34\u8857\u697C" });
      continue;
    }
    if (ix === 0 && iz === -1) {
      add2({ zone, x: cx, z: cz, w: 25, d: 19, floors: 14, storyH: A.tower14.storyH, style: "glass", seed: 2, archetype: "tower14", name: A.tower14.name });
      for (const [dx, dz] of [[-32, -28], [32, -28], [-32, 28], [32, 28]])
        add2({ zone, x: cx + dx, z: cz + dz, w: 20, d: 18, floors: 6 + Math.floor(r() * 6), storyH: 3.8, style: "glass", seed: Math.floor(r() * 1e6), archetype: null, name: "\u5199\u5B57\u697C" });
      continue;
    }
    switch (zone) {
      case "cbd": {
        const core = 1 - (Math.abs(ix) * 0.35 + Math.abs(iz + 2) * 0.25);
        for (const [dx, dz] of [[-26, -26], [26, -26], [-26, 26], [26, 26]]) {
          const fl = Math.round(16 + 34 * core * r() + 8 * r());
          add2({ zone, x: cx + dx, z: cz + dz, w: 30 + r() * 8, d: 30 + r() * 8, floors: fl, storyH: 3.9, style: "glass", seed: Math.floor(r() * 1e6), archetype: null, name: `\u5199\u5B57\u697C ${fl}F` });
        }
        break;
      }
      case "mall":
        add2({ zone, x: cx, z: cz, w: 78, d: 62, floors: 5, storyH: 6, style: "concrete", seed: 5, archetype: null, name: "\u6D77\u6E2F\u8D2D\u7269\u4E2D\u5FC3" });
        break;
      case "residential":
        for (const [dx, dz] of [[-24, -22], [24, -22], [-24, 24], [24, 24]])
          add2({ zone, x: cx + dx, z: cz + dz, w: 16 + r() * 8, d: 22 + r() * 10, floors: 10 + Math.floor(r() * 10), storyH: 3, style: "resi", seed: Math.floor(r() * 1e6), archetype: null, name: "\u4F4F\u5B85\u697C" });
        break;
      case "port":
        add2({ zone, x: cx - 24, z: cz - 20, w: 52, d: 26, floors: 2, storyH: 7, style: "concrete", seed: Math.floor(r() * 1e6), archetype: null, name: "\u4ED3\u5E93" });
        break;
      case "plaza":
      case "park":
      case "oldtown":
      default:
        if (zone === "oldtown") for (const [dx, dz] of [[-24, -24], [24, -24], [-24, 24], [24, 24]])
          add2({ zone, x: cx + dx, z: cz + dz, w: 24, d: 20, floors: 3 + Math.floor(r() * 3), storyH: 3.4, style: "brick", seed: Math.floor(r() * 1e6), archetype: null, name: "\u8001\u57CE\u4E34\u8857\u697C" });
    }
    void H;
  }
  const P = CONFIG.world.plateau;
  for (let k = -2.5; k <= 2.5; k++) roads.push({ x0: k * G2.pitch, z0: P.z0, x1: k * G2.pitch, z1: P.z1, horizontal: false });
  for (let k = -3.5; k <= 1.5; k++) roads.push({ x0: P.x0, z0: k * G2.pitch, x1: P.x1, z1: k * G2.pitch, horizontal: true });
  return { lots, blocks, roads, spawn: { ...CONFIG.world.spawn } };
}

// src/world/island.ts
var W = CONFIG.world;
function hash2(ix, iz, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed, 2147483647);
  h = Math.imul(h ^ h >>> 13, 1274126177);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
}
var sm = (t) => t * t * (3 - 2 * t);
function vnoise(x, z, seed = W.seed) {
  const ix = Math.floor(x), iz = Math.floor(z), fx2 = sm(x - ix), fz = sm(z - iz);
  const a = hash2(ix, iz, seed), b = hash2(ix + 1, iz, seed), c = hash2(ix, iz + 1, seed), d = hash2(ix + 1, iz + 1, seed);
  return (a + (b - a) * fx2) * (1 - fz) + (c + (d - c) * fx2) * fz;
}
function fbm(x, z, oct = 4, seed = W.seed) {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) {
    s += vnoise(x * f, z * f, seed + i * 31) * a;
    n += a;
    a *= 0.5;
    f *= 2.03;
  }
  return s / n;
}
var smoothstep = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
var mix = (a, b, t) => a + (b - a) * t;
function plateauMask(x, z) {
  const P = W.plateau;
  const dx = Math.max(P.x0 - x, 0, x - P.x1), dz = Math.max(P.z0 - z, 0, z - P.z1);
  return 1 - smoothstep(0, P.blend, Math.hypot(dx, dz));
}
var SEA_FLOOR = -30;
function heightAt(x, z) {
  const I = W.island;
  const warp = (fbm(x * 35e-4, z * 35e-4, 3, W.seed + 7) - 0.5) * 0.16;
  const t = Math.hypot((x - I.cx) / I.rx, (z - I.cz) / I.rz) + warp;
  const shore = smoothstep(0.7, 0.96, t);
  const hill = Math.pow(fbm(x * 65e-4, z * 65e-4, 4, W.seed + 3), 2.2) * 34;
  const westNorth = smoothstep(0.1, 0.9, (-(x - I.cx) * 0.6 - (z - I.cz) * 0.4) / 420 + 0.5);
  const inland = 2.6 + hill * (0.35 + 0.65 * westNorth);
  let h = mix(inland, SEA_FLOOR, shore);
  h += (fbm(x * 0.03, z * 0.03, 2, W.seed + 11) - 0.5) * 0.8 * (1 - shore);
  const m = plateauMask(x, z);
  return mix(h, 0, m);
}
function surfaceAt(x, z, h, slope) {
  if (plateauMask(x, z) > 0.98) return 3;
  if (slope > 0.75) return 2;
  if (h < 1.6) return 0;
  if (h > 24 && slope > 0.45) return 2;
  return 1;
}
function isWalkable(x, z) {
  return heightAt(x, z) > W.seaLevel - W.wadeDepth && Math.abs(x) < W.bounds && Math.abs(z) < W.bounds;
}

// src/world/scenery.ts
import * as THREE9 from "three";
var STYLE_ID = { glass: 0, concrete: 1, brick: 2, resi: 3 };
function rng3(seed) {
  let a = seed >>> 0;
  return () => {
    a = a + 1831565813 >>> 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function patchFacade(m) {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 aStyle; varying vec3 vStyle; varying vec3 vLocal; varying vec3 vScale; varying vec3 vNrm;").replace("#include <begin_vertex>", `#include <begin_vertex>
        vStyle = aStyle; vLocal = position; vNrm = normal;
        vScale = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
        varying vec3 vStyle; varying vec3 vLocal; varying vec3 vScale; varying vec3 vNrm;
        float fh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`).replace("#include <map_fragment>", `
        int st = int(vStyle.x + 0.5);
        vec3 mpos = vLocal * vScale;
        bool side = abs(vNrm.y) < 0.5;
        float u = abs(vNrm.x) > 0.5 ? mpos.z : mpos.x;
        float v = mpos.y + vScale.y * 0.5;
        float floorH = vStyle.y;
        float fy = floor(v / floorH), cv = fract(v / floorH);
        float bayW = st == 3 ? 3.2 : (st == 2 ? 3.0 : (st == 1 ? 6.0 : 1.8));
        float cu = fract(u / bayW), cid = floor(u / bayW);
        float win = 0.0;
        if (st == 0) win = step(0.10, cv) * step(cv, 0.92) * step(0.035, cu) * step(cu, 0.965);
        else if (st == 1) win = step(0.28, cv) * step(cv, 0.78) * step(0.04, cu) * step(cu, 0.96);
        else if (st == 2) win = step(0.34, cv) * step(cv, 0.80) * step(0.22, cu) * step(cu, 0.78);
        else win = step(0.30, cv) * step(cv, 0.88) * step(0.14, cu) * step(cu, 0.86);
        if (!side) win = 0.0;
        float rnd = fh(vec2(cid + vStyle.z * 13.0, fy + vStyle.z * 7.0));
        float lit = step(0.92, rnd) * win;
        vec3 wall = st == 0 ? vec3(0.13, 0.30, 0.36) : st == 2 ? vec3(0.52, 0.37, 0.28) : st == 3 ? vec3(0.62, 0.60, 0.56) : vec3(0.50, 0.54, 0.56);
        vec3 glassC = st == 0 ? vec3(0.07, 0.26, 0.34) : vec3(0.04, 0.12, 0.16);
        vec3 base = mix(wall, glassC, win);
        base *= 1.0 - 0.30 * smoothstep(8.0, 0.0, v);
        if (!side && vNrm.y > 0.5) base = vec3(0.30, 0.32, 0.33);
        diffuseColor.rgb = base;`).replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(0.86, st == 0 ? 0.07 : 0.16, win);").replace("#include <metalnessmap_fragment>", "float metalnessFactor = win * (st == 0 ? 0.92 : 0.25);").replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += vec3(1.0, 0.78, 0.45) * lit * 0.85;");
  };
  m.customProgramCacheKey = () => "ruin-facade-v1";
}
var Scenery = class {
  constructor(plan, tier2) {
    this.plan = plan;
    const lots = plan.lots;
    const inst = [];
    for (const l of lots) {
      const H = l.floors * l.storyH, st = STYLE_ID[l.style];
      inst.push({ lot: l, x: l.x, z: l.z, w: l.w, d: l.d, h: H, style: st, fh: l.storyH, seed: l.seed % 997 / 997 });
      if (l.floors > 24) inst.push({ lot: l, x: l.x, z: l.z, w: l.w * 0.62, d: l.d * 0.62, h: H + l.storyH * 5, style: st, fh: l.storyH, seed: l.seed % 991 / 991 });
      else if (l.floors > 12 && l.style === "glass") inst.push({ lot: l, x: l.x, z: l.z, w: l.w * 0.7, d: l.d * 0.7, h: H + l.storyH * 2, style: st, fh: l.storyH, seed: l.seed % 983 / 983 });
    }
    const geo = new THREE9.BoxGeometry(1, 1, 1);
    this.owned.push(geo);
    const aStyle = new Float32Array(inst.length * 3);
    const mat = new THREE9.MeshStandardMaterial({ color: "#ffffff", roughness: 0.9, metalness: 0 });
    this.owned.push(mat);
    this.proxy = new THREE9.InstancedMesh(geo, mat, inst.length);
    const m4 = new THREE9.Matrix4(), col = new THREE9.Color();
    inst.forEach((b, i) => {
      m4.compose(new THREE9.Vector3(b.x, b.h / 2, b.z), new THREE9.Quaternion(), new THREE9.Vector3(b.w, b.h, b.d));
      this.proxy.setMatrixAt(i, m4);
      aStyle[i * 3] = b.style;
      aStyle[i * 3 + 1] = b.fh;
      aStyle[i * 3 + 2] = b.seed;
      this.proxy.setColorAt(i, col.set(b.style === 0 ? "#3d7f90" : b.style === 2 ? "#8a6248" : b.style === 3 ? "#a09c92" : "#808a8e"));
      const e = this.byLot.get(b.lot.id) ?? { idx: [], mats: [] };
      e.idx.push(i);
      e.mats.push(m4.clone());
      this.byLot.set(b.lot.id, e);
    });
    geo.setAttribute("aStyle", new THREE9.InstancedBufferAttribute(aStyle, 3));
    if (tier2.patches && !patchesDisabled()) {
      patchFacade(mat);
      this.proxy.instanceColor.array.fill(1);
    }
    this.proxy.castShadow = true;
    this.proxy.frustumCulled = false;
    this.group.add(this.proxy);
    const G2 = CONFIG.world.grid, blocks = plan.blocks;
    const padGeo = new THREE9.BoxGeometry(G2.blockHalf * 2, 0.14, G2.blockHalf * 2);
    this.owned.push(padGeo);
    const padMat = new THREE9.MeshStandardMaterial({ color: "#ffffff", roughness: 0.93 });
    this.owned.push(padMat);
    const pads = new THREE9.InstancedMesh(padGeo, padMat, blocks.length);
    blocks.forEach((b, i) => {
      pads.setMatrixAt(i, m4.makeTranslation(b.x, 0.07, b.z));
      pads.setColorAt(i, col.set(b.zone === "park" ? "#4a6a4b" : b.zone === "plaza" ? "#7d8a90" : b.zone === "port" ? "#4b555a" : "#66767e"));
    });
    pads.receiveShadow = true;
    this.group.add(pads);
    const dashes = [];
    for (const r of plan.roads) {
      const len = Math.hypot(r.x1 - r.x0, r.z1 - r.z0), n = Math.floor(len / 6);
      for (let k = 0; k < n; k++) {
        const t = (k * 6 + 1.5) / len;
        dashes.push({ x: r.x0 + (r.x1 - r.x0) * t, z: r.z0 + (r.z1 - r.z0) * t, horiz: r.horizontal });
      }
    }
    const dg = new THREE9.BoxGeometry(3, 0.02, 0.16);
    this.owned.push(dg);
    const dm = new THREE9.MeshBasicMaterial({ color: "#d9c58b", fog: true });
    this.owned.push(dm);
    const dash = new THREE9.InstancedMesh(dg, dm, dashes.length);
    dashes.forEach((d, i) => {
      m4.compose(new THREE9.Vector3(d.x, 0.02, d.z), new THREE9.Quaternion().setFromAxisAngle(new THREE9.Vector3(0, 1, 0), d.horiz ? 0 : Math.PI / 2), new THREE9.Vector3(1, 1, 1));
      dash.setMatrixAt(i, m4);
    });
    this.group.add(dash);
    if (tier2.props) this.buildProps(plan);
  }
  group = new THREE9.Group();
  proxy;
  owned = [];
  byLot = /* @__PURE__ */ new Map();
  props = [];
  buildProps(plan) {
    const G2 = CONFIG.world.grid, m4 = new THREE9.Matrix4(), col = new THREE9.Color(), r = rng3(CONFIG.world.seed);
    const lamps = [];
    for (const rd of plan.roads) {
      const len = Math.hypot(rd.x1 - rd.x0, rd.z1 - rd.z0), n = Math.floor(len / 48);
      for (let k = 0; k <= n; k++) for (const s of [-1, 1]) {
        const t = (k * 48 + 8) / len, x = rd.x0 + (rd.x1 - rd.x0) * t + (rd.horizontal ? 0 : s * (G2.street / 2 + 1.2)), z = rd.z0 + (rd.z1 - rd.z0) * t + (rd.horizontal ? s * (G2.street / 2 + 1.2) : 0);
        if (Math.abs(x) < 290 && z > -390 && z < 165) lamps.push([x, z]);
      }
    }
    const pg = new THREE9.CylinderGeometry(0.09, 0.13, 7, 6), hg = new THREE9.SphereGeometry(0.32, 8, 6);
    this.owned.push(pg, hg);
    const pm = new THREE9.MeshStandardMaterial({ color: "#2b3a42", roughness: 0.7 }), hm = new THREE9.MeshBasicMaterial({ color: "#cdeff5", fog: true });
    this.owned.push(pm, hm);
    const poles = new THREE9.InstancedMesh(pg, pm, lamps.length), heads = new THREE9.InstancedMesh(hg, hm, lamps.length);
    lamps.forEach(([x, z], i) => {
      poles.setMatrixAt(i, m4.makeTranslation(x, 3.5, z));
      heads.setMatrixAt(i, m4.makeTranslation(x, 7.1, z));
    });
    poles.castShadow = true;
    poles.frustumCulled = false;
    heads.frustumCulled = false;
    this.group.add(poles, heads);
    const trees = [];
    for (const b of plan.blocks) if (b.zone === "park") for (let k = 0; k < 70; k++) trees.push([b.x + (r() - 0.5) * 84, b.z + (r() - 0.5) * 84, 0.8 + r() * 0.9]);
    for (let k = 0; k < 160; k++) {
      const x = (r() - 0.5) * 1e3, z = -520 + r() * 760, h = heightAt(x, z);
      if (h > 1.8 && h < 16 && Math.abs(x) > 300 || h > 1.8 && h < 16 && (z < -410 || z > 175)) trees.push([x, z, 0.9 + r() * 0.9]);
    }
    const tg = new THREE9.CylinderGeometry(0.14, 0.2, 2.2, 5), cg = new THREE9.IcosahedronGeometry(1.5, 0);
    this.owned.push(tg, cg);
    const tm = new THREE9.MeshStandardMaterial({ color: "#5b4632", roughness: 1 }), cm = new THREE9.MeshStandardMaterial({ color: "#ffffff", roughness: 0.95, flatShading: true });
    this.owned.push(tm, cm);
    const trunks = new THREE9.InstancedMesh(tg, tm, trees.length), crowns = new THREE9.InstancedMesh(cg, cm, trees.length);
    trees.forEach(([x, z, s], i) => {
      const y = Math.max(0, heightAt(x, z));
      trunks.setMatrixAt(i, m4.compose(new THREE9.Vector3(x, y + 1.1 * s, z), new THREE9.Quaternion(), new THREE9.Vector3(s, s, s)));
      crowns.setMatrixAt(i, m4.compose(new THREE9.Vector3(x, y + 3.1 * s, z), new THREE9.Quaternion(), new THREE9.Vector3(s * 1.1, s, s * 1.1)));
      crowns.setColorAt(i, col.setHSL(0.27 + r() * 0.06, 0.32, 0.26 + r() * 0.1));
    });
    trunks.castShadow = crowns.castShadow = true;
    trunks.frustumCulled = crowns.frustumCulled = false;
    this.group.add(trunks, crowns);
    const boxes = [];
    for (const b of plan.blocks) if (b.zone === "port") for (let i = -3; i <= 3; i++) for (let j = -1; j <= 3; j++) for (let k = 0; k < 1 + Math.floor(r() * 3); k++) boxes.push([b.x + i * 11 + 4, b.z + 8 + j * 5, k, r()]);
    const bg = new THREE9.BoxGeometry(10.8, 2.5, 2.4);
    this.owned.push(bg);
    const bm = new THREE9.MeshStandardMaterial({ color: "#ffffff", roughness: 0.7, metalness: 0.3 });
    this.owned.push(bm);
    const cont = new THREE9.InstancedMesh(bg, bm, Math.max(1, boxes.length));
    const pal = ["#2d6f7a", "#a85b3a", "#c0a04a", "#6d7a80", "#3a5f8a"];
    boxes.forEach(([x, z, k, c], i) => {
      cont.setMatrixAt(i, m4.makeTranslation(x, 1.25 + k * 2.5, z));
      cont.setColorAt(i, col.set(pal[Math.floor(c * pal.length) % pal.length]));
    });
    cont.count = boxes.length;
    cont.castShadow = true;
    cont.frustumCulled = false;
    this.group.add(cont);
  }
  /** 可激活地块的细节实景接管后，隐藏对应远景实例；回收后再显示 */
  setLotVisible(lotId, visible) {
    const e = this.byLot.get(lotId);
    if (!e) return;
    e.idx.forEach((i, k) => this.proxy.setMatrixAt(i, visible ? e.mats[k] : new THREE9.Matrix4().makeScale(0, 0, 0)));
    this.proxy.instanceMatrix.needsUpdate = true;
  }
  dispose() {
    this.group.traverse((o) => {
      const m = o;
      if (m.isInstancedMesh) m.dispose();
    });
    this.owned.forEach((o) => o.dispose());
  }
};

// src/world/terrain.ts
import * as THREE10 from "three";
var T = CONFIG.world.terrain;
var C2 = (h) => new THREE10.Color(h);
var COLORS = [C2("#cbb98d"), C2("#5c7752"), C2("#6d7174"), C2("#2b343b")];
var WET = C2("#9b967b");
var Terrain = class {
  constructor(tier2) {
    this.tier = tier2;
  }
  group = new THREE10.Group();
  chunks = /* @__PURE__ */ new Map();
  mat = new THREE10.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 });
  flatCache = /* @__PURE__ */ new Map();
  lastX = 1e9;
  lastZ = 1e9;
  setTier(t) {
    this.tier = t;
    this.lastX = 1e9;
  }
  isFlat(ix, iz) {
    const k = `${ix},${iz}`;
    let f = this.flatCache.get(k);
    if (f === void 0) {
      const S = T.chunk;
      f = true;
      for (let a = 0; a <= 4 && f; a++) for (let b = 0; b <= 4; b++) if (plateauMask(ix * S + a * S / 4, iz * S + b * S / 4) < 0.999) {
        f = false;
        break;
      }
      this.flatCache.set(k, f);
    }
    return f;
  }
  uwCache = /* @__PURE__ */ new Map();
  underwater(ix, iz) {
    const k = `${ix},${iz}`;
    let r = this.uwCache.get(k);
    if (r === void 0) {
      const S = T.chunk;
      r = true;
      for (let a = 0; a <= 2 && r; a++) for (let b = 0; b <= 2; b++) if (heightAt(ix * S + a * S / 2, iz * S + b * S / 2) > -14) {
        r = false;
        break;
      }
      this.uwCache.set(k, r);
    }
    return r;
  }
  /** 每帧调用：按玩家位置补建/回收；最多处理 perFrame 个块 */
  update(px, pz) {
    const S = T.chunk, view = this.tier.viewDist;
    if (Math.hypot(px - this.lastX, pz - this.lastZ) < 6 && this.chunks.size > 0 && !this.pendingWork) return;
    this.lastX = px;
    this.lastZ = pz;
    const r = Math.ceil((view + S) / S), cx = Math.floor(px / S), cz = Math.floor(pz / S);
    const want = [];
    for (let ix = cx - r; ix <= cx + r; ix++) for (let iz = cz - r; iz <= cz + r; iz++) {
      const d = Math.hypot((ix + 0.5) * S - px, (iz + 0.5) * S - pz);
      if (d > view + S * 0.7) continue;
      const key = `${ix},${iz}`;
      if (this.underwater(ix, iz)) continue;
      const lod = this.isFlat(ix, iz) ? 3 : d < T.lodDist[0] ? 0 : d < T.lodDist[1] ? 1 : 2;
      want.push({ key, ix, iz, lod, d });
    }
    const keep = new Set(want.map((w) => w.key));
    for (const [k, c] of this.chunks) if (!keep.has(k)) {
      this.group.remove(c.mesh);
      c.mesh.geometry.dispose();
      this.chunks.delete(k);
    }
    want.sort((a, b) => a.d - b.d);
    let built = 0;
    this.pendingWork = false;
    for (const w of want) {
      const cur = this.chunks.get(w.key);
      if (cur && cur.lod === w.lod) continue;
      if (built >= T.perFrame) {
        this.pendingWork = true;
        break;
      }
      const mesh = this.build(w.ix, w.iz, w.lod);
      if (cur) {
        this.group.remove(cur.mesh);
        cur.mesh.geometry.dispose();
      }
      this.group.add(mesh);
      this.chunks.set(w.key, { mesh, lod: w.lod });
      built++;
    }
  }
  pendingWork = false;
  get chunkCount() {
    return this.chunks.size;
  }
  /** 开局一次性把周围建好（加载界面里调用，避免进游戏后看到地形一块块冒出来） */
  prewarm(px, pz) {
    for (let i = 0; i < 400; i++) {
      this.lastX = 1e9;
      this.update(px, pz);
      if (!this.pendingWork) break;
    }
  }
  build(ix, iz, lod) {
    const S = T.chunk, res = lod === 3 ? 2 : T.res[lod], x0 = ix * S, z0 = iz * S, step = S / res, n = res + 1, w = n + 2;
    const nv = n * n, edge = 4 * res, total = nv + edge;
    const H = new Float32Array(w * w);
    for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) H[(j + 1) * w + (i + 1)] = heightAt(x0 + i * step, z0 + j * step);
    const hAt = (i, j) => H[(j + 1) * w + (i + 1)];
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3);
    const tmp = new THREE10.Color();
    const put = (vi2, i, j, skirt) => {
      const x = x0 + i * step, z = z0 + j * step, h = hAt(i, j);
      pos[3 * vi2] = x;
      pos[3 * vi2 + 1] = h - skirt;
      pos[3 * vi2 + 2] = z;
      const nx = hAt(i - 1, j) - hAt(i + 1, j), nz = hAt(i, j - 1) - hAt(i, j + 1), l = Math.hypot(nx, 2 * step, nz);
      nor[3 * vi2] = nx / l;
      nor[3 * vi2 + 1] = 2 * step / l;
      nor[3 * vi2 + 2] = nz / l;
      const sl = Math.hypot(nx, nz) / (2 * step), sf = surfaceAt(x, z, h, sl);
      tmp.copy(COLORS[sf]);
      if (sf === 0 && h < 0.5) tmp.lerp(WET, Math.min(1, (0.5 - h) / 1.5));
      const v = 0.9 + vnoise(x * 0.09, z * 0.09) * 0.2;
      col[3 * vi2] = tmp.r * v;
      col[3 * vi2 + 1] = tmp.g * v;
      col[3 * vi2 + 2] = tmp.b * v;
    };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) put(j * n + i, i, j, 0);
    const sk = T.skirt;
    let vi = nv;
    const skirtIdx = [[], [], [], []];
    for (let i = 0; i < n - 1; i++) {
      [[i, 0], [i, n - 1], [0, i], [n - 1, i]].forEach(([ci, cj], s) => {
        put(vi, ci, cj, sk);
        skirtIdx[s][i] = vi++;
      });
    }
    const idx = [];
    for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const link = (s, ring, flip) => {
      for (let i = 0; i < res - 1; i++) {
        const t0 = ring(i), t1 = ring(i + 1), b0 = skirtIdx[s][i], b1 = skirtIdx[s][i + 1];
        if (flip) idx.push(t0, t1, b0, t1, b1, b0);
        else idx.push(t0, b0, t1, t1, b0, b1);
      }
    };
    link(0, (i) => i, false);
    link(1, (i) => (n - 1) * n + i, true);
    link(2, (i) => i * n, true);
    link(3, (i) => i * n + (n - 1), false);
    const g = new THREE10.BufferGeometry();
    g.setAttribute("position", new THREE10.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE10.BufferAttribute(nor, 3));
    g.setAttribute("color", new THREE10.BufferAttribute(col, 3));
    g.setIndex(new THREE10.BufferAttribute(total > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1));
    g.computeBoundingSphere();
    const m = new THREE10.Mesh(g, this.mat);
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    return m;
  }
  dispose() {
    for (const c of this.chunks.values()) c.mesh.geometry.dispose();
    this.chunks.clear();
    this.mat.dispose();
  }
};

// src/world/water.ts
import * as THREE11 from "three";
var EXTENT = 1600;
var Water = class {
  mesh;
  mat;
  tex;
  t0 = performance.now();
  constructor() {
    const R = CONFIG.world.waterTexRes, data = new Uint16Array(R * R);
    for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) {
      const x = -EXTENT / 2 + (i + 0.5) * EXTENT / R, z = -EXTENT / 2 + (j + 0.5) * EXTENT / R;
      data[j * R + i] = THREE11.DataUtils.toHalfFloat(Math.max(-40, Math.min(40, heightAt(x, z))));
    }
    this.tex = new THREE11.DataTexture(data, R, R, THREE11.RedFormat, THREE11.HalfFloatType);
    this.tex.minFilter = this.tex.magFilter = THREE11.LinearFilter;
    this.tex.wrapS = this.tex.wrapT = THREE11.ClampToEdgeWrapping;
    this.tex.needsUpdate = true;
    this.mat = new THREE11.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: true,
      uniforms: THREE11.UniformsUtils.merge([THREE11.UniformsLib.fog, {
        uTime: { value: 0 },
        uDepthTex: { value: this.tex },
        uMapOrigin: { value: new THREE11.Vector2(-EXTENT / 2, -EXTENT / 2) },
        uMapSize: { value: EXTENT },
        uSea: { value: CONFIG.world.seaLevel },
        uShallow: { value: new THREE11.Color("#46b8ad") },
        uDeep: { value: new THREE11.Color("#0b3550") },
        uSkyMid: { value: new THREE11.Color("#2a7a90") },
        uSkyTop: { value: new THREE11.Color("#0c3446") },
        uSun: { value: new THREE11.Color("#ffcf8a") },
        uSunDir: { value: SUN_DIR.clone() },
        uMood: { value: 0 }
      }]),
      vertexShader: (
        /* glsl */
        `
        uniform float uTime; varying vec3 vWorld;
        #include <fog_pars_vertex>
        void main(){
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float w = sin(wp.x * 0.08 + uTime * 0.9) * 0.12 + sin(wp.z * 0.11 - uTime * 0.7) * 0.10 + sin((wp.x + wp.z) * 0.05 + uTime * 0.5) * 0.15;
          wp.y += w * 0.35; vWorld = wp.xyz;
          vec4 mvPosition = viewMatrix * wp;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`
      ),
      fragmentShader: (
        /* glsl */
        `
        uniform float uTime, uSea, uMapSize, uMood; uniform vec2 uMapOrigin; uniform sampler2D uDepthTex;
        uniform vec3 uShallow, uDeep, uSkyMid, uSkyTop, uSun, uSunDir; varying vec3 vWorld;
        #include <common>
        #include <fog_pars_fragment>
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y); }
        vec3 sky(vec3 d){
          float h = clamp(d.y, 0.0, 1.0);
          vec3 c = mix(uSkyMid, uSkyTop, smoothstep(0.18, 0.95, h));
          c = mix(fogColor, c, smoothstep(0.0, 0.32, h));
          float sd = max(dot(d, normalize(uSunDir)), 0.0);
          return c + uSun * (pow(sd, 5.0) * 0.30 + pow(sd, 70.0) * 0.9);
        }
        void main(){
          vec2 p = vWorld.xz;
          float h = texture2D(uDepthTex, (p - uMapOrigin) / uMapSize).r;
          float depth = uSea - h;
          // \u89E3\u6790\u6CE2\u6D6A\u6CD5\u7EBF + \u566A\u58F0\u6D9F\u6F2A
          float dx = cos(p.x * 0.08 + uTime * 0.9) * 0.0096 + cos((p.x + p.y) * 0.05 + uTime * 0.5) * 0.0075;
          float dz = cos(p.y * 0.11 - uTime * 0.7) * 0.011 + cos((p.x + p.y) * 0.05 + uTime * 0.5) * 0.0075;
          float r1 = vnoise(p * 0.8 + uTime * 0.35) - 0.5, r2 = vnoise(p * 1.7 - uTime * 0.5) - 0.5;
          vec3 N = normalize(vec3(-(dx * 6.0 + r1 * 0.18), 1.0, -(dz * 6.0 + r2 * 0.18)));
          vec3 V = normalize(cameraPosition - vWorld);
          float fres = 0.04 + 0.9 * pow(1.0 - max(dot(N, V), 0.0), 4.0);
          vec3 R = reflect(-V, N); R.y = abs(R.y);
          vec3 refl = sky(R);
          float dd = clamp(depth, 0.0, 30.0);
          vec3 shallow = mix(uShallow, vec3(0.62, 0.5, 0.3), uMood * 0.35), deep = mix(uDeep, vec3(0.2, 0.17, 0.12), uMood * 0.4);
          vec3 body = mix(shallow, deep, 1.0 - exp(-dd * 0.16));
          vec3 col = mix(body, refl, fres);
          col += uSun * pow(max(dot(R, normalize(uSunDir)), 0.0), 220.0) * 1.4;
          float band = smoothstep(1.2, 0.0, depth);
          float foam = band * smoothstep(0.35, 0.75, vnoise(p * 0.9 + uTime * 0.4) + sin(depth * 5.0 - uTime * 1.6) * 0.25);
          col = mix(col, vec3(0.92, 0.96, 0.95), foam * 0.8);
          float alpha = smoothstep(-0.12, 0.35, depth) * mix(0.62, 1.0, 1.0 - exp(-dd * 0.25));
          gl_FragColor = vec4(col, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`
      )
    });
    this.mesh = new THREE11.Mesh(new THREE11.PlaneGeometry(2600, 2600, 64, 64), this.mat);
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.y = CONFIG.world.seaLevel;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }
  /** 每帧：平面跟随相机（按 24m 对齐，波浪用世界坐标所以不会"游泳"）；颜色随情绪微调 */
  update(camX, camZ, mood2) {
    this.mesh.position.x = Math.round(camX / 24) * 24;
    this.mesh.position.z = Math.round(camZ / 24) * 24;
    this.mat.uniforms.uTime.value = (performance.now() - this.t0) / 1e3;
    this.mat.uniforms.uMood.value = mood2;
  }
  dispose() {
    this.mesh.geometry.dispose();
    this.mat.dispose();
    this.tex.dispose();
  }
};

// src/world/world.ts
var DECK = { x0: 97, x1: 123, z0: -10, z1: 7.4, y: 3.8, mouthX0: 103.3, mouthX1: 107 };
function boxGeo2(w, h, d) {
  const g = new THREE12.BoxGeometry(w, h, d), uv = g.getAttribute("uv");
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) {
    const i = f * 4 + v;
    uv.setXY(i, uv.getX(i) * dims[f][0], uv.getY(i) * dims[f][1]);
  }
  return g;
}
var IslandWorld = class {
  constructor(d) {
    this.d = d;
    this.terrain = new Terrain(d.tier);
    this.water = new Water();
    this.scenery = new Scenery(this.plan, d.tier);
    d.scene.add(this.terrain.group, this.water.mesh, this.scenery.group, this.extra);
    const env = { scene: d.scene, fx: d.fx, tier: d.tier, hooks: d.hooks, physics: d.physics, mats: d.mats };
    this.activation = new Activation(env, this.plan, this.scenery);
    this.buildSkybridge();
    this.buildDestinations();
  }
  plan = buildCityPlan();
  terrain;
  water;
  scenery;
  activation;
  destinations = [];
  escalators = [];
  extra = new THREE12.Group();
  owned = [];
  evacReason = null;
  wallsScratch = [];
  /* ───────────────────────── 扶梯连廊 ───────────────────────── */
  buildSkybridge() {
    const S = CONFIG.escalator, M = this.d.mats;
    const mk2 = (x0, up) => {
      const esc = new Escalator({ x0, z0: 14, y0: 0, dx: 0, dz: -1, run: S.run, rise: S.rise, width: S.width, speed: S.speed, up });
      const view = new EscalatorView(esc, M);
      this.extra.add(view.group);
      this.escalators.push({ esc, view });
    };
    mk2(104, true);
    mk2(106.2, false);
    const deckG = boxGeo2(DECK.x1 - DECK.x0, 0.4, DECK.z1 - DECK.z0);
    this.owned.push(deckG);
    const deck = new THREE12.Mesh(deckG, M.concrete);
    deck.position.set((DECK.x0 + DECK.x1) / 2, DECK.y - 0.2, (DECK.z0 + DECK.z1) / 2);
    deck.castShadow = deck.receiveShadow = true;
    this.extra.add(deck);
    const pg = new THREE12.CylinderGeometry(0.35, 0.4, DECK.y, 10);
    this.owned.push(pg);
    for (const [x, z] of [[99, -8], [121, -8], [99, 5.5], [121, 5.5], [110, -8], [110, 5.5]]) {
      const p = new THREE12.Mesh(pg, M.concrete);
      p.position.set(x, DECK.y / 2, z);
      p.castShadow = true;
      this.extra.add(p);
    }
    const rail = (x0, x1, z0, z1) => {
      const g = new THREE12.BoxGeometry(Math.max(0.08, x1 - x0), 1.1, Math.max(0.08, z1 - z0));
      this.owned.push(g);
      const m = new THREE12.Mesh(g, M.glassWindow);
      m.position.set((x0 + x1) / 2, DECK.y + 0.55, (z0 + z1) / 2);
      this.extra.add(m);
    };
    rail(DECK.x0, DECK.x0, DECK.z0, DECK.z1);
    rail(DECK.x1, DECK.x1, DECK.z0, DECK.z1);
    rail(DECK.x0, DECK.x1, DECK.z0, DECK.z0);
    rail(DECK.x0, DECK.mouthX0, DECK.z1, DECK.z1);
    rail(DECK.mouthX1, DECK.x1, DECK.z1, DECK.z1);
  }
  deckWalls(feetY, x, z, out) {
    if (feetY < DECK.y - 0.8 || x < DECK.x0 - 2 || x > DECK.x1 + 2 || z < DECK.z0 - 2 || z > DECK.z1 + 2) return;
    const t = 0.12;
    out.push(
      { minX: DECK.x0 - t, maxX: DECK.x0 + t, minZ: DECK.z0, maxZ: DECK.z1 },
      { minX: DECK.x1 - t, maxX: DECK.x1 + t, minZ: DECK.z0, maxZ: DECK.z1 },
      { minX: DECK.x0, maxX: DECK.x1, minZ: DECK.z0 - t, maxZ: DECK.z0 + t },
      { minX: DECK.x0, maxX: DECK.mouthX0, minZ: DECK.z1 - t, maxZ: DECK.z1 + t },
      { minX: DECK.mouthX1, maxX: DECK.x1, minZ: DECK.z1 - t, maxZ: DECK.z1 + t }
    );
  }
  /* ───────────────────────── 地图 / 快速旅行 ───────────────────────── */
  buildDestinations() {
    const D = this.destinations, sp = this.plan.spawn;
    D.push({ id: "spawn", name: "\u8001\u57CE\u5E7F\u573A\uFF08\u51FA\u751F\u70B9\uFF09", x: sp.x, z: sp.z });
    for (const l of this.plan.lots) if (l.archetype) D.push({ id: l.id, name: `\u4EFB\u52A1 \xB7 ${l.name}`, x: l.x, z: l.z + l.d / 2 + 16 });
    D.push({ id: "deck", name: "\u7A7A\u4E2D\u8FDE\u5ECA\uFF08\u6276\u68AF\uFF09", x: 104, z: 18 });
    const mall = this.plan.lots.find((l) => l.zone === "mall");
    if (mall) D.push({ id: "mall", name: "\u6D77\u6E2F\u8D2D\u7269\u4E2D\u5FC3\uFF08\u666F\u89C2\uFF09", x: mall.x, z: mall.z + mall.d / 2 + 16 });
    const port = this.plan.lots.find((l) => l.zone === "port");
    if (port) D.push({ id: "port", name: "\u6E2F\u53E3\u5806\u573A", x: port.x, z: port.z + 40 });
    let bz = 180;
    while (bz < 420 && heightAt(0, bz) > 0.6) bz += 4;
    D.push({ id: "beach", name: "\u5357\u5CB8\u6C99\u6EE9", x: 0, z: bz - 6 });
    D.push({ id: "hill", name: "\u5317\u5CB8\u5C71\u4E18", x: 0, z: -470 });
  }
  sampleHeight(x, z) {
    return heightAt(x, z);
  }
  /* ───────────────────────── WalkEnv ───────────────────────── */
  walk = {
    walls: (x, z, feetY, out) => {
      for (const b of this.activation.all()) b.walls(x, z, feetY, out);
      for (const { esc } of this.escalators) for (const r of esc.rails()) if (x > r.minX - 3 && x < r.maxX + 3 && z > r.minZ - 3 && z < r.maxZ + 3) out.push(r);
      if (x > 100 && x < 111 && z > 6 && z < 15) out.push({ minX: 104.5, maxX: 105.7, minZ: DECK.z1, maxZ: 14.2 });
      this.deckWalls(feetY, x, z, out);
    },
    groundY: (x, z, feetY) => {
      let g = heightAt(x, z);
      const step = CONFIG.player.step;
      for (const b of this.activation.all()) g = Math.max(g, b.groundY(x, z, feetY));
      for (const { esc } of this.escalators) {
        const s = esc.surfaceY(x, z);
        if (s > g && s <= feetY + step) g = s;
      }
      if (x >= DECK.x0 && x <= DECK.x1 && z >= DECK.z0 && z <= DECK.z1 && DECK.y <= feetY + step) g = Math.max(g, DECK.y);
      return g;
    },
    conveyor: (x, z, feetY, out) => {
      for (const { esc } of this.escalators) {
        const s = esc.surfaceY(x, z);
        if (s > -Infinity && Math.abs(feetY - s) < 0.5) esc.conveyor(x, z, out);
      }
    },
    ride: (x, z, feetY) => {
      for (const b of this.activation.all()) {
        const r = b.rideY(x, z, feetY);
        if (r !== null) return r;
      }
      return null;
    },
    passable: (x, z) => isWalkable(x, z)
  };
  /* ───────────────────────── 每帧 ───────────────────────── */
  /** 流式加载/LOD：地形补建、海面跟随、楼群的 proxy↔dormant 切换 */
  update(px, pz, camX, camZ, mood2) {
    this.terrain.update(px, pz);
    this.water.update(camX, camZ, mood2);
    this.activation.update(px, pz);
  }
  /** 开局把周围一次性建好（加载界面里调用） */
  prewarm(px, pz) {
    this.terrain.prewarm(px, pz);
    this.activation.update(px, pz, true);
  }
  /** 固定步长：激活楼的 求解器 → 共享 Rapier 步进；所有非废墟楼的电梯；扶梯踏步 */
  stepSim(dt, px, py, pz) {
    let solver = 0, physics2 = 0;
    let anyActive = false;
    for (const b of this.activation.all()) {
      if (b.mode !== "ruin" && Math.hypot(b.lot.x - px, b.lot.z - pz) < 200) b.stepElevator(dt, px, py, pz);
      if (b.mode === "active") {
        solver += b.preStep(dt).solver;
        anyActive = true;
      }
    }
    if (anyActive) {
      this.d.physics.step();
      physics2 = this.d.physics.stepMs;
    }
    for (const { esc } of this.escalators) esc.update(dt);
    return { solver, physics: physics2 };
  }
  syncVisuals(dt) {
    for (const b of this.activation.all()) b.syncVisuals(dt);
    for (const { view } of this.escalators) view.update();
  }
  active() {
    return this.activation.active();
  }
  /** 玩家身在某栋楼的电梯/楼层范围内时返回那栋（呼梯、乘梯用） */
  buildingAt(x, z, m = 3) {
    for (const b of this.activation.all()) if (b.mode !== "ruin" && b.contains(x, z, m)) return b;
    return null;
  }
  /* ───────────────────────── 撤离 ───────────────────────── */
  requestEvac(reason) {
    this.evacReason = reason;
  }
  /** 楼塌了而玩家还在楼里 / 轿厢随楼坠落时，返回撤离原因（main 据此把玩家传送到安全点） */
  evacuateCheck(px, pz) {
    if (this.evacReason) {
      const r = this.evacReason;
      this.evacReason = null;
      return r;
    }
    const a = this.active();
    if (a && a.failed && a.contains(px, pz, 4)) return "\u697C\u4F53\u574D\u584C\uFF0C\u5DF2\u628A\u4F60\u64A4\u79BB\u5230\u5B89\u5168\u533A";
    return null;
  }
  safeSpot(x, z) {
    let sx = x, sz = z;
    for (let it = 0; it < 4; it++) for (const b of this.activation.all()) {
      const f = b.layout.footprint, m = CONFIG.tools.safeMargin + 3;
      if (sx > f.minX - m && sx < f.maxX + m && sz > f.minZ - m && sz < f.maxZ + m) {
        const dl = sx - (f.minX - m), dr = f.maxX + m - sx, dt = sz - (f.minZ - m), db = f.maxZ + m - sz, mn = Math.min(dl, dr, dt, db);
        if (mn === db) sz = f.maxZ + m + 0.5;
        else if (mn === dl) sx = f.minX - m - 0.5;
        else if (mn === dr) sx = f.maxX + m + 0.5;
        else sz = f.minZ - m - 0.5;
      }
    }
    return { x: sx, y: Math.max(0, heightAt(sx, sz)), z: sz };
  }
  setTier(t) {
    this.terrain.setTier(t);
    for (const b of this.activation.all()) b.setTier(t);
  }
  dispose() {
    this.activation.dispose();
    this.terrain.dispose();
    this.water.dispose();
    this.scenery.dispose();
    this.escalators.forEach((e) => e.view.dispose());
    this.owned.forEach((o) => o.dispose());
    this.d.scene.remove(this.terrain.group, this.water.mesh, this.scenery.group, this.extra);
  }
};

// src/player.ts
var Player = class {
  x = 0;
  y = 0;
  z = 0;
  // y = 脚下高度
  yaw = 0;
  pitch = 0;
  vy = 0;
  grounded = true;
  riding = false;
  walkPhase = 0;
  speed = 0;
  vx = 0;
  vz = 0;
  walls = [];
  conv = { x: 0, z: 0 };
  teleport(x, y, z) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.vx = this.vz = this.vy = 0;
    this.riding = false;
    this.grounded = true;
  }
  look(dx, dy) {
    this.yaw -= dx;
    this.pitch = Math.max(-CONFIG.input.pitchLimit, Math.min(CONFIG.input.pitchLimit, this.pitch - dy));
  }
  update(dt, mx, my, sprint, env) {
    const P = CONFIG.player, M = CONFIG.world;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const want = sprint && !this.riding ? P.sprint : P.walk;
    const len = Math.hypot(mx, my), k = len > 1 ? 1 / len : 1;
    const tx = (mx * cy - my * sy) * k * want, tz = (-mx * sy - my * cy) * k * want;
    const a = Math.min(1, P.accel * dt);
    this.vx += (tx - this.vx) * a;
    this.vz += (tz - this.vz) * a;
    this.conv.x = 0;
    this.conv.z = 0;
    if (this.grounded) env.conveyor(this.x, this.z, this.y, this.conv);
    const ox = this.x, oz = this.z, oy = this.y;
    this.x += (this.vx + this.conv.x) * dt;
    this.z += (this.vz + this.conv.z) * dt;
    const r = P.radius;
    this.walls.length = 0;
    env.walls(this.x, this.z, this.y, this.walls);
    for (let it = 0; it < 3; it++) for (const b of this.walls) {
      const cx = Math.max(b.minX, Math.min(this.x, b.maxX)), cz = Math.max(b.minZ, Math.min(this.z, b.maxZ));
      const dx = this.x - cx, dz = this.z - cz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2), push = (r - d) / d;
        this.x += dx * push;
        this.z += dz * push;
      } else {
        const l = this.x - b.minX, rr = b.maxX - this.x, t = this.z - b.minZ, bt = b.maxZ - this.z, m = Math.min(l, rr, t, bt);
        if (m === l) this.x = b.minX - r;
        else if (m === rr) this.x = b.maxX + r;
        else if (m === t) this.z = b.minZ - r;
        else this.z = b.maxZ + r;
      }
    }
    const hd = Math.hypot(this.x - ox, this.z - oz);
    let g = env.groundY(this.x, this.z, this.y);
    if (!env.passable(this.x, this.z) || this.grounded && g - this.y > P.step * 0.6 + M.maxSlope * hd) {
      this.x = ox;
      this.z = oz;
      this.vx = this.vz = 0;
      g = env.groundY(this.x, this.z, this.y);
    }
    const ride = env.ride(this.x, this.z, this.y);
    if (ride !== null) {
      this.y = ride;
      this.vy = 0;
      this.grounded = true;
      this.riding = true;
    } else {
      this.riding = false;
      if (this.grounded && this.y - g <= 0.35 && this.y - g >= -P.step) {
        this.y = g;
        this.vy = 0;
      } else {
        this.grounded = false;
        this.vy -= 9.81 * dt;
        this.y += this.vy * dt;
        if (this.y <= g) {
          this.y = g;
          this.vy = 0;
          this.grounded = true;
        }
      }
    }
    if (this.y < -60) {
      this.y = oy;
      this.vy = 0;
    }
    this.speed = Math.hypot(this.vx, this.vz);
    this.walkPhase += this.speed * dt * 2.1;
  }
  eyeY() {
    return this.y + CONFIG.player.eye + Math.sin(this.walkPhase * 2) * 0.035 * Math.min(1, this.speed / 3);
  }
};

// src/input.ts
var Input = class {
  constructor(canvas, layer, joy, hooks2) {
    this.canvas = canvas;
    this.layer = layer;
    this.joy = joy;
    this.hooks = hooks2;
    this.mode = matchMedia("(pointer: coarse)").matches ? "touch" : "desktop";
    const I = CONFIG.input;
    for (const ev of ["gesturestart", "gesturechange", "gestureend"]) document.addEventListener(ev, (e) => e.preventDefault());
    document.addEventListener("touchmove", (e) => {
      if (!e.target.closest(".scroll-ok")) e.preventDefault();
    }, { passive: false });
    document.addEventListener("contextmenu", (e) => e.preventDefault());
    addEventListener("resize", () => {
      const r = this.rotated();
      if (r !== this.lastRot) {
        this.lastRot = r;
        this.resetTouch();
      }
    });
    layer.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse") {
        this.setMode("desktop");
        if (!this.locked) {
          canvas.requestPointerLock?.();
          return;
        }
        if (e.button === 0) {
          this.useHeld = true;
          hooks2.onUse();
        }
        return;
      }
      this.setMode("touch");
      layer.setPointerCapture(e.pointerId);
      const p = this.mapPt(e);
      if (p.x < this.layer.clientWidth * I.touchLeftFrac && this.joyId < 0) {
        this.joyId = e.pointerId;
        this.joyOx = e.clientX;
        this.joyOy = e.clientY;
        joy.base.style.transform = `translate(${p.x}px, ${p.y}px)`;
        joy.knob.style.transform = "translate(0px, 0px)";
        joy.base.classList.add("on");
      } else if (this.lookId < 0) {
        this.lookId = e.pointerId;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
      }
    });
    layer.addEventListener("pointermove", (e) => {
      if (e.pointerId === this.joyId) {
        const jd = this.mapDelta(e.clientX - this.joyOx, e.clientY - this.joyOy);
        let dx = jd.x, dy = jd.y;
        const len = Math.hypot(dx, dy);
        if (len > I.joyRadius) {
          dx *= I.joyRadius / len;
          dy *= I.joyRadius / len;
        }
        joy.knob.style.transform = `translate(${dx}px, ${dy}px)`;
        const mag = Math.min(1, len / I.joyRadius);
        const k = mag < I.joyDead ? 0 : (mag - I.joyDead) / (1 - I.joyDead);
        this.move.x = dx / Math.max(1, len) * k;
        this.move.y = -dy / Math.max(1, len) * k;
        this.sprint = mag >= I.joySprintAt;
      } else if (e.pointerId === this.lookId) {
        const ld = this.mapDelta(e.clientX - this.lastX, e.clientY - this.lastY);
        this.lookX += ld.x * I.lookSensTouch;
        this.lookY += ld.y * I.lookSensTouch;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
      }
    });
    const release = (e) => {
      if (e.pointerType === "mouse") {
        if (e.button === 0) this.useHeld = false;
        return;
      }
      if (e.pointerId === this.joyId) {
        this.joyId = -1;
        this.move.x = this.move.y = 0;
        this.sprint = false;
        joy.base.classList.remove("on");
      }
      if (e.pointerId === this.lookId) this.lookId = -1;
    };
    layer.addEventListener("pointerup", release);
    layer.addEventListener("pointercancel", release);
    layer.addEventListener("lostpointercapture", release);
    document.addEventListener("pointerlockchange", () => {
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked) this.useHeld = false;
      hooks2.onLockChange(this.locked);
    });
    document.addEventListener("mousemove", (e) => {
      if (!this.locked) return;
      this.lookX += e.movementX * I.lookSensMouse;
      this.lookY += e.movementY * I.lookSensMouse;
    });
    layer.addEventListener("wheel", (e) => {
      e.preventDefault();
      hooks2.onCycleTool(e.deltaY > 0 ? 1 : -1);
    }, { passive: false });
    addEventListener("keydown", (e) => {
      if (e.target.tagName === "TEXTAREA") return;
      if (e.repeat) return;
      this.keys.add(e.code);
      switch (e.code) {
        case "Digit1":
          hooks2.onTool(0);
          break;
        case "Digit2":
          hooks2.onTool(1);
          break;
        case "KeyX":
          hooks2.onXray();
          break;
        case "KeyT":
          hooks2.onCycleDelay();
          break;
        case "KeyG":
          hooks2.onToggleStats();
          break;
        case "KeyE":
          hooks2.onAction();
          break;
        case "KeyM":
          hooks2.onMap();
          break;
        case "KeyF":
          hooks2.onDetonate(true);
          break;
        case "Space":
          this.useHeld = true;
          hooks2.onUse();
          e.preventDefault();
          break;
      }
      if (/^(Key[WASD]|Arrow|Shift)/.test(e.code)) this.setMode("desktop");
    });
    addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
      if (e.code === "KeyF") hooks2.onDetonate(false);
      if (e.code === "Space") this.useHeld = false;
    });
    addEventListener("blur", () => {
      this.keys.clear();
      this.useHeld = false;
      hooks2.onDetonate(false);
    });
  }
  mode;
  /** 移动向量：x 右为正，y 前为正，长度 0..1 */
  move = { x: 0, y: 0 };
  sprint = false;
  /** 鼠标左键/空格按住（锤可连击） */
  useHeld = false;
  locked = false;
  keys = /* @__PURE__ */ new Set();
  lookX = 0;
  lookY = 0;
  joyId = -1;
  joyOx = 0;
  joyOy = 0;
  lookId = -1;
  lastX = 0;
  lastY = 0;
  /* 外壳在竖屏时把整个画面旋转 90°（默认横屏，用户自然把手机横过来）；
     触摸的原始坐标是竖屏坐标系，这里统一换算回画面坐标系。
     是否旋转只认外壳脚本开关的 html.rot，避免 CSS 与输入各判一次、偶尔不一致。 */
  lastRot = document.documentElement.classList.contains("rot");
  rotated() {
    return document.documentElement.classList.contains("rot");
  }
  mapPt(e) {
    const vw = document.documentElement.clientWidth || innerWidth;
    return this.rotated() ? { x: e.clientY, y: vw - e.clientX } : { x: e.clientX, y: e.clientY };
  }
  mapDelta(rdx, rdy) {
    return this.rotated() ? { x: rdy, y: -rdx } : { x: rdx, y: rdy };
  }
  resetTouch() {
    this.joyId = this.lookId = -1;
    this.move.x = this.move.y = 0;
    this.sprint = false;
    this.joy.base.classList.remove("on");
  }
  setMode(m) {
    if (m === this.mode) return;
    this.mode = m;
    if (m === "desktop") {
      this.move.x = this.move.y = 0;
      this.sprint = false;
      this.joy.base.classList.remove("on");
      this.joyId = this.lookId = -1;
    }
    this.hooks.onModeChange(m);
  }
  /** 键盘移动向量合成（每帧调用一次）；触摸移动由摇杆事件直接写入 */
  update() {
    if (this.mode !== "desktop") return;
    const k = this.keys;
    const x = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0);
    const y = (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) - (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0);
    const l = Math.hypot(x, y) || 1;
    this.move.x = x / l;
    this.move.y = y / l;
    this.sprint = k.has("ShiftLeft") || k.has("ShiftRight");
  }
  /** 取走自上次以来累计的视角增量（弧度） */
  takeLook() {
    const r = { x: this.lookX, y: this.lookY };
    this.lookX = this.lookY = 0;
    return r;
  }
  requestLock() {
    if (this.mode === "desktop") this.canvas.requestPointerLock?.();
  }
};

// src/ui.ts
var $ = (id) => {
  const e = document.getElementById(id);
  if (!e) throw new Error(`index.html \u7F3A\u5C11\u5143\u7D20 #${id}`);
  return e;
};
var f1 = (x) => x.toFixed(1).padStart(5);
var UI = class {
  constructor(cb) {
    this.cb = cb;
    this.tools.forEach((el, i) => el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      cb.onTool(i);
    }));
    const b = this.boom;
    b.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      this.startDetonateHold();
    });
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(ev, () => this.stopDetonateHold());
    const use = $("btn-use");
    use.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      use.setPointerCapture(e.pointerId);
      this.useHeld = true;
      use.classList.add("down");
      cb.onUseDown();
    });
    const up = () => {
      if (!this.useHeld) return;
      this.useHeld = false;
      use.classList.remove("down");
      cb.onUseUp();
    };
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) use.addEventListener(ev, up);
    const xr = $("btn-xray");
    xr.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      const on = !xr.classList.contains("active");
      cb.onXray(on);
    });
    $("btn-quality").addEventListener("pointerdown", (e) => {
      e.preventDefault();
      cb.onQuality();
    });
    $("btn-delay").addEventListener("pointerdown", (e) => {
      e.preventDefault();
      cb.onDelay();
    });
    $("btn-restart").addEventListener("pointerdown", (e) => {
      e.preventDefault();
      cb.onRestart();
    });
    $("btn-data").addEventListener("pointerdown", (e) => {
      e.preventDefault();
      cb.onData();
    });
    $("btn-stats").addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.toggleStats();
    });
    $("btn-data-close").addEventListener("pointerdown", () => $("overlay-data").classList.remove("show"));
    $("btn-copy").addEventListener("pointerdown", async () => {
      const ta = $("data-text");
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      try {
        await navigator.clipboard.writeText(ta.value);
        this.toast("\u5DF2\u590D\u5236");
      } catch {
        try {
          document.execCommand("copy");
          this.toast("\u5DF2\u590D\u5236");
        } catch {
          this.toast("\u8BF7\u957F\u6309\u6587\u672C\u624B\u52A8\u590D\u5236");
        }
      }
    });
    $("btn-start").addEventListener("pointerup", (e) => {
      e.preventDefault();
      cb.onStart();
    });
    $("btn-act").addEventListener("pointerdown", (e) => {
      e.preventDefault();
      cb.onAction();
    });
    $("btn-map").addEventListener("pointerdown", (e) => {
      e.preventDefault();
      cb.onMap();
    });
    $("btn-map-close").addEventListener("pointerdown", () => $("overlay-map").classList.remove("show"));
    $("elev-open").addEventListener("pointerdown", (e) => {
      e.preventDefault();
      cb.onElevDoor(true);
    });
    $("elev-close").addEventListener("pointerdown", (e) => {
      e.preventDefault();
      cb.onElevDoor(false);
    });
    this.mapCanvas.addEventListener("pointerdown", (e) => this.onMapTap(e));
  }
  /** 触摸"使用"大按钮是否按住（和鼠标左键并列，main 里取或） */
  useHeld = false;
  toastEl = $("toast");
  toastTimer = 0;
  statsEl = $("stats");
  statsText = $("stats-text");
  lastStats = 0;
  holdRaf = 0;
  holdStart = 0;
  holding = false;
  tools = [$("tool-0"), $("tool-1")];
  boom = $("tool-boom");
  mapCanvas = $("map-canvas");
  mapData = null;
  mapBg = null;
  elevBuilt = 0;
  elevBtns = [];
  /* ───────────── 状态显示 ───────────── */
  setTool(t) {
    this.tools.forEach((el, i) => el.classList.toggle("active", i === t));
  }
  setXray(on) {
    $("btn-xray").classList.toggle("active", on);
  }
  setCharges(n, max, delay, armed) {
    $("chip-charges").textContent = armed ? `\u5F15\u7206\u5E8F\u5217\u4E2D \xB7 ${n}` : `\u96F7 ${n}/${max}`;
    $("btn-delay").textContent = `\u5EF6\u65F6 ${delay.toFixed(1)}s`;
    $("chip-charges").classList.toggle("armed", armed);
  }
  setQuality(label, auto) {
    $("btn-quality").textContent = `\u753B\u8D28 ${label}${auto ? "\xB7\u81EA\u52A8" : ""}`;
  }
  setCrosshair(hit) {
    $("crosshair").classList.toggle("hit", hit);
  }
  setMode(m) {
    document.body.dataset.input = m;
  }
  setLocked(locked) {
    document.body.classList.toggle("locked", locked);
  }
  toast(msg, ms = 1900) {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add("show");
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove("show"), ms);
  }
  setLoading(msg) {
    const el = $("loading");
    if (msg === null) {
      el.classList.add("hide");
      return;
    }
    el.classList.remove("hide");
    $("loading-text").textContent = msg;
  }
  showStart(show) {
    $("overlay-start").classList.toggle("hide", !show);
  }
  fatal(msg) {
    $("fatal-text").textContent = msg;
    $("fatal").classList.add("show");
  }
  showData(text) {
    $("data-text").value = text;
    $("overlay-data").classList.add("show");
  }
  toggleStats() {
    this.statsEl.classList.toggle("collapsed");
  }
  /* ───────────── 情境交互键 / 任务提示 ───────────── */
  setAction(label) {
    const b = $("btn-act");
    if (label === null) {
      b.classList.add("hide");
      return;
    }
    b.classList.remove("hide");
    if (b.dataset.l !== label) {
      b.dataset.l = label;
      $("act-label").textContent = label;
    }
  }
  setObjective(text) {
    const o = $("objective");
    if (o.textContent !== text) o.textContent = text;
  }
  /* ───────────── 电梯选层面板（玩家在轿厢里时显示） ───────────── */
  updateElevator(v) {
    const p = $("elev-panel");
    if (!v) {
      p.classList.remove("show");
      return;
    }
    if (this.elevBuilt !== v.floors) {
      const grid = $("elev-grid");
      grid.textContent = "";
      this.elevBtns = [];
      for (let f = v.floors - 1; f >= 0; f--) {
        const b = document.createElement("button");
        b.textContent = String(f + 1);
        b.className = "ebtn";
        b.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          this.cb.onElevFloor(f);
        });
        grid.appendChild(b);
        this.elevBtns[f] = b;
      }
      this.elevBuilt = v.floors;
    }
    p.classList.add("show");
    this.elevBtns.forEach((b, f) => {
      b.classList.toggle("lit", v.car[f]);
      b.classList.toggle("here", f === v.current);
    });
    $("elev-disp").textContent = v.status === "ok" ? `${v.current + 1}${v.dir > 0 ? " \u25B2" : v.dir < 0 ? " \u25BC" : ""}` : "\u6545\u969C";
    $("elev-disp").classList.toggle("bad", v.status !== "ok");
  }
  /* ───────────── 地图 / 快速旅行 ───────────── */
  showMap(d) {
    this.mapData = d;
    const c = this.mapCanvas, W2 = c.width, H = c.height;
    if (!this.mapBg) {
      const bg = document.createElement("canvas");
      bg.width = W2;
      bg.height = H;
      const x = bg.getContext("2d"), img = x.createImageData(W2, H);
      for (let j = 0; j < H; j++) for (let i = 0; i < W2; i++) {
        const wx = -700 + i / W2 * 1400, wz = -700 + j / H * 1200, h = d.height(wx, wz), k = (j * W2 + i) * 4;
        let r = 14, g = 54, b = 82;
        if (h > -14) {
          r = 30;
          g = 98;
          b = 118;
        }
        if (h > -1.6) {
          r = 202;
          g = 186;
          b = 140;
        }
        if (h > 1.8) {
          r = 86 + h * 1.2;
          g = 122 + h;
          b = 84;
        }
        if (h === 0 && Math.abs(wx) < 300 && wz > -400 && wz < 170) {
          r = 52;
          g = 62;
          b = 70;
        }
        img.data[k] = r;
        img.data[k + 1] = g;
        img.data[k + 2] = b;
        img.data[k + 3] = 255;
      }
      x.putImageData(img, 0, 0);
      this.mapBg = bg;
    }
    this.drawMap();
    const list = $("map-list");
    list.textContent = "";
    for (const t of d.dest) {
      const b = document.createElement("button");
      b.className = "chipbtn";
      b.textContent = t.name;
      b.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        this.cb.onTravel(t.id);
      });
      list.appendChild(b);
    }
    $("overlay-map").classList.add("show");
  }
  drawMap() {
    const d = this.mapData, c = this.mapCanvas, x = c.getContext("2d"), W2 = c.width, H = c.height;
    const sx = (wx) => (wx + 700) / 1400 * W2, sz = (wz) => (wz + 700) / 1200 * H;
    x.drawImage(this.mapBg, 0, 0);
    for (const l of d.lots) {
      x.fillStyle = l.zone === "cbd" ? "#b9dce6" : l.zone === "residential" ? "#d8cfc0" : l.zone === "mall" ? "#e6c88a" : l.zone === "port" ? "#9aa6ab" : "#cdb59b";
      x.fillRect(sx(l.x - l.w / 2), sz(l.z - l.d / 2), Math.max(1.5, l.w / 1400 * W2), Math.max(1.5, l.d / 1200 * H));
    }
    x.fillStyle = "#f0c15a";
    for (const t of d.dest) {
      x.beginPath();
      x.arc(sx(t.x), sz(t.z), 4, 0, 6.283);
      x.fill();
    }
    x.save();
    x.translate(sx(d.player.x), sz(d.player.z));
    x.rotate(-d.player.yaw);
    x.fillStyle = "#7fd6e0";
    x.strokeStyle = "#06141a";
    x.lineWidth = 2;
    x.beginPath();
    x.moveTo(0, -8);
    x.lineTo(6, 7);
    x.lineTo(0, 3);
    x.lineTo(-6, 7);
    x.closePath();
    x.stroke();
    x.fill();
    x.restore();
  }
  onMapTap(e) {
    if (!this.mapData) return;
    const r = this.mapCanvas.getBoundingClientRect(), W2 = this.mapCanvas.width, H = this.mapCanvas.height;
    const px = (e.clientX - r.left) / r.width * W2, pz = (e.clientY - r.top) / r.height * H;
    let best = null, bd = 28 * (W2 / r.width);
    for (const t of this.mapData.dest) {
      const dx = (t.x + 700) / 1400 * W2 - px, dz = (t.z + 700) / 1200 * H - pz, d = Math.hypot(dx, dz);
      if (d < bd) {
        bd = d;
        best = t.id;
      }
    }
    if (best) this.cb.onTravel(best);
  }
  hideMap() {
    $("overlay-map").classList.remove("show");
  }
  /* ───────────── 长按引爆 ───────────── */
  startDetonateHold() {
    if (this.holding) return;
    this.holding = true;
    this.holdStart = performance.now();
    this.boom.classList.add("down");
    const total = CONFIG.tools.holdToDetonate * 1e3;
    const loop = () => {
      if (!this.holding) return;
      const p = Math.min(1, (performance.now() - this.holdStart) / total);
      this.boom.style.setProperty("--p", String(p));
      this.cb.onHoldProgress(p);
      if (p >= 1) {
        this.stopDetonateHold();
        this.cb.onDetonate();
        return;
      }
      this.holdRaf = requestAnimationFrame(loop);
    };
    this.holdRaf = requestAnimationFrame(loop);
  }
  stopDetonateHold() {
    this.holding = false;
    cancelAnimationFrame(this.holdRaf);
    this.boom.classList.remove("down");
    this.boom.style.setProperty("--p", "0");
    this.cb.onHoldProgress(0);
  }
  /* ───────────── 性能面板（4Hz 刷新） ───────────── */
  updateStats(v) {
    const now = performance.now();
    if (now - this.lastStats < 1e3 / CONFIG.perf.panelHz) return;
    this.lastStats = now;
    const w = v.win, c = v.cpu;
    const L = [
      `FPS ${w.fps.toFixed(0).padStart(3)}  \u753B\u8D28 ${v.tierLabel}${v.auto ? "\xB7\u81EA\u52A8" : ""}  ${v.res} @${v.dpr.toFixed(2)}x${v.lag ? "  \u26A0\u6A21\u62DF\u53D8\u6162" : ""}`,
      `\u5E27\u95F4\u9694  avg ${f1(w.avg)}  P95 ${f1(w.p95)}  max ${f1(w.max)} ms`,
      `CPU  \u6C42\u89E3 ${c.solver.toFixed(2)} \u7269\u7406 ${c.physics.toFixed(2)} \u540C\u6B65 ${c.sync.toFixed(2)} \u6E32\u67D3 ${c.render.toFixed(2)} = ${c.total.toFixed(1)} (max ${c.max.toFixed(0)})`,
      `\u521A\u4F53 ${v.bodies}/${v.cap}  \u6D3B\u52A8 ${v.awake}  draw ${v.draws}  tri ${(v.tris / 1e3).toFixed(0)}k`
    ];
    if (v.live) L.push(`\u25B6 \u574D\u584C\u4E2D ${v.phase}  avg ${f1(v.live.avg)}  P95 ${f1(v.live.p95)}  max ${f1(v.live.max)} ms  (${v.live.n} \u5E27)`);
    if (v.last) {
      const k = v.last;
      L.push(`\u25A0 \u4E0A\u6B21\u574D\u584C ${k.seconds.toFixed(1)}s  \u95F4\u9694 avg ${f1(k.avg)}  P95 ${f1(k.p95)}  max ${f1(k.max)} ms`);
      L.push(`   \u7269\u7406\u6B65 P95 ${f1(k.physP95)}  max ${f1(k.physMax)} ms  \u5CF0\u503C\u521A\u4F53 ${k.peakBodies}  \u6863\u4F4D ${k.tier}${k.tierChanged ? " \u26A0\u671F\u95F4\u6362\u6863" : ""}`);
    } else if (!v.live) L.push("\u25A1 \u8FD8\u6CA1\u6709\u574D\u584C\u6570\u636E\uFF1A\u63A5\u4EFB\u52A1 \u2192 \u5E03\u96F7 \u2192 \u957F\u6309\u5F15\u7206");
    L.push(v.extra);
    this.statsText.textContent = L.join("\n");
  }
};

// src/perf.ts
function pctl(src, n) {
  if (n === 0) return { n: 0, avg: 0, p95: 0, p99: 0, max: 0, fps: 0 };
  const a = new Float32Array(n);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    a[i] = src[i];
    sum += a[i];
  }
  a.sort();
  const q = (p) => a[Math.min(n - 1, Math.floor(p * (n - 1)))];
  const avg = sum / n;
  return { n, avg, p95: q(0.95), p99: q(0.99), max: a[n - 1], fps: avg > 0 ? 1e3 / avg : 0 };
}
var Perf = class {
  ring = new Float32Array(CONFIG.perf.window);
  head = 0;
  count = 0;
  /** 各阶段 CPU 耗时（毫秒，指数滑动平均） */
  stage = { input: 0, solver: 0, physics: 0, sync: 0, render: 0, cpu: 0 };
  cpuMax = 0;
  cFrames = [];
  cPhys = [];
  collapseActive = false;
  cStart = 0;
  cPeak = 0;
  cTierChanged = false;
  lastCollapse = null;
  frame(ms) {
    this.ring[this.head] = ms;
    this.head = (this.head + 1) % this.ring.length;
    this.count = Math.min(this.count + 1, this.ring.length);
    if (this.collapseActive) this.cFrames.push(ms);
  }
  setStage(k, ms) {
    this.stage[k] += (ms - this.stage[k]) * 0.1;
  }
  cpuSample(ms) {
    this.setStage("cpu", ms);
    if (ms > this.cpuMax) this.cpuMax = ms;
  }
  physSample(ms, bodies) {
    if (!this.collapseActive) return;
    this.cPhys.push(ms);
    if (bodies > this.cPeak) this.cPeak = bodies;
  }
  window() {
    return pctl(this.ring, this.count);
  }
  collapseLive() {
    return this.collapseActive ? pctl(this.cFrames, this.cFrames.length) : null;
  }
  beginCollapse() {
    if (this.collapseActive) return;
    this.collapseActive = true;
    this.cFrames = [];
    this.cPhys = [];
    this.cPeak = 0;
    this.cTierChanged = false;
    this.cStart = performance.now();
  }
  markTierChanged() {
    this.cTierChanged = true;
  }
  endCollapse(tier2) {
    if (!this.collapseActive) return null;
    this.collapseActive = false;
    const f = pctl(this.cFrames, this.cFrames.length), p = pctl(this.cPhys, this.cPhys.length);
    this.lastCollapse = {
      seconds: (performance.now() - this.cStart) / 1e3,
      frames: f.n,
      avg: f.avg,
      p95: f.p95,
      p99: f.p99,
      max: f.max,
      physP95: p.p95,
      physMax: p.max,
      peakBodies: this.cPeak,
      tier: tier2,
      tierChanged: this.cTierChanged
    };
    return this.lastCollapse;
  }
  /** 设备与结果的文本报告，给"复制数据"用 */
  report(extra) {
    const w = this.window(), c = this.lastCollapse, f = (x) => x.toFixed(1);
    const lines = [
      "RUIN \u7B2C0\u9636\u6BB5\u539F\u578B \xB7 \u6027\u80FD\u62A5\u544A",
      ...Object.entries(extra).map(([k, v]) => `${k}: ${v}`),
      `UA: ${navigator.userAgent}`,
      `screen: ${screen.width}x${screen.height} @dpr ${devicePixelRatio} \xB7 viewport ${innerWidth}x${innerHeight}`,
      `cores: ${navigator.hardwareConcurrency ?? "?"} \xB7 memory(GB): ${navigator.deviceMemory ?? "?"}`,
      `[\u6EDA\u52A8\u7A97\u53E3 ${w.n} \u5E27] \u95F4\u9694 avg ${f(w.avg)} \xB7 P95 ${f(w.p95)} \xB7 P99 ${f(w.p99)} \xB7 max ${f(w.max)} ms \xB7 ${f(w.fps)} fps`,
      `[CPU \u5E73\u5747] solver ${this.stage.solver.toFixed(2)} \xB7 physics ${this.stage.physics.toFixed(2)} \xB7 sync ${this.stage.sync.toFixed(2)} \xB7 render ${this.stage.render.toFixed(2)} \xB7 \u603B ${this.stage.cpu.toFixed(2)} ms\uFF08\u6700\u5927 ${f(this.cpuMax)}\uFF09`
    ];
    if (c) lines.push(`[\u4E0A\u6B21\u574D\u584C ${f(c.seconds)}s / ${c.frames} \u5E27 / \u6863\u4F4D ${c.tier}${c.tierChanged ? "\uFF08\u671F\u95F4\u6362\u6863\uFF0C\u6570\u636E\u4E0D\u53EF\u9760\uFF09" : ""}] \u95F4\u9694 avg ${f(c.avg)} \xB7 P95 ${f(c.p95)} \xB7 P99 ${f(c.p99)} \xB7 max ${f(c.max)} ms\uFF1B\u7269\u7406\u6B65 P95 ${f(c.physP95)} \xB7 max ${f(c.physMax)} ms\uFF1B\u6D3B\u8DC3\u521A\u4F53\u5CF0\u503C ${c.peakBodies}`);
    else lines.push("[\u4E0A\u6B21\u574D\u584C] \u5C1A\u65E0");
    return lines.join("\n");
  }
};

// src/interact.ts
import * as THREE13 from "three";
function findInteraction(c) {
  const { world: world2, player: p } = c;
  const b = world2.buildingAt(p.x, p.z, 4);
  if (b && !b.isRiding) {
    const f = b.nearHallPanel(p.x, p.y, p.z);
    if (f >= 0) {
      const pp = b.panelPos, to = new THREE13.Vector3(pp.x - c.eye.x, b.layout.elevator.floorY[f] + 1.2 - c.eye.y, pp.z - c.eye.z).normalize();
      if (to.dot(c.aim) > 0.55) {
        const el = b.elevator;
        if (el.status !== "ok") return { id: "hall", label: "\u7535\u68AF\u6545\u969C", run: () => c.toast(el.status === "jammed" ? "\u7535\u68AF\u5361\u4F4F\u4E86\uFF08\u4E95\u58C1\u53D7\u635F\uFF09" : "\u7535\u68AF\u5DF2\u635F\u6BC1") };
        const here = el.levelFloor() === f;
        return { id: "hall", label: here ? el.doorState === "open" ? "\u7535\u68AF\u5DF2\u5F00\u95E8" : "\u5F00\u95E8" : "\u547C\u53EB\u7535\u68AF", run: () => {
          el.pressHall(f);
          if (!here) c.toast(`\u7535\u68AF ${el.displayFloor() + 1}F \u2192 ${f + 1}F\uFF0C\u8BF7\u7A0D\u5019`);
        } };
      }
    }
  }
  return null;
}

// src/main.ts
var DT = CONFIG.sim.dt;
var $2 = (id) => document.getElementById(id);
var nextTick = () => new Promise((r) => setTimeout(r, 0));
function pickInitialTier() {
  const q = CONFIG.quality;
  if (q.initial !== "auto") return q.initial;
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  const mobile = ios || /Android|Mobile/i.test(ua) || matchMedia("(pointer: coarse)").matches;
  if (!mobile) return q.desktopDefault;
  const mem = navigator.deviceMemory;
  if (mem !== void 0 && mem <= 2 || (navigator.hardwareConcurrency || 4) <= 4) return q.lowEndDefault;
  return q.mobileDefault;
}
var ui;
var renderer;
var kit;
var vm;
var fx;
var mats;
var physics;
var world;
var input;
var player = new Player();
var perf = new Perf();
var tierName = pickInitialTier();
var tierAuto = CONFIG.quality.initial === "auto";
var tier = CONFIG.tiers[tierName];
var dpr = 1;
var resScale = 1;
var tool = 0;
var delayIdx = 1;
var xray = false;
var started = false;
var nextHammer = 0;
var mood = 0;
var moodShown = 0;
var shake = 0;
var lagging = false;
var simAcc = 0;
var lastT = 0;
var skipFrame = true;
var hoverTick = 0;
var chargeUiT = 0;
var uiT = 0;
var interactT = 0;
var collapseT = 0;
var quiet = 0;
var qFrames = 0;
var qT0 = 0;
var qStrikes = 0;
var graceUntil = 0;
var drFrames = 0;
var drT0 = 0;
var drMs = 0;
var interaction = null;
var ridingBuilding = null;
var rider = new CabinRider();
var riderB = null;
var riderSettle = 0;
var riderWorldPos = [0, 0, 0];
rider.ev.onImpact = (mag) => {
  addShake(player.x, player.y, player.z, Math.min(1.1, mag * 0.085));
  if (mag > 7) mood = Math.min(1, mood + 0.12);
};
var camEyeY = 0;
function placeCamera() {
  const amp = shake * shake * 0.16, r = () => (Math.random() - 0.5) * 2, cam = kit.camera;
  camEyeY = player.eyeY();
  cam.position.set(player.x + r() * amp, camEyeY + r() * amp, player.z + r() * amp);
  cam.rotation.set(player.pitch + r() * amp * 0.05, player.yaw + r() * amp * 0.05, r() * amp * 0.08);
}
function updateRider(dt) {
  let b = riderB;
  if (b && !b.cabinAccidentLive(player.x, player.y, player.z)) {
    riderB = null;
    b = null;
  }
  if (!b) {
    for (const bb of world.activation.all()) if (bb.cabinAccidentLive(player.x, player.y, player.z)) {
      b = bb;
      break;
    }
  }
  if (!b) return false;
  const f = b.cabinFrame(dt);
  if (!f) {
    riderB = null;
    return false;
  }
  if (riderB !== b) {
    riderB = b;
    riderSettle = 0;
    const d = qRot2(qInv(f.q), [player.x - f.px, player.y - f.py, player.z - f.pz]);
    rider.enter(d[0], Math.max(0, d[1]), d[2]);
  }
  const sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
  let wx = input.move.x * cy - input.move.y * sy, wz = -input.move.x * sy - input.move.y * cy;
  const wl = Math.hypot(wx, wz);
  if (wl > 1) {
    wx /= wl;
    wz /= wl;
  }
  const loc = qRot2(qInv(f.q), [wx, 0, wz]);
  rider.update(dt, f, loc[0], loc[2], CONFIG.player.walk);
  rider.world(f, riderWorldPos);
  player.x = riderWorldPos[0];
  player.y = riderWorldPos[1];
  player.z = riderWorldPos[2];
  player.vy = 0;
  player.grounded = rider.grounded;
  player.riding = true;
  if (f.status !== "falling" && rider.grounded && Math.abs(rider.vy) < 0.05) {
    riderSettle += dt;
    if (riderSettle > 1.2) {
      b.endRiderSession();
      riderB = null;
    }
  } else riderSettle = 0;
  return true;
}
var aimO = new THREE14.Vector3();
var aimD = new THREE14.Vector3();
function aimRay() {
  aimO.set(player.x, player.eyeY(), player.z);
  const cp = Math.cos(player.pitch);
  aimD.set(-Math.sin(player.yaw) * cp, Math.sin(player.pitch), -Math.cos(player.yaw) * cp);
}
var activeB = () => {
  let best = null, bd = 1e9;
  for (const b of world.activation.all()) {
    if (b.mode !== "active") continue;
    const d = Math.hypot(b.lot.x - player.x, b.lot.z - player.z);
    if (d < bd) {
      bd = d;
      best = b;
    }
  }
  return best;
};
function pickTarget() {
  aimRay();
  let best = null;
  for (const b of world.activation.all()) {
    if (b.mode !== "active") continue;
    const p = b.pick(aimO, aimD, CONFIG.tools.reach);
    if (p && (!best || p.dist < best.p.dist)) best = { b, p };
  }
  return best;
}
function chargeB() {
  let best = null, bd = 1e9;
  for (const b of world.activation.all()) {
    if (b.chargeCount === 0) continue;
    const d = Math.hypot(b.lot.x - player.x, b.lot.z - player.z);
    if (d < bd) {
      bd = d;
      best = b;
    }
  }
  return best;
}
function sceneryAimName() {
  let bd = 15, name = null;
  const o = [aimO.x, aimO.y, aimO.z], d = [aimD.x, aimD.y, aimD.z];
  for (const l of world.plan.lots) {
    if (l.archetype) continue;
    const mins = [l.x - l.w / 2, -2, l.z - l.d / 2], maxs = [l.x + l.w / 2, l.floors * l.storyH + 1, l.z + l.d / 2];
    let tmin = 0, tmax = bd, hit = true;
    for (let i = 0; i < 3 && hit; i++) {
      if (Math.abs(d[i]) < 1e-8) {
        if (o[i] < mins[i] || o[i] > maxs[i]) hit = false;
      } else {
        let t1 = (mins[i] - o[i]) / d[i], t2 = (maxs[i] - o[i]) / d[i];
        if (t1 > t2) {
          const tt = t1;
          t1 = t2;
          t2 = tt;
        }
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) hit = false;
      }
    }
    if (hit && tmin < bd) {
      bd = tmin;
      name = l.name;
    }
  }
  return name;
}
var sceneryToast = (name) => `\u300C${name}\u300D\u662F\u8FDC\u666F\u697C\uFF0C\u62C6\u4E0D\u4E86\uFF1B\u80FD\u62C6\u7684\u697C\u6709\u91D1\u8272\u5B89\u5168\u7EBF`;
function useTool() {
  if (!started) return;
  const T2 = CONFIG.tools;
  if (tool === 0) {
    const t = performance.now() / 1e3;
    if (t < nextHammer) return;
    nextHammer = t + T2.hammerCooldown;
    vm.swing(() => {
      const hit = pickTarget();
      if (hit) hit.b.hammer(hit.p);
      else {
        const sn = sceneryAimName();
        if (sn) ui.toast(sceneryToast(sn));
      }
    });
  } else {
    const hit = pickTarget();
    if (!hit) {
      const sn = sceneryAimName();
      ui.toast(sn ? sceneryToast(sn) : "\u9760\u8FD1\u4E00\u70B9\uFF0C\u5BF9\u51C6\u67F1\u5B50\u3001\u4E95\u58C1\u3001\u697C\u677F\u6216\u5899");
      return;
    }
    const r = hit.b.placeCharge(hit.p, T2.delays[delayIdx]);
    if (r === "full") ui.toast("\u88C5\u836F\u5DF2\u6EE1");
    else if (r === "armed") ui.toast("\u5F15\u7206\u5E8F\u5217\u8FDB\u884C\u4E2D\uFF0C\u4E0D\u80FD\u518D\u5E03\u96F7");
    else {
      vm.punch();
      refreshChargeUi();
    }
  }
}
function setTool(t) {
  tool = t;
  ui.setTool(t);
  vm.setTool(t);
}
function setXray(on) {
  xray = on;
  for (const b of world.activation.all()) b.setXray(on && b.mode === "active");
  ui.setXray(on);
}
function cycleDelay() {
  delayIdx = (delayIdx + 1) % CONFIG.tools.delays.length;
  refreshChargeUi();
  ui.toast(`\u65B0\u88C5\u836F\u5EF6\u65F6 ${CONFIG.tools.delays[delayIdx].toFixed(1)} \u79D2`);
}
function refreshChargeUi() {
  const b = chargeB() ?? activeB();
  ui.setCharges(b?.chargeCount ?? 0, CONFIG.tools.maxCharges, CONFIG.tools.delays[delayIdx], b?.armed ?? false);
}
function detonate() {
  if (!started) return;
  const b = chargeB() ?? activeB();
  if (!b) {
    ui.toast("\u9644\u8FD1\u6CA1\u6709\u53EF\u62C6\u7684\u697C");
    return;
  }
  if (CONFIG.tools.requireSafeDistance && !b.isSafe(player.x, player.z)) {
    ui.toast("\u5148\u9000\u5230\u91D1\u8272\u5B89\u5168\u7EBF\u5916\u518D\u5F15\u7206");
    return;
  }
  const n = b.detonate();
  if (n === 0) ui.toast("\u8FD8\u6CA1\u6709\u5E03\u96F7");
  else if (n < 0) ui.toast("\u5F15\u7206\u5E8F\u5217\u8FDB\u884C\u4E2D");
  else ui.toast(`\u5F15\u7206\u5E8F\u5217\u542F\u52A8 \xB7 ${n} \u679A`);
  refreshChargeUi();
}
function doAction() {
  interaction = computeInteraction();
  interaction?.run();
}
function computeInteraction() {
  aimRay();
  const a = activeB();
  return findInteraction({
    world,
    player,
    aim: aimD,
    eye: aimO,
    canFinish: false,
    onActivate: (b) => {
      const t0 = performance.now(), r = world.activation.activate(b.lot.id);
      if (r === "ok") {
        setTool(0);
        refreshChargeUi();
        ui.toast(`\u4EFB\u52A1\u5F00\u59CB\uFF1A${b.lot.name}\uFF08\u6FC0\u6D3B\u8017\u65F6 ${(performance.now() - t0).toFixed(0)}ms\uFF09`, 3200);
      } else ui.toast(r === "busy" ? "\u5148\u5B8C\u6210\u5F53\u524D\u4EFB\u52A1" : "\u8FD9\u680B\u697C\u73B0\u5728\u4E0D\u80FD\u6FC0\u6D3B");
    },
    onFinish: () => {
      if (world.activation.finishActive()) {
        ui.toast("\u4EFB\u52A1\u5B8C\u6210\uFF1A\u5E9F\u589F\u5DF2\u56FA\u5316\uFF0C\u6C42\u89E3\u5668\u4E0E\u7269\u7406\u5DF2\u56DE\u6536", 3200);
        refreshChargeUi();
      }
    },
    toast: (m) => ui.toast(m)
  });
}
function resetNearest() {
  const a = activeB();
  let id = a?.lot.id ?? null, bd = 160;
  if (!id) for (const b of world.activation.all()) {
    const d = Math.hypot(b.lot.x - player.x, b.lot.z - player.z);
    if (d < bd) {
      bd = d;
      id = b.lot.id;
    }
  }
  if (!id) {
    ui.toast("\u9644\u8FD1\u6CA1\u6709\u53EF\u91CD\u7F6E\u7684\u5730\u5757");
    return;
  }
  world.activation.reset(id);
  perf.collapseActive = false;
  setXray(false);
  refreshChargeUi();
  const s = world.safeSpot(player.x, player.z);
  player.teleport(s.x, s.y, s.z);
  ui.toast("\u5730\u5757\u5DF2\u91CD\u7F6E");
}
function travel(id) {
  const d = world.destinations.find((x) => x.id === id);
  if (!d) return;
  const y = Math.max(0, world.sampleHeight(d.x, d.z));
  player.teleport(d.x, y, d.z);
  player.yaw = 0;
  player.pitch = 0;
  world.activation.update(d.x, d.z, true);
  world.terrain.prewarm(d.x, d.z);
  ui.hideMap();
  ui.toast(`\u5DF2\u5230\u8FBE\uFF1A${d.name}`);
}
function openMap() {
  ui.showMap({
    dest: world.destinations,
    lots: world.plan.lots.map((l) => ({ x: l.x, z: l.z, w: l.w, d: l.d, zone: l.zone })),
    player: { x: player.x, z: player.z, yaw: player.yaw },
    height: (x, z) => world.sampleHeight(x, z)
  });
}
function addShake(x, y, z, s) {
  const d = Math.hypot(x - player.x, y - player.eyeY(), z - player.z);
  shake = Math.max(shake, Math.min(1.2, s / (1 + d * 0.09)));
}
function startCollapse() {
  if (perf.collapseActive) return;
  perf.beginCollapse();
  collapseT = 0;
  quiet = 0;
}
var hooks = {
  onBlast: (x, y, z) => {
    addShake(x, y, z, 1.1);
    mood = Math.min(1, mood + 0.45);
    startCollapse();
  },
  onImpact: (x, y, z, s) => addShake(x, y, z, s),
  onFail: (ev) => {
    mood = Math.min(1, mood + 0.35);
    startCollapse();
    ui.toast(ev.mode === 2 /* Overturn */ ? "\u697C\u4F53\u5931\u7A33 \xB7 \u503E\u8986" : ev.mode === 3 /* SlabPunch */ ? "\u697C\u677F\u88AB\u70B8\u7A7F" : "\u697C\u4F53\u5931\u7A33 \xB7 \u538B\u6E83", 2600);
  },
  onToast: (m) => ui.toast(m),
  onCabinDetached: () => ui.toast("\u7535\u68AF\u968F\u697C\u4F53\u4E00\u8D77\u5760\u843D", 2400),
  onCabinCrash: (sp, x, y, z) => {
    addShake(x, y, z, 0.9);
    fx.dust.emit(x, y + 0.6, z, Math.round(40 * (tier.dust / 1400)), { speed: 4, size: 2.4, life: 5 });
    ui.toast(`\u7535\u68AF\u5760\u6BC1\uFF08\u649E\u51FB ${sp.toFixed(0)} m/s\uFF09`, 2600);
  }
};
function resize() {
  const c = renderer.domElement, w = Math.max(1, c.clientWidth), h = Math.max(1, c.clientHeight);
  dpr = Math.min(devicePixelRatio || 1, tier.dprMax) * resScale;
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h, false);
  kit.resize(w, h);
}
function applyTier(name) {
  if (name !== tierName && perf.collapseActive) perf.markTierChanged();
  tierName = name;
  tier = CONFIG.tiers[name];
  kit.applyTier(tier);
  mats.setIBL(tier.envMap && !!kit.scene.environment);
  fx.dust.setCapacity(tier.dust);
  fx.bits.setCapacity(tier.bits);
  if (world) world.setTier(tier);
  resScale = 1;
  resize();
  ui.setQuality(tier.label, tierAuto);
  graceUntil = performance.now() + CONFIG.quality.graceSec * 1e3;
  qFrames = 0;
  qT0 = performance.now();
  qStrikes = 0;
  drFrames = 0;
  drT0 = performance.now();
  drMs = 0;
}
function cycleQuality() {
  const order = ["auto", "high", "mid", "low"];
  const next = order[(order.indexOf(tierAuto ? "auto" : tierName) + 1) % order.length];
  if (next === "auto") {
    tierAuto = true;
    applyTier(tierName);
    ui.toast("\u753B\u8D28\uFF1A\u81EA\u52A8\uFF08\u53EA\u964D\u4E0D\u5347\uFF09");
  } else {
    tierAuto = false;
    applyTier(next);
    ui.toast(`\u753B\u8D28\uFF1A${CONFIG.tiers[next].label}`);
  }
}
function autoQuality(now, frameMs) {
  const Q = CONFIG.quality;
  if (perf.collapseActive || now < graceUntil || !started) {
    qFrames = 0;
    qT0 = now;
    drFrames = 0;
    drT0 = now;
    drMs = 0;
    return;
  }
  if (tierAuto && Q.dynRes.enabled) {
    drFrames++;
    drMs += frameMs;
    if ((now - drT0) / 1e3 >= Q.dynRes.evalSec) {
      const avg = drMs / drFrames;
      drFrames = 0;
      drMs = 0;
      drT0 = now;
      if (avg > Q.dynRes.downMs && resScale > Q.dynRes.min) {
        resScale = Math.max(Q.dynRes.min, resScale - Q.dynRes.step);
        resize();
      } else if (avg < Q.dynRes.upMs && resScale < 1) {
        resScale = Math.min(1, resScale + Q.dynRes.step);
        resize();
      }
    }
  }
  if (!tierAuto || !Q.autoDown) return;
  qFrames++;
  const el = (now - qT0) / 1e3;
  if (el < Q.windowSec) return;
  const fps = qFrames / el;
  qFrames = 0;
  qT0 = now;
  qStrikes = fps < Q.downFps && resScale <= Q.dynRes.min + 1e-6 ? qStrikes + 1 : 0;
  if (qStrikes >= Q.strikes && tierName !== "low") {
    const next = tierName === "high" ? "mid" : "low";
    applyTier(next);
    ui.toast(`\u5E27\u7387\u504F\u4F4E\uFF08${fps.toFixed(0)}\uFF09\uFF0C\u81EA\u52A8\u964D\u5230\u300C${CONFIG.tiers[next].label}\u300D\u6863`, 2600);
  }
}
function frame(tNow) {
  requestAnimationFrame(frame);
  const cpu0 = performance.now();
  if (skipFrame) {
    lastT = tNow;
    skipFrame = false;
    return;
  }
  const raw = tNow - lastT;
  lastT = tNow;
  perf.frame(raw);
  const dt = Math.min(raw / 1e3, 0.1);
  const i0 = performance.now();
  if (started) {
    input.update();
    const lk = input.takeLook();
    player.look(lk.x, lk.y);
    player.update(dt, riderB ? 0 : input.move.x, riderB ? 0 : input.move.y, input.sprint, world.walk);
    if ((input.useHeld || ui.useHeld) && tool === 0) useTool();
  }
  shake = Math.max(0, shake - dt * CONFIG.look.shakeDecay * (0.35 + shake));
  placeCamera();
  perf.setStage("input", performance.now() - i0);
  let acc = simAcc + dt, steps = 0, solverMs = 0, physMs = 0;
  lagging = false;
  while (acc >= DT) {
    if (steps >= tier.maxSubSteps) {
      acc = 0;
      lagging = true;
      break;
    }
    const t = world.stepSim(DT, player.x, player.y, player.z);
    solverMs += t.solver;
    physMs += t.physics;
    if (perf.collapseActive) {
      const a = activeB();
      perf.physSample(t.physics, a?.stats().bodies ?? 0);
      collapseT += DT;
      quiet = a && a.isActive() ? 0 : quiet + DT;
      if (quiet >= CONFIG.sim.settleSeconds && collapseT > 1.5 || collapseT > CONFIG.sim.collapseTimeout) {
        const rep = perf.endCollapse(tier.label);
        if (rep) ui.toast(`\u574D\u584C\u7ED3\u675F \xB7 P95 ${rep.p95.toFixed(1)}ms \xB7 \u6700\u5927 ${rep.max.toFixed(1)}ms`, 3600);
      }
    }
    acc -= DT;
    steps++;
  }
  simAcc = acc;
  perf.setStage("solver", solverMs);
  perf.setStage("physics", physMs);
  if (started && updateRider(dt)) placeCamera();
  const cam = kit.camera;
  const s0 = performance.now();
  world.syncVisuals(dt);
  world.update(player.x, player.z, cam.position.x, cam.position.z, moodShown);
  if (started && !xray && (++hoverTick & 1) === 0) {
    const hit = pickTarget();
    for (const b of world.activation.all()) b.setHover(hit && hit.b === b ? hit.p.node : -1);
    ui.setCrosshair(!!hit);
  } else if ((++hoverTick & 7) === 0) ui.setCrosshair(false);
  fx.dust.update();
  fx.bits.update(dt);
  fx.flash.update(dt);
  perf.setStage("sync", performance.now() - s0);
  mood = Math.min(1, mood + fx.dust.takeLevel() * 7e-4);
  mood = Math.max(0, mood - dt / CONFIG.look.moodDecaySec);
  moodShown += (mood - moodShown) * Math.min(1, dt * 2.5);
  kit.setMood(moodShown);
  kit.follow(player.x, camEyeY, player.z);
  const r0 = performance.now();
  vm.update(dt, cam, player.walkPhase, player.speed);
  renderer.info.reset();
  renderer.clear();
  renderer.render(kit.scene, cam);
  renderer.clearDepth();
  renderer.render(vm.scene, cam);
  perf.setStage("render", performance.now() - r0);
  perf.cpuSample(performance.now() - cpu0);
  interactT -= dt;
  if (started && interactT <= 0) {
    interactT = 0.12;
    interaction = computeInteraction();
    ui.setAction(interaction ? interaction.label : null);
  }
  uiT -= dt;
  if (uiT <= 0) {
    uiT = 0.1;
    updateHud();
  }
  chargeUiT -= dt;
  if (chargeUiT <= 0) {
    refreshChargeUi();
    chargeUiT = 0.25;
  }
  autoQuality(tNow, raw);
  const st = activeB()?.stats() ?? { bodies: 0, awake: 0, charges: 0 }, live = perf.collapseLive();
  const modes = { dormant: 0, active: 0, ruin: 0 };
  for (const b of world.activation.all()) modes[b.mode]++;
  ui.updateStats({
    tierLabel: tier.label,
    auto: tierAuto,
    dpr,
    res: `${Math.round(renderer.domElement.clientWidth * dpr)}\xD7${Math.round(renderer.domElement.clientHeight * dpr)}`,
    win: perf.window(),
    cpu: { solver: perf.stage.solver, physics: perf.stage.physics, sync: perf.stage.sync, render: perf.stage.render, total: perf.stage.cpu, max: perf.cpuMax },
    bodies: st.bodies,
    cap: tier.activeBodies,
    awake: st.awake,
    draws: renderer.info.render.calls,
    tris: renderer.info.render.triangles,
    live,
    last: perf.lastCollapse,
    phase: `${collapseT.toFixed(1)}s`,
    lag: lagging,
    extra: `\u4E16\u754C \u5730\u5F62\u5757 ${world.terrain.chunkCount} \xB7 \u5B9E\u666F\u697C \u4F11\u7720${modes.dormant}/\u6FC0\u6D3B${modes.active}/\u5E9F\u589F${modes.ruin} \xB7 \u5206\u8FA8\u7387\xD7${resScale.toFixed(2)}`
  });
}
function updateHud() {
  ridingBuilding = null;
  for (const b of world.activation.all()) if (b.isRiding) {
    ridingBuilding = b;
    break;
  }
  if (ridingBuilding) {
    const e = ridingBuilding.elevator;
    ui.updateElevator({ floors: e.floors, car: e.car, current: e.displayFloor(), dir: e.dir, status: e.status, door: e.door });
  } else ui.updateElevator(null);
  const a = activeB();
  let text;
  if (a) text = !a.failed ? `\u62C6\u9664\u300C${a.lot.name}\u300D \xB7 \u5E03\u96F7/\u9524\u51FB \u2192 \u957F\u6309\u5F15\u7206` : perf.collapseActive || a.isActive() ? "\u574D\u584C\u4E2D\u2026" : "\u62C6\u9664\u5B8C\u6210";
  else {
    const o = world.activation.nearestOffer(player.x, player.z, 80);
    text = o ? `\u9644\u8FD1\u53EF\u62C6\uFF1A\u300C${o.lot.name}\u300D \xB7 \u8D70\u8FD1\u5C31\u80FD\u62C6` : "\u81EA\u7531\u63A2\u7D22 \xB7 \u5730\u56FE\u53EF\u5FEB\u901F\u65C5\u884C \xB7 \u8D70\u8FD1\u53EF\u62C6\u5EFA\u7B51\u76F4\u63A5\u62C6";
  }
  ui.setObjective(text);
}
async function boot() {
  ui = new UI({
    onTool: (t) => setTool(t),
    onUseDown: () => useTool(),
    onUseUp: () => {
    },
    onXray: (on) => setXray(on),
    onRestart: () => resetNearest(),
    onQuality: () => cycleQuality(),
    onDelay: () => cycleDelay(),
    onDetonate: () => detonate(),
    onHoldProgress: (p) => vm?.setHold(p),
    onStart: () => {
      started = true;
      ui.showStart(false);
      input.requestLock();
      skipFrame = true;
    },
    onAction: () => doAction(),
    onMap: () => openMap(),
    onTravel: (id) => travel(id),
    onElevFloor: (f) => ridingBuilding?.elevator.pressCar(f),
    onElevDoor: (open) => {
      if (open) ridingBuilding?.elevator.pressOpen();
      else ridingBuilding?.elevator.pressClose();
    },
    onData: () => {
      const gl = renderer.getContext(), ext = gl.getExtension("WEBGL_debug_renderer_info");
      ui.showData(perf.report({
        "\u6863\u4F4D": `${tier.label}${tierAuto ? "(\u81EA\u52A8)" : ""}`,
        "DPR\u4E0A\u9650": tier.dprMax,
        "\u5206\u8FA8\u7387\u7F29\u653E": resScale.toFixed(2),
        "\u5B9E\u9645DPR": dpr.toFixed(2),
        "\u6D3B\u8DC3\u521A\u4F53\u4E0A\u9650": tier.activeBodies,
        "\u6700\u5927\u8865\u6B65\u6570": tier.maxSubSteps,
        "\u5730\u5F62\u53EF\u89C1\u8DDD\u79BB": tier.viewDist,
        "IBL": tier.envMap ? "on" : "off",
        "\u6E32\u67D3\u5668": ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "n/a",
        "\u6C42\u89E3\u5668 designSF": CONFIG.solver.designSF
      }));
    }
  });
  window.addEventListener("error", (e) => ui.fatal(`${e.message}
${e.filename ?? ""}:${e.lineno ?? ""}`));
  window.addEventListener("unhandledrejection", (e) => ui.fatal(`\u672A\u5904\u7406\u7684\u5F02\u6B65\u9519\u8BEF\uFF1A${String(e.reason && e.reason.stack || e.reason)}`));
  ui.setLoading("\u52A0\u8F7D\u7269\u7406\u5F15\u64CE\u2026");
  await nextTick();
  await RAPIER3.init();
  ui.setLoading("\u521D\u59CB\u5316\u6E32\u67D3\u2026");
  await nextTick();
  const canvas = $2("gl");
  renderer = new THREE14.WebGLRenderer({ canvas, antialias: tier.antialias, powerPreference: "high-performance", alpha: false, stencil: false });
  renderer.info.autoReset = false;
  renderer.autoClear = false;
  renderer.debug.checkShaderErrors = true;
  renderer.debug.onShaderError = (gl, program) => {
    try {
      localStorage.setItem("ruin.noPatch", "1");
    } catch {
    }
    ui.fatal(`\u7740\u8272\u5668\u7F16\u8BD1\u5931\u8D25\uFF0C\u5DF2\u5173\u95ED\u6750\u8D28\u8865\u4E01\uFF0C\u8BF7\u5237\u65B0\u91CD\u8BD5\u3002
${String(gl.getProgramInfoLog(program)).slice(0, 600)}`);
  };
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    ui.fatal("\u56FE\u5F62\u4E0A\u4E0B\u6587\u4E22\u5931\uFF08\u591A\u534A\u662F\u5185\u5B58\u4E0D\u8DB3\uFF09\u3002\u8BF7\u5237\u65B0\u9875\u9762\uFF1B\u5728\u624B\u673A\u4E0A\u53EF\u5148\u628A\u753B\u8D28\u964D\u5230\u300C\u4F4E\u300D\u3002");
  });
  kit = createSceneKit(renderer, tier);
  try {
    kit.captureEnv(renderer);
  } catch (e) {
    console.warn("IBL \u6355\u83B7\u5931\u8D25\uFF0C\u9000\u56DE\u534A\u7403\u5149", e);
  }
  mats = new MaterialKit(tier);
  mats.setIBL(tier.envMap && !!kit.scene.environment);
  vm = new ViewModel();
  const maxT = CONFIG.tiers.high;
  fx = { dust: new DustSystem(maxT.dust, tier.dust), bits: new Bits(maxT.bits, tier.bits), flash: new Flashes() };
  kit.scene.add(fx.dust.mesh, fx.bits.mesh, fx.flash.group);
  ui.setLoading("\u751F\u6210\u6D77\u5C9B\u4E0E\u57CE\u5E02\u2026");
  await nextTick();
  physics = new PhysicsWorld();
  world = new IslandWorld({ scene: kit.scene, fx, tier, hooks, physics, mats });
  const sp = world.plan.spawn;
  player.teleport(sp.x, Math.max(0, world.sampleHeight(sp.x, sp.z)), sp.z);
  ui.setLoading("\u94FA\u8BBE\u5730\u5F62\u2026");
  await nextTick();
  world.prewarm(sp.x, sp.z);
  input = new Input(canvas, $2("touch-layer"), { base: $2("joy-base"), knob: $2("joy-knob") }, {
    onModeChange: (m) => ui.setMode(m),
    onUse: () => useTool(),
    onTool: (i) => setTool(i),
    onCycleTool: (d) => setTool((tool + d + 2) % 2),
    onXray: () => setXray(!xray),
    onCycleDelay: () => cycleDelay(),
    onDetonate: (down) => down ? ui.startDetonateHold() : ui.stopDetonateHold(),
    onToggleStats: () => ui.toggleStats(),
    onAction: () => doAction(),
    onMap: () => openMap(),
    onLockChange: (locked) => {
      ui.setLocked(locked);
      if (started && !locked && input.mode === "desktop") ui.toast("\u70B9\u51FB\u753B\u9762\u91CD\u65B0\u9501\u5B9A\u9F20\u6807");
    }
  });
  ui.setMode(input.mode);
  setTool(0);
  refreshChargeUi();
  applyTier(tierName);
  new ResizeObserver(() => resize()).observe(canvas);
  addEventListener("orientationchange", () => setTimeout(resize, 250));
  document.addEventListener("visibilitychange", () => {
    skipFrame = true;
  });
  ui.setLoading(null);
  ui.showStart(true);
  requestAnimationFrame(frame);
}
boot().catch((e) => {
  console.error(e);
  if (ui) ui.fatal(`\u542F\u52A8\u5931\u8D25\uFF1A${String(e && e.stack ? e.stack : e)}`);
  else document.body.textContent = `\u542F\u52A8\u5931\u8D25\uFF1A${String(e)}`;
});
