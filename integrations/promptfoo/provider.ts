import Anthropic from "@anthropic-ai/sdk";
import { runTurn, type MessagesApi, type TurnResult } from "../../lib/agent";
import { scriptedApi } from "../../evals/scripted";

type Options = { id?: string; config?: { model?: string } };

export default class RefundDeskProvider {
  private model: string;
  private providerId: string;

  constructor(options: Options = {}) {
    this.model = options.config?.model ?? "scripted";
    this.providerId = options.id ?? `refund-desk:${this.model}`;
  }

  id() {
    return this.providerId;
  }

  async callApi(_prompt: string, context: { vars: Record<string, unknown> }) {
    const turns = JSON.parse(String(context.vars.turns)) as string[];
    const api: MessagesApi =
      this.model === "scripted" ? scriptedApi : (new Anthropic().beta.messages as unknown as MessagesApi);
    const results: TurnResult[] = [];
    let history: TurnResult["transcript"] = [];
    for (const userMessage of turns) {
      const r = await runTurn({ api, history, userMessage, model: this.model === "scripted" ? undefined : this.model });
      results.push(r);
      history = r.transcript;
    }
    return {
      output: results.map((r) => r.reply).join("\n"),
      cost: results.reduce((s, r) => s + r.usd, 0),
      tokenUsage: {
        prompt: results.reduce((s, r) => s + r.input_tokens, 0),
        completion: results.reduce((s, r) => s + r.output_tokens, 0),
      },
      metadata: { actions: results.flatMap((r) => r.ledger.actions) },
    };
  }
}
