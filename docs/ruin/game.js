// src/main.ts
import * as THREE11 from "three";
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
    lod: { dormantIn: 300, dormantOut: 380, interactRange: 36, maxActive: 1 },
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
    requireSafeDistance: true,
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
  g;
  cfg;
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

// src/scene.ts
import * as THREE2 from "three";

// src/textures.ts
import * as THREE from "three";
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
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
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
function windowsTexture() {
  const S = 128, [c, x] = mk(S, S), r = rng(41);
  x.fillStyle = "#21404c";
  x.fillRect(0, 0, S, S);
  for (let j = 0; j < 8; j++) for (let i = 0; i < 6; i++) {
    x.fillStyle = r() < 0.07 ? "#e6bf7a" : "#10303c";
    x.fillRect(6 + i * 20, 5 + j * 15, 12, 9);
  }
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

// src/scene.ts
var C = (hex) => new THREE2.Color(hex);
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
var SUN_DIR = new THREE2.Vector3(-0.75, 0.42, 0.5).normalize();
function createSceneKit(renderer2, tier2, foot) {
  const L = CONFIG.look;
  const FOG = L.fogDensity * 0.38;
  const scene = new THREE2.Scene();
  scene.fog = new THREE2.FogExp2(PAL.fogCold.clone(), FOG);
  scene.background = PAL.fogCold.clone();
  const camera = new THREE2.PerspectiveCamera(CONFIG.camera.fovLandscape, 1, CONFIG.camera.near, CONFIG.camera.far);
  camera.rotation.order = "YXZ";
  renderer2.toneMapping = THREE2.ACESFilmicToneMapping;
  renderer2.toneMappingExposure = L.exposure;
  renderer2.shadowMap.enabled = true;
  renderer2.shadowMap.type = THREE2.PCFSoftShadowMap;
  const sun = new THREE2.DirectionalLight(PAL.sunCold.clone(), L.sunIntensity);
  sun.castShadow = tier2.shadows;
  sun.shadow.bias = -4e-4;
  sun.shadow.normalBias = 0.04;
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 520;
  scene.add(sun, sun.target);
  const hemi = new THREE2.HemisphereLight(PAL.hemiSkyCold.clone(), PAL.hemiGround.clone(), L.hemiIntensity);
  const rim = new THREE2.DirectionalLight(PAL.rimCold.clone(), 0.5);
  rim.position.set(60, 30, -70);
  scene.add(hemi, rim);
  const playerLight = new THREE2.PointLight("#9fd8e6", 14, 10, 2);
  scene.add(playerLight);
  const skyMat = new THREE2.ShaderMaterial({
    side: THREE2.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: PAL.skyTopCold.clone() },
      uMid: { value: PAL.skyMidCold.clone() },
      uFog: { value: PAL.fogCold.clone() },
      uSun: { value: new THREE2.Color("#ffcf8a") },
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
  const skyGeo = new THREE2.SphereGeometry(450, 24, 14);
  const sky = new THREE2.Mesh(skyGeo, skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  scene.add(sky);
  let iblOn = tier2.envMap;
  function setIBL(on) {
    iblOn = on;
    hemi.intensity = on ? 0.2 : L.hemiIntensity * 1.6;
    if (scene.environment) scene.environmentIntensity = L.envIntensity;
  }
  function captureEnv(r) {
    if (!tier2.envMap) return;
    const pm = new THREE2.PMREMGenerator(r);
    const es = new THREE2.Scene();
    es.add(new THREE2.Mesh(skyGeo, skyMat));
    const rt = pm.fromScene(es, 0, 0.5, 1500);
    scene.environment = rt.texture;
    pm.dispose();
    setIBL(true);
  }
  if (foot) {
    const m = CONFIG.tools.safeMargin;
    const sx0 = foot.minX - m, sx1 = foot.maxX + m, sz0 = foot.minZ - m, sz1 = foot.maxZ + m;
    const dash = dashTexture();
    const ribbon = (cx, cz, len, rotY) => {
      const t = dash.clone();
      t.needsUpdate = true;
      t.repeat.set(len / 1.6, 1);
      const r = new THREE2.Mesh(new THREE2.PlaneGeometry(len, 0.22), new THREE2.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.85, depthWrite: false }));
      r.rotation.set(-Math.PI / 2, 0, rotY);
      r.position.set(cx, 0.15, cz);
      scene.add(r);
    };
    ribbon((sx0 + sx1) / 2, sz0, sx1 - sx0, 0);
    ribbon((sx0 + sx1) / 2, sz1, sx1 - sx0, 0);
    ribbon(sx0, (sz0 + sz1) / 2, sz1 - sz0, Math.PI / 2);
    ribbon(sx1, (sz0 + sz1) / 2, sz1 - sz0, Math.PI / 2);
  }
  const fog = scene.fog, u = skyMat.uniforms;
  function setMood(k) {
    k = Math.max(0, Math.min(1, k));
    scene.background.copy(PAL.fogCold).lerp(PAL.fogGold, k);
    fog.color.copy(PAL.fogCold).lerp(PAL.fogGold, k);
    fog.density = FOG * (1 + 1.1 * k);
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

// src/viewmodel.ts
import * as THREE3 from "three";
var ease = (t) => t * t * (3 - 2 * t);
var ViewModel = class {
  scene = new THREE3.Scene();
  root = new THREE3.Group();
  tools = [];
  swingT = -1;
  pending = null;
  punchT = -1;
  holdShake = 0;
  time = 0;
  current = 0;
  constructor() {
    const key = new THREE3.DirectionalLight("#ffd9a0", 2.2);
    key.position.set(-1, 1.4, 1);
    const fill = new THREE3.HemisphereLight("#7cc4d6", "#1b2a30", 0.9);
    this.scene.add(key, fill, this.root);
    const wood = new THREE3.MeshStandardMaterial({ color: "#5a4630", roughness: 0.85 });
    const steel = new THREE3.MeshStandardMaterial({ color: "#9db0ba", roughness: 0.45, metalness: 0.25 });
    const dark = new THREE3.MeshStandardMaterial({ color: "#27343b", roughness: 0.7 });
    const gold = new THREE3.MeshStandardMaterial({ color: "#f0c15a", emissive: "#f0a830", emissiveIntensity: 0.9, roughness: 0.5 });
    const hammer = new THREE3.Group();
    const handle = new THREE3.Mesh(new THREE3.CylinderGeometry(0.022, 0.028, 0.62, 10), wood);
    handle.position.y = 0;
    const head = new THREE3.Mesh(new THREE3.BoxGeometry(0.2, 0.1, 0.1), steel);
    head.position.y = 0.33;
    const band = new THREE3.Mesh(new THREE3.BoxGeometry(0.06, 0.1, 0.11), gold);
    band.position.y = 0.33;
    hammer.add(handle, head, band);
    hammer.position.set(0.3, -0.34, -0.55);
    hammer.rotation.set(-0.35, 0.25, -0.15);
    const charge = new THREE3.Group();
    const body = new THREE3.Mesh(new THREE3.BoxGeometry(0.22, 0.12, 0.08), dark);
    const led = new THREE3.Mesh(new THREE3.SphereGeometry(0.018, 10, 8), gold);
    led.position.set(0.07, 0.04, 0.045);
    const stripe = new THREE3.Mesh(new THREE3.BoxGeometry(0.22, 0.02, 0.085), gold);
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
import * as THREE4 from "three";
var DustSystem = class {
  mesh;
  geo = new THREE4.InstancedBufferGeometry();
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
    const base = new THREE4.PlaneGeometry(1, 1);
    this.geo.index = base.index;
    this.geo.setAttribute("position", base.getAttribute("position"));
    this.geo.setAttribute("uv", base.getAttribute("uv"));
    const mk2 = (n) => {
      const a = new THREE4.InstancedBufferAttribute(new Float32Array(maxCap * n), n);
      a.setUsage(THREE4.DynamicDrawUsage);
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
    this.mat = new THREE4.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      uniforms: { uTime: { value: 0 }, uGold: { value: new THREE4.Color("#f2c070") }, uCool: { value: new THREE4.Color("#7fa1ab") } },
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
    this.mesh = new THREE4.Mesh(this.geo, this.mat);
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
  m = new THREE4.Matrix4();
  e = new THREE4.Euler();
  q = new THREE4.Quaternion();
  p = new THREE4.Vector3();
  s = new THREE4.Vector3();
  col = new THREE4.Color();
  mapTex;
  constructor(maxCap, cap) {
    this.max = maxCap;
    this.cap = Math.min(cap, maxCap);
    const f = () => new Float32Array(maxCap);
    [this.px, this.py, this.pz, this.vx, this.vy, this.vz, this.rx, this.ry, this.rz, this.wx, this.wy, this.wz, this.sz, this.life] = [f(), f(), f(), f(), f(), f(), f(), f(), f(), f(), f(), f(), f(), f()];
    this.mapTex = concreteTexture(128);
    this.mesh = new THREE4.InstancedMesh(new THREE4.BoxGeometry(1, 1, 1), new THREE4.MeshStandardMaterial({ map: this.mapTex, roughness: 0.95 }), maxCap);
    this.mesh.instanceMatrix.setUsage(THREE4.DynamicDrawUsage);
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
  group = new THREE4.Group();
  items = [];
  tex = radialTexture();
  constructor(n = 6) {
    for (let i = 0; i < n; i++) {
      const s = new THREE4.Sprite(new THREE4.SpriteMaterial({ map: this.tex, color: "#ffd28a", blending: THREE4.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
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

// src/building.ts
import * as THREE5 from "three";
import * as RAPIER2 from "@dimforge/rapier3d-compat";

// src/rigid-bridge.ts
import * as RAPIER from "@dimforge/rapier3d-compat";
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
  constructor(world, solver, cfg = DEFAULT_BRIDGE, rng3 = Math.random) {
    this.world = world;
    this.solver = solver;
    this.cfg = cfg;
    this.rng = rng3;
    const g = solver.g;
    this.fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    for (let i = 0; i < g.n; i++) {
      if (!hasCollider(g.kind[i])) continue;
      const d = RAPIER.ColliderDesc.cuboid(g.half[3 * i], g.half[3 * i + 1], g.half[3 * i + 2]).setTranslation(g.pos[3 * i], g.pos[3 * i + 1], g.pos[3 * i + 2]).setFriction(0.8);
      const c = world.createCollider(d, this.fixed);
      this.nodeCol.set(i, c);
      this.handleNode.set(c.handle, i);
    }
  }
  world;
  solver;
  cfg;
  rng;
  eq = new RAPIER.EventQueue(true);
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
      RAPIER.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y, pos.z).setRotation(rot).setLinvel(lin.x, lin.y, lin.z).setAngvel(ang).setLinearDamping(0.02).setAngularDamping(0.15).setCcdEnabled(level === 2).setCanSleep(true)
    );
    const chunk = { id, level, body, nodes, mass, com0, handles: [] };
    const thr = cfg.eventThreshK * mass * G;
    for (const d of this.colliderDescs(nodes, com0)) {
      const col = this.world.createCollider(
        d.setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(thr),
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
      out.push(RAPIER.ColliderDesc.cuboid(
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
    c.body.setBodyType(RAPIER.RigidBodyType.Fixed, false);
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

// src/building.ts
function boxGeo(w, h, d, texM = 1) {
  const g = new THREE5.BoxGeometry(w, h, d);
  const uv = g.getAttribute("uv");
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) {
    const i = f * 4 + v;
    uv.setXY(i, uv.getX(i) * dims[f][0] / texM, uv.getY(i) * dims[f][1] / texM);
  }
  uv.needsUpdate = true;
  return g;
}
var XR = ["#2fd0d8", "#e8c96a", "#ff6a3d"].map((c) => new THREE5.Color(c));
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
var ZERO_M = new THREE5.Matrix4().makeScale(0, 0, 0);
var ONE = new THREE5.Vector3(1, 1, 1);
var IDQ = new THREE5.Quaternion();
var Building = class {
  constructor(scene, fx2, tier2, hooks2, mats2) {
    this.scene = scene;
    this.fx = fx2;
    this.hooks = hooks2;
    this.mats = mats2;
    this.layout = buildLayout();
    const L = this.layout;
    this.graph = new BuildingGraph(L.specs, L.stories);
    const cfg = makeConfig(CONFIG.solver.designSF, {
      rStable: CONFIG.solver.rStable,
      uWarn: CONFIG.solver.uWarn,
      uCreep: CONFIG.solver.uCreep,
      crushHold: CONFIG.solver.crushHold
    });
    this.dmgLoss = cfg.damageCapLoss;
    calibrate(this.graph, cfg);
    for (const i of L.preDamaged) this.graph.hp[i] *= CONFIG.building.preDamagedHp;
    this.solver = new StructureSolver(this.graph, cfg);
    this.world = new RAPIER2.World({ x: 0, y: CONFIG.sim.gravity, z: 0 });
    this.world.timestep = CONFIG.sim.dt;
    const ip = this.world.integrationParameters;
    if ("numSolverIterations" in ip) ip.numSolverIterations = CONFIG.sim.solverIterations;
    this.world.createCollider(RAPIER2.ColliderDesc.cuboid(320, 1, 330).setTranslation(0, -1, -115).setFriction(0.9));
    this.bridge = new RigidBridge(this.world, this.solver, { ...DEFAULT_BRIDGE, ...CONFIG.bridge, maxActiveBodies: tier2.activeBodies });
    this.bridge.onDebris = (n2) => this.dissolveNode(n2);
    this.dustScale = tier2.dust / CONFIG.tiers.mid.dust;
    for (const f of L.facade) for (const c of [f.colA, f.colB]) {
      const a = this.facadeByColumn.get(c);
      if (a) a.push(f);
      else this.facadeByColumn.set(c, [f]);
    }
    for (let i = 0; i < this.graph.n; i++) if (this.graph.kind[i] === 0 /* Column */) this.columns.push(i);
    const g = this.graph, n = g.n;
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
      const i0 = nodes[0], kind = g.kind[i0];
      const geo = boxGeo(g.half[3 * i0] * 2, g.half[3 * i0 + 1] * 2, g.half[3 * i0 + 2] * 2);
      const pair = this.mats.pair(L.matOf[i0], L.style);
      const normal = pair.normal;
      const xray2 = kind === 0 /* Column */ || kind === 2 /* Core */ ? this.mats.xrayCol : pair.xray;
      const mesh = new THREE5.InstancedMesh(geo, normal, nodes.length);
      mesh.instanceMatrix.setUsage(THREE5.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const gi = this.groups.length;
      nodes.forEach((i, slot) => {
        this.nodeGroup[i] = gi;
        this.nodeSlot[i] = slot;
        mesh.setMatrixAt(slot, this.m4.makeTranslation(g.pos[3 * i], g.pos[3 * i + 1], g.pos[3 * i + 2]));
        mesh.setColorAt(slot, this.col.setRGB(this.tint[i], this.tint[i], this.tint[i]));
      });
      this.groups.push({ kind, mesh, nodes, normal, xray: xray2 });
      this.disposables.push(geo);
      this.root.add(mesh);
    }
    this.dirty = new Uint8Array(this.groups.length);
    scene.add(this.root);
    this.updateColors(true);
  }
  scene;
  fx;
  hooks;
  mats;
  layout;
  graph;
  solver;
  world;
  bridge;
  root = new THREE5.Group();
  simTime = 0;
  lastEventTime = -99;
  times = { solver: 0, physics: 0 };
  groups = [];
  nodeGroup;
  nodeSlot;
  hidden;
  tint;
  dirty;
  columns = [];
  facadeByColumn = /* @__PURE__ */ new Map();
  charges = [];
  chargesArmed = false;
  labelCache = /* @__PURE__ */ new Map();
  textures = [];
  disposables = [];
  blockerCache = [];
  goneCause = "debris";
  dustScale = 1;
  dmgLoss;
  // 每帧临时对象（避免 GC）
  m4 = new THREE5.Matrix4();
  q = new THREE5.Quaternion();
  v3 = new THREE5.Vector3();
  v3b = new THREE5.Vector3();
  col = new THREE5.Color();
  // 渲染态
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
  /* ───────────────────────── 画质 ───────────────────────── */
  setTier(t) {
    this.bridge.cfg.maxActiveBodies = t.activeBodies;
    this.dustScale = t.dust / CONFIG.tiers.mid.dust;
  }
  /* ───────────────────────── 拾取（射线 vs 仍在结构上的节点 AABB） ───────────────────────── */
  pick(o, d, maxDist) {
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
    const normal = new THREE5.Vector3();
    normal.setComponent(bAxis, bSign);
    return { node: best, point: o.clone().addScaledVector(d, bt), normal, dist: bt };
  }
  setHover(node) {
    this.hover = node;
  }
  /* ───────────────────────── 工具 ───────────────────────── */
  /** 破拆锤：对命中的静态节点施加单点冲击 */
  hammer(p) {
    this.solver.applyDamage(p.node, CONFIG.tools.hammerDamage);
    const { x, y, z } = p.point;
    this.fx.dust.emit(x, y, z, Math.round(7 * this.dustScale), { speed: 1.4, size: 1, life: 2.6, spread: 0.2 });
    this.fx.bits.emit(x, y, z, Math.round(5 * this.dustScale), 4, 0.1);
    this.hooks.onImpact(x, y, z, 0.5);
  }
  /** 布雷：在命中点贴一枚带延时的装药。返回 ok / full / armed */
  placeCharge(p, delay) {
    if (this.chargesArmed) return "armed";
    if (this.charges.length >= CONFIG.tools.maxCharges) return "full";
    const obj = new THREE5.Group();
    const body = new THREE5.Mesh(boxGeo(0.34, 0.2, 0.12, 0.3), new THREE5.MeshStandardMaterial({ color: "#2a373e", roughness: 0.6 }));
    const led = new THREE5.Mesh(new THREE5.SphereGeometry(0.035, 8, 6), new THREE5.MeshBasicMaterial({ color: "#f4c968" }));
    led.position.set(0.11, 0.06, 0.075);
    const stripe = new THREE5.Mesh(boxGeo(0.34, 0.03, 0.125, 0.3), new THREE5.MeshBasicMaterial({ color: "#d9a640" }));
    stripe.position.y = -0.05;
    const key = delay.toFixed(1);
    let lt = this.labelCache.get(key);
    if (!lt) {
      lt = labelTexture(delay === 0 ? "0" : key + "s");
      this.labelCache.set(key, lt);
    }
    const label = new THREE5.Sprite(new THREE5.SpriteMaterial({ map: lt, transparent: true, depthWrite: false, fog: false }));
    label.scale.set(0.5, 0.25, 1);
    label.position.set(0, 0.28, 0.1);
    obj.add(body, led, stripe, label);
    obj.position.copy(p.point).addScaledVector(p.normal, 0.07);
    obj.quaternion.setFromUnitVectors(new THREE5.Vector3(0, 0, 1), p.normal);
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
  /** 引爆：按各自延时排期（差速起爆）。返回排期的雷数；-1 表示已在序列中 */
  detonate() {
    if (this.chargesArmed) return -1;
    const live = this.charges.filter((c) => !c.fired);
    if (live.length === 0) return 0;
    this.chargesArmed = true;
    for (const c of live) c.fireAt = this.simTime + c.delay;
    return live.length;
  }
  tickCharges() {
    if (!this.chargesArmed) return;
    const T = CONFIG.tools;
    for (const c of this.charges) {
      if (c.fired || this.simTime < c.fireAt) continue;
      c.fired = true;
      c.obj.visible = false;
      const { x, y, z } = c.pos;
      this.solver.applyBlast(x, y, z, T.chargeRadius, T.chargeEnergy);
      const s = this.dustScale;
      this.fx.flash.fire(x, y, z, 7);
      this.fx.dust.emit(x, y, z, Math.round(46 * s), { speed: 5.5, up: 0.4, size: 2.8, growth: 1.8, life: 5.5, spread: 0.8 });
      this.fx.bits.emit(x, y, z, Math.round(16 * s), 9, 0.2);
      this.hooks.onBlast(x, y, z);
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
  /* ───────────────────────── 模拟步（固定步长） ───────────────────────── */
  /** 顺序：定时雷 → 求解器 → 事件分发（转刚体） → Rapier 步进（含接触力事件回灌） */
  stepSim(dt) {
    this.simTime += dt;
    this.tickCharges();
    const t0 = performance.now();
    this.solver.update(dt);
    for (const ev of this.solver.drain()) this.handleEvent(ev);
    const t1 = performance.now();
    this.bridge.step();
    const t2 = performance.now();
    this.times.solver = t1 - t0;
    this.times.physics = t2 - t1;
    return this.times;
  }
  handleEvent(ev) {
    if (ev.t === "gone") {
      this.goneCause = ev.cause;
      this.bridge.onSolverEvent(ev);
      this.goneCause = "debris";
      this.afterGone(ev.node);
      this.lastEventTime = this.simTime;
    } else if (ev.t === "fail") {
      this.bridge.onSolverEvent(ev);
      this.hooks.onFail(ev);
      this.lastEventTime = this.simTime;
    }
  }
  /** 墙板两端的柱都没了 → 墙板也掉（视觉上不留悬空的砖墙） */
  afterGone(node) {
    const list = this.facadeByColumn.get(node);
    if (!list) return;
    const g = this.graph;
    for (const f of list) {
      if (g.state[f.node] > 1 /* Overloaded */) continue;
      if (g.state[f.colA] >= 2 /* Detached */ && g.state[f.colB] >= 2 /* Detached */) this.solver.destroyNode(f.node, "damage");
    }
  }
  /** 节点永久消失（压溃/粉碎/溶解）：隐藏实例 + 原地喷尘 */
  dissolveNode(i) {
    if (this.hidden[i]) return;
    this.hidden[i] = 1;
    const gi = this.nodeGroup[i];
    this.groups[gi].mesh.setMatrixAt(this.nodeSlot[i], ZERO_M);
    this.dirty[gi] = 1;
    const g = this.graph, kind = g.kind[i];
    const big = this.goneCause === "crush" ? 1.5 : 1;
    const base = kind === 4 /* Slab */ ? 20 : kind === 0 /* Column */ ? 16 : 7;
    const x = g.pos[3 * i], y = g.pos[3 * i + 1], z = g.pos[3 * i + 2];
    this.fx.dust.emit(x, y, z, Math.round(base * big * this.dustScale), { speed: kind === 4 /* Slab */ ? 3.6 : 2.6, size: kind === 4 /* Slab */ ? 3.2 : 2.2, life: 4.8, spread: 0.9 });
    if (kind !== 5 /* Facade */) this.fx.bits.emit(x, y, z, Math.round(4 * this.dustScale), 5, 0.16);
  }
  /* ───────────────────────── 每帧渲染同步 ───────────────────────── */
  syncVisuals(dt) {
    this.time += dt;
    const g = this.graph;
    this.dirty.fill(0);
    let awake = 0;
    this.bridge.forEachChunk((c, pos, rot, sleeping) => {
      if (sleeping) {
        if (this.sleepDone.has(c.id)) return;
        this.sleepDone.add(c.id);
      } else {
        this.sleepDone.delete(c.id);
        awake++;
      }
      this.q.set(rot.x, rot.y, rot.z, rot.w);
      for (const i of c.nodes) {
        if (this.hidden[i]) continue;
        this.v3.set(g.pos[3 * i] - c.com0.x, g.pos[3 * i + 1] - c.com0.y, g.pos[3 * i + 2] - c.com0.z).applyQuaternion(this.q).add(this.v3b.set(pos.x, pos.y, pos.z));
        const gi = this.nodeGroup[i];
        this.groups[gi].mesh.setMatrixAt(this.nodeSlot[i], this.m4.compose(this.v3, this.q, ONE));
        this.dirty[gi] = 1;
      }
      if (!sleeping) this.detectImpact(c, pos, rot);
    });
    this.awake = awake;
    this.trickleT -= dt;
    const emitTrickle = this.trickleT <= 0;
    if (emitTrickle) this.trickleT = 0.14;
    const now = this.shakeTmp;
    now.clear();
    for (const i of this.columns) {
      if (g.state[i] !== 1 /* Overloaded */ || g.block[i] >= 0 || this.hidden[i]) continue;
      now.add(i);
      const a = 6e-3 + 0.02 * g.overload[i], gi = this.nodeGroup[i];
      this.v3.set(g.pos[3 * i] + (Math.random() - 0.5) * a, g.pos[3 * i + 1], g.pos[3 * i + 2] + (Math.random() - 0.5) * a);
      this.groups[gi].mesh.setMatrixAt(this.nodeSlot[i], this.m4.compose(this.v3, IDQ, ONE));
      this.dirty[gi] = 1;
      if (emitTrickle) {
        const hy = g.half[3 * i + 1];
        this.fx.dust.emit(g.pos[3 * i], g.pos[3 * i + 1] + (Math.random() < 0.5 ? hy : -hy), g.pos[3 * i + 2], Math.max(1, Math.round(2 * this.dustScale)), { speed: 0.7, size: 0.9, life: 2.4, spread: 0.5 });
      }
    }
    for (const i of this.shaking) if (!now.has(i) && !this.hidden[i] && g.block[i] < 0 && g.state[i] <= 1 /* Overloaded */) {
      const gi = this.nodeGroup[i];
      this.groups[gi].mesh.setMatrixAt(this.nodeSlot[i], this.m4.makeTranslation(g.pos[3 * i], g.pos[3 * i + 1], g.pos[3 * i + 2]));
      this.dirty[gi] = 1;
    }
    this.shakeTmp = this.shaking;
    this.shaking = now;
    const rate = this.chargesArmed ? 14 : 2.4;
    const blink = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(this.time * rate));
    for (const c of this.charges) c.led.material.color.set("#f4c968").multiplyScalar(blink);
    this.colorT -= dt;
    if (this.colorT <= 0) {
      this.updateColors(false);
      this.colorT = this.xray ? 0.05 : 0.083;
    }
    for (let gi = 0; gi < this.groups.length; gi++) if (this.dirty[gi]) this.groups[gi].mesh.instanceMatrix.needsUpdate = true;
  }
  /** 刚体块急剧减速 = 撞击：在块上随机一点喷尘、溅碎块、抖相机 */
  detectImpact(c, pos, rot) {
    const v = c.body.linvel(), sp = Math.hypot(v.x, v.y, v.z);
    const prev = this.prevSpeed.get(c.id) ?? sp;
    this.prevSpeed.set(c.id, sp);
    const dv = prev - sp;
    if (dv < 3.5 || c.mass < 6e3) return;
    const last = this.lastImpact.get(c.id) ?? -9;
    if (this.time - last < 0.25) return;
    this.lastImpact.set(c.id, this.time);
    const g = this.graph, i = c.nodes[Math.floor(Math.random() * c.nodes.length)];
    this.q.set(rot.x, rot.y, rot.z, rot.w);
    const com = c.com0;
    this.v3.set(g.pos[3 * i] - com.x, g.pos[3 * i + 1] - com.y, g.pos[3 * i + 2] - com.z).applyQuaternion(this.q);
    const x = pos.x + this.v3.x, y = Math.max(0.3, pos.y + this.v3.y), z = pos.z + this.v3.z;
    const s = Math.min(1, dv / 14) * Math.min(1, Math.pow(c.mass / 2e5, 0.25));
    this.fx.dust.emit(x, y, z, Math.round((8 + 26 * s) * this.dustScale), { speed: 3 + 5 * s, size: 2.4 + 1.6 * s, life: 5, spread: 1.5 });
    this.fx.bits.emit(x, y, z, Math.round(6 * s * this.dustScale) + 1, 4 + 6 * s, 0.16);
    this.hooks.onImpact(x, y, z, s);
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
      G2.mesh.castShadow = !on;
      G2.mesh.receiveShadow = !on;
    }
    this.updateColors(true);
  }
  /* ───────────────────────── 查询 ───────────────────────── */
  /** 玩家脚下楼层的存活障碍（柱/墙/核心筒）；feetY 决定取哪一层 */
  aliveBlockers(feetY) {
    const g = this.graph, out = this.blockerCache;
    out.length = 0;
    const L = this.layout;
    const story = Math.max(0, Math.min(L.stories - 1, Math.floor((feetY + CONFIG.player.step) / L.storyH)));
    for (const b of L.blockersByStory[story]) {
      for (const n of b.nodes) if (g.state[n] <= 1 /* Overloaded */) {
        out.push(b);
        break;
      }
    }
    return out;
  }
  /** 第 s 层顶部楼板是否还有存活部分（玩家站立面判断用） */
  floorAlive(s) {
    const g = this.graph;
    return (this.layout.slabsByStory[s] ?? []).some((n) => g.state[n] <= 1 /* Overloaded */);
  }
  /** 节点是否仍在结构上（电梯机房/井壁健康检查用） */
  nodeAlive(i) {
    return i >= 0 && this.graph.state[i] <= 1 /* Overloaded */;
  }
  /** 引爆安全检查：点是否在楼体投影外扩 margin 之外 */
  isSafe(x, z) {
    const f = this.layout.footprint, m = CONFIG.tools.safeMargin;
    return x < f.minX - m || x > f.maxX + m || z < f.minZ - m || z > f.maxZ + m;
  }
  /** 还有东西在动 / 在排期 / 刚发生过事件 → 坍塌过程尚未结束 */
  isActive() {
    return this.awake > 0 || this.pendingCharges > 0 || this.simTime - this.lastEventTime < 0.6;
  }
  stats() {
    return { bodies: this.bridge.activeBodies, awake: this.awake, charges: this.charges.length };
  }
  dispose() {
    this.scene.remove(this.root);
    for (const G2 of this.groups) G2.mesh.dispose();
    for (const c of this.charges) disposeTree(c.obj);
    this.disposables.forEach((d) => d.dispose());
    this.textures.forEach((t) => t.dispose());
    this.labelCache.forEach((t) => t.dispose());
    this.bridge.dispose();
    this.world.free();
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

// src/world/world-view.ts
import * as THREE6 from "three";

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
  const roads2 = [];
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
  for (let k = -2.5; k <= 2.5; k++) roads2.push({ x0: k * G2.pitch, z0: P.z0, x1: k * G2.pitch, z1: P.z1, horizontal: false });
  for (let k = -3.5; k <= 1.5; k++) roads2.push({ x0: P.x0, z0: k * G2.pitch, x1: P.x1, z1: k * G2.pitch, horizontal: true });
  return { lots, blocks, roads: roads2, spawn: { ...CONFIG.world.spawn } };
}

// src/world/world-view.ts
var SURFACE_COLORS = ["#c4b28e", "#4f7358", "#6d787e", "#5d6a72"].map((c) => new THREE6.Color(c));
function terrain() {
  const I = CONFIG.world.island;
  const W2 = 1750, D = 1550, SX = 196, SZ = 174;
  const geo = new THREE6.PlaneGeometry(W2, D, SX, SZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute("position");
  const heights = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + I.cx, z = pos.getZ(i) + I.cz;
    heights[i] = heightAt(x, z);
    pos.setXYZ(i, x, heights[i], z);
  }
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE6.Color();
  const stepX = W2 / SX, stepZ = D / SZ, row = SX + 1;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = heights[i];
    const ix = i % row, iz = Math.floor(i / row);
    const dx = heights[iz * row + Math.min(SX, ix + 1)] - heights[iz * row + Math.max(0, ix - 1)];
    const dz = heights[Math.min(SZ, iz + 1) * row + ix] - heights[Math.max(0, iz - 1) * row + ix];
    const slope = Math.hypot(dx / (2 * stepX), dz / (2 * stepZ));
    c.copy(SURFACE_COLORS[surfaceAt(x, z, h, slope)]);
    if (h < CONFIG.world.seaLevel) c.multiplyScalar(Math.max(0.25, 1 + (h - CONFIG.world.seaLevel) * 0.06));
    const jitter = 0.94 + i * 2654435761 % 1e3 / 1e3 * 0.12;
    colors[i * 3] = c.r * jitter;
    colors[i * 3 + 1] = c.g * jitter;
    colors[i * 3 + 2] = c.b * jitter;
  }
  geo.setAttribute("color", new THREE6.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE6.Mesh(geo, new THREE6.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }));
  mesh.receiveShadow = true;
  return mesh;
}
function sea() {
  const I = CONFIG.world.island;
  const mesh = new THREE6.Mesh(
    new THREE6.CircleGeometry(2400, 48),
    new THREE6.MeshStandardMaterial({ color: "#1c4a5c", roughness: 0.22, metalness: 0.35, transparent: true, opacity: 0.9 })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(I.cx, CONFIG.world.seaLevel, I.cz);
  return mesh;
}
var STYLE_MAT = {
  glass: { color: "#86aebc", repeat: [8, 26], roughness: 0.32, metalness: 0.4 },
  brick: { color: "#a0715c", repeat: [5, 4], roughness: 0.95, metalness: 0 },
  concrete: { color: "#939da4", repeat: [7, 6], roughness: 0.9, metalness: 0.05 },
  resi: { color: "#aca69c", repeat: [6, 14], roughness: 0.92, metalness: 0 }
};
function cityLots(plan) {
  const group = new THREE6.Group();
  const lots = plan.lots.filter((l) => !(l.archetype === "oldtown8" && l.x === 0 && l.z === 0));
  const m4 = new THREE6.Matrix4(), q = new THREE6.Quaternion(), p = new THREE6.Vector3(), s = new THREE6.Vector3();
  const col = new THREE6.Color();
  const unitBox = new THREE6.BoxGeometry(1, 1, 1);
  for (const style of Object.keys(STYLE_MAT)) {
    const list = lots.filter((l) => l.style === style);
    if (!list.length) continue;
    const spec = STYLE_MAT[style];
    const tex2 = windowsTexture();
    tex2.repeat.set(spec.repeat[0], spec.repeat[1]);
    const mat = new THREE6.MeshStandardMaterial({ map: tex2, color: spec.color, roughness: spec.roughness, metalness: spec.metalness });
    const mesh = new THREE6.InstancedMesh(unitBox, mat, list.length);
    list.forEach((l, i) => {
      const h = l.floors * l.storyH;
      p.set(l.x, h / 2 + 0.04, l.z);
      s.set(l.w, h, l.d);
      mesh.setMatrixAt(i, m4.compose(p, q, s));
      const t = 0.82 + l.seed * 2654435761 % 1e3 / 1e3 * 0.3;
      mesh.setColorAt(i, col.setRGB(t, t, t));
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  const roofs = new THREE6.InstancedMesh(unitBox, new THREE6.MeshStandardMaterial({ color: "#39434a", roughness: 0.95 }), lots.length);
  lots.forEach((l, i) => {
    p.set(l.x, l.floors * l.storyH + 0.3, l.z);
    s.set(l.w + 0.6, 0.55, l.d + 0.6);
    roofs.setMatrixAt(i, m4.compose(p, q, s));
  });
  roofs.castShadow = true;
  group.add(roofs);
  const pads = new THREE6.InstancedMesh(unitBox, new THREE6.MeshStandardMaterial({ color: "#68757d", roughness: 0.95 }), plan.blocks.length);
  plan.blocks.forEach((b, i) => {
    p.set(b.x, 0.02, b.z);
    s.set(CONFIG.world.grid.blockHalf * 2, 0.08, CONFIG.world.grid.blockHalf * 2);
    pads.setMatrixAt(i, m4.compose(p, q, s));
  });
  pads.receiveShadow = true;
  group.add(pads);
  return group;
}
function roads(plan) {
  const group = new THREE6.Group();
  const m4 = new THREE6.Matrix4(), q = new THREE6.Quaternion(), p = new THREE6.Vector3(), s = new THREE6.Vector3();
  const unitBox = new THREE6.BoxGeometry(1, 1, 1);
  const street = CONFIG.world.grid.street;
  const bands = new THREE6.InstancedMesh(unitBox, new THREE6.MeshStandardMaterial({ color: "#343e46", roughness: 0.94 }), plan.roads.length);
  plan.roads.forEach((r, i) => {
    const len = Math.hypot(r.x1 - r.x0, r.z1 - r.z0);
    p.set((r.x0 + r.x1) / 2, 0.035, (r.z0 + r.z1) / 2);
    s.set(r.horizontal ? len : street, 0.07, r.horizontal ? street : len);
    bands.setMatrixAt(i, m4.compose(p, q, s));
  });
  bands.receiveShadow = true;
  group.add(bands);
  const dashes = [];
  for (const r of plan.roads) {
    const len = Math.hypot(r.x1 - r.x0, r.z1 - r.z0);
    for (let d = 6; d < len - 3; d += 12) dashes.push({ x: r.x0 + (r.x1 - r.x0) * d / len, z: r.z0 + (r.z1 - r.z0) * d / len, horizontal: r.horizontal });
  }
  const dashMesh = new THREE6.InstancedMesh(unitBox, new THREE6.MeshBasicMaterial({ color: "#b9c6c0" }), dashes.length);
  dashes.forEach((d, i) => {
    p.set(d.x, 0.08, d.z);
    s.set(d.horizontal ? 3 : 0.28, 0.02, d.horizontal ? 0.28 : 3);
    dashMesh.setMatrixAt(i, m4.compose(p, q, s));
  });
  group.add(dashMesh);
  return group;
}
function trees(plan) {
  const spots = [];
  let a = CONFIG.world.seed;
  const rnd = () => (a = a * 16807 % 2147483647) / 2147483647;
  for (const b of plan.blocks) {
    if (b.zone !== "park" && b.zone !== "plaza") continue;
    for (let i = 0; i < 42; i++) spots.push([b.x + (rnd() - 0.5) * 84, b.z + (rnd() - 0.5) * 84]);
  }
  const mesh = new THREE6.InstancedMesh(
    new THREE6.ConeGeometry(1.6, 5.2, 7),
    new THREE6.MeshStandardMaterial({ color: "#33503f", roughness: 1 }),
    spots.length
  );
  const m4 = new THREE6.Matrix4(), q = new THREE6.Quaternion(), p = new THREE6.Vector3(), s = new THREE6.Vector3();
  spots.forEach(([x, z], i) => {
    const k = 0.8 + rnd() * 0.7;
    p.set(x, heightAt(x, z) + 2.6 * k, z);
    s.set(k, k, k);
    mesh.setMatrixAt(i, m4.compose(p, q, s));
  });
  mesh.castShadow = true;
  return mesh;
}
function createWorldView() {
  const plan = buildCityPlan();
  const group = new THREE6.Group();
  group.add(terrain(), sea(), cityLots(plan), roads(plan), trees(plan));
  return { group, plan };
}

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
  canvas;
  layer;
  joy;
  hooks;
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
  }
  cb;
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
    } else if (!v.live) L.push("\u25A1 \u8FD8\u6CA1\u6709\u574D\u584C\u6570\u636E\uFF1A\u5E03\u96F7 \u2192 \u957F\u6309\u5F15\u7206");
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

// src/materials.ts
import * as THREE7 from "three";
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
  xrayCol = new THREE7.MeshBasicMaterial({ color: 16777215 });
  xraySlab = new THREE7.MeshBasicMaterial({ color: "#3a93a8", wireframe: true, transparent: true, opacity: 0.2, depthWrite: false });
  xrayWall = new THREE7.MeshBasicMaterial({ color: "#c9a45e", wireframe: true, transparent: true, opacity: 0.1, depthWrite: false });
  tex = [];
  lit;
  constructor(tier2) {
    const ct = concreteTexture(256), cn = concreteNormal(256), bt = brickTexture(256), bn = brickNormal(256), mt = metalTexture();
    this.tex.push(ct, cn, bt, bn, mt);
    const ns = new THREE7.Vector2(0.75, 0.75);
    this.concrete = new THREE7.MeshStandardMaterial({ map: ct, normalMap: cn, normalScale: ns, roughness: 0.92, metalness: 0 });
    this.brick = new THREE7.MeshStandardMaterial({ map: bt, normalMap: bn, normalScale: new THREE7.Vector2(1.1, 1.1), roughness: 0.95, metalness: 0 });
    this.metal = new THREE7.MeshStandardMaterial({ map: mt, roughness: 0.34, metalness: 0.85 });
    this.glassWindow = new THREE7.MeshStandardMaterial({ color: "#1d3c46", roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.55, depthWrite: false });
    this.glassCurtain = new THREE7.MeshStandardMaterial({ color: "#2b6677", roughness: 0.07, metalness: 0.92 });
    this.light = new THREE7.MeshStandardMaterial({ color: "#222a2e", emissive: new THREE7.Color("#ffe3ad"), emissiveIntensity: 2.4 });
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

// src/mech.ts
import * as THREE10 from "three";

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
    const C2 = this.cfg;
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
        this.door = Math.min(1, this.door + dt / C2.doorTime);
        if (this.door >= 1) {
          this.doorState = "open";
          this.dwellT = C2.dwell;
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
        this.door = Math.max(0, this.door - dt / C2.doorTime);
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
    const vDes = Math.sign(dist) * Math.min(C2.speed, Math.sqrt(2 * C2.accel * Math.max(0, ad - 2e-3)));
    const dv = vDes - this.v, maxDv = C2.accel * dt;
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
import * as THREE8 from "three";
var ElevatorView = class {
  constructor(L, mats2) {
    this.L = L;
    const E = CONFIG.elevator, n = L.floors;
    this.floorAlive = new Array(n).fill(true);
    const box = (w, h, d) => {
      const g = new THREE8.BoxGeometry(w, h, d);
      this.owned.push(g);
      return g;
    };
    const mesh = (g, m, x, y, z) => {
      const o = new THREE8.Mesh(g, m);
      o.position.set(x, y, z);
      o.castShadow = false;
      this.cabin.add(o);
      return o;
    };
    const hw = E.cabinHW, hd = E.cabinHD, H = E.cabinH, dark = new THREE8.MeshStandardMaterial({ color: "#1b2326", roughness: 0.6 });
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
    const dm = new THREE8.MeshBasicMaterial({ map: this.disp.tex });
    this.owned.push(dm);
    const dsp = new THREE8.Mesh(new THREE8.PlaneGeometry(0.34, 0.17), dm);
    this.owned.push(dsp.geometry);
    dsp.position.set(hw - 0.03, 1.95, 0.35);
    dsp.rotation.y = -Math.PI / 2;
    this.cabin.add(dsp);
    this.group.add(this.cabin);
    this.landing = new THREE8.InstancedMesh(box(0.55, 2.1, 0.05), mats2.metal, n * 2);
    this.landing.instanceMatrix.setUsage(THREE8.DynamicDrawUsage);
    this.landing.frustumCulled = false;
    this.panels = new THREE8.InstancedMesh(box(0.13, 0.26, 0.04), new THREE8.MeshStandardMaterial({ color: "#ffffff", emissive: "#ffffff", emissiveIntensity: 1 }), n);
    this.owned.push(this.panels.material);
    this.panels.frustumCulled = false;
    for (let f = 0; f < n; f++) {
      this.panels.setMatrixAt(f, this.m4.makeTranslation(L.panel.x, L.floorY[f] + 1.2, L.panel.z));
      this.panels.setColorAt(f, this.col.set("#40525a"));
    }
    this.group.add(this.landing, this.panels);
    const top = L.floorY[n - 1] + E.cabinH + 1.2, bot = L.floorY[0] - E.pit;
    const railM = new THREE8.MeshStandardMaterial({ color: "#59666b", roughness: 0.5, metalness: 0.7 });
    this.owned.push(railM);
    for (const sx of [-1, 1]) {
      const r = new THREE8.Mesh(box(0.06, top - bot, 0.08), railM);
      r.position.set(L.cx + sx * (L.hw - 0.06), (top + bot) / 2, L.cz);
      this.rails.add(r);
    }
    this.cw = new THREE8.Mesh(box(0.7, 1.7, 0.22), dark);
    this.cw.position.set(L.cx, 0, L.cz - L.hd + 0.3);
    this.rails.add(this.cw);
    this.group.add(this.rails);
    this.update(null, null);
  }
  L;
  group = new THREE8.Group();
  floorAlive;
  cabin = new THREE8.Group();
  leaf = [];
  landing;
  panels;
  rails = new THREE8.Group();
  cw;
  disp = makeFloorDisplay();
  lastDisp = "";
  lastLanding = "";
  lastHall = "";
  owned = [];
  m4 = new THREE8.Matrix4();
  p = new THREE8.Vector3();
  q = new THREE8.Quaternion();
  one = new THREE8.Vector3(1, 1, 1);
  col = new THREE8.Color();
  setFloorAlive(alive) {
    this.floorAlive = alive;
    this.lastLanding = "";
    this.lastHall = "";
  }
  hideCabin() {
    this.cabin.visible = false;
  }
  update(el, pose) {
    if (!el) return;
    const L = this.L, E = CONFIG.elevator, n = L.floors, intact = el.status === "ok" || el.status === "jammed";
    if (pose) {
      this.cabin.position.copy(pose.pos);
      this.cabin.quaternion.copy(pose.quat);
    } else {
      this.cabin.position.set(L.cx, el.y, L.cz);
      this.cabin.quaternion.identity();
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

// src/escalator.ts
var Escalator = class {
  // 0..1：踏步循环相位（一个踏步间距为 1/steps）
  constructor(s) {
    this.s = s;
    this.slope = s.rise / s.run;
    this.len = Math.hypot(s.run, s.rise);
    this.cosT = s.run / this.len;
  }
  s;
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
import * as THREE9 from "three";
var EscalatorView = class {
  constructor(esc, mats2) {
    this.esc = esc;
    const S = esc.s, N = CONFIG.escalator.steps, tread = S.run / N, riser = S.rise / N;
    const sin = S.rise / esc.len, cos = esc.cosT;
    const f = new THREE9.Vector3(S.dx * cos, sin, S.dz * cos), up = new THREE9.Vector3(-S.dx * sin, cos, -S.dz * sin), side = new THREE9.Vector3().crossVectors(up, f);
    this.q.setFromRotationMatrix(new THREE9.Matrix4().makeBasis(side, up, f));
    const dark = new THREE9.MeshStandardMaterial({ color: "#202a2e", roughness: 0.55, metalness: 0.4 });
    const glass = new THREE9.MeshStandardMaterial({ color: "#7fb8c4", roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.32, depthWrite: false });
    this.owned.push(dark, glass);
    const geoStep = new THREE9.BoxGeometry(S.width - 0.1, riser * 1.5, tread * 1.06);
    this.owned.push(geoStep);
    this.steps = new THREE9.InstancedMesh(geoStep, mats2.metal, N);
    this.steps.instanceMatrix.setUsage(THREE9.DynamicDrawUsage);
    this.steps.frustumCulled = false;
    this.steps.castShadow = true;
    this.group.add(this.steps);
    const anchor = (t, u, h) => {
      const base = new THREE9.Vector3(S.x0 + S.dx * t, S.y0 + t * (S.rise / S.run), S.z0 + S.dz * t);
      return base.addScaledVector(side, u).addScaledVector(up, h);
    };
    const place = (geo, mat, t, u, h) => {
      this.owned.push(geo);
      const m = new THREE9.Mesh(geo, mat);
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
      place(new THREE9.BoxGeometry(0.06, 0.95, esc.len), glass, S.run / 2, u, 0.5);
      place(new THREE9.BoxGeometry(0.1, 0.08, esc.len), dark, S.run / 2, u, 1);
      place(new THREE9.BoxGeometry(0.14, 0.32, esc.len), dark, S.run / 2, u, -0.1);
    }
    for (const t of [0.15, S.run - 0.15]) place(new THREE9.BoxGeometry(S.width, 0.04, 0.3), mats2.metal, t, 0, 0.02);
    this.update();
  }
  esc;
  group = new THREE9.Group();
  steps;
  owned = [];
  m4 = new THREE9.Matrix4();
  p = new THREE9.Vector3();
  one = new THREE9.Vector3(1, 1, 1);
  q = new THREE9.Quaternion();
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

// src/mech.ts
var ESC = { x0: 16, z0: 20, y0: 0, dx: 0, dz: -1, run: CONFIG.escalator.run, rise: CONFIG.escalator.rise, width: CONFIG.escalator.width, speed: CONFIG.escalator.speed, up: true };
var PLAT = { minX: 14.4, maxX: 17.6, minZ: 9.8, maxZ: ESC.z0 - ESC.run, y: ESC.rise };
var Mech = class {
  constructor(mats2, toast) {
    this.mats = mats2;
    this.toast = toast;
    this.escView = new EscalatorView(this.esc, mats2);
    this.group.add(this.escView.group);
    const pw = PLAT.maxX - PLAT.minX, pd = PLAT.maxZ - PLAT.minZ;
    const plat = new THREE10.Mesh(new THREE10.BoxGeometry(pw, 0.25, pd), mats2.concrete);
    plat.position.set((PLAT.minX + PLAT.maxX) / 2, PLAT.y - 0.125, (PLAT.minZ + PLAT.maxZ) / 2);
    plat.castShadow = true;
    plat.receiveShadow = true;
    this.group.add(plat);
    for (const [px, pz] of [[PLAT.minX + 0.3, PLAT.minZ + 0.3], [PLAT.maxX - 0.3, PLAT.minZ + 0.3]]) {
      const post = new THREE10.Mesh(new THREE10.BoxGeometry(0.35, PLAT.y, 0.35), mats2.metal);
      post.position.set(px, PLAT.y / 2, pz);
      post.castShadow = true;
      this.group.add(post);
    }
    this.panel = document.getElementById("lift-panel");
    this.statusEl = document.getElementById("lift-status");
    this.callBtn = document.getElementById("lift-call");
    this.callBtn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.onCall();
    });
    const floorsEl = document.getElementById("lift-floors");
    floorsEl.innerHTML = "";
    for (let f = 0; f < 8; f++) {
      const b = document.createElement("button");
      b.className = "lift-floor";
      b.textContent = String(f + 1);
      b.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        this.onFloor(f);
      });
      floorsEl.appendChild(b);
      this.floorBtns.push(b);
    }
    this.panel.classList.add("hide");
  }
  mats;
  toast;
  group = new THREE10.Group();
  elevator;
  elView = null;
  esc = new Escalator(ESC);
  escView;
  panel;
  statusEl;
  callBtn;
  floorBtns = [];
  lastPanelKey = "";
  playerFloor = 0;
  inside = false;
  onCall() {
    if (!this.elevator) return;
    this.elevator.pressHall(this.playerFloor);
    this.toast(`\u5DF2\u547C\u68AF \xB7 ${this.playerFloor + 1} \u5C42`);
  }
  onFloor(f) {
    if (!this.elevator) return;
    if (this.inside) {
      this.elevator.pressCar(f);
      this.toast(`\u7535\u68AF\u53BB ${f + 1} \u5C42`);
    } else {
      this.elevator.pressHall(this.playerFloor);
      this.toast("\u5148\u547C\u68AF\uFF0C\u8FDB\u8F7F\u53A2\u518D\u9009\u5C42");
    }
  }
  /** 每局重开：按新楼的布局重建电梯 */
  reset(building2) {
    if (this.elView) {
      this.group.remove(this.elView.group);
      this.elView.dispose();
    }
    const L = building2.layout.elevator;
    this.elevator = new Elevator(L.floorY, 0);
    this.elevator.ev = {
      onArrive: (f) => this.toast(`\u7535\u68AF\u5230\u8FBE ${f + 1} \u5C42`),
      onStatus: (s) => {
        if (s === "jammed") this.toast("\u7535\u68AF\u5361\u68AF\u4E86\uFF08\u4E95\u9053\u635F\u6BC1\uFF09");
        else if (s === "falling") this.toast("\u7535\u68AF\u5931\u53BB\u7275\u5F15\uFF0C\u6B63\u5728\u5760\u843D\uFF01");
        else if (s === "wrecked") this.toast("\u7535\u68AF\u5760\u6BC1");
      }
    };
    this.elView = new ElevatorView(L, this.mats);
    this.group.add(this.elView.group);
    this.lastPanelKey = "";
  }
  inCabin(x, z, building2) {
    const L = building2.layout.elevator, E = CONFIG.elevator;
    return Math.abs(x - L.cx) < E.cabinHW && Math.abs(z - L.cz) < E.cabinHD;
  }
  update(dt, player2, building2) {
    const L = building2.layout.elevator;
    const el = this.elevator;
    this.inside = this.inCabin(player2.x, player2.z, building2) && Math.abs(player2.y - el.y) < 1.2;
    this.playerFloor = Math.max(0, Math.min(L.floors - 1, Math.round(player2.y / building2.layout.storyH)));
    const doorBlocked = Math.abs(player2.x - L.cx) < L.doorW / 2 + 0.2 && Math.abs(player2.z - L.frontZ) < 0.55 && Math.abs(player2.y - el.y) < 1.2;
    el.update(dt, {
      machineOk: building2.nodeAlive(L.machineNode),
      shaftOk: (f) => building2.nodeAlive(L.anchor[Math.max(0, Math.min(L.floors - 1, f))])
    }, doorBlocked);
    this.elView?.setFloorAlive(L.anchor.map((n) => building2.nodeAlive(n)));
    this.elView?.update(el, null);
    this.esc.update(dt);
    this.escView.update();
    this.refreshPanel(player2, building2);
  }
  refreshPanel(player2, building2) {
    const L = building2.layout.elevator, el = this.elevator;
    const nearFront = Math.hypot(player2.x - L.cx, player2.z - (L.frontZ + 0.8)) < 3.2 && Math.abs(player2.y - this.playerFloor * building2.layout.storyH) < 1.6;
    const show = this.inside || nearFront;
    const key = `${show}|${this.inside}|${el.displayFloor()}|${el.status}|${el.doorState}|${this.playerFloor}`;
    if (key === this.lastPanelKey) return;
    this.lastPanelKey = key;
    this.panel.classList.toggle("hide", !show);
    if (!show) return;
    const st = el.status !== "ok" ? el.status === "jammed" ? "\u5361\u68AF" : el.status === "falling" ? "\u5760\u843D\u4E2D" : "\u5DF2\u5760\u6BC1" : el.doorState === "open" ? "\u95E8\u5F00" : el.doorState === "closed" && el.v !== 0 ? "\u8FD0\u884C\u4E2D" : "\u5F85\u547D";
    this.statusEl.textContent = `\u7535\u68AF ${el.displayFloor() + 1} \u5C42 \xB7 ${st}`;
    this.callBtn.style.display = this.inside ? "none" : "";
    this.floorBtns.forEach((b, f) => b.classList.toggle("active", el.car[f] || el.hall[f]));
  }
  /* ───────── WalkEnv 接线 ───────── */
  walls(x, z, feetY, out, building2) {
    const L = building2.layout.elevator, E = CONFIG.elevator, el = this.elevator;
    const sameLevel = Math.abs(feetY - el.y) < 1.8;
    if (sameLevel && (el.status === "ok" || el.status === "jammed")) {
      const hw = E.cabinHW, hd = E.cabinHD, t = 0.09;
      out.push({ minX: L.cx - hw - t, maxX: L.cx + hw + t, minZ: L.cz - hd - t, maxZ: L.cz - hd + t });
      out.push({ minX: L.cx - hw - t, maxX: L.cx - hw + t, minZ: L.cz - hd, maxZ: L.cz + hd });
      out.push({ minX: L.cx + hw - t, maxX: L.cx + hw + t, minZ: L.cz - hd, maxZ: L.cz + hd });
      const open = el.door * L.doorW / 2;
      out.push({ minX: L.cx - hw, maxX: L.cx - open, minZ: L.cz + hd - t, maxZ: L.cz + hd + t });
      out.push({ minX: L.cx + open, maxX: L.cx + hw, minZ: L.cz + hd - t, maxZ: L.cz + hd + t });
    }
    const lvl = el.levelFloor();
    const myFloor = Math.round(feetY / building2.layout.storyH);
    const doorUsable = lvl === myFloor && el.door > 0.65 && el.status === "ok";
    if (!doorUsable && Math.abs(feetY - myFloor * building2.layout.storyH) < 1.8) {
      out.push({ minX: L.cx - L.doorW / 2, maxX: L.cx + L.doorW / 2, minZ: L.frontZ - 0.16, maxZ: L.frontZ + 0.16 });
    }
    if (feetY < PLAT.y + 0.6) for (const r of this.esc.rails()) out.push(r);
    void x;
    void z;
  }
  groundY(x, z, feetY) {
    let g = -Infinity;
    const sy = this.esc.surfaceY(x, z);
    if (sy > -Infinity && sy <= feetY + CONFIG.player.step + 0.05) g = Math.max(g, sy);
    if (x >= PLAT.minX && x <= PLAT.maxX && z >= PLAT.minZ && z <= PLAT.maxZ && PLAT.y <= feetY + CONFIG.player.step + 0.05) g = Math.max(g, PLAT.y);
    return g;
  }
  conveyor(x, z, feetY, out) {
    const sy = this.esc.surfaceY(x, z);
    if (sy > -Infinity && Math.abs(feetY - sy) < 0.4) this.esc.conveyor(x, z, out);
  }
  ride(x, z, feetY, building2) {
    const el = this.elevator;
    if (el.status === "wrecked" || el.status === "detached") return null;
    if (!this.inCabin(x, z, building2)) return null;
    if (Math.abs(feetY - el.y) > 1) return null;
    return el.y;
  }
};

// src/main.ts
var DT = CONFIG.sim.dt;
var $2 = (id) => document.getElementById(id);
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
var building;
var mats;
var mech;
var player = new Player();
var input;
var perf = new Perf();
var tierName = pickInitialTier();
var tierAuto = CONFIG.quality.initial === "auto";
var tier = CONFIG.tiers[tierName];
var dpr = 1;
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
var collapseT = 0;
var quiet = 0;
var qFrames = 0;
var qT0 = 0;
var qStrikes = 0;
var graceUntil = 0;
var aimO = new THREE11.Vector3();
var aimD = new THREE11.Vector3();
function aimRay() {
  aimO.set(player.x, player.eyeY(), player.z);
  const cp = Math.cos(player.pitch);
  aimD.set(-Math.sin(player.yaw) * cp, Math.sin(player.pitch), -Math.cos(player.yaw) * cp);
}
function useTool() {
  if (!started) return;
  const T = CONFIG.tools;
  if (tool === 0) {
    const t = performance.now() / 1e3;
    if (t < nextHammer) return;
    nextHammer = t + T.hammerCooldown;
    vm.swing(() => {
      aimRay();
      const p = building.pick(aimO, aimD, T.reach);
      if (p) building.hammer(p);
    });
  } else {
    aimRay();
    const p = building.pick(aimO, aimD, T.reach);
    if (!p) {
      ui.toast("\u9760\u8FD1\u4E00\u70B9\uFF0C\u5BF9\u51C6\u67F1\u5B50\u3001\u697C\u677F\u6216\u5899");
      return;
    }
    const r = building.placeCharge(p, T.delays[delayIdx]);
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
  building.setXray(on);
  ui.setXray(on);
}
function cycleDelay() {
  delayIdx = (delayIdx + 1) % CONFIG.tools.delays.length;
  refreshChargeUi();
  ui.toast(`\u65B0\u88C5\u836F\u5EF6\u65F6 ${CONFIG.tools.delays[delayIdx].toFixed(1)} \u79D2`);
}
function refreshChargeUi() {
  ui.setCharges(building.chargeCount, CONFIG.tools.maxCharges, CONFIG.tools.delays[delayIdx], building.armed);
}
function detonate() {
  if (!started) return;
  if (CONFIG.tools.requireSafeDistance && !building.isSafe(player.x, player.z)) {
    ui.toast("\u5148\u9000\u5230\u91D1\u8272\u5B89\u5168\u7EBF\u5916\u518D\u5F15\u7206");
    return;
  }
  const n = building.detonate();
  if (n === 0) ui.toast("\u8FD8\u6CA1\u6709\u5E03\u96F7");
  else if (n < 0) ui.toast("\u5F15\u7206\u5E8F\u5217\u8FDB\u884C\u4E2D");
  else ui.toast(`\u5F15\u7206\u5E8F\u5217\u542F\u52A8 \xB7 ${n} \u679A`);
  refreshChargeUi();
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
  onToast: (m) => ui.toast(m)
};
var walkEnv = {
  walls: (x, z, feetY, out) => {
    for (const b of building.aliveBlockers(feetY)) out.push(b);
    mech.walls(x, z, feetY, out, building);
  },
  groundY: (x, z, feetY) => {
    let g = heightAt(x, z);
    const L = building.layout, f = L.footprint;
    if (x > f.minX && x < f.maxX && z > f.minZ && z < f.maxZ) {
      for (let st = 0; st < L.stories; st++) {
        const top = L.floorY(st + 1);
        if (top <= feetY + CONFIG.player.step + 0.01 && building.floorAlive(st)) g = Math.max(g, top);
      }
    }
    return Math.max(g, mech.groundY(x, z, feetY));
  },
  conveyor: (x, z, feetY, out) => mech.conveyor(x, z, feetY, out),
  ride: (x, z, feetY) => mech.ride(x, z, feetY, building),
  passable: (x, z) => isWalkable(x, z)
};
function newGame() {
  building = new Building(kit.scene, fx, tier, hooks, mats);
  mech.reset(building);
  const sp = CONFIG.world.spawn;
  player.teleport(sp.x, heightAt(sp.x, sp.z), sp.z);
  player.yaw = 0;
  player.pitch = 0;
  setXray(false);
  setTool(0);
  mood = moodShown = shake = 0;
  simAcc = 0;
  kit.setMood(0);
  perf.collapseActive = false;
  mech.update(0, player, building);
  refreshChargeUi();
}
function restart() {
  building.dispose();
  newGame();
  ui.toast("\u5DF2\u91CD\u5F00");
}
function resize() {
  const c = renderer.domElement;
  const w = Math.max(1, c.clientWidth), h = Math.max(1, c.clientHeight);
  dpr = Math.min(devicePixelRatio || 1, tier.dprMax);
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h, false);
  kit.resize(w, h);
}
function applyTier(name) {
  if (name !== tierName && perf.collapseActive) perf.markTierChanged();
  tierName = name;
  tier = CONFIG.tiers[name];
  kit.applyTier(tier);
  kit.setIBL(tier.envMap);
  mats.setIBL(tier.envMap);
  fx.dust.setCapacity(tier.dust);
  fx.bits.setCapacity(tier.bits);
  if (building) building.setTier(tier);
  resize();
  ui.setQuality(tier.label, tierAuto);
  graceUntil = performance.now() + CONFIG.quality.graceSec * 1e3;
  qFrames = 0;
  qT0 = performance.now();
  qStrikes = 0;
}
function cycleQuality() {
  const order = ["auto", "high", "mid", "low"];
  const cur = tierAuto ? "auto" : tierName;
  const next = order[(order.indexOf(cur) + 1) % order.length];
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
function autoQuality(now) {
  const Q = CONFIG.quality;
  if (!tierAuto || !Q.autoDown) return;
  if (perf.collapseActive || now < graceUntil || !started) {
    qFrames = 0;
    qT0 = now;
    return;
  }
  qFrames++;
  const el = (now - qT0) / 1e3;
  if (el < Q.windowSec) return;
  const fps = qFrames / el;
  qFrames = 0;
  qT0 = now;
  qStrikes = fps < Q.downFps ? qStrikes + 1 : 0;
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
    mech.update(dt, player, building);
    player.update(dt, input.move.x, input.move.y, input.sprint, walkEnv);
    if ((input.useHeld || ui.useHeld) && tool === 0) useTool();
  }
  shake = Math.max(0, shake - dt * CONFIG.look.shakeDecay * (0.35 + shake));
  const amp = shake * shake * 0.16, r = () => (Math.random() - 0.5) * 2;
  const cam = kit.camera;
  cam.position.set(player.x + r() * amp, player.eyeY() + r() * amp, player.z + r() * amp);
  cam.rotation.set(player.pitch + r() * amp * 0.05, player.yaw + r() * amp * 0.05, r() * amp * 0.08);
  perf.setStage("input", performance.now() - i0);
  let acc = simAcc + dt;
  let steps = 0, solverMs = 0, physMs = 0;
  lagging = false;
  while (acc >= DT) {
    if (steps >= tier.maxSubSteps) {
      acc = 0;
      lagging = true;
      break;
    }
    const t = building.stepSim(DT);
    solverMs += t.solver;
    physMs += t.physics;
    if (perf.collapseActive) {
      perf.physSample(t.physics, building.stats().bodies);
      collapseT += DT;
      quiet = building.isActive() ? 0 : quiet + DT;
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
  const s0 = performance.now();
  building.syncVisuals(dt);
  if (started && !xray && (++hoverTick & 1) === 0) {
    aimRay();
    const p = building.pick(aimO, aimD, CONFIG.tools.reach);
    building.setHover(p ? p.node : -1);
    ui.setCrosshair(!!p);
  }
  fx.dust.update();
  fx.bits.update(dt);
  fx.flash.update(dt);
  perf.setStage("sync", performance.now() - s0);
  mood = Math.min(1, mood + fx.dust.takeLevel() * 7e-4);
  mood = Math.max(0, mood - dt / CONFIG.look.moodDecaySec);
  moodShown += (mood - moodShown) * Math.min(1, dt * 2.5);
  kit.setMood(moodShown);
  kit.follow(player.x, player.eyeY(), player.z);
  const r0 = performance.now();
  vm.update(dt, cam, player.walkPhase, player.speed);
  renderer.info.reset();
  renderer.clear();
  renderer.render(kit.scene, cam);
  renderer.clearDepth();
  renderer.render(vm.scene, cam);
  perf.setStage("render", performance.now() - r0);
  perf.cpuSample(performance.now() - cpu0);
  chargeUiT -= dt;
  if (chargeUiT <= 0) {
    refreshChargeUi();
    chargeUiT = 0.25;
  }
  autoQuality(tNow);
  const st = building.stats(), live = perf.collapseLive();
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
    lag: lagging
  });
}
async function boot() {
  ui = new UI({
    onTool: (t) => setTool(t),
    onUseDown: () => useTool(),
    onUseUp: () => {
    },
    onXray: (on) => setXray(on),
    onRestart: () => restart(),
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
    onData: () => {
      const gl = renderer.getContext(), ext = gl.getExtension("WEBGL_debug_renderer_info");
      ui.showData(perf.report({
        "\u6863\u4F4D": `${tier.label}${tierAuto ? "(\u81EA\u52A8)" : ""}`,
        "DPR\u4E0A\u9650": tier.dprMax,
        "\u5B9E\u9645DPR": dpr.toFixed(2),
        "\u6D3B\u8DC3\u521A\u4F53\u4E0A\u9650": tier.activeBodies,
        "\u6700\u5927\u8865\u6B65\u6570": tier.maxSubSteps,
        "\u6E32\u67D3\u5668": ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "n/a",
        "\u6C42\u89E3\u5668 designSF": CONFIG.solver.designSF
      }));
    }
  });
  window.addEventListener("error", (e) => ui.fatal(`${e.message}
${e.filename ?? ""}:${e.lineno ?? ""}`));
  window.addEventListener("unhandledrejection", (e) => ui.fatal(`\u672A\u5904\u7406\u7684\u5F02\u6B65\u9519\u8BEF\uFF1A${String(e.reason && e.reason.stack || e.reason)}`));
  ui.setLoading("\u52A0\u8F7D\u7269\u7406\u5F15\u64CE\u2026");
  await RAPIER3.init();
  ui.setLoading("\u6784\u5EFA\u573A\u666F\u2026");
  const canvas = $2("gl");
  renderer = new THREE11.WebGLRenderer({ canvas, antialias: tier.antialias, powerPreference: "high-performance", alpha: false, stencil: false });
  renderer.info.autoReset = false;
  renderer.autoClear = false;
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    ui.fatal("\u56FE\u5F62\u4E0A\u4E0B\u6587\u4E22\u5931\uFF08\u591A\u534A\u662F\u5185\u5B58\u4E0D\u8DB3\uFF09\u3002\u8BF7\u5237\u65B0\u9875\u9762\uFF1B\u5728\u624B\u673A\u4E0A\u53EF\u5148\u628A\u753B\u8D28\u964D\u5230\u300C\u4F4E\u300D\u3002");
  });
  const foot = buildLayout().footprint;
  kit = createSceneKit(renderer, tier, foot);
  kit.captureEnv(renderer);
  mats = new MaterialKit(tier);
  mech = new Mech(mats, (m) => ui.toast(m));
  kit.scene.add(mech.group);
  vm = new ViewModel();
  const maxT = CONFIG.tiers.high;
  fx = { dust: new DustSystem(maxT.dust, tier.dust), bits: new Bits(maxT.bits, tier.bits), flash: new Flashes() };
  kit.scene.add(fx.dust.mesh, fx.bits.mesh, fx.flash.group);
  kit.scene.add(createWorldView().group);
  input = new Input(canvas, $2("touch-layer"), { base: $2("joy-base"), knob: $2("joy-knob") }, {
    onModeChange: (m) => ui.setMode(m),
    onUse: () => useTool(),
    onTool: (i) => setTool(i),
    onCycleTool: (d) => setTool((tool + d + 2) % 2),
    onXray: () => setXray(!xray),
    onCycleDelay: () => cycleDelay(),
    onDetonate: (down) => down ? ui.startDetonateHold() : ui.stopDetonateHold(),
    onToggleStats: () => ui.toggleStats(),
    onLockChange: (locked) => {
      ui.setLocked(locked);
      if (started && !locked && input.mode === "desktop") ui.toast("\u70B9\u51FB\u753B\u9762\u91CD\u65B0\u9501\u5B9A\u9F20\u6807");
    }
  });
  ui.setMode(input.mode);
  newGame();
  applyTier(tierName);
  new ResizeObserver(() => resize()).observe(canvas);
  addEventListener("orientationchange", () => setTimeout(resize, 250));
  document.addEventListener("visibilitychange", () => {
    skipFrame = true;
  });
  window.__ruin = { player, mech: () => mech, building: () => building };
  ui.setLoading(null);
  ui.showStart(true);
  requestAnimationFrame(frame);
}
boot().catch((e) => {
  console.error(e);
  if (ui) ui.fatal(`\u542F\u52A8\u5931\u8D25\uFF1A${String(e && e.stack ? e.stack : e)}`);
  else document.body.textContent = `\u542F\u52A8\u5931\u8D25\uFF1A${String(e)}`;
});
