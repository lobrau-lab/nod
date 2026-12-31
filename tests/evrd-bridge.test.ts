import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import test from "node:test";
import { EvrdLocalProvider, loadSoulConstitution } from "../src/providers/evrd.ts";

test("EvrdLocalProvider enforces loopback host boundary and loads SOUL.md", () => {
  const ok = new EvrdLocalProvider({ baseUrl: "http://127.0.0.1:8080/v1" });
  assert.equal(ok.baseUrl, "http://127.0.0.1:8080/v1");

  assert.throws(
    () => new EvrdLocalProvider({ baseUrl: "https://evil.example.com/v1" }),
    /refuses non-loopback host/,
  );

  const soul = loadSoulConstitution();
  assert.ok(soul && soul.length > 50, "expected nod/SOUL.md to be loaded");
});

test("nod stdio MCP round-trip to evr-universe Sovereign Brain", async () => {
  const child = spawn("/opt/homebrew/bin/python3", [
    "/Users/tk/projects/evr-universe/scripts/evr_mcp_server.py",
  ]);

  const responses: Array<Record<string, unknown>> = [];
  let buf = "";

  const done = new Promise<void>((resolve, reject) => {
    child.stdout.on("data", (chunk: Buffer) => {
      buf += chunk.toString("utf8");
      const lines = buf.split("\n");
      buf = lines.pop() ?? "";
      for (const line of lines) {
        if (line.trim()) responses.push(JSON.parse(line) as Record<string, unknown>);
      }
      if (responses.length >= 3) {
        child.stdin.end();
        resolve();
      }
    });
    child.on("error", reject);
  });

  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" }) + "\n");
  child.stdin.write(
    JSON.stringify({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: { name: "emergency_search", arguments: { query: "water" } },
    }) + "\n",
  );
  child.stdin.write(
    JSON.stringify({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: "epistemic_gate", arguments: { retrieval_consensus: 0.2, high_stakes: true } },
    }) + "\n",
  );

  await done;
  assert.equal(responses.length, 3);
  const gateText = ((responses[2].result as { content: Array<{ text: string }> }).content[0]).text;
  const gateObj = JSON.parse(gateText) as { decision: string };
  assert.equal(gateObj.decision, "abstain_null");
});
