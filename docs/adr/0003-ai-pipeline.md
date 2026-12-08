# ADR 0003: AI processing pipeline

- Status: accepted
- Date: 2026-12-06

## Context

Phase 3 turns each `RawJob` into a structured `Job`. Spec §7 defines the steps: clean, extract with an LLM, normalize skills, embed, dedupe. The LLM runs locally on Ollama, on an RTX 5060 Ti (16 GB).

## Decisions

### Models

- LLM: `qwen3.5:9b` (Q4, the default tag), with `think: false` and `temperature: 0`. Embeddings: `qwen3-embedding:0.6b` (1024 dims).
- Both are configurable (`LLM_MODEL`, `EMBEDDING_MODEL`) and selected through `LLM_PROVIDER` / `EMBEDDING_PROVIDER` (`ollama` or `mock`). `OpenAiLlmProvider` is deferred: Phase 3 only requires Ollama and Mock.
- A smoke test on 5 real postings gave 5/5 schema-valid answers at about 60 tokens/s (5–8 s per posting once the model is loaded). The Q8 variant was not tried: Q4 already meets the quality bar, and Q8 roughly doubles memory and latency.

### Extraction

- Ollama's `format` receives the JSON Schema generated from the shared Zod schema (`z.toJSONSchema(ExtractedJob)`), so decoding is constrained, not just `format: "json"`.
- The `maxLength` of `summary` is removed from that JSON Schema. With it, constrained decoding cuts the summary mid-word at 280 characters. The prompt asks for at most 200 characters, and Zod still enforces 280.
- On a Zod failure the provider retries once, sending its previous answer and the validation error. A second failure throws `ExtractionError`, and the raw job ends `FAILED` with the error stored.
- The prompt has the rules and two few-shot examples (one Spanish on-site posting with salary, one internship).

### Source facts win over the LLM

Get on Board already states the title, company, seniority level, employment type, remote modality, salary range (monthly USD), and publication date. `mergeWithHints` uses these values over the LLM's guesses:

- This fixes the errors seen in the smoke test (a "Senior" assistant role, `currency: "USD"` without amounts).
- Get on Board's terms (ADR 0002) require showing its data unchanged.
- Exception: a `LEAD` the LLM reads from the text is kept over the generic "Senior" level.
- A salary currency without amounts is always dropped.

Seniority mapping: `Sin experiencia`/`Junior` → JUNIOR, `Semi Senior` → MID, `Senior`/`Expert` → SENIOR; employment type `Internship` → INTERN and `isInternship`.

### Skills

- `data/skills-catalog.json` holds the canonical skills (slug, name, category, aliases). It is upserted into `Skill` when the worker or the CLI starts.
- Matching compares a key without case, accents, spaces, or punctuation other than `#` and `+` (`React.js` = `reactjs`). It also tries the name without a trailing version (`Java 17`) and the parenthesized part (`Amazon Web Services (AWS)`).
- Unknown skills are logged as `unmapped` and never created automatically.

### Persistence, dedupe and idempotency

- LLM and embedding calls run before the database transaction. One transaction then upserts the company and the `Job` (keyed by `rawJobId`), replaces its `JobSkill` rows, writes the embedding, runs dedupe, and marks the raw job `DONE`. Reprocessing rewrites the same rows.
- Dedupe: another job of the same company, not itself a duplicate, published within 30 days, with cosine similarity above 0.95 (`<=>` distance below 0.05) → `duplicateOfId`. Choosing only non-duplicates as originals keeps reprocessing stable.

### Processes

- `bun run worker`: consumes `process-raw-job` with `localConcurrency: 1` (one GPU) and logs metrics every 10 jobs and on shutdown.
- `bun run process [--all]`: processes the backlog inline (every non-`DONE` raw job, or all of them) and logs the average time per job and the failure rate.
- Logs are structured JSON (pino) with `source`, `jobId`, and `durationMs`.

## Consequences

- The first job after the model loads pays a cold start (about 1–2 minutes).
- `process` and `worker` can run at the same time. Work may be duplicated, but the results stay correct because the pipeline is idempotent.
- The AI summary is stored, but showing it next to Get on Board data is still subject to the ToS question noted in ADR 0002 (Phase 5).
