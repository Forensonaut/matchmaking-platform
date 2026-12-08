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
 checkout_started_at timestamptz
);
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
