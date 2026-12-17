# Deploying Lumo for real

## What GitHub Pages can and cannot do

`https://celinlin.github.io/lumo/` is a **static build of the front-end** (`.github/workflows/pages.yml`, `VITE_BASE=/lumo/`).
It shows the landing page and a preview gate. It cannot run:

- the API (accounts, profile, CVs, dossiers, authorizations),
- the scheduler that collects and re-checks offers every few minutes,
- the apply agent (a real Chromium that fills official forms after authorization),
- the morning email, the database, private file storage.

So on Pages, nothing is simulated: the app pages are behind the gate and say a server is needed. Everything real runs on
the server below.

## The server (one container)

The repository ships a `Dockerfile` that runs the API, the workers (collection, verification, preparation, apply
agent) and serves the built front-end. Any host that runs a container **with a persistent volume** works: Fly.io,
Render, Railway, Scaleway, or a small VPS with Docker.

```bash
docker build -t lumo .
docker run -d --name lumo -p 8787:8787 -v lumo-data:/data --env-file .env lumo
```

Requirements:

| Need | Why |
|---|---|
| Persistent volume mounted at `/data` | SQLite database, private files (original CVs, tailored PDFs, submission proofs). Never in the repo. |
| HTTPS in front (the host's proxy) | Session cookie is `__Host-` + `Secure` in production; HSTS is sent. |
| About 1 GB RAM | Chromium for the apply agent and PDF rendering. |
| Outbound internet | Official ATS APIs (Greenhouse, Lever, Ashby…), career sites, France Travail / LBA / Adzuna APIs. |

Keep **one instance** (SQLite + in-process scheduler). For several instances, move to Postgres first
(`supabase/migrations` has the schema) and run `WORKER_INLINE=false` with a separate `npm run worker`.

## Fly.io (live at https://lumo-app.fly.dev)

`fly.toml` at the root deploys this Dockerfile as one always-on machine (`shared-cpu-1x`, 1 GB) with a 3 GB volume
`lumo_data` mounted at `/data`. Region `fra`: Fly no longer provisions new resources in `cdg` (Paris).

```bash
fly auth login
fly secrets set APP_SECRET="$(openssl rand -hex 32)" --app lumo-app   # once, plus the optional keys below
fly deploy --ha=false                                                 # --ha=false: SQLite needs a single machine
```

Every merge into `main` redeploys the site through `.github/workflows/fly.yml`. It needs one repository secret,
`FLY_API_TOKEN`, created with `fly tokens create deploy --app lumo-app` and added under Settings > Secrets and variables >
Actions. Until that secret exists the workflow skips the deploy with a warning. A manual run is available from the
Actions tab ("Fly Deploy" > "Run workflow").

Two details matter:

- `NODE_OPTIONS=--experimental-sqlite` is set in `fly.toml` because the Playwright 1.49.1 base image ships Node 22.12,
  where `node:sqlite` still sits behind that flag (it is unflagged from Node 22.13).
- `APPLY_LIVE_SUBMISSIONS=false` keeps the agent in rehearsal: it fills official forms but never submits. Switch it to
  `true` only when the team decides to send real applications.

## Environment

Copy `.env.example`. In production, set at least:

| Variable | Required | Notes |
|---|---|---|
| `NODE_ENV=production` | yes | Set by the Dockerfile. Turns on strict cookies, HSTS, CSP; demo mode cannot run. |
| `APP_SECRET` | yes | 32+ random bytes (`openssl rand -hex 32`). Signs file links and unsubscribe links. |
| `PUBLIC_URL` | yes | e.g. `https://lumo.example.fr` (links in emails). |
| `ADMIN_EMAILS` | yes | Who can open « Sources & collecte » (connector monitoring). |
| `APPLY_LIVE_SUBMISSIONS` | yes | `true` to really submit after the user's authorization. `false` = rehearsal (fills, never clicks submit). |
| `LUMO_ANTHROPIC_API_KEY` | recommended | Better tailoring, letters and answers. Without it, deterministic local engines run and the UI says so. |
| `RESEND_API_KEY`, `EMAIL_FROM` | optional | Morning email. |
| `FRANCE_TRAVAIL_CLIENT_ID/SECRET` | optional | francetravail.io, "API Offres d'emploi v2". |
| `LBA_API_KEY` (+ `LBA_SANDBOX`) | optional | La bonne alternance: search + official apply API. |
| `ADZUNA_APP_ID/KEY` | optional | developer.adzuna.com. |
| `LOGO_DEV_TOKEN` | optional | Company logos. |

Secrets go in the host's secret store, never in the repository. `DEMO_MODE` must stay `false` in production (it is
ignored when `NODE_ENV=production`).

## Front on GitHub Pages + API elsewhere?

Possible, but the simplest secure setup is the single container serving both (same origin: the session cookie and the
CSRF header work without CORS). If you keep the front on Pages, put the API on a sub-domain of the same site and add
CORS for that origin — not done today.

## After deploying

1. Sign in with an address listed in `ADMIN_EMAILS`, open Profil → Sources & collecte, check every connector shows a
   recent successful run.
2. Create your profile, swipe a few offers, open Candidatures: dossiers appear unchecked.
3. Run a first real application only on an offer you really want, and check the confirmation proof in its timeline.

## Monitoring

- `GET /api/health` for the host's health check.
- `GET /api/admin/monitoring` (admin): per-connector last run, success rate, offers found / new / expired, last error.
- Server logs: one line per collection run, per verification batch, per apply attempt.
