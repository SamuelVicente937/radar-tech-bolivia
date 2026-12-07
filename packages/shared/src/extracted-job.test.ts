import { describe, expect, it } from 'bun:test';
import { ExtractedJob, SUMMARY_MAX_LENGTH } from './extracted-job';

const valid: ExtractedJob = {
  title: 'Backend Developer',
  company: 'Acme',
  city: 'La Paz',
  seniority: 'MID',
  modality: 'HYBRID',
  isInternship: false,
  salary: { min: 6000, max: 9000, currency: 'BOB' },
  skills: [{ name: 'Node.js', required: true }],
  summary: 'Desarrollo de APIs con Node.js.',
};

describe('ExtractedJob', () => {
  it('accepts a complete extraction', () => {
    expect(ExtractedJob.parse(valid)).toEqual(valid);
  });

  it('rejects an unknown seniority and an over-long summary', () => {
    const result = ExtractedJob.safeParse({
      ...valid,
      seniority: 'PRINCIPAL',
      summary: 'x'.repeat(SUMMARY_MAX_LENGTH + 1),
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.path.join('.')).sort()).toEqual([
      'seniority',
      'summary',
    ]);
  });
});
