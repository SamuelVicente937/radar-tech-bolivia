import { CSV_COLUMNS, type CsvColumn, formatCsv } from '@radar/scrapers';

/**
 * Synthetic demo jobs for the public seed (docs/adr/0006-demo-seed.md). Companies and
 * offers are invented; urls point to example.com so nobody mistakes them for real postings.
 * Text is in Spanish because the pipeline is tuned for Bolivian postings.
 */
export const DEMO_URL_PREFIX = 'https://example.com/radar-demo/empleos/';

export type DemoJob = Record<CsvColumn, string>;

export interface DemoJobsOptions {
  count: number;
  seed: number;
  /** Latest publication date; jobs spread over the 90 days before it. */
  referenceDate: Date;
}

interface RoleTemplate {
  titles: readonly string[];
  area: string;
  tasks: readonly string[];
  /** Pools of interchangeable skills: one is picked from each pool. */
  required: readonly (readonly string[])[];
  niceToHave: readonly string[];
}

const ROLES: readonly RoleTemplate[] = [
  {
    titles: ['Desarrollador Frontend', 'Frontend Developer', 'Ingeniero Frontend'],
    area: 'producto digital',
    tasks: ['construir interfaces web accesibles', 'integrar APIs REST', 'cuidar el rendimiento'],
    required: [
      ['React', 'Angular', 'Vue'],
      ['TypeScript', 'JavaScript'],
      ['CSS', 'Tailwind CSS'],
    ],
    niceToHave: ['Next.js', 'Testing', 'Figma', 'Git'],
  },
  {
    titles: ['Desarrollador Backend', 'Backend Developer', 'Ingeniero de Software Backend'],
    area: 'plataforma',
    tasks: ['diseñar APIs REST', 'modelar bases de datos', 'mantener microservicios'],
    required: [
      ['Node.js', 'Java', 'Python', 'C#', 'Go', 'PHP'],
      ['PostgreSQL', 'MySQL', 'SQL Server', 'MongoDB'],
      ['REST APIs', 'Microservices'],
    ],
    niceToHave: ['Docker', 'Redis', 'Kafka', 'AWS', 'Git'],
  },
  {
    titles: ['Desarrollador Full Stack', 'Full Stack Developer', 'Ingeniero Full Stack'],
    area: 'producto',
    tasks: [
      'desarrollar funcionalidades de punta a punta',
      'escribir pruebas',
      'desplegar a producción',
    ],
    required: [
      ['React', 'Angular', 'Vue'],
      ['Node.js', 'NestJS', 'Django', 'Laravel', 'Spring Boot'],
      ['PostgreSQL', 'MySQL', 'MongoDB'],
    ],
    niceToHave: ['TypeScript', 'Docker', 'CI/CD', 'Git', 'AWS'],
  },
  {
    titles: ['Desarrollador Mobile', 'Desarrollador de Apps Móviles', 'Mobile Developer'],
    area: 'aplicaciones móviles',
    tasks: [
      'publicar apps en tiendas',
      'integrar pagos y notificaciones',
      'optimizar la experiencia offline',
    ],
    required: [['Flutter', 'React Native', 'Kotlin', 'Swift'], ['REST APIs'], ['Git']],
    niceToHave: ['Firebase', 'Android', 'iOS', 'Testing'],
  },
  {
    titles: ['Ingeniero DevOps', 'DevOps Engineer', 'Ingeniero de Plataforma'],
    area: 'infraestructura',
    tasks: ['automatizar despliegues', 'mantener clusters', 'mejorar la observabilidad'],
    required: [
      ['AWS', 'Azure', 'Google Cloud'],
      ['Docker', 'Kubernetes'],
      ['CI/CD', 'GitHub Actions', 'GitLab CI'],
    ],
    niceToHave: ['Terraform', 'Linux', 'Observability', 'Bash'],
  },
  {
    titles: ['Analista de Datos', 'Data Analyst', 'Analista de BI'],
    area: 'inteligencia de negocios',
    tasks: [
      'construir tableros',
      'analizar indicadores comerciales',
      'presentar hallazgos a gerencia',
    ],
    required: [['SQL'], ['Power BI', 'Tableau', 'Looker'], ['Excel', 'Data Analysis']],
    niceToHave: ['Python', 'Statistics', 'Google Analytics'],
  },
  {
    titles: ['Ingeniero de Datos', 'Data Engineer'],
    area: 'datos',
    tasks: [
      'construir pipelines ETL',
      'modelar el data warehouse',
      'garantizar la calidad de datos',
    ],
    required: [['Python', 'Scala'], ['SQL'], ['Apache Airflow', 'dbt', 'Apache Spark']],
    niceToHave: ['BigQuery', 'Snowflake', 'AWS', 'Docker'],
  },
  {
    titles: ['Científico de Datos', 'Data Scientist', 'Ingeniero de Machine Learning'],
    area: 'analítica avanzada',
    tasks: ['entrenar modelos predictivos', 'evaluar experimentos', 'llevar modelos a producción'],
    required: [
      ['Python'],
      ['Machine Learning'],
      ['pandas', 'scikit-learn', 'PyTorch', 'TensorFlow'],
    ],
    niceToHave: ['SQL', 'MLOps', 'LLMs', 'Statistics'],
  },
  {
    titles: ['Ingeniero de IA', 'Desarrollador de Soluciones con IA'],
    area: 'inteligencia artificial',
    tasks: ['integrar LLMs en productos', 'construir flujos RAG', 'medir la calidad de respuestas'],
    required: [['Python', 'TypeScript'], ['LLMs'], ['LangChain', 'OpenAI API', 'NLP']],
    niceToHave: ['Docker', 'PostgreSQL', 'MLOps', 'FastAPI'],
  },
  {
    titles: ['QA Automation', 'Analista QA', 'Ingeniero de Calidad'],
    area: 'calidad de software',
    tasks: ['automatizar pruebas end-to-end', 'definir casos de prueba', 'reportar defectos'],
    required: [
      ['QA', 'Testing'],
      ['Cypress', 'Playwright', 'Selenium'],
      ['JavaScript', 'Java', 'Python'],
    ],
    niceToHave: ['Jira', 'CI/CD', 'Agile', 'Git'],
  },
  {
    titles: ['Diseñador UX/UI', 'Product Designer'],
    area: 'diseño de producto',
    tasks: [
      'diseñar flujos y prototipos',
      'realizar pruebas con usuarios',
      'mantener el design system',
    ],
    required: [['Figma'], ['UX/UI Design'], ['Communication']],
    niceToHave: ['HTML', 'CSS', 'Agile'],
  },
  {
    titles: ['Desarrollador WordPress', 'Desarrollador Web PHP'],
    area: 'sitios web',
    tasks: ['mantener sitios corporativos', 'desarrollar plugins', 'mejorar el SEO técnico'],
    required: [['WordPress', 'PHP', 'Laravel'], ['MySQL'], ['HTML', 'CSS', 'JavaScript']],
    niceToHave: ['SEO', 'Git', 'Linux'],
  },
  {
    titles: ['Administrador de Bases de Datos', 'DBA'],
    area: 'bases de datos',
    tasks: ['optimizar consultas', 'administrar respaldos', 'asegurar la alta disponibilidad'],
    required: [['PostgreSQL', 'Oracle Database', 'SQL Server', 'MySQL'], ['SQL'], ['Linux']],
    niceToHave: ['Bash', 'AWS', 'Security'],
  },
  {
    titles: ['Analista de Seguridad Informática', 'Especialista en Ciberseguridad'],
    area: 'seguridad',
    tasks: ['monitorear incidentes', 'auditar configuraciones', 'capacitar a los equipos'],
    required: [['Security'], ['Linux'], ['Azure', 'AWS']],
    niceToHave: ['Bash', 'Python', 'English'],
  },
  {
    titles: ['Soporte de Sistemas', 'Técnico de Soporte TI', 'Administrador de Sistemas'],
    area: 'tecnologías de la información',
    tasks: [
      'atender a usuarios internos',
      'administrar servidores',
      'gestionar inventario de equipos',
    ],
    required: [['Linux'], ['Bash', 'SQL'], ['Problem Solving', 'Communication']],
    niceToHave: ['Docker', 'Azure', 'Teamwork'],
  },
  {
    titles: ['Scrum Master', 'Project Manager TI', 'Product Owner'],
    area: 'gestión de proyectos',
    tasks: ['facilitar ceremonias ágiles', 'priorizar el backlog', 'coordinar con negocio'],
    required: [['Agile'], ['Jira'], ['Leadership', 'Communication']],
    niceToHave: ['English', 'Data Analysis', 'Teamwork'],
  },
  {
    titles: ['Consultor SAP', 'Analista Funcional ERP', 'Consultor Salesforce'],
    area: 'sistemas empresariales',
    tasks: ['parametrizar módulos', 'levantar requerimientos', 'capacitar usuarios clave'],
    required: [['SAP', 'Salesforce'], ['SQL'], ['Communication']],
    niceToHave: ['Excel', 'English', 'CRM'],
  },
  {
    titles: ['Especialista en Marketing Digital', 'Analista de Growth'],
    area: 'marketing digital',
    tasks: ['gestionar campañas pagadas', 'medir conversiones', 'optimizar el SEO'],
    required: [['Digital Advertising', 'Social Media'], ['Google Analytics'], ['SEO']],
    niceToHave: ['HubSpot', 'A/B Testing', 'Excel'],
  },
];

