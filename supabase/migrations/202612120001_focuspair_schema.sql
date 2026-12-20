-- FocusPair: private multi-user study circles, collaboration, storage and realtime.
create extension if not exists pgcrypto;

create type public.member_role as enum ('owner','member');
create type public.record_visibility as enum ('private','circle');
create type public.focus_status as enum ('running','paused','finished');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text check (char_length(display_name) between 1 and 80),
  avatar_url text,
  avatar_color text not null default '#ddd6ff',
  active_circle_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.circles (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  invite_code text not null unique check (char_length(invite_code) between 6 and 8),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles add constraint profiles_active_circle_fk foreign key(active_circle_id) references public.circles(id) on delete set null;

create table public.circle_members (
  circle_id uuid not null references public.circles(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.member_role not null default 'member',
  joined_at timestamptz not null default now(),
  primary key(circle_id,user_id)
);

create table public.circle_invites (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles(id) on delete cascade,
  code text not null unique,
  created_by uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz,
  max_uses integer check (max_uses is null or max_uses > 0),
  use_count integer not null default 0 check (use_count >= 0),
  created_at timestamptz not null default now()
);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  circle_id uuid references public.circles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  target_value numeric not null default 1 check (target_value > 0),
  current_value numeric not null default 0 check (current_value >= 0),
  unit text,
  visibility public.record_visibility not null default 'private',
  target_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((visibility='private' and circle_id is null) or (visibility='circle' and circle_id is not null))
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  circle_id uuid references public.circles(id) on delete cascade,
  goal_id uuid references public.goals(id) on delete set null,
  assignee_id uuid references public.profiles(id) on delete set null,
  title text not null check (char_length(title) between 1 and 200),
  label text,
  due_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.diary_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  circle_id uuid references public.circles(id) on delete cascade,
  mood text check (mood is null or mood in ('amazing','good','okay','tired','tough')),
  stickers text[] not null default '{}',
  achievement text not null check (char_length(achievement) between 1 and 500),
  reflection text,
  tomorrow_focus text,
  visibility public.record_visibility not null default 'private',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((visibility='private' and circle_id is null) or (visibility='circle' and circle_id is not null))
);

create table public.diary_photos (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.diary_entries(id) on delete cascade,
  storage_path text not null unique,
  caption text,
  sort_order smallint not null default 0 check (sort_order between 0 and 20),
  created_at timestamptz not null default now()
);

create table public.diary_reactions (
  entry_id uuid not null references public.diary_entries(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  circle_id uuid references public.circles(id) on delete cascade,
  emoji text not null default '💗',
  created_at timestamptz not null default now(),
  primary key(entry_id,user_id)
);

create table public.habits (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  circle_id uuid references public.circles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  emoji text not null default '🌱',
  schedule jsonb not null default '{"days":[0,1,2,3,4,5,6]}'::jsonb,
  visibility public.record_visibility not null default 'private',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((visibility='private' and circle_id is null) or (visibility='circle' and circle_id is not null))
);

create table public.habit_checkins (
  id uuid primary key default gen_random_uuid(),
  habit_id uuid not null references public.habits(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  circle_id uuid references public.circles(id) on delete cascade,
  checkin_date date not null default current_date,
  note text,
  created_at timestamptz not null default now(),
  unique(habit_id,user_id,checkin_date)
);

create table public.focus_sessions (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  label text not null check (char_length(label) between 1 and 120),
  duration_seconds integer not null check (duration_seconds between 60 and 28800),
  remaining_seconds integer check (remaining_seconds between 0 and 28800),
  status public.focus_status not null default 'running',
  started_at timestamptz,
  paused_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  circle_id uuid references public.circles(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete cascade,
  goal_id uuid references public.goals(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  remind_at timestamptz not null,
  recurrence_text text,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index circle_members_user_idx on public.circle_members(user_id);
create index tasks_circle_due_idx on public.tasks(circle_id,due_at);
create index diary_entries_circle_created_idx on public.diary_entries(circle_id,created_at desc);
create index diary_entries_user_idx on public.diary_entries(user_id,created_at desc);
create index habit_checkins_habit_date_idx on public.habit_checkins(habit_id,checkin_date desc);
create index focus_sessions_circle_status_idx on public.focus_sessions(circle_id,status,updated_at desc);
create index reminders_user_due_idx on public.reminders(user_id,enabled,remind_at);

create or replace function public.set_updated_at() returns trigger language plpgsql set search_path='' as $$ begin new.updated_at=now(); return new; end $$;
create trigger profiles_updated before update on public.profiles for each row execute function public.set_updated_at();
create trigger circles_updated before update on public.circles for each row execute function public.set_updated_at();
create trigger goals_updated before update on public.goals for each row execute function public.set_updated_at();
create trigger tasks_updated before update on public.tasks for each row execute function public.set_updated_at();
create trigger diary_updated before update on public.diary_entries for each row execute function public.set_updated_at();
create trigger habits_updated before update on public.habits for each row execute function public.set_updated_at();
create trigger focus_updated before update on public.focus_sessions for each row execute function public.set_updated_at();
create trigger reminders_updated before update on public.reminders for each row execute function public.set_updated_at();

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path='' as $$
begin insert into public.profiles(id,display_name) values(new.id,coalesce(new.raw_user_meta_data->>'display_name',split_part(new.email,'@',1))); return new; end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Backfill profiles for users who signed up before this migration was applied.
insert into public.profiles(id,display_name)
select
  users.id,
  coalesce(users.raw_user_meta_data->>'display_name',split_part(users.email,'@',1),'Friend')
from auth.users as users
on conflict(id) do nothing;

create or replace function public.is_circle_member(target_circle uuid,target_user uuid default auth.uid()) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.circle_members where circle_id=target_circle and user_id=target_user)
$$;
create or replace function public.is_circle_owner(target_circle uuid,target_user uuid default auth.uid()) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.circle_members where circle_id=target_circle and user_id=target_user and role='owner')
$$;
grant execute on function public.is_circle_member(uuid,uuid) to authenticated;
grant execute on function public.is_circle_owner(uuid,uuid) to authenticated;

create or replace function public.create_circle(circle_name text) returns text language plpgsql security definer set search_path='' as $$
declare new_id uuid:=gen_random_uuid(); new_code text:=upper(substr(replace(gen_random_uuid()::text,'-',''),1,6));
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  insert into public.circles(id,name,owner_id,invite_code) values(new_id,trim(circle_name),auth.uid(),new_code);
  insert into public.circle_members(circle_id,user_id,role) values(new_id,auth.uid(),'owner');
  insert into public.circle_invites(circle_id,code,created_by) values(new_id,new_code,auth.uid());
  update public.profiles set active_circle_id=new_id where id=auth.uid();
  return new_code;
end $$;
grant execute on function public.create_circle(text) to authenticated;

create or replace function public.join_circle(code text) returns uuid language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select circle_id into target from public.circle_invites where upper(circle_invites.code)=upper(trim(join_circle.code)) and (expires_at is null or expires_at>now()) and (max_uses is null or use_count<max_uses) for update;
  if target is null then raise exception 'Invite code is invalid or expired'; end if;
  insert into public.circle_members(circle_id,user_id,role) values(target,auth.uid(),'member') on conflict do nothing;
  update public.circle_invites set use_count=use_count+1 where circle_id=target and upper(circle_invites.code)=upper(trim(join_circle.code));
  update public.profiles set active_circle_id=coalesce(active_circle_id,target) where id=auth.uid();
  return target;
end $$;
grant execute on function public.join_circle(text) to authenticated;

alter table public.profiles enable row level security;
alter table public.circles enable row level security;
alter table public.circle_members enable row level security;
alter table public.circle_invites enable row level security;
alter table public.goals enable row level security;
alter table public.tasks enable row level security;
alter table public.diary_entries enable row level security;
alter table public.diary_photos enable row level security;
alter table public.diary_reactions enable row level security;
alter table public.habits enable row level security;
alter table public.habit_checkins enable row level security;
alter table public.focus_sessions enable row level security;
alter table public.reminders enable row level security;

create policy profiles_read on public.profiles for select to authenticated using(id=auth.uid() or exists(select 1 from public.circle_members mine join public.circle_members theirs on theirs.circle_id=mine.circle_id where mine.user_id=auth.uid() and theirs.user_id=profiles.id));
create policy profiles_update on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
create policy circles_read on public.circles for select to authenticated using(public.is_circle_member(id));
create policy circles_update on public.circles for update to authenticated using(public.is_circle_owner(id)) with check(public.is_circle_owner(id));
create policy circles_delete on public.circles for delete to authenticated using(public.is_circle_owner(id));
create policy members_read on public.circle_members for select to authenticated using(public.is_circle_member(circle_id));
create policy members_update on public.circle_members for update to authenticated using(public.is_circle_owner(circle_id)) with check(public.is_circle_owner(circle_id));
create policy members_delete on public.circle_members for delete to authenticated using(user_id=auth.uid() or public.is_circle_owner(circle_id));
create policy invites_read on public.circle_invites for select to authenticated using(public.is_circle_member(circle_id));
create policy invites_manage on public.circle_invites for all to authenticated using(public.is_circle_owner(circle_id)) with check(public.is_circle_owner(circle_id) and created_by=auth.uid());

create policy goals_read on public.goals for select to authenticated using(owner_id=auth.uid() or (circle_id is not null and public.is_circle_member(circle_id)));
create policy goals_insert on public.goals for insert to authenticated with check(owner_id=auth.uid() and (circle_id is null or public.is_circle_member(circle_id)));
create policy goals_update on public.goals for update to authenticated using(owner_id=auth.uid() or (circle_id is not null and public.is_circle_member(circle_id))) with check(owner_id=auth.uid() or (circle_id is not null and public.is_circle_member(circle_id)));
create policy goals_delete on public.goals for delete to authenticated using(owner_id=auth.uid() or (circle_id is not null and public.is_circle_owner(circle_id)));

create policy tasks_read on public.tasks for select to authenticated using(owner_id=auth.uid() or assignee_id=auth.uid() or (circle_id is not null and public.is_circle_member(circle_id)));
create policy tasks_insert on public.tasks for insert to authenticated with check(owner_id=auth.uid() and (circle_id is null or public.is_circle_member(circle_id)));
create policy tasks_update on public.tasks for update to authenticated using(owner_id=auth.uid() or assignee_id=auth.uid() or (circle_id is not null and public.is_circle_member(circle_id))) with check(circle_id is null or public.is_circle_member(circle_id));
create policy tasks_delete on public.tasks for delete to authenticated using(owner_id=auth.uid() or (circle_id is not null and public.is_circle_owner(circle_id)));

create policy diary_read on public.diary_entries for select to authenticated using(user_id=auth.uid() or (visibility='circle' and circle_id is not null and public.is_circle_member(circle_id)));
create policy diary_insert on public.diary_entries for insert to authenticated with check(user_id=auth.uid() and (circle_id is null or public.is_circle_member(circle_id)));
create policy diary_update on public.diary_entries for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid() and (circle_id is null or public.is_circle_member(circle_id)));
create policy diary_delete on public.diary_entries for delete to authenticated using(user_id=auth.uid());
create policy photos_read on public.diary_photos for select to authenticated using(exists(select 1 from public.diary_entries d where d.id=entry_id and (d.user_id=auth.uid() or (d.visibility='circle' and public.is_circle_member(d.circle_id)))));
create policy photos_insert on public.diary_photos for insert to authenticated with check(exists(select 1 from public.diary_entries d where d.id=entry_id and d.user_id=auth.uid()));
create policy photos_update on public.diary_photos for update to authenticated using(exists(select 1 from public.diary_entries d where d.id=entry_id and d.user_id=auth.uid()));
create policy photos_delete on public.diary_photos for delete to authenticated using(exists(select 1 from public.diary_entries d where d.id=entry_id and d.user_id=auth.uid()));
create policy reactions_read on public.diary_reactions for select to authenticated using(circle_id is not null and public.is_circle_member(circle_id));
create policy reactions_insert on public.diary_reactions for insert to authenticated with check(user_id=auth.uid() and circle_id is not null and public.is_circle_member(circle_id) and exists(select 1 from public.diary_entries d where d.id=entry_id and d.circle_id=diary_reactions.circle_id and d.visibility='circle'));
create policy reactions_delete on public.diary_reactions for delete to authenticated using(user_id=auth.uid());

create policy habits_read on public.habits for select to authenticated using(owner_id=auth.uid() or (circle_id is not null and public.is_circle_member(circle_id)));
create policy habits_insert on public.habits for insert to authenticated with check(owner_id=auth.uid() and (circle_id is null or public.is_circle_member(circle_id)));
create policy habits_update on public.habits for update to authenticated using(owner_id=auth.uid() or (circle_id is not null and public.is_circle_member(circle_id))) with check(circle_id is null or public.is_circle_member(circle_id));
create policy habits_delete on public.habits for delete to authenticated using(owner_id=auth.uid() or (circle_id is not null and public.is_circle_owner(circle_id)));
create policy checkins_read on public.habit_checkins for select to authenticated using(user_id=auth.uid() or (circle_id is not null and public.is_circle_member(circle_id)));
create policy checkins_insert on public.habit_checkins for insert to authenticated with check(user_id=auth.uid() and (circle_id is null or public.is_circle_member(circle_id)) and exists(select 1 from public.habits h where h.id=habit_id and (h.owner_id=auth.uid() or public.is_circle_member(h.circle_id))));
create policy checkins_delete on public.habit_checkins for delete to authenticated using(user_id=auth.uid());

create policy focus_read on public.focus_sessions for select to authenticated using(public.is_circle_member(circle_id));
create policy focus_insert on public.focus_sessions for insert to authenticated with check(owner_id=auth.uid() and public.is_circle_member(circle_id));
create policy focus_update on public.focus_sessions for update to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid() and public.is_circle_member(circle_id));
create policy focus_delete on public.focus_sessions for delete to authenticated using(owner_id=auth.uid());
create policy reminders_all on public.reminders for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid() and (circle_id is null or public.is_circle_member(circle_id)));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('diary-media','diary-media',false,6291456,array['image/jpeg','image/png','image/webp']) on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
create policy diary_media_insert on storage.objects for insert to authenticated with check(bucket_id='diary-media' and (storage.foldername(name))[2]=auth.uid()::text and public.is_circle_member(((storage.foldername(name))[1])::uuid));
create policy diary_media_read on storage.objects for select to authenticated using(bucket_id='diary-media' and exists(select 1 from public.diary_photos p join public.diary_entries d on d.id=p.entry_id where p.storage_path=name and (d.user_id=auth.uid() or (d.visibility='circle' and public.is_circle_member(d.circle_id)))));
create policy diary_media_update on storage.objects for update to authenticated using(bucket_id='diary-media' and (storage.foldername(name))[2]=auth.uid()::text);
create policy diary_media_delete on storage.objects for delete to authenticated using(bucket_id='diary-media' and (storage.foldername(name))[2]=auth.uid()::text);

do $$ declare t text; begin
  foreach t in array array['tasks','goals','diary_entries','diary_reactions','habits','habit_checkins','focus_sessions','reminders'] loop
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then execute format('alter publication supabase_realtime add table public.%I',t); end if;
  end loop;
end $$;
