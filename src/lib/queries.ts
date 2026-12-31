// Server-side data access — reads from Supabase (public/anon, governed by RLS).
import { unstable_cache } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { FRANQUIA_URL, unitSlug, type Product, type Unit, type Post, type Brand, type Banner, type ProductCategory, type DeliveryLink, type Categoria, CATEGORIAS_PADRAO } from "@/lib/data";
import { ingredientesDisponiveis } from "@/lib/ingredientes";
import { ptDateToIso } from "@/lib/dates";
import { safeHref } from "@/lib/sanitize";

/**
 * URL do "Seja um franqueado", vinda da tabela `configuracoes` (chave
 * "franquia_url"). Cacheada e invalidada sob demanda (tag "franquia-url")
 * quando o admin salva um novo valor — assim ela não força toda página do
 * site a virar dinâmica, só a re-busca quando de fato muda.
 */
export const getFranquiaUrl = unstable_cache(
  async (): Promise<string> => {
    const { data } = await supabase
      .from("configuracoes")
      .select("valor")
      .eq("chave", "franquia_url")
      .maybeSingle();
    return safeHref(data?.valor) || FRANQUIA_URL;
  },
  ["franquia-url"],
  { tags: ["franquia-url"], revalidate: 3600 },
);

/**
 * Ingredientes reutilizáveis. Lê da tabela `ingredientes`; se ela ainda não
 * existir (migração 0004 não rodada) ou vier vazia, cai na lista fixa do código.
 */
export async function getIngredientes(): Promise<string[]> {
  const { data, error } = await supabase
    .from("ingredientes")
    .select("nome")
    .eq("ativo", true)
    .order("nome");
  if (error || !data || data.length === 0) return ingredientesDisponiveis;
  return data.map((r) => r.nome);
}

/**
 * Categorias de produto. Se a tabela ainda não existir (migração 0006 não
 * rodada) ou vier vazia, cai nas categorias originais.
 */
export async function getCategorias(): Promise<Categoria[]> {
  const { data, error } = await supabase
    .from("categorias")
    .select("slug, nome, ordem")
    .order("ordem")
    .order("nome");
  if (error || !data || data.length === 0) return CATEGORIAS_PADRAO;
  return data;
}

type NutricaoRow = {
  tamanho: string | null;
  porcao: string | null;
  carboidratos: string | null;
  proteinas: string | null;
  gorduras_totais: string | null;
  gorduras_saturadas: string | null;
  fibras: string | null;
  calorias_kcal: string | null;
  gorduras_trans: string | null;
  sodio: string | null;
  calorias_kj: string | null;
};

type ProdutoRow = {
  nome: string;
  slug: string;
  categoria: string;
  imagem: string | null;
  ingredientes: string | null;
  destaque_imagem?: string | null;
  produto_nutricao?: NutricaoRow[];
};

function toNutrition(n: NutricaoRow) {
  return {
    tamanho: n.tamanho ?? undefined,
    porcao: n.porcao ?? undefined,
    carboidratos: n.carboidratos ?? undefined,
    proteinas: n.proteinas ?? undefined,
    gordurasTotais: n.gorduras_totais ?? undefined,
    gordurasSaturadas: n.gorduras_saturadas ?? undefined,
    fibras: n.fibras ?? undefined,
    caloriasKcal: n.calorias_kcal ?? undefined,
    gordurasTrans: n.gorduras_trans ?? undefined,
    sodio: n.sodio ?? undefined,
    caloriasKj: n.calorias_kj ?? undefined,
  };
}

/** Ordena por tamanho numérico (20 → 30 → 40 cm); sem número vai ao fim. */
function sizeOrder(t?: string | null): number {
  const m = (t ?? "").match(/\d+/);
  return m ? Number(m[0]) : 9999;
}

function toProduct(r: ProdutoRow): Product {
  const rows = Array.isArray(r.produto_nutricao) ? [...r.produto_nutricao] : [];
  rows.sort((a, b) => sizeOrder(a.tamanho) - sizeOrder(b.tamanho));
  const nutritionList = rows.map(toNutrition);
  return {
    name: r.nome,
    slug: r.slug,
    category: r.categoria as ProductCategory,
    image: r.imagem ?? "",
    ingredients: r.ingredientes ?? undefined,
    nutrition: nutritionList[0],
    nutritionList: nutritionList.length ? nutritionList : undefined,
  };
}

export async function getProducts(): Promise<Product[]> {
  const { data, error } = await supabase
    .from("produtos")
    .select("nome, slug, categoria, imagem, ingredientes, ordem, produto_nutricao(*)")
    .eq("ativo", true)
    .order("nome");
  if (error || !data) return [];
  return data.map(toProduct);
}

export async function getProductBySlug(slug: string): Promise<Product | null> {
  const { data, error } = await supabase
    .from("produtos")
    .select("nome, slug, categoria, imagem, ingredientes, produto_nutricao(*)")
    .eq("slug", slug)
    .maybeSingle();
  if (error || !data) return null;
  return toProduct(data);
}

export async function getUnits(): Promise<Unit[]> {
  const { data, error } = await supabase
    .from("unidades")
    .select("nome, estado, cidade, endereco, horario, imagem, ordem, regioes(nome, telefone)")
    .eq("ativo", true)
    .order("ordem");
  if (error || !data) return [];
  return data.map((r): Unit => {
    const reg = Array.isArray(r.regioes) ? r.regioes[0] : r.regioes;
    return {
      name: r.nome,
      state: r.estado ?? "",
      city: r.cidade ?? "",
      address: r.endereco ?? "",
      hours: r.horario ?? "",
      phone: reg?.telefone ?? "",
      region: reg?.nome ?? "",
      image: r.imagem ?? "",
    };
  });
}

