# 最差一届

浏览器里玩的 3D 课堂潜行游戏：当捣蛋学生，或者当抓他们的老师。

> 开发中。当前两种模式都可玩：带 3 名 AI 队友对抗 AI 老师，或扮演老师抓 4 名 AI 捣蛋学生。

## 运行

需要 [pnpm](https://pnpm.io) 11。项目所需的 Node 24 由 pnpm 自动下载，不影响系统版本。

```bash
pnpm install
pnpm dev
```

## 操作

### 捣蛋学生

| 操作                                           | 按键                        |
| ---------------------------------------------- | --------------------------- |
| 看向四周                                       | 鼠标                        |
| 偷吃（坐着）、玩手机（趴着）、开溜（罚站时）   | 按住 E 或左键               |
| 趴下 / 站起                                    | C                           |
| 坐下 / 起身                                    | F                           |
| 救队友（站或趴在罚站的队友旁）                 | 按住 E 或左键               |
| 切换队友                                       | Q                           |
| 纸飞机 / 烟雾弹 / 闪光弹 / 麻醉针              | 1 / 2 / 3 / 5，朝准星方向扔 |
| 隐身喷雾 / 钳子（先去办公室拿）                | 4 / 6                       |
| 传纸条（坐着，全队限 3 次）                    | 按住 G                      |
| 调包粉笔（讲台）、偷午饭（办公室）             | 走到旁边按住 E              |
| 走动、爬行                                     | WASD                        |
| 记笔记（坐着）、探头（趴着）、装反省（罚站时） | 按住右键                    |
| 暂停                                           | Esc                         |

### 老师

| 操作                     | 按键         |
| ------------------------ | ------------ |
| 走动 / 跑                | WASD / Shift |
| 扔粉笔 / 黑板擦          | 左键 / 右键  |
| 抓人（对方须先被打晕）   | E            |
| 写板书（在讲台面向黑板） | 按住 F       |
| 点名 / 声源雷达          | Q / R        |

手机横屏可直接触摸操作：左边摇杆走动，右边按键，在画面空白处拖动转视角。鼠标无法锁定时，按住鼠标拖动也能转视角。

地址后加 `?seed=数字` 可复现同一局老师，加 `?duration=秒` 可改时长。

## 检查

```bash
pnpm check      # 格式、lint、类型
pnpm test       # 单元与架构测试
pnpm build      # 构建并检查体积
pnpm test:e2e   # 浏览器测试，需先构建；首次运行 pnpm exec playwright install chromium
pnpm balance 50 # 用模拟玩家测胜率，可加难度、目标分、策略
```

## 部署

`pnpm build` 后把 `dist/` 整个目录放到任意静态网站即可，子目录也行，不需要后端。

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

玩法与数值参考自 [charlesnty612/worst-class-ever](https://github.com/charlesnty612/worst-class-ever)（MIT），代码重新实现。人物模型来自 [Kenney – Blocky Characters](https://opengameart.org/content/blocky-characters)（CC0）。许可全文见 [NOTICE](NOTICE)。
