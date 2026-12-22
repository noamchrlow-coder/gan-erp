-- Automatically offer parent signups for gaps in the saved shared-workspace roster.
-- Openings are computed on read; only a successful claim writes a duty row.
-- No legacy duty table, schedule table, or sync job is used.
begin;

-- UUIDv8 from two bounded epoch values; disjoint from the existing v4 IDs.
create function gan_private.coverage_key(p_start timestamptz,p_end timestamptz)
returns uuid language sql immutable strict set search_path = '' as $$
  select ('6a56'||substr(k.start_hex,1,8)||'8'||substr(k.start_hex,9,3)||'8'||substr(k.start_hex,12)||k.end_hex)::uuid
  from (select lpad(to_hex((extract(epoch from p_start)*1000000)::bigint),13,'0') as start_hex,
               lpad(to_hex((extract(epoch from p_end)*1000000)::bigint),13,'0') as end_hex) k;
$$;
revoke all on function gan_private.coverage_key(timestamptz,timestamptz) from public,anon,authenticated;

create function gan_private.coverage_slots()
returns table(id uuid,starts_at timestamptz,ends_at timestamptz)
language sql stable set search_path = '' as $$
  with days as (
    select timezone('Asia/Jerusalem',statement_timestamp())::date + i as day
    from generate_series(0,34) i
  ), roster_days as (
    select d.day, extract(dow from d.day)::smallint as weekday,
           d.day + time '07:30' as opens,
           d.day + case when extract(dow from d.day)=5 then time '12:30' else time '16:00' end as closes,
           r.id as revision_id
    from days d cross join lateral (
      select id from public.gan_teacher_roster_revisions
      where effective_from<=d.day order by effective_from desc,id desc limit 1
    ) r
    where extract(dow from d.day)<>6
  ), gaps as (
    select lower(g) at time zone 'Asia/Jerusalem' as starts_at,
           upper(g) at time zone 'Asia/Jerusalem' as ends_at
    from roster_days r cross join lateral (
      select coalesce(range_agg(tsrange(r.day+s.starts_at,r.day+s.ends_at,'[)')), '{}'::tsmultirange) as covered
      from public.gan_teacher_roster s where s.revision_id=r.revision_id and s.weekday=r.weekday and not s.is_off
    ) shifts cross join lateral unnest(tsmultirange(tsrange(r.opens,r.closes,'[)')) - shifts.covered) g
  )
  select gan_private.coverage_key(g.starts_at,g.ends_at),g.starts_at,g.ends_at
  from gaps g where g.ends_at>statement_timestamp();
$$;
revoke all on function gan_private.coverage_slots() from public,anon,authenticated;

create function gan_private.coverage_open_duties()
returns table(id uuid,title text,starts_at timestamptz,ends_at timestamptz)
language sql stable set search_path = '' as $$
  select gan_private.coverage_key(lower(g),upper(g)),'תורנות הורה בגן'::text,lower(g),upper(g)
  from gan_private.coverage_slots() s cross join lateral (
    select coalesce(range_agg(tstzrange(d.starts_at,d.ends_at,'[)')), '{}'::tstzmultirange) as taken
    from public.gan_duties d where d.title='תורנות הורה בגן' and d.starts_at<s.ends_at and d.ends_at>s.starts_at
  ) duties cross join lateral unnest(tstzmultirange(tstzrange(s.starts_at,s.ends_at,'[)')) - duties.taken) g
  where upper(g)>statement_timestamp();
$$;
revoke all on function gan_private.coverage_open_duties() from public,anon,authenticated;

create function public.gan_teacher_coverage_alerts()
returns table(starts_at timestamptz,ends_at timestamptz,state text)
language sql stable security definer set search_path = '' as $$
  with openings as materialized (select * from gan_private.coverage_open_duties())
  select s.starts_at,s.ends_at,case
    when exists(select 1 from openings o where o.id=s.id) then 'open'
    when exists(select 1 from openings o where o.starts_at<s.ends_at and o.ends_at>s.starts_at) then 'partially_open'
    when (select range_agg(tstzrange(d.starts_at,d.ends_at,'[)')) from public.gan_duties d
      where d.title='תורנות הורה בגן' and d.assigned_at is not null and d.starts_at<s.ends_at and d.ends_at>s.starts_at) @>
      tstzrange(s.starts_at,s.ends_at,'[)') then 'claimed'
    else 'check_other_duty' end
  from gan_private.coverage_slots() s
  where (select gan_private.current_role()) in ('admin','shift_manager','staff')
    and s.starts_at < statement_timestamp()+interval '14 days'
  order by s.starts_at;
