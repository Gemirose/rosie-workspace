// Rubik's Cube solver for make.fun's rubiks-cube-solver-01 (program/v2, node22).
//
// Reads every /input/<id>/cube.txt (54 facelets, Kociemba order U,R,F,D,L,B) and writes
// /output/<id>/solution.txt with a space-separated move string in the half-turn metric.
//
// Method: Herbert Kociemba's two-phase algorithm (phase 1 drives twist/flip/slice into
// the G1 subgroup, phase 2 finishes inside G1), run over three axis orientations and
// the inverse cube. The seed is a fast three-axis two-phase solve. The improvement
// pass is an integrated sandwich search: for premove sequences B (length 0..3, no
// G1-leading premove) and each of the six axis/inverse variants, positions B*C that
// share the same raw phase-1 coordinate (twist, flip, slice) are grouped - group
// members differ only by a G1 element, so one phase-1 search yields every member's
// endpoint - and all endpoints feed one shared best-first pool. Phase-1 pruning uses
// the maximum of three exact projection tables (slice+flip, slice+twist, and the joint
// twist+flip table), sharpened at group roots by lazily computed exact phase-1
// distances (proved values cached; budget-cut refinements are never cached as
// failures). Phase-2 attempts use a small probe budget plus an exact radius-7
// meet-in-the-middle database that solves or exhaustively rejects most endpoints in
// one lookup; budget-cut endpoints are retried from a rescue queue with escalating
// budgets, and exhaustively disproved endpoints are cached and never re-proved.
// Every candidate is verified against the original cube before it is kept. All work
// is bounded by one global deterministic equivalent-work budget for the whole set
// (phase-1 nodes, phase-2 nodes, refinement transitions and endpoint work charged
// at fixed calibrated weights), never by the clock, so two runs on the same input
// are byte-identical.
// Rubik's Cube solver for make.fun's rubiks-cube-solver-01 (program/v2, node22).
//
// Reads every /input/<id>/cube.txt (54 facelets, Kociemba order U,R,F,D,L,B) and writes
// /output/<id>/solution.txt with a space-separated move string in the half-turn metric.
//
// Method: Herbert Kociemba's two-phase algorithm, implemented here from the published
// algorithm description. Phase 1 drives (corner twist, edge flip, slice position) to the
// G1 subgroup; phase 2 then solves (corner permutation, UD-edge permutation, slice-edge
// permutation) with the ten G1-preserving moves. All pruning tables are built at start-up
// by breadth-first search over the coordinate projections.
//
// Unlike a first-solution solver, the search keeps enumerating phase-1 solutions (in
// increasing phase-1 depth) and scores each with an optimal phase-2 search, keeping the
// shortest total. The work is bounded by fixed node budgets, never by the clock, so two
// runs on the same input produce byte-identical output.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// ---------------------------------------------------------------- cubie cube model
// Corners: URF UFL ULB UBR DFR DLF DBL DRB. Edges: UR UF UL UB DR DF DL DB FR FL BL BR.
// A move number is face * 3 + power, faces in the order U R F D L B, power 0 = clockwise
// quarter, 1 = half, 2 = counter-clockwise quarter (each counts once, half-turn metric).
const FACE_BASIC = [
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, // U
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, // R
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] }, // F
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, // D
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, // L
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] }, // B
];

function multiply(a, b, out) {
  // out = a * b (apply a, then b), cubie-wise.
  for (let i = 0; i < 8; i++) {
    out.cp[i] = a.cp[b.cp[i]];
    out.co[i] = (a.co[b.cp[i]] + b.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    out.ep[i] = a.ep[b.ep[i]];
    out.eo[i] = (a.eo[b.ep[i]] + b.eo[i]) % 2;
  }
  return out;
}

function identityCube() {
  return {
    cp: [0, 1, 2, 3, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  };
}

const MOVE_CUBE = [];
{
  const tmp = identityCube();
  for (let face = 0; face < 6; face++) {
    let cur = identityCube();
    for (let power = 0; power < 3; power++) {
      cur = multiply(cur, FACE_BASIC[face], identityCube());
      MOVE_CUBE.push({ cp: cur.cp.slice(), co: cur.co.slice(), ep: cur.ep.slice(), eo: cur.eo.slice() });
    }
  }
  void tmp;
}

// Facelet layout (Kociemba): face f occupies letters 9f..9f+8, row by row from outside.
const F = (faceIdx, n) => 9 * faceIdx + n - 1; // n is 1-based
const CORNER_FACELET = [
  [F(0, 9), F(1, 1), F(2, 3)], [F(0, 7), F(2, 1), F(4, 3)],
  [F(0, 1), F(4, 1), F(5, 3)], [F(0, 3), F(5, 1), F(1, 3)],
  [F(3, 3), F(2, 9), F(1, 7)], [F(3, 1), F(4, 9), F(2, 7)],
  [F(3, 7), F(5, 9), F(4, 7)], [F(3, 9), F(1, 9), F(5, 7)],
];
const EDGE_FACELET = [
  [F(0, 6), F(1, 2)], [F(0, 8), F(2, 2)], [F(0, 4), F(4, 2)], [F(0, 2), F(5, 2)],
  [F(3, 6), F(1, 8)], [F(3, 2), F(2, 8)], [F(3, 4), F(4, 8)], [F(3, 8), F(5, 8)],
  [F(2, 6), F(1, 4)], [F(2, 4), F(4, 6)], [F(5, 6), F(4, 4)], [F(5, 4), F(1, 6)],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];
const FACE_LETTERS = 'URFDLB';

function fromFacelets(s) {
  if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
  const c = identityCube();
  for (let i = 0; i < 8; i++) {
    let ori = 0;
    while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
    if (ori === 3) return null;
    const want = s[CORNER_FACELET[i][ori]] + s[CORNER_FACELET[i][(ori + 1) % 3]] + s[CORNER_FACELET[i][(ori + 2) % 3]];
    const j = CORNER_COLOR.indexOf(want);
    if (j < 0) return null;
    c.cp[i] = j;
    c.co[i] = ori;
  }
  for (let i = 0; i < 12; i++) {
    const a = s[EDGE_FACELET[i][0]], b = s[EDGE_FACELET[i][1]];
    let j = EDGE_COLOR.indexOf(a + b), o = 0;
    if (j < 0) { j = EDGE_COLOR.indexOf(b + a); o = 1; }
    if (j < 0) return null;
    c.ep[i] = j;
    c.eo[i] = o;
  }
  return c;
}

// ---------------------------------------------------------------- coordinates
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320, 362880, 3628800, 39916800, 479001600];
const Cnk = (n, k) => (k < 0 || k > n ? 0 : FACT[n] / (FACT[k] * FACT[n - k]));

function getTwist(c) { let t = 0; for (let i = 0; i < 7; i++) t = 3 * t + c.co[i]; return t; }
function setTwist(c, t) {
  let sum = 0;
  for (let i = 6; i >= 0; i--) { c.co[i] = t % 3; sum += c.co[i]; t = (t / 3) | 0; }
  c.co[7] = (3 - (sum % 3)) % 3;
}
function getFlip(c) { let f = 0; for (let i = 0; i < 11; i++) f = 2 * f + c.eo[i]; return f; }
function setFlip(c, f) {
  let sum = 0;
  for (let i = 10; i >= 0; i--) { c.eo[i] = f % 2; sum += c.eo[i]; f = (f / 2) | 0; }
  c.eo[11] = (2 - (sum % 2)) % 2;
}
// Slice coordinate: rank of the set of positions holding the four slice edges (FR FL BL BR).
function getSlice(c) {
  const pos = [];
  for (let i = 0; i < 12; i++) if (c.ep[i] >= 8) pos.push(i);
  return Cnk(pos[0], 1) + Cnk(pos[1], 2) + Cnk(pos[2], 3) + Cnk(pos[3], 4);
}
function setSlice(c, rank) {
  const pos = [0, 0, 0, 0];
  let r = rank;
  for (let k = 4; k >= 1; k--) {
    let p = 11;
    while (Cnk(p, k) > r) p--;
    pos[k - 1] = p;
    r -= Cnk(p, k);
  }
  const inSlice = new Array(12).fill(false);
  for (const p of pos) inSlice[p] = true;
  let s = 8, o = 0;
  for (let i = 0; i < 12; i++) c.ep[i] = inSlice[i] ? s++ : o++;
}
function permRank(p) { // rank of a permutation of 0..n-1 given as an array
  const n = p.length;
  let rank = 0;
  for (let i = 0; i < n; i++) {
    let smaller = 0;
    for (let j = i + 1; j < n; j++) if (p[j] < p[i]) smaller++;
    rank += smaller * FACT[n - 1 - i];
  }
  return rank;
}
function setPerm(p, rank) { // inverse of permRank, writes into array p of length n
  const n = p.length;
  const used = new Array(n).fill(false);
  let r = rank;
  for (let i = 0; i < n; i++) {
    const f = FACT[n - 1 - i];
    let idx = (r / f) | 0;
    r -= idx * f;
    let v = -1;
    while (idx >= 0) { v++; if (!used[v]) idx--; }
    used[v] = true;
    p[i] = v;
  }
}
const getCornerPerm = (c) => permRank(c.cp);
const getEdgePerm = (c) => permRank(c.ep.slice(0, 8)); // the eight UD edges, in phase 2
const getSlicePerm = (c) => permRank(c.ep.slice(8, 12).map((x) => x - 8));

const SLICE_GOAL = getSlice(identityCube()); // 494: slice edges on slice positions

// ---------------------------------------------------------------- move & pruning tables
const N_TWIST = 2187, N_FLIP = 2048, N_SLICE = 495, N_PERM8 = 40320, N_PERM4 = 24;
let twistMove, flipMove, sliceMove, cornerMove, edgeMove, slicePermMove;
let pruneSliceFlip, pruneSliceTwist, pruneSlicePermCorner, pruneSlicePermEdge;

function buildCoordMove(size, setCoord, getCoord) {
  const table = new Int32Array(size * 18);
  const rep = identityCube();
  const after = identityCube();
  for (let v = 0; v < size; v++) {
    const base = identityCube();
    setCoord(base, v);
    for (let m = 0; m < 18; m++) {
      multiply(base, MOVE_CUBE[m], after);
      table[v * 18 + m] = getCoord(after);
    }
    void rep;
  }
  return table;
}

function buildPrune(size, start, transitions) {
  // Breadth-first distances from `start`; transitions(i, push) calls push(j) for each neighbour.
  const dist = new Int8Array(size).fill(-1);
  const queue = new Int32Array(size);
  let head = 0, tail = 0;
  dist[start] = 0;
  queue[tail++] = start;
  while (head < tail) {
    const cur = queue[head++];
    const d = dist[cur] + 1;
    transitions(cur, (nxt) => {
      if (dist[nxt] === -1) { dist[nxt] = d; queue[tail++] = nxt; }
    });
  }
  return dist;
}

function initTables() {
  twistMove = buildCoordMove(N_TWIST, (c, v) => setTwist(c, v), getTwist);
  flipMove = buildCoordMove(N_FLIP, (c, v) => setFlip(c, v), getFlip);
  sliceMove = buildCoordMove(N_SLICE, (c, v) => setSlice(c, v), getSlice);
  cornerMove = buildCoordMove(N_PERM8, (c, v) => setPerm(c.cp, v), getCornerPerm);
  edgeMove = buildCoordMove(N_PERM8, (c, v) => { const p = perm8Of(v); for (let i = 0; i < 8; i++) c.ep[i] = p[i]; }, getEdgePerm);
  slicePermMove = buildCoordMove(N_PERM4, (c, v) => { const p = [0, 1, 2, 3]; setPerm(p, v); for (let i = 0; i < 4; i++) c.ep[8 + i] = p[i] + 8; }, getSlicePerm);

  pruneSliceFlip = buildPrune(N_SLICE * N_FLIP, SLICE_GOAL * N_FLIP + 0, (cur, push) => {
    const s = (cur / N_FLIP) | 0, f = cur % N_FLIP;
    for (let m = 0; m < 18; m++) push(sliceMove[s * 18 + m] * N_FLIP + flipMove[f * 18 + m]);
  });
  pruneSliceTwist = buildPrune(N_SLICE * N_TWIST, SLICE_GOAL * N_TWIST + 0, (cur, push) => {
    const s = (cur / N_TWIST) | 0, t = cur % N_TWIST;
    for (let m = 0; m < 18; m++) push(sliceMove[s * 18 + m] * N_TWIST + twistMove[t * 18 + m]);
  });
  const P2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16]; // U U2 U' D D2 D' R2 F2 L2 B2
  pruneSlicePermCorner = buildPrune(N_PERM4 * N_PERM8, 0, (cur, push) => {
    const sp = (cur / N_PERM8) | 0, cp = cur % N_PERM8;
    for (const m of P2) push(slicePermMove[sp * 18 + m] * N_PERM8 + cornerMove[cp * 18 + m]);
  });
  pruneSlicePermEdge = buildPrune(N_PERM4 * N_PERM8, 0, (cur, push) => {
    const sp = (cur / N_PERM8) | 0, ep = cur % N_PERM8;
    for (const m of P2) push(slicePermMove[sp * 18 + m] * N_PERM8 + edgeMove[ep * 18 + m]);
  });
}
function perm8Of(v) { const p = [0, 1, 2, 3, 4, 5, 6, 7]; setPerm(p, v); return p; }

