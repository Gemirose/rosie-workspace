# GPT Round 4 — full answer (received 2026-12-01 08:04 CST, processing 5m39s)
Conversation: https://chatgpt.com/c/6b0d9616-8760-83ec-9cf5-ecbcbc633d05
Question file: GPT_ROUND4_MSG.md. (Prose lightly condensed; ALL numbers, tables and code verbatim.)

## 1. Where we stand
Fresh-set mean 822,802; best 849,691; 4/5 sets >800k; 2/5 >840k; practice 767,584. Need +17,198 to reach 840k mean ≈ 2–3 more move reductions per 10-cube set — achievable without an order-of-magnitude improvement. Endpoint-rescue negative result is decisive: drop it; the bottleneck is DISCOVERING good phase-2 endpoints, not finishing them.

Public architectures of leaders:
| Entry | Architecture | Score |
| lufiaq | Plain JS, exact three-axis P1 table, G1 sandwich | 843,270 |
| gentle-badger-68 | Exact symmetric P1, modulo-3 pruning, tails 0–4 | 835,615 |
| calm-pika-80 | 16-symmetry, three-axis, tails 0–3 | 843,270 |
| el-net | Runtime-generated symmetry-reduced P1 table, six views | 835,615 |
| zesty-condor-53 | 16-symmetry, three-axis G1 sandwich | 843,270 |
Several leaders also mention phase-two MITM tables radius 5–7. WARNING: several entries describe practice-set caches — their practice scores don't prove final-set generalization; our fresh sets are the better signal. Brief confirms: final set newly generated, 60 s total, repo 1 MiB.

