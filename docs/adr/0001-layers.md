# ADR 0001：分层与依赖方向

状态：已采纳，2026-12-29

## 背景

参考项目把主循环、规则、AI 和文案集中在两个大文件里，AI 能读到全部状态，“不许偷看身份”只靠约定。

## 决定

```text
core ◄── sim ◄── match ──► bots ──► core
              ▲
              └── view ◄── render / audio / ui ◄── app
```

- 规则只存在于 `sim`，玩家和 AI 都通过同一种命令驱动它。
- `bots` 不能导入 `sim`，只能使用传给它的观察数据。
- 表现层不能导入 `sim`，只能使用 `view` 按阵营投影后的数据。
- `core` `sim` `bots` `match` `view` 不含 DOM，也不使用 `Math.random` 和 `Date`。

允许的依赖写在 `layers.config.ts`，由 ESLint 执行，`tests/architecture.test.ts` 验证规则确实生效。

## 代价

新增一种信息需要依次经过状态、投影、表现三处。
