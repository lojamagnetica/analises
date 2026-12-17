"use client";

import { avisar } from "@/components/Confirmar";
import Link from "next/link";
import { useState } from "react";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { dataHora, haQuanto } from "@/lib/formato";
import { linkZap, painelCs, type AlertaCs, type LojaCs, type Nivel } from "@/lib/cs";
import { supabaseBrowser } from "@/lib/supabase/client";
import { PendenciasPorCliente } from "@/components/PendenciasPorCliente";
import { OQueAconteceu } from "@/components/OQueAconteceu";
import { CaixaDoDiaResumo, NovidadesDoDia } from "@/components/MeuDiaExtras";
import { ContatosDoDia } from "@/components/ContatosDoDia";
import { MeuMapa } from "@/components/MeuMapa";
import { PlannerDoDia } from "@/components/PlannerDoDia";
import { AcoesPendencia } from "@/components/AcoesPendencia";
import { Recolhivel } from "@/components/Recolhivel";
import { contatosDoDia } from "@/lib/contatos";
import { aprovadasHoje, aprovar, chaveAlerta, chaveGrupo, liberarDirecao, painelDia, registrarEmLote, type GrupoAlerta } from "@/lib/painel-cs";
import { buscarLembretes, marcarLembrete, lembreteDepois } from "@/lib/conversas";
import { hoje } from "@/lib/formato";

const COR: Record<Nivel, string> = { vermelho: "var(--red)", amarelo: "var(--orange)", verde: "var(--feito)" };
const ROTULO: Record<Nivel, string> = { vermelho: "Precisa de você hoje", amarelo: "Atenção", verde: "Em dia" };

function Ponto({ nivel }: { nivel: Nivel }) {
  return <span aria-hidden style={{ display: "inline-block", width: 11, height: 11, borderRadius: "50%", background: COR[nivel], marginRight: 7, flex: "none" }} />;
}

/** Um cartão por loja: tudo o que ela precisa hoje, cada item com a mensagem pronta e o registro da conversa. */
function CartaoLoja({ l, nome, abrir, recarregar, aprov }: { l: LojaCs; nome: string; abrir: (id: string, destino?: string) => void; recarregar: () => void; aprov?: (alerta: string) => Aprov }) {
  const [copiada, setCopiada] = useState("");
  const alertas = [...l.alertas].sort((a, b) => Number(b.grave) - Number(a.grave));
  const copiar = async (id: string, msg: string) => { try { await navigator.clipboard.writeText(msg); setCopiada(id); setTimeout(() => setCopiada(""), 2000); } catch { /* sem permissão */ } };
  const item = (a: AlertaCs) => (
    <div key={a.chave} style={{ padding: "8px 0", borderTop: "1px solid var(--line)" }}>
      <div style={{ color: a.grave ? "var(--red)" : "inherit" }}>{a.txt}</div>
      <div className="linha mt" style={{ gap: 8, flexWrap: "wrap" }}>
        {a.msg && <a className="btn p peq" href={linkZap(l.whatsapp, a.msg)} target="_blank" rel="noopener">Mandar no WhatsApp</a>}
        {a.msg && <button type="button" className="btn s peq" onClick={() => copiar(`${l.id}-${a.chave}`, a.msg as string)}>{copiada === `${l.id}-${a.chave}` ? "Copiada ✓" : "Copiar a mensagem"}</button>}
        {a.chave === "pendencias" && <a className="btn s peq" href="#pendencias">Ver as pendências</a>}
        {a.destino && !a.msg && a.chave !== "pendencias" && <button type="button" className="btn s peq" onClick={() => abrir(l.id, a.destino)}>Abrir</button>}
        <BotaoAprovar a={aprov?.(a.chave)} />
      </div>
      {a.registro && <OQueAconteceu registro={{ portalId: l.id, tipo: a.registro.tipo, ref: a.registro.ref, loja: l.loja }} feito={() => recarregar()} />}
    </div>
  );
  return (
    <div className="card card-borda mb" style={{ ["--c" as string]: COR[l.nivel] }}>
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <span className="linha" style={{ alignItems: "center" }}><Ponto nivel={l.nivel} /><Link href={`/equipe/loja?id=${l.id}`} style={{ fontSize: 16, fontWeight: 700, color: "inherit" }}>{l.loja}</Link></span>
        <small className="mudo">{l.ultimo ? `acesso ${haQuanto(l.ultimo)}` : "nunca entrou"}{l.contato ? ` · conversamos ${haQuanto(l.contato.feito_em)}` : ""}{l.contato?.precisa_ajuda ? " · pediu ajuda" : ""}</small>
      </div>
      {l.contato?.resumo && <small className="mudo" style={{ display: "block", marginTop: 2 }}>Última conversa: {l.contato.resumo}</small>}
      {l.combinados.length > 0 && (
        <small className="mudo" style={{ display: "block", marginTop: 4 }}>Combinados: {l.combinados.map((c) => `${c.status === "feito" ? "✓ " : ""}${c.texto}`).join(" · ")}</small>
      )}
      {alertas.map(item)}
      <div className="linha mt"><button type="button" className="btn s peq" onClick={() => abrir(l.id, "/inicio")}>Abrir a loja</button></div>
    </div>
  );
}

