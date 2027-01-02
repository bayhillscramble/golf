-- Private data: one row per round, course or settings record. Only its owner can read or change it.
create table public.docs (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('rounds', 'courses', 'settings')),
  id text not null check (length(id) between 1 and 60),
  data jsonb not null check (octet_length(data::text) < 60000),
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, id)
);
alter table public.docs enable row level security;
revoke all on public.docs from anon, authenticated;
grant select, insert, update, delete on public.docs to authenticated;
create policy "own rows" on public.docs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Live rounds. Players read them; every change goes through the functions below.
create table public.games (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  host uuid not null references auth.users on delete cascade,
  status text not null default 'lobby' check (status in ('lobby', 'live')),
  setup jsonb not null check (octet_length(setup::text) < 20000),
  created_at timestamptz not null default now()
);
create index on public.games (host);
create table public.players (
  game_id uuid not null references public.games on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  name text not null check (length(name) between 1 and 24),
  hcp numeric check (hcp between -10 and 54),
  side smallint not null default 0 check (side in (0, 1)),
  tee text check (length(tee) between 1 and 30), -- null: the tees the host picked
  joined_at timestamptz not null default clock_timestamp(),
  primary key (game_id, user_id)
);
create index on public.players (user_id);
-- ball: the player's id when everyone plays their own ball, 'team' when one ball is shared, or 'team0' and 'team1' when two teams play
create table public.holes (
  game_id uuid not null references public.games on delete cascade,
  ball text not null,
  hole smallint not null check (hole between 0 and 17),
  data jsonb not null default '{}' check (octet_length(data::text) < 3000),
  updated_at timestamptz not null default now(),
  primary key (game_id, ball, hole)
);

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;
create function private.in_game(g uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.players where game_id = g and user_id = (select auth.uid())) $$;
revoke all on function private.in_game(uuid) from public, anon;
grant execute on function private.in_game(uuid) to authenticated;

alter table public.games enable row level security;
alter table public.players enable row level security;
alter table public.holes enable row level security;
revoke all on public.games, public.players, public.holes from anon, authenticated;
grant select on public.games, public.players, public.holes to authenticated;
create policy "players read" on public.games for select to authenticated using (private.in_game(id));
create policy "players read" on public.players for select to authenticated using (private.in_game(game_id));
create policy "players read" on public.holes for select to authenticated using (private.in_game(game_id));

create function public.create_game(setup jsonb, name text, hcp numeric) returns public.games
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); g public.games; c text; abc text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  if me is null then raise exception 'signed_out'; end if;
  if coalesce(setup->>'game', '') not in ('scramble', 'best', 'alt', 'stroke') then raise exception 'bad_game'; end if;
  if (select count(*) from public.games x where x.host = me and x.created_at > now() - interval '1 day') >= 30 then raise exception 'too_many'; end if;
  loop
    select string_agg(substr(abc, 1 + (get_byte(b, i) % 31), 1), '') into c from (select extensions.gen_random_bytes(6) b) r, generate_series(0, 5) i;
    exit when not exists (select 1 from public.games x where x.code = c);
  end loop;
  insert into public.games (code, host, setup) values (c, me, create_game.setup) returning * into g;
  insert into public.players (game_id, user_id, name, hcp) values (g.id, me, left(trim(create_game.name), 24), create_game.hcp);
  return g;
end $$;

create function public.join_game(code text, name text, hcp numeric) returns public.games
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); g public.games; n int;
begin
  if me is null then raise exception 'signed_out'; end if;
  select * into g from public.games x where x.code = upper(trim(join_game.code)) and x.created_at > now() - interval '1 day' for update;
  if not found then raise exception 'no_game'; end if;
  if exists (select 1 from public.players p where p.game_id = g.id and p.user_id = me) then return g; end if;
  if g.status <> 'lobby' then raise exception 'started'; end if;
  select count(*) into n from public.players p where p.game_id = g.id;
  if n >= (case when g.setup->>'game' = 'alt' then 2 else 5 end) then raise exception 'full'; end if;
  insert into public.players (game_id, user_id, name, hcp, side) values (g.id, me, left(trim(join_game.name), 24), join_game.hcp, case when g.setup->'vs' = 'true'::jsonb and n >= 2 then 1 else 0 end);
  return g;
end $$;

create function public.set_side(game uuid, player uuid, side int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.games g where g.id = game and g.host = auth.uid() and g.status = 'lobby') then raise exception 'not_allowed'; end if;
  update public.players p set side = set_side.side where p.game_id = game and p.user_id = player;
end $$;

