# Radar Tech Bolivia — Especificación del proyecto

> Documento de contexto para el agente de código. Léelo completo antes de escribir código.
> Trabaja **por fases** (sección 12). No avances a la siguiente fase sin cumplir los criterios de aceptación de la actual.

---

## 1. Qué es

Plataforma que **recolecta ofertas de empleo tech en Bolivia**, las **procesa con IA** (extrae skills, nivel, modalidad, salario) y muestra un **dashboard de análisis** del mercado laboral tech boliviano. Incluye un **matcher de CV**: el usuario sube su CV y ve qué ofertas encajan y qué skills le faltan.

**Objetivo del proyecto:** proyecto de portafolio para pasantías. Tiene que demostrar full stack + IA aplicada + análisis de datos, con calidad "de industria" (tests, CI, Docker, deploy, buen README).

**Principio clave:** separar **código** de **datos**. Cualquiera que clone el repo debe poder levantarlo en minutos con datos de ejemplo (seed), sin GPU y sin scrapear.

---

## 2. Fuentes de datos (resultado del paso 0)

| # | Fuente | Tipo | Estado | Notas |
|---|--------|------|--------|-------|
| 1 | **Get on Board** | API pública `GET https://www.getonbrd.com/api/v0/search/jobs` | ✅ Fuente principal | Params: `query`, `country_code` (ISO **alpha-2**: `BO`; `BOL` devuelve 422), `page`, `per_page` (1–120), `lang`, `remote`, `expand`. Sin auth (confirmado en su OpenAPI). Existe sandbox `https://sandbox.getonbrd.dev`. `country_code=BO` ya devuelve las remotas abiertas a Bolivia. **Términos de uso con condiciones** → ver `docs/adr/0002-getonbrd-source.md`. |
| 2 | **TopTrabajos** (`toptrabajos.com/bo/empleos`) | Scraping HTML | ❌ Descartada | robots.txt permite `/empleos`, pero sus términos prohíben el "rastreo automatizado no autorizado" y copiar el servicio sin permiso escrito. Solo vía importación CSV. Ver `docs/adr/0006-demo-seed.md`. |
| 3 | **Computrabajo Bolivia** (`bo.computrabajo.com`) | Scraping HTML | ⚠️ Pendiente | No se pudo leer su robots.txt. **No scrapear hasta revisarlo manualmente** junto con sus términos. |
| 4 | LinkedIn / Jooble / Indeed | — | ❌ No scrapear | Prohíben scraping. Solo vía **importación manual CSV** (ver 5.4). |
| 5 | Convocatorias de pasantías (AGETIC, GIZ, bancos, universidades) | PDFs / manual | 🔜 Fase posterior | Importación manual; útil para una sección "Pasantías". |

### Reglas de scraping (obligatorias)
- Respetar robots.txt y términos de uso de cada sitio. Si un sitio lo prohíbe → no se scrapea.
- Rate limit: **máx. 1 request cada 2–3 s** por dominio, con jitter.
- User-Agent identificable: `RadarTechBolivia/0.1 (+https://github.com/<usuario>/radar-tech-bolivia)`.
- Guardar el **HTML/JSON crudo** (tabla `raw_jobs`) para reprocesar sin volver a pedir.
- Deduplicar por `source + external_id` y por hash del contenido.
- En la UI pública mostrar **estadísticas agregadas + título + link a la oferta original**. No republicar descripciones completas.

---

## 3. Stack

| Capa | Tecnología |
|------|-----------|
| Runtime | **Bun** |
| Backend | **NestJS** (TypeScript) |
| ORM | **Prisma** |
| Base de datos | **PostgreSQL 16 + pgvector** |
| Cola de trabajos | **pg-boss** (usa Postgres; evita meter Redis) |
| IA local | **Ollama**: LLM `qwen3.5:9b` (corre completo en la RTX 5060 Ti de 16 GB junto al modelo de embeddings; probar también la variante Q8), configurable, con thinking desactivado + embeddings `qwen3-embedding:0.6b` (1024 dims) |
| IA remota (opcional) | OpenAI / Groq vía la misma interfaz |
| Validación | **Zod** (salidas del LLM, DTOs compartidos) |
| Scraping | `fetch` + **Cheerio** (sin navegador headless salvo que sea imprescindible) |
| Frontend | **React + Vite + TypeScript + Tailwind** |
| Gráficas | **Recharts** |
| Data fetching | **TanStack Query** |
| Tests | `bun test` (unit) + Supertest (e2e de API) |
| Infra local | **Docker Compose** |
| CI | **GitHub Actions** |
| Deploy | API + worker + DB en VPS o Railway; frontend en Vercel |

