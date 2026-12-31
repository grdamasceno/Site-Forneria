-- Forneria Original — CORREÇÃO DE SEGURANÇA (incidente de 30/12/2026).
-- Rode no SQL Editor (projeto correto) depois do 0007.
--
-- Problema: desde o 0003, is_admin() devolvia true para QUALQUER usuário
-- autenticado. Com o cadastro público do Supabase Auth aberto, qualquer pessoa
-- criava uma conta pela API (a chave anon é pública) e ganhava escrita em todas
-- as tabelas e buckets.
--
-- Agora: só é admin quem está na tabela public.admin_users. Essa tabela só é
-- gravada pelo servidor (service_role), nunca pelo navegador.
--
-- ANTES DE RODAR: desligue "Allow new users to sign up" em Authentication e
-- apague os usuários desconhecidos em Authentication → Users.

create table if not exists public.admin_users (
  user_id   uuid primary key references auth.users (id) on delete cascade,
  email     text not null,
  criado_em timestamptz not null default now()
);

-- RLS ligado e SEM policies: anon e authenticated não leem nem gravam.
-- Só a service_role (servidor) e a função is_admin() abaixo enxergam a tabela.
alter table public.admin_users enable row level security;
revoke all on public.admin_users from anon, authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_users a where a.user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated, service_role;

-- Conta principal.
insert into public.admin_users (user_id, email)
select id, email from auth.users where email = 'thais@onchannel.io'
on conflict (user_id) do nothing;

-- DEMAIS USUÁRIOS LEGÍTIMOS: liste aqui os e-mails que vocês reconhecem e rode.
-- (De propósito NÃO copiamos todos os auth.users: a conta do invasor pode estar lá.)
--
-- insert into public.admin_users (user_id, email)
-- select id, email from auth.users
-- where email in ('fulano@forneriaoriginal.com', 'ciclano@onchannel.io')
-- on conflict (user_id) do nothing;
