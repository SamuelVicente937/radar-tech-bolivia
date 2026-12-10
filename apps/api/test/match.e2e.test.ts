import 'reflect-metadata';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test';
import { CV_PDF_MAX_BYTES, type MatchItem, MatchResponse } from '@radar/shared';
import request from 'supertest';
import type { EmbeddingProvider } from '../src/ai/ai.types';
import { MockLlmProvider } from '../src/ai/mock.providers';
import { minimalPdf } from './support/minimal-pdf';
import { createTestApp, type TestApp } from './support/test-app';
import { embeddingVector, TestData } from './support/test-data';

/** Every CV embeds to this axis, so test jobs placed on it are the nearest ones. */
const CV_AXIS = 1000;

const CV_LINES = [
  'Ana Perez',
  'Desarrolladora frontend en La Paz',
  'Skills: React, Git',
  'Idiomas: Ingles intermedio',
];

/** Fixed CV vector; `fail` simulates the AI service being down. */
class FakeEmbedder implements EmbeddingProvider {
  readonly name = 'fake';
  fail = false;
  readonly texts: string[] = [];

  async embed(text: string): Promise<number[]> {
    if (this.fail) throw new Error('connect ECONNREFUSED 127.0.0.1:11434');
    this.texts.push(text);
    return embeddingVector(CV_AXIS);
  }
}

interface MatchIds {
  partial: string;
  full: string;
  duplicate: string;
  noEmbedding: string;
}

describe('POST /match', () => {
  let ctx: TestApp;
  let data: TestData;
  let ids: MatchIds;
  const embedder = new FakeEmbedder();

  function post() {
    return request(ctx.app.getHttpServer()).post('/match');
  }

  function testItems(body: unknown): MatchItem[] {
    const own = new Set(Object.values(ids));
    return MatchResponse.parse(body).items.filter((item) => own.has(item.id));
  }

  beforeAll(async () => {
    ctx = await createTestApp(undefined, { llm: new MockLlmProvider(), embedder });
    data = new TestData(ctx.prisma);
    const skillId = async (slug: string) =>
      (await ctx.prisma.skill.findUniqueOrThrow({ where: { slug }, select: { id: true } })).id;
    const [react, docker, git] = await Promise.all(['react', 'docker', 'git'].map(skillId));

    // Similarity 1, half of the required skills → 0.6 + 0.2 = 0.8.
    const partial = await data.job({
      title: 'React + Docker',
      embedding: embeddingVector(CV_AXIS),
      skills: [
        { skillId: react!, required: true },
        { skillId: docker!, required: true },
        { skillId: git!, required: false },
      ],
    });
    ids = {
      partial,
      // Similarity 0.8, every required skill → 0.48 + 0.4 = 0.88: ranks above `partial`.
      full: await data.job({
        title: 'React only',
        embedding: embeddingVector(CV_AXIS, CV_AXIS + 1, 0.75),
        skills: [{ skillId: react!, required: true }],
      }),
      duplicate: await data.job({
        title: 'Duplicate',
        embedding: embeddingVector(CV_AXIS),
        duplicateOfId: partial,
        skills: [{ skillId: react!, required: true }],
      }),
      noEmbedding: await data.job({ title: 'No embedding', skills: [{ skillId: react! }] }),
    };
  });

  beforeEach(() => {
    embedder.fail = false;
  });

  afterAll(async () => {
    await data.cleanup();
    await ctx.app.close();
  });

  it('ranks jobs from a PDF CV by 0.6 × similarity + 0.4 × required-skill coverage', async () => {
    const res = await post().attach('file', Buffer.from(minimalPdf(CV_LINES)), {
      filename: 'cv.pdf',
      contentType: 'application/pdf',
    });

    expect(res.status).toBe(200);
    const body = MatchResponse.parse(res.body);
    expect(body.items.length).toBeLessThanOrEqual(20);
    expect(body.cvSkills.map((s) => s.slug).sort()).toEqual(['git', 'react']);

    const [first, second, ...rest] = testItems(res.body);
    expect([first?.id, second?.id]).toEqual([ids.full, ids.partial]);
    expect(rest).toEqual([]);
    expect(first?.score).toBeCloseTo(0.88, 5);
    expect(second?.score).toBeCloseTo(0.8, 5);
    expect(second?.similarity).toBeCloseTo(1, 5);
    expect(second?.skillCoverage).toBeCloseTo(0.5, 5);
    expect(second?.matchedSkills.map((s) => s.slug).sort()).toEqual(['git', 'react']);
    expect(second?.missingSkills.map((s) => s.slug)).toEqual(['docker']);
    expect(body.topMissingSkills.map((s) => s.slug)).toContain('docker');
  });

  it('accepts the CV as plain text and embeds role, summary and catalog skills', async () => {
    embedder.texts.length = 0;

    const res = await post().send({ text: CV_LINES.join('\n') });

    expect(res.status).toBe(200);
    expect(testItems(res.body).map((item) => item.id)).toEqual([ids.full, ids.partial]);
    expect(embedder.texts).toEqual(['Ana Perez\n\nSkills: Git, React']);
  });

  it('keeps no trace of the CV in the database', async () => {
    const before = await Promise.all([ctx.prisma.rawJob.count(), ctx.prisma.job.count()]);

    await post().send({ text: CV_LINES.join('\n') });

    expect(await Promise.all([ctx.prisma.rawJob.count(), ctx.prisma.job.count()])).toEqual(before);
  });

  it('returns 400 when neither a file nor a text is sent', async () => {
    const res = await post().send({});

    expect(res.status).toBe(400);
    expect(res.body.message).toBeString();
  });

  it('returns 400 when the text is too short', async () => {
    const res = await post().send({ text: 'React' });

    expect(res.status).toBe(400);
  });

  it('returns 415 when the file is not a PDF', async () => {
    const res = await post().attach('file', Buffer.from('React, Docker, Git'), {
      filename: 'cv.txt',
      contentType: 'text/plain',
    });

    expect(res.status).toBe(415);
  });

  it('returns 422 when the PDF has no text layer', async () => {
    const res = await post().attach('file', Buffer.from(minimalPdf([])), {
      filename: 'scan.pdf',
      contentType: 'application/pdf',
    });

    expect(res.status).toBe(422);
  });

  it('returns 413 when the PDF is larger than the limit', async () => {
    const res = await post().attach('file', Buffer.alloc(CV_PDF_MAX_BYTES + 1, 0x20), {
      filename: 'big.pdf',
      contentType: 'application/pdf',
    });

    expect(res.status).toBe(413);
  });

  it('returns 503 without leaking internals when the AI service fails', async () => {
    embedder.fail = true;

    const res = await post().send({ text: CV_LINES.join('\n') });

    expect(res.status).toBe(503);
    expect(JSON.stringify(res.body)).not.toContain('ECONNREFUSED');
  });
});
