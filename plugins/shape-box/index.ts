import { CliError } from "../../src/errors/CliError";
import type { AttributeLookup } from "../../src/model/AttributeLookup";
import { Container } from "../../src/model/Container";
import { parseNumber, parsePositiveNumber } from "../../src/model/NumberCodec";
import { Rect } from "../../src/model/Rect";
import type { AttributeEntry, Shape } from "../../src/model/Shape";
import type { SvgDocument } from "../../src/model/SvgDocument";
import { TextShape } from "../../src/model/TextShape";
import type {
  AttributeApplyResult,
  AttributeHandler,
  Plugin,
  PluginContext,
  ShapeProvider,
  TreeDecorator,
} from "../../src/plugin/extensions";

export class BoxShape extends Container {
  public readonly type = "box";
  public readonly tagName = "g";

  public constructor(id: string) {
    super(id);
  }

  public override get isPluginComposite(): boolean {
    return true;
  }

  public override isProtectedChild(child: Shape): boolean {
    return child.id === `${this.id}-rect` || child.id === `${this.id}-label`;
  }

  protected override geometryEntries(): AttributeEntry[] {
    return [["data-kind", "box"]];
  }

  protected override createEmptyContainer(): Container {
    return new BoxShape(this.id);
  }
}

export class BoxShapeProvider implements ShapeProvider {
  public readonly type = "box";
  public readonly dataKind = "box";
  public readonly svgTag = "g";

  public constructor(private readonly defaultFill?: string) {}

  public createFromTokens(id: string, params: readonly string[]): Shape {
    if (params.length !== 5) {
      throw new CliError(
        `invalid parameters for create box (expected 5 parameters, got ${params.length})`,
      );
    }
    const x = parseNumber(params[0], "x");
    const y = parseNumber(params[1], "y");
    const width = parsePositiveNumber(params[2], "width");
    const height = parsePositiveNumber(params[3], "height");
    const label = params[4];

    const box = new BoxShape(id);
    const rect = new Rect(`${id}-rect`, x, y, width, height);
    if (this.defaultFill !== undefined) {
      rect.setAttribute("fill", this.defaultFill);
    }
    const text = new TextShape(
      `${id}-label`,
      x + 20,
      y + Math.round(height / 2) + 5,
      label,
    );
    box.appendShape(rect);
    box.appendShape(text);
    return box;
  }

  public createFromSvg(id: string, _attributes: AttributeLookup): Shape {
    return new BoxShape(id);
  }

  public validateAfterImport(shape: Shape): void {
    if (!(shape instanceof BoxShape)) {
      return;
    }
    const rect = shape.children.find(
      (c) => c.id === `${shape.id}-rect` && c.type === "rect",
    );
    const label = shape.children.find(
      (c) => c.id === `${shape.id}-label` && c.type === "text",
    );
    if (!rect || !label) {
      throw new CliError(
        `invalid box#${shape.id}: missing required sub-parts (${shape.id}-rect and ${shape.id}-label)`,
      );
    }
  }
}

export class BoxAttributeHandler implements AttributeHandler {
  public readonly name = "box-attributes";
  public readonly priority = 10;

  public handles(shape: Shape, attr: string): boolean {
    return shape.type === "box" && (attr === "fill" || attr === "label");
  }

  public apply(
    shape: Shape,
    attr: string,
    value: string,
    document: SvgDocument,
  ): AttributeApplyResult {
    if (attr === "fill") {
      const rect = document.requireShape(`${shape.id}-rect`);
      const previousValue = rect.attributeValue("fill");
      rect.setAttribute("fill", value);
      return { previousValue };
    }
    if (attr === "label") {
      const label = document.requireShape(`${shape.id}-label`);
      const previousValue = label.attributeValue("text");
      label.setAttribute("text", value);
      return { previousValue };
    }
    throw new CliError(`unknown attribute: ${attr}`);
  }
}

export class BoxTypeLabelDecorator implements TreeDecorator {
  public readonly name = "box-type-label";
  public readonly order = 10;

  public decorateShape(shape: Shape): string | null {
    return shape.type === "box" ? "(box)" : null;
  }
}

const boxPlugin: Plugin = {
  name: "@svgframe/plugin-shape-box",
  contributes: {
    shapes: ["box"],
    attributes: ["box-attributes"],
    decorators: ["box-type-label"],
  },
  activate(ctx: PluginContext, options?: Record<string, unknown>): void {
    const defaultFill =
      typeof options?.fill === "string" ? options.fill : undefined;
    ctx.registerShape(new BoxShapeProvider(defaultFill));
    ctx.registerAttributeHandler(new BoxAttributeHandler());
    ctx.registerTreeDecorator(new BoxTypeLabelDecorator());
  },
};

export default boxPlugin;
