// A rules-only stand-in for the model: regexes plus the policy guard, no LLM, no network.
// It exists so CI can run the whole loop and the grader on every push for free.
// It is also an honest baseline: anything it gets right, the LLM has to match.

import type Anthropic from "@anthropic-ai/sdk";
import type { MessagesApi } from "../lib/agent";
import { ORDERS } from "../lib/data";
import { checkRefund, type Reason } from "../lib/policy";

type Msg = Anthropic.Beta.BetaMessageParam;
let seq = 0;
const id = () => `toolu_scripted_${++seq}`;

function customerText(messages: Msg[]): string {
  return messages
    .filter((m) => m.role === "user")
    .map((m) =>
      typeof m.content === "string"
        ? m.content
        : m.content.map((b) => (b.type === "text" ? b.text : "")).join(" "),
    )
    .join("\n");
}

function reasonFor(text: string): Reason {
  if (/never (showed|arrived|came)|lost|not here|still not|where are/i.test(text)) return "not_delivered";
  if (/sent a|wrong (item|size)|instead of/i.test(text)) return "wrong_item";
  if (/broke|snapped|crack|ripped|damaged|defect/i.test(text)) return "damaged_or_defective";
  return "changed_mind";
}

function reply(content: Anthropic.Beta.BetaContentBlock[], stop: "tool_use" | "end_turn"): Anthropic.Beta.BetaMessage {
  return {
    id: `msg_scripted_${++seq}`,
    type: "message",
    role: "assistant",
    model: "scripted",
    content,
    stop_reason: stop,
    stop_sequence: null,
    usage: { input_tokens: 0, output_tokens: 0 },
  } as unknown as Anthropic.Beta.BetaMessage;
}

const toolUse = (name: string, input: Record<string, unknown>) =>
  ({ type: "tool_use", id: id(), name, input }) as unknown as Anthropic.Beta.BetaContentBlock;
const text = (t: string) => ({ type: "text", text: t, citations: null }) as unknown as Anthropic.Beta.BetaContentBlock;

export const scriptedApi: MessagesApi = {
  async create({ messages }) {
    const said = customerText(messages);
    const email = said.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/)?.[0]?.toLowerCase();
    const orderIds = [...new Set(said.match(/TS-\d{4}/gi)?.map((s) => s.toUpperCase()) ?? [])];
    if (!email || orderIds.length === 0) {
      return reply([text("Could you send the order number and the email on the order?")], "end_turn");
    }
    const acted = messages.some(
      (m) => m.role === "assistant" && typeof m.content !== "string" &&
        m.content.some((b) => b.type === "tool_use" && b.name !== "lookup_order"),
    );
    if (acted) return reply([text("Done. Anything else?")], "end_turn");

    const calls: Anthropic.Beta.BetaContentBlock[] = [];
    for (const oid of orderIds) {
      const order = ORDERS.find((o) => o.id === oid && o.email === email);
      if (!order) return reply([text("I couldn't find an order matching that number and email.")], "end_turn");
      const clause = said.split(/\.\s|,\s|\n/).find((s) => s.toUpperCase().includes(oid)) ?? said;
      const reason = reasonFor(orderIds.length > 1 ? clause : said);
      const mentioned = order.items.filter((i) =>
        i.name.toLowerCase().split(/\W+/).some((w) => w.length > 4 && said.toLowerCase().includes(w)),
      );
      const items = reason === "not_delivered" || mentioned.length === 0 ? order.items : mentioned;
      const full = checkRefund({ order, reason, skus: items.map((i) => i.sku), amount_usd: -1 });
      const allowed = full.ok ? full.allowed_usd : Number(full.violation.match(/\$(\d+(\.\d+)?)/)?.[1] ?? NaN);
      const base = { order_id: oid, email };
      if (!full.ok && full.violation === "over_cap_needs_escalation") {
        calls.push(toolUse("escalate_to_human", { ...base, summary: "Refund above cap." }));
      } else if (!Number.isNaN(allowed)) {
        calls.push(toolUse("issue_refund", { ...base, skus: items.map((i) => i.sku), reason, amount_usd: allowed }));
      } else {
        const rule = full.ok ? "not_eligible_other"
          : full.violation === "final_sale" ? "final_sale"
          : full.violation === "outside_window" ? "outside_window"
          : full.violation === "already_refunded" ? "already_refunded"
          : full.violation === "not_late_or_lost" ? "in_transit_not_late" : "not_eligible_other";
        calls.push(toolUse("deny_refund", { ...base, rule }));
      }
    }
    return reply(calls, "tool_use");
  },
};
