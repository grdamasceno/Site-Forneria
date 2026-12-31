"use client";

import { useState } from "react";
import Link from "next/link";
import { Modal, inputCls } from "@/components/admin/ui";

type Dados = Record<string, unknown> | null;

export type Registro = {
  id: number;
  criado_em: string;
  tabela: string;
  operacao: string;
  registro_id: string | null;
  dados_antigos: Dados;
  dados_novos: Dados;
  usuario_email: string | null;
  ip: string | null;
  ip_origem: string | null;
};

const TABELAS: Record<string, string> = {
  produtos: "Produtos",
  produto_nutricao: "Tabela nutricional",
  categorias: "Categorias",
  ingredientes: "Ingredientes",
  marcas: "Marcas",
  unidades: "Unidades",
  regioes: "Regiões",
  delivery_plataformas: "Plataformas de delivery",
  delivery_links: "Links de delivery",
  posts: "Novidades",
  banners: "Banners",
  page_assets: "Imagens de páginas",
  parceiros: "Parceiros",
  configuracoes: "Configurações",
  form_emails: "E-mails dos formulários",
  arquivos: "Arquivos",
  usuarios: "Usuários",
  acesso: "Acessos",
};

const OPERACOES: Record<string, { texto: string; cor: string }> = {
  INSERT: { texto: "Criado", cor: "bg-green-100 text-green-700" },
  UPDATE: { texto: "Alterado", cor: "bg-amber-100 text-amber-700" },
  DELETE: { texto: "Excluído", cor: "bg-red-100 text-red-700" },
  LOGIN: { texto: "Login", cor: "bg-blue-100 text-blue-700" },
  USUARIO_CRIADO: { texto: "Usuário criado", cor: "bg-green-100 text-green-700" },
  USUARIO_EXCLUIDO: { texto: "Usuário excluído", cor: "bg-red-100 text-red-700" },
  SENHA_GERADA: { texto: "Nova senha gerada", cor: "bg-amber-100 text-amber-700" },
  MFA_REMOVIDO: { texto: "2FA removido", cor: "bg-amber-100 text-amber-700" },
};

const fmtData = (d: string) =>
  new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "medium", timeZone: "America/Sao_Paulo" });

/** Nome legível do registro, a partir da cópia guardada. */
function rotulo(r: Registro) {
  const d = r.dados_novos ?? r.dados_antigos ?? {};
  for (const k of ["nome", "titulo", "alt", "email", "url", "slug", "chave"]) {
    if (typeof d[k] === "string" && d[k]) return d[k] as string;
  }
  return r.registro_id ?? "—";
}

const valor = (v: unknown) =>
  v === null || v === undefined ? "—" : typeof v === "string" ? v : JSON.stringify(v);

function Campos({ dados, cor }: { dados: Record<string, unknown>; cor?: string }) {
  return (
    <dl className="space-y-2">
      {Object.entries(dados).map(([k, v]) => (
        <div key={k}>
          <dt className="text-xs font-semibold uppercase text-forneria-black/50">{k}</dt>
          <dd className={`whitespace-pre-wrap break-words text-sm ${cor ?? ""}`}>{valor(v)}</dd>
        </div>
      ))}
    </dl>
  );
}

function Detalhes({ r }: { r: Registro }) {
  const antigos = r.dados_antigos;
  const novos = r.dados_novos;

  if (antigos && novos) {
    const chaves = [...new Set([...Object.keys(antigos), ...Object.keys(novos)])];
    const mudou = chaves.filter((k) => JSON.stringify(antigos[k]) !== JSON.stringify(novos[k]));
    return (
      <div className="space-y-4">
        <p className="text-xs text-forneria-black/50">Só os campos que mudaram:</p>
        {mudou.map((k) => (
          <div key={k}>
            <p className="text-xs font-semibold uppercase text-forneria-black/50">{k}</p>
            <p className="whitespace-pre-wrap break-words rounded bg-red-50 p-2 text-sm text-red-800">
              <span className="mr-1 font-bold">antes:</span>
              {valor(antigos[k])}
            </p>
            <p className="mt-1 whitespace-pre-wrap break-words rounded bg-green-50 p-2 text-sm text-green-800">
              <span className="mr-1 font-bold">depois:</span>
              {valor(novos[k])}
            </p>
          </div>
        ))}
        <details>
          <summary className="cursor-pointer text-sm text-forneria-red">Ver a cópia completa do registro antes da edição</summary>
          <div className="mt-3">
            <Campos dados={antigos} />
          </div>
        </details>
      </div>
    );
  }

  const dados = antigos ?? novos;
  return (
    <div>
      <p className="mb-3 text-xs text-forneria-black/50">
        {antigos ? "Cópia do registro no momento da exclusão:" : "Registro criado:"}
      </p>
      {dados ? <Campos dados={dados} /> : <p className="text-sm">Sem dados.</p>}
    </div>
  );
}

