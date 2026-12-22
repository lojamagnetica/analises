"use client";

// Frente Crediário (a receber, vencido por faixa, recebido na semana, quem está em atraso), alimentada pelo relatório de contas a receber.
import Link from "next/link";
import { Carregando, useDados, useLojaFocoDe } from "@/lib/hub";
import { moeda } from "@/lib/formato";
import { buscarCrediario } from "@/lib/frentes";
import { SeloFonte } from "@/components/QuatroFrentes";

const zap = (n: string) => { const d = n.replace(/\D/g, ""); return d.length >= 10 ? `https://wa.me/${d.startsWith("55") ? d : `55${d}`}` : null; };

export function FrenteCrediario({ portalId }: { portalId: string }) {
  const loja = useLojaFocoDe(portalId);
  const { dados: d } = useDados(() => buscarCrediario(portalId, loja), [portalId, loja]);
  if (!d) return <Carregando />;
  if (d.fonte.estado === "nao_se_aplica") return null;
  const r = d.resumo;
  const pct = (x: number) => `${(x * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
  return (
    <section className="card mb frente-pagina">
      <div className="linha entre" style={{ gap: 8 }}>
        <span className="frente-titulo">Crediário</span>
        <SeloFonte estado={r.aReceber != null ? (d.fonte.estado === "sem_fonte" ? "automatico" : d.fonte.estado) : d.manual ? "manual" : d.fonte.estado === "automatico" ? "sem_fonte" : d.fonte.estado} />
      </div>
      {r.aReceber != null ? (
        <>
          <div className="frente-numero">{moeda(r.aReceber)}<small className="frente-sub"> a receber</small></div>
          <p className="frente-frase">
            {r.vencido != null ? `Venceu ${moeda(r.vencido)}${r.emAtraso ? `; ${r.emAtraso} ${r.emAtraso === 1 ? "cliente" : "clientes"} em atraso` : ""}. ` : ""}
            {r.recebidoSemana != null ? `Recebido na semana: ${moeda(r.recebidoSemana)}. ` : ""}
            {r.variacao != null ? `${r.variacao > 0 ? "Subiu" : "Baixou"} ${moeda(Math.abs(r.variacao))} desde o relatório anterior. ` : ""}
            Relatório de {r.data?.split("-").reverse().join("/")}.
          </p>
          {r.faixas && (r.faixas.ate30 != null || r.faixas.ate60 != null || r.faixas.mais60 != null) && (
            <div className="chips mt">
              <span className="chip">1 a 30 dias: {moeda(Number(r.faixas.ate30 ?? 0))}</span>
              <span className="chip">31 a 60 dias: {moeda(Number(r.faixas.ate60 ?? 0))}</span>
              <span className="chip">mais de 60: {moeda(Number(r.faixas.mais60 ?? 0))}</span>
            </div>
          )}
        </>
      ) : d.manual ? (
        <div className="frente-numero">{moeda(Number(d.manual.valor))}<small className="frente-sub"> a receber, à mão</small></div>
      ) : (
        <p className="frente-frase">Para esta parte funcionar, falta o relatório de contas a receber da semana. <Link className="link-loja" href="/clientes/crediario#relatorios">Enviar o relatório</Link></p>
      )}
      {d.foco && <p className="frente-frase mt"><b>Medida do seu Foco:</b> {d.foco.pct != null ? <>{pct(d.foco.pct)} do vendido a prazo foi recebido no mês ({moeda(d.foco.recebido ?? 0)} de {moeda(d.foco.vendido ?? 0)}).</> : <>% do vendido a prazo recebido no mês. Para este número sair, falta {d.foco.falta}.</>}</p>}
      {r.pctRegra != null && <p className="frente-frase mt"><b>{d.foco ? "Regra de 5% do Fechamento" : "Regra do crediário"}:</b> o crediário do mês está em {pct(r.pctRegra)} do que entrou ({r.dentroDaRegra ? "dentro" : "acima"} do limite de 5%).</p>}
      {r.atrasados.length > 0 && (
        <div className="mt">
          <b>Clientes para chamar</b> <small className="mudo">em atraso, do maior atraso para o menor</small>
          <ul className="lista-curta">
            {[...r.atrasados].sort((a, b) => b.dias - a.dias).slice(0, 12).map((c) => {
              const link = zap(c.whatsapp);
              return <li key={c.nome}>{c.nome} <small className="mudo">· {moeda(c.valor)} · {c.dias} dias</small>{link && <> · <a className="link-loja" href={link} target="_blank" rel="noopener">Chamar</a></>}</li>;
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
