"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createBrowserSupabase } from "@/lib/supabase/browser";
import { inputCls } from "@/components/admin/ui";

type Passo =
  | { tipo: "carregando" }
  | { tipo: "inativo" }
  | { tipo: "ativo"; factorId: string }
  | { tipo: "configurando"; factorId: string; qr: string; segredo: string };

/** Ativa/desativa a verificação em duas etapas (app autenticador) da conta logada. */
export default function SegurancaMfa() {
  const router = useRouter();
  const [passo, setPasso] = useState<Passo>({ tipo: "carregando" });
  const [code, setCode] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function carregar() {
    const { data, error } = await createBrowserSupabase().auth.mfa.listFactors();
    if (error) {
      setErro(error.message);
      setPasso({ tipo: "inativo" });
      return;
    }
    const ativo = data.totp[0]; // listFactors já traz só os verificados em `totp`
    setPasso(ativo ? { tipo: "ativo", factorId: ativo.id } : { tipo: "inativo" });
  }

  useEffect(() => {
    carregar();
  }, []);

  async function iniciar() {
    setOcupado(true);
    setErro("");
    const mfa = createBrowserSupabase().auth.mfa;
    // Tentativas abandonadas deixam fatores pendentes que impedem um novo cadastro.
    const { data: lista } = await mfa.listFactors();
    for (const f of lista?.all ?? []) {
      if (f.status === "unverified") await mfa.unenroll({ factorId: f.id });
    }
    const { data, error } = await mfa.enroll({
      factorType: "totp",
      friendlyName: "App autenticador",
      issuer: "Forneria Admin", // nome que aparece no app autenticador
    });
    setOcupado(false);
    if (error || !data) {
      setErro(error?.message ?? "Não foi possível iniciar a ativação.");
      return;
    }
    setCode("");
    setPasso({ tipo: "configurando", factorId: data.id, qr: data.totp.qr_code, segredo: data.totp.secret });
  }

  async function confirmar(e: React.FormEvent) {
    e.preventDefault();
    if (passo.tipo !== "configurando") return;
    setOcupado(true);
    setErro("");
    const { error } = await createBrowserSupabase().auth.mfa.challengeAndVerify({
      factorId: passo.factorId,
      code: code.trim(),
    });
    setOcupado(false);
    if (error) {
      setErro("Código inválido ou expirado. Confira o horário do celular e tente de novo.");
      return;
    }
    await carregar();
    router.refresh();
  }

  async function cancelar() {
    if (passo.tipo !== "configurando") return;
    await createBrowserSupabase().auth.mfa.unenroll({ factorId: passo.factorId });
    setErro("");
    setPasso({ tipo: "inativo" });
  }

  async function desativar() {
    if (passo.tipo !== "ativo") return;
    if (!confirm("Desativar a verificação em duas etapas da sua conta?")) return;
    setOcupado(true);
    setErro("");
    const { error } = await createBrowserSupabase().auth.mfa.unenroll({ factorId: passo.factorId });
    setOcupado(false);
    if (error) {
      setErro(error.message);
      return;
    }
    await carregar();
    router.refresh();
  }

  return (
    <div className="rounded-lg bg-white p-5 shadow-sm">
      <h2 className="mb-1 font-bold uppercase text-forneria-black/70">Verificação em duas etapas (minha conta)</h2>
      <p className="mb-3 text-xs text-forneria-black/50">
        Além da senha, o login pede um código de 6 dígitos de um app autenticador (Google Authenticator, Microsoft Authenticator, Authy…).
      </p>

      {passo.tipo === "carregando" && <p className="text-sm text-forneria-black/40">Carregando...</p>}

      {passo.tipo === "inativo" && (
        <button disabled={ocupado} onClick={iniciar} className="rounded-md bg-forneria-red px-5 py-2 text-sm font-bold text-white disabled:opacity-60">
          {ocupado ? "Aguarde..." : "Ativar"}
        </button>
      )}

      {passo.tipo === "ativo" && (
        <div className="flex items-center gap-3">
          <span className="rounded bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-700">Ativa</span>
          <button disabled={ocupado} onClick={desativar} className="text-sm text-forneria-black/50 hover:text-forneria-red disabled:opacity-50">
            Desativar
          </button>
        </div>
      )}

      {passo.tipo === "configurando" && (
        <form onSubmit={confirmar} className="flex flex-wrap items-start gap-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={passo.qr} alt="QR code para o app autenticador" className="h-40 w-40 rounded border border-gray-200" />
          <div className="max-w-xs space-y-3 text-sm">
            <p className="text-forneria-black/70">
              1. Leia o QR code no app autenticador.
              <br />
              2. Digite aqui o código de 6 dígitos que o app mostrar.
            </p>
            <p className="break-all text-xs text-forneria-black/50">
              Sem câmera? Digite esta chave no app: <span className="font-mono">{passo.segredo}</span>
            </p>
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              className={`${inputCls} text-center tracking-[0.3em]`}
            />
            <div className="flex gap-2">
              <button type="submit" disabled={ocupado || code.length !== 6} className="rounded-md bg-forneria-red px-5 py-2 font-bold text-white disabled:opacity-60">
                Confirmar
              </button>
              <button type="button" onClick={cancelar} className="rounded-md border border-gray-300 px-4 py-2 font-semibold">
                Cancelar
              </button>
            </div>
          </div>
        </form>
      )}

      {erro && (
        <p role="alert" className="mt-3 text-sm text-forneria-red">
          {erro}
        </p>
      )}
    </div>
  );
}
