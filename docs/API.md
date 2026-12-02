# Lumo API — Discover contract (Daily Drop, swipes, watchlist)

Contract for the Discover / swipe UI. Server: `server/routes/jobs.ts`. All endpoints need the session cookie;
every non-GET request must send `x-requested-with: lumo` (CSRF guard). Errors are JSON `{ "error": "<code>" }`.

Ground rules the UI can rely on:

- **No percentage.** The Daily Drop never sends a score. Show the **tier** and the **reasons**. Never phrase a tier
  as a chance of being hired.
- **A right swipe never sends anything.** `like` only queues the *preparation* of a dossier. Sending needs the
  explicit authorization of the exact dossier (`routes/applications.ts`, other team).
- **Every job carries provenance**: `source.name`, `source.url` (the original posting) and `lastCheckedAt`
  (ISO 8601, UTC, last time Lumo confirmed the offer's state).

Tiers (fixed keys, localized labels):

| key | fr | en |
|---|---|---|
| `strong` | Très pertinent pour ton profil | Highly relevant to your profile |
| `check` | Une compétence à vérifier | One skill to double-check |
| `stretch` | Une opportunité en dehors de tes critères habituels | An opportunity outside your usual criteria |

`stretch` covers two cases: a role next to the user's usual job family (max 2 per drop, never in the first two
cards), and the single **exploration** card (`fit.exploration: true`) that misses one hard criterion by a little
(CDD instead of CDI, another city in the same country…). The exploration card always lists what is outside the
criteria in `fit.outsideCriteria` — show it.

---

## GET /api/discover/daily

Today's curated selection. Built on the first call of the day (local day, `Europe/Paris` by default), persisted,
then **stable all day**: same offers, same order, same tier/reasons, decisions included. Offers already swiped
(like/pass/save) or applied to are excluded at build time, as are offers shown in the last 2 days' drops.

Query: `size` (optional, 3–30, default `DAILY_DROP_SIZE` = 10) — only used when today's drop is created.

The first call of the day can take a few seconds (it scores the whole live catalog). Show a loading state.
Subsequent calls are instant.

```json
{
  "day": "2026-12-02",
  "size": 10,
  "generatedAt": "2026-12-02T16:30:03Z",
  "semantic": "local",
  "progress": { "total": 10, "seen": 0, "remaining": 10, "liked": 0, "passed": 0, "saved": 0, "done": false },
  "hardCriteria": ["CDI", "Paris"],
  "tiers": [
    { "key": "strong", "label": "Très pertinent pour ton profil" },
    { "key": "check", "label": "Une compétence à vérifier" },
    { "key": "stretch", "label": "Une opportunité en dehors de tes critères habituels" }
  ],
  "items": [
    {
      "position": 0,
      "decision": null,
      "decidedAt": null,
      "available": true,
      "job": {
        "id": "jb_679c220cde9746579f11",
        "title": "Founding Product Manager - Claap",
        "company": { "id": "co_b08c2c90246e4e19914c", "name": "lemlist", "logoUrl": "https://www.lemlist.com/favicon.ico", "domain": "lemlist.com" },
        "location": "European Union",
        "country": "France",
        "contract": "permanent",
        "remote": "remote",
        "salary": null,
        "seniority": "mid",
        "publishedAt": "2026-11-23T10:58:49.163+00:00",
        "firstSeenAt": "2026-12-02T16:15:27Z",
        "excerpt": "We're hiring our first PM at Claap. You'll own the core product…",
        "missions": ["Identified the key closing jobs to be done and shipped first iterations with your squad"],
        "skills": ["Product Manager", "agile", "analytics", "English"],
        "status": "active",
        "lastCheckedAt": "2026-12-02T16:18:30Z",
        "applyUrl": "https://jobs.ashbyhq.com/lemlist/b3e44266-…/application",
        "atsType": "ashby",
        "source": { "id": "ashby", "name": "Ashby", "url": "https://jobs.ashbyhq.com/lemlist/b3e44266-…" },
        "sources": [{ "id": "ashby", "name": "Ashby", "url": "https://jobs.ashbyhq.com/lemlist/b3e44266-…", "fetchedAt": "2026-12-02T16:18:30Z" }],
        "simplified": true
      },
      "fit": {
        "tier": { "key": "strong", "label": "Très pertinent pour ton profil", "fr": "Très pertinent pour ton profil", "en": "Highly relevant to your profile" },
        "reasons": [
          "Tu as 5 ans en Gestion de projet, demandé ici",
          "CDI en télétravail, comme tu le cherches",
          "Ton expérience en Gestion de projet se transfère vers Product Manager, demandé ici"
        ],
        "gaps": ["Figma est mentionné, pas encore dans ton profil"],
        "exploration": false,
        "outsideCriteria": []
      }
    }
  ]
}
```

