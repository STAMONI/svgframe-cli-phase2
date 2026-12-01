import { test } from "node:test";
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import cmdDirPlugin, {
  DirCommand,
  type DirectoryEntry,
  type DirectoryReader,
  NodeFsDirectoryAdapter,
} from "../../plugins/cmd-dir";
import cmdStatsPlugin from "../../plugins/cmd-stats";
import shapeBoxPlugin from "../../plugins/shape-box";
import treeStarPlugin from "../../plugins/tree-star";
import { EditorApplication } from "../../src/cli/EditorApplication";
import type { Shape } from "../../src/model/Shape";
import type { SvgDocument } from "../../src/model/SvgDocument";
import type { AttributeHandler, Plugin } from "../../src/plugin/extensions";
import { InMemoryFileSystem } from "../support/InMemoryFileSystem";

function createApp(plugins: readonly Plugin[] = []) {
  const lines: string[] = [];
  const memFs = new InMemoryFileSystem();
  const app = new EditorApplication((l) => lines.push(l), memFs, (e) =>
    lines.push(e),
  );
  for (const p of plugins) {
    const res = app.pluginHost.loadPlugin(p);
    assert.equal(res.ok, true, `failed to load ${p.name}: ${res.error}`);
  }
  const run = (cmd: string): string[] => {
    lines.length = 0;
    app.repl.executeLine(cmd);
    return [...lines];
  };
  return { app, memFs, run };
}

test("stats counts leaves in DFS first-appearance order and containers separately", () => {
  const { app, run } = createApp([cmdStatsPlugin, shapeBoxPlugin]);
  run("init 800 600");
  assert.deepEqual(run("stats"), ["(total 0, containers 0)"]);

  run("create g g1");
  run("create rect r1 0 0 10 10 in g1");
  run("create circle c1 5 5 3 in g1");
  run('create box b1 20 20 80 40 "Hi" in g1');
  run("create rect r2 0 0 10 10");
  run('create text t1 1 2 "Note"');

  assert.deepEqual(run("stats"), [
    "rect: 3  circle: 1  text: 2  (total 6, containers 2)",
  ]);

  // stats must not enter undo stack
  run("undo");
  assert.equal(app.session.document.findShape("t1"), null);
});

test("dir works with test double for mixed entries, hidden files, empty dir, and read failure", () => {
  let entries: DirectoryEntry[] = [
    { name: "package.json", kind: "file" },
    { name: ".hidden", kind: "file" },
    { name: "plugins", kind: "dir" },
    { name: ".git", kind: "dir" },
    { name: "docs", kind: "dir" },
    { name: "demo.svg", kind: "file" },
    { name: ".", kind: "dir" },
    { name: "..", kind: "dir" },
  ];
  let shouldFail = false;
  const fakeReader: DirectoryReader = {
    getWorkingDirectory: () => "/fake/work",
    readDirectory: () => {
      if (shouldFail) throw new Error("EACCES");
      return entries;
    },
  };

  const cmd = new DirCommand(fakeReader);
  const { app } = createApp([]);
  const res1 = cmd.run([], app.session);
  assert.deepEqual(res1.lines, [
    "[DIR]  .git",
    "[DIR]  docs",
    "[DIR]  plugins",
    "[FILE]  .hidden",
    "[FILE]  demo.svg",
    "[FILE]  package.json",
  ]);

  entries = [];
  assert.deepEqual(cmd.run([], app.session).lines, ["(empty directory)"]);

  shouldFail = true;
  assert.throws(
    () => cmd.run([], app.session),
    /cannot read directory: \/fake\/work/,
  );
});