/** Para a Camilla: aprova (ou desfaz) uma demanda de hoje para a Claudia. */
type Aprov = { ok: boolean; trocar: () => void };
function BotaoAprovar({ a }: { a?: Aprov }) {
  if (!a) return null;
  return a.ok
    ? <button type="button" className="btn s peq" onClick={a.trocar} title="Tirar da lista da Claudia">✓ Aprovado para a Claudia</button>
    : <button type="button" className="btn p peq" onClick={a.trocar}>Aprovar para a Claudia</button>;
}

const COR_GRUPO = { laranja: "var(--orange)", vermelho: "var(--red)", verde: "var(--feito)" } as const;

/** Um assunto, várias lojas: a CS fala com todas de uma vez, com a mesma mensagem, e marca "falei com todas". */
function CartaoAssunto({ g, nome, recarregar, aprov }: { g: GrupoAlerta; nome: string; recarregar: () => void; aprov?: Aprov }) {
  const [copiada, setCopiada] = useState("");
  const [salvando, setSalvando] = useState(false);
  const verde = g.cor === "verde";
  const copiar = async (id: string, msg: string) => { try { await navigator.clipboard.writeText(msg); setCopiada(id); setTimeout(() => setCopiada(""), 2000); } catch { /* sem permissão */ } };
  if (!g.lojas.length) return verde ? null : <div className="card mb mudo">✓ {g.titulo}: nenhuma loja agora ({g.ok} em dia).</div>;
  return (
    <div className="card card-borda mb" style={{ ["--c" as string]: COR_GRUPO[g.cor] }}>
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <b style={{ fontSize: 16 }}>{verde ? "🎉 " : ""}{g.lojas.length} {g.lojas.length === 1 ? "loja" : "lojas"} · {g.titulo}</b>
        <BotaoAprovar a={aprov} />
        <span className={`selo ${verde ? "feito" : g.cor === "vermelho" ? "erro" : "alerta"}`}>{verde ? `${g.ok} de ${g.total} fizeram` : `${g.ok} de ${g.total} em dia`}</span>
      </div>
      <p className="mudo" style={{ margin: "4px 0 8px" }}>{g.detalhe}</p>
      {g.lojas.map((l) => (
        <div key={l.id} className="linha entre" style={{ gap: 8, flexWrap: "wrap", padding: "6px 0", borderTop: "1px solid var(--line)" }}>
          <Link href={`/equipe/loja?id=${l.id}`} style={{ fontWeight: 700, color: "inherit" }}>{l.loja}</Link>
          <span className="linha" style={{ gap: 6 }}>
            <a className="btn p peq" href={linkZap(l.whatsapp, l.msg)} target="_blank" rel="noopener">Mandar no WhatsApp</a>
            <button type="button" className="btn s peq" onClick={() => copiar(`${g.chave}-${l.id}`, l.msg)}>{copiada === `${g.chave}-${l.id}` ? "Copiada ✓" : "Copiar"}</button>
          </span>
          {/* Uma loja por vez: a mesma escolha do cartão por loja (fica no histórico dela). */}
          <OQueAconteceu registro={{ portalId: l.id, tipo: g.registro.tipo, ref: g.registro.ref, loja: l.loja }} feito={() => recarregar()} />
        </div>
      ))}
      <div className="linha mt" style={{ gap: 8, flexWrap: "wrap" }}>
        {g.grupo && <button type="button" className="btn s peq" onClick={() => copiar(`${g.chave}-grupo`, g.grupo as string)}>{copiada === `${g.chave}-grupo` ? "Copiado ✓" : "Copiar o parabéns para o grupo"}</button>}
        <button type="button" className="btn p peq" disabled={salvando} onClick={async () => { setSalvando(true); try { await registrarEmLote(g, nome); recarregar(); } catch (e) { avisar((e as Error).message); } setSalvando(false); }}>{verde ? "Parabenizei todas" : "Falei com todas"}</button>
      </div>
    </div>
  );
}

