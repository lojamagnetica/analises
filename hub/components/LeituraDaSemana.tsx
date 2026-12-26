"use client";

import { confirmar } from "@/components/Confirmar";
import Link from "next/link";
import { FOCOS } from "@/lib/missoes";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useState } from "react";
import { BASE } from "@/lib/config";
import { Icone } from "@/components/Icone";
import { estiloCapa } from "@/lib/capa";
import { Carregando, useDados, useLojaFoco, usePortal } from "@/lib/hub";
import { dia, hoje, moeda } from "@/lib/formato";
import { listarEnvios, RELATORIOS_SEMANA, semanaAtual } from "@/lib/rotina";
import { buscarFontes, esperaRelatorio } from "@/lib/fontes";
import {
  buscarLeitura, buscarLeiturasAnteriores, corteDaLeitura, buscarNumerosSemana, caixaDaSemana, salvarNumerosSemana, semanaPassada, despublicar, encaminharLeitura, excluirLeitura, marcarAcao, montarRascunho, numerosDaLoja, publicarLeitura, type NumerosLeitura, responderPergunta, semanaDe, type Leitura, type Missao,
} from "@/lib/leitura";
import { exibirLoja } from "@/lib/nome-loja";

const DIAS = ["seg", "ter", "qua", "qui", "sex", "sáb"];

/** Para a loja que não lança o caixa no Hub: os números da semana passada, num card só. */
function NumerosDaSemana() {
  const { portal } = usePortal();
  const semana = semanaPassada();
  const { dados: carregado, recarregar } = useDados(async () => ({ n: await buscarNumerosSemana(portal.id, semana) }), [portal.id, semana]);
  const [r, setR] = useState<{ faturamento: string; vendas: string; pecas: string; obs: string } | null>(null);
  const [erro, setErro] = useState("");
  if (!carregado) return null;
  const dados = carregado.n;
  if (dados && !r) {
    return (
      <div className="card mt linha entre" style={{ gap: 10, flexWrap: "wrap" }}>
        <span><b>Números da semana de {dia(semana)} enviados</b> <span className="mudo">· {moeda(Number(dados.faturamento))} em {dados.vendas} vendas</span></span>
        <button type="button" className="link-loja" onClick={() => setR({ faturamento: String(dados.faturamento), vendas: String(dados.vendas), pecas: String(dados.pecas), obs: dados.obs })}>Editar</button>
      </div>
    );
  }
  const f = r ?? { faturamento: "", vendas: "", pecas: "", obs: "" };
  const num = (t: string) => Number(t.replace(/\./g, "").replace(",", ".")) || 0;
  return (
    <div className="card card-borda mt" style={{ ["--c" as string]: "var(--red)" }}>
      <b>Os números da semana de {dia(semana)}</b>
      <p className="ajuda" style={{ margin: "2px 0 8px" }}>A Leitura da semana sai na segunda de manhã para as lojas que mandaram os números até sábado. Pegue no seu sistema e mande aqui: leva 1 minuto.</p>
      <div className="grade g3" style={{ gap: "0 10px" }}>
        <label className="ajuda" style={{ display: "block" }}>Quanto vendeu (R$)<input type="text" inputMode="decimal" value={f.faturamento} onChange={(e) => setR({ ...f, faturamento: e.target.value })} /></label>
        <label className="ajuda" style={{ display: "block" }}>Quantas vendas<input type="text" inputMode="numeric" value={f.vendas} onChange={(e) => setR({ ...f, vendas: e.target.value })} /></label>
        <label className="ajuda" style={{ display: "block" }}>Quantas peças<input type="text" inputMode="numeric" value={f.pecas} onChange={(e) => setR({ ...f, pecas: e.target.value })} /></label>
      </div>
      <label className="ajuda" style={{ display: "block" }}>Como foi a semana? (opcional)<textarea rows={2} value={f.obs} onChange={(e) => setR({ ...f, obs: e.target.value })} /></label>
      {erro && <div className="aviso mb">{erro}</div>}
      <button type="button" className="btn p peq" disabled={!num(f.faturamento)} onClick={async () => {
        setErro("");
        try { await salvarNumerosSemana({ portal_id: portal.id, semana, faturamento: num(f.faturamento), vendas: Math.round(num(f.vendas)), pecas: Math.round(num(f.pecas)), obs: f.obs.trim() }); setR(null); recarregar(); }
        catch (e) { setErro((e as Error).message); }
      }}>Enviar os números</button>
    </div>
  );
}

/** O caixa da semana no Início da loja: sem número lançado, não tem leitura na segunda.
 *  Loja sem a Gestão no menu (usa o próprio sistema): manda os números da semana num card só. */