## 2. Exact phase-1 pruning — the table
Full joint table d1(C)=d(C,G1) over CO 2187 × EO 2048 × slice 495 = 2,217,093,120 raw. With 16 UD-axis symmetries, EO/slice reduces to 64,430 classes → 64,430 × 2,187 = 140,908,410 entries (Kociemba's standard table). Max distance 12. We already built the symmetry machinery in Round 2.
Memory: raw byte 2217 MB; sym byte 140.91 MB; sym nibble 70.45 MB; sym mod-3 35.23 MB (Uint32 packed 35,227,104 B). One table serves all 3 axes + inverses. Adding byte table to our 192 MB peak → ~333 MB: memory is NOT the obstacle; STARTUP CONSTRUCTION TIME is.
Exactness matters more for sandwich than for optimal IDA*: phase-1 DFS goal IS reaching G1, so the exact table is a perfect heuristic — when remaining depth == exact value, every valid move must decrease it by 1.
Cap-9 cost — published histogram: 0–7: 851,000; 8: 7,950,748; 9: 52,099,000; 10: 76,236,000; 11: 3,771,000; 12: 129. ≥9: 93.75%; ≥10: 56.78%. Fraction of entries exact: cap8 6.25%, cap9 43.22%, cap10 97.32%, cap11 99.99991%. BUT cap-9 and full table make identical decisions when <9 phase-1 moves remain — MEASURE saturation share before paying for the full table.

## 3. Preferred strategy: LAZY EXACT first
Cap-9 entries <9 are exact; =9 means ≥9. A saturated entry is exactly 9 iff some neighbor has exact distance 8; else ≥10. Refine only entries the search actually encounters, cache permanently. Reference implementation (verbatim):

```typescript
const EXACT = 0x80;
const MAX_P1 = 12;
// Initial: 0..8 exact; 9 = unknown, LB 9. During refinement: 9..11 improved LBs; 0x80|d exact.
type NextIndex = (q: number, move: number) => number;
class LazyExactP1 {
    checks = 0; transitions = 0;
    constructor(readonly pdb: Uint8Array, readonly next: NextIndex) {}
    lower(q: number): number { return this.pdb[q] & 15; }
    isExact(q: number): boolean {
        const v = this.pdb[q];
        return v < 9 || (v & EXACT) !== 0 || v === MAX_P1;
    }
    within(q: number, r: number): boolean {   // can q reach G1 in <= r moves?
        ++this.checks;
        const v = this.pdb[q]; const lb = v & 15;
        if (lb > r) return false;
        if (v < 9 || (v & EXACT) !== 0 || lb === MAX_P1) return true;
        if (r >= MAX_P1) return true;
        for (let m = 0; m < 18; ++m) {
            ++this.transitions;
            const nq = this.next(q, m);
            if (this.within(nq, r - 1)) {
                if (lb === r) this.pdb[q] = EXACT | r;
                return true;
            }
        }
        const improved = r + 1;
        this.pdb[q] = improved === MAX_P1 ? EXACT | improved : improved;
        return false;
    }
    distance(q: number): number {
        const initial = this.lower(q);
        if (this.isExact(q)) return initial;
        for (let d = initial; d < MAX_P1; ++d) {
            if (this.within(q, d)) { this.pdb[q] = EXACT | d; return d; }
        }
        this.pdb[q] = EXACT | MAX_P1; return MAX_P1;
    }
}
```
Usage: at premove-group roots `const exactRootDepth = lazy.distance(rootIndex);` In DFS: prune if lower>remaining; if remaining in [9,12) and !isExact and !within(index, remaining) → prune. Budget discipline: count refinement transitions separately; NEVER cache a budget-cutoff as proven failure (the reference has no internal cutoff; recursion is shallow since <9 is exact). Benchmark configs: L0 = cap-9 as-is; L1 = lazy at roots only (FIRST experiment); L2 = roots + selective DFS refinement. Judge by final score at equal calibrated work, not node counts.

## 4. Full exact table at startup — feasible?
Yes technically (leaders do runtime generation; one claims a 4 KB source). Do NOT expand every state × 18 moves. Hybrid: forward BFS through depth 9 (expand depth-8 frontier: 7,950,748 states, 143,113,464 probes; unknown after d9: 80,007,475; after d10: 3,771,241; after d11: 129), then REVERSE SCANNING: scan unknown entries, test neighbors until one has distance == depth → assign depth+1. Dense-layer transition + reverseFill (verbatim):

```typescript
const N_CLASS = 64430; const N_TWIST = 2187;
function nextIndex(index: number, m: number): number {
    const cls = (index / N_TWIST) | 0;
    const twist = index - cls * N_TWIST;
    const v = classMove[cls * 18 + m];
    const nc = v >>> 4; const s = v & 15;
    const nt = twistMoveConj[(m * 16 + s) * N_TWIST + twist];
    return nc * N_TWIST + nt;
}
function reverseFill(p: Uint8Array, depth: number, order: readonly number[]): number {
    let added = 0;
    const bases = new Uint32Array(18); const offsets = new Uint32Array(18);
    for (let cls = 0; cls < N_CLASS; ++cls) {
        const row = cls * N_TWIST;
        for (let j = 0; j < 18; ++j) {
            const m = order[j]; const v = classMove[cls * 18 + m];
            bases[j] = (v >>> 4) * N_TWIST;
            offsets[j] = (m * 16 + (v & 15)) * N_TWIST;
        }
        for (let t = 0; t < N_TWIST; ++t) {
            const i = row + t;
            if (p[i] !== 255) continue;
            for (let j = 0; j < 18; ++j) {
                const nt = twistMoveConj[offsets[j] + t];
                const ni = bases[j] + nt;
                if (p[ni] === depth) { p[i] = depth + 1; ++added; break; }
            }
        }
    }
    return added;
}
// after forward layers through depth 9 (255 = unknown):
const n10 = reverseFill(pdb, 9, order);   // MUST equal 76,236,234
const n11 = reverseFill(pdb, 10, order);  // MUST equal 3,771,112
// remaining 255 → 12; count MUST equal 129. Histogram = correctness test.
```
(Counts as printed by GPT; cross-check against histogram in §2: depth-10 layer 76,236,000 / depth-11 3,771,000 — the assertion values differ slightly from the rounded histogram; treat mismatch as a bug signal and investigate, using our own cap-9 build counts as ground truth.)
CAP-10 milestone: complete depth-8 expansion, all remaining unknown → LB 10. Exact through 9, correct at 10, only ~2.68% of entries need more; lazy-refine the rare 11/12 states. GPT's preferred production architecture: **cap-10 + selective lazy exact**, unless full-exact benchmark proves cheap.
Modulo-3 packing (lossless when parent distance known; adjacent distances differ by ≤1):
```typescript
const DELTA = new Int8Array([0,1,-1, -1,0,1, 1,-1,0]);
childDistance = parentDistance + DELTA[(parentDistance % 3) * 3 + childResidue];
residue(table: Uint32Array, index) = (table[index >>> 4] >>> ((index & 15) << 1)) & 3;
```
Build as bytes first, pack later; benchmark byte/nibble/mod3 separately — smaller ≠ automatically faster in V8.
1 MiB source: embedding the table is impossible (35 MB+ before encoding); leaders ship GENERATION CODE. Options: full build at startup (benchmark), cap-10 build (strong candidate), cap-9 + lazy (lowest risk).
Startup cost accounting (slow regime ~8.5M nodes/s): +2 s startup → 360M nodes left; +5 s → 334.5M; +8 s → 309M; +10 s → 292M; +15 s → 249.5M. A 15 s table must produce equal solutions with ~34% fewer nodes to break even.

## 5. Phase-2 MITM — the other leaderboard clue (HIGH priority)
Our P2 never fails from budget; endpoints are genuinely too far → cheap EXACT rejection of bad endpoints is worth more than more nodes. Radius-7 G1 ball is small: canonical sequence counts by depth: 1, 10, 67, 456, 3,094, 20,984, 142,412, 966,144 → total ≤1,133,168 states before dedup.
Key: `phase2Key(cp, ep, sp) = (cp * 40320 + ep) * 24 + sp` (36 bits, safe integer). Open-addressed hash, SIZE = 1<<21: keysLo Uint32Array 8,388,608 B; keysHi Uint8Array 2,097,152 B; metadata Uint8Array 2,097,152 B (meta = (distance << 4) | moveIndex over the 10 P2 moves); temp BFS queue ≤4,532,672 B; peak ≈17.1 MB, permanent ≈12.6 MB, load factor ≤54%.
Construction: expand only through depth 6 (≤167,024 canonical sequences → ≤1.67M transitions); target <2 s startup, measure it.
Use: remaining r ≤ 7 → exact lookup (solve or exhaustive reject); r > 7 → existing IDA* with the final ≤7 subtree replaced by lookup. MUST compare both key components — never treat a hash collision as a match. Synergy with deep tails (target 17): (A=8,B=2,r=7), (9,2,6), (9,3,5), (9,4,4), (10,4,3) — most endpoints fully evaluated by ONE lookup. Instrument P2 time before/after.

## 6. Tails depth 3–4: bring them back (selectively)
Depth-3 = another experiment; depth-4 = selective only. The old external 0-hits result doesn't transfer to grouped integrated search + exact pruning + MITM lookups. Why tails matter: a sandwich A·H·B whose best decomposition needs B=4 is INVISIBLE at maxB=2; inverting swaps A/B but can't make both ≤2. It's a coverage issue, not move ordering.
Canonical tail counts (pre-filter): d0 1, d1 18, d2 243, d3 3,240, d4 43,254. KEY OPTIMIZATION — group tails cube-independently: G1·Bi·C = G1·Bj·C ⟺ G1·Bi = G1·Bj (right-multiplication by C preserves coset equality). Build the whole tail-group TEMPLATE once from the solved cube; per cube only compute root = compose(template.representative, cube) and its raw phase-1 coordinate. Stored deltas stay valid: (Bi·C)(B0·C)^−1 = Bi·B0^−1. Precompute templates at startup; materialize tasks lazily.
Ranking: for a group with shortest tail b and exact root distance d: minimumOuterCost = b + d; maxMiddleLength = bestLength − 1 − minimumOuterCost (<0 → cannot improve). Priority heuristic: aDepth + tailLength + depthPenalty × (aDepth − exactRootDepth), depthPenalty=1 initially. Do NOT discard a longer-tail group because its parent tail's bound is poor (left multiplication doesn't preserve the Lipschitz property).
Initial budget shares (of ~313M post-seed): d0 10% (31.3M), d1 25% (78.3M), d2 35% (109.5M), d3 25% (78.3M), d4 5% (15.7M). For d3/d4 start with phase-1 excess 0,1,2 only. If d3 still yields zero under exact pruning + MITM, cut it again.

