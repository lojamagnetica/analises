"use client";

// Meu dia da CS · as solicitações por loja, com os dois lados: o que a loja fez e não fez (os alertas e combinados da
// loja) e o que a equipe fez e não fez (as solicitações e os combinados da equipe), e o próximo passo da Claudia em cada
// uma. Os números são os mesmos da ficha da loja; com item vencido, a tela diz, nunca "tudo em dia".
import Link from "next/link";
import { useState } from "react";
import { Icone } from "@/components/Icone";
import { useDados } from "@/lib/hub";
import { dataCurta, hoje } from "@/lib/formato";
import { feitasRecentes, listarDemandas, nomeDono, nomeTipo, sugeridoEncerrar, vencida, type Demanda } from "@/lib/demandas";
import type { LojaCs } from "@/lib/cs";
import { exibirLoja } from "@/lib/nome-loja";

type Linha = { texto: string; quando?: string | null; atraso?: boolean; link?: string };
type Lado = { fez: Linha[]; naoFez: Linha[] };
type Bloco = { id: string; loja: string; loja_: Lado; equipe: Lado; proximo: Linha | null; vencidas: number; abertas: number };

const prazoTxt = (p: string | null) => (p ? (p < hoje() ? `venceu ${dataCurta(p)}` : p === hoje() ? "hoje" : `até ${dataCurta(p)}`) : "sem prazo");

function montar(lojas: LojaCs[], abertas: Demanda[], feitas: Demanda[]): Bloco[] {
  const ids = new Set([...abertas.map((d) => d.portal_id), ...lojas.filter((l) => l.alertas.length).map((l) => l.id)].filter(Boolean) as string[]);
  return [...ids].map((id) => {
    const l = lojas.find((x) => x.id === id);
    const minhas = abertas.filter((d) => d.portal_id === id && d.dono !== "camilla" && !sugeridoEncerrar(d));
    const daCamilla = abertas.filter((d) => d.portal_id === id && d.dono === "camilla");
    const combLoja = (l?.combinados ?? []).filter((c) => c.quem === "loja");
    const combEquipe = (l?.combinados ?? []).filter((c) => c.quem !== "loja");
    const loja_: Lado = {
      naoFez: [
        ...(l?.alertas ?? []).map((a) => ({ texto: a.txt, atraso: a.grave })),
        // O combinado que já está num alerta da loja não aparece de novo.
        ...combLoja.filter((c) => c.status !== "feito" && !(l?.alertas ?? []).some((a) => a.txt.includes(c.texto))).map((c) => ({ texto: `Combinado: ${c.texto}`, quando: c.prazo, atraso: !!c.prazo && c.prazo < hoje() })),
      ],
      fez: [
        ...(l?.caixaCompleto ? [{ texto: "Caixa da semana completo" }] : []),
        ...(l?.ultimo ? [{ texto: `Entrou no Hub ${dataCurta(l.ultimo.slice(0, 10))}` }] : []),
        ...combLoja.filter((c) => c.status === "feito").slice(0, 3).map((c) => ({ texto: `Combinado feito: ${c.texto}` })),
      ],
    };
    const equipe: Lado = {
      naoFez: [
        ...minhas.map((d) => ({ texto: `${nomeTipo(d.tipo)}: ${d.titulo}${d.dono === "a_definir" ? " (falta dono e prazo)" : ""}`, quando: d.prazo, atraso: vencida(d), link: `/empresa/solicitacoes?id=${d.id}` })),
        ...daCamilla.map((d) => ({ texto: `Decisão com a Camilla: ${d.titulo}`, quando: d.prazo, atraso: vencida(d), link: `/empresa/solicitacoes?id=${d.id}` })),
        ...combEquipe.filter((c) => c.status !== "feito").map((c) => ({ texto: `Combinado (${c.quem === "camilla" ? "Camilla" : "Claudia"}): ${c.texto}`, quando: c.prazo, atraso: !!c.prazo && c.prazo < hoje() })),
      ],
      fez: feitas.filter((d) => d.portal_id === id).slice(0, 4).map((d) => ({ texto: `${d.titulo}`, quando: d.feito_em?.slice(0, 10) ?? null, link: `/empresa/solicitacoes?id=${d.id}` })),
    };
    // Próximo passo da Claudia: a solicitação dela mais atrasada; sem ela, o primeiro alerta grave da loja.
    const ordem = [...minhas].sort((a, b) => (a.prazo ?? "9999").localeCompare(b.prazo ?? "9999"));
    const p = ordem.find((d) => d.dono === "claudia") ?? ordem[0];
    const grave = l?.alertas.find((a) => a.grave) ?? l?.alertas[0];
    const proximo: Linha | null = p
      ? { texto: p.dono === "a_definir" ? `Fazer a triagem: ${p.titulo}` : p.titulo, quando: p.prazo, atraso: vencida(p), link: `/empresa/solicitacoes?id=${p.id}` }
      : grave ? { texto: `Falar com a loja: ${grave.txt}`, atraso: grave.grave } : null;
    const vencidas = minhas.filter(vencida).length + daCamilla.filter(vencida).length;
    return { id, loja: l?.loja ?? minhas[0]?.loja ?? daCamilla[0]?.loja ?? "Loja", loja_, equipe, proximo, vencidas, abertas: minhas.length + daCamilla.length };
  }).sort((a, b) => b.vencidas - a.vencidas || b.abertas - a.abertas || a.loja.localeCompare(b.loja));
}

