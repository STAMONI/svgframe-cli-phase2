import type { Command } from "../commands/Command";
import type { AttributeLookup } from "../model/AttributeLookup";
import type { Shape } from "../model/Shape";
import type { SvgDocument } from "../model/SvgDocument";

export type { Command };

/**
 * Extension Point 1: ShapeProvider
 * Registers a shape type (creation from CLI tokens and import from SVG).
 */
export interface ShapeProvider {
  readonly type: string;
  /** Optional `data-kind` attribute value used to match `<g data-kind="...">` on import. */
  readonly dataKind?: string;
  /** Optional SVG tag name (defaults to `type` when `dataKind` is not set). */
  readonly svgTag?: string;
  createFromTokens(id: string, params: readonly string[]): Shape;
  createFromSvg(
    id: string,
    attributes: AttributeLookup,
    content: string,
  ): Shape;
  /** Optional post-import validation after children are attached. */
  validateAfterImport?(shape: Shape, document: SvgDocument): void;
}

/**
 * Extension Point 3: TreeDecorator
 * Appends trailing tags to lines in `tree` output without modifying the renderer or core.
 */
export interface TreeDecorator {
  readonly name: string;
  readonly order?: number;
  decorateRoot?(document: SvgDocument): string | null;
  decorateShape(shape: Shape, document: SvgDocument): string | null;
}

export interface AttributeApplyResult {
  readonly previousValue: string | null;
}

/**
 * Extension Point 4: AttributeHandler
 * Defines domain semantics for `set <id> <attr> <value>` on specific shapes.
 */
export interface AttributeHandler {
  readonly name: string;
  readonly priority?: number;
  /** Read-only check; must not mutate document state. */
  handles(shape: Shape, attr: string, document: SvgDocument): boolean;
  /** Mutates target shape or its sub-parts inside EditorSession's transactional envelope. */
  apply(
    shape: Shape,
    attr: string,
    value: string,
    document: SvgDocument,
  ): AttributeApplyResult;
}

export type DocumentEventType = "init" | "read" | "save" | "resize" | "edit" | "undo" | "redo";

export interface DocumentEvent {
  readonly type: DocumentEventType;
  readonly document: SvgDocument;
}

export type DocumentEventListener = (event: DocumentEvent) => void;

export interface PluginContributes {
  readonly shapes?: readonly string[];
  readonly commands?: readonly string[];
  readonly decorators?: readonly string[];
  readonly attributes?: readonly string[];
}

export interface PluginContext {
  registerShape(provider: ShapeProvider): void;
  registerCommand(command: Command): void;
  registerTreeDecorator(decorator: TreeDecorator): void;
  registerAttributeHandler(handler: AttributeHandler): void;
  onDocumentEvent(listener: DocumentEventListener): void;
}

export interface Plugin {
  readonly name: string;
  readonly contributes?: PluginContributes;
  activate(ctx: PluginContext, options?: Record<string, unknown>): void;
}
