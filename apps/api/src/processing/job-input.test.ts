import { describe, expect, it } from 'bun:test';
import type { ExtractedJob } from '@radar/shared';
import { htmlToText } from './html-to-text';
import { buildJobInput } from './job-input';
import { MAX_POSTING_CHARS } from './job-input.types';
import { mergeWithHints } from './job-merge';

function getOnBoardPayload(attributes: Record<string, unknown> = {}) {
  return {
    id: 'senior-full-stack-engineer-vequity-remote',
    type: 'job',
    attributes: {
      title: 'Senior Full-Stack Engineer',
      description_headline: 'What You Must Bring',
      description: '<ul><li>5+ years with Angular &amp; .NET</li><li>PostgreSQL</li></ul>',
      functions: '<p>Own features end-to-end.</p>',
      desirable: '<ul><li>Temporal</li></ul>',
      desirable_headline: ' Nice to Have',
      remote: true,
      remote_modality: 'remote_local',
      countries: ['Remote'],
      min_salary: 3000,
      max_salary: 5000,
      published_at: 1788281149,
      category_name: 'Programming',
      seniority: { data: { id: 4, type: 'seniority' } },
      modality: { data: { id: 1, type: 'modality' } },
      company: { data: { id: 'vequity', type: 'company', attributes: { name: 'Vequity' } } },
      applications_count: 350,
      ...attributes,
    },
  };
}

const EXTRACTED: ExtractedJob = {
  title: 'Full-Stack Engineer',
  company: 'Vequity Inc',
  city: null,
  seniority: 'MID',
  modality: 'UNKNOWN',
  isInternship: false,
  salary: { min: null, max: null, currency: 'USD' },
  skills: [{ name: 'Angular', required: true }],
  summary: 'Full-stack con Angular y .NET.',
};

describe('htmlToText', () => {
  it('turns list items into lines, decodes entities and drops tags', () => {
    expect(
      htmlToText(
        '<p>Hola&nbsp;&amp; bienvenidos</p><ul><li>React</li><li>Node &#8211; API</li></ul>',
      ),
    ).toBe('Hola & bienvenidos\n- React\n- Node – API');
  });

  it('returns an empty string for missing HTML', () => {
    expect(htmlToText(null)).toBe('');
  });
});

describe('buildJobInput (getonbrd)', () => {
  it('builds labelled text with the posting sections', () => {
    const { text } = buildJobInput('getonbrd', getOnBoardPayload());

    expect(text).toContain('Title: Senior Full-Stack Engineer');
    expect(text).toContain('Company: Vequity');
    expect(text).toContain('Seniority: Senior');
    expect(text).toContain('Salary: USD 3000 - 5000 per month');
    expect(text).toContain('What You Must Bring:\n- 5+ years with Angular & .NET\n- PostgreSQL');
    expect(text).toContain('Nice to Have:\n- Temporal');
    expect(text).not.toContain('<');
  });

  it('extracts the structured hints the source states', () => {
    const { hints } = buildJobInput('getonbrd', getOnBoardPayload());

    expect(hints).toEqual({
      title: 'Senior Full-Stack Engineer',
      company: 'Vequity',
      modality: 'REMOTE',
      isInternship: false,
      seniority: 'SENIOR',
      salary: { min: 3000, max: 5000, currency: 'USD' },
      publishedAt: new Date(1788281149 * 1000),
    });
  });

  it('maps the internship modality, hybrid work and a missing salary', () => {
    const { hints, text } = buildJobInput(
      'getonbrd',
      getOnBoardPayload({
        modality: { data: { id: 4 } },
        remote: false,
        remote_modality: 'hybrid',
        min_salary: null,
        max_salary: null,
      }),
    );

    expect(hints).toMatchObject({ isInternship: true, seniority: 'INTERN', modality: 'HYBRID' });
    expect(hints.salary).toBeUndefined();
    expect(text).toContain('Salary: not stated');
  });

  it('truncates very long postings', () => {
    const { text } = buildJobInput(
      'getonbrd',
      getOnBoardPayload({ description: 'x'.repeat(MAX_POSTING_CHARS * 2) }),
    );

    expect(text.length).toBe(MAX_POSTING_CHARS + 1);
  });

  it('rejects a payload that is not a Get on Board job', () => {
    expect(() => buildJobInput('getonbrd', { foo: 1 })).toThrow();
  });
});

describe('buildJobInput (other sources)', () => {
  it('uses title, company, city and description fields when present', () => {
    const input = buildJobInput('csv', {
      title: 'QA Tester',
      company: 'Tigo',
      city: 'Santa Cruz',
      description: '<p>Pruebas manuales</p>',
    });

    expect(input.text).toBe(
      'Title: QA Tester\nCompany: Tigo\nLocation: Santa Cruz\nDescription: Pruebas manuales',
    );
    expect(input.hints).toEqual({ title: 'QA Tester', company: 'Tigo' });
  });

  it('takes publishedAt from the CSV published_at column', () => {
    const input = buildJobInput('csv', { title: 'QA', published_at: '2026-12-01' });
    expect(input.hints.publishedAt).toEqual(new Date('2026-12-01'));
  });

  it('ignores a published_at that is not a date', () => {
    const input = buildJobInput('csv', { title: 'QA', published_at: 'soon' });
    expect(input.hints.publishedAt).toBeUndefined();
  });
});

describe('mergeWithHints', () => {
  it('prefers the source facts over the LLM extraction', () => {
    const { hints } = buildJobInput('getonbrd', getOnBoardPayload());

    expect(mergeWithHints(EXTRACTED, hints)).toEqual({
      ...EXTRACTED,
      title: 'Senior Full-Stack Engineer',
      company: 'Vequity',
      seniority: 'SENIOR',
      modality: 'REMOTE',
      salary: { min: 3000, max: 5000, currency: 'USD' },
    });
  });

  it('keeps a LEAD read from the text over a generic Senior level', () => {
    expect(
      mergeWithHints({ ...EXTRACTED, seniority: 'LEAD' }, { seniority: 'SENIOR' }).seniority,
    ).toBe('LEAD');
    expect(
      mergeWithHints({ ...EXTRACTED, seniority: 'LEAD' }, { seniority: 'JUNIOR' }).seniority,
    ).toBe('JUNIOR');
  });

  it('keeps the LLM values when there are no hints, but drops a currency without amounts', () => {
    const merged = mergeWithHints(EXTRACTED, {});

    expect(merged).toEqual({ ...EXTRACTED, salary: { min: null, max: null, currency: null } });
  });
});