function ListaLado({ titulo, lado }: { titulo: string; lado: Lado }) {
  return (
    <div className="dois-lados-col">
      <span className="rotulo-pequeno">{titulo}</span>
      {lado.naoFez.length ? (
        <ul className="nao-fez">{lado.naoFez.map((x, i) => (
          <li key={i} className={x.atraso ? "atraso" : ""}>{x.link ? <Link href={x.link}>{x.texto}</Link> : x.texto}{x.quando !== undefined ? <small> · {prazoTxt(x.quando ?? null)}</small> : null}</li>
        ))}</ul>
      ) : <p className="mudo" style={{ margin: "4px 0" }}>Nada pendente deste lado.</p>}
      {lado.fez.length > 0 && <ul className="fez">{lado.fez.map((x, i) => <li key={i}><Icone nome="check" /> {x.link ? <Link href={x.link}>{x.texto}</Link> : x.texto}{x.quando ? <small> · {dataCurta(x.quando)}</small> : null}</li>)}</ul>}
    </div>
  );
}

export function SolicitacoesDaCs({ lojas }: { lojas: LojaCs[] | null }) {
  const { dados } = useDados(async () => {
    const [abertas, feitas] = await Promise.all([listarDemandas({ abertas: true }), feitasRecentes(14)]);
    return { abertas, feitas };
  }, []);
  const [todas, setTodas] = useState(false);
  if (!dados || !lojas) return <div className="card mudo mb">Carregando as solicitações…</div>;
  const { abertas, feitas } = dados;
  // "Sugerido encerrar" é contado à parte: não pesa como pendência, mas nunca fica invisível.
  const sugeridas = abertas.filter(sugeridoEncerrar);
  const minhas = abertas.filter((d) => d.dono === "claudia" && !sugeridoEncerrar(d));
  const triagem = abertas.filter((d) => d.dono === "a_definir");
  const camilla = abertas.filter((d) => d.dono === "camilla");
  const vencidas = abertas.filter((d) => vencida(d) && !sugeridoEncerrar(d));
  const blocos = montar(lojas, abertas, feitas);
  const mostrar = todas ? blocos : blocos.slice(0, 8);
  return (
    <section className="mb">
      <div className="card card-bordo mb solicitacoes-resumo">
        <div style={{ flex: "1 1 260px" }}>
          <span className="rotulo-pequeno" style={{ color: "rgba(251,245,236,.78)" }}>Solicitações</span>
          <div className="titulo-serif" style={{ color: "var(--sobre-red)", fontSize: "var(--fs-numero)" }}>
            {minhas.length} {minhas.length === 1 ? "é sua" : "são suas"}{vencidas.length ? ` · ${vencidas.length} vencida${vencidas.length > 1 ? "s" : ""}` : ""}
          </div>
          <small style={{ color: "rgba(251,245,236,.85)" }}>{triagem.length ? `${triagem.length} a definir, com sugestão · ` : ""}{sugeridas.length ? `${sugeridas.length} sugeridas para encerrar · ` : ""}{camilla.length} com a Camilla (decisão){feitas.length ? ` · ${feitas.length} feitas nos últimos 14 dias` : ""}</small>
        </div>
        <div className="linha" style={{ gap: 8, flexWrap: "wrap" }}>
          {triagem.length > 0 && <Link className="btn s peq" href="/empresa/solicitacoes?ver=a_definir">Confirmar a triagem</Link>}
          {sugeridas.length > 0 && <Link className="btn s peq" href="/empresa/solicitacoes?ver=sugerido">Revisar o lote</Link>}
          <Link className="btn p peq" href="/empresa/solicitacoes">Abrir as solicitações</Link>
        </div>
      </div>
      {!blocos.length ? <div className="card mudo">Nenhuma loja com solicitação ou alerta em aberto agora.</div> : (
        <>
          <div className="secao">Por loja · o que a loja fez e não fez, o que a equipe fez e não fez</div>
          {mostrar.map((b) => (
            <div key={b.id} className={`card mb dois-lados${b.vencidas ? " vencida" : ""}`}>
              <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
                <Link href={`/equipe/loja?id=${b.id}`} className="titulo-serif" style={{ fontSize: "var(--fs-secao)", color: "inherit" }}>{exibirLoja(b.loja)}</Link>
                <span className={`selo ${b.vencidas ? "erro" : b.abertas ? "andamento" : "espera"}`}>{b.vencidas ? `${b.vencidas} vencida${b.vencidas > 1 ? "s" : ""}` : b.abertas ? `${b.abertas} em aberto` : "só alertas da loja"}</span>
              </div>
              {b.proximo && (
                <div className={`proximo-passo${b.proximo.atraso ? " atraso" : ""}`}>
                  <Icone nome="target" /> <b>Próximo passo:</b> {b.proximo.link ? <Link href={b.proximo.link}>{b.proximo.texto}</Link> : b.proximo.texto}{b.proximo.quando !== undefined ? <small> · {prazoTxt(b.proximo.quando ?? null)}</small> : null}
                </div>
              )}
              <div className="dois-lados-grade">
                <ListaLado titulo="A loja" lado={b.loja_} />
                <ListaLado titulo="A equipe" lado={b.equipe} />
              </div>
            </div>
          ))}
          {blocos.length > 8 && <button type="button" className="btn s peq" onClick={() => setTodas(!todas)}>{todas ? "Mostrar menos" : `Ver as ${blocos.length} lojas`}</button>}
        </>
      )}
      <p className="ajuda">Dono: {nomeDono("claudia")} resolve acesso, suporte, informação e conteúdo; só decisão vai para a {nomeDono("camilla")}.</p>
    </section>
  );
}
