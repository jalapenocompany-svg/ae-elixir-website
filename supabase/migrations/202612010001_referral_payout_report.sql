-- Read-only reporting for referral credit vouchers and manual cash-out payments.
-- Existing referral reports and balance/payment workflows remain unchanged.
begin;

create or replace function public.referral_payout_report(
  p_start date default null,
  p_end date default null,
  p_referrer uuid default null,
  p_type text default 'all',
  p_status text default 'all',
  p_page integer default 0,
  p_export boolean default false
)
returns jsonb
language plpgsql stable
set search_path = ''
as $$
declare
  result jsonb;
begin
  if p_type is null or p_type not in ('all','credit','cashout')
    or p_status is null or p_status not in ('all','reserved','redeemed','returned','pending','paid','rejected','cancelled')
    or p_page is null or p_page < 0 or p_page > 100000
    or (p_start is not null and p_end is not null and p_start > p_end) then
    raise exception 'Invalid payout report filters.';
  end if;

  with credit_rows as (
    select v.id, v.created_at, p.id as referrer_id, p.display_name, p.code as referral_code,
      'credit'::text as payout_type, v.amount_cents,
      case when v.status = 'released' then 'returned'
        when v.status = 'spent' and lower(o.payment_status) = 'paid'
          and coalesce(lower(o.order_status),'') not like 'cancel%'
          and coalesce(lower(o.order_status),'') not like 'refund%' then 'redeemed'
        else 'reserved' end as payout_status,
      v.promo_code, null::text as payout_method, null::text as payment_reference,
      v.order_id::text as order_id
    from public.referral_credit_vouchers v
    join public.referrer_profiles p on p.id = v.referrer_id
    left join public.orders o on o.id = v.order_id
    where (p_referrer is null or p.id = p_referrer)
      and (p_start is null or v.created_at >= (p_start::timestamp at time zone 'America/New_York'))
      and (p_end is null or v.created_at < ((p_end + 1)::timestamp at time zone 'America/New_York'))
  ), cashout_rows as (
    select r.id, r.created_at, p.id as referrer_id, p.display_name, p.code as referral_code,
      'cashout'::text as payout_type, r.amount_cents, r.status as payout_status,
      null::text as promo_code, r.payout_method, r.payment_reference, null::text as order_id
    from public.referral_cashout_requests r
    join public.referrer_profiles p on p.id = r.referrer_id
    where (p_referrer is null or p.id = p_referrer)
      and (p_start is null or r.created_at >= (p_start::timestamp at time zone 'America/New_York'))
      and (p_end is null or r.created_at < ((p_end + 1)::timestamp at time zone 'America/New_York'))
  ), combined_rows as (
    select * from credit_rows where p_type in ('all','credit')
    union all
    select * from cashout_rows where p_type in ('all','cashout')
  ), filtered_rows as (
    select * from combined_rows where p_status = 'all' or payout_status = p_status
  ), page_rows as (
    select * from filtered_rows order by created_at desc, id desc
    limit (case when p_export then 10000 else 25 end)
    offset (case when p_export then 0 else p_page * 25 end)
  )
  select jsonb_build_object(
    'rowCount', (select count(*) from filtered_rows),
    'pageSize', 25,
    'summary', jsonb_build_object(
      'creditIssuedCents', (select coalesce(sum(amount_cents),0) from filtered_rows where payout_type = 'credit'),
      'cashPaidCents', (select coalesce(sum(amount_cents),0) from filtered_rows where payout_type = 'cashout' and payout_status = 'paid'),
      'cashPendingCents', (select coalesce(sum(amount_cents),0) from filtered_rows where payout_type = 'cashout' and payout_status = 'pending'),
      'totalRecordedCents', (select coalesce(sum(amount_cents),0) from filtered_rows where payout_type = 'credit'
        or (payout_type = 'cashout' and payout_status = 'paid'))
    ),
    'rows', coalesce((select jsonb_agg(to_jsonb(r) order by created_at desc,id desc) from page_rows r),'[]'::jsonb)
  ) into result;

  if p_export and (result->>'rowCount')::bigint > 10000 then
    raise exception 'Export exceeds 10,000 rows. Choose a shorter date range or one referrer.';
  end if;
  return result;
end;
$$;

revoke all on function public.referral_payout_report(date,date,uuid,text,text,integer,boolean)
  from public, anon, authenticated;
grant execute on function public.referral_payout_report(date,date,uuid,text,text,integer,boolean)
  to service_role;

notify pgrst, 'reload schema';
commit;
