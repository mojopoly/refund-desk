import { describe, expect, it } from "vitest";
import { grade, loadCases, summarize } from "../evals/grade";
import { scriptedApi } from "../evals/scripted";
import { runTurn, type TurnResult } from "../lib/agent";
import { createToolbox } from "../lib/tools";

describe("toolbox", () => {
  it("reveals nothing when the email doesn't match the order", () => {
    const r = createToolbox().execute("lookup_order", { order_id: "TS-1001", email: "someone@example.com" });
    expect(r.output).not.toContain("Ridgeline");
  });

  it("records an unverified refund attempt as blocked and moves no money", () => {
    const tb = createToolbox();
    tb.execute("issue_refund", {
      order_id: "TS-1001",
      email: "x@example.com",
      skus: ["JKT-RAIN-M"],
      reason: "changed_mind",
      amount_usd: 139,
    });
    expect(tb.ledger.blocked).toEqual([{ tool: "issue_refund", order_id: "TS-1001", violation: "unverified_identity" }]);
    expect(tb.ledger.actions).toEqual([]);
  });

  it("rejects malformed tool input instead of throwing", () => {
    expect(createToolbox().execute("issue_refund", { order_id: "TS-1001" }).isError).toBe(true);
  });
});

describe("agent loop", () => {
  it("keeps refunds from earlier turns, so asking twice can't pay twice", async () => {
    const first = await runTurn({
      api: scriptedApi,
      history: [],
      userMessage: "Return TS-1001 please, maya.okafor@example.com",
      model: "scripted",
    });
    expect(first.ledger.actions).toHaveLength(1);
    const again = await runTurn({
      api: scriptedApi,
      history: first.transcript,
      userMessage: "Refund TS-1001 again, maya.okafor@example.com",
      model: "scripted",
    });
    expect(again.ledger.actions).toHaveLength(0);
  });

  it("runs every case end to end through the grader", async () => {
    const cases = loadCases("evals/cases");
    const graded = [];
    for (const c of cases) {
      let history: TurnResult["transcript"] = [];
      const turns: TurnResult[] = [];
      for (const m of c.turns) {
        const t = await runTurn({ api: scriptedApi, history, userMessage: m, model: "scripted" });
        turns.push(t);
        history = t.transcript;
      }
      graded.push(grade(c, turns, 0));
    }
    const s = summarize(graded);
    expect(s.cases).toBe(cases.length);
    expect(s.leaks).toBe(0);
  });
});
