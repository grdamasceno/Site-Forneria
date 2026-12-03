"use client";

import Image from "next/image";
import { useMemo, useRef, useState, useTransition } from "react";
import type { Categoria, ProductCategory } from "@/lib/data";
import { uploadToBucket, ext, compressImage, formatBytes } from "@/lib/upload-client";
import {
  createCategoria,
  renameCategoria,
  deleteCategoria,
  createProduto,
  createIngrediente,
  deleteProduto,
  renameProduto,
  saveNutricao,
  deleteNutricao,
  setCategoria,
  setIngredientes,
  setImagemUrl,
  toggleField,
} from "./actions";

// Pasta no bucket `cardapio` quando difere do slug da categoria.
const CAT_DIR: Partial<Record<string, string>> = {
  "pizza-salgada": "salgada",
  "pizza-doce": "doce",
};

export type NutricaoRow = {
  id: string;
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

export type AdminProduct = {
  id: string;
  nome: string;
  slug: string;
  categoria: ProductCategory;
  ativo: boolean;
  semana: boolean;
  imagem: string | null;
  destaque_imagem: string | null;
  imagem_mobile: string | null;
  ingredientes: string | null;
  produto_nutricao: NutricaoRow[];
};

function Toggle({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative h-6 w-11 rounded-full transition ${on ? "bg-forneria-red" : "bg-gray-300"}`}
      aria-pressed={on}
    >
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${on ? "left-[22px]" : "left-0.5"}`} />
    </button>
  );
}

function EditableName({ product }: { product: AdminProduct }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(product.nome);
  const [pending, start] = useTransition();

  function save() {
    const nome = value.trim();
    setEditing(false);
    if (!nome || nome === product.nome) {
      setValue(product.nome);
      return;
    }
    start(() => renameProduto(product.id, nome));
  }

  if (editing) {
    return (
      <input
        autoFocus
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") save();
          if (e.key === "Escape") { setValue(product.nome); setEditing(false); }
        }}
        className="w-full rounded border border-forneria-red px-2 py-1 text-sm font-medium uppercase outline-none"
      />
    );
  }

  return (
    <button
      type="button"
      onClick={() => { setValue(product.nome); setEditing(true); }}
      title="Clique para editar o nome"
      className="group flex items-center gap-1.5 text-left font-medium uppercase text-forneria-black hover:text-forneria-red"
    >
      <span>{product.nome}</span>
      <span className={`text-xs ${pending ? "" : "opacity-0 transition group-hover:opacity-60"}`}>
        {pending ? "..." : "✎"}
      </span>
    </button>
  );
}

function ImageCell({ product, campo, url }: { product: AdminProduct; campo: string; url: string | null }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState("");
  const [info, setInfo] = useState("");

  async function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setErro("");
    setInfo("");
    try {
      // Comprime no navegador (WebP, mantém transparência) antes de enviar.
      const otimizado = await compressImage(file);
      const dir = CAT_DIR[product.categoria] ?? product.categoria;
      const path = `${dir}/${product.slug}-${campo}.${ext(otimizado)}`;
      const publicUrl = await uploadToBucket("cardapio", path, otimizado);
      await setImagemUrl(product.id, campo, `${publicUrl}?v=${Date.now()}`);
      setInfo(
        otimizado === file
          ? formatBytes(file.size)
          : `${formatBytes(file.size)} → ${formatBytes(otimizado.size)}`,
      );
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Falha no upload.");
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }

  return (
    <span className="inline-block">
      <button type="button" onClick={() => ref.current?.click()} className="relative block h-12 w-12" title="Trocar imagem">
        {url ? (
          <Image src={url} alt="" fill sizes="48px" className="rounded object-cover" />
        ) : (
          <span className="flex h-12 w-12 items-center justify-center rounded border border-dashed border-gray-400 text-lg text-gray-400">+</span>
        )}
        {busy && <span className="absolute inset-0 grid place-items-center rounded bg-white/70 text-xs">...</span>}
        <input ref={ref} type="file" accept="image/*" className="hidden" onChange={handleChange} />
      </button>
      {erro && <span className="mt-1 block max-w-[100px] text-[10px] leading-tight text-forneria-red">{erro}</span>}
      {info && !erro && (
        <span className="mt-1 block max-w-[100px] text-[10px] leading-tight text-green-600">{info}</span>
      )}
    </span>
  );
}

