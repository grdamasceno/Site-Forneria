-- Forneria Original — IP no log de auditoria.
-- Rode no SQL Editor (projeto correto) depois do 0009.
--
-- ip         = IP da pessoa. O servidor do site repassa no cabeçalho x-client-ip
--              (o banco só enxerga o IP da Vercel); sem ele, usa o que o
--              Supabase viu.
-- ip_origem  = IP que chegou ao Supabase (x-forwarded-for). Para chamadas
--              feitas pelo site é o IP da Vercel; para chamadas diretas à API é
--              o IP real e não pode ser forjado. Serve para conferir o "ip".

alter table public.audit_log add column if not exists ip        text;
alter table public.audit_log add column if not exists ip_origem text;

create or replace function public.audit_trigger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old     jsonb;
  v_new     jsonb;
  v_h       jsonb;
  v_origem  text;
  v_cliente text;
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

  -- Cabeçalhos da requisição (só existem em chamadas pela API).
  begin
    v_h := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    v_h := null;
  end;
  v_origem  := nullif(btrim(split_part(coalesce(v_h ->> 'x-forwarded-for', ''), ',', 1)), '');
  v_cliente := nullif(btrim(coalesce(v_h ->> 'x-client-ip', '')), '');
  if v_origem  is not null and v_origem  !~ '^[0-9a-fA-F:.]{3,45}$' then v_origem  := null; end if;
  if v_cliente is not null and v_cliente !~ '^[0-9a-fA-F:.]{3,45}$' then v_cliente := null; end if;

  insert into public.audit_log
    (tabela, operacao, registro_id, dados_antigos, dados_novos, usuario_id, usuario_email, ip, ip_origem)
  values (
    tg_table_name,
    tg_op,
    coalesce(v_new ->> 'id', v_old ->> 'id', v_new ->> 'chave', v_old ->> 'chave'),
    v_old,
    v_new,
    auth.uid(),
    auth.jwt() ->> 'email',
    coalesce(v_cliente, v_origem),
    v_origem
  );
  return null;
end;
$$;
