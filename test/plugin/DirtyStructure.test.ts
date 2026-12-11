import {test} from "node:test";
import assert from "node:assert/strict";
import treeStarPlugin, {ModifiedStarDecorator} from "../../plugins/tree-star";
import {EditorApplication} from "../../src/cli/EditorApplication";
import {SvgDocument} from "../../src/model/SvgDocument";
import {Rect} from "../../src/model/Rect";
import {InMemoryFileSystem} from "../support/InMemoryFileSystem";

function harness() {
  const out:string[]=[],files=new InMemoryFileSystem();
  const app=new EditorApplication(l=>out.push(l),files);
  app.pluginHost.loadPlugin(treeStarPlugin);
  const run=(s:string)=>{const start=out.length;app.repl.executeLine(s);return out.slice(start);};
  run("init");run("create g group");run("create rect r 0 0 10 10");run("create rect other 20 0 10 10");run("save clean.svg");
  return {app,files,run};
}
test("moving a shape between containers or changing its z-order is dirty and undo clears it",()=>{
  const {run}=harness();
  for(const edit of ["addto group r","front r"]){
    run(edit);let tree=run("tree");
    assert.ok(tree[0].endsWith(" *"),edit);
    assert.ok(tree.find(line=>line.includes("rect#r "))!.endsWith(" *"),edit);
    run("undo");assert.equal(run("tree").some(line=>line.endsWith(" *")),false);
    run("redo");assert.ok(run("tree")[0].endsWith(" *"));run("undo");
  }
});
test("canvas resize changes dirtiness without creating a new save baseline",()=>{
  const {run}=harness();
  run("set r fill red");run("canvas 400 300");
  let tree=run("tree");assert.ok(tree[0].endsWith(" *"));
  assert.ok(tree.find(line=>line.includes("rect#r "))!.endsWith(" *"));
  assert.deepEqual(run("undo"),["error: undo not allowed after io command"]);
  run("save");assert.equal(run("tree").some(line=>line.endsWith(" *")),false);
  run("canvas 800 600");assert.ok(run("tree")[0].endsWith(" *"));
  run("canvas 400 300");assert.equal(run("tree").some(line=>line.endsWith(" *")),false);
});
test("failed read/save preserves the saved baseline and pending undo",()=>{
  const {files,run}=harness();run("set r fill red");
  files.failAllWrites();assert.match(run("save")[0],/^error: cannot write file/);
  assert.match(run("read missing.svg")[0],/^error: cannot read file/);
  assert.ok(run("tree")[0].endsWith(" *"));
  run("undo");assert.equal(run("tree").some(line=>line.endsWith(" *")),false);
});
test("modified-star independently compares sibling order and canvas dimensions",()=>{
  const doc=new SvgDocument(10,10),decorator=new ModifiedStarDecorator();
  const a=new Rect("a",0,0,1,1),b=new Rect("b",0,0,1,1);
  doc.attachShape(a,null);doc.attachShape(b,null);decorator.captureBaseline(doc);
  doc.relocateShape(a,null);decorator.recomputeDirty(doc);
  assert.equal(decorator.decorateRoot(doc),"*");assert.equal(decorator.decorateShape(a),"*");
  doc.relocateShape(a,null,0);decorator.recomputeDirty(doc);assert.equal(decorator.decorateRoot(doc),null);
  doc.setSize(20,10);decorator.recomputeDirty(doc);assert.equal(decorator.decorateRoot(doc),"*");
});
