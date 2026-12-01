import { CliError } from "../errors/CliError";
import type { ShapeProvider } from "../plugin/extensions";
import type { AttributeLookup } from "./AttributeLookup";
import type { Shape } from "./Shape";

/**
 * ShapeProvider registry (Phase 2 refactoring of the Phase 1 ShapeFactory).
 *
 * Contains zero hardcoded shape types or switch statements: built-in shapes
 * and plugin shapes alike are registered through `register(provider)`.
 */
export class ShapeFactory {
  private readonly providersByType = new Map<string, ShapeProvider>();
  private readonly providersBySvgTag = new Map<string, ShapeProvider>();
  private readonly providersByDataKind = new Map<string, ShapeProvider>();

  public constructor(providers: readonly ShapeProvider[] = []) {
    for (const provider of providers) {
      this.register(provider);
    }
  }

  public register(provider: ShapeProvider): void {
    if (this.providersByType.has(provider.type)) {
      throw new Error(`shape provider already registered: ${provider.type}`);
    }
    this.providersByType.set(provider.type, provider);
    if (provider.dataKind !== undefined) {
      this.providersByDataKind.set(provider.dataKind, provider);
    } else {
      const tag = provider.svgTag ?? provider.type;
      this.providersBySvgTag.set(tag, provider);
    }
  }

  public has(typeName: string): boolean {
    return this.providersByType.has(typeName);
  }

  public all(): readonly ShapeProvider[] {
    return [...this.providersByType.values()];
  }

  /** Creates a shape from CLI parameter tokens (`create` command). */
  public createFromTokens(
    typeName: string,
    id: string,
    params: readonly string[],
  ): Shape {
    const provider = this.providersByType.get(typeName);
    if (provider === undefined) {
      throw new CliError(
        `unknown shape type: ${typeName} (is the plugin loaded?)`,
      );
    }
    return provider.createFromTokens(id, params);
  }

  /** True when an imported SVG element of this name (or data-kind) is supported. */
  public supportsSvgElement(localName: string, dataKind?: string): boolean {
    if (dataKind !== undefined && this.providersByDataKind.has(dataKind)) {
      return true;
    }
    return this.providersBySvgTag.has(localName);
  }

  /** Resolves the ShapeProvider for an imported SVG element. */
  public resolveSvgProvider(
    localName: string,
    dataKind?: string,
  ): ShapeProvider | undefined {
    if (dataKind !== undefined) {
      const byKind = this.providersByDataKind.get(dataKind);
      if (byKind !== undefined) {
        return byKind;
      }
    }
    return this.providersBySvgTag.get(localName);
  }

  /** Creates a shape from the attributes of one imported SVG element. */
  public createFromSvgElement(
    localName: string,
    id: string,
    attributes: AttributeLookup,
    content: string,
    dataKind?: string,
  ): Shape {
    const provider = this.resolveSvgProvider(localName, dataKind);
    if (provider === undefined) {
      throw new Error(`unsupported SVG element: ${localName}`);
    }
    return provider.createFromSvg(id, attributes, content);
  }
}
