"use client";

// Plano 2026 (histórico): o Plano de ação por blocos da jornada e os planos do mês de 2026, somente leitura.
// Nada foi apagado: o que estava aberto foi para o Plano Mensal de janeiro/2027 como tarefa ou decisão pendente.
import Link from "next/link";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, usePortal } from "@/lib/hub";
import { supabaseBrowser } from "@/lib/supabase/client";
import { tituloMes } from "@/lib/conteudo";
import { periodoDoMes } from "@/lib/periodo-plano";
import { STATUS_PLANO, nomeMes, type StatusPlano } from "@/lib/plano-mes";

export default function Plano2026() {
  const { portal } = usePortal();
  const { dados } = useDados(async () => {
    const sb = supabaseBrowser();
    const [{ data: itens }, { data: meses }] = await Promise.all([
      sb.from("plano_itens").select("id, mes, texto, feito").eq("portal_id", portal.id).order("mes").order("ordem"),
      sb.from("loja_plano_mes").select("mes, status").eq("portal_id", portal.id).lte("mes", "2026-12").order("mes"),
    ]);
    return { itens: (itens ?? []) as { id: string; mes: number; texto: string; feito: boolean }[], meses: (meses ?? []) as { mes: string; status: StatusPlano }[] };
  }, [portal.id]);
  if (!dados) return <Carregando />;
  const blocos = [...new Set(dados.itens.map((i) => i.mes))].sort((a, b) => a - b);
  const feitos = dados.itens.filter((i) => i.feito).length;

  return (
    <>
      <Titulo titulo="Plano de ação (histórico)" aba="Plano de ação"
        voltar={{ href: "/plano-mensal", rotulo: "Plano Mensal" }}
        sub="O plano que a loja seguiu em 2026, somente leitura. Nada foi apagado: o que ficou aberto está no Plano Mensal para a equipe decidir." />
      {dados.itens.length === 0 && dados.meses.length === 0 && <div className="card">Esta loja não tinha plano em 2026.</div>}
      {dados.itens.length > 0 && (
        <div className="card mb"><b>{feitos} de {dados.itens.length} tarefas feitas em 2026</b></div>
      )}
      <div className="grade g3">
        {blocos.map((m) => (
          <div key={m} className="card card-borda" style={{ ["--c" as string]: "var(--ink)" }}>
            <b>{tituloMes(m, portal.plano_titulos)}</b>
            {periodoDoMes(m, portal.plano_inicio, portal.inicio) && <div className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>{periodoDoMes(m, portal.plano_inicio, portal.inicio)}</div>}
            {dados.itens.filter((i) => i.mes === m).map((i) => (
              <div key={i.id} style={{ marginTop: 6, textDecoration: i.feito ? "line-through" : undefined }} className={i.feito ? "mudo" : undefined}>
                {i.feito ? "✓" : "○"} {i.texto}
              </div>
            ))}
          </div>
        ))}
      </div>
      {dados.meses.length > 0 && (
        <>
          <div className="secao">Planos do mês de 2026</div>
          <div className="grade g4">
            {dados.meses.map((p) => (
              <Link key={p.mes} href={`/planeje/mes?m=${p.mes}`} className="card" style={{ textDecoration: "none", color: "inherit" }}>
                <b>{nomeMes(p.mes)}</b>
                <div><span className={`selo ${STATUS_PLANO[p.status]?.classe ?? "espera"}`}>{STATUS_PLANO[p.status]?.texto ?? p.status}</span></div>
              </Link>
            ))}
          </div>
        </>
      )}
    </>
  );
}