---

## 4. Arquitectura

```
                ┌──────────────┐
  cron diario → │   Scrapers   │  (getonbrd, csv-import)  
                └──────┬───────┘
                       │ guarda crudo
                       ▼
                ┌──────────────┐      encola       ┌──────────────────┐
                │  raw_jobs    │ ───────────────▶  │  pg-boss queue   │
                └──────────────┘                   └────────┬─────────┘
                                                            ▼
                                              ┌──────────────────────────┐
                                              │  Worker de IA            │
                                              │  1. limpiar texto        │
                                              │  2. LLM → JSON (Zod)     │
                                              │  3. normalizar skills    │
                                              │  4. embedding            │
                                              │  5. dedupe semántico     │
                                              └────────────┬─────────────┘
                                                           ▼
                                              ┌──────────────────────────┐
                                              │ Postgres + pgvector      │
                                              │ jobs, skills, companies  │
                                              └────────────┬─────────────┘
                                                           ▼
                                              ┌──────────────────────────┐
                                              │ API NestJS (REST)        │
                                              │ /jobs /stats /match      │
                                              └────────────┬─────────────┘
                                                           ▼
                                              ┌──────────────────────────┐
                                              │ React dashboard          │
                                              └──────────────────────────┘
```

**Procesos:**
- `api` → sirve REST.
- `worker` → consume la cola (procesamiento IA). Mismo código NestJS, otro entrypoint.
- `scraper` → CLI / cron que alimenta `raw_jobs` y encola.

---

## 5. Estructura del repo (monorepo con Bun workspaces)

```
radar-tech-bolivia/
├─ apps/
│  ├─ api/                    # NestJS
│  │  ├─ src/
│  │  │  ├─ main.ts           # entrypoint API
│  │  │  ├─ worker.ts         # entrypoint worker
│  │  │  ├─ jobs/             # módulo ofertas (listar, filtrar, detalle, similares)
│  │  │  ├─ stats/            # módulo estadísticas
│  │  │  ├─ match/            # módulo matcher de CV
│  │  │  ├─ ai/               # LlmProvider, EmbeddingProvider, prompts
│  │  │  ├─ processing/       # pipeline (handlers de la cola)
│  │  │  ├─ skills/           # normalización y catálogo de skills
│  │  │  └─ prisma/
│  │  ├─ prisma/
│  │  │  ├─ schema.prisma
│  │  │  └─ migrations/
│  │  └─ test/
│  └─ web/                    # React + Vite
│     └─ src/
│        ├─ pages/            # Dashboard, Jobs, JobDetail, Match, About
│        ├─ components/
│        ├─ charts/
│        └─ lib/api.ts
├─ packages/
│  ├─ scrapers/               # un adaptador por fuente
│  │  ├─ src/sources/getonbrd.ts
│  │  ├─ src/sources/csv-import.ts
│  │  └─ src/core/            # rate limiter, http client, robots check
│  └─ shared/                 # tipos y schemas Zod compartidos
├─ data/
│  ├─ seed/jobs.seed.json     # ~300 ofertas YA procesadas (para demo)
│  ├─ seed/demo-jobs.csv      # ofertas sintéticas de origen del seed (ADR 0006)
│  └─ skills-catalog.json     # catálogo canónico de skills + alias
├─ docker-compose.yml
├─ .env.example
├─ .github/workflows/ci.yml
└─ README.md
```

### 5.1 Contrato de un scraper
```ts
export interface SourceAdapter {
  name: 'getonbrd' | 'csv';
  fetchListings(opts: { since?: Date; maxPages?: number }): AsyncIterable<RawJobInput>;
}

export interface RawJobInput {
  source: string;
  externalId: string;
  url: string;
  payload: unknown;       // JSON o HTML crudo
  fetchedAt: Date;
}
```

### 5.2 Importación CSV manual
Columnas: `title,company,city,url,description,published_at`. Pasa por el mismo pipeline.

---

## 6. Modelo de datos (Prisma)