// ---------------------------------------------------------------- search
const P2_MOVES = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16]; // U U2 U' R2 F2 D D2 D' L2 B2
const MOVE_NAME = [];
for (let f = 0; f < 6; f++) for (let p = 0; p < 3; p++) MOVE_NAME.push(FACE_LETTERS[f] + ['', '2', "'"][p]);

// Deterministic work budgets (node counts, never the clock).
const PHASE1_NODE_BUDGET = 15_000_000;
const PHASE2_NODE_BUDGET = 1_500_000; // per phase-2 search
const MAX_PHASE1_SOLUTIONS = 4000; // phase-1 candidates collected per solve
// Global per-cube work budget shared by every orientation attempt (node counts only,
// never the clock, so output stays deterministic). Set by solve() before searching.
const WORK = { n: 0, cap: Infinity };

function phase2Heuristic(cp, ep, sp) {
  return Math.max(pruneSlicePermCorner[sp * N_PERM8 + cp], pruneSlicePermEdge[sp * N_PERM8 + ep]);
}

// Iterative-deepening search for a shortest phase-2 solution of the G1 cube `cube`
// with length at most `limit`. Returns the move list, or null. Budgeted by nodes.
function solvePhase2(cube, limit, p2Budget = PHASE2_NODE_BUDGET) {
  const cp0 = getCornerPerm(cube), ep0 = getEdgePerm(cube), sp0 = getSlicePerm(cube);
  const h0 = phase2Heuristic(cp0, ep0, sp0);
  let nodes = 0;
  function dfs(cp, ep, sp, remaining, lastFace) {
    if (++WORK.n > WORK.cap) return null;
    if (nodes++ > p2Budget) return null;
    const h = phase2Heuristic(cp, ep, sp);
    if (h > remaining) return null;
    if (h === 0) return []; // all three coordinates solved: the cube is solved
    if (remaining === 0) return null;
    for (const m of P2_MOVES) {
      const face = (m / 3) | 0;
      if (face === lastFace || face + 3 === lastFace) continue;
      const r = dfs(cornerMove[cp * 18 + m], edgeMove[ep * 18 + m], slicePermMove[sp * 18 + m], remaining - 1, face);
      if (r !== null) return [m, ...r];
    }
    return null;
  }
  for (let depth = h0; depth <= limit; depth++) {
    nodes = 0;
    const r = dfs(cp0, ep0, sp0, depth, -1);
    if (r !== null) return r;
    if (nodes > p2Budget) break;
  }
  return null;
}

// Two-phase solve of one cube (no inverse trick): enumerate phase-1 solutions by
// increasing depth, collect them with their phase-2 lower bounds, then evaluate the
// most promising candidates first with an optimal phase-2 search, keeping the
// shortest total. Returns a move-number list, or null when nothing was found.
const FULL_BUDGETS = { p1: PHASE1_NODE_BUDGET, p2: PHASE2_NODE_BUDGET, cand: MAX_PHASE1_SOLUTIONS };
const SLIM_BUDGETS = { p1: 6_000_000, p2: 700_000, cand: 1500 };
function solveTwoPhase(cube, maxLen = 22, budgets = FULL_BUDGETS) {
  const twist0 = getTwist(cube), flip0 = getFlip(cube), slice0 = getSlice(cube);
  if (twist0 === 0 && flip0 === 0 && slice0 === SLICE_GOAL &&
      getCornerPerm(cube) === 0 && getEdgePerm(cube) === 0 && getSlicePerm(cube) === 0) return [];
  const h1 = Math.max(pruneSliceFlip[slice0 * N_FLIP + flip0], pruneSliceTwist[slice0 * N_TWIST + twist0]);
  if (h1 === 0) {
    // Already in G1: a single optimal phase-2 search is the whole answer.
    const r = solvePhase2(cube, maxLen, budgets.p2);
    return r !== null && r.length <= maxLen ? r : null;
  }
  let nodes = 0;
  const path = [];
  const seen = new Set();
  const candidates = []; // {moves, lb} with lb = moves.length + phase-2 lower bound

  function onPhase1Solution() {
    const key = path.join(',');
    if (seen.has(key)) return;
    seen.add(key);
    let cur = { cp: cube.cp.slice(), co: cube.co.slice(), ep: cube.ep.slice(), eo: cube.eo.slice() };
    for (const m of path) cur = multiply(cur, MOVE_CUBE[m], identityCube());
    const lb2 = phase2Heuristic(getCornerPerm(cur), getEdgePerm(cur), getSlicePerm(cur));
    candidates.push({ moves: [...path], cube: cur, lb: path.length + lb2 });
  }

  function dfs1(twist, flip, slice, remaining, lastFace) {
    if (++WORK.n > WORK.cap) return;
    if (nodes++ > budgets.p1 || candidates.length >= budgets.cand) return;
    const h = Math.max(pruneSliceFlip[slice * N_FLIP + flip], pruneSliceTwist[slice * N_TWIST + twist]);
    if (h > remaining) return;
    if (h === 0) { onPhase1Solution(); return; }
    if (remaining === 0) return;
    for (let face = 0; face < 6; face++) {
      if (face === lastFace || face + 3 === lastFace) continue;
      for (let power = 0; power < 3; power++) {
        const m = face * 3 + power;
        path.push(m);
        dfs1(twistMove[twist * 18 + m], flipMove[flip * 18 + m], sliceMove[slice * 18 + m], remaining - 1, face);
        path.pop();
        if (nodes > budgets.p1 || candidates.length >= budgets.cand) return;
      }
    }
  }

  // Enumerate phase-1 solutions depth by depth. A deeper phase 1 can still win if its
  // phase 2 is short enough, so keep going while depth + 0 could beat the best bound
  // seen among candidates (or 22, the baseline's cap, while nothing is known).
  let bound = maxLen;
  for (let d1 = h1; d1 <= Math.min(14, bound); d1++) {
    dfs1(twist0, flip0, slice0, d1, -1);
    for (const c of candidates) if (c.lb < bound) bound = c.lb;
    if (nodes > budgets.p1 || candidates.length >= budgets.cand) break;
    if (WORK.n > WORK.cap) break;
  }
  candidates.sort((a, b) => a.lb - b.lb || a.moves.length - b.moves.length);
  let best = null;
  let bestLen = maxLen + 1;
  for (const cand of candidates) {
    if (cand.lb >= bestLen) break; // sorted: nothing later can improve
    const sol2 = solvePhase2(cand.cube, bestLen - cand.moves.length - 1, budgets.p2);
    if (sol2 !== null && cand.moves.length + sol2.length < bestLen) {
      bestLen = cand.moves.length + sol2.length;
      best = [...cand.moves, ...sol2];
    }
  }
  return best;
}

// The inverse cube: solving it and inverting the solution solves the original, and
// the two-phase totals of a cube and its inverse usually differ by a move or two.
function inverseCube(c) {
  const inv = identityCube();
  const cpInv = new Array(8), epInv = new Array(12);
  for (let i = 0; i < 8; i++) cpInv[c.cp[i]] = i;
  for (let i = 0; i < 12; i++) epInv[c.ep[i]] = i;
  for (let i = 0; i < 8; i++) { inv.cp[i] = cpInv[i]; inv.co[i] = (3 - c.co[cpInv[i]]) % 3; }
  for (let i = 0; i < 12; i++) { inv.ep[i] = epInv[i]; inv.eo[i] = c.eo[epInv[i]]; }
  return inv;
}
const invertMove = (m) => ((m / 3) | 0) * 3 + (m % 3 === 1 ? 1 : 2 - (m % 3));

function solveAxis(cube, maxLen, budgets) {
  const direct = solveTwoPhase(cube, maxLen, budgets);
  const invMax = direct === null ? maxLen : Math.min(maxLen, direct.length - 1);
  const invSol = invMax >= 12 ? solveTwoPhase(inverseCube(cube), invMax, budgets) : null;
  let viaInverse = null;
  if (invSol !== null) viaInverse = invSol.slice().reverse().map(invertMove);
  if (direct !== null && viaInverse !== null) return viaInverse.length < direct.length ? viaInverse : direct;
  return direct ?? viaInverse;
}

// Whole-cube rotations used to re-aim the two-phase subgroup (G1 is defined w.r.t.
// the U/D axis; aiming it at the R/L or F/B axis gives genuinely different phase-1 /
// phase-2 splits, and the shortest of the three axes wins). A rotation is a cubie
// cube A; the conjugated cube s' = A^-1 * s * A has the same optimal length, and a
// solution m' of s' maps back to a solution of s by conjugating each move:
// A * m' * A^-1 is again one of the 18 moves (AXIS_CONJ). Built from 3D facelet
// coordinates at start-up and verified by construction (A^4 = identity).
function faceletCoord(idx) {
  const f = (idx / 9) | 0, n = idx % 9, r = (n / 3) | 0, c = n % 3;
  switch (f) {
    case 0: return [c - 1, 1, r - 1, 0, 1, 0];
    case 1: return [1, 1 - r, 1 - c, 1, 0, 0];
    case 2: return [c - 1, 1 - r, 1, 0, 0, 1];
    case 3: return [c - 1, -1, 1 - r, 0, -1, 0];
    case 4: return [-1, 1 - r, c - 1, -1, 0, 0];
    default: return [1 - c, 1 - r, -1, 0, 0, -1];
  }
}
const AXIS_ROT = [
  (v) => v,                        // U/D axis (identity)
  ([x, y, z]) => [y, -x, z],       // U -> R: aim G1 at the R/L axis
  ([x, y, z]) => [x, -z, y],       // U -> F: aim G1 at the F/B axis
];
let AXIS_A = [], AXIS_AINV = [], AXIS_CONJ = [];
function initAxes() {
  const byKey = new Map();
  for (let i = 0; i < 54; i++) byKey.set(faceletCoord(i).join(','), i);
  const solvedStr = 'U'.repeat(9) + 'R'.repeat(9) + 'F'.repeat(9) + 'D'.repeat(9) + 'L'.repeat(9) + 'B'.repeat(9);
  const eq = (a, b) => a.cp.every((v, i) => v === b.cp[i]) && a.co.every((v, i) => v === b.co[i]) &&
    a.ep.every((v, i) => v === b.ep[i]) && a.eo.every((v, i) => v === b.eo[i]);
  for (const rot of AXIS_ROT) {
    const out = new Array(54);
    for (let i = 0; i < 54; i++) {
      const [x, y, z, nx, ny, nz] = faceletCoord(i);
      const j = byKey.get([...rot([x, y, z]), ...rot([nx, ny, nz])].join(','));
      out[j] = solvedStr[i];
    }
    const A = fromFacelets(out.join(''));
    const Ainv = inverseCube(A);
    const conj = [];
    for (let m = 0; m < 18; m++) {
      const cm = multiply(multiply(A, MOVE_CUBE[m], identityCube()), Ainv, identityCube());
      let found = -1;
      for (let k = 0; k < 18; k++) if (eq(cm, MOVE_CUBE[k])) { found = k; break; }
      conj.push(found);
    }
    AXIS_A.push(A); AXIS_AINV.push(Ainv); AXIS_CONJ.push(conj);
  }
}

// Per-cube global node budget across all axes. The first axis runs with v1's full
// per-search budgets, so v2 is never worse than v1; later axes only search for
// strictly shorter totals and stop when the budget is spent.
const PER_CUBE_NODE_CAP = 55_000_000;

function solve(cube) {
  WORK.n = 0;
  WORK.cap = PER_CUBE_NODE_CAP;
  let best = null;
  for (let axis = 0; axis < 3; axis++) {
    const maxLen = best === null ? 22 : best.length - 1;
    if (maxLen < 14) break;
    let target = cube;
    if (axis > 0) target = multiply(multiply(AXIS_AINV[axis], cube, identityCube()), AXIS_A[axis], identityCube());
    const sol = solveAxis(target, maxLen, axis === 0 ? FULL_BUDGETS : SLIM_BUDGETS);
    if (sol !== null) {
      const mapped = axis === 0 ? sol : sol.map((m) => AXIS_CONJ[axis][m]);
      if (best === null || mapped.length < best.length) best = mapped;
    }
    if (best !== null && best.length <= 14) break;
    if (WORK.n > WORK.cap) break;
  }
  if (process.env.MAKEFUN_DEBUG) console.error('nodes', WORK.n, 'len', best === null ? -1 : best.length);
  return best ?? [];
}


