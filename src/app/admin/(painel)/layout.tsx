import { redirect } from "next/navigation";
import AdminNav from "@/components/admin/AdminNav";
import { getAdminUser } from "@/lib/supabase/auth";

export default async function PainelLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // Precisa estar na lista fechada de admins — só estar logado não basta.
  const user = await getAdminUser();
  if (!user) redirect("/admin/login?erro=sem-acesso");

  const userName = (user.email ?? "Admin").split("@")[0];

  return (
    <div className="min-h-screen bg-forneria-gray">
      <AdminNav userName={userName} />
      <main className="mx-auto max-w-[1400px] px-4 py-8 lg:px-8">{children}</main>
    </div>
  );
}
