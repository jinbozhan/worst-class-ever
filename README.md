# 最差一届

浏览器里玩的 3D 课堂潜行游戏：当捣蛋学生，或者当抓他们的老师。

> 开发中。当前完成工程底座，还不能玩。

## 运行

需要 [pnpm](https://pnpm.io) 11。项目所需的 Node 24 由 pnpm 自动下载，不影响系统版本。

```bash
pnpm install
pnpm dev
```

## 检查

```bash
pnpm check      # 格式、lint、类型
pnpm test       # 单元与架构测试
pnpm build      # 构建并检查体积
pnpm test:e2e   # 浏览器测试，需先构建；首次运行 pnpm exec playwright install chromium
```

## 结构

```text
src/core    数学、随机数等基础          src/render  Three.js 画面
src/sim     游戏规则                    src/audio   声音
src/bots    AI                          src/input   键鼠与触屏
src/match   对局循环与回放              src/ui      React 界面
src/view    按阵营提供可见信息          src/app     组装与启动
```

各层的依赖方向见 [ADR 0001](docs/adr/0001-layers.md)，由 lint 和测试强制。

## 致谢

玩法与数值参考自 [charlesnty612/worst-class-ever](https://github.com/charlesnty612/worst-class-ever)（MIT），代码重新实现。许可全文见 [NOTICE](NOTICE)。
