-- Isolated shared-workspace schema. Do not backfill or modify legacy tables here.
begin;

create schema if not exists gan_private;
revoke all on schema gan_private from public, anon, authenticated;
grant usage on schema gan_private to authenticated;

create table public.gan_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 100),
  role text not null check (role in ('parent','treasurer','volunteer_coord','shift_manager','procurement_lead','staff','admin')),
  active boolean not null default true
);
alter table public.gan_profiles enable row level security;
revoke all on table public.gan_profiles from public, anon, authenticated;
grant select on table public.gan_profiles to authenticated;

-- Join trusted Auth identities to a role assigned by an operator. No client can write this table.
create function gan_private.current_role() returns text language sql stable security definer
set search_path = '' as $$
  select role from public.gan_profiles where user_id = (select auth.uid()) and active;
$$;
revoke all on function gan_private.current_role() from public, anon, authenticated;
grant execute on function gan_private.current_role() to authenticated;
create policy profile_self_or_coordinator on public.gan_profiles for select to authenticated using (
  user_id = (select auth.uid())
  or (select gan_private.current_role()) = 'admin'
  or (role = 'parent' and (select gan_private.current_role()) = 'volunteer_coord')
);

create table public.gan_inventory_reports (
  id uuid primary key default gen_random_uuid(),
  reported_by uuid default auth.uid() references auth.users(id),
  submitted_as text not null default 'account' check (submitted_as in ('account','guest')),
  guest_name text check (guest_name is null or char_length(btrim(guest_name)) between 1 and 100),
  check ((submitted_as = 'account' and reported_by is not null and guest_name is null) or (submitted_as = 'guest' and reported_by is null)),
  product text not null check (char_length(btrim(product)) between 1 and 140),
  category text not null check (category in ('food','cleaning','disposables')),
  quantity_label text not null default '' check (char_length(quantity_label) <= 100),
  status text not null check (status in ('low','out','ordered','ok')),
  created_at timestamptz not null default statement_timestamp()
);
create index gan_inventory_reporter_idx on public.gan_inventory_reports(reported_by);
alter table public.gan_inventory_reports enable row level security;
revoke all on table public.gan_inventory_reports from public, anon, authenticated;
grant select, insert (product, category, quantity_label, status), update (status) on public.gan_inventory_reports to authenticated;
create policy inventory_read on public.gan_inventory_reports for select to authenticated using (
  (select gan_private.current_role()) is not null and
  (reported_by = (select auth.uid()) or (select gan_private.current_role()) in ('admin','procurement_lead','treasurer'))
);
create policy inventory_submit on public.gan_inventory_reports for insert to authenticated with check (
  (select gan_private.current_role()) is not null and reported_by = (select auth.uid()) and status in ('low','out')
);
create policy inventory_status on public.gan_inventory_reports for update to authenticated
using ((select gan_private.current_role()) in ('admin','procurement_lead','treasurer'))
with check ((select gan_private.current_role()) in ('admin','procurement_lead','treasurer'));

create table public.gan_maintenance_reports (
  id uuid primary key default gen_random_uuid(),
  reported_by uuid default auth.uid() references auth.users(id),
  submitted_as text not null default 'account' check (submitted_as in ('account','guest')),
  guest_name text check (guest_name is null or char_length(btrim(guest_name)) between 1 and 100),
  check ((submitted_as = 'account' and reported_by is not null and guest_name is null) or (submitted_as = 'guest' and reported_by is null)),
  title text not null check (char_length(btrim(title)) between 1 and 140),
  location text not null default '' check (char_length(location) <= 100),
  severity text not null check (severity in ('low','medium','high')),
  notes text not null default '' check (char_length(notes) <= 600),
  status text not null default 'open' check (status in ('open','in_progress','resolved')),
  created_at timestamptz not null default statement_timestamp()
);
create index gan_maintenance_reporter_idx on public.gan_maintenance_reports(reported_by);
alter table public.gan_maintenance_reports enable row level security;
revoke all on table public.gan_maintenance_reports from public, anon, authenticated;
grant select, insert (title, location, severity, notes), update (status) on public.gan_maintenance_reports to authenticated;
create policy maintenance_read on public.gan_maintenance_reports for select to authenticated using (
  (select gan_private.current_role()) is not null and
  (reported_by = (select auth.uid()) or (select gan_private.current_role()) in ('admin','shift_manager','volunteer_coord','staff'))
);
create policy maintenance_submit on public.gan_maintenance_reports for insert to authenticated with check (
  (select gan_private.current_role()) is not null and reported_by = (select auth.uid()) and status = 'open'
);
create policy maintenance_status on public.gan_maintenance_reports for update to authenticated
using ((select gan_private.current_role()) in ('admin','shift_manager','volunteer_coord','staff'))
with check ((select gan_private.current_role()) in ('admin','shift_manager','volunteer_coord','staff'));

