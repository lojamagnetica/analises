"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { confirmar } from "@/components/Confirmar";
import { PlanoParaAprovar } from "@/components/PlanoParaAprovar";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { dataCurta } from "@/lib/formato";
import { exibirLoja } from "@/lib/nome-loja";
import { QUEM_OPCOES } from "@/lib/combinados";
import { buscarExcluidas, type Excluida } from "@/lib/excluidas";
import { buscarRevisar, excluirItem, podeAprovar, salvarCombinado, trazerDeVolta, type CombinadoRasc, type ItemRevisar } from "@/lib/revisar";

type Ver = "tudo" | "pronto" | "falta";

/** Revisar e liberar: a tela única da Camilla. Tudo o que falta revisar, aprovar ou liberar, por loja, com os mesmos três
 *  botões em cada item (Editar, Aprovar, Excluir). A Claudia vê a mesma lista, sem aprovar nem excluir. */
export default function Aprovar() {
  const { abrirPortal, aprova, nome: eu } = useEquipe();
  const por = eu.split(" ")[0] || "Camilla";
  const [ver, setVer] = useState<Ver>("tudo");
  const [loja, setLoja] = useState("");
  const [aberto, setAberto] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ texto: string; erro?: boolean; desfazer?: Excluida } | null>(null);
  // O que acabou de ser aprovado ou excluído some na hora, sem esperar a lista recarregar.
  const [feitos, setFeitos] = useState<string[]>([]);
  const [outrasAbertas, setOutrasAbertas] = useState(false);
  useEffect(() => { document.title = "Revisar e liberar · magnética.hub"; setOutrasAbertas(!!new URLSearchParams(window.location.search).get("aba")); }, []);
  const { dados, recarregar } = useDados(async () => {
    const [r, excluidas] = await Promise.all([buscarRevisar({ por }), buscarExcluidas().catch(() => [] as Excluida[])]);
    return { ...r, excluidas };
  }, [por]);
  if (!dados) return <Carregando />;

  const itens = dados.itens.filter((i) => !feitos.includes(i.chave));
  const nome = (id: string | null) => (id ? exibirLoja(dados.ativos.get(id) ?? "Loja") : "Para todas as lojas");
  const daLoja = itens.filter((i) => !loja || (i.portal ?? "todas") === loja);
  const prontos = daLoja.filter(podeAprovar).length;
  const lista = daLoja.filter((i) => ver === "tudo" || podeAprovar(i) === (ver === "pronto"));
  const lojas = [...new Set(itens.map((i) => i.portal))].sort((a, b) => (a == null ? 1 : b == null ? -1 : nome(a).localeCompare(nome(b))));
  const conta = (id: string | null) => itens.filter((i) => i.portal === id).length;

  const agir = async (chave: string, f: () => Promise<{ texto: string; desfazer?: Excluida }>) => {
    setAviso(null); setOcupado(chave);
    try { setAviso(await f()); setAberto(null); recarregar(); } catch (e) { setAviso({ texto: (e as Error).message, erro: true }); }
    setOcupado(null);
  };
  const editar = (i: ItemRevisar) => { if (i.painel) setAberto(aberto === i.chave ? null : i.chave); else if (i.destino && i.portal) abrirPortal(i.portal, i.destino); };
  const aprovar = async (i: ItemRevisar) => {
    if (i.painel === "plano") { setAberto(i.chave); return; }
    if (!(await confirmar(`Aprovar "${i.titulo}"${i.portal ? ` de ${nome(i.portal)}` : ""}? ${i.confirma ?? (i.portal ? "A loja passa a ver." : "Todas as lojas passam a ver.")}`, "Sim, aprovar"))) return;
    await agir(i.chave, async () => { await i.aprovar!(); setFeitos((f) => [...f, i.chave]); return { texto: `Aprovado ✓ ${i.titulo} · ${nome(i.portal)}` }; });
  };
  const excluir = async (i: ItemRevisar) => {
    if (!(await confirmar(`Excluir "${i.titulo}"${i.portal ? ` de ${nome(i.portal)}` : ""}? Sai das pendências e a loja não recebe. Dá para trazer de volta no fim desta tela.`, "Sim, excluir"))) return;
    await agir(i.chave, async () => {
      await excluirItem(i, por); setFeitos((f) => [...f, i.chave]);
      return { texto: `Excluído: ${i.titulo} · ${nome(i.portal)}`, desfazer: { chave: i.chave, portal_id: i.portal, tipo: i.tipo, titulo: i.titulo, por, em: "" } };
    });
  };
  const voltar = (x: Excluida) => agir(x.chave, async () => { await trazerDeVolta(x); setFeitos((f) => f.filter((k) => k !== x.chave)); return { texto: `Voltou para a lista: ${x.titulo}` }; });

  return (
    <>
      <Titulo titulo="Revisar e liberar" sub={aprova
        ? "Tudo o que espera você, por loja. Aprovar libera para a loja; Excluir tira da lista."
        : "Tudo o que espera a Camilla, por loja. Você vê e abre; quem aprova é a Camilla."} />
      <div className="linha mb" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <select aria-label="Loja" value={loja} style={{ width: "auto", margin: 0 }} onChange={(e) => setLoja(e.target.value)}>
          <option value="">Todas as lojas · {itens.length}</option>
          {lojas.map((id) => <option key={id ?? "todas"} value={id ?? "todas"}>{nome(id)} · {conta(id)}</option>)}
        </select>
        <div className="chips">
          {([["tudo", "Tudo", daLoja.length], ["pronto", "Pronto para aprovar", prontos], ["falta", "Falta completar", daLoja.length - prontos]] as const).map(([k, r, n]) => (
            <button key={k} type="button" className={`chip ${ver === k ? "escolhido" : ""}`} aria-pressed={ver === k} onClick={() => setVer(k)}>{r} · {n}</button>
          ))}
        </div>
      </div>
      {aviso && (
        <div className={`aviso mb${aviso.erro ? "" : " ok"}`} role="status">{aviso.texto}
          {aviso.desfazer && <> <button type="button" className="link-loja" onClick={() => voltar(aviso.desfazer!)}>Desfazer</button></>}
        </div>
      )}
      {!lista.length && <div className="card mudo mb">{ver === "falta" ? "Nada faltando completar." : "Nada esperando aprovação."}</div>}
      {lojas.filter((id) => lista.some((i) => i.portal === id)).map((id) => (
        <div key={id ?? "todas"} className="card mb" data-loja={id ?? "todas"}>
          <h3 style={{ margin: "0 0 6px" }}>{nome(id)}</h3>
          {lista.filter((i) => i.portal === id).sort((a, b) => Number(podeAprovar(b)) - Number(podeAprovar(a)) || b.idade.n - a.idade.n).map((i) => (
            <div key={i.chave} className="revisar-item" data-item={i.chave}>
              <div className="revisar-linha">
                <div style={{ minWidth: 0 }}>
                  <small className="mudo">{i.tipo}{i.quando ? <> · <span style={i.idade.estouro ? { color: "var(--status-urgente)" } : undefined}>{i.idade.texto}</span></> : null}</small>
                  <b style={{ display: "block", fontWeight: 600 }}>{i.titulo}</b>
                  {i.falta.length > 0 && <small style={{ display: "block" }}><b>Falta:</b> {i.falta.slice(0, 3).map((f) => f.replace(/\.$/, "")).join(" · ")}{i.falta.length > 3 ? ` · e mais ${i.falta.length - 3}` : ""}</small>}
                </div>
                <div className="revisar-botoes">
                  {i.href && !i.painel
                    ? <Link className="btn s peq" href={i.href}>{aprova ? "Editar" : "Abrir"}</Link>
                    : <button type="button" className="btn s peq" aria-expanded={i.painel ? aberto === i.chave : undefined} onClick={() => editar(i)}>{i.painel && aberto === i.chave ? "Fechar" : aprova ? "Editar" : "Abrir"}</button>}
                  {aprova && <>
                    {!(i.painel === "plano" && aberto === i.chave) && <button type="button" className="btn p peq" disabled={!podeAprovar(i) || ocupado === i.chave} title={podeAprovar(i) ? undefined : "Complete o que falta em Editar"} onClick={() => aprovar(i)}>Aprovar</button>}
                    <button type="button" className="btn s peq" disabled={ocupado === i.chave} onClick={() => excluir(i)}>Excluir</button>
                  </>}
                </div>
              </div>
              {aberto === i.chave && i.painel === "plano" && i.portal && (
                <div className="mt"><PlanoParaAprovar portalId={i.portal} loja={nome(i.portal)} aoMudar={(texto) => { setAviso({ texto }); if (texto.startsWith("Aprovado")) { setAberto(null); setFeitos((f) => [...f, i.chave]); } recarregar(); }} /></div>
              )}
              {aberto === i.chave && i.combinado && <EditarCombinado c={i.combinado} pode={aprova} aoSalvar={(v) => agir(i.chave, async () => { await salvarCombinado(i.combinado!.id, v); return { texto: "Combinado salvo ✓ Agora é só aprovar." }; })} />}
            </div>
          ))}
        </div>
      ))}
      {aprova && dados.outras.length > 0 && (
        <details className="card mb" open={outrasAbertas}>
          <summary style={{ cursor: "pointer" }}><b>Decisões e tarefas suas · {dados.outras.length}</b> <small className="mudo">(não são aprovação)</small></summary>
          {dados.outras.map((o) => (
            <div key={o.chave} className="revisar-item"><div className="revisar-linha">
              <div style={{ minWidth: 0 }}><small className="mudo">{nome(o.portal)} · {o.tipo}{o.atrasado ? " · atrasado" : ""}</small><b style={{ display: "block", fontWeight: 600 }}>{o.titulo}</b></div>
              <div className="revisar-botoes">
                {o.href && <Link className="btn s peq" href={o.href}>Abrir</Link>}
                {o.liberar && <button type="button" className="btn p peq" onClick={async () => { if (await confirmar(`${o.acao}: "${o.titulo}"?`, "Sim")) await agir(o.chave, async () => { await o.liberar!(); return { texto: `${o.acao} ✓` }; }); }}>{o.acao}</button>}
              </div>
            </div></div>
          ))}
        </details>
      )}
      {dados.excluidas.length > 0 && (
        <details className="card mb" data-excluidos>
          <summary style={{ cursor: "pointer" }}><b>Excluídos · {dados.excluidas.length}</b></summary>
          {dados.excluidas.map((x) => (
            <div key={x.chave} className="revisar-item"><div className="revisar-linha">
              <div style={{ minWidth: 0 }}><small className="mudo">{nome(x.portal_id)} · {x.tipo} · excluído por {x.por ?? "equipe"} em {dataCurta(x.em)}</small><b style={{ display: "block", fontWeight: 600 }}>{x.titulo}</b></div>
              {aprova && <div className="revisar-botoes"><button type="button" className="btn s peq" onClick={() => voltar(x)}>Trazer de volta</button></div>}
            </div></div>
          ))}
        </details>
      )}
    </>
  );
}

