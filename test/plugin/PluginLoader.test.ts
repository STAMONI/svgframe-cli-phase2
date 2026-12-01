import { test } from "node:test";
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { EditorApplication } from "../../src/cli/EditorApplication";
import { loadPluginsFromConfig } from "../../src/host/ConfigPluginLoader";
import { createApplicationFromArgs } from "../../src/index";

test("ConfigPluginLoader handles all 4 failure cases, duplicate registration, rollback, invalid config, and enabled:false", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "svgframe-p2-loader-"));
  try {
    fs.writeFileSync(path.join(tmpDir, "no-default.js"), "exports.x = 1;");
    fs.writeFileSync(
      path.join(tmpDir, "mismatch.js"),
      `module.exports = {
        default: {
          name: 'mismatch-plugin',
          contributes: { commands: ['cmd-a'] },
          activate(ctx) {
            ctx.registerCommand({ name: 'cmd-b', syntax: 'cmd-b', description: 'b', category: 'query', requiresDocument: false, run() { return { lines: [] }; } });
          }
        }
      };`,
    );
    fs.writeFileSync(
      path.join(tmpDir, "throws.js"),
      `module.exports = {
        default: {
          name: 'throws-plugin',
          contributes: { commands: ['ghost'] },
          activate(ctx) {
            ctx.registerCommand({ name: 'ghost', syntax: 'ghost', description: 'g', category: 'query', requiresDocument: false, run() { return { lines: [] }; } });
            throw new Error('boom');
          }
        }
      };`,
    );
    fs.writeFileSync(
      path.join(tmpDir, "dup.js"),
      `module.exports = {
        default: {
          name: 'dup-plugin',
          contributes: { commands: ['help'] },
          activate(ctx) {
            ctx.registerCommand({ name: 'help', syntax: 'help', description: 'dup', category: 'query', requiresDocument: false, run() { return { lines: [] }; } });
          }
        }
      };`,
    );
    fs.writeFileSync(
      path.join(tmpDir, "good.js"),
      `module.exports = {
        default: {
          name: 'good-plugin',
          contributes: { commands: ['ping'] },
          activate(ctx) {
            ctx.registerCommand({ name: 'ping', syntax: 'ping', description: 'p', category: 'query', requiresDocument: false, run() { return { lines: ['pong'] }; } });
          }
        }
      };`,
    );

    const cfgPath = path.join(tmpDir, "plugins.config.json");
    fs.writeFileSync(
      cfgPath,
      JSON.stringify({
        plugins: [
          { module: "./missing" },
          { module: "./no-default.js" },
          { module: "./mismatch.js" },
          { module: "./throws.js" },
          { module: "./dup.js" },
          { module: "./good.js", enabled: false },
          { module: "./good.js", enabled: true },
        ],
      }),
    );

    const errors: string[] = [];
    const out: string[] = [];
    const app = new EditorApplication(
      (l) => out.push(l),
      undefined,
      (e) => errors.push(e),
    );
    loadPluginsFromConfig(cfgPath, app.pluginHost, (e) => errors.push(e));

    assert.equal(errors[0], "error: plugin not found: ./missing");
    assert.equal(errors[1], "error: plugin has no default export: ./no-default.js");
    assert.match(errors[2], /^error: plugin manifest mismatch: mismatch-plugin/);
    assert.equal(errors[3], "error: plugin failed to activate: throws-plugin (boom)");
    assert.equal(errors[4], "error: duplicate registration: commands/help");

    // Verify rollback
    assert.equal(app.registry.has("cmd-b"), false);
    assert.equal(app.registry.has("ghost"), false);
    // Verify good plugin succeeded
    app.repl.executeLine("ping");
    assert.deepEqual(out, ["pong"]);

    // Invalid config
    const badCfg = path.join(tmpDir, "bad.json");
    fs.writeFileSync(badCfg, "{ bad json");
    const badErrors: string[] = [];
    loadPluginsFromConfig(badCfg, app.pluginHost, (e) => badErrors.push(e));
    assert.equal(badErrors[0], "error: invalid plugin config");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Mode A (code assembly) and Mode B (config assembly) produce byte-identical output", () => {
  const repoRoot = path.resolve(__dirname, "../../..");
  const configPath = path.join(repoRoot, "plugins.config.json");

  for (const name of ["cli-1.txt", "cli-box.txt", "cli-commands.txt"]) {
    const transcript = fs
      .readFileSync(path.join(repoRoot, "doc", "transcript", name), "utf8")
      .split(/\r?\n/);

    const outA: string[] = [];
    const errA: string[] = [];
    const { application: appA } = createApplicationFromArgs(
      [],
      (l) => outA.push(l),
      (e) => errA.push(e),
    );

    const outB: string[] = [];
    const errB: string[] = [];
    const { application: appB } = createApplicationFromArgs(
      ["--config", configPath],
      (l) => outB.push(l),
      (e) => errB.push(e),
    );

    assert.deepEqual(errA, []);
    assert.deepEqual(errB, []);

    for (const line of transcript) {
      appA.repl.executeLine(line);
      appB.repl.executeLine(line);
    }

    assert.equal(outA.join("\n"), outB.join("\n"), `mismatch on ${name}`);
  }
});
