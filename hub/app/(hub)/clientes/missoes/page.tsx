"use client";

import { confirmar } from "@/components/Confirmar";
import { SITE_HUB } from "@/lib/config";
import { useState } from "react";
import { Copiar } from "@/components/Copiar";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, useLojaFoco, usePortal } from "@/lib/hub";
import { dia } from "@/lib/formato";
import { somarDias } from "@/lib/acoes-mes";
import { preencher } from "@/lib/clientes";
import { buscarPessoas, quemVende, type Pessoa } from "@/lib/pessoas";
import { buscarMeuDia, placar, vendedoras } from "@/lib/meu-dia";
import { supabaseBrowser } from "@/lib/supabase/client";
import { buscarLeituraTime, buscarMensagens } from "@/lib/area-equipe";
import { conversaoDaLoja, missaoDaPessoa, primeiraSemana, sugerirMissao, type ResultadoVendedora, type Sugestao } from "@/lib/missoes-calculo";
import { FOCOS, buscarMissoes, excluirMissao, focoSugerido, mensagemGrupo, mensagemIndividual, salvarMissao, salvarMissaoIndividual, semanaAtual, tirarPessoa, voltarAoTime, type Missao, type MissaoPessoa } from "@/lib/missoes";
import { exibirLoja } from "@/lib/nome-loja";

const linkMissao = (token: string) => `${SITE_HUB}/analises/portal/missao/?t=${token}`;
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

type MissaoAnalise = { foco: string; criterio: string; mensagem: string; meta: number };
type DadosMissoes = { time: Pessoa[]; missoes: Missao[]; pessoas: MissaoPessoa[]; abaixo: number | null; daAnalise: MissaoAnalise | null;
  /** Mês até ontem, por vendedora: o que vendeu e a meta proporcional até aqui. */ ritmo: Record<string, { vendido: number; metaAteAqui: number | null }> };

/** Missão da semana de CRM: uma força de venda unificada, igual para o time todo, com o retorno de cada pessoa.
 *  Com mais de uma loja no portal, cada loja tem a sua missão, uma embaixo da outra. */
export default function Missoes() {
  const { portal } = usePortal();
  const [lojaFoco] = useLojaFoco();
  const { dados, recarregar } = useDados(async () => {
    const [p, ms, d, { data: lt }] = await Promise.all([buscarPessoas(portal.id, lojaFoco), buscarMissoes(portal.id), buscarMeuDia(portal.id).catch(() => null),
      supabaseBrowser().from("loja_leituras").select("publicada, rascunho").eq("portal_id", portal.id).eq("semana", semanaAtual()).maybeSingle()]);
    // A missão que a análise da semana sugeriu (só depois que a Camilla publicou a análise).
    const daAnalise = lt?.publicada ? ((lt.rascunho as { missao?: MissaoAnalise } | null)?.missao ?? null) : null;
    const ritmo = Object.fromEntries((d ? vendedoras(d, null) : []).map((v) => [v.id, { vendido: v.faturamento, metaAteAqui: v.meta ? v.faturamento + (v.faltaRitmo ?? 0) : null }]));
    return { time: quemVende(p.pessoas.filter((x) => x.ativo)), ...ms, abaixo: d ? placar(d).abaixo : null, daAnalise, ritmo } as DadosMissoes;
  }, [portal.id, lojaFoco]);
  if (!dados) return <Carregando />;
  const lojas = portal.lojas ?? [];
  const varias = lojas.length > 1;
  // Loja em foco (seletor no topo): só a missão dela; com as lojas juntas, as duas.
  return (
    <>
      <Titulo titulo="Missão da semana" sub="A missão nasce do resultado: você vê os números de cada vendedora, o Hub sugere a missão com o motivo e você decide se é uma missão para o time todo ou uma por vendedora. Cada pessoa vê a missão dela no aplicativo e marca o que mandou, quem respondeu e quem comprou." />
      {(varias ? (lojaFoco ? [lojaFoco] : lojas) : [""]).map((l) => (
        <section key={l || "unica"} aria-label={l || "Missão da semana"}>
          {varias && <div className="secao">{l}</div>}
          <BlocoMissao loja={l} dados={dados} recarregar={recarregar} />
        </section>
      ))}
    </>
  );
}

