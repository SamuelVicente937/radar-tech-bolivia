import { ExtractedJob } from '@radar/shared';
import { z } from 'zod';
import { ExtractionError, type LlmProvider } from './ai.types';
import {
  buildExtractionMessages,
  buildRetryMessage,
  type ChatMessage,
  extractionJsonSchema,
} from './prompts';

const ChatResponse = z.object({ message: z.object({ content: z.string() }) });

export interface OllamaLlmOptions {
  baseUrl: string;
  model: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

type Validation = { ok: true; job: ExtractedJob } | { ok: false; error: string };

function validate(raw: string): Validation {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'The answer is not valid JSON.' };
  }
  const parsed = ExtractedJob.safeParse(json);
  return parsed.success
    ? { ok: true, job: parsed.data }
    : { ok: false, error: z.prettifyError(parsed.error) };
}

/** Extraction through Ollama's /api/chat with schema-constrained output and one corrective retry. */
export class OllamaLlmProvider implements LlmProvider {
  readonly name = 'ollama';
  private readonly schema = extractionJsonSchema();
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;

  constructor(private readonly opts: OllamaLlmOptions) {
    this.timeoutMs = opts.timeoutMs ?? 180_000;
    this.fetchFn = opts.fetchFn ?? fetch;
  }

  async extractJob(text: string): Promise<ExtractedJob> {
    const messages = buildExtractionMessages(text);
    const first = await this.chat(messages);
    const firstResult = validate(first);
    if (firstResult.ok) return firstResult.job;

    const retry = await this.chat([
      ...messages,
      { role: 'assistant', content: first },
      buildRetryMessage(firstResult.error),
    ]);
    const retryResult = validate(retry);
    if (retryResult.ok) return retryResult.job;
    throw new ExtractionError(`LLM output failed validation after retry: ${retryResult.error}`);
  }

  private async chat(messages: ChatMessage[]): Promise<string> {
    const res = await this.fetchFn(`${this.opts.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: AbortSignal.timeout(this.timeoutMs),
      body: JSON.stringify({
        model: this.opts.model,
        stream: false,
        think: false,
        format: this.schema,
        options: { temperature: 0 },
        messages,
      }),
    });
    if (!res.ok) {
      throw new Error(
        `Ollama /api/chat responded ${res.status}: ${(await res.text()).slice(0, 300)}`,
      );
    }
    return ChatResponse.parse(await res.json()).message.content;
  }
}