const TABS = () => ({
  twistMove, flipMove, sliceMove, cornerMove, edgeMove, slicePermMove,
  pruneSliceFlip, pruneSliceTwist, pruneSlicePermCorner, pruneSlicePermEdge,
  N_TWIST, N_FLIP, N_SLICE, N_PERM8, N_PERM4, P2_MOVES,
});

// ---------------------------------------------------------------- sandwich engine helpers
// Sandwich improvement engine, implemented per GPT_ROUND2.md.
// Convention (verified in step0): right multiplication, chronological application.
// For premove sequence B with group element Bg, solve P = Bg * Cv; if S solves P,
// then candidate = S ++ B solves Cv. Variants: 3 axis conjugations x {normal,
// inverse}; solutions are mapped back to the original frame, simplified, and
// ALWAYS verified against the original cube before being accepted.

const cloneCube = (c) => ({ cp: c.cp.slice(), co: c.co.slice(), ep: c.ep.slice(), eo: c.eo.slice() });
function applySeq(cube, seq) {
  let cur = cloneCube(cube);
  for (const m of seq) cur = multiply(cur, MOVE_CUBE[m], identityCube());
  return cur;
}
const isSolvedCube = (c) =>
  c.cp.every((v, i) => v === i) && c.co.every((v) => v === 0) &&
  c.ep.every((v, i) => v === i) && c.eo.every((v) => v === 0);
const seqToCube = (seq) => applySeq(identityCube(), seq);

function invertSequence(seq) {
  return seq.slice().reverse().map(invertMove);
}

// Merge same-face neighbours (powers add mod 4) and canonicalise commuting
// opposite-face pairs into increasing face order (U D U' -> D). Preserves the
// group element exactly; only ever shortens or keeps the length.
function simplifySequence(seq) {
  let s = seq.slice();
  for (;;) {
    let changed = false;
    const out = [];
    for (const m of s) {
      const f = (m / 3) | 0;
      if (out.length) {
        const pm = out[out.length - 1];
        if (((pm / 3) | 0) === f) {
          const q = ((pm % 3) + 1) + ((m % 3) + 1);
          const qm = q % 4;
          out.pop();
          if (qm !== 0) out.push(f * 3 + (qm - 1));
          changed = true;
          continue;
        }
      }
      out.push(m);
    }
    s = out;
    for (let i = 0; i + 1 < s.length; i++) {
      const fa = (s[i] / 3) | 0, fb = (s[i + 1] / 3) | 0;
      if (fa === fb + 3) { // opposite faces in decreasing order: they commute, swap
        const t = s[i]; s[i] = s[i + 1]; s[i + 1] = t;
        changed = true;
      }
    }
    if (!changed) return s;
  }
}

// Canonical premove enumeration. Rules: no two consecutive moves on the same
// face; an opposite-face pair must appear in increasing face order; and a face
// may not repeat with only its opposite in between (x y x with y opposite x is
// commutation-equivalent to a mergeable form). Counts must be 1/18/243/3240.
const G1_MOVES = new Set([0, 1, 2, 9, 10, 11, 4, 7, 13, 16]); // U*, D*, R2, F2, L2, B2
function canonicalPremoves(maxDepth) {
  const byDepth = [[[]]];
  let cur = [[]];
  for (let d = 1; d <= maxDepth; d++) {
    const next = [];
    for (const seq of cur) {
      const n = seq.length;
      const lastFace = n ? (seq[n - 1] / 3) | 0 : -1;
      const prevFace = n >= 2 ? (seq[n - 2] / 3) | 0 : -1;
      for (let m = 0; m < 18; m++) {
        const f = (m / 3) | 0;
        if (f === lastFace) continue;
        if (f + 3 === lastFace) continue; // opposite pair must be increasing
        if (f === prevFace && lastFace === f + 3) continue; // x y x, y opposite x
        next.push([...seq, m]);
      }
    }
    byDepth.push(next);
    cur = next;
  }
  // Priority within a depth: premoves whose first move is outside G1 first
  // (a G1-leading premove can be absorbed by a complete fixed-axis two-phase
  // solver's phase 2, so it is worth less). Stable for the rest.
  for (let d = 1; d <= maxDepth; d++) {
    byDepth[d] = byDepth[d]
      .map((s, i) => [G1_MOVES.has(s[0]) ? 1 : 0, i, s])
      .sort((a, b) => a[0] - b[0] || a[1] - b[1])
      .map((x) => x[2]);
  }
  return byDepth;
}

// Variant frame for one cube: axis conjugation then optional inversion.
function makeVariant(C, axis, inv) {
  let Cv = C;
  if (axis > 0) Cv = multiply(multiply(AXIS_AINV[axis], C, identityCube()), AXIS_A[axis], identityCube());
  if (inv) Cv = inverseCube(Cv);
  return {
    cube: Cv,
    mapBack(seq) {
      let s = seq;
      if (inv) s = invertSequence(s);
      if (axis > 0) s = s.map((m) => AXIS_CONJ[axis][m]);
      return s;
    },
  };
}
const VARIANTS = [];
for (let axis = 0; axis < 3; axis++) for (let inv = 0; inv < 2; inv++) VARIANTS.push({ axis, inv: !!inv });

const bCubeCache = new Map();
function bCube(B) {
  const key = B.join(',');
  let c = bCubeCache.get(key);
  if (!c) { c = seqToCube(B); bCubeCache.set(key, c); }
  return c;
}

// Per-cube search state: an ordered job stream of (premove, variant) pairs,
// depth-major, each job attempted at targets bestLen-1 .. bestLen-targetWindow.
class CubeSearch {
  constructor(cube, seed, premovesByDepth, opts) {
    this.cube = cube;
    this.best = seed.slice();
    this.bestLen = seed.length;
    this.seedLength = seed.length;
    this.opts = opts;
    this.variants = VARIANTS.map(({ axis, inv }) => makeVariant(cube, axis, inv));
    this.posCache = new Map();
    this.jobs = [];
    for (let d = 0; d <= opts.maxPreDepth; d++)
      for (const B of premovesByDepth[d])
        for (let v = 0; v < 6; v++) this.jobs.push({ B, v, d });
    this.jobIdx = 0;
    this.targetsLeft = []; // targets remaining for the current job
    this.calls = 0;
    this.callsByDepth = [0, 0, 0, 0];
    this.hitsByDepth = [0, 0, 0, 0];
    this.stage1Calls = 0;
    this.improvedStage1 = false;
    this.done = false;
  }
  position(job) {
    const key = job.v + ':' + job.B.join(',');
    let P = this.posCache.get(key);
    if (!P) {
      P = multiply(bCube(job.B), this.variants[job.v].cube, identityCube());
      this.posCache.set(key, P);
    }
    return P;
  }
  // Perform ONE SolveFn call (the next scheduled attempt). Returns true on improvement.
  step(solveFn) {
    const o = this.opts;
    while (this.jobIdx < this.jobs.length) {
      if (this.targetsLeft.length === 0) {
        if (this.bestLen <= o.stopLength) { this.done = true; return false; }
        const L = this.bestLen;
        for (let t = L - 1; t >= L - o.targetWindow; t--) this.targetsLeft.push(t);
      }
      const job = this.jobs[this.jobIdx];
      const T = this.targetsLeft[0];
      const maxLenArg = T - job.d + o.boundarySlack;
      if (maxLenArg < 6) { this.targetsLeft = []; this.jobIdx++; continue; }
      const S = solveFn(this.position(job), maxLenArg);
      this.calls++;
      this.callsByDepth[job.d]++;
      this.targetsLeft.shift();
      if (this.targetsLeft.length === 0) this.jobIdx++;
      if (S !== null) {
        const candFrame = [...S, ...job.B];
        const cand = simplifySequence(this.variants[job.v].mapBack(candFrame));
        if (cand.length < this.bestLen) {
          if (!isSolvedCube(applySeq(this.cube, cand)))
            throw new Error('sandwich candidate failed verification — engine bug');
          this.best = cand;
          this.bestLen = cand.length;
          this.hitsByDepth[job.d]++;
          this.targetsLeft = []; // remaining targets of this job are stale now
          return true;
        }
      }
      return false;
    }
    this.done = true;
    return false;
  }
}

// Solve a whole set. items: [{cube, seed}]. solveFn(cube, maxLen) -> moves|null.
// Returns per-cube {best, initialLength, length, calls, callsByDepth, hitsByDepth}
// plus the number of SolveFn calls actually used.
function solveSetSandwich(items, solveFn, opts) {
  const o = Object.assign(
    { callBudget: 2400, maxPreDepth: 2, targetWindow: 2, firstPassCalls: 228, extraQuantum: 12, stopLength: 14, boundarySlack: 0 },
    opts,
  );
  const premovesByDepth = canonicalPremoves(o.maxPreDepth);
  const states = items.map(({ cube, seed }) => new CubeSearch(cube, seed, premovesByDepth, o));
  let used = 0;
  const anyEligible = () => states.some((s) => !s.done && s.bestLen > o.stopLength && s.jobIdx < s.jobs.length);

  // Stage 1: fair round-robin, one call per eligible cube per round; a cube
  // leaves stage 1 when it improves, finishes, or spends firstPassCalls.
  for (;;) {
    let progressed = false;
    for (const s of states) {
      if (used >= o.callBudget) break;
      if (s.done || s.improvedStage1 || s.stage1Calls >= o.firstPassCalls || s.bestLen <= o.stopLength || s.jobIdx >= s.jobs.length) continue;
      const before = s.bestLen;
      s.step(solveFn);
      s.stage1Calls++;
      used++;
      progressed = true;
      if (s.bestLen < before) s.improvedStage1 = true;
    }
    if (!progressed || used >= o.callBudget) break;
  }
  // Stage 2: longest-solution-first quanta; a quantum ends early on improvement.
  while (used < o.callBudget && anyEligible()) {
    let pick = null;
    for (const s of states) {
      if (s.done || s.bestLen <= o.stopLength || s.jobIdx >= s.jobs.length) continue;
      // Longest first; ties go to the cube with the fewest calls so far, so a
      // stubborn cube cannot monopolise stage 2 (measured: one cube once ate
      // 16k depth-3 calls with zero hits while others starved).
      if (pick === null || s.bestLen > pick.bestLen || (s.bestLen === pick.bestLen && s.calls < pick.calls)) pick = s;
    }
    if (pick === null) break;
    const before = pick.bestLen;
    for (let q = 0; q < o.extraQuantum && used < o.callBudget; q++) {
      pick.step(solveFn);
      used++;
      if (pick.bestLen < before || pick.done) break;
    }
  }
  return {
    used,
    results: states.map((s) => ({
      best: s.best,
      initialLength: s.seedLength,
      length: s.bestLen,
      calls: s.calls,
      callsByDepth: s.callsByDepth,
      hitsByDepth: s.hitsByDepth,
    })),
  };
}

// ---------------------------------------------------------------- round-3 phase-2 instrumentation
// Round-3 core additions: instrumented phase-2 (hit / no / cut), endpoint
// rescue data from a diagnostic two-phase solve, and the exhaustive-failure
// cache keyed by (cp*40320+ep)*24+sp (GPT round-3 section 1/3.5).

let TR3 = null;
function initR3() { TR3 = TABS(); }

// Endpoint identity for a G1 cube: corner perm, UD-edge perm, slice perm.
function epKey(cube) {
  return (getCornerPerm(cube) * 40320 + getEdgePerm(cube)) * 24 + getSlicePerm(cube);
}

// Failure cache: key -> largest phase-2 limit exhaustively disproved.
class FailCache {
  constructor(cap = 500000) { this.map = new Map(); this.cap = cap; }
  blocks(key, limit) { const v = this.map.get(key); return v !== undefined && v >= limit; }
  record(key, provedLimit) {
    if (provedLimit < 0) return;
    const v = this.map.get(key);
    if (v !== undefined && v >= provedLimit) return;
    if (this.map.size >= this.cap) return; // bounded memory; cache is an optimisation only
    this.map.set(key, provedLimit);
  }
  get size() { return this.map.size; }
}

