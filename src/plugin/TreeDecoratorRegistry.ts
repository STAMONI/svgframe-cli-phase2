import type { Shape } from "../model/Shape";
import type { SvgDocument } from "../model/SvgDocument";
import type { TreeDecorator } from "./extensions";

/**
 * Registry for `TreeDecorator` extensions.
 * Multiple decorators are concatenated in ascending `order` (default 100).
 */
export class TreeDecoratorRegistry {
  private readonly decorators = new Map<string, TreeDecorator>();

  public register(decorator: TreeDecorator): void {
    if (this.decorators.has(decorator.name)) {
      throw new Error(`tree decorator already registered: ${decorator.name}`);
    }
    this.decorators.set(decorator.name, decorator);
  }

  public has(name: string): boolean {
    return this.decorators.has(name);
  }

  public all(): readonly TreeDecorator[] {
    return [...this.decorators.values()].sort(
      (a, b) => (a.order ?? 100) - (b.order ?? 100),
    );
  }

  public decorateRoot(document: SvgDocument): string {
    const tags: string[] = [];
    for (const dec of this.all()) {
      if (dec.decorateRoot) {
        const tag = dec.decorateRoot(document);
        if (tag) {
          tags.push(tag);
        }
      }
    }
    return tags.length > 0 ? ` ${tags.join(" ")}` : "";
  }

  public decorateShape(shape: Shape, document: SvgDocument): string {
    const tags: string[] = [];
    for (const dec of this.all()) {
      const tag = dec.decorateShape(shape, document);
      if (tag) {
        tags.push(tag);
      }
    }
    return tags.length > 0 ? ` ${tags.join(" ")}` : "";
  }
}
