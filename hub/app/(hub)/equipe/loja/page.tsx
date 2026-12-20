"use client";

// Ficha da loja: um lugar só para cada cliente. Resumo, conversas (com o histórico inteiro), jornada, reuniões e planos, acesso.
import { confirmar, avisar } from "@/components/Confirmar";
import Link from "next/link";
import { AcessosDaLoja } from "@/components/AcessosDaLoja";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Titulo } from "@/components/Titulo";
import { OQueAconteceu } from "@/components/OQueAconteceu";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { dataCurta, dataHora, haQuanto, hoje, moeda } from "@/lib/formato";
import { buscarFicha } from "@/lib/ficha-loja";
import { buscarLojas, linhaDoTempo } from "@/lib/contatos";
import { linkZap } from "@/lib/cs";
import { ProntaCs } from "@/components/ProntaCs";
import { Recolhivel } from "@/components/Recolhivel";
import { excluirCombinado, faltaNoCombinado, marcarImpacto, QUEM_OPCOES } from "@/lib/combinados";
import { ParaProximaReuniao } from "@/components/ParaProximaReuniao";
import { supabaseBrowser } from "@/lib/supabase/client";
import { VencidosDaLoja } from "@/components/VencidosDaLoja";
import { buscarVencidos } from "@/lib/vencidos";
import { ArquivosDaLoja } from "@/components/ArquivosDaLoja";
import { QuatroFrentes } from "@/components/QuatroFrentes";
import { FrasePessoas } from "@/components/FrasePessoas";
import { MapaDeFontes } from "@/components/MapaDeFontes";
import { EstadosDasAreas } from "@/components/EstadosDasAreas";
import { atrasadosDaEquipe, atrasadosDaLoja, termometroPelaRegra } from "@/lib/vencidos-calculo";
import { exibirLoja } from "@/lib/nome-loja";

const ABAS = [
  { id: "resumo", rotulo: "Resumo" },
  { id: "conversas", rotulo: "Conversas e histórico" },
  { id: "jornada", rotulo: "Jornada" },
  { id: "reunioes", rotulo: "Reuniões e planos" },
  { id: "arquivos", rotulo: "Arquivos" },
  { id: "acesso", rotulo: "Acesso e dados" },
] as const;
type Aba = (typeof ABAS)[number]["id"];

const COR_TERM: Record<string, string> = { Verde: "var(--status-ok)", Amarelo: "var(--status-atencao)", Vermelho: "var(--status-urgente)" };
const QUEM_C: Record<string, string> = { loja: "a loja", claudia: "a Claudia", camilla: "você (Camilla)", sistema: "o Hub" };
const ROTULO = { contato: "Contato", combinado: "Combinado", conversa: "Conversa interna", reuniao: "Reunião", entrega: "Entrega" } as const;
const diaDe = (iso: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Recife", weekday: "long", day: "2-digit", month: "2-digit" }).format(new Date(iso));

/** Sem loja escolhida: a lista para escolher (as acompanhadas primeiro). */
function Escolher() {
  const { dados } = useDados(() => buscarLojas(), []);
  const [busca, setBusca] = useState("");
  if (!dados) return <Carregando />;
  const lista = dados.filter((l) => l.loja.toLowerCase().includes(busca.toLowerCase()));
  return (
    <>
      <Titulo titulo="Ficha da loja" sub="Tudo de uma loja num lugar só: o resumo, as conversas, a jornada, as reuniões e o acesso." />
      <input type="search" placeholder="Buscar a loja" value={busca} onChange={(e) => setBusca(e.target.value)} className="mb" style={{ maxWidth: 360 }} />
      <div className="grade" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 10 }}>
        {lista.map((l) => (
          <Link key={l.id} href={`/equipe/loja?id=${l.id}`} className="card" style={{ padding: 12, textDecoration: "none", color: "inherit" }}>
            <b>{exibirLoja(l.loja)}</b>{l.acompanhada && <span className="selo andamento" style={{ marginLeft: 6 }}>acompanhada</span>}
          </Link>
        ))}
      </div>
    </>
  );
}

