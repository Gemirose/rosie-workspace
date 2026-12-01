# GPT 第七轮（2026-12-01 10:24 追加发问，处理 2 分 59 秒）

注：浏览器回传为要点摘要；逐字全文在对话里：https://chatgpt.com/c/6b0d9616-8760-83ec-9cf5-ecbcbc633d05

## 要点
- 后缀表接入收割器底部：每组查一次表、只物化代表元 endpoint，再以 delta 分发给组内成员。八大坑：末步 pairing 重复、交界同面、变体坐标系不一致、预算耗尽恢复须保存 bucket/pair/member 三游标等；另须审计「提前进入 G1 就停止」策略，分 strict-compatible 与 reentry-enabled 两组实验。
- 等效工作量初始权重（1 个 P1 节点 = 1）：Suffix-5 查表 2、Suffix-6 查表 3、扫描一条记录 1、一次 cubie move 5、五步后缀物化 26、六步 31、组成员 delta 8、P2 root bound 5、P2 DFS 节点 1.5、lazy refinement transition 40。保守版：lookup 取 3/5、记录 2、move 10。标定流程：微基准＋端到端 NNLS 拟合＋留出集验证，以多环境最高比率取权重。
- 时间安全线：慢机模型最坏 42–45 秒（不是 20 秒也不是 49 秒）；盈亏平衡超时概率仅约 0.894%，为 +7,600 分扩大预算不划算。
- Suffix 上线后深度 4 重算：建议 D4-medium（20%）测试，保底 10%＋动态扩容至 20%。
- 最克三明治的四类题：短解无方便 G1 中间段；P1 距离短但好 endpoint 很远；须离开再重入 G1；调度有希望但 endpoint 品质差。通用机制：困难题三路组合（long-tail 50%、deep-prefix 35%、diversity/reentry 15%）。