// Instrumented phase-2: same traversal and per-depth budget semantics as
// core.solvePhase2, but reports status:
//   hit: solution found (sol set)
//   no:  every depth h0..limit completed exhaustively (provedUpTo = limit)
//   cut: a depth aborted on budget/WORK cap (provedUpTo = last completed depth)
// WORK.n is incremented exactly like core.solvePhase2 (caller owns WORK.cap).
function solvePhase2X(cube, limit, p2Budget) {
  const { cornerMove, edgeMove, slicePermMove } = TR3;
  const cp0 = getCornerPerm(cube), ep0 = getEdgePerm(cube), sp0 = getSlicePerm(cube);
  const h0 = phase2Heuristic(cp0, ep0, sp0);
  if (h0 > limit) return { sol: null, status: 'no', provedUpTo: limit, nodes: 0 };
  let nodes = 0, total = 0, aborted = false;
  function dfs(cp, ep, sp, remaining, lastFace) {
    if (++WORK.n > WORK.cap) { aborted = true; return null; }
    if (nodes++ > p2Budget) { aborted = true; return null; }
    const h = phase2Heuristic(cp, ep, sp);
    if (h > remaining) return null;
    if (h === 0) return [];
    if (remaining === 0) return null;
    for (const m of TR3.P2_MOVES) {
      const face = (m / 3) | 0;
      if (face === lastFace || face + 3 === lastFace) continue;
      const r = dfs(cornerMove[cp * 18 + m], edgeMove[ep * 18 + m], slicePermMove[sp * 18 + m], remaining - 1, face);
      if (r !== null) return [m, ...r];
      if (aborted) return null;
    }
    return null;
  }
  let provedUpTo = h0 - 1;
  for (let depth = h0; depth <= limit; depth++) {
    nodes = 0; aborted = false;
    const r = dfs(cp0, ep0, sp0, depth, -1);
    total += nodes;
    if (r !== null) return { sol: r, status: 'hit', provedUpTo: depth - 1, nodes: total };
    if (aborted) return { sol: null, status: 'cut', provedUpTo, nodes: total };
    provedUpTo = depth;
  }
  return { sol: null, status: 'no', provedUpTo: limit, nodes: total };
}

// Diagnostic two-phase solve: identical search order to lb.diagSolve, but
// phase-2 attempts go through solvePhase2X and every CUT candidate whose
// lower bound still meets maxLen is returned as a rescue endpoint:
//   { A, cube, lb, key }  with lb = |A| + h2(endpoint) (excl. premove length).
// Exhaustive failures are written into `cache` (if given).
function diagSolve2(cube, maxLen, budgets, cache = null) {
  const { pruneSliceFlip, pruneSliceTwist, twistMove, flipMove, sliceMove } = TR3;
  const twist0 = getTwist(cube), flip0 = getFlip(cube), slice0 = getSlice(cube);
  const stats = { sol: null, bestLb: Infinity, candCount: 0, p2Attempts: 0, p2Cuts: 0, rescue: [] };
  if (twist0 === 0 && flip0 === 0 && slice0 === SLICE_GOAL &&
      getCornerPerm(cube) === 0 && getEdgePerm(cube) === 0 && getSlicePerm(cube) === 0) {
    stats.sol = []; stats.bestLb = 0; return stats;
  }
  const h1 = Math.max(pruneSliceFlip[slice0 * 2048 + flip0], pruneSliceTwist[slice0 * 2187 + twist0]);
  if (h1 === 0) {
    stats.p2Attempts++;
    const r = solvePhase2X(cube, maxLen, budgets.p2);
    if (r.status === 'hit' && r.sol.length <= maxLen) { stats.sol = r.sol; stats.bestLb = r.sol.length; return stats; }
    const lb = phase2Heuristic(getCornerPerm(cube), getEdgePerm(cube), getSlicePerm(cube));
    stats.bestLb = lb;
    const key = epKey(cube);
    if (r.status === 'no' && cache) cache.record(key, r.provedUpTo);
    if (r.status === 'cut' && lb <= maxLen) { stats.p2Cuts++; stats.rescue.push({ A: [], cube, lb, key }); }
    return stats;
  }
  let nodes = 0;
  const path = [];
  const seen = new Set();
  const candidates = [];
  function onPhase1Solution() {
    const key = path.join(',');
    if (seen.has(key)) return;
    seen.add(key);
    let cur = { cp: cube.cp.slice(), co: cube.co.slice(), ep: cube.ep.slice(), eo: cube.eo.slice() };
    for (const m of path) cur = multiply(cur, MOVE_CUBE[m], identityCube());
    const lb2 = phase2Heuristic(getCornerPerm(cur), getEdgePerm(cur), getSlicePerm(cur));
    candidates.push({ moves: [...path], cube: cur, lb: path.length + lb2 });
    if (path.length + lb2 < stats.bestLb) stats.bestLb = path.length + lb2;
  }
  function dfs1(twist, flip, slice, remaining, lastFace) {
    if (++WORK.n > WORK.cap) return;
    if (nodes++ > budgets.p1 || candidates.length >= budgets.cand) return;
    const h = Math.max(pruneSliceFlip[slice * 2048 + flip], pruneSliceTwist[slice * 2187 + twist]);
    if (h > remaining) return;
    if (h === 0) { onPhase1Solution(); return; }
    if (remaining === 0) return;
    for (let face = 0; face < 6; face++) {
      if (face === lastFace || face + 3 === lastFace) continue;
      for (let power = 0; power < 3; power++) {
        const m = face * 3 + power;
        path.push(m);
        dfs1(twistMove[twist * 18 + m], flipMove[flip * 18 + m], sliceMove[slice * 18 + m], remaining - 1, face);
        path.pop();
        if (nodes > budgets.p1 || candidates.length >= budgets.cand) return;
      }
    }
  }
  let bound = maxLen;
  for (let d1 = h1; d1 <= Math.min(14, bound); d1++) {
    dfs1(twist0, flip0, slice0, d1, -1);
    for (const c of candidates) if (c.lb < bound) bound = c.lb;
    if (nodes > budgets.p1 || candidates.length >= budgets.cand) break;
    if (WORK.n > WORK.cap) break;
  }
  stats.candCount = candidates.length;
  candidates.sort((a, b) => a.lb - b.lb || a.moves.length - b.moves.length);
  let best = null;
  let bestLen = maxLen + 1;
  for (const cand of candidates) {
    if (cand.lb >= bestLen) break;
    stats.p2Attempts++;
    const limit = bestLen - cand.moves.length - 1;
    const r = solvePhase2X(cand.cube, limit, budgets.p2);
    const key = epKey(cand.cube);
    if (r.status === 'hit') {
      if (cand.moves.length + r.sol.length < bestLen) {
        bestLen = cand.moves.length + r.sol.length;
        best = [...cand.moves, ...r.sol];
      }
    } else if (r.status === 'no') {
      if (cache) cache.record(key, r.provedUpTo);
    } else { // cut: rescueable if its lower bound still meets the original target
      stats.p2Cuts++;
      if (cand.lb <= maxLen) stats.rescue.push({ A: cand.moves, cube: cand.cube, lb: cand.lb, key });
    }
  }
  if (best !== null) { stats.sol = best; stats.bestLb = best.length; }
  return stats;
}

// ---------------------------------------------------------------- joint (twist,flip) projection table
// Third phase-1 lower bound: the joint (twist, flip) projection table
// (2187 x 2048 = 4,479,696 entries, exact distances in the projection).
// max(sliceFlip, sliceTwist, twistFlip) is a strictly stronger phase-1 LB
// than int3's pairwise max, at one extra array lookup per node. Built by
// BFS at startup; build time is measured honestly (it counts against the
// 60 s envelope in the final program).

let TP1X = null;
let pruneTwistFlip = null;
let buildMs = -1;

function initP1X() {
  TP1X = TABS();
  if (pruneTwistFlip) return pruneTwistFlip;
  const t0 = performance.now();
  const { twistMove, flipMove } = TP1X;
  const N = 2187 * 2048;
  const dist = new Int8Array(N).fill(-1);
  const queue = new Int32Array(N);
  let head = 0, tail = 0;
  dist[0] = 0;
  queue[tail++] = 0;
  while (head < tail) {
    const cur = queue[head++];
    const tw = (cur / 2048) | 0;
    const fl = cur - tw * 2048;
    const d = dist[cur] + 1;
    const twRow = tw * 18, flRow = fl * 18;
    for (let m = 0; m < 18; m++) {
      const nxt = twistMove[twRow + m] * 2048 + flipMove[flRow + m];
      if (dist[nxt] === -1) { dist[nxt] = d; queue[tail++] = nxt; }
    }
  }
  pruneTwistFlip = dist;
  buildMs = performance.now() - t0;
  return dist;
}

function lb3(tw, fl, sl) {
  const { pruneSliceFlip, pruneSliceTwist } = TP1X;
  let h = pruneSliceFlip[sl * 2048 + fl];
  const h2 = pruneSliceTwist[sl * 2187 + tw];
  if (h2 > h) h = h2;
  if (pruneTwistFlip) {
    const h3 = pruneTwistFlip[tw * 2048 + fl];
    if (h3 > h) h = h3;
  }
  return h;
}

function p1xBuildMs() { return buildMs; }
function twistFlipTable() { return pruneTwistFlip; }

// ---------------------------------------------------------------- phase-2 MITM database
// Phase-2 meet-in-the-middle exact database (GPT Round 4 section 5):
// BFS the G1 ball to radius 7 over the 10 phase-2 moves in the same
// canonical move space the IDA* searches (no same-face adjacency, opposite
// pairs in increasing face order), so distances are the exact phase-2
// distances of that space and "absent" proves distance > 7.
//
// Storage (GPT's design): open-addressed hash, SIZE = 2^21 slots.
//   key = (cp * 40320 + ep) * 24 + sp        (36 bits, exact in a double)
//   keysLo Uint32Array, keysHi Uint8Array    (full key stored: a hash
//   meta   Uint8Array                        collision is NEVER a match —
//          0xFF = empty, else (dist << 4) | createdByMoveIdx (0..9)
//   faceMask Uint8Array per slot: bitmask of last-faces with which the
//          state is reachable AT its minimal distance (BFS expansion needs
//          every such pair; continuations depend on the last face).
// Reconstruction: createdBy is the P2 move that produced the state from its
// parent, so applying inverse moves walks back to the identity.

let TMITM = null;
function initMitm() { TMITM = TABS(); }

const SIZE = 1 << 21;
const MASK = SIZE - 1;
const EMPTY = 0xFF;

class P2Mitm {
  constructor(radius = 7) {
    this.radius = radius;
    this.keysLo = new Uint32Array(SIZE);
    this.keysHi = new Uint8Array(SIZE);
    this.meta = new Uint8Array(SIZE).fill(EMPTY);
    this.faceMask = new Uint8Array(SIZE);
    this.count = 0;
    this.byDist = new Array(radius + 1).fill(0);
    this.buildTransitions = 0;
  }

  _slot(key) {
    const lo = key % 4294967296;
    const hi = (key / 4294967296) | 0;
    let h = (Math.imul(lo, 2654435761) ^ Math.imul(hi + 1, 40503)) >>> 0;
    let s = h & MASK;
    while (this.meta[s] !== EMPTY) {
      if (this.keysLo[s] === lo && this.keysHi[s] === hi) return s;
      s = (s + 1) & MASK;
    }
    return s; // empty slot (insertion point or definite miss)
  }

  lookup(cp, ep, sp) {
    const key = (cp * 40320 + ep) * 24 + sp;
    const lo = key % 4294967296;
    const hi = (key / 4294967296) | 0;
    let s = ((Math.imul(lo, 2654435761) ^ Math.imul(hi + 1, 40503)) >>> 0) & MASK;
    while (this.meta[s] !== EMPTY) {
      if (this.keysLo[s] === lo && this.keysHi[s] === hi) return this.meta[s] >> 4;
      s = (s + 1) & MASK;
    }
    return -1;
  }

  _metaAt(cp, ep, sp) {
    const key = (cp * 40320 + ep) * 24 + sp;
    const lo = key % 4294967296;
    const hi = (key / 4294967296) | 0;
    let s = ((Math.imul(lo, 2654435761) ^ Math.imul(hi + 1, 40503)) >>> 0) & MASK;
    while (this.meta[s] !== EMPTY) {
      if (this.keysLo[s] === lo && this.keysHi[s] === hi) return this.meta[s];
      s = (s + 1) & MASK;
    }
    return -1;
  }

