/**
 * Entry point of the SVG editor CLI (Phase 2: Plugin-based architecture).
 *
 * Usage:
 * - `node dist/src/index.js`: Mode A (code assembly)
 * - `node dist/src/index.js --config plugins.config.json`: Mode B (config assembly)
 * - `node dist/src/index.js --no-plugins`: Phase 1 built-in baseline only
 * - `node dist/src/index.js [options] script.txt`: replays commands from a script file
 */
import { readFileSync } from "node:fs";
import { EditorApplication } from "./cli/EditorApplication";
import { assembleOptionalPluginsByCode } from "./host/CodeAssembly";
import { loadPluginsFromConfig } from "./host/ConfigPluginLoader";

process.stdout.on("error", (error: Error) => {
  if ((error as NodeJS.ErrnoException).code === "EPIPE") {
    process.exit(0);
  }
});

export function createApplicationFromArgs(
  argv: readonly string[],
  out: (line: string) => void = (line) => process.stdout.write(`${line}\n`),
  errorWriter: (msg: string) => void = (msg) => process.stderr.write(`${msg}\n`),
): { application: EditorApplication; scriptPath?: string } {
  const application = new EditorApplication(out, undefined, errorWriter);
  let configPath: string | undefined;
  let noPlugins = false;
  let invalidConfig = false;
  let scriptPath: string | undefined;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--config") {
      if (argv[i + 1] === undefined || argv[i + 1].startsWith("-")) {
        invalidConfig = true;
        errorWriter("error: invalid plugin config");
      } else {
        configPath = argv[i + 1];
        i += 1;
      }
    } else if (arg === "--no-plugins") {
      noPlugins = true;
    } else if (!arg.startsWith("-")) {
      scriptPath = arg;
    }
  }

  if (invalidConfig) {
    // Invalid config syntax keeps only the default built-in capabilities.
  } else if (configPath !== undefined) {
    loadPluginsFromConfig(configPath, application.pluginHost, errorWriter);
  } else if (!noPlugins) {
    assembleOptionalPluginsByCode(application.pluginHost);
  }

  return { application, scriptPath };
}

function runScript(application: EditorApplication, scriptPath: string): void {
  let content: string;
  try {
    content = readFileSync(scriptPath, "utf8");
  } catch {
    process.stdout.write(`error: cannot read file: ${scriptPath}\n`);
    process.exitCode = 1;
    return;
  }
  for (const line of content.split(/\r?\n/)) {
    application.repl.executeLine(line);
    if (application.session.exitRequested) {
      break;
    }
  }
}

function main(): void {
  const { application, scriptPath } = createApplicationFromArgs(
    process.argv.slice(2),
  );
  if (scriptPath !== undefined) {
    runScript(application, scriptPath);
    return;
  }
  void application.repl.start();
}

if (require.main === module) {
  main();
}
