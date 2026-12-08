import { ExtractedJob } from '@radar/shared';
import { z } from 'zod';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/**
 * JSON Schema for Ollama's constrained decoding. The summary maxLength is dropped on purpose:
 * the grammar would cut the text mid-word. The prompt asks for ~200 chars and Zod enforces the
 * hard limit afterwards.
 */
export function extractionJsonSchema(): Record<string, unknown> {
  const schema = z.toJSONSchema(ExtractedJob) as Record<string, unknown> & {
    properties: Record<string, Record<string, unknown>>;
  };
  const summary = { ...schema.properties.summary };
  delete summary.maxLength;
  return { ...schema, properties: { ...schema.properties, summary } };
}

export const EXTRACTION_SYSTEM_PROMPT = `You extract structured data from job postings for a Bolivian tech job market radar.
Answer only with JSON that matches the schema. Use only facts stated in the posting; use null when a value is not stated.

Rules:
- title: the job title as written.
- company: the hiring company, or null.
- city: the Bolivian city of the job (La Paz, El Alto, Santa Cruz, Cochabamba, Sucre, Oruro, Potosí, Tarija, Beni, Pando) or null. Remote jobs without a city → null.
- seniority: INTERN for internships; JUNIOR for 0-2 years or "junior"; MID for 2-4 years or "semi senior"; SENIOR for 5+ years or "senior"; LEAD only for team or technical lead roles; UNKNOWN when unclear.
- modality: REMOTE, HYBRID, ONSITE, or UNKNOWN.
- isInternship: true only for internships ("pasantía", "práctica", "internship").
- salary: only amounts stated in the posting, as numbers. currency is BOB for "Bs" or bolivianos, USD for dollars, null when no amount is stated.
- skills: concrete technologies, languages, frameworks, tools, and methods; at most 15. Use the common name ("React", "PostgreSQL", "Spring Boot"). required=false for skills listed as nice to have, desirable, "deseable", or a plus; required=true for the rest.
- summary: Spanish, one or two sentences, at most 200 characters, describing the role and its main stack. Do not copy the posting.`;

const EXAMPLE_1_POSTING = `Title: Desarrollador Backend Semi Senior
Company: Banco Andino
Location: La Paz, Bolivia (híbrido, 3 días en oficina)
Salary: Bs 9.000 - 12.000
Description: Buscamos desarrollador con 3 años de experiencia en Java y Spring Boot para construir microservicios. Requisitos: Java 17, Spring Boot, PostgreSQL, Docker. Deseable: Kubernetes y experiencia en banca.`;

const EXAMPLE_1_OUTPUT = {
  title: 'Desarrollador Backend Semi Senior',
  company: 'Banco Andino',
  city: 'La Paz',
  seniority: 'MID',
  modality: 'HYBRID',
  isInternship: false,
  salary: { min: 9000, max: 12000, currency: 'BOB' },
  skills: [
    { name: 'Java', required: true },
    { name: 'Spring Boot', required: true },
    { name: 'Microservices', required: true },
    { name: 'PostgreSQL', required: true },
    { name: 'Docker', required: true },
    { name: 'Kubernetes', required: false },
  ],
  summary:
    'Desarrollo de microservicios bancarios con Java, Spring Boot y PostgreSQL en modalidad híbrida.',
} satisfies ExtractedJob;

const EXAMPLE_2_POSTING = `Title: Pasante de Desarrollo Web
Company: not stated
Location: Remote
Description: Startup busca estudiante de últimos semestres de ingeniería de sistemas para una pasantía de 6 meses. Trabajarás con React y TypeScript en el frontend de nuestra app. Valoramos conocimientos de Git y Figma.`;

const EXAMPLE_2_OUTPUT = {
  title: 'Pasante de Desarrollo Web',
  company: null,
  city: null,
  seniority: 'INTERN',
  modality: 'REMOTE',
  isInternship: true,
  salary: { min: null, max: null, currency: null },
  skills: [
    { name: 'React', required: true },
    { name: 'TypeScript', required: true },
    { name: 'Git', required: false },
    { name: 'Figma', required: false },
  ],
  summary:
    'Pasantía remota de 6 meses desarrollando el frontend de una app con React y TypeScript.',
} satisfies ExtractedJob;

export function buildExtractionMessages(posting: string): ChatMessage[] {
  return [
    { role: 'system', content: EXTRACTION_SYSTEM_PROMPT },
    { role: 'user', content: EXAMPLE_1_POSTING },
    { role: 'assistant', content: JSON.stringify(EXAMPLE_1_OUTPUT) },
    { role: 'user', content: EXAMPLE_2_POSTING },
    { role: 'assistant', content: JSON.stringify(EXAMPLE_2_OUTPUT) },
    { role: 'user', content: posting },
  ];
}

export function buildRetryMessage(validationError: string): ChatMessage {
  return {
    role: 'user',
    content: `Your previous answer is invalid:\n${validationError}\nAnswer again with corrected JSON for the same posting.`,
  };
}
