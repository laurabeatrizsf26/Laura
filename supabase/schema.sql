-- Schema SQL para nuvem privada do Läurea no Supabase (acesso direto sem login)
-- Execute este script no SQL Editor do seu projeto Supabase privado.

create table if not exists public.laurea_workspace (
  id text primary key,
  workspace_data jsonb not null,
  pomodoro_sessions jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text
);

-- Como o uso é pessoal e direto sem tela de login, desabilite RLS na tabela privada
alter table public.laurea_workspace disable row level security;

-- Projetos novos do Supabase não liberam tabelas para a API automaticamente:
-- sem isto o app recebe "permission denied" e não sincroniza nada.
grant select, insert, update on table public.laurea_workspace to anon;

-- Habilitar sincronização em tempo real (Desktop <-> Mobile <-> PWA)
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'laurea_workspace'
  ) then
    alter publication supabase_realtime add table public.laurea_workspace;
  end if;
end $$;
