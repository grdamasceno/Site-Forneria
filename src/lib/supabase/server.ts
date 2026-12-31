import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getClientIp } from "@/lib/ip";

// Server client (anon) bound to the request cookies — for Server Components,
// route handlers and server actions in the admin area.
export async function createServerSupabase() {
  const cookieStore = await cookies();
  // O banco só enxerga o IP da Vercel; repassamos o IP real da pessoa para o
  // log de auditoria (trigger lê o cabeçalho x-client-ip).
  const ip = await getClientIp();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: ip ? { headers: { "x-client-ip": ip } } : undefined,
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Called from a Server Component — safe to ignore (middleware refreshes).
          }
        },
      },
    },
  );
}