/** Faça agora da CS: uma loja, um cartão, os mais urgentes primeiro. Cada alerta some sozinho quando o dado entra ou a conversa é registrada. */
export default function InicioCs() {
  const { nome, abrirPortal, idDaVisao, conversas, aprova, podeVerComoCs, comoCs, verComoCs } = useEquipe();
  const { dados, recarregar } = useDados(() => painelCs(), []);
  const [ver, setVer] = useState<"painel" | "agora" | "depois" | "todas" | "contatos">("painel");
  const { dados: pd, recarregar: recarregarPd } = useDados(() => painelDia(), []);
  const { dados: ct, recarregar: recarregarCt } = useDados(() => contatosDoDia(), []);
  // As demandas do dia passam pela Camilla: ela vê tudo e aprova; a Claudia só vê o que foi aprovado hoje.
  const { dados: aprovadas, recarregar: recarregarAprov } = useDados(() => aprovadasHoje(), []);
  const { dados: lembretes, recarregar: recarregarLembretes } = useDados(async () => (conversas ? (await buscarLembretes(null)).filter((l) => (!l.responsavel || l.responsavel === idDaVisao) && (!l.quando || l.quando <= hoje())) : []), [conversas, idDaVisao]);
  if (!dados || !aprovadas) return <Carregando />;

  const trocar = (chaves: string[], sim: boolean) => async () => { try { await aprovar(chaves, sim, nome ?? ""); recarregarAprov(); } catch (e) { avisar((e as Error).message); } };
  const aprovGrupo = (g: GrupoAlerta): Aprov | undefined => (aprova ? { ok: aprovadas.has(chaveGrupo(g)), trocar: trocar([chaveGrupo(g)], !aprovadas.has(chaveGrupo(g))) } : undefined);
  const aprovLoja = (id: string) => (aprova ? (alerta: string): Aprov => { const k = chaveAlerta(id, alerta); return { ok: aprovadas.has(k), trocar: trocar([k], !aprovadas.has(k)) }; } : undefined);
  const lojas: LojaCs[] = aprova ? dados.lojas : dados.lojas.map((l) => {
    const alertas = l.alertas.filter((a) => aprovadas.has(chaveAlerta(l.id, a.chave)));
    return { ...l, alertas, nivel: alertas.some((a) => a.grave) ? "vermelho" : alertas.length ? "amarelo" : "verde" } as LojaCs;
  });
  const grupos = (pd?.grupos ?? []).filter((g) => aprova || aprovadas.has(chaveGrupo(g)));
  const pendentesAprov = aprova ? [
    ...(pd?.grupos ?? []).filter((g) => g.lojas.length && !aprovadas.has(chaveGrupo(g))).map(chaveGrupo),
    ...dados.lojas.flatMap((l) => l.alertas.map((a) => chaveAlerta(l.id, a.chave)).filter((k) => !aprovadas.has(k))),
  ] : [];
  const { reunioes } = dados;
  const vermelhas = lojas.filter((l) => l.nivel === "vermelho");
  const amarelas = lojas.filter((l) => l.nivel === "amarelo");
  const comCaixa = lojas.filter((l) => l.caixaCompleto !== null);
  const caixaOk = comCaixa.filter((l) => l.caixaCompleto).length;
  const depois = lojas.filter((l) => l.nivel !== "vermelho" && l.alertas.length);
  const nomeCs = nome?.split(" ")[0] ?? "";

  return (
    <>
      <Titulo titulo={`Meu dia${nome ? ` · ${nome.split(" ")[0]}` : ""}`} sub="Tudo o que pede você hoje, de cima para baixo: lembretes, o que as lojas fizeram, os alertas com a mensagem pronta e as pendências. Em cada item, conte o que aconteceu: fica no histórico da loja." />

      {aprova && !comoCs && <PlannerDoDia />}
      {aprova && !comoCs && <MeuMapa />}
      {((podeVerComoCs && !comoCs) || (aprova && !comoCs)) && (
        <p className="mb linha" style={{ marginTop: 0, gap: 8, flexWrap: "wrap" }}>
          {/* A Minha central saiu do menu: abre por aqui. */}
          {aprova && !comoCs && <Link className="btn s peq" href="/empresa/minha-central">Minha central</Link>}
          {podeVerComoCs && !comoCs && <button type="button" className="btn s peq" onClick={() => verComoCs(true)}>👁 Ver como a Claudia</button>}
        </p>
      )}
      {aprova && (
        <div className={`aviso mb ${pendentesAprov.length ? "" : "ok"}`}>
          {pendentesAprov.length
            ? <>Você está vendo as demandas de hoje da Claudia. Só aparece para ela o que você aprovar. Faltam <b>{pendentesAprov.length}</b> para revisar. <button type="button" className="btn s peq" onClick={trocar(pendentesAprov, true)}>Aprovar todas</button></>
            : "Tudo o que está aqui hoje já foi aprovado para a Claudia."}
        </div>
      )}
      {!aprova && !aprovadas.size && <div className="aviso mb">A Camilla ainda está revisando as demandas de hoje. Elas aparecem aqui assim que ela aprovar.</div>}
      <div className="grade g4 mb">
        <div className="kpi"><small>Precisam de você hoje</small><b style={{ fontSize: 28, color: vermelhas.length ? "var(--red)" : "var(--feito)" }}>{vermelhas.length}</b><small className="mudo">de {lojas.length} lojas</small></div>
        <div className="kpi"><small>Em atenção</small><b style={{ fontSize: 28 }}>{amarelas.length}</b></div>
        <div className="kpi"><small>Caixa da semana completo</small><b style={{ fontSize: 28 }}>{caixaOk}<span className="mudo" style={{ fontSize: 16 }}> de {comCaixa.length}</span></b></div>
        <div className="kpi"><small>Reuniões nos próximos 7 dias</small><b style={{ fontSize: 28 }}>{reunioes.length}</b></div>
      </div>

      {lembretes && lembretes.length > 0 && (
        <Recolhivel id="lembretes" cor="var(--purple)" titulo={`Lembretes de hoje · ${lembretes.length}`}>
          {lembretes.map((l) => (
            <div key={l.id} className="linha entre" style={{ gap: 8, flexWrap: "wrap", padding: "6px 0", borderTop: "1px solid var(--line)" }}>
              <span>{l.loja && <b>{l.loja} · </b>}{l.texto}{l.quando && l.quando < hoje() ? <span className="selo alerta" style={{ marginLeft: 6 }}>atrasado</span> : null}</span>
              <span className="linha" style={{ gap: 6 }}>
                <button type="button" className="btn s peq" onClick={async () => { await marcarLembrete(l.id, true); recarregarLembretes(); }}>Feito</button>
                {l.portal_id && <OQueAconteceu registro={{ portalId: l.portal_id, tipo: "lembrete", ref: l.id, loja: l.loja ?? undefined }} feito={async (_r, retomar) => { await lembreteDepois(l.id, retomar); recarregarLembretes(); }} />}
              </span>
              <div style={{ flex: "1 1 100%" }}><AcoesPendencia semFeito mudou={() => recarregarLembretes()} p={{ id: l.id, origem: "lembrete", texto: l.texto, link: l.link, portalId: l.portal_id }} /></div>
            </div>
          ))}
        </Recolhivel>
      )}

      <NovidadesDoDia />
      <CaixaDoDiaResumo soDaCs={!aprova} />

      <p className="mb" style={{ marginTop: 0 }}><Link className="btn p peq" href="/equipe/contatos#novo">+ Registrar contato</Link></p>

      <Recolhivel id="demandas" solto titulo={aprova ? "Demandas do dia da Claudia (alertas das lojas)" : "Demandas do dia (alertas das lojas)"}>
      <div className="chips mb">
        <button type="button" className={`chip${ver === "painel" ? " escolhido" : ""}`} onClick={() => setVer("painel")}>Painel do dia</button>
        <button type="button" className={`chip${ver === "agora" ? " escolhido" : ""}`} onClick={() => setVer("agora")}>Por loja · {vermelhas.length}</button>
        <button type="button" className={`chip${ver === "depois" ? " escolhido" : ""}`} onClick={() => setVer("depois")}>Depois · {depois.length}</button>
        <button type="button" className={`chip${ver === "todas" ? " escolhido" : ""}`} onClick={() => setVer("todas")}>Todas as lojas · {lojas.length}</button>
        <button type="button" className={`chip${ver === "contatos" ? " escolhido" : ""}`} onClick={() => setVer("contatos")}>Contatos registrados hoje · {ct?.hoje.length ?? 0}{ct?.proximos.length ? ` · ${ct.proximos.length} próximos passos` : ""}</button>
        <button type="button" className="chip" onClick={() => { recarregar(); recarregarCt(); }}>Atualizar</button>
      </div>

      {ver === "painel" && (
        !pd ? <Carregando /> : (
          <>
            {pd.acompanhadas === 0 && <div className="card mudo">Nenhuma loja no acompanhamento ainda.</div>}
            <p className="ajuda" style={{ marginTop: 0 }}>{pd.acompanhadas} {pd.acompanhadas === 1 ? "loja acompanhada" : "lojas acompanhadas"}. Cada alerta junta as lojas com o mesmo assunto: fale com todas de uma vez.</p>
            {grupos.filter((g) => g.cor !== "verde").map((g) => <CartaoAssunto key={g.chave} g={g} nome={nomeCs} recarregar={recarregarPd} aprov={aprovGrupo(g)} />)}
            {grupos.some((g) => g.cor === "verde" && g.lojas.length) && <div className="secao">Parabéns da semana passada</div>}
            {grupos.filter((g) => g.cor === "verde").map((g) => <CartaoAssunto key={g.chave} g={g} nome={nomeCs} recarregar={recarregarPd} aprov={aprovGrupo(g)} />)}
            {aprova && pd.direcao.length > 0 && (
              <details className="card mt">
                <summary style={{ cursor: "pointer", fontWeight: 600 }}>Mensagem de direção do dia: liberar a cobrança da CS · {pd.direcao.filter((d) => d.ligada).length} de {pd.direcao.length}</summary>
                <p className="ajuda">Só você vê. Libere a loja quando o time dela já estiver usando o Hub: a partir daí a Claudia passa a acompanhar se a mensagem foi marcada.</p>
                {pd.direcao.map((d) => (
                  <div key={d.id} className="linha entre" style={{ gap: 8, padding: "6px 0", borderTop: "1px solid var(--line)" }}>
                    <span>{d.loja} {d.ligada ? <span className="selo feito">liberada</span> : <span className="selo espera">desligada</span>}</span>
                    <button type="button" className={`btn ${d.ligada ? "s" : "p"} peq`} onClick={async () => { try { await liberarDirecao(d.id, !d.ligada); recarregarPd(); } catch (e) { avisar((e as Error).message); } }}>{d.ligada ? "Desligar" : "Liberar"}</button>
                  </div>
                ))}
              </details>
            )}
          </>
        )
      )}
      {ver === "agora" && (
        <>
          {!vermelhas.length && <div className="card mudo">Nada urgente agora. Todas as lojas estão em dia. 🎉</div>}
          {vermelhas.map((l) => <CartaoLoja key={l.id} l={l} nome={nomeCs} abrir={abrirPortal} recarregar={recarregar} aprov={aprovLoja(l.id)} />)}
        </>
      )}
      {ver === "depois" && (
        <>
          {!depois.length && <div className="card mudo">Nada para depois.</div>}
          {depois.map((l) => <CartaoLoja key={l.id} l={l} nome={nomeCs} abrir={abrirPortal} recarregar={recarregar} aprov={aprovLoja(l.id)} />)}
        </>
      )}
      {ver === "todas" && <Lojas lojas={lojas} abrir={abrirPortal} />}
      {ver === "contatos" && (ct ? <ContatosDoDia dados={ct} recarregar={recarregarCt} /> : <Carregando />)}
      </Recolhivel>

      {reunioes.length > 0 && (
        <>
          <Recolhivel id="reunioes-semana" titulo={`Reuniões desta semana · ${reunioes.length}`}>
            {reunioes.map((r, i) => (
              <div key={i} className="linha entre" style={{ gap: 8, padding: "6px 0", borderTop: i ? "1px solid var(--line)" : 0 }}>
                <span><b>{r.loja}</b> <span className="mudo">· {r.titulo || "Reunião"}</span></span>
                <span style={{ textTransform: "capitalize" }}>{dataHora(r.data)}</span>
              </div>
            ))}
          </Recolhivel>
        </>
      )}

      <div id="pendencias" />
      <Recolhivel id="pendencias" solto titulo="Pendências por cliente">
        <p className="ajuda" style={{ marginTop: 0 }}>O que falta pedir a cada loja e o que falta a equipe fazer. Os itens automáticos somem sozinhos quando o dado entra no Hub.</p>
        <PendenciasPorCliente />
      </Recolhivel>

    </>
  );
}

