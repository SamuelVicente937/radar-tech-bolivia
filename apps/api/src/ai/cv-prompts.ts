import { SUMMARY_MAX_LENGTH } from '@radar/shared';
import { z } from 'zod';
import type { ChatMessage } from './prompts';

/** What the LLM extracts from a CV: enough to embed it like a job (role + summary + skills). */
export const ExtractedCv = z.object({
  role: z.string(),
  summary: z.string().max(SUMMARY_MAX_LENGTH),
  skills: z.array(z.string()),
});

export type ExtractedCv = z.infer<typeof ExtractedCv>;

/** JSON Schema for Ollama's constrained decoding; summary maxLength dropped as in prompts.ts. */
export function cvExtractionJsonSchema(): Record<string, unknown> {
  const schema = z.toJSONSchema(ExtractedCv) as Record<string, unknown> & {
    properties: Record<string, Record<string, unknown>>;
  };
  const summary = { ...schema.properties.summary };
  delete summary.maxLength;
  return { ...schema, properties: { ...schema.properties, summary } };
}

export const CV_EXTRACTION_SYSTEM_PROMPT = `You read a CV (résumé) to match it with tech job postings in Bolivia.
Answer only with JSON that matches the schema. Use only facts stated in the CV.

Rules:
- role: the main role the person works in or is aiming for, as a short job title in Spanish ("Desarrollador Backend", "Analista de Datos"). Use the most recent or most stated role.
- summary: Spanish, one or two sentences, at most 200 characters, describing the profile and its main stack. Do not copy the CV.
- skills: every concrete technology, language, framework, database, cloud service, tool, and method the person states they know or used; at most 40. Use the common name ("React", "PostgreSQL", "Spring Boot"). Do not include spoken languages, soft skills, degrees, or company names.`;

const EXAMPLE_CV = `María Quispe — La Paz, Bolivia
Ingeniera de Sistemas (UMSA, 2022).
Experiencia: 2 años como desarrolladora backend en una fintech: APIs REST con Node.js y Express, base de datos PostgreSQL, despliegues con Docker en AWS.
Proyectos: app de inventarios con React y TypeScript.
Conocimientos: Git, Jest, Scrum. Idiomas: inglés intermedio. Habilidades: trabajo en equipo.`;

const EXAMPLE_OUTPUT = {
  role: 'Desarrolladora Backend',
  summary:
    'Desarrolladora backend con 2 años en fintech construyendo APIs con Node.js, Express y PostgreSQL sobre AWS.',
  skills: [
    'Node.js',
    'Express',
    'REST APIs',
    'PostgreSQL',
    'Docker',
    'AWS',
    'React',
    'TypeScript',
    'Git',
    'Jest',
    'Scrum',
  ],
} satisfies ExtractedCv;

export function buildCvExtractionMessages(cvText: string): ChatMessage[] {
  return [
    { role: 'system', content: CV_EXTRACTION_SYSTEM_PROMPT },
    { role: 'user', content: EXAMPLE_CV },
    { role: 'assistant', content: JSON.stringify(EXAMPLE_OUTPUT) },
    { role: 'user', content: cvText },
  ];
}
