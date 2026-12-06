import { z } from 'zod';

const DEFAULT_USER_AGENT =
  'RadarTechBolivia/0.1 (+https://github.com/SamuelVicente937/radar-tech-bolivia)';

const EnvSchema = z.object({
  DATABASE_URL: z.string().min(1, { error: 'DATABASE_URL is required' }),
  PORT: z.coerce.number().int().positive().default(3000),
  SCRAPER_USER_AGENT: z.string().min(1).default(DEFAULT_USER_AGENT),
  SCRAPER_DELAY_MS: z.coerce.number().int().min(2000).default(2500),
  QUEUE_SCHEMA: z
    .string()
    .regex(/^[a-z_][a-z0-9_]*$/, { error: 'QUEUE_SCHEMA must be a lowercase SQL identifier' })
    .default('pgboss'),
});

export interface AppConfigValues {
  databaseUrl: string;
  port: number;
  scraperUserAgent: string;
  scraperDelayMs: number;
  queueSchema: string;
}

/** Typed configuration, parsed once at startup. Inject it instead of reading process.env. */
export class AppConfig implements AppConfigValues {
  readonly databaseUrl: string;
  readonly port: number;
  readonly scraperUserAgent: string;
  readonly scraperDelayMs: number;
  readonly queueSchema: string;

  constructor(values: AppConfigValues) {
    this.databaseUrl = values.databaseUrl;
    this.port = values.port;
    this.scraperUserAgent = values.scraperUserAgent;
    this.scraperDelayMs = values.scraperDelayMs;
    this.queueSchema = values.queueSchema;
  }

  static fromEnv(env: Record<string, string | undefined> = process.env): AppConfig {
    const parsed = EnvSchema.parse(env);
    return new AppConfig({
      databaseUrl: parsed.DATABASE_URL,
      port: parsed.PORT,
      scraperUserAgent: parsed.SCRAPER_USER_AGENT,
      scraperDelayMs: parsed.SCRAPER_DELAY_MS,
      queueSchema: parsed.QUEUE_SCHEMA,
    });
  }

  with(overrides: Partial<AppConfigValues>): AppConfig {
    return new AppConfig({ ...this, ...overrides });
  }
}
