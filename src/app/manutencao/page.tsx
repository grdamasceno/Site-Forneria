import type { Metadata } from "next";
import Image from "next/image";
import { cities } from "@/lib/data";

// Página estática: não lê nada do banco de dados.
export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Forneria Original — Site em manutenção",
  description:
    "Nosso site está em manutenção e volta em breve. Os pedidos continuam funcionando normalmente.",
  robots: { index: false, follow: false },
};

const PEDIDOS_URL = "https://pedidos.forneriaoriginal.com";

export default function ManutencaoPage() {
  return (
    <div className="flex min-h-screen flex-col bg-forneria-gray text-forneria-black">
      <div className="h-2 bg-forneria-red" />

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center px-5 py-12 text-center md:py-16">
        <Image
          src="/img/logo.png"
          alt="Forneria Original"
          width={551}
          height={323}
          priority
          className="h-auto w-[170px] md:w-[210px]"
        />

        <h1 className="mt-10 text-balance font-heading text-3xl font-bold leading-tight text-forneria-red md:text-[42px]">
          Nosso site está em manutenção
        </h1>
        <p className="mt-4 max-w-xl text-lg text-forneria-gray-text">
          Estamos fazendo alguns ajustes e voltamos em breve. Enquanto isso, você
          continua pedindo a sua pizza normalmente.
        </p>

        <a
          href={PEDIDOS_URL}
          className="mt-8 inline-flex min-h-[52px] items-center justify-center rounded-full bg-forneria-red px-10 text-lg font-bold uppercase tracking-wide text-white transition hover:bg-forneria-red-dark focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-forneria-gold"
        >
          Peça agora
        </a>

        <section className="mt-12 w-full rounded-2xl bg-white p-6 text-left shadow-sm md:p-8">
          <h2 className="text-center font-heading text-lg font-bold uppercase tracking-wide text-forneria-black">
            Ou peça por telefone
          </h2>
          <ul className="mt-5 grid gap-x-8 gap-y-1 sm:grid-cols-2">
            {cities.map((c) => (
              <li
                key={c.name}
                className="flex items-baseline justify-between gap-4 border-b border-forneria-gray py-2"
              >
                <span className="text-forneria-gray-text">{c.name}</span>
                <a
                  href={`tel:${c.phone.replace(/\D/g, "")}`}
                  className="whitespace-nowrap font-bold tabular-nums text-forneria-red hover:underline"
                >
                  {c.phone}
                </a>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="bg-forneria-dark px-5 py-5 text-center text-sm text-white/70">
        Agradecemos a compreensão. © Forneria Original
      </footer>
    </div>
  );
}
