"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabase } from "@/lib/supabase/server";
import { slugify, type ProductCategory } from "@/lib/data";

const CAMPO_COL: Record<string, "imagem" | "destaque_imagem" | "imagem_mobile"> = {
  principal: "imagem",
  destaque: "destaque_imagem",
  mobile: "imagem_mobile",
};

function refresh() {
  revalidatePath("/admin/cardapio");
  revalidatePath("/cardapio");
  revalidatePath("/");
}

export async function toggleField(id: string, field: "ativo" | "semana", value: boolean) {
  const sb = await createServerSupabase();
  await sb.from("produtos").update({ [field]: value }).eq("id", id);
  refresh();
}

export async function setCategoria(id: string, categoria: ProductCategory) {
  const sb = await createServerSupabase();
  await sb.from("produtos").update({ categoria }).eq("id", id);
  refresh();
}

export async function setIngredientes(id: string, ingredientes: string) {
  const sb = await createServerSupabase();
  await sb.from("produtos").update({ ingredientes }).eq("id", id);
  refresh();
}

export async function renameProduto(id: string, nome: string) {
  const sb = await createServerSupabase();
  await sb.from("produtos").update({ nome }).eq("id", id);
  refresh();
}

export async function createProduto(nome: string, categoria: ProductCategory) {
  const sb = await createServerSupabase();
  let slug = slugify(nome) || "produto";
  let n = 1;
  // Ensure a unique slug.
  while (true) {
    const { data } = await sb.from("produtos").select("id").eq("slug", slug).maybeSingle();
    if (!data) break;
    slug = `${slugify(nome)}-${++n}`;
  }
  await sb.from("produtos").insert({ nome, slug, categoria, ativo: true });
  refresh();
}

export async function deleteProduto(id: string) {
  const sb = await createServerSupabase();
  await sb.from("produtos").delete().eq("id", id);
  refresh();
}

/** Grava a URL da imagem (já enviada ao Storage pelo navegador). */
export async function setImagemUrl(id: string, campo: string, url: string) {
  const col = CAMPO_COL[campo];
  if (!col) return;
  const sb = await createServerSupabase();
  const { error } = await sb.from("produtos").update({ [col]: url }).eq("id", id);
  if (error) throw new Error(error.message);
  refresh();
}

export async function saveNutricao(formData: FormData) {
  const id = formData.get("id") ? String(formData.get("id")) : null;
  const payload = {
    produto_id: String(formData.get("produto_id")),
    tamanho: String(formData.get("tamanho") || ""),
    calorias_kcal: String(formData.get("calorias_kcal") || ""),
    calorias_kj: String(formData.get("calorias_kj") || ""),
    carboidratos: String(formData.get("carboidratos") || ""),
    fibras: String(formData.get("fibras") || ""),
    gorduras_saturadas: String(formData.get("gorduras_saturadas") || ""),
    gorduras_totais: String(formData.get("gorduras_totais") || ""),
    gorduras_trans: String(formData.get("gorduras_trans") || ""),
    porcao: String(formData.get("porcao") || ""),
    proteinas: String(formData.get("proteinas") || ""),
    sodio: String(formData.get("sodio") || ""),
  };
  const sb = await createServerSupabase();
  if (id) await sb.from("produto_nutricao").update(payload).eq("id", id);
  else await sb.from("produto_nutricao").insert(payload);
  refresh();
}

export async function deleteNutricao(id: string) {
  const sb = await createServerSupabase();
  await sb.from("produto_nutricao").delete().eq("id", id);
  refresh();
}

type Resultado = { ok: boolean; message: string };

const SEM_TABELA = "Tabela de categorias não encontrada. Rode a migração 0006_categorias.sql no Supabase.";

function erroCategoria(error: { code?: string; message: string }): Resultado {
  // 42P01 / PGRST205 = tabela inexistente
  if (error.code === "42P01" || error.code === "PGRST205") return { ok: false, message: SEM_TABELA };
  if (error.code === "23505") return { ok: false, message: "Essa categoria já existe." };
  if (error.code === "23503") return { ok: false, message: "Há produtos nessa categoria. Mova-os antes de excluir." };
  return { ok: false, message: error.message };
}

export async function createCategoria(nome: string): Promise<Resultado> {
  const clean = nome.trim();
  const slug = slugify(clean);
  if (!slug || slug === "todos") return { ok: false, message: "Informe um nome válido." };
  const sb = await createServerSupabase();
  const { data: ultima } = await sb
    .from("categorias")
    .select("ordem")
    .order("ordem", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await sb.from("categorias").insert({ nome: clean, slug, ordem: (ultima?.ordem ?? 0) + 1 });
  if (error) return erroCategoria(error);
  refresh();
  return { ok: true, message: "Categoria criada." };
}

/** Muda só o nome exibido; o slug fica, para não quebrar vínculos. */
export async function renameCategoria(slug: string, nome: string): Promise<Resultado> {
  const clean = nome.trim();
  if (!clean) return { ok: false, message: "Informe um nome." };
  const sb = await createServerSupabase();
  const { error } = await sb.from("categorias").update({ nome: clean }).eq("slug", slug);
  if (error) return erroCategoria(error);
  refresh();
  return { ok: true, message: "Categoria renomeada." };
}

export async function deleteCategoria(slug: string): Promise<Resultado> {
  const sb = await createServerSupabase();
  const { error } = await sb.from("categorias").delete().eq("slug", slug);
  if (error) return erroCategoria(error);
  refresh();
  return { ok: true, message: "Categoria excluída." };
}

/** Cria um ingrediente reutilizável (fica disponível para todos os produtos). */
export async function createIngrediente(nome: string): Promise<{ ok: boolean; message: string }> {
  const clean = nome.trim().toLowerCase();
  if (!clean) return { ok: false, message: "Informe um nome." };
  const sb = await createServerSupabase();
  const { error } = await sb.from("ingredientes").insert({ nome: clean });
  if (error) {
    // 23505 = unique_violation → já existe (tratamos como sucesso silencioso)
    if (error.code === "23505") return { ok: true, message: "Ingrediente já existia." };
    return { ok: false, message: error.message };
  }
  revalidatePath("/admin/cardapio");
  return { ok: true, message: "Ingrediente criado." };
}
