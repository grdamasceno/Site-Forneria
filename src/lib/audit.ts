import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getClientIp } from "@/lib/ip";

/**
 * Registra no log ações que NÃO passam por uma tabela do banco (login, criar
 * usuário, gerar senha...) e por isso não são pegas pelos triggers. Nunca
 * guarde senhas aqui. Falha ao registrar não derruba a ação principal.
 */
export async function registrarAuditoria(args: {
  tabela?: string;
  operacao: string;
  registroId: string;
  antigos?: Record<string, unknown>;
  novos?: Record<string, unknown>;
  user: { id: string; email?: string };
}) {
  const { error } = await supabaseAdmin.from("audit_log").insert({
    tabela: args.tabela ?? "usuarios",
    operacao: args.operacao,
    registro_id: args.registroId,
    dados_antigos: args.antigos ?? null,
    dados_novos: args.novos ?? null,
    usuario_id: args.user.id,
    usuario_email: args.user.email ?? null,
    ip: await getClientIp(),
  });
  if (error) console.error("Falha ao registrar auditoria:", error.message);
}