```prisma
generator client {
  provider        = "prisma-client-js"
  previewFeatures = ["postgresqlExtensions"]
}

datasource db {
  provider   = "postgresql"
  url        = env("DATABASE_URL")
  extensions = [vector]
}

enum Seniority { INTERN JUNIOR MID SENIOR LEAD UNKNOWN }
enum Modality  { ONSITE HYBRID REMOTE UNKNOWN }
enum ProcStatus { PENDING PROCESSING DONE FAILED }

model RawJob {
  id          String     @id @default(cuid())
  source      String
  externalId  String
  url         String
  payload     Json
  contentHash String
  status      ProcStatus @default(PENDING)
  error       String?
  fetchedAt   DateTime
  job         Job?
  @@unique([source, externalId])
  @@index([status])
}

model Company {
  id     String @id @default(cuid())
  name   String @unique
  jobs   Job[]
}

model Job {
  id            String     @id @default(cuid())
  rawJobId      String     @unique
  rawJob        RawJob     @relation(fields: [rawJobId], references: [id])
  title         String
  companyId     String?
  company       Company?   @relation(fields: [companyId], references: [id])
  city          String?    // "La Paz" | "Santa Cruz" | "Cochabamba" | ... | null
  country       String     @default("BO")
  seniority     Seniority  @default(UNKNOWN)
  modality      Modality   @default(UNKNOWN)
  isInternship  Boolean    @default(false)
  salaryMin     Int?
  salaryMax     Int?
  salaryCurrency String?   // "BOB" | "USD"
  summary       String?    // resumen corto generado por IA (no la descripción original)
  url           String
  publishedAt   DateTime?
  embedding     Unsupported("vector(1024)")?
  duplicateOfId String?
  skills        JobSkill[]
  createdAt     DateTime   @default(now())
  @@index([publishedAt])
  @@index([city])
}

model Skill {
  id       String     @id @default(cuid())
  slug     String     @unique   // "react", "nestjs", "postgresql"
  name     String               // "React"
  category String               // "frontend" | "backend" | "db" | "cloud" | "data" | "ai" | "soft" | "other"
  aliases  String[]
  jobs     JobSkill[]
}

model JobSkill {
  jobId    String
  skillId  String
  required Boolean @default(true)  // requerido vs deseable
  job      Job   @relation(fields: [jobId], references: [id], onDelete: Cascade)
  skill    Skill @relation(fields: [skillId], references: [id])
  @@id([jobId, skillId])
}
```

- Índice vectorial (migración SQL manual): `CREATE INDEX ON "Job" USING hnsw (embedding vector_cosine_ops);`
- Consultas con vectores → `prisma.$queryRaw`.

---

## 7. Pipeline de IA

### 7.1 Interfaces (provider configurable)
```ts
export interface LlmProvider {
  extractJob(text: string): Promise<ExtractedJob>;   // salida validada con Zod
}
export interface EmbeddingProvider {
  embed(text: string): Promise<number[]>;           // 1024 dims
}
```
Implementaciones: `OllamaLlmProvider`, `OpenAiLlmProvider`, y `MockLlmProvider` (para tests y para correr sin IA).

### 7.2 Schema de extracción (Zod)
```ts
export const ExtractedJob = z.object({
  title: z.string(),
  company: z.string().nullable(),
  city: z.string().nullable(),
  seniority: z.enum(['INTERN','JUNIOR','MID','SENIOR','LEAD','UNKNOWN']),
  modality: z.enum(['ONSITE','HYBRID','REMOTE','UNKNOWN']),
  isInternship: z.boolean(),
  salary: z.object({
    min: z.number().nullable(),
    max: z.number().nullable(),
    currency: z.enum(['BOB','USD']).nullable(),
  }),
  skills: z.array(z.object({
    name: z.string(),
    required: z.boolean(),
  })),
  summary: z.string().max(280),
});
```

### 7.3 Pasos por oferta
1. **Limpiar**: HTML → texto plano, recortar a ~4000 tokens.
2. **Extraer**: LLM con `format` = JSON Schema generado desde el schema Zod (salida restringida de Ollama, no solo `format: json`) + prompt con el schema y 2 ejemplos few-shot. Validar con Zod; si falla, **1 reintento** pasando el error de validación; si vuelve a fallar → `FAILED` con el error guardado.
3. **Normalizar skills**: mapear contra `skills-catalog.json` (alias → slug). Ej.: `ReactJS`, `React.js` → `react`. Las que no existan se registran como `unmapped` en un log para revisarlas a mano (no crearlas automáticamente).
4. **Embedding**: de `title + summary + skills`.
5. **Dedupe semántico**: si hay otra oferta de la misma empresa con similitud coseno > 0.95 en los últimos 30 días → marcar `duplicateOfId`.
6. Marcar `RawJob.status = DONE`.

### 7.4 Requisitos
- El pipeline es **idempotente**: reprocesar una oferta no duplica datos.
- Comando para reprocesar todo: `bun run process --all`.
- Medir y loguear el tiempo promedio por oferta y la tasa de fallos (sirve para el README).

---