export function CaixaDaSemana() {
  const { portal, soCaixa, lojaTravada } = usePortal();
  // Com uma loja escolhida no topo, o caixa da semana é só dela; "As duas lojas" mostra as duas juntas.
  const [lojaFoco] = useLojaFoco();
  const daLoja = lojaTravada || lojaFoco;
  const semGestao = (portal.menu_oculto ?? []).includes("gestao");
  const { dados: tudo } = useDados(async () => {
    if (semGestao) return null;
    // Os relatórios da semana (estoque e crediário), de qualquer loja do portal.
    const lojas = daLoja ? [daLoja] : portal.lojas?.length > 1 ? portal.lojas : [""];
    const [fontes, dias, anterior, lida, ...envios] = await Promise.all([buscarFontes(portal.id).catch(() => null), caixaDaSemana(portal.id, undefined, daLoja), caixaDaSemana(portal.id, semanaPassada(), daLoja), buscarLeitura(portal.id, false).catch(() => null),
      ...lojas.map((l) => listarEnvios(portal.id, l, semanaAtual()).catch(() => []))]);
    return { fontes, dias, anterior, publicadaEm: lida?.leitura?.tipo === "aviso" ? null : lida?.leitura?.publicada_em ?? lida?.leitura?.updated_at ?? null, slots: new Set(envios.flat().map((e) => e.slot)) };
  }, [portal.id, semGestao, daLoja]);
  if (semGestao) return <NumerosDaSemana />;
  if (!tudo) return null;
  const dados = tudo.dias;
  const faltam = dados.filter((d) => d.passou && !d.lancado && !d.feriado).length;
  const comErro = dados.filter((d) => d.problemas.length);
  // Só os relatórios que o mapa de fontes diz que a loja tem.
  const relSemana = RELATORIOS_SEMANA.filter((r) => esperaRelatorio(tudo.fontes as Parameters<typeof esperaRelatorio>[0], r.chave));
  const relFaltam = relSemana.filter((r) => !tudo.slots.has(r.chave));
  // Sexta e sábado: a semana fecha no sábado; depois disso a análise só vem na semana seguinte.
  const dow = new Date(`${hoje()}T12:00:00Z`).getUTCDay();
  // Caixa da semana enviado: todo dia de loja lançado (até sábado) e sem número para corrigir.
  const completo = (lista: typeof dados) => lista.every((d) => d.feriado || d.lancado) && !lista.some((d) => d.problemas.length);
  // Sexta a domingo: fala da semana que está fechando. Segunda a quinta: da semana passada (a análise sai na segunda).
  const fimDeSemana = dow === 5 || dow === 6 || dow === 0;
  const semanaFalada = fimDeSemana ? tudo.dias : tudo.anterior;
  const enviado = fimDeSemana ? dow !== 5 && completo(tudo.dias) : completo(tudo.anterior);
  // A análise conta como liberada quando a Camilla publica a leitura depois da sexta da semana falada.
  const sexta = semanaFalada[4]?.dia ?? "";
  const liberada = !!tudo.publicadaEm && tudo.publicadaEm.slice(0, 10) >= sexta;
  // Alertas preventivos (padrão novo): quinta lembra, sexta reforça, sábado avisa que sem o envio a Leitura não sai.
  const fecha = (dow === 4 || dow === 5 || dow === 6) && (dow === 4 || !enviado) && (faltam > 0 || comErro.length > 0 || relFaltam.length > 0 || (dow === 6 && !dados[5]?.lancado && !dados[5]?.feriado));
  const oQueFalta = [faltam ? `o caixa de ${faltam === 1 ? "1 dia" : `${faltam} dias`}` : "", comErro.length ? `corrigir ${comErro.length === 1 ? "1 dia" : `${comErro.length} dias`} do caixa` : "",
    ...relFaltam.map((r) => `o relatório: ${r.titulo.toLowerCase()}`), dow === 6 && !dados[5]?.lancado && !dados[5]?.feriado ? "o caixa de hoje" : ""].filter(Boolean).join("; ");
  return (
    <div className={`card mt card-borda`} style={{ ["--c" as string]: faltam || fecha || comErro.length ? "var(--red)" : "var(--feito)" }}>
      {fecha ? (
        <p role="alert" style={{ margin: "0 0 10px", fontWeight: 700 }}>
          {dow === 4 ? `Lembrete da sua Leitura da semana: ainda falta ${oQueFalta}. Mandando até sábado, a sua Leitura sai na segunda.`
            : dow === 5 ? `Faltam 2 dias para fechar a semana: ainda falta ${oQueFalta}. Sem o caixa completo até sábado, não tem Leitura na segunda.`
            : `Hoje é o último dia: ainda falta ${oQueFalta}. Sem o caixa completo até hoje, a sua Leitura da semana não sai na segunda.`}
        </p>
      ) : liberada ? (
        <p className="linha entre" style={{ margin: "0 0 10px", fontWeight: 700, gap: 8, flexWrap: "wrap" }}>
          <span>A sua Leitura da semana saiu.</span>
          <Link className="btn p peq" href="/leitura">Ver a Leitura</Link>
        </p>
      ) : enviado && (
        <p style={{ margin: "0 0 10px", fontWeight: 700 }}>
          Parabéns, você mandou o caixa da semana{fimDeSemana ? "" : " passada"}! A sua Leitura sai na segunda de manhã.
        </p>
      )}
      <div className="linha entre" style={{ gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <div>
          <b>Caixa desta semana</b>
          <div className="linha" style={{ gap: 6, marginTop: 6 }}>
            {dados.map((d, i) => (
              <span key={d.dia} title={d.feriado ? `${dia(d.dia)} · ${d.feriado} (não precisa lançar)` : d.soArquivo ? `${dia(d.dia)} · arquivo enviado, aguardando lançar: os números ainda não entraram no Hub` : dia(d.dia)} style={{ textAlign: "center", fontSize: "var(--fs-legenda)", width: 34 }}>
                <span style={{ display: "block", width: 22, height: 22, margin: "0 auto 2px", borderRadius: 11, lineHeight: "22px", fontSize: "var(--fs-legenda)",
                  background: d.problemas.length ? "var(--orange)" : d.lancado ? "var(--feito)" : d.feriado ? "var(--soft)" : d.passou ? "var(--red)" : "var(--soft)", color: d.lancado || (d.passou && !d.feriado) ? "var(--sobre-acento)" : "var(--text)", border: d.hoje ? "2px solid var(--ink)" : "none" }}>
                  {d.problemas.length ? "?" : d.soArquivo ? <Icone nome="clip" tamanho={12} /> : d.lancado ? "✓" : d.feriado ? "F" : d.passou ? "!" : ""}
                </span>{DIAS[i]}
              </span>
            ))}
          </div>
        </div>
        <Link className={`btn ${faltam ? "p" : "s"} peq`} href={portal.venda_diaria ? "/gestao/vendas" : "/gestao/caixa"}>{portal.venda_diaria ? "Registrar venda" : faltam ? `Lançar ${faltam === 1 ? "o dia que falta" : `os ${faltam} dias que faltam`}` : "Lançar o caixa de hoje"}</Link>
      </div>
      {comErro.length > 0 && (
        <div className="aviso mt" role="alert" style={{ fontWeight: 600 }}>
          Caixa com número para corrigir:
          <ul style={{ margin: "4px 0 6px", paddingLeft: 18, fontWeight: 400 }}>
            {comErro.map((d) => <li key={d.dia}><b>{dia(d.dia)}</b>: {d.problemas.join("; ")}</li>)}
          </ul>
          <Link className="btn p peq" href="/gestao/caixa">Corrigir agora</Link>
        </div>
      )}
      <div className="linha" style={{ gap: 8, flexWrap: "wrap", marginTop: 10, alignItems: "center" }}>
        <small className="mudo">Relatórios da semana:</small>
        {relSemana.map((r) => (
          <span key={r.chave} className={`selo ${tudo.slots.has(r.chave) ? "feito" : "espera"}`}>{tudo.slots.has(r.chave) ? "✓" : "falta"} {r.titulo}</span>
        ))}
        {relFaltam.length > 0 && <Link className="btn s peq" href="/gestao/semana">Enviar os relatórios</Link>}
      </div>
      <p className="ajuda" style={{ margin: "8px 0 0" }}>A Leitura da semana sai na segunda de manhã para as lojas que fecharam o caixa da semana 100% até sábado. Sem o caixa completo, ela não é feita naquela semana. Os relatórios (estoque, crediário, vendas por produto) deixam a Leitura mais completa: sem eles, ela sai dizendo o que não deu para ler.{portal.sem_equipe || soCaixa ? "" : " Quer passar isso para alguém da equipe, como o administrativo? Peça à Camilla um acesso só de envios."}</p>
    </div>
  );
}

/** O aviso no lugar da Leitura (padrão novo): a semana não teve o caixa completo. Fica no histórico com o que faltou. */
function AvisoSemLeitura({ l, extra }: { l: Leitura; extra?: React.ReactNode }) {
  return (
    <div className="card card-borda mt" style={{ ["--c" as string]: "var(--red)" }}>
      <small className="rotulo-pequeno">Leitura da semana · semana de {dia(l.semana)}</small>
      <h2 style={{ margin: "6px 0 8px", fontSize: "var(--fs-titulo)" }}>Sua Leitura da semana não foi realizada</h2>
      <p style={{ margin: "0 0 10px", fontSize: "var(--fs-texto)", whiteSpace: "pre-wrap" }}>{l.texto}</p>
      {(l.falta ?? []).length > 0 && (
        <div className="aviso mb"><b>O que faltou:</b>
          <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>{(l.falta ?? []).map((f) => <li key={f}>{f}</li>)}</ul>
        </div>
      )}
      <div className="linha" style={{ gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <Link className="btn p peq" href="/gestao/semana">Ver a semana e o que falta mandar</Link>
        {extra}
      </div>
    </div>
  );
}

/** As perguntas de fechamento: a loja registra o que está dando certo e o que está travando (a próxima Leitura abre por elas). */
function Perguntas({ l, recarregar, podeResponder }: { l: Leitura; recarregar: () => void; podeResponder: boolean }) {
  const [resp, setResp] = useState<Record<number, string>>({});
  const [salvo, setSalvo] = useState<number | null>(null);
  const [erro, setErro] = useState("");
  const ps = l.perguntas ?? [];
  if (!ps.length) return null;
  return (
    <div className="mt" style={{ borderTop: "1px solid var(--line)", paddingTop: 14 }}>
      <b style={{ fontSize: "var(--fs-texto-p)" }}>Para você pensar como gestora</b>
      <p className="ajuda" style={{ margin: "2px 0 8px" }}>Responda aqui o que está dando certo e o que está travando. A próxima Leitura começa pelas suas respostas.</p>
      {ps.map((q, i) => {
        const v = resp[i] ?? q.r ?? "";
        return (
          <div key={i} style={{ marginBottom: 12 }}>
            <p style={{ margin: "0 0 4px", fontWeight: 600 }}>{i + 1}. {q.p}</p>
            {podeResponder ? (
              <>
                <textarea rows={2} value={v} placeholder="Sua resposta" onChange={(e) => { setResp({ ...resp, [i]: e.target.value }); setSalvo(null); }} />
                {v !== (q.r ?? "") && (
                  <button type="button" className="btn s peq" onClick={async () => {
                    setErro("");
                    try { await responderPergunta(l.id, i, v.trim()); setSalvo(i); recarregar(); } catch (e) { setErro((e as Error).message); }
                  }}>Salvar a resposta</button>
                )}
                {salvo === i && <small className="mudo"> Resposta salva ✓</small>}
              </>
            ) : <p className="mudo" style={{ margin: 0 }}>{q.r?.trim() ? `Resposta da loja: ${q.r}` : "A loja ainda não respondeu."}</p>}
          </div>
        );
      })}
      {erro && <div className="aviso">{erro}</div>}
    </div>
  );
}

/** A missão da semana do time, junto da Leitura. Uma missão só (fonte única, 22/12/2026): a da Leitura é a SUGESTÃO;
 *  depois que a gestora confirma na Missão da semana, aparece a missão confirmada (loja_missoes), não uma segunda. */
function MissaoDaLeitura({ m, portalId, semana }: { m: Missao; portalId: string; semana: string }) {
  const { dados: confirmada } = useDados(async () => {
    const { data } = await supabaseBrowser().from("loja_missoes").select("foco, criterio, mensagem, meta, origem").eq("portal_id", portalId).eq("semana", semana).is("pessoa_id", null).limit(1);
    return (data?.[0] as (Missao & { origem?: string }) | undefined) ?? null;
  }, [portalId, semana]);
  const x = confirmada ?? m;
  const nome = FOCOS.find((f) => f.id === x.foco)?.nome ?? x.foco;
  return (
    <div className="card-borda mt" style={{ ["--c" as string]: "var(--orange)", padding: "12px 14px", borderRadius: 12 }}>
      <small className="rotulo-pequeno">{confirmada ? "Missão da semana do time" : "Sugestão da Leitura para a missão do time"}</small>
      <p style={{ margin: "4px 0", fontWeight: 700 }}>{nome} · {x.meta} clientes por pessoa</p>
      <p style={{ margin: "0 0 4px" }}><b>Quem chamar:</b> {x.criterio}</p>
      <p className="mudo" style={{ margin: "0 0 8px", whiteSpace: "pre-wrap" }}>{x.mensagem}</p>
      {!confirmada && <p className="ajuda" style={{ margin: "0 0 8px" }}>A gestora confirma ou ajusta na Missão da semana, e ela passa para o time (ou uma por vendedora).</p>}
      <Link className="btn s peq" href="/clientes/missoes">{confirmada ? "Abrir a Missão da semana" : "Confirmar na Missão da semana"}</Link>
    </div>
  );
}

/** A leitura publicada, como a loja vê (a loja marca as ações e responde as perguntas). */
function Publicada({ l, recarregar, extra, anteriores = [] }: { l: Leitura; recarregar: () => void; extra?: React.ReactNode; anteriores?: Leitura[] }) {
  const [erro, setErro] = useState("");
  const feitas = l.acoes.filter((a) => a.feita).length;
  const { portal, equipe } = usePortal();
  const missao = l.rascunho?.missao ?? null;
  if (l.tipo === "aviso") return <AvisoSemLeitura l={l} extra={extra} />;
  const marcar = async (i: number, v: boolean) => { try { await marcarAcao(l.id, i, v); recarregar(); } catch (x) { setErro((x as Error).message); } };
  // Visão da LOJA: em cima e em destaque, só o que falta fazer (ações em aberto, missão e perguntas sem resposta);
  // o que já foi feito e as semanas anteriores ficam recolhidos ABAIXO. A visão da equipe não muda.
  if (!equipe) {
    const abertas = l.acoes.map((a, i) => ({ a, i })).filter((x) => !x.a.feita);
    const prontas = l.acoes.map((a, i) => ({ a, i })).filter((x) => x.a.feita);
    return (
      <div className="card mt" style={{ padding: 0, overflow: "hidden" }}>
        <div className="capa-foto" style={{ ...estiloCapa(portal.foto_capa), borderRadius: 0, padding: "22px 24px 20px" }}>
          <small className="rotulo-pequeno" style={{ color: "rgba(251,245,236,.8)" }}>Leitura da semana · semana de {dia(l.semana)}</small>
          <h2 style={{ margin: "6px 0 2px", fontSize: "var(--fs-numero)" }}>A leitura da sua semana</h2>
          <small>por {l.autor_nome || "Camilla"}</small>
        </div>
        <div style={{ padding: "18px 24px 22px" }}>
          <div className="leitura-pendentes" id="proximos-passos">
            <b style={{ fontSize: "var(--fs-cartao)" }}>{abertas.length ? `Seus próximos passos · ${abertas.length} ${abertas.length === 1 ? "ação em aberto" : "ações em aberto"}` : l.acoes.length ? "Todas as ações da semana feitas ✓" : "Seus próximos passos"}</b>
            {abertas.map(({ a, i }) => (
              <label key={i} className="marcar" style={{ margin: "6px 0" }}>
                <input type="checkbox" checked={false} onChange={(e) => marcar(i, e.target.checked)} />
                <span>{a.t}</span>
              </label>
            ))}
            {missao && !portal.sem_equipe && <MissaoDaLeitura m={missao} portalId={portal.id} semana={l.semana} />}
            <Perguntas l={l} recarregar={recarregar} podeResponder />
          </div>
          {l.texto && (
            <div className="mt" style={{ borderTop: "1px solid var(--line)", paddingTop: 14 }}>
              <b style={{ fontSize: "var(--fs-texto-p)" }}>A leitura da semana</b>
              <p style={{ margin: "6px 0 0", fontSize: "var(--fs-texto)", whiteSpace: "pre-wrap" }}>{l.texto}</p>
            </div>
          )}
          {erro && <div className="aviso mt">{erro}</div>}
          <div className="linha mt" style={{ gap: 12, flexWrap: "wrap", alignItems: "center" }}>
            <Link className="btn s peq" href="/assistente"><Icone nome="chat" /> Falar com a Camilla sobre isso</Link>
            {extra}
          </div>
          {(prontas.length > 0 || anteriores.length > 0) && (
            <details className="mt leitura-historico">
              <summary style={{ cursor: "pointer" }}><b>Histórico</b> <small className="mudo">{[prontas.length ? `${prontas.length} ${prontas.length === 1 ? "ação feita" : "ações feitas"}` : "", anteriores.length ? `${anteriores.length} ${anteriores.length === 1 ? "semana anterior" : "semanas anteriores"}` : ""].filter(Boolean).join(" · ")}</small></summary>
              {prontas.map(({ a, i }) => (
                <label key={i} className="marcar" style={{ margin: "4px 0" }}>
                  <input type="checkbox" checked onChange={(e) => marcar(i, e.target.checked)} />
                  <span style={{ textDecoration: "line-through" }}>{a.t}</span>
                </label>
              ))}
              {anteriores.map((x) => (
                <details key={x.id} style={{ margin: "8px 0 0" }}>
                  <summary style={{ cursor: "pointer" }}>Semana de {dia(x.semana)}{x.tipo === "aviso" ? " · Leitura não realizada" : ""}</summary>
                  {x.texto && <p className="mudo" style={{ margin: "6px 0", whiteSpace: "pre-wrap" }}>{x.texto}</p>}
                  {x.acoes.length > 0 && <ul style={{ margin: 0, paddingLeft: 18 }}>{x.acoes.map((a, k) => <li key={k} style={{ textDecoration: a.feita ? "line-through" : undefined }}>{a.t}</li>)}</ul>}
                </details>
              ))}
            </details>
          )}
        </div>
      </div>
    );
  }
  return (
    <div className="card mt" style={{ padding: 0, overflow: "hidden" }}>
      {/* Pele 2026: a Leitura abre em bordô com a foto da loja (ou a seda bordô); o texto fica no marfim, para ler bem. */}
      <div className="capa-foto" style={{ ...estiloCapa(portal.foto_capa), borderRadius: 0, padding: "22px 24px 20px" }}>
        <small className="rotulo-pequeno" style={{ color: "rgba(251,245,236,.8)" }}>Leitura da semana · semana de {dia(l.semana)}</small>
        <h2 style={{ margin: "6px 0 2px", fontSize: "var(--fs-numero)" }}>A leitura da sua semana</h2>
        <small>por {l.autor_nome || "Camilla"}</small>
      </div>
      <div style={{ padding: "18px 24px 22px" }}>
      {l.texto && <p style={{ margin: "0 0 8px", fontSize: "var(--fs-texto)", whiteSpace: "pre-wrap" }}>{l.texto}</p>}
      {l.acoes.length > 0 && (
        <>
          <b style={{ fontSize: "var(--fs-texto-p)" }}>As ações da semana · {feitas} de {l.acoes.length}</b>
          {l.acoes.map((a, i) => (
            <label key={i} className="marcar" style={{ margin: "4px 0" }}>
              <input type="checkbox" checked={a.feita} onChange={async (e) => { try { await marcarAcao(l.id, i, e.target.checked); recarregar(); } catch (x) { setErro((x as Error).message); } }} />
              <span style={{ textDecoration: a.feita ? "line-through" : undefined }}>{a.t}</span>
            </label>
          ))}
        </>
      )}
      {missao && !portal.sem_equipe && <MissaoDaLeitura m={missao} portalId={portal.id} semana={l.semana} />}
      <Perguntas l={l} recarregar={recarregar} podeResponder={!equipe} />
      {erro && <div className="aviso mt">{erro}</div>}
      <div className="linha mt" style={{ gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <Link className="btn s peq" href="/assistente"><Icone nome="chat" /> Falar com a Camilla sobre isso</Link>
        {extra}
      </div>
      </div>
    </div>
  );
}

/** No Início: a leitura da semana. A equipe revisa o rascunho do Hub e publica aqui mesmo. */
export function LeituraDaSemana() {
  const { portal, equipe, nome, aprova } = usePortal();
  const [lojaNum] = useLojaFoco();
  const { dados, recarregar } = useDados(async () => {
    const l = await buscarLeitura(portal.id, equipe);
    return {
    ...l,
    // O mês do cabeçalho corta no mesmo dia que o texto do rascunho (o mesmo caixa, o mesmo total).
    numeros: equipe ? await numerosDaLoja(portal.id, undefined, lojaNum, corteDaLeitura(l.rascunho)).catch(() => null) : null,
    // A loja vê as semanas anteriores recolhidas no Histórico, abaixo do que falta fazer.
    anteriores: equipe ? [] : await buscarLeiturasAnteriores(portal.id),
  }; }, [portal.id, equipe, lojaNum]);
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState<string | null>(null);
  const [acoes, setAcoes] = useState<string[] | null>(null);
  const [montando, setMontando] = useState(false);
  const [erro, setErro] = useState("");
  if (!dados) return <Carregando />;
  const l = dados.leitura;
  const zap = (portal.whatsapp ?? "").replace(/\D/g, "");
  const avisar = zap && (
    <a className="btn p peq" target="_blank" rel="noopener"
      href={`https://wa.me/55${zap.replace(/^55/, "")}?text=${encodeURIComponent(`Oi, ${portal.responsavel?.split(" ")[0] ?? ""}! A leitura da sua semana já está no Hub, com as ações para esta semana: ${typeof window !== "undefined" ? window.location.origin : ""}${BASE}/inicio/`)}`}>
      Avisar a loja no WhatsApp
    </a>
  );

  // Equipe: revisa o rascunho e publica (ou edita a publicada).
  if (equipe && (editando || !dados.publicadaNestaSemana)) {
    const r = dados.rascunho;
    const tx = texto ?? r?.texto ?? (editando ? l?.texto ?? "" : "");
    const ac = acoes ?? [...(r?.acoes.map((a) => a.t) ?? (editando ? l?.acoes.map((a) => a.t) ?? [] : [])), "", "", "", "", ""].slice(0, 5);
    const n = dados.numeros;
    return (
      <div className="card card-borda mt" style={{ ["--c" as string]: "var(--purple)" }}>
        <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
          <h3 style={{ margin: 0 }}>A leitura da semana de {dia(semanaDe())} · {exibirLoja(portal.loja)}</h3>
          <span className={`selo ${r?.pronta ? "alerta" : "espera"}`}>{r?.pronta ? "encaminhada · esperando a Camilla publicar" : r ? "rascunho do Hub" : "ainda sem rascunho"}</span>
        </div>
        <p className="mudo" style={{ marginTop: 4 }}>{aprova ? "Só a equipe vê esta caixa. Revise, ajuste e publique: aparece no topo do Início da loja, com o seu nome. As suas correções ensinam o agente." : "Só a equipe vê esta caixa. Revise os números, ajuste o texto e as ações e encaminhe: a Camilla confere e publica para a loja."}</p>
        {n && (
          <div className="grade g4 mb" style={{ gap: 8 }}>
            <div className="kpi"><small>Semana passada{n.informados ? " (informada)" : ""}</small><b>{moeda(n.semanaPassada)}</b></div>
            <div className="kpi"><small>Dias lançados (de 6)</small><b>{n.diasLancados}</b></div>
            <div className="kpi"><small>Vendeu no mês{n.noMesAte ? ` até ${n.noMesAte.slice(8, 10)}/${n.noMesAte.slice(5, 7)}` : ""}</small><b>{moeda(n.noMes)}</b></div>
            <div className="kpi"><small>Meta do mês</small><b>{n.meta ? moeda(n.meta) : "—"}</b></div>
          </div>
        )}
        {n && <NumerosPorLoja n={n} />}
        {n?.informados?.obs && <div className="aviso mb"><b>A loja contou:</b> {n.informados.obs}</div>}
        {r?.tipo === "aviso" && <div className="aviso mb"><b>Sem caixa completo: o AVISO entra no lugar da Leitura.</b> Faltou {(r.falta ?? []).join("; ")}. Se a loja mandou depois, use "Montar de novo".</div>}
        {r?.retida && <div className="aviso mb" role="alert" style={{ borderColor: "var(--red)" }}><b>Retida pela conferência (não chega à loja assim):</b><div style={{ whiteSpace: "pre-wrap" }}>{r.retida}</div></div>}
        {r?.vetada && <div className="aviso mb"><b>Vetada por você{r.vetada_motivo ? `: ${r.vetada_motivo}` : ""}.</b></div>}
        {r?.rascunho?.para_camilla && <div className="aviso mb"><b>Para você conferir:</b> {r.rascunho.para_camilla}</div>}
        {(r?.perguntas ?? []).length > 0 && <div className="aviso mb"><b>Perguntas de fechamento (a loja responde na Leitura publicada):</b><ol style={{ margin: "4px 0 0", paddingLeft: 18 }}>{(r?.perguntas ?? []).map((q, i) => <li key={i}>{q.p}</li>)}</ol></div>}
        <label className="ajuda" style={{ display: "block" }}><b style={{ color: "var(--ink)" }}>A análise da semana (resumo, equipe, produtos, estoque x giro e canais)</b>
          <textarea rows={tx.length > 600 ? 16 : 4} value={tx} onChange={(e) => setTexto(e.target.value)} placeholder="Ex.: A semana fechou 18% abaixo do ritmo da meta. O ticket subiu, mas entraram menos clientes: o foco é trazer gente para a loja." />
        </label>
        <b style={{ fontSize: "var(--fs-texto-p)" }}>As ações da semana (até 5; a vazia não entra)</b>
        {ac.map((a, i) => (
          <textarea key={i} rows={a.length > 120 ? 3 : 1} value={a} placeholder={`Ação ${i + 1}`} onChange={(e) => setAcoes(ac.map((x, j) => (j === i ? e.target.value : x)))} />
        ))}
        {erro && <div className="aviso mb">{erro}</div>}
        <div className="linha" style={{ gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="btn p peq" disabled={!tx.trim() && !ac.some((a) => a.trim())} onClick={async () => {
            setErro("");
            const lista = ac.filter((a) => a.trim()).map((t) => ({ t: t.trim(), feita: l?.acoes.find((x) => x.t === t.trim())?.feita ?? false }));
            try {
              if (aprova) await publicarLeitura(portal.id, tx, lista, nome.split(" ")[0] || "Camilla", r?.rascunho ?? null);
              else await encaminharLeitura(portal.id, tx, lista, nome.split(" ")[0] || "Equipe");
              setEditando(false); setTexto(null); setAcoes(null); recarregar();
            } catch (e) { setErro((e as Error).message); }
          }}>{aprova ? "Publicar para a loja" : r?.pronta ? "Salvar e manter encaminhada" : "Encaminhar para a Camilla publicar"}</button>
          {!aprova && r?.pronta && <button type="button" className="link-loja" onClick={async () => { try { await encaminharLeitura(portal.id, tx, r.acoes, r.autor_nome || nome.split(" ")[0] || "Equipe", false); recarregar(); } catch (e) { setErro((e as Error).message); } }}>Tirar do encaminhamento</button>}
          <button type="button" className="btn s peq" disabled={montando} onClick={async () => {
            setErro(""); setMontando(true);
            try { await montarRascunho({ portal_id: portal.id }); setTexto(null); setAcoes(null); recarregar(); } catch (e) { setErro((e as Error).message); }
            setMontando(false);
          }}>{montando ? "Montando…" : r ? "Montar de novo" : "Montar o rascunho"}</button>
          {editando && <button type="button" className="btn s peq" onClick={() => { setEditando(false); setTexto(null); setAcoes(null); }}>Cancelar</button>}
        </div>
      </div>
    );
  }

  if (!l) {
    return (
      <div className="card mt linha entre" style={{ gap: 10, flexWrap: "wrap" }}>
        <span><b>Dúvida, travou em algo?</b> <span className="mudo">Fale com a Camilla: a equipe responde em até 12 horas úteis.</span></span>
        <Link className="btn s peq" href="/assistente">Fale com a Camilla</Link>
      </div>
    );
  }

  return (
    <Publicada l={l} recarregar={recarregar} anteriores={dados.anteriores.filter((x) => x.id !== l.id)} extra={equipe && dados.publicadaNestaSemana ? <>
      {avisar}
      {aprova && <>
        <button type="button" className="link-loja" onClick={() => setEditando(true)}>Editar</button>
        <button type="button" className="link-loja" onClick={async () => { if ((await confirmar("Tirar a leitura do Início da loja (volta para rascunho)?"))) { try { await despublicar(l.id); recarregar(); } catch (x) { setErro((x as Error).message); } } }}>Voltar para rascunho</button>
        <button type="button" className="link-loja" style={{ color: "var(--red)" }} onClick={async () => { if ((await confirmar("Excluir a leitura desta semana?"))) { try { await excluirLeitura(l.id); recarregar(); } catch (x) { setErro((x as Error).message); } } }}>Excluir</button>
      </>}
      {erro && <span className="aviso">{erro}</span>}
    </> : undefined} />
  );
}

/** A venda do mês pela fonte única (venda_do_mes) e, no portal com mais de uma loja, cada loja separada (a mesma conta
 *  do Início, do Plano e do Mural). */
export function NumerosPorLoja({ n }: { n: NumerosLeitura }) {
  return (
    <>
      {n.origem && <p className="ajuda" style={{ marginTop: 0 }}>Sem caixa no mês. Venda do mês pela fonte: {n.origem}.</p>}
      {n.porLoja.length > 0 && (
        <table className="mb" style={{ width: "100%", fontSize: "var(--fs-apoio)" }}>
          <thead><tr><th style={{ textAlign: "left" }}>Loja</th><th>Semana</th><th>No mês</th><th>Meta</th><th>%</th></tr></thead>
          <tbody>
            {n.porLoja.map((x) => (
              <tr key={x.loja}><td>{exibirLoja(x.loja)}</td><td>{moeda(x.semanaPassada)}</td><td>{moeda(x.noMes)}{x.origem ? " *" : ""}</td><td>{x.meta ? moeda(x.meta) : "—"}</td><td>{x.meta ? `${Math.round((x.noMes / x.meta) * 100)}%` : "—"}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      {n.porLoja.some((x) => x.origem) && <p className="ajuda" style={{ marginTop: 0 }}>* sem caixa no mês: venda pelo relatório de vendas ou declarada pela loja.</p>}
      {n.acoes.length > 0 && (
        <div className="mb" data-acoes-plano>
          <b style={{ fontSize: "var(--fs-texto-p)" }}>Ações da semana do Plano do mês</b>
          {n.acoes.map((a) => (
            <div key={a.texto + a.prazo} style={{ fontSize: "var(--fs-apoio)", marginTop: 4 }}>
              <span className={`selo ${a.feito ? "feito" : "andamento"}`}>{a.feito ? "feito" : "em aberto"}</span> {a.texto}
              {a.total > 0 ? <span className="mudo"> · {a.publicados} de {a.total} {a.total === 1 ? "post publicado" : "posts publicados"}</span> : <span className="mudo"> · nenhum post ligado</span>}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

