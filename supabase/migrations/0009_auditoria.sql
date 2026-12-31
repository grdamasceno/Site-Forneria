-- Forneria Original — log de auditoria das alterações do admin.
-- Rode no SQL Editor (projeto correto) depois do 0008.
--
-- Um trigger em cada tabela de conteúdo grava, a cada criação, edição ou
-- exclusão: quem fez, quando, a cópia do registro ANTES (edição/exclusão) e
-- DEPOIS (criação/edição). Fica no banco, então vale para qualquer tela ou
-- chamada de API. O log só pode ser lido pelo admin e não pode ser alterado
-- nem apagado pela API.

create table if not exists public.audit_log (
  id            bigint generated always as identity primary key,
  criado_em     timestamptz not null default now(),
  tabela        text not null,
  operacao      text not null,          -- INSERT | UPDATE | DELETE | ações de usuário
  registro_id   text,
  dados_antigos jsonb,                  -- cópia do registro antes da edição/exclusão
  dados_novos   jsonb,                  -- registro depois da criação/edição
  usuario_id    uuid,
  usuario_email text                    -- null = sistema (script/SQL Editor)
);

create index if not exists audit_log_criado_em_idx on public.audit_log (criado_em desc);
create index if not exists audit_log_registro_idx  on public.audit_log (tabela, registro_id);

alter table public.audit_log enable row level security;

drop policy if exists "audit leitura admin" on public.audit_log;
create policy "audit leitura admin" on public.audit_log
  for select to authenticated using (public.is_admin());

-- Sem policy de insert/update/delete + sem privilégio: ninguém altera o log
-- pela API. Só os triggers (security definer) e a service_role gravam.
revoke insert, update, delete, truncate on public.audit_log from anon, authenticated;

create or replace function public.audit_trigger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old jsonb;
  v_new jsonb;
begin
  if tg_op = 'INSERT' then
    v_new := to_jsonb(new);
  elsif tg_op = 'UPDATE' then
    v_old := to_jsonb(old);
    v_new := to_jsonb(new);
    if v_old = v_new then
      return null;                      -- salvou sem mudar nada: não registra
    end if;
  else
    v_old := to_jsonb(old);
  end if;

  insert into public.audit_log
    (tabela, operacao, registro_id, dados_antigos, dados_novos, usuario_id, usuario_email)
  values (
    tg_table_name,
    tg_op,
    coalesce(v_new ->> 'id', v_old ->> 'id', v_new ->> 'chave', v_old ->> 'chave'),
    v_old,
    v_new,
    auth.uid(),
    auth.jwt() ->> 'email'
  );
  return null;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array[
    'regioes','unidades','produtos','produto_nutricao','posts','marcas','banners',
    'page_assets','parceiros','configuracoes','form_emails','ingredientes',
    'delivery_plataformas','delivery_links','categorias','arquivos'
  ] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists audit on public.%I;', t);
      execute format(
        'create trigger audit after insert or update or delete on public.%I
           for each row execute function public.audit_trigger();', t);
    end if;
  end loop;
end $$;