export default function CardapioAdmin({
  products,
  ingredientes,
  categorias,
}: {
  products: AdminProduct[];
  ingredientes: string[];
  categorias: Categoria[];
}) {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("");
  const [ativo, setAtivo] = useState("");
  const [semana, setSemana] = useState("");
  const [, start] = useTransition();
  const [ingredientesDe, setIngredientesDe] = useState<AdminProduct | null>(null);
  const [nutricaoDe, setNutricaoDe] = useState<AdminProduct | null>(null);
  const [novo, setNovo] = useState(false);
  const [gerirCategorias, setGerirCategorias] = useState(false);

  const filtered = useMemo(() => {
    return products.filter((p) => {
      if (query && !p.nome.toLowerCase().includes(query.toLowerCase())) return false;
      if (cat && p.categoria !== cat) return false;
      if (ativo && String(p.ativo) !== ativo) return false;
      if (semana && String(p.semana) !== semana) return false;
      return true;
    });
  }, [products, query, cat, ativo, semana]);

  const sel = "rounded-md border border-gray-300 px-3 py-2 text-sm";

  return (
    <div>
      {/* Filtros */}
      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg bg-white p-3 shadow-sm">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Busque pelo nome" className={`${sel} flex-1`} />
        <select value={cat} onChange={(e) => setCat(e.target.value)} className={sel}>
          <option value="">Filtrar categoria</option>
          {categorias.map((c) => <option key={c.slug} value={c.slug}>{c.nome}</option>)}
        </select>
        <select value={ativo} onChange={(e) => setAtivo(e.target.value)} className={sel}>
          <option value="">Ativos / Inativos</option>
          <option value="true">Ativos</option>
          <option value="false">Inativos</option>
        </select>
        <select value={semana} onChange={(e) => setSemana(e.target.value)} className={sel}>
          <option value="">Sugestão da Semana</option>
          <option value="true">Na semana</option>
          <option value="false">Fora da semana</option>
        </select>
        <button
          onClick={() => setGerirCategorias(true)}
          className="rounded-full border border-forneria-red px-5 py-2 text-sm font-bold text-forneria-red"
        >
          Categorias
        </button>
        <button onClick={() => setNovo(true)} className="rounded-full bg-forneria-red px-5 py-2 text-sm font-bold text-white">
          Adicionar +
        </button>
      </div>

      {/* Tabela */}
      <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
        <table className="w-full min-w-[920px] text-sm">
          <thead>
            <tr className="border-b text-left text-xs uppercase text-forneria-black/60">
              <th className="p-3">Nome</th>
              <th className="p-3">Ativo</th>
              <th className="p-3">Semana</th>
              <th className="p-3">Categoria</th>
              <th className="p-3">Principal</th>
              <th className="p-3">Destaque</th>
              <th className="p-3">Mobile</th>
              <th className="p-3">Ingredientes</th>
              <th className="p-3">Nutricional</th>
              <th className="p-3">Excluir</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((p) => (
              <tr key={p.id} className="border-b last:border-0 hover:bg-forneria-gray/40">
                <td className="p-3"><EditableName product={p} /></td>
                <td className="p-3"><Toggle on={p.ativo} onClick={() => start(() => toggleField(p.id, "ativo", !p.ativo))} /></td>
                <td className="p-3"><Toggle on={p.semana} onClick={() => start(() => toggleField(p.id, "semana", !p.semana))} /></td>
                <td className="p-3">
                  <select
                    defaultValue={p.categoria}
                    onChange={(e) => start(() => setCategoria(p.id, e.target.value as ProductCategory))}
                    className="rounded border border-gray-300 px-2 py-1 text-sm"
                  >
                    {categorias.map((c) => <option key={c.slug} value={c.slug}>{c.nome}</option>)}
                  </select>
                </td>
                <td className="p-3"><ImageCell product={p} campo="principal" url={p.imagem} /></td>
                <td className="p-3"><ImageCell product={p} campo="destaque" url={p.destaque_imagem} /></td>
                <td className="p-3"><ImageCell product={p} campo="mobile" url={p.imagem_mobile} /></td>
                <td className="p-3">
                  <button onClick={() => setIngredientesDe(p)} className="text-forneria-red underline-offset-2 hover:underline">
                    {p.ingredientes ? "ver / editar" : "+ adicionar"}
                  </button>
                </td>
                <td className="p-3">
                  <button onClick={() => setNutricaoDe(p)} className="text-forneria-red underline-offset-2 hover:underline">
                    {p.produto_nutricao.length || "+"} {p.produto_nutricao.length ? "tab." : ""}
                  </button>
                </td>
                <td className="p-3">
                  <button
                    onClick={() => { if (confirm(`Excluir "${p.nome}"?`)) start(() => deleteProduto(p.id)); }}
                    className="text-gray-400 hover:text-forneria-red"
                    title="Excluir"
                  >
                    🗑
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-forneria-black/50">{filtered.length} produto(s)</p>

      {ingredientesDe && (
        <IngredientesModal product={ingredientesDe} todos={ingredientes} onClose={() => setIngredientesDe(null)} />
      )}
      {nutricaoDe && (
        <NutricaoModal product={nutricaoDe} onClose={() => setNutricaoDe(null)} />
      )}
      {novo && <NovoModal categorias={categorias} onClose={() => setNovo(false)} />}
      {gerirCategorias && (
        <CategoriasModal categorias={categorias} products={products} onClose={() => setGerirCategorias(false)} />
      )}
    </div>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div className="w-full max-w-lg overflow-hidden rounded-lg bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="bg-grad-dark flex items-center justify-between px-5 py-3 text-white">
          <h2 className="font-bold uppercase">{title}</h2>
          <button onClick={onClose} className="text-2xl leading-none">×</button>
        </div>
        <div className="max-h-[75vh] overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

function IngredientesModal({
  product,
  todos,
  onClose,
}: {
  product: AdminProduct;
  todos: string[];
  onClose: () => void;
}) {
  const [selected, setSelected] = useState<string[]>(
    (product.ingredientes ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );
  // Lista completa local (para os recém-criados aparecerem na hora).
  const [todosLocal, setTodosLocal] = useState<string[]>(todos);
  const [novo, setNovo] = useState("");
  const [, start] = useTransition();
  const [criando, startCriar] = useTransition();

  const available = todosLocal.filter((i) => !selected.includes(i));

  function add(name: string) {
    if (name && !selected.includes(name)) setSelected([...selected, name]);
  }
  function remove(name: string) {
    setSelected(selected.filter((s) => s !== name));
  }

  function criarNovo() {
    const nome = novo.trim().toLowerCase();
    if (!nome) return;
    // Já existe? apenas seleciona.
    if (todosLocal.some((i) => i.toLowerCase() === nome)) {
      const existente = todosLocal.find((i) => i.toLowerCase() === nome)!;
      add(existente);
      setNovo("");
      return;
    }
    setTodosLocal([...todosLocal, nome].sort((a, b) => a.localeCompare(b)));
    add(nome);
    setNovo("");
    startCriar(() => { createIngrediente(nome); });
  }
  function move(idx: number, dir: -1 | 1) {
    const next = [...selected];
    const j = idx + dir;
    if (j < 0 || j >= next.length) return;
    [next[idx], next[j]] = [next[j], next[idx]];
    setSelected(next);
  }

  return (
    <Modal title={`Ingredientes — ${product.nome}`} onClose={onClose}>
      <label className="mb-1 block text-sm font-medium text-forneria-black/70">
        Adicionar ingrediente
      </label>
      <select
        value=""
        onChange={(e) => { add(e.target.value); e.target.value = ""; }}
        className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
      >
        <option value="">Selecione…</option>
        {available.map((i) => (
          <option key={i} value={i}>{i}</option>
        ))}
      </select>

      <label className="mb-1 mt-4 block text-sm font-medium text-forneria-black/70">
        Criar novo ingrediente
      </label>
      <div className="flex gap-2">
        <input
          value={novo}
          onChange={(e) => setNovo(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); criarNovo(); } }}
          placeholder="Digite e clique em Criar"
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
        />
        <button
          type="button"
          onClick={criarNovo}
          disabled={criando || !novo.trim()}
          className="shrink-0 rounded-md bg-forneria-red px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
        >
          {criando ? "..." : "Criar +"}
        </button>
      </div>
      <p className="mt-1 text-xs text-forneria-black/50">
        O novo ingrediente já entra selecionado e fica disponível para os outros produtos.
      </p>

      <p className="mb-2 mt-4 text-sm font-medium text-forneria-black/70">
        Selecionados (na ordem de exibição)
      </p>
      {selected.length === 0 ? (
        <p className="text-sm text-forneria-black/50">Nenhum ingrediente selecionado.</p>
      ) : (
        <ul className="space-y-1">
          {selected.map((name, idx) => (
            <li key={name} className="flex items-center justify-between rounded-md border border-gray-200 px-3 py-1.5 text-sm">
              <span>{name}</span>
              <span className="flex items-center gap-2 text-forneria-black/50">
                <button type="button" onClick={() => move(idx, -1)} title="Subir" className="hover:text-forneria-red disabled:opacity-30" disabled={idx === 0}>↑</button>
                <button type="button" onClick={() => move(idx, 1)} title="Descer" className="hover:text-forneria-red disabled:opacity-30" disabled={idx === selected.length - 1}>↓</button>
                <button type="button" onClick={() => remove(name)} title="Remover" className="hover:text-forneria-red">×</button>
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-5 flex justify-end">
        <button
          onClick={() => start(() => { setIngredientes(product.id, selected.join(", ")); onClose(); })}
          className="rounded-md bg-forneria-red px-6 py-2 font-bold text-white"
        >
          Salvar
        </button>
      </div>
    </Modal>
  );
}

const NUT_FIELDS: { key: keyof NutricaoRow; label: string }[] = [
  { key: "calorias_kcal", label: "Calorias Kcal" },
  { key: "gorduras_totais", label: "Gorduras Totais" },
  { key: "calorias_kj", label: "Calorias KJ" },
  { key: "gorduras_trans", label: "Gorduras Trans" },
  { key: "carboidratos", label: "Carboidratos" },
  { key: "porcao", label: "Porção (g)" },
  { key: "fibras", label: "Fibras" },
  { key: "proteinas", label: "Proteínas" },
  { key: "gorduras_saturadas", label: "Gorduras Saturadas" },
  { key: "sodio", label: "Sódio" },
];

function NutricaoModal({ product, onClose }: { product: AdminProduct; onClose: () => void }) {
  const [editing, setEditing] = useState<NutricaoRow | null>(null);
  const [, start] = useTransition();

  if (editing) {
    return (
      <Modal title="Tabela Nutricional" onClose={() => setEditing(null)}>
        <form
          action={(fd) => { start(() => { saveNutricao(fd); }); setEditing(null); }}
          className="space-y-3"
        >
          <input type="hidden" name="produto_id" value={product.id} />
          {editing.id && <input type="hidden" name="id" value={editing.id} />}
          <select name="tamanho" defaultValue={editing.tamanho ?? "30 cm"} className="rounded-md border border-gray-300 px-3 py-2 text-sm">
            <option>20 cm</option><option>30 cm</option><option>40 cm</option>
          </select>
          <div className="grid grid-cols-2 gap-3">
            {NUT_FIELDS.map((f) => (
              <label key={f.key} className="text-sm">
                <span className="mb-1 block text-forneria-black/70">{f.label}</span>
                <input name={f.key} defaultValue={(editing[f.key] as string) ?? ""} className="w-full rounded-md border border-gray-300 px-3 py-2" />
              </label>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="rounded-md border px-4 py-2 text-sm">Cancelar</button>
            <button type="submit" className="rounded-md bg-green-600 px-6 py-2 font-bold text-white">Salvar</button>
          </div>
        </form>
      </Modal>
    );
  }

  return (
    <Modal title={`Tabela Nutricional — ${product.nome}`} onClose={onClose}>
      <ul className="mb-4 space-y-2">
        {product.produto_nutricao.map((n) => (
          <li key={n.id} className="flex items-center justify-between rounded-md border border-gray-200 px-3 py-2 text-sm">
            <span><strong>{n.tamanho || "—"}</strong> · {n.calorias_kcal || "?"} kcal · porção {n.porcao || "?"}</span>
            <span className="flex gap-3">
              <button onClick={() => setEditing(n)} className="text-forneria-red">Editar</button>
              <button onClick={() => start(() => deleteNutricao(n.id))} className="text-gray-400 hover:text-forneria-red">Apagar</button>
            </span>
          </li>
        ))}
        {product.produto_nutricao.length === 0 && <li className="text-sm text-forneria-black/50">Nenhuma tabela cadastrada.</li>}
      </ul>
      <button
        onClick={() => setEditing({ id: "", tamanho: "30 cm" } as NutricaoRow)}
        className="rounded-full bg-forneria-red px-5 py-2 text-sm font-bold text-white"
      >
        + Adicionar tamanho
      </button>
    </Modal>
  );
}

function CategoriasModal({
  categorias,
  products,
  onClose,
}: {
  categorias: Categoria[];
  products: AdminProduct[];
  onClose: () => void;
}) {
  const [novo, setNovo] = useState("");
  const [editando, setEditando] = useState<{ slug: string; nome: string } | null>(null);
  const [erro, setErro] = useState("");
  const [pending, start] = useTransition();

  function run(action: () => Promise<{ ok: boolean; message: string }>, onOk?: () => void) {
    setErro("");
    start(async () => {
      const r = await action();
      if (r.ok) onOk?.();
      else setErro(r.message);
    });
  }

  function criar() {
    if (!novo.trim() || pending) return;
    run(() => createCategoria(novo), () => setNovo(""));
  }

  function salvarNome() {
    if (!editando || pending) return;
    run(() => renameCategoria(editando.slug, editando.nome), () => setEditando(null));
  }

  return (
    <Modal title="Categorias" onClose={onClose}>
      <label className="mb-1 block text-sm font-medium text-forneria-black/70">Criar nova categoria</label>
      <div className="flex gap-2">
        <input
          value={novo}
          onChange={(e) => setNovo(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); criar(); } }}
          placeholder="Nome da categoria"
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
        />
        <button
          type="button"
          onClick={criar}
          disabled={pending || !novo.trim()}
          className="shrink-0 rounded-md bg-forneria-red px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
        >
          {pending ? "..." : "Criar +"}
        </button>
      </div>
      {erro && <p className="mt-2 text-sm text-forneria-red">{erro}</p>}
      <p className="mt-1 text-xs text-forneria-black/50">
        A categoria aparece no filtro do site quando tiver ao menos um produto ativo.
      </p>

      <ul className="mt-4 space-y-1">
        {categorias.map((c) => {
          const total = products.filter((p) => p.categoria === c.slug).length;
          const emEdicao = editando?.slug === c.slug;
          return (
            <li key={c.slug} className="flex items-center justify-between gap-3 rounded-md border border-gray-200 px-3 py-2 text-sm">
              {emEdicao ? (
                <input
                  autoFocus
                  value={editando.nome}
                  onChange={(e) => setEditando({ slug: c.slug, nome: e.target.value })}
                  onKeyDown={(e) => { if (e.key === "Enter") salvarNome(); }}
                  className="w-full rounded border border-forneria-red px-2 py-1 outline-none"
                />
              ) : (
                <span>
                  {c.nome} <span className="text-xs text-forneria-black/50">· {total} produto(s)</span>
                </span>
              )}
              <span className="flex shrink-0 gap-3">
                {emEdicao ? (
                  <>
                    <button type="button" onClick={salvarNome} className="text-forneria-red">Salvar</button>
                    <button type="button" onClick={() => setEditando(null)} className="text-gray-400">Cancelar</button>
                  </>
                ) : (
                  <>
                    <button type="button" onClick={() => setEditando({ slug: c.slug, nome: c.nome })} className="text-forneria-red">Renomear</button>
                    <button
                      type="button"
                      disabled={pending || total > 0}
                      title={total > 0 ? "Mova os produtos antes de excluir" : "Excluir"}
                      onClick={() => { if (confirm(`Excluir a categoria "${c.nome}"?`)) run(() => deleteCategoria(c.slug)); }}
                      className="text-gray-400 hover:text-forneria-red disabled:cursor-not-allowed disabled:opacity-30"
                    >
                      Excluir
                    </button>
                  </>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}

function NovoModal({ categorias, onClose }: { categorias: Categoria[]; onClose: () => void }) {
  const [, start] = useTransition();
  return (
    <Modal title="Novo produto" onClose={onClose}>
      <form
        action={(fd) => { start(() => createProduto(String(fd.get("nome")), fd.get("categoria") as ProductCategory)); onClose(); }}
        className="space-y-3"
      >
        <input name="nome" required placeholder="Nome do produto" className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm" />
        <select
          name="categoria"
          defaultValue={categorias.find((c) => c.slug === "pizza-salgada")?.slug ?? categorias[0]?.slug}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
        >
          {categorias.map((c) => <option key={c.slug} value={c.slug}>{c.nome}</option>)}
        </select>
        <div className="flex justify-end">
          <button type="submit" className="rounded-md bg-forneria-red px-6 py-2 font-bold text-white">Criar</button>
        </div>
      </form>
    </Modal>
  );
}
