import { test } from "node:test";
import assert from "node:assert/strict";
import { EditorApplication } from "../../src/cli/EditorApplication";
import shapeBoxPlugin from "../../plugins/shape-box";
import { InMemoryFileSystem } from "../support/InMemoryFileSystem";

function harness() {
  const output: string[] = [];
  const app = new EditorApplication(line => output.push(line), new InMemoryFileSystem());
  assert.equal(app.pluginHost.loadPlugin(shapeBoxPlugin).ok, true);
  const run = (line: string) => {
    const start = output.length;
    app.repl.executeLine(line);
    return output.slice(start);
  };
  const fill = () => app.session.document.requireShape("n-rect").fill;
  run("init"); run('create box n 0 0 10 10 "label"');
  return { app, run, fill };
}

test("failed attribute edits after undo preserve both sides of the redo entry", () => {
  const { app, run, fill } = harness();
  run("set n fill blue"); run("set n fill red"); run("undo");
  app.attributeHandlers.register({
    name: "partial-failure", priority: 50,
    handles: (shape, attr) => shape.type === "box" && attr === "fill",
    apply: (_shape, _attr, _value, document) => {
      document.requireShape("n-rect").setAttribute("fill", "green");
      document.requireShape("n-label").setAttribute("text", "partly changed");
      throw new Error("partial failure");
    },
  });
  assert.deepEqual(run("set n fill ignored"), ["error: partial failure"]);
  assert.equal(fill(), "blue");
  assert.equal(app.session.document.requireShape("n-label").contentText(), "label");
  run("redo"); assert.equal(fill(), "red");
  run("undo"); assert.equal(fill(), "blue");
  assert.equal(app.session.document.requireShape("n-label").contentText(), "label");
});

test("editing after redo cannot rewrite the older history snapshot", () => {
  const { run, fill } = harness();
  run("set n fill blue"); run("set n fill red"); run("undo"); run("redo");
  run("set n fill green"); run("undo"); assert.equal(fill(), "red");
  run("undo"); assert.equal(fill(), "blue");
  run("redo"); assert.equal(fill(), "red");
  run("redo"); assert.equal(fill(), "green");
});
