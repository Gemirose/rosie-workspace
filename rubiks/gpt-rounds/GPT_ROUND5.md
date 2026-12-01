# GPT Round 5 — full answer (received 2026-12-01 09:56 CST, processing 6m14s)

Question: ~/workspace/makefun-rubiks/v4/GPT_ROUND5_MSG.md
Conversation: https://chatgpt.com/c/6b0d9616-8760-83ec-9cf5-ecbcbc633d05
Record note: prose lightly condensed; ALL numbers, tables, configs and code verbatim.

## Headline
"int5 的重点不是更大的表，而是更便宜的 Phase-1 收割" — the architecture already has championship potential; the remaining problem is doing more effective search inside the safe time budget.

Reprioritized plan:
| 优先级 | 方向 | 理由 |
|---|---|---|
| 1 | Phase-1 后缀路径表（P1 MITM / suffix bank） | 直接消除 DFS 底部的大量搜索 |
| 2 | 热循环专用化、移动遮罩 | 降低现有 97ns/节点 |
| 3 | 自适应节点调度 | 同样预算找到更多有效解 |
| 4 | 选择性深度 4 尾巴 | 扩大真正缺失的解空间 |
| 5 | 全对称精确 P1 表 | 启动及内存风险较高 |
| 6 | 任何进一步 P2 优化 | 实测已证明不是瓶颈 |

## 1. Hot loop: how far can 97ns go?
97ns/node ≈ 10.31M nodes/s. Targets: 85ns = 1.14× (conservative, worth doing); 75ns = 1.29× (reasonable engineering goal); 65–70ns = 1.39–1.49× (int5 ideal); 50ns = 1.94× (unlikely from micro-opts alone).
Amdahl: hot loop is 68% of time. At 70ns: hot-loop throughput +38.6%, total time −18.9%, equivalent budget at same time = 284M, a 60s workload becomes 48.6s (model, not measured). So cutting the hottest part by ¼–⅓ may be enough to unlock the 377M config at ~49s.

### 1.1 Fuse coordinate transition + PDB lookup; strongest filter first; lazy third coordinate
Test order TF → TS → FS offline (record each of the 6 orders' rejection rate and time; fix the fastest — don't assume). Hoist parent row offsets out of the move loop; no object-wrapped coords, no generic heuristic() call, no full Math.max per node — compare directly and early-out:
```typescript
const tb = t * 18, fb = f * 18, sb = s * 18;
// in move loop:
const nt = twistMove[tb + m];
const nf = flipMove[fb + m];
if (tfPrun[(nt << 11) + nf] > remaining) continue;   // LB3 first
const ns = sliceMove[sb + m];
if (tsPrun[nt * 495 + ns] > remaining) continue;
if (fsPrun[nf * 495 + ns] > remaining) continue;
```

### 1.2 Precompute move tables as PDB index offsets (A/B test; extra ~462KB; integer multiply is fast, extra loads may not pay)
```typescript
const twistMoveTF = new Uint32Array(2187 * 18);
const twistMoveTS = new Uint32Array(2187 * 18);
const flipMoveFS  = new Uint32Array(2048 * 18);
for (let i = 0; i < twistMove.length; ++i) { twistMoveTF[i] = twistMove[i] << 11; twistMoveTS[i] = twistMove[i] * 495; }
for (let i = 0; i < flipMove.length; ++i) { flipMoveFS[i] = flipMove[i] * 495; }
// lookup: tfPrun[twistMoveTF[ti] + nf], tsPrun[twistMoveTS[ti] + ns], fsPrun[flipMoveFS[fi] + ns]
```

### 1.3 Specialize the DFS
Split dfsSeed / dfsHarvest; harvest version hard-codes pairFinalMove=true, useLB3=true, collectEndpoints=true; inner loop should be only: read move → transition → bound filter → recurse. No callbacks, dynamic config, property access, or meter.take() calls per node. Diagnose locally with `node --trace-opt --trace-deopt` and `node --prof` + `--prof-process`; fix deopts before bit tricks.

