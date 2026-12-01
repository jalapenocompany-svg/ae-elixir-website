-- Add manually processed affiliate cash-outs while keeping one shared earned-credit balance.
-- This migration is additive: it does not change orders, inventory, payment status, or past credits.
begin;
set local lock_timeout = '5s';

alter table public.referrer_profiles
  add column payout_method text check (payout_method is null or payout_method in ('zelle','paypal','cash_app','cash','other')),
  add column payout_details text check (payout_details is null or length(payout_details) <= 160);

comment on column public.referrer_profiles.payout_details is
  'Affiliate-provided payment handle or instructions. Do not store passwords, bank credentials, or verification codes.';

create table public.referral_cashout_settings (
  id boolean primary key default true check (id),
  minimum_cents bigint not null default 10000 check (minimum_cents between 100 and 999999999),
  updated_at timestamptz not null default now()
);
insert into public.referral_cashout_settings (id, minimum_cents) values (true, 10000);
alter table public.referral_cashout_settings enable row level security;
revoke all on public.referral_cashout_settings from public, anon, authenticated;
grant select, update on public.referral_cashout_settings to service_role;

create table public.referral_cashout_requests (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,
  referrer_id uuid not null references public.referrer_profiles(id) on delete restrict,
  amount_cents bigint not null check (amount_cents between 100 and 999999999),
  status text not null default 'pending' check (status in ('pending','paid','rejected','cancelled')),
  payout_method text not null check (payout_method in ('zelle','paypal','cash_app','cash','other')),
  payout_details text check (payout_details is null or length(payout_details) <= 160),
  payment_reference text check (payment_reference is null or length(payment_reference) <= 200),
  admin_note text check (admin_note is null or length(admin_note) <= 1000),
  affiliate_note text check (affiliate_note is null or length(affiliate_note) <= 500),
  created_at timestamptz not null default now(),
  processed_at timestamptz
);
create index referral_cashout_requests_referrer_created_idx
  on public.referral_cashout_requests(referrer_id, created_at desc);
create index referral_cashout_requests_status_created_idx
  on public.referral_cashout_requests(status, created_at desc);
create unique index referral_cashout_one_pending_per_referrer
  on public.referral_cashout_requests(referrer_id) where status = 'pending';
alter table public.referral_cashout_requests enable row level security;
revoke all on public.referral_cashout_requests from public, anon, authenticated;
grant select, insert, update on public.referral_cashout_requests to service_role;

