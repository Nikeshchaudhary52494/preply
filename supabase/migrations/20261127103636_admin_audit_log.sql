-- Audit trail for administrative actions (impersonation start/stop, challenge creation).
-- Written only by the server (service role); no client access.

create table public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references auth.users (id) on delete set null,
  action text not null check (action in ('impersonate_start', 'impersonate_stop', 'challenge_create')),
  target_user_id uuid references auth.users (id) on delete set null,
  details jsonb,
  created_at timestamptz not null default now()
);

create index admin_audit_log_created_idx on public.admin_audit_log (created_at desc);

alter table public.admin_audit_log enable row level security;
revoke all on public.admin_audit_log from anon, authenticated;
