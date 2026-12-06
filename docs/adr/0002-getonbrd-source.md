# ADR 0002: Get on Board as the primary source

- Status: accepted
- Date: 2026-12-06

## Context

Get on Board exposes a public API (`https://www.getonbrd.com/api/v0/`). Its OpenAPI spec is at `https://www.getonbrd.com/doc/openapi.yaml`.
Facts checked against the spec and live requests on 2026-12-06:

- The public API needs **no API key**.
- `GET /api/v0/search/jobs` requires one of `query`, `companies`, `featured`, `remote`, `country_code` or `board_host`.
- `country_code` must be **ISO 3166-1 alpha-2**: `BO` works, while `BOL` returns `422 "Country code should be an ISO 3166-1 alpha-2 code"`. The project spec said alpha-3; it was corrected.
- `country_code=BO` returns the jobs open to Bolivia (59 on that date, all remote). `per_page` maximum is 120.
- `expand=["company"]` embeds the company in each job. `published_at` is a Unix timestamp in seconds.
- There is no server-side date filter, and no documented rate limit.

## Decision

- Query `search/jobs?country_code=BO&per_page=100&expand=["company"]` and walk every page.
- Keep our own politeness rules: one request every `SCRAPER_DELAY_MS` (default 2500 ms) ± 500 ms per host, identifiable User-Agent, retries only on 429/5xx with backoff (honoring `Retry-After`).
- Store the full job JSON in `RawJob.payload`. The content hash ignores volatile fields (`applications_count`, `response_time_in_days`, `company`), so daily counter changes do not trigger reprocessing.
- Enqueue `process-raw-job` in pg-boss with the `short` policy and `singletonKey = rawJobId`: a raw job is never queued twice.
- `RawJobInput` gains a `contentHash` field computed by each adapter, because only the source knows which fields are meaningful.

## Terms of use (Section 7.1 of the Get on Board ToS)

Using the public API means agreeing to:

> show "Get on Board" as the source and link each job to its page (`public_url`), each company profile to its company page, and each statistic to https://www.getonbrd.com, send applicants to Get on Board, show job data unchanged and refreshed at least every 24 hours, and don't use the data in a product that charges job seekers, resell it or train models with it.

## Consequences

- **Phase 5 (UI):** jobs from Get on Board must show the source, link to `public_url`, and stats must link to getonbrd.com. Showing an AI summary instead of the original text may conflict with "show job data unchanged"; decide before building the job detail page (for example, show the original title and the link, and label AI fields as derived analysis).
- **Phase 7 (seed):** a static seed of Get on Board jobs in a public repo conflicts with "refreshed at least every 24 hours". Options: seed only aggregated stats, anonymize/synthesize demo data, or ask info@getonbrd.com for an exception.
- **Phase 8:** the daily scraper cron also satisfies the 24-hour refresh requirement.
- Extracting fields with an LLM is inference, not model training, so it is allowed.
