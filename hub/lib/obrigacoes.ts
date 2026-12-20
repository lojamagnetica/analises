"use client";

// Busca o que a lista de obrigações precisa (caixa da semana, relatórios enviados, mapa de fontes com o dia e quem envia)
// e monta a lista com lib/obrigacoes-calculo.ts.
import { supabaseBrowser } from "@/lib/supabase/client";
import { caixaDaSemana } from "@/lib/leitura";
import { buscarDerivados } from "@/lib/derivados";
import { RELATORIOS_MES, RELATORIOS_SEMANA, segundaDa } from "@/lib/rotina";
import { buscarFontes, diaDoRelatorio, esperaRelatorio, frenteDoSlot, type Fonte, type Frente } from "@/lib/fontes";
import { mesDeHoje, somarMes } from "@/lib/caixa";
import { hoje } from "@/lib/formato";
import { pessoasDaLoja, tipoDe } from "@/lib/acessos-cs";
import { buscarSemVendedora } from "@/lib/area-equipe";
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
  const [dias, fontes, { data: caixas }, { data: quem }, semVend] = await Promise.all([
    caixaDaSemana(portalId, segunda, loja).catch(() => []),
    buscarFontes(portalId).catch(() => null),
    qc,
    sb().rpc("envios_quem", { p_portal: portalId, p_prefixos: [`${portalId}/gestao/${pasta}/${segunda}/`, `${portalId}/gestao/${pasta}/${mesFechado}/`] }),
    buscarSemVendedora(portalId, segunda, hj).catch(() => []),
  ]);
  // Relatórios do mês que o caixa já trouxe (regra geral): não entram como obrigação.
  const derivados = await buscarDerivados(portalId, mesFechado, loja).catch(() => null);
  // Os arquivos da semana e do mês fechado vêm numa chamada só (com quem mandou), sem listar as pastas uma a uma.
  const arquivos = ((quem ?? []) as { caminho: string; em: string; por: string | null }[]).filter((q) => !q.caminho.endsWith("/.emptyFolderPlaceholder"));
  const porCaminho = new Map(arquivos.map((q) => [q.caminho, q]));
  const daPasta = (periodo: string) => arquivos.filter((q) => q.caminho.startsWith(`${portalId}/gestao/${pasta}/${periodo}/`))
    .map((q) => ({ slot: q.caminho.split("/").pop()!.split("__")[0], caminho: q.caminho, em: q.em }))
    .sort((a, b) => b.em.localeCompare(a.em));
  const sem = daPasta(segunda), mes = daPasta(mesFechado);
  // "Feito" só com o dado processado por trás: arquivo ainda na fila de leitura (ou que não deu para ler) não conta.
  // Resposta à mão e "Ainda não tenho" (.txt) contam na hora: nada trava por falta de arquivo.
  const arqs = [...sem, ...mes].filter((e) => !e.caminho.endsWith(".txt")).map((e) => e.caminho);
  const { data: lidos } = arqs.length ? await sb().from("loja_relatorios_lidos").select("arquivo, legivel, motivo").in("arquivo", arqs) : { data: [] };
  const leitura = new Map(((lidos ?? []) as { arquivo: string; legivel: boolean; motivo: string | null }[]).map((x) => [x.arquivo, x]));
  const situacao = (caminho: string): "pronto" | "lendo" | "ilegivel" => {
    if (caminho.endsWith(".txt")) return "pronto";
    const x = leitura.get(caminho);
    if (!x || /^(fila|corte):/.test(x.motivo ?? "")) return "lendo";
    return x.legivel ? "pronto" : "ilegivel";
  };
  const avisoDoSlot: Record<string, string> = {};
  const feito = (l: { slot: string; caminho: string; em: string }[]) => {
    const r: Record<string, Feito> = {};
    for (const e of l) {
      const st = situacao(e.caminho);
      if (st === "pronto") { if (!r[e.slot]) r[e.slot] = { em: e.em, por: porCaminho.get(e.caminho)?.por ?? null }; }
      else avisoDoSlot[e.slot] ??= st === "lendo" ? "Arquivo recebido: o Hub está lendo os números" : "O arquivo não deu para ler: mande de novo (planilha, PDF ou print inteiro)";
    }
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
    mensais: RELATORIOS_MES.filter((s) => esperaRelatorio(fontes, s.chave, derivados)).map((s) => ({ slot: s.chave, titulo: s.titulo, quem: quemDe(s.chave) })),
    enviadosSemana: feito(sem), enviadosMes: feito(mes),
    quemCaixa: quemDe(null),
  });
  // Relatório enviado e ainda não lido (ou ilegível): continua aberto, com o motivo, até o dado entrar.
  for (const o of lista) if (o.frequencia !== "diario" && o.estado !== "feito" && o.slot && avisoDoSlot[o.slot] && !o.detalhe) o.detalhe = avisoDoSlot[o.slot];
  // Caixa lançado com venda que não chegou a ninguém do time ("Outras vendas", nome fora do time): fica incompleto.
  for (const o of lista) {
    if (o.frequencia !== "diario" || o.estado !== "feito" || o.detalhe) continue;
    const x = semVend.find((y) => y.dia === o.dia && (!loja || !y.loja || y.loja === loja));
    if (x) o.detalhe = x.situacao === "sem_vendedora" ? "Lançado sem a venda por vendedora" : `Venda sem vendedora do time: ${x.nomes.join(", ")}`;
  }
  return { lista, fontes, temOperador, segunda, mesFechado };
}
