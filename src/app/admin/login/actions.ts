"use server";

import { createServerSupabase } from "@/lib/supabase/server";
import { registrarAuditoria } from "@/lib/audit";

/**
 * Chamada pelo navegador logo depois que o login (senha e, se houver, código
 * do 2FA) foi concluído. O login em si acontece direto no Supabase, então é
 * aqui que o servidor enxerga o IP e registra o acesso.
 */
export async function registrarLogin() {
  const sb = await createServerSupabase();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return;
  // Sessão que ainda falta validar o código não conta como acesso.
  const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") return;

  await registrarAuditoria({
    tabela: "acesso",
    operacao: "LOGIN",
    registroId: user.id,
    novos: { email: user.email ?? null },
    user,
  });
}