const LEVELS = [
  { prefix: 'Pasante', years: 0, weight: 2, internship: true },
  { prefix: 'Junior', years: 1, weight: 5, internship: false },
  { prefix: 'Semi Senior', years: 3, weight: 6, internship: false },
  { prefix: 'Senior', years: 5, weight: 5, internship: false },
  { prefix: 'Líder Técnico', years: 7, weight: 1, internship: false },
] as const;

const CITIES = [
  { name: 'La Paz', weight: 9 },
  { name: 'Santa Cruz', weight: 10 },
  { name: 'Cochabamba', weight: 7 },
  { name: 'El Alto', weight: 2 },
  { name: 'Sucre', weight: 2 },
  { name: 'Tarija', weight: 2 },
  { name: 'Oruro', weight: 1 },
  { name: 'Potosí', weight: 1 },
] as const;

const MODALITY = { ONSITE: 'presencial', HYBRID: 'híbrida', REMOTE: 'remota' } as const;
type ModalityLabel = (typeof MODALITY)[keyof typeof MODALITY];

const MODALITIES: readonly { label: ModalityLabel; weight: number }[] = [
  { label: MODALITY.ONSITE, weight: 5 },
  { label: MODALITY.HYBRID, weight: 3 },
  { label: MODALITY.REMOTE, weight: 3 },
];

