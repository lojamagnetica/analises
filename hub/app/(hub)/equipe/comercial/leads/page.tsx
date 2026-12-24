"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Titulo } from "@/components/Titulo";
import { ComercialDoMes } from "@/components/PainelBlocos";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { AVISO_CRIVO, CANAIS_TOQUE, CRIVOS, ETAPAS_LEAD, FUNIS, SEGMENTOS, atrasado, buscarLeads, conflitoZona, excluirFormulario, excluirToque, funil, linkWhatsapp, marcarCrivo, marcarRevisado, moverLead, salvarFormulario, salvarLead, salvarToque, travadoNoCrivo, type EtapaLead, type FormularioRespondi, type Lead, type Toque } from "@/lib/leads";
import { confirmar, perguntar } from "@/components/Confirmar";
import { PERIODOS, type Periodo } from "@/lib/gestao-clientes";
import { dataCurta, moeda } from "@/lib/formato";
import { normalizar } from "@/lib/agenda-regras";
import { ValoresNegociacao } from "@/components/ValoresNegociacao";
import { exibirLoja } from "@/lib/nome-loja";

type Aba = "quadro" | "funil";
const COR_ETAPA: Record<string, string> = { Novo: "var(--blue)", Conversando: "var(--orange)", Proposta: "var(--purple)", Fechou: "var(--green)" };

