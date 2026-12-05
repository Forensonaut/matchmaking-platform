-- Matchwork per-user cloud workspace.
-- Each authenticated user owns one JSONB workspace document. RLS prevents cross-user access.
create table if not exists public.workspace_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  workspace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.workspace_state enable row level security;

drop policy if exists "Users can read their own workspace" on public.workspace_state;
create policy "Users can read their own workspace"
  on public.workspace_state for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can create their own workspace" on public.workspace_state;
create policy "Users can create their own workspace"
  on public.workspace_state for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own workspace" on public.workspace_state;
create policy "Users can update their own workspace"
  on public.workspace_state for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own workspace" on public.workspace_state;
create policy "Users can delete their own workspace"
  on public.workspace_state for delete
  to authenticated
  using (auth.uid() = user_id);

revoke all on public.workspace_state from anon;
grant select, insert, update, delete on public.workspace_state to authenticated;

create index if not exists workspace_state_updated_at_idx
  on public.workspace_state(updated_at desc);
