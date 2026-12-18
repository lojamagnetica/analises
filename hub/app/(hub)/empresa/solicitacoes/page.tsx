"use client";

// Solicitações da empresa: todo pedido (do chat, dos lembretes, do Fale com a Camilla ou novo) com TIPO, LOJA, DONO e PRAZO.
// A lista é por dono e por tipo. Só "decisão" vai para a Camilla; a Claudia resolve acesso, suporte, informação e conteúdo,
// com o roteiro de resolução do suporte padrão e os acessos da loja na mesma tela. O que sai do roteiro escala como decisão.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Titulo } from "@/components/Titulo";
import { Icone } from "@/components/Icone";
import { AcessosDaLoja } from "@/components/AcessosDaLoja";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { dataCurta, dataHora, hoje } from "@/lib/formato";
import { supabaseBrowser } from "@/lib/supabase/client";
import {
  atualizarDemanda, criarDemanda, encerrarLote, manterDemanda, sugeridoEncerrar, DONOS, donoPadrao, escalar, listarDemandas, marcarPasso, nomeDono, nomeTipo, NOME_STATUS, prazoPadrao,
  roteiro, TIPOS, vencida, type Demanda, type Dono, type TipoDemanda,
} from "@/lib/demandas";
import { exibirLoja } from "@/lib/nome-loja";

type Visao = "minhas" | "camilla" | "a_definir" | "sugerido" | "sistema" | "todas" | "feitas";
const VISOES: { id: Visao; nome: string }[] = [
  { id: "minhas", nome: "Da Claudia" }, { id: "camilla", nome: "Decisões da Camilla" }, { id: "a_definir", nome: "A definir (triagem)" }, { id: "sugerido", nome: "Sugerido encerrar" },
  { id: "sistema", nome: "Do sistema" }, { id: "todas", nome: "Todas abertas" }, { id: "feitas", nome: "Feitas" },
];
const iconeTipo = (t: string) => TIPOS.find((x) => x.id === t)?.icone ?? "note";
const prazoTexto = (d: Demanda) => (d.prazo ? (vencida(d) ? `venceu ${dataCurta(d.prazo)}` : d.prazo === hoje() ? "hoje" : `até ${dataCurta(d.prazo)}`) : "sem prazo");

