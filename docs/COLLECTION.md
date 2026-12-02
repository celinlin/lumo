# Collection engine — operations

How Lumo collects real job offers, keeps them fresh, detects expiry, and how to run and monitor it.
Code: `server/sources/*` (connectors, HTTP, robots, detection, watchlist), `server/agents/scout.ts` (scheduler),
`server/engines/jobs.ts` (dedup, change & expiry detection), `server/routes/admin.ts` (monitoring).

## Principles

- **Real offers only.** Fictional offers exist only with `DEMO_MODE=true` (tests). Nothing is ever invented:
  a field the source doesn't state stays empty (salary, contract…).
- **Legal basis per source**: official public APIs, feeds the employer publishes on purpose, or the employer's own
  career pages read through schema.org JSON-LD with `robots.txt` respected. LinkedIn, Indeed, Welcome to the
  Jungle, JobTeaser and Apec forbid automated collection: they are listed as *gated* (partnership required) and are
  **never** scraped, including when a user pastes such a URL in the watchlist (`gated_source`).
- **Polite HTTP** (`sources/http.ts`): identified User-Agent, ≤ 2 concurrent requests and 250 ms spacing per host,
  bounded retries with exponential back-off on 429/5xx (honours `Retry-After`), conditional requests (ETag).
- **SSRF guard on every request and every redirect hop**: collectors follow redirects by hand and check each host
  resolves to public addresses only (`assertPublicUrl`). Career-site crawls only read the site's own sitemaps.

## Connectors

| id | kind | how | needs |
|---|---|---|---|
| greenhouse | official API | `boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true` (+ custom fields: contract, pay range) | — |
| lever | official API | `api.lever.co/v0/postings/{token}?mode=json` | — |
| ashby | official API | `api.ashbyhq.com/posting-api/job-board/{token}?includeCompensation=true` | — |
| smartrecruiters | official API | Posting API, list ≤ 400, details ≤ 120 / run | — |
| teamtailor | public feed | `{token}.teamtailor.com/jobs.rss` or `{custom host}/jobs.rss`, robots-checked | — |
| recruitee | public feed | `{token}.recruitee.com/api/offers/` | — |
| personio | public feed | `{token}.jobs.personio.de/xml`, robots-checked | — |
| workday | career site | public CXS endpoint of the career site, robots-checked, list ≤ 200, details ≤ 60 / run | — |
| careersite | career site | schema.org JobPosting on the employer's pages, same origin, ≤ 40 pages / run | — |
| france_travail | official API (search) | Offres d'emploi v2 | `FRANCE_TRAVAIL_CLIENT_ID`, `FRANCE_TRAVAIL_CLIENT_SECRET` |
| lba | official API (search) | La bonne alternance `/job/v1/search` (apprenticeships) | `LBA_API_KEY` |
| adzuna | official API (search) | aggregator, snippets only; employer source wins on dedup | `ADZUNA_APP_ID`, `ADZUNA_APP_KEY` |
| linkedin, indeed, wttj, jobteaser, apec, successfactors | partner | **not collected** | partnership |

Board connectors return their listing plus two flags (`sources/types.ts` → `BoardListing`):
`complete` (the array is the employer's full current listing) and `listedIds` (ids present in the listing whose
details were not fetched this run because of volume caps). Both drive expiry (below).

## Scheduler (independent of users)

`startScheduler()` runs in the API process (`WORKER_INLINE`, default) or in `npm run worker`. Every 5 minutes:

1. **Boards due** (≤ 8 per tick, 2 in parallel): due when `now − last_run ≥ SCOUT_INTERVAL_MIN × 2^failures`
   (failures capped at 4 → ×16), ±10 % jitter. Each run is recorded in `source_runs`; each offer change in
   `job_events` (`created / updated / expired / reopened / merged`).
