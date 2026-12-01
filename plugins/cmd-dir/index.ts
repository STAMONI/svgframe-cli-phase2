import type { Command, CommandResult } from "../../src/commands/Command";
import type { EditorSession } from "../../src/commands/EditorSession";
import { CliError } from "../../src/errors/CliError";
import type { Plugin, PluginContext } from "../../src/plugin/extensions";
import type { DirectoryEntry, DirectoryReader } from "./directory-reader";
import { NodeFsDirectoryAdapter } from "./node-fs-adapter";

export type { DirectoryEntry, DirectoryReader, EntryKind } from "./directory-reader";
export { NodeFsDirectoryAdapter } from "./node-fs-adapter";

function compareNames(a: DirectoryEntry, b: DirectoryEntry): number {
  if (a.name < b.name) return -1;
  if (a.name > b.name) return 1;
  return 0;
}

/**
 * Client in the Adapter Pattern: depends only on `DirectoryReader`.
 */
export class DirCommand implements Command {
  public readonly name = "dir";
  public readonly syntax = "dir";
  public readonly description =
    "list files and subdirectories in the current working directory";
  public readonly category = "query" as const;
  public readonly requiresDocument = false;

  public constructor(
    private readonly reader: DirectoryReader = new NodeFsDirectoryAdapter(),
  ) {}

  public run(args: readonly string[], _session: EditorSession): CommandResult {
    if (args.length !== 0) {
      throw new CliError(`invalid parameters for dir (expected: ${this.syntax})`);
    }
    const cwd = this.reader.getWorkingDirectory();
    let entries: DirectoryEntry[];
    try {
      entries = this.reader.readDirectory(cwd);
    } catch {
      throw new CliError(`cannot read directory: ${cwd}`);
    }

    const filtered = entries.filter((e) => e.name !== "." && e.name !== "..");
    if (filtered.length === 0) {
      return { lines: ["(empty directory)"] };
    }

    const dirs = filtered.filter((e) => e.kind === "dir").sort(compareNames);
    const files = filtered.filter((e) => e.kind !== "dir").sort(compareNames);

    const lines: string[] = [];
    for (const d of dirs) {
      lines.push(`[DIR]  ${d.name}`);
    }
    for (const f of files) {
      const tag = f.kind === "file" ? "[FILE]" : "[OTHER]";
      lines.push(`${tag}  ${f.name}`);
    }
    return { lines };
  }
}

const dirPlugin: Plugin = {
  name: "@svgframe/plugin-cmd-dir",
  contributes: {
    commands: ["dir"],
  },
  activate(ctx: PluginContext): void {
    ctx.registerCommand(new DirCommand(new NodeFsDirectoryAdapter()));
  },
};

export default dirPlugin;