## 7. Stubborn cubes diagnosis
Practice 20 and both 19s are definitely suboptimal: ≥4 recoverable moves (20→≤18, 19→≤18, 19→≤18). Don't guess — build an OFFLINE decomposition oracle (dev-only, long budget; for fresh cubes the inverse scramble is a known upper bound; submitted program still sees only facelets). For every short reference solution, enumerate every contiguous G1-compatible middle segment per axis and record {referenceLength, aLength, bLength, hLength, exactPhase1Distance, phase1Excess, groupScheduled, depthScheduled, endpointVisited}. Interpretation:
- no decomposition with B≤2 → increase tail coverage
- decomposition exists with A = h1 → root ordering / exact pruning
- needs A = h1+3 or more → phase-1 excess-depth coverage
- group exists, never scheduled → scheduler starvation
- searched but path unreached → phase-1 node expenditure
- endpoint reached but rejected → bound/boundary bug
- endpoint reached, P2 bound exhaustively fails → that endpoint can't realize the finish
Premoves on the other side are NOT a new family (inverse variants already swap A/B). Missing family = longer unrestricted outer segment on each side of a useful G1 middle.
Three-axis lockstep clarification: for a search whose goal is reaching ANY G1 subgroup, the aggregate bound is the MIN over eligible axes (drop an axis when its bound exceeds remaining depth). MAX is only for unrestricted optimal solving. Confusing them would wrongly prune valid sandwiches.

