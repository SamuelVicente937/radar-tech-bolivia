import { z } from 'zod';
import { EMBEDDING_DIMENSIONS, type EmbeddingProvider } from './ai.types';

const EmbedResponse = z.object({
  embeddings: z.array(z.array(z.number()).length(EMBEDDING_DIMENSIONS)).length(1),
});

export interface OllamaEmbeddingOptions {
  baseUrl: string;
  model: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

export class OllamaEmbeddingProvider implements EmbeddingProvider {
  readonly name = 'ollama';
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;

  constructor(private readonly opts: OllamaEmbeddingOptions) {
    this.timeoutMs = opts.timeoutMs ?? 60_000;
    this.fetchFn = opts.fetchFn ?? fetch;
  }

  async embed(text: string): Promise<number[]> {
    const res = await this.fetchFn(`${this.opts.baseUrl}/api/embed`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: AbortSignal.timeout(this.timeoutMs),
      body: JSON.stringify({ model: this.opts.model, input: text }),
    });
    if (!res.ok) {
      throw new Error(
        `Ollama /api/embed responded ${res.status}: ${(await res.text()).slice(0, 300)}`,
      );
    }
    const [vector] = EmbedResponse.parse(await res.json()).embeddings;
    return vector ?? [];
  }
}
