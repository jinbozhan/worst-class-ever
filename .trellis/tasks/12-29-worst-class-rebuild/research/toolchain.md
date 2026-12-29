# 工具链核对（npm registry，2026-12-29）

| 包 | 最新 | 约束 |
|---|---|---|
| vitest | 5.1.2 | Node ^22.12 / ^24 / ≥26 |
| vite | 8.4.6 | Node ^20.19 / ≥22.12 |
| typescript | 7.1.2 | — |
| typescript-eslint | 8.79.0 | **TypeScript ≥4.8.4 且 <6.1** |
| eslint | 10.17.0 | Node ^20.19 / ^22.13 / ≥24 |
| three | 0.188.0 | — |
| react | 19.3.1 | — |
| zustand | 5.1.1 | — |
| @playwright/test | 1.66.1 | Node ≥20 |

本机：Node 20.20.2，pnpm 11.17.0，Trellis 0.6.8。

结论：
1. 本机 Node 20 不满足 Vitest 5，项目固定 Node 24；由 pnpm 按项目管理，不改系统 Node。M0 验证。
2. TypeScript 用 6.0.3。7.x 暂不能配 typescript-eslint 的类型感知规则；等其支持后再升。