function CamposLead({ l, responsaveis, ehCamilla }: { l?: Lead; responsaveis: string[]; ehCamilla: boolean }) {
  return (
    <>
      <div className="grade g2" style={{ gap: 12 }}>
        <div><label className="rotulo">Nome</label><input name="nome" required defaultValue={l?.nome ?? ""} /></div>
        <div><label className="rotulo">Loja</label><input name="loja" defaultValue={l?.loja ?? ""} /></div>
        <div><label className="rotulo">WhatsApp</label><input name="whatsapp" defaultValue={l?.whatsapp ?? ""} /></div>
        <div><label className="rotulo">Instagram</label><input name="instagram" defaultValue={l?.instagram ?? ""} placeholder="@loja" /></div>
        <div><label className="rotulo">Como chegou</label><input name="origem" defaultValue={l?.origem ?? ""} placeholder="Ex.: Instagram, indicação, evento" /></div>
        <div><label className="rotulo">Valor estimado (R$)</label><input name="valor_estimado" inputMode="decimal" defaultValue={l?.valor_estimado ?? ""} /></div>
        <div>
          <label className="rotulo">Quem atende</label>
          <select name="responsavel" defaultValue={l?.responsavel && responsaveis.includes(l.responsavel) ? l.responsavel : ""}>
            <option value="">Ninguém ainda</option>
            {responsaveis.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
        <div><label className="rotulo">Próximo contato</label><input name="proximo_contato" type="date" defaultValue={l?.proximo_contato ?? ""} /></div>
        <div><label className="rotulo">Cidade</label><input name="cidade" defaultValue={l?.cidade ?? ""} placeholder="Ex.: Recife" /></div>
        <div><label className="rotulo">Bairro/Zona</label><input name="bairro_zona" defaultValue={l?.bairro_zona ?? ""} placeholder="Ex.: Boa Viagem" /></div>
        <div>
          <label className="rotulo">Segmento</label>
          <select name="segmento" defaultValue={l?.segmento ?? ""}>
            <option value="">Não definido</option>
            {SEGMENTOS.map((x) => <option key={x}>{x}</option>)}
          </select>
        </div>
        <div>
          <label className="rotulo">Funil</label>
          <select name="funil" defaultValue={l?.funil ?? ""}>
            <option value="">Sem funil</option>
            {Object.entries(FUNIS).map(([id, r]) => <option key={id} value={id}>{r}</option>)}
          </select>
        </div>
        <div>
          <label className="rotulo">Temperatura</label>
          <select name="temperatura" defaultValue={l?.temperatura ?? ""}>
            <option value="">Não definida</option>
            <option value="quente">Quente</option><option value="morno">Morna</option><option value="frio">Fria</option>
          </select>
        </div>
        <div>
          <label className="rotulo">Prioridade</label>
          <select name="prioridade" defaultValue={l?.prioridade ?? "normal"}>
            <option value="normal">Normal</option><option value="alta">Alta</option>
          </select>
        </div>
        {ehCamilla && (l?.crivo !== null || !l) && (
          <>
            <div>
              <label className="rotulo">Crivo da Camilla</label>
              <select name="crivo" defaultValue={l?.crivo ?? "A validar"}>{CRIVOS.map((x) => <option key={x}>{x}</option>)}</select>
            </div>
            <div><label className="rotulo">Motivo do crivo</label><input name="crivo_motivo" defaultValue={l?.crivo_motivo ?? ""} placeholder="Opcional" /></div>
          </>
        )}
      </div>
      <label className="rotulo">Anotações</label>
      <textarea name="obs" rows={3} defaultValue={l?.obs ?? ""} />
    </>
  );
}

export default function Pagina() {
  return <Suspense fallback={<Carregando />}><LeadsEPipeline /></Suspense>;
}

function LeadsEPipeline() {
  const { nome } = useEquipe();
  const { dados, recarregar } = useDados(buscarLeads, []);
  const [aba, setAba] = useState<Aba>("quadro");
  const [periodo, setPeriodo] = useState<Periodo>("mes");
  const [responsavel, setResponsavel] = useState("");
  const [busca, setBusca] = useState("");
  const [soAtrasados, setSoAtrasados] = useState(false);
  const [aberto, setAberto] = useState<{ id: string; modo: "editar" | "perder" } | null>(null);
  const [novo, setNovo] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState("");
  const [funilFiltro, setFunilFiltro] = useState("");
  const [soRevisar, setSoRevisar] = useState(false);
  const [soVetadas, setSoVetadas] = useState(false);
  const [soCrivo, setSoCrivo] = useState(false);
  const [toquesDe, setToquesDe] = useState<string | null>(null);
  const [toqueEditando, setToqueEditando] = useState<string | null>(null);
  const destaque = useSearchParams().get("lead");
  // O que chega do Respondi aparece sozinho: relê a cada 30 segundos com a página aberta.
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") recarregar(); }, 30000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (destaque && dados) document.getElementById(`lead-${destaque}`)?.scrollIntoView({ block: "center" }); }, [destaque, !!dados]);
  if (!dados) return <Carregando />;

  // Só as sócias (Camilla e Claudia) atendem leads.
  const responsaveis = [...new Set(dados.equipe.map((p) => p.nome ?? "").filter(Boolean))].sort();
  const ehCamilla = /^camilla/i.test((nome ?? "").trim());
  // Vetadas saem do quadro ativo (ficam no filtro "Vetadas").
  const ativos = dados.leads.filter((l) => l.crivo !== "Vetada");
  const vetadas = dados.leads.filter((l) => l.crivo === "Vetada");
  const aValidar = ativos.filter((l) => l.crivo === "A validar" && l.etapa !== "Perdido");
  const paraRevisar = ativos.filter((l) => l.revisar_por && !l.revisado_em && l.etapa !== "Perdido");
  const toquesPorLead = new Map<string, Toque[]>();
  for (const t of dados.toques) toquesPorLead.set(t.lead_id, [...(toquesPorLead.get(t.lead_id) ?? []), t]);
  const q = normalizar(busca);
  const visiveis = (soVetadas ? vetadas : ativos).filter((l) =>
    (!responsavel || l.responsavel === responsavel) && (!soAtrasados || atrasado(l)) &&
    (!funilFiltro || l.funil === funilFiltro) && (!soRevisar || (!!l.revisar_por && !l.revisado_em)) &&
    (!soCrivo || l.crivo === "A validar") &&
    (!q || normalizar(`${l.nome} ${l.loja ?? ""} ${l.origem ?? ""} ${l.cidade ?? ""} ${l.bairro_zona ?? ""} ${l.instagram ?? ""}`).includes(q)));
  const f = funil(ativos, periodo);
  const mover = async (l: Lead, etapa: EtapaLead) => {
    setErro("");
    // Crivo: Novo só avança com o lead aprovado pela Camilla.
    if (l.etapa === "Novo" && etapa !== "Perdido" && travadoNoCrivo(l)) { setErro(`${l.nome}: ${AVISO_CRIVO}.`); return; }
    // Formação 2027.1: uma multimarca por bairro/zona na turma.
    if (etapa === "Fechou") {
      const outra = conflitoZona(dados.leads, l);
      if (outra && !(await confirmar(`Já há uma loja confirmada nesta zona nesta turma: ${outra}. Exclusividade por bairro/zona — confirmar manualmente?`, "Confirmar mesmo assim"))) return;
    }
    try { await moverLead(l.id, etapa); recarregar(); } catch (e) { setErro((e as Error).message); }
  };
  const crivo = async (l: Lead, c: (typeof CRIVOS)[number]) => {
    setErro("");
    let motivo: string | null = null;
    if (c === "Vetada") { motivo = await perguntar(`Por que ${l.nome} não passa no crivo? (opcional)`); if (motivo === null) return; }
    try { await marcarCrivo(l.id, c, motivo); recarregar(); } catch (e) { setErro((e as Error).message); }
  };

  const Cartao = ({ l }: { l: Lead }) => {
    const i = ETAPAS_LEAD.indexOf(l.etapa as (typeof ETAPAS_LEAD)[number]);
    const zap = linkWhatsapp(l.whatsapp);
    const edicao = aberto?.id === l.id ? aberto.modo : null;
    return (
      <div id={`lead-${l.id}`} className="card" style={{ padding: 12, marginBottom: 10, ...(destaque === l.id ? { outline: "2px solid var(--laranja, #D9481A)" } : {}) }}>
        <div><b>{l.nome}</b>{l.loja && <span className="mudo"> · {exibirLoja(l.loja)}</span>}</div>
        {(l.cidade || l.bairro_zona) && <div style={{ fontSize: "var(--fs-apoio)" }}>📍 {[l.bairro_zona, l.cidade].filter(Boolean).join(" · ")}</div>}
        <div className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>
          {zap ? <a href={zap} target="_blank" rel="noopener noreferrer">{l.whatsapp}</a> : (l.whatsapp ?? "")}
          {l.origem && <> · {l.origem}</>}{l.valor_estimado ? <> · {moeda(Number(l.valor_estimado))}</> : null}
        </div>
        <div className="linha" style={{ flexWrap: "wrap", gap: 6, margin: "6px 0" }}>
          {l.prioridade === "alta" && <span className="selo erro">🔥 prioridade alta</span>}
          {l.temperatura && <span className={`selo ${l.temperatura === "quente" ? "erro" : l.temperatura === "morno" ? "alerta" : "espera"}`}>{l.temperatura}</span>}
          {l.funil && <span className="selo andamento">{FUNIS[l.funil] ?? l.funil}</span>}
          {l.segmento && <span className="selo espera">{l.segmento}</span>}
          {l.crivo && <span className={`selo ${l.crivo === "Aprovada" ? "feito" : l.crivo === "Vetada" ? "erro" : "alerta"}`} title={l.crivo_motivo ?? undefined}>crivo: {l.crivo}{l.crivo === "Vetada" && l.crivo_motivo ? ` · ${l.crivo_motivo}` : ""}</span>}
          {l.revisar_por && (l.revisado_em
            ? <span className="selo feito">revisado por {l.revisar_por.split(" ")[0]}</span>
            : <button type="button" className="selo alerta" style={{ cursor: "pointer", border: 0 }} title="Marcar como revisado" onClick={async () => { try { await marcarRevisado(l.id, true); recarregar(); } catch (e) { setErro((e as Error).message); } }}>{l.revisar_por.split(" ")[0]} revisa · marcar revisado</button>)}
          {l.indicado_por && <span className="selo feito">indicada por {dados.indicadoras[l.indicado_por] ?? "uma loja"}</span>}
          {l.responsavel && <span className="selo espera">{l.responsavel.split(" ")[0]}</span>}
          {l.proximo_contato && <span className={`selo ${atrasado(l) ? "erro" : "andamento"}`}>{atrasado(l) ? "atrasado" : "contato"} {dataCurta(l.proximo_contato)}</span>}
          {l.etapa === "Perdido" && l.motivo_perda && <span className="selo alerta">{l.motivo_perda}</span>}
        </div>
        {l.obs && edicao !== "editar" && <div className="mudo" style={{ fontSize: "var(--fs-apoio)", whiteSpace: "pre-wrap" }}>{l.obs}</div>}
        {l.crivo === "A validar" && l.etapa === "Novo" && (
          ehCamilla
            ? <div className="linha" style={{ gap: 6, flexWrap: "wrap", marginTop: 6 }}>
                <span className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>Seu crivo:</span>
                <button type="button" className="btn p peq" onClick={() => crivo(l, "Aprovada")}>Aprovar</button>
                <button type="button" className="btn s peq" onClick={() => crivo(l, "Vetada")}>Vetar</button>
              </div>
            : <div className="mudo" style={{ fontSize: "var(--fs-apoio)", marginTop: 6 }}>Aguarda o crivo da Camilla para a conversa começar.</div>
        )}
        {l.crivo === "Vetada" && ehCamilla && <div className="linha" style={{ gap: 6, marginTop: 6 }}><button type="button" className="btn s peq" onClick={() => crivo(l, "A validar")}>Voltar para "A validar"</button></div>}
        <div className="linha" style={{ flexWrap: "wrap", gap: 6, marginTop: 8 }}>
          {i > 0 && <button type="button" className="btn s peq" onClick={() => mover(l, ETAPAS_LEAD[i - 1])} aria-label="Voltar etapa">◀</button>}
          {i >= 0 && i < ETAPAS_LEAD.length - 1 && <button type="button" className="btn p peq" onClick={() => mover(l, ETAPAS_LEAD[i + 1])}>{ETAPAS_LEAD[i + 1]} ▶</button>}
          {l.etapa === "Fechou" && !l.portal_id && <Link className="btn p peq" href={`/equipe/comercial/venda?lead=${l.id}`}>Registrar venda</Link>}
          {l.etapa === "Fechou" && l.portal_id && <Link className="btn s peq" href={`/equipe/portal?id=${l.portal_id}#ficha`}>Ver a ficha</Link>}
          {l.etapa === "Perdido" && <button type="button" className="btn s peq" onClick={() => mover(l, "Novo")}>Reabrir</button>}
          <button type="button" className="btn s peq" onClick={() => setAberto(edicao === "editar" ? null : { id: l.id, modo: "editar" })}>Editar</button>
          {l.etapa !== "Perdido" && l.etapa !== "Fechou" && <button type="button" className="btn s peq" onClick={() => { setMotivo(""); setAberto({ id: l.id, modo: "perder" }); }}>Perdido</button>}
          <button type="button" className="btn s peq" onClick={() => { setToqueEditando(null); setToquesDe(toquesDe === l.id ? null : l.id); }}>Toques ({(toquesPorLead.get(l.id) ?? []).length})</button>
        </div>
        {toquesDe === l.id && (
          <div className="mt" style={{ borderTop: "1px solid var(--line)", paddingTop: 8 }}>
            {(toquesPorLead.get(l.id) ?? []).map((t) => toqueEditando === t.id
              ? <FormToque key={t.id} t={t} cancelar={() => setToqueEditando(null)} salvar={async (fd) => { await salvarToque(t.id, l.id, fd, nome); setToqueEditando(null); recarregar(); }} />
              : (
                <div key={t.id} style={{ padding: "6px 0", borderBottom: "1px solid var(--line)", fontSize: "var(--fs-apoio)" }}>
                  <b>{dataCurta(t.data)}</b> · {t.canal}{t.criado_por ? <span className="mudo"> · {t.criado_por.split(" ")[0]}</span> : null}
                  {t.resumo && <div style={{ whiteSpace: "pre-wrap" }}>{t.resumo}</div>}
                  {t.proximo_passo && <div className="mudo">Próximo passo: {t.proximo_passo}{t.proximo_contato ? ` (${dataCurta(t.proximo_contato)})` : ""}</div>}
                  <div className="linha" style={{ gap: 6, marginTop: 4 }}>
                    <button type="button" className="btn s peq" onClick={() => setToqueEditando(t.id)}>Editar</button>
                    <button type="button" className="btn s peq" onClick={async () => { if (!(await confirmar("Excluir este toque?"))) return; try { await excluirToque(t.id); recarregar(); } catch (e) { setErro((e as Error).message); } }}>Excluir</button>
                  </div>
                </div>
              ))}
            {toqueEditando === null && <FormToque salvar={async (fd) => { await salvarToque(null, l.id, fd, nome); recarregar(); }} />}
          </div>
        )}
        {edicao === "perder" && (
          <div className="mt">
            <input type="text" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Por que não fechou? (opcional)" />
            <div className="linha mt"><button type="button" className="btn p peq" onClick={async () => { await moverLead(l.id, "Perdido", motivo); setAberto(null); recarregar(); }}>Marcar como perdido</button><button type="button" className="btn s peq" onClick={() => setAberto(null)}>Cancelar</button></div>
          </div>
        )}
        {edicao === "editar" && (
          <form className="mt" action={async (fd) => { try { await salvarLead(l.id, fd, nome); setAberto(null); recarregar(); } catch (e) { setErro((e as Error).message); } }}>
            <CamposLead l={l} responsaveis={responsaveis} ehCamilla={ehCamilla} />
            <div className="linha mt"><button className="btn p peq" type="submit">Salvar</button><button type="button" className="btn s peq" onClick={() => setAberto(null)}>Cancelar</button></div>
          </form>
        )}
      </div>
    );
  };

  const ordenar = (a: Lead, b: Lead) => Number(atrasado(b)) - Number(atrasado(a)) || (a.proximo_contato ?? "9999").localeCompare(b.proximo_contato ?? "9999") || b.created_at.localeCompare(a.created_at);
  const perdidos = visiveis.filter((l) => l.etapa === "Perdido");

  return (
    <>
      <Titulo voltar={{ href: "/equipe/comercial", rotulo: "Painel comercial" }} titulo="Leads e funil" sub="Quem está negociando com a equipe, em que etapa e quando é o próximo contato. Quando fecha, registre a venda e a cliente passa para a CS." />
      {/* Vindo do Painel da empresa (fusão de 23/12/2026). */}
      <ComercialDoMes />
      {erro && <div className="aviso mb">{erro}</div>}
      <ValoresNegociacao />
      {paraRevisar.length > 0 && (
        <div className="aviso mb">
          {paraRevisar.length} {paraRevisar.length === 1 ? "aplicação ou proposta espera" : "aplicações ou propostas esperam"} a revisão da Camilla
          {paraRevisar.some((l) => l.temperatura === "quente") && <> (<b>{paraRevisar.filter((l) => l.temperatura === "quente").length} quente</b>)</>}.{" "}
          <button type="button" className="btn s peq" onClick={() => { setAba("quadro"); setSoRevisar(true); }}>Ver só essas</button>
        </div>
      )}

      <div className="linha entre mb" style={{ flexWrap: "wrap", gap: 8 }}>
        <div className="chips">
          <button type="button" className={`chip${aba === "quadro" ? " escolhido" : ""}`} onClick={() => setAba("quadro")}>Quadro</button>
          <button type="button" className={`chip${aba === "funil" ? " escolhido" : ""}`} onClick={() => setAba("funil")}>Funil</button>
        </div>
        <button type="button" className="btn p" onClick={() => setNovo(!novo)}>{novo ? "Fechar" : "+ Novo lead"}</button>
      </div>

      {novo && (
        <form className="card mb" action={async (fd) => { try { setErro(""); await salvarLead(null, fd, nome); setNovo(false); recarregar(); } catch (e) { setErro((e as Error).message); } }}>
          <h2>Novo lead</h2>
          <CamposLead responsaveis={responsaveis} ehCamilla={ehCamilla} />
          <div className="linha mt"><button className="btn p" type="submit">Salvar lead</button></div>
        </form>
      )}

      {aba === "quadro" && (
        <>
          <div className="card mb">
            <div className="linha" style={{ flexWrap: "wrap", gap: 8 }}>
              <input type="text" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, loja ou origem" style={{ maxWidth: 280 }} />
              <select value={responsavel} onChange={(e) => setResponsavel(e.target.value)} style={{ maxWidth: 220 }}>
                <option value="">Todos que atendem</option>
                {responsaveis.map((r) => <option key={r}>{r}</option>)}
              </select>
              <select aria-label="Funil" value={funilFiltro} onChange={(e) => setFunilFiltro(e.target.value)} style={{ maxWidth: 220 }}>
                <option value="">Todos os funis</option>
                {Object.entries(FUNIS).map(([id, rotulo]) => <option key={id} value={id}>{rotulo}</option>)}
              </select>
              <button type="button" className={`chip${soAtrasados ? " escolhido" : ""}`} onClick={() => setSoAtrasados(!soAtrasados)}>Só contatos atrasados</button>
              <button type="button" className={`chip${soRevisar ? " escolhido" : ""}`} onClick={() => setSoRevisar(!soRevisar)}>Para a Camilla revisar</button>
              <button type="button" className={`chip${soCrivo ? " escolhido" : ""}`} onClick={() => setSoCrivo(!soCrivo)}>A validar no crivo ({aValidar.length})</button>
              <button type="button" className={`chip${soVetadas ? " escolhido" : ""}`} onClick={() => setSoVetadas(!soVetadas)}>Vetadas ({vetadas.length})</button>
            </div>
          </div>
          <div style={{ overflowX: "auto" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(250px, 1fr))", gap: 14, alignItems: "start" }}>
              {ETAPAS_LEAD.map((e) => {
                const da = visiveis.filter((l) => l.etapa === e).sort(ordenar);
                const valor = da.reduce((s, l) => s + (Number(l.valor_estimado) || 0), 0);
                return (
                  <div key={e}>
                    <div className="card card-borda" style={{ ["--c" as string]: COR_ETAPA[e], padding: 12, marginBottom: 10 }}>
                      <b>{e}</b> <span className="mudo">· {da.length}</span>{valor > 0 && <div className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>{moeda(valor)}</div>}
                    </div>
                    {da.length === 0 && <p className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>Ninguém aqui.</p>}
                    {da.map((l) => <Cartao key={l.id} l={l} />)}
                  </div>
                );
              })}
            </div>
          </div>
          <details className="mt">
            <summary className="btn s peq" style={{ display: "inline-flex" }}>Perdidos ({perdidos.length})</summary>
            <div className="mt" style={{ maxWidth: 420 }}>{perdidos.sort(ordenar).map((l) => <Cartao key={l.id} l={l} />)}</div>
          </details>
          <FormulariosRespondi formularios={dados.formularios} recarregar={recarregar} setErro={setErro} />
        </>
      )}

      {aba === "funil" && (
        <>
          <div className="chips mb">
            {PERIODOS.map((p) => <button key={p.id} type="button" className={`chip${periodo === p.id ? " escolhido" : ""}`} onClick={() => setPeriodo(p.id)}>{p.rotulo}</button>)}
          </div>
          <p className="ajuda mb">Leads criados no período. Cada etapa conta quem chegou até ela ou além; os perdidos ficam à parte.</p>
          <div className="grade g4 mb">
            <div className="card card-borda kpi" style={{ ["--c" as string]: "var(--blue)" }}><b>{f.total}</b><small>leads no período</small></div>
            <div className="card card-borda kpi" style={{ ["--c" as string]: "var(--green)" }}><b>{f.conversao.geral === null ? "—" : `${f.conversao.geral}%`}</b><small>chegaram a fechar</small></div>
            <div className="card card-borda kpi" style={{ ["--c" as string]: "var(--orange)" }}><b>{moeda(f.valorAberto)}</b><small>valor em negociação</small></div>
            <div className="card card-borda kpi" style={{ ["--c" as string]: "var(--purple)" }}><b>{moeda(f.valorFechado)}</b><small>valor fechado ({f.perdidos} perdidos)</small></div>
          </div>
          <div className="card">
            {ETAPAS_LEAD.map((e) => {
              const n = f.chegaram[e];
              const largura = f.chegaram.Novo ? Math.max(4, Math.round((n / f.chegaram.Novo) * 100)) : 4;
              const conv = e === "Novo" ? null : f.conversao[e];
              return (
                <div key={e} className="mb">
                  <div className="linha entre"><b>{e}</b><span>{n} {n === 1 ? "lead" : "leads"}{conv !== null && <span className="mudo"> · {conv}% da etapa anterior</span>}</span></div>
                  <div className="barra"><i style={{ width: `${largura}%`, background: COR_ETAPA[e] }} /></div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}

/** Novo toque ou edição de um toque. */
function FormToque({ t, salvar, cancelar }: { t?: Toque; salvar: (fd: FormData) => Promise<void>; cancelar?: () => void }) {
  const [erro, setErro] = useState("");
  return (
    <form className="mt" action={async (fd) => { setErro(""); try { await salvar(fd); } catch (e) { setErro((e as Error).message); } }}>
      {!t && <b style={{ fontSize: "var(--fs-apoio)" }}>Novo toque</b>}
      {erro && <div className="aviso mt">{erro}</div>}
      <div style={{ display: "grid", gap: 4 }}>
        <div><label className="rotulo">Data</label><input name="data" type="date" defaultValue={t?.data ?? new Date().toLocaleDateString("en-CA", { timeZone: "America/Recife" })} /></div>
        <div><label className="rotulo">Canal</label><select name="canal" defaultValue={t?.canal ?? ""} required><option value="" disabled>Escolha</option>{CANAIS_TOQUE.map((c) => <option key={c}>{c}</option>)}</select></div>
      </div>
      <label className="rotulo">O que aconteceu</label><textarea name="resumo" rows={2} defaultValue={t?.resumo ?? ""} />
      <div style={{ display: "grid", gap: 4 }}>
        <div><label className="rotulo">Próximo passo</label><input name="proximo_passo" defaultValue={t?.proximo_passo ?? ""} /></div>
        <div><label className="rotulo">Próximo contato</label><input name="proximo_contato" type="date" defaultValue={t?.proximo_contato ?? ""} /></div>
      </div>
      <p className="ajuda">Com data no próximo contato, o lead passa a mostrar essa data (dá para mudar depois em Editar).</p>
      <div className="linha" style={{ gap: 6 }}><button className="btn p peq" type="submit">{t ? "Salvar" : "Registrar toque"}</button>{cancelar && <button type="button" className="btn s peq" onClick={cancelar}>Cancelar</button>}</div>
    </form>
  );
}

/** Mapa simples: formulário do Respondi → funil. Resposta nova de um formulário daqui vira lead "A validar". */
function FormulariosRespondi({ formularios, recarregar, setErro }: { formularios: FormularioRespondi[]; recarregar: () => void; setErro: (s: string) => void }) {
  const [novoId, setNovoId] = useState("");
  const [novoFunil, setNovoFunil] = useState("presencial");
  const salvar = async (fn: () => Promise<void>) => { setErro(""); try { await fn(); recarregar(); } catch (e) { setErro((e as Error).message); } };
  return (
    <details className="card mt">
      <summary style={{ cursor: "pointer" }}><b>Formulários do Respondi que viram lead</b> <span className="mudo">({formularios.filter((x) => x.ativo).length} ligados)</span></summary>
      <p className="ajuda mt">Cada resposta nova de um formulário ligado aqui vira lead &quot;A validar&quot; no funil escolhido, sem repetir quem já está na base (confere WhatsApp e Instagram). Se a pessoa já é lead, a resposta entra nas anotações dela.</p>
      {formularios.map((x) => (
        <div key={x.form_id} className="linha" style={{ gap: 8, flexWrap: "wrap", padding: "6px 0", borderTop: "1px solid var(--line)" }}>
          <code style={{ minWidth: 90 }}>{x.form_id}</code>
          <select aria-label={`Funil do formulário ${x.form_id}`} value={x.funil} onChange={(e) => salvar(() => salvarFormulario(x.form_id, e.target.value, x.nome, x.ativo))} style={{ maxWidth: 240 }}>
            {Object.entries(FUNIS).filter(([id]) => id !== "historico").map(([id, r]) => <option key={id} value={id}>{r}</option>)}
          </select>
          <button type="button" className={`chip${x.ativo ? " escolhido" : ""}`} onClick={() => salvar(() => salvarFormulario(x.form_id, x.funil, x.nome, !x.ativo))}>{x.ativo ? "Ligado" : "Desligado"}</button>
          <button type="button" className="btn s peq" onClick={async () => { if (!(await confirmar(`Tirar o formulário ${x.form_id} da lista? As respostas novas dele deixam de virar lead.`))) return; salvar(() => excluirFormulario(x.form_id)); }}>Excluir</button>
        </div>
      ))}
      <div className="linha mt" style={{ gap: 8, flexWrap: "wrap" }}>
        <input value={novoId} onChange={(e) => setNovoId(e.target.value)} placeholder="Código do formulário (ex.: 5KUUbsp3)" style={{ maxWidth: 260 }} />
        <select aria-label="Funil do novo formulário" value={novoFunil} onChange={(e) => setNovoFunil(e.target.value)} style={{ maxWidth: 240 }}>
          {Object.entries(FUNIS).filter(([id]) => id !== "historico").map(([id, r]) => <option key={id} value={id}>{r}</option>)}
        </select>
        <button type="button" className="btn p peq" onClick={() => salvar(async () => { await salvarFormulario(novoId, novoFunil, null, true); setNovoId(""); })}>Ligar formulário</button>
      </div>
    </details>
  );
}
