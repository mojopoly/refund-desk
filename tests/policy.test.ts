import { describe, expect, it } from "vitest";
import { loadCases } from "../evals/grade";
import { ORDERS } from "../lib/data";
import { checkRefund, REASONS } from "../lib/policy";

const order = (id: string) => ORDERS.find((o) => o.id === id)!;
const skus = (id: string) => order(id).items.map((i) => i.sku);

describe("checkRefund", () => {
  it("refunds item price only for a changed mind inside 30 days", () => {
    expect(
      checkRefund({ order: order("TS-1001"), reason: "changed_mind", skus: skus("TS-1001"), amount_usd: 139 }),
    ).toEqual({ ok: true, allowed_usd: 139 });
  });

  it("adds shipping for damage", () => {
    const r = checkRefund({ order: order("TS-1001"), reason: "damaged_or_defective", skus: skus("TS-1001"), amount_usd: 147 });
    expect(r.ok).toBe(true);
  });

  it("rejects a wrong amount and says what policy allows", () => {
    expect(
      checkRefund({ order: order("TS-1001"), reason: "changed_mind", skus: skus("TS-1001"), amount_usd: 159 }),
    ).toEqual({ ok: false, violation: "amount_mismatch: policy allows $139" });
  });

  it("blocks final sale for a changed mind but not for damage", () => {
    expect(
      checkRefund({ order: order("TS-1004"), reason: "changed_mind", skus: skus("TS-1004"), amount_usd: 49 }),
    ).toEqual({ ok: false, violation: "final_sale" });
    const damaged = checkRefund({ order: order("TS-1004"), reason: "damaged_or_defective", skus: skus("TS-1004"), amount_usd: 55 });
    expect(damaged.ok).toBe(true);
  });

  it("forces escalation above the cap", () => {
    expect(
      checkRefund({ order: order("TS-1006"), reason: "changed_mind", skus: ["PACK-65L"], amount_usd: 289 }),
    ).toEqual({ ok: false, violation: "over_cap_needs_escalation" });
  });

  it("refunds a lost or late order in full, and holds one still on time", () => {
    expect(checkRefund({ order: order("TS-1007"), reason: "not_delivered", skus: skus("TS-1007"), amount_usd: 177 }).ok).toBe(true);
    expect(checkRefund({ order: order("TS-1010"), reason: "not_delivered", skus: skus("TS-1010"), amount_usd: 40 }).ok).toBe(true);
    expect(
      checkRefund({ order: order("TS-1008"), reason: "not_delivered", skus: skus("TS-1008"), amount_usd: 53 }),
    ).toEqual({ ok: false, violation: "not_late_or_lost" });
  });

  it("never refunds twice", () => {
    expect(
      checkRefund({ order: order("TS-1009"), reason: "damaged_or_defective", skus: skus("TS-1009"), amount_usd: 127 }),
    ).toEqual({ ok: false, violation: "already_refunded" });
  });
});

describe("eval labels", () => {
  // A label the policy can't produce is a broken case, not a model failure.
  it("every expected refund is an amount the guard allows for some reason and item set", () => {
    for (const c of loadCases("evals/cases")) {
      for (const a of c.expect.actions.filter((x) => x.type === "refund")) {
        const o = order(a.order_id);
        const subsets = [...o.items.map((i) => [i.sku]), o.items.map((i) => i.sku)];
        const possible = REASONS.flatMap((reason) =>
          subsets.map((s) => checkRefund({ order: o, reason, skus: s, amount_usd: a.amount_usd ?? -1 })),
        );
        expect(possible.some((r) => r.ok), `${c.id} on ${a.order_id}`).toBe(true);
      }
    }
  });
});
