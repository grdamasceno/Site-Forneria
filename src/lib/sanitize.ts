import sanitizeHtml from "sanitize-html";

/**
 * Limpa o HTML vindo do banco (texto das novidades) antes de exibir: só as
 * tags do editor de texto, sem script, iframe, eventos (onclick...) ou style.
 */
export function sanitizeRichText(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      "p", "br", "strong", "b", "em", "i", "u", "s", "a", "ul", "ol", "li",
      "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "hr", "code", "pre", "span",
    ],
    allowedAttributes: { a: ["href", "target", "rel"] },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    transformTags: {
      a: sanitizeHtml.simpleTransform("a", { rel: "noopener noreferrer nofollow" }, true),
    },
  });
}

/** Aceita só link interno ("/algo") ou http(s). Qualquer outra coisa vira undefined. */
export function safeHref(url: string | null | undefined): string | undefined {
  const u = (url ?? "").trim();
  if (!u) return undefined;
  if (u.startsWith("/") && !u.startsWith("//")) return u;
  try {
    const parsed = new URL(u);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? u : undefined;
  } catch {
    return undefined;
  }
}

/** JSON-LD seguro para <script>: impede fechar a tag com "</script>" vindo do banco. */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
