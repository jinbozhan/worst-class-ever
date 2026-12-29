# M0 工程底座

上级设计：`../12-29-worst-class-rebuild/design.md` 第 2、10 节。

## 范围
工具链、目录与依赖边界、CI、规范、署名、可打开的空页面（标题 + 关于）。不含玩法。

## 验收
- [x] 干净安装后 `pnpm check`、`pnpm test`、`pnpm build`、`pnpm test:e2e` 全部通过
- [x] 自动化测试证明：`sim` 使用 `window` 编译失败；`bots` 导入 `sim` 会 lint 失败；仿真层使用 `Math.random` 会 lint 失败
- [x] 不支持 WebGL2 时显示明确提示
- [x] README、`LICENSE`、`NOTICE`、游戏内“关于”注明参考项目
- [x] `.trellis/spec/` 写入项目规范，删除不适用模板