/** O combinado em rascunho, editado na própria linha: texto, quem faz, prazo e se impacta o resultado. */
function EditarCombinado({ c, pode, aoSalvar }: { c: CombinadoRasc; pode: boolean; aoSalvar: (v: CombinadoRasc) => void }) {
  const [v, setV] = useState(c);
  return (
    <div className="mt" data-editar-combinado>
      <textarea aria-label="Texto do combinado" rows={2} value={v.texto} onChange={(e) => setV({ ...v, texto: e.target.value })} />
      <div className="linha" style={{ gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
        <label className="ajuda">Quem faz<select value={v.quem} onChange={(e) => setV({ ...v, quem: e.target.value })}>{QUEM_OPCOES.map((q) => <option key={q.v} value={q.v}>{q.rotulo}</option>)}</select></label>
        <label className="ajuda">Prazo<input type="date" value={v.prazo ?? ""} onChange={(e) => setV({ ...v, prazo: e.target.value || null })} /></label>
        {v.quem === "loja" && <label className="ajuda">Impacta o resultado?<select value={v.impacta == null ? "" : v.impacta ? "sim" : "nao"} onChange={(e) => setV({ ...v, impacta: e.target.value ? e.target.value === "sim" : null })}>
          <option value="">Escolha</option><option value="sim">Sim, a Claudia acompanha</option><option value="nao">É rotina, o Hub lembra</option></select></label>}
        {v.quem === "camilla" && <label className="marcar"><input type="checkbox" checked={v.excecao_camilla} onChange={(e) => setV({ ...v, excecao_camilla: e.target.checked })} /><span>Sou eu mesma que faço</span></label>}
        {pode && <button type="button" className="btn p peq" onClick={() => aoSalvar(v)}>Salvar</button>}
      </div>
    </div>
  );
}
