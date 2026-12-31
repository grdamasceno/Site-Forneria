"use client";

import { useState, useTransition } from "react";
import { Modal, inputCls } from "@/components/admin/ui";
import { createUser, deleteUser, gerarNovaSenha, removerDoisFatores } from "./actions";
import SegurancaMfa from "./SegurancaMfa";

export type AdminUser = {
  id: string;
  email: string;
  created_at: string;
  last_sign_in_at: string | null;
  mfa: boolean;
};

export default function UsuariosAdmin({
  users,
  superAdmin,
  meuEmail,
}: {
  users: AdminUser[];
  superAdmin: string;
  meuEmail: string;
}) {
  const [novo, setNovo] = useState(false);
  const [, start] = useTransition();
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState("");
  const [novaSenha, setNovaSenha] = useState<{ email: string; senha: string } | null>(null);
  const [copiado, setCopiado] = useState(false);

  const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString("pt-BR") : "—");

  async function novaSenhaPara(u: AdminUser) {
    if (!confirm(`Gerar uma nova senha para ${u.email}? A senha atual deixa de funcionar.`)) return;
    setOcupado(true);
    setMsg("");
    try {
      const res = await gerarNovaSenha(u.id);
      if (res.erro) setMsg(res.erro);
      else if (res.senha) {
        setCopiado(false);
        setNovaSenha({ email: u.email, senha: res.senha });
      }
    } catch {
      setMsg("Falha ao gerar a senha. Tente novamente.");
    } finally {
      setOcupado(false);
    }
  }

  async function removerMfa(u: AdminUser) {
    if (!confirm(`Remover a verificação em duas etapas de ${u.email}? Ela poderá ativar de novo depois.`)) return;
    setOcupado(true);
    setMsg("");
    try {
      const res = await removerDoisFatores(u.id);
      if (res.erro) setMsg(res.erro);
    } catch {
      setMsg("Falha ao remover o 2FA. Tente novamente.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="space-y-4">
      <SegurancaMfa />

      <div className="flex items-center justify-between rounded-lg bg-white p-3 shadow-sm">
        <h1 className="text-lg font-bold text-forneria-black">Usuários</h1>
        <button onClick={() => setNovo(true)} className="rounded-full bg-forneria-red px-5 py-2 text-sm font-bold text-white">
          Adicionar +
        </button>
      </div>

      {msg && (
        <p role="alert" className="rounded-lg bg-white p-3 text-sm text-forneria-red shadow-sm">
          {msg}
        </p>
      )}

      <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
        <table className="w-full min-w-[820px] text-sm">
          <thead>
            <tr className="border-b text-left text-xs uppercase text-forneria-black/60">
              <th className="p-3">E-mail</th>
              <th className="p-3">Criado em</th>
              <th className="p-3">Último acesso</th>
              <th className="p-3">2FA</th>
              <th className="p-3">Senha</th>
              <th className="p-3">Excluir</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const protegido = u.email === superAdmin && meuEmail !== superAdmin;
              return (
                <tr key={u.id} className="border-b last:border-0 hover:bg-forneria-gray/40">
                  <td className="p-3 font-medium text-forneria-black">
                    {u.email} {u.email === superAdmin && <span className="ml-1 rounded bg-forneria-red/10 px-2 py-0.5 text-xs text-forneria-red">principal</span>}
                  </td>
                  <td className="p-3 text-forneria-black/60">{fmt(u.created_at)}</td>
                  <td className="p-3 text-forneria-black/60">{fmt(u.last_sign_in_at)}</td>
                  <td className="p-3">
                    {u.mfa ? (
                      <span className="flex items-center gap-2">
                        <span className="rounded bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-700">Ativo</span>
                        {!protegido && (
                          <button disabled={ocupado} onClick={() => removerMfa(u)} className="text-xs text-forneria-black/40 hover:text-forneria-red disabled:opacity-50">
                            remover
                          </button>
                        )}
                      </span>
                    ) : (
                      <span className="text-gray-300">—</span>
                    )}
                  </td>
                  <td className="p-3">
                    {protegido ? (
                      <span className="text-gray-300">—</span>
                    ) : (
                      <button disabled={ocupado} onClick={() => novaSenhaPara(u)} className="whitespace-nowrap text-forneria-red underline-offset-2 hover:underline disabled:opacity-50">
                        gerar nova senha
                      </button>
                    )}
                  </td>
                  <td className="p-3">
                    {u.email !== superAdmin ? (
                      <button onClick={() => { if (confirm(`Excluir ${u.email}?`)) start(() => deleteUser(u.id)); }} className="text-gray-400 hover:text-forneria-red">🗑</button>
                    ) : (
                      <span className="text-gray-300">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {novo && (
        <Modal title="Novo usuário" onClose={() => setNovo(false)}>
          <form action={(fd) => { start(() => createUser(fd)); setNovo(false); }} className="space-y-3">
            <label className="block text-sm">
              <span className="mb-1 block text-forneria-black/70">E-mail</span>
              <input name="email" type="email" required className={inputCls} />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-forneria-black/70">Senha (mín. 6 caracteres)</span>
              <input name="password" type="text" required minLength={6} className={inputCls} />
            </label>
            <div className="flex justify-end">
              <button type="submit" className="rounded-md bg-forneria-red px-6 py-2 font-bold text-white">Criar</button>
            </div>
          </form>
        </Modal>
      )}

      {novaSenha && (
        <Modal title="Nova senha" onClose={() => setNovaSenha(null)}>
          <div className="space-y-3 text-sm">
            <p className="text-forneria-black/70">
              Nova senha de <strong>{novaSenha.email}</strong>. Ela aparece só desta vez: copie e envie para a pessoa.
            </p>
            <input readOnly value={novaSenha.senha} onFocus={(e) => e.target.select()} className={`${inputCls} font-mono text-base`} />
            <div className="flex justify-end gap-2">
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(novaSenha.senha);
                    setCopiado(true);
                  } catch {
                    setMsg("Não foi possível copiar. Selecione a senha e copie manualmente.");
                  }
                }}
                className="rounded-md border border-gray-300 px-4 py-2 font-semibold hover:border-forneria-red"
              >
                {copiado ? "Copiada ✓" : "Copiar"}
              </button>
              <button onClick={() => setNovaSenha(null)} className="rounded-md bg-forneria-red px-5 py-2 font-bold text-white">
                Fechar
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
