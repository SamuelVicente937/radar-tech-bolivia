import { describe, expect, it } from 'bun:test';
import catalogJson from '../../../../data/skills-catalog.json';
import { SkillCatalog } from './skill-catalog';

const catalog = SkillCatalog.fromJson([
  { slug: 'react', name: 'React', category: 'frontend', aliases: ['reactjs'] },
  { slug: 'nodejs', name: 'Node.js', category: 'backend', aliases: ['node'] },
  { slug: 'csharp', name: 'C#', category: 'backend', aliases: [] },
  { slug: 'aws', name: 'AWS', category: 'cloud', aliases: ['amazon web services'] },
  { slug: 'english', name: 'English', category: 'soft', aliases: ['inglés'] },
]);

describe('SkillCatalog.resolve', () => {
  it.each([
    ['ReactJS', 'react'],
    ['React.js', 'react'],
    ['react js', 'react'],
    ['NODE.JS', 'nodejs'],
    ['C#', 'csharp'],
    ['Amazon Web Services (AWS)', 'aws'],
    ['AWS (Lambda, S3)', 'aws'],
    ['React 18', 'react'],
    ['Node v20', 'nodejs'],
    ['Ingles', 'english'],
  ])('maps "%s" to %s', (raw, slug) => {
    expect(catalog.resolve(raw)).toBe(slug);
  });

  it('returns null for an unknown skill', () => {
    expect(catalog.resolve('COBOL')).toBeNull();
  });
});

describe('SkillCatalog.normalize', () => {
  it('dedupes by slug, keeps required when any mention is required, and reports unmapped names', () => {
    const result = catalog.normalize([
      { name: 'React', required: false },
      { name: 'ReactJS', required: true },
      { name: 'Node', required: false },
      { name: 'COBOL', required: true },
      { name: '  COBOL ', required: false },
      { name: ' ', required: true },
    ]);

    expect(result.skills).toEqual([
      { slug: 'react', required: true },
      { slug: 'nodejs', required: false },
    ]);
    expect(result.unmapped).toEqual(['COBOL']);
  });
});

describe('SkillCatalog validation', () => {
  it('rejects an alias shared by two skills', () => {
    expect(() =>
      SkillCatalog.fromJson([
        { slug: 'java', name: 'Java', category: 'backend', aliases: ['jvm'] },
        { slug: 'kotlin', name: 'Kotlin', category: 'backend', aliases: ['JVM'] },
      ]),
    ).toThrow('maps to both');
  });

  it('loads the real catalog without conflicts', () => {
    const real = SkillCatalog.fromJson(catalogJson);

    expect(real.entries.length).toBeGreaterThan(100);
    expect(real.resolve('Spring Boot')).toBe('spring');
    expect(real.resolve('.NET Core')).toBe('dotnet');
    expect(real.resolve('PostgreSQL')).toBe('postgresql');
  });
});
