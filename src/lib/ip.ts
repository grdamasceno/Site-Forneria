import "server-only";
import { headers } from "next/headers";

const IP_RE = /^[0-9a-fA-F:.]{3,45}$/;

/**
 * IP de quem fez a requisição atual. Na Vercel, o x-forwarded-for é definido
 * pela própria plataforma (o primeiro item é o cliente), então não é forjável
 * por quem acessa o site.
 */
export async function getClientIp(): Promise<string | null> {
  const h = await headers();
  const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "").trim();
  return IP_RE.test(ip) ? ip : null;
}
