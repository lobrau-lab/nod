/**
 * Local-first EVR-Universe (`evrd`) provider adapter for nod.
 * Connects strictly to loopback (`http://127.0.0.1:8080/v1`) using `~/.evr/auth_token`,
 * keeping inference 100% local on M5/RTX 5070 hardware with zero cloud leakage.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export interface EvrdChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface EvrdProviderConfig {
  baseUrl?: string;
  model?: string;
  tokenPath?: string;
  soulPath?: string;
}

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);

export function loadEvrdToken(tokenPath = path.join(os.homedir(), ".evr", "auth_token")): string | null {
  try {
    const raw = fs.readFileSync(tokenPath, "utf8").trim();
    return raw.length > 0 ? raw : null;
  } catch {
    return null;
  }
}

export function loadSoulConstitution(soulPath = path.resolve(process.cwd(), "SOUL.md")): string | null {
  try {
    const raw = fs.readFileSync(soulPath, "utf8").trim();
    return raw.length > 0 ? raw : null;
  } catch {
    return null;
  }
}

export class EvrdLocalProvider {
  readonly baseUrl: string;
  readonly model: string;
  private readonly tokenPath: string;
  private readonly soulPath: string;

  constructor(cfg: EvrdProviderConfig = {}) {
    const rawUrl = (cfg.baseUrl ?? process.env.EVR_BASE_URL ?? "http://127.0.0.1:8080/v1").replace(/\/+$/, "");
    const parsed = new URL(rawUrl);
    if (!LOOPBACK_HOSTS.has(parsed.hostname)) {
      throw new Error(`EvrdLocalProvider refuses non-loopback host: ${parsed.hostname}`);
    }
    this.baseUrl = rawUrl;
    this.model = cfg.model ?? process.env.EVR_MODEL ?? "evr-qwen";
    this.tokenPath = cfg.tokenPath ?? path.join(os.homedir(), ".evr", "auth_token");
    this.soulPath = cfg.soulPath ?? path.resolve(process.cwd(), "SOUL.md");
  }

  async chat(messages: EvrdChatMessage[], opts: { model?: string; temperature?: number } = {}): Promise<string> {
    const token = loadEvrdToken(this.tokenPath);
    const soul = loadSoulConstitution(this.soulPath);
    const finalMessages: EvrdChatMessage[] = soul
      ? [{ role: "system", content: soul }, ...messages]
      : messages;

    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;

    const resp = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: opts.model ?? this.model,
        messages: finalMessages,
        temperature: opts.temperature ?? 0.2,
      }),
    });
    if (!resp.ok) {
      throw new Error(`evrd HTTP ${resp.status}: ${await resp.text()}`);
    }
    const data = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
    return data.choices?.[0]?.message?.content ?? "";
  }
}