test("dir integrates with NodeFsDirectoryAdapter on a real temporary directory", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "svgframe-p2-dir-"));
  try {
    fs.mkdirSync(path.join(tmpDir, "beta-dir"));
    fs.mkdirSync(path.join(tmpDir, "alpha-dir"));
    fs.writeFileSync(path.join(tmpDir, "z.txt"), "z");
    fs.writeFileSync(path.join(tmpDir, ".env"), "secret");

    const adapter = new NodeFsDirectoryAdapter(() => tmpDir);
    const cmd = new DirCommand(adapter);
    const { app } = createApp([]);
    assert.deepEqual(cmd.run([], app.session).lines, [
      "[DIR]  alpha-dir",
      "[DIR]  beta-dir",
      "[FILE]  .env",
      "[FILE]  z.txt",
    ]);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("dir works without document and does not alter undo/redo history", () => {
  const { app, run } = createApp([cmdDirPlugin]);
  const beforeInit = run("dir");
  assert.ok(beforeInit.length > 0 && !beforeInit[0].startsWith("error:"));

  run("init 200 200");
  run("create rect r1 0 0 10 10");
  run("dir");
  run("undo");
  assert.equal(app.session.document.findShape("r1"), null);
});

test("box plugin creates composite, enforces invariants, handles fill/label with undo/redo, and degrades cleanly", () => {
  const { app, memFs, run } = createApp([shapeBoxPlugin]);
  run("init 800 600");

  // Sub-part ID collision pre-check: if n2-rect already exists, create box n2 must fail atomically
  run("create rect n2-rect 0 0 10 10");
  assert.match(
    run('create box n2 10 10 50 50 "Clash"')[0],
    /^error: id already exists: n2-rect/,
  );
  assert.equal(app.session.document.findShape("n2"), null);
  assert.equal(app.session.document.findShape("n2-label"), null);

  run('create box n1 120 100 160 60 "开始"');

  // ungroup rejected
  assert.match(run("ungroup n1")[0], /^error:/);
  // direct delete of protected sub-part rejected
  assert.match(run("delete n1-rect")[0], /^error: cannot detach protected child/);

  // set fill & label via AttributeHandler
  run("set n1 fill #f5a623");
  assert.equal(
    app.session.document.requireShape("n1-rect").attributeValue("fill"),
    "#f5a623",
  );
  run('set n1 label "处理数据 v2"');
  assert.equal(
    app.session.document.requireShape("n1-label").attributeValue("text"),
    "处理数据 v2",
  );

  // undo & redo
  run("undo");
  assert.equal(
    app.session.document.requireShape("n1-label").attributeValue("text"),
    "开始",
  );
  run("redo");
  assert.equal(
    app.session.document.requireShape("n1-label").attributeValue("text"),
    "处理数据 v2",
  );

  // save & read back with and without box plugin
  run("save box.svg");
  const xml = memFs.readTextFile("box.svg");
  assert.match(xml, /data-kind="box"/);

  const reloadedWithBox = createApp([shapeBoxPlugin]);
  reloadedWithBox.memFs.writeTextFile("box.svg", xml);
  reloadedWithBox.run("read box.svg");
  assert.equal(reloadedWithBox.app.session.document.requireShape("n1").type, "box");

  const reloadedWithoutBox = createApp([]);
  reloadedWithoutBox.memFs.writeTextFile("box.svg", xml);
  reloadedWithoutBox.run("read box.svg");
  assert.equal(reloadedWithoutBox.app.session.document.requireShape("n1").type, "g");
});

test("AttributeHandler rolls back partial mutations on throw and rejects equal-priority conflicts", () => {
  const { app, run } = createApp([shapeBoxPlugin]);
  const faulty: AttributeHandler = {
    name: "faulty-box-fill",
    priority: 50,
    handles: (shape: Shape, attr: string) =>
      shape.type === "box" && attr === "fill",
    apply: (shape: Shape, _attr: string, _val: string, doc: SvgDocument) => {
      doc.requireShape(`${shape.id}-rect`).setAttribute("fill", "red");
      throw new Error("simulated failure");
    },
  };
  app.attributeHandlers.register(faulty);

  run("init 400 300");
  run('create box n1 10 10 100 50 "Init"');
  const errLines = run("set n1 fill blue");
  assert.equal(errLines[0], "error: simulated failure");
  assert.equal(
    app.session.document.requireShape("n1-rect").attributeValue("fill"),
    null,
  );

  // Register equal-priority handler to test conflict rejection
  const conflict: AttributeHandler = {
    name: "conflict-box-fill",
    priority: 50,
    handles: (shape: Shape, attr: string) =>
      shape.type === "box" && attr === "fill",
    apply: () => ({ previousValue: null }),
  };
  app.attributeHandlers.register(conflict);
  assert.match(run("set n1 fill green")[0], /^error: conflicting attribute handlers/);
});

test("modified-star tracks edit -> save -> edit -> undo -> redo and coexists with (box)", () => {
  const { run } = createApp([shapeBoxPlugin, treeStarPlugin]);
  run("init 800 600");
  assert.deepEqual(run("tree"), ["svg (800x600)"]);

  run('create box n1 120 100 160 60 "开始"');
  let tree = run("tree").join("\n");
  assert.match(tree, /^svg \(800x600\) \*/);
  assert.match(tree, /g#n1 \(box\) \*/);

  run("save demo.svg");
  tree = run("tree").join("\n");
  assert.doesNotMatch(tree, /\*/);
  assert.match(tree, /g#n1 \(box\)/);

  run("set n1 fill #f5a623");
  tree = run("tree").join("\n");
  assert.match(tree, /rect#n1-rect.*fill=#f5a623 \*/);

  run("undo");
  tree = run("tree").join("\n");
  assert.doesNotMatch(tree, /\*/);

  run("redo");
  tree = run("tree").join("\n");
  assert.match(tree, /rect#n1-rect.*fill=#f5a623 \*/);
});
