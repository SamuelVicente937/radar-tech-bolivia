import type { ExtractedSkill } from '@radar/shared';
import { z } from 'zod';

export const SKILL_CATEGORY = {
  FRONTEND: 'frontend',
  BACKEND: 'backend',
  DB: 'db',
  CLOUD: 'cloud',
  DATA: 'data',
  AI: 'ai',
  SOFT: 'soft',
  OTHER: 'other',
} as const;

const CatalogEntry = z.object({
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  name: z.string().min(1),
  category: z.enum(SKILL_CATEGORY),
  aliases: z.array(z.string().min(1)),
});

export type CatalogEntry = z.infer<typeof CatalogEntry>;

export interface NormalizedSkill {
  slug: string;
  required: boolean;
}

export interface NormalizedSkills {
  skills: NormalizedSkill[];
  unmapped: string[];
}

const TRAILING_VERSION = /\s+v?\d+(\.\d+)*\+?$/;
const PARENTHESIZED = /\(([^)]*)\)/g;

/** Lowercase, no accents, only letters, digits, "#" and "+": "React.js" → "reactjs", "C#" → "c#". */
export function skillKey(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9#+]/g, '');
}

/** Lookup keys to try for a raw skill name, most specific first. */
function candidateKeys(raw: string): string[] {
  const trimmed = raw.trim();
  const withoutParens = trimmed.replace(PARENTHESIZED, ' ').trim();
  const insideParens = [...trimmed.matchAll(PARENTHESIZED)].map((m) => m[1] ?? '');
  const variants = [trimmed, withoutParens, ...insideParens];
  const keys = variants.flatMap((v) => [skillKey(v), skillKey(v.replace(TRAILING_VERSION, ''))]);
  return [...new Set(keys.filter((k) => k.length > 0))];
}

/** Canonical skills with their aliases (data/skills-catalog.json). Maps free-text names to slugs. */
export class SkillCatalog {
  private readonly bySlug: Map<string, CatalogEntry>;
  private readonly byKey: Map<string, string>;

  private constructor(readonly entries: readonly CatalogEntry[]) {
    this.bySlug = new Map();
    this.byKey = new Map();
    for (const entry of entries) {
      if (this.bySlug.has(entry.slug)) throw new Error(`Duplicate skill slug "${entry.slug}".`);
      this.bySlug.set(entry.slug, entry);
      for (const name of [entry.slug, entry.name, ...entry.aliases]) {
        const key = skillKey(name);
        const owner = this.byKey.get(key);
        if (owner && owner !== entry.slug) {
          throw new Error(`Skill alias "${name}" maps to both "${owner}" and "${entry.slug}".`);
        }
        this.byKey.set(key, entry.slug);
      }
    }
  }

  static fromJson(data: unknown): SkillCatalog {
    return new SkillCatalog(z.array(CatalogEntry).parse(data));
  }

  get(slug: string): CatalogEntry | undefined {
    return this.bySlug.get(slug);
  }

  resolve(rawName: string): string | null {
    for (const key of candidateKeys(rawName)) {
      const slug = this.byKey.get(key);
      if (slug) return slug;
    }
    return null;
  }

  /** Maps extracted skills to slugs, one entry per slug (required wins), and reports the unknown ones. */
  normalize(extracted: readonly ExtractedSkill[]): NormalizedSkills {
    const required = new Map<string, boolean>();
    const unmapped = new Set<string>();
    for (const skill of extracted) {
      const slug = this.resolve(skill.name);
      if (!slug) {
        if (skill.name.trim()) unmapped.add(skill.name.trim());
        continue;
      }
      required.set(slug, (required.get(slug) ?? false) || skill.required);
    }
    return {
      skills: [...required].map(([slug, isRequired]) => ({ slug, required: isRequired })),
      unmapped: [...unmapped],
    };
  }
}
