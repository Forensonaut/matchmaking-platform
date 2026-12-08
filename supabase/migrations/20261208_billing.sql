-- Apply after 20261208_research_usage.sql. Billing rows are server-owned.
create table if not exists public.billing_accounts (
 user_id uuid primary key references auth.users(id) on delete cascade,
 stripe_customer_id text unique,
 stripe_subscription_id text unique,
 status text not null default 'free',
 entitled_until timestamptz,
 trial_used boolean not null default false,
 cancel_at_period_end boolean not null default false,
 checkout_nonce uuid,
 checkout_started_at timestamptz,
 synced_at timestamptz
);
alter table public.billing_accounts add column if not exists synced_at timestamptz;
alter table public.billing_accounts enable row level security;
revoke all on public.billing_accounts from anon, authenticated;
grant select, insert, update, delete on public.billing_accounts to service_role;

create or replace function public.claim_billing_checkout(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare b public.billing_accounts%rowtype;
begin
 select * into b from public.billing_accounts where user_id=p_user_id for update;
 if not found then return null; end if;
 if b.checkout_started_at is null or b.checkout_started_at < now()-interval '61 minutes' then
  update public.billing_accounts set checkout_nonce=gen_random_uuid(), checkout_started_at=now()
   where user_id=p_user_id returning * into b;
 end if;
 return jsonb_build_object('nonce',b.checkout_nonce,'started_at',b.checkout_started_at);
end; $$;
revoke all on function public.claim_billing_checkout(uuid) from public, anon, authenticated;
grant execute on function public.claim_billing_checkout(uuid) to service_role;

create or replace function public.reserve_research_attempt(p_user_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
 current_month text := to_char(now() at time zone 'UTC', 'YYYY-MM');
 current_day date := (now() at time zone 'UTC')::date;
 user_attempts integer;
 global_attempts integer;
 allowance integer := 5;
begin
 if p_user_id is null then return 'unauthorised'; end if;
 if exists(select 1 from public.billing_accounts where user_id=p_user_id and status in ('active','trialing') and entitled_until>now()) then allowance:=30; end if;
 insert into public.research_usage(user_id, month, attempts) values(p_user_id,current_month,0) on conflict do nothing;
 select attempts into user_attempts from public.research_usage where user_id=p_user_id and month=current_month for update;
 if user_attempts>=allowance then return 'user_limit'; end if;
 insert into public.research_daily_budget(day, attempts) values(current_day,0) on conflict do nothing;
 select attempts into global_attempts from public.research_daily_budget where day=current_day for update;
 if global_attempts>=100 then return 'global_limit'; end if;
 update public.research_usage set attempts=attempts+1 where user_id=p_user_id and month=current_month;
 update public.research_daily_budget set attempts=attempts+1 where day=current_day;
 return 'allowed';
end; $$;
revoke all on function public.reserve_research_attempt(uuid) from public, anon, authenticated;
grant execute on function public.reserve_research_attempt(uuid) to service_role;
-- Revoke the old zero-argument RPC after the new deployment is tested:
-- revoke execute on function public.reserve_research_attempt() from authenticated;

-- Enforce saved-prospect cap on database writes. A downgrade never removes existing
-- prospects: an over-cap account can edit or delete existing rows, but not add new IDs.
create or replace function public.enforce_workspace_prospect_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
 new_items jsonb := coalesce(new.workspace->'customOrgs','[]'::jsonb);
 old_items jsonb := '[]'::jsonb;
begin
 if jsonb_typeof(new_items)<>'array' then raise exception 'Invalid saved prospect list'; end if;
 if exists(select 1 from public.billing_accounts where user_id=new.user_id and status in ('active','trialing') and entitled_until>now()) then return new; end if;
 if jsonb_array_length(new_items)<=25 then return new; end if;
 if tg_op='UPDATE' then
  old_items:=coalesce(old.workspace->'customOrgs','[]'::jsonb);
 else
  -- PostgREST upserts run BEFORE INSERT even when a row already exists.
  select coalesce(workspace->'customOrgs','[]'::jsonb) into old_items from public.workspace_state where user_id=new.user_id;
  old_items:=coalesce(old_items,'[]'::jsonb);
 end if;
 if jsonb_typeof(old_items)<>'array' then old_items:='[]'::jsonb; end if;
 if exists(select 1 from jsonb_array_elements(new_items) n where n->>'id' is null or not exists(select 1 from jsonb_array_elements(old_items) o where o->>'id'=n->>'id'))
 or jsonb_array_length(new_items)>jsonb_array_length(old_items) then
  raise exception 'Free plan allows up to 25 saved prospects';
 end if;
 return new;
end; $$;
revoke all on function public.enforce_workspace_prospect_limit() from public, anon, authenticated;
drop trigger if exists enforce_workspace_prospect_limit on public.workspace_state;
create trigger enforce_workspace_prospect_limit before insert or update on public.workspace_state
for each row execute function public.enforce_workspace_prospect_limit();

-- Reconcile fresh Stripe snapshots in request order and keep trial usage sticky.
create or replace function public.sync_billing_snapshot(p_user_id uuid,p_snapshot jsonb,p_started_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
begin
 update public.billing_accounts set
  status=coalesce(p_snapshot->>'status','free'),
  entitled_until=(p_snapshot->>'entitled_until')::timestamptz,
  stripe_subscription_id=p_snapshot->>'stripe_subscription_id',
  trial_used=trial_used or coalesce((p_snapshot->>'trial_used')::boolean,false),
  cancel_at_period_end=coalesce((p_snapshot->>'cancel_at_period_end')::boolean,false),
  synced_at=p_started_at
 where user_id=p_user_id and (synced_at is null or synced_at<=p_started_at);
end; $$;
revoke all on function public.sync_billing_snapshot(uuid,jsonb,timestamptz) from public, anon, authenticated;
grant execute on function public.sync_billing_snapshot(uuid,jsonb,timestamptz) to service_role;