Field notes:

- `items[].decision`: `null` | `"like"` | `"pass"` | `"save"`. Undecided + `available` items are the ones to swipe.
  Decided items stay in the list (for a "today" recap); `progress` counts them.
- `items[].available: false` = the offer expired since this morning (keep it, grey it out, no swipe).
- `fit.reasons`: 1–3 short sentences, already localized to the user's locale, each tied to a fact. Show 1–2 on
  the card, all in the detail sheet.
- `fit.gaps`: things to double-check (missing skill, seniority). Useful under the `check` tier.
- `fit.outsideCriteria`: `[{ key, text }]`, non-empty only on the exploration card. `key` ∈
  `contract | location | remote | salary | language | excluded_company | excluded_sector | expired`.
- `hardCriteria`: the user's hard criteria in words, for a header like « Selon tes critères : CDI · Paris ».
- `semantic`: `"local"` (TF-IDF + ontology) or `"ai"` (an LLM re-ranked the shortlist; only with a key).
- `job.simplified`: Lumo can submit through an official channel end-to-end (else "assisted" sending).
- `job.salary`: only what the posting states (`{ min, max, currency, text }`), never estimated.
- Full detail (description, analysis, company research): `GET /api/jobs/:id` (unchanged).

## POST /api/swipe

```json
{ "jobId": "jb_679c220cde9746579f11", "action": "like" }
```

`action`: `like` (prepare an application) · `pass` (not for me) · `save` (favourite, decide later).
Optional `reason` on pass: `not_interested_role | location | salary | company | seniority | contract | other`
(or later via `POST /api/swipe/reason { jobId, reason }`).

```json
{
  "ok": true,
  "applicationId": "ap_08aabc8e2bb24975b68b",
  "interactionId": "ji_b95bc823dd66405a877b",
  "effect": "preparation_queued",
  "sends": false,
  "progress": { "total": 10, "seen": 1, "remaining": 9, "liked": 1, "passed": 0, "saved": 0, "done": false }
}
```

`effect`: `preparation_queued` (like) · `saved` (save) · `dismissed` (pass). `sends` is always `false`.
`progress` is today's drop progress (`null` if the job isn't in today's drop, e.g. swiped from search).
Keep `interactionId` for undo. `404 not_found` if the job doesn't exist or isn't visible to this user.

## POST /api/swipe/undo

Undo the **last** decision of the session: the most recent like/pass/save made in the last
`UNDO_WINDOW_MIN` minutes (default 30). Body optional: `{ "interactionId": "ji_…" }` — if given, it must be that
last decision (protects against double-taps undoing two cards).

```json
{ "ok": true, "action": "like", "jobId": "jb_679c…", "card": { "...legacy card (see below)" }, "progress": { "total": 10, "seen": 0, "remaining": 10, "liked": 0, "passed": 0, "saved": 0, "done": false } }
```

