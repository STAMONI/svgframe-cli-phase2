import * as fs from "node:fs";
import * as path from "node:path";
import type { Plugin, PluginContributes } from "../plugin/extensions";
import type { PluginHost } from "./PluginHost";

export interface PluginConfigEntry {
  readonly module: string;
  readonly enabled?: boolean;
  readonly options?: Record<string, unknown>;
}

export interface PluginConfigFile {
  readonly plugins: readonly PluginConfigEntry[];
}

function isValidConfig(obj: unknown): obj is PluginConfigFile {
  if (!obj || typeof obj !== "object") return false;
  const rec = obj as Record<string, unknown>;
  if (!Array.isArray(rec.plugins)) return false;
  for (const item of rec.plugins) {
    if (!item || typeof item !== "object") return false;
    const entry = item as Record<string, unknown>;
    if (typeof entry.module !== "string" || !entry.module.trim()) return false;
    if (entry.enabled !== undefined && typeof entry.enabled !== "boolean") return false;
    if (
      entry.options !== undefined &&
      (typeof entry.options !== "object" ||
        entry.options === null ||
        Array.isArray(entry.options))
    ) {
      return false;
    }
  }
  return true;
}

interface PackageManifest {
  readonly name?: string;
  readonly contributes?: PluginContributes;
}

function isAncestorOrSelf(candidateAncestor: string, target: string): boolean {
  const rel = path.relative(
    path.resolve(candidateAncestor),
    path.resolve(target),
  );
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

function toDirectory(filePath: string): string {
  return fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()
    ? filePath
    : path.dirname(filePath);
}

function readPackageManifest(
  startDir: string,
  configDir: string,
): PackageManifest | undefined {
  let dir = path.resolve(startDir);
  for (;;) {
    if (
      isAncestorOrSelf(dir, configDir) ||
      path.basename(dir) === "node_modules"
    ) {
      return undefined;
    }
    const pkgPath = path.join(dir, "package.json");
    if (fs.existsSync(pkgPath)) {
      const raw: unknown = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("invalid plugin package.json");
      return raw as PackageManifest;
    }
    const parent = path.dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}

function resolveModuleTarget(
  moduleSpec: string,
  configDir: string,
): { resolvedPath: string; packageDir: string | null } {
  if (moduleSpec.startsWith(".") || path.isAbsolute(moduleSpec)) {
    const abs = path.resolve(configDir, moduleSpec);
    const distCandidate = path.isAbsolute(moduleSpec)
      ? abs
      : path.resolve(configDir, "dist", moduleSpec);
    if (
      !path.isAbsolute(moduleSpec) &&
      (fs.existsSync(distCandidate) || fs.existsSync(`${distCandidate}.js`))
    ) {
      return {
        resolvedPath: require.resolve(distCandidate),
        packageDir: toDirectory(fs.existsSync(abs) ? abs : distCandidate),
      };
    }
    return {
      resolvedPath: require.resolve(abs),
      packageDir: toDirectory(abs),
    };
  }
  const resolvedPath = require.resolve(moduleSpec, { paths: [configDir] });
  return { resolvedPath, packageDir: path.dirname(resolvedPath) };
}

/**
 * Mode B: Configuration-driven dynamic plugin loader.
 * Contains zero hardcoded plugin imports, name mappings, or plugin-specific branches.
 */
export function loadPluginsFromConfig(
  configPath: string,
  host: PluginHost,
  errorWriter: (msg: string) => void = (msg) => console.error(msg),
): void {
  const absConfigPath = path.resolve(configPath);
  const configDir = path.dirname(absConfigPath);

  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(absConfigPath, "utf8"));
  } catch {
    errorWriter("error: invalid plugin config");
    return;
  }

  if (!isValidConfig(parsed)) {
    errorWriter("error: invalid plugin config");
    return;
  }

  for (const entry of parsed.plugins) {
    if (entry.enabled === false) {
      continue;
    }

    let resolvedPath: string;
    let packageDir: string | null;
    try {
      const target = resolveModuleTarget(entry.module, configDir);
      resolvedPath = target.resolvedPath;
      packageDir = target.packageDir;
    } catch {
      errorWriter(`error: plugin not found: ${entry.module}`);
      continue;
    }

    let loaded: Record<string, unknown>;
    let metadata: PackageManifest | undefined;
    try {
      metadata = packageDir ? readPackageManifest(packageDir, configDir) : undefined;
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      loaded = require(resolvedPath) as Record<string, unknown>;
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      errorWriter(`error: plugin failed to activate: ${metadata?.name ?? entry.module} (${reason})`);
      continue;
    }

    const plugin = loaded?.default as Plugin | undefined;
    if (!plugin || typeof plugin !== "object" || typeof plugin.activate !== "function") {
      errorWriter(`error: plugin has no default export: ${entry.module}`);
      continue;
    }

    const manifest = metadata === undefined ? undefined : metadata.contributes ?? {};
    host.loadPlugin(plugin, entry.options, manifest, metadata?.name ?? entry.module);
  }
}
