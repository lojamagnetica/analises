"use client";

// Blocos que eram do Painel da empresa (fusão de 23/12/2026), cada um na tela dona do assunto:
// faturamento do ano e ativas por plano no Financeiro, comercial do mês no Comercial, aniversários no Meu dia.
// Os números chegam escondidos e aparecem com um clique (pedido da Camilla, 14/12).
import Link from "next/link";
import { useState } from "react";
import { useDados } from "@/lib/hub";
import { supabaseBrowser } from "@/lib/supabase/client";
import { buscarCarteira, contratoAtual } from "@/lib/carteira";
import { MESES_ABREV, dia, hoje, moeda } from "@/lib/formato";
import { buscarFinanceiro, resumo, somaMes } from "@/lib/financeiro";
import { buscarComercial } from "@/lib/comercial";
import { ETAPAS_LEAD, buscarLeads } from "@/lib/leads";
import { exibirLoja } from "@/lib/nome-loja";

const nomeMes = (m: string) => MESES_ABREV[Number(m.slice(5)) - 1];

function useOcultar() {
  const [ver, setVer] = useState(false);
  const o = (v: React.ReactNode) => ver ? v : (
    <span className="oculto" title="Clique para ver os números" role="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setVer(true); }}>•••••</span>
  );
  const botao = <button type="button" className="btn s peq" onClick={() => setVer(!ver)}>{ver ? "Ocultar os números" : "Mostrar os números"}</button>;
  return { ver, o, botao };
}