/** Units have no dedicated slug column — matches by slugifying the name,
 * same approach as getPostBySlug. */
export async function getUnitBySlug(slug: string): Promise<Unit | null> {
  const units = await getUnits();
  return units.find((u) => unitSlug(u) === slug) ?? null;
}

/** Looks up a unit's row id by slug, for queries keyed on unidade_id
 * (delivery links) rather than on the Unit fields themselves. */
async function getUnidadeId(slug: string): Promise<string | null> {
  const { data, error } = await supabase
    .from("unidades")
    .select("id, nome")
    .eq("ativo", true);
  if (error || !data) return null;
  const match = (data as { id: string; nome: string }[]).find(
    (r) => unitSlug({ name: r.nome } as Unit) === slug,
  );
  return match?.id ?? null;
}

/** Delivery links (iFood, DD, Olga...) for one unit, ordered by the
 * platform's configured order. A link with no unidade_id never shows up
 * here — it only exists in the admin's link registry until assigned. */
export async function getDeliveryLinksByUnitSlug(slug: string): Promise<DeliveryLink[]> {
  const unidadeId = await getUnidadeId(slug);
  if (!unidadeId) return [];

  const { data, error } = await supabase
    .from("delivery_links")
    .select("url, delivery_plataformas(nome, icone, ordem)")
    .eq("unidade_id", unidadeId);
  if (error || !data) return [];

  type Row = { url: string; delivery_plataformas: { nome: string; icone: string | null; ordem: number } | { nome: string; icone: string | null; ordem: number }[] | null };
  return (data as Row[])
    .map((r) => {
      const p = Array.isArray(r.delivery_plataformas) ? r.delivery_plataformas[0] : r.delivery_plataformas;
      if (!p) return null;
      return { plataforma: p.nome, icone: p.icone, url: r.url, ordem: p.ordem };
    })
    .filter((l): l is DeliveryLink & { ordem: number } => l !== null)
    .sort((a, b) => a.ordem - b.ordem)
    .map(({ plataforma, icone, url }) => ({ plataforma, icone, url }));
}

export async function getPosts(): Promise<Post[]> {
  const { data, error } = await supabase
    .from("posts")
    .select("slug, titulo, data, resumo, conteudo, imagem, ordem")
    .eq("publicado", true)
    .order("ordem");
  if (error || !data) return [];
  // "data" is free text typed in the admin (e.g. "16 de setembro de 2026"),
  // not a real date column, so chronological order has to be computed here
  // rather than via the query. Posts whose date doesn't parse fall back to
  // the manual "ordem" field, keeping their relative position.
  const sorted = [...data].sort((a, b) => {
    const isoA = a.data ? ptDateToIso(a.data) : undefined;
    const isoB = b.data ? ptDateToIso(b.data) : undefined;
    if (isoA && isoB) return isoB.localeCompare(isoA);
    if (isoA) return -1;
    if (isoB) return 1;
    return 0;
  });
  return sorted.map((r): Post => ({
    slug: r.slug,
    title: r.titulo,
    date: r.data ?? "",
    excerpt: r.resumo ?? "",
    text: r.conteudo ?? undefined,
    image: r.imagem ?? "",
  }));
}

export async function getPostBySlug(slug: string): Promise<Post | null> {
  const posts = await getPosts();
  return posts.find((p) => p.slug === slug) ?? null;
}

export async function getWeeklySuggestions(): Promise<Product[]> {
  const { data, error } = await supabase
    .from("produtos")
    .select("nome, slug, categoria, imagem, destaque_imagem")
    .eq("ativo", true)
    .eq("semana", true)
    .order("nome");
  if (error || !data) return [];
  return data.map((r): Product => ({
    name: r.nome,
    slug: r.slug,
    category: r.categoria as ProductCategory,
    image: r.destaque_imagem || r.imagem || "",
  }));
}

// "Mais Pedidos" home band: three fixed best-sellers, in this order.
const MOST_ORDERED_NAMES = ["Calabresa", "A Moda", "Catuperoni"];

export async function getMostOrdered(): Promise<Product[]> {
  const { data, error } = await supabase
    .from("produtos")
    .select("nome, slug, categoria, imagem, destaque_imagem")
    .eq("ativo", true)
    .in("nome", MOST_ORDERED_NAMES);
  if (error || !data) return [];
  const products = data.map((r): Product => ({
    name: r.nome,
    slug: r.slug,
    category: r.categoria as ProductCategory,
    image: r.destaque_imagem || r.imagem || "",
  }));
  // Keep the curated order regardless of how the DB returns them.
  return MOST_ORDERED_NAMES.map((n) => products.find((p) => p.name === n)).filter(
    (p): p is Product => Boolean(p),
  );
}

export async function getBrands(): Promise<Brand[]> {
  const { data, error } = await supabase
    .from("marcas")
    .select("nome, descricao, imagem, ordem")
    .eq("ativo", true)
    .order("ordem");
  if (error || !data) return [];
  return data.map((r): Brand => ({
    name: r.nome,
    description: r.descricao ?? "",
    image: r.imagem ?? "",
  }));
}

export async function getBanners(): Promise<Banner[]> {
  const { data, error } = await supabase
    .from("banners")
    .select("alt, imagem, imagem_mobile, href, ordem")
    .eq("ativo", true)
    .order("ordem");
  if (error || !data) return [];
  return data.map((r): Banner => ({
    alt: r.alt ?? "",
    image: r.imagem,
    imageWidth: 1920,
    imageHeight: 660,
    imageMobile: r.imagem_mobile ?? undefined,
    imageMobileWidth: 700,
    imageMobileHeight: 1300,
    href: safeHref(r.href),
  }));
}