type Editor = { foco: string; criterio: string; mensagem: string; meta: number; obs: string; produto: string; presente?: string;
  /** Missão individual: de quem é. Sem pessoa = a do time. */ pessoa?: { id: string; nome: string } | null;
  motivo?: string; indicador?: string; origem?: string };
const nomeFoco = (id: string | null | undefined) => FOCOS.find((f) => f.id === id)?.nome ?? id ?? "";

function BlocoMissao({ loja, dados: tudo, recarregar }: { loja: string; dados: DadosMissoes; recarregar: () => void }) {
  const { portal } = usePortal();
  const semana = semanaAtual();
  // Só o time e as missões desta loja (quem não tem loja marcada ajuda as duas).
  const dados = { ...tudo, time: loja ? tudo.time.filter((p) => !p.loja || p.loja === loja) : tudo.time, missoes: tudo.missoes.filter((m) => (m.loja ?? "") === loja) };
  const [ed, setEd] = useState<Editor | null>(null);
  const [erro, setErro] = useState("");
  const doTime = dados.missoes.find((m) => m.semana === semana && !m.pessoa_id) ?? null;
  const individuais = dados.missoes.filter((m) => m.semana === semana && m.pessoa_id);
  const [modo, setModo] = useState<"time" | "vendedora">(individuais.length ? "vendedora" : "time");
  // O foco não é automático: a ideia do Hub aparece como sugestão para a gestora decidir.
  const sugestao = focoSugerido(dados.abaixo);
  // A mensagem da missão que a loja ajustou na Área da equipe (Mensagens prontas), se houver.
  const { dados: msgLoja } = useDados(() => buscarMensagens(portal.id).then((l) => l.find((x) => x.tipo === "missao_semana")?.texto ?? null), [portal.id]);
  // A missão nasce do resultado: os números de cada vendedora na semana que passou.
  const { dados: leitura } = useDados(() => buscarLeituraTime(portal.id, somarDias(semana, -7), somarDias(semana, -1), loja).catch(() => []), [portal.id, semana, loja]);
  const linhas = (m: Missao) => dados.pessoas.filter((p) => p.missao_id === m.id);
  const resultados: ResultadoVendedora[] = dados.time.map((p) => {
    const l = (leitura ?? []).find((x) => x.id === p.id);
    const r = dados.ritmo[p.id];
    return { id: p.id, nome: p.nome, atendimentos: l?.funil.atendimentos ?? 0, vendas: l?.funil.vendas ?? 0, conversao: l?.funil.conversao ?? null,
      posvendaPara: l?.mensagens?.pos_venda?.para_chamar ?? 0, posvendaFeitas: l?.mensagens?.pos_venda?.chamadas ?? 0, vendido: r?.vendido ?? 0, metaAteAqui: r?.metaAteAqui ?? null };
  });
  const convLoja = conversaoDaLoja(resultados);
  const sugestoes: Record<string, Sugestao> = Object.fromEntries(resultados.map((r) => [r.id, sugerirMissao(r, convLoja, primeiraSemana(semana))]));
  const abrirIndividual = (p: { id: string; nome: string }, foco: string | null, s?: Sugestao) => {
    const f = FOCOS.find((x) => x.id === foco);
    const atual = individuais.find((m) => m.pessoa_id === p.id);
    setEd(atual && !foco
      ? { foco: atual.foco, criterio: atual.criterio, mensagem: atual.mensagem, meta: atual.meta, obs: atual.obs, produto: "", pessoa: p, motivo: atual.motivo, indicador: atual.indicador, origem: atual.origem }
      : { foco: f?.id ?? "", criterio: f?.criterio ?? "", mensagem: f?.mensagem ?? "", meta: doTime?.meta ?? 20, obs: "", produto: "", pessoa: p,
          motivo: s?.motivo ?? "", indicador: s?.indicador ?? "", origem: s ? "sugestao" : "gestora" });
    setTimeout(() => document.getElementById(`editor-${loja || "unica"}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
  };
  const salvarEd = async () => {
    if (!ed) return;
    setErro("");
    try {
      const campos = { semana, loja, foco: ed.foco, criterio: ed.criterio, mensagem: ed.mensagem.replace(/\{produto\}/g, ed.produto || "as novidades").replace(/\{presente\}/g, ed.presente || "um presente especial"),
        meta: ed.meta, obs: ed.obs, motivo: ed.motivo ?? "", indicador: ed.indicador ?? "", origem: ed.origem ?? "gestora" };
      if (ed.pessoa) await salvarMissaoIndividual(portal.id, campos, ed.pessoa);
      else await salvarMissao(portal.id, campos, dados.time.filter((p) => !individuais.some((m) => m.pessoa_id === p.id)).map((p) => ({ id: p.id, nome: p.nome })));
      setEd(null); recarregar();
    } catch (e) { setErro((e as Error).message); }
  };
  const voltar = async (m: Missao, nome: string) => {
    if (!(await confirmar(`${nome} volta para a missão do time? O que ela já marcou nesta semana vai junto.`))) return;
    try { await voltarAoTime(m); recarregar(); } catch (e) { setErro((e as Error).message); }
  };
  const nomeDe = (id: string | null | undefined) => dados.time.find((p) => p.id === id)?.nome ?? dados.pessoas.find((p) => p.pessoa_id === id)?.pessoa_nome ?? "";
  const semanas = [...new Set(dados.missoes.map((m) => m.semana))].sort().reverse();

  return (
    <>
      {/* 1) O resultado de cada vendedora e a sugestão do Hub, com o motivo. A gestão decide. */}
      <div className="card mb">
        <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
          <h3 style={{ margin: 0 }}>O resultado da semana que passou{loja ? ` · ${exibirLoja(loja)}` : ""}</h3>
          <div className="chips" role="group" aria-label="Como passar a missão">
            <button type="button" className={`chip${modo === "time" ? " escolhido" : ""}`} aria-pressed={modo === "time"} onClick={() => setModo("time")}>Uma missão para o time todo</button>
            <button type="button" className={`chip${modo === "vendedora" ? " escolhido" : ""}`} aria-pressed={modo === "vendedora"} onClick={() => setModo("vendedora")}>Uma missão por vendedora</button>
          </div>
        </div>
        <p className="ajuda" style={{ margin: "4px 0 8px" }}>A missão nasce daqui: os números de cada pessoa na Lista da vez, no pós-venda e na meta do mês. O Hub sugere, com o motivo; quem decide é você.{convLoja != null ? ` Conversão da loja na semana: ${convLoja}%.` : ""}</p>
        {!dados.time.length ? <p className="mudo">Cadastre a equipe{loja ? ` da ${exibirLoja(loja)}` : ""} em Pessoas (com a função de venda e a loja) para passar a missão.</p> : (
          <div className="tabela-wrap"><table className="tabela">
            <thead><tr><th>Pessoa</th><th>Atendimentos</th><th>Pós-venda</th><th>Mês</th><th>Missão desta semana</th>{modo === "vendedora" && <th>Sugestão do Hub</th>}</tr></thead>
            <tbody>{resultados.map((r) => {
              const sug = sugestoes[r.id];
              const atual = missaoDaPessoa(r.id, dados.missoes, semana, loja);
              const ind = atual?.pessoa_id ? atual : null;
              return (
                <tr key={r.id}>
                  <td><b>{r.nome.split(" ")[0]}</b></td>
                  <td>{r.atendimentos ? `${r.atendimentos} · ${r.conversao ?? 0}% vendeu` : "—"}</td>
                  <td>{r.posvendaPara ? `${r.posvendaFeitas} de ${r.posvendaPara}` : "—"}</td>
                  <td>{r.metaAteAqui ? `${Math.round((100 * r.vendido) / r.metaAteAqui)}% da meta até aqui` : "—"}</td>
                  <td>{ind ? <><span className="selo andamento">Só dela</span> {nomeFoco(ind.foco)}</> : atual ? <>Do time · {nomeFoco(atual.foco)}</> : <span className="mudo">ainda sem missão</span>}</td>
                  {modo === "vendedora" && (
                    <td style={{ minWidth: 260 }}>
                      <b>{sug.foco ? nomeFoco(sug.foco) : "A missão do time"}</b><br /><small className="mudo">{sug.motivo}</small>
                      <div className="linha mt" style={{ gap: 6, flexWrap: "wrap" }}>
                        {sug.foco && !ind && <button type="button" className="btn p peq" onClick={() => abrirIndividual({ id: r.id, nome: r.nome }, sug.foco, sug)}>Passar esta missão</button>}
                        {ind ? <>
                          <button type="button" className="btn s peq" onClick={() => abrirIndividual({ id: r.id, nome: r.nome }, null)}>Editar a dela</button>
                          <button type="button" className="btn s peq" onClick={() => voltar(ind, r.nome.split(" ")[0])}>Voltar para a do time</button>
                        </> : <button type="button" className="btn s peq" onClick={() => abrirIndividual({ id: r.id, nome: r.nome }, "", undefined)}>Escrever outra</button>}
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
        {modo === "time" && individuais.length > 0 && (
          <div className="aviso mt">
            {individuais.length === 1 ? "Uma pessoa tem" : `${individuais.length} pessoas têm`} missão só dela nesta semana. Para todo mundo ficar com a do time:{" "}
            <button type="button" className="link-loja" onClick={async () => {
              if (!(await confirmar("Todas as missões individuais desta semana voltam para a missão do time? O que cada uma já marcou vai junto."))) return;
              try { for (const m of individuais) await voltarAoTime(m); recarregar(); } catch (e) { setErro((e as Error).message); }
            }}>Todas voltam para a do time</button>
          </div>
        )}
      </div>

      {ed && (
        <div className="card mb" id={`editor-${loja || "unica"}`}>
          <h3 style={{ marginTop: 0 }}>{ed.pessoa ? `Missão só da ${ed.pessoa.nome.split(" ")[0]} · semana de ${dia(semana)}` : doTime ? "Editar a missão do time desta semana" : `Missão do time · semana de ${dia(semana)}`}</h3>
          {ed.pessoa ? (
            <label className="ajuda" style={{ display: "block" }}>Por que esta missão (ela lê no aplicativo; fale com ela, na segunda pessoa)<textarea rows={2} value={ed.motivo ?? ""} onChange={(e) => setEd({ ...ed, motivo: e.target.value })} /></label>
          ) : dados.daAnalise
            ? <p className="ajuda" style={{ marginTop: 0 }}><span className="selo andamento">Sugestão da Leitura da semana</span> <b>{nomeFoco(dados.daAnalise.foco)}</b>. <button type="button" className="link-loja" onClick={() => setEd({ ...ed, foco: dados.daAnalise!.foco, criterio: dados.daAnalise!.criterio, mensagem: dados.daAnalise!.mensagem, meta: dados.daAnalise!.meta || ed.meta, origem: "leitura" })}>Usar a missão da Leitura</button></p>
            : <p className="ajuda" style={{ marginTop: 0 }}>Ideia do Hub, só uma sugestão (quem decide é você): <b>{nomeFoco(sugestao.foco)}</b>. {sugestao.porque}</p>}
          <div className="chips mb">
            {FOCOS.map((f) => <button key={f.id} type="button" className={`chip${ed.foco === f.id ? " escolhido" : ""}`} onClick={() => setEd({ ...ed, foco: f.id, criterio: f.criterio, mensagem: f.mensagem })}>{f.nome}</button>)}
            {msgLoja && <button type="button" className="chip" onClick={() => setEd({ ...ed, mensagem: msgLoja.replace(/\{loja\}/g, loja || exibirLoja(portal.loja)) })}>Usar a mensagem da loja</button>}
          </div>
          {ed.mensagem.includes("{presente}") && <label className="ajuda" style={{ display: "block" }}>Qual é o presente do aniversário (vale o mês inteiro)<input type="text" value={ed.presente ?? ""} placeholder="Ex.: 15% de desconto em uma compra / um brinde" onChange={(e) => setEd({ ...ed, presente: e.target.value })} /></label>}
          {ed.mensagem.includes("{produto}") && <label className="ajuda" style={{ display: "block" }}>Qual coleção, linha ou produto<input type="text" value={ed.produto} placeholder="Ex.: a coleção de verão / os vestidos de festa" onChange={(e) => setEd({ ...ed, produto: e.target.value })} /></label>}
          <label className="ajuda" style={{ display: "block" }}>Quem chamar{ed.foco === "retomar" ? " (a lista dos atendimentos sem venda vem pronta na missão dela)" : " (o time puxa no sistema)"}<input type="text" value={ed.criterio} onChange={(e) => setEd({ ...ed, criterio: e.target.value })} /></label>
          <label className="ajuda" style={{ display: "block" }}>O modelo da mensagem ({"{nome}"} = cliente, {"{consultora}"} = quem manda; "---" separa mensagens de momentos diferentes)<textarea rows={ed.mensagem.includes("---") ? 9 : 3} value={ed.mensagem} onChange={(e) => setEd({ ...ed, mensagem: e.target.value })} /></label>
          <div className="grade g2" style={{ gap: "0 10px" }}>
            <label className="ajuda" style={{ display: "block" }}>Meta de mensagens {ed.pessoa ? "dela" : "por pessoa"} na semana<input type="number" min={1} max={200} value={ed.meta} onChange={(e) => setEd({ ...ed, meta: Math.max(1, Number(e.target.value) || 1) })} /></label>
            <label className="ajuda" style={{ display: "block" }}>Recado (opcional)<input type="text" value={ed.obs} placeholder="Ex.: quem fechar mais vendas ganha folga no sábado" onChange={(e) => setEd({ ...ed, obs: e.target.value })} /></label>
          </div>
          {ed.mensagem && ed.mensagem.split("\n---\n").map((bloco, i) => (
            <p key={i} className="ajuda" style={{ whiteSpace: "pre-wrap" }}>{i === 0 ? "Como fica: " : ""}“{preencher(bloco.replace(/\{produto\}/g, ed.produto || "[coleção ou linha]").replace(/\{presente\}/g, ed.presente || "[o presente]"), { nome: "Helena", loja: loja || portal.loja, consultora: ed.pessoa?.nome.split(" ")[0] ?? dados.time[0]?.nome ?? "Larissa" })}”</p>
          ))}
          <div className="linha" style={{ gap: 8 }}>
            <button type="button" className="btn p" disabled={!dados.time.length || !ed.foco} onClick={salvarEd}>
              {ed.pessoa ? `Passar a missão para a ${ed.pessoa.nome.split(" ")[0]}` : doTime ? "Salvar" : `Lançar para o time (${dados.time.filter((p) => !individuais.some((m) => m.pessoa_id === p.id)).length})`}</button>
            <button type="button" className="btn s" onClick={() => setEd(null)}>Cancelar</button>
          </div>
          {erro && <div className="aviso mt">{erro}</div>}
        </div>
      )}
      {!ed && erro && <div className="aviso mb">{erro}</div>}

      {semanas.map((sem) => {
        const atual = sem === semana;
        const m = dados.missoes.find((x) => x.semana === sem && !x.pessoa_id);
        const inds = dados.missoes.filter((x) => x.semana === sem && x.pessoa_id);
        return (
          <div key={sem}>
            {m && (() => {
              const ls = linhas(m);
              const tot = ls.reduce((a, p) => ({ e: a.e + p.enviadas, r: a.r + p.respostas, v: a.v + p.vendas }), { e: 0, r: 0, v: 0 });
              return (
                <div className="card card-borda mb" style={{ ["--c" as string]: atual ? "var(--orange)" : "var(--line)" }}>
                  <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
                    <span><small className="rotulo-pequeno">Missão do time</small>{m.origem === "leitura" && <> <span className="selo andamento">vinda da Leitura da semana</span></>}<br />
                      <b style={{ fontSize: "var(--fs-texto)" }}>{nomeFoco(m.foco)}</b> <small className="mudo">· semana de {dia(m.semana)} a {dia(somarDias(m.semana, 5))}</small>
                      <br /><small className="mudo">{m.criterio} · meta {m.meta} por pessoa</small></span>
                    <span className="linha" style={{ gap: 8, flexWrap: "wrap" }}>
                      {atual && <a className="btn p peq" href={`https://wa.me/?text=${encodeURIComponent(mensagemGrupo(m, ls, linkMissao))}`} target="_blank" rel="noopener">Mandar no grupo do time</a>}
                      {atual && <button type="button" className="btn s peq" onClick={() => setEd({ foco: m.foco, criterio: m.criterio, mensagem: m.mensagem, meta: m.meta, obs: m.obs, produto: "", origem: m.origem })}>Editar</button>}
                      <button type="button" className="link-loja" style={{ color: "var(--red)" }} onClick={async () => { if ((await confirmar("Excluir a missão do time e os números dela? As missões individuais continuam."))) { await excluirMissao(m.id); recarregar(); } }}>Excluir</button>
                    </span>
                  </div>
                  <div className="grade g4 mt">
                    <div className="kpi"><small>Mensagens</small><b style={{ fontSize: "var(--fs-numero-p)" }}>{tot.e} / {m.meta * ls.length}</b></div>
                    <div className="kpi"><small>Responderam</small><b style={{ fontSize: "var(--fs-numero-p)" }}>{tot.r}</b><small className="mudo">{pct(tot.r, tot.e)} das mensagens</small></div>
                    <div className="kpi"><small>Compraram</small><b style={{ fontSize: "var(--fs-numero-p)" }}>{tot.v}</b><small className="mudo">{pct(tot.v, tot.e)} das mensagens</small></div>
                    <div className="kpi"><small>Time na meta</small><b style={{ fontSize: "var(--fs-numero-p)" }}>{ls.filter((p) => p.enviadas >= m.meta).length} / {ls.length}</b></div>
                  </div>
                  <div className="tabela-wrap mt"><table className="tabela">
                    <thead><tr><th>Pessoa</th><th>Mandou</th><th>Responderam</th><th>Compraram</th><th>Retorno</th><th /></tr></thead>
                    <tbody>{ls.map((p) => (
                      <tr key={p.id}>
                        <td><b>{p.pessoa_nome.split(" ")[0]}</b></td>
                        <td style={{ color: p.enviadas < m.meta ? "var(--red)" : undefined }}>{p.enviadas} / {m.meta}</td>
                        <td>{p.respostas}</td><td>{p.vendas}</td><td>{pct(p.vendas, p.enviadas)}</td>
                        <td>{atual && <span className="linha" style={{ gap: 8 }}><Copiar texto={linkMissao(p.token)} rotulo="Link" /><button type="button" className="link-loja" style={{ color: "var(--red)" }} onClick={async () => { if ((await confirmar(`Tirar ${p.pessoa_nome.split(" ")[0]} desta missão?`))) { await tirarPessoa(p.id); recarregar(); } }}>Tirar</button></span>}</td>
                      </tr>
                    ))}</tbody>
                  </table></div>
                  {atual && <p className="ajuda" style={{ marginBottom: 0 }}>Na reunião semanal: quem bateu a meta e teve mais retorno conta para o time como fez. Quem ficou abaixo, conversa no particular (o que atrapalhou e o combinado da próxima semana).</p>}
                </div>
              );
            })()}
            {inds.map((mi) => {
              const p = linhas(mi)[0];
              const nome = (p?.pessoa_nome || nomeDe(mi.pessoa_id)).split(" ")[0];
              return (
                <div key={mi.id} className="card card-borda mb missao-individual" style={{ ["--c" as string]: atual ? "var(--purple)" : "var(--line)" }}>
                  <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
                    <span><small className="rotulo-pequeno">Missão só da {nome}</small><br />
                      <b style={{ fontSize: "var(--fs-texto)" }}>{nomeFoco(mi.foco)}</b> <small className="mudo">· semana de {dia(mi.semana)} a {dia(somarDias(mi.semana, 5))} · meta {mi.meta}</small>
                      {mi.motivo && <><br /><small>{mi.motivo}</small></>}</span>
                    <span className="linha" style={{ gap: 8, flexWrap: "wrap" }}>
                      {atual && p && <a className="btn p peq" href={`https://wa.me/?text=${encodeURIComponent(mensagemIndividual(mi, p, linkMissao))}`} target="_blank" rel="noopener">Mandar para a {nome} no WhatsApp</a>}
                      {atual && <button type="button" className="btn s peq" onClick={() => abrirIndividual({ id: mi.pessoa_id!, nome: p?.pessoa_nome || nomeDe(mi.pessoa_id) }, null)}>Editar</button>}
                      {atual && <button type="button" className="btn s peq" onClick={() => voltar(mi, nome)}>Voltar para a do time</button>}
                      <button type="button" className="link-loja" style={{ color: "var(--red)" }} onClick={async () => { if ((await confirmar(`Excluir a missão da ${nome} e os números dela?`))) { await excluirMissao(mi.id); recarregar(); } }}>Excluir</button>
                    </span>
                  </div>
                  {p && <p className="mudo" style={{ margin: "8px 0 0" }}>Mandou {p.enviadas} de {mi.meta} · responderam {p.respostas} · compraram {p.vendas}{atual ? <> · <Copiar texto={linkMissao(p.token)} rotulo="Link dela" /></> : null}</p>}
                </div>
              );
            })}
          </div>
        );
      })}
      {!doTime && !ed && (
        <div className="card">
          <p className="mudo" style={{ marginTop: 0 }}>Ainda não tem missão do time nesta semana{loja ? ` na ${exibirLoja(loja)}` : ""}.</p>
          {dados.daAnalise && (
            <div className="aviso ok mb">
              <span className="selo andamento">Sugestão da Leitura da semana</span>
              <b style={{ display: "block", marginTop: 4 }}>A missão do time: {nomeFoco(dados.daAnalise.foco)}</b>
              <div style={{ marginTop: 4 }}>Quem chamar: {dados.daAnalise.criterio}</div>
              <div style={{ marginTop: 4, whiteSpace: "pre-wrap" }}>Mensagem: {dados.daAnalise.mensagem}</div>
              <div style={{ marginTop: 4 }}>Meta: {dados.daAnalise.meta} por pessoa</div>
              <button type="button" className="btn p peq mt" onClick={() => setEd({ foco: dados.daAnalise!.foco, criterio: dados.daAnalise!.criterio, mensagem: dados.daAnalise!.mensagem, meta: dados.daAnalise!.meta || 20, obs: "", produto: "", origem: "leitura" })}>Confirmar ou ajustar a missão da Leitura</button>
            </div>
          )}
          <button type="button" className={`btn ${dados.daAnalise ? "s" : "p"}`} onClick={() => setEd({ foco: "", criterio: "", mensagem: "", meta: 20, obs: "", produto: "" })}>{dados.daAnalise ? "Montar outra missão do time" : "Montar a missão do time desta semana"}</button>
        </div>
      )}
    </>
  );
}
