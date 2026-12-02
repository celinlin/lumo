-- Lumo — production schema for Supabase / PostgreSQL, with Row Level Security.
-- Mirrors server/db/schema.sql (SQLite, used for dev/demo). Apply with: supabase db push
-- Every user-owned table is isolated by RLS on auth.uid(). The service role (server workers) bypasses RLS.

create extension if not exists "pgcrypto";

-- ───────── Identity & profile ─────────
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '', locale text not null default 'fr' check (locale in ('fr','en')),
  theme text not null default 'system', first_name text default '', last_name text default '', email text default '', phone text default '',
  headline text default '', summary text default '', city text default '', country text default 'France', links jsonb not null default '[]',
  mobility text default '', availability text default '', work_authorization text default '', goal text,
  onboarding_step int not null default 0, onboarding_done boolean not null default false, agent_paused boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table public.experiences (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  title text not null, company text not null, location text, start_date text, end_date text, current boolean default false,
  description text, achievements jsonb not null default '[]', skills jsonb not null default '[]', sort int default 0
);
create table public.education (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  school text not null, degree text, field text, start_date text, end_date text, description text
);
create table public.skills (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  name text not null, category text not null default 'hard' check (category in ('hard','soft','tool')), level int,
  unique (user_id, name)
);
create table public.languages (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  name text not null, level text not null default '', unique (user_id, name)
);
create table public.profile_items (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('certification','project','publication','link')), title text not null, org text, date text, url text, description text
);
create table public.preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}', learned jsonb not null default '{}', updated_at timestamptz not null default now()
);
create table public.writing_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}', updated_at timestamptz not null default now()
);
create table public.ats_answers (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  question_key text not null, question text not null, answer text not null, validated boolean not null default true,
  updated_at timestamptz not null default now(), unique (user_id, question_key)
);

-- ───────── Documents (files in a PRIVATE storage bucket "documents", path = <user_id>/<sha>.<ext>) ─────────
create table public.documents (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null, title text not null, application_id uuid, current_version_id uuid, created_at timestamptz not null default now()
);
create table public.document_versions (
  id uuid primary key default gen_random_uuid(), document_id uuid not null references public.documents(id) on delete cascade,
  version int not null, content jsonb, storage_path text, mime text, size int, sha256 text not null,
  source text not null default 'user', note text, created_at timestamptz not null default now(),
  unique (document_id, version)
);

