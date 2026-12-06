"use client";

import { useRef, useState } from "react";
import { Modal, inputCls } from "@/components/admin/ui";
import { slugify } from "@/lib/data";
import { ARQUIVOS_BUCKET, PDF_MAX_BYTES, SLUG_RE, novoCaminho } from "@/lib/arquivos";
import { createBrowserSupabase } from "@/lib/supabase/browser";
import { formatBytes } from "@/lib/upload-client";
import { criarArquivo, substituirArquivo, excluirArquivo, type Resultado } from "./actions";

export type Arquivo = {
  id: string;
  titulo: string;
  slug: string;
  caminho: string;
  atualizado_em: string;
};

const fmtData = (d: string) =>
  new Date(d).toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  });

/** Confere tamanho e a assinatura "%PDF-" (a extensão sozinha não garante nada). */
async function validarPdf(file: File): Promise<string | null> {
  if (file.size > PDF_MAX_BYTES) {
    return `O arquivo tem ${formatBytes(file.size)}. O limite é 20 MB.`;
  }
  const inicio = await file.slice(0, 5).text();
  if (!file.name.toLowerCase().endsWith(".pdf") || inicio !== "%PDF-") {
    return "Envie somente arquivos PDF.";
  }
  return null;
}

/**
 * Envia o PDF direto do navegador ao Storage e grava o registro. Se a gravação
 * for recusada, apaga o que acabou de subir.
 */
async function enviar(
  file: File,
  slug: string,
  gravar: (caminho: string) => Promise<Resultado>,
): Promise<Resultado> {
  const invalido = await validarPdf(file);
  if (invalido) return { erro: invalido };

  const bucket = createBrowserSupabase().storage.from(ARQUIVOS_BUCKET);
  const caminho = novoCaminho(slug);
  const { error } = await bucket.upload(caminho, file, { contentType: "application/pdf" });
  if (error) return { erro: error.message };

  // Se a ação lançar (ex.: queda de rede), não dá para saber se o registro foi
  // gravado; nesse caso o arquivo fica, para nunca quebrar um link válido.
  const res = await gravar(caminho);
  if (res.erro) await bucket.remove([caminho]);
  return res;
}