Undoing a like deletes the application being prepared (and its documents) as long as nothing was authorized.
Errors: `404 nothing_to_undo` (nothing in the window) · `409 not_last_decision` · `409 already_authorized`
(the user already authorized that dossier: the like can't be undone from Discover).
After undo, put the item back on top of the stack using `jobId` (the drop item's `decision` is `null` again).

## Saved (favourites)

- `GET /api/jobs/saved` → `{ items: Card[] }` (legacy card format).
- `DELETE /api/jobs/:id/save` → `{ ok: true }` · `404 not_saved` if not saved (or already being prepared).

## Watchlist — follow a company or careers site

### POST /api/watch

```json
{ "url": "doctolib.fr", "label": "Doctolib" }
```

`url` accepts a careers URL (`https://careers.x.com`, `https://jobs.lever.co/x`, `https://x.teamtailor.com`…),
a bare domain (`doctolib.fr`) or a company name (`Back Market`). `label` is optional (display name).
Lumo detects the ATS, adds the board to the shared catalog (or reuses it), collects it now (≤ 25 s wait), and
notifies the user when **new** offers that pass their hard criteria appear later.

`201`:

```json
{
  "id": "wl_ef84de15233b4a61be0f",
  "input": "doctolib.fr",
  "label": "Doctolib",
  "createdAt": "2026-12-02T16:30:23Z",
  "board": { "id": "sb_e897…", "ats": "ashby", "source": "Ashby", "token": "doctolib", "company": "Doctolib", "enabled": true },
  "status": "ok",
  "lastRunAt": "2026-12-02T16:18:29Z",
  "lastError": null,
  "lastRun": { "fetched": 142, "created": 0, "expired": 0 },
  "activeOffers": 141,
  "matchingOffers": 41,
  "notified": 0,
  "lastNotifiedAt": null,
  "created": true,
  "detected": { "ats": "ashby", "token": "doctolib", "evidence": "slug-probe" }
}
```

- `status`: `ok` · `collecting` (first collection still running) · `error` (see `lastError`, retried with
  back-off) · `disabled` (an admin disabled the board) · `removed`.
- `matchingOffers` = live offers of that company passing the user's hard criteria.
- `detected.evidence`: `url` (recognized URL) · `html` (ATS found in the careers page) · `json-ld` (career site
  with schema.org JobPosting) · `slug-probe` (found by asking the official ATS APIs; the board's own content names
  the company). For `slug-probe`, show « Nous avons trouvé les offres de *company* sur *source* ».
- Already watching the same board → `200` with `created: false`.

Errors (`422` unless noted): `invalid_url` (malformed, non-http(s), private/internal address — SSRF guard) ·
`gated_source` with `detail` ∈ `linkedin | indeed | wttj | jobteaser | apec` (these platforms forbid automated
collection; say so and suggest the company's own careers page) · `not_detected` · `connector_unavailable` ·
`unreachable` · `board_unreadable` (the URL names a board that doesn't exist) · `watch_limit` (max 25 per user,
`WATCH_MAX_PER_USER`) · `429 rate_limited` (max 10 new boards per user per day).

### GET /api/watch

`{ "items": [ <same object as above, without created/detected> ], "max": 25 }`

### DELETE /api/watch/:id

`{ "ok": true }`. A board that only existed because of watches stops being collected when nobody watches it.

### Notifications

New matching offers create a notification `kind: "watch"` (one per company per collection run), e.g.
title « 2 nouvelles offres chez Doctolib », body = first titles, link `/app/jobs/:id` (one offer) or
`/app/discover`. They appear wherever notifications are listed (`notifications` table).

---

## Legacy endpoints (unchanged shape, still used by the current UI)

- `GET /api/discover?limit=` → `{ firstName, counts, cards: Card[], … }` — the previous feed. Cards still carry
  `match.score` / `match.breakdown` for back-compat; **the new UI should use `/api/discover/daily` and not show
  them.** Hard-incompatible offers are excluded there too (same engine).
- `GET /api/jobs/search`, `GET /api/jobs/:id`, `POST /api/jobs/import`, `POST /api/jobs/refresh`,
  `GET /api/discover/learned`, `POST /api/discover/learned/reset`.
- `Card` (legacy) = full job + `match` + `reason` + `reasons` + `missions` + `because` + `discovery`. Since this
  change, `match` also has `tier`, `reasons`, `hard: { ok, blockers: [{ key, text, close }], criteria }`, and
  every job has `sourceId`, `sourceName`, `originalUrl`, `lastCheckedAt` (ISO UTC).

## Admin (for the record)

`GET /api/admin/monitoring?days=7` — per connector: `lastRunAt`, `lastSuccessAt`, `runs`, `failedRuns`,
`successRate` (%), `avgDurationMs`, `offersFound` (latest listing size), `activeOffers`, `new`, `updated`,
`expired`, `merged` (over the window), `lastError { at, board, message }`, board counts; plus `urlChecks`
(offer-URL verification) and `failingBoards`. Requires an admin (`ADMIN_EMAILS`). See `docs/COLLECTION.md`.
