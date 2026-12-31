import "server-only";
import { createServerSupabase } from "@/lib/supabase/server";

/**
 * Usuário logado E presente na lista fechada de administradores
 * (public.admin_users, via função is_admin() do banco). Estar apenas
 * autenticado NÃO basta. Devolve null se não for admin.
 */
export async function getAdminUser() {
  const sb = await createServerSupabase();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  const { data: isAdmin, error } = await sb.rpc("is_admin");
  if (error || isAdmin !== true) return null;
  return user;
}

/** Para Server Actions sensíveis: lança erro se não for admin. */
export async function assertAdmin() {
  const user = await getAdminUser();
  if (!user) throw new Error("Não autorizado");
  return user;
}
