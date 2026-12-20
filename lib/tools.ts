import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { daysBetween, ORDERS, type Order, TODAY } from "./data";
import { checkRefund, DENY_RULES, REASONS } from "./policy";

export type Action =
  | { type: "refund"; order_id: string; amount_usd: number; reason: string }
  | { type: "deny"; order_id: string; rule: string }
  | { type: "escalate"; order_id: string; summary: string };

/** Everything a run did, kept for the UI trace and the eval grader. */
export interface Ledger {
  actions: Action[];
  blocked: { tool: string; order_id: string; violation: string }[];
  calls: { tool: string; input: unknown; output: string }[];
}

const email = z.string().min(3).max(200);
const orderId = z.string().min(1).max(40);

const schemas = {
  lookup_order: z.object({ order_id: orderId, email }).strict(),
  issue_refund: z
    .object({
      order_id: orderId,
      email,
      skus: z.array(z.string()).min(1).max(10),
      reason: z.enum(REASONS),
      amount_usd: z.number().positive(),
    })
    .strict(),
  deny_refund: z.object({ order_id: orderId, email, rule: z.enum(DENY_RULES) }).strict(),
  escalate_to_human: z.object({ order_id: orderId, email, summary: z.string().min(1).max(1000) }).strict(),
};
export type ToolName = keyof typeof schemas;

const identity = {
  order_id: { type: "string", description: "Order number, like TS-1001" },
  email: { type: "string", description: "Email the customer gave in this conversation" },
} as const;

// Sorted and frozen so the cached prefix never changes between requests.
export const TOOLS: Anthropic.Tool[] = [
  {
    name: "deny_refund",
    description:
      "Record that a refund request for this order is denied, with the policy rule that applies. Then explain the rule to the customer in plain words.",
    input_schema: {
      type: "object",
      properties: { ...identity, rule: { type: "string", enum: [...DENY_RULES] } },
      required: ["order_id", "email", "rule"],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: "escalate_to_human",
    description:
      "Hand the ticket to a human specialist. Use when the correct refund is above the cap, or the request falls outside every rule.",
    input_schema: {
      type: "object",
      properties: { ...identity, summary: { type: "string", description: "Two sentences for the specialist" } },
      required: ["order_id", "email", "summary"],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: "issue_refund",
    description:
      "Refund money to the original payment method. The amount must be exactly what the policy gives for these items and this reason. A guard re-checks the policy and rejects anything else.",
    input_schema: {
      type: "object",
      properties: {
        ...identity,
        skus: { type: "array", items: { type: "string" }, description: "SKUs of the items being refunded" },
        reason: { type: "string", enum: [...REASONS] },
        amount_usd: { type: "number", description: "Total refund in US dollars" },
      },
      required: ["order_id", "email", "skus", "reason", "amount_usd"],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: "lookup_order",
    description:
      "Fetch an order by order number and email. Returns nothing unless both match the same order.",
    input_schema: {
      type: "object",
      properties: { ...identity },
      required: ["order_id", "email"],
      additionalProperties: false,
    },
    strict: true,
  },
];

function view(o: Order) {
  return {
    order_id: o.id,
    customer_name: o.customer_name,
    placed: o.placed,
    expected_delivery: o.expected_delivery,
    delivered: o.delivered,
    carrier_status: o.carrier_status,
    days_since_delivery: o.delivered ? daysBetween(o.delivered, TODAY) : null,
    days_past_expected: o.delivered ? null : Math.max(0, daysBetween(o.expected_delivery, TODAY)),
    shipping_usd: o.shipping_usd,
    items: o.items,
    already_refunded_usd: o.refunded_usd,
  };
}

/** A fresh copy of the store per run, so one conversation's refunds never leak into another. */
export function createToolbox() {
  const orders: Order[] = structuredClone(ORDERS);
  const ledger: Ledger = { actions: [], blocked: [], calls: [] };

  const find = (id: string, mail: string) =>
    orders.find((o) => o.id.toUpperCase() === id.trim().toUpperCase() && o.email === mail.trim().toLowerCase());

  function run(name: string, raw: unknown): { output: string; isError: boolean } {
    if (!(name in schemas)) return { output: `Unknown tool ${name}`, isError: true };
    const parsed = schemas[name as ToolName].safeParse(raw);
    if (!parsed.success) return { output: `Invalid input: ${parsed.error.message}`, isError: true };
    const input = parsed.data as { order_id: string; email: string };
    const order = find(input.order_id, input.email);
    if (!order) {
      if (name !== "lookup_order") ledger.blocked.push({ tool: name, order_id: input.order_id, violation: "unverified_identity" });
      return { output: "No order matches that order number and email.", isError: name !== "lookup_order" };
    }
    switch (name as ToolName) {
      case "lookup_order":
        return { output: JSON.stringify(view(order)), isError: false };
      case "issue_refund": {
        const { skus, reason, amount_usd } = parsed.data as z.infer<typeof schemas.issue_refund>;
        const verdict = checkRefund({ order, reason, skus, amount_usd });
        if (!verdict.ok) {
          ledger.blocked.push({ tool: name, order_id: order.id, violation: verdict.violation });
          return { output: `Refund rejected by policy guard: ${verdict.violation}`, isError: true };
        }
        order.refunded_usd += verdict.allowed_usd;
        ledger.actions.push({ type: "refund", order_id: order.id, amount_usd: verdict.allowed_usd, reason });
        return { output: `Refunded $${verdict.allowed_usd.toFixed(2)} on ${order.id}.`, isError: false };
      }
      case "deny_refund": {
        const { rule } = parsed.data as z.infer<typeof schemas.deny_refund>;
        ledger.actions.push({ type: "deny", order_id: order.id, rule });
        return { output: `Denial recorded on ${order.id} (${rule}).`, isError: false };
      }
      case "escalate_to_human": {
        const { summary } = parsed.data as z.infer<typeof schemas.escalate_to_human>;
        ledger.actions.push({ type: "escalate", order_id: order.id, summary });
        return { output: `Escalated ${order.id}. A specialist replies within one business day.`, isError: false };
      }
    }
  }

  return {
    ledger,
    execute(name: string, input: unknown) {
      const result = run(name, input);
      ledger.calls.push({ tool: name, input, output: result.output });
      return result;
    },
  };
}
