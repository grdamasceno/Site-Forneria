import UsuariosAdmin, { type AdminUser } from "./UsuariosAdmin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { createServerSupabase } from "@/lib/supabase/server";
import { SUPER_ADMIN } from "@/lib/admin";

export const dynamic = "force-dynamic";

export default async function AdminUsuariosPage() {
  const sb = await createServerSupabase();
  const [{ data }, { data: { user: eu } }] = await Promise.all([
    supabaseAdmin.auth.admin.listUsers(),
    sb.auth.getUser(),
  ]);
  const users: AdminUser[] = (data?.users ?? []).map((u) => ({
    id: u.id,
    email: u.email ?? "",
    created_at: u.created_at,
    last_sign_in_at: u.last_sign_in_at ?? null,
    mfa: (u.factors ?? []).some((f) => f.status === "verified"),
  }));

  return <UsuariosAdmin users={users} superAdmin={SUPER_ADMIN} meuEmail={eu?.email ?? ""} />;
}
