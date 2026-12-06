var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

// src/main.ts
import * as THREE6 from "three";
import * as RAPIER3 from "@dimforge/rapier3d-compat";

// src/config.ts
var CONFIG = {
  /* ───────── 画质分档 ───────── */
  tiers: {
    high: { label: "\u9AD8", dprMax: 2, antialias: true, shadows: true, shadowMap: 2048, dust: 2400, bits: 420, activeBodies: 400, maxSubSteps: 4, playerLight: true, skyline: true },
    mid: { label: "\u4E2D", dprMax: 1.5, antialias: false, shadows: true, shadowMap: 1024, dust: 1300, bits: 220, activeBodies: 280, maxSubSteps: 3, playerLight: true, skyline: true },
    low: { label: "\u4F4E", dprMax: 1, antialias: false, shadows: false, shadowMap: 0, dust: 600, bits: 90, activeBodies: 160, maxSubSteps: 2, playerLight: false, skyline: false }
  },
  quality: {
    initial: "auto",
    desktopDefault: "high",
    mobileDefault: "mid",
    lowEndDefault: "low",
    // 手机且 deviceMemory<=2 或 CPU 核数<=4
    /** 自动降档：滑动窗口内平均 FPS 低于阈值，连续 strikes 次 → 降一档（只降不升；坍塌测量期间不动） */
    autoDown: true,
    downFps: 38,
    windowSec: 2,
    strikes: 2,
    graceSec: 5
    // 开局/切档后多久内不评估（着色器编译会卡）
  },
  /* ───────── 模拟 ───────── */
  sim: {
    dt: 1 / 60,
    gravity: -9.81,
    solverIterations: 8,
    // Rapier numSolverIterations；越大越稳越贵
    settleSeconds: 1,
    // 全部睡眠后再等多久才算"坍塌结束"
    collapseTimeout: 45
  },
  /* ───────── 求解器（structure-solver.ts） ───────── */
  solver: {
    designSF: 2.2,
    // 设计安全系数：越小楼越脆
    rStable: 0.8,
    // makeConfig 默认的 rStable 在 SF<3 时 >1，必须显式给
    uWarn: 0.7,
    uCreep: 0.9,
    crushHold: 0.35
  },
  /* ───────── 桥接层（rigid-bridge.ts）；activeBodies 由画质档覆盖 ───────── */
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
  /* ───────── 建筑（layout.ts） ───────── */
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
    // 正面（+z）底层留门的开间序号
    density: { concrete: 2500, wall: 1800 },
    hp: { column: 3e3, slab: 6e3, wall: 450 },
    preDamagedLines: [0],
    // 底层这些柱列（x 方向序号）开局就被侵蚀 → 最近的"弱点"
    preDamagedHp: 0.4
  },
  /* ───────── 工具 ───────── */
  tools: {
    reach: 5,
    hammerDamage: 1250,
    hammerCooldown: 0.38,
    maxCharges: 16,
    chargeRadius: 3.6,
    chargeEnergy: 5200,
    delays: [0, 0.4, 0.8, 1.2, 2],
    // 差速起爆可选延时（秒）
    holdToDetonate: 0.7,
    // 长按多久才引爆（防误触）
    requireSafeDistance: true,
    safeMargin: 7
    // 离楼体投影多远算安全
  },
  /* ───────── 玩家 / 相机 ───────── */
  player: { eye: 1.65, radius: 0.32, walk: 3.4, sprint: 5.6, accel: 16, bounds: 62, spawnZ: 24 },
  camera: { fovLandscape: 68, fovPortrait: 84, near: 0.06, far: 520 },
  /* ───────── 输入 ───────── */
  input: {
    lookSensTouch: 42e-4,
    // 弧度 / 像素
    lookSensMouse: 22e-4,
    joyRadius: 58,
    // 虚拟摇杆最大位移(px)
    joyDead: 0.1,
    joySprintAt: 0.92,
    // 推到这个比例以上自动奔跑
    touchLeftFrac: 0.45,
    // 屏幕左侧多大比例归摇杆
    pitchLimit: 1.45
  },
  /* ───────── 视觉 ───────── */
  look: {
    exposure: 1,
    sunIntensity: 3,
    hemiIntensity: 0.85,
    fogDensity: 0.0105,
    moodDecaySec: 9,
    // 爆破后"暖金浑浊"褪回冷净的时间
    shakeDecay: 3.2
  },
  /* ───────── 性能面板 ───────── */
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
  constructor(specs, storyCount) {
    __publicField(this, "n");
    // 静态（生成时一次写入；联机时双方用同一 seed 生成，不需要传输）
    __publicField(this, "kind");
    __publicField(this, "story");
    __publicField(this, "pos");
    // xyz × n
    __publicField(this, "half");
    // xyz × n
    __publicField(this, "mass");
    __publicField(this, "cap0");
    __publicField(this, "hp0");
    // 动态
    __publicField(this, "hp");
    __publicField(this, "state");
    __publicField(this, "soft");
    // 刚度软化 minSoft..1（只降不升，相当于塑性屈服）
    __publicField(this, "overload");
    // 0..1，到 1 构件压溃
    __publicField(this, "load");
    // 最近一次求解得到的轴力（N），给结构透视着色
    __publicField(this, "block");
    // 所属刚体块 id，-1 = 仍在结构上
    __publicField(this, "stories", []);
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
  constructor() {
    __publicField(this, "fx", new Float64Array(0));
    __publicField(this, "fz", new Float64Array(0));
    __publicField(this, "fw", new Float64Array(0));
    __publicField(this, "fl", new Float64Array(0));
    __publicField(this, "fo", new Int32Array(0));
    __publicField(this, "fa", new Uint8Array(0));
    __publicField(this, "idx", new Int32Array(0));
    __publicField(this, "hull", new Int32Array(0));
  }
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
function solveStory(g, s, W, Wx, Wz, cfg, sc, out) {
  const st = g.stories[s];
  out.mode = 0 /* None */;
  out.maxUtil = 0;
  out.margin = Infinity;
  out.ratio = 1;
  out.tx = out.tz = out.px = out.pz = 0;
  if (W <= 1) return;
  const cx = Wx / W, cz = Wz / W;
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
  out.ratio = capSum / W / cfg.designSF;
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
    const mxp = W * (cx - xc), mzp = W * (cz - zc);
    const a = W / K;
    const b = (mxp * Izz - mzp * Ixz) / det;
    const c = (mzp * Ixx - mxp * Ixz) / det;
    let tension = 0;
    const tol = -1e-4 * (W / active);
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
    __publicField(this, "g", g);
    __publicField(this, "cfg", cfg);
    __publicField(this, "sc", new Scratch());
    __publicField(this, "res", newResult());
    __publicField(this, "queue", []);
    __publicField(this, "events", []);
    __publicField(this, "sufM");
    __publicField(this, "sufMx");
    __publicField(this, "sufMz");
    __publicField(this, "aggDirty", true);
    __publicField(this, "tick", 0);
    const S = g.stories.length;
    this.sufM = new Float64Array(S + 1);
    this.sufMx = new Float64Array(S + 1);
    this.sufMz = new Float64Array(S + 1);
    this.refreshSuffix();
  }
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
    const W = this.sufM[s] * G;
    solveStory(g, s, W, this.sufMx[s] * G, this.sufMz[s] * G, cfg, this.sc, res);
    st.ratio = res.ratio;
    st.margin = res.margin;
    st.maxUtil = res.maxUtil;
    if (W > 1 && res.ratio < cfg.rFail) st.crushHold += dt;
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
function buildLayout(b = CONFIG.building) {
  const { stories, nx, nz, bay, storyH: h, slabT, colSize: cs, wallT, sillH, headerH } = b;
  const xs = (i) => (i - (nx - 1) / 2) * bay;
  const zs = (i) => (i - (nz - 1) / 2) * bay;
  const colH = h - slabT;
  const specs = [];
  const colId = [];
  const facade = [];
  const blockers = [];
  const wallLen = bay - cs;
  for (let s = 0; s < stories; s++) {
    const y0 = s * h;
    colId.push([]);
    for (let ix = 0; ix < nx; ix++) {
      colId[s].push([]);
      for (let iz = 0; iz < nz; iz++) {
        colId[s][ix].push(specs.length);
        specs.push({
          kind: 0 /* Column */,
          story: s,
          x: xs(ix),
          y: y0 + colH / 2,
          z: zs(iz),
          hx: cs / 2,
          hy: colH / 2,
          hz: cs / 2,
          mass: cs * cs * colH * b.density.concrete,
          hp: b.hp.column
        });
        if (s === 0) blockers.push({ minX: xs(ix) - cs / 2, maxX: xs(ix) + cs / 2, minZ: zs(iz) - cs / 2, maxZ: zs(iz) + cs / 2, nodes: [colId[0][ix][iz]] });
      }
    }
    for (let ix = 0; ix < nx - 1; ix++) for (let iz = 0; iz < nz - 1; iz++) {
      specs.push({
        kind: 4 /* Slab */,
        story: s,
        x: (xs(ix) + xs(ix + 1)) / 2,
        y: y0 + h - slabT / 2,
        z: (zs(iz) + zs(iz + 1)) / 2,
        hx: bay / 2,
        hy: slabT / 2,
        hz: bay / 2,
        mass: bay * bay * slabT * b.density.concrete,
        hp: b.hp.slab
      });
    }
    const addWall = (side, k) => {
      const alongX = side === "n" || side === "s";
      const ca = alongX ? colId[s][k][side === "n" ? nz - 1 : 0] : colId[s][side === "e" ? nx - 1 : 0][k];
      const cb = alongX ? colId[s][k + 1][side === "n" ? nz - 1 : 0] : colId[s][side === "e" ? nx - 1 : 0][k + 1];
      const cx = alongX ? (xs(k) + xs(k + 1)) / 2 : side === "e" ? xs(nx - 1) : xs(0);
      const cz = alongX ? side === "n" ? zs(nz - 1) : zs(0) : (zs(k) + zs(k + 1)) / 2;
      const hx = alongX ? wallLen / 2 : wallT / 2, hz = alongX ? wallT / 2 : wallLen / 2;
      const door = s === 0 && side === "n" && b.doorBays.includes(k);
      const ids = [];
      const part = (p, hgt, yc) => {
        const id = specs.length;
        ids.push(id);
        specs.push({
          kind: 5 /* Facade */,
          story: s,
          x: cx,
          y: yc,
          z: cz,
          hx,
          hy: hgt / 2,
          hz,
          mass: wallLen * hgt * wallT * b.density.wall,
          hp: b.hp.wall
        });
        facade.push({ node: id, story: s, side, part: p, colA: ca, colB: cb });
      };
      if (!door) part("sill", sillH, y0 + sillH / 2);
      part("header", headerH, y0 + colH - headerH / 2);
      if (s === 0 && !door) blockers.push({ minX: cx - hx, maxX: cx + hx, minZ: cz - hz, maxZ: cz + hz, nodes: ids });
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
  const preDamaged = [];
  for (const ix of b.preDamagedLines) for (let iz = 0; iz < nz; iz++) preDamaged.push(colId[0][ix][iz]);
  return {
    specs,
    stories,
    colId,
    facade,
    blockers,
    preDamaged,
    height: stories * h,
    footprint: { minX: xs(0) - cs / 2, maxX: xs(nx - 1) + cs / 2, minZ: zs(0) - cs / 2, maxZ: zs(nz - 1) + cs / 2 }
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
function roadTexture() {
  const W = 1024, H = 128, [c, x] = mk(W, H), r = rng(5);
  x.fillStyle = "#262d33";
  x.fillRect(0, 0, W, H);
  for (let i = 0; i < 5e3; i++) {
    x.fillStyle = `rgba(${r() < 0.5 ? "255,255,255" : "0,0,0"},${r() * 0.06})`;
    x.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2);
  }
  const ppm = W / 120;
  x.fillStyle = "rgba(220,206,160,0.85)";
  x.fillRect(0, 6, W, 2);
  x.fillRect(0, H - 8, W, 2);
  for (let px = 0; px < W; px += 6 * ppm) x.fillRect(px, H / 2 - 1.5, 3 * ppm, 3);
  x.fillStyle = "rgba(214,222,226,0.8)";
  for (let k = -5; k <= 5; k++) x.fillRect(W / 2 + k * 0.9 * ppm - 0.2 * ppm, 14, 0.5 * ppm, H - 28);
  return tex(c);
}
function groundTexture() {
  const S = 256, [c, x] = mk(S, S), r = rng(77), n = tileNoise(S, 8, r);
  const img = x.createImageData(S, S);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const v = 0.8 + 0.14 * n(i, j) + (r() - 0.5) * 0.1, k = (j * S + i) * 4;
    img.data[k] = img.data[k + 1] = img.data[k + 2] = 255 * v;
    img.data[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return tex(c);
}
function skylineTexture() {
  const W = 2048, H = 256, [c, x] = mk(W, H), r = rng(3);
  const layer = (color, minH, maxH, win) => {
    let px = -20;
    while (px < W) {
      const w = 26 + r() * 60, h = minH + r() * (maxH - minH);
      x.fillStyle = color;
      x.fillRect(px, H - h, w, h);
      for (let wy = H - h + 8; wy < H - 6; wy += 9) for (let wx = px + 5; wx < px + w - 5; wx += 8)
        if (r() < win) {
          x.fillStyle = `rgba(240,196,118,${0.35 + r() * 0.5})`;
          x.fillRect(wx, wy, 3, 4);
        }
      px += w + r() * 10;
    }
  };
  layer("#1d4553", 90, 230, 0.05);
  layer("#143543", 50, 150, 0.04);
  layer("#0d2a36", 20, 80, 0.02);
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

// src/scene.ts
var C = (hex) => new THREE2.Color(hex);
var PAL = {
  fogCold: C("#4a7888"),
  fogGold: C("#b58a54"),
  skyTopCold: C("#0c3446"),
  skyMidCold: C("#2a7a90"),
  skyHorCold: C("#bfd8cf"),
  skyTopGold: C("#4a3a2c"),
  skyMidGold: C("#9a7448"),
  skyHorGold: C("#e2b570"),
  sunCold: C("#ffd9a0"),
  sunGold: C("#ffa650"),
  hemiSkyCold: C("#6fb4c8"),
  hemiSkyGold: C("#c49a62"),
  hemiGround: C("#1b2a30"),
  rimCold: C("#6fb8d0")
};
function createSceneKit(renderer2, tier2, foot) {
  const L = CONFIG.look;
  const scene = new THREE2.Scene();
  scene.fog = new THREE2.FogExp2(PAL.fogCold.clone(), L.fogDensity);
  scene.background = PAL.fogCold.clone();
  const camera = new THREE2.PerspectiveCamera(CONFIG.camera.fovLandscape, 1, CONFIG.camera.near, CONFIG.camera.far);
  camera.rotation.order = "YXZ";
  renderer2.toneMapping = THREE2.ACESFilmicToneMapping;
  renderer2.toneMappingExposure = L.exposure;
  renderer2.shadowMap.enabled = true;
  renderer2.shadowMap.type = THREE2.PCFSoftShadowMap;
  const sunDir = new THREE2.Vector3(-0.75, 0.42, 0.5).normalize();
  const sun = new THREE2.DirectionalLight(PAL.sunCold.clone(), L.sunIntensity);
  sun.position.copy(sunDir).multiplyScalar(120);
  sun.castShadow = tier2.shadows;
  sun.shadow.camera.left = -34;
  sun.shadow.camera.right = 34;
  sun.shadow.camera.top = 34;
  sun.shadow.camera.bottom = -34;
  sun.shadow.camera.near = 20;
  sun.shadow.camera.far = 260;
  sun.shadow.bias = -4e-4;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  const hemi = new THREE2.HemisphereLight(PAL.hemiSkyCold.clone(), PAL.hemiGround.clone(), L.hemiIntensity);
  const rim = new THREE2.DirectionalLight(PAL.rimCold.clone(), 0.55);
  rim.position.set(60, 30, -70);
  scene.add(hemi, rim);
  const playerLight = new THREE2.PointLight("#9fd8e6", 16, 11, 2);
  scene.add(playerLight);
  const skyMat = new THREE2.ShaderMaterial({
    side: THREE2.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: PAL.skyTopCold.clone() },
      uMid: { value: PAL.skyMidCold.clone() },
      uHor: { value: PAL.skyHorCold.clone() },
      uSun: { value: new THREE2.Color("#ffcf8a") },
      uSunDir: { value: sunDir.clone() },
      uGold: { value: PAL.skyHorGold.clone() },
      uMood: { value: 0 }
    },
    vertexShader: (
      /* glsl */
      `
      varying vec3 vDir;
      void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`
    ),
    fragmentShader: (
      /* glsl */
      `
      uniform vec3 uTop, uMid, uHor, uSun, uSunDir, uGold; uniform float uMood; varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir); float h = clamp(d.y, -0.25, 1.0);
        vec3 col = mix(uHor, uMid, smoothstep(0.0, 0.32, h));
        col = mix(col, uTop, smoothstep(0.22, 0.95, h));
        float sd = max(dot(d, normalize(uSunDir)), 0.0);
        col += uSun * (pow(sd, 5.0) * 0.30 + pow(sd, 70.0) * 0.9);
        col = mix(col, uHor * 0.7, smoothstep(0.0, -0.25, d.y));
        col = mix(col, uGold, uMood * 0.6 * (1.0 - smoothstep(0.0, 0.7, h) * 0.55));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
    )
  });
  const sky = new THREE2.Mesh(new THREE2.SphereGeometry(450, 24, 14), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  scene.add(sky);
  const skyTex = skylineTexture();
  skyTex.repeat.set(1, 1);
  const skyline = new THREE2.Mesh(
    new THREE2.CylinderGeometry(400, 400, 120, 48, 1, true),
    new THREE2.MeshBasicMaterial({ map: skyTex, side: THREE2.BackSide, transparent: true, depthWrite: false, fog: true })
  );
  skyline.position.y = 50;
  skyline.frustumCulled = false;
  skyline.renderOrder = -9;
  scene.add(skyline);
  const blocks = new THREE2.Group();
  const winTex = windowsTexture();
  const rnd = /* @__PURE__ */ (() => {
    let a = 99;
    return () => (a = a * 16807 % 2147483647) / 2147483647;
  })();
  const spots = [
    // x, z, w(=d), h
    [-48, -16, 20, 38],
    [-46, 14, 16, 26],
    [-70, -2, 18, 52],
    [50, -12, 22, 44],
    [52, 12, 14, 24],
    [74, 0, 18, 58],
    [-20, -52, 26, 40],
    [14, -56, 22, 56],
    [40, -48, 18, 30],
    [-36, -60, 20, 34],
    [-86, 30, 20, 40],
    [88, 34, 20, 36]
  ];
  for (const [x, z, w, h] of spots) {
    const t = winTex.clone();
    t.needsUpdate = true;
    t.repeat.set(w / 6, h / 7);
    const m2 = new THREE2.Mesh(
      new THREE2.BoxGeometry(w, h, w * (0.8 + rnd() * 0.4)),
      new THREE2.MeshStandardMaterial({ map: t, roughness: 0.9, metalness: 0 })
    );
    m2.position.set(x, h / 2, z);
    m2.castShadow = true;
    m2.receiveShadow = true;
    blocks.add(m2);
  }
  scene.add(blocks);
  const gtex = groundTexture();
  gtex.repeat.set(120, 120);
  const ground = new THREE2.Mesh(new THREE2.PlaneGeometry(900, 900), new THREE2.MeshStandardMaterial({ map: gtex, color: "#2f3a42", roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  const padTex = groundTexture();
  padTex.repeat.set(16, 14);
  const pad = new THREE2.Mesh(new THREE2.BoxGeometry(52, 0.12, 40), new THREE2.MeshStandardMaterial({ map: padTex, color: "#5d6d76", roughness: 0.9 }));
  pad.position.set(0, 0.06, -4);
  pad.receiveShadow = true;
  scene.add(pad);
  const walkTex = groundTexture();
  walkTex.repeat.set(60, 2);
  const mkWalk = (z) => {
    const w = new THREE2.Mesh(new THREE2.BoxGeometry(160, 0.16, 4), new THREE2.MeshStandardMaterial({ map: walkTex, color: "#6f8088", roughness: 0.9 }));
    w.position.set(0, 0.08, z);
    w.receiveShadow = true;
    scene.add(w);
  };
  mkWalk(18);
  mkWalk(36);
  const rtex = roadTexture();
  const road = new THREE2.Mesh(new THREE2.PlaneGeometry(120, 14), new THREE2.MeshStandardMaterial({ map: rtex, roughness: 0.92 }));
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.02, 27);
  road.receiveShadow = true;
  scene.add(road);
  const lampXs = [-48, -24, 0, 24, 48];
  const poles = new THREE2.InstancedMesh(new THREE2.CylinderGeometry(0.1, 0.14, 7, 8), new THREE2.MeshStandardMaterial({ color: "#2b3a42", roughness: 0.7 }), lampXs.length);
  const heads = new THREE2.InstancedMesh(new THREE2.SphereGeometry(0.34, 10, 8), new THREE2.MeshBasicMaterial({ color: "#cdeff5", fog: false }), lampXs.length);
  const m4 = new THREE2.Matrix4();
  lampXs.forEach((x, i) => {
    poles.setMatrixAt(i, m4.makeTranslation(x, 3.5, 18));
    heads.setMatrixAt(i, m4.makeTranslation(x, 7.1, 18));
  });
  poles.castShadow = true;
  scene.add(poles, heads);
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
  const tmp = new THREE2.Color();
  const fog = scene.fog;
  const u = skyMat.uniforms;
  function setMood(k) {
    k = Math.max(0, Math.min(1, k));
    scene.background.copy(PAL.fogCold).lerp(PAL.fogGold, k);
    fog.color.copy(PAL.fogCold).lerp(PAL.fogGold, k);
    fog.density = L.fogDensity * (1 + 0.9 * k);
    sun.color.copy(PAL.sunCold).lerp(PAL.sunGold, k);
    sun.intensity = L.sunIntensity * (1 - 0.25 * k);
    hemi.color.copy(PAL.hemiSkyCold).lerp(PAL.hemiSkyGold, k);
    renderer2.toneMappingExposure = L.exposure * (1 - 0.08 * k);
    u.uTop.value.copy(PAL.skyTopCold).lerp(PAL.skyTopGold, k);
    u.uMid.value.copy(PAL.skyMidCold).lerp(PAL.skyMidGold, k);
    u.uHor.value.copy(PAL.skyHorCold).lerp(PAL.skyHorGold, k * 0.7);
    u.uMood.value = k;
    void tmp;
  }
  function applyTier2(t) {
    sun.castShadow = t.shadows;
    if (t.shadows && t.shadowMap !== sun.shadow.mapSize.x) {
      sun.shadow.mapSize.set(t.shadowMap, t.shadowMap);
      const sh = sun.shadow;
      if (sh.map) {
        sh.map.dispose();
        sh.map = null;
      }
    }
    playerLight.visible = t.playerLight;
    skyline.visible = t.skyline;
    blocks.visible = t.skyline;
  }
  applyTier2(tier2);
  function resize2(w, h) {
    camera.aspect = w / h;
    camera.fov = h > w ? CONFIG.camera.fovPortrait : CONFIG.camera.fovLandscape;
    camera.updateProjectionMatrix();
  }
  function follow(px, py, pz) {
    sky.position.copy(camera.position);
    skyline.position.set(camera.position.x, 50, camera.position.z);
    playerLight.position.set(px, py + 0.2, pz);
  }
  setMood(0);
  return { scene, camera, playerLight, setMood, applyTier: applyTier2, resize: resize2, follow };
}

// src/viewmodel.ts
import * as THREE3 from "three";
var ease = (t) => t * t * (3 - 2 * t);
var ViewModel = class {
  constructor() {
    __publicField(this, "scene", new THREE3.Scene());
    __publicField(this, "root", new THREE3.Group());
    __publicField(this, "tools", []);
    __publicField(this, "swingT", -1);
    __publicField(this, "pending", null);
    __publicField(this, "punchT", -1);
    __publicField(this, "holdShake", 0);
    __publicField(this, "time", 0);
    __publicField(this, "current", 0);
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
  constructor(maxCap, cap) {
    __publicField(this, "mesh");
    __publicField(this, "geo", new THREE4.InstancedBufferGeometry());
    __publicField(this, "aOrigin");
    __publicField(this, "aVel");
    __publicField(this, "aTime");
    __publicField(this, "aParams");
    __publicField(this, "mat");
    __publicField(this, "cap");
    __publicField(this, "max");
    __publicField(this, "head", 0);
    __publicField(this, "dirty", false);
    __publicField(this, "t0", performance.now());
    /** 近期发射量累计，main 取走后换算成"浑浊度"情绪 */
    __publicField(this, "level", 0);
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
  constructor(maxCap, cap) {
    __publicField(this, "mesh");
    __publicField(this, "max");
    __publicField(this, "cap");
    __publicField(this, "head", 0);
    __publicField(this, "px");
    __publicField(this, "py");
    __publicField(this, "pz");
    __publicField(this, "vx");
    __publicField(this, "vy");
    __publicField(this, "vz");
    __publicField(this, "rx");
    __publicField(this, "ry");
    __publicField(this, "rz");
    __publicField(this, "wx");
    __publicField(this, "wy");
    __publicField(this, "wz");
    __publicField(this, "sz");
    __publicField(this, "life");
    __publicField(this, "m", new THREE4.Matrix4());
    __publicField(this, "e", new THREE4.Euler());
    __publicField(this, "q", new THREE4.Quaternion());
    __publicField(this, "p", new THREE4.Vector3());
    __publicField(this, "s", new THREE4.Vector3());
    __publicField(this, "col", new THREE4.Color());
    __publicField(this, "mapTex");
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
  emit(x, y, z, n, speed = 5, size = 0.22) {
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
      this.mesh.setColorAt(k, this.col.setRGB(v, v * 0.98, v * 0.94));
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
  constructor(n = 6) {
    __publicField(this, "group", new THREE4.Group());
    __publicField(this, "items", []);
    __publicField(this, "tex", radialTexture());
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
  constructor(world, solver, cfg = DEFAULT_BRIDGE, rng2 = Math.random) {
    __publicField(this, "world", world);
    __publicField(this, "solver", solver);
    __publicField(this, "cfg", cfg);
    __publicField(this, "rng", rng2);
    __publicField(this, "eq", new RAPIER.EventQueue(true));
    /** 粒子/尘埃特效钩子：节点永久消失时调用（渲染层在这里生成碎玻璃、扬尘） */
    __publicField(this, "onDebris");
    __publicField(this, "fixed");
    __publicField(this, "nodeCol", /* @__PURE__ */ new Map());
    // 节点 → 静态碰撞体
    __publicField(this, "handleNode", /* @__PURE__ */ new Map());
    // 碰撞体句柄 → 节点
    __publicField(this, "chunks", /* @__PURE__ */ new Map());
    // 活跃动态块
    __publicField(this, "frozen", /* @__PURE__ */ new Map());
    // 已冻结成静态碎石的块
    __publicField(this, "handleChunk", /* @__PURE__ */ new Map());
    __publicField(this, "pendingFracture", /* @__PURE__ */ new Map());
    // chunkId → 本步最大接触力
    __publicField(this, "nextId", 1);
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
  step() {
    this.world.step(this.eq);
    this.eq.drainContactForceEvents((ev) => {
      this.onForce(ev.collider1(), ev.collider2(), ev.totalForceMagnitude());
    });
    for (const [id, F] of this.pendingFracture) {
      const c = this.chunks.get(id);
      if (c) this.fracture(c, F);
    }
    this.pendingFracture.clear();
    this.reclaim();
  }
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
  get activeBodies() {
    return this.chunks.size;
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
  constructor(scene, fx2, tier2, hooks2) {
    __publicField(this, "scene", scene);
    __publicField(this, "fx", fx2);
    __publicField(this, "hooks", hooks2);
    __publicField(this, "layout");
    __publicField(this, "graph");
    __publicField(this, "solver");
    __publicField(this, "world");
    __publicField(this, "bridge");
    __publicField(this, "root", new THREE5.Group());
    __publicField(this, "simTime", 0);
    __publicField(this, "lastEventTime", -99);
    __publicField(this, "times", { solver: 0, physics: 0 });
    __publicField(this, "groups", []);
    __publicField(this, "nodeGroup");
    __publicField(this, "nodeSlot");
    __publicField(this, "hidden");
    __publicField(this, "tint");
    __publicField(this, "dirty");
    __publicField(this, "columns", []);
    __publicField(this, "facadeByColumn", /* @__PURE__ */ new Map());
    __publicField(this, "charges", []);
    __publicField(this, "chargesArmed", false);
    __publicField(this, "labelCache", /* @__PURE__ */ new Map());
    __publicField(this, "textures", []);
    __publicField(this, "disposables", []);
    __publicField(this, "blockerCache", []);
    __publicField(this, "goneCause", "debris");
    __publicField(this, "dustScale", 1);
    __publicField(this, "dmgLoss");
    // 每帧临时对象（避免 GC）
    __publicField(this, "m4", new THREE5.Matrix4());
    __publicField(this, "q", new THREE5.Quaternion());
    __publicField(this, "v3", new THREE5.Vector3());
    __publicField(this, "v3b", new THREE5.Vector3());
    __publicField(this, "col", new THREE5.Color());
    // 渲染态
    __publicField(this, "xray", false);
    __publicField(this, "hover", -1);
    __publicField(this, "colorT", 0);
    __publicField(this, "time", 0);
    __publicField(this, "trickleT", 0);
    __publicField(this, "sleepDone", /* @__PURE__ */ new Set());
    __publicField(this, "prevSpeed", /* @__PURE__ */ new Map());
    __publicField(this, "lastImpact", /* @__PURE__ */ new Map());
    __publicField(this, "awake", 0);
    __publicField(this, "shaking", /* @__PURE__ */ new Set());
    __publicField(this, "shakeTmp", /* @__PURE__ */ new Set());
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
    this.world.createCollider(RAPIER2.ColliderDesc.cuboid(300, 1, 300).setTranslation(0, -1, 0).setFriction(0.9));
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
    const concrete = concreteTexture(256), brick = brickTexture(256);
    this.textures.push(concrete, brick);
    const matConcrete = new THREE5.MeshStandardMaterial({ map: concrete, roughness: 0.92, metalness: 0 });
    const matBrick = new THREE5.MeshStandardMaterial({ map: brick, roughness: 0.95, metalness: 0 });
    const xrayCol = new THREE5.MeshBasicMaterial({ color: 16777215 });
    const xraySlab = new THREE5.MeshBasicMaterial({ color: "#3a93a8", wireframe: true, transparent: true, opacity: 0.2, depthWrite: false });
    const xrayWall = new THREE5.MeshBasicMaterial({ color: "#c9a45e", wireframe: true, transparent: true, opacity: 0.1, depthWrite: false });
    this.disposables.push(matConcrete, matBrick, xrayCol, xraySlab, xrayWall);
    const byKey = /* @__PURE__ */ new Map();
    for (let i = 0; i < n; i++) {
      const key = `${g.kind[i]}:${Math.round(g.half[3 * i] * 100)}:${Math.round(g.half[3 * i + 1] * 100)}:${Math.round(g.half[3 * i + 2] * 100)}`;
      (byKey.get(key) ?? byKey.set(key, []).get(key)).push(i);
      this.tint[i] = 0.9 + i * 2654435761 % 1e3 / 1e3 * 0.18;
    }
    for (const nodes of byKey.values()) {
      const i0 = nodes[0], kind = g.kind[i0];
      const geo = boxGeo(g.half[3 * i0] * 2, g.half[3 * i0 + 1] * 2, g.half[3 * i0 + 2] * 2);
      const normal = kind === 5 /* Facade */ ? matBrick : matConcrete;
      const xray2 = kind === 0 /* Column */ ? xrayCol : kind === 5 /* Facade */ ? xrayWall : xraySlab;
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
    if (this.xray && g.kind[i] === 0 /* Column */) {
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
      if (this.xray && G2.kind !== 0 /* Column */ && !all) continue;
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
  aliveBlockers() {
    const g = this.graph, out = this.blockerCache;
    out.length = 0;
    for (const b of this.layout.blockers) {
      for (const n of b.nodes) if (g.state[n] <= 1 /* Overloaded */) {
        out.push(b);
        break;
      }
    }
    return out;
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
    this.world.free();
  }
};

// src/player.ts
var Player = class {
  constructor() {
    __publicField(this, "x", 0);
    __publicField(this, "z", CONFIG.player.spawnZ);
    __publicField(this, "y", CONFIG.player.eye);
    __publicField(this, "yaw", 0);
    __publicField(this, "pitch", 0);
    __publicField(this, "vx", 0);
    __publicField(this, "vz", 0);
    /** 行走相位与速度，给视角晃动和手持模型用 */
    __publicField(this, "walkPhase", 0);
    __publicField(this, "speed", 0);
  }
  reset() {
    this.x = 0;
    this.z = CONFIG.player.spawnZ;
    this.yaw = 0;
    this.pitch = 0;
    this.vx = this.vz = 0;
    this.speed = 0;
  }
  look(dx, dy) {
    this.yaw -= dx;
    this.pitch = Math.max(-CONFIG.input.pitchLimit, Math.min(CONFIG.input.pitchLimit, this.pitch - dy));
  }
  update(dt, mx, my, sprint, blockers) {
    const P = CONFIG.player;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const wantSpeed = sprint ? P.sprint : P.walk;
    const len = Math.hypot(mx, my);
    const k = len > 1 ? 1 / len : 1;
    const tx = (mx * cy - my * sy) * k * wantSpeed;
    const tz = (-mx * sy - my * cy) * k * wantSpeed;
    const a = Math.min(1, P.accel * dt);
    this.vx += (tx - this.vx) * a;
    this.vz += (tz - this.vz) * a;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    const r = P.radius;
    for (let it = 0; it < 3; it++) for (const b of blockers) {
      const cx = Math.max(b.minX, Math.min(this.x, b.maxX)), cz = Math.max(b.minZ, Math.min(this.z, b.maxZ));
      let dx = this.x - cx, dz = this.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2), push = (r - d) / d;
        this.x += dx * push;
        this.z += dz * push;
      } else {
        const l = this.x - b.minX, rr = b.maxX - this.x, t = this.z - b.minZ, bt = b.maxZ - this.z;
        const m = Math.min(l, rr, t, bt);
        if (m === l) this.x = b.minX - r;
        else if (m === rr) this.x = b.maxX + r;
        else if (m === t) this.z = b.minZ - r;
        else this.z = b.maxZ + r;
      }
      dx = 0;
      dz = 0;
    }
    const B = P.bounds;
    this.x = Math.max(-B, Math.min(B, this.x));
    this.z = Math.max(-B, Math.min(B, this.z));
    this.speed = Math.hypot(this.vx, this.vz);
    this.walkPhase += this.speed * dt * 2.1;
  }
  /** 视角晃动后的眼睛高度 */
  eyeY() {
    return this.y + Math.sin(this.walkPhase * 2) * 0.035 * Math.min(1, this.speed / 3);
  }
};

// src/input.ts
var Input = class {
  constructor(canvas, layer, joy, hooks2) {
    __publicField(this, "canvas", canvas);
    __publicField(this, "layer", layer);
    __publicField(this, "joy", joy);
    __publicField(this, "hooks", hooks2);
    __publicField(this, "mode");
    /** 移动向量：x 右为正，y 前为正，长度 0..1 */
    __publicField(this, "move", { x: 0, y: 0 });
    __publicField(this, "sprint", false);
    /** 鼠标左键/空格按住（锤可连击） */
    __publicField(this, "useHeld", false);
    __publicField(this, "locked", false);
    __publicField(this, "keys", /* @__PURE__ */ new Set());
    __publicField(this, "lookX", 0);
    __publicField(this, "lookY", 0);
    __publicField(this, "joyId", -1);
    __publicField(this, "joyOx", 0);
    __publicField(this, "joyOy", 0);
    __publicField(this, "lookId", -1);
    __publicField(this, "lastX", 0);
    __publicField(this, "lastY", 0);
    /* 外壳在竖屏时把整个画面旋转 90°（默认横屏，用户自然把手机横过来）；
       触摸的原始坐标是竖屏坐标系，这里统一换算回画面坐标系。
       是否旋转只认外壳脚本开关的 html.rot，避免 CSS 与输入各判一次、偶尔不一致。 */
    __publicField(this, "lastRot", document.documentElement.classList.contains("rot"));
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
    __publicField(this, "cb", cb);
    /** 触摸"使用"大按钮是否按住（和鼠标左键并列，main 里取或） */
    __publicField(this, "useHeld", false);
    __publicField(this, "toastEl", $("toast"));
    __publicField(this, "toastTimer", 0);
    __publicField(this, "statsEl", $("stats"));
    __publicField(this, "statsText", $("stats-text"));
    __publicField(this, "lastStats", 0);
    __publicField(this, "holdRaf", 0);
    __publicField(this, "holdStart", 0);
    __publicField(this, "holding", false);
    __publicField(this, "tools", [$("tool-0"), $("tool-1")]);
    __publicField(this, "boom", $("tool-boom"));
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
  constructor() {
    __publicField(this, "ring", new Float32Array(CONFIG.perf.window));
    __publicField(this, "head", 0);
    __publicField(this, "count", 0);
    /** 各阶段 CPU 耗时（毫秒，指数滑动平均） */
    __publicField(this, "stage", { input: 0, solver: 0, physics: 0, sync: 0, render: 0, cpu: 0 });
    __publicField(this, "cpuMax", 0);
    __publicField(this, "cFrames", []);
    __publicField(this, "cPhys", []);
    __publicField(this, "collapseActive", false);
    __publicField(this, "cStart", 0);
    __publicField(this, "cPeak", 0);
    __publicField(this, "cTierChanged", false);
    __publicField(this, "lastCollapse", null);
  }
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
var aimO = new THREE6.Vector3();
var aimD = new THREE6.Vector3();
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
function newGame() {
  building = new Building(kit.scene, fx, tier, hooks);
  player.reset();
  setXray(false);
  setTool(0);
  mood = moodShown = shake = 0;
  simAcc = 0;
  kit.setMood(0);
  perf.collapseActive = false;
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
    player.update(dt, input.move.x, input.move.y, input.sprint, building.aliveBlockers());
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
  renderer = new THREE6.WebGLRenderer({ canvas, antialias: tier.antialias, powerPreference: "high-performance", alpha: false, stencil: false });
  renderer.info.autoReset = false;
  renderer.autoClear = false;
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    ui.fatal("\u56FE\u5F62\u4E0A\u4E0B\u6587\u4E22\u5931\uFF08\u591A\u534A\u662F\u5185\u5B58\u4E0D\u8DB3\uFF09\u3002\u8BF7\u5237\u65B0\u9875\u9762\uFF1B\u5728\u624B\u673A\u4E0A\u53EF\u5148\u628A\u753B\u8D28\u964D\u5230\u300C\u4F4E\u300D\u3002");
  });
  const foot = buildLayout().footprint;
  kit = createSceneKit(renderer, tier, foot);
  vm = new ViewModel();
  const maxT = CONFIG.tiers.high;
  fx = { dust: new DustSystem(maxT.dust, tier.dust), bits: new Bits(maxT.bits, tier.bits), flash: new Flashes() };
  kit.scene.add(fx.dust.mesh, fx.bits.mesh, fx.flash.group);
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
  ui.setLoading(null);
  ui.showStart(true);
  requestAnimationFrame(frame);
}
boot().catch((e) => {
  console.error(e);
  if (ui) ui.fatal(`\u542F\u52A8\u5931\u8D25\uFF1A${String(e && e.stack ? e.stack : e)}`);
  else document.body.textContent = `\u542F\u52A8\u5931\u8D25\uFF1A${String(e)}`;
});
