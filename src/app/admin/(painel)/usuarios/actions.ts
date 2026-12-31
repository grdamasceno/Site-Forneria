"use server";

import { revalidatePath } from "next/cache";
import { assertAdmin } from "@/lib/supabase/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";

// Estas ações usam a service_role (ignora RLS), então a checagem de admin
// aqui é a única barreira: tem que estar na lista fechada (admin_users).

export async function createUser(formData: FormData) {
  await assertAdmin();
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "");
  if (!email || password.length < 10) return;
  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error || !data.user) throw new Error("Não foi possível criar o usuário.");
  // Entra na lista fechada de admins (sem isso o login não acessa o painel).
  const { error: listErr } = await supabaseAdmin
    .from("admin_users")
    .upsert({ user_id: data.user.id, email }, { onConflict: "user_id" });
  if (listErr) {
    await supabaseAdmin.auth.admin.deleteUser(data.user.id);
    throw new Error("Não foi possível liberar o acesso do usuário.");
  }
  revalidatePath("/admin/usuarios");
}

export async function deleteUser(id: string) {
  const me = await assertAdmin();
  if (id === me.id) throw new Error("Você não pode excluir o próprio usuário.");
  await supabaseAdmin.auth.admin.deleteUser(id); // admin_users sai em cascata
  revalidatePath("/admin/usuarios");
}
