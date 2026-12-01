import { CliError } from "../errors/CliError";
import type { Shape } from "../model/Shape";
import type { SvgDocument } from "../model/SvgDocument";
import type { AttributeApplyResult, AttributeHandler } from "./extensions";

/**
 * Registry for `AttributeHandler` extensions.
 *
 * Conflict rule (ADR-001):
 * - When multiple handlers match `(shape, attr)`, the highest `priority` wins.
 * - If multiple handlers share the highest priority, execution is rejected with
 *   a clear conflict error instead of silently overwriting.
 */
export class AttributeHandlerRegistry {
  private readonly handlers = new Map<string, AttributeHandler>();

  public register(handler: AttributeHandler): void {
    if (this.handlers.has(handler.name)) {
      throw new Error(`attribute handler already registered: ${handler.name}`);
    }
    this.handlers.set(handler.name, handler);
  }

  public has(name: string): boolean {
    return this.handlers.has(name);
  }

  public all(): readonly AttributeHandler[] {
    return [...this.handlers.values()];
  }

  /**
   * Attempts to apply `(shape, attr, value)` via a matching handler.
   * Returns `null` if no handler matches (caller falls back to Phase 1 whitelist).
   * If a handler matches and throws, the error propagates without fallback.
   */
  public tryApply(
    shape: Shape,
    attr: string,
    value: string,
    document: SvgDocument,
  ): AttributeApplyResult | null {
    const matched = [...this.handlers.values()].filter((h) =>
      h.handles(shape, attr, document),
    );
    if (matched.length === 0) {
      return null;
    }
    const maxPriority = Math.max(...matched.map((h) => h.priority ?? 0));
    const top = matched.filter((h) => (h.priority ?? 0) === maxPriority);
    if (top.length > 1) {
      const names = top.map((h) => h.name).join(", ");
      throw new CliError(
        `conflicting attribute handlers for '${attr}' on '${shape.id}': ${names}`,
      );
    }
    return top[0].apply(shape, attr, value, document);
  }
}
