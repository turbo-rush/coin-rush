-- COIN RUSH: server-authoritative Ranked seasons.
-- Run once in Supabase SQL Editor after the existing Ranked migrations.

create table if not exists public.ranked_seasons (
  id uuid primary key default gen_random_uuid(),
  season_number integer not null unique check (season_number > 0),
  name text not null,
  status text not null default 'active' check (status in ('active','completed')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create unique index if not exists ranked_seasons_one_active_idx
  on public.ranked_seasons(status) where status = 'active';

create table if not exists public.ranked_season_players (
  season_id uuid not null references public.ranked_seasons(id) on delete cascade,
  player_id uuid not null references public.profiles(id) on delete cascade,
  season_points integer not null default 0 check (season_points >= 0),
  wins integer not null default 0 check (wins >= 0),
  losses integer not null default 0 check (losses >= 0),
  draws integer not null default 0 check (draws >= 0),
  matches_played integer not null default 0 check (matches_played >= 0),
  joined_at timestamptz not null default now(),
  primary key (season_id, player_id)
);

create index if not exists ranked_season_players_board_idx
  on public.ranked_season_players(season_id, season_points desc, wins desc, joined_at asc);

create table if not exists public.ranked_season_rewards (
  season_id uuid not null references public.ranked_seasons(id) on delete cascade,
  player_id uuid not null references public.profiles(id) on delete cascade,
  placement integer not null check (placement > 0),
  title text not null,
  claimed_at timestamptz not null default now(),
  primary key (season_id, player_id)
);

alter table public.ranked_seasons enable row level security;
alter table public.ranked_season_players enable row level security;
alter table public.ranked_season_rewards enable row level security;

drop policy if exists "Anyone can read ranked seasons" on public.ranked_seasons;
create policy "Anyone can read ranked seasons" on public.ranked_seasons
  for select to authenticated using (true);

drop policy if exists "Anyone can read seasonal leaderboard" on public.ranked_season_players;
create policy "Anyone can read seasonal leaderboard" on public.ranked_season_players
  for select to authenticated using (true);

drop policy if exists "Players can read own season rewards" on public.ranked_season_rewards;
create policy "Players can read own season rewards" on public.ranked_season_rewards
  for select to authenticated using (auth.uid() = player_id);

revoke insert, update, delete on public.ranked_seasons from anon, authenticated;
revoke insert, update, delete on public.ranked_season_players from anon, authenticated;
revoke insert, update, delete on public.ranked_season_rewards from anon, authenticated;

alter table public.ranked_matches
  add column if not exists season_id uuid references public.ranked_seasons(id),
  add column if not exists season_result_applied boolean not null default false;

create or replace function public.ensure_current_ranked_season()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_number integer;
begin
  perform pg_advisory_xact_lock(hashtext('coin_rush_ranked_season'));

  select id into v_id
  from public.ranked_seasons
  where status = 'active' and ends_at > clock_timestamp()
  order by season_number desc
  limit 1
  for update;

  if found then return v_id; end if;

  update public.ranked_seasons
  set status = 'completed'
  where status = 'active';

  select coalesce(max(season_number), 0) + 1
  into v_number
  from public.ranked_seasons;

  insert into public.ranked_seasons(season_number, name, status, starts_at, ends_at)
  values (
    v_number,
    'Season ' || v_number,
    'active',
    clock_timestamp(),
    clock_timestamp() + interval '28 days'
  )
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.assign_ranked_match_season()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.season_id is null then
    new.season_id := public.ensure_current_ranked_season();
  end if;
  return new;
end;
$$;

drop trigger if exists ranked_match_assign_season on public.ranked_matches;
create trigger ranked_match_assign_season
before insert on public.ranked_matches
for each row execute function public.assign_ranked_match_season();

create or replace function public.apply_ranked_season_result()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_player_one_points integer := 0;
  v_player_two_points integer := 0;
begin
  if new.status <> 'completed'
     or old.status = 'completed'
     or new.season_result_applied
     or new.season_id is null then
    return new;
  end if;

  if new.winner_id = new.player_one_id then
    v_player_one_points := 3;
  elsif new.winner_id = new.player_two_id then
    v_player_two_points := 3;
  else
    v_player_one_points := 1;
    v_player_two_points := 1;
  end if;

  insert into public.ranked_season_players
    (season_id, player_id, season_points, wins, losses, draws, matches_played)
  values
    (new.season_id, new.player_one_id, v_player_one_points,
     case when new.winner_id = new.player_one_id then 1 else 0 end,
     case when new.winner_id = new.player_two_id then 1 else 0 end,
     case when new.winner_id is null then 1 else 0 end, 1),
    (new.season_id, new.player_two_id, v_player_two_points,
     case when new.winner_id = new.player_two_id then 1 else 0 end,
     case when new.winner_id = new.player_one_id then 1 else 0 end,
     case when new.winner_id is null then 1 else 0 end, 1)
  on conflict (season_id, player_id) do update set
    season_points = ranked_season_players.season_points + excluded.season_points,
    wins = ranked_season_players.wins + excluded.wins,
    losses = ranked_season_players.losses + excluded.losses,
    draws = ranked_season_players.draws + excluded.draws,
    matches_played = ranked_season_players.matches_played + 1;

  update public.ranked_matches
  set season_result_applied = true
  where id = new.id;

  new.season_result_applied := true;
  return new;
end;
$$;

drop trigger if exists ranked_match_apply_season_result on public.ranked_matches;
create trigger ranked_match_apply_season_result
after update of status on public.ranked_matches
for each row execute function public.apply_ranked_season_result();

create or replace function public.get_ranked_season_overview()
returns table (
  season_id uuid,
  season_number integer,
  season_name text,
  starts_at timestamptz,
  ends_at timestamptz,
  own_points integer,
  own_wins integer,
  own_losses integer,
  own_draws integer,
  own_matches integer,
  own_rank bigint,
  leaderboard jsonb
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_season_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  v_season_id := public.ensure_current_ranked_season();

  return query
  with mine as (
    select p.* from public.ranked_season_players p
    where p.season_id = v_season_id and p.player_id = auth.uid()
  ), board as (
    select row_number() over (
      order by p.season_points desc, p.wins desc, p.joined_at asc
    ) as place,
    p.player_id, coalesce(pr.username, 'Ruler') as username,
    p.season_points, p.wins, p.losses, p.draws, p.matches_played
    from public.ranked_season_players p
    join public.profiles pr on pr.id = p.player_id
    where p.season_id = v_season_id
  )
  select s.id, s.season_number, s.name, s.starts_at, s.ends_at,
    coalesce(m.season_points, 0), coalesce(m.wins, 0),
    coalesce(m.losses, 0), coalesce(m.draws, 0),
    coalesce(m.matches_played, 0),
    (select b.place from board b where b.player_id = auth.uid()),
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'rank', b.place, 'player_id', b.player_id, 'username', b.username,
        'points', b.season_points, 'wins', b.wins, 'losses', b.losses,
        'matches', b.matches_played
      ) order by b.place)
      from (select * from board order by place limit 10) b
    ), '[]'::jsonb)
  from public.ranked_seasons s
  left join mine m on true
  where s.id = v_season_id;
