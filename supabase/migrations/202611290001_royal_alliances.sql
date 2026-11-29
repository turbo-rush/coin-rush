-- COIN RUSH: secure royal alliances
-- Alliance membership and invite codes are managed only through SECURITY DEFINER RPCs.

create table if not exists public.alliances (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 3 and 24),
  invite_code text not null unique,
  leader_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.alliance_members (
  alliance_id uuid not null references public.alliances(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('leader','member')),
  joined_at timestamptz not null default now(),
  primary key (alliance_id, user_id),
  unique (user_id)
);

create index if not exists alliance_members_alliance_idx
  on public.alliance_members(alliance_id, joined_at);

alter table public.alliances enable row level security;
alter table public.alliance_members enable row level security;

create or replace function public.get_my_alliance()
returns table (
  alliance_id uuid,
  alliance_name text,
  invite_code text,
  member_count integer,
  member_role text
)
language sql
security definer
set search_path = public
as $$
  select a.id, a.name, a.invite_code, count(m.user_id)::integer, mine.role
  from public.alliance_members mine
  join public.alliances a on a.id = mine.alliance_id
  join public.alliance_members m on m.alliance_id = a.id
  where mine.user_id = auth.uid()
  group by a.id, a.name, a.invite_code, mine.role;
$$;

create or replace function public.create_alliance(p_name text)
returns table (
  alliance_id uuid,
  alliance_name text,
  invite_code text,
  member_count integer,
  member_role text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_id uuid;
  v_code text;
  v_name text := trim(coalesce(p_name, ''));
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if char_length(v_name) < 3 or char_length(v_name) > 24 then
    raise exception 'Alliance name must contain 3 to 24 characters';
  end if;
  if exists (select 1 from public.alliance_members where user_id = v_user) then
    raise exception 'You already belong to an alliance';
  end if;

  loop
    v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    exit when not exists (select 1 from public.alliances where invite_code = v_code);
  end loop;

  insert into public.alliances(name, invite_code, leader_id)
  values (v_name, v_code, v_user)
  returning id into v_id;

  insert into public.alliance_members(alliance_id, user_id, role)
  values (v_id, v_user, 'leader');

  return query select * from public.get_my_alliance();
end;
$$;

create or replace function public.join_alliance(p_invite_code text)
returns table (
  alliance_id uuid,
  alliance_name text,
  invite_code text,
  member_count integer,
  member_role text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_alliance uuid;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if exists (select 1 from public.alliance_members where user_id = v_user) then
    raise exception 'You already belong to an alliance';
  end if;

  select id into v_alliance
  from public.alliances
  where invite_code = upper(trim(coalesce(p_invite_code, '')))
  for update;

  if v_alliance is null then raise exception 'Alliance invite code not found'; end if;

  insert into public.alliance_members(alliance_id, user_id, role)
  values (v_alliance, v_user, 'member');

  return query select * from public.get_my_alliance();
end;
$$;

create or replace function public.leave_alliance()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_alliance uuid;
  v_role text;
  v_next_leader uuid;
begin
  if v_user is null then raise exception 'Authentication required'; end if;

  select alliance_id, role into v_alliance, v_role
  from public.alliance_members
  where user_id = v_user
  for update;

  if v_alliance is null then return false; end if;

  if v_role = 'leader' then
    select user_id into v_next_leader
    from public.alliance_members
    where alliance_id = v_alliance and user_id <> v_user
    order by joined_at asc
    limit 1
    for update;

    if v_next_leader is not null then
      update public.alliance_members set role = 'leader' where user_id = v_next_leader;
      update public.alliances set leader_id = v_next_leader where id = v_alliance;
    else
      delete from public.alliances where id = v_alliance;
      return true;
    end if;
  end if;

  delete from public.alliance_members where alliance_id = v_alliance and user_id = v_user;
  return true;
end;
$$;

revoke all on function public.get_my_alliance() from public;
revoke all on function public.create_alliance(text) from public;
revoke all on function public.join_alliance(text) from public;
revoke all on function public.leave_alliance() from public;
grant execute on function public.get_my_alliance() to authenticated;
grant execute on function public.create_alliance(text) to authenticated;
grant execute on function public.join_alliance(text) to authenticated;
grant execute on function public.leave_alliance() to authenticated;
