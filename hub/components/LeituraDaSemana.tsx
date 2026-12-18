"use client";

import { confirmar } from "@/components/Confirmar";
import Link from "next/link";
import { useState } from "react";
import { BASE } from "@/lib/config";
import { Icone } from "@/components/Icone";
import { estiloCapa } from "@/lib/capa";
import { Carregando, useDados, usePortal } from "@/lib/hub";
import { dia, hoje, moeda } from "@/lib/formato";
import { listarEnvios, RELATORIOS_SEMANA, semanaAtual } from "@/lib/rotina";
import { buscarFontes, esperaRelatorio } from "@/lib/fontes";
import {
  buscarLeitura, buscarNumerosSemana, caixaDaSemana, salvarNumerosSemana, semanaPassada, despublicar, encaminharLeitura, excluirLeitura, marcarAcao, montarRascunho, numerosDaLoja, publicarLeitura, semanaDe, type Leitura,
} from "@/lib/leitura";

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
      <p className="ajuda" style={{ margin: "2px 0 8px" }}>Na segunda, a Camilla analisa a semana das lojas que mandaram os números até sábado e já personaliza o que você precisa fazer. Pegue no seu sistema e mande aqui: leva 1 minuto.</p>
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
  const semGestao = (portal.menu_oculto ?? []).includes("gestao");
  const { dados: tudo } = useDados(async () => {
    if (semGestao) return null;
    // Os relatórios da semana (estoque e crediário), de qualquer loja do portal.
    const lojas = lojaTravada ? [lojaTravada] : portal.lojas?.length > 1 ? portal.lojas : [""];
    const [fontes, dias, anterior, lida, ...envios] = await Promise.all([buscarFontes(portal.id).catch(() => null), caixaDaSemana(portal.id, undefined, lojaTravada), caixaDaSemana(portal.id, semanaPassada(), lojaTravada), buscarLeitura(portal.id, false).catch(() => null),
      ...lojas.map((l) => listarEnvios(portal.id, l, semanaAtual()).catch(() => []))]);
    return { fontes, dias, anterior, publicadaEm: lida?.leitura?.publicada_em ?? lida?.leitura?.updated_at ?? null, slots: new Set(envios.flat().map((e) => e.slot)) };
  }, [portal.id, semGestao, lojaTravada]);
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
  const fecha = (dow === 5 || dow === 6) && !enviado && (faltam > 0 || comErro.length > 0 || (dow === 6 && !dados[5]?.lancado && !dados[5]?.feriado));
  return (
    <div className={`card mt card-borda`} style={{ ["--c" as string]: faltam || fecha || comErro.length ? "var(--red)" : "var(--feito)" }}>
      {liberada ? (
        <p className="linha entre" style={{ margin: "0 0 10px", fontWeight: 700, gap: 8, flexWrap: "wrap" }}>
          <span>A Camilla liberou a sua análise da semana.</span>
          <Link className="btn p peq" href="/leitura">Ver a análise</Link>
        </p>
      ) : enviado ? (
        <p style={{ margin: "0 0 10px", fontWeight: 700 }}>
          Parabéns, você mandou o caixa da semana{fimDeSemana ? "" : " passada"}! Em breve a sua análise será feita e liberada pela Camilla.
        </p>
      ) : fecha && (
        <p style={{ margin: "0 0 10px", fontWeight: 700 }}>
          {dow === 6 ? "Hoje é o último dia" : "Amanhã (sábado) é o último dia"} para mandar o caixa da semana. Mandando até sábado, a sua análise da semana chega na segunda. Sem isso, ela só vem na próxima semana.
        </p>
      )}
      <div className="linha entre" style={{ gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <div>
          <b>Caixa desta semana</b>
          <div className="linha" style={{ gap: 6, marginTop: 6 }}>
            {dados.map((d, i) => (
              <span key={d.dia} title={d.feriado ? `${dia(d.dia)} · ${d.feriado} (não precisa lançar)` : d.soArquivo ? `${dia(d.dia)} · arquivos enviados; os números ainda não estão no Hub` : dia(d.dia)} style={{ textAlign: "center", fontSize: 11.5, width: 34 }}>
                <span style={{ display: "block", width: 22, height: 22, margin: "0 auto 2px", borderRadius: 11, lineHeight: "22px", fontSize: 12,
                  background: d.problemas.length ? "var(--orange)" : d.lancado ? "var(--feito)" : d.feriado ? "var(--soft)" : d.passou ? "var(--red)" : "var(--soft)", color: d.lancado || (d.passou && !d.feriado) ? "#fff" : "var(--text)", border: d.hoje ? "2px solid var(--ink)" : "none" }}>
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
        <small className="mudo">Relatórios da semana (deixam a análise mais completa):</small>
        {relSemana.map((r) => (
          <span key={r.chave} className={`selo ${tudo.slots.has(r.chave) ? "feito" : "espera"}`}>{tudo.slots.has(r.chave) ? "✓" : "opcional ·"} {r.titulo}</span>
        ))}
        {relFaltam.length > 0 && <Link className="btn s peq" href="/envios">Enviar os relatórios</Link>}
      </div>
      <p className="ajuda" style={{ margin: "8px 0 0" }}>Na segunda, a Camilla analisa a semana das lojas que lançaram o caixa até sábado (pode faltar no máximo 1 dia) e já personaliza o que você precisa fazer e como melhorar ainda mais o resultado. Os relatórios de estoque e crediário não são obrigatórios: se tiver, mande, que a análise fica mais completa. Faltando 2 dias ou mais de caixa, a análise vem só na segunda seguinte.{portal.sem_equipe || soCaixa ? "" : " Quer passar isso para alguém da equipe, como o administrativo? Peça à Camilla um acesso só de envios."}</p>
    </div>
  );
}

/** A leitura publicada, como a loja vê (a loja marca as ações). */
function Publicada({ l, recarregar, extra }: { l: Leitura; recarregar: () => void; extra?: React.ReactNode }) {
  const [erro, setErro] = useState("");
  const feitas = l.acoes.filter((a) => a.feita).length;
  const { portal } = usePortal();
  return (
    <div className="card mt" style={{ padding: 0, overflow: "hidden" }}>
      {/* Pele 2026: a Leitura abre em bordô com a foto da loja (ou a seda bordô); o texto fica no marfim, para ler bem. */}
      <div className="capa-foto" style={{ ...estiloCapa(portal.foto_capa), borderRadius: 0, padding: "22px 24px 20px" }}>
        <small className="rotulo-pequeno" style={{ color: "rgba(251,245,236,.8)" }}>Leitura da semana · semana de {dia(l.semana)}</small>
        <h2 style={{ margin: "6px 0 2px", fontSize: 28 }}>A leitura da sua semana</h2>
        <small>por {l.autor_nome || "Camilla"}</small>
      </div>
      <div style={{ padding: "18px 24px 22px" }}>
      {l.texto && <p style={{ margin: "0 0 8px", fontSize: 15.5, whiteSpace: "pre-wrap" }}>{l.texto}</p>}
      {l.acoes.length > 0 && (
        <>
          <b style={{ fontSize: 14 }}>As ações da semana · {feitas} de {l.acoes.length}</b>
          {l.acoes.map((a, i) => (
            <label key={i} className="marcar" style={{ margin: "4px 0" }}>
              <input type="checkbox" checked={a.feita} onChange={async (e) => { try { await marcarAcao(l.id, i, e.target.checked); recarregar(); } catch (x) { setErro((x as Error).message); } }} />
              <span style={{ textDecoration: a.feita ? "line-through" : undefined }}>{a.t}</span>
            </label>
          ))}
        </>
      )}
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
  const { dados, recarregar } = useDados(async () => ({
    ...(await buscarLeitura(portal.id, equipe)),
    numeros: equipe ? await numerosDaLoja(portal.id).catch(() => null) : null,
  }), [portal.id, equipe]);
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
          <h3 style={{ margin: 0 }}>A leitura da semana de {dia(semanaDe())} · {portal.loja}</h3>
          <span className={`selo ${r?.pronta ? "alerta" : "espera"}`}>{r?.pronta ? "encaminhada · esperando a Camilla publicar" : r ? "rascunho do Hub" : "ainda sem rascunho"}</span>
        </div>
        <p className="mudo" style={{ marginTop: 4 }}>{aprova ? "Só a equipe vê esta caixa. Revise, ajuste e publique: aparece no topo do Início da loja, com o seu nome. As suas correções ensinam o agente." : "Só a equipe vê esta caixa. Revise os números, ajuste o texto e as ações e encaminhe: a Camilla confere e publica para a loja."}</p>
        {n && (
          <div className="grade g4 mb" style={{ gap: 8 }}>
            <div className="kpi"><small>Semana passada{n.informados ? " (informada)" : ""}</small><b>{moeda(n.semanaPassada)}</b></div>
            <div className="kpi"><small>Dias lançados (de 6)</small><b>{n.diasLancados}</b></div>
            <div className="kpi"><small>Vendeu no mês</small><b>{moeda(n.noMes)}</b></div>
            <div className="kpi"><small>Meta do mês</small><b>{n.meta ? moeda(n.meta) : "—"}</b></div>
          </div>
        )}
        {n?.informados?.obs && <div className="aviso mb"><b>A loja contou:</b> {n.informados.obs}</div>}
        {r?.rascunho?.para_camilla && <div className="aviso mb"><b>Para você conferir:</b> {r.rascunho.para_camilla}</div>}
        <label className="ajuda" style={{ display: "block" }}><b style={{ color: "var(--ink)" }}>A análise da semana (resumo, equipe, produtos, estoque x giro e canais)</b>
          <textarea rows={tx.length > 600 ? 16 : 4} value={tx} onChange={(e) => setTexto(e.target.value)} placeholder="Ex.: A semana fechou 18% abaixo do ritmo da meta. O ticket subiu, mas entraram menos clientes: o foco é trazer gente para a loja." />
        </label>
        <b style={{ fontSize: 14 }}>As ações da semana (até 5; a vazia não entra)</b>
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
    <Publicada l={l} recarregar={recarregar} extra={equipe && dados.publicadaNestaSemana ? <>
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