end;
$$;

create or replace function public.claim_ranked_season_reward(p_season_id uuid)
returns table (placement integer, reward_title text, already_claimed boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_status text;
  v_place integer;
  v_title text;
  v_existing public.ranked_season_rewards%rowtype;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  perform public.ensure_current_ranked_season();

  select status into v_status
  from public.ranked_seasons where id = p_season_id;
  if not found or v_status <> 'completed' then
    raise exception 'Season rewards are available after the season ends';
  end if;

  select ranked.place into v_place
  from (
    select p.player_id,
      row_number() over (order by p.season_points desc, p.wins desc, p.joined_at asc)::integer as place
    from public.ranked_season_players p
    where p.season_id = p_season_id
  ) ranked
  where ranked.player_id = v_uid;

  if v_place is null then raise exception 'No ranked matches recorded for this season'; end if;

  v_title := case
    when v_place = 1 then 'Season Champion'
    when v_place <= 3 then 'Royal Vanguard'
    when v_place <= 10 then 'Elite Sovereign'
    when v_place <= 50 then 'Veteran Lord'
    else 'Season Participant'
  end;

  select * into v_existing
  from public.ranked_season_rewards
  where season_id = p_season_id and player_id = v_uid;

  if found then
    return query select v_existing.placement, v_existing.title, true;
    return;
  end if;

  insert into public.ranked_season_rewards(season_id, player_id, placement, title)
  values (p_season_id, v_uid, v_place, v_title);

  return query select v_place, v_title, false;
end;
$$;

revoke all on function public.ensure_current_ranked_season() from public;
revoke all on function public.assign_ranked_match_season() from public;
revoke all on function public.apply_ranked_season_result() from public;
revoke all on function public.get_ranked_season_overview() from public;
revoke all on function public.claim_ranked_season_reward(uuid) from public;
grant execute on function public.get_ranked_season_overview() to authenticated;
grant execute on function public.claim_ranked_season_reward(uuid) to authenticated;

select public.ensure_current_ranked_season();
