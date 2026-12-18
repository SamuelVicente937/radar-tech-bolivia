# ADR 0006: CSV import and a synthetic demo seed (TopTrabajos dropped)

- Status: accepted
- Date: 2026-12-18

## Context

Phase 7 asked for a second source (TopTrabajos), the manual CSV import (spec §5.2), and a processed seed of about 300 jobs, so that anyone who clones the repo can see the dashboard without Ollama (spec §11).

Two constraints shaped this phase:

- **TopTrabajos terms of use.** Its robots.txt allows `/empleos`. Its [terms](https://www.toptrabajos.com/blog/terminos-del-servicio/), however, forbid using the site "para … rastreo automatizado no autorizado" (section 9), and they forbid copying or exploiting any part of the service "sin el expreso permiso por escrito" (section 1). Spec §2 says: "Si un sitio lo prohíbe → no se scrapea." Its Bolivia listing also showed only 26 active offers, many of them remote jobs from other countries with no city.
- **Get on Board terms** (ADR 0002). Data must be shown unchanged and refreshed at least every 24 hours. A static seed of Get on Board jobs in a public repository breaks that rule. Spec §2 also forbids republishing full descriptions.

## Decisions

### No TopTrabajos adapter

- The `toptrabajos` source name was removed. `bun run scrape --source=toptrabajos` now fails, and the error message lists the valid sources.
- To add it later, first get written permission (soporte@toptrabajos.com). It would then be one more `SourceAdapter`.

### CSV import

- Run `bun run scrape --source=csv --file=<path>`. Relative paths start at the repository root.
- The columns are `title,company,city,url,description,published_at`, in any order. The parser follows RFC 4180, so quoted fields can hold commas, newlines and `""`. A UTF-8 BOM and blank lines are ignored.
- Every row is validated before anything is stored. A missing title, a non-http(s) URL, an invalid date, a wrong column count or a repeated URL rejects the whole file, and the error names the line.
- The URL is the identity of a row (`externalId` = first 32 hex characters of its sha256). Re-importing an edited file updates the same raw job and re-queues only the rows that changed.
- Rows go through the same ingestion, queue and LLM pipeline as scraped jobs. `published_at` becomes the `publishedAt` hint.

### The seed is synthetic demo data processed by the real pipeline

- `bun run seed:demo-csv` writes `data/seed/demo-jobs.csv`. It holds 300 deterministic jobs: invented companies, Bolivian cities, roles built on the skills catalog, and URLs under `https://example.com/radar-demo/`. The fixed seed (2027) and reference date make the file reproducible.
- To build the seed, that CSV was imported and processed with Ollama (`qwen3.5:9b`, `qwen3-embedding:0.6b`) in a separate database. Then `bun run seed:export` wrote `data/seed/jobs.seed.json`.
- The seed holds only processed fields: title, company, city, seniority, modality, salary, AI summary, skills and the embedding (rounded to 6 decimals). It holds no description. Each job sits on one line, so diffs stay readable. `seed:export` exports the `csv` source by default, so Get on Board jobs are not published by accident.
- `bun run seed` loads the file in one transaction. It syncs the skills catalog, then upserts the raw job (`DONE`), company, job, skills, embedding and duplicate links. It needs no LLM, and running it twice changes nothing. An unknown skill or an invalid file rejects the whole load.
- `GET /jobs/:id` now returns `source`. The web keeps the "Ver la oferta original en Get on Board" attribution for Get on Board jobs and uses a neutral label for the rest. With `VITE_DEMO_MODE=true`, the banner says the data is not real and the footer no longer credits Get on Board.

## Consequences

- A fresh clone runs `docker compose up -d db`, `bun run db:deploy` and `bun run seed`, and then the dashboard works without GPU, Ollama or scraping.
- Demo numbers describe a fictitious market, not Bolivia's. Real figures come from running the Get on Board scraper (Phase 8 cron).
- The CSV import is the legal path for sources that forbid scraping (LinkedIn, Indeed, TopTrabajos): someone copies the offers by hand and the pipeline does the rest.
