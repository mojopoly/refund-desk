// Rebuilds the scores table in README.md from every file in evals/results.
import fs from "node:fs";
import path from "node:path";

export function writeReadmeTable(root: string) {
  const dir = path.join(root, "evals/results");
  const rows = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")))
    .sort((a, b) => (a.model === "scripted" ? 1 : b.model === "scripted" ? -1 : b.summary.success - a.summary.success))
    .map(({ model, effort, run_at, summary: s }) => {
      const name = model === "scripted" ? "rules baseline (no LLM)" : `\`${model}\` effort ${effort}`;
      const lat = model === "scripted" ? "n/a" : `${(s.p50_ms / 1000).toFixed(1)}s / ${(s.p95_ms / 1000).toFixed(1)}s`;
      return `| ${name} | ${(s.success * 100).toFixed(0)}% | ${s.wrong_money} | ${s.leaks} | ${s.guard_blocks} | $${s.mean_usd.toFixed(4)} | ${lat} | ${s.passed ? "pass" : "fail"} | ${run_at.slice(0, 10)} |`;
    });
  const table = [
    "| Config | Task success | Wrong refunds | Detail leaks | Guard blocks | Cost per ticket | Latency p50 / p95 | Gate | Run |",
    "|---|---|---|---|---|---|---|---|---|",
    ...rows,
  ].join("\n");
  const readme = path.join(root, "README.md");
  const text = fs.readFileSync(readme, "utf8");
  const next = text.replace(/<!-- evals:start -->[\s\S]*<!-- evals:end -->/, `<!-- evals:start -->\n${table}\n<!-- evals:end -->`);
  fs.writeFileSync(readme, next);
}
