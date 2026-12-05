-- Partner intelligence data model (additive migration; existing MVP tables remain intact)
create extension if not exists pgcrypto;

create table if not exists public.pi_sources (
  id text primary key,
  url text not null,
  publisher text not null,
  source_type text not null,
  published_on date,
  accessed_on date not null default current_date,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.pi_entities (
  id text primary key,
  entity_type text not null check (entity_type in ('person','organisation','event','research_group')),
  name text not null,
  category text,
  description text,
  location text,
  website_url text,
  confidence text not null default 'low' check (confidence in ('low','medium','high')),
  verification_status text not null default 'unverified' check (verification_status in ('unverified','partially_verified','source_verified','verified')),
  last_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.pi_entity_sources (
  entity_id text not null references public.pi_entities(id) on delete cascade,
  source_id text not null references public.pi_sources(id) on delete cascade,
  evidence_note text not null,
  evidence_date date,
  primary key (entity_id, source_id, evidence_note)
);

create table if not exists public.pi_relationships (
  id uuid primary key default gen_random_uuid(),
  from_entity_id text not null references public.pi_entities(id) on delete cascade,
  to_entity_id text not null references public.pi_entities(id) on delete cascade,
  relationship_type text not null,
  source_id text not null references public.pi_sources(id),
  valid_from date,
  valid_to date,
  confidence text not null default 'medium' check (confidence in ('low','medium','high')),
  notes text,
  created_at timestamptz not null default now(),
  unique(from_entity_id,to_entity_id,relationship_type,source_id)
);

create table if not exists public.pi_expertise (
  entity_id text not null references public.pi_entities(id) on delete cascade,
  label text not null,
  expertise_type text not null default 'sector',
  evidence_source_id text references public.pi_sources(id),
  confidence text not null default 'medium' check (confidence in ('low','medium','high')),
  primary key(entity_id,label,expertise_type)
);

create table if not exists public.pi_contact_routes (
  id uuid primary key default gen_random_uuid(),
  entity_id text not null references public.pi_entities(id) on delete cascade,
  label text not null,
  url text not null,
  channel_type text not null,
  is_public_professional_route boolean not null default true,
  verification_status text not null default 'unverified' check (verification_status in ('unverified','checked','stale')),
  last_checked_at timestamptz,
  notes text
);

create table if not exists public.pi_merge_candidates (
  id uuid primary key default gen_random_uuid(),
  entity_a text not null references public.pi_entities(id) on delete cascade,
  entity_b text not null references public.pi_entities(id) on delete cascade,
  reason text not null,
  status text not null default 'pending' check (status in ('pending','merged','rejected')),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  check(entity_a <> entity_b)
);

create index if not exists pi_entities_name_idx on public.pi_entities using gin (to_tsvector('english', coalesce(name,'') || ' ' || coalesce(description,'')));
create index if not exists pi_relationships_from_idx on public.pi_relationships(from_entity_id);
create index if not exists pi_relationships_to_idx on public.pi_relationships(to_entity_id);
create index if not exists pi_contact_routes_entity_idx on public.pi_contact_routes(entity_id);

-- This is a research/curation dataset, not a public people-search directory.
-- Before exposing it, add admin/editor-only write policies and carefully scoped read policies.
-- Never store inferred personal emails. Keep evidence URLs and professional contact routes instead.
