"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createServerSupabase } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { SUPER_ADMIN } from "@/lib/admin";
import { registrarAuditoria } from "@/lib/audit";

// Todo usuário do backoffice tem domínio total. Basta estar autenticado (e, se
// tiver ativado o 2FA, com o código já validado).
async function assertAdmin() {
  const sb = await createServerSupabase();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) {
    throw new Error("Não autorizado");
  }
  const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
    throw new Error("Não autorizado");
  }
  return user;
}

// Erros voltam como valor: em produção o Next oculta a mensagem de exceções.
export type Resultado = { erro?: string; senha?: string };

/** A conta principal só pode ser mexida por ela mesma. */
async function podeMexer(callerEmail: string | undefined, alvoId: string): Promise<string | null> {
  const { data, error } = await supabaseAdmin.auth.admin.getUserById(alvoId);
  if (error || !data.user) return "Usuário não encontrado.";
  if (data.user.email === SUPER_ADMIN && callerEmail !== SUPER_ADMIN) {
    return "Somente a conta principal pode alterar a própria conta.";
  }
  return null;
}

export async function createUser(formData: FormData) {
  const user = await assertAdmin();
  const email = String(formData.get("email") || "").trim();
  const password = String(formData.get("password") || "");
  if (!email || password.length < 6) return;
  const { data } = await supabaseAdmin.auth.admin.createUser({ email, password, email_confirm: true });
  if (data?.user) {
    await registrarAuditoria({ operacao: "USUARIO_CRIADO", registroId: data.user.id, novos: { email }, user });
  }
  revalidatePath("/admin/usuarios");
}

export async function deleteUser(id: string) {
  const user = await assertAdmin();
  const { data: alvo } = await supabaseAdmin.auth.admin.getUserById(id);
  const { error } = await supabaseAdmin.auth.admin.deleteUser(id);
  if (!error) {
    await registrarAuditoria({
      operacao: "USUARIO_EXCLUIDO",
      registroId: id,
      antigos: { email: alvo.user?.email ?? null, criado_em: alvo.user?.created_at ?? null },
      user,
    });
  }
  revalidatePath("/admin/usuarios");
}

async function emailDe(id: string) {
  const { data } = await supabaseAdmin.auth.admin.getUserById(id);
  return { email: data.user?.email ?? null };
}

const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789"; // sem 0/O/1/l/I

/** Define uma senha aleatória nova e a devolve UMA vez, para ser repassada. */
export async function gerarNovaSenha(id: string): Promise<Resultado> {
  const user = await assertAdmin();
  const bloqueio = await podeMexer(user.email, id);
  if (bloqueio) return { erro: bloqueio };

  const senha = Array.from({ length: 12 }, () => ALFABETO[randomInt(ALFABETO.length)]).join("");
  const { error } = await supabaseAdmin.auth.admin.updateUserById(id, { password: senha });
  if (error) return { erro: error.message };
  // A senha nunca vai para o log.
  await registrarAuditoria({ operacao: "SENHA_GERADA", registroId: id, novos: await emailDe(id), user });
  return { senha };
}

/** Para quem perdeu o celular: remove o 2FA; a pessoa pode ativar de novo. */
export async function removerDoisFatores(id: string): Promise<Resultado> {
  const user = await assertAdmin();
  const bloqueio = await podeMexer(user.email, id);
  if (bloqueio) return { erro: bloqueio };

  const { data, error } = await supabaseAdmin.auth.admin.mfa.listFactors({ userId: id });
  if (error) return { erro: error.message };
  for (const f of data.factors) {
    const { error: e } = await supabaseAdmin.auth.admin.mfa.deleteFactor({ id: f.id, userId: id });
    if (e) return { erro: e.message };
  }
  await registrarAuditoria({ operacao: "MFA_REMOVIDO", registroId: id, novos: await emailDe(id), user });
  revalidatePath("/admin/usuarios");
  return {};
}
