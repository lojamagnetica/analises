"use client";

import { CorrecoesInstagram } from "@/components/CorrecoesInstagram";
import { Icone } from "@/components/Icone";
import Link from "next/link";
import { useState } from "react";
import { Copiar } from "@/components/Copiar";
import { Excluir } from "@/components/Excluir";
import { Titulo } from "@/components/Titulo";
import { Trancado } from "@/components/Trancado";
import { Carregando, useDados, useEscondida, useLojaFoco, usePortal } from "@/lib/hub";
import { dia, hoje } from "@/lib/formato";
import { MESES } from "@/lib/conteudo";
import { somarDias } from "@/lib/acoes-mes";
import { faltaNoPost, temPassoDaLoja } from "@/lib/post-pronto";
import { variaveisDaLoja } from "@/lib/scripts";
import { supabaseBrowser } from "@/lib/supabase/client";
import { buscarPlanos, mesDoPlano, semanaDoDia } from "@/lib/plano-mes";
import { acaoDaSemana, ligarPosts, semanasLiberadasNoMes } from "@/lib/plano-mensal";
import { OBJETIVOS_DA_ACAO, lerTextoDaSemana } from "@/lib/plano-semanas-calculo";
import { buscarCampanhas, type Campanha } from "@/lib/campanha";
import { campanhaAtivada, statusCampanha } from "@/lib/acoes-mes";
import {
  COR_OBJETIVO, DIAS_SEMANA, OBJETIVOS, STATUS, agendaIcs, baixar, carregarConteudo, conteudoSalvar, datasProximas, diaDaSemana,
  gerarSemana, postApagar, postSalvar, postsCriar, roteirosDaLoja, segundaDe, type Ajustes, type MetodoConteudo, type Post,
  type Status,
} from "@/lib/instagram";

const ICONE_STATUS: Record<Status, string> = { Ideia: "spark", Roteiro: "pencil", Gravado: "video", Programado: "cal", Publicado: "check" };
const plural = (n: number, s: string) => `${n} ${s}${n === 1 ? "" : "s"}`;

/** O mês inteiro: um ponto por post (cor do objetivo, ícone da etapa), datas comerciais e lançamentos. Clicar no dia abre a semana. */
function Mes({ inicio, posts, datas, lancamentos, aoMudarMes, aoAbrirDia }: {
  inicio: string; posts: Post[]; datas: { mes: number; dia: number | null; titulo: string }[]; lancamentos: { titulo: string; data: string }[];
  aoMudarMes: (n: number) => void; aoAbrirDia: (d: string) => void;
}) {
  const [ano, mes] = inicio.split("-").map(Number);
  const ultimo = somarDias(`${mes === 12 ? ano + 1 : ano}-${String(mes === 12 ? 1 : mes + 1).padStart(2, "0")}-01`, -1);
  const comeco = segundaDe(inicio);
  const semanas = Math.ceil((Math.round((Date.parse(ultimo) - Date.parse(comeco)) / 86_400_000) + 1) / 7);
  const dias = Array.from({ length: semanas * 7 }, (_, i) => somarDias(comeco, i));
  const doMes = posts.filter((p) => p.data >= inicio && p.data <= ultimo);
  const datasDoMes = datas.filter((d) => d.mes === mes - 1 && d.dia != null);
  return (
    <div className="card mb">
      <div className="linha entre">
        <div className="linha" style={{ gap: 6 }}>
          <button type="button" className="btn s peq" aria-label="Mês anterior" onClick={() => aoMudarMes(-1)}>←</button>
          <b>{MESES[mes - 1]} de {ano}</b>
          <button type="button" className="btn s peq" aria-label="Próximo mês" onClick={() => aoMudarMes(1)}>→</button>
          {inicio !== hoje().slice(0, 8) + "01" && <button type="button" className="btn s peq" onClick={() => aoMudarMes(0)}>Hoje</button>}
        </div>
        <small className="mudo">{plural(doMes.length, "post")} no mês · {plural(doMes.filter((p) => p.status === "Publicado").length, "publicado")}</small>
      </div>
      <div className="linha mt" style={{ gap: 10, fontSize: "var(--fs-apoio)" }}>
        {OBJETIVOS.map((o) => <span key={o} className="linha" style={{ gap: 4 }}><i className="mes-ponto" style={{ ["--c" as string]: COR_OBJETIVO[o] }} />{o}</span>)}
        <span className="mudo">{STATUS.map((x, i) => <span key={x} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>{i ? " · " : ""}<Icone nome={ICONE_STATUS[x]} tamanho={14} />{x}</span>)}</span>
      </div>
      <div className="mes-grade mt">
        {[1, 2, 3, 4, 5, 6, 0].map((d) => <div key={d} className="mes-cab">{DIAS_SEMANA[d]}</div>)}
        {dias.map((d) => {
          const fora = d < inicio || d > ultimo;
          const ps = posts.filter((p) => p.data === d);
          const comerciais = fora ? [] : datasDoMes.filter((x) => x.dia === Number(d.slice(8)));
          const lanc = lancamentos.filter((l) => l.data === d);
          return (
            <button key={d} type="button" className={`mes-dia ${fora ? "fora" : ""} ${d === hoje() ? "hoje" : ""}`} onClick={() => aoAbrirDia(d)} aria-label={`Abrir a semana de ${dia(d)}`}>
              <b>{Number(d.slice(8))}</b>
              <span className="mes-pontos">
                {ps.map((p) => <span key={p.id} className="mes-ponto" title={`${p.objetivo} · ${p.status} · ${p.gancho || p.tema}`} style={{ ["--c" as string]: COR_OBJETIVO[p.objetivo] }}><Icone nome={ICONE_STATUS[p.status]} tamanho={14} /></span>)}
              </span>
              {comerciais.map((x) => <small key={x.titulo} className="mes-marca">{x.titulo}</small>)}
              {lanc.map((l) => <small key={l.titulo} className="mes-marca">{l.titulo}</small>)}
            </button>
          );
        })}
      </div>
      <p className="ajuda">Clique num dia para abrir a semana dele.</p>
    </div>
  );
}


