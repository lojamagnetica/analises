"use client";

import { confirmar } from "@/components/Confirmar";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Icone } from "@/components/Icone";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { dataCurta } from "@/lib/formato";
import { buscarParaAprovar, meusCompromissos, paraRevisar } from "@/lib/aprovar";

/** Tudo o que espera a Camilla para a loja ver: um lugar só, com o atalho para abrir e o botão de liberar. */
export default function Aprovar() {
  const { abrirPortal, aprova } = useEquipe();
  const [erro, setErro] = useState("");
  const [filtro, setFiltro] = useState("");
  // Duas filas que nunca somam: revisar conteúdo (assinatura) e os compromissos que você mesma ficou de fazer.
  const [fila, setFila] = useState<"revisar" | "compromissos">("revisar");
  useEffect(() => { if (new URLSearchParams(window.location.search).get("aba") === "compromissos") setFila("compromissos"); }, []);
  const { dados: tudo, recarregar } = useDados(() => buscarParaAprovar(), []);
  if (!tudo) return <Carregando />;
  const revisar = paraRevisar(tudo.itens);
  const compromissos = meusCompromissos(tudo.itens).sort((a, b) => (a.quando ?? "9").localeCompare(b.quando ?? "9"));
  const atrasados = compromissos.filter((i) => i.atrasado).length;
  const dados = { ...tudo, itens: fila === "revisar" ? revisar : compromissos };

  const nome = (id: string | null) => (id ? dados.ativos.get(id) ?? "Loja" : "Para todas as lojas");
  const tipos = [...new Set(dados.itens.map((i) => i.tipo))];
  const lista = dados.itens.filter((i) => !filtro || i.tipo === filtro);
  // Agrupa por loja; o que é para todas fica no fim.
  const grupos = [...new Set(lista.map((i) => i.portal))].sort((a, b) => (a == null ? 1 : b == null ? -1 : nome(a).localeCompare(nome(b))));

  return (
    <>
      <Titulo titulo={aprova ? "Revisar e liberar" : "Esperando a Camilla"} sub={aprova
        ? "Duas filas separadas. Revisar e liberar: o que espera a sua assinatura para as lojas verem (Diagnósticos, leituras, reuniões gravadas, combinados em rascunho…). Meus compromissos: o que você mesma ficou de fazer para uma loja."
        : "Tudo o que está pronto e esperando a Camilla aprovar para as lojas verem. Abra para conferir e completar o que faltar; liberar é com a Camilla."} />
      <div className="filas-camilla mb" role="tablist">
        <button type="button" role="tab" aria-selected={fila === "revisar"} className={`fila-camilla${fila === "revisar" ? " ativa" : ""}`} onClick={() => { setFila("revisar"); setFiltro(""); }}>
          <span className="quadrado"><Icone nome="check" /></span>
          <span><small>Revisar e liberar</small><b>{revisar.length}</b><small className="mudo">esperam a sua assinatura</small></span>
        </button>
        <button type="button" role="tab" aria-selected={fila === "compromissos"} className={`fila-camilla${fila === "compromissos" ? " ativa" : ""}`} onClick={() => { setFila("compromissos"); setFiltro(""); }}>
          <span className="quadrado"><Icone nome="note" /></span>
          <span><small>Meus compromissos</small><b>{compromissos.length}</b><small className="mudo" style={atrasados ? { color: "var(--red)" } : undefined}>{atrasados ? `${atrasados} atrasado${atrasados > 1 ? "s" : ""}` : "nada atrasado"}</small></span>
        </button>
      </div>
      {fila === "revisar" && <div className="chips mb">
        <button type="button" className={`chip ${!filtro ? "escolhido" : ""}`} aria-pressed={!filtro} onClick={() => setFiltro("")}>Tudo · {dados.itens.length}</button>
        {tipos.map((t) => (
          <button key={t} type="button" className={`chip ${filtro === t ? "escolhido" : ""}`} aria-pressed={filtro === t} onClick={() => setFiltro(t)}>
            {t} · {dados.itens.filter((i) => i.tipo === t).length}
          </button>
        ))}
      </div>}
      {erro && <div className="aviso mb">{erro}</div>}
      {!lista.length && (fila === "revisar"
        ? <div className="card mudo">Nada esperando a sua assinatura. Quando a equipe deixar um Diagnóstico, uma leitura ou uma reunião gravada pronta, ela aparece aqui.</div>
        : <div className="card mudo">Você não deve nada às lojas. Combinado novo só entra no seu nome quando você marca que é você mesma quem faz.</div>)}
      {grupos.map((g) => (
        <div key={g ?? "todas"} className="card mb">
          <h3 style={{ marginTop: 0 }}>{nome(g)}</h3>
          {lista.filter((i) => i.portal === g).map((i) => (
            <div key={i.chave} className="linha entre" style={{ padding: "8px 0", borderTop: "1px solid var(--line)", gap: 8 }}>
              <span>
                {i.fila !== "compromisso" && <span className="selo espera" style={{ marginRight: 8 }}>{i.tipo}</span>}
                {i.atrasado && <span className="selo erro" style={{ marginRight: 8 }}>atrasado</span>}
                <b>{i.titulo}</b>
                {i.quando && <small className="mudo"> · {dataCurta(i.quando)}</small>}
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
