-- =====================================================================
-- CRM agence : schéma Supabase complet (V4)
-- À exécuter une seule fois dans Supabase > SQL Editor, sur un projet neuf.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Tables ---------------------------------------------------

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  color text not null default '#FF6B1A',
  status text not null default 'active' check (status in ('active','paused','archived')),
  drive_url text default '',
  contact_name text default '',
  contact_email text default '',
  notes text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  login text not null default '', -- identifiant simple (« fidelis ») pour les comptes créés depuis le CRM
  role text not null default 'pending' check (role in ('admin','member','client','pending')),
  client_id uuid references public.clients(id) on delete set null,
  color text not null default '#33508F',
  initials text not null default '',
  capacity_hours int not null default 40,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  space text not null default 'agency' check (space in ('agency','personal')),
  client_id uuid references public.clients(id) on delete set null,
  status text not null default 'active' check (status in ('active','paused','done','cancelled')),
  start_date date,
  end_date date,
  owner_id uuid references public.profiles(id) on delete set null,
  drive_url text default '',
  color text default '',
  client_visible boolean not null default true,
  client_approval boolean not null default true,
  description text default '',
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.project_members (
  project_id uuid not null references public.projects(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  primary key (project_id, profile_id)
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text default '',
  space text not null default 'agency' check (space in ('agency','personal')),
  status text not null default 'todo' check (status in ('todo','doing','waiting','blocked','review','done','cancelled')),
  priority text not null default 'normal' check (priority in ('normal','high','urgent')),
  task_type text not null default 'other',
  due_date date,
  estimate_min int,
  client_visible boolean not null default true,
  drive_url text default '',
  recurrence text not null default 'none' check (recurrence in ('none','daily','weekly','monthly')),
  position double precision not null default 0,
  done_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.task_projects (
  task_id uuid not null references public.tasks(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  is_primary boolean not null default false,
  primary key (task_id, project_id)
);

create table public.task_assignees (
  task_id uuid not null references public.tasks(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  primary key (task_id, profile_id)
);

-- Créneaux du planning. Aucune contrainte d'unicité : plusieurs tâches peuvent
-- occuper le même créneau. profile_id vide = créneau commun à toutes les personnes de la tâche.
create table public.time_blocks (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  profile_id uuid references public.profiles(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  moved_at timestamptz not null default now(), -- dernier déplacement : la carte posée en dernier se met à droite, les autres ne bougent pas
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.deliverables (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  project_id uuid not null references public.projects(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete set null,
  description text default '',
  drive_url text default '',
  status text not null default 'draft' check (status in ('draft','internal_review','sent','approved','changes')),
  version int not null default 1,
  sent_at timestamptz,
  approved_at timestamptz,
  approved_by uuid references public.profiles(id) on delete set null,
  approval_note text default '',
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.deliverable_events (
  id uuid primary key default gen_random_uuid(),
  deliverable_id uuid not null references public.deliverables(id) on delete cascade,
  from_status text,
  to_status text not null,
  version int not null,
  actor_id uuid references public.profiles(id) on delete set null default auth.uid(),
  comment text default '',
  created_at timestamptz not null default now()
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('task','project','deliverable')),
  target_id uuid not null,
  author_id uuid references public.profiles(id) on delete set null default auth.uid(),
  body text not null,
  client_visible boolean not null default false,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.activity_log (
  id bigint generated always as identity primary key,
  table_name text not null,
  row_id text not null,
  action text not null,
  before jsonb,
  after jsonb,
  actor_id uuid default auth.uid(),
  created_at timestamptz not null default now()
);

create table public.week_notes (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  week_start date not null,
  body text not null default '',
  updated_at timestamptz not null default now(),
  primary key (profile_id, week_start)
);

create table public.notes_links (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  project_id uuid references public.projects(id) on delete set null,
  url text default '',
  body text default '',
  tags text default '',
  owner_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.broker_snapshots (
  id uuid primary key default gen_random_uuid(),
  account_name text not null,
  snapshot_date date not null,
  value numeric(14,2) not null,
  invested numeric(14,2) not null default 0,
  fees numeric(14,2) not null default 0,
  note text default '',
  owner_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index on public.time_blocks (starts_at);
create index on public.time_blocks (task_id);
create index on public.task_projects (project_id);
create index on public.task_assignees (profile_id);
create index on public.deliverables (project_id);
create index on public.comments (target_type, target_id);

-- ---------- Fonctions d'accès (security definer, sans récursion RLS) ----

create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select role from profiles where id = auth.uid() and active), 'none')
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$ select my_role() = 'admin' $$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$ select my_role() in ('admin','member') $$;

create or replace function public.my_client_id() returns uuid
language sql stable security definer set search_path = public as $$
  select client_id from profiles where id = auth.uid() and role = 'client' and active
$$;

create or replace function public.can_read_task(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from tasks where id = t and (is_admin() or (is_staff() and space = 'agency')))
$$;

create or replace function public.can_edit_task(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_admin() or exists (
    select 1 from tasks k where k.id = t and k.space = 'agency' and is_staff() and (
      k.created_by = auth.uid()
      or exists (select 1 from task_assignees a where a.task_id = k.id and a.profile_id = auth.uid())
      or exists (select 1 from task_projects tp join project_members pm on pm.project_id = tp.project_id
                 where tp.task_id = k.id and pm.profile_id = auth.uid())
      or not exists (select 1 from task_projects tp where tp.task_id = k.id)
    ))
$$;

create or replace function public.client_owns_project(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from projects where id = p and client_id = my_client_id()
                 and client_visible and space = 'agency' and deleted_at is null)
$$;

-- ---------- Triggers ---------------------------------------------------

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create trigger t_clients_touch before update on public.clients for each row execute function touch_updated_at();
create trigger t_projects_touch before update on public.projects for each row execute function touch_updated_at();
create trigger t_tasks_touch before update on public.tasks for each row execute function touch_updated_at();
create trigger t_deliv_touch before update on public.deliverables for each row execute function touch_updated_at();
create trigger t_notes_touch before update on public.notes_links for each row execute function touch_updated_at();

create or replace function public.log_activity() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into activity_log(table_name, row_id, action, before, after)
  values (tg_table_name,
          coalesce((case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end)->>'id', ''),
          lower(tg_op),
          case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

create trigger t_tasks_log after insert or update or delete on public.tasks for each row execute function log_activity();
create trigger t_projects_log after insert or update or delete on public.projects for each row execute function log_activity();
create trigger t_clients_log after insert or update or delete on public.clients for each row execute function log_activity();
create trigger t_deliv_log after insert or update or delete on public.deliverables for each row execute function log_activity();
create trigger t_blocks_log after insert or update or delete on public.time_blocks for each row execute function log_activity();

-- Profil créé automatiquement à l'invitation (rôle "pending" : aucun accès tant que l'admin ne l'a pas défini).
-- Liste des accès : l'administrateur autorise un email (et son rôle) depuis le CRM.
-- Seuls ces emails peuvent créer un compte, par Google, lien email ou mot de passe.
create table public.access_list (
  email text primary key check (email = lower(email)),
  role text not null default 'member' check (role in ('admin','member','client')),
  client_id uuid references public.clients(id) on delete cascade,
  full_name text not null default '',
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare a access_list; nm text;
begin
  select * into a from access_list where email = lower(new.email);
  nm := coalesce(nullif(a.full_name, ''), new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1));
  insert into profiles(id, email, full_name, initials, role, client_id)
  values (new.id, lower(new.email), nm, upper(left(regexp_replace(nm, '[^[:alpha:]]', '', 'g'), 2)),
          coalesce(a.role, 'pending'), a.client_id)
  on conflict (id) do nothing;
  return new;
end $$;

-- Chacun peut changer son nom et sa couleur, mais jamais son rôle, son client ou son accès.
create or replace function public.profile_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not is_admin() and (new.role is distinct from old.role or new.client_id is distinct from old.client_id
     or new.active is distinct from old.active or new.email is distinct from old.email or new.login is distinct from old.login) then
    raise exception 'Seul l''administrateur peut modifier les accès';
  end if;
  return new;
end $$;
create trigger t_profile_guard before update on public.profiles for each row execute function profile_guard();

-- Crochet « Before User Created » (Supabase > Authentication > Hooks) : refuse tout email absent de la liste.
-- La toute première inscription est acceptée si aucun administrateur n'existe encore (création du compte d'Adil).
create or replace function public.hook_before_user_created(event jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare em text := lower(event->'user'->>'email');
begin
  if exists (select 1 from access_list where email = em) then return '{}'::jsonb; end if;
  if not exists (select 1 from profiles where role = 'admin') then return '{}'::jsonb; end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403,
    'message', 'Cet email n''a pas encore accès au CRM. Demande à l''agence de t''ajouter.'));
end $$;
revoke execute on function public.hook_before_user_created(jsonb) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;
    grant usage on schema public to supabase_auth_admin;
  end if;
end $$;

create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- Réalisations : seul l'admin envoie ou valide ; chaque changement de statut est historisé.
create or replace function public.deliverable_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    -- auth.uid() vide = éditeur SQL ou import : on garde le statut tel quel
    if auth.uid() is not null and not is_admin() and new.status in ('sent','approved') then new.status = 'internal_review'; end if;
    return new;
  end if;
  if new.status is distinct from old.status then
    if auth.uid() is not null and not is_admin() and coalesce(current_setting('crm.client_review', true), '') <> 'on'
       and new.status in ('sent','approved') then
      raise exception 'Seul l''administrateur peut envoyer ou valider une réalisation';
    end if;
    if new.status = 'sent' then new.sent_at = now(); end if;
    if new.status = 'approved' and new.approved_at is null then new.approved_at = now(); new.approved_by = auth.uid(); end if;
    if new.status <> 'approved' then new.approved_at = null; new.approved_by = null; end if;
  end if;
  return new;
end $$;

create or replace function public.deliverable_history() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into deliverable_events(deliverable_id, from_status, to_status, version, comment)
    values (new.id, case when tg_op = 'UPDATE' then old.status end, new.status, new.version, coalesce(new.approval_note, ''));
  end if;
  return new;
end $$;

create trigger t_deliv_guard before insert or update on public.deliverables for each row execute function deliverable_guard();
create trigger t_deliv_history after insert or update on public.deliverables for each row execute function deliverable_history();

-- ---------- Fonctions appelées par le portail client --------------------

create or replace function public.client_review(p_deliverable uuid, p_decision text, p_note text default '')
returns void language plpgsql security definer set search_path = public as $$
declare d deliverables;
begin
  select * into d from deliverables where id = p_deliverable and deleted_at is null;
  if d.id is null or not client_owns_project(d.project_id) then raise exception 'Accès refusé'; end if;
  if d.status <> 'sent' then raise exception 'Cette réalisation n''est pas en attente de validation'; end if;
  if p_decision = 'changes' and coalesce(trim(p_note), '') = '' then raise exception 'Merci de préciser la modification'; end if;
  perform set_config('crm.client_review', 'on', true);
  update deliverables
     set status = case when p_decision = 'approve' then 'approved' else 'changes' end,
         approval_note = coalesce(p_note, '')
   where id = p_deliverable;
end $$;

create or replace function public.portal_client() returns table(id uuid, name text, color text, drive_url text)
language sql stable security definer set search_path = public as $$
  select id, name, color, drive_url from clients where id = my_client_id()
$$;

-- Vue portail : uniquement les champs publics des tâches visibles du client.
create or replace view public.portal_tasks with (security_barrier = true) as
  select t.id, t.title, t.status, t.due_date, t.done_at, t.updated_at,
         array(select tp.project_id from task_projects tp where tp.task_id = t.id) as project_ids,
         (select min(b.starts_at) from time_blocks b where b.task_id = t.id and b.deleted_at is null and b.starts_at > now()) as next_slot
    from tasks t
   where t.deleted_at is null and t.space = 'agency' and t.client_visible
     and exists (select 1 from task_projects tp where tp.task_id = t.id and client_owns_project(tp.project_id));
grant select on public.portal_tasks to authenticated;

-- ---------- Row Level Security ------------------------------------------

alter table public.clients enable row level security;
alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.tasks enable row level security;
alter table public.task_projects enable row level security;
alter table public.task_assignees enable row level security;
alter table public.time_blocks enable row level security;
alter table public.deliverables enable row level security;
alter table public.deliverable_events enable row level security;
alter table public.comments enable row level security;
alter table public.activity_log enable row level security;
alter table public.week_notes enable row level security;
alter table public.notes_links enable row level security;
alter table public.broker_snapshots enable row level security;
alter table public.access_list enable row level security;

-- Profils
create policy profiles_read on public.profiles for select using (is_staff() or id = auth.uid());
create policy profiles_admin on public.profiles for all using (is_admin()) with check (is_admin());
create policy profiles_self on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

-- Clients (le portail passe par portal_client())
create policy clients_read on public.clients for select using (is_staff());
create policy clients_admin on public.clients for all using (is_admin()) with check (is_admin());

-- Projets
create policy projects_read on public.projects for select using (
  is_admin() or (is_staff() and space = 'agency') or client_owns_project(id));
create policy projects_admin on public.projects for all using (is_admin()) with check (is_admin());
create policy projects_member_insert on public.projects for insert with check (my_role() = 'member' and space = 'agency');
create policy projects_member_update on public.projects for update
  using (my_role() = 'member' and space = 'agency' and exists (select 1 from project_members pm where pm.project_id = projects.id and pm.profile_id = auth.uid()))
  with check (space = 'agency');

create policy pm_read on public.project_members for select using (is_staff());
create policy pm_admin on public.project_members for all using (is_admin()) with check (is_admin());

-- Tâches (les clients lisent portal_tasks, jamais la table)
create policy tasks_read on public.tasks for select using (is_admin() or (is_staff() and space = 'agency'));
create policy tasks_insert on public.tasks for insert with check (is_admin() or (my_role() = 'member' and space = 'agency'));
create policy tasks_update on public.tasks for update using (can_edit_task(id)) with check (is_admin() or space = 'agency');
create policy tasks_delete on public.tasks for delete using (is_admin());

create policy tp_read on public.task_projects for select using (can_read_task(task_id) or client_owns_project(project_id));
create policy tp_write on public.task_projects for all using (can_edit_task(task_id)) with check (can_edit_task(task_id));
create policy ta_read on public.task_assignees for select using (can_read_task(task_id));
create policy ta_write on public.task_assignees for all using (can_edit_task(task_id)) with check (can_edit_task(task_id));
create policy tb_read on public.time_blocks for select using (can_read_task(task_id));
create policy tb_write on public.time_blocks for all using (can_edit_task(task_id)) with check (can_edit_task(task_id));

-- Réalisations
create policy deliv_read on public.deliverables for select using (
  is_admin()
  or (is_staff() and exists (select 1 from projects p where p.id = project_id and p.space = 'agency'))
  or (client_owns_project(project_id) and status in ('sent','approved','changes')));
create policy deliv_insert on public.deliverables for insert with check (is_staff());
create policy deliv_update on public.deliverables for update using (is_staff()) with check (is_staff());
create policy deliv_delete on public.deliverables for delete using (is_admin());

create policy dev_read on public.deliverable_events for select using (
  exists (select 1 from deliverables d where d.id = deliverable_id));

-- Commentaires
create policy comments_read on public.comments for select using (
  is_staff()
  or (client_visible and (
       (target_type = 'project' and client_owns_project(target_id))
    or (target_type = 'deliverable' and exists (select 1 from deliverables d where d.id = target_id and client_owns_project(d.project_id))))));
create policy comments_insert on public.comments for insert with check (
  author_id = auth.uid() and (is_staff() or (client_visible and my_client_id() is not null and (
       (target_type = 'project' and client_owns_project(target_id))
    or (target_type = 'deliverable' and exists (select 1 from deliverables d where d.id = target_id and client_owns_project(d.project_id)))))));
create policy comments_update on public.comments for update using (author_id = auth.uid() or is_admin());

-- Historique, notes, perso
create policy activity_read on public.activity_log for select using (is_admin());
create policy week_notes_own on public.week_notes for all using (profile_id = auth.uid() or is_admin()) with check (profile_id = auth.uid() or is_admin());
create policy notes_admin on public.notes_links for all using (is_admin()) with check (is_admin());
create policy broker_admin on public.broker_snapshots for all using (is_admin()) with check (is_admin());
create policy access_admin on public.access_list for all using (is_admin()) with check (is_admin());

-- ---------- Temps réel --------------------------------------------------
alter publication supabase_realtime add table
  public.clients, public.projects, public.project_members, public.tasks, public.task_projects,
  public.task_assignees, public.time_blocks, public.deliverables, public.comments, public.profiles;

-- ---------- Premier accès ---------------------------------------------------
-- Ajoute ton email comme administrateur AVANT de te connecter la première fois :
-- insert into public.access_list (email, role, full_name) values ('ton-email@gmail.com', 'admin', 'Adil Ben Souda');
-- Si ton compte existe déjà : update public.profiles set role = 'admin' where email = 'ton-email@gmail.com';

-- Accès aux tables via l'API (certains nouveaux projets Supabase ne le donnent plus par défaut)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Comptes déjà créés avant ce script : on leur crée un profil
insert into public.profiles (id, email, full_name, role)
select u.id, u.email, coalesce(a.full_name, split_part(u.email, '@', 1)), coalesce(a.role, 'pending')
from auth.users u left join public.access_list a on a.email = lower(u.email)
on conflict (id) do nothing;

-- ======== Visibilité de l'équipe (14/12/2026) ========
-- Équipe : chaque membre ne voit que les projets où il est assigné (ou qu'il a créés)
create or replace function public.on_project(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_admin() or (is_staff() and exists (
    select 1 from projects pr where pr.id = p and pr.space = 'agency' and (
      pr.created_by = auth.uid()
      or exists (select 1 from project_members pm where pm.project_id = pr.id and pm.profile_id = auth.uid()))))
$$;
create or replace function public.can_read_task(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_admin() or exists (
    select 1 from tasks k where k.id = t and k.space = 'agency' and is_staff() and (
      k.created_by = auth.uid()
      or exists (select 1 from task_assignees a where a.task_id = k.id and a.profile_id = auth.uid())
      or exists (select 1 from task_projects tp where tp.task_id = k.id and on_project(tp.project_id))))
$$;
create or replace function public.can_edit_task(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select can_read_task(t)
$$;
create or replace function public.can_read_client(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_admin() or exists (select 1 from projects p where p.client_id = c and p.deleted_at is null and on_project(p.id))
$$;

drop policy if exists clients_read on public.clients;
create policy clients_read on public.clients for select using (can_read_client(id));
drop policy if exists projects_read on public.projects;
create policy projects_read on public.projects for select using (on_project(id) or client_owns_project(id));
drop policy if exists projects_member_update on public.projects;
create policy projects_member_update on public.projects for update
  using (my_role() = 'member' and space = 'agency' and on_project(id)) with check (space = 'agency');
drop policy if exists pm_read on public.project_members;
create policy pm_read on public.project_members for select using (is_admin() or on_project(project_id));
drop policy if exists pm_creator on public.project_members;
create policy pm_creator on public.project_members for insert with check (
  exists (select 1 from projects p where p.id = project_id and p.created_by = auth.uid()));
drop policy if exists tasks_read on public.tasks;
create policy tasks_read on public.tasks for select using (can_read_task(id) or (created_by = auth.uid() and space = 'agency'));
drop policy if exists deliv_read on public.deliverables;
create policy deliv_read on public.deliverables for select using (
  on_project(project_id) or (client_owns_project(project_id) and status in ('sent','approved','changes')));
drop policy if exists deliv_insert on public.deliverables;
create policy deliv_insert on public.deliverables for insert with check (on_project(project_id));
drop policy if exists deliv_update on public.deliverables;
create policy deliv_update on public.deliverables for update using (on_project(project_id)) with check (on_project(project_id));
drop policy if exists comments_read on public.comments;
create policy comments_read on public.comments for select using (
     (target_type = 'task' and can_read_task(target_id))
  or (target_type = 'project' and on_project(target_id))
  or (target_type = 'deliverable' and exists (select 1 from deliverables d where d.id = target_id and on_project(d.project_id)))
  or (client_visible and (
       (target_type = 'project' and client_owns_project(target_id))
    or (target_type = 'deliverable' and exists (select 1 from deliverables d where d.id = target_id and client_owns_project(d.project_id))))));
grant execute on function public.on_project(uuid), public.can_read_client(uuid) to authenticated;
drop policy if exists tp_write on public.task_projects;
create policy tp_write on public.task_projects for all using (can_edit_task(task_id))
  with check (can_edit_task(task_id) and (is_admin() or on_project(project_id)));

-- Sécurité : la vue du portail est en lecture seule, le crochet d'inscription n'est pas appelable par l'API
revoke insert, update, delete on public.portal_tasks from anon, authenticated;
revoke execute on function public.hook_before_user_created(jsonb) from public, anon, authenticated;
