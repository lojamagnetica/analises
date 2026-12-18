import { BASE } from "@/lib/config";

/** Erros de "pedaço de código que sumiu": a aba ficou na versão anterior do Hub depois de uma publicação. */
export function pareceVersaoAntiga(e: unknown): boolean {
  const m = `${(e as Error)?.name ?? ""} ${(e as Error)?.message ?? ""}`;
  return /ChunkLoadError|Loading chunk|Loading CSS chunk|dynamically imported module|Failed to fetch|error loading dynamically|Importing a module script failed|Failed to load (module )?script/i.test(m);
}

/** Pode recarregar sozinho? Só uma vez por minuto (se o problema for outro, não fica recarregando sem parar). */
export function podeRecarregar(): boolean {
  try {
    const ult = Number(sessionStorage.getItem("hub-recarregou") ?? 0);
    if (Date.now() - ult < 60_000) return false;
    sessionStorage.setItem("hub-recarregou", String(Date.now()));
  } catch { /* sem sessionStorage: recarrega mesmo assim */ }
  return true;
}

/** Saiu uma versão nova do Hub depois que esta aba abriu? */
export async function temVersaoNova(): Promise<boolean> {
  const minha = process.env.NEXT_PUBLIC_VERSAO;
  if (!minha) return false;
  try {
    const r = await fetch(`${BASE}/versao.json?t=${Date.now()}`, { cache: "no-store" });
    const { v } = await r.json();
    return !!v && v !== minha;
  } catch { return false; }
}

/** Decide o que fazer com um erro de tela: versão antiga recarrega (true); erro de verdade aparece (false). */
export async function resolverErro(e: unknown): Promise<boolean> {
  if ((pareceVersaoAntiga(e) || (await temVersaoNova())) && podeRecarregar()) { location.reload(); return true; }
  return false;
}
