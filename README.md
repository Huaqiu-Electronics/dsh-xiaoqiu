# 华秋 DSH 桌面伙伴「小秋」

小秋是华秋 DSH 的桌宠插件：浏览器里浮动在界面上的宠物（overlay）、设置页的「桌宠」区、侧栏对话页，以及 `/pet`、`/chat`、`/balance` 三个斜杠命令都由本包提供。桌面端还可选开启 Electron 透明窗模式，把同一只宠物放到桌面上。

## 代码基线

本包的代码与功能来自 [dsh-pet](https://github.com/PC2005-cloud/dsh-pet) 0.4.14（MIT，见 `LICENSE`），整包取代了旧版「小秋」的实现（旧版是一个 C# WPF 原生窗口 `Xiaoqiu.exe`，现已移除）。本仓库是后续二次开发的主线：新增能力直接改这里，不再回改上游。

保留的对外标识：

| 项 | 值 |
| --- | --- |
| 包名 | `@huaqiu/dsh-xiaoqiu` |
| 插件行 id | `huaqiu-xiaoqiu`（`cordis.patch.yml` 与产品 bundle 行一致） |
| 浏览器模块 id | `@huaqiu/dsh-xiaoqiu` |
| 宠物显示名 | 小秋（`assets/config.jsonc` 的 `pets[0].name`） |

以下内部约定沿用上游，避免与既有配置、既有测试和第三方对接分叉：宿主路由前缀 `/dsh-pet-7340`、插件数据目录 `<DSH_HOME>/dsh-pet`、`config.jsonc` 的字段名、`petApi7340` 服务名、桌面 Helper 的 `dsh-pet-bridge://` 协议。

## 形象资源

- `assets/logo.png`：托盘与窗口图标，取小秋头部特写（56×56，缩到任务栏仍可辨认）。
- `assets/main-character.png`：小秋全身立绘，同时用作默认头像（`/logo`）、对话头像、通知图标与 `/character` 角色参考图。
- `assets/sprite/xiaoqiu.png`：静态形象的图集（12 列 × 15 行，每帧 160×160）。`assets/config.jsonc` 的条目级 `sprite` 段一开，宠物就按这张图逐帧渲染，不再请求任何 webm——形象不依赖动作动画素材。浏览器 overlay 与桌面透明窗共用同一份规格与行语义（`src/shared/sprite.ts`），两端各有一个薄驱动：`src/client/pet/animation/sprite.ts`（web）与 `runtime/electron-helper/sprite/atlas.js`（桌面）。图集没覆盖的姿势回落到待机行。
- 包内不再自带动作视频素材；确实需要视频链的条目（不写 `sprite`）由用户把 webm 放进 `<DSH_HOME>/dsh-pet/main-animation/webm/` 或 `pet/<素材根>-animation/`。

## 目录

| 路径 | 内容 |
| --- | --- |
| `src/client/` | 浏览器半侧：宠物 overlay、设置页、侧栏对话、通知、右键菜单、动作与物理 |
| `src/host/` | 宿主半侧：HTTP 路由、配置读写、碎碎念、对话与长期记忆、余额、语音、待办与笔记、桌面 Helper 拉起 |
| `src/shared/` | 两端共用的纯逻辑（配置拍平、常量、气泡/菜单拼装等） |
| `src/standalone/` | 独立模式：不启动 DSH 直接跑桌宠的控制台入口与设置页 |
| `src/app/` | 独立应用入口：一个 Electron 进程里跑本机服务 + 插件宿主半侧 + 桌面窗口 |
| `runtime/electron-helper/` | 桌面模式的 Electron 主进程、preload 与渲染端（经典 script） |
| `assets/` | 图集、字体、音效、配置与形象图 |
| `scripts/` | 构建（`build-desktop-core`、`gen-types`）、Electron 准备、测试注册等 |

## 构建与自检

```sh
pnpm build        # tsdown → lib/{index,client,standalone,app,chat-panel}.js + shared-core + 类型声明
pnpm typecheck    # tsc --noEmit，含测试工程
pnpm test         # node --experimental-strip-types --test "src/**/*.test.ts"
pnpm test:scripts # runtime/ 与桌面脚本的单元测试
node scripts/prepack-check.js   # 发布前素材/产物/包体自检
```

`lib/` 与 `lib/types/` 都是构建产物（已被 `.gitignore` 忽略），DSH 加载的是构建后的 `lib/`。

## 在产品里启用

产品 bundle（`@huaqiu/hardware-engineering`）已经插入这一行：

```yaml
- id: huaqiu-xiaoqiu
  name: '@huaqiu/dsh-xiaoqiu'
  inject: ['webServer', 'agentDefaultModel', 'credentials', 'llm', 'commands', 'connection']
```

`inject` 里的服务缺任意一个，这一行都会停在 pending（不会加载出半个宠物）。本地开发用仓库根目录的 `pnpm launch-dsh:standalone`：它构建产品包并起 DSH Web，改完重建、刷新页面即可。

## 数据与配置

插件数据根是 `<DSH_HOME>/dsh-pet`（默认 `~/.dsh/dsh-pet`）：`main-config.jsonc`、`pet/` 文件宠物、`memory.json`、`todos.json`、`notes.json`、`logs.txt` 都在这里。默认配置在包内 `assets/config.jsonc`，字段说明见文件内注释；用户层只写覆盖项，整段替换。

## 桌面模式（可选）

浏览器 overlay 不需要额外准备。桌面透明窗需要 Electron：

```sh
pnpm ensure:electron   # 解压 Electron 到 ~/.dsh/electron
pnpm start:desktop     # 构建产物 + 本机服务 + 桌面 Helper
```

独立模式（完全不启动 DSH）用 `pnpm standalone` 或 `pnpm start:app`；这些入口只在本机调试用，产品运行不依赖它们。
