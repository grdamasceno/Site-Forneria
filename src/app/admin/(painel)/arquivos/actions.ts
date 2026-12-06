"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabase } from "@/lib/supabase/server";
import { ARQUIVOS_BUCKET, SLUG_RE, caminhoValido } from "@/lib/arquivos";

// O arquivo NÃO passa por aqui: o navegador envia direto ao Storage e estas
// ações só gravam o registro. Tudo usa a sessão do usuário, então o RLS vale.
// Erros voltam como valor porque, em produção, o Next oculta a mensagem de
// exceções lançadas em Server Actions.
export type Resultado = { erro?: string; aviso?: string };

async function sessao() {
  const sb = await createServerSupabase();
  const { data: { user } } = await sb.auth.getUser();
  return user ? sb : null;
}

type Sb = NonNullable<Awaited<ReturnType<typeof sessao>>>;

const NAO_AUTORIZADO: Resultado = { erro: "Sessão expirada. Entre novamente." };

function refresh() {
  revalidatePath("/admin/arquivos");
}

async function apagarDoStorage(sb: Sb, caminho: string) {
  const { error } = await sb.storage.from(ARQUIVOS_BUCKET).remove([caminho]);
  return error?.message;
}

export async function criarArquivo(titulo: string, slug: string, caminho: string): Promise<Resultado> {
  const sb = await sessao();
  if (!sb) return NAO_AUTORIZADO;
  titulo = titulo.trim();
  if (!titulo || !SLUG_RE.test(slug) || !caminhoValido(slug, caminho)) {
    return { erro: "Dados inválidos." };
  }
  const { error } = await sb.from("arquivos").insert({ titulo, slug, caminho });
  if (error) {
    return { erro: error.code === "23505" ? "Já existe um arquivo com esse slug." : error.message };
  }
  refresh();
  return {};
}

export async function substituirArquivo(id: string, caminho: string): Promise<Resultado> {
  const sb = await sessao();
  if (!sb) return NAO_AUTORIZADO;

  const { data: atual, error: erroBusca } = await sb
    .from("arquivos")
    .select("slug, caminho")
    .eq("id", id)
    .maybeSingle();
  if (erroBusca) return { erro: erroBusca.message };
  if (!atual) return { erro: "Arquivo não encontrado." };
  if (!caminhoValido(atual.slug, caminho) || caminho === atual.caminho) {
    return { erro: "Dados inválidos." };
  }

  // O filtro pelo caminho antigo evita que duas substituições simultâneas
  // deixem um arquivo órfão no Storage.
  const { data: gravado, error } = await sb
    .from("arquivos")
    .update({ caminho, atualizado_em: new Date().toISOString() })
    .eq("id", id)
    .eq("caminho", atual.caminho)
    .select("id");
  if (error) return { erro: error.message };
  if (!gravado?.length) {
    return { erro: "O arquivo foi alterado por outra pessoa. Atualize a página e tente de novo." };
  }

  const falha = await apagarDoStorage(sb, atual.caminho);
  refresh();
  return falha
    ? { aviso: `Arquivo substituído, mas o antigo (${atual.caminho}) não foi apagado: ${falha}` }
    : {};
}

export async function excluirArquivo(id: string): Promise<Resultado> {
  const sb = await sessao();
  if (!sb) return NAO_AUTORIZADO;

  const { data: atual, error: erroBusca } = await sb
    .from("arquivos")
    .select("caminho")
    .eq("id", id)
    .maybeSingle();
  if (erroBusca) return { erro: erroBusca.message };
  if (!atual) return { erro: "Arquivo não encontrado." };

  // Storage primeiro: se falhar, o registro continua na lista para tentar de
  // novo, em vez de sobrar um PDF público sem dono.
  const falha = await apagarDoStorage(sb, atual.caminho);
  if (falha) return { erro: falha };

  const { error } = await sb.from("arquivos").delete().eq("id", id);
  if (error) return { erro: error.message };
  refresh();
  return {};
}