$$;
revoke all on function public.gan_teacher_coverage_alerts() from public,anon,authenticated;
grant execute on function public.gan_teacher_coverage_alerts() to authenticated;

create function public.gan_shared_duties()
returns table(id uuid,title text,starts_at timestamptz,ends_at timestamptz,assigned_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select listed.id,listed.title,listed.starts_at,listed.ends_at,listed.assigned_at from (
    select d.id,d.title,d.starts_at,d.ends_at,d.assigned_at from public.gan_duties d
    where d.ends_at>statement_timestamp() and (
      (select gan_private.current_role()) in ('admin','shift_manager','volunteer_coord','staff') or
      ((select gan_private.current_role())='parent' and (d.assigned_at is null or d.assigned_to=(select auth.uid())))
    )
    union all
    select s.id,s.title,s.starts_at,s.ends_at,null::timestamptz from gan_private.coverage_open_duties() s
    where (select gan_private.current_role()) in ('admin','shift_manager','volunteer_coord','staff','parent')
  ) listed order by listed.starts_at,listed.id limit 200;
$$;
revoke all on function public.gan_shared_duties() from public,anon,authenticated;
grant execute on function public.gan_shared_duties() to authenticated;

create function gan_private.claim_shared_duty(p_id uuid,p_parent uuid,p_guest text)
returns boolean language plpgsql set search_path = '' as $$
begin
  -- Coordinate claims with the roster revision publisher; a removed gap cannot be claimed.
  perform pg_advisory_xact_lock(20261222,1);
  update public.gan_duties set assigned_to=p_parent,guest_assignee=p_guest,assigned_at=clock_timestamp()
    where id=p_id and assigned_at is null and ends_at>clock_timestamp()
      and (p_guest is null or starts_at<clock_timestamp()+interval '35 days');
  if found then return true; end if;
  insert into public.gan_duties(id,title,starts_at,ends_at,assigned_to,guest_assignee,assigned_at)
    select s.id,s.title,s.starts_at,s.ends_at,p_parent,p_guest,clock_timestamp()
    from gan_private.coverage_open_duties() s where s.id=p_id and s.ends_at>clock_timestamp()
      and (p_guest is null or s.starts_at<clock_timestamp()+interval '35 days')
    on conflict do nothing;
  return found;
end;
$$;
revoke all on function gan_private.claim_shared_duty(uuid,uuid,text) from public,anon,authenticated;

create or replace function public.gan_claim_duty(p_duty_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(gan_private.current_role(),'') <> 'parent' then
    raise insufficient_privilege using message='Parent sign-in required';
  end if;
  return gan_private.claim_shared_duty(p_duty_id,auth.uid(),null);
end;
$$;

create or replace function public.gan_guest_open_duties()
returns table(id uuid,title text,starts_at timestamptz,ends_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select d.id,d.title,d.starts_at,d.ends_at from (
    select p.id,p.title,p.starts_at,p.ends_at from public.gan_duties p where p.assigned_at is null
    union all
    select s.id,s.title,s.starts_at,s.ends_at from gan_private.coverage_open_duties() s
  ) d where d.ends_at>statement_timestamp() and d.starts_at<statement_timestamp()+interval '35 days'
  order by d.starts_at,d.id limit 200;
$$;

create or replace function public.gan_guest_submit(p_action text,p_fields jsonb,p_source_key text) returns text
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
    if coalesce(char_length(btrim(p_fields->>'name')),0) not between 2 and 100 then
      raise check_violation using message='Invalid guest name';
    end if;
    if not gan_private.claim_shared_duty((p_fields->>'id')::uuid,null,btrim(p_fields->>'name')) then
      return 'unavailable';
    end if;
  end if;
  return 'accepted';
end;
$$;
commit;
