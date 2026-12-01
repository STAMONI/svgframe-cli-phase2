import { Container } from "../../model/Container";
import type { Shape } from "../../model/Shape";
import type { SvgDocument } from "../../model/SvgDocument";
import { TreeDecoratorRegistry } from "../../plugin/TreeDecoratorRegistry";

interface TreeEntry {
  readonly shape: Shape;
  readonly prefix: string;
  readonly label: string;
  readonly description: string;
}

/**
 * Renders the document tree for the `tree` command.
 * Supports optional `TreeDecorator` plugins without modifying the renderer.
 */
export class TreeRenderer {
  public constructor(
    private readonly decorators: TreeDecoratorRegistry = new TreeDecoratorRegistry(),
  ) {}

  /** @throws CliError `no such shape: <id>` for unknown subtree roots */
  public render(document: SvgDocument, rootId?: string): string[] {
    if (rootId === undefined) {
      const entries: TreeEntry[] = [];
      this.collectChildren(document.canvas, [], entries);
      const rootSuffix = this.decorators.decorateRoot(document);
      return [
        `svg (${document.canvas.describeCanvasSize()})${rootSuffix}`,
        ...this.align(entries, document),
      ];
    }
    const root = document.requireShape(rootId);
    const entries: TreeEntry[] = [];
    if (root instanceof Container) {
      this.collectChildren(root, [], entries);
    }
    const rootSuffix = this.decorators.decorateShape(root, document);
    return [
      `${this.describeRoot(root)}${rootSuffix}`,
      ...this.align(entries, document),
    ];
  }

  private collectChildren(
    container: Container,
    ancestorIsLast: readonly boolean[],
    entries: TreeEntry[],
  ): void {
    const children = container.children;
    for (let index = 0; index < children.length; index += 1) {
      const child = children[index];
      const isLast = index === children.length - 1;
      const vertical = ancestorIsLast
        .map((last) => (last ? "    " : "│   "))
        .join("");
      const branch = isLast ? "└── " : "├── ";
      entries.push({
        shape: child,
        prefix: `${vertical}${branch}`,
        label: `${child.tagName}#${child.id}`,
        description: child.describeInline(),
      });
      if (child instanceof Container) {
        this.collectChildren(child, [...ancestorIsLast, isLast], entries);
      }
    }
  }

  private align(entries: readonly TreeEntry[], document: SvgDocument): string[] {
    const column =
      entries.reduce(
        (max, entry) => Math.max(max, entry.prefix.length + entry.label.length),
        0,
      ) + 2;
    return entries.map((entry) => {
      const head = `${entry.prefix}${entry.label}`;
      const suffix = this.decorators.decorateShape(entry.shape, document);
      if (entry.description.length === 0) {
        return `${head}${suffix}`;
      }
      return `${head}${" ".repeat(column - head.length)}${entry.description}${suffix}`;
    });
  }

  private describeRoot(shape: Shape): string {
    const inline = shape.describeInline();
    return inline.length === 0
      ? `${shape.type}#${shape.id}`
      : `${shape.type}#${shape.id} ${inline}`;
  }
}