/** Arquivos prontos e nada para produzir: mostra "Pronto" no lugar de "Roteiro". */
const prontoParaPostar = (p: Post) => p.status !== "Publicado" && (p.imagens?.length ?? 0) > 0 && !faltaNoPost(p) && !temPassoDaLoja(p);
function SeloPost({ p }: { p: Post }) {
  const pronto = prontoParaPostar(p);
  return <span className={`selo ${p.status === "Publicado" || pronto ? "feito" : p.status === "Ideia" ? "espera" : "andamento"}`} style={{ fontSize: "var(--fs-legenda)" }}>{pronto ? "Pronto" : p.status}</span>;
}

/** O que significa cada selo do post, em palavras da loja. */
function oQueFazer(p: Post) {
  if (p.status === "Publicado") return "Já foi postado.";
  if (prontoParaPostar(p)) return "A arte já está pronta: abra, salve no celular e poste.";
  if (faltaNoPost(p)) return `Quase pronto: ${faltaNoPost(p)}.`;
  if (p.status === "Ideia") return "É uma ideia do Hub: abra e troque o que está entre [ ] pelas suas peças.";
  return "Tem um passo para você (gravar, fotografar ou montar): abra para ver.";
}

const DIA_CHEIO = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

/** Primeira coisa da página: o que postar hoje (ou o próximo post), sem precisar procurar na semana. */
function PostsDeHoje({ posts }: { posts: Post[] }) {
  const hj = hoje();
  const deHoje = posts.filter((p) => p.data === hj);
  const proximoDia = deHoje.length ? null : posts.filter((p) => p.data > hj && p.status !== "Publicado").map((p) => p.data).sort()[0];
  const lista = deHoje.length ? deHoje : posts.filter((p) => p.data === proximoDia);
  return (
    <div className="card mb card-borda" style={{ ["--c" as string]: "var(--texto-apoio)" }}>
      <b>{deHoje.length ? `Para postar hoje · ${dia(hj).slice(0, 5)}` : proximoDia ? `Nada para hoje. O próximo post é ${DIA_CHEIO[diaDaSemana(proximoDia)]}, ${dia(proximoDia).slice(0, 5)}` : "Nada programado para hoje"}</b>
      {lista.length > 0 && (
        <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
          {[...lista].sort((x, y) => (x.hora ?? "").localeCompare(y.hora ?? "")).map((p) => (
            <Link key={p.id} href={`/conteudo/post?id=${p.id}`} className="card" style={{ padding: 12, display: "grid", gap: 4, textDecoration: "none", color: "inherit", borderLeft: `4px solid ${COR_OBJETIVO[p.objetivo]}` }}>
              <span className="linha entre" style={{ gap: 6 }}><small><b>{p.formato}</b>{p.hora ? ` · ${p.hora}` : ""}</small><SeloPost p={p} /></span>
              <span style={{ fontWeight: 700 }}>{p.gancho || p.tema}</span>
              <small className="mudo">{oQueFazer(p)}</small>
              <span className="btn p peq" style={{ justifySelf: "start", marginTop: 4 }}>Abrir o post</span>
            </Link>
          ))}
        </div>
      )}
      <details style={{ marginTop: 10 }}>
        <summary style={{ cursor: "pointer", fontSize: "var(--fs-apoio)" }}>O que quer dizer cada selo?</summary>
        <ul style={{ margin: "6px 0 0 18px", padding: 0, fontSize: "var(--fs-apoio)", display: "grid", gap: 4 }}>
          <li><span className="selo feito" style={{ fontSize: "var(--fs-legenda)" }}>Pronto</span> a arte ou o vídeo já estão prontos. Abra, toque em “Salvar no celular” e poste.</li>
          <li><span className="selo andamento" style={{ fontSize: "var(--fs-legenda)" }}>Roteiro</span> tem um passo seu antes de postar: gravar, fotografar ou montar o card. O post diz o que fazer.</li>
          <li><span className="selo espera" style={{ fontSize: "var(--fs-legenda)" }}>Ideia</span> sugestão do Hub para você adaptar. O que está entre [ ] você troca pelas suas peças; o que está entre ( ) é dica de gravação e não vai no vídeo.</li>
        </ul>
      </details>
    </div>
  );
}

