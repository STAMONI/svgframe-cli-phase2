# CLI 重构度量报告：final → HEAD

- 基线：`final`（`1393a0a7481de663a67d726994c8fd4250e4482d`）
- 当前：`HEAD`（`f3c65a217b813b6e7b682e1d9323dfcb4e79a471`）

TypeScript AST：带函数体的函数/方法个数 + if/循环/case/catch/三元/&&/||/?? 决策节点个数；不统计注释和字符串中的关键词。LOC 为非空物理行（含注释），不混称纯代码行。只统计 CLI 运行 TypeScript，排除测试、依赖、构建产物与 VSCode 扩展。

| 类别 | 文件数 | 非空物理行 | AST 复杂度（增量） |
| --- | ---: | ---: | ---: |
| 内核 | 50 → 53 | 3236 → 3442 (+206) | 590 → 635 (+45) |
| 装配处 | 2 → 5 | 120 → 538 (+418) | 10 → 156 (+146) |
| 插件 | 0 → 7 | 0 → 530 (+530) | 0 → 118 (+118) |

## 文件清单与职责

| 文件 | 类别 | 职责 | 非空行 | AST 复杂度 |
| --- | --- | --- | ---: | ---: |
| `plugins/cmd-dir/directory-reader.ts` | plugins | Target interface in the Adapter Pattern. | 12 | 0 |
| `plugins/cmd-dir/index.ts` | plugins | Client in the Adapter Pattern: depends only on `DirectoryReader`. | 64 | 16 |
| `plugins/cmd-dir/node-fs-adapter.ts` | plugins | Adapter in the Adapter Pattern: adapts Node's `fs.readdirSync` to `DirectoryReader`. | 22 | 9 |
| `plugins/cmd-stats/index.ts` | plugins | index | 55 | 11 |
| `plugins/shape-box/index.ts` | plugins | index | 136 | 29 |
| `plugins/tree-star/index.ts` | plugins | TreeDecorator that appends `` to modified shapes and dirty root. All state is encapsulated inside instance fields (no module-level state). | 100 | 33 |
| `src/builtins/BuiltinShapeProviders.ts` | plugins | BuiltinShapeProviders | 141 | 20 |
| `src/cli/EditorApplication.ts` | host | Composition root: wires the session, the four extension registries, the plugin host, and the REPL. | 91 | 1 |
| `src/cli/Repl.ts` | core | Terminal front end. The REPL only parses lines, dispatches to the registry and prints the lines returned by the session. All domain behaviour stays in the command layer. Works both interactively (prompt `svg> `) and with piped input / script files, which makes scripted demos and automated tests possible without a TTY. | 84 | 14 |
| `src/commands/Command.ts` | core | How a command affects the document / history: - `document`: replaces or re-baselines the document (init / read / save / canvas) - `edit`: mutates the document, therefore one undo unit - `query`: read only, never enters the undo stack - `history`: undo / redo themselves | 44 | 0 |
| `src/commands/CommandLineParser.ts` | core | One parsed input line. | 74 | 19 |
| `src/commands/CommandRegistry.ts` | core | Dispatcher: maps a command word to its Command instance. This is one of the two allowed "dispatch by name" points in the system (the other one is ShapeFactory). It is a pure lookup table, not a behaviour switch: concrete commands stay independent of each other. | 37 | 8 |
| `src/commands/EditorSession.ts` | core | Invoker of the Command pattern and owner of the current document. Responsibilities: - holds the single current document (and the path it was read from / saved to); - runs a command inside a transactional envelope: any thrown error restores the state observed before the call, so a failed command changes nothing; - records exactly one history unit per successful edit command; - locks undo/redo after document level commands (init / read / save / canvas). Commands themselves never manage snapshots or history. | 133 | 30 |
| `src/commands/document/CanvasCommand.ts` | core | `canvas [w] [h]` — shows the canvas size, or resizes the canvas. The classification depends on the arguments: a query (no arguments) must not touch the history, while a resize is a document level command that disables undo/redo until the next edit. | 43 | 5 |
| `src/commands/document/InitCommand.ts` | core | Default canvas size of `init` without arguments. | 41 | 4 |
| `src/commands/document/ReadCommand.ts` | core | `read <file.svg>` — loads an SVG file as the current document. Missing ids are auto assigned by the reader; each case is reported as a `warning:` line before the summary. A document level command, so undo/redo is disabled until the next edit. | 33 | 4 |
| `src/commands/document/SaveCommand.ts` | core | `save [file.svg]` — writes the current document as SVG. Without an argument the file last read from / saved to is used. Saving is a document level command: undo/redo is disabled until the next edit. | 37 | 5 |
| `src/commands/edit/AddToCommand.ts` | core | `addto <gid> <id>` — moves an existing shape into a container as its last child. Rejects cycles (moving a container into its own descendant). | 36 | 4 |
| `src/commands/edit/BackCommand.ts` | core | `back <id>` — moves a shape to the bottom of its sibling z-order. | 31 | 3 |
| `src/commands/edit/CreateCommand.ts` | core | Parsed form of the optional trailing `in <containerId>` clause. | 65 | 8 |
| `src/commands/edit/DeleteCommand.ts` | core | `delete <id>` — removes a shape; deleting a container removes the whole subtree. One undo unit restores the complete subtree. | 35 | 4 |
| `src/commands/edit/FrontCommand.ts` | core | `front <id>` — moves a shape to the top of its sibling z-order. | 31 | 3 |
| `src/commands/edit/GroupCommand.ts` | core | `group <newGid> <id1> <id2>…` — creates a container and moves the given shapes into it (removing them from their former parents, preserving the order given on the command line). The new container is inserted where the first grouped shape used to be. Grouping a container together with one of its own descendants is rejected. | 75 | 14 |
| `src/commands/edit/MoveCommand.ts` | core | `move <id> <dx> <dy>` — incremental translation. Leaf shapes report the resulting anchor point; containers report the delta (they have no single position). The polymorphic `anchor` getter decides which feedback is printed, not a type switch. | 52 | 4 |
| `src/commands/edit/ScaleCommand.ts` | core | `scale <id> <factor>` — multiplies every geometry attribute by `factor`. The factor must be strictly positive. Containers recurse into their descendants through the Composite base class; leaves scale their own fields. | 37 | 3 |
| `src/commands/edit/SetCommand.ts` | core | `set <id> <attr> <value>` — sets an attribute via AttributeHandler or the Phase 1 default whitelist. | 71 | 10 |
| `src/commands/edit/UngroupCommand.ts` | core | `ungroup <gid>` — dissolves a container, promoting its children into the container's parent at the container's former position (z-order preserved). Rejected cases: a leaf (not a container), a top level container (its parent is the canvas root) and plugin composites whose internal structure is owned by the plugin. | 52 | 7 |
| `src/commands/history/RedoCommand.ts` | core | `redo` — re-applies the last undone edit unit. The redo stack is cleared whenever a new edit command is recorded, so a new edit after an undo makes the old redo branch unavailable. | 25 | 2 |
| `src/commands/history/UndoCommand.ts` | core | `undo` — reverts the last edit unit (snapshot restore, see UndoManager). History category: undo never creates a new history entry, it only moves the current position. Errors: empty stack, or history locked by a document level command (`undo not allowed after io command`). | 26 | 2 |
| `src/commands/query/HelpCommand.ts` | core | `help` — lists every registered command with its syntax and description. The list is generated from the registry, so a new command shows up automatically and the registry stays the single source of truth. | 55 | 8 |
| `src/commands/query/ShowCommand.ts` | core | `show <id>` — attribute details of one shape: a header with the parent id followed by indented attribute groups. | 35 | 5 |
| `src/commands/query/TreeCommand.ts` | core | `tree [id]` — prints the document structure with key geometry inline. Without argument the whole document is shown; with an id only the subtree rooted at that shape. Read only: never enters the undo stack. | 34 | 3 |
| `src/commands/query/TreeRenderer.ts` | core | Renders the document tree for the `tree` command. Supports optional `TreeDecorator` plugins without modifying the renderer. | 86 | 16 |
| `src/commands/system/ExitCommand.ts` | core | `exit` — convenience command that leaves the REPL. Not part of the assignment command table; it only makes the CLI usable without closing the terminal. `quit` is registered as an alias. | 26 | 2 |
| `src/errors/CliError.ts` | core | The single error type that carries user facing messages. Every command validates its input and throws `CliError` for recoverable problems. The REPL prints the message with the `error:` prefix, so the message itself never contains that prefix. | 23 | 4 |
| `src/history/UndoManager.ts` | core | One undo unit: the document before/after an edit plus its feedback lines. | 67 | 12 |
| `src/host/CodeAssembly.ts` | host | Mode A: Code-based assembly (Composition Root). Wires optional Phase 2 plugins through the exact same PluginHost pipeline. | 15 | 1 |
| `src/host/ConfigPluginLoader.ts` | host | Mode B: Configuration-driven dynamic plugin loader. Contains zero hardcoded plugin imports, name mappings, or plugin-specific branches. | 130 | 46 |
| `src/host/PluginHost.ts` | host | Shared registration, manifest validation, duplicate detection, and rollback pipeline used by both Mode A (code assembly) and Mode B (config assembly). | 220 | 87 |
| `src/index.ts` | host | Entry point of the SVG editor CLI (Phase 2: Plugin-based architecture). Usage: - `node dist/src/index.js`: Mode A (code assembly) - `node dist/src/index.js --config plugins.config.json`: Mode B (config assembly) - `node dist/src/index.js --no-plugins`: Phase 1 built-in baseline only - `node dist/src/index.js [options] script.txt`: replays commands from a script file | 82 | 21 |
| `src/io/NodeFileSystem.ts` | core | Real file system access used by the CLI. | 11 | 2 |
| `src/io/SvgReader.ts` | core | Result of reading one SVG file. | 221 | 50 |
| `src/io/SvgWriter.ts` | core | Serializes the document to SVG and writes it through the file system abstraction. Output is plain SVG that a browser renders directly. | 69 | 13 |
| `src/io/TextFileSystem.ts` | core | Abstraction over the file system so the IO layer can be tested without touching the disk and so another storage backend could be plugged in later. | 10 | 0 |
| `src/io/XmlElement.ts` | core | Minimal XML element used by the SVG reader. The parser is intentionally small (no external dependency): it keeps the element name, its attributes, child elements and the character data of the element itself (needed for `<text>` content). | 38 | 8 |
| `src/io/XmlParser.ts` | core | Small, dependency free XML parser sufficient for SVG documents. Supported: XML declaration, comments, DOCTYPE (including internal subsets), CDATA, quoted and unquoted attribute values, predefined and numeric entities. Namespace prefixes are kept verbatim; the SVG reader compares local names. | 213 | 65 |
| `src/model/AttributeLookup.ts` | core | Read-only lookup of SVG attributes, decoupled from the XML implementation. | 26 | 4 |
| `src/model/Canvas.ts` | core | Document root: the `<svg>` element and its direct children. The canvas has an id (`svg`) but it is not addressable by commands; it is never part of id lookups, so users cannot move or delete the root. | 52 | 12 |
| `src/model/Circle.ts` | core | SVG `<circle>`: center plus radius. | 92 | 19 |
| `src/model/Container.ts` | core | Composite node: a shape that owns children. `move` / `scale` are recursively delegated to the children, so a container behaves exactly like a leaf from the point of view of the command layer. Child order is the z-order and is preserved by every operation. | 139 | 34 |
| `src/model/Ellipse.ts` | core | SVG `<ellipse>`: center plus two radii. | 107 | 22 |
| `src/model/Group.ts` | core | SVG `<g>`: the built-in group container. | 25 | 5 |
| `src/model/LeafShape.ts` | core | Base class of shapes without children. `move` / `scale` are template methods: they delegate to the geometry specific hooks so that every leaf only implements its own attribute math. | 20 | 4 |
| `src/model/Line.ts` | core | SVG `<line>`: two end points. | 106 | 22 |
| `src/model/NumberCodec.ts` | core | Maximum number of decimals kept when rendering numbers. | 44 | 8 |
| `src/model/Point.ts` | core | A 2D point in SVG user units (origin top-left, x right, y down). | 5 | 0 |
| `src/model/Rect.ts` | core | SVG `<rect>`: top-left corner plus size. | 113 | 22 |
| `src/model/Shape.ts` | core | One serialized SVG attribute as a raw (unescaped) name/value pair. | 233 | 41 |
| `src/model/ShapeFactory.ts` | core | ShapeProvider registry (Phase 2 refactoring of the Phase 1 ShapeFactory). Contains zero hardcoded shape types or switch statements: built-in shapes and plugin shapes alike are registered through `register(provider)`. | 86 | 18 |
| `src/model/ShapeType.ts` | core | The six shape types built into the kernel of this phase. `box` (the composite plugin type of the next phase) is intentionally absent: `create box` has to fail with `unknown shape type` in this phase. | 17 | 0 |
| `src/model/SvgDocument.ts` | core | Aggregate root of the editor: owns the canvas and all shapes. Every tree mutation goes through this class, which keeps the global id uniqueness invariant (ids are unique and case sensitive across the whole document). Commands therefore never manipulate parent links directly. | 125 | 32 |
| `src/model/TextShape.ts` | core | SVG `<text>`: anchor point plus character data. The content is child text, not an attribute, so it is serialized through `contentText()` and edited through the `text` pseudo attribute, which is part of the `set` whitelist of this type. | 124 | 22 |
| `src/plugin/AttributeHandlerRegistry.ts` | core | Registry for `AttributeHandler` extensions. Conflict rule (ADR-001): - When multiple handlers match `(shape, attr)`, the highest `priority` wins. - If multiple handlers share the highest priority, execution is rejected with a clear conflict error instead of silently overwriting. | 54 | 13 |
| `src/plugin/TreeDecoratorRegistry.ts` | core | Registry for `TreeDecorator` extensions. Multiple decorators are concatenated in ascending `order` (default 100). | 46 | 16 |
| `src/plugin/extensions.ts` | core | Extension Point 1: ShapeProvider Registers a shape type (creation from CLI tokens and import from SVG). | 78 | 0 |

复杂度采用上述明确的 AST 口径，以便重现增量；不声称等同于某一第三方工具的逐函数 McCabe 报告。
已有 p2 标签保持不动；标题和 SHA 明确反映本次实际比较对象。后续如仅提交报告，运行源码统计不变。
