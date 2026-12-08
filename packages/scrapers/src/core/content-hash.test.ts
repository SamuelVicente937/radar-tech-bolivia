import { describe, expect, it } from 'bun:test';
import { contentHash } from './content-hash';

describe('contentHash', () => {
  it('ignores object key order, including nested objects', () => {
    const a = { title: 'Dev', company: { name: 'Acme', id: 1 }, tags: ['ts', 'react'] };
    const b = { tags: ['ts', 'react'], company: { id: 1, name: 'Acme' }, title: 'Dev' };

    expect(contentHash(a)).toBe(contentHash(b));
  });

  it('changes when content changes', () => {
    expect(contentHash({ title: 'Dev' })).not.toBe(contentHash({ title: 'Senior Dev' }));
  });

  it('keeps array order significant', () => {
    expect(contentHash(['a', 'b'])).not.toBe(contentHash(['b', 'a']));
  });
});
