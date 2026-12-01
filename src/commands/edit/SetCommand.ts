import { CliError } from "../../errors/CliError";
import { formatNumber, parseNumber } from "../../model/NumberCodec";
import { AttributeHandlerRegistry } from "../../plugin/AttributeHandlerRegistry";
import type { Command, CommandResult } from "../Command";
import type { EditorSession } from "../EditorSession";

/**
 * `set <id> <attr> <value>` — sets an attribute via AttributeHandler or the
 * Phase 1 default whitelist.
 */
export class SetCommand implements Command {
  public readonly name = "set";
  public readonly syntax = "set <id> <attr> <value>";
  public readonly description = "set one whitelisted attribute of a shape";
  public readonly category = "edit" as const;
  public readonly requiresDocument = true;

  public constructor(
    private readonly attributeHandlers: AttributeHandlerRegistry = new AttributeHandlerRegistry(),
  ) {}

  public run(
    args: readonly string[],
    session: EditorSession,
  ): CommandResult {
    if (args.length !== 3) {
      throw new CliError(`invalid parameters for set (expected: ${this.syntax})`);
    }
    const id = args[0];
    const attribute = args[1];
    const rawValue = args[2];
    const document = session.document;
    const shape = document.requireShape(id);

    const handled = this.attributeHandlers.tryApply(
      shape,
      attribute,
      rawValue,
      document,
    );
    let previousValue: string | null;
    if (handled !== null) {
      previousValue = handled.previousValue;
    } else {
      // Throws `unknown attribute` before anything is mutated.
      previousValue = shape.attributeValue(attribute);
      shape.setAttribute(attribute, rawValue);
    }
    const label = `${shape.type}#${shape.id}`;
    return {
      lines: [
        `${label} updated: ${attribute}=${this.describeValue(attribute, rawValue)}`,
      ],
      undoLines: [
        previousValue === null
          ? `${label} updated: ${attribute}=<unset>`
          : `${label} updated: ${attribute}=${this.describeValue(attribute, previousValue)}`,
      ],
    };
  }

  /** Renders one attribute value the way the CLI echoes it. */
  private describeValue(attribute: string, value: string): string {
    if (attribute === "text") {
      return `"${value}"`;
    }
    if (attribute === "fill" || attribute === "stroke") {
      return value;
    }
    try {
      return formatNumber(parseNumber(value, attribute));
    } catch {
      return value;
    }
  }
}