/** Invented names: none of them is meant to be a real company. */
const COMPANY_PREFIXES = [
  'Illimani',
  'Sajama',
  'Pampa',
  'Chiquitano',
  'Tunari',
  'Yungas',
  'Aguayo',
  'Kantuta',
  'Patujú',
  'Salar',
  'Mojeño',
  'Charango',
  'Totora',
  'Achachila',
  'Puna',
  'Ceibo',
] as const;
const COMPANY_SUFFIXES = [
  'Labs',
  'Software',
  'Data',
  'Digital',
  'Tech',
  'Sistemas',
  'Soluciones',
  'Cloud',
] as const;
const SECTORS = [
  'banca',
  'retail',
  'logística',
  'salud',
  'educación',
  'telecomunicaciones',
  'agroindustria',
  'seguros',
  'fintech',
  'energía',
] as const;

/** Monthly BOB ranges per level, used for the ~half of offers that state a salary. */
const SALARY_BY_YEARS: Record<number, readonly [number, number]> = {
  0: [1500, 2500],
  1: [4000, 6500],
  3: [7000, 11000],
  5: [11000, 17000],
  7: [16000, 24000],
};

/** mulberry32: tiny seeded PRNG so the same seed always yields the same file. */
function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function pick<T>(random: () => number, items: readonly T[]): T {
  return items[Math.floor(random() * items.length)] as T;
}

