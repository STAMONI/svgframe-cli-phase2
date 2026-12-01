# CLI 重构度量报告 (Phase 1 `final` → Phase 2 `p2`)

- 生成脚本: `scripts/generate-metrics.mjs`
- 基线标签: `final` → 当前提交: `c446695`

## 分类汇总与圈复杂度增量（内核 / 装配处 / 插件）

| 类别 | 文件数 (`final` → `p2`) | 非空代码行 LOC (`final` → `p2`) | 估算圈复杂度 (`final` → `p2`, 增量) |
|---|---:|---:|---:|
| 内核 (`src/`) | 50 → 53 | 3236 → 3406 (+170) | 317 → 337 (+20) |
| 装配处 (`src/host/`, `EditorApplication.ts`, `index.ts`) | 2 → 5 | 120 → 492 (+372) | 8 → 57 (+49) |
| 插件 (`src/builtins/`, `plugins/`) | 0 → 7 | 0 → 521 (+521) | 0 → 39 (+39) |

## 当前文件清单

| 文件 | 类别 | LOC | 圈复杂度 |
|---|---|---:|---:|
| `plugins/cmd-dir/directory-reader.ts` | plugins | 12 | 1 |
| `plugins/cmd-dir/index.ts` | plugins | 64 | 9 |
| `plugins/cmd-dir/node-fs-adapter.ts` | plugins | 22 | 1 |
| `plugins/cmd-stats/index.ts` | plugins | 55 | 7 |
| `plugins/shape-box/index.ts` | plugins | 136 | 8 |
| `plugins/tree-star/index.ts` | plugins | 91 | 8 |
| `src/builtins/BuiltinShapeProviders.ts` | plugins | 141 | 5 |
| `src/cli/EditorApplication.ts` | host | 91 | 1 |
| `src/cli/Repl.ts` | core | 84 | 10 |
| `src/commands/Command.ts` | core | 42 | 2 |
| `src/commands/CommandLineParser.ts` | core | 74 | 14 |
| `src/commands/CommandRegistry.ts` | core | 37 | 4 |
| `src/commands/EditorSession.ts` | core | 138 | 10 |
| `src/commands/document/CanvasCommand.ts` | core | 42 | 5 |
| `src/commands/document/InitCommand.ts` | core | 40 | 3 |
| `src/commands/document/ReadCommand.ts` | core | 33 | 4 |
| `src/commands/document/SaveCommand.ts` | core | 36 | 4 |
| `src/commands/edit/AddToCommand.ts` | core | 36 | 4 |
| `src/commands/edit/BackCommand.ts` | core | 31 | 4 |
| `src/commands/edit/CreateCommand.ts` | core | 65 | 4 |
| `src/commands/edit/DeleteCommand.ts` | core | 35 | 3 |
| `src/commands/edit/FrontCommand.ts` | core | 31 | 4 |
| `src/commands/edit/GroupCommand.ts` | core | 75 | 11 |
| `src/commands/edit/MoveCommand.ts` | core | 52 | 4 |
| `src/commands/edit/ScaleCommand.ts` | core | 37 | 4 |
| `src/commands/edit/SetCommand.ts` | core | 71 | 7 |
| `src/commands/edit/UngroupCommand.ts` | core | 52 | 7 |
| `src/commands/history/RedoCommand.ts` | core | 25 | 3 |
| `src/commands/history/UndoCommand.ts` | core | 26 | 3 |
| `src/commands/query/HelpCommand.ts` | core | 55 | 6 |
| `src/commands/query/ShowCommand.ts` | core | 35 | 3 |
| `src/commands/query/TreeCommand.ts` | core | 34 | 3 |
| `src/commands/query/TreeRenderer.ts` | core | 86 | 8 |
| `src/commands/system/ExitCommand.ts` | core | 26 | 3 |
| `src/errors/CliError.ts` | core | 23 | 4 |
| `src/history/UndoManager.ts` | core | 67 | 6 |
| `src/host/CodeAssembly.ts` | host | 15 | 1 |
| `src/host/ConfigPluginLoader.ts` | host | 123 | 20 |
| `src/host/PluginHost.ts` | host | 189 | 22 |
| `src/index.ts` | host | 74 | 13 |
| `src/io/NodeFileSystem.ts` | core | 11 | 1 |
| `src/io/SvgReader.ts` | core | 202 | 24 |
| `src/io/SvgWriter.ts` | core | 69 | 6 |
| `src/io/TextFileSystem.ts` | core | 10 | 1 |
| `src/io/XmlElement.ts` | core | 38 | 2 |
| `src/io/XmlParser.ts` | core | 213 | 48 |
| `src/model/AttributeLookup.ts` | core | 26 | 3 |
| `src/model/Canvas.ts` | core | 52 | 2 |
| `src/model/Circle.ts` | core | 92 | 1 |
| `src/model/Container.ts` | core | 139 | 16 |
| `src/model/Ellipse.ts` | core | 107 | 1 |
| `src/model/Group.ts` | core | 25 | 1 |
| `src/model/LeafShape.ts` | core | 20 | 1 |
| `src/model/Line.ts` | core | 106 | 1 |
| `src/model/NumberCodec.ts` | core | 44 | 5 |
| `src/model/Point.ts` | core | 5 | 1 |
| `src/model/Rect.ts` | core | 113 | 1 |
| `src/model/Shape.ts` | core | 233 | 31 |
| `src/model/ShapeFactory.ts` | core | 86 | 10 |
| `src/model/ShapeType.ts` | core | 17 | 1 |
| `src/model/SvgDocument.ts` | core | 108 | 13 |
| `src/model/TextShape.ts` | core | 124 | 3 |
| `src/plugin/AttributeHandlerRegistry.ts` | core | 54 | 7 |
| `src/plugin/TreeDecoratorRegistry.ts` | core | 46 | 8 |
| `src/plugin/extensions.ts` | core | 78 | 2 |
