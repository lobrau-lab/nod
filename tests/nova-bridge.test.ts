import assert from 'node:assert/strict';
import test from 'node:test';
import { NovaLocalBridge, checkLocalStack } from '../src/providers/nova.ts';

test('checkLocalStack verifies omni-suite, LLM-95, opennn, pyro, and nova builds', () => {
  const stack = checkLocalStack();
  const missing = stack.items.filter((i) => !i.exists).map((i) => `${i.name}:${i.artifact}`);
  assert.equal(stack.ready, true, `missing built artifacts: ${missing.join(', ')}`);
});

test('NovaLocalBridge enforces loopback EVR host and runs live nova --status', async () => {
  assert.throws(
    () => new NovaLocalBridge({ evrBaseUrl: 'https://evil.example.com' }),
    /refuses non-loopback EVR host/,
  );

  const nova = new NovaLocalBridge();
  const out = await nova.status();
  assert.match(out, /NOVA-SWIFT (connected|offline)/);
});