-- Anyone in the round can set anyone's tees, for a week
create function public.set_tee(game uuid, tee text, player uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.players q join public.games g on g.id = q.game_id
    where q.game_id = game and q.user_id = auth.uid() and g.created_at > now() - interval '7 days') then raise exception 'not_allowed'; end if;
  update public.players p set tee = left(trim(set_tee.tee), 30) where p.game_id = game and p.user_id = coalesce(set_tee.player, auth.uid());
  if not found then raise exception 'not_allowed'; end if;
end $$;

create function public.start_game(game uuid, first uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.games g where g.id = game and g.host = auth.uid() and g.status = 'lobby' for update) then raise exception 'not_allowed'; end if;
  if (select count(*) from public.players p where p.game_id = game) < 2 then raise exception 'need_players'; end if;
  if first is not null and not exists (select 1 from public.players p where p.game_id = game and p.user_id = first) then raise exception 'not_allowed'; end if;
  update public.games g set status = 'live', setup = g.setup || jsonb_build_object('first', first) where g.id = game;
end $$;

-- Leaving is only possible before the round starts. If the host leaves, the round is called off.
create function public.leave_game(game uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.games g where g.id = game and g.host = auth.uid() and g.status = 'lobby';
  delete from public.players p using public.games g where p.game_id = game and g.id = game and g.status = 'lobby' and p.user_id = auth.uid();
end $$;

-- Merge only the fields that changed, so two phones on the same hole don't undo each other. Anyone in the round can fix anyone's score
create function public.put_hole(game uuid, hole int, patch jsonb, player uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare k text;
begin
  -- your own ball, or your team's: in a scramble with two teams each side has its own
  select case when g.setup->>'game' in ('best', 'stroke') then t.user_id::text
              when g.setup->>'game' = 'scramble' and g.setup->'vs' = 'true'::jsonb then 'team' || (case when t.side = 0 then 0 else 1 end)
              else 'team' end into k
    from public.games g join public.players p on p.game_id = g.id and p.user_id = auth.uid()
    join public.players t on t.game_id = g.id and t.user_id = coalesce(put_hole.player, auth.uid())
    where g.id = game and g.status = 'live' and g.created_at > now() - interval '7 days';
  if k is null then raise exception 'not_allowed'; end if;
  if jsonb_typeof(patch) is distinct from 'object' then raise exception 'bad_patch'; end if;
  insert into public.holes as h (game_id, ball, hole, data) values (game, k, put_hole.hole, patch)
    on conflict on constraint holes_pkey do update set data = h.data || excluded.data, updated_at = now();
end $$;

create function public.delete_me() returns void language sql security definer set search_path = '' as
$$ delete from auth.users where id = auth.uid() $$;

revoke all on function public.create_game(jsonb, text, numeric), public.join_game(text, text, numeric), public.set_side(uuid, uuid, int), public.set_tee(uuid, text, uuid),
  public.start_game(uuid, uuid), public.leave_game(uuid), public.put_hole(uuid, int, jsonb, uuid), public.delete_me() from public, anon;
grant execute on function public.create_game(jsonb, text, numeric), public.join_game(text, text, numeric), public.set_side(uuid, uuid, int), public.set_tee(uuid, text, uuid),
  public.start_game(uuid, uuid), public.leave_game(uuid), public.put_hole(uuid, int, jsonb, uuid), public.delete_me() to authenticated;

alter publication supabase_realtime add table public.docs, public.games, public.players, public.holes;

-- Photos of a hole. The picture is in the private 'photos' bucket at <user>/<id>.jpg; a live round's players can see each other's.
create table public.photos (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  round text not null check (length(round) between 1 and 60),
  game_id uuid references public.games on delete set null,
  hole smallint not null check (hole between 0 and 17),
  created_at timestamptz not null default now()
);
create index on public.photos (user_id);
create index on public.photos (game_id);
create function private.photo_room() returns boolean language sql stable security definer set search_path = '' as
$$ select count(*) < 300 from public.photos where user_id = (select auth.uid()) $$;
create function private.photo_mine(path text) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.photos p where p.user_id = (select auth.uid()) and p.user_id || '/' || p.id || '.jpg' = path) $$;
create function private.photo_seen(path text) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.photos p where p.user_id || '/' || p.id || '.jpg' = path and (p.user_id = (select auth.uid()) or private.in_game(p.game_id))) $$;
revoke all on function private.photo_room(), private.photo_mine(text), private.photo_seen(text) from public, anon;
grant execute on function private.photo_room(), private.photo_mine(text), private.photo_seen(text) to authenticated;
alter table public.photos enable row level security;
revoke all on public.photos from anon, authenticated;
grant select, insert, delete on public.photos to authenticated;
create policy "mine or my game" on public.photos for select to authenticated using (user_id = (select auth.uid()) or private.in_game(game_id));
create policy "add mine" on public.photos for insert to authenticated with check (user_id = (select auth.uid()) and (game_id is null or private.in_game(game_id)) and private.photo_room());
create policy "delete mine" on public.photos for delete to authenticated using (user_id = (select auth.uid()));
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('photos', 'photos', false, 2097152, array['image/jpeg']);
create policy "photos read" on storage.objects for select to authenticated using (bucket_id = 'photos' and private.photo_seen(name));
create policy "photos add" on storage.objects for insert to authenticated with check (bucket_id = 'photos' and private.photo_mine(name));
create policy "photos delete" on storage.objects for delete to authenticated using (bucket_id = 'photos' and private.photo_mine(name));

