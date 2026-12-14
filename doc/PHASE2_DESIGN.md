# Lab1 Phase 2：CLI 插件式重构设计文档

本文档记录在 Phase 1 (`final`) 基础上进行的插件式重构设计，包含扩展点清单、`dir` 适配器模式说明、双装配方式、重构前后 PlantUML 依赖图与 4 条架构决策记录 (ADR)。

## 1. 扩展点清单

| 扩展点接口 | 职责 | 内核调用位置（文件与函数） | 已有实现 | 禁用本阶段可选扩展时的行为 | 违反契约时的报错 |
|---|---|---|---|---|---|
| `ShapeProvider` (`src/plugin/extensions.ts`) | 注册图形类型的 CLI 创建、SVG 导入及后置校验 | `src/model/ShapeFactory.ts` (`createFromTokens`, `resolveSvgProvider`)、`src/io/SvgReader.ts` (`importElement`) | 内置 6 种：`rect`/`circle`/`ellipse`/`line`/`text`/`g` (`src/builtins/BuiltinShapeProviders.ts`)；插件：`box` (`plugins/shape-box/index.ts`) | 仅保留 Phase 1 六种内置图形；读入 `data-kind="box"` 时自动降级为普通 `g` | 缺少 `type` 抛错；重名报 `error: duplicate registration: shapes/<type>` |
| `Command` (`src/commands/Command.ts`) | 注册 CLI 命令名、语法、帮助文案与执行逻辑 | `src/cli/Repl.ts` (`executeLine`)、`src/commands/CommandRegistry.ts` (`resolve`)、`src/commands/query/HelpCommand.ts` | 内置 20 条 Phase 1 命令；插件：`stats` (`plugins/cmd-stats/index.ts`)、`dir` (`plugins/cmd-dir/index.ts`) | `help` 不列出 `stats`/`dir`，执行时输出 `error: unknown command: <name>` | 缺少 `name` 抛错；重名报 `error: duplicate registration: commands/<name>` |
| `TreeDecorator` (`src/plugin/extensions.ts`) | 为 `tree` 根节点与图形行尾追加标签 | `src/commands/query/TreeRenderer.ts` (`render`, `align`) | `box-type-label` (`plugins/shape-box/index.ts`)、`modified-star` (`plugins/tree-star/index.ts`) | `tree` 输出逐字节保持 Phase 1 基线格式 | 缺少 `name` 抛错；重名报 `error: duplicate registration: decorators/<name>` |
| `AttributeHandler` (`src/plugin/extensions.ts`) | 定义特定图形与属性的领域语义 | `src/commands/edit/SetCommand.ts` (`run`) → `src/plugin/AttributeHandlerRegistry.ts` (`tryApply`) | `box-attributes` (`plugins/shape-box/index.ts`，处理 `box` 的 `fill` 与 `label`) | 走 Phase 1 默认属性白名单，未知属性报 `error: unknown attribute: <attr>` | 同最高优先级冲突报 `error: conflicting attribute handlers...`；抛错则由 `EditorSession` 整体回滚且不回退默认处理 |

---

## 2. `dir` 命令与适配器模式

- **Target**：`DirectoryReader` (`plugins/cmd-dir/directory-reader.ts`)
- **Adaptee**：Node.js `fs.readdirSync(dirPath, { withFileTypes: true })` 与 `process.cwd()`
- **Adapter**：`NodeFsDirectoryAdapter` (`plugins/cmd-dir/node-fs-adapter.ts`)
- **Client**：`DirCommand` (`plugins/cmd-dir/index.ts`)，仅依赖 `DirectoryReader`，测试时可注入内存替身独立测试，同时通过临时目录集成测试验证真实适配器。符号链接等特殊项显示为 `[OTHER]`，不追踪其目标。

---

## 3. 两种插件装配方式

两种方式共用 `PluginHost.loadPlugin()` (`src/host/PluginHost.ts`)，保证相同的暂存注册、清单校验、重名检测与失败回滚。

- **方式 A（代码装配）**：`node dist/src/index.js`（由 `src/host/CodeAssembly.ts` 装配）
- **方式 B（配置装配）**：`node dist/src/index.js --config plugins.config.json`（由 `src/host/ConfigPluginLoader.ts` 动态加载，零硬编码插件导入与分支）
- **基线模式**：`node dist/src/index.js --no-plugins`（仅内置 Phase 1 能力）

---

## 4. 重构前后模块依赖图 (PlantUML)

```plantuml
@startuml
title Phase 1 (final) vs Phase 2 (p2)

package "Phase 1 (final)" {
  [EditorApplication] --> [ShapeFactory (switch)]
  [EditorApplication] --> [CommandRegistry]
  [SetCommand] --> [Shape Whitelist]
  [TreeCommand] --> [TreeRenderer]
}

package "Phase 2 (p2)" {
  package "Core" {
    [ShapeFactory (Registry)] --> [ShapeProvider]
    [CommandRegistry] --> [Command]
    [TreeRenderer] --> [TreeDecoratorRegistry]
    [TreeDecoratorRegistry] --> [TreeDecorator]
    [SetCommand] --> [AttributeHandlerRegistry]
    [AttributeHandlerRegistry] --> [AttributeHandler]
  }
  package "Host" {
    [CodeAssembly] --> [PluginHost]
    [ConfigPluginLoader] --> [PluginHost]
    [PluginHost] --> [Core]
  }
  package "Plugins" {
    [BuiltinShapeProviders] ..|> [ShapeProvider]
    [cmd-stats] ..|> [Command]
    [cmd-dir] ..|> [Command]
    [shape-box] ..|> [ShapeProvider]
    [shape-box] ..|> [AttributeHandler]
    [shape-box] ..|> [TreeDecorator]
    [tree-star] ..|> [TreeDecorator]
  }
}
@enduml
```

