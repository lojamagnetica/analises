"use client";

import { confirmar } from "@/components/Confirmar";
import { useState } from "react";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { dataCurta } from "@/lib/formato";
import { exibirLoja } from "@/lib/nome-loja";
import Link from "next/link";
import { buscarParaAprovar, preparosDaClaudia } from "@/lib/aprovar";
import { buscarOperacionais, checklist, idadeUtil, liberarOperacional, NOME_OPERACIONAL, type TipoOperacional } from "@/lib/liberacoes";

/** A fila da Claudia (trilha operacional): Placar, campanhas e reuniões de gestão. O Hub confere o checklist;
 *  completo, ela libera sem passar pela Camilla; incompleto, mostra o que falta e não oferece o botão. */
export default function Liberar() {
  const { abrirPortal } = useEquipe();
  const [erro, setErro] = useState("");
  const [ok, setOk] = useState("");
  const [filtro, setFiltro] = useState<TipoOperacional | "">("");
  const { dados, recarregar } = useDados(async () => {
    const [{ itens, ativos }, todos] = await Promise.all([buscarOperacionais(), buscarParaAprovar()]);
    // A mesma conferência que o banco faz antes de liberar.
    const faltas = await Promise.all(itens.map((i) => checklist(i.tipo, i.id).catch((e) => [(e as Error).message])));
    // Preparação do Diagnóstico que é montagem (guia da reunião, pesquisa de mercado, nova versão no Hub): revisar e aplicar.
    const preparos = preparosDaClaudia(todos.itens).map((i) => ({ ...i, idade: idadeUtil(i.quando) }));
    return { itens: itens.map((i, k) => ({ ...i, falta: faltas[k], idade: idadeUtil(i.quando) })), ativos, preparos };
  }, []);
  if (!dados) return <Carregando />;
  const lista = dados.itens.filter((i) => !filtro || i.tipo === filtro).sort((a, b) => a.falta.length - b.falta.length || b.idade.n - a.idade.n);
  const prontos = dados.itens.filter((i) => !i.falta.length).length;
  const nome = (id: string) => exibirLoja(dados.ativos.get(id) ?? "Loja");

  return (
    <>
      <Titulo titulo="Liberar (montagem)" sub="Placar, campanhas, reuniões de gestão e a parte de montagem da preparação do Diagnóstico. O Hub confere o checklist de cada um: completo, você libera e a loja passa a ver; incompleto, aparece exatamente o que falta. A Camilla vê depois tudo o que foi liberado e pode recolher." />
      <div className="chips mb">
        <button type="button" className={`chip ${!filtro ? "escolhido" : ""}`} aria-pressed={!filtro} onClick={() => setFiltro("")}>Tudo · {dados.itens.length}</button>
        {(Object.keys(NOME_OPERACIONAL) as TipoOperacional[]).map((t) => (
          <button key={t} type="button" className={`chip ${filtro === t ? "escolhido" : ""}`} aria-pressed={filtro === t} onClick={() => setFiltro(t)}>
            {NOME_OPERACIONAL[t]} · {dados.itens.filter((i) => i.tipo === t).length}
          </button>
        ))}
      </div>
      <p className="ajuda mb">{prontos} {prontos === 1 ? "pronto" : "prontos"} para liberar · {dados.itens.length - prontos} com o checklist incompleto.</p>
      {erro && <div className="aviso mb">{erro}</div>}
      {ok && <div className="aviso ok mb">{ok}</div>}
      {dados.preparos.length > 0 && (
        <div className="card mb" data-preparos-claudia>
          <h3 style={{ marginTop: 0 }}>Preparação do Diagnóstico · {dados.preparos.length}</h3>
          <p className="ajuda" style={{ marginTop: 0 }}>Guia da reunião, pesquisa de mercado e nova versão do Diagnóstico no Hub: você revisa e aplica. O Raio-X (escolha do gargalo) e o Plano continuam com a Camilla.</p>
          {dados.preparos.map((i) => (
            <div key={i.chave} className="linha entre" style={{ padding: "8px 0", borderTop: "1px solid var(--line)", gap: 8, flexWrap: "wrap" }}>
              <span>
                {i.idade.estouro ? <span className="selo erro" style={{ marginRight: 8 }}>{i.idade.texto}</span>
                  : i.idade.destaque ? <span className="selo alerta" style={{ marginRight: 8 }}>{i.idade.texto}</span> : null}
                <b>{nome(i.portal ?? "")}</b> · {i.titulo}
              </span>
              {i.href && <Link className="btn s peq" href={i.href}>Abrir para revisar</Link>}
            </div>
          ))}
        </div>
      )}
      {!lista.length && <div className="card mudo">Nada de montagem esperando liberação.</div>}
      {lista.map((i) => (
        <div key={i.chave} className="card mb">
          <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
            <span>
              <span className="selo espera" style={{ marginRight: 8 }}>{NOME_OPERACIONAL[i.tipo]}</span>
              {i.idade.estouro ? <span className="selo erro" style={{ marginRight: 8 }}>{i.idade.texto}</span>
                : i.idade.destaque ? <span className="selo alerta" style={{ marginRight: 8 }}>{i.idade.texto}</span> : null}
              <b>{nome(i.portal)}</b> · {i.titulo}
              {i.quando && <small className="mudo"> · {dataCurta(i.quando)}</small>}
            </span>
            <span className="linha" style={{ gap: 6 }}>
              {i.destino && <button type="button" className="btn s peq" onClick={() => abrirPortal(i.portal, i.destino)}>Abrir para completar</button>}
              {!i.falta.length && (
                <button type="button" className="btn p peq" onClick={async () => {
                  if (!(await confirmar(`Liberar "${i.titulo}" para ${nome(i.portal)}? A loja passa a ver, e a Camilla vê no resumo dela.`))) return;
                  setErro(""); setOk("");
                  try { await liberarOperacional(i.tipo, i.id); setOk(`Liberado: ${i.titulo} · ${nome(i.portal)}.`); recarregar(); } catch (e) { setErro((e as Error).message); }
                }}>Liberar</button>
              )}
            </span>
          </div>
          {i.falta.length > 0 && (
            <div className="mt">
              <small className="mudo">Falta para liberar:</small>
              <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>{i.falta.map((f) => <li key={f}>{f}</li>)}</ul>
            </div>
          )}
        </div>
      ))}
    </>
  );
}
