// Regras da área "Arquivos", usadas no navegador e no servidor.

export const ARQUIVOS_BUCKET = "arquivos";

/** Mesmo limite configurado no bucket (migração 0007). */
export const PDF_MAX_BYTES = 20 * 1024 * 1024;

export const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Nome novo a cada envio, para o link nunca servir uma versão antiga do cache. */
export function novoCaminho(slug: string) {
  return `${slug}-${Date.now()}.pdf`;
}

export function caminhoValido(slug: string, caminho: string) {
  const prefixo = `${slug}-`;
  return caminho.startsWith(prefixo) && /^\d+\.pdf$/.test(caminho.slice(prefixo.length));
}