2. **Search APIs** (France Travail, LBA, Adzuna) — only with credentials, one query per distinct set of active
   users' criteria; per-connector back-off after consecutive failures (same ×2^n rule).
3. **Offer URL verification** (expiry of offers no full listing vouches for), see below.
4. New offers are scored for active users; watchers are notified.

## Incremental sync, dedup, change detection

- Key per posting: `(source, external_id)`. Same key → refresh: `last_checked_at` updated; content hash compared
  **per source posting** (so two postings merged into one job never flip-flop) → `updated` event when the text,
  location, contract, remote, salary or apply URL changed.
- New posting → dedup against existing jobs: fingerprint (company + title + city + contract), then same company +
  same normalised title + ≥ 0.82 shingle similarity. A duplicate becomes an extra source of the job; the
  employer's own ATS stays the apply target.
- Countries are normalised to one spelling (`FR`, `France, Metropolitan`, `Paris` → `France`; `sources/geo.ts`).

## Expiry detection

- **Board with a complete listing**: an offer absent from the listing (and from `listedIds`) is `expired`
  (`job_events.kind = expired`). It re-opens automatically if it comes back.
- **Sudden empty listing** (≥ 3 active offers, 0 listed): held for one run (`warning: empty_listing_held`),
  expired only if the next run is empty too — outages and format changes shouldn't wipe a board.
- **Partial views** (career-site crawl, `complete: false`): absence proves nothing → offers are verified by URL.
- **Search APIs**: an offer not returned for 7 days and listed nowhere else is expired.
- **Single-URL imports & career-site offers & ATS offers imported one by one**: periodic **URL verification**
  (`verifyDueJobs`): at most once per `VERIFY_INTERVAL_HOURS` per offer, `VERIFY_PER_TICK` per tick, ≤ 3 per host
  per tick (plus the per-host pacing), robots.txt respected, SSRF-guarded. HEAD first, GET when HEAD is refused or
  to read the page:
  - 404/410 → expired · page says "position filled / n'est plus disponible…" → expired · schema.org
    `validThrough` in the past → expired · redirect chain through `?error=true` (Greenhouse) or to the site root
    without the job id → expired
  - 2xx otherwise → active · 403/429/5xx/network/robots → *unknown*: status unchanged, retried later with
    back-off (`check_failures`).
- `jobs.last_checked_at` = last time Lumo **confirmed** the offer's state (board listing or URL check) — exposed as
  `lastCheckedAt` on every job. `jobs.last_verify_at` = last attempt (scheduling only).
- Before any submission the apply runner re-checks the offer (`verifyStillOpen`, same logic).

## Watchlist (users)