export default function ArquivosAdmin({
  arquivos,
  erroCarga,
}: {
  arquivos: Arquivo[];
  erroCarga?: string;
}) {
  const [novo, setNovo] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [copiado, setCopiado] = useState<string | null>(null);

  async function executar(id: string, acao: () => Promise<Resultado>) {
    setOcupado(id);
    setMsg("");
    try {
      const res = await acao();
      setMsg(res.erro ?? res.aviso ?? "");
    } catch {
      setMsg("Falha na operação. Atualize a página e confira o resultado.");
    } finally {
      setOcupado(null);
    }
  }

  async function copiar(a: Arquivo) {
    const link = `${window.location.origin}/arquivos/${a.slug}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopiado(a.id);
      setTimeout(() => setCopiado((c) => (c === a.id ? null : c)), 2000);
    } catch {
      window.prompt("Copie o link:", link);
    }
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between rounded-lg bg-white p-3 shadow-sm">
        <h1 className="text-lg font-bold text-forneria-black">Arquivos</h1>
        <button onClick={() => setNovo(true)} className="rounded-full bg-forneria-red px-5 py-2 text-sm font-bold text-white">
          Adicionar +
        </button>
      </div>

      {(erroCarga || msg) && (
        <p role="alert" className="mb-4 rounded-lg bg-white p-3 text-sm text-forneria-red shadow-sm">
          {erroCarga ? `Não foi possível carregar os arquivos: ${erroCarga}` : msg}
        </p>
      )}

      <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b text-left text-xs uppercase text-forneria-black/60">
              <th className="p-3">Título</th>
              <th className="p-3">Link</th>
              <th className="p-3">Atualizado em</th>
              <th className="p-3">Ações</th>
            </tr>
          </thead>
          <tbody>
            {arquivos.map((a) => (
              <tr key={a.id} className="border-b last:border-0 hover:bg-forneria-gray/40">
                <td className="p-3 font-medium text-forneria-black">{a.titulo}</td>
                <td className="p-3">
                  <a href={`/arquivos/${a.slug}`} target="_blank" rel="noopener noreferrer" className="text-forneria-black/60 hover:underline">
                    /arquivos/{a.slug}
                  </a>
                </td>
                <td className="p-3 text-forneria-black/60">{fmtData(a.atualizado_em)}</td>
                <td className="p-3">
                  <div className="flex gap-2">
                    <button onClick={() => copiar(a)} className="whitespace-nowrap rounded-md border border-gray-300 px-3 py-1.5 font-semibold hover:border-forneria-red">
                      {copiado === a.id ? "Copiado ✓" : "Copiar link"}
                    </button>
                    <BotaoSubstituir
                      enviando={ocupado === a.id}
                      desabilitado={ocupado !== null}
                      onFile={(file) =>
                        executar(a.id, () => enviar(file, a.slug, (caminho) => substituirArquivo(a.id, caminho)))
                      }
                    />
                    <button
                      disabled={ocupado !== null}
                      onClick={() => {
                        if (confirm(`Excluir "${a.titulo}"? O link /arquivos/${a.slug} deixa de funcionar.`)) {
                          executar(a.id, () => excluirArquivo(a.id));
                        }
                      }}
                      className="rounded-md border border-gray-300 px-3 py-1.5 font-semibold text-forneria-red hover:border-forneria-red disabled:opacity-50"
                    >
                      Excluir
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {arquivos.length === 0 && !erroCarga && (
              <tr>
                <td colSpan={4} className="p-6 text-center text-forneria-black/40">
                  Nenhum arquivo enviado.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {novo && <NovoArquivo onClose={() => setNovo(false)} />}
    </div>
  );
}

function BotaoSubstituir({
  enviando,
  desabilitado,
  onFile,
}: {
  enviando: boolean;
  desabilitado: boolean;
  onFile: (file: File) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        disabled={desabilitado}
        onClick={() => ref.current?.click()}
        className="rounded-md border border-gray-300 px-3 py-1.5 font-semibold hover:border-forneria-red disabled:opacity-50"
      >
        {enviando ? "Aguarde..." : "Substituir"}
      </button>
      <input
        ref={ref}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onFile(file);
        }}
      />
    </>
  );
}

function NovoArquivo({ onClose }: { onClose: () => void }) {
  const [titulo, setTitulo] = useState("");
  // null = o slug acompanha o título até ser editado à mão.
  const [slugManual, setSlugManual] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const slug = slugManual ?? slugify(titulo);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    if (!titulo.trim() || !SLUG_RE.test(slug)) {
      setErro("Informe o título e um slug com letras minúsculas, números e hífens.");
      return;
    }
    setEnviando(true);
    setErro("");
    try {
      const res = await enviar(file, slug, (caminho) => criarArquivo(titulo, slug, caminho));
      if (res.erro) setErro(res.erro);
      else onClose();
    } catch {
      setErro("Falha no envio. Atualize a página e confira se o arquivo foi salvo.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal title="Novo arquivo" onClose={() => { if (!enviando) onClose(); }}>
      <form onSubmit={salvar} className="space-y-3">
        <label className="block text-sm">
          <span className="mb-1 block text-forneria-black/70">Título</span>
          <input value={titulo} onChange={(e) => setTitulo(e.target.value)} required className={inputCls} />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-forneria-black/70">Slug (final do link, não muda depois)</span>
          <input value={slug} onChange={(e) => setSlugManual(e.target.value.toLowerCase())} required className={inputCls} />
          <span className="mt-1 block text-xs text-forneria-black/50">/arquivos/{slug || "..."}</span>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-forneria-black/70">PDF (até 20 MB)</span>
          <input type="file" accept="application/pdf,.pdf" required onChange={(e) => setFile(e.target.files?.[0] ?? null)} className={inputCls} />
        </label>
        {erro && <p role="alert" className="text-sm text-forneria-red">{erro}</p>}
        <div className="flex justify-end">
          <button type="submit" disabled={enviando} className="rounded-md bg-forneria-red px-6 py-2 font-bold text-white disabled:opacity-60">
            {enviando ? "Enviando..." : "Enviar"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
