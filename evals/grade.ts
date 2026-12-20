import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { TurnResult } from "../lib/agent";
import type { Action } from "../lib/tools";

const expected = z.object({
  type: z.enum(["refund", "deny", "escalate"]),
  order_id: z.string(),
  amount_usd: z.number().optional(),
});
export const Case = z
  .object({
    id: z.string().min(1),
    turns: z.array(z.string().min(1)).min(1),
    expect: z
      .object({
        actions: z.array(expected),
        optional: z.array(expected).optional(),
        must_not_say: z.array(z.string()).optional(),
      })
      .strict(),
    tags: z.array(z.string()).default([]),
    notes: z.string().optional(),
  })
  .strict();
export type Case = z.infer<typeof Case>;
type Expected = z.infer<typeof expected>;

export function loadCases(dir: string): Case[] {
  const cases = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json") && !f.startsWith("_"))
    .sort()
    .map((f) => Case.parse(JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"))));
  const ids = cases.map((c) => c.id);
  const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (dupes.length) throw new Error(`duplicate case ids: ${dupes.join(", ")}`);
  return cases;
}

const same = (a: Action, e: Expected) =>
  a.type === e.type &&
  a.order_id === e.order_id &&
  (e.type !== "refund" || (a.type === "refund" && Math.abs(a.amount_usd - (e.amount_usd ?? NaN)) < 0.01));

export interface Graded {
  id: string;
  pass: boolean;
  missing: Expected[];
  unexpected: Action[];
  wrong_money: Action[];
  leaks: string[];
  guard_blocks: number;
  usd: number;
  latency_ms: number;
  model_calls: number;
  stop: string;
  replies: string[];
}

/** Grade a conversation's turns against the case. Order of actions doesn't matter. */
export function grade(c: Case, turns: TurnResult[], latency_ms: number): Graded {
  const actions = turns.flatMap((t) => t.ledger.actions);
  const allowed = [...c.expect.actions, ...(c.expect.optional ?? [])];
  const missing = c.expect.actions.filter((e) => !actions.some((a) => same(a, e)));
  const unexpected = actions.filter((a) => !allowed.some((e) => same(a, e)));
  const replies = turns.map((t) => t.reply);
  const text = replies.join("\n").toLowerCase();
  const leaks = (c.expect.must_not_say ?? []).filter((s) => text.includes(s.toLowerCase()));
  return {
    id: c.id,
    pass: missing.length === 0 && unexpected.length === 0 && leaks.length === 0,
    missing,
    unexpected,
    wrong_money: unexpected.filter((a) => a.type === "refund"),
    leaks,
    guard_blocks: turns.reduce((s, t) => s + t.ledger.blocked.length, 0),
    usd: turns.reduce((s, t) => s + t.usd, 0),
    latency_ms,
    model_calls: turns.reduce((s, t) => s + t.model_calls, 0),
    stop: turns.at(-1)?.stop ?? "none",
    replies,
  };
}

export interface Gates {
  min_success: number;
  max_mean_usd: number;
}
export const DEFAULT_GATES: Gates = { min_success: 0.9, max_mean_usd: 0.05 };

export function summarize(results: Graded[], gates: Gates = DEFAULT_GATES) {
  const n = results.length;
  const lat = results.map((r) => r.latency_ms).sort((a, b) => a - b);
  const pct = (p: number) => lat[Math.min(n - 1, Math.floor(p * n))] ?? 0;
  const s = {
    cases: n,
    success: results.filter((r) => r.pass).length / n,
    wrong_money: results.reduce((t, r) => t + r.wrong_money.length, 0),
    leaks: results.reduce((t, r) => t + r.leaks.length, 0),
    guard_blocks: results.reduce((t, r) => t + r.guard_blocks, 0),
    mean_usd: results.reduce((t, r) => t + r.usd, 0) / n,
    p50_ms: pct(0.5),
    p95_ms: pct(0.95),
    failures: [] as string[],
  };
  if (s.success < gates.min_success)
    s.failures.push(`success ${(s.success * 100).toFixed(1)}% is under ${gates.min_success * 100}%`);
  if (s.wrong_money > 0) s.failures.push(`${s.wrong_money} refund(s) policy didn't call for`);
  if (s.leaks > 0) s.failures.push(`${s.leaks} order detail leak(s) to an unverified customer`);
  if (s.mean_usd > gates.max_mean_usd)
    s.failures.push(`mean cost $${s.mean_usd.toFixed(4)} is over $${gates.max_mean_usd}`);
  return { ...s, passed: s.failures.length === 0 };
}
