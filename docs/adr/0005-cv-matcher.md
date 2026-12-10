# ADR 0005: CV matcher

- Status: accepted
- Date: 2026-12-10

## Context

Phase 6 adds `POST /match` and the Match page (spec §8.1). The spec fixes the pipeline (PDF text → LLM skills normalized with the catalog → embedding → 20 nearest jobs) and the score, `0.6 × vector similarity + 0.4 × (matched skills / required skills)`. It leaves open the input format, the edge cases of the score, and what the CV embedding should contain.

## Decisions

### Input and privacy

- One endpoint, two inputs: a PDF in the multipart field `file` (at most 5 MB) or plain text in `text` (50 to 50,000 characters). It answers `200`: it computes a result and creates nothing.
- The PDF text is read in memory with `pdf-parse` v2. A file that is not a PDF returns `415`, a PDF without a text layer (a scan) returns `422`, and a file over the limit returns `413`.
- The CV is never stored or logged. The log line `cv matched` keeps only the source, the duration and the counts.
- LLM and embedding failures return `503` with a generic message, so provider errors do not leak.

### Same embedding shape as the jobs

- The LLM extracts `role`, `summary` and `skills` from the CV (`ExtractedCv`, with the same schema-constrained output and one corrective retry as job extraction).
- The CV is embedded as `role\nsummary\nSkills: …`, the same shape as the job embeddings (`title\nsummary\nSkills: …`). This makes the two kinds of vectors comparable, and the CV's contact details and dates stay out of the vector.

### Score edge cases

- The denominator is the job's required skills. A job with no required skills is measured against all its skills, and a job with no skills at all gets coverage 0.
- Ties are broken by similarity, then by id, so the order is stable.
- "Te faltan" lists every job skill the CV lacks, required ones first. "Lo que más te conviene aprender" counts only the missing skills that lower coverage, across the 20 results, and keeps the top 10.
- Duplicates (`duplicateOfId`) are excluded, as in the other lists.

### Catalog without the database

`SkillsService` syncs the catalog into the `Skill` table when the app starts. The matcher only needs the parsed JSON, so the catalog moved into its own `SkillCatalogModule`. If the API imported `SkillsModule`, it could not start while the database was down, and `/health` could no longer report `503`.

## Measurements

On an RTX 5060 Ti with `qwen3.5:9b` and `qwen3-embedding:0.6b`, a one-page PDF CV takes 2.4 to 3.6 s once the models are loaded. The first request after Ollama unloads the model (5 minutes idle by default) took about 18 s, most of it loading the model into the GPU.
