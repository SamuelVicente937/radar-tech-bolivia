import { z } from 'zod';

const DEFAULT_USER_AGENT =
  'RadarTechBolivia/0.1 (+https://github.com/SamuelVicente937/radar-tech-bolivia)';

export const LLM_PROVIDER_NAME = {
  OLLAMA: 'ollama',
  MOCK: 'mock',
} as const;

export type LlmProviderName = (typeof LLM_PROVIDER_NAME)[keyof typeof LLM_PROVIDER_NAME];

export const EMBEDDING_PROVIDER_NAME = {
  OLLAMA: 'ollama',
  MOCK: 'mock',
} as const;

export type EmbeddingProviderName =
  (typeof EMBEDDING_PROVIDER_NAME)[keyof typeof EMBEDDING_PROVIDER_NAME];

export const LOG_LEVEL = {
  FATAL: 'fatal',
  ERROR: 'error',
  WARN: 'warn',
  INFO: 'info',
  DEBUG: 'debug',
  TRACE: 'trace',
  SILENT: 'silent',
} as const;

export type LogLevel = (typeof LOG_LEVEL)[keyof typeof LOG_LEVEL];

const EnvSchema = z.object({
  DATABASE_URL: z.string().min(1, { error: 'DATABASE_URL is required' }),
  PORT: z.coerce.number().int().positive().default(3000),
  SCRAPER_USER_AGENT: z.string().min(1).default(DEFAULT_USER_AGENT),
  SCRAPER_DELAY_MS: z.coerce.number().int().min(2000).default(2500),
  QUEUE_SCHEMA: z
    .string()
    .regex(/^[a-z_][a-z0-9_]*$/, { error: 'QUEUE_SCHEMA must be a lowercase SQL identifier' })
    .default('pgboss'),
  LLM_PROVIDER: z.enum(LLM_PROVIDER_NAME).default('ollama'),
  LLM_MODEL: z.string().min(1).default('qwen3.5:9b'),
  EMBEDDING_PROVIDER: z.enum(EMBEDDING_PROVIDER_NAME).default('ollama'),
  EMBEDDING_MODEL: z.string().min(1).default('qwen3-embedding:0.6b'),
  OLLAMA_URL: z.url().default('http://localhost:11434'),
  LOG_LEVEL: z.enum(LOG_LEVEL).default('info'),
});

export interface AppConfigValues {
  databaseUrl: string;
  port: number;
  scraperUserAgent: string;
  scraperDelayMs: number;
  queueSchema: string;
  llmProvider: LlmProviderName;
  llmModel: string;
  embeddingProvider: EmbeddingProviderName;
  embeddingModel: string;
  ollamaUrl: string;
  logLevel: LogLevel;
}

/** Typed configuration, parsed once at startup. Inject it instead of reading process.env. */
export class AppConfig implements AppConfigValues {
  readonly databaseUrl: string;
  readonly port: number;
  readonly scraperUserAgent: string;
  readonly scraperDelayMs: number;
  readonly queueSchema: string;
  readonly llmProvider: LlmProviderName;
  readonly llmModel: string;
  readonly embeddingProvider: EmbeddingProviderName;
  readonly embeddingModel: string;
  readonly ollamaUrl: string;
  readonly logLevel: LogLevel;

  constructor(values: AppConfigValues) {
    this.databaseUrl = values.databaseUrl;
    this.port = values.port;
    this.scraperUserAgent = values.scraperUserAgent;
    this.scraperDelayMs = values.scraperDelayMs;
    this.queueSchema = values.queueSchema;
    this.llmProvider = values.llmProvider;
    this.llmModel = values.llmModel;
    this.embeddingProvider = values.embeddingProvider;
    this.embeddingModel = values.embeddingModel;
    this.ollamaUrl = values.ollamaUrl;
    this.logLevel = values.logLevel;
  }

  static fromEnv(env: Record<string, string | undefined> = process.env): AppConfig {
    const parsed = EnvSchema.parse(env);
    return new AppConfig({
      databaseUrl: parsed.DATABASE_URL,
      port: parsed.PORT,
      scraperUserAgent: parsed.SCRAPER_USER_AGENT,
      scraperDelayMs: parsed.SCRAPER_DELAY_MS,
      queueSchema: parsed.QUEUE_SCHEMA,
      llmProvider: parsed.LLM_PROVIDER,
      llmModel: parsed.LLM_MODEL,
      embeddingProvider: parsed.EMBEDDING_PROVIDER,
      embeddingModel: parsed.EMBEDDING_MODEL,
      ollamaUrl: parsed.OLLAMA_URL,
      logLevel: parsed.LOG_LEVEL,
    });
  }

  with(overrides: Partial<AppConfigValues>): AppConfig {
    return new AppConfig({ ...this, ...overrides });
  }
}
