"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createBrowserSupabase } from "@/lib/supabase/browser";
import { registrarLogin } from "./actions";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  // Passo 2: senha ok, falta o código do app autenticador.
  const [factorId, setFactorId] = useState<string | null>(null);
  const [code, setCode] = useState("");

  /** Se a sessão ainda precisa do código, abre o passo 2. Devolve se abriu. */
  async function exigirCodigo() {
    const supabase = createBrowserSupabase();
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.nextLevel !== "aal2" || aal.currentLevel === "aal2") return false;
    const { data } = await supabase.auth.mfa.listFactors();
    const factor = data?.totp?.[0];
    if (!factor) return false;
    setFactorId(factor.id);
    return true;
  }

  // O middleware manda para cá quem já digitou a senha mas não o código.
  useEffect(() => {
    exigirCodigo();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const supabase = createBrowserSupabase();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setError("E-mail ou senha inválidos.");
      setLoading(false);
      return;
    }
    if (await exigirCodigo()) {
      setLoading(false);
      return;
    }
    await registrarLogin().catch(() => {});
    router.push("/admin");
    router.refresh();
  }

  async function handleCode(e: React.FormEvent) {
    e.preventDefault();
    if (!factorId) return;
    setLoading(true);
    setError("");
    const supabase = createBrowserSupabase();
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
    if (error) {
      setError("Código inválido ou expirado.");
      setLoading(false);
      return;
    }
    await registrarLogin().catch(() => {});
    router.push("/admin");
    router.refresh();
  }

  async function cancelar() {
    await createBrowserSupabase().auth.signOut();
    setFactorId(null);
    setCode("");
    setPassword("");
    setError("");
  }

  const input =
    "w-full rounded-md border border-gray-300 px-4 py-3 text-sm outline-none transition focus:border-forneria-red";

  return (
    <div className="flex min-h-screen items-center justify-center bg-forneria-gray px-4">
      <div className="w-full max-w-sm rounded-xl bg-white p-8 shadow-lg">
        <div className="mb-6 text-center">
          <span className="block font-heading text-2xl font-extrabold uppercase leading-[0.85] tracking-tight text-forneria-red">
            <span className="block">Forneria</span>
            <span className="block">Original</span>
          </span>
          <p className="mt-3 text-sm text-forneria-black/60">Retaguarda</p>
        </div>

        {factorId ? (
          <form onSubmit={handleCode} className="space-y-4">
            <p className="text-sm text-forneria-black/70">
              Digite o código de 6 dígitos do seu app autenticador.
            </p>
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              maxLength={6}
              placeholder="000000"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              required
              className={`${input} text-center text-lg tracking-[0.4em]`}
            />
            {error && <p className="text-sm text-forneria-red">{error}</p>}
            <button
              type="submit"
              disabled={loading || code.length !== 6}
              className="w-full rounded-md bg-forneria-red py-3 font-bold text-white transition hover:bg-forneria-red-dark disabled:opacity-60"
            >
              {loading ? "Verificando..." : "Verificar"}
            </button>
            <button type="button" onClick={cancelar} className="w-full text-sm text-forneria-black/50 hover:text-forneria-red">
              Cancelar
            </button>
          </form>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <input
              type="email"
              placeholder="E-mail"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className={input}
            />
            <input
              type="password"
              placeholder="Senha"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className={input}
            />
            {error && <p className="text-sm text-forneria-red">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-md bg-forneria-red py-3 font-bold text-white transition hover:bg-forneria-red-dark disabled:opacity-60"
            >
              {loading ? "Entrando..." : "Entrar"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
