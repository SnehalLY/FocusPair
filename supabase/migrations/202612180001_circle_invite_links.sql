-- Secure, shareable circle invitation links.
-- Raw tokens are returned once and only their SHA-256 digests are persisted.

create table public.circle_invite_links (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles(id) on delete cascade,
  token_hash bytea not null unique,
  created_by uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz not null,
  max_uses integer not null default 20 check (max_uses > 0),
  use_count integer not null default 0 check (use_count >= 0),
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index circle_invite_links_circle_active_idx
  on public.circle_invite_links(circle_id, expires_at desc)
  where revoked_at is null;

alter table public.circle_invite_links enable row level security;
revoke all on table public.circle_invite_links from anon, authenticated;

create or replace function public.create_circle_invite_link(target_circle uuid)
returns table(invite_token text, invite_expires_at timestamptz)
language plpgsql
security definer
set search_path=''
as $$
declare
  generated_token text;
  generated_expiry timestamptz := now() + interval '7 days';
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode='42501';
  end if;

  if not public.is_circle_owner(target_circle, auth.uid()) then
    raise exception 'Only the circle owner can create invite links' using errcode='42501';
  end if;

  -- The circle row is the shared mutex for every create/revoke operation.
  -- PostgreSQL holds this lock until transaction end, so overlapping operations
  -- are linearized: the last operation to acquire the lock defines the final
  -- active-link state for this circle.
  perform 1 from public.circles where id=target_circle for update;

  if not found then
    raise exception 'Circle not found';
  end if;

  update public.circle_invite_links
    set revoked_at=now()
    where circle_id=target_circle and revoked_at is null and expires_at>now();

  generated_token := encode(extensions.gen_random_bytes(32), 'hex');

  insert into public.circle_invite_links(
    circle_id,
    token_hash,
    created_by,
    expires_at,
    max_uses
  ) values (
    target_circle,
    extensions.digest(generated_token, 'sha256'),
    auth.uid(),
    generated_expiry,
    20
  );

  return query select generated_token, generated_expiry;
end
$$;

create or replace function public.preview_circle_invite(invite_token text)
returns table(circle_name text, invite_expires_at timestamptz)
language plpgsql
stable
security definer
set search_path=''
as $$
declare
  normalized_token text := lower(trim(coalesce(invite_token, '')));
begin
  if normalized_token !~ '^[0-9a-f]{64}$' then
    return;
  end if;

  return query
    select c.name, invitation.expires_at
    from public.circle_invite_links invitation
    join public.circles c on c.id=invitation.circle_id
    where invitation.token_hash=extensions.digest(normalized_token, 'sha256')
      and invitation.revoked_at is null
      and invitation.expires_at>now()
      and (
        invitation.use_count<invitation.max_uses
        or (
          auth.uid() is not null
          and public.is_circle_member(invitation.circle_id, auth.uid())
        )
      )
    limit 1;
end
$$;

create or replace function public.redeem_circle_invite(invite_token text)
returns uuid
language plpgsql
security definer
set search_path=''
as $$
declare
  normalized_token text := lower(trim(coalesce(invite_token, '')));
  invitation_id uuid;
  target_circle uuid;
  inserted_circle uuid;
  current_uses integer;
  allowed_uses integer;
  already_member boolean;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode='42501';
  end if;

  if normalized_token !~ '^[0-9a-f]{64}$' then
    raise exception 'Invite link is invalid or unavailable';
  end if;

  select invitation.id, invitation.circle_id, invitation.use_count, invitation.max_uses
    into invitation_id, target_circle, current_uses, allowed_uses
    from public.circle_invite_links invitation
    where invitation.token_hash=extensions.digest(normalized_token, 'sha256')
      and invitation.revoked_at is null
      and invitation.expires_at>now()
    for update;

  if invitation_id is null then
    raise exception 'Invite link is invalid or unavailable';
  end if;

  select public.is_circle_member(target_circle, auth.uid()) into already_member;

  if already_member then
    update public.profiles
      set active_circle_id=target_circle
      where id=auth.uid();
    return target_circle;
  end if;

  if current_uses>=allowed_uses then
    raise exception 'Invite link is invalid or unavailable';
  end if;

  insert into public.circle_members(circle_id, user_id, role)
    values(target_circle, auth.uid(), 'member')
    on conflict do nothing
    returning circle_id into inserted_circle;

  if inserted_circle is not null then
    update public.circle_invite_links
      set use_count=use_count+1
      where id=invitation_id;
  end if;

  update public.profiles
    set active_circle_id=target_circle
    where id=auth.uid();

  return target_circle;
end
$$;

create or replace function public.revoke_circle_invite_links(target_circle uuid)
returns integer
language plpgsql
security definer
set search_path=''
as $$
declare
  revoked_count integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode='42501';
  end if;

  if not public.is_circle_owner(target_circle, auth.uid()) then
    raise exception 'Only the circle owner can disable invite links' using errcode='42501';
  end if;

  -- Use the same per-circle row lock as creation. This makes create/create,
  -- create/revoke, and revoke/create outcomes follow lock acquisition order.
  perform 1 from public.circles where id=target_circle for update;

  if not found then
    raise exception 'Circle not found';
  end if;

  update public.circle_invite_links
    set revoked_at=now()
    where circle_id=target_circle and revoked_at is null and expires_at>now();

  get diagnostics revoked_count = row_count;
  return revoked_count;
end
$$;

create or replace function public.get_circle_invite_link_metadata(target_circle uuid)
returns table(
  invite_id uuid,
  circle_id uuid,
  invite_expires_at timestamptz,
  max_uses integer,
  use_count integer,
  revoked_at timestamptz,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path=''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode='42501';
  end if;

  if not public.is_circle_owner(target_circle, auth.uid()) then
    raise exception 'Only the circle owner can inspect invite links' using errcode='42501';
  end if;

  return query
    select
      invitation.id,
      invitation.circle_id,
      invitation.expires_at,
      invitation.max_uses,
      invitation.use_count,
      invitation.revoked_at,
      invitation.created_at
    from public.circle_invite_links invitation
    where invitation.circle_id=target_circle
    order by invitation.created_at desc
    limit 1;
end
$$;

revoke all on function public.create_circle_invite_link(uuid) from public;
revoke all on function public.preview_circle_invite(text) from public;
revoke all on function public.redeem_circle_invite(text) from public;
revoke all on function public.revoke_circle_invite_links(uuid) from public;
revoke all on function public.get_circle_invite_link_metadata(uuid) from public;

grant execute on function public.create_circle_invite_link(uuid) to authenticated;
grant execute on function public.preview_circle_invite(text) to anon, authenticated;
grant execute on function public.redeem_circle_invite(text) to authenticated;
grant execute on function public.revoke_circle_invite_links(uuid) to authenticated;
grant execute on function public.get_circle_invite_link_metadata(uuid) to authenticated;

-- Preserve legacy code joining while preventing an existing member from
-- consuming another use of a limited code.
create or replace function public.join_circle(code text)
returns uuid
language plpgsql
security definer
set search_path=''
as $$
declare
  target_invite uuid;
  target_circle uuid;
  inserted_circle uuid;
  already_member boolean;
  current_uses integer;
  allowed_uses integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select invitation.id, invitation.circle_id, invitation.use_count, invitation.max_uses
    into target_invite, target_circle, current_uses, allowed_uses
    from public.circle_invites invitation
    where upper(invitation.code)=upper(trim(join_circle.code))
      and (invitation.expires_at is null or invitation.expires_at>now())
    for update;

  if target_invite is null then
    raise exception 'Invite code is invalid or expired';
  end if;

  select public.is_circle_member(target_circle, auth.uid()) into already_member;

  if already_member then
    return target_circle;
  end if;

  if allowed_uses is not null and current_uses>=allowed_uses then
    raise exception 'Invite code is invalid or expired';
  end if;

  insert into public.circle_members(circle_id, user_id, role)
    values(target_circle, auth.uid(), 'member')
    on conflict do nothing
    returning circle_id into inserted_circle;

  if inserted_circle is not null then
    update public.circle_invites
      set use_count=use_count+1
      where id=target_invite;
  end if;

  update public.profiles
    set active_circle_id=coalesce(active_circle_id, target_circle)
    where id=auth.uid();

  return target_circle;
end
$$;

revoke all on function public.join_circle(text) from public;
grant execute on function public.join_circle(text) to authenticated;