### 1.4 Legal move masks
Precompute LEGAL[7] as Uint32 bitmasks; iterate via `bit = mask & -mask; m = 31 - Math.clz32(bit)`. Also A/B test precomputed fixed move lists (clz32 not guaranteed faster on every CPU).

### 1.5 Same-face power skip (REDUCES node count, not just ns/node)
If a face's first power gives childH > r, the other two powers of that face are within 1 HTM of that child, so their bounds are ≥ r and cannot enter G1 within r−1 — skip the whole face: `if (childH > r) { mask &= ~FACE_MASK[face]; continue; }`. Valid for consistent PDB bounds incl. our 3-table max (same trick exists in min2phase). Keep node-counting conventions consistent in A/B tests.

### 1.6 Bigger: PDB-stored move masks (downMask / nonUpMask)
For each exact projection PDB define downMask[q] = moves with h(child) === h(q)−1; nonUpMask[q] = moves with h(child) ≤ h(q). At a parent: r < h → none; r === h → downMask only; r === h+1 → nonUpMask; r ≥ h+2 → all. Intersect the three tables' masks with LEGAL; only surviving moves need coordinate transitions. Memory: LB3 downMask only 17,915,904 B; LB3 both masks 35,831,808 B; all three downMasks 26,301,204 B; all six 52,602,408 B. At 396MB peak RSS, start with LB3 downMask only. Can be filled during the LB3 BFS (when a state is discovered at depth d+1, add the inverse move to its downMask; also update same-layer discoveries).

