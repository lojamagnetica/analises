import { chaveSituacao, type Etapa, type Respostas } from "@/lib/conteudo";

// O que a loja já respondeu e ainda não salvou fica neste aparelho: fechou a tela no meio, volta de onde parou.
export const chaveDoRascunho = (portalId: string, etapa: number) => `lm_rascunho_etapa:${portalId}:${etapa}`;

export function lerRascunho(chave: string | null): Respostas {
  if (!chave) return {};
  try { return JSON.parse(localStorage.getItem(chave) ?? "{}") as Respostas; } catch { return {}; }
}
export function guardarRascunho(chave: string | null, etapa: Etapa, form: HTMLFormElement) {
  if (!chave) return;
  const f = new FormData(form);
  const r: Respostas = {};
  for (const c of etapa.campos) {
    if (c.dado) r[chaveSituacao(c.id)] = String(f.get(chaveSituacao(c.id)) ?? "");
    // Campo desligado ("ainda não tenho") não entra no formulário: o texto antigo não volta.
    r[c.id] = c.tipo === "multi" ? f.getAll(c.id).map(String) : String(f.get(c.id) ?? "");
  }
  try { localStorage.setItem(chave, JSON.stringify(r)); } catch { /* sem armazenamento */ }
}
export function limparRascunho(chave: string | null) {
  if (!chave) return;
  try { localStorage.removeItem(chave); } catch { /* sem armazenamento */ }
}
