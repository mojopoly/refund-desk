import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
import { loadCases } from "../../evals/grade";

export default function generateTests() {
  return loadCases(path.join(here, "../../evals/cases")).map((c) => ({
    description: c.id,
    vars: { turns: JSON.stringify(c.turns), expected: JSON.stringify(c.expect) },
    assert: [{ type: "javascript", value: "file://assert.ts" }],
  }));
}
