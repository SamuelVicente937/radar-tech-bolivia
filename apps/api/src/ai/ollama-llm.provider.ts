import { ExtractedJob } from '@radar/shared';
import { z } from 'zod';
import { ExtractionError, type LlmProvider } from './ai.types';
import { buildCvExtractionMessages, cvExtractionJsonSchema, ExtractedCv } from './cv-prompts';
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

type Validation<T> = { ok: true; value: T } | { ok: false; error: string };

function validate<T>(schema: z.ZodType<T>, raw: string): Validation<T> {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'The answer is not valid JSON.' };
  }
  const parsed = schema.safeParse(json);
  return parsed.success
    ? { ok: true, value: parsed.data }
    : { ok: false, error: z.prettifyError(parsed.error) };
}

/** Extraction through Ollama's /api/chat with schema-constrained output and one corrective retry. */
export class OllamaLlmProvider implements LlmProvider {
  readonly name = 'ollama';
  private readonly jobSchema = extractionJsonSchema();
  private readonly cvSchema = cvExtractionJsonSchema();
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;

  constructor(private readonly opts: OllamaLlmOptions) {
    this.timeoutMs = opts.timeoutMs ?? 180_000;
    this.fetchFn = opts.fetchFn ?? fetch;
  }

  extractJob(text: string): Promise<ExtractedJob> {
    return this.extract(ExtractedJob, this.jobSchema, buildExtractionMessages(text));
  }

  extractCv(text: string): Promise<ExtractedCv> {
    return this.extract(ExtractedCv, this.cvSchema, buildCvExtractionMessages(text));
  }

  private async extract<T>(
    schema: z.ZodType<T>,
    format: Record<string, unknown>,
    messages: ChatMessage[],
  ): Promise<T> {
    const first = await this.chat(messages, format);
    const firstResult = validate(schema, first);
    if (firstResult.ok) return firstResult.value;

    const retry = await this.chat(
      [...messages, { role: 'assistant', content: first }, buildRetryMessage(firstResult.error)],
      format,
    );
    const retryResult = validate(schema, retry);
    if (retryResult.ok) return retryResult.value;
    throw new ExtractionError(`LLM output failed validation after retry: ${retryResult.error}`);
  }

  private async chat(messages: ChatMessage[], format: Record<string, unknown>): Promise<string> {
    const res = await this.fetchFn(`${this.opts.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: AbortSignal.timeout(this.timeoutMs),
      body: JSON.stringify({
        model: this.opts.model,
        stream: false,
        think: false,
        format,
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