create table public.gan_orders (
  id uuid primary key default gen_random_uuid(),
  week_start date not null unique check (extract(dow from week_start) = 0),
  created_by uuid not null default auth.uid() references auth.users(id),
  status text not null default 'draft' check (status in ('draft','submitted','received')),
  created_at timestamptz not null default statement_timestamp()
);
create table public.gan_order_lines (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.gan_orders(id) on delete cascade,
  source_report_id uuid references public.gan_inventory_reports(id),
  product text not null check (char_length(btrim(product)) between 1 and 140),
  unit text not null check (char_length(btrim(unit)) between 1 and 40),
  ordered_quantity numeric(12,3) not null check (ordered_quantity between 0.001 and 999999),
  received_quantity numeric(12,3) check (received_quantity between 0 and 999999),
  receiving_status text check (receiving_status in ('received','missing','incorrect','partial')),
  receiving_notes text not null default '' check (char_length(receiving_notes) <= 600),
  unique (order_id, source_report_id),
  check ((receiving_status is null) = (received_quantity is null)),
  check (
    (receiving_status is null and received_quantity is null) or
    (receiving_status = 'received' and received_quantity = ordered_quantity) or
    (receiving_status = 'missing' and received_quantity = 0) or
    (receiving_status = 'partial' and received_quantity > 0 and received_quantity < ordered_quantity) or
    (receiving_status = 'incorrect' and received_quantity is not null and char_length(btrim(receiving_notes)) > 0)
  )
);
alter table public.gan_orders enable row level security;
alter table public.gan_order_lines enable row level security;
revoke all on table public.gan_orders, public.gan_order_lines from public, anon, authenticated;
grant select on table public.gan_orders, public.gan_order_lines to authenticated;
grant insert (week_start) on public.gan_orders to authenticated;
create policy orders_read on public.gan_orders for select to authenticated using (
  (select gan_private.current_role()) in ('admin','procurement_lead','treasurer')
);
create policy orders_create on public.gan_orders for insert to authenticated with check (
  (select gan_private.current_role()) in ('admin','procurement_lead') and created_by = (select auth.uid()) and status = 'draft'
);
create policy order_lines_read on public.gan_order_lines for select to authenticated using (
  (select gan_private.current_role()) in ('admin','procurement_lead','treasurer')
);

