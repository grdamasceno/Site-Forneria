import CardapioAdmin, { type AdminProduct } from "./CardapioAdmin";
import { createServerSupabase } from "@/lib/supabase/server";
import { getCategorias, getIngredientes } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function AdminCardapioPage() {
  const sb = await createServerSupabase();
  const [{ data }, ingredientes, categorias] = await Promise.all([
    sb
      .from("produtos")
      .select(
        "id, nome, slug, categoria, ativo, semana, imagem, destaque_imagem, imagem_mobile, ingredientes, produto_nutricao(*)",
      )
      .order("nome"),
    getIngredientes(),
    getCategorias(),
  ]);

  return (
    <CardapioAdmin
      products={(data ?? []) as AdminProduct[]}
      ingredientes={ingredientes}
      categorias={categorias}
    />
  );
}
