# GPT Round 8 — digest (friend's fragments decode + evaluation)

Full answer is in the ChatGPT conversation (Rubik's thread); this is the working digest.

## Decode ranking (GPT's best guess)
1. **i009 = a practice instance ID; "V 五分之二" = Variant 2 / Variant 5 (speech-to-text read "2/5" as a fraction); "第17步" = target a 17-move solution.** Our solver has 6 variants (3 axes × fwd/inv), same as min2phase's 0–5 numbering; V2/V5 would be one axis's forward+inverse pair. Plausible but unconfirmed — must check our own variant numbering before assuming which axis.
2. V2/V5 = two solver configs combined (short-tail/high-excess + long-tail/low-excess, shared incumbent).
3. Literal 2/5 = allocate 40% budget — GPT advises against (we've measured stubborn cubes eating budget with zero gain).
4. V-perm (CFOP PLL) — unlikely, excluded unless friend gives a formula.
5. A local replacement at move 17 of a specific solution — low.

## Key correction from GPT (important)
- par = scrambleLen − 2 does NOT imply a solution 2 shorter exists. L − par = (L − L*, our slack) + (L* − par, the instance's own gap). Some cubes may already be optimal; the real question is L − L* per cube (matches our earlier OSR discussion).
- Score math: on the par-13 cube, 15→14 = +8,891 total; 15→13 = +19,911. On the par-18 cube, 20→19 = +7,001; →18 = +15,200; →17 = +15,200 (no extra beyond par).
- GPT flagged a data discrepancy: official spec says scrambles are 16–18 moves, but our per-cube report mentioned 15 and 20. NOTE from our own data: the dev-runner JSONs' "len" field is the scramble length as recorded by our runner; practice scrambles per requirements are 16–18 — the 15/20 values seen in some run files likely come from regenerated dev sets with different ordering/lengths. Treat GPT's flag as "verify which field we quoted" — the numbers I relayed to the user at 12:39 came straight from those run files.

## If V2/V5 is real, how to land it
- We already search all 6 variants; value would be in CONCENTRATING on under-covered variant/premove groups for hard cubes, tested by ablation (all-6 vs V2-only vs V5-only vs V2+V5, tail 0–4, excess 0–4, equal equivalent-work budgets).
- Dual-target pools: 70% incumbent−1 (safe gains) + 30% incumbent−2/target-17 breakthrough pool, sharing incumbents and completed tasks.
- NEVER hardcode per-instance config (if cubeId === "i009"); choose attack axis dynamically from variant stats.

## New cheap experiment idea
- Local equivalent-segment replacement (FMC-style): take existing solutions, replace 6–10-move windows with shorter equivalent sequences via the radius-4 MITM ball (~46,741 states, ~1.84 MB, exact ≤8). Test offline on hundreds of existing solutions; if hit rate ~0, drop it. Worth one offline probe for int6.

## Three questions to send the friend (GPT's wording, ready to forward)
1. 你说的 I009 是比赛第 i009 颗魔方吗？V 五分之二是指 V2 和 V5 两个搜索变体，还是 2/5 的比例？
2. 你说的第 17 步，是指最终总共只用 17 步解开，还是在原解的第 17 个转动处做某种替换？
3. 这个方法具体需要什么操作？是换朝向、正逆组合、增加预移步数，还是替换某一段魔方公式？能不能直接给一个参数组合或公式作为例子？
