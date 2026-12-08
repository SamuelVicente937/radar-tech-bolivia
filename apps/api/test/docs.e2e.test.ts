import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import request from 'supertest';
import { setupSwagger } from '../src/docs/swagger';
import { createTestApp, type TestApp } from './support/test-app';

const DOCUMENTED_PATHS = [
  '/health',
  '/jobs',
  '/jobs/{id}',
  '/jobs/{id}/similar',
  '/stats/overview',
  '/stats/top-skills',
  '/stats/trends',
  '/stats/by-city',
  '/stats/salaries',
  '/stats/companies',
];

interface OpenApiParameter {
  name: string;
  in: string;
  required?: boolean;
}

describe('Swagger docs', () => {
  let ctx: TestApp;

  beforeAll(async () => {
    ctx = await createTestApp(setupSwagger);
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('serves Swagger UI at /docs', async () => {
    const res = await request(ctx.app.getHttpServer()).get('/docs');

    expect(res.status).toBe(200);
    expect(res.text).toContain('swagger-ui');
  });

  it('documents every endpoint of section 8 except /match', async () => {
    const res = await request(ctx.app.getHttpServer()).get('/docs-json');

    expect(res.status).toBe(200);
    expect(Object.keys(res.body.paths).sort()).toEqual([...DOCUMENTED_PATHS].sort());
  });

  it('documents the /jobs filters as optional query params', async () => {
    const res = await request(ctx.app.getHttpServer()).get('/docs-json');

    const params: OpenApiParameter[] = res.body.paths['/jobs'].get.parameters;
    expect(params.map((param) => param.name).sort()).toEqual(
      [
        'q',
        'skill',
        'city',
        'seniority',
        'modality',
        'internship',
        'from',
        'to',
        'page',
        'pageSize',
      ].sort(),
    );
    expect(params.every((param) => param.in === 'query' && param.required === false)).toBe(true);
  });
});