## 2. NEW #1 IDEA: Phase-1 suffix path bank (P1 MITM on raw coordinates)
Precompute ALL legal suffixes S of length k that land in G1, grouped by q(S⁻¹) (raw phase-1 coordinate of the inverse). At DFS remaining === k, look up current raw coordinate and enumerate only real G1-entering suffixes — no IDA for the last k steps. Stores PATHS, not bounds.
CRITICAL correctness point: must keep ALL suffixes per coordinate — different suffixes with the same raw P1 coordinate give different CP/EP/SP endpoints (we harvest endpoints, not any G1 path). This is the fundamental difference from a PDB.
Path counts (canonical pruning, last-move pairing keeps only R/F/L/B forward quarter as final representative):
| suffix length | all canonical paths | stored after pairing |
|---|---|---|
| 3 | 3,240 | 720 |
| 4 | 43,254 | 9,612 |
| 5 | 577,368 | 128,304 |
| 6 | 7,706,988 | 1,712,664 |
Memory/build: Suffix-4 ≈ 0.34MB resident (0.13MB build temp); Suffix-5 ≈ 3.12MB (1.05MB temp). Suffix-5 build = 128,304 paths × 5 inverse transitions = 641,520 raw transitions + enumeration/hash inserts. Test Suffix-4 first, then Suffix-5.
Integration: after the node's bound check, if remaining === bank.depth, enumerate bank entries for rawKey(t,f,s); check junction legality vs previousMove; writePath; call existing endpoint materialization / grouping / pairing / P2. If the DFS is resumable, save the bucket cursor so a mid-bucket budget stop doesn't duplicate/skip paths. Reproduce any extra DFS rules (e.g. no-leave-G1) in the bank path for zero-behavior-change comparison.
Adoption gate: fixed cube/variant/group/depth/order/pairing/bound — endpoint sequence + checksum IDENTICAL to old code, and Suffix-5 time 60–80% of old (GPT's worth-adopting threshold, not a measurement).
Reference implementation (verbatim from GPT; it states the sequence counts were核算ed but the code was NOT compiled/verified against our solver — verify before trusting):

```typescript
type RawStep = (q: number, m: number) => number;

const p1Face = (m: number): number => (m / 3) | 0;

const p1Inverse = (m: number): number => {
    const p = m % 3;
    return p === 0 ? m + 2 : p === 2 ? m - 2 : m;
};

function p1Legal(prev: number, m: number): boolean {
    if (prev < 0) return true;
    const a = p1Face(prev);
    const b = p1Face(m);
    return a !== b && a - b !== 3;
}

function p1FinalRepresentative(m: number): boolean {
    // R, F, L, B forward quarter turn.
    return m % 3 === 0 && p1Face(m) % 3 !== 0;
}

class P1SuffixBank {
    readonly depth: number;
    readonly keys: Uint32Array;
    readonly heads: Uint32Array;
    // 1-based records; 0 means end.
    readonly codes: Uint32Array;
    readonly links: Uint32Array;
    private readonly mask: number;
    private count = 0;

    constructor(depth: 4 | 5, goal: number, step: RawStep) {
        this.depth = depth;
        const capacity = depth === 4 ? 9612 : 128304;
        const slots = depth === 4 ? 1 << 15 : 1 << 18;
        this.mask = slots - 1;
        this.keys = new Uint32Array(slots);
        this.heads = new Uint32Array(slots);
        this.codes = new Uint32Array(capacity + 1);
        this.links = new Uint32Array(capacity + 1);
        // build-time only
        const tails = new Uint32Array(slots);
        const path = new Uint8Array(depth);

        const add = (q: number, code: number) => {
            q >>>= 0;
            let slot = this.hash(q);
            while (this.heads[slot] !== 0 && this.keys[slot] !== q) {
                slot = (slot + 1) & this.mask;
            }
            const id = ++this.count;
            if (id > capacity) throw new Error("Suffix bank overflow");
            this.codes[id] = code;
            if (this.heads[slot] === 0) {
                this.keys[slot] = q;
                this.heads[slot] = id;
            } else {
                this.links[tails[slot]] = id;
            }
            tails[slot] = id;
        };

        const visit = (d: number, prev: number, code: number): void => {
            if (d === depth) {
                // q = coordinate(S^-1)
                let q = goal;
                for (let i = depth - 1; i >= 0; --i) {
                    q = step(q, p1Inverse(path[i]));
                }
                add(q, code);
                return;
            }
            for (let m = 0; m < 18; ++m) {
                if (!p1Legal(prev, m)) continue;
                if (d === depth - 1 && !p1FinalRepresentative(m)) continue;
                path[d] = m;
                visit(d + 1, m, (code << 5) | m);
            }
        };

        visit(0, -1, 0);
        if (this.count !== capacity) {
            throw new Error("Unexpected suffix count: " + this.count);
        }
    }

    private hash(q: number): number {
        q = Math.imul(q ^ (q >>> 16), 0x45d9f3b);
        q = Math.imul(q ^ (q >>> 16), 0x45d9f3b);
        return (q ^ (q >>> 16)) & this.mask;
    }

    head(q: number): number {
        q >>>= 0;
        let slot = this.hash(q);
        while (this.heads[slot] !== 0) {
            if (this.keys[slot] === q) return this.heads[slot];
            slot = (slot + 1) & this.mask;
        }
        return 0;
    }

    firstMove(code: number): number {
        return code >>> (5 * (this.depth - 1));
    }

    writePath(code: number, destination: Uint8Array | Int8Array, offset: number): void {
        for (let i = 0; i < this.depth; ++i) {
            destination[offset + i] = (code >>> (5 * (this.depth - 1 - i))) & 31;
        }
    }

    get pathCount(): number { return this.count; }
}
```
Raw key/step for our (twist, flip, slice) split:
```typescript
function rawKey(t: number, f: number, s: number): number {
    return ((t << 20) | (f << 9) | s) >>> 0;
}
function rawStep(q: number, m: number): number {
    const t = q >>> 20;
    const f = (q >>> 9) & 2047;
    const s = q & 511;
    return rawKey(twistMove[t * 18 + m], flipMove[f * 18 + m], sliceMove[s * 18 + m]);
}
// const bank = new P1SuffixBank(5, rawKey(goalTwist, goalFlip, goalSlice), rawStep);
```

## 3. Adaptive budget: allocate by expected SCORE gain, not by "hardest cube"
"难颗" ≠ "值得继续搜的颗". Difficulty signals ranked by reliability: (1) current best >18 (a shorter solution provably exists), (2) work spent + unfinished coverage, (3) effective endpoints per million work, (4) # of unsearched groups/depths that could improve the incumbent, (5) recent improvement (sparse), (6) root slack — measures bound looseness, NOT cube difficulty; do NOT allocate whole-cube budget by root slack.
Three pools (example split at ~377M-equivalent total work, q8 seed ≈64M): base coverage 120M, adaptive top-up 145M, selective depth-4 35M, final reserve 13M. Keep the proven 85/15 depth 0–2 / depth 3 shares inside base+topup.
Pool A: each cube ~12M equivalent work in existing group/depth order; exit immediately if best ≤14 (all pars ≥14); 15–16 deprioritize but don't exit.
Pool B: deterministic quanta of 0.5M–2M; priority = expectedOneMoveGain(best) × guarantee / (fairness × drought), where expectedOneMoveGain averages 800×[(min(1,par/(L−1)))² − (min(1,par/L))²] over par 14..16; guarantee 1.6 if best>18, 1.1 if =18, else 1.0; fairness = 1 + totalSpent/20M; drought = 1 + spentSinceHit/12M. Improvement resets spentSinceHit only. ~Every 5th quantum force-pick an under-served cube (exploration). Weights are initial experiment values, NOT fitted. If the fancy priority doesn't beat the current least-spent-among-longest scheduler in paired tests, keep the current one.
Pool C (depth-4 eligibility): A = best ≥19 + base coverage done (high); B = best 17–18 with depth 0–3 substantially searched (medium); C = best ≤16 (don't open). Pre-filter groups with raw LB3: middleAllowance = best − 1 − (tailLength + phase1LowerBound); prioritize tailLength===4 && middleAllowance ≥ 3 (ordering only, not a completeness prune; keep some non-min-h1 groups to avoid LB3 bias lock-in).
```typescript
const DEPTH4_CONFIG = {
    groupsPerVariant: 64,
    maxPerCube: 12_000_000,
    quantum: 500_000,
    globalShare: 0.10,
    exactifyAllRoots: false,
    phase1Excess: [0, 1, 2]
};
```
GPT explicitly endorses our depth-3 no-full-refinement decision; depth-4 groups are even more numerous.

## 4. Symmetric full exact table: demoted to backup experiment
Worth an independent experiment, NOT an int5 requirement. Memory recheck (peak already 396MB): +modulo-3 table → 431.2MB; +4-bit table → 466.4MB; +byte table → 536.9MB (OVER). Standard structure: 64,430 sym classes × 2,187 twist = 140,908,410 entries, max distance 12; use the 2-bit modulo-3 packed form (Uint32Array of ceil(size/16), value 3 = undiscovered; get/set via shifts — code in the round-5 answer), never stack a 140MB byte table on the current RSS.
Build-time reality: depth-8 frontier 7,950,748; ×18 moves = 143,113,464 transitions; unknowns after depth 9: 80,007,475; after depth 10: 3,771,241; the forward+reverse-scan scheme needs >226M transition probes → >45M probes/s for a 5s build, before symmetry ops/stabilizers/bit I/O/scans/JIT warmup. STOP RULE: build only the symmetry machinery + a small benchmark first; if expanding the depth-8 frontier alone takes >4–5s, abandon the 5s full table. Judge by T_init + T_seed + T_harvest, not node reduction (the 35.2MB table vs current ~6.6MB of PDB data may slow the 97ns loop via cache misses).

## 5. Phase-1 negative-result transposition cache (later experiment)
Cache PROVEN phase-1 dead ends keyed by (rawCoord q, remaining, lastFace): if a full search proved no legal suffix enters G1 at that depth, later identical keys skip instantly. NEVER cache: G1 reached but P2 too long; budget exhaustion; incumbent-driven early exit. Direct-mapped, full-key compare (collisions only overwrite, never false-prune): TT_SIZE 1<<19, keys Uint32Array + tags Uint8Array ≈ 2.62MB; tag = 1 + (remaining<<3) + lastFace; slot = imul(q ^ imul(tag, 0x9e3779b1), 0x85ebca6b) & mask. Use only at remaining ≈6–8 (above the suffix bank's layers). Hit rate unknown — do it after the suffix bank, not before. Include in the key any extra path restrictions that affect legal suffixes.

## 6. Budget accounting MUST change: equivalent-work budget
Suffix lookups replace dozens of DFS transitions and can emit multiple endpoints, so a raw DFS-node cap misprices the new engine. Use deterministic equivalent-work: counters {p1Nodes, suffixLookups, suffixPaths, ttLookups, endpoints, p2Nodes, rootRefineTransitions} × fixed integer weights calibrated offline (write the weights into the submission; never wall-clock). Lazy-refine transitions ≈15–40 P1 nodes MUST be charged. Don't recompute the 7-counter sum in the hot loop — each searcher holds a local remaining-work allowance and settles at quantum end; no early return may漏记 (undercharge).

## 7. Experiment plan (each branch A/B'd alone against untouched int4)
| 实验 | 改动 | 采用门槛 |
|---|---|---|
| H1 | 查表顺序、提前拒绝、内联 | ≥10% 热循环收益 |
| H2 | 预计算 row offsets、move mask | 有额外实测收益 |
| H3 | LB3 downMask | 端到端加速且 RSS 安全 |
| S4 | Phase-1 suffix-4 | endpoint 枚举一致、总耗时降低 |
| S5 | Phase-1 suffix-5 | 比 S4 或原版更快 |
| A1 | 自适应预算 | 相同工作量下 paired score 提高 |
| D4 | 选择性深度 4 | 边际分数收益优于普通追加 |
| TT | 负结果 cache | 命中节省 > 查询成本 |
| E1 | 完整对称表 | 前面方案不足时才深入 |
Four benchmarks: (1) fixed search-tree (same cube/group/P1 depth, full harvest; endpoint count + checksum + wall) for zero-behavior-change proof; (2) fixed equivalent-work score comparison; (3) slow-machine total (init+seed+harvest+verify) targeting 48–50s, not hugging 60s; (4) truly held-out NEW sets for the final decision (old five sets for paired comparison only). For Suffix-5 track separately: DFS nodes/s, P1 tasks/s, endpoints/s.

## 8. Score outlook (GPT, explicitly low-confidence engineering targets, not measurements)
| 阶段 | 新鲜集均分 |
|---|---|
| int4 230M（正式版，实测） | 842,863 |
| 安全解锁 377M（实测已达到） | 850,463 |
| 加速＋更好的预算配置 | 850–860K |
| P1 后缀表＋选择性深度 4 | 855–870K |
850K is already measured — it's an engineering problem now. 855–860K = int5's main target. >870K needs higher coverage efficiency or friendlier scrambles. Final-set optimum varies by scramble; the meaningful metric is the gap to a strong reference solver on the SAME cubes.

## 9. GPT's proposed int5 config
```typescript
const INT5 = {
    seed: "q8",
    pruning: "LB3",
    lazyExactRoot: true,
    lazyExactDFS: false,
    phase1SuffixBank: 5,
    phase1MoveMasks: "LB3-down",
    phase1NegativeTT: "benchmark",
    groupedPremoves: true,
    pairFirstMove: true,
    pairLastMove: true,
    normalTailShares: [0.85, 0.15],   // depth 0–2 / depth 3
    selectiveDepth4: true,
    depth4BudgetShare: 0.10,
    depth4MinIncumbent: 17,
    phase2MITMRadius: 7,
    endpointRescue: false,
    adaptiveBudget: true,
    globalBudget: "offline-calibrated",  // NOT a hard-coded 377M
    deterministic: true
};
```
Masks / negative TT / suffix-5 must each earn their place by benchmark. If only three things fit: (1) suffix-4/5, (2) hot loop 97ns → 70–75ns, (3) adaptive budget + selective depth-4. Closing line: "int4 已经证明算法方向正确。int5 应该做的是消除无效搜索，而不只是让无效搜索跑得更快。"