## 8. PDB priority ranking
1. Exact joint CO/EO/slice 16-sym (best) 2. Cap-10 joint + lazy (preferred practical) 3. Cap-9 + lazy (cheapest) 4. Max of pairwise tables (cheap pre-filter/fallback) 5. Partial corner PDB (low) 6. Full corner PDB (do NOT revisit — also note: corner distance-to-solved is NOT a valid phase-1 LB since G1 leaves corner permutation unsolved) 7. Exact P2 radius-7 DB (high priority).

## 9. Build plan (branch from int3, int3 stays untouched)
Phase A (first ~3 h): instrumentation + L1 lazy roots. Counters: initWork, p1Nodes, p1Pruned, p1Saturated, p1Refined, p1RefineTransitions, groupsStarted/Completed, endpoints, p2Nodes, p2Attempts, p2ExactRejects, hitsByTailDepth[], movesSavedByTailDepth[], nodesByTailDepth[]. Also histogram of (phase1Remaining − phase1LowerBound). Pass: score up, or equal score at meaningfully less calibrated work.
Phase B (~3–7 h): P2 MITM — test M0 (current) vs M6 vs M7. Measure startup, peak RSS, endpoint rejections/s, P2 nodes, total time, score. M6 may beat M7 on cache behavior.
Phase C (~7–13 h): cap-10, then full-exact construction; modes cap9-lazy / cap10-lazy / exact-byte / exact-nibble / exact-mod3 as DEV configs. STOP RULE: if full exact eats search time without endpoint-throughput/score gains, abandon it, keep cap-10/lazy.
Phase D (~13–21 h): shared tail templates + d3/selective d4. Experiments at CONSTANT total work: Control (100/0/0), T3-light (85/15/0), T3-balanced (70/30/0), T4-light (70/25/5), T4-heavy (60/30/10) for depths (0–2 / 3 / 4).
Phase E (~21–28 h): offline decomposition diagnostics on stubborn cubes; fix what it identifies (scheduling, excess depth, endpoint eval). Keep fairness — no cube monopolizes budget.
Phase F (final hours): freeze + validate — paired fresh-set eval of finalists, slow-regime stress (RSS, runtime, determinism, validity), swap only on a clear win.

## 10. Budget accounting — weighted work units (IMPORTANT)
The 377M raw-node budget does NOT transfer: exact pruning adds random memory accesses; refinement work isn't in node counters. Use deterministic weighted work:
work = p1Nodes·W_P1 + p2Nodes·W_P2 + refinementTransitions·W_REFINE + mitmLookups·W_MITM + endpoints·W_ENDPOINT + rootConstructions·W_ROOT.
Calibrate weights on the slow regime; weights/caps fixed in the submitted program; wall-clock only for offline calibration. GPT's safe sketch: 6 s init+overhead, 48 s conservative target, ≈357M weighted units, 12 s margin (assumes accurate calibration; grading CPU unknown). Monitor process RSS, not just V8 heap (typed-array backing stores).

## 11. Forecasts (GPT's, explicitly subjective)
int3 measured 822,802 → P1 exactness+scheduling 825–837k → +P2 MITM 828–842k → +selective tails 3–4 832–848k → successful full-exact 836–852k. Probabilities: 70–80% find a config meaningfully better than int3; 35–50% reach >840k mean on our five sets; 25–40% hold that on broader held-out sets. Cannot estimate P(first place) — rivals' hidden-set performance unknown, possible optimal-solver ties. Sampling noise: between-set SD ≈25,087 → use PAIRED comparisons on identical cubes. Better metric: regret vs a long-budget reference solver's best-known score per set.

## 12. GPT's int4 config + final ranking
```typescript
const CONFIG_INT4 = {
    seed: "q8",
    phase1: "cap10-lazy-exact",
    phase2: "dual-pdb-plus-mitm7",
    groupPremoves: true,
    pairFirstQuarterTurns: true,
    pairLastPhase1QuarterTurns: true,
    maxTailDepth: 4,
    tailBudgetShares: [0.10, 0.25, 0.35, 0.25, 0.05], // depths 0..4
    endpointRescue: false,
    globalWeightedBudget: "calibrate-offline",
    deterministic: true
};
```
Priority: 1 lazy exact roots → 2 MITM7 → 3 cap-10 → 4 depth-3 grouped premoves → 5 full exact (startup cost decides) → 6 selective depth-4 → 7 mod3/nibble packing → 8 richer P2 retries (ruled out by our data). GPT has NOT compiled/benchmarked any of this against our source; startup costs and forecasts are the principal uncertainties. Keep int3 live unless int4 beats it on practice AND paired five-fresh-set mean AND additional held-out sets AND slow-regime tests.
