import { test } from "node:test";
import assert from "node:assert/strict";
import { countToolCalls, usageClientFamily, usageReport, usageTokenMatches } from "../src/usage.ts";

test("client families come from the user agent without keeping it", () => {
  assert.equal(usageClientFamily("openai-mcp/1.0"), "chatgpt");
  assert.equal(usageClientFamily("Claude-User/1.0 (+https://www.anthropic.com)"), "claude");
  assert.equal(usageClientFamily("Cursor/2.1"), "cursor");
  assert.equal(usageClientFamily("node"), "other");
  assert.equal(usageClientFamily(undefined), "unknown");
});

test("every wrapped tool call is counted, errors included", async () => {
  const handlers = {};
  const fake = { registerTool(name, _config, handler) { handlers[name] = handler; } };
  countToolCalls(fake, "claude");
  fake.registerTool("unit_ok", {}, async () => ({ content: [] }));
  fake.registerTool("unit_err", {}, async () => ({ isError: true, content: [] }));
  fake.registerTool("unit_throw", {}, async () => { throw new Error("boom"); });
  const logs = [];
  const log = console.log;
  console.log = (line) => logs.push(line);
  try {
    await handlers.unit_ok({});
    await handlers.unit_ok({});
    await handlers.unit_err({});
    await assert.rejects(handlers.unit_throw({}));
  } finally { console.log = log; }
  const lines = logs.map((l) => JSON.parse(l));
  assert.deepEqual(lines.map((l) => [l.evt, l.tool, l.ok, l.client]), [
    ["tool_call", "unit_ok", true, "claude"], ["tool_call", "unit_ok", true, "claude"],
    ["tool_call", "unit_err", false, "claude"], ["tool_call", "unit_throw", false, "claude"],
  ]);
  for (const l of lines) assert.deepEqual(Object.keys(l).sort(), ["client", "evt", "ms", "ok", "tool"]);
  const report = usageReport();
  const row = (name) => report.tools.find((t) => t.tool === name);
  assert.equal(row("unit_ok").calls, 2);
  assert.equal(row("unit_ok").errors, 0);
  assert.deepEqual(row("unit_ok").by_client, { claude: 2 });
  assert.equal(row("unit_err").errors, 1);
  assert.equal(row("unit_throw").errors, 1);
  assert.equal(report.tools[0].tool, "unit_ok");
});

test("the usage token is required and compared exactly", () => {
  const saved = process.env.USAGE_TOKEN;
  try {
    delete process.env.USAGE_TOKEN;
    assert.equal(usageTokenMatches("anything"), false);
    process.env.USAGE_TOKEN = "s3cret";
    assert.equal(usageTokenMatches("s3cret"), true);
    assert.equal(usageTokenMatches("s3cre"), false);
    assert.equal(usageTokenMatches(undefined), false);
  } finally { if (saved === undefined) delete process.env.USAGE_TOKEN; else process.env.USAGE_TOKEN = saved; }
});
