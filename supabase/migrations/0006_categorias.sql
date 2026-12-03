-- Forneria Original — categorias de produto editáveis pelo admin.
-- Rode no SQL Editor (projeto correto) depois do 0005.
-- Antes: as 4 categorias eram fixas no código e numa regra "check" de
-- produtos.categoria. Agora viram uma tabela, e o admin pode criar novas.

create table if not exists public.categorias (
  id         uuid primary key default gen_random_uuid(),
  slug       text not null unique check (slug <> '' and slug <> 'todos'),
  nome       text not null,
  ordem      int not null default 0,
  created_at timestamptz not null default now()
);

alter table public.categorias enable row level security;

drop policy if exists "leitura publica" on public.categorias;
drop policy if exists "escrita admin" on public.categorias;
create policy "leitura publica" on public.categorias for select using (true);
create policy "escrita admin" on public.categorias for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Seed com as 4 categorias atuais (idempotente).
insert into public.categorias (slug, nome, ordem) values
  ('vegana', 'Vegana', 1),
  ('pizza-doce', 'Pizza Doce', 2),
  ('pizza-salgada', 'Pizza Salgada', 3),
  ('fornerito', 'Fornerito', 4)
on conflict (slug) do nothing;

-- Troca a lista fixa por uma referência à tabela. "on delete restrict" impede
-- apagar uma categoria que ainda tem produtos.
alter table public.produtos drop constraint if exists produtos_categoria_check;
alter table public.produtos drop constraint if exists produtos_categoria_fkey;
alter table public.produtos
  add constraint produtos_categoria_fkey
  foreign key (categoria) references public.categorias (slug)
  on update cascade on delete restrict;