function Triagem({ d, salvar, ocupado, compacto }: { d: Demanda; salvar: (m: { tipo: TipoDemanda; dono: Dono; prazo: string }) => void; ocupado: boolean; compacto?: boolean }) {
  const [tipo, setTipo] = useState<TipoDemanda>(d.tipo);
  const [dono, setDono] = useState<Dono>(d.dono === "a_definir" ? donoPadrao(d.tipo) : d.dono);
  const [prazo, setPrazo] = useState(d.prazo ?? prazoPadrao(d.tipo));
  // A triagem automática já deixa a sugestão preenchida: confirmar é um toque.
  const s = d.dono === "a_definir" ? d.sugestao : null;
  useEffect(() => { if (s?.tipo) setTipo(s.tipo); if (s?.dono && s.dono !== "a_definir") setDono(s.dono); if (s?.prazo) setPrazo(s.prazo); }, [s?.tipo, s?.dono, s?.prazo]);
  const igual = !!s && tipo === s.tipo && dono === s.dono && prazo === s.prazo;
  return (
    <div className={`triagem${compacto ? " compacta" : ""}`}>
      {s?.motivo && <p className="ajuda" style={{ flex: "1 1 100%", margin: 0 }}>Sugestão da triagem: {nomeTipo(s.tipo ?? tipo)} · {nomeDono(s.dono ?? dono)}{s.prazo ? ` · até ${dataCurta(s.prazo)}` : ""}. {s.motivo}.</p>}
      <label>Tipo<select value={tipo} onChange={(e) => { const t = e.target.value as TipoDemanda; setTipo(t); if (t === "decisao") setDono("camilla"); else if (dono === "camilla") setDono("claudia"); }}>{TIPOS.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</select></label>
      <label>Dono<select value={dono} onChange={(e) => setDono(e.target.value as Dono)}>{DONOS.filter((x) => x.id !== "a_definir").map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>
      <label>Prazo<input type="date" value={prazo} onChange={(e) => setPrazo(e.target.value)} /></label>
      <button type="button" className="btn p peq" disabled={ocupado || !prazo} onClick={() => salvar({ tipo, dono, prazo })}>{igual ? "Confirmar a sugestão" : "Salvar"}</button>
    </div>
  );
}

// Lote "sugerido encerrar": loja, assunto e motivo numa leitura só. A Claudia confirma em bloco (com confirmação na tela)
// ou mantém um item aberto. Nada se encerra sozinho e o motivo fica no histórico de cada item.
function LoteEncerrar({ lista, feito, manter }: { lista: Demanda[]; feito: (n: Demanda[]) => void; manter: (n: Demanda) => void }) {
  const { userId, nome } = useEquipe();
  const por = { id: userId ?? "", nome: nome?.split(" ")[0] ?? "Equipe" };
  const [confirmar, setConfirmar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const fazer = async (fn: () => Promise<void>) => { setErro(""); setOcupado(true); try { await fn(); } catch (e) { setErro((e as Error).message); } setOcupado(false); };
  return (
    <div className="card card-borda mb" style={{ ["--c" as string]: "var(--orange)" }}>
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <span><b>{lista.length} {lista.length === 1 ? "pedido perdeu" : "pedidos perderam"} o sentido</b><small className="mudo" style={{ display: "block" }}>A triagem não encerra sozinha: confira os motivos e confirme em bloco, ou mantenha o que ainda vale.</small></span>
        {confirmar ? (
          <span className="linha" style={{ gap: 6 }}><small>Encerrar os {lista.length}?</small>
            <button type="button" className="btn p peq" disabled={ocupado} onClick={() => fazer(async () => { feito(await encerrarLote(lista, por)); setConfirmar(false); })}>{ocupado ? "Encerrando…" : `Sim, encerrar os ${lista.length}`}</button>
            <button type="button" className="btn s peq" onClick={() => setConfirmar(false)}>Cancelar</button></span>
        ) : <button type="button" className="btn p peq" onClick={() => setConfirmar(true)}>Encerrar todos</button>}
      </div>
      {erro && <small style={{ color: "var(--red)" }}>{erro}</small>}
      {lista.map((d) => (
        <div key={d.id} className="lote-linha">
          <span className="rotulo-pequeno">{(d.loja ? exibirLoja(d.loja) : "Geral")}</span>
          <span className="lote-assunto">{d.titulo}</span>
          <small className="mudo">{d.sugestao?.motivo}</small>
          <button type="button" className="btn s peq" disabled={ocupado} onClick={() => fazer(async () => manter(await manterDemanda(d, por)))}>Manter</button>
        </div>
      ))}
    </div>
  );
}

function Cartao({ d, aberto, abrir, trocar, verLoja }: { d: Demanda; aberto: boolean; abrir: () => void; trocar: (n: Demanda) => void; verLoja: (id: string) => void }) {
  const { userId, nome } = useEquipe();
  const por = { id: userId, nome: (nome ?? "").split(" ")[0] || "Equipe" };
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [escalando, setEscalando] = useState(false);
  const [tentado, setTentado] = useState("");
  const [resolvida, setResolvida] = useState(false);
  const [verAcessos, setVerAcessos] = useState(d.tipo === "acesso");
  const r = roteiro(d.roteiro);
  const fazer = async (fn: () => Promise<Demanda>) => { setErro(""); setOcupado(true); try { trocar(await fn()); } catch (e) { setErro((e as Error).message); } finally { setOcupado(false); } };
  const venceu = vencida(d);
  return (
    <div className={`demanda card${venceu ? " vencida" : ""}${aberto ? " aberta" : ""}`} id={`d-${d.id}`}>
      <button type="button" className="demanda-topo" onClick={abrir} aria-expanded={aberto}>
        <span className="demanda-icone"><Icone nome={iconeTipo(d.tipo)} /></span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span className="rotulo-pequeno">{nomeTipo(d.tipo)}{d.loja ? ` · ${exibirLoja(d.loja)}` : " · geral"}</span>
          <b className="demanda-titulo">{d.titulo}</b>
        </span>
        <span className="demanda-meta">
          <span className={`selo ${d.status === "feita" ? "feito" : venceu ? "erro" : d.status === "andamento" ? "andamento" : "espera"}`}>{d.status === "feita" ? "feita" : prazoTexto(d)}</span>
          <small className="mudo">{nomeDono(d.dono)}{d.status === "andamento" ? " · em andamento" : ""}</small>
        </span>
      </button>
      {aberto && (
        <div className="demanda-corpo">
          {erro && <div className="aviso" style={{ color: "var(--red)" }}>{erro}</div>}
          {d.detalhe && d.detalhe.trim() !== d.titulo && <p style={{ whiteSpace: "pre-wrap", margin: "0 0 10px" }}>{d.detalhe}</p>}
          <div className="linha" style={{ gap: 10, flexWrap: "wrap", fontSize: "var(--fs-apoio)" }}>
            {d.link && <Link className="link-loja" href={d.link}>{d.origem === "conversa" ? "Ver a conversa" : d.origem === "solicitacao" ? "Ver o pedido da loja" : "Abrir onde se resolve"}</Link>}
            {d.portal_id && <Link className="link-loja" href={`/equipe/loja?id=${d.portal_id}`}>Ficha da loja</Link>}
            {d.portal_id && <button type="button" className="link-loja" onClick={() => verLoja(d.portal_id!)}>Ver como a loja</button>}
            {d.origem === "solicitacao" && <small className="mudo">A loja acompanha o andamento no Fale com a Camilla.</small>}
          </div>

          {(d.dono === "a_definir" || d.status !== "feita") && (
            <div className="mt">
              <small className="mudo">{d.dono === "a_definir" ? "Triagem: escolha o tipo, o dono e o prazo." : "Mudar tipo, dono ou prazo"}</small>
              <Triagem d={d} ocupado={ocupado} salvar={(m) => fazer(() => atualizarDemanda(d, m, por, d.dono === "a_definir" ? "Triagem feita." : undefined))} />
            </div>
          )}

          {r && (
            <div className="roteiro mt">
              <b>Caminho de resolução · {r.titulo}</b>
              <ol>
                {r.passos.map((p, i) => {
                  const feito = d.passos?.[String(i)];
                  return (
                    <li key={i} className={feito ? "feito" : ""}>
                      <label className="linha" style={{ gap: 8, alignItems: "flex-start", cursor: "pointer" }}>
                        <input type="checkbox" checked={!!feito} disabled={ocupado || d.status === "feita"} onChange={(e) => fazer(() => marcarPasso(d, i, e.target.checked, por))} />
                        <span>{p.texto}{feito ? <small className="mudo"> · {feito.por}, {dataHora(feito.em)}</small> : null}</span>
                      </label>
                      {p.acao === "acessos" && d.portal_id && <button type="button" className="link-loja" onClick={() => setVerAcessos(true)}>Abrir os acessos da loja</button>}
                      {p.acao === "portal" && d.portal_id && <Link className="link-loja" href={`/equipe/portal?id=${d.portal_id}`}>Abrir a página do portal</Link>}
                      {p.acao === "ver_loja" && d.portal_id && <button type="button" className="link-loja" onClick={() => verLoja(d.portal_id!)}>Ver como a loja</button>}
                    </li>
                  );
                })}
              </ol>
            </div>
          )}

          {d.portal_id && (d.tipo === "acesso" || verAcessos) && (
            <div className="card mt" style={{ background: "var(--soft)" }}>
              <AcessosDaLoja portalId={d.portal_id} loja={d.loja ?? "loja"} aoMudar={() => undefined} />
            </div>
          )}

          {d.status !== "feita" && (
            <div className="linha mt" style={{ gap: 8, flexWrap: "wrap" }}>
              {d.status === "aberta" && d.dono !== "a_definir" && <button type="button" className="btn s peq" disabled={ocupado} onClick={() => fazer(() => atualizarDemanda(d, { status: "andamento" }, por))}>Comecei</button>}
              {resolvida ? (
                <span className="linha" style={{ gap: 6 }}>
                  <small>Marcar como feita?</small>
                  <button type="button" className="btn p peq" disabled={ocupado} onClick={() => { setResolvida(false); fazer(() => atualizarDemanda(d, { status: "feita" }, por, d.dono === "a_definir" ? "Já estava resolvida (fechada na triagem)." : undefined)); }}>Sim, feita</button>
                  <button type="button" className="btn s peq" onClick={() => setResolvida(false)}>Cancelar</button>
                </span>
              ) : <button type="button" className="btn p peq" disabled={ocupado} onClick={() => setResolvida(true)}>{d.dono === "a_definir" ? "Já está resolvida" : d.tipo === "decisao" ? "Decidido" : "Feita"}</button>}
              {d.tipo !== "decisao" && !escalando && <button type="button" className="btn s peq" disabled={ocupado} onClick={() => setEscalando(true)}>Escalar para a Camilla</button>}
            </div>
          )}
          {escalando && (
            <div className="mt">
              <label className="rotulo">O que já foi tentado (vai junto para a Camilla)</label>
              <textarea rows={3} value={tentado} onChange={(e) => setTentado(e.target.value)} placeholder="Ex.: gerei nova senha, mandei o link, ela entrou mas a tela fica branca no celular." />
              <div className="linha mt" style={{ gap: 8 }}>
                <button type="button" className="btn p peq" disabled={ocupado || !tentado.trim()} onClick={() => fazer(async () => { const n = await escalar(d, tentado, por); setEscalando(false); setTentado(""); return n; })}>Sim, escalar</button>
                <button type="button" className="btn s peq" onClick={() => setEscalando(false)}>Cancelar</button>
              </div>
            </div>
          )}
          {d.status === "feita" && <button type="button" className="btn s peq mt" disabled={ocupado} onClick={() => fazer(() => atualizarDemanda(d, { status: "aberta" }, por, "Reaberta."))}>Reabrir</button>}

          {(d.historico ?? []).length > 0 && (
            <details className="mt">
              <summary className="mudo" style={{ cursor: "pointer", fontSize: "var(--fs-apoio)" }}>Histórico ({d.historico.length})</summary>
              <ul className="historico">{[...d.historico].reverse().map((h, i) => <li key={i}><small className="mudo">{dataHora(h.em)} · {h.por}</small><div style={{ whiteSpace: "pre-wrap" }}>{h.texto}</div></li>)}</ul>
            </details>
          )}
        </div>
      )}
    </div>
  );
}

function NovaSolicitacao({ lojas, criada }: { lojas: { id: string; loja: string }[]; criada: (d: Demanda) => void }) {
  const { userId, nome } = useEquipe();
  const [tipo, setTipo] = useState<TipoDemanda>("suporte");
  const [dono, setDono] = useState<Dono>("claudia");
  const [prazo, setPrazo] = useState(prazoPadrao("suporte"));
  const [loja, setLoja] = useState("");
  const [titulo, setTitulo] = useState("");
  const [detalhe, setDetalhe] = useState("");
  const [erro, setErro] = useState("");
  return (
    <form className="card mb" onSubmit={async (e) => {
      e.preventDefault(); setErro("");
      try {
        const d = await criarDemanda({ portal_id: loja || null, tipo, titulo, detalhe: detalhe || null, dono, prazo }, { id: userId, nome: (nome ?? "").split(" ")[0] || "Equipe" });
        setTitulo(""); setDetalhe(""); criada({ ...d, loja: lojas.find((l) => l.id === loja)?.loja ?? null });
      } catch (x) { setErro((x as Error).message); }
    }}>
      <b className="titulo-serif" style={{ fontSize: "var(--fs-secao)" }}>Nova solicitação</b>
      <p className="ajuda" style={{ margin: "2px 0 10px" }}>Todo pedido nasce com tipo, loja, dono e prazo. Só decisão vai para a Camilla.</p>
      {erro && <div className="aviso" style={{ color: "var(--red)" }}>{erro}</div>}
      <div className="grade g3" style={{ gap: 8 }}>
        <label className="campo-mini">Tipo<select value={tipo} onChange={(e) => { const t = e.target.value as TipoDemanda; setTipo(t); setDono(donoPadrao(t)); setPrazo(prazoPadrao(t)); }}>{TIPOS.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</select></label>
        <label className="campo-mini">Loja<select value={loja} onChange={(e) => setLoja(e.target.value)}><option value="">Geral (sem loja)</option>{lojas.map((l) => <option key={l.id} value={l.id}>{exibirLoja(l.loja)}</option>)}</select></label>
        <label className="campo-mini">Dono<select value={dono} onChange={(e) => setDono(e.target.value as Dono)}>{DONOS.filter((x) => x.id !== "a_definir").map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>
      </div>
      <div className="grade g3 mt" style={{ gap: 8, gridTemplateColumns: "2fr 1fr" }}>
        <label className="campo-mini">O que é<input type="text" value={titulo} onChange={(e) => setTitulo(e.target.value)} required placeholder="Ex.: Login da vendedora da Francis só para o lançamento do dia" /></label>
        <label className="campo-mini">Prazo<input type="date" value={prazo} min={hoje()} onChange={(e) => setPrazo(e.target.value)} required /></label>
      </div>
      <label className="campo-mini mt">Detalhes (opcional)<textarea rows={2} value={detalhe} onChange={(e) => setDetalhe(e.target.value)} /></label>
      <button type="submit" className="btn p peq mt">Criar a solicitação</button>
    </form>
  );
}

export default function Solicitacoes() {
  const { aprova, abrirPortal } = useEquipe();
  const [visao, setVisao] = useState<Visao>(aprova ? "camilla" : "minhas");
  const [tipo, setTipo] = useState<string>(""); // um tipo ou vários separados por vírgula (atalho "Suporte e acesso")
  const [loja, setLoja] = useState("");
  const [aberto, setAberto] = useState<string | null>(null);
  const [nova, setNova] = useState(false);
  useEffect(() => {
    document.title = "Solicitações · magnética.hub";
    const q = new URLSearchParams(window.location.search);
    const ver = q.get("ver") as Visao | null;
    if (ver && VISOES.some((v) => v.id === ver)) setVisao(ver);
    const t = q.get("tipo");
    if (t) setTipo(t);
    const id = q.get("id");
    if (id) { setAberto(id); setVisao("todas"); setTimeout(() => document.getElementById(`d-${id}`)?.scrollIntoView({ block: "center" }), 600); }
  }, []);
  const { dados: carregado, recarregar } = useDados(async () => {
    const [abertas, feitas, { data: ps }] = await Promise.all([
      listarDemandas({ abertas: true }), listarDemandas({ abertas: false }).then((l) => l.filter((d) => d.status === "feita").slice(0, 200)),
      supabaseBrowser().from("portais").select("id, loja").eq("ativo", true).order("loja"),
    ]);
    return { abertas, feitas, lojas: (ps ?? []) as { id: string; loja: string }[] };
  }, []);
  // Cópia local: a solicitação mudada aparece na hora, sem recarregar a lista inteira.
  const [dados, setDados] = useState<typeof carregado>(null);
  useEffect(() => { setDados(carregado); }, [carregado]);
  const lista = useMemo(() => {
    if (!dados) return [];
    const base = visao === "feitas" ? dados.feitas : dados.abertas;
    return base.filter((d) => (visao === "sugerido" ? sugeridoEncerrar(d) : visao !== "todas" && visao !== "feitas" && sugeridoEncerrar(d) ? false : visao === "minhas" ? d.dono === "claudia" : visao === "camilla" ? d.dono === "camilla" : visao === "a_definir" ? d.dono === "a_definir" : visao === "sistema" ? d.dono === "sistema" : true)
      && (!tipo || tipo.split(",").includes(d.tipo)) && (!loja || d.portal_id === loja));
  }, [dados, visao, tipo, loja]);
  if (!dados) return <Carregando />;
  const conta = (f: (d: Demanda) => boolean) => dados.abertas.filter(f).length;
  const trocar = (n: Demanda) => setDados({ ...dados, abertas: n.status === "feita" ? dados.abertas.filter((x) => x.id !== n.id) : [n, ...dados.abertas.filter((x) => x.id !== n.id)].sort((a, b) => (a.prazo ?? "9").localeCompare(b.prazo ?? "9")), feitas: n.status === "feita" ? [n, ...dados.feitas] : dados.feitas.filter((x) => x.id !== n.id) });
  const vencidas = lista.filter(vencida);
  // Agrupa por dono e, dentro, por tipo (a lista não é mais por conversa).
  const grupos = DONOS.map((dn) => ({ dono: dn, tipos: TIPOS.map((t) => ({ tipo: t, itens: lista.filter((d) => d.dono === dn.id && d.tipo === t.id) })).filter((g) => g.itens.length) })).filter((g) => g.tipos.length);

  return (
    <>
      <Titulo titulo="Solicitações" sub="Todo pedido da operação com tipo, loja, dono e prazo. Acesso, suporte, informação e conteúdo a Claudia resolve; só decisão vai para a Camilla." />
      <div className="linha mb" style={{ gap: 8, flexWrap: "wrap" }}>
        <div className="chips">{VISOES.map((v) => {
          const n = v.id === "feitas" ? null : v.id === "todas" ? dados.abertas.length : v.id === "sugerido" ? conta(sugeridoEncerrar) : conta((d) => !sugeridoEncerrar(d) && d.dono === (v.id === "minhas" ? "claudia" : v.id));
          return <button key={v.id} type="button" className={`chip${visao === v.id ? " escolhido" : ""}`} onClick={() => setVisao(v.id)}>{v.nome}{n !== null ? ` · ${n}` : ""}</button>;
        })}</div>
        <button type="button" className="btn p peq" style={{ marginLeft: "auto" }} onClick={() => setNova(!nova)}><Icone nome="plus" /> Nova solicitação</button>
      </div>
      {nova && <NovaSolicitacao lojas={dados.lojas} criada={(d) => { setNova(false); trocar(d); setAberto(d.id); }} />}
      <div className="linha mb filtros-sol" style={{ gap: 8, flexWrap: "wrap" }}>
        <select value={tipo} onChange={(e) => setTipo(e.target.value)} aria-label="Tipo"><option value="">Todos os tipos</option><option value="suporte,acesso">Suporte e acesso</option>{TIPOS.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</select>
        <select value={loja} onChange={(e) => setLoja(e.target.value)} aria-label="Loja"><option value="">Todas as lojas</option>{dados.lojas.map((l) => <option key={l.id} value={l.id}>{exibirLoja(l.loja)}</option>)}</select>
        {visao !== "feitas" && <small className={vencidas.length ? "" : "mudo"} style={vencidas.length ? { color: "var(--red)", fontWeight: 600 } : undefined}>{vencidas.length ? `${vencidas.length} vencida${vencidas.length > 1 ? "s" : ""} nesta lista` : lista.length ? "Nenhuma vencida nesta lista" : ""}</small>}
      </div>
      {visao === "a_definir" && lista.length > 0 && <div className="aviso mb">A triagem automática não classificou estes com segurança. Cada um já vem com a sugestão de tipo, dono e prazo e o motivo: abra e toque em &quot;Confirmar a sugestão&quot; ou corrija.</div>}
      {visao === "sugerido" && lista.length > 0 && <LoteEncerrar lista={lista} feito={(n) => setDados({ ...dados, abertas: dados.abertas.filter((x) => !n.some((y) => y.id === x.id)), feitas: [...n, ...dados.feitas] })} manter={trocar} />}
      {!lista.length && <div className="card mudo">{visao === "feitas" ? "Nenhuma solicitação feita ainda." : visao === "sugerido" ? "Nada sugerido para encerrar. Quando um pedido perder o sentido (data passou, assunto resolvido por outro caminho), ele aparece aqui com o motivo." : visao === "a_definir" ? "Nada sem dono: toda solicitação nova já nasce classificada pelo tipo." : "Nada em aberto nesta lista."}</div>}
      {visao !== "sugerido" && grupos.map((g) => (
        <section key={g.dono.id} className="mb">
          {visao === "todas" && <h2 className="titulo-serif" style={{ margin: "18px 0 8px" }}>{g.dono.nome}</h2>}
          {g.tipos.map((t) => (
            <div key={t.tipo.id} className="mb">
              <div className="secao"><Icone nome={t.tipo.icone} /> {t.tipo.nome} · {t.itens.length}</div>
              {t.itens.map((d) => <Cartao key={d.id} d={d} aberto={aberto === d.id} abrir={() => setAberto(aberto === d.id ? null : d.id)} trocar={trocar} verLoja={(id) => abrirPortal(id, "/inicio", true)} />)}
            </div>
          ))}
        </section>
      ))}
      <p className="ajuda">Os status mudam sozinhos na loja quando o pedido veio do Fale com a Camilla: comecei = em andamento, feita = concluída. <button type="button" className="link-loja" onClick={recarregar}>Atualizar</button></p>
      <p className="ajuda">{NOME_STATUS.aberta}, {NOME_STATUS.andamento.toLowerCase()} e {NOME_STATUS.feita.toLowerCase()}: cada mudança fica no histórico com quem fez.</p>
    </>
  );
}
