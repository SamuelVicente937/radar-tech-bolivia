import 'reflect-metadata';
import { afterEach, describe, expect, it } from 'bun:test';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { HealthResponse } from '@radar/shared';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AppConfig } from '../src/config/app-config';

async function createApp(config?: AppConfig): Promise<INestApplication> {
  const builder = Test.createTestingModule({ imports: [AppModule] });
  if (config) {
    builder.overrideProvider(AppConfig).useValue(config);
  }
  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication({ logger: false });
  await app.init();
  return app;
}

describe('GET /health', () => {
  let app: INestApplication | undefined;

  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  it('returns 200 with db up when the database is reachable', async () => {
    app = await createApp();

    const res = await request(app.getHttpServer()).get('/health');

    expect(res.status).toBe(200);
    const body = HealthResponse.parse(res.body);
    expect(body.status).toBe('ok');
    expect(body.db).toBe('up');
  });

  it('returns 503 with db down when the database is unreachable', async () => {
    // Port 1 is never a Postgres server, so the ping really fails (no mocks).
    app = await createApp(
      AppConfig.fromEnv().with({ databaseUrl: 'postgresql://radar:radar@127.0.0.1:1/radar' }),
    );

    const res = await request(app.getHttpServer()).get('/health');

    expect(res.status).toBe(503);
    const body = HealthResponse.parse(res.body);
    expect(body.status).toBe('error');
    expect(body.db).toBe('down');
  });
});
