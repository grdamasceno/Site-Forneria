import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { MAINTENANCE_ON } from "@/lib/maintenance";

// Protects /admin routes. Resilient: if Supabase env is unavailable in the
// Edge runtime, it skips the check (the /admin layout still gates server-side)
// instead of crashing with MIDDLEWARE_INVOCATION_FAILED.
export async function middleware(request: NextRequest) {
  const { pathname: path } = request.nextUrl;
  const isAdmin = path === "/admin" || path.startsWith("/admin/");

  // Modo manutenção: todo o site público vira a página estática /manutencao
  // (503 = indisponibilidade temporária, não prejudica o SEO). Nada do banco
  // é lido nem servido. O /admin segue acessível para a equipe.
  if (!isAdmin) {
    if (!MAINTENANCE_ON || path === "/manutencao") return NextResponse.next();
    const target = request.nextUrl.clone();
    target.pathname = "/manutencao";
    target.search = "";
    return NextResponse.rewrite(target, {
      status: 503,
      headers: { "Retry-After": "3600", "Cache-Control": "no-store" },
    });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });

  try {
    const supabase = createServerClient(url, key, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    });

    const { data: { user } } = await supabase.auth.getUser();
    const { pathname } = request.nextUrl;
    const isLogin = pathname === "/admin/login";

    if (!user && pathname.startsWith("/admin") && !isLogin) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = "/admin/login";
      return NextResponse.redirect(redirectUrl);
    }

    if (user) {
      // Senha correta mas código do 2FA ainda não informado (aal1 -> aal2):
      // só a tela de login fica acessível.
      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      const faltaCodigo = aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2";

      if (faltaCodigo && !isLogin) {
        const redirectUrl = request.nextUrl.clone();
        redirectUrl.pathname = "/admin/login";
        return NextResponse.redirect(redirectUrl);
      }
      if (!faltaCodigo && isLogin) {
        const redirectUrl = request.nextUrl.clone();
        redirectUrl.pathname = "/admin";
        return NextResponse.redirect(redirectUrl);
      }
    }
  } catch {
    // Never break the app from middleware — the admin layout enforces auth.
    return NextResponse.next();
  }

  return response;
}

export const config = {
  // Tudo, menos assets estáticos (necessários para a página de manutenção).
  matcher: ["/((?!_next/static|_next/image|img/|favicon.ico).*)"],
};
