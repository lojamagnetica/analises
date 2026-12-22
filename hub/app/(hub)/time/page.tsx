"use client";

// Área da equipe: de onde a gestora (a lojista) opera e lê o time no Hub, sem depender da equipe Magnética.
// No mesmo lugar: o que precisa de atenção (venda sem vendedora, quem nunca entrou), a leitura dos números do time
// (funil da Lista da vez, mensagem × compra, carteira), os acessos (gerar, ligar à pessoa, desativar) e as mensagens prontas.
// A equipe Magnética vê e faz tudo isso pela loja (suporte). Especificação da MILA, 18/12/2026.
import Link from "next/link";
import { FOCOS } from "@/lib/missoes";
import { useState } from "react";
import { Titulo } from "@/components/Titulo";
import { AcessosDaLoja } from "@/components/AcessosDaLoja";
import { MensagensProntas } from "@/components/MensagensProntas";
import { Carregando, useDados, useLojaFoco, usePortal } from "@/lib/hub";
import { dia, hoje, moeda } from "@/lib/formato";
import { somarDias } from "@/lib/acoes-mes";
import { pessoasDaLoja } from "@/lib/acessos-cs";
import { areaFechada } from "@/lib/bussola";
import { exibirLoja } from "@/lib/nome-loja";
import {
  NOME_MENSAGEM, buscarLeituraTime, buscarSemVendedora, carteira, cuidaDaCarteira, frasePessoas, nuncaEntrou, periodos, textoSemVendedora,
  type LeituraVendedora, type TipoMensagem,
} from "@/lib/area-equipe";

const NUM = { fontVariantNumeric: "tabular-nums" } as const;
const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : "—");

function Pendencias({ portalId }: { portalId: string }) {
  const hj = hoje();
  const { dados } = useDados(async () => {
    const [sem, pessoas] = await Promise.all([buscarSemVendedora(portalId, somarDias(hj, -13), hj), pessoasDaLoja(portalId)]);
    return { sem, nunca: pessoas.filter(nuncaEntrou) };
  }, [portalId, hj]);
  if (!dados) return <Carregando />;
  const { sem, nunca } = dados;
  return (
    <div className="card mb" id="pendencias">
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <h3 style={{ margin: 0 }}>Precisa de atenção</h3>
        <small className="mudo">últimos 14 dias</small>
      </div>
      {!sem.length && !nunca.length && <p className="ajuda" style={{ margin: "6px 0 0" }}>Tudo em dia: toda venda do caixa chegou a alguém do time e todo mundo com acesso já entrou.</p>}
      {sem.map((x) => (
        <div key={`${x.caixa_id}-${x.situacao}`} className="linha entre" style={{ gap: 8, padding: "8px 0", borderTop: "1px solid var(--line)", flexWrap: "wrap" }}>
          <span><b>{dia(x.dia)}{x.loja ? ` · ${exibirLoja(x.loja)}` : ""}</b> · {moeda(x.valor)} · {textoSemVendedora(x)}</span>
          <Link className="btn s peq" href={`/gestao/caixa?dia=${x.dia}${x.loja ? `&loja=${encodeURIComponent(x.loja)}` : ""}`}>Corrigir no caixa</Link>
        </div>
      ))}
      {nunca.map((p) => (
        <div key={p.id} className="linha entre" style={{ gap: 8, padding: "8px 0", borderTop: "1px solid var(--line)", flexWrap: "wrap" }}>
          <span><b>{p.nome ?? "Sem nome"}</b> tem acesso e ainda não entrou</span>
          <a className="btn s peq" href="#acessos">Ver o acesso</a>
        </div>
      ))}
    </div>
  );
}

