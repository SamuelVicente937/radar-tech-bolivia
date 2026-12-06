import { z } from 'zod';

export const HEALTH_STATUS = {
  OK: 'ok',
  ERROR: 'error',
} as const;

export const DB_STATUS = {
  UP: 'up',
  DOWN: 'down',
} as const;

export const HealthResponse = z.object({
  status: z.enum(HEALTH_STATUS),
  db: z.enum(DB_STATUS),
  timestamp: z.iso.datetime(),
});

export type HealthResponse = z.infer<typeof HealthResponse>;
