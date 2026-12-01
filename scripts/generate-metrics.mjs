import { execSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(repoRoot, "docs", "metrics");
fs.mkdirSync(outDir, { recursive: true });

function classify(filePath) {
  const norm = filePath.replace(/\\/g, "/");
  if (
    norm.startsWith("src/host/") ||
    norm === "src/index.ts" ||
    norm === "src/cli/EditorApplication.ts"
  ) {
    return "host";
  }
  if (norm.startsWith("plugins/") || norm.startsWith("src/builtins/")) {
    return "plugins";
  }
  if (norm.startsWith("src/")) {
    return "core";
  }
  return null;
}

function estimateComplexity(content) {
  const tokens = content.match(/\b(if|else\s+if|for|while|case|catch|\?|&&|\|\|)\b/g);
  return 1 + (tokens ? tokens.length : 0);
}

function analyzeRef(ref) {
  const list = execSync(`git ls-tree -r --name-only ${ref}`, {
    cwd: repoRoot,
    encoding: "utf8",
  })
    .split(/\r?\n/)
    .filter((f) => f.endsWith(".ts") && classify(f) !== null)
    .sort();

  const summary = {
    core: { files: 0, loc: 0, complexity: 0 },
    host: { files: 0, loc: 0, complexity: 0 },
    plugins: { files: 0, loc: 0, complexity: 0 },
  };
  const rows = [];

  for (const rel of list) {
    const cat = classify(rel);
    const content = execSync(`git show ${ref}:${rel}`, {
      cwd: repoRoot,
      encoding: "utf8",
    });
    const loc = content.split(/\r?\n/).filter((l) => l.trim().length > 0).length;
    const cc = estimateComplexity(content);
    summary[cat].files += 1;
    summary[cat].loc += loc;
    summary[cat].complexity += cc;
    rows.push({ file: rel, category: cat, loc, complexity: cc });
  }
  return { summary, rows };
}

const baseline = analyzeRef("final");
const current = analyzeRef("HEAD");
const headSha = execSync("git rev-parse --short HEAD", {
  cwd: repoRoot,
  encoding: "utf8",
}).trim();

const delta = (a, b) => {
  const d = b - a;
  return d >= 0 ? `+${d}` : `${d}`;
};

const md = [
  "# CLI 重构度量报告 (Phase 1 `final` → Phase 2 `p2`)",
  "",
  `- 生成脚本: \`scripts/generate-metrics.mjs\``,
  `- 基线标签: \`final\` → 当前提交: \`${headSha}\``,
  "",
  "## 分类汇总与圈复杂度增量（内核 / 装配处 / 插件）",
  "",
  "| 类别 | 文件数 (`final` → `p2`) | 非空代码行 LOC (`final` → `p2`) | 估算圈复杂度 (`final` → `p2`, 增量) |",
  "|---|---:|---:|---:|",
  `| 内核 (\`src/\`) | ${baseline.summary.core.files} → ${current.summary.core.files} | ${baseline.summary.core.loc} → ${current.summary.core.loc} (${delta(baseline.summary.core.loc, current.summary.core.loc)}) | ${baseline.summary.core.complexity} → ${current.summary.core.complexity} (${delta(baseline.summary.core.complexity, current.summary.core.complexity)}) |`,
  `| 装配处 (\`src/host/\`, \`EditorApplication.ts\`, \`index.ts\`) | ${baseline.summary.host.files} → ${current.summary.host.files} | ${baseline.summary.host.loc} → ${current.summary.host.loc} (${delta(baseline.summary.host.loc, current.summary.host.loc)}) | ${baseline.summary.host.complexity} → ${current.summary.host.complexity} (${delta(baseline.summary.host.complexity, current.summary.host.complexity)}) |`,
  `| 插件 (\`src/builtins/\`, \`plugins/\`) | ${baseline.summary.plugins.files} → ${current.summary.plugins.files} | ${baseline.summary.plugins.loc} → ${current.summary.plugins.loc} (${delta(baseline.summary.plugins.loc, current.summary.plugins.loc)}) | ${baseline.summary.plugins.complexity} → ${current.summary.plugins.complexity} (${delta(baseline.summary.plugins.complexity, current.summary.plugins.complexity)}) |`,
  "",
  "## 当前文件清单",
  "",
  "| 文件 | 类别 | LOC | 圈复杂度 |",
  "|---|---|---:|---:|",
  ...current.rows.map(
    (r) => `| \`${r.file}\` | ${r.category} | ${r.loc} | ${r.complexity} |`,
  ),
  "",
].join("\n");

fs.writeFileSync(path.join(outDir, "report.md"), md, "utf8");
fs.writeFileSync(
  path.join(outDir, "metrics.json"),
  JSON.stringify({ headSha, baseline: baseline.summary, current: current.summary, files: current.rows }, null, 2),
  "utf8",
);
console.log(`Metrics generated at ${path.join(outDir, "report.md")}`);
