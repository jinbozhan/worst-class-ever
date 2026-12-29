# 架构

分层与理由见 `docs/adr/0001-layers.md`，允许的依赖以 `layers.config.ts` 为准。

| 要写的内容 | 位置 |
|---|---|
| 碰撞、寻路、随机数，跨层共享的类型 | `src/core` |
| 规则、状态、数值、地图 | `src/sim` |
| AI 决策、平衡测试用的模拟玩家 | `src/bots` |
| 固定步长循环、录制回放 | `src/match` |
| 某阵营能看到什么、事件文案 | `src/view` |
| 用户可见文字 | `src/ui/strings.ts` |

- 玩家与 AI 共用同一条规则路径，不为其中一方写特例。
- 数值写进 `Rules`，不写成模块常量。
- 随机数用 `core/rng.ts`，每种用途用 `deriveRng(seed, '名称')` 开独立流。
- 老师可见的数据不得含身份字段。
