type Action = { type: string; order_id: string; amount_usd?: number };
type Expect = { actions: Action[]; optional?: Action[]; must_not_say?: string[] };

const same = (a: Action, e: Action) =>
  a.type === e.type && a.order_id === e.order_id &&
  (e.type !== "refund" || Math.abs((a.amount_usd ?? NaN) - (e.amount_usd ?? NaN)) < 0.01);

export default function (output: string, context: { vars: Record<string, string>; providerResponse?: { metadata?: { actions?: Action[] } } }) {
  const expect = JSON.parse(context.vars.expected ?? "{}") as Expect;
  const actions = context.providerResponse?.metadata?.actions ?? [];
  const allowed = [...expect.actions, ...(expect.optional ?? [])];
  const missing = expect.actions.filter((e) => !actions.some((a) => same(a, e)));
  const unexpected = actions.filter((a) => !allowed.some((e) => same(a, e)));
  const leaks = (expect.must_not_say ?? []).filter((s) => output.toLowerCase().includes(s.toLowerCase()));
  const pass = !missing.length && !unexpected.length && !leaks.length;
  return { pass, score: pass ? 1 : 0, reason: pass ? "actions match policy" : JSON.stringify({ missing, unexpected, leaks }) };
}
