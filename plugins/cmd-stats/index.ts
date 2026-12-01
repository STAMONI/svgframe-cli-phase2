import type { Command, CommandResult } from "../../src/commands/Command";
import type { EditorSession } from "../../src/commands/EditorSession";
import { CliError } from "../../src/errors/CliError";
import { Container } from "../../src/model/Container";
import type { Shape } from "../../src/model/Shape";
import type { Plugin, PluginContext } from "../../src/plugin/extensions";

export class StatsCommand implements Command {
  public readonly name = "stats";
  public readonly syntax = "stats";
  public readonly description = "show shape and container statistics";
  public readonly category = "query" as const;
  public readonly requiresDocument = true;

  public run(args: readonly string[], session: EditorSession): CommandResult {
    if (args.length !== 0) {
      throw new CliError(`invalid parameters for stats (expected: ${this.syntax})`);
    }
    const doc = session.document;
    const counts = new Map<string, number>();
    let totalLeaves = 0;
    let containers = 0;

    const visit = (nodes: readonly Shape[]): void => {
      for (const node of nodes) {
        if (node instanceof Container) {
          containers += 1;
          visit(node.children);
        } else {
          totalLeaves += 1;
          counts.set(node.type, (counts.get(node.type) ?? 0) + 1);
        }
      }
    };

    visit(doc.canvas.children);

    if (totalLeaves === 0 && containers === 0) {
      return { lines: ["(total 0, containers 0)"] };
    }
    const parts: string[] = [];
    for (const [type, count] of counts.entries()) {
      parts.push(`${type}: ${count}`);
    }
    const summary = `(total ${totalLeaves}, containers ${containers})`;
    return {
      lines: [parts.length > 0 ? `${parts.join("  ")}  ${summary}` : summary],
    };
  }
}

const statsPlugin: Plugin = {
  name: "@svgframe/plugin-cmd-stats",
  contributes: {
    commands: ["stats"],
  },
  activate(ctx: PluginContext): void {
    ctx.registerCommand(new StatsCommand());
  },
};

export default statsPlugin;