  build() {
    const { cornerMove, edgeMove, slicePermMove, P2_MOVES } = TMITM;
    const radius = this.radius;
    // Identity state.
    const s0 = this._slot(0);
    this.keysLo[s0] = 0; this.keysHi[s0] = 0;
    this.meta[s0] = 0; // dist 0, createdBy unused
    this.faceMask[s0] = 0;
    this.count = 1;
    this.byDist[0] = 1;
    let level = [0]; // slot indices at current distance
    const coordOf = (slot) => {
      const key = this.keysHi[slot] * 4294967296 + this.keysLo[slot];
      const sp = key % 24;
      const t = (key - sp) / 24;
      const ep = t % 40320;
      const cp = (t - ep) / 40320;
      return [cp, ep, sp];
    };
    for (let d = 0; d < radius; d++) {
      const next = [];
      for (const slot of level) {
        const [cp, ep, sp] = coordOf(slot);
        const mask = this.faceMask[slot];
        // Expand once per distinct last-face with which this state is
        // reachable at its minimal distance (root: no last face).
        const lfs = d === 0 ? [-1] : [0, 1, 2, 3, 4, 5].filter((f) => (mask & (1 << f)) !== 0);
        for (const lf of lfs) {
          for (let mi = 0; mi < 10; mi++) {
            const m = P2_MOVES[mi];
            const face = (m / 3) | 0;
            if (face === lf || face + 3 === lf) continue;
            this.buildTransitions++;
            const ncp = cornerMove[cp * 18 + m];
            const nep = edgeMove[ep * 18 + m];
            const nsp = slicePermMove[sp * 18 + m];
            const nkey = (ncp * 40320 + nep) * 24 + nsp;
            const ns = this._slot(nkey);
            if (this.meta[ns] === EMPTY) {
              this.keysLo[ns] = nkey % 4294967296;
              this.keysHi[ns] = (nkey / 4294967296) | 0;
              this.meta[ns] = ((d + 1) << 4) | mi;
              this.faceMask[ns] = 1 << face;
              this.count++;
              this.byDist[d + 1]++;
              next.push(ns);
            } else if ((this.meta[ns] >> 4) === d + 1) {
              this.faceMask[ns] |= 1 << face;
            }
          }
        }
      }
      level = next;
    }
    return this;
  }

  // Exact solution (move numbers) for a state known to be in the table,
  // or null. Walks createdBy inverses back to the identity.
  solveFrom(cp, ep, sp) {
    const { cornerMove, edgeMove, slicePermMove, P2_MOVES } = TMITM;
    const out = [];
    let c = cp, e = ep, s = sp;
    for (;;) {
      const meta = this._metaAt(c, e, s);
      if (meta < 0) return null;
      const dist = meta >> 4;
      if (dist === 0) return out;
      const m = P2_MOVES[meta & 15];
      const inv = invertMove(m);
      out.push(inv);
      c = cornerMove[c * 18 + inv];
      e = edgeMove[e * 18 + inv];
      s = slicePermMove[s * 18 + inv];
    }
  }
}

// Instrumented phase-2 with MITM shortcuts; same return contract as
// r3core.solvePhase2X ({sol, status, provedUpTo, nodes}). `ctr` accumulates
// {lookups, exactRejects}. WORK.n is charged 1 per lookup plus the usual
// per-node increments, keeping the caller's node economy intact.
function solvePhase2M(cube, limit, p2Budget, mitm, radius, ctr) {
  const { cornerMove, edgeMove, slicePermMove, P2_MOVES } = TMITM;
  const cp0 = getCornerPerm(cube), ep0 = getEdgePerm(cube), sp0 = getSlicePerm(cube);
  const h0 = phase2Heuristic(cp0, ep0, sp0);
  if (h0 > limit) return { sol: null, status: 'no', provedUpTo: limit, nodes: 0 };
  if (mitm) {
    ctr.lookups++; WORK.n++;
    const d = mitm.lookup(cp0, ep0, sp0);
    if (d >= 0) {
      if (d <= limit) return { sol: mitm.solveFrom(cp0, ep0, sp0), status: 'hit', provedUpTo: d - 1, nodes: 1 };
      return { sol: null, status: 'no', provedUpTo: limit, nodes: 1 };
    }
    if (limit <= radius) return { sol: null, status: 'no', provedUpTo: limit, nodes: 1 };
  }
  let nodes = 0, total = 0, aborted = false;
  function dfs(cp, ep, sp, remaining, lastFace) {
    if (++WORK.n > WORK.cap) { aborted = true; return null; }
    if (nodes++ > p2Budget) { aborted = true; return null; }
    if (mitm && remaining <= radius) {
      ctr.lookups++; WORK.n++;
      const d = mitm.lookup(cp, ep, sp);
      if (d < 0 || d > remaining) { ctr.exactRejects++; return null; }
      return mitm.solveFrom(cp, ep, sp);
    }
    const h = phase2Heuristic(cp, ep, sp);
    if (h > remaining) return null;
    if (h === 0) return [];
    if (remaining === 0) return null;
    for (const m of P2_MOVES) {
      const face = (m / 3) | 0;
      if (face === lastFace || face + 3 === lastFace) continue;
      const r = dfs(cornerMove[cp * 18 + m], edgeMove[ep * 18 + m], slicePermMove[sp * 18 + m], remaining - 1, face);
      if (r !== null) return [m, ...r];
      if (aborted) return null;
    }
    return null;
  }
  let provedUpTo = h0 - 1;
  for (let depth = h0; depth <= limit; depth++) {
    nodes = 0; aborted = false;
    const r = dfs(cp0, ep0, sp0, depth, -1);
    total += nodes;
    if (r !== null) return { sol: r, status: 'hit', provedUpTo: depth - 1, nodes: total };
    if (aborted) return { sol: null, status: 'cut', provedUpTo, nodes: total };
    provedUpTo = depth;
  }
  return { sol: null, status: 'no', provedUpTo: limit, nodes: total };
}

// ---------------------------------------------------------------- lazy exact phase-1 distances
// Lazy exact phase-1 distances on the RAW joint coordinate (twist, flip,
// slice), adapted from GPT Round 4 section 3. Our solver has no joint table:
// the base lower bound is max(pruneSliceFlip, pruneSliceTwist) (exact per
// projection, loose jointly). LazyExact refines distances only for states the
// search actually asks about and caches PROVEN results permanently:
//
//   exact: key -> proven exact (unconstrained) distance to G1
//   lbMap: (key, lastFace) -> proven lower bound on the distance of a
//          continuation whose first move does not conflict with lastFace
//
// Soundness notes: a within() call answers the CONSTRAINED question (first
// move must not conflict with lastFace; later moves canonical). For the root
// call (lastFace = -1) constrained == unconstrained, because every path has
// a canonical representative of equal length. Improved LBs are therefore
// cached per-lastFace and only ever read back in the same lastFace context;
// exact values are written only by distance(), whose loop invariant
// (all smaller d proven false at lastFace -1) makes them unconditional.
// A refinement cut off by its transition budget returns null and caches
// NOTHING derived from inconclusive branches; a found path is a proof and
// the true answer may still be cached by the caller side invariants.

let TLAZY = null;
function initLazy() { TLAZY = TABS(); }

const p1Key = (tw, fl, sl) => (tw * 2048 + fl) * 495 + sl;
const MAX_P1 = 12;

class LazyExact {
  constructor({ exactCap = 1_000_000, lbCap = 600_000, useLb3 = false } = {}) {
    this.exactCap = exactCap;
    this.lbCap = lbCap;
    this.useLb3 = useLb3;
    this.exact = new Map();
    this.lbMap = new Map();
    this.checks = 0;          // within() calls
    this.transitions = 0;     // child expansions, lifetime
    this.callTransitions = 0; // transitions in the current top-level call
    this.callBudget = Infinity;
    this.cutoffs = 0;         // top-level calls that hit the budget
    // Per-depth scratch frames: a shared move list would be clobbered by
    // recursive calls before the parent loop finished reading it.
    this._frames = [];
    for (let i = 0; i <= MAX_P1; i++) this._frames.push({ order: new Int32Array(18), clb: new Int32Array(18) });
  }

  baseLb(tw, fl, sl) {
    if (this.useLb3) return lb3(tw, fl, sl);
    const { pruneSliceFlip, pruneSliceTwist } = TLAZY;
    return Math.max(pruneSliceFlip[sl * 2048 + fl], pruneSliceTwist[sl * 2187 + tw]);
  }

  // Lower bound valid for continuations after a move on face `lastFace`
  // (-1 = unconstrained).
  lb(tw, fl, sl, lastFace = -1) {
    let v = this.baseLb(tw, fl, sl);
    const imp = this.lbMap.get(p1Key(tw, fl, sl) * 8 + (lastFace + 1));
    if (imp !== undefined && imp > v) v = imp;
    return v;
  }

  isExact(tw, fl, sl) {
    return this.exact.has(p1Key(tw, fl, sl));
  }

  _cacheLb(key, lastFace, v) {
    const k = key * 8 + (lastFace + 1);
    const cur = this.lbMap.get(k);
    if (cur !== undefined && cur >= v) return;
    if (this.lbMap.size < this.lbCap) this.lbMap.set(k, v);
  }

  // Can (tw,fl,sl) reach G1 in <= r canonical moves, the first of which does
  // not conflict with lastFace? Returns true / false (both proven in this
  // lastFace context) or null (transition budget exhausted — nothing cached
  // from inconclusive branches).
  within(tw, fl, sl, r, lastFace, depth = 0) {
    this.checks++;
    if (tw === 0 && fl === 0 && sl === SLICE_GOAL) return true;
    const key = p1Key(tw, fl, sl);
    if (lastFace === -1) {
      const ex = this.exact.get(key);
      if (ex !== undefined) return ex <= r;
    }
    if (this.lb(tw, fl, sl, lastFace) > r) return false;
    if (r === 0) return false;
    if (this.callTransitions > this.callBudget) return null;
    const { twistMove, flipMove, sliceMove } = TLAZY;
    const fr = this._frames[depth];
    const order = fr.order, clb = fr.clb;
    // Collect legal moves whose child LB fits r-1, ordered by child LB
    // descending so false proofs fail fast.
    let n = 0;
    for (let face = 0; face < 6; face++) {
      if (face === lastFace || face + 3 === lastFace) continue;
      for (let power = 0; power < 3; power++) {
        const m = face * 3 + power;
        const ntw = twistMove[tw * 18 + m], nfl = flipMove[fl * 18 + m], nsl = sliceMove[sl * 18 + m];
        const cl = this.baseLb(ntw, nfl, nsl);
        if (cl > r - 1) continue;
        order[n] = m; clb[n] = cl; n++;
      }
    }
    for (let i = 1; i < n; i++) {
      const mv = order[i], cv = clb[i];
      let j = i - 1;
      while (j >= 0 && clb[j] < cv) { order[j + 1] = order[j]; clb[j + 1] = clb[j]; j--; }
      order[j + 1] = mv; clb[j + 1] = cv;
    }
    let sawNull = false;
    for (let i = 0; i < n; i++) {
      const m = order[i];
      this.transitions++; this.callTransitions++;
      const w = this.within(
        twistMove[tw * 18 + m], flipMove[fl * 18 + m], sliceMove[sl * 18 + m],
        r - 1, (m / 3) | 0, depth + 1);
      if (w === true) return true;
      if (w === null) sawNull = true;
    }
    if (sawNull) return null;
    // Proven: no continuation of length <= r in this lastFace context.
    this._cacheLb(key, lastFace, r + 1);
    return false;
  }

  exactGet(tw, fl, sl) {
    return this.exact.get(p1Key(tw, fl, sl));
  }

  // Budgeted top-level within() for in-DFS selective refinement: sets the
  // per-call transition budget, returns true/false/null. Transitions used
  // are added to this.transitions (caller reads the delta).
  withinTop(tw, fl, sl, r, lastFace, budget) {
    this.callTransitions = 0;
    this.callBudget = budget;
    const w = this.within(tw, fl, sl, r, lastFace, 0);
    if (w === null) this.cutoffs++;
    return w;
  }

  // Exact distance, or null if the transition budget ran out first.
  distance(tw, fl, sl, budget = Infinity) {
    const key = p1Key(tw, fl, sl);
    const ex = this.exact.get(key);
    if (ex !== undefined) return ex;
    if (tw === 0 && fl === 0 && sl === SLICE_GOAL) {
      if (this.exact.size < this.exactCap) this.exact.set(key, 0);
      return 0;
    }
    this.callTransitions = 0;
    this.callBudget = budget;
    const d0 = this.lb(tw, fl, sl, -1);
    for (let d = d0; d < MAX_P1; d++) {
      const w = this.within(tw, fl, sl, d, -1);
      if (w === null) { this.cutoffs++; return null; }
      if (w === true) {
        if (this.exact.size < this.exactCap) this.exact.set(key, d);
        return d;
      }
      // w === false: within() already cached lb >= d+1 for lastFace -1.
    }
    if (this.exact.size < this.exactCap) this.exact.set(key, MAX_P1);
    return MAX_P1;
  }
}

