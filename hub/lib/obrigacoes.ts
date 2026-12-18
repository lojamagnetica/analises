"use client";

// Busca o que a lista de obrigações precisa (caixa da semana, relatórios enviados, mapa de fontes com o dia e quem envia)
// e monta a lista com lib/obrigacoes-calculo.ts.
import { supabaseBrowser } from "@/lib/supabase/client";
import { caixaDaSemana } from "@/lib/leitura";
import { RELATORIOS_MES, RELATORIOS_SEMANA, listarEnvios, segundaDa } from "@/lib/rotina";
import { buscarFontes, diaDoRelatorio, esperaRelatorio, frenteDoSlot, type Fonte, type Frente } from "@/lib/fontes";
import { mesDeHoje, somarMes } from "@/lib/caixa";
import { hoje } from "@/lib/formato";
import { pessoasDaLoja, tipoDe } from "@/lib/acessos-cs";
import { montarObrigacoes, type Feito, type Obrigacao } from "@/lib/obrigacoes-calculo";

const sb = () => supabaseBrowser();
const pastaDaLoja = (loja: string) => (loja.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "geral");

export type Obrigacoes = { lista: Obrigacao[]; fontes: Record<Frente, Fonte> | null; temOperador: boolean; segunda: string; mesFechado: string };

/** souOperador: quem abre é o acesso Envios e caixa. Para a dona, olha se a loja tem alguém com esse acesso (padrão de quem envia). */
export async function buscarObrigacoes(portalId: string, loja: string, souOperador: boolean): Promise<Obrigacoes> {
  const temOperador = souOperador || (await pessoasDaLoja(portalId).catch(() => [])).some((p) => tipoDe(p) === "envios" && p.ativo !== false);
  const hj = hoje();
  const segunda = segundaDa(hj);
  const mesFechado = somarMes(mesDeHoje(), -1);
  const pasta = pastaDaLoja(loja);
  let qc = sb().from("loja_caixa").select("dia, lancado_por, created_at").eq("portal_id", portalId).gte("dia", segunda).lte("dia", hj);
  if (loja) qc = qc.eq("loja", loja);
  const [dias, fontes, sem, mes, { data: caixas }, { data: quem }] = await Promise.all([
    caixaDaSemana(portalId, segunda, loja).catch(() => []),
    buscarFontes(portalId).catch(() => null),
    listarEnvios(portalId, loja, segunda).catch(() => []),
    listarEnvios(portalId, loja, mesFechado).catch(() => []),
    qc,
    sb().rpc("envios_quem", { p_portal: portalId, p_prefixos: [`${portalId}/gestao/${pasta}/${segunda}/`, `${portalId}/gestao/${pasta}/${mesFechado}/`] }),
  ]);
  const porCaminho = new Map(((quem ?? []) as { caminho: string; em: string; por: string | null }[]).map((q) => [q.caminho, q]));
  const feito = (l: { slot: string; caminho: string; em: string }[]) => {
    const r: Record<string, Feito> = {};
    for (const e of l) if (!r[e.slot]) r[e.slot] = { em: e.em, por: porCaminho.get(e.caminho)?.por ?? null };
    return r;
  };
  const caixaFeito: Record<string, Feito> = {};
  for (const c of (caixas ?? []) as { dia: string; lancado_por: string | null; created_at: string }[]) if (!caixaFeito[c.dia]) caixaFeito[c.dia] = { em: c.created_at, por: c.lancado_por };
  const quemDe = (slot: string | null): "dono" | "operador" => {
    const f = slot ? frenteDoSlot(slot) : "vendas";
    return (f && fontes?.[f]?.quem_envia) || (temOperador ? "operador" : "dono");
  };
  const lista = montarObrigacoes({
    hoje: hj, segunda, mesFechado, dias, caixaFeito,
    semanais: RELATORIOS_SEMANA.filter((s) => esperaRelatorio(fontes, s.chave)).map((s) => ({ slot: s.chave, titulo: s.titulo, dia: diaDoRelatorio(fontes, s.chave), quem: quemDe(s.chave) })),
    mensais: RELATORIOS_MES.filter((s) => esperaRelatorio(fontes, s.chave)).map((s) => ({ slot: s.chave, titulo: s.titulo, quem: quemDe(s.chave) })),
    enviadosSemana: feito(sem), enviadosMes: feito(mes),
    quemCaixa: quemDe(null),
  });
  return { lista, fontes, temOperador, segunda, mesFechado };
}
