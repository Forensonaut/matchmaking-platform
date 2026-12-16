-- Early-access spend controls. Apply BEFORE deploying this branch.
create table if not exists public.research_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  month text not null check (month ~ '^[0-9]{4}-[0-9]{2}$'),
  attempts integer not null default 0 check (attempts >= 0),
  primary key (user_id, month)
);
create table if not exists public.research_daily_budget (
  day date primary key,
  attempts integer not null default 0 check (attempts >= 0)
);
alter table public.research_usage enable row level security;
alter table public.research_daily_budget enable row level security;
revoke all on public.research_usage, public.research_daily_budget from anon, authenticated;
grant select on public.research_usage to authenticated;
drop policy if exists "Read own research usage" on public.research_usage;
create policy "Read own research usage" on public.research_usage for select to authenticated using (auth.uid() = user_id);
insert into public.research_usage(user_id, month, attempts)
select user_id, to_char(now() at time zone 'UTC', 'YYYY-MM'),
  least(5, greatest(0, case when workspace #>> '{researchUsage,count}' ~ '^[0-9]{1,6}$'
    then (workspace #>> '{researchUsage,count}')::integer else 0 end))
from public.workspace_state
where workspace #>> '{researchUsage,month}' = to_char(now() at time zone 'UTC', 'YYYY-MM')
on conflict do nothing;

create or replace function public.reserve_research_attempt()
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  current_month text := to_char(now() at time zone 'UTC', 'YYYY-MM');
  current_day date := (now() at time zone 'UTC')::date;
  user_attempts integer;
  global_attempts integer;
begin
  if uid is null then return 'unauthorised'; end if;
  insert into public.research_usage(user_id, month, attempts)
    values(uid, current_month, 0) on conflict do nothing;
  select attempts into user_attempts from public.research_usage
    where user_id=uid and month=current_month for update;
  if user_attempts >= 5 then return 'user_limit'; end if;
  insert into public.research_daily_budget(day, attempts)
    values(current_day, 0) on conflict do nothing;
  select attempts into global_attempts from public.research_daily_budget
    where day=current_day for update;
  if global_attempts >= 100 then return 'global_limit'; end if;
  update public.research_usage set attempts=attempts+1 where user_id=uid and month=current_month;
  update public.research_daily_budget set attempts=attempts+1 where day=current_day;
  return 'allowed';
end;
$$;
revoke all on function public.reserve_research_attempt() from public, anon, authenticated;
grant execute on function public.reserve_research_attempt() to authenticated;