`POST /api/watch` (see `docs/API.md`): URL / domain / company name → gated-platform check → SSRF guard →
ATS detection (`sources/detect.ts`: URL patterns → careers-page HTML → JSON-LD → conventional careers paths →
**slug probe** of the official ATS APIs, accepted only if the board's own content names the company) → board added
to the shared catalog (`scout_boards.origin = 'watch'`) or reused → collected now → the scheduler keeps it fresh.
New offers passing the watcher's **hard** criteria → one notification per company per run. A board created by
watches is disabled when its last watcher leaves.

## Monitoring

- `GET /api/admin/monitoring?days=7` — per connector: last run / last success, runs, failed runs, success rate,
  average duration, offers found (latest listing size), active offers, new / updated / expired / merged in the
  window, last error (time, board, message); board counts (total, enabled, failing, watched); URL checks;
  failing boards.
- Also: `GET /api/admin/overview`, `/api/admin/boards` (per board: last run, error, failures, new/updated/expired
  24 h, origin), `/api/admin/runs`, `POST /api/admin/boards/:id/run`, `POST /api/admin/run` (one scheduler tick).
- Admins = `ADMIN_EMAILS` (comma-separated).

## Environment

| variable | default | effect |
|---|---|---|
| `SCOUT_INTERVAL_MIN` | 60 (min 15) | base refresh interval per board / search connector |
| `VERIFY_INTERVAL_HOURS` | 24 (min 6) | URL re-check interval per offer |
| `VERIFY_PER_TICK` | 25 | URL checks per scheduler tick |
| `DAILY_DROP_SIZE` | 10 (3–30) | Daily Drop size |
| `DAILY_DROP_TZ` | `Europe/Paris` | what "today" means for the Daily Drop |
| `UNDO_WINDOW_MIN` | 30 | how far back `POST /api/swipe/undo` reaches |
| `WATCH_MAX_PER_USER` | 25 | watchlist size per user |
| `ADMIN_EMAILS` | — | admin access |
| `FRANCE_TRAVAIL_CLIENT_ID` / `_SECRET` | — | enables France Travail (francetravail.io) |
| `LBA_API_KEY`, `LBA_SANDBOX`, `LBA_BASE_URL` | — | La bonne alternance |
| `ADZUNA_APP_ID` / `ADZUNA_APP_KEY` | — | Adzuna |
| `LUMO_ANTHROPIC_API_KEY`, `AI_MODEL` | — | optional LLM re-rank of the Daily Drop shortlist (8 s budget, falls back to local) |
| `LOGO_DEV_TOKEN` | — | company logos |
| `WORKER_INLINE` | true | run the scheduler + queue in the API process |

Secrets go in the environment only, never in the repo.

## Matching (summary)

`server/engines/matching.ts` — hybrid and explainable:

- **Hard criteria** (never recommended when failed): excluded companies (always), excluded sectors
  (`prefs.excludedSectors`, always — not yet editable in the UI), contract type, location & remote acceptance
  (a remote offer only from the user's countries), a language the posting requires (explicitly, or by being
  written in it) that the profile doesn't document, minimum salary **only when marked strict**
  (`mandatory` includes `salaryMin`), expired. Default: when the user never touched the must/flexible switches,
  contract, locations and work mode are hard as soon as they are set; once switches are set, they are
  authoritative. A hard miss marked `close` (CDD↔CDI, other city same country, hybrid↔remote, salary ≥ 85 %)
  can be offered once per Daily Drop as a labelled exploration card.
- **Soft signals** → internal score for ranking: required vs mentioned skills with transferable skills (ontology
  `TRANSFERABLE`, half credit), experience family, seniority, semantic similarity (TF-IDF over the live corpus,
  no key needed; optional LLM re-rank of the shortlist), location, contract, stated salary, recency, wanted
  sectors, swipe history (bounded, decays ~3 %/day — on write and on read).
- **Output**: tier `strong / check / stretch` + 1–3 concrete reasons ("Tu as 5 ans en Gestion de projet, demandé
  ici") + gaps. The number stays internal.

## Verified in this run (2026-12-02, real network)

- 40/40 catalog boards collected OK, twice: greenhouse 8 boards / 936 postings, ashby 13 / 819, lever 7 / 254,
  teamtailor 9 / 184, smartrecruiters 1 / 19, workday 1 / 21, recruitee 1 / 2 (one transient 503 on another run);
  plus personio verified on 2 extra boards (ottonova, 1KOMMA5°: 358 postings). Total 2 593 postings → 2 510 jobs
  after dedup. Second pass: 0 created / 0 updated / 0 expired (stable incremental sync).
- careersite (JSON-LD) read 9 offers from careers.payfit.com; detection verified on URL, HTML and slug-probe
  paths (datadoghq.com → Greenhouse, doctolib.fr / "Back Market" → Ashby, malt.com → Lever; example.com correctly
  not detected).
- URL checks verified on live Greenhouse / Lever / Ashby offers (active) and removed ids (404 → expired,
  Greenhouse `?error=true` redirect → expired).
- **Not verified** (no credentials in this environment): France Travail, La bonne alternance, Adzuna. Their
  code paths are covered by unit tests with stubbed responses only.