function pickWeighted<T extends { weight: number }>(random: () => number, items: readonly T[]): T {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  let roll = random() * total;
  for (const item of items) {
    roll -= item.weight;
    if (roll < 0) return item;
  }
  return items[items.length - 1] as T;
}

function sample<T>(random: () => number, items: readonly T[], max: number): T[] {
  const pool = [...items];
  const out: T[] = [];
  while (out.length < max && pool.length > 0) {
    out.push(pool.splice(Math.floor(random() * pool.length), 1)[0] as T);
  }
  return out;
}

function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function companies(random: () => number): string[] {
  const names = new Set<string>();
  while (names.size < 40)
    names.add(`${pick(random, COMPANY_PREFIXES)} ${pick(random, COMPANY_SUFFIXES)}`);
  return [...names];
}

export function generateDemoJobs(options: DemoJobsOptions): DemoJob[] {
  const random = createRandom(options.seed);
  const companyNames = companies(random);
  const sectorOf = new Map(companyNames.map((name) => [name, pick(random, SECTORS)]));

  return Array.from({ length: options.count }, (_, index) => {
    const role = pick(random, ROLES);
    const level = pickWeighted(random, LEVELS);
    const modality = pickWeighted(random, MODALITIES).label;
    const city = modality === MODALITY.REMOTE ? '' : pickWeighted(random, CITIES).name;
    const company = pick(random, companyNames);
    const sector = sectorOf.get(company) ?? 'tecnología';
    const baseTitle = pick(random, role.titles);
    const title = `${level.prefix} ${baseTitle}`;
    const required = role.required.map((pool) => pick(random, pool));
    const niceToHave = sample(
      random,
      role.niceToHave.filter((s) => !required.includes(s)),
      2,
    );
    const daysAgo = Math.floor(random() * 90);
    const publishedAt = new Date(options.referenceDate.getTime() - daysAgo * 86_400_000);
    const salaryRange = SALARY_BY_YEARS[level.years];
    const showsSalary = random() < 0.5 && salaryRange !== undefined;

    const experience = level.internship
      ? 'Estudiantes de los últimos semestres de Ingeniería de Sistemas, Informática o afines.'
      : `Al menos ${level.years} ${level.years === 1 ? 'año' : 'años'} de experiencia en un rol similar.`;
    const location =
      modality === MODALITY.REMOTE
        ? 'Trabajo remoto desde cualquier ciudad de Bolivia.'
        : `Modalidad ${modality} en ${city}.`;
    const description = [
      `${company} es una empresa de ${sector} que busca ${level.internship ? 'un pasante' : 'una persona'} para su equipo de ${role.area}.`,
      `Responsabilidades: ${role.tasks.join('; ')}.`,
      `Requisitos: ${experience} Experiencia con ${required.join(', ')}.`,
      niceToHave.length > 0 ? `Deseable: ${niceToHave.join(', ')}.` : '',
      location,
      level.internship
        ? 'Pasantía de 6 meses con posibilidad de contratación.'
        : 'Contrato a tiempo completo.',
      showsSalary
        ? `Salario: Bs ${salaryRange[0]} a Bs ${salaryRange[1]} mensuales.`
        : 'Salario a convenir.',
    ]
      .filter(Boolean)
      .join('\n');

    return {
      title,
      company,
      city,
      url: `${DEMO_URL_PREFIX}${String(index + 1).padStart(3, '0')}-${slugify(title)}`,
      description,
      published_at: publishedAt.toISOString().slice(0, 10),
    };
  });
}

/** CSV in the spec §5.2 format, ready for `bun run scrape --source=csv --file=...`. */
export function demoJobsCsv(jobs: readonly DemoJob[]): string {
  return formatCsv([[...CSV_COLUMNS], ...jobs.map((job) => CSV_COLUMNS.map((c) => job[c]))]);
}