-- ───────── Jobs (shared catalogue, readable by authenticated users) ─────────
create table public.companies (
  id uuid primary key default gen_random_uuid(), name text not null, normalized text not null unique,
  domain text, logo_url text, description text, size text, sector text, research jsonb, research_at timestamptz
);
create table public.jobs (
  id uuid primary key default gen_random_uuid(), fingerprint text not null unique, company_id uuid not null references public.companies(id),
  title text not null, location text not null default '', country text, contract text, remote text,
  salary_min numeric, salary_max numeric, salary_currency text, salary_text text,
  description text not null default '', skills jsonb not null default '[]', published_at timestamptz,
  last_checked_at timestamptz not null default now(), status text not null default 'active' check (status in ('active','expired','unknown')),
  apply_url text not null, ats_type text not null default 'unknown', ats_ref jsonb not null default '{}',
  is_demo boolean not null default false, owner_user_id uuid references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index jobs_company_idx on public.jobs(company_id);
create index jobs_status_pub_idx on public.jobs(status, published_at desc);
create table public.job_sources (
  id uuid primary key default gen_random_uuid(), job_id uuid not null references public.jobs(id) on delete cascade,
  source text not null, external_id text not null, url text not null, fetched_at timestamptz not null default now(),
  unique (source, external_id)
);
create table public.job_interactions (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade, action text not null check (action in ('pass','like','save','view','undo')),
  reason text, created_at timestamptz not null default now()
);
create index job_interactions_user_idx on public.job_interactions(user_id, job_id);
create table public.match_results (
  user_id uuid not null references auth.users(id) on delete cascade, job_id uuid not null references public.jobs(id) on delete cascade,
  score int not null, data jsonb not null, computed_at timestamptz not null default now(), primary key (user_id, job_id)
);

-- ───────── Applications ─────────
create type public.app_status as enum ('discovered','saved','preparing','pending_review','authorized','sending','sent_confirmed','sent_declared',
  'action_required','awaiting_response','interview','assessment','rejected','offer','closed');
create table public.applications (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid not null references public.jobs(id), status public.app_status not null default 'preparing',
  cv_doc_id uuid references public.documents(id), letter_doc_id uuid references public.documents(id),
  changes int not null default 0, quality jsonb, missing jsonb not null default '[]', research jsonb,
  channel text not null default 'assisted', snoozed_until timestamptz, submitted_at timestamptz, confirmation jsonb, next_step text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (user_id, job_id)                                 -- hard duplicate guard
);
create table public.application_answers (
  id uuid primary key default gen_random_uuid(), application_id uuid not null references public.applications(id) on delete cascade,
  field_key text not null, question text not null, answer text, source text not null default 'validated', required boolean not null default false,
  unique (application_id, field_key)
);
create table public.application_authorizations (
  id uuid primary key default gen_random_uuid(), application_id uuid not null references public.applications(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade, dossier_hash text not null, manifest jsonb not null,
  authorized_at timestamptz not null default now(), revoked_at timestamptz, consumed_at timestamptz, user_agent text
);
-- At most one live authorization per application.
create unique index one_live_authorization on public.application_authorizations(application_id) where revoked_at is null and consumed_at is null;
create table public.application_events (
  id uuid primary key default gen_random_uuid(), application_id uuid not null references public.applications(id) on delete cascade,
  from_status text, to_status text, actor text not null check (actor in ('user','agent','system','inbox')), message text not null, data jsonb,
  created_at timestamptz not null default now()
);
create table public.submissions (
  id uuid primary key default gen_random_uuid(), application_id uuid not null unique references public.applications(id) on delete cascade,
  authorization_id uuid not null references public.application_authorizations(id), connector text not null, destination text not null,
  payload_manifest jsonb not null, proof jsonb, created_at timestamptz not null default now()
);

-- ───────── Agent, comms, gamification, audit ─────────
create table public.agent_tasks (
  id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade,
  type text not null, payload jsonb not null default '{}', status text not null default 'queued' check (status in ('queued','running','done','failed','blocked','cancelled')),
  attempts int not null default 0, max_attempts int not null default 3, run_after timestamptz not null default now(), locked_at timestamptz,
  last_error text, result jsonb, idempotency_key text unique, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index agent_tasks_pick_idx on public.agent_tasks(status, run_after);
create table public.activity (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null, title text not null, detail text, state text not null default 'done', link text, data jsonb, created_at timestamptz not null default now()
);
create table public.email_connections (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null, status text not null, scopes text, created_at timestamptz not null default now(), revoked_at timestamptz
);
create table public.emails (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  sender text, subject text, body text not null, received_at timestamptz not null default now(), classification text, summary text,
  application_id uuid references public.applications(id) on delete set null, extracted jsonb, suggested_reply text, handled boolean not null default false
);
create table public.interviews (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade, scheduled_at timestamptz, kind text, location text,
  notes text, prep jsonb, practice jsonb not null default '[]', created_at timestamptz not null default now()
);
create table public.notifications (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null, title text not null, body text, link text, read_at timestamptz, created_at timestamptz not null default now()
);
create table public.badges (user_id uuid not null references auth.users(id) on delete cascade, badge text not null, earned_at timestamptz not null default now(), primary key (user_id, badge));
create table public.scout_boards (
  id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade,
  ats text not null, token text not null, company_name text not null, enabled boolean not null default true, last_run_at timestamptz, last_result jsonb
);
create unique index scout_boards_unique on public.scout_boards(ats, token, coalesce(user_id, '00000000-0000-0000-0000-000000000000'::uuid));
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(), user_id uuid, action text not null, target text, data jsonb, ip inet, created_at timestamptz not null default now()
);

-- ───────── Row Level Security ─────────
do $$
declare t text;
begin
  foreach t in array array['profiles','experiences','education','skills','languages','profile_items','preferences','writing_preferences','ats_answers',
    'documents','job_interactions','match_results','applications','application_authorizations','agent_tasks','activity','email_connections','emails',
    'interviews','notifications','badges','scout_boards'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "own rows" on public.%I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- Child tables: access through the parent application / document.
alter table public.document_versions enable row level security;
create policy "own versions" on public.document_versions for all
  using (exists (select 1 from public.documents d where d.id = document_id and d.user_id = auth.uid()))
  with check (exists (select 1 from public.documents d where d.id = document_id and d.user_id = auth.uid()));
alter table public.application_answers enable row level security;
create policy "own answers" on public.application_answers for all
  using (exists (select 1 from public.applications a where a.id = application_id and a.user_id = auth.uid()));
alter table public.application_events enable row level security;
create policy "own events (read)" on public.application_events for select
  using (exists (select 1 from public.applications a where a.id = application_id and a.user_id = auth.uid()));
alter table public.submissions enable row level security;
create policy "own submissions (read)" on public.submissions for select
  using (exists (select 1 from public.applications a where a.id = application_id and a.user_id = auth.uid()));

-- Authorizations & submissions are written by the server only (service role); users can read theirs.
drop policy if exists "own rows" on public.application_authorizations;
create policy "read own authorizations" on public.application_authorizations for select using (user_id = auth.uid());

-- Shared catalogue: read-only for authenticated users; private imports only for their owner.
alter table public.companies enable row level security;
create policy "read companies" on public.companies for select to authenticated using (true);
alter table public.jobs enable row level security;
create policy "read jobs" on public.jobs for select to authenticated using (owner_user_id is null or owner_user_id = auth.uid());
alter table public.job_sources enable row level security;
create policy "read sources" on public.job_sources for select to authenticated using (true);

-- Audit log: users can read their own entries, never write.
alter table public.audit_logs enable row level security;
create policy "read own audit" on public.audit_logs for select using (user_id = auth.uid());

-- Private storage bucket for documents (signed URLs only).
insert into storage.buckets (id, name, public) values ('documents', 'documents', false) on conflict do nothing;
create policy "own documents objects" on storage.objects for all
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