function CartaoPost({ p, m, aoMudar, camp }: { p: Post; m: MetodoConteudo; aoMudar: () => void; camp?: Campanha }) {
  // Sem o Montador no menu, a arte se monta dentro do próprio post ("Abrir").
  const semMontador = useEscondida()("/conteudo/montador");
  const [aberto, setAberto] = useState(false);
  const [f, setF] = useState(p);
  const [erro, setErro] = useState("");
  const campo = <K extends keyof Post>(k: K, v: Post[K]) => setF({ ...f, [k]: v });
  const salvar = async (extra: Partial<Post> = {}) => {
    setErro("");
    try {
      const { id: _id, portal_id: _p, created_at: _c, imagens: _i, fazer: _f, ...resto } = { ...f, ...extra };
      await postSalvar(p.id, resto); setAberto(false); aoMudar();
    } catch (e) { setErro((e as Error).message); }
  };
  return (
    <div className="card" style={{ padding: 12, borderLeft: `4px solid ${COR_OBJETIVO[p.objetivo]}`, opacity: p.status === "Publicado" ? 0.7 : 1 }}>
      <div className="linha entre" style={{ gap: 4 }}>
        <small><b>{p.formato}</b> · {p.hora ?? ""}</small>
        <SeloPost p={p} />
      </div>
      <div style={{ fontWeight: 700, margin: "6px 0 2px", fontSize: "var(--fs-texto-p)" }}>{p.gancho || p.tema}</div>
      <small className="mudo">{p.tema}</small>
      {/* Post de campanha: o nome e o status único da campanha (o mesmo do Início, do Mural e da Campanha do mês). */}
      {camp && (() => { const st = statusCampanha(camp, campanhaAtivada(camp)); return <div className="mt" data-campanha-do-post><small className="mudo">Campanha: <b>{camp.nome}</b></small> <span className={`selo ${st.classe}`} data-status-campanha style={{ fontSize: "var(--fs-legenda)" }}>{st.texto}</span></div>; })()}
      {(p.imagens?.length ?? 0) > 0 && (faltaNoPost(p)
        ? <div className="mt"><span className="selo andamento" style={{ fontSize: "var(--fs-legenda)" }}>Falta: {faltaNoPost(p)}</span></div>
        : <div className="mt"><span className="selo feito" style={{ fontSize: "var(--fs-legenda)" }}>Pronto para postar · {p.imagens!.length} {p.imagens!.length === 1 ? "arquivo" : "arquivos"}</span></div>)}
      {(p.imagens?.length ?? 0) > 0 && p.legenda?.trim() && p.status !== "Publicado" && (
        <div className="mt legenda-no-cartao" data-legenda-no-cartao><small className="mudo">{p.formato === "Stories" ? "Texto do story" : "Legenda"}</small><p>{p.legenda.trim()}</p><Copiar leve texto={p.legenda.trim()} rotulo="Copiar legenda" /></div>
      )}
      {temPassoDaLoja(p) && p.status !== "Publicado" && <div className="mt"><span className="selo alerta" style={{ fontSize: "var(--fs-legenda)" }}>Tem um passo para você</span></div>}
      <div className="linha mt" style={{ gap: 6 }}>
        <Link className="btn p peq" href={`/conteudo/post?id=${p.id}`}>Abrir</Link>
        {p.status !== "Publicado" && p.formato !== "Reels" && !semMontador && <Link className="btn s peq" href={`/conteudo/montador?post=${p.id}`}>Montar no Montador</Link>}
        <button type="button" className="btn s peq" onClick={() => setAberto(!aberto)}>{aberto ? "Fechar edição" : "Editar aqui"}</button>
        {p.status !== "Publicado" && (
          <button type="button" className="btn s peq" onClick={() => salvar({ status: STATUS[STATUS.indexOf(p.status) + 1] })}>→ {STATUS[STATUS.indexOf(p.status) + 1]}</button>
        )}
      </div>
      {aberto && (
        <div className="mt">
          <div className="grade g2" style={{ gap: "0 8px" }}>
            <div><label className="rotulo">Dia</label><input type="date" value={f.data} onChange={(e) => campo("data", e.target.value)} /></div>
            <div><label className="rotulo">Hora</label><input type="time" value={f.hora ?? ""} onChange={(e) => campo("hora", e.target.value)} /></div>
            <div><label className="rotulo">Formato</label><select value={f.formato} onChange={(e) => campo("formato", e.target.value)}>{[...new Set([...m.formatos, f.formato])].map((x) => <option key={x}>{x}</option>)}</select></div>
            <div><label className="rotulo">Objetivo</label><select value={f.objetivo} onChange={(e) => campo("objetivo", e.target.value as Post["objetivo"])}>{OBJETIVOS.map((x) => <option key={x}>{x}</option>)}</select></div>
          </div>
          <label className="rotulo">Gancho (falado e escrito na tela)</label><input type="text" value={f.gancho} onChange={(e) => campo("gancho", e.target.value)} />
          <label className="rotulo">Roteiro</label><textarea rows={6} value={f.roteiro} onChange={(e) => campo("roteiro", e.target.value)} />
          <label className="rotulo">CTA</label><input type="text" value={f.cta} onChange={(e) => campo("cta", e.target.value)} />
          <label className="rotulo">Legenda</label><textarea rows={4} value={f.legenda} onChange={(e) => campo("legenda", e.target.value)} placeholder="Ocasião, faixa de preço, tamanhos e como comprar" />
          <div className="linha" style={{ gap: 6 }}>
            {f.legenda && <Copiar texto={f.legenda} rotulo="Copiar legenda" />}
          </div>
          <div className="grade g2" style={{ gap: "0 8px" }}>
            <div><label className="rotulo">Etapa</label><select value={f.status} onChange={(e) => campo("status", e.target.value as Post["status"])}>{STATUS.map((x) => <option key={x}>{x}</option>)}</select></div>
            <label className="marcar" style={{ alignSelf: "end" }}><input type="checkbox" checked={!!f.com_rosto} onChange={(e) => campo("com_rosto", e.target.checked)} /><span>Com você no vídeo</span></label>
          </div>
          {erro && <div className="aviso mt">{erro}</div>}
          <div className="linha mt" style={{ gap: 6 }}>
            <button type="button" className="btn p peq" onClick={() => salvar()}>Salvar</button>
            <Excluir pergunta="Apagar este post da programação?" fazer={() => postApagar(p.id)} aoFim={aoMudar} rotulo="Apagar" />
          </div>
        </div>
      )}
    </div>
  );
}

