"use client";

// Modelo de campanha com cenário (Ações do Mês, visão da equipe): o calendário dia a dia, o quadro do cenário (lojas
// escolhidas, ativadas e sem cenário) e a lista da Claudia para criar a campanha de cada loja ou registrar o cenário
// numa campanha que já está no ar. Nada é trocado sozinho: outra campanha no período vai para a Camilla decidir.
import { useState } from "react";
import { confirmar } from "@/components/Confirmar";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { dia } from "@/lib/formato";
import { somarDias, type Acao, type Etapa, type Material } from "@/lib/acoes-mes";
import {
  TIPOS_DIA, avisosDeLinguagem, buscarDiasDoModelo, campanhasDaLojaNoPeriodo, criarCampanhaDoCenario, diaModeloApagar, diaModeloSalvar,
  quadroDosCenarios, registrarCenario, tirarCenario, type CampanhaDaLoja, type DiaModelo,
} from "@/lib/campanha-cenario";
import { supabaseBrowser } from "@/lib/supabase/client";
import { exibirLoja } from "@/lib/nome-loja";

const NOME_TIPO = Object.fromEntries(TIPOS_DIA.map((t) => [t.id, t.nome])) as Record<DiaModelo["tipo"], string>;

function CamposDia({ d }: { d?: DiaModelo }) {
  return (
    <>
      <div className="grade g4" style={{ gap: 12 }}>
        <div><label className="rotulo">Tipo</label><select name="tipo" defaultValue={d?.tipo ?? "post"}>{TIPOS_DIA.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</select></div>
        <div><label className="rotulo">Dia (0 = abertura)</label><input type="number" name="dia" required defaultValue={d?.dia ?? 0} placeholder="-7" /></div>
        <div><label className="rotulo">Ordem no dia</label><input type="number" name="ordem" defaultValue={d?.ordem ?? 0} /></div>
        <div><label className="rotulo">Semana (só foco da semana)</label><input type="number" name="semana" defaultValue={d?.semana ?? ""} /></div>
        <div><label className="rotulo">Hora (post)</label><input type="text" name="hora" defaultValue={d?.hora ?? ""} placeholder="18:00" /></div>
        <div><label className="rotulo">Formato (post)</label><input type="text" name="formato" defaultValue={d?.formato ?? ""} placeholder="Reels, Carrossel, Stories" /></div>
        <div><label className="rotulo">Objetivo (post)</label><select name="objetivo" defaultValue={d?.objetivo ?? ""}><option value="">—</option><option>Atrair</option><option>Conectar</option><option>Vender</option></select></div>
        <div><label className="rotulo">% da meta (só conferência)</label><input type="number" name="meta_pct" defaultValue={d?.meta_pct ?? ""} /></div>
      </div>
      <label className="rotulo">Tema (título do post, do resumo ou da conferência)</label>
      <input type="text" name="tema" required defaultValue={d?.tema ?? ""} />
      <label className="rotulo">O que você precisa fazer (ou o texto do resumo, do foco da semana ou da conferência)</label>
      <textarea name="fazer" rows={3} defaultValue={d?.fazer ?? ""} />
      <label className="rotulo">Roteiro (post; começa com "DIA, DD/MM, ÀS HH"; a mensagem da lista vai depois de MENSAGEM DA LISTA DE TRANSMISSÃO:)</label>
      <textarea name="roteiro" rows={5} defaultValue={d?.roteiro ?? ""} />
      <label className="rotulo">Legenda pronta (post)</label>
      <textarea name="legenda" rows={3} defaultValue={d?.legenda ?? ""} />
      <label className="rotulo">Modelo do Montador (nome exato, opcional)</label>
      <input type="text" name="modelo" defaultValue={d?.modelo ?? ""} />
      <p className="ajuda">Preenchidos sozinhos na loja: {"{loja}"} e {"{whatsapp}"}. Nunca "sobrou" ou "sobras": últimas peças, últimas unidades, última chance, seleção final.</p>
    </>
  );
}

export function CalendarioDoModelo({ acao, etapas, materiais }: { acao: Acao; etapas: Etapa[]; materiais: Material[] }) {
  const [aviso, setAviso] = useState<{ ok?: string; erro?: string }>({});
  const { dados, recarregar } = useDados(() => buscarDiasDoModelo(acao.id), [acao.id]);
  if (!dados) return <Carregando />;
  const fazer = async (f: () => Promise<unknown>, ok: string) => { setAviso({}); try { await f(); setAviso({ ok }); recarregar(); } catch (e) { setAviso({ erro: (e as Error).message }); } };
  const linguagem = avisosDeLinguagem(acao, etapas, dados, materiais);
  return (
    <>
      <div className="secao">Calendário dia a dia · {dados.length}</div>
      <div className="card mb">
        <p className="ajuda" style={{ marginTop: 0 }}>Tudo conta a partir do dia principal ({dia(acao.data_acao)}). Ao liberar a campanha de uma loja, cada post vira um post dela (aparece na Campanha do mês e na Programação da semana, o mesmo post) e cada conferência vira um combinado com a data dela.</p>
        {linguagem.length > 0 && <div className="aviso mb"><b>Regra de linguagem:</b> troque "sobrou/sobras" em {linguagem.join(" · ")}.</div>}
        {aviso.ok && <div className="aviso ok mb">{aviso.ok}</div>}
        {aviso.erro && <div className="aviso mb">{aviso.erro}</div>}
        {dados.map((d) => (
          <details key={d.id} className="marcar" style={{ display: "block" }}>
            <summary style={{ cursor: "pointer" }}><b>Dia {d.dia > 0 ? `+${d.dia}` : d.dia}</b> · {dia(somarDias(acao.data_acao, d.dia))} · <span className="selo espera">{NOME_TIPO[d.tipo]}{d.tipo === "semana" ? ` ${d.semana}` : ""}</span> {d.tema}{d.hora ? ` · ${d.hora}` : ""}{d.formato ? ` · ${d.formato}` : ""}</summary>
            <form className="mt" action={(f) => fazer(() => diaModeloSalvar(acao.id, d.id, f), "Salvo.")}>
              <CamposDia d={d} />
              <div className="linha mt">
                <button className="btn p peq" type="submit">Salvar</button>
                <button className="btn s peq" type="button" onClick={async () => { if (await confirmar("Apagar este dia do calendário do modelo? As campanhas já liberadas nas lojas não mudam.")) fazer(() => diaModeloApagar(d.id), "Apagado."); }}>Apagar</button>
              </div>
            </form>
          </details>
        ))}
        <details className="mt"><summary className="btn s peq" style={{ display: "inline-flex" }}>+ Novo dia no calendário</summary>
          <form className="mt" action={(f) => fazer(() => diaModeloSalvar(acao.id, null, f), "Criado.")}><CamposDia /><div className="linha mt"><button className="btn p peq" type="submit">Criar</button></div></form>
        </details>
      </div>
    </>
  );
}

export function LojasDoCenario({ acao, etapas, materiais }: { acao: Acao; etapas: Etapa[]; materiais: Material[] }) {
  const { abrirPortal } = useEquipe();
  const mes = acao.data_acao.slice(0, 7);
  const [aviso, setAviso] = useState<{ ok?: string; erro?: string; conflito?: { loja: string; lista: { nome: string; status: string; inicio: string; fim: string }[] } }>({});
  const [portal, setPortal] = useState("");
  const [abertura, setAbertura] = useState(acao.data_acao);
  // O modelo do Cenário B também serve ao C (mesmo janeiro, sem o bazar): a Claudia escolhe o cenário da loja.
  const [cenarioLoja, setCenarioLoja] = useState(acao.cenario ?? "");
  const [daLoja, setDaLoja] = useState<CampanhaDaLoja[] | null>(null);
  const { dados, recarregar } = useDados(async () => {
    const [q, dias, { data: portais }] = await Promise.all([
      quadroDosCenarios(mes), buscarDiasDoModelo(acao.id),
      supabaseBrowser().from("portais").select("id, loja, tipo, lojas").eq("ativo", true).order("loja"),
    ]);
    return { q, dias, portais: (portais ?? []) as { id: string; loja: string; tipo: string | null; lojas: string[] | null }[] };
  }, [acao.id, mes]);
  if (!dados) return <Carregando />;
  if (!acao.cenario) return <div className="card mb"><p className="mudo" style={{ margin: 0 }}>Marque o cenário (A, B ou C) nos Dados da ação para usar este modelo como campanha-modelo das lojas.</p></div>;
  const deste = dados.q.modelos.find((m) => m.id === acao.id);
  const nomeLoja = (id: string) => exibirLoja(dados.portais.find((p) => p.id === id)?.loja ?? "");
  const escolher = async (id: string) => {
    setPortal(id); setDaLoja(null); setAviso({});
    if (id) setDaLoja(await campanhasDaLojaNoPeriodo(id, `${mes}-01`, somarDias(acao.fim, 0)));
  };
  const criar = async () => {
    setAviso({});
    try {
      const r = await criarCampanhaDoCenario({ portalId: portal, acao, etapas, dias: dados.dias, materiais, abertura, cenario: cenarioLoja || undefined });
      if (r.criada) { setAviso({ ok: `Campanha criada em rascunho para ${nomeLoja(portal)}. Ela entrou na sua fila (Liberações › Montagem da Claudia): confira e libere. Os posts e as conferências nascem na loja quando você liberar.` }); recarregar(); escolher(portal); }
      else setAviso({ conflito: { loja: nomeLoja(portal), lista: r.conflitos } });
    } catch (e) { setAviso({ erro: (e as Error).message }); }
  };
  return (
    <>
      <div className="secao">Cenário {acao.cenario} · lojas</div>
      <div className="card mb">
        <div className="grade g4 mb" style={{ gap: 8 }}>
          {dados.q.modelos.map((m) => (
            <div key={m.id} className="kpi"><small>Cenário {m.cenario} · {m.titulo}</small><b>{m.ativadas + m.escolhidas}</b><small className="mudo">{m.ativadas} ativada(s) · {m.escolhidas} esperando liberar</small></div>
          ))}
          <div className="kpi"><small>Lojas da mentoria sem cenário</small><b>{dados.q.semCenario.length}</b></div>
        </div>
        {aviso.ok && <div className="aviso ok mb">{aviso.ok}</div>}
        {aviso.erro && <div className="aviso mb">{aviso.erro}</div>}
        {aviso.conflito && (
          <div className="aviso mb"><b>Não criei: {aviso.conflito.loja} já tem campanha no período.</b> Leve para a Camilla decidir (nada é trocado sozinho):
            <ul style={{ margin: "6px 0 0" }}>{aviso.conflito.lista.map((c, i) => <li key={i}>{c.nome} · {c.status} · {dia(c.inicio)} a {dia(c.fim)}</li>)}</ul>
            Se for a mesma campanha do cenário, use "Registrar o cenário nesta campanha" abaixo.</div>
        )}
        <div className="tabela-wrap mb">
          <table className="tabela">
            <thead><tr><th>Loja</th><th>Campanha</th><th>Abertura</th><th>Situação</th><th /></tr></thead>
            <tbody>
              {(deste?.lojas ?? []).length === 0 && <tr><td colSpan={5} className="mudo">Nenhuma loja neste cenário ainda.</td></tr>}
              {(deste?.lojas ?? []).map((l) => (
                <tr key={l.campanha}>
                  <td><b>{l.loja}</b></td><td>{l.nome}</td><td>{l.abertura ? dia(l.abertura) : "—"}</td>
                  <td><span className={`selo ${l.status === "liberada" ? "feito" : "andamento"}`}>{l.status === "liberada" ? "ativada" : "escolhida, esperando liberar"}</span></td>
                  <td className="linha" style={{ gap: 6 }}>
                    <button className="btn s peq" type="button" onClick={() => abrirPortal(l.portal, `/campanha?id=${l.campanha}`)}>Abrir</button>
                    <button className="link-loja" type="button" onClick={async () => { if (await confirmar(`Tirar o registro do cenário ${acao.cenario} de ${l.loja}? A campanha continua como está.`)) { try { await tirarCenario(l.campanha); recarregar(); } catch (e) { setAviso({ erro: (e as Error).message }); } } }}>Tirar o registro</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h3 style={{ marginTop: 0 }}>Colocar uma loja neste cenário</h3>
        <div className="grade g3" style={{ gap: 12 }}>
          <div><label className="rotulo">Loja</label>
            <select value={portal} onChange={(e) => escolher(e.target.value)}>
              <option value="">Escolha a loja</option>
              {dados.portais.filter((p) => (p.tipo ?? "Mentoria") === "Mentoria").map((p) => <option key={p.id} value={p.id}>{exibirLoja(p.loja)}</option>)}
            </select></div>
          <div><label className="rotulo">Abertura (dia principal da loja)</label><input type="date" value={abertura} onChange={(e) => setAbertura(e.target.value)} /></div>
          {acao.cenario === "B" && <div><label className="rotulo">Cenário da loja</label><select value={cenarioLoja} onChange={(e) => setCenarioLoja(e.target.value)}><option value="B">B (com o bazar de fevereiro)</option><option value="C">C (sem bazar)</option></select></div>}
        </div>
        {portal && daLoja && (
          <div className="mt">
            {daLoja.length > 0 && (
              <div className="mb"><b>Campanhas desta loja no período:</b>
                {daLoja.map((c) => (
                  <div key={c.id} className="linha entre" style={{ gap: 8, padding: "6px 0", borderTop: "1px solid var(--line)", flexWrap: "wrap" }}>
                    <span>{c.nome} · {c.status} · {dia(c.inicio)} a {dia(c.fim)}{c.cenario ? ` · cenário ${c.cenario}` : ""}</span>
                    {!c.acao_id && <button className="btn s peq" type="button" onClick={async () => { if (await confirmar(`Registrar o cenário ${acao.cenario} em "${c.nome}"? A campanha não muda; só fica registrado que ela é o cenário desta loja.`)) { try { await registrarCenario(c.id, acao); setAviso({ ok: "Cenário registrado." }); recarregar(); escolher(portal); } catch (e) { setAviso({ erro: (e as Error).message }); } } }}>Registrar o cenário nesta campanha</button>}
                  </div>
                ))}
              </div>
            )}
            <button className="btn p peq" type="button" onClick={async () => { if (await confirmar(`Criar a campanha do cenário ${cenarioLoja || acao.cenario} para ${nomeLoja(portal)}, abrindo em ${dia(abertura)}? Ela nasce em rascunho, na sua fila para conferir e liberar.`)) criar(); }}>Criar a campanha da loja</button>
          </div>
        )}
      </div>
      <details className="card mb">
        <summary style={{ cursor: "pointer" }}><b>Lojas da mentoria sem cenário neste mês · {dados.q.semCenario.length}</b></summary>
        <div className="tabela-wrap mt">
          <table className="tabela">
            <thead><tr><th>Loja</th><th>Campanhas no mês (para a Camilla decidir)</th></tr></thead>
            <tbody>{dados.q.semCenario.map((l) => (
              <tr key={l.portal}><td><b>{l.loja}</b></td><td>{l.outras.length ? l.outras.map((c) => `${c.nome} (${c.status}, ${dia(c.inicio)}–${dia(c.fim)})`).join(" · ") : <span className="mudo">nenhuma</span>}</td></tr>
            ))}</tbody>
          </table>
        </div>
      </details>
    </>
  );
}