// ---------------------------------------------------------------- phase-1 suffix path bank (unused at suffixK=0)
// Phase-1 suffix path bank (int5). GPT round-5 section 2 proposed the bank;
// the storage set below is the version proven sequence-equivalent to our
// DFS in banktest3.mjs (GPT's exact-length representative set is complete
// only under an h == remaining gate, which fires too rarely to matter).
//
// Facts (proved in RESULTS.md, verified empirically):
//  * From any DFS node, the endpoints the old search emits are exactly the
//    MINIMAL completions: canonical paths P with step(q, P) = goal whose
//    proper prefixes never step q to the goal coordinate. (Bound checks
//    along such a P are automatic for admissible tables, and the search
//    cuts at the first goal entry.)
//  * Every minimal completion ends in a side quarter turn: the last move
//    takes a distance-1 coordinate to the goal, and the only single moves
//    doing that are the two quarters of one side face (U/D quarters and
//    half turns act trivially on the coordinate from the goal side, so
//    they can never be the final step of a minimal completion).
//  * Minimality is intrinsic to the path: P is minimal from its own key
//    q(P) = coord(goal * P^-1) iff no proper suffix of P is a G1 element
//    (coordinate-trivial), which the build checks during enumeration.
//  * The side backward-quarter partner of a stored forward path is also a
//    minimal completion and is regenerated by the emit pairing, so only
//    forward-quarter finals are stored (FINAL_REPR).
// The bank therefore stores, for lengths 1..K, every canonical minimal
// completion ending in a side forward quarter, keyed by q(P), buckets in
// DFS pre-order (= the old search's emission order; bucket elements are
// prefix-incomparable, so this is plain lexicographic order).

let TB = null;
function tabsBank() { if (!TB) TB = TABS(); return TB; }

const rawKey = (t, f, s) => ((t << 20) | (f << 9) | s) >>> 0;
const invMove = (m) => { const p = m % 3; return p === 0 ? m + 2 : p === 2 ? m - 2 : m; };
const FINAL_REPR = (m) => m % 3 === 0 && ((m / 3) | 0) % 3 !== 0;
const FINAL_BANKF = (m) => {
  const face = (m / 3) | 0;
  return !(m % 3 === 2 && face !== 0 && face !== 3);
};

// Canonical-path legality, identical to the harvest DFS rule.
function legalNext(prevFace, face) {
  return prevFace < 0 || (face !== prevFace && face + 3 !== prevFace);
}

function buildSuffixBank(depth) {
  const { twistMove, flipMove, sliceMove } = tabsBank();
  const GOAL = rawKey(0, 0, SLICE_GOAL);
  const step = (q, m) => {
    const t = q >>> 20, f = (q >>> 9) & 2047, s = q & 511;
    return rawKey(twistMove[t * 18 + m], flipMove[f * 18 + m], sliceMove[s * 18 + m]);
  };
  const path = new Uint8Array(depth);
  // For the current path of length j: walk suffix keys backwards.
  // Returns q(path) when the path is minimal, else -1.
  function keyIfMinimal(j) {
    let bw = GOAL;
    for (let i = j - 1; i >= 1; i--) {
      bw = step(bw, invMove(path[i]));
      if (bw === GOAL) return -1; // proper suffix path[i..] is G1-trivial
    }
    return step(bw, invMove(path[0]));
  }
  // Codes are exact doubles: length in units of 2^30, then 5 bits per move
  // (depth 6 needs 33 bits — a Uint32 packing overflows at length 6).
  const encode = (j) => {
    let code = j * 1073741824;
    for (let i = 0; i < j; i++) code += path[i] * 2 ** (5 * (j - 1 - i));
    return code;
  };
  // Pass 1: count stored records.
  let records = 0;
  const byLength = new Array(depth + 1).fill(0);
  (function visit(d, prevFace) {
    if (d >= 1 && FINAL_REPR(path[d - 1]) && keyIfMinimal(d) >= 0) { records++; byLength[d]++; }
    if (d === depth) return;
    for (let m = 0; m < 18; m++) {
      const f = (m / 3) | 0;
      if (!legalNext(prevFace, f)) continue;
      path[d] = m;
      visit(d + 1, f);
    }
  })(0, -1);
  let slots = 1;
  while (records / slots > 0.55) slots <<= 1;
  const mask = slots - 1;
  const keys = new Uint32Array(slots);
  const heads = new Uint32Array(slots);
  const codes = new Float64Array(records + 1);
  const links = new Uint32Array(records + 1);
  const tails = new Uint32Array(slots);
  const hash = (q) => {
    q = Math.imul(q ^ (q >>> 16), 0x45d9f3b);
    q = Math.imul(q ^ (q >>> 16), 0x45d9f3b);
    return (q ^ (q >>> 16)) & mask;
  };
  let count = 0;
  const add = (q, code) => {
    let slot = hash(q);
    while (heads[slot] !== 0 && keys[slot] !== q) slot = (slot + 1) & mask;
    const id = ++count;
    codes[id] = code;
    if (heads[slot] === 0) { keys[slot] = q; heads[slot] = id; } else { links[tails[slot]] = id; }
    tails[slot] = id;
  };
  // Pass 2: same enumeration order; bucket order = DFS pre-order.
  (function visit(d, prevFace) {
    if (d >= 1 && FINAL_REPR(path[d - 1])) {
      const q = keyIfMinimal(d);
      if (q >= 0) add(q, encode(d));
    }
    if (d === depth) return;
    for (let m = 0; m < 18; m++) {
      const f = (m / 3) | 0;
      if (!legalNext(prevFace, f)) continue;
      path[d] = m;
      visit(d + 1, f);
    }
  })(0, -1);
  if (count !== records) throw new Error(`suffix bank count mismatch: ${count} vs ${records}`);
  let maxBucket = 0, usedSlots = 0;
  for (let s = 0; s < slots; s++) {
    if (heads[s] === 0) continue;
    usedSlots++;
    let n = 0;
    for (let id = heads[s]; id !== 0; id = links[id]) n++;
    if (n > maxBucket) maxBucket = n;
  }
  return {
    depth, keys, heads, codes, links, mask, count, byLength,
    distinctKeys: usedSlots, maxBucket,
    head(q) {
      let slot = hash(q);
      while (heads[slot] !== 0) {
        if (keys[slot] === q) return heads[slot];
        slot = (slot + 1) & mask;
      }
      return 0;
    },
    lenOf(code) { return Math.floor(code / 1073741824); },
    firstMove(code) { const j = Math.floor(code / 1073741824); return Math.floor(code / 2 ** (5 * (j - 1))) % 32; },
    // Writes the path into dest at offset; returns its length.
    writePath(code, dest, offset) {
      const j = Math.floor(code / 1073741824);
      for (let i = 0; i < j; i++) dest[offset + i] = Math.floor(code / 2 ** (5 * (j - 1 - i))) % 32;
      return j;
    },
  };
}

let BANK4 = null, BANK5 = null, BANK6 = null;
function suffixBank(depth) {
  if (depth === 4) { if (!BANK4) BANK4 = buildSuffixBank(4); return BANK4; }
  if (depth === 5) { if (!BANK5) BANK5 = buildSuffixBank(5); return BANK5; }
  if (depth === 6) { if (!BANK6) BANK6 = buildSuffixBank(6); return BANK6; }
  throw new Error('suffix bank depth ' + depth);
}

// ---------------------------------------------------------------- round-5 integrated driver
// int5: int4's integrated driver with a rewritten phase-1 harvest: child
// entry accounting and prune tests run in the parent loop (recE), so nodes
// that prune at entry never pay a function call; an explicit-stack
// iterative variant was tried first and measured ~1.6x SLOWER per node
// (memory-resident coordinates beat register-resident recursion in V8),
// so it was dropped. Every decision, budget check and counter update
// mirrors int4's rec() exactly, so outputs at a fixed node cap are
// byte-identical to int4; only the wall time moves.
// Below: int3/int4 lineage notes.
// int3: round-3 integrated driver. Per cube, all (premove B x variant v)
// positions are GROUPED by raw phase-1 coordinate (twist, flip, slice):
// premoves whose B*C share the triple share one phase-1 harvest, because
// members differ only by a G1 element delta (delta = X_i * X_0^-1), so one
// phase-1 path A yields every member's endpoint H_i = delta_i * (X_0 * A).
// G1-leading premoves are dropped (absorbable into phase 2). The last-move
// pairing emits, for a path ending in a side quarter turn, the paired path's
// endpoints too (H' = H * halfTurn). All endpoints land in one shared pool,
// evaluated best-first with a small probe budget; budget-cut endpoints go to
// a tiered rescue queue; exhaustive phase-2 failures are cached by endpoint
// key and never re-proved. One node ledger per cube; nothing uses the clock.

// Cube-independent radius-7 phase-2 database, built once per process.
let MITM7 = null;
function getMitm7() {
  if (!MITM7) MITM7 = new P2Mitm(7).build();
  return MITM7;
}

let T_ = null;
function tabs() { if (!T_) T_ = TABS(); return T_; }


const cloneC = (c) => ({ cp: c.cp.slice(), co: c.co.slice(), ep: c.ep.slice(), eo: c.eo.slice() });


// Build grouped positions for one variant cube Cv.
// Returns [{v, P0, tw, fl, sl, h0, minB, members: [{B, delta}], ...}]
// When `lazy` is given, each new group's root distance is refined exactly
// (bounded by refineCtx budgets); g.hRoot then holds the exact root distance
// (or h0 when refinement was skipped / budget-cut). Refinement transitions
// are charged to refineCtx.spent so the caller's global cap stays honest.
function buildGroups(Cv, v, maxPreDepth = 2, lazy = null, refineCtx = null, useLb3 = false) {
  const { pruneSliceFlip, pruneSliceTwist } = tabs();
  const premovesByDepth = canonicalPremoves(maxPreDepth);
  const map = new Map();
  for (let d = 0; d <= maxPreDepth; d++) {
    for (const B of premovesByDepth[d]) {
      if (B.length > 0 && G1_MOVES.has(B[0])) continue; // G1-leading: absorbable
      const P = multiply(bCube(B), Cv, identityCube());
      const tw = getTwist(P), fl = getFlip(P), sl = getSlice(P);
      const key = (tw * 2048 + fl) * 495 + sl;
      let g = map.get(key);
      if (!g) {
        g = {
          v, P0: P, tw, fl, sl,
          h0: useLb3 ? lb3(tw, fl, sl) : Math.max(pruneSliceFlip[sl * 2048 + fl], pruneSliceTwist[sl * 2187 + tw]),
          minB: B.length, members: [],
          nextBound: null, seen: new Set(), emitted: new Set(), minTotalLb: Infinity, done: false,
        };
        g.hRoot = g.h0;
        if (lazy && refineCtx && refineCtx.left > 0 && d <= (refineCtx.maxDepth ?? 99)) {
          const t0 = lazy.transitions;
          const budget = Math.min(refineCtx.perRoot, refineCtx.left);
          const exact = lazy.distance(tw, fl, sl, budget);
          const used = lazy.transitions - t0;
          refineCtx.left -= used;
          refineCtx.spent += used;
          refineCtx.roots++;
          if (exact !== null) {
            g.hRoot = exact;
            refineCtx.refined++;
            const s = Math.min(6, exact - g.h0);
            refineCtx.slackHist[s]++;
          } else {
            refineCtx.cut++;
          }
        }
        map.set(key, g);
      }
      if (B.length < g.minB) g.minB = B.length;
      const delta = multiply(P, inverseCube(g.P0), identityCube());
      g.members.push({ B, delta });
    }
  }
  return [...map.values()];
}

