"use client";

import { confirmar } from "@/components/Confirmar";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Icone } from "@/components/Icone";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { dataCurta } from "@/lib/formato";
import { buscarParaAprovar, combinadosParaRevisar, decisoes, meusCompromissos, paraRevisar, type ItemAprovar } from "@/lib/aprovar";

type Fila = "revisar" | "decisoes" | "combinados" | "compromissos";

/** A tela da Camilla: cada natureza na sua fila, com o seu número (nunca somados). O operacional fica com a Claudia
 *  (/equipe/liberar) e aparece aqui só depois, no resumo "Liberações da equipe", com o Recolher. */
export default function Aprovar() {
  const { abrirPortal, aprova } = useEquipe();
  const [erro, setErro] = useState("");
  const [filtro, setFiltro] = useState("");
  const [fila, setFila] = useState<Fila>("revisar");
  useEffect(() => {
    const a = new URLSearchParams(window.location.search).get("aba");
    if (a === "combinados") { window.location.replace(`${window.location.pathname.replace(/\/equipe\/aprovar\/?$/, "")}/empresa/combinados?quem=rascunho`); return; }
    if (a === "compromissos" || a === "decisoes") setFila(a);
  }, []);
  const { dados: tudo, recarregar } = useDados(() => buscarParaAprovar(), []);
  if (!tudo) return <Carregando />;
  // Assinatura: a mais antiga primeiro (o estouro de prazo fica no topo).
  const revisar = paraRevisar(tudo.itens).sort((a, b) => (b.idadeN ?? 0) - (a.idadeN ?? 0));
  const dec = decisoes(tudo.itens);
  const comb = combinadosParaRevisar(tudo.itens);
  const compromissos = meusCompromissos(tudo.itens).sort((a, b) => (a.quando ?? "9").localeCompare(b.quando ?? "9"));
  const atrasados = compromissos.filter((i) => i.atrasado).length;
  const estouros = revisar.filter((i) => i.estouro).length;
  const daFila: Record<Fila, ItemAprovar[]> = { revisar, decisoes: dec, combinados: comb, compromissos };
  const itens = daFila[fila];

  const nome = (id: string | null) => (id ? tudo.ativos.get(id) ?? "Loja" : "Para todas as lojas");
  const tipos = [...new Set(itens.map((i) => i.tipo))];
  const lista = itens.filter((i) => !filtro || i.tipo === filtro);
  // Agrupa por loja; o que é para todas fica no fim.
  const grupos = [...new Set(lista.map((i) => i.portal))].sort((a, b) => (a == null ? 1 : b == null ? -1 : nome(a).localeCompare(nome(b))));

  const aba = (f: Fila, icone: string, rotulo: string, n: number, sub: string, alerta = false) => (
    <button type="button" role="tab" aria-selected={fila === f} className={`fila-camilla${fila === f ? " ativa" : ""}`} onClick={() => { setFila(f); setFiltro(""); }}>
      <span className="quadrado"><Icone nome={icone} /></span>
      <span><small>{rotulo}</small><b>{n}</b><small className="mudo" style={alerta ? { color: "var(--status-urgente)" } : undefined}>{sub}</small></span>
    </button>
  );

  return (
    <>
      <Titulo titulo={aprova ? "Revisar e liberar" : "Esperando a Camilla"} sub={aprova
        ? "Só o que é seu, cada coisa na sua fila: o que espera a sua assinatura (Diagnóstico, Leitura, Análise do Instagram, Modelos…), as decisões que a Claudia te passou e o que você mesma ficou de fazer (os combinados em rascunho ficam em Combinados). O que é de montagem (Placar, campanhas, reuniões de gestão) a Claudia libera pelo checklist e aparece em \"Liberações da equipe\"."
        : "O que está pronto e espera a assinatura da Camilla. Abra para conferir e completar o que faltar; liberar é com a Camilla. O que é de montagem você libera em Liberar (checklist)."} />
      <div className="filas-camilla mb" role="tablist">
        {aba("revisar", "check", "Assinatura", revisar.length, estouros ? `${estouros} com prazo estourado` : "esperam a sua assinatura", estouros > 0)}
        {aprova && aba("decisoes", "target", "Decisões", dec.length, "a Claudia te passou")}
        {aprova && aba("compromissos", "note", "Meus compromissos", compromissos.length, atrasados ? `${atrasados} atrasado${atrasados > 1 ? "s" : ""}` : "nada atrasado", atrasados > 0)}
      </div>
      {aprova && <p className="ajuda mb"><Link href="/equipe/liberado">Liberações da equipe</Link>: o que saiu pela trilha de montagem, com o botão Recolher. Combinados em rascunho ({comb.length}): em <Link href="/empresa/combinados?quem=rascunho">Combinados › Rascunhos para revisar</Link>.</p>}
      {tipos.length > 1 && <div className="chips mb">
        <button type="button" className={`chip ${!filtro ? "escolhido" : ""}`} aria-pressed={!filtro} onClick={() => setFiltro("")}>Tudo · {itens.length}</button>
        {tipos.map((t) => (
          <button key={t} type="button" className={`chip ${filtro === t ? "escolhido" : ""}`} aria-pressed={filtro === t} onClick={() => setFiltro(t)}>
            {t} · {itens.filter((i) => i.tipo === t).length}
          </button>
        ))}
      </div>}
      {erro && <div className="aviso mb">{erro}</div>}
      {!lista.length && <div className="card mudo">{({
        revisar: "Nada esperando a sua assinatura. Quando um Diagnóstico, uma Leitura ou uma análise ficar pronta, ela aparece aqui.",
        decisoes: "Nenhuma decisão esperando você.",
        combinados: "Nenhum combinado em rascunho.",
        compromissos: "Você não deve nada às lojas. Combinado novo só entra no seu nome quando você marca que é você mesma quem faz.",
      } as Record<Fila, string>)[fila]}</div>}
      {grupos.map((g) => (
        <div key={g ?? "todas"} className="card mb">
          <h3 style={{ marginTop: 0 }}>{nome(g)}</h3>
          {lista.filter((i) => i.portal === g).map((i) => (
            <div key={i.chave} className="linha entre" style={{ padding: "8px 0", borderTop: "1px solid var(--line)", gap: 8 }}>
              <span>
                {i.fila !== "compromisso" && <span className="selo espera" style={{ marginRight: 8 }}>{i.tipo}</span>}
                {i.estouro ? <span className="selo erro" style={{ marginRight: 8 }}>prazo estourado</span>
                  : i.destaque ? <span className="selo alerta" style={{ marginRight: 8 }}>3 dias úteis</span>
                  : i.atrasado && <span className="selo erro" style={{ marginRight: 8 }}>atrasado</span>}
                <b>{i.titulo}</b>
                {i.quando && <small className="mudo"> · {dataCurta(i.quando)}{i.idadeN != null ? ` · ${i.idadeN === 0 ? "de hoje" : `há ${i.idadeN} ${i.idadeN === 1 ? "dia útil" : "dias úteis"}`}` : ""}</small>}
              </span>
              <span className="linha" style={{ gap: 6 }}>
                {i.destino && i.portal
                  ? <button type="button" className="btn s peq" onClick={() => abrirPortal(i.portal, i.destino)}>Abrir para revisar</button>
                  : i.href && <Link className="btn s peq" href={i.href}>{i.tipo === "Pedido da CS" ? "Abrir a ficha" : "Abrir para revisar"}</Link>}
                {i.liberar && aprova && (
                  <button type="button" className="btn p peq" onClick={async () => {
                    if (!(await confirmar(i.acao ? `${i.acao}: "${i.titulo}"?` : `Liberar "${i.titulo}" para ${nome(i.portal)}? A loja passa a ver.`))) return;
                    setErro("");
                    try { await i.liberar!(); recarregar(); } catch (e) { setErro((e as Error).message); }
                  }}>{i.acao ?? "Liberar"}</button>
                )}
              </span>
            </div>
          ))}
        </div>
      ))}
    </>
  );
}
