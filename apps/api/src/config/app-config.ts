import { z } from 'zod';

const EnvSchema = z.object({
  DATABASE_URL: z.string().min(1, { error: 'DATABASE_URL is required' }),
  PORT: z.coerce.number().int().positive().default(3000),
});

/** Typed configuration, parsed once at startup. Inject it instead of reading process.env. */
export class AppConfig {
  readonly databaseUrl: string;
  readonly port: number;

  constructor(values: { databaseUrl: string; port: number }) {
    this.databaseUrl = values.databaseUrl;
    this.port = values.port;
  }

  static fromEnv(env: Record<string, string | undefined> = process.env): AppConfig {
    const parsed = EnvSchema.parse(env);
    return new AppConfig({ databaseUrl: parsed.DATABASE_URL, port: parsed.PORT });
  }
}