function improveCubeInt5(item, seed, opts) {
  const o = Object.assign({
    nodeBudget: 25_000_000, p2Probe: 8192, rescueTiers: [32768, 131072, 524288],
    candCap: 20000, evalAt: 400, perPosEvalCap: 60, maxPreDepth: 2,
    stopLength: 14, sweep1Cap: 55_000, sweep1Cand: 80,
    sweep2Cap: 300_000, sweep2Cand: 300,
    lazyRoots: false, refinePerRoot: 40_000, refinePerCube: 1_500_000, refineMaxDepth: 99,
    lazyDfs: false, lazyDfsMinRem: 8, lazyDfsPerCall: 20_000, lazyDfsPerCube: 6_000_000,
    mitmRadius: 0, // 0 = off; 6 or 7 = MITM exact-reject/solve threshold
    lb3: false, // use the joint (twist,flip) projection table as a third LB
    instrument: true, // hot-loop counters (disabled in the shipped build)
    tailShares: null, // [share(depth<=2), share(depth3), share(depth4)] of nodeBudget
    suffixK: 0, // 0 = off; 4 or 5 = phase-1 suffix path bank depth
    powSkip: false, // skip a face's other two powers when its first power's
    // h exceeds rem1+1 (sound: each table is a projected graph distance,
    // hence 1-Lipschitz; both sibling powers are within one move of the
    // first-power child, so their h exceeds rem1 too and they would prune)
    workBudget: 0, // >0: equivalent-work budget (deci-nodes) replaces nodeBudget as the binding cap
    workWeights: null, // overrides for the equivalent-work weights
    traceEndpoints: null, // array: collect pool-entry trace strings (benchmarks)
    benchPick: null, // {v, tw, fl, sl, bound}: single-group single-bound harvest, then return
    benchSingleBound: false,
  }, opts);
  const { twistMove, flipMove, sliceMove, pruneSliceFlip, pruneSliceTwist } = tabs();
  const pruneTwistFlip = o.lb3 ? twistFlipTable() : null;
  const INST = o.instrument !== false;
  let best = seed.slice();
  let bestLen = seed.length;
  let spent = 0;
  // Equivalent-work ledger (GPT round 5 section 6): every unit of real work
  // is charged in deci-nodes at fixed integer weights, calibrated offline.
  // When workBudget > 0 it is the binding cap; nodeBudget remains a backstop.
  let workSpent = 0;
  const W = Object.assign({
    // Calibrated 2026-12-01: regression (calibrate.mjs, LOO err <= 5.1%)
    // gives p1 node 128ns current epoch (= 97ns reference, matches int4);
    // component prices from benchcost.mjs microbenchmarks (1 deci ~=
    // 12.8ns): lookup probe ~45ns, record scan ~323-515ns, |A|=8
    // materialization ~2046ns, member delta+heuristic ~515ns. The first
    // regression-bundled lookup/path prices (200/150) overcharged empty
    // lookups ~40x and starved S6; the component prices below replace them.
    node: 10, p2: 12, refine: 250, suffixLookup: 10, suffixPath: 35, emit: 150, endpoint: 55,
  }, o.workWeights);
  const workCap = o.workBudget > 0 ? o.workBudget : Infinity;
  const bank = o.suffixK ? suffixBank(o.suffixK) : null;
  let candCount = 0, p2Attempts = 0, rescueAttempts = 0, rescueHits = 0, pairEmitted = 0;
  // GPT Phase-A instrumentation.
  const st = {
    p1Nodes: 0, p1Pruned: 0, p1Saturated: 0, endpoints: 0, p2Nodes: 0,
    p2ExactRejects: 0, refineTransitions: 0, refineRoots: 0, refineRefined: 0, refineCut: 0,
    slackHist: [0, 0, 0, 0, 0, 0, 0], groupsStarted: 0, groupsCompleted: 0,
    hitsByTailDepth: [0, 0, 0, 0, 0], savedByTailDepth: [0, 0, 0, 0, 0],
    nodesByClass: [0, 0, 0], workByClass: [0, 0, 0], refineWork: 0,
    dfsRefineTests: 0, dfsRefinePrunes: 0, dfsRefineTransitions: 0, exactPrunes: 0,
    mitmLookups: 0, suffixLookups: 0, suffixPaths: 0, emitCalls: 0, powSkips: 0,
  };
  const cache = new FailCache();
  const pool = [];   // {A, B, v, cube, lb, key, pos} lb = |A| + h2(endpoint)
  const rescue = []; // {entry, tier}
  const variants = VARIANTS.map(({ axis, inv }) => makeVariant(item.cube, axis, inv));
  const positions = [];
  let lazy = null, refineCtx = null;
  if (o.lazyRoots || o.lazyDfs) {
    lazy = new LazyExact({ useLb3: o.lb3 });
    refineCtx = { perRoot: o.refinePerRoot, left: o.refinePerCube, spent: 0, roots: 0, refined: 0, cut: 0, slackHist: st.slackHist, maxDepth: o.refineMaxDepth };
  }
  let dfsRefineLeft = o.lazyDfs ? o.lazyDfsPerCube : 0;
  for (let v = 0; v < 6; v++) positions.push(...buildGroups(variants[v].cube, v, o.maxPreDepth, o.lazyRoots ? lazy : null, o.lazyRoots ? refineCtx : null, o.lb3));
  if (refineCtx) {
    spent += refineCtx.spent;
    workSpent += refineCtx.spent * W.refine;
    st.refineWork = refineCtx.spent * W.refine;
    st.refineTransitions = refineCtx.spent;
    st.refineRoots = refineCtx.roots;
    st.refineRefined = refineCtx.refined;
    st.refineCut = refineCtx.cut;
  }

  function accept(A, sol2, B, v) {
    const candSeq = simplifySequence(variants[v].mapBack([...A, ...sol2, ...B]));
    if (candSeq.length < bestLen) {
      if (!isSolvedCube(applySeq(item.cube, candSeq))) throw new Error('int5 candidate failed verification');
      const saved = bestLen - candSeq.length;
      const td = Math.min(4, B.length);
      st.hitsByTailDepth[td]++;
      st.savedByTailDepth[td] += saved;
      best = candSeq; bestLen = candSeq.length;
      return true;
    }
    return false;
  }

  function runP2(entry, limit, budget) {
    WORK.n = 0; WORK.cap = o.nodeBudget - spent;
    let r;
    if (o.mitmRadius > 0) {
      const ctr = { lookups: 0, exactRejects: 0 };
      r = solvePhase2M(entry.cube, limit, budget, getMitm7(), o.mitmRadius, ctr);
      st.mitmLookups += ctr.lookups;
      st.p2ExactRejects += ctr.exactRejects;
    } else {
      r = solvePhase2X(entry.cube, limit, budget);
    }
    spent += WORK.n;
    workSpent += WORK.n * W.p2;
    st.p2Nodes += r.nodes ?? WORK.n;
    WORK.cap = Infinity;
    return r;
  }

  function evaluatePool() {
    pool.sort((a, b) => (a.lb + a.B.length) - (b.lb + b.B.length) || a.A.length - b.A.length);
    const perPos = new Map();
    const keep = [];
    for (const e of pool) {
      if (spent >= o.nodeBudget || workSpent >= workCap) { keep.push(e); continue; }
      const totalLb = e.lb + e.B.length;
      if (totalLb >= bestLen) continue; // can no longer win; drop
      const n = perPos.get(e.pos) ?? 0;
      if (n >= o.perPosEvalCap) { keep.push(e); continue; }
      const limit = bestLen - e.B.length - e.A.length - 1;
      if (limit < 0) continue;
      if (cache.blocks(e.key, limit)) continue;
      perPos.set(e.pos, n + 1);
      p2Attempts++;
      const r = runP2(e, limit, o.p2Probe);
      if (r.status === 'hit') {
        accept(e.A, r.sol, e.B, e.v);
        if (bestLen <= o.stopLength) break;
      } else if (r.status === 'no') {
        cache.record(e.key, r.provedUpTo);
      } else {
        rescue.push({ entry: e, tier: 0 });
      }
    }
    pool.length = 0;
    pool.push(...keep);
  }

  function processRescue() {
    if (!rescue.length) return;
    rescue.sort((a, b) =>
      ((a.entry.lb + a.entry.B.length) - (bestLen - 1)) - ((b.entry.lb + b.entry.B.length) - (bestLen - 1)));
    const keep = [];
    for (const rq of rescue) {
      if (spent >= o.nodeBudget || workSpent >= workCap) { keep.push(rq); continue; }
      const e = rq.entry;
      if (e.lb + e.B.length >= bestLen) continue;
      const limit = bestLen - e.B.length - e.A.length - 1;
      if (limit < 0) continue;
      if (cache.blocks(e.key, limit)) continue;
      rescueAttempts++;
      const r = runP2(e, limit, o.rescueTiers[rq.tier]);
      if (r.status === 'hit') {
        if (accept(e.A, r.sol, e.B, e.v)) rescueHits++;
        if (bestLen <= o.stopLength) break;
      } else if (r.status === 'no') {
        cache.record(e.key, r.provedUpTo);
      } else if (rq.tier + 1 < o.rescueTiers.length) {
        keep.push({ entry: e, tier: rq.tier + 1 });
      }
    }
    rescue.length = 0;
    rescue.push(...keep);
  }

  // Emit endpoints for one phase-1 path A of group pos with endpoint cubie H0.
  function emit(pos, A, H0) {
    const aKey = A.join(',');
    if (pos.emitted.has(aKey)) return;
    pos.emitted.add(aKey);
    for (const mem of pos.members) {
      const H = multiply(mem.delta, H0, identityCube());
      const lb2 = phase2Heuristic(getCornerPerm(H), getEdgePerm(H), getSlicePerm(H));
      const lb = A.length + lb2;
      const totalLb = lb + mem.B.length;
      if (totalLb < pos.minTotalLb) pos.minTotalLb = totalLb;
      if (totalLb >= bestLen) continue;
      const key = epKey(H);
      pool.push({ A: A.slice(), B: mem.B, v: pos.v, cube: H, lb, key, pos });
      candCount++;
      st.endpoints++;
      workSpent += W.endpoint;
      if (o.traceEndpoints) o.traceEndpoints.push(aKey + '|' + mem.B.join(',') + '|' + pos.v + '|' + key);
    }
  }

  const classOf = (minB) => (minB <= 2 ? 0 : minB === 3 ? 1 : 2);

  // ---- int5 hot-loop machinery -------------------------------------------
  // Child-move lists per lastFace (slot lastFace+1), in exactly int4 rec()'s
  // loop order: face ascending, skipping face === lastFace or
  // face + 3 === lastFace (int4's asymmetric rule, preserved verbatim),
  // power 0,1,2. MA_FACES holds the child face (= next lastFace) alongside.
  const MA_MOVES = [], MA_FACES = [];
  for (let lf = -1; lf < 6; lf++) {
    const ms = [], fs = [];
    for (let face = 0; face < 6; face++) {
      if (face === lf || face + 3 === lf) continue;
      for (let power = 0; power < 3; power++) { ms.push(face * 3 + power); fs.push(face); }
    }
    MA_MOVES.push(ms); MA_FACES.push(fs);
  }

  function harvest(pos, nodeCap, candCapPos) {
    if (pos.done) return;
    if (pos.nextBound === null) pos.nextBound = pos.hRoot;
    st.groupsStarted++;
    const startSpent = spent;
    const startWork = workSpent;
    const startCand = candCount;
    const path = [];
    let stop = false;
    // Endpoint materialization for the path currently in `path`: emit plus
    // the last-move pairing (mirrors the h === 0 block of int4's rec).
    function emitEndpoint() {
      workSpent += W.emit;
      if (INST) st.emitCalls++;
      let H0 = cloneC(pos.P0);
      for (const m of path) H0 = multiply(H0, MOVE_CUBE[m], identityCube());
      emit(pos, path, H0);
      // Last-move pairing: path ending in a side quarter turn x has a
      // paired path ending in x' whose endpoint is H0 * x2.
      if (path.length > 0) {
        const last = path[path.length - 1];
        const face = (last / 3) | 0, power = last % 3;
        if (power !== 1 && face !== 0 && face !== 3) {
          const paired = path.slice();
          paired[paired.length - 1] = face * 3 + (power === 0 ? 2 : 0);
          if (!pos.emitted.has(paired.join(','))) {
            const H0p = multiply(H0, MOVE_CUBE[face * 3 + 1], identityCube());
            pairEmitted++;
            emit(pos, paired, H0p);
          }
        }
      }
    }
    // Suffix-bank enumeration at a gated node (coordinate tw/fl/sl, path
    // prefix already in `path`, junction face lastFace): enumerate the
    // bucket in stored (lexicographic) order, junction-filtered, emitting
    // exactly the endpoints the old DFS would emit below this node. The
    // bucket is tiny (measured max 16 at depth 5), so enumeration is
    // atomic; work is charged per lookup and per record visited, before
    // any endpoint is emitted — never undercharged on early returns.
    function enumSuffix(tw, fl, sl, lastFace) {
      workSpent += W.suffixLookup;
      if (INST) st.suffixLookups++;
      const baseLen = path.length;
      for (let id = bank.head(rawKey(tw, fl, sl)); id !== 0; id = bank.links[id]) {
        workSpent += W.suffixPath;
        if (INST) st.suffixPaths++;
        const code = bank.codes[id];
        if (!legalNext(lastFace, (bank.firstMove(code) / 3) | 0)) continue;
        const len = bank.writePath(code, path, baseLen);
        path.length = baseLen + len;
        emitEndpoint();
      }
      path.length = baseLen;
    }
    // int5 fast path (used when !o.lazyDfs): each child's entry accounting
    // (budget check, spent++) and prune test run in the PARENT loop, so the
    // ~92% of nodes that prune at entry never pay a function call. recE
    // receives a node whose accounting and table-h are already done; it
    // handles endpoint emission, the depth cap and child expansion.
    // Decisions, counters and stop semantics match int4's rec() exactly.
    function recE(tw, fl, sl, depth, lastFace, bound, h) {
      if (h === 0) { emitEndpoint(); return; }
      if (depth >= bound) return;
      const moves = MA_MOVES[lastFace + 1];
      const faces = MA_FACES[lastFace + 1];
      const twR = tw * 18, flR = fl * 18, slR = sl * 18;
      const rem1 = bound - depth - 1;
      for (let i = 0; i < moves.length; i++) {
        // Child entry accounting — same checks, same order as rec().
        if (spent - startSpent >= nodeCap || candCount - startCand >= candCapPos || spent >= o.nodeBudget || workSpent >= workCap) { stop = true; return; }
        spent++;
        workSpent += W.node;
        if (INST) st.p1Nodes++;
        const m = moves[i];
        const ntw = twistMove[twR + m], nfl = flipMove[flR + m], nsl = sliceMove[slR + m];
        let hc;
        if (pruneTwistFlip) {
          hc = pruneTwistFlip[ntw * 2048 + nfl];
          if (hc <= rem1) {
            const h2 = pruneSliceTwist[nsl * 2187 + ntw];
            if (h2 > hc) hc = h2;
            if (hc <= rem1) {
              const h1 = pruneSliceFlip[nsl * 2048 + nfl];
              if (h1 > hc) hc = h1;
            }
          }
        } else {
          hc = Math.max(pruneSliceFlip[nsl * 2048 + nfl], pruneSliceTwist[nsl * 2187 + ntw]);
        }
        if (hc > rem1) {
          if (INST) {
            st.p1Pruned++;
            if (hc >= 9) st.p1Saturated++;
          }
          if (o.powSkip && m % 3 === 0 && hc > rem1 + 1) { i += 2; if (INST) st.powSkips += 2; }
          continue;
        }
        if (bank && rem1 === bank.depth && hc > 0) {
          // Gated node: remaining == bank depth and the node is not itself
          // an endpoint. Every endpoint below is a minimal completion of
          // length <= bank.depth (see bank.mjs) — enumerate the bank
          // instead of the subtree.
          path.push(m);
          enumSuffix(ntw, nfl, nsl, faces[i]);
          path.pop();
          continue;
        }
        path.push(m);
        recE(ntw, nfl, nsl, depth + 1, faces[i], bound, hc);
        path.pop();
        if (stop) return;
      }
    }
    // int4's original rec(), kept verbatim as the lazyDfs fallback path.
    function recOrig(tw, fl, sl, depth, lastFace, bound) {
      if (stop) return;
      if (spent - startSpent >= nodeCap || candCount - startCand >= candCapPos || spent >= o.nodeBudget || workSpent >= workCap) { stop = true; return; }
      spent++;
      workSpent += W.node;
      if (INST) st.p1Nodes++;
      let h;
      if (pruneTwistFlip) {
        h = pruneTwistFlip[tw * 2048 + fl];
        if (h <= bound - depth) {
          const h2 = pruneSliceTwist[sl * 2187 + tw];
          if (h2 > h) h = h2;
          if (h <= bound - depth) {
            const h1 = pruneSliceFlip[sl * 2048 + fl];
            if (h1 > h) h = h1;
          }
        }
      } else {
        h = Math.max(pruneSliceFlip[sl * 2048 + fl], pruneSliceTwist[sl * 2187 + tw]);
      }
      if (o.lazyDfs) {
        const hl = lazy.lb(tw, fl, sl, lastFace);
        if (hl > h) h = hl;
      }
      if (depth + h > bound) {
        if (INST) {
          st.p1Pruned++;
          if (h >= 9) st.p1Saturated++;
        }
        return;
      }
      if (o.lazyDfs && h > 0) {
        const remaining = bound - depth;
        const ex = lazy.exactGet(tw, fl, sl);
        if (ex !== undefined) {
          if (ex > remaining) { st.exactPrunes++; return; }
        } else if (remaining >= o.lazyDfsMinRem && remaining - h <= 1 && dfsRefineLeft > 0) {
          const t0 = lazy.transitions;
          const w = lazy.withinTop(tw, fl, sl, remaining, lastFace, Math.min(o.lazyDfsPerCall, dfsRefineLeft));
          const usedT = lazy.transitions - t0;
          dfsRefineLeft -= usedT;
          spent += usedT;
          st.dfsRefineTransitions += usedT;
          st.refineTransitions += usedT;
          st.dfsRefineTests++;
          if (w === false) { st.dfsRefinePrunes++; return; }
        }
      }
      if (h === 0) {
        workSpent += W.emit;
        if (INST) st.emitCalls++;
        let H0 = cloneC(pos.P0);
        for (const m of path) H0 = multiply(H0, MOVE_CUBE[m], identityCube());
        emit(pos, path, H0);
        if (path.length > 0) {
          const last = path[path.length - 1];
          const face = (last / 3) | 0, power = last % 3;
          if (power !== 1 && face !== 0 && face !== 3) {
            const paired = path.slice();
            paired[paired.length - 1] = face * 3 + (power === 0 ? 2 : 0);
            if (!pos.emitted.has(paired.join(','))) {
              const H0p = multiply(H0, MOVE_CUBE[face * 3 + 1], identityCube());
              pairEmitted++;
              emit(pos, paired, H0p);
            }
          }
        }
        return;
      }
      if (depth >= bound) return;
      for (let face = 0; face < 6; face++) {
        if (face === lastFace || face + 3 === lastFace) continue;
        for (let power = 0; power < 3; power++) {
          const m = face * 3 + power;
          path.push(m);
          recOrig(twistMove[tw * 18 + m], flipMove[fl * 18 + m], sliceMove[sl * 18 + m], depth + 1, face, bound);
          path.pop();
          if (stop) return;
        }
      }
    }
    // Root entry + dispatch for one bound value.
    function runTree(bound) {
      if (o.lazyDfs) { recOrig(pos.tw, pos.fl, pos.sl, 0, -1, bound); return; }
      if (spent - startSpent >= nodeCap || candCount - startCand >= candCapPos || spent >= o.nodeBudget || workSpent >= workCap) { stop = true; return; }
      spent++;
      workSpent += W.node;
      if (INST) st.p1Nodes++;
      let h;
      if (pruneTwistFlip) {
        h = pruneTwistFlip[pos.tw * 2048 + pos.fl];
        if (h <= bound) {
          const h2 = pruneSliceTwist[pos.sl * 2187 + pos.tw];
          if (h2 > h) h = h2;
          if (h <= bound) {
            const h1 = pruneSliceFlip[pos.sl * 2048 + pos.fl];
            if (h1 > h) h = h1;
          }
        }
      } else {
        h = Math.max(pruneSliceFlip[pos.sl * 2048 + pos.fl], pruneSliceTwist[pos.sl * 2187 + pos.tw]);
      }
      if (h > bound) {
        if (INST) {
          st.p1Pruned++;
          if (h >= 9) st.p1Saturated++;
        }
        return;
      }
      if (bank && bound === bank.depth && h > 0) { enumSuffix(pos.tw, pos.fl, pos.sl, -1); return; }
      recE(pos.tw, pos.fl, pos.sl, 0, -1, bound, h);
    }
    while (!stop) {
      const maxDepth = Math.min(14, (bestLen - 1) - pos.minB);
      if (pos.nextBound > maxDepth) { pos.done = true; st.groupsCompleted++; break; }
      runTree(pos.nextBound);
      if (!stop) pos.nextBound++;
      if (pool.length >= o.candCap) { evaluatePool(); processRescue(); }
      if (o.benchSingleBound) break;
    }
    st.nodesByClass[classOf(pos.minB)] += spent - startSpent;
    st.workByClass[classOf(pos.minB)] += workSpent - startWork;
  }

  if (o.benchPick) {
    const bp = o.benchPick;
    const pos = positions.find((p) => p.v === bp.v && p.tw === bp.tw && p.fl === bp.fl && p.sl === bp.sl);
    if (!pos) throw new Error('benchPick group not found');
    pos.nextBound = bp.bound;
    harvest(pos, Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER);
    return {
      best, bestLen, nodes: spent, work: workSpent, candCount, p2Attempts, rescueAttempts, rescueHits,
      pairEmitted, positions: positions.length, cacheSize: cache.size, stats: st,
    };
  }

  const keyOf = (p) => (p.minTotalLb === Infinity ? p.hRoot + p.minB : p.minTotalLb);
  const classSpent = (cls) => (workCap === Infinity
    ? st.nodesByClass[cls] + (cls === 0 ? st.refineTransitions : 0)
    : st.workByClass[cls] + (cls === 0 ? st.refineWork : 0));
  const shareBudget = workCap === Infinity ? o.nodeBudget : workCap;
  while (spent < o.nodeBudget && workSpent < workCap && bestLen > o.stopLength) {
    const cand = positions
      .filter((p) => !p.done && keyOf(p) < bestLen)
      .filter((p) => !o.tailShares || classSpent(classOf(p.minB)) < o.tailShares[classOf(p.minB)] * shareBudget)
      .sort((a, b) => keyOf(a) - keyOf(b) || a.minB - b.minB)
      .slice(0, 40);
    if (cand.length === 0) break;
    let progressed = false;
    for (const pos of cand) {
      if (spent >= o.nodeBudget || workSpent >= workCap || bestLen <= o.stopLength) break;
      if (pool.length >= o.evalAt) { evaluatePool(); processRescue(); }
      const before = spent;
      const first = pos.nextBound === null;
      harvest(pos, first ? o.sweep1Cap : o.sweep2Cap, first ? o.sweep1Cand : o.sweep2Cand);
      if (spent > before) progressed = true;
      if (pool.length >= o.evalAt) { evaluatePool(); processRescue(); }
    }
    if (pool.length) evaluatePool();
    if (rescue.length) processRescue();
    if (!progressed) break;
  }
  if (pool.length) evaluatePool();
  if (rescue.length) processRescue();
  return {
    best, bestLen, nodes: spent, work: workSpent, candCount, p2Attempts, rescueAttempts, rescueHits,
    pairEmitted, positions: positions.length, cacheSize: cache.size, stats: st,
  };
}

