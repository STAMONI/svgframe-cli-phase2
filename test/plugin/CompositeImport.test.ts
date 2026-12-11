import {test} from "node:test";
import assert from "node:assert/strict";
import shapeBoxPlugin from "../../plugins/shape-box";
import {EditorApplication} from "../../src/cli/EditorApplication";
import {InMemoryFileSystem} from "../support/InMemoryFileSystem";

const box='<g id="n" data-kind="box"><rect id="n-rect" width="10" height="10"/><text id="n-label">label</text></g>';
test("plugin-marked SVG duplicate IDs are rejected even when degrading to ordinary groups",()=>{
  for(const installed of [true,false]){
    for(const duplicate of ['<rect id="n-rect" width="1" height="1"/>','<g id="n"/>']){
      const output:string[]=[],files=new InMemoryFileSystem(),app=new EditorApplication(l=>output.push(l),files);
      if(installed)app.pluginHost.loadPlugin(shapeBoxPlugin);
      const run=(line:string)=>{const start=output.length;app.repl.executeLine(line);return output.slice(start);};
      run("init");run("create rect old 0 0 1 1 blue");run("set old fill red");run("undo");
      files.putFile("duplicate.svg",`<svg>${box}${duplicate}</svg>`);
      assert.deepEqual(run("read duplicate.svg"),["error: invalid SVG: duplicate.svg"]);
      assert.equal(app.session.document.requireShape("old").fill,"blue");
      run("redo");assert.equal(app.session.document.requireShape("old").fill,"red");
    }
  }
});
test("malformed composite rejection retains the existing document and redo history",()=>{
  for(const content of ['<g id="n" data-kind="box"/>', '<g id="n" data-kind="box"><circle id="n-rect" r="1"/><text id="n-label">x</text></g>']){
    const output:string[]=[],files=new InMemoryFileSystem(),app=new EditorApplication(l=>output.push(l),files);
    app.pluginHost.loadPlugin(shapeBoxPlugin);
    for(const line of ["init","create rect old 0 0 1 1 blue","set old fill red","undo"])app.repl.executeLine(line);
    files.putFile("invalid.svg",`<svg>${content}</svg>`);app.repl.executeLine("read invalid.svg");
    assert.equal(output.at(-1),"error: invalid SVG: invalid.svg");
    assert.equal(app.session.document.requireShape("old").fill,"blue");
    app.repl.executeLine("redo");assert.equal(app.session.document.requireShape("old").fill,"red");
  }
});
