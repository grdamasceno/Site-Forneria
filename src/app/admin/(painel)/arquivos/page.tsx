import ArquivosAdmin, { type Arquivo } from "./ArquivosAdmin";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AdminArquivosPage() {
  const sb = await createServerSupabase();
  const { data, error } = await sb
    .from("arquivos")
    .select("id, titulo, slug, caminho, atualizado_em")
    .order("atualizado_em", { ascending: false });

  return <ArquivosAdmin arquivos={(data ?? []) as Arquivo[]} erroCarga={error?.message} />;
}