/** Financeiro: vendas e lucro do mês, faturamento do ano e clientes ativas por plano. */
export function PainelFinanceiro() {
  const { ver, o, botao } = useOcultar();
  const { dados } = useDados(async () => {
    const mes = hoje().slice(0, 7);
    const [fin, passado, carteira] = await Promise.all([buscarFinanceiro(mes).catch(() => null), buscarFinanceiro(somaMes(mes, -1)).catch(() => null), buscarCarteira()]);
    return { mes, fin, passado, carteira };
  }, []);
  if (!dados) return null;
  const r = dados.fin ? resumo(dados.fin.lancs, dados.fin.config) : null;
  const rp = dados.passado ? resumo(dados.passado.lancs, dados.passado.config) : null;
  const variacao = r && rp && rp.vendas ? Math.round(((r.vendas - rp.vendas) / rp.vendas) * 100) : null;
  const ano = dados.mes.slice(0, 4);
  const meses = Array.from({ length: 12 }, (_, i) => `${ano}-${String(i + 1).padStart(2, "0")}`);
  const doMes = (m: string, t: string) => (dados.fin?.ano ?? []).filter((x) => x.mes === m && x.tipo === t).reduce((s, x) => s + Number(t === "entrada" ? x.bruto ?? x.valor : x.valor), 0);
  const todos = meses.map((m) => ({ m, ent: doMes(m, "entrada"), sai: doMes(m, "saida") }));
  const primeiro = todos.findIndex((x) => x.ent || x.sai);
  const barras = primeiro < 0 ? [] : todos.filter((x, i) => i >= primeiro && (x.ent || x.sai || x.m <= dados.mes));
  const maxBarra = Math.max(1, ...barras.map((x) => Math.max(x.ent, x.sai)));
  const vendasAno = barras.reduce((s, x) => s + x.ent, 0), lucroAno = barras.reduce((s, x) => s + x.ent - x.sai, 0);
  const ativas = dados.carteira.lojas.filter((l) => l.ativo && (l.fichas?.situacao ?? "Em andamento") !== "Finalizada").map((l) => ({ ...l, c: contratoAtual(l) }));
  const planoDe = (l: (typeof ativas)[number]) => l.fichas?.plano_id ?? l.c?.plano_id ?? null;
  const porPlano = [...dados.carteira.planos.map((p) => ({ nome: p.nome, n: ativas.filter((l) => planoDe(l) === p.id).length })),
    { nome: "Sem plano definido", n: ativas.filter((l) => !planoDe(l)).length }].filter((x) => x.n > 0);
  const maxPlano = Math.max(1, ...porPlano.map((x) => x.n));
  return (
    <section className="mb" data-painel-financeiro>
      <div className="linha entre mb"><b>Números da empresa</b>{botao}</div>
      <div className="grade g3 mb">
        <div className="card card-borda kpi" style={{ ["--c" as string]: "var(--orange)" }}><small>Vendas de {nomeMes(dados.mes)}</small><b>{o(r ? moeda(r.vendas) : "—")}</b>
          {ver && variacao !== null && <small style={{ color: variacao >= 0 ? "var(--green)" : "var(--red)" }}>{variacao >= 0 ? "▲" : "▼"} {Math.abs(variacao)}% sobre {nomeMes(somaMes(dados.mes, -1))}</small>}</div>
        <div className="card card-borda kpi" style={{ ["--c" as string]: "var(--green)" }}><small>Lucro de {nomeMes(dados.mes)}</small><b style={{ color: r && r.lucro < 0 ? "var(--red)" : undefined }}>{o(r ? moeda(r.lucro) : "—")}</b>
          {ver && r && r.aPagar > 0 && <small className="mudo">falta pagar {moeda(r.aPagar)}</small>}</div>
        <Link href="/equipe/lojas" className="card card-borda kpi" style={{ ["--c" as string]: "var(--purple)", textDecoration: "none" }}><small>Clientes ativas</small><b>{o(ativas.length)}</b></Link>
      </div>
      <div className="grade g2">
        <div className="card">
          <h2>Faturamento de {ano}</h2>
          <p className="mudo" style={{ marginTop: 0 }}>Vendido no ano: <b>{o(moeda(vendasAno))}</b> · sobrou: <b>{o(moeda(lucroAno))}</b></p>
          {ver && barras.map((x) => (
            <div key={x.m} className="mb">
              <div className="linha entre"><small><b>{nomeMes(x.m)}</b></small><small className="mudo">{moeda(x.ent)} · saiu {moeda(x.sai)}</small></div>
              <div className="barra"><i style={{ width: `${(x.ent / maxBarra) * 100}%` }} /></div>
              <div className="barra" style={{ height: 4, marginTop: 2 }}><i style={{ width: `${(x.sai / maxBarra) * 100}%`, background: "var(--red)" }} /></div>
            </div>
          ))}
          {!vendasAno && <p className="mudo">Lance as entradas e despesas abaixo.</p>}
        </div>
        <div className="card">
          <h2>Ativas por plano</h2>
          {ver && porPlano.length === 0 && <p className="mudo">Nenhuma cliente ativa ainda.</p>}
          {porPlano.map((x) => (
            <div key={x.nome} className="mb">
              <div className="linha entre"><span>{x.nome}</span><b>{o(x.n)}</b></div>
              {ver && <div className="barra"><i style={{ width: `${(x.n / maxPlano) * 100}%` }} /></div>}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Comercial: vendas registradas, leads novos, quem fechou e o funil em aberto no mês. */
export function ComercialDoMes() {
  const { ver, o, botao } = useOcultar();
  const { dados } = useDados(async () => {
    const [comercial, leads] = await Promise.all([buscarComercial().catch(() => null), buscarLeads().catch(() => null)]);
    return { mes: hoje().slice(0, 7), comercial, leads: leads?.leads ?? [] };
  }, []);
  if (!dados) return null;
  const vendasMes = (dados.comercial?.vendas ?? []).filter((v) => (v.pagamento_em ?? v.created_at).slice(0, 7) === dados.mes);
  const leadsMes = dados.leads.filter((l) => l.created_at.slice(0, 7) === dados.mes);
  const abertos = ETAPAS_LEAD.filter((e) => e !== "Fechou").map((e) => ({ e, n: dados.leads.filter((l) => l.etapa === e).length }));
  const fecharam = dados.leads.filter((l) => l.etapa === "Fechou" && l.etapa_em.slice(0, 7) === dados.mes).length;
  return (
    <details className="card mb" data-comercial-do-mes>
      <summary><b>Comercial de {nomeMes(dados.mes)}</b> <small className="mudo">vendas, leads novos, quem fechou e o funil</small></summary>
      <div className="linha mt" style={{ justifyContent: "flex-end" }}>{botao}</div>
      <div className="grade g3 mt" style={{ gap: 8 }}>
        <div className="kpi"><small>Vendas registradas</small><b>{o(vendasMes.length)}</b><small className="mudo">{o(moeda(vendasMes.reduce((s, v) => s + Number(v.valor ?? 0), 0)))}</small></div>
        <div className="kpi"><small>Leads novos</small><b>{o(leadsMes.length)}</b></div>
        <div className="kpi"><small>Fecharam</small><b>{o(fecharam)}</b><small className="mudo">{ver && leadsMes.length ? `${Math.round((fecharam / leadsMes.length) * 100)}% dos novos` : ""}</small></div>
      </div>
      <p style={{ margin: "12px 0 4px" }}><b>Funil em aberto</b></p>
      {abertos.map((x) => <div key={x.e} className="linha entre"><span>{x.e}</span><b>{o(x.n)}</b></div>)}
    </details>
  );
}

/** Quantos dias faltam para o próximo aniversário (0 = hoje), no fuso de Recife. */
function diasParaAniversario(data: string) {
  const h = new Date(new Date().toLocaleDateString("sv-SE", { timeZone: "America/Recife" }) + "T12:00:00");
  const [, m, d] = data.split("-").map(Number);
  let prox = new Date(h.getFullYear(), m - 1, d, 12);
  if (prox < h) prox = new Date(h.getFullYear() + 1, m - 1, d, 12);
  return Math.round((prox.getTime() - h.getTime()) / 86_400_000);
}

/** Meu dia: aniversários das clientes nos próximos 15 dias. */
export function AniversariosClientes() {
  const { dados } = useDados(async () => {
    const { data } = await supabaseBrowser().from("portais").select("id, loja, responsavel, aniversario").eq("ativo", true).not("aniversario", "is", null);
    return ((data ?? []) as { id: string; loja: string; responsavel: string | null; aniversario: string }[])
      .map((a) => ({ ...a, faltam: diasParaAniversario(a.aniversario) })).filter((a) => a.faltam <= 15).sort((a, b) => a.faltam - b.faltam);
  }, []);
  if (!dados?.length) return null;
  return (
    <div className="card mb" data-aniversarios>
      <h2 style={{ marginTop: 0 }}>Aniversários das clientes</h2>
      {dados.map((a) => (
        <div key={a.id} className="linha entre" style={{ padding: "4px 0" }}>
          <span><b>{a.responsavel || exibirLoja(a.loja)}</b> <small className="mudo">· {exibirLoja(a.loja)} · {dia(a.aniversario).slice(0, 5)}</small></span>
          <span className={`selo ${a.faltam <= 3 ? "alerta" : "espera"}`}>{a.faltam === 0 ? "hoje" : a.faltam === 1 ? "amanhã" : `em ${a.faltam} dias`}</span>
        </div>
      ))}
    </div>
  );
}
