"use client";

import { confirmar } from "@/components/Confirmar";
import { useState } from "react";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, usePortal } from "@/lib/hub";
import { MESES_ABREV, hoje, moeda } from "@/lib/formato";
import { MetasCanaisResumo } from "@/components/MetasCanais";
import { buscarPlano, metasDoCanal } from "@/lib/plano-mes";
import Link from "next/link";
import { buscarMeses, excluirMes, salvarMes, type SiteMes } from "@/lib/site";
import { FLUXOS, atrasadoFluxo, buscarFluxo } from "@/lib/site-fluxos";

const vazio = (mes: string): Omit<SiteMes, "portal_id"> => ({ mes, faturamento: 0, pedidos: 0, visitas: 0, clientes_novos: 0, meta: 0, obs: "" });
const nomeMes = (m: string) => `${MESES_ABREV[Number(m.slice(5, 7)) - 1]}/${m.slice(2, 4)}`;

/** Painel do site: os números de cada mês (da plataforma), com ticket, conversão e meta. */
export default function PainelSite() {
  const { portal } = usePortal();
  const { dados: tudo, recarregar } = useDados(async () => {
    const meses = await buscarMeses(portal.id);
    // A meta do site é a do Plano do mês de cada mês (canal Site): fonte única, ninguém digita meta aqui.
    const planos = Object.fromEntries(await Promise.all(meses.map(async (x) => [x.mes, ((await buscarPlano(portal.id, x.mes).catch(() => null))?.dados.canais ?? []).find((c) => c.canal === "Site")?.faixas[0]?.valor || 0] as const)));
    return { meses, planos, metas: await metasDoCanal(portal.id, "Site"),
    fluxos: Object.fromEntries(await Promise.all(["lead", "pedido", "carrinho", "troca"].map(async (t) => [t, await buscarFluxo(portal.id, t)] as const))) };
  }, [portal.id]);
  const [ed, setEd] = useState<Omit<SiteMes, "portal_id"> | null>(null);
  const [erro, setErro] = useState("");
  if (!tudo) return <Carregando />;
  const dados = tudo.meses;
  const metasMes = tudo.metas;
  // Meta do site = a do Plano do mês (canal Site) daquele mês. Sem plano, não há meta (meses antigos guardam o número antigo, só para ler).
  const metaDe = (x: SiteMes) => tudo.planos[x.mes] || 0;
  const atual = hoje().slice(0, 7);
  const m = dados[0];
  const ant = dados[1];
  const ticket = (x?: SiteMes) => (x && x.pedidos ? Number(x.faturamento) / x.pedidos : 0);
  const conv = (x?: SiteMes) => (x && x.visitas ? (x.pedidos / x.visitas) * 100 : 0);
  const varia = (a: number, b: number) => (b ? `${a >= b ? "▲" : "▼"} ${Math.abs(Math.round(((a - b) / b) * 100))}% vs mês anterior` : "");
  // O dia a dia do site, vindo das telas de pedidos, carrinhos, trocas e prospecção.
  const fx = tudo.fluxos;
  const aberto = (t: string) => fx[t].filter((i) => !FLUXOS[t].finais.includes(i.etapa));
  const doMes = (t: string, etapa: string) => fx[t].filter((i) => i.etapa === etapa && i.updated_at.slice(0, 7) === atual);
  const operacao = [
    { href: "/site/separacao", rotulo: "Pedidos para separar", valor: String(fx.pedido.filter((i) => ["Pago", "Em separação"].includes(i.etapa)).length), alerta: fx.pedido.some((i) => ["Pago", "Em separação", "Separado"].includes(i.etapa) && atrasadoFluxo(FLUXOS.pedido, i)) },
    { href: "/site/pedidos", rotulo: "Clientes sem aviso do status", valor: String(fx.pedido.filter((i) => FLUXOS.pedido.msgs[i.etapa] && i.avisado !== i.etapa && i.etapa !== "Cancelado").length), alerta: false },
    { href: "/site/carrinhos", rotulo: "Carrinhos recuperados no mês", valor: `${doMes("carrinho", "Recuperado").length} · ${moeda(doMes("carrinho", "Recuperado").reduce((s, i) => s + Number(i.valor), 0))}`, alerta: false },
    { href: "/site/trocas", rotulo: "Trocas em aberto", valor: String(aberto("troca").length), alerta: fx.troca.some((i) => atrasadoFluxo(FLUXOS.troca, i)) },
    { href: "/site/prospeccao", rotulo: "Clientes novos no mês (prospecção)", valor: String(doMes("lead", "Comprou").length), alerta: false },
    { href: "/site/prospeccao", rotulo: "Em conversa agora", valor: String(aberto("lead").length), alerta: false },
  ];
  const maior = Math.max(1, ...dados.map((x) => Number(x.faturamento)), ...dados.map((x) => metaDe(x)));

  return (
    <>
      <Titulo titulo="Acompanhamento do resultado" sub="O acompanhamento do resultado: as metas, o dia a dia (pedidos, carrinhos, trocas, clientes novos) e os números do mês, lançados da plataforma no começo de cada mês." />
      <div className="linha mb" style={{ gap: 8 }}>
        <button type="button" className="btn p peq" onClick={() => setEd(dados.find((x) => x.mes === atual) ?? vazio(atual))}>Lançar o mês</button>
      </div>
      {ed && (
        <div className="card mb">
          <div className="grade g4" style={{ gap: "0 8px" }}>
            <label className="ajuda" style={{ display: "block" }}>Mês<input type="month" value={ed.mes} onChange={(e) => setEd(dados.find((x) => x.mes === e.target.value) ?? { ...vazio(e.target.value), meta: ed.meta })} /></label>
            {([["faturamento", "Faturamento (R$, declarado)"], ["pedidos", "Pedidos"], ["visitas", "Visitas"], ["clientes_novos", "Clientes novos"]] as [keyof SiteMes, string][]).map(([k, rot]) => (
              <label key={k} className="ajuda" style={{ display: "block" }}>{rot}<input type="number" min={0} value={Number(ed[k as keyof typeof ed]) || ""} onChange={(e) => setEd({ ...ed, [k]: Number(e.target.value) })} /></label>
            ))}
          </div>
          <p className="ajuda" style={{ margin: "0 0 6px" }}>A meta do site vem do Plano do mês (canal Site). O faturamento é o declarado pela loja, da plataforma, enquanto a venda online não passa pelo caixa.</p>
          <label className="ajuda" style={{ display: "block" }}>O que aconteceu no mês (campanha, problema, novidade)<textarea rows={2} value={ed.obs} onChange={(e) => setEd({ ...ed, obs: e.target.value })} /></label>
          <div className="linha" style={{ gap: 8 }}>
            <button type="button" className="btn p peq" onClick={async () => { setErro(""); try { await salvarMes(portal.id, ed); setEd(null); recarregar(); } catch (e) { setErro((e as Error).message); } }}>Salvar</button>
            <button type="button" className="btn s peq" onClick={() => setEd(null)}>Cancelar</button>
          </div>
          {erro && <div className="aviso mt">{erro}</div>}
        </div>
      )}
      {metasMes && (
        <div className="card mb"><h3 style={{ marginTop: 0 }}>Metas do site · {metasMes.nome}</h3>
          <MetasCanaisResumo canais={[metasMes.canal]} vendido={dados.some((x) => x.mes === metasMes.mes) ? { Site: Number(dados.find((x) => x.mes === metasMes.mes)!.faturamento) } : undefined} />
        </div>
      )}
      <div className="card mb">
        <h3 style={{ marginTop: 0 }}>O dia a dia do site</h3>
        <div className="grade g3" style={{ gap: 10 }}>
          {operacao.map((o) => (
            <Link key={o.rotulo} href={o.href} className="kpi" style={{ textDecoration: "none", color: "inherit" }}>
              <small>{o.rotulo}</small><b style={{ fontSize: "var(--fs-numero-p)", color: o.alerta ? "var(--red)" : undefined }}>{o.valor}</b>{o.alerta && <small style={{ color: "var(--red)" }}>tem atraso</small>}
            </Link>
          ))}
        </div>
      </div>
      {!m && !ed && <div className="card mudo">Nenhum mês lançado ainda. Comece pelo mês passado e pelo atual.</div>}
      {m && (
        <>
          <h3 style={{ margin: "0 0 8px" }}>{nomeMes(m.mes)}</h3>
          <div className="grade g4 mb">
            <div className="kpi"><small>Faturamento (declarado){metaDe(m) ? ` · ${Math.round((Number(m.faturamento) / metaDe(m)) * 100)}% da meta do plano` : " · sem meta no plano"}</small><b>{moeda(Number(m.faturamento))}</b><small className="mudo">{ant ? varia(Number(m.faturamento), Number(ant.faturamento)) : ""}</small></div>
            <div className="kpi"><small>Pedidos</small><b>{m.pedidos}</b><small className="mudo">{ant ? varia(m.pedidos, ant.pedidos) : ""}</small></div>
            <div className="kpi"><small>Ticket médio</small><b>{moeda(ticket(m))}</b><small className="mudo">{ant ? varia(ticket(m), ticket(ant)) : ""}</small></div>
            <div className="kpi"><small>Conversão (pedidos ÷ visitas)</small><b>{m.visitas ? `${conv(m).toFixed(2).replace(".", ",")}%` : "—"}</b><small className="mudo">{m.clientes_novos} clientes novos</small></div>
          </div>
        </>
      )}
      {dados.length > 0 && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Mês a mês</h3>
          {[...dados].reverse().map((x) => (
            <div key={x.mes} style={{ borderTop: "1px solid var(--line)", padding: "8px 0" }}>
              <div className="linha entre" style={{ gap: 8 }}>
                <b>{nomeMes(x.mes)}</b>
                <span>{moeda(Number(x.faturamento))} <small className="mudo">declarado · {x.pedidos} pedidos · ticket {moeda(ticket(x))}</small></span>
              </div>
              <div style={{ position: "relative", height: 8, background: "var(--soft)", borderRadius: 6, margin: "6px 0" }}>
                <div style={{ width: `${(Number(x.faturamento) / maior) * 100}%`, height: "100%", background: "var(--red)", borderRadius: 6 }} />
                {metaDe(x) > 0 && <div title="meta" style={{ position: "absolute", left: `${(metaDe(x) / maior) * 100}%`, top: -3, width: 2, height: 14, background: "var(--ink)" }} />}
              </div>
              {x.obs && <small className="mudo">{x.obs}</small>}
              <div className="linha" style={{ gap: 12 }}>
                <button type="button" className="link-loja" onClick={() => { const { portal_id: _p, ...r } = x; setEd(r); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Editar</button>
                <button type="button" className="link-loja" style={{ color: "var(--red)" }} onClick={async () => { if ((await confirmar(`Excluir os números de ${nomeMes(x.mes)}?`))) { await excluirMes(portal.id, x.mes); recarregar(); } }}>Excluir</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
