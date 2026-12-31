/**
 * Local-first NOVA-SWIFT + 4-repo stack bridge for nod.
 * Executes the local `nova` release binary directly (no shell) and verifies
 * the compiled local artifacts for omni-suite, LLM-95, opennn, and pyro.
 */
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);

export interface StackEntry {
  name: string;
  artifact: string;
  exists: boolean;
}

export const LOCAL_STACK_PATHS = {
  omniSuite: '/Users/tk/projects/omni-suite/dist/index.html',
  llm95Web: '/Users/tk/projects/LLM-95/dist/index.html',
  llm95Genesis: '/Users/tk/projects/LLM-95/dist/genesis',
  opennnLib: '/Users/tk/projects/opennn/build/opennn/libopennn.a',
  opennnTests: '/Users/tk/projects/opennn/build/bin/opennn_tests',
  pyroPython: '/Users/tk/projects/pyro/.venv/bin/python',
  novaBin: '/Users/tk/projects/NOVA/NOVA-SWIFT/.build/release/nova',
} as const;

export function resolveNovaBinary(explicit?: string): string {
  const candidates = [
    explicit,
    process.env.NOVA_BIN,
    LOCAL_STACK_PATHS.novaBin,
    path.join(os.homedir(), '.local', 'bin', 'nova'),
  ].filter((p): p is string => Boolean(p));

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(`NOVA binary not found. Checked: ${candidates.join(', ')}`);
}

export function checkLocalStack(): { ready: boolean; items: StackEntry[] } {
  const items: StackEntry[] = Object.entries(LOCAL_STACK_PATHS).map(([name, artifact]) => ({
    name,
    artifact,
    exists: fs.existsSync(artifact),
  }));
  return { ready: items.every((i) => i.exists), items };
}

export class NovaLocalBridge {
  readonly bin: string;
  readonly evrBaseUrl: string;

  constructor(opts: { bin?: string; evrBaseUrl?: string } = {}) {
    const rawUrl = (opts.evrBaseUrl ?? process.env.EVR_BASE_URL ?? 'http://127.0.0.1:8080').replace(
      /\/+$/,
      '',
    );
    const parsed = new URL(rawUrl);
    if (!LOOPBACK_HOSTS.has(parsed.hostname)) {
      throw new Error(`NovaLocalBridge refuses non-loopback EVR host: ${parsed.hostname}`);
    }
    this.evrBaseUrl = rawUrl;
    this.bin = resolveNovaBinary(opts.bin);
  }

  async status(timeoutMs = 10_000): Promise<string> {
    const { stdout } = await execFileAsync(this.bin, ['--status', '--url', this.evrBaseUrl], {
      timeout: timeoutMs,
      encoding: 'utf8',
    });
    return stdout.trim();
  }

  async prompt(text: string, opts: { model?: string; timeoutMs?: number } = {}): Promise<string> {
    const args = ['--prompt', text, '--url', this.evrBaseUrl];
    if (opts.model) args.push('--model', opts.model);
    const { stdout } = await execFileAsync(this.bin, args, {
      timeout: opts.timeoutMs ?? 60_000,
      encoding: 'utf8',
    });
    return stdout.trim();
  }
}
