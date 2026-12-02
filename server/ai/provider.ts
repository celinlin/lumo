import Anthropic from '@anthropic-ai/sdk';
import { env } from '../env';
import { UNTRUSTED_RULE } from '../security/untrusted';

/**
 * Model abstraction. Two providers:
 *  - "anthropic": Claude via the official SDK, server-side only (key never reaches the browser).
 *  - "local": no LLM. Engines fall back to deterministic algorithms (templates, ontology, rules).
 * Every generated artefact records which engine produced it, and the UI says so.
 */
export interface AIProvider {
  name: 'anthropic' | 'local';
  available: boolean;
  /** Returns parsed JSON or null when unavailable/failed — callers must have a deterministic fallback. */
  json<T>(opts: { system: string; prompt: string; maxTokens?: number; effort?: 'low' | 'medium' | 'high' }): Promise<T | null>;
  text(opts: { system: string; prompt: string; maxTokens?: number; effort?: 'low' | 'medium' | 'high' }): Promise<string | null>;
}

class AnthropicProvider implements AIProvider {
  name = 'anthropic' as const;
  available = true;
  private client = new Anthropic({ apiKey: env.ai.apiKey });

  private async call(system: string, prompt: string, maxTokens = 8000, effort: 'low' | 'medium' | 'high' = 'medium') {
    try {
      const res = await this.client.messages.create({
        model: env.ai.model,
        max_tokens: maxTokens,
        system: `${system}\n\n${UNTRUSTED_RULE}`,
        output_config: { effort },
        messages: [{ role: 'user', content: prompt }],
      } as any);
      if ((res as any).stop_reason === 'refusal') return null;
      return res.content
        .filter((b: any) => b.type === 'text')
        .map((b: any) => b.text)
        .join('\n')
        .trim();
    } catch (e) {
      if (e instanceof Anthropic.RateLimitError) console.warn('[ai] rate limited');
      else if (e instanceof Anthropic.APIError) console.warn('[ai] api error', e.status, e.message);
      else console.warn('[ai] error', (e as Error).message);
      return null;
    }
  }
  async text(o: { system: string; prompt: string; maxTokens?: number; effort?: 'low' | 'medium' | 'high' }) {
    return this.call(o.system, o.prompt, o.maxTokens, o.effort);
  }
  async json<T>(o: { system: string; prompt: string; maxTokens?: number; effort?: 'low' | 'medium' | 'high' }) {
    const out = await this.call(`${o.system}\nRespond with a single valid JSON object and nothing else.`, o.prompt, o.maxTokens, o.effort);
    if (!out) return null;
    const m = out.match(/\{[\s\S]*\}/);
    try {
      return JSON.parse(m ? m[0] : out) as T;
    } catch {
      return null;
    }
  }
}

class LocalProvider implements AIProvider {
  name = 'local' as const;
  available = false;
  async json<T>() {
    return null as T | null;
  }
  async text() {
    return null;
  }
}

export const ai: AIProvider = env.ai.provider === 'anthropic' && env.ai.apiKey ? new AnthropicProvider() : new LocalProvider();
export const engineLabel = () => (ai.available ? 'ai' : 'local-engine');