create function public.save_my_referral_payout_method(p_method text, p_details text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  profile_id uuid := public.referrer_portal_profile();
  clean_details text := nullif(btrim(coalesce(p_details, '')), '');
  result jsonb;
begin
  if p_method is null or p_method not in ('zelle','paypal','cash_app','cash','other')
    or length(coalesce(p_details,'')) > 160
    or (p_method <> 'cash' and clean_details is null) then
    raise exception 'Choose a valid payout method and enter its payment handle or instructions.';
  end if;
  update public.referrer_profiles
    set payout_method = p_method, payout_details = clean_details
    where id = profile_id
    returning jsonb_build_object('method', payout_method, 'details', payout_details) into result;
  return result;
end;
$$;
revoke all on function public.save_my_referral_payout_method(text,text) from public, anon, authenticated;
grant execute on function public.save_my_referral_payout_method(text,text) to authenticated;

create function public.request_my_referral_cashout(p_request_id uuid, p_amount_cents bigint)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  profile_id uuid := public.referrer_portal_profile();
  person public.referrer_profiles%rowtype;
  existing public.referral_cashout_requests%rowtype;
  minimum_amount bigint;
  earned bigint;
  voucher_committed bigint;
  cashout_committed bigint;
begin
  if p_request_id is null or p_amount_cents is null or p_amount_cents not between 100 and 999999999 then
    raise exception 'Enter a valid cash-out amount.';
  end if;
  select * into person from public.referrer_profiles where id = profile_id for update;
  select * into existing from public.referral_cashout_requests where request_id = p_request_id;
  if found then
    if existing.referrer_id <> profile_id or existing.amount_cents <> p_amount_cents then
      raise exception 'This request ID was already used for a different cash-out.';
    end if;
    return to_jsonb(existing);
  end if;
  if not person.enabled then raise exception 'Enable your referral profile before requesting a cash-out.'; end if;
  if person.payout_method is null or (person.payout_method <> 'cash' and nullif(btrim(coalesce(person.payout_details,'')), '') is null) then
    raise exception 'Save your preferred payout method before requesting a cash-out.';
  end if;
  select minimum_cents into minimum_amount from public.referral_cashout_settings where id = true;
  if p_amount_cents < minimum_amount then
    raise exception 'The current minimum cash-out is $%.', to_char(minimum_amount::numeric / 100, 'FM999999990.00');
  end if;
  if exists (select 1 from public.referral_cashout_requests where referrer_id = profile_id and status = 'pending') then
    raise exception 'You already have a cash-out request being processed.';
  end if;
  select coalesce(sum(amount_cents),0) into earned from public.referral_order_credits
    where referrer_id = profile_id and active;
  select coalesce(sum(amount_cents),0) into voucher_committed from public.referral_credit_vouchers
    where referrer_id = profile_id and status <> 'released';
  select coalesce(sum(amount_cents),0) into cashout_committed from public.referral_cashout_requests
    where referrer_id = profile_id and status in ('pending','paid');
  if p_amount_cents > earned - voucher_committed - cashout_committed then
    raise exception 'This amount exceeds your available balance.';
  end if;
  insert into public.referral_cashout_requests (
    request_id, referrer_id, amount_cents, payout_method, payout_details
  ) values (
    p_request_id, profile_id, p_amount_cents, person.payout_method, person.payout_details
  ) returning * into existing;
  return to_jsonb(existing);
end;
$$;
revoke all on function public.request_my_referral_cashout(uuid,bigint) from public, anon, authenticated;
grant execute on function public.request_my_referral_cashout(uuid,bigint) to authenticated;

create function public.cancel_my_referral_cashout(p_cashout_id uuid)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  profile_id uuid := public.referrer_portal_profile();
  existing public.referral_cashout_requests%rowtype;
begin
  perform 1 from public.referrer_profiles where id = profile_id for update;
  select * into existing from public.referral_cashout_requests
    where id = p_cashout_id and referrer_id = profile_id for update;
  if not found then raise exception 'Cash-out request not found.' using errcode = '42501'; end if;
  if existing.status = 'cancelled' then return to_jsonb(existing); end if;
  if existing.status <> 'pending' then raise exception 'Only a pending cash-out can be cancelled.'; end if;
  update public.referral_cashout_requests set status = 'cancelled', processed_at = now()
    where id = p_cashout_id returning * into existing;
  return to_jsonb(existing);
end;
$$;
revoke all on function public.cancel_my_referral_cashout(uuid) from public, anon, authenticated;
grant execute on function public.cancel_my_referral_cashout(uuid) to authenticated;

create function public.process_referral_cashout(
  p_cashout_id uuid, p_action text, p_payment_reference text default null,
  p_admin_note text default null, p_affiliate_note text default null
)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  target_referrer uuid;
  payout public.referral_cashout_requests%rowtype;
  clean_reference text := nullif(btrim(coalesce(p_payment_reference,'')), '');
  clean_admin_note text := nullif(btrim(coalesce(p_admin_note,'')), '');
  clean_affiliate_note text := nullif(btrim(coalesce(p_affiliate_note,'')), '');
begin
  if p_cashout_id is null or p_action is null or p_action not in ('paid','reject') then raise exception 'Choose a valid cash-out action.'; end if;
  select referrer_id into target_referrer from public.referral_cashout_requests where id = p_cashout_id;
  if not found then raise exception 'Cash-out request not found.'; end if;
  perform 1 from public.referrer_profiles where id = target_referrer for update;
  select * into payout from public.referral_cashout_requests where id = p_cashout_id for update;
  if payout.status <> 'pending' then raise exception 'This cash-out request is no longer pending.'; end if;
  if length(coalesce(p_payment_reference,'')) > 200 or length(coalesce(p_admin_note,'')) > 1000
    or length(coalesce(p_affiliate_note,'')) > 500 then
    raise exception 'The payment reference or note is too long.';
  end if;
  if p_action = 'paid' then
    if clean_reference is null then raise exception 'Enter a transaction ID or a note describing how the payout was sent.'; end if;
    update public.referral_cashout_requests set status = 'paid', payment_reference = clean_reference,
      admin_note = clean_admin_note, affiliate_note = clean_affiliate_note, processed_at = now()
      where id = p_cashout_id returning * into payout;
  else
    if clean_affiliate_note is null then raise exception 'Give the affiliate a short reason for declining this request.'; end if;
    update public.referral_cashout_requests set status = 'rejected',
      admin_note = clean_admin_note, affiliate_note = clean_affiliate_note, processed_at = now()
      where id = p_cashout_id returning * into payout;
  end if;
  return to_jsonb(payout);
end;
$$;
revoke all on function public.process_referral_cashout(uuid,text,text,text,text) from public, anon, authenticated;
grant execute on function public.process_referral_cashout(uuid,text,text,text,text) to service_role;

-- Credit-code creation and cash-outs share a row lock and reserve from the same balance.
create or replace function public.issue_referral_credit_voucher(
  p_request_id uuid, p_referrer_id uuid, p_amount_cents bigint
)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  person public.referrer_profiles%rowtype;
  existing public.referral_credit_vouchers%rowtype;
  earned bigint;
  reserved bigint;
  cashout_committed bigint;
  new_code text;
begin
  if p_request_id is null or p_amount_cents is null or p_amount_cents not between 1 and 999999999 then
    raise exception 'Enter a credit amount of at least $0.01.';
  end if;
  select * into person from public.referrer_profiles where id = p_referrer_id for update;
  if not found then raise exception 'Referrer not found.'; end if;
  select * into existing from public.referral_credit_vouchers where id = p_request_id;
  if found then
    if existing.referrer_id <> p_referrer_id or existing.amount_cents <> p_amount_cents then
      raise exception 'This request has already been used for a different credit amount.';
    end if;
    return to_jsonb(existing);
  end if;
  if not person.enabled then raise exception 'Enable this referrer before creating a code.'; end if;
  select coalesce(sum(amount_cents), 0) into earned
    from public.referral_order_credits where referrer_id = p_referrer_id and active;
  select coalesce(sum(amount_cents), 0) into reserved
    from public.referral_credit_vouchers where referrer_id = p_referrer_id and status <> 'released';
  select coalesce(sum(amount_cents), 0) into cashout_committed
    from public.referral_cashout_requests where referrer_id = p_referrer_id and status in ('pending','paid');
  if p_amount_cents > earned - reserved - cashout_committed then raise exception 'This amount exceeds the available referral credit.'; end if;
  new_code := 'RCR-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 24));
  insert into public.promo_codes (code, discount_type, percent_off, fixed_amount, minimum_subtotal, enabled, max_uses)
    values (new_code, 'fixed', null, p_amount_cents::numeric / 100, p_amount_cents::numeric / 100, true, 1);
  insert into public.referral_credit_vouchers (id, referrer_id, promo_code, amount_cents)
    values (p_request_id, p_referrer_id, new_code, p_amount_cents) returning * into existing;
  return to_jsonb(existing);
end;
$$;

create or replace function public.validate_referral_credit_voucher()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  voucher public.referral_credit_vouchers%rowtype;
  earned bigint;
  reserved bigint;
  cashout_committed bigint;
begin
  select * into voucher from public.referral_credit_vouchers where promo_code = new.promo_code;
  if not found then return new; end if;
  perform 1 from public.referrer_profiles where id = voucher.referrer_id for update;
  if voucher.status <> 'issued' or voucher.order_id is not null then
    raise exception 'This referral credit code has already been used or returned.';
  end if;
  select coalesce(sum(amount_cents), 0) into earned from public.referral_order_credits
    where referrer_id = voucher.referrer_id and active;
  select coalesce(sum(amount_cents), 0) into reserved from public.referral_credit_vouchers
    where referrer_id = voucher.referrer_id and status <> 'released';
  select coalesce(sum(amount_cents), 0) into cashout_committed from public.referral_cashout_requests
    where referrer_id = voucher.referrer_id and status in ('pending','paid');
  if earned < reserved + cashout_committed then raise exception 'This referral credit is unavailable. Contact the store for help.'; end if;
  if new.discount_amount * 100 <> voucher.amount_cents or coalesce(new.shipping_discount_amount, 0) <> 0 then
    raise exception 'This referral credit code has been changed. Contact the store for help.';
  end if;
  return new;
end;
$$;

create or replace function public.referral_credit_overview()
returns jsonb
language sql stable
set search_path = ''
as $$
  with earned as (
    select referrer_id, sum(amount_cents) as earned_cents
    from public.referral_order_credits where active group by referrer_id
  ), vouchers as (
    select v.referrer_id,
      coalesce(sum(v.amount_cents) filter (where v.status <> 'released'),0) as committed_cents,
      coalesce(sum(v.amount_cents) filter (where v.status = 'spent' and lower(o.payment_status) = 'paid'),0) as used_cents
    from public.referral_credit_vouchers v left join public.orders o on o.id = v.order_id group by v.referrer_id
  ), cashouts as (
    select referrer_id,
      coalesce(sum(amount_cents) filter (where status in ('pending','paid')),0) as committed_cents,
      coalesce(sum(amount_cents) filter (where status = 'pending'),0) as pending_cents,
      coalesce(sum(amount_cents) filter (where status = 'paid'),0) as paid_cents
    from public.referral_cashout_requests group by referrer_id
  ), balances as (
    select p.id, coalesce(e.earned_cents,0) as earned_cents,
      coalesce(v.committed_cents,0) - coalesce(v.used_cents,0) as reserved_cents,
      coalesce(v.used_cents,0) as used_cents,
      coalesce(c.pending_cents,0) as cashout_pending_cents,
      coalesce(c.paid_cents,0) as cashout_paid_cents,
      greatest(0, coalesce(e.earned_cents,0) - coalesce(v.committed_cents,0) - coalesce(c.committed_cents,0)) as available_cents
    from public.referrer_profiles p left join earned e on e.referrer_id = p.id
      left join vouchers v on v.referrer_id = p.id left join cashouts c on c.referrer_id = p.id
  )
  select jsonb_build_object(
    'earnedCents',coalesce((select sum(earned_cents) from balances),0),
    'usedCents',coalesce((select sum(used_cents) from balances),0),
    'referrers',coalesce((select jsonb_agg(jsonb_build_object(
      'id',id,'earnedCents',earned_cents,'availableCents',available_cents,'reservedCents',reserved_cents,
      'usedCents',used_cents,'cashoutPendingCents',cashout_pending_cents,'cashoutPaidCents',cashout_paid_cents
    )) from balances),'[]'::jsonb),
    'vouchers',coalesce((select jsonb_agg(jsonb_build_object(
      'id',v.id,'referrerId',v.referrer_id,'code',v.promo_code,'amountCents',v.amount_cents,
      'status',v.status,'paid',coalesce(lower(o.payment_status)='paid',false)
    ) order by v.created_at desc) from public.referral_credit_vouchers v left join public.orders o on o.id=v.order_id),'[]'::jsonb)
  );
$$;

create or replace function public.referrer_portal_overview()
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  profile_id uuid := public.referrer_portal_profile();
  result jsonb;
begin
  with months as (
    select generate_series(date_trunc('month', now() at time zone 'America/New_York') - interval '11 months',
      date_trunc('month', now() at time zone 'America/New_York'), interval '1 month') as month_start
  ), paid_orders as (
    select o.id,o.created_at,o.total,coalesce(c.amount_cents,0) as credit_cents
    from public.referral_order_attributions a join public.orders o on o.id=a.order_id
    left join public.referral_order_credits c on c.order_id=o.id and c.active
    where a.referrer_id=profile_id and o.payment_status='paid'
      and coalesce(o.order_status,'') not ilike 'cancel%' and coalesce(o.order_status,'') not ilike 'refund%'
  ), monthly as (
    select m.month_start,coalesce(sum(p.total),0) as total from months m left join paid_orders p
      on p.created_at >= (m.month_start at time zone 'America/New_York')
      and p.created_at < ((m.month_start + interval '1 month') at time zone 'America/New_York') group by m.month_start
  ), earned as (
    select coalesce(sum(amount_cents),0) as amount from public.referral_order_credits where referrer_id=profile_id and active
  ), committed_vouchers as (
    select coalesce(sum(v.amount_cents) filter(where v.status <> 'released'),0) as amount,
      coalesce(sum(v.amount_cents) filter(where v.status='spent' and lower(o.payment_status)='paid'),0) as used
    from public.referral_credit_vouchers v left join public.orders o on o.id=v.order_id where v.referrer_id=profile_id
  ), cashout_summary as (
    select coalesce(sum(amount_cents) filter(where status='pending'),0) as pending,
      coalesce(sum(amount_cents) filter(where status='paid'),0) as paid,
      coalesce(sum(amount_cents) filter(where status in ('pending','paid')),0) as committed
    from public.referral_cashout_requests where referrer_id=profile_id
  )
  select jsonb_build_object(
    'profile',(select jsonb_build_object('name',display_name,'email',email,'code',code,'rewardType',reward_type,
      'rewardValue',reward_value,'minimumOrderCents',minimum_order_cents,'payoutMethod',payout_method,'payoutDetails',payout_details)
      from public.referrer_profiles where id=profile_id),
    'sales',jsonb_build_object('paidOrders',(select count(*) from paid_orders),'total',(select coalesce(sum(total),0) from paid_orders),
      'months',(select jsonb_agg(jsonb_build_object('month',to_char(month_start,'YYYY-MM'),'total',total) order by month_start) from monthly)),
    'credits',(select jsonb_build_object('earnedCents',e.amount,
      'availableCents',greatest(0,e.amount-v.amount-c.committed),'reservedCents',v.amount-v.used,
      'usedCents',v.used,'cashoutPendingCents',c.pending,'cashoutPaidCents',c.paid)
      from earned e cross join committed_vouchers v cross join cashout_summary c),
    'cashoutMinimumCents',(select minimum_cents from public.referral_cashout_settings where id=true),
    'cashouts',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'amountCents',r.amount_cents,'status',r.status,
      'method',r.payout_method,'details',r.payout_details,'paymentReference',r.payment_reference,
      'affiliateNote',r.affiliate_note,'createdAt',r.created_at,'processedAt',r.processed_at)
      order by r.created_at desc) from public.referral_cashout_requests r where r.referrer_id=profile_id),'[]'::jsonb),
    'vouchers',coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'code',v.promo_code,'amountCents',v.amount_cents,
      'status',v.status,'paid',coalesce(lower(o.payment_status)='paid',false),'createdAt',v.created_at)
      order by v.created_at desc) from public.referral_credit_vouchers v left join public.orders o on o.id=v.order_id
      where v.referrer_id=profile_id),'[]'::jsonb),
    'recentSales',coalesce((select jsonb_agg(to_jsonb(recent) order by recent."createdAt" desc) from (
      select id,created_at as "createdAt",total,credit_cents as "creditCents" from paid_orders
      order by created_at desc,id desc limit 10) recent),'[]'::jsonb)
  ) into result;
  return result;
end;
$$;

notify pgrst, 'reload schema';
commit;
