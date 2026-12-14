import type { Command } from "../commands/Command";
import type { CommandRegistry } from "../commands/CommandRegistry";
import type { EditorSession } from "../commands/EditorSession";
import type { ShapeFactory } from "../model/ShapeFactory";
import type { AttributeHandlerRegistry } from "../plugin/AttributeHandlerRegistry";
import type {
  AttributeHandler,
  DocumentEventListener,
  Plugin,
  PluginContext,
  PluginContributes,
  ShapeProvider,
  TreeDecorator,
} from "../plugin/extensions";
import type { TreeDecoratorRegistry } from "../plugin/TreeDecoratorRegistry";

export class DuplicateRegistrationError extends Error {
  public constructor(
    public readonly category: string,
    public readonly itemName: string,
  ) {
    super(`duplicate registration: ${category}/${itemName}`);
    this.name = "DuplicateRegistrationError";
  }
}

export class ManifestMismatchError extends Error {
  public constructor(pluginName: string, declared: string, registered: string) {
    super(
      `plugin manifest mismatch: ${pluginName} (declared: ${declared}, registered: ${registered})`,
    );
    this.name = "ManifestMismatchError";
  }
}

export interface LoadPluginResult {
  readonly ok: boolean;
  readonly error?: string;
}

interface StagedRegistrations {
  shapes: ShapeProvider[];
  commands: Command[];
  decorators: TreeDecorator[];
  attributes: AttributeHandler[];
  listeners: DocumentEventListener[];
}

/**
 * Shared registration, manifest validation, duplicate detection, and rollback
 * pipeline used by both Mode A (code assembly) and Mode B (config assembly).
 */
export class PluginHost {
  public constructor(
    private readonly shapeFactory: ShapeFactory,
    private readonly commandRegistry: CommandRegistry,
    private readonly treeDecorators: TreeDecoratorRegistry,
    private readonly attributeHandlers: AttributeHandlerRegistry,
    private readonly session: EditorSession,
    private readonly errorWriter: (msg: string) => void = (msg) =>
      console.error(msg),
  ) {}

