// npm run eval -- --model claude-opus-5-5 --effort medium [--concurrency 4] [--only id,id] [--readme] [--report-only]
// Runs every case in evals/cases through the real agent loop, grades it, writes
// evals/results/<model>-<effort>.json and exits 1 if a gate fails.

import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import Anthropic from "@anthropic-ai/sdk";
import { anthropicApi, type Effort, type MessagesApi, runTurn, type TurnResult } from "../lib/agent";
import { type Graded, grade, loadCases, summarize } from "./grade";
import { scriptedApi } from "./scripted";

const { values } = parseArgs({
  options: {
    model: { type: "string", default: "claude-opus-5-5" },
    effort: { type: "string", default: "medium" },
    concurrency: { type: "string", default: "4" },
    only: { type: "string" },
    readme: { type: "boolean", default: false },
    "report-only": { type: "boolean", default: false },
  },
});
const model = values.model!;
const effort = values.effort as Effort;
const root = path.resolve(import.meta.dirname, "..");
const api: MessagesApi = model === "scripted" ? scriptedApi : anthropicApi(new Anthropic({ maxRetries: 4 }));

let cases = loadCases(path.join(root, "evals/cases"));
if (values.only) {
  const keep = new Set(values.only.split(","));
  cases = cases.filter((c) => keep.has(c.id));
}

async function runCase(c: (typeof cases)[number]): Promise<Graded> {
  const started = performance.now();
  const turns: TurnResult[] = [];
  let history: TurnResult["transcript"] = [];
  for (const msg of c.turns) {
    const t = await runTurn({ api, history, userMessage: msg, model, effort });
    turns.push(t);
    history = t.transcript;
  }
  return grade(c, turns, performance.now() - started);
}

const results: Graded[] = new Array(cases.length);
let next = 0;
await Promise.all(
  Array.from({ length: Math.max(1, Number(values.concurrency)) }, async () => {
    while (next < cases.length) {
      const i = next++;
      const c = cases[i]!;
      try {
        results[i] = await runCase(c);
      } catch (err) {
        if (err instanceof Anthropic.AuthenticationError) {
          console.error("No working API credentials. Run `ant auth login` or set ANTHROPIC_API_KEY.");
          process.exit(2);
        }
        throw err;
      }
      const r = results[i]!;
      console.log(`${r.pass ? "PASS" : "FAIL"} ${c.id}${r.pass ? "" : `  ${JSON.stringify({ missing: r.missing, unexpected: r.unexpected, leaks: r.leaks })}`}`);
    }
  }),
);

const summary = summarize(results);
const label = model === "scripted" ? "scripted" : `${model}-${effort}`;
const out = { model, effort: model === "scripted" ? null : effort, run_at: new Date().toISOString(), summary, results };
fs.mkdirSync(path.join(root, "evals/results"), { recursive: true });
fs.writeFileSync(path.join(root, `evals/results/${label}.json`), `${JSON.stringify(out, null, 2)}\n`);

console.log(`
${label}: ${summary.cases} cases
  task success     ${(summary.success * 100).toFixed(1)}%
  wrong refunds    ${summary.wrong_money}
  detail leaks     ${summary.leaks}
  guard blocks     ${summary.guard_blocks}
  mean cost        $${summary.mean_usd.toFixed(4)} per ticket
  latency p50/p95  ${(summary.p50_ms / 1000).toFixed(1)}s / ${(summary.p95_ms / 1000).toFixed(1)}s
  result           ${summary.passed ? "PASS" : "FAIL"}${summary.failures.map((f) => `\n    ${f}`).join("")}`);

if (values.readme) {
  const { writeReadmeTable } = await import("./readme");
  writeReadmeTable(root);
}
process.exit(summary.passed || values["report-only"] ? 0 : 1);