function Ficha({ id }: { id: string }) {
  const router = useRouter();
  // A aba vem da URL. useSearchParams fica fora da busca: chamado dentro dela, rodava uma vez por aba até achar
  // a escolhida, e o número de hooks mudava ao trocar de aba (erro de tela "Rendered fewer hooks").
  const abaUrl = useSearchParams().get("aba");
  const aba = (ABAS.find((a) => a.id === abaUrl)?.id ?? "resumo") as Aba;
  const { abrirPortal, conversas, aprova } = useEquipe();
  const { dados: carregado, recarregar } = useDados(async () => ({ f: await buscarFicha(id) }), [id]);
  const { dados: linha, recarregar: recarregarLinha } = useDados(() => linhaDoTempo(id, conversas), [id, conversas]);
  const { dados: vencidos, recarregar: recarregarVencidos } = useDados(() => buscarVencidos(id), [id]);
  if (!carregado) return <Carregando />;
  const f = carregado.f;
  if (!f) return <div className="card">Loja não encontrada. <Link href="/equipe/loja">Escolher outra</Link></div>;
  const p = f.portal;
  const ir = (a: Aba) => router.replace(`/equipe/loja?id=${id}&aba=${a}`);
  const atualizar = () => { recarregar(); recarregarLinha(); recarregarVencidos(); };
  const mudar = async (ids: string[], status: "aberto" | "feito") => {
    const { data, error } = await supabaseBrowser().from("loja_combinados").update(status === "feito" ? { status, feito_em: new Date().toISOString() } : { status }).in("id", ids).select("id, status");
    if (error) { avisar(error.message); return; }
    // A regra de origem segura no rascunho o que ainda não tem "impacta" ou dono executável: nunca sucesso silencioso.
    const presos = (data ?? []).filter((c) => c.status !== status).length;
    if (!data?.length) avisar("Não salvou: nada mudou no banco.");
    else if (presos) avisar(`${presos} ${presos === 1 ? "combinado continua" : "combinados continuam"} em rascunho: responda se impacta o resultado e quem faz.`);
    atualizar();
  };
  // Trocar o dono de um rascunho (dono executável) ou marcar a exceção da Camilla.
  const mudarDono = async (cid: string, parte: { quem?: string; excecao_camilla?: boolean }) => {
    const { data, error } = await supabaseBrowser().from("loja_combinados").update(parte).eq("id", cid).select("id");
    if (error || !data?.length) avisar(error?.message ?? "Não salvou: nada mudou no banco."); else atualizar();
  };
  const excluir = async (id: string) => { const { error } = await excluirCombinado(id); if (error) avisar(error.message); else atualizar(); };
  const impacto = async (id: string, v: boolean) => { const { data, error } = await marcarImpacto(id, v); if (error || !data?.length) avisar(error?.message ?? "Não salvou: nada mudou no banco."); else atualizar(); };
  // A pergunta de todo combinado da loja: vira o resultado (a Claudia acompanha) ou é rotina (o Hub lembra a loja)?
  const Impacto = ({ c }: { c: { id: string; quem: string; impacta: boolean | null } }) => c.quem !== "loja" ? null : (
    <span className="linha" style={{ gap: 4, flexWrap: "wrap", marginTop: 4 }} role="group" aria-label="Esse passo impacta o resultado?">
      <small className="mudo">Impacta o resultado?</small>
      <button type="button" className={`chip${c.impacta === true ? " escolhido" : ""}`} aria-pressed={c.impacta === true} onClick={() => impacto(c.id, true)}>Sim · Claudia acompanha</button>
      <button type="button" className={`chip${c.impacta === false ? " escolhido" : ""}`} aria-pressed={c.impacta === false} onClick={() => impacto(c.id, false)}>Rotina · o Hub lembra</button>
    </span>
  );
  const pct = f.mes.meta ? Math.round((f.mes.vendido / f.mes.meta) * 100) : null;
  // O termômetro é marcado à mão (Editar o portal › Ficha). Se a regra pede outra cor pelos combinados atrasados, a ficha avisa.
  const pelaRegra = vencidos ? termometroPelaRegra(vencidos) : null;
  const termo = f.ficha?.termometro ?? null;
  const revisarTermo = !!pelaRegra && termo !== pelaRegra && termo !== "Vermelho";
  const ultimoAcesso = f.acessos.map((a) => a.ultimo_acesso).filter(Boolean).sort().reverse()[0] ?? null;

  return (
    <>
      <p className="mb" style={{ marginTop: 0 }}><Link href="/equipe/loja">← Todas as lojas</Link></p>
      <Titulo titulo={exibirLoja(p.loja)} sub={[p.responsavel, p.tipo, f.ficha?.foco_curto].filter(Boolean).join(" · ")} />
      <div className="linha mb" style={{ gap: 8, flexWrap: "wrap" }}>
        {termo && <span className="selo" style={{ background: COR_TERM[termo] ?? "var(--soft)", color: "var(--fundo)" }} title="Termômetro marcado à mão pela equipe">{termo}</span>}
        {termo && <small className="mudo">termômetro marcado à mão{f.ficha?.termometro_em ? ` em ${dataCurta(f.ficha.termometro_em)}` : ""}</small>}
        <span className="mudo">{ultimoAcesso ? `entrou no Hub ${haQuanto(ultimoAcesso)}` : "ainda não entrou no Hub"}</span>
        {p.whatsapp && <a className="btn s peq" href={linkZap(p.whatsapp, "")} target="_blank" rel="noopener">WhatsApp</a>}
        <button type="button" className="btn s peq" onClick={() => abrirPortal(id, "/inicio")}>Abrir o portal da loja</button>
        <button type="button" className="btn s peq" onClick={() => abrirPortal(id, "/inicio", true)}>Ver como a loja</button>
        <Link className="btn s peq" href={`/equipe/central/cliente?id=${id}`}>Jornada da loja</Link>
        {/* A apresentação da entrega fica à mão de toda a equipe, também aqui na ficha. */}
        <Link className="btn p peq" href={`/equipe/central/apresentacao?id=${id}`}>▶ Apresentação da entrega</Link>
      </div>

      {revisarTermo && vencidos && (
        <div className="aviso mb">
          O termômetro está {termo ? `marcado à mão como ${termo}` : "sem cor"}, mas a loja tem {atrasadosDaLoja(vencidos).length} {atrasadosDaLoja(vencidos).length === 1 ? "combinado atrasado dela" : "combinados atrasados dela"}: pela regra, ela está {pelaRegra}. <Link href={`/equipe/portal?id=${id}`}>Revisar o termômetro</Link>
        </div>
      )}
      {vencidos && atrasadosDaEquipe(vencidos).length > 0 && (
        <div className="aviso mb">
          Pendência da equipe: {atrasadosDaEquipe(vencidos).length} {atrasadosDaEquipe(vencidos).length === 1 ? "combinado atrasado é nosso" : "combinados atrasados são nossos"} (Camilla, Claudia ou Hub). Não conta contra a loja no termômetro.
        </div>
      )}

      <div className="chips mb" role="tablist">
        {ABAS.map((a) => <button key={a.id} type="button" role="tab" aria-selected={aba === a.id} className={`chip${aba === a.id ? " escolhido" : ""}`} onClick={() => ir(a.id)}>{a.rotulo}</button>)}
      </div>

      {aba === "resumo" && (
        <>
          <ProntaCs portalId={id} acompanhada={p.cs_acompanha} aprova={aprova} mudou={atualizar} />
          {/* O estado da loja: as 4 frentes com número, frase e estado da fonte (os mesmos números da loja). */}
          <div className="secao">Como a loja está</div>
          <div className="mb"><QuatroFrentes portalId={id} /></div>
          <div className="mb"><EstadosDasAreas portalId={id} /></div>
          <FrasePessoas portalId={id} />
          <div className="grade g3 mb">
            <div className="kpi"><small>Vendas · peças</small><b style={{ fontSize: "var(--fs-numero-p)" }}>{f.mes.vendas} · {f.mes.pecas}</b><small className="mudo">{f.mes.dias} dias de caixa lançados</small></div>
            <div className="kpi"><small>Próxima reunião</small><b style={{ fontSize: "var(--fs-texto)" }}>{f.proxima ? dataHora(f.proxima.data) : "nenhuma marcada"}</b><small className="mudo">{f.proxima?.titulo ?? ""}</small></div>
            <div className="kpi"><small>Leitura da semana</small><b style={{ fontSize: "var(--fs-texto)" }}>{f.leitura ? (f.leitura.publicada ? "publicada" : "em rascunho") : "nenhuma"}</b><small className="mudo">{f.leitura ? `semana de ${dataCurta(f.leitura.semana)}` : ""}</small></div>
          </div>
          {f.ficha?.resultado_n1 && <div className="card mb"><small className="mudo">Resultado nº 1 (Contrato de Foco)</small><div>{f.ficha.resultado_n1}</div>{f.ficha.indicador && <small className="mudo">{f.ficha.indicador}</small>}</div>}
          <div className="card mb">
            <b>O que está pendente hoje</b>
            {!f.alertas.length && !f.lembretes.length && vencidos && !vencidos.length && <p className="mudo" style={{ margin: "4px 0 0" }}>Nada pendente com esta loja agora.</p>}
            {vencidos && vencidos.length > 0 && <div style={{ marginTop: 8 }}><VencidosDaLoja portalId={id} vencidos={vencidos} /></div>}
            {f.lembretes.map((l) => (
              <div key={l.id} style={{ padding: "6px 0", borderTop: "1px solid var(--line)" }}>
                <span>{l.texto}</span> <small className="mudo">· lembrete {l.quando ? dataCurta(l.quando) : ""}{l.quando && l.quando < hoje() ? " (atrasado)" : ""}</small>
              </div>
            ))}
            {f.alertas.map((a) => (
              <div key={a.chave} style={{ padding: "6px 0", borderTop: "1px solid var(--line)" }}>
                <div style={{ color: a.grave ? "var(--red)" : "inherit" }}>{a.txt}</div>
                {a.registro && <OQueAconteceu registro={{ portalId: id, tipo: a.registro.tipo, ref: a.registro.ref, loja: p.loja }} feito={atualizar} />}
              </div>
            ))}
          </div>
          <ParaProximaReuniao portalId={id} proxima={f.proxima} mudou={atualizar} />
          {f.rascunhos.length > 0 && aprova && (
            <Recolhivel id="ficha-rascunhos" cor="var(--orange)" titulo={`Combinados para revisar · ${f.rascunhos.length}`}
              extra={<button className="btn s peq" disabled={!f.rascunhos.some((c) => !faltaNoCombinado(c))} onClick={() => mudar(f.rascunhos.filter((c) => !faltaNoCombinado(c)).map((c) => c.id), "aberto")}>Liberar os prontos</button>}>
              <p className="ajuda" style={{ marginTop: 2 }}>Vieram da reunião gravada ou do histórico antigo. A loja só vê depois que você libera.</p>
              {f.rascunhos.map((c) => (
                <div key={c.id} className="linha entre" style={{ padding: "6px 0", borderTop: "1px solid var(--line)", gap: 8 }}>
                  <span>{c.texto} <small className="mudo">· {c.prazo ? `até ${dataCurta(c.prazo)}` : "sem prazo"}</small>
                    <span className="linha" style={{ gap: 6, flexWrap: "wrap", marginTop: 4 }}>
                      <small className="mudo">Quem faz</small>
                      <select aria-label="Quem faz" value={c.quem} onChange={(e) => mudarDono(c.id, { quem: e.target.value })} style={{ width: "auto" }}>{QUEM_OPCOES.map((q) => <option key={q.v} value={q.v}>{q.rotulo}</option>)}</select>
                      {c.quem === "camilla" && <label className="marcar"><input type="checkbox" checked={!!c.excecao_camilla} onChange={(e) => mudarDono(c.id, { excecao_camilla: e.target.checked })} /><span>Sou eu mesma que faço</span></label>}
                    </span>
                    <Impacto c={c} />
                    {faltaNoCombinado(c) && <small style={{ display: "block", color: "var(--red)" }}>{faltaNoCombinado(c)}</small>}
                  </span>
                  <span style={{ whiteSpace: "nowrap" }}>
                    <button className="btn p peq" disabled={!!faltaNoCombinado(c)} onClick={() => mudar([c.id], "aberto")}>Liberar</button>{" "}
                    <button className="btn s peq" onClick={async () => { if ((await confirmar("Excluir este combinado?"))) excluir(c.id); }}>Excluir</button>
                  </span>
                </div>
              ))}
            </Recolhivel>
          )}
          {f.combinados.length > 0 && (
            <Recolhivel id="ficha-combinados" titulo={`Combinados abertos · ${f.combinados.length}`}>
              {f.combinados.map((c) => (
                <div key={c.id} className="linha entre" style={{ padding: "4px 0", borderTop: "1px solid var(--line)", gap: 8 }}>
                  <span>{c.texto} <small className="mudo">· {QUEM_C[c.quem] ?? c.quem}{c.prazo ? ` · até ${dataCurta(c.prazo)}` : ""}{c.prazo && c.prazo < hoje() ? " (atrasado)" : ""}</small><br /><Impacto c={c} /></span>
                  <button className="btn s peq" onClick={() => mudar([c.id], "feito")}>Feito</button>
                </div>
              ))}
            </Recolhivel>
          )}
        </>
      )}

      {aba === "conversas" && (
        <>
          <div className="card mb">
            <b>Registrar</b>
            <p className="ajuda" style={{ marginTop: 2 }}>Conversou, tentou e não conseguiu, mandou mensagem ou decidiu que não precisava: tudo fica no histórico da loja.</p>
            <OQueAconteceu registro={{ portalId: id, tipo: "geral", ref: hoje(), loja: p.loja }} feito={atualizar} inicial="conversei" comCanal />
          </div>
          <div className="secao">Histórico da loja</div>
          <p className="ajuda" style={{ marginTop: 0 }}>Dia a dia: reuniões e o que ficou, combinados, entregas feitas para a loja, contatos e conversas.</p>
          {!linha ? <Carregando /> : !linha.length ? <p className="mudo">Nada registrado ainda.</p> : linha.map((i, n) => (
            <div key={n}>
              {(n === 0 || diaDe(linha[n - 1].quando) !== diaDe(i.quando)) && <div className="secao" style={{ textTransform: "capitalize", marginTop: n ? 18 : 0 }}>{diaDe(i.quando)}</div>}
              <div className={`card mb${i.tipo === "reuniao" || i.tipo === "entrega" ? " card-borda" : ""}`} style={{ padding: 12, ...(i.tipo === "reuniao" ? { ["--c" as string]: "var(--purple)" } : i.tipo === "entrega" ? { ["--c" as string]: "var(--feito)" } : {}) }}>
                <div className="linha entre" style={{ gap: 8 }}><b>{i.titulo}</b><small className="mudo">{ROTULO[i.tipo]} · {dataHora(i.quando)}</small></div>
                {i.texto && (i.tipo === "reuniao" && i.texto.length > 400
                  ? <details style={{ marginTop: 4 }}><summary style={{ cursor: "pointer" }}>{i.texto.slice(0, 200)}…</summary><div style={{ whiteSpace: "pre-wrap", marginTop: 4 }}>{i.texto}</div></details>
                  : <div style={{ whiteSpace: "pre-wrap", marginTop: 4 }}>{i.texto}</div>)}
                {i.ajuda && <span className="selo alerta">pediu ajuda</span>}
                {i.extra && <small className="mudo">{i.extra}</small>}
                {i.link && (i.link.startsWith("/")
                  ? <div className="mt"><button type="button" className="btn s peq" onClick={() => abrirPortal(id, i.link as string)}>Abrir como a loja vê</button></div>
                  : <div className="mt"><a className="btn s peq" href={i.link} target="_blank" rel="noopener">Abrir</a></div>)}
              </div>
            </div>
          ))}
        </>
      )}

      {aba === "jornada" && (
        <div className="card">
          <p style={{ marginTop: 0 }}>{f.ficha?.etapa ? <>Etapa <b>{f.ficha.etapa}</b> da jornada{f.ficha.situacao ? ` · ${f.ficha.situacao}` : ""}.</> : "Sem etapa marcada."}{f.ficha?.data_diagnostico ? ` Diagnóstico em ${dataCurta(f.ficha.data_diagnostico)}.` : ""}</p>
          <p className="mudo">O checklist de cada etapa, a passagem do Comercial, o contrato e as mensagens padrão.</p>
          <Link className="btn p peq" href={`/equipe/central/cliente?id=${id}`}>Abrir a jornada desta loja</Link>
        </div>
      )}

      {aba === "reunioes" && <ParaProximaReuniao portalId={id} proxima={f.proxima} mudou={atualizar} />}
      {aba === "reunioes" && (
        <div className="card">
          <p style={{ marginTop: 0 }}>Última reunião: {f.ultima ? `${f.ultima.titulo} · ${dataCurta(f.ultima.data)}` : "nenhuma registrada"}. Próxima: {f.proxima ? `${f.proxima.titulo} · ${dataHora(f.proxima.data)}` : "nenhuma marcada"}.</p>
          <div className="linha" style={{ gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="btn s peq" onClick={() => abrirPortal(id, "/leitura")}>Leitura da semana</button>
            <button type="button" className="btn s peq" onClick={() => abrirPortal(id, "/consultoria/reunioes")}>Reuniões de gestão</button>
            <button type="button" className="btn s peq" onClick={() => abrirPortal(id, `/planeje/mes?m=${hoje().slice(0, 7)}`)}>Planeje do mês</button>
            <button type="button" className="btn s peq" onClick={() => abrirPortal(id, "/gestao/caixa")}>Caixa</button>
            <button type="button" className="btn s peq" onClick={() => abrirPortal(id, "/plano")}>Plano de ação</button>
          </div>
        </div>
      )}

      {aba === "arquivos" && <ArquivosDaLoja portalId={id} />}

      {aba === "acesso" && (
        <div className="card">
          {/* A CS cria e libera acesso, dá nova senha e cria o login da vendedora aqui mesmo, com registro de quem fez. */}
          <AcessosDaLoja portalId={id} loja={p.loja} />
          <h3 className="mt">Mapa de fontes</h3>
          <MapaDeFontes portalId={id} />
          <p className="mudo mt">Para mudar os dados do portal, o passo da jornada ou a Ficha (Contrato de Foco):</p>
          <Link className="btn s peq" href={`/equipe/portal?id=${id}`}>Editar o portal</Link>
        </div>
      )}
    </>
  );
}

function Pagina() {
  const id = useSearchParams().get("id") ?? "";
  return id ? <Ficha id={id} /> : <Escolher />;
}

export default function FichaDaLoja() {
  return <Suspense fallback={<Carregando />}><Pagina /></Suspense>;
}
