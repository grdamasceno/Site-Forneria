-- Forneria Original — área "Arquivos" (PDFs com link fixo /arquivos/<slug>).
-- Rode no SQL Editor (projeto correto) depois do 0006.

create table if not exists public.arquivos (
  id            uuid primary key default gen_random_uuid(),
  titulo        text not null check (btrim(titulo) <> ''),
  slug          text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  caminho       text not null unique,
  atualizado_em timestamptz not null default now()
);

alter table public.arquivos enable row level security;

-- Sem leitura pública, de propósito: ninguém consegue listar os arquivos com a
-- chave anon. A rota /arquivos/<slug> consulta no servidor (service_role).
drop policy if exists "arquivos admin" on public.arquivos;
create policy "arquivos admin" on public.arquivos
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Bucket público só para esses PDFs. Tipo e tamanho (20 MB) são validados pelo
-- próprio Storage, já que o upload vai direto do navegador.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('arquivos', 'arquivos', true, 20971520, array['application/pdf'])
on conflict (id) do update set
  public             = excluded.public,
  file_size_limit    = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Envio, substituição e exclusão só para o admin. O download pela URL pública
-- não passa por estas policies.
drop policy if exists "storage arquivos admin" on storage.objects;
create policy "storage arquivos admin" on storage.objects
  for all to authenticated
  using (bucket_id = 'arquivos' and public.is_admin())
  with check (bucket_id = 'arquivos' and public.is_admin());