function Lojas({ lojas, abrir }: { lojas: LojaCs[]; abrir: (id: string, destino?: string) => void }) {
  return (
    <div className="grade" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 12 }}>
      {lojas.map((l) => (
        <div key={l.id} className="card card-borda" style={{ ["--c" as string]: COR[l.nivel] }}>
          <div className="linha" style={{ alignItems: "center" }}><Ponto nivel={l.nivel} /><b style={{ fontSize: 16 }}>{l.loja}</b></div>
          <small className="mudo">{ROTULO[l.nivel]} · {l.ultimo ? `acesso ${haQuanto(l.ultimo)}` : "nunca entrou"}{l.proxReuniao ? ` · reunião ${dataHora(l.proxReuniao)}` : ""}</small>
          <ul style={{ margin: "8px 0", paddingLeft: 18, fontSize: 14 }}>
            {l.alertas.map((a) => <li key={a.chave} style={{ color: a.grave ? "var(--red)" : "var(--muted)" }}>{a.txt}</li>)}
            {!l.alertas.length && <li className="mudo">Tudo em dia ✓</li>}
          </ul>
          <button type="button" className="btn s peq" onClick={() => abrir(l.id, "/inicio")}>Abrir a loja</button>
        </div>
      ))}
    </div>
  );
}