-- Mutation RPCs lock the same order row before validating status, so start-receiving,
-- editing a draft, editing receiving results, and closing cannot race each other.
create function gan_private.lock_order(p_order_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(gan_private.current_role(), '') not in ('admin','procurement_lead') then
    raise insufficient_privilege using message = 'Order management denied';
  end if;
  perform 1 from public.gan_orders where id = p_order_id and status = p_status for update;
  if not found then raise check_violation using message = 'Order not in required state'; end if;
end;
$$;
revoke all on function gan_private.lock_order(uuid,text) from public, anon, authenticated;

create function public.gan_save_order_line(p_order_id uuid, p_line_id uuid, p_report_id uuid,
  p_product text, p_unit text, p_quantity numeric) returns uuid
language plpgsql security definer set search_path = '' as $$
declare saved_id uuid; report_product text;
begin
  perform gan_private.lock_order(p_order_id, 'draft');
  if p_line_id is null then
    if p_report_id is not null then
      select product into strict report_product from public.gan_inventory_reports where id = p_report_id;
    end if;
    insert into public.gan_order_lines(order_id, source_report_id, product, unit, ordered_quantity)
    values (p_order_id, p_report_id, coalesce(report_product,btrim(p_product)), btrim(p_unit), p_quantity)
    returning id into saved_id;
  else
    update public.gan_order_lines set product = btrim(p_product), unit = btrim(p_unit), ordered_quantity = p_quantity
    where id = p_line_id and order_id = p_order_id returning id into saved_id;
    if saved_id is null then raise no_data_found using message = 'Order line not found'; end if;
  end if;
  return saved_id;
end;
$$;
create function public.gan_delete_order_line(p_order_id uuid, p_line_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform gan_private.lock_order(p_order_id, 'draft');
  delete from public.gan_order_lines where id = p_line_id and order_id = p_order_id;
  return found;
end;
$$;
create function public.gan_complete_order_step(p_order_id uuid, p_step text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_step = 'submitted' then
    perform gan_private.lock_order(p_order_id, 'draft');
    if not exists (select 1 from public.gan_order_lines where order_id = p_order_id) then
      raise check_violation using message = 'An order must contain lines';
    end if;
  elsif p_step = 'received' then
    perform gan_private.lock_order(p_order_id, 'submitted');
    if exists (select 1 from public.gan_order_lines where order_id = p_order_id and receiving_status is null) then
      raise check_violation using message = 'Receiving outcomes are missing';
    end if;
  else
    raise check_violation using message = 'Unknown order step';
  end if;
  update public.gan_orders set status = p_step where id = p_order_id;
  return found;
end;
$$;
create function public.gan_receive_order_line(p_order_id uuid,p_line_id uuid,p_status text,p_quantity numeric,p_notes text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform gan_private.lock_order(p_order_id, 'submitted');
  if p_status is null or p_quantity is null then raise check_violation using message = 'Receiving outcome is required'; end if;
  update public.gan_order_lines set
    receiving_status = p_status, received_quantity = p_quantity, receiving_notes = btrim(coalesce(p_notes,''))
  where id = p_line_id and order_id = p_order_id;
  return found;
end;
$$;
revoke all on function public.gan_save_order_line(uuid,uuid,uuid,text,text,numeric), public.gan_delete_order_line(uuid,uuid), public.gan_complete_order_step(uuid,text), public.gan_receive_order_line(uuid,uuid,text,numeric,text) from public, anon, authenticated;
grant execute on function public.gan_save_order_line(uuid,uuid,uuid,text,text,numeric), public.gan_delete_order_line(uuid,uuid), public.gan_complete_order_step(uuid,text), public.gan_receive_order_line(uuid,uuid,text,numeric,text) to authenticated;

create table public.gan_volunteers (
  id uuid primary key default gen_random_uuid(),
  account_id uuid unique references public.gan_profiles(user_id) on delete set null,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 100),
  roster_label text not null default '' check (char_length(roster_label) <= 80),
  active boolean not null default true
);
alter table public.gan_volunteers enable row level security;
revoke all on table public.gan_volunteers from public, anon, authenticated;
grant select, insert (display_name,roster_label) on public.gan_volunteers to authenticated;
create policy volunteer_roster_read on public.gan_volunteers for select to authenticated using (
  (select gan_private.current_role()) in ('admin','volunteer_coord') or
  ((select gan_private.current_role()) = 'parent' and account_id = (select auth.uid()))
);
create policy volunteer_roster_add on public.gan_volunteers for insert to authenticated with check (
  (select gan_private.current_role()) in ('admin','volunteer_coord') and account_id is null and active
);

create table public.gan_volunteer_hours (
  id uuid primary key default gen_random_uuid(),
  volunteer_id uuid not null references public.gan_volunteers(id),
  recorded_by uuid not null default auth.uid() references auth.users(id),
  activity_date date not null check (activity_date <= (statement_timestamp() at time zone 'Asia/Jerusalem')::date),
  minutes integer not null check (minutes between 1 and 1440),
  description text not null check (char_length(btrim(description)) between 1 and 240),
  created_at timestamptz not null default statement_timestamp()
);
create index gan_volunteer_month_idx on public.gan_volunteer_hours(activity_date,volunteer_id);
alter table public.gan_volunteer_hours enable row level security;
revoke all on table public.gan_volunteer_hours from public, anon, authenticated;
grant select, insert (volunteer_id, activity_date, minutes, description), update (activity_date, minutes, description) on public.gan_volunteer_hours to authenticated;
create policy hours_read on public.gan_volunteer_hours for select to authenticated using (
  (select gan_private.current_role()) in ('admin','volunteer_coord') or
  ((select gan_private.current_role()) = 'parent' and exists (select 1 from public.gan_volunteers v where v.id = volunteer_id and v.account_id = (select auth.uid())))
);
create policy hours_record on public.gan_volunteer_hours for insert to authenticated with check (
  (select gan_private.current_role()) in ('admin','volunteer_coord') and recorded_by = (select auth.uid()) and
  exists (select 1 from public.gan_volunteers v where v.id = volunteer_id and v.active)
);
create policy hours_correct on public.gan_volunteer_hours for update to authenticated
using ((select gan_private.current_role()) in ('admin','volunteer_coord'))
with check ((select gan_private.current_role()) in ('admin','volunteer_coord'));

create table public.gan_duties (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 140),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  assigned_to uuid references public.gan_profiles(user_id),
  guest_assignee text check (guest_assignee is null or char_length(btrim(guest_assignee)) between 2 and 100),
  assigned_at timestamptz,
  unique (title, starts_at, ends_at),
  check (assigned_to is null or guest_assignee is null),
  check (((assigned_to is null) and (guest_assignee is null)) = (assigned_at is null))
);
alter table public.gan_duties enable row level security;
revoke all on table public.gan_duties from public, anon, authenticated;
grant select, insert (title, starts_at, ends_at) on public.gan_duties to authenticated;
create policy duties_read on public.gan_duties for select to authenticated using (
  (select gan_private.current_role()) in ('admin','shift_manager','volunteer_coord','staff') or
  ((select gan_private.current_role()) = 'parent' and (assigned_at is null or assigned_to = (select auth.uid())))
);
create policy duties_publish on public.gan_duties for insert to authenticated with check (
  (select gan_private.current_role()) in ('admin','shift_manager','volunteer_coord') and
  assigned_at is null and ends_at > statement_timestamp()
);
create function public.gan_claim_duty(p_duty_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(gan_private.current_role(), '') <> 'parent' then
    raise insufficient_privilege using message = 'Parent sign-in required';
  end if;
  update public.gan_duties set assigned_to = auth.uid(), assigned_at = statement_timestamp()
    where id = p_duty_id and assigned_at is null and ends_at > clock_timestamp();
  return found;
end;
$$;
revoke all on function public.gan_claim_duty(uuid) from public, anon, authenticated;
grant execute on function public.gan_claim_duty(uuid) to authenticated;

-- Summaries use the same row-level policies as individual entries. No client pagination affects totals.
create function public.gan_monthly_volunteer_totals(p_month date)
returns table (volunteer_id uuid, display_name text, roster_label text, minutes bigint)
language sql stable security invoker set search_path = '' as $$
  select h.volunteer_id, coalesce(v.display_name,'מתנדב/ת'), coalesce(v.roster_label,''), sum(h.minutes)::bigint
  from public.gan_volunteer_hours h left join public.gan_volunteers v on v.id = h.volunteer_id
  where h.activity_date >= p_month
    and h.activity_date < (p_month + interval '1 month')::date
    and extract(day from p_month) = 1
  group by h.volunteer_id, v.display_name, v.roster_label order by v.display_name, v.roster_label, h.volunteer_id;
$$;
revoke all on function public.gan_monthly_volunteer_totals(date) from public, anon, authenticated;
grant execute on function public.gan_monthly_volunteer_totals(date) to authenticated;

create function public.gan_publish_duty(p_title text,p_start timestamp,p_end timestamp) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare new_id uuid; starts timestamptz; ends timestamptz;
begin
  starts := p_start at time zone 'Asia/Jerusalem'; ends := p_end at time zone 'Asia/Jerusalem';
  if (starts at time zone 'Asia/Jerusalem') <> p_start or (ends at time zone 'Asia/Jerusalem') <> p_end then
    raise check_violation using message = 'Invalid Jerusalem wall-clock time';
  end if;
  insert into public.gan_duties(title,starts_at,ends_at) values(btrim(p_title),starts,ends) returning id into new_id;
  return new_id;
end;
$$;
revoke all on function public.gan_publish_duty(text,timestamp,timestamp) from public, anon, authenticated;
grant execute on function public.gan_publish_duty(text,timestamp,timestamp) to authenticated;

-- Guest mode has no table privileges. The server exposes only an open-slot projection and
-- maps three validated submissions to this service-only RPC. Private names never appear in GET.
create table gan_private.guest_rate_windows (
  source_key text not null check (length(source_key) = 64),
  bucket bigint not null,
  requests smallint not null check (requests between 1 and 8),
  primary key (source_key,bucket)
);
revoke all on table gan_private.guest_rate_windows from public, anon, authenticated;
create index gan_guest_rate_windows_bucket_idx on gan_private.guest_rate_windows(bucket);

create function public.gan_guest_open_duties()
returns table(id uuid,title text,starts_at timestamptz,ends_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select d.id,d.title,d.starts_at,d.ends_at from public.gan_duties d
  where d.assigned_at is null and d.ends_at > statement_timestamp()
    and d.starts_at < statement_timestamp() + interval '35 days'
  order by d.starts_at,d.id limit 200;
$$;
create function public.gan_guest_submit(p_action text,p_fields jsonb,p_source_key text) returns text
language plpgsql security definer set search_path = '' as $$
declare current_bucket bigint; n smallint;
begin
  if p_action is null or p_action not in ('inventory','maintenance','signup') or p_source_key is null or length(p_source_key) <> 64 then
    raise check_violation using message='Invalid guest request';
  end if;
  current_bucket := floor(extract(epoch from clock_timestamp()) / 600);
  delete from gan_private.guest_rate_windows where bucket < current_bucket-8;
  insert into gan_private.guest_rate_windows(source_key,bucket,requests) values(p_source_key,current_bucket,1)
  on conflict (source_key,bucket) do update set requests=gan_private.guest_rate_windows.requests+1
    where gan_private.guest_rate_windows.requests < 8 returning requests into n;
  if n is null then return 'rate_limited'; end if;
  if p_action = 'inventory' then
    if p_fields->>'status' not in ('low','out') then raise check_violation using message='Invalid shortage status'; end if;
    insert into public.gan_inventory_reports(reported_by,submitted_as,guest_name,product,category,quantity_label,status)
    values (null,'guest',nullif(btrim(p_fields->>'name'),''),btrim(p_fields->>'product'),p_fields->>'category',coalesce(btrim(p_fields->>'quantity'),''),p_fields->>'status');
  elsif p_action = 'maintenance' then
    insert into public.gan_maintenance_reports(reported_by,submitted_as,guest_name,title,location,severity,notes)
    values (null,'guest',nullif(btrim(p_fields->>'name'),''),btrim(p_fields->>'title'),coalesce(btrim(p_fields->>'location'),''),p_fields->>'severity',coalesce(btrim(p_fields->>'notes'),''));
  else
    update public.gan_duties set guest_assignee=btrim(p_fields->>'name'), assigned_at=clock_timestamp()
      where id=(p_fields->>'id')::uuid and assigned_at is null and ends_at > clock_timestamp()
        and starts_at < clock_timestamp() + interval '35 days';
    if not found then return 'unavailable'; end if;
  end if;
  return 'accepted';
end;
$$;
revoke all on function public.gan_guest_open_duties(), public.gan_guest_submit(text,jsonb,text) from public, anon, authenticated;
grant execute on function public.gan_guest_open_duties(), public.gan_guest_submit(text,jsonb,text) to service_role;

commit;
