"use client";

// PORTA ÚNICA (regra geral): relatório só sobe nos Envios da loja. Aqui é só a leitura do que já foi recebido:
// o que entrou, quando, de qual loja e o que a análise fez com ele. Sem botão de subir.
import Link from "next/link";
import { useDados, useLojaFocoDe } from "@/lib/hub";
import { dataCurta } from "@/lib/formato";
import { exibirLoja } from "@/lib/nome-loja";
import { RELATORIOS, RELATORIOS_BASE, listarRelatorios } from "@/lib/relatorios";
import { RELATORIOS_MES, RELATORIOS_SEMANA } from "@/lib/rotina";
import { supabaseBrowser } from "@/lib/supabase/client";

const TITULO: Record<string, string> = Object.fromEntries([...RELATORIOS, ...RELATORIOS_BASE, ...RELATORIOS_SEMANA, ...RELATORIOS_MES].map((r) => [r.chave, r.titulo]));
const slug = (l: string) => (l.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "geral");

type Linha = { caminho: string; slot: string; titulo: string; nome: string; em: string; loja: string; situacao: string; estado: "feito" | "andamento" | "erro" | "espera" };

/** tipos: só estes relatórios (ex.: ["faturamento"] na etapa 1). aoMudar: quantos já entraram. */
export function RelatoriosRecebidos({ portalId, lojas = [], tipos, aoMudar }: { portalId: string; lojas?: string[]; tipos?: string[]; aoMudar?: (n: number) => void }) {
  // Trava de loja: com uma loja marcada, só os relatórios dela; arquivo sem loja (antigo) só nas lojas juntas.
  const lojaMarcada = useLojaFocoDe(portalId);
  const { dados } = useDados(async () => {
    const sb = supabaseBrowser();
    const [base, { data: gestao }] = await Promise.all([
      listarRelatorios(portalId).catch(() => []),
      sb.rpc("envios_quem", { p_portal: portalId, p_prefixos: [`${portalId}/gestao/`] }),
    ]);
    const daBase = base.filter((a) => TITULO[a.tipo]).map((a) => ({ caminho: a.caminho, slot: a.tipo, nome: a.nome, em: a.em, loja: "" }));
    const daGestao = ((gestao ?? []) as { caminho: string; em: string }[])
      .filter((q) => !q.caminho.endsWith("/.emptyFolderPlaceholder") && !q.caminho.endsWith(".txt"))
      .map((q) => {
        const p = q.caminho.split("/");
        const slot = (p[4] ?? "").split("__")[0];
        return { caminho: q.caminho, slot, nome: (p[4] ?? "").split("__").slice(1).join("__").replace(/^\d{13}-/, ""), em: q.em, loja: lojas.find((l) => slug(l) === p[2]) ?? "" };
      })
      .filter((a) => TITULO[a.slot] && !a.caminho.match(/_parte\d{2}\.[a-z]+$/i));
    let todos = [...(lojaMarcada && lojas.length > 1 ? [] : daBase), ...daGestao.filter((a) => !lojaMarcada || !a.loja || a.loja === lojaMarcada)];
    if (tipos) todos = todos.filter((a) => tipos.includes(a.slot));
    todos.sort((a, b) => b.em.localeCompare(a.em));
    todos = todos.slice(0, 40);
    const { data: lidos } = todos.length ? await sb.from("loja_relatorios_lidos").select("arquivo, legivel, motivo, linhas").in("arquivo", todos.map((a) => a.caminho)) : { data: [] };
    const lido = new Map(((lidos ?? []) as { arquivo: string; legivel: boolean; motivo: string | null; linhas: number | null }[]).map((x) => [x.arquivo, x]));
    const linhas: Linha[] = todos.map((a) => {
      const x = lido.get(a.caminho);
      const [situacao, estado]: [string, Linha["estado"]] = !x
        ? (a.slot === "vendas_12m" || a.slot === "vendas_24m" || a.slot === "faturamento" ? ["Guardado: a equipe usa no Diagnóstico e na análise", "feito"] : ["Recebido: o Hub vai ler os números", "andamento"])
        : /^(fila|corte):/.test(x.motivo ?? "") ? ["Na fila: o Hub está lendo os números", "andamento"]
        : !x.legivel ? [`Não deu para ler: ${x.motivo ?? "mande de novo na área dele"}`, "erro"]
        : [`Lido e usado na análise${x.motivo ? `: ${x.motivo}` : ""}`, "feito"];
      return { ...a, titulo: TITULO[a.slot] ?? a.slot, situacao, estado };
    });
    aoMudar?.(linhas.length);
    return linhas;
  }, [portalId, lojas.join("|"), (tipos ?? []).join("|"), lojaMarcada]);

  return (
    <div className="card mb card-borda" style={{ ["--c" as string]: "var(--red)", maxWidth: 720 }}>
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0 }}>Os relatórios que o Hub já recebeu</h2>
        <Link className="btn p peq" href={tipos?.some((t) => /estoque/.test(t)) ? "/estoque-compras/relatorios#relatorios" : "/gestao/semana#relatorios"}>Subir ou trocar</Link>
      </div>
      <p className="ajuda" style={{ margin: "4px 0 8px" }}>Todo relatório sobe num lugar só, na área dona do dado: venda no Caixa, estoque em Estoque e Compras, crediário e clientes em Clientes. O mesmo arquivo alimenta a análise, a semana da loja e a visão da equipe. Aqui você vê o que já entrou e o que o Hub fez com ele.</p>
      {!dados ? <p className="mudo">Carregando…</p> : !dados.length ? (
        <p className="mudo">Nenhum relatório recebido ainda. Suba na área dele (venda no Caixa, estoque em Estoque e Compras, crediário e clientes em Clientes) ou, sem sistema, responda as perguntas abaixo com o que souber.</p>
      ) : dados.map((a) => (
        <div key={a.caminho} style={{ padding: "8px 0", borderTop: "1px solid var(--line)" }}>
          <div className="linha entre" style={{ gap: 8, alignItems: "flex-start" }}>
            <span style={{ minWidth: 0 }}><b>{a.titulo}</b>{a.loja ? ` · ${exibirLoja(a.loja)}` : lojas.length > 1 ? " · sem loja (subido fora das áreas)" : ""}<br /><small className="mudo" style={{ overflowWrap: "anywhere" }}>{a.nome} · recebido em {dataCurta(a.em)}</small></span>
            <span className={`selo ${a.estado}`}>{a.estado === "feito" ? "usado" : a.estado === "erro" ? "não lido" : "lendo"}</span>
          </div>
          <small className="mudo">{a.situacao.length > 220 ? `${a.situacao.slice(0, 220)}…` : a.situacao}</small>
        </div>
      ))}
    </div>
  );
}