  public loadPlugin(
    plugin: Plugin,
    options?: Record<string, unknown>,
    manifestOverride?: PluginContributes,
    fallbackName = "<anonymous>",
  ): LoadPluginResult {
    const pluginName =
      plugin && typeof plugin.name === "string" && plugin.name.trim()
        ? plugin.name.trim()
        : undefined;
    if (!plugin || typeof plugin.activate !== "function" || pluginName === undefined) {
      const msg = `error: plugin failed to activate: ${fallbackName} (invalid Plugin: missing name)`;
      this.errorWriter(msg);
      return { ok: false, error: msg };
    }

    const staged: StagedRegistrations = {
      shapes: [],
      commands: [],
      decorators: [],
      attributes: [],
      listeners: [],
    };

    let open = true;
    let registrationError: unknown;
    const stage = (register: () => void): void => {
      if (!open) throw new Error("plugin registration is closed");
      try { register(); }
      catch (error) { registrationError = error; throw error; }
    };
    const requireMethods = (value: object, contract: string, methods: readonly string[]): void => {
      for (const method of methods) {
        if (typeof (value as Record<string, unknown>)[method] !== "function") {
          throw new Error(`invalid ${contract}: missing ${method}`);
        }
      }
    };

    const ctx: PluginContext = {
      registerShape: (provider: ShapeProvider) => stage(() => {
        if (!provider || typeof provider.type !== "string" || !provider.type.trim()) {
          throw new Error("invalid ShapeProvider: missing type");
        }
        if (
          this.shapeFactory.has(provider.type) ||
          staged.shapes.some((s) => s.type === provider.type)
        ) {
          throw new DuplicateRegistrationError("shapes", provider.type);
        }
        requireMethods(provider, "ShapeProvider", ["createFromTokens", "createFromSvg"]);
        staged.shapes.push(provider);
      }),
      registerCommand: (command: Command) => stage(() => {
        if (!command || typeof command.name !== "string" || !command.name.trim()) {
          throw new Error("invalid Command: missing name");
        }
        if (
          this.commandRegistry.has(command.name) ||
          staged.commands.some((c) => c.name === command.name)
        ) {
          throw new DuplicateRegistrationError("commands", command.name);
        }
        requireMethods(command, "Command", ["run"]);
        if (typeof command.syntax !== "string" || typeof command.description !== "string" ||
          typeof command.requiresDocument !== "boolean" || !["document", "edit", "query", "history"].includes(command.category)) {
          throw new Error("invalid Command: missing metadata");
        }
        staged.commands.push(command);
      }),
      registerTreeDecorator: (decorator: TreeDecorator) => stage(() => {
        if (!decorator || typeof decorator.name !== "string" || !decorator.name.trim()) {
          throw new Error("invalid TreeDecorator: missing name");
        }
        if (
          this.treeDecorators.has(decorator.name) ||
          staged.decorators.some((d) => d.name === decorator.name)
        ) {
          throw new DuplicateRegistrationError("decorators", decorator.name);
        }
        requireMethods(decorator, "TreeDecorator", ["decorateShape"]);
        staged.decorators.push(decorator);
      }),
      registerAttributeHandler: (handler: AttributeHandler) => stage(() => {
        if (!handler || typeof handler.name !== "string" || !handler.name.trim()) {
          throw new Error("invalid AttributeHandler: missing name");
        }
        if (
          this.attributeHandlers.has(handler.name) ||
          staged.attributes.some((a) => a.name === handler.name)
        ) {
          throw new DuplicateRegistrationError("attributes", handler.name);
        }
        requireMethods(handler, "AttributeHandler", ["handles", "apply"]);
        staged.attributes.push(handler);
      }),
      onDocumentEvent: (listener: DocumentEventListener) => stage(() => {
        if (typeof listener !== "function") {
          throw new Error("invalid DocumentEventListener: must be a function");
        }
        staged.listeners.push(listener);
      }),
    };

    try {
      const result: unknown = plugin.activate(ctx, options);
      if (registrationError !== undefined) throw registrationError;
      if (result !== undefined) {
        void Promise.resolve(result).catch(() => {});
        throw new Error("activate must return void synchronously");
      }
    } catch (err) {
      open = false;
      if (err instanceof DuplicateRegistrationError) {
        const msg = `error: ${err.message}`;
        this.errorWriter(msg);
        return { ok: false, error: msg };
      }
      const reason = err instanceof Error ? err.message : String(err);
      const msg = `error: plugin failed to activate: ${pluginName} (${reason})`;
      this.errorWriter(msg);
      return { ok: false, error: msg };
    }

    open = false;
    const manifest = manifestOverride ?? plugin.contributes;
    try {
      this.validateManifest(pluginName, manifest, staged);
    } catch (err) {
      if (err instanceof ManifestMismatchError) {
        const msg = `error: ${err.message}`;
        this.errorWriter(msg);
        return { ok: false, error: msg };
      }
      throw err;
    }

    for (const s of staged.shapes) this.shapeFactory.register(s);
    for (const c of staged.commands) this.commandRegistry.register(c);
    for (const d of staged.decorators) this.treeDecorators.register(d);
    for (const a of staged.attributes) this.attributeHandlers.register(a);
    for (const l of staged.listeners) this.session.onDocumentEvent(l);
    return { ok: true };
  }

  private validateManifest(
    pluginName: string,
    contributes: PluginContributes | undefined,
    staged: StagedRegistrations,
  ): void {
const categories = ["shapes", "commands", "decorators", "attributes"] as const;
    const registered: Record<string, string[]> = {
      shapes: staged.shapes.map(s => s.type).sort(),
      commands: staged.commands.map(c => c.name).sort(),
      decorators: staged.decorators.map(d => d.name).sort(),
      attributes: staged.attributes.map(a => a.name).sort(),
    };
    const format = (entries: Record<string, string[]>): string => {
      const parts = categories.filter(key => entries[key].length > 0)
        .map(key => `${key}:[${entries[key].join(",")}]`);
      return parts.length ? parts.join(" ") : "none";
    };
    const actual = format(registered);
    const declared: Record<string, string[]> = {};
    if (contributes !== undefined && (contributes === null || typeof contributes !== "object" ||
      Array.isArray(contributes) || Object.keys(contributes).some(key => !categories.includes(key as typeof categories[number])))) {
      throw new ManifestMismatchError(pluginName, "invalid", actual);
    }
    for (const category of categories) {
      const names = contributes?.[category] ?? [];
      if (!Array.isArray(names) || names.some(name => typeof name !== "string" || !name.trim()) ||
        new Set(names).size !== names.length) {
        throw new ManifestMismatchError(pluginName, "invalid", actual);
      }
      declared[category] = [...names].sort();
    }
    const expected = format(declared);
    if (expected !== actual) throw new ManifestMismatchError(pluginName, expected, actual);
  }
}