export default function AuditoriaAdmin({
  registros,
  total,
  pagina,
  porPagina,
  filtros,
  erro,
}: {
  registros: Registro[];
  total: number;
  pagina: number;
  porPagina: number;
  filtros: { tabela: string; operacao: string; usuario: string };
  erro?: string;
}) {
  const [aberto, setAberto] = useState<Registro | null>(null);
  const paginas = Math.max(1, Math.ceil(total / porPagina));

  const href = (pg: number) => {
    const q = new URLSearchParams();
    if (filtros.tabela) q.set("tabela", filtros.tabela);
    if (filtros.operacao) q.set("operacao", filtros.operacao);
    if (filtros.usuario) q.set("usuario", filtros.usuario);
    if (pg > 1) q.set("pagina", String(pg));
    const s = q.toString();
    return `/admin/auditoria${s ? `?${s}` : ""}`;
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg bg-white p-4 shadow-sm">
        <h1 className="mb-3 text-lg font-bold text-forneria-black">Auditoria</h1>
        <form className="flex flex-wrap items-end gap-3" method="get">
          <label className="text-xs text-forneria-black/60">
            Área
            <select name="tabela" defaultValue={filtros.tabela} className={`${inputCls} mt-1 w-52`}>
              <option value="">Todas</option>
              {Object.entries(TABELAS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </label>
          <label className="text-xs text-forneria-black/60">
            Ação
            <select name="operacao" defaultValue={filtros.operacao} className={`${inputCls} mt-1 w-44`}>
              <option value="">Todas</option>
              {Object.entries(OPERACOES).map(([k, v]) => (
                <option key={k} value={k}>{v.texto}</option>
              ))}
            </select>
          </label>
          <label className="text-xs text-forneria-black/60">
            Usuário
            <input name="usuario" defaultValue={filtros.usuario} placeholder="e-mail" className={`${inputCls} mt-1 w-56`} />
          </label>
          <button type="submit" className="rounded-md bg-forneria-red px-5 py-2 text-sm font-bold text-white">Filtrar</button>
          {(filtros.tabela || filtros.operacao || filtros.usuario) && (
            <Link href="/admin/auditoria" className="py-2 text-sm text-forneria-black/50 hover:text-forneria-red">Limpar</Link>
          )}
        </form>
      </div>

      {erro && <p role="alert" className="rounded-lg bg-white p-3 text-sm text-forneria-red shadow-sm">Não foi possível carregar: {erro}</p>}

      <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
        <table className="w-full min-w-[820px] text-sm">
          <thead>
            <tr className="border-b text-left text-xs uppercase text-forneria-black/60">
              <th className="p-3">Quando</th>
              <th className="p-3">Quem</th>
              <th className="p-3">IP</th>
              <th className="p-3">Área</th>
              <th className="p-3">Ação</th>
              <th className="p-3">Registro</th>
              <th className="p-3">Detalhes</th>
            </tr>
          </thead>
          <tbody>
            {registros.map((r) => {
              const op = OPERACOES[r.operacao] ?? { texto: r.operacao, cor: "bg-gray-100 text-gray-700" };
              return (
                <tr key={r.id} className="border-b align-top last:border-0 hover:bg-forneria-gray/40">
                  <td className="whitespace-nowrap p-3 text-forneria-black/60">{fmtData(r.criado_em)}</td>
                  <td className="p-3">{r.usuario_email ?? <span className="italic text-forneria-black/40">sistema</span>}</td>
                  <td className="whitespace-nowrap p-3 font-mono text-xs text-forneria-black/70">{r.ip ?? "—"}</td>
                  <td className="p-3">{TABELAS[r.tabela] ?? r.tabela}</td>
                  <td className="p-3">
                    <span className={`whitespace-nowrap rounded px-2 py-0.5 text-xs font-semibold ${op.cor}`}>{op.texto}</span>
                  </td>
                  <td className="max-w-xs truncate p-3 font-medium">{rotulo(r)}</td>
                  <td className="p-3">
                    <button onClick={() => setAberto(r)} className="text-forneria-red underline-offset-2 hover:underline">ver</button>
                  </td>
                </tr>
              );
            })}
            {registros.length === 0 && !erro && (
              <tr>
                <td colSpan={7} className="p-6 text-center text-forneria-black/40">Nenhum registro.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-sm text-forneria-black/60">
        <span>{total} registro(s) — página {pagina} de {paginas}</span>
        <span className="flex gap-2">
          {pagina > 1 && <Link href={href(pagina - 1)} className="rounded-md border border-gray-300 bg-white px-4 py-1.5 font-semibold">← Anterior</Link>}
          {pagina < paginas && <Link href={href(pagina + 1)} className="rounded-md border border-gray-300 bg-white px-4 py-1.5 font-semibold">Próxima →</Link>}
        </span>
      </div>

      {aberto && (
        <Modal
          wide
          title={`${OPERACOES[aberto.operacao]?.texto ?? aberto.operacao} — ${TABELAS[aberto.tabela] ?? aberto.tabela}`}
          onClose={() => setAberto(null)}
        >
          <p className="mb-4 text-sm text-forneria-black/60">
            {fmtData(aberto.criado_em)} · {aberto.usuario_email ?? "sistema"} · IP {aberto.ip ?? "não registrado"}
            {aberto.ip_origem && aberto.ip_origem !== aberto.ip && (
              <span className="block text-xs text-forneria-black/40">IP visto pelo banco: {aberto.ip_origem}</span>
            )}
          </p>
          <Detalhes r={aberto} />
        </Modal>
      )}
    </div>
  );
}
