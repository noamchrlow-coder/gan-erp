-- Additive recurring work roster. No trigger or write touches parent duties.
begin;
create table public.gan_teacher_roster_revisions (
  id bigint generated always as identity primary key,
  effective_from date not null check (extract(dow from effective_from) = 0),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);
create index gan_teacher_roster_revisions_effective_idx on public.gan_teacher_roster_revisions(effective_from desc,id desc);
create table public.gan_teacher_roster (
  revision_id bigint not null references public.gan_teacher_roster_revisions(id),
  teacher_key uuid not null,
  teacher_display_name text not null check (char_length(btrim(teacher_display_name)) between 1 and 100),
  weekday smallint not null check (weekday between 0 and 5),
  is_off boolean not null,
  starts_at time without time zone,
  ends_at time without time zone,
  primary key (revision_id, teacher_key, weekday),
  check ((is_off and starts_at is null and ends_at is null) or
         (not is_off and starts_at is not null and ends_at is not null and starts_at < ends_at))
);
alter table public.gan_teacher_roster_revisions enable row level security;
alter table public.gan_teacher_roster enable row level security;
revoke all on table public.gan_teacher_roster_revisions,public.gan_teacher_roster from public, anon, authenticated;
grant select (id,effective_from) on public.gan_teacher_roster_revisions to authenticated;
grant select on public.gan_teacher_roster to authenticated;
create policy gan_teacher_roster_revisions_read on public.gan_teacher_roster_revisions for select to authenticated using (
  (select gan_private.current_role()) in ('admin','staff','shift_manager')
);
create policy gan_teacher_roster_staff_read on public.gan_teacher_roster for select to authenticated using (
  (select gan_private.current_role()) in ('admin','staff','shift_manager')
);
create view public.gan_current_teacher_roster with (security_invoker = true) as
  select d.revision_id,r.effective_from,d.teacher_key,d.teacher_display_name,d.weekday,d.is_off,d.starts_at,d.ends_at
  from public.gan_teacher_roster d join public.gan_teacher_roster_revisions r on r.id=d.revision_id
  where r.id=(
    select id from public.gan_teacher_roster_revisions
    where effective_from<=timezone('Asia/Jerusalem',now())::date
    order by effective_from desc,id desc limit 1
  );
revoke all on table public.gan_current_teacher_roster from public, anon, authenticated;
grant select on table public.gan_current_teacher_roster to authenticated;

-- One edit publishes one whole template or none. Old revisions remain intact.
create function public.gan_publish_teacher_roster(p_effective_from date,p_expected_revision bigint,p_rows jsonb)
returns bigint language plpgsql security definer set search_path = '' as $$
declare latest bigint; saved bigint; local_day date:=timezone('Asia/Jerusalem',now())::date;
begin
  if coalesce(gan_private.current_role(),'') not in ('admin','shift_manager') then
    raise insufficient_privilege using message='Roster editing is limited to managers';
  end if;
  if p_effective_from is null or extract(dow from p_effective_from)<>0 or p_effective_from<>local_day-extract(dow from local_day)::int
    or jsonb_typeof(p_rows) is distinct from 'array' then raise check_violation using message='Invalid roster date or data'; end if;
  if jsonb_array_length(p_rows) not between 6 and 120 then raise check_violation using message='Invalid roster size'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_rows) as x(teacher_key uuid,teacher_display_name text,weekday smallint,is_off boolean,starts_at time,ends_at time)
    group by x.teacher_key having count(*)<>6 or count(distinct x.weekday)<>6 or count(distinct btrim(x.teacher_display_name))<>1
  ) then raise check_violation using message='Each teacher needs all six days, with a consistent name'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_rows) as x(teacher_key uuid,teacher_display_name text)
    group by btrim(x.teacher_display_name) having count(distinct x.teacher_key)<>1
  ) then raise check_violation using message='Duplicate teacher name'; end if;
  perform pg_advisory_xact_lock(20261222,1);
  select id into latest from public.gan_teacher_roster_revisions where effective_from<=p_effective_from order by effective_from desc,id desc limit 1;
  if latest is distinct from p_expected_revision then
    raise serialization_failure using message='Roster changed; reload before saving';
  end if;
  insert into public.gan_teacher_roster_revisions(effective_from,created_by) values (p_effective_from,auth.uid()) returning id into saved;
  insert into public.gan_teacher_roster(revision_id,teacher_key,teacher_display_name,weekday,is_off,starts_at,ends_at)
    select saved,x.teacher_key,btrim(x.teacher_display_name),x.weekday,x.is_off,x.starts_at,x.ends_at
    from jsonb_to_recordset(p_rows) as x(teacher_key uuid,teacher_display_name text,weekday smallint,is_off boolean,starts_at time,ends_at time);
  return saved;
end;
$$;
revoke all on function public.gan_publish_teacher_roster(date,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.gan_publish_teacher_roster(date,bigint,jsonb) to authenticated;
commit;