// ---------------------------------------------------------------- round-5 driver
function q8Seed(cube) {
  const budgets = { p1: 1_200_000, p2: 500_000, cand: 500 };
  WORK.n = 0;
  WORK.cap = 8_000_000;
  let best = null;
  for (let axis = 0; axis < 3; axis++) {
    const maxLen = best === null ? 22 : best.length - 1;
    if (maxLen < 14) break;
    let target = cube;
    if (axis > 0) target = multiply(multiply(AXIS_AINV[axis], cube, identityCube()), AXIS_A[axis], identityCube());
    const sol = solveAxis(target, maxLen, budgets);
    if (sol !== null) {
      const mapped = axis === 0 ? sol : sol.map((m) => AXIS_CONJ[axis][m]);
      if (best === null || mapped.length < best.length) best = mapped;
    }
    if (best !== null && best.length <= 17) break;
    if (WORK.n > WORK.cap) break;
  }
  const used = WORK.n;
  WORK.cap = Infinity;
  return { seed: best ?? [], nodes: used };
}

const TOTAL_WORK_CAP = 3750000000;
const NODE_BACKSTOP = 2000000000;
const INT5_OPTS = {"lazyRoots":true,"mitmRadius":7,"lb3":true,"maxPreDepth":3,"tailShares":[0.85,0.15,0],"refineMaxDepth":2};

initTables();
initAxes();
initR3();
initLazy();
initMitm();
initP1X();
getMitm7();
const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const ids = readdirSync(I).sort();
const items = [];
for (const id of ids) {
  const cube = fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  items.push({ id, cube });
}
const seeds = items.map((it) => q8Seed(it.cube));
let workTotal = seeds.reduce((a, s) => a + s.nodes * 10, 0);
const results = [];
for (let i = 0; i < items.length; i++) {
  const allowance = Math.max(0, Math.floor((TOTAL_WORK_CAP - workTotal) / (items.length - i)));
  const r = improveCubeInt5(items[i], seeds[i].seed, { ...INT5_OPTS, nodeBudget: NODE_BACKSTOP, workBudget: allowance });
  workTotal += r.work;
  results.push(r);
}
for (let i = 0; i < ids.length; i++) {
  mkdirSync(join(O, ids[i]), { recursive: true });
  writeFileSync(join(O, ids[i], 'solution.txt'), results[i].best.map((m) => MOVE_NAME[m]).join(' ') + '\n');
}
