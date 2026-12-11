import { Container } from "../../src/model/Container";
import type { Shape } from "../../src/model/Shape";
import type { SvgDocument } from "../../src/model/SvgDocument";
import type {
  DocumentEvent,
  Plugin,
  PluginContext,
  TreeDecorator,
} from "../../src/plugin/extensions";

function serializeShapeState(shape: Shape): string {
  return JSON.stringify({
    id: shape.id,
    type: shape.type,
    attrs: shape.attributeEntries(),
    text: shape.contentText(),
    parent: shape.parent ? [shape.parent.type, shape.parent.id] : null,
    index: shape.parent?.childIndex(shape),
    children: shape instanceof Container ? shape.children.map(child => child.id) : [],
  });
}

function collectShapes(document: SvgDocument): Map<string, Shape> {
  const map = new Map<string, Shape>();
  const visit = (nodes: readonly Shape[]): void => {
    for (const node of nodes) {
      map.set(node.id, node);
      if (node instanceof Container) {
        visit(node.children);
      }
    }
  };
  visit(document.canvas.children);
  return map;
}

/**
 * TreeDecorator that appends `*` to modified shapes and dirty root.
 * All state is encapsulated inside instance fields (no module-level state).
 */
export class ModifiedStarDecorator implements TreeDecorator {
  public readonly name = "modified-star";
  public readonly order = 20;

  private readonly savedStates = new Map<string, string>();
  private readonly dirtyIds = new Set<string>();
  private rootDirty = false;
  private savedCanvas = "";

  private canvasState(document: SvgDocument): string {
    return JSON.stringify([document.width, document.height, document.canvas.children.map(child => child.id)]);
  }

  public handleDocumentEvent(event: DocumentEvent): void {
    if (event.type === "init" || event.type === "read" || event.type === "save") {
      this.captureBaseline(event.document);
    } else if (
      event.type === "resize" ||
      event.type === "edit" ||
      event.type === "undo" ||
      event.type === "redo"
    ) {
      this.recomputeDirty(event.document);
    }
  }

  public captureBaseline(document: SvgDocument): void {
    this.savedStates.clear();
    this.savedCanvas = this.canvasState(document);
    for (const [id, shape] of collectShapes(document).entries()) {
      this.savedStates.set(id, serializeShapeState(shape));
    }
    this.dirtyIds.clear();
    this.rootDirty = false;
  }

  public recomputeDirty(document: SvgDocument): void {
    this.dirtyIds.clear();
    const current = collectShapes(document);
    for (const [id, shape] of current.entries()) {
      const prev = this.savedStates.get(id);
      const now = serializeShapeState(shape);
      if (prev === undefined || prev !== now) {
        this.dirtyIds.add(id);
      }
    }
    const removedAny = [...this.savedStates.keys()].some((id) => !current.has(id));
    this.rootDirty = this.dirtyIds.size > 0 || removedAny || this.canvasState(document) !== this.savedCanvas;
  }

  public decorateRoot(_document: SvgDocument): string | null {
    return this.rootDirty ? "*" : null;
  }

  public decorateShape(shape: Shape): string | null {
    return this.dirtyIds.has(shape.id) ? "*" : null;
  }
}

const treeStarPlugin: Plugin = {
  name: "@svgframe/plugin-tree-star",
  contributes: {
    decorators: ["modified-star"],
  },
  activate(ctx: PluginContext): void {
    const decorator = new ModifiedStarDecorator();
    ctx.registerTreeDecorator(decorator);
    ctx.onDocumentEvent((event) => decorator.handleDocumentEvent(event));
  },
};

export default treeStarPlugin;
