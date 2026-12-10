import { describe, expect, it } from 'bun:test';
import type { ExtractedJob } from '@radar/shared';
import { EMBEDDING_DIMENSIONS, ExtractionError } from './ai.types';
import { cvExtractionJsonSchema, type ExtractedCv } from './cv-prompts';
import { MockEmbeddingProvider, MockLlmProvider } from './mock.providers';
import { OllamaEmbeddingProvider } from './ollama-embedding.provider';
import { OllamaLlmProvider } from './ollama-llm.provider';
import { extractionJsonSchema } from './prompts';

const VALID: ExtractedJob = {
  title: 'Backend Developer',
  company: 'Acme',
  city: null,
  seniority: 'SENIOR',
  modality: 'REMOTE',
  isInternship: false,
  salary: { min: null, max: null, currency: null },
  skills: [{ name: 'Go', required: true }],
  summary: 'APIs en Go.',
};

interface Call {
  url: string;
  body: { messages: Array<{ role: string; content: string }>; format: unknown; think: boolean };
}

/** Fake Ollama that answers each /api/chat call with the next scripted content. */
function scriptedChat(contents: string[], calls: Call[]): typeof fetch {
  return (async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(input), body: JSON.parse(String(init?.body)) });
    const content = contents[calls.length - 1];
    if (content === undefined) throw new Error('unexpected extra call');
    return Response.json({ message: { role: 'assistant', content } });
  }) as typeof fetch;
}

function llm(fetchFn: typeof fetch) {
  return new OllamaLlmProvider({ baseUrl: 'http://ollama.test', model: 'm', fetchFn });
}

describe('OllamaLlmProvider', () => {
  it('returns the parsed extraction and sends the JSON schema with thinking disabled', async () => {
    const calls: Call[] = [];

    const job = await llm(scriptedChat([JSON.stringify(VALID)], calls)).extractJob('posting');

    expect(job).toEqual(VALID);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe('http://ollama.test/api/chat');
    expect(calls[0]?.body.think).toBe(false);
    expect(calls[0]?.body.format).toEqual(extractionJsonSchema());
    expect(calls[0]?.body.messages.at(-1)).toEqual({ role: 'user', content: 'posting' });
  });

  it('retries once with the validation error and accepts the corrected answer', async () => {
    const calls: Call[] = [];
    const invalid = JSON.stringify({ ...VALID, seniority: 'PRINCIPAL' });

    const job = await llm(scriptedChat([invalid, JSON.stringify(VALID)], calls)).extractJob('p');

    expect(job).toEqual(VALID);
    expect(calls).toHaveLength(2);
    const retryMessages = calls[1]?.body.messages ?? [];
    expect(retryMessages.at(-2)).toEqual({ role: 'assistant', content: invalid });
    expect(retryMessages.at(-1)?.content).toContain('seniority');
  });

  it('throws an ExtractionError when the retry is still invalid', async () => {
    const calls: Call[] = [];

    const promise = llm(scriptedChat(['not json', '{"title": 1}'], calls)).extractJob('p');

    await expect(promise).rejects.toBeInstanceOf(ExtractionError);
    expect(calls).toHaveLength(2);
  });

  it('surfaces an HTTP error from Ollama without retrying', async () => {
    let count = 0;
    const failing = (async () => {
      count += 1;
      return new Response('model not found', { status: 404 });
    }) as unknown as typeof fetch;

    await expect(llm(failing).extractJob('p')).rejects.toThrow('responded 404: model not found');
    expect(count).toBe(1);
  });
});

describe('OllamaLlmProvider.extractCv', () => {
  const CV: ExtractedCv = {
    role: 'Desarrollador Frontend',
    summary: 'Frontend con React.',
    skills: ['React', 'TypeScript'],
  };

  it('returns the parsed CV extraction and sends the CV schema with the CV as last message', async () => {
    const calls: Call[] = [];

    const cv = await llm(scriptedChat([JSON.stringify(CV)], calls)).extractCv('my cv');

    expect(cv).toEqual(CV);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.body.think).toBe(false);
    expect(calls[0]?.body.format).toEqual(cvExtractionJsonSchema());
    expect(calls[0]?.body.messages.at(-1)).toEqual({ role: 'user', content: 'my cv' });
  });

  it('retries once with the validation error, then throws an ExtractionError', async () => {
    const calls: Call[] = [];
    const invalid = JSON.stringify({ role: 'x', summary: 'y', skills: 'React' });

    const promise = llm(scriptedChat([invalid, invalid], calls)).extractCv('cv');

    await expect(promise).rejects.toBeInstanceOf(ExtractionError);
    expect(calls).toHaveLength(2);
    expect(calls[1]?.body.messages.at(-1)?.content).toContain('skills');
  });
});

describe('MockLlmProvider.extractCv', () => {
  it('returns the first line as role and every listed segment as a skill candidate', async () => {
    const cv = await new MockLlmProvider().extractCv(
      'Ana Pérez\nSkills: React, Spring Boot; Docker\n• Git',
    );

    expect(cv.role).toBe('Ana Pérez');
    expect(cv.skills).toEqual(['Ana Pérez', 'Skills', 'React', 'Spring Boot', 'Docker', 'Git']);
  });
});

describe('extractionJsonSchema', () => {
  it('omits the summary maxLength so constrained decoding does not cut the text', () => {
    const schema = extractionJsonSchema() as { properties: Record<string, object> };

    expect(schema.properties.summary).toEqual({ type: 'string' });
    expect(Object.keys(schema.properties)).toContain('skills');
  });
});

describe('OllamaEmbeddingProvider', () => {
  it('returns the 1024-dimension vector', async () => {
    const vector = Array.from({ length: EMBEDDING_DIMENSIONS }, (_, i) => i / EMBEDDING_DIMENSIONS);
    const fetchFn = (async () =>
      Response.json({ embeddings: [vector] })) as unknown as typeof fetch;

    const result = await new OllamaEmbeddingProvider({ baseUrl: 'x', model: 'e', fetchFn }).embed(
      't',
    );

    expect(result).toEqual(vector);
  });

  it('rejects a vector with the wrong dimensions', async () => {
    const fetchFn = (async () =>
      Response.json({ embeddings: [[0.1, 0.2]] })) as unknown as typeof fetch;

    await expect(
      new OllamaEmbeddingProvider({ baseUrl: 'x', model: 'e', fetchFn }).embed('t'),
    ).rejects.toThrow();
  });
});

describe('MockEmbeddingProvider', () => {
  it('is deterministic, unit-length and distinguishes different texts', async () => {
    const mock = new MockEmbeddingProvider();

    const a = await mock.embed('React developer');
    const again = await mock.embed('React developer');
    const b = await mock.embed('Java developer');

    expect(a).toHaveLength(EMBEDDING_DIMENSIONS);
    expect(again).toEqual(a);
    expect(b).not.toEqual(a);
    expect(Math.hypot(...a)).toBeCloseTo(1, 6);
  });
});
