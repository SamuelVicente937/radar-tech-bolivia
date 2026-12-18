import { resolve } from 'node:path';

/** Absolute path of the monorepo root (this file lives in apps/api/src/common). */
export const REPO_ROOT = resolve(import.meta.dir, '../../../..');

/** `bun run --filter` runs CLIs from apps/api, so relative path arguments start at the repo root. */
export function fromRepoRoot(path: string): string {
  return resolve(REPO_ROOT, path);
}