---

## 5. 架构决策记录 (ADR)

### ADR-001：`AttributeHandler` 契约、冲突处理与事务回滚
- `handles()` 为只读判断；`apply()` 在 `EditorSession.execute()` 的快照事务内执行，确保单次 `set` 构成单一 undo/redo 单元，抛错时自动回滚文档且不回退到默认属性处理。
- 多处理器命中时按 `priority` 降序择优；最高优先级并列时拒绝执行并报冲突错误。
- undo/redo 把历史快照克隆为当前文档，防止后续成功或失败的属性修改污染历史条目的 before/after；回归见 `HistoryIsolation.test.ts`。

### ADR-002：`box` 不变量与读回降级策略
- `BoxShape` 继承 `Container`，设置 `isPluginComposite = true` 与 `isProtectedChild()`，禁止 `ungroup` 及直接 `delete`/`addto`/`group` 拆离 `<id>-rect`、`<id>-label`。
- 序列化带 `data-kind="box"`；未装 `box` 插件时 `SvgReader` 自动回退到内置 `g`；已装插件但缺失必要子部件时 `validateAfterImport` 拒绝整次读入并保留原文档。
- 含 `data-kind` 的输入在创建模型前检查全局显式 ID，重复则拒绝整个读入；安装或未安装对应插件时都不自动改名。纯 Phase 1 SVG 保持原来的重复 ID 修复及警告行为。失败读入不丢失原文档和 redo。

### ADR-003：`modified-star` 的 dirty 语义、祖先传播与多标签顺序
- 采用“与上次保存快照的内容比对”语义（状态封装在 `ModifiedStarDecorator` 实例字段中），`undo` 回到保存点后 `*` 消失。
- 子图形修改时仅在根 `svg` 行标 `*`，不向中间祖先容器强制传播。
- 多标签按 `TreeDecorator.order` 升序拼接（`box-type-label`=10，`modified-star`=20）。
- 内容比较包含父容器、兄弟顺序、容器子节点顺序与画布尺寸，因此换组、前后调整、尺寸变化同样是未保存修改。中间容器自身的子节点列表变化也属于该容器的结构修改。
- 文档命令在 `CommandResult.documentEvent` 声明 init/read/save/resize 语义，session 不按命令名称猜测；resize 只重算 dirty，不重置保存基线。保存或读入失败也不重置。

### ADR-004：配置清单 (`contributes`) 校验时机与回滚
- `PluginHost.loadPlugin()` 为每个插件创建独立暂存区；先 `activate()`，再比对 `contributes` 与实际暂存集合；任一失败（抛错、重名、清单不一致）均丢弃暂存并继续加载后续插件。
- 类别必须为名称数组，名字不可空或重复，未知类别按清单不一致拒绝，不让 TypeError 逃出加载流程；缺失的接口方法和命令元数据在发布前拒绝。
- 插件捕获注册异常仍使整次激活失败；暂存上下文在 activate 返回或失败后关闭，禁止延迟注册。activate 必须同步返回 void。
- 配置方式从包入口向上定位最近的 package.json，确保 `dist/index.js` 这样的入口仍受包清单约束；清单优先于插件对象内的声明。求值或缺依赖错误保留包名，区别于顶层模块找不到。
- `--config` 缺参数输出 `error: invalid plugin config` 并只启动默认内置能力。


## 6. 2026-12-06 补充检查与验证

本轮在现有 Phase 2 提交基础上完成边界加固与复核，保留原扩展接口、插件布局与 Phase 1 原始 `final` 标签，并将最终 `p2` 标签更新至最新验收提交。
原有 104 项测试通过后，先新增回归复现问题，再修复：历史隔离 2 项、插件契约 9 项（含本地单文件插件不误继承宿主 `package.json` 及空插件名拦截）、dirty 结构状态 4 项、复合图形读入 2 项，共 121 项。

```bash
npm ci
npm run verify
npm run verify:transcripts
# 重新记录预期输出：先构建，再运行
node scripts/verify-transcripts.mjs --record
```

`verify` 包括编译、分层检查、全部测试和独立 CLI 进程的会话比较。
会话脚本从真实 final 标签导出并编译基线；需要 Git、tar 和完整标签历史。
禁用插件或空配置时，基础会话逐字节对照 final；开启插件后，四份输入分别比较代码装配/配置装配，要求 stderr 为空且没有意外命令错误。
两次运行使用同一个固定临时 cwd，运行前恢复相同文件内容，输出不写进该 cwd，避免 dir 把日志文件也列进去。
预期输出在 `doc/transcript/expected/`，比较结果在 `doc/transcript/verification.txt`。

AI 建议检查记录：新增测试实际复现了历史快照污染、七类加载契约缺口、三类 dirty 漏判和复合输入重复 ID 误接收；
修复后所有回归通过，并保留原先优先级冲突策略、祖先标签策略及 Phase 1 输出。
本轮只覆盖 CLI 第二部分；第一部分 VSCode 和第三部分 DSH 不在本分支范围。
最终验收前已将 `p2` 标签同步指向最新主分支提交；度量报告明确记录所比较的基线与当前提交 SHA，后续如仅提交报告或同步标签，CLI 运行源码统计不变。
