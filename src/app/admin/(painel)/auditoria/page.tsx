import AuditoriaAdmin, { type Registro } from "./AuditoriaAdmin";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const POR_PAGINA = 50;

type Params = { tabela?: string; operacao?: string; usuario?: string; pagina?: string };

export default async function AdminAuditoriaPage({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const p = await searchParams;
  const pagina = Math.max(1, Number(p.pagina) || 1);
  const sb = await createServerSupabase();

  let q = sb
    .from("audit_log")
    .select("id, criado_em, tabela, operacao, registro_id, dados_antigos, dados_novos, usuario_email, ip, ip_origem", {
      count: "exact",
    })
    .order("criado_em", { ascending: false })
    .order("id", { ascending: false })
    .range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1);

  if (p.tabela) q = q.eq("tabela", p.tabela);
  if (p.operacao) q = q.eq("operacao", p.operacao);
  // % e _ são curingas do ilike; tira para a busca ser literal.
  const usuario = (p.usuario ?? "").trim().replace(/[%_,()]/g, "");
  if (usuario) q = q.ilike("usuario_email", `%${usuario}%`);

  const { data, count, error } = await q;

  return (
    <AuditoriaAdmin
      registros={(data ?? []) as Registro[]}
      total={count ?? 0}
      pagina={pagina}
      porPagina={POR_PAGINA}
      filtros={{ tabela: p.tabela ?? "", operacao: p.operacao ?? "", usuario }}
      erro={error?.message}
    />
  );
}
