"use client";

// Campeões por categoria (regra universal): "Categoria — N peças · R$ X", o critério no subtítulo e, embaixo,
// a linha em itálico com a base do número. Vale nas três visões (loja = "" soma as lojas).
import { Carregando, useDados } from "@/lib/hub";
import { moeda } from "@/lib/formato";
import { COBERTURA_MINIMA, LINHA_DA_FONTE, buscarCampeoes } from "@/lib/campeoes";

const NUM = { fontVariantNumeric: "tabular-nums" } as const;

export function CampeoesPorCategoria({ portalId, de, ate, loja = "", titulo, periodo, limite = 8, semDado }: {
  portalId: string; de: string; ate: string; loja?: string; titulo: React.ReactNode; periodo: string; limite?: number; semDado?: string;
}) {
  const { dados: c } = useDados(() => buscarCampeoes(portalId, de, ate, loja), [portalId, de, ate, loja]);
  // Só ranqueia quando a maior parte das peças vendidas tem categoria: com pouca cobertura, o topo seria peça isolada.
  const comCategoria = c ? c.categorias.reduce((t, x) => t + x.pecas, 0) : 0;
  const cobertura = c && c.pecas_total > 0 ? comCategoria / c.pecas_total : 0;
  const ranqueia = !!c && c.categorias.length > 0 && cobertura >= COBERTURA_MINIMA;
  return (
    <div className="campeoes">
      <div>{titulo}</div>
      <small className="mudo">{periodo} · por categoria, em peças</small>
      {!c ? <Carregando /> : ranqueia ? (
        <ol className="lista-curta" style={NUM}>
          {c.categorias.slice(0, limite).map((x) => <li key={x.categoria}><b>{x.categoria}</b> — {x.pecas.toLocaleString("pt-BR")} {x.pecas === 1 ? "peça" : "peças"} · {moeda(x.valor)}</li>)}
        </ol>
      ) : (
        <p className="mudo" style={{ margin: "4px 0 0" }}>{c.pecas_total > 0 && c.categorias.length
          ? `Categoria em leitura: só ${Math.round(cobertura * 100)}% das ${c.pecas_total.toLocaleString("pt-BR")} peças vendidas no período já têm a categoria do cadastro. O ranking aparece quando a maior parte tiver (o Hub lê a categoria nos relatórios de estoque e de vendas).`
          : c.pecas_total > 0
          ? "Os produtos vendidos ainda não têm categoria: o relatório do sistema da loja não trouxe a coluna de categoria (Categoria, Grupo ou Seção). Com ela no relatório de estoque ou de vendas, o ranking aparece aqui."
          : semDado ?? "Sem produtos vendidos no período."}</p>
      )}
      {ranqueia && c.sem_categoria.pecas > 0 && (
        <small className="mudo" style={{ display: "block", ...NUM }}>{c.sem_categoria.pecas.toLocaleString("pt-BR")} peças vendidas sem categoria no cadastro ficaram fora do ranking.</small>
      )}
      <small className="mudo" style={{ display: "block", fontStyle: "italic", marginTop: 4 }}>{LINHA_DA_FONTE}</small>
    </div>
  );
}
