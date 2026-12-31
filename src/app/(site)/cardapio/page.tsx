import { jsonLd } from "@/lib/sanitize";
import type { Metadata } from "next";
import HeroBanner from "@/components/HeroBanner";
import CardapioClient, { type CardapioFilter } from "@/components/CardapioClient";
import { getCategorias, getProducts } from "@/lib/queries";
import { absoluteImageUrl, productSlug, SITE_URL, type Categoria, type Product } from "@/lib/data";

export const metadata: Metadata = {
  title: "Cardápio — Forneria Original",
  description:
    "Confira o cardápio completo da Forneria Original: pizzas salgadas, doces, veganas e fornerito, com muito recheio e ingredientes selecionados. Peça já pelo delivery.",
  alternates: { canonical: "/cardapio" },
};

export const dynamic = "force-dynamic";

function menuSchema(products: Product[], categorias: Categoria[]) {
  const sections = categorias
    .map(({ slug: category, nome }) => {
      const items = products.filter((p) => p.category === category);
      if (items.length === 0) return null;
      return {
        "@type": "MenuSection",
        name: nome,
        hasMenuItem: items.map((p) => ({
          "@type": "MenuItem",
          name: p.name,
          description: p.ingredients,
          image: absoluteImageUrl(p.image),
          url: `${SITE_URL}/cardapio/${productSlug(p)}`,
          ...(category === "vegana" && { suitableForDiet: "https://schema.org/VeganDiet" }),
        })),
      };
    })
    .filter(Boolean);

  return {
    "@context": "https://schema.org",
    "@type": "Menu",
    name: "Cardápio Forneria Original",
    hasMenuSection: sections,
  };
}

export default async function CardapioPage() {
  const [products, categorias] = await Promise.all([getProducts(), getCategorias()]);

  // Categorias sem produto ativo não aparecem no filtro.
  const categoryFilters: CardapioFilter[] = [
    { key: "todos", label: "Todos", count: products.length },
    ...categorias
      .map((c) => ({
        key: c.slug,
        label: c.nome,
        count: products.filter((p) => p.category === c.slug).length,
      }))
      .filter((f) => f.count > 0),
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(menuSchema(products, categorias)) }}
      />

      <HeroBanner title="Cardápio" />
      <CardapioClient products={products} categoryFilters={categoryFilters} />
    </>
  );
}
