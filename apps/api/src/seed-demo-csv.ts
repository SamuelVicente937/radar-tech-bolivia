import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fromRepoRoot } from './common/repo-root';
import { demoJobsCsv, generateDemoJobs } from './seed/demo-jobs';

/** Fixed inputs keep data/seed/demo-jobs.csv reproducible: rerunning yields the same file. */
const DEMO_COUNT = 300;
const DEMO_SEED = 2027;
const DEMO_REFERENCE_DATE = new Date('2026-12-15T00:00:00Z');
export const DEMO_CSV_PATH = 'data/seed/demo-jobs.csv';

async function main(): Promise<void> {
  const file = fromRepoRoot(DEMO_CSV_PATH);
  const jobs = generateDemoJobs({
    count: DEMO_COUNT,
    seed: DEMO_SEED,
    referenceDate: DEMO_REFERENCE_DATE,
  });
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, demoJobsCsv(jobs));
  console.log(`Wrote ${jobs.length} demo jobs to ${DEMO_CSV_PATH}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