export default function Semana() {
  const { portal, pers, comoLoja, equipe } = usePortal();
  // Loja que recebe os posts prontos não monta a semana sozinha: o botão criaria ideias por cima da campanha.
  const semMontar = useEscondida()("montar-semana");
  const [segunda, setSegunda] = useState(segundaDe(hoje()));
  const [ajustes, setAjustes] = useState<Ajustes | null>(null);
  const [aviso, setAviso] = useState("");
  const [gravacao, setGravacao] = useState(false);
  const [vista, setVista] = useState<"semana" | "mes">("semana");
  const [mesInicio, setMesInicio] = useState(hoje().slice(0, 8) + "01");
  const [lojaFoco] = useLojaFoco();
  const { dados, recarregar } = useDados(async () => {
    const sb = supabaseBrowser();
    const [c, datas, planos, campanhas] = await Promise.all([
      carregarConteudo(portal.id, comoLoja, lojaFoco),
      sb.from("datas_comerciais").select("mes, dia, titulo"),
      buscarPlanos(portal.id).catch(() => []),
      buscarCampanhas(portal.id).catch(() => [] as Campanha[]),
    ]);
    // Lançamentos = a Campanha do mês (início da venda de cada campanha ativada da loja marcada). As ações do Planeje
    // antigo só entram nos meses que não têm campanha cadastrada (meses antigos), para nada sumir.
    const vale = (x: Campanha) => campanhaAtivada(x, equipe && !comoLoja) && (!lojaFoco || !x.loja || x.loja === lojaFoco);
    const daLoja = campanhas.filter(vale);
    const mesesComCampanha = new Set(daLoja.map((x) => x.inicio.slice(0, 7)));
    const doPlano = planos.flatMap((pl) => (pl.dados.acoes ?? []).filter((x) => x.titulo && x.inicio && !mesesComCampanha.has(x.inicio.slice(0, 7))).map((x) => ({ titulo: x.titulo, data: x.inicio })));
    return { ...c, planos, campanhas, datas: (datas.data ?? []) as { mes: number; dia: number | null; titulo: string }[], lancamentos: [...daLoja.map((x) => ({ titulo: x.nome, data: x.inicio })), ...doPlano] };
  }, [portal.id, comoLoja, lojaFoco, equipe]);
  // A ação do Plano Mensal que cai nesta semana (liberada pela Camilla): os posts da semana executam essa ação.
  const { dados: acao, recarregar: recarregarAcao } = useDados(async () => ({ item: await acaoDaSemana(portal.id, segunda, lojaFoco).catch(() => null),
    temSemanas: await semanasLiberadasNoMes(portal.id, somarDias(segunda, 3).slice(0, 7), lojaFoco).catch(() => false) }), [portal.id, segunda, lojaFoco]);
  if (!dados) return <Carregando />;
  const { m, a, conteudo } = dados;
  // No "ver como loja", esconde o que a loja ainda não vê (o banco já esconde para a própria loja).
  const posts = comoLoja && portal.conteudo_ate ? dados.posts.filter((p) => p.data <= portal.conteudo_ate!) : dados.posts;
  if (!a) return <Trancado titulo="Programação da semana" texto={m.textos.trancado} />;

  const aj: Ajustes = ajustes ?? conteudo.ajustes ?? {};
  const vars = variaveisDaLoja(pers.get(2)?.respostas, portal.loja);
  const domingo = somarDias(segunda, 6);
  // O plano do mês em que a semana cai (pela quinta-feira) e o foco dessa semana.
  const quinta = somarDias(segunda, 3);
  const plano = dados.planos.find((pl) => pl.mes === quinta.slice(0, 7));
  const semanaPlano = plano?.dados.semanas?.[semanaDoDia(Number(quinta.slice(8)))];
  const destaques = (plano?.dados.produtos ?? []).filter(Boolean);
  const daSemana = posts.filter((p) => p.data >= segunda && p.data <= domingo);
  const dias = Array.from({ length: 7 }, (_, i) => somarDias(segunda, i));
  const proximas = datasProximas(dados.datas, hoje(), 21);
  const lancamentos = dados.lancamentos.filter((l) => l.data >= hoje() && l.data <= somarDias(hoje(), 21));
  const reels = daSemana.filter((p) => p.formato !== "Stories" && p.status !== "Publicado");
  const listaGravacao = reels.map((p, i) => `${i + 1}. ${DIAS_SEMANA[diaDaSemana(p.data)]} ${dia(p.data).slice(0, 5)} · ${p.formato}\n   Gancho: ${p.gancho}\n${p.roteiro.split("\n").filter((l) => /\(|CENA|SLIDES|SEQUÊNCIA|OCASI/.test(l)).map((l) => `   ${l.trim()}`).join("\n")}`).join("\n\n");
  const salvarAjustes = async (n: Ajustes) => { setAjustes(n); await conteudoSalvar({ ...conteudo, ajustes: n }); };
  const roteiros = roteirosDaLoja(m, a);

  return (
    <>
      <Titulo titulo="Programação da semana" sub={m.textos.semana_sub} />
      <div className="chips mb" role="tablist">
        {(["semana", "mes"] as const).map((v) => (
          <button key={v} type="button" role="tab" aria-selected={vista === v} className={`chip ${vista === v ? "escolhido" : ""}`} onClick={() => setVista(v)}>{v === "semana" ? "Semana" : "Mês"}</button>
        ))}
      </div>
      {aviso && <div className="aviso ok mb">{aviso}</div>}
      <CorrecoesInstagram portalId={portal.id} />
      {vista === "semana" && <PostsDeHoje posts={posts} />}

      {vista === "mes" ? (
        <Mes inicio={mesInicio} posts={posts} datas={dados.datas} lancamentos={dados.lancamentos}
          aoMudarMes={(n) => {
            if (n === 0) { setMesInicio(hoje().slice(0, 8) + "01"); return; }
            const [y, mm] = mesInicio.split("-").map(Number);
            const t = y * 12 + (mm - 1) + n;
            setMesInicio(`${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}-01`);
          }}
          aoAbrirDia={(d) => { setSegunda(segundaDe(d)); setVista("semana"); }} />
      ) : (
      <>
      <div className="card mb">
        <div className="linha entre">
          <div className="linha" style={{ gap: 6 }}>
            <button type="button" className="btn s peq" aria-label="Semana anterior" onClick={() => setSegunda(somarDias(segunda, -7))}>←</button>
            <b>Semana de {dia(segunda).slice(0, 5)} a {dia(domingo).slice(0, 5)}</b>
            <button type="button" className="btn s peq" aria-label="Próxima semana" onClick={() => setSegunda(somarDias(segunda, 7))}>→</button>
            {segunda !== segundaDe(hoje()) && <button type="button" className="btn s peq" onClick={() => setSegunda(segundaDe(hoje()))}>Hoje</button>}
          </div>
          <div className="linha" style={{ gap: 6 }}>
            {!semMontar && <button type="button" className="btn p" disabled={domingo < hoje()} onClick={async () => {
              const lida = acao?.item ? lerTextoDaSemana(acao.item.texto) : null;
              const novos = gerarSemana({ m, analise: a, portalId: portal.id, segunda, ajustes: aj, existentes: posts, lancamentos: dados.lancamentos, datas: dados.datas, vars, destaques,
                acao: lida ? { ...lida, objetivos: OBJETIVOS_DA_ACAO[lida.acao] } : null });
              if (!novos.length) { setAviso("A semana já está montada. Apague um post para o Hub sugerir outro no lugar."); return; }
              await postsCriar(novos);
              // Os posts novos da semana já nascem ligados à ação do plano (a execução volta para o Plano Mensal).
              if (acao?.item) {
                const { data: semLigacao } = await supabaseBrowser().from("loja_posts").select("id").eq("portal_id", portal.id).gte("data", segunda).lte("data", somarDias(segunda, 6)).is("plano_item_id", null);
                await ligarPosts(((semLigacao ?? []) as { id: string }[]).map((x) => x.id), acao.item.id).catch(() => 0);
              }
              setAviso(`${novos.length} posts na semana. Abra cada um, ajuste com as suas peças e siga o checklist antes de postar.`); recarregar();
            }}>Montar a minha semana</button>}
            <button type="button" className="btn s" disabled={!daSemana.length} onClick={() => baixar(`posts-${segunda}.ics`, agendaIcs(daSemana, portal.loja))}>Colocar na agenda</button>
            <button type="button" className="btn s" disabled={!reels.length} onClick={() => setGravacao(!gravacao)}>Lista de gravação</button>
          </div>
        </div>
        <div className="linha mt" style={{ gap: 6 }}>
          {STATUS.map((s) => <span key={s} className="chip">{s}: {daSemana.filter((p) => p.status === s).length}</span>)}
          {OBJETIVOS.map((o) => <span key={o} className="chip" style={{ borderColor: COR_OBJETIVO[o], color: COR_OBJETIVO[o] }}>{o}: {daSemana.filter((p) => p.objetivo === o).length}</span>)}
        </div>
      </div>

      {vista === "semana" && acao?.item && (() => {
        const item = acao.item;
        const ligados = daSemana.filter((p) => p.plano_item_id === item.id);
        const soltos = daSemana.filter((p) => !p.plano_item_id);
        return (
          <div className="card mb card-borda" style={{ ["--c" as string]: "var(--red)" }}>
            <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
              <b>Ação do plano nesta semana</b>
              <Link className="link-loja" style={{ fontSize: "var(--fs-apoio)" }} href="/plano-mensal">Abrir o Plano Mensal →</Link>
            </div>
            <div style={{ marginTop: 4 }}>{item.texto}</div>
            <small className="mudo">{ligados.length} {ligados.length === 1 ? "post ligado" : "posts ligados"} a esta ação · {ligados.filter((p) => p.status === "Publicado").length} publicado(s). O que for gravado, programado e publicado volta para o Plano Mensal.</small>
            {soltos.length > 0 && (
              <div className="mt"><button type="button" className="btn s peq" onClick={async () => {
                try { await ligarPosts(soltos.map((p) => p.id), item.id); recarregar(); recarregarAcao(); } catch (e) { setAviso((e as Error).message); }
              }}>Ligar {soltos.length === 1 ? "o post" : `os ${soltos.length} posts`} desta semana a esta ação</button></div>
            )}
          </div>
        );
      })()}
      {/* Uma ação só na tela: a do Plano do mês. O foco do Planeje antigo só aparece nos meses sem semanas liberadas. */}
      {semanaPlano?.foco?.trim() && plano && acao && !acao.temSemanas && (
        <div className="card mb card-borda" style={{ ["--c" as string]: "var(--purple)" }}>
          <div className="linha entre">
            <b>Foco da semana · do Planeje antigo ({mesDoPlano(plano.mes).toLowerCase()})</b>
            <Link className="link-loja" style={{ fontSize: "var(--fs-apoio)" }} href={`/planeje/mes?m=${plano.mes}`}>Abrir o plano →</Link>
          </div>
          <div style={{ whiteSpace: "pre-wrap", marginTop: 4 }}>{semanaPlano.foco}</div>
          {semanaPlano.conteudo?.trim() && <div className="mudo" style={{ whiteSpace: "pre-wrap", marginTop: 6, fontSize: "var(--fs-texto-p)" }}><b>Conteúdo planejado:</b> {semanaPlano.conteudo}</div>}
          {destaques.length > 0 && !semMontar && <p className="ajuda" style={{ marginBottom: 0 }}>O &quot;Montar a minha semana&quot; já coloca os seus produtos em destaque ({destaques.join(", ")}) nos posts.</p>}
        </div>
      )}

      {gravacao && (
        <div className="card mb card-borda" style={{ ["--c" as string]: "var(--accent)" }}>
          <div className="linha entre"><b>Lista de gravação em lote · {reels.length} posts</b><Copiar texto={listaGravacao} rotulo="Copiar lista" /></div>
          <p className="ajuda">Uma manhã no provador, com luz natural, rende a semana. Separe as peças antes e grave na ordem.</p>
          <pre style={{ whiteSpace: "pre-wrap", fontFamily: "inherit", fontSize: "var(--fs-apoio)", margin: 0 }}>{listaGravacao}</pre>
        </div>
      )}

      {(proximas.length > 0 || lancamentos.length > 0) && (
        <div className="aviso mb">
          {lancamentos.map((l) => <div key={l.titulo}>{l.titulo} começa a vender em {dia(l.data)}: o Hub coloca stories de espera 3 dias e 1 dia antes.</div>)}
          {proximas.map((d) => <div key={d.titulo + d.data}>{d.titulo} em {dia(d.data)}: {m.textos.data_antes}</div>)}
        </div>
      )}

      <div className="grade" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: 12 }}>
        {dias.map((d) => {
          const doDia = daSemana.filter((p) => p.data === d);
          const ehHoje = d === hoje();
          return (
            <div key={d} style={{ background: ehHoje ? "var(--accent-soft)" : "var(--soft)", borderRadius: 14, padding: 10 }}>
              <div className="linha entre" style={{ marginBottom: 8 }}>
                <b>{DIAS_SEMANA[diaDaSemana(d)]} · {dia(d).slice(0, 5)}</b>
                {ehHoje && <span className="selo andamento">hoje</span>}
              </div>
              <div style={{ display: "grid", gap: 8 }}>
                {doDia.map((p) => <CartaoPost key={p.id + p.status + p.data} p={p} m={m} aoMudar={recarregar} camp={dados.campanhas.find((x) => x.id === p.campanha_id)} />)}
                {!doDia.length && <small className="mudo">{(aj.dias?.length ? aj.dias : [0, 1, 2, 3, 4, 5, 6]).includes(diaDaSemana(d)) ? "Sem post ainda." : "Dia sem postagem."}</small>}
                <button type="button" className="btn s peq" disabled={d < hoje()} onClick={async () => {
                  await postsCriar([{ portal_id: portal.id, data: d, hora: aj.hora || m.textos.hora_padrao, formato: "Reels", objetivo: "Atrair", tema: "Post novo", gancho: "", roteiro: "", legenda: "", cta: "", origem: "manual", status: "Ideia" }]);
                  recarregar();
                }}>+ post</button>
              </div>
            </div>
          );
        })}
      </div>
      </>
      )}

      <details className="card mt">
        <summary style={{ cursor: "pointer" }}><b>Ajustes da programação</b> <span className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>· dias, horário, cadência e série fixa</span></summary>
        <label className="rotulo">Dias de postar</label>
        <div className="chips">
          {[1, 2, 3, 4, 5, 6, 0].map((d) => {
            const lista = aj.dias?.length ? aj.dias : [0, 1, 2, 3, 4, 5, 6];
            const on = lista.includes(d);
            return <button key={d} type="button" className="chip" aria-pressed={on} style={on ? { borderColor: "var(--red)", color: "var(--red)" } : undefined} onClick={() => salvarAjustes({ ...aj, dias: on ? lista.filter((x) => x !== d) : [...lista, d] })}>{DIAS_SEMANA[d]}</button>;
          })}
        </div>
        <div className="grade g3" style={{ gap: 12 }}>
          <div><label className="rotulo">Horário do post principal</label><input type="time" value={aj.hora || m.textos.hora_padrao} onChange={(e) => salvarAjustes({ ...aj, hora: e.target.value })} /><p className="ajuda">{m.textos.hora_nota}</p></div>
          <div>
            <label className="rotulo">Cadência</label>
            <select value={aj.por_dia ?? 2} onChange={(e) => salvarAjustes({ ...aj, por_dia: Number(e.target.value) as 1 | 2 })}>
              <option value={2}>2 por dia: 1 reel + 1 post complementar</option>
              <option value={1}>1 por dia: só o reel</option>
            </select>
          </div>
          <div>
            <label className="rotulo">Série fixa da segunda-feira</label>
            <select value={aj.serie ?? ""} onChange={(e) => salvarAjustes({ ...aj, serie: e.target.value || undefined })}>
              <option value="">Padrão do método</option>
              {roteiros.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
            </select>
          </div>
        </div>
      </details>
    </>
  );
}