## 8. API (NestJS)

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/jobs` | Lista paginada. Filtros: `q`, `skill`, `city`, `seniority`, `modality`, `internship`, `from`, `to` |
| GET | `/jobs/:id` | Detalle |
| GET | `/jobs/:id/similar` | Top 5 similares (pgvector) |
| GET | `/stats/overview` | Total de ofertas, empresas y % remoto; ofertas de la última semana |
| GET | `/stats/top-skills` | Ranking de skills (filtros: `city`, `seniority`, `category`, rango de fechas) |
| GET | `/stats/trends` | Serie semanal de ofertas y de las 5 skills top |
| GET | `/stats/by-city` | Ofertas por ciudad + top skills de cada una |
| GET | `/stats/salaries` | Rangos salariales por seniority (solo ofertas con salario) |
| GET | `/stats/companies` | Empresas que más publican |
| POST | `/match` | Recibe CV (PDF o texto) → devuelve las ofertas compatibles y los skills faltantes |
| GET | `/health` | Healthcheck |

- Validación de query params con Zod o class-validator.
- Swagger en `/docs`.
- Cache in-memory (60 s) para `/stats/*`.

### 8.1 Matcher de CV
1. Extraer texto del PDF (`pdf-parse`). **No guardar el CV**: se procesa en memoria y se descarta.
2. Con el LLM, extraer los skills del CV → normalizar con el catálogo.
3. Calcular el embedding del CV → buscar las 20 ofertas más cercanas.
4. Score final = `0.6 * similitud_vectorial + 0.4 * (skills_coincidentes / skills_requeridos)`.
5. Respuesta: las ofertas ordenadas por score y, para cada una, los skills que tienes y los que te faltan; además, los skills que más faltan en general (lo que conviene aprender).

---

## 9. Frontend

**Páginas:**
- **Dashboard** (`/`): tarjetas KPI, top skills (barras), tendencias (líneas), ofertas por ciudad, % remoto/híbrido/presencial, empresas top. Filtros globales: ciudad, seniority y rango de fechas.
- **Ofertas** (`/jobs`): tabla/lista con filtros y búsqueda; badges de skills.
- **Detalle** (`/jobs/:id`): resumen IA, skills, link a la oferta original y ofertas similares.
- **Match** (`/match`): subir CV → resultados y skills faltantes.
- **Acerca de** (`/about`): cómo funciona, fuentes, metodología y limitaciones.

**UI:**
- Tailwind, modo oscuro, responsive (mobile-first).
- Estados de loading, vacío y error en todas las vistas.
- Banner "Datos de demostración" cuando corre en modo seed.

---

## 10. Variables de entorno (`.env.example`)

```env
DATABASE_URL=postgresql://radar:radar@localhost:5432/radar
PORT=3000

# IA
LLM_PROVIDER=ollama            # ollama | openai | groq | mock
LLM_MODEL=qwen3.5:9b            # GPUs de 8 GB: qwen3.5:4b
EMBEDDING_PROVIDER=ollama      # ollama | openai | mock
EMBEDDING_MODEL=qwen3-embedding:0.6b
OLLAMA_URL=http://localhost:11434
OPENAI_API_KEY=

# Scraping
SCRAPER_USER_AGENT=RadarTechBolivia/0.1 (+https://github.com/<usuario>/radar-tech-bolivia)
SCRAPER_DELAY_MS=2500

# Front
VITE_API_URL=http://localhost:3000
VITE_DEMO_MODE=false
```

---

## 11. Docker y seed

`docker-compose.yml`:
- `db`: imagen `pgvector/pgvector:pg16`.
- `api` y `worker`: mismo Dockerfile (Bun), comandos distintos.
- `web`: Vite build servido con nginx (opcional para local).
- Ollama **no** va en compose (se usa el del host vía `OLLAMA_URL`).

**Flujo de quien clona el repo:**
```bash
cp .env.example .env
docker compose up -d db
bun install
bun run db:migrate
bun run seed          # carga data/seed/jobs.seed.json (ya procesado, con embeddings)
bun run dev           # api + web
```
→ Funciona **sin GPU y sin scrapear**.

**Pipeline completo (opcional):**
```bash
bun run scrape --source=getonbrd
bun run worker        # procesa la cola con el LLM configurado
```

`seed` trae los embeddings precalculados en el JSON: no necesita LLM. El seed son ofertas **sintéticas** (empresas inventadas, URLs de `example.com`) procesadas con el pipeline real, porque los términos de Get on Board no permiten un seed estático (ver `docs/adr/0006-demo-seed.md`).

**Regenerar el seed (opcional, con Ollama):**
```bash
bun run seed:demo-csv                                        # data/seed/demo-jobs.csv
bun run scrape --source=csv --file=data/seed/demo-jobs.csv   # en una base aparte
bun run process
bun run seed:export                                          # data/seed/jobs.seed.json
```

---

## 12. Fases y criterios de aceptación

### Fase 1 — Setup base
- Monorepo con Bun workspaces, NestJS, React y `shared`.
- Docker Compose con Postgres + pgvector.
- Prisma con schema y primera migración.
- ESLint + Prettier.
- CI: install, lint, typecheck, test y build.
- ✅ `bun run dev` levanta API (`/health` OK) y web; el CI pasa en verde.

### Fase 2 — Scraper Get on Board (punta a punta mínimo)
- Adaptador `getonbrd` + rate limiter + guardado en `raw_jobs` + encolado.
- ✅ `bun run scrape --source=getonbrd` guarda ≥ 50 ofertas sin duplicados al correrlo dos veces.

### Fase 3 — Pipeline de IA
- Providers Ollama + Mock, extracción con Zod, normalización, embeddings y dedupe.
- Tests unitarios del normalizador y del parser (con Mock).
- ✅ ≥ 90 % de ofertas en `DONE`; reprocesar no duplica; métricas en el log.

### Fase 4 — API
- Endpoints de la sección 8 (menos `/match`), Swagger y tests e2e de `/jobs` y `/stats/top-skills`.
- ✅ Todos los endpoints responden con datos reales y pasan los tests.

### Fase 5 — Dashboard
- Páginas Dashboard, Ofertas y Detalle.
- ✅ Filtros funcionando; se ve bien en móvil y en desktop.

### Fase 6 — Matcher de CV
- `/match` + página Match.
- ✅ Subir un CV en PDF devuelve un ranking coherente y los skills faltantes en menos de 15 s con Ollama local.

### Fase 7 — Segunda fuente + seed
- ~~Adaptador `toptrabajos`~~ descartado por sus términos de uso (ADR 0006) + importador CSV.
- Exportar `jobs.seed.json` (~300 ofertas procesadas) + comando `seed`.
- ✅ Clonar en limpio → `seed` → dashboard funcionando sin Ollama.

### Fase 8 — Deploy y presentación
- Deploy (API + worker + DB, frontend) + cron diario del scraper.
- README: GIF, diagrama, decisiones técnicas, métricas del pipeline y limitaciones.
- Video demo de 2 min.
- ✅ Link público funcionando.

---

## 13. Convenciones

- TypeScript `strict`. Nada de `any` salvo casos justificados.
- Commits con Conventional Commits (`feat:`, `fix:`, `chore:`...).
- Una rama por fase; PR con descripción de qué se hizo.
- Logs estructurados (pino) con `source`, `jobId` y `durationMs`.
- Nunca commitear `.env` ni datos personales (CVs).
- Cada decisión técnica importante va en un ADR corto en `docs/adr/`.

---

## 14. Pendientes por verificar manualmente

- [x] Confirmar en la doc oficial de Get on Board que `/search/jobs` no requiere token, los límites de uso y si `country_code=BOL` funciona. → Sin token, sin rate limit documentado, se usa `BO` (alpha-2). Ver ADR 0002.
- [x] Leer los términos de uso de TopTrabajos. → Prohíben el "rastreo automatizado no autorizado": no se scrapea. Ver ADR 0006.
- [ ] Revisar el robots.txt y los términos de Computrabajo Bolivia antes de decidir si se incluye.
- [x] Probar qué modelo de Ollama rinde mejor en la RTX disponible (calidad del JSON vs. velocidad). → `qwen3.5:9b` (Q4): 59/59 válidas, ~5 s por oferta. Ver ADR 0003.

---

## 15. Entorno de desarrollo

- **SO:** Windows (terminal WezTerm). Usar comandos y scripts compatibles con Windows (Bun scripts en `package.json`, no bash-only).
- **GPU:** RTX 5060 Ti 16 GB → Ollama corre en el host; la app lo consume vía `OLLAMA_URL`.
- **Prerrequisitos instalados antes de la Fase 1:** Bun, Docker Desktop, Git, Ollama con:
  ```bash
  ollama pull qwen3.5:9b
  ollama pull qwen3-embedding:0.6b
  ```

## 16. Forma de trabajo con el agente

- Trabajar **una fase a la vez** (sección 12). Antes de escribir código, proponer un plan corto de archivos y esperar aprobación.
- Al cerrar una fase: lint + typecheck + tests en verde, verificar criterios de aceptación, resumir lo hecho y proponer el commit.
- No avanzar a la siguiente fase sin indicación explícita.
- Si algo de la spec es ambiguo o choca con la realidad (API distinta, librería deprecada), preguntar antes de improvisar.
