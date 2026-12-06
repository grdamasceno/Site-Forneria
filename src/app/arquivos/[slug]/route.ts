import { NextResponse } from "next/server";
import { ARQUIVOS_BUCKET, SLUG_RE } from "@/lib/arquivos";
import { supabaseAdmin } from "@/lib/supabase/admin";

// Link fixo para divulgar: redireciona para a versão atual do PDF. Temporário e
// sem cache, para uma substituição valer na hora.
export const dynamic = "force-dynamic";

const SEM_CACHE = { "Cache-Control": "no-store, max-age=0" };

function texto(mensagem: string, status: number) {
  return new NextResponse(mensagem, {
    status,
    headers: { ...SEM_CACHE, "Content-Type": "text/plain; charset=utf-8" },
  });
}

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!SLUG_RE.test(slug)) return texto("Arquivo não encontrado.", 404);

  // service_role porque a tabela não tem leitura pública; só o caminho do slug
  // pedido é consultado.
  const { data, error } = await supabaseAdmin
    .from("arquivos")
    .select("caminho")
    .eq("slug", slug)
    .maybeSingle();
  if (error) return texto("Não foi possível abrir o arquivo agora. Tente novamente.", 503);
  if (!data) return texto("Arquivo não encontrado.", 404);

  const { publicUrl } = supabaseAdmin.storage.from(ARQUIVOS_BUCKET).getPublicUrl(data.caminho).data;
  return NextResponse.redirect(publicUrl, { status: 307, headers: SEM_CACHE });
}