function Leitura({ portalId, loja }: { portalId: string; loja: string }) {
  const ps = periodos();
  const [pid, setPid] = useState("semana");
  const per = ps.find((p) => p.id === pid) ?? ps[0];
  const { dados } = useDados(() => buscarLeituraTime(portalId, per.de, per.ate, loja), [portalId, per.de, per.ate, loja]);
  return (
    <div className="card mb" id="leitura">
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <h3 style={{ margin: 0 }}>Os números do time</h3>
        <div className="linha" style={{ gap: 6, flexWrap: "wrap" }} role="group" aria-label="Período">
          {ps.map((p) => <button key={p.id} type="button" className="chip" aria-pressed={p.id === pid} onClick={() => setPid(p.id)}>{p.nome}</button>)}
        </div>
      </div>
      <p className="ajuda" style={{ margin: "4px 0 0" }}>{dia(per.de)} a {dia(per.ate)}{dados ? ` · ${frasePessoas(dados) ?? ""}` : ""}</p>
      {!dados ? <Carregando /> : !dados.length ? <p className="ajuda">Ninguém do time de vendas tem o link da Lista da vez ainda. Cadastre em Pessoas.</p> : <>
        <b className="mt" style={{ display: "block", marginTop: 14 }}>Lista da vez: atendimento que vira venda</b>
        <div className="tabela-wrap mt">
          <table className="tabela">
            <thead><tr><th>Quem</th><th>Atendimentos</th><th>Vendas</th><th>Conversão</th><th>Motivo de não vender mais comum</th></tr></thead>
            <tbody>{dados.map((v) => (
              <tr key={v.id} style={NUM}><td>{v.nome}</td><td>{v.funil.atendimentos}</td><td>{v.funil.vendas}</td><td>{v.funil.conversao != null ? `${v.funil.conversao}%` : "—"}</td><td>{v.funil.motivo ?? "—"}</td></tr>
            ))}</tbody>
          </table>
        </div>
        <b style={{ display: "block", marginTop: 14 }}>Mensagem × compra (comprou até 7 dias depois de receber)</b>
        <div className="tabela-wrap mt">
          <table className="tabela">
            <thead><tr><th>Quem</th>{(Object.keys(NOME_MENSAGEM) as TipoMensagem[]).map((k) => <th key={k}>{NOME_MENSAGEM[k]}<br /><small className="mudo">chamadas · compras</small></th>)}<th>Missão da semana<br /><small className="mudo">enviadas · respostas · vendas</small></th></tr></thead>
            <tbody>{dados.map((v: LeituraVendedora) => (
              <tr key={v.id} style={NUM}>
                <td>{v.nome}</td>
                {(Object.keys(NOME_MENSAGEM) as TipoMensagem[]).map((k) => { const m = v.mensagens?.[k]; return <td key={k}>{m ? `${m.chamadas} · ${m.compras}` : "—"}</td>; })}
                <td>{v.missao ? <>{v.missao.foco ? <><b>{FOCOS.find((f) => f.id === v.missao!.foco)?.nome ?? v.missao.foco}</b>{v.missao.individual ? <small className="mudo"> · só dela</small> : <small className="mudo"> · do time</small>}<br /></> : null}{`${v.missao.enviadas} · ${v.missao.respostas} · ${v.missao.vendas}`}</> : "—"}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <b style={{ display: "block", marginTop: 14 }}>Quem cuida da carteira</b>
        <div className="tabela-wrap mt">
          <table className="tabela">
            <thead><tr><th>Quem</th><th>Para chamar</th><th>Chamou</th><th>%</th><th>Compraram</th><th></th></tr></thead>
            <tbody>{dados.map((v) => {
              const c = carteira(v), s = cuidaDaCarteira(v);
              return (
                <tr key={v.id} style={NUM}>
                  <td>{v.nome}</td><td>{c.para_chamar}</td><td>{c.chamadas}</td><td>{pct(c.chamadas, c.para_chamar)}</td><td>{c.compras}</td>
                  <td>{s === "zerada" ? <span className="selo erro">não chamou ninguém</span> : s === "metade" ? <span className="selo alerta">menos da metade</span> : s === "ok" ? <span className="selo feito">em dia</span> : <span className="mudo">sem lista</span>}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
        <p className="ajuda" style={{ marginBottom: 0 }}>As respostas das clientes só são contadas na Missão da semana (a vendedora marca). Nas outras mensagens, a prova é a compra.</p>
      </>}
    </div>
  );
}

export default function AreaDaEquipe() {
  const { portal } = usePortal();
  const [loja] = useLojaFoco();
  const ocultos = portal.menu_oculto ?? [];
  const atalhos: [string, string, string][] = [
    ["/gestao/vez", "Lista da vez", "Fila do dia, missão do dia e os links do time"],
    ["/clientes/missoes", "Missão da semana", "A missão que cada pessoa acompanha no celular"],
    ["/pessoas", "Pessoas", "Cadastro do time (cada acesso é ligado a uma pessoa daqui)"],
    ["/pessoas/gincanas", "Gincanas", "Rodar uma gincana com o time"],
    ["/gestao/pontos", "Gamificação do time", "Pontos, desafios e lojinha"],
  ];
  return (
    <>
      <Titulo titulo="Área da equipe" sub="Quem tem acesso, o que precisa de atenção e os números do time, num lugar só. Você gera e desativa acessos e ajusta as mensagens que as vendedoras mandam." />
      <Pendencias portalId={portal.id} />
      <Leitura portalId={portal.id} loja={loja} />
      <div className="card mb" id="acessos"><AcessosDaLoja portalId={portal.id} loja={exibirLoja(loja || portal.loja)} /></div>
      <div className="card mb" id="mensagens"><MensagensProntas portalId={portal.id} loja={exibirLoja(loja || portal.loja)} /></div>
      <div className="card mb">
        <h3 style={{ margin: 0 }}>Operar o time no dia a dia</h3>
        <div className="grade mt" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 8 }}>
          {atalhos.filter(([h]) => !ocultos.includes(h)).map(([h, t, d]) => (
            <Link key={h} href={h} className="card" style={{ margin: 0, textDecoration: "none" }}>
              <b>{t}</b>{areaFechada(h) ? <small className="mudo"> · em breve</small> : null}<br /><small className="mudo">{d}</small>
            </Link>
          ))}
        </div>
      </div>
    </>
  );
}
