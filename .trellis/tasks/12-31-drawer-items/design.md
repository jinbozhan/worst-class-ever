# 设计

```text
posture（开抽屉）─► items:rollItem ─► state.items.slot: empty → drawer
interaction（对准按 E）─► items:takeItem ─► drawer → hand
items:itemSystem（按 Q）─► state.projectiles ─► projectiles:land ─► smokes / peels / 老师定身
perception:createSight ◄── smokes 挡视线；老师定身时看不见
```

| 决定 | 理由 |
|---|---|
| 道具放在 `GameState.items`，不放进每个学生 | 只有玩家有；老师模式里恒为空，不会泄露身份 |
| 准星判定仍只有 `desk.ts:aimedSlot` 一份 | 规则、描边、按钮文字一致 |
| 老师定身、滑倒时不再察觉动作 | 否则定身期间怀疑照涨，道具没有意义；误抓的 1.5 秒同样适用 |
| 香蕉皮落在桌上会滑回地面 | 否则永远踩不到 |

回滚：全部改动在 `feat/drawer-items`，合并前 8900 不变。
