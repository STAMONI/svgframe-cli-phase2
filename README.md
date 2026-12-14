# SVG Editor — Phase 2 CLI

TypeScript / OOP / Command 模式 SVG 编辑器，在 Phase 1 上提供四个插件扩展点。
默认启用 `box`、`stats`、`dir`、`(box)` 标签与 `modified-star`；可完全禁用本阶段可选插件。

```bash
npm ci
npm run verify
npm run cli
node dist/src/index.js --config plugins.config.json
node dist/src/index.js --no-plugins
```

Node.js >= 20，无运行时第三方依赖。`verify` 执行编译、分层检查、121 项测试和真实 CLI 会话比较；
会话检查需要 Git、tar 和完整的 `final` 标签历史。

- [Phase 2 扩展点清单、适配器、双装配、架构图与 ADR](doc/PHASE2_DESIGN.md)
- [Phase 1 原始设计及过程记录](doc/README.md)
- [Git 历史生成的度量报告](docs/metrics/report.md)
- [输入会话、预期输出及逐字节验证结果](doc/transcript)

## 示例

默认代码装配或 `--config plugins.config.json` 均可运行：

```text
dir
init 800 600
create g flowchart
create box n1 120 100 160 60 "开始" in flowchart
set n1 fill #f5a623
set n1 label "处理数据 v2"
stats
tree
save demo.svg
```

`box` 的两个必要部件为 `n1-rect`、`n1-label`。`fill`、`label` 各自可整体 undo/redo。
`*` 表示与保存基线不同，保存后消失，撤销回保存状态也消失；画布尺寸、换组及重排同样参与比较。
`dir` 始终查看进程工作目录，read/save 不改变它。

## 命令

| 类别 | 命令 |
| --- | --- |
| 文档 | `init [w] [h]`、`read <file.svg>`、`save [file.svg]`、`canvas [w] [h]` |
| 编辑 | `create`、`delete`、`move`、`scale`、`set`、`group`、`ungroup`、`addto`、`front`、`back` |
| 查询 | `tree [id]`、`show <id>`、`help`；可选插件 `stats`、`dir` |
| 历史 | `undo`、`redo` |

基础图形为 rect/circle/ellipse/line/text/g，box 由插件提供。完整参数见 `help`。
禁用插件时，原有命令与六种图形继续工作，基础会话逐字节对照真实 `final` 标签。
脚本可通过 `node dist/src/index.js doc/transcript/cli-box.txt` 回放；输入只含命令和注释。

本仓库聚焦 CLI 第二部分，保留 Phase 1 原始 `final` 标签，并将 `p2` 标签对齐到最新验收提交。
可通过 `npm run metrics`（或 `npm run metrics -- final p2`）从 Git 历史重现 `final` → `p2` 的完整统计。
