# ADR 0004: API validation, Swagger and stats cache

- Status: accepted
- Date: 2026-12-07

## Context

Phase 4 exposes the endpoints of spec §8 (all but `/match`). The spec allows Zod or class-validator for query params, asks for Swagger at `/docs`, and for a 60-second in-memory cache on `/stats/*`. The rest of the project already validates with Zod, and the Phase 5 frontend needs the same request and response types.

## Decisions

### Zod contracts in `@radar/shared`

- Query and response schemas live in `packages/shared/src/jobs.ts` and `stats.ts`, with `z.infer` types under the same names. The frontend imports them as they are.
- `ZodValidationPipe` (`apps/api/src/common`) parses query params and returns `400` with `{ message, issues: [{ path, message }] }`.
- Dates are `YYYY-MM-DD`. `from` is inclusive at 00:00 UTC. `to` is inclusive for the caller and is parsed into the next day at 00:00 UTC, so queries use `lt`.
- `@Query` params are annotated with a type-only alias (`type JobsQueryParams = JobsQuery`). Decorator metadata emits the referenced name, and with the same-named schema value Swagger would read the Zod object as the param class and crash.

### Swagger from the same schemas

- `@nestjs/swagger` builds the document. `ApiZodQuery` and `ApiZodResponse` (`apps/api/src/docs`) convert the Zod schemas with `z.toJSONSchema(..., { target: 'openapi-3.0' })`. Query params use input mode, so params with defaults show up as optional.
- Swagger UI is at `/docs`, the raw document at `/docs-json`.
- We did not use `nestjs-zod`, which generates all of this automatically. Its compatibility with Nest 12 was not verified, and the two helpers take about 30 lines.

### Stats cache

- `TtlCacheInterceptor` caches successful `GET` responses per full URL (path and query string) for 60 s, with at most 500 entries (oldest evicted first). Each app instance has its own cache.
- We did not use `@nestjs/cache-manager`: it adds two dependencies for a single TTL map.

### Shared query rules

- Semantic duplicates (`duplicateOfId` set) are excluded from listings, similarity results and every stat. `GET /jobs/:id` still returns a duplicate, with `duplicateOfId` set.
- `/jobs` is ordered by `publishedAt` desc (nulls last). Pagination defaults to `page=1` and `pageSize=20`, with a maximum of 100.
- `/jobs/:id/similar` ranks by cosine distance (`<=>`). It excludes the job itself and the job it duplicates. A job without an embedding gets an empty list.
- `/stats/trends` returns the last 12 weeks (Monday-based, UTC) by default, filling empty weeks with 0.
- `/stats/salaries` groups by seniority and currency, because BOB and USD amounts cannot be mixed.
- Phase 5: the dashboard's global filters (`city`, `seniority`, `from`, `to`, schema `StatsFiltersQuery`) apply to `overview`, `top-skills`, `by-city` and `companies`. `trends` takes only `city` and `seniority`, since `weeks` sets its window. All of them filter through `buildJobWhere`, so a filter means the same thing on every endpoint. `overview` also returns `modality`, the number of jobs per modality.

## Consequences

- One schema change updates validation, types and docs at once.
- The cache is per process: several API replicas would each hold their own copy, which is fine for 60-second stats.