-- Profile pictures: an animal ('a:3') or a small square photo. The others in a round can see them.
create table public.pics (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  pic text not null check (length(pic) <= 30000 and (pic ~ '^a:[0-9]{1,2}$' or pic ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$')),
  updated_at timestamptz not null default now()
);
alter table public.pics enable row level security;
revoke all on public.pics from anon, authenticated;
grant select, insert, update, delete on public.pics to authenticated;
create policy "own picture" on public.pics for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create function public.pics_in(game uuid) returns table (user_id uuid, pic text)
language sql stable security definer set search_path = '' as $$
  select c.user_id, c.pic from public.pics c join public.players p on p.user_id = c.user_id
  where p.game_id = pics_in.game and exists (select 1 from public.players q where q.game_id = pics_in.game and q.user_id = auth.uid())
$$;
revoke all on function public.pics_in(uuid) from public, anon;
grant execute on function public.pics_in(uuid) to authenticated;

-- Accounts made by tests/live.test.js. They and everyone else never see each other
create function private.is_test(u uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from auth.users a where a.id = u and a.email like 'livecheck%@example.com') $$;
revoke all on function private.is_test(uuid) from public, anon;

-- Rounds that are waiting to start, the latest from each host, so anyone with an account can join without being sent a link
create function public.open_rounds() returns table (code text, game text, course text, holes int, nine text, host text, pic text, players text[], taken boolean, made timestamptz)
language sql stable security definer set search_path = '' as $$
  select g.code, g.setup->>'game', left(g.setup->'course'->>'name', 80),
    case when g.setup->>'nine' in ('front', 'back') then 9 when jsonb_typeof(g.setup->'course'->'pars') = 'array' then jsonb_array_length(g.setup->'course'->'pars') end,
    g.setup->>'nine', h.name, (select c.pic from public.pics c where c.user_id = g.host),
    (select array_agg(p.name order by p.joined_at) from public.players p where p.game_id = g.id and p.user_id <> g.host),
    (select count(*) from public.players p where p.game_id = g.id) >= (case when g.setup->>'game' = 'alt' then 2 else 5 end),
    g.created_at
  from (select distinct on (x.host) x.* from public.games x where x.created_at > now() - interval '12 hours' order by x.host, x.created_at desc) g
  join public.players h on h.game_id = g.id and h.user_id = g.host
  where auth.uid() is not null and g.host <> auth.uid() and g.status = 'lobby' and private.is_test(g.host) = private.is_test(auth.uid())
  order by g.created_at desc limit 20
$$;
revoke all on function public.open_rounds() from public, anon;
grant execute on function public.open_rounds() to authenticated;

-- Everyone with an account can see everyone's finished rounds and handicap, for Insights. Notes stay private.
create function public.golfers() returns table (id uuid, name text, hcp numeric, goal numeric, pic text, rounds jsonb)
language sql stable security definer set search_path = '' as $$
  select s.user_id, left(btrim(s.data->>'name'), 24),
    case when jsonb_typeof(s.data->'startHcp') = 'number' then (s.data->>'startHcp')::numeric end,
    case when jsonb_typeof(s.data->'goal') = 'number' then (s.data->>'goal')::numeric end,
    (select c.pic from public.pics c where c.user_id = s.user_id),
    coalesce((select jsonb_agg(r.data - 'notes') from (
      select d.data from public.docs d where d.user_id = s.user_id and d.kind = 'rounds' and d.data->>'status' = 'done'
      order by d.data->>'date' desc limit 200) r), '[]'::jsonb)
  from public.docs s
  where auth.uid() is not null and s.kind = 'settings' and s.id = 'profile' and btrim(coalesce(s.data->>'name', '')) <> ''
    and private.is_test(s.user_id) = private.is_test(auth.uid())
  order by s.updated_at desc limit 100
$$;
revoke all on function public.golfers() from public, anon;
grant execute on function public.golfers() to authenticated;

-- Clubhouse: rounds people chose to post. Everyone signed in can see them, only through the functions below, which never give out an account's id.
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  round text not null check (length(round) between 1 and 60),
  name text not null check (length(name) between 1 and 24),
  course text not null check (length(course) between 1 and 60),
  score smallint not null check (score between 9 and 300),
  over smallint not null check (over between -40 and 230),
  holes smallint not null check (holes in (9, 18)),
  game text check (game in ('scramble', 'best', 'alt')),
  played date not null,
  marks smallint[] check (cardinality(marks) in (9, 18)),
  tag text check (tag in ('ace', 'eagle', 'best', 'expected', 'birdies')), -- what was worth calling out, with its number
  val numeric(4, 1),
  more jsonb check (more is null or (jsonb_typeof(more) = 'object' and length(more::text) < 1500)), -- pars, a best ball team's scores, tees, putts, greens, fairways, penalties, weather
  created_at timestamptz not null default now(),
  unique (user_id, round)
);
create index on public.posts (created_at desc);
create index on public.posts (round);
create table public.cheers (
  post_id uuid not null references public.posts on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index on public.cheers (user_id);
-- Reporting a post hides that person from you; three different people reporting a post hides it from everyone
create table public.reports (
  post_id uuid not null references public.posts on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index on public.reports (user_id);
create table public.hides (
  user_id uuid not null references auth.users on delete cascade,
  hidden uuid not null references auth.users on delete cascade,
  primary key (user_id, hidden)
);
create index on public.hides (hidden);
alter table public.posts enable row level security;
alter table public.cheers enable row level security;
alter table public.reports enable row level security;
alter table public.hides enable row level security;
revoke all on public.posts, public.cheers, public.reports, public.hides from anon, authenticated;

-- The round a post is about. A copy kept for someone else in the round has their id on the end
create function private.round_of(round text) returns text language sql immutable set search_path = '' as
$$ select regexp_replace(round, '-[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$', '') $$;
revoke all on function private.round_of(text) from public, anon, authenticated;
-- Whether two people's posts are the same card: one ball played by a team, or a best ball side that lists them both
create function private.same_card(p public.posts, q public.posts) returns boolean language sql immutable set search_path = '' as $$
  select p.user_id <> q.user_id and p.game = q.game and private.round_of(p.round) = private.round_of(q.round)
    and case when p.game = 'best' then q.more -> 'balls' @> jsonb_build_array(jsonb_build_object('n', p.name)) and p.more -> 'balls' @> jsonb_build_array(jsonb_build_object('n', q.name))
      else p.marks is not distinct from q.marks end
$$;
revoke all on function private.same_card(public.posts, public.posts) from public, anon, authenticated;
create function public.club_feed(before timestamptz default null, lim int default 20)
returns table (id uuid, name text, course text, score smallint, over smallint, holes smallint, game text, played date, marks smallint[], tag text, val numeric, more jsonb, created_at timestamptz, mine boolean, round text, cheers int, cheered boolean, pic text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, p.course, p.score, p.over, p.holes, p.game, p.played, p.marks, p.tag, p.val,
    -- whoever finished last has everyone's scores
    p.more || coalesce((select jsonb_build_object('balls', q.more -> 'balls') from public.posts q where p.game = 'best' and q.created_at > p.created_at and private.same_card(p, q) order by q.created_at desc limit 1), '{}'),
    p.created_at, p.user_id = auth.uid(), case when p.user_id = auth.uid() then p.round end,
    (select count(*)::int from public.cheers c where c.post_id = p.id), exists (select 1 from public.cheers c where c.post_id = p.id and c.user_id = auth.uid()),
    (select x.pic from public.pics x where x.user_id = p.user_id)
  from public.posts p
  where auth.uid() is not null and (club_feed.before is null or p.created_at < club_feed.before)
    and private.is_test(p.user_id) = private.is_test(auth.uid())
    and (p.user_id = auth.uid() or (not exists (select 1 from public.hides h where h.user_id = auth.uid() and h.hidden = p.user_id)
      and (select count(*) from public.reports r where r.post_id = p.id) < 3
      -- one card for a team: when teammates all post the same round, show yours, or else the first
      and not (p.game in ('scramble', 'alt', 'best') and exists (select 1 from public.posts q where private.same_card(p, q)
        and (q.user_id = auth.uid() or (q.created_at, q.id) < (p.created_at, p.id))))))
  order by p.created_at desc limit least(greatest(coalesce(lim, 20), 1), 50)
$$;
create function public.club_mine() returns setof text language sql stable security definer set search_path = '' as
$$ select p.round from public.posts p where p.user_id = auth.uid() $$;
create function public.club_post(round text, name text, course text, score int, over int, holes int, game text, played date, marks int[], tag text, val numeric, more jsonb default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'signed_out'; end if;
  if (select count(*) from public.posts p where p.user_id = me and p.created_at > now() - interval '1 day' and p.round <> club_post.round) >= 10 then raise exception 'too_many'; end if;
  insert into public.posts (user_id, round, name, course, score, over, holes, game, played, marks, tag, val, more)
    values (me, club_post.round, left(trim(club_post.name), 24), left(trim(club_post.course), 60), club_post.score, club_post.over, club_post.holes, club_post.game, club_post.played, club_post.marks, club_post.tag, club_post.val, club_post.more)
    on conflict on constraint posts_user_id_round_key do update set name = excluded.name, course = excluded.course, score = excluded.score, over = excluded.over, holes = excluded.holes, game = excluded.game, played = excluded.played, marks = excluded.marks, tag = excluded.tag, val = excluded.val, more = excluded.more;
end $$;
create function public.club_unpost(round text) returns void language sql security definer set search_path = '' as
$$ delete from public.posts p where p.user_id = auth.uid() and p.round = club_unpost.round $$;
create function public.club_cheer(post uuid, yes boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'signed_out'; end if;
  if yes then insert into public.cheers (post_id, user_id) select p.id, auth.uid() from public.posts p where p.id = post and p.user_id <> auth.uid() on conflict do nothing;
  else delete from public.cheers c where c.post_id = post and c.user_id = auth.uid(); end if;
end $$;
create function public.club_report(post uuid) returns void language plpgsql security definer set search_path = '' as $$
declare them uuid;
begin
  select p.user_id into them from public.posts p where p.id = post and p.user_id <> auth.uid();
  if them is null then return; end if;
  insert into public.reports (post_id, user_id) values (post, auth.uid()) on conflict do nothing;
  insert into public.hides (user_id, hidden) values (auth.uid(), them) on conflict do nothing;
end $$;
revoke all on function public.club_feed(timestamptz, int), public.club_mine(), public.club_post(text, text, text, int, int, int, text, date, int[], text, numeric, jsonb), public.club_unpost(text), public.club_cheer(uuid, boolean), public.club_report(uuid) from public, anon;
grant execute on function public.club_feed(timestamptz, int), public.club_mine(), public.club_post(text, text, text, int, int, int, text, date, int[], text, numeric, jsonb), public.club_unpost(text), public.club_cheer(uuid, boolean), public.club_report(uuid) to authenticated;

-- When each person last opened the app, and on how many days. Only the owner can read it, in the dashboard: the app can write it and nobody can read it back.
create table public.seen (
  user_id uuid primary key references auth.users on delete cascade,
  last_at timestamptz not null default now(),
  days int not null default 1
);
alter table public.seen enable row level security;
revoke all on public.seen from anon, authenticated;
create function public.seen_now() returns void language sql security definer set search_path = '' as $$
  insert into public.seen as s (user_id) select auth.uid() where auth.uid() is not null
  on conflict (user_id) do update set last_at = now(), days = s.days + case when (s.last_at at time zone 'America/New_York')::date < (now() at time zone 'America/New_York')::date then 1 else 0 end
$$;
revoke all on function public.seen_now() from public, anon;
grant execute on function public.seen_now() to authenticated;

-- New accounts need the invite code. It is kept here only, never in the app's files. To change it: update private.invite set code = '...';
create table private.invite (
  one boolean primary key default true check (one),
  code text not null check (code ~ '[A-Za-z0-9]')
);
alter table private.invite enable row level security;
revoke all on private.invite from public, anon, authenticated;
create function private.check_invite() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  given text := new.raw_user_meta_data ->> 'invite';
begin
  if tg_op = 'INSERT' and not exists (
    select 1 from private.invite i
    where regexp_replace(upper(i.code), '[^A-Z0-9]', '', 'g') = regexp_replace(upper(coalesce(given, '')), '[^A-Z0-9]', '', 'g')
  ) then
    raise exception 'wrong invite code';
  end if;
  new.raw_user_meta_data := new.raw_user_meta_data - 'invite';
  return new;
end $$;
revoke all on function private.check_invite() from public, anon, authenticated;
create trigger check_invite before insert or update of raw_user_meta_data on auth.users for each row execute function private.check_invite();
