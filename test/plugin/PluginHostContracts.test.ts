import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { EditorApplication } from "../../src/cli/EditorApplication";
import { loadPluginsFromConfig } from "../../src/host/ConfigPluginLoader";
import { createApplicationFromArgs } from "../../src/index";
import type { Plugin, PluginContext, Command } from "../../src/plugin/extensions";

const command = (name: string): Command => ({ name, syntax: name, description: name,
  category: "query", requiresDocument: false, run: () => ({lines: [name]}) });
function host() {
  const errors: string[] = [];
  const app = new EditorApplication(() => {}, undefined, line => errors.push(line));
  return { app, errors };
}
test("malformed contributes never escapes the loader or publishes partial registrations", () => {
  for (const contributes of [{commands:123}, {commands:"leak"}, {commands:["leak","leak"]}, {commands:[null]}, {unknown:[]}]) {
    const { app, errors } = host();
    const plugin = {name:"malformed", contributes, activate(ctx:PluginContext) {ctx.registerCommand(command("leak"));}} as Plugin;
    assert.doesNotThrow(() => app.pluginHost.loadPlugin(plugin));
    assert.match(errors[0], /^error: plugin manifest mismatch: malformed/);
    assert.equal(app.registry.has("leak"), false);
    assert.equal(app.pluginHost.loadPlugin({name:"later",contributes:{commands:["later"]},activate:ctx=>ctx.registerCommand(command("later"))}).ok,true);
  }
});
test("caught duplicate errors still reject the whole activation", () => {
  const {app,errors}=host();
  const result=app.pluginHost.loadPlugin({name:"caught",contributes:{commands:["leak"]},activate(ctx){
    ctx.registerCommand(command("leak"));
    try {ctx.registerCommand(command("help"));}catch {}
  }});
  assert.equal(result.ok,false);assert.deepEqual(errors,["error: duplicate registration: commands/help"]);
  assert.equal(app.registry.has("leak"),false);
});
test("closed activation contexts reject late registrations",()=>{
  const {app}=host();let retained:PluginContext|undefined;
  app.pluginHost.loadPlugin({name:"capture",activate:ctx=>{retained=ctx;}});
  assert.throws(()=>retained!.registerCommand(command("late")),/registration is closed/);
  assert.throws(()=>retained!.onDocumentEvent(()=>{}),/registration is closed/);
  assert.equal(app.registry.has("late"),false);
});
test("missing extension methods are rejected before any category is published",()=>{
  for(const register of [
    (ctx:PluginContext)=>ctx.registerShape({type:"bad"} as never),
    (ctx:PluginContext)=>ctx.registerCommand({name:"bad"} as never),
    (ctx:PluginContext)=>ctx.registerTreeDecorator({name:"bad"} as never),
    (ctx:PluginContext)=>ctx.registerAttributeHandler({name:"bad"} as never),
  ]){
    const {app,errors}=host();
    const result=app.pluginHost.loadPlugin({name:"contract",activate(ctx){ctx.registerCommand(command("leak"));register(ctx);}});
    assert.equal(result.ok,false);assert.match(errors[0],/plugin failed to activate: contract \(invalid /);
    assert.equal(app.registry.has("leak"),false);
  }
});
test("missing --config value starts with builtins and reports invalid config",()=>{
  for(const args of [["--config"],["--config","--no-plugins"]]){
    const errors:string[]=[];const {application}=createApplicationFromArgs(args,()=>{},line=>errors.push(line));
    assert.deepEqual(errors,["error: invalid plugin config"]);
    assert.equal(application.registry.has("stats"),false);assert.equal(application.registry.has("help"),true);
  }
});
test("package manifests remain authoritative for nested package entrypoints",()=>{
  const root=mkdtempSync(join(tmpdir(),"svg-nested-package-"));
  try{
    const pkg=join(root,"node_modules","fixture");mkdirSync(join(pkg,"dist"),{recursive:true});
    writeFileSync(join(pkg,"package.json"),JSON.stringify({name:"fixture",main:"dist/index.cjs",contributes:{commands:["declared"]}}));
    writeFileSync(join(pkg,"dist","index.cjs"),`exports.default={name:'fixture',contributes:{commands:['leak']},activate(ctx){ctx.registerCommand({name:'leak',syntax:'leak',description:'leak',category:'query',requiresDocument:false,run(){return {lines:[]}}})}}`);
    const config=join(root,"plugins.json");writeFileSync(config,JSON.stringify({plugins:[{module:"fixture"}]}));
    const {app,errors}=host();loadPluginsFromConfig(config,app.pluginHost,e=>errors.push(e));
    assert.match(errors[0],/^error: plugin manifest mismatch: fixture/);assert.equal(app.registry.has("leak"),false);
  }finally{rmSync(root,{recursive:true,force:true});}
});
test("module dependency evaluation errors retain the package name and allow later plugins",()=>{
  const root=mkdtempSync(join(tmpdir(),"svg-evaluation-"));
  try{
    const pkg=join(root,"bad");mkdirSync(pkg);
    writeFileSync(join(pkg,"package.json"),JSON.stringify({name:"bad-package",main:"index.cjs"}));
    writeFileSync(join(pkg,"index.cjs"),"require('./missing-dependency')");
    const config=join(root,"plugins.json");writeFileSync(config,JSON.stringify({plugins:[{module:"./bad"}]}));
    const {app,errors}=host();loadPluginsFromConfig(config,app.pluginHost,e=>errors.push(e));
    assert.match(errors[0],/^error: plugin failed to activate: bad-package/);
    assert.equal(app.registry.has("help"),true);
  }finally{rmSync(root,{recursive:true,force:true});}
});
test("local single-file plugins inside a host workspace do not inherit the host package.json",()=>{
  const root=mkdtempSync(join(tmpdir(),"svg-host-workspace-"));
  try{
    writeFileSync(join(root,"package.json"),JSON.stringify({name:"host-workspace",private:true}));
    mkdirSync(join(root,"plugins"),{recursive:true});
    writeFileSync(join(root,"plugins","single.cjs"),`exports.default={name:'single-plugin',contributes:{commands:['hello']},activate(ctx){ctx.registerCommand({name:'hello',syntax:'hello',description:'hello',category:'query',requiresDocument:false,run(){return {lines:['world']}}})}}`);
    writeFileSync(join(root,"plugins","broken.cjs"),"throw new Error('eval-boom')");
    const config=join(root,"plugins.config.json");
    writeFileSync(config,JSON.stringify({plugins:[{module:"./plugins/single.cjs"},{module:"./plugins/broken.cjs"}]}));
    const {app,errors}=host();
    loadPluginsFromConfig(config,app.pluginHost,e=>errors.push(e));
    assert.equal(app.registry.has("hello"),true);
    assert.equal(errors.length,1);
    assert.match(errors[0],/^error: plugin failed to activate: \.\/plugins\/broken\.cjs \(eval-boom\)$/);
  }finally{rmSync(root,{recursive:true,force:true});}
});
test("plugins with missing or blank name are rejected without printing undefined",()=>{
  for(const badName of [undefined,"","   "]){
    const {app,errors}=host();
    const res=app.pluginHost.loadPlugin({name:badName as unknown as string,contributes:{commands:["leak"]},activate(ctx){ctx.registerCommand(command("leak"));}});
    assert.equal(res.ok,false);
    assert.equal(app.registry.has("leak"),false);
    assert.doesNotMatch(errors[0]??"",/\bundefined\b/);
    assert.match(errors[0]??"",/^error: plugin failed to activate:/);
  }
});
