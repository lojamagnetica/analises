"use client";

import { avisar } from "@/components/Confirmar";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Titulo } from "@/components/Titulo";
import { MinhaArea } from "@/components/MinhaArea";
import { Excluir } from "@/components/Excluir";
import { KitLojasMagneticas } from "@/components/KitLojasMagneticas";
import { KitCamillaRibeiro } from "@/components/KitCamillaRibeiro";
import { BASE } from "@/lib/config";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { dia, hoje } from "@/lib/formato";
import { useMarcarMinhaArea } from "@/lib/minha-area";
import { somarDias } from "@/lib/acoes-mes";
import { DIAS_SEMANA, diaDaSemana, segundaDe } from "@/lib/instagram";
import {
  FORMATOS_CASA, PERFIS, STATUS_CASA, apagarPost, criarPost, ehCarrossel, listarPosts, perfisVisiveis, salvarPost, taxaEnvio,
  type Perfil, type PostCasa, type StatusCasa,
} from "@/lib/conteudo-casa";

const ABAS = [
  { id: "semana", rotulo: "Semana" },
  { id: "prontos", rotulo: "Roteiros e carrosséis prontos" },
  { id: "ideias", rotulo: "Banco de ideias" },
  { id: "resultados", rotulo: "Resultados" },
  { id: "marca", rotulo: "Marca e artes" },
] as const;
type Aba = (typeof ABAS)[number]["id"];

const GRUPOS: [string, (f: string) => boolean][] = [
  ["Todos", () => true],
  ["Carrosséis", (f) => ehCarrossel(f)],
  ["Split-screen", (f) => /split/i.test(f)],
  ["Reels", (f) => /reel/i.test(f)],
  ["Frases", (f) => /frase/i.test(f)],
  ["Stories", (f) => /stories/i.test(f)],
];

const seloStatus = (s: StatusCasa) => (s === "Postado" ? "feito" : s === "Ideia" ? "espera" : s === "Planejado" ? "alerta" : "andamento");

/** Excluir um conteúdo que passou do tempo ou não serviu, direto da lista. */
const apagar = (p: PostCasa, aoFim: () => void) => (
  <Excluir pergunta={`Excluir "${p.titulo || p.gancho || "este post"}"? Não dá para desfazer.`} fazer={() => apagarPost(p.id)} aoFim={aoFim} />
);

function Cartao({ p, perfil, aoExcluir, mover }: { p: PostCasa; perfil: Perfil; aoExcluir: () => void; mover?: (data: string) => void }) {
  return (
    <div draggable={!!mover} onDragStart={(e) => { e.dataTransfer.setData("text/plain", p.id); e.dataTransfer.effectAllowed = "move"; }}>
    <Link href={`/empresa/conteudo/post?id=${p.id}&perfil=${perfil}`} className="card" style={{ padding: 12, textDecoration: "none", color: "inherit", display: "block", opacity: p.status === "Postado" ? 0.7 : 1 }}>
      <div className="linha entre" style={{ gap: 4 }}>
        <small><b>{p.horario ?? "—"}</b> · {p.formato}</small>
        <span className={`selo ${seloStatus(p.status)}`} style={{ fontSize: "var(--fs-legenda)" }}>{p.status}</span>
      </div>
      <div style={{ fontWeight: 700, margin: "6px 0 2px", fontSize: "var(--fs-texto-p)", color: "var(--ink)" }}>{p.titulo || p.gancho || "Post sem título"}</div>
      {p.gancho && p.titulo && <small className="mudo" style={{ display: "block" }}>{p.gancho}</small>}
      {(p.funcao || p.palavra_chave) && <small className="mudo">{[p.funcao, p.palavra_chave && `palavra ${p.palavra_chave}`].filter(Boolean).join(" · ")}</small>}
    </Link>
    <div className="linha entre" style={{ marginTop: 2, gap: 6, flexWrap: "nowrap" }}>
      {/* Trocar o dia sem abrir o post (no computador, também dá para arrastar o cartão). */}
      {mover ? (
        <label className="linha" style={{ gap: 4, fontSize: "var(--fs-apoio)", alignItems: "center" }}>
          <span className="mudo">Mover para</span>
          <input type="date" value={p.data ?? ""} style={{ padding: "2px 4px", fontSize: "var(--fs-apoio)", width: 130 }} onChange={(e) => { if (e.target.value && e.target.value !== p.data) mover(e.target.value); }} />
        </label>
      ) : <span />}
      {apagar(p, aoExcluir)}
    </div>
    </div>
  );
}

function Conteudo() {
  const hub = useEquipe();
  const router = useRouter();
  const params = useSearchParams();
  // A Camilla vê os três perfis; a Claudia, só o calendário dela.
  const visiveis = perfisVisiveis(hub.aprova, hub.perfilConteudo);
  const pedido = params.get("perfil") as Perfil | null;
  // O perfil da Camilla mora na área particular dela (Meu conteúdo e marca), fora do Conteúdo da casa.
  const daCasa = hub.aprova ? visiveis.filter((p) => p !== "camilla") : visiveis;
  const perfil: Perfil = pedido && visiveis.includes(pedido) ? pedido : daCasa[0] ?? visiveis[0] ?? "camilla";
  const minhaArea = hub.aprova && perfil === "camilla";
  useMarcarMinhaArea(minhaArea && hub.estudio);
  const soMeu = visiveis.length === 1;
  const aba = (ABAS.find((a) => a.id === params.get("aba"))?.id ?? "semana") as Aba;
  const ir = (p: Perfil, a: Aba) => router.replace(`/empresa/conteudo?perfil=${p}&aba=${a}`);
  const [segunda, setSegunda] = useState(segundaDe(hoje()));
  const [grupo, setGrupo] = useState("Todos");
  const [busca, setBusca] = useState("");
  const [nova, setNova] = useState({ titulo: "", gancho: "", formato: FORMATOS_CASA[0] });
  const { dados: posts, recarregar } = useDados(() => listarPosts(perfil), [perfil]);
  const [alvo, setAlvo] = useState<string | null>(null);
  const mover = async (id: string, data: string) => { try { await salvarPost(id, { data }); recarregar(); } catch (e) { avisar((e as Error).message); } };
  const cfg = PERFIS[perfil];

  const novoPost = async (extra: Partial<PostCasa>) => {
    const id = await criarPost({ perfil, status: "Planejado", formato: FORMATOS_CASA[0], ...extra });
    router.push(`/empresa/conteudo/post?id=${id}&perfil=${perfil}`);
  };

  return (
    <>
      {minhaArea ? <MinhaArea aba={aba === "marca" ? "marca" : "conteudo"} /> : soMeu || !hub.aprova ? (
        <>
          <Titulo titulo="Meu calendário de conteúdos" sub="Seus conteúdos estratégicos: ideias, roteiros, legendas e o dia de cada post. Só você e a Camilla veem e alimentam este espaço." />
          <Link className="btn s peq mb" href="/empresa/conteudo/marca">Kit da marca Lojas Magnéticas →</Link>
        </>
      ) : (
        <>
          <Titulo titulo="Conteúdo da casa" sub="Planejamento, roteiros e carrosséis prontos da empresa e o calendário da Claudia. O seu perfil fica em Meu conteúdo e marca, só para você." />
          <div className="linha mb" style={{ gap: 8, flexWrap: "wrap" }}>
            <Link className="btn s peq" href="/empresa/conteudo/pautas">Pautas quentes das lojas →</Link>
            <Link className="btn s peq" href="/empresa/conteudo/marca">Kit da marca Lojas Magnéticas →</Link>
          </div>
        </>
      )}

      {!soMeu && !minhaArea && <div className="grade g3 mb">
        {daCasa.map((p) => (
          <button key={p} type="button" className="card" onClick={() => ir(p, aba)}
            style={{ textAlign: "left", cursor: "pointer", display: "flex", gap: 14, alignItems: "center", borderColor: p === perfil ? "var(--red)" : undefined, boxShadow: p === perfil ? "0 0 0 1px var(--red)" : undefined }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`${BASE}${PERFIS[p].avatar}`} alt="" style={{ width: 46, height: 46, borderRadius: "50%", objectFit: "cover", filter: "grayscale(1)" }} />
            <div>
              <b style={{ color: "var(--ink)" }}>{PERFIS[p].titulo.split(" · ")[0]}</b>
              <div className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>{PERFIS[p].arroba}</div>
            </div>
          </button>
        ))}
      </div>}

      {!(minhaArea && aba === "marca") && <div className="chips mb">
        {ABAS.filter((a) => a.id !== "marca" || perfil === "magnetica").map((a) => (
          <button key={a.id} type="button" className="chip" aria-pressed={a.id === aba} onClick={() => ir(perfil, a.id)}
            style={a.id === aba ? { borderColor: "var(--red)", color: "var(--red)", fontWeight: 700 } : undefined}>{a.rotulo}</button>
        ))}
      </div>}

      {aba === "marca" && perfil === "magnetica" ? <KitLojasMagneticas /> : aba === "marca" && perfil === "camilla" ? <KitCamillaRibeiro /> : !posts ? <Carregando /> : aba === "semana" ? (() => {
        const domingo = somarDias(segunda, 6);
        const daSemana = posts.filter((p) => p.data && p.data >= segunda && p.data <= domingo);
        const dias = Array.from({ length: 7 }, (_, i) => somarDias(segunda, i));
        // Prontos ainda sem data não aparecem na semana: um atalho leva até eles.
        const semData = posts.filter((p) => !p.data && p.status !== "Ideia" && (p.conteudo || p.legenda || p.montagem?.slides?.length)).length;
        return (
          <>
            {semData > 0 && (
              <div className="aviso mb linha entre">
                <span>{semData === 1 ? "1 roteiro ou carrossel pronto ainda sem data." : `${semData} roteiros e carrosséis prontos ainda sem data.`}</span>
                <button type="button" className="btn p peq" onClick={() => ir(perfil, "prontos")}>Ver os prontos →</button>
              </div>
            )}
            <div className="card mb">
              <div className="linha entre">
                <div className="linha" style={{ gap: 6 }}>
                  <button type="button" className="btn s peq" aria-label="Semana anterior" onClick={() => setSegunda(somarDias(segunda, -7))}>←</button>
                  <b>Semana de {dia(segunda).slice(0, 5)} a {dia(domingo).slice(0, 5)}</b>
                  <button type="button" className="btn s peq" aria-label="Próxima semana" onClick={() => setSegunda(somarDias(segunda, 7))}>→</button>
                  {segunda !== segundaDe(hoje()) && <button type="button" className="btn s peq" onClick={() => setSegunda(segundaDe(hoje()))}>Hoje</button>}
                </div>
                <span className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>{daSemana.length} posts na semana · {cfg.arroba}</span>
              </div>
              <div className="linha mt" style={{ gap: 6 }}>
                {STATUS_CASA.filter((s) => s !== "Ideia").map((s) => <span key={s} className="chip">{s}: {daSemana.filter((p) => p.status === s).length}</span>)}
              </div>
            </div>
            <div className="grade" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: 12 }}>
              {dias.map((d) => {
                const doDia = daSemana.filter((p) => p.data === d);
                return (
                  <div key={d} style={{ background: d === hoje() ? "var(--accent-soft)" : "var(--soft)", borderRadius: 14, padding: 10, outline: alvo === d ? "2px dashed var(--red)" : "none" }}
                    onDragOver={(e) => { e.preventDefault(); if (alvo !== d) setAlvo(d); }} onDragLeave={() => setAlvo((a) => (a === d ? null : a))}
                    onDrop={(e) => { e.preventDefault(); setAlvo(null); const id = e.dataTransfer.getData("text/plain"); if (id && posts.find((x) => x.id === id)?.data !== d) mover(id, d); }}>
                    <div className="linha entre" style={{ marginBottom: 8 }}>
                      <b>{DIAS_SEMANA[diaDaSemana(d)]} · {dia(d).slice(0, 5)}</b>
                      {d === hoje() && <span className="selo andamento">hoje</span>}
                    </div>
                    <div style={{ display: "grid", gap: 8 }}>
                      {doDia.map((p) => <Cartao key={p.id} p={p} perfil={perfil} aoExcluir={recarregar} mover={(nova) => mover(p.id, nova)} />)}
                      {!doDia.length && <small className="mudo">Sem post ainda.</small>}
                      <button type="button" className="btn s peq" onClick={() => novoPost({ data: d })}>+ post</button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        );
      })() : aba === "prontos" ? (() => {
        const filtro = GRUPOS.find((g) => g[0] === grupo)![1];
        const termo = busca.trim().toLowerCase();
        const lista = posts
          .filter((p) => p.status !== "Ideia" && (p.conteudo || p.legenda) && filtro(p.formato))
          .filter((p) => !termo || `${p.titulo} ${p.gancho} ${p.angulo} ${p.conteudo}`.toLowerCase().includes(termo))
          .sort((a, b) => (b.data ?? "").localeCompare(a.data ?? ""));
        return (
          <>
            <div className="card mb">
              <div className="chips">
                {GRUPOS.map(([g, f]) => (
                  <button key={g} type="button" className="chip" aria-pressed={g === grupo} onClick={() => setGrupo(g)}
                    style={g === grupo ? { borderColor: "var(--red)", color: "var(--red)" } : undefined}>
                    {g} · {posts.filter((p) => p.status !== "Ideia" && (p.conteudo || p.legenda) && f(p.formato)).length}
                  </button>
                ))}
              </div>
              <input type="text" className="mt" placeholder="Buscar por tema, gancho ou palavra" value={busca} onChange={(e) => setBusca(e.target.value)} />
            </div>
            {!lista.length && <p className="mudo">Nada pronto aqui ainda. Quando um post tiver roteiro ou slides, ele aparece nesta lista.</p>}
            <div className="grade" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 12 }}>
              {lista.map((p) => (
                <div key={p.id}>
                  <small className="mudo">{p.data ? `${DIAS_SEMANA[diaDaSemana(p.data)]} ${dia(p.data).slice(0, 5)}` : "Sem data"}</small>
                  <Cartao p={p} perfil={perfil} aoExcluir={recarregar} />
                </div>
              ))}
            </div>
          </>
        );
      })() : aba === "ideias" ? (() => {
        const ideias = posts.filter((p) => p.status === "Ideia");
        return (
          <>
            <form className="card mb" onSubmit={async (e) => {
              e.preventDefault();
              if (!nova.titulo.trim() && !nova.gancho.trim()) return;
              await criarPost({ perfil, status: "Ideia", titulo: nova.titulo.trim(), gancho: nova.gancho.trim(), formato: nova.formato });
              setNova({ ...nova, titulo: "", gancho: "" }); recarregar();
            }}>
              <h3>Nova ideia</h3>
              <div className="grade g3" style={{ gap: "0 12px" }}>
                <div><label className="rotulo">Tema</label><input type="text" value={nova.titulo} onChange={(e) => setNova({ ...nova, titulo: e.target.value })} /></div>
                <div><label className="rotulo">Gancho</label><input type="text" value={nova.gancho} onChange={(e) => setNova({ ...nova, gancho: e.target.value })} placeholder="X não é Y. É Z." /></div>
                <div><label className="rotulo">Formato</label><select value={nova.formato} onChange={(e) => setNova({ ...nova, formato: e.target.value })}>{FORMATOS_CASA.map((f) => <option key={f}>{f}</option>)}</select></div>
              </div>
              <div className="linha mt"><button className="btn p" type="submit">Guardar ideia</button></div>
            </form>
            {!ideias.length && <p className="mudo">Nenhuma ideia guardada.</p>}
            <div className="grade" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 12 }}>
              {ideias.map((p) => (
                <div key={p.id} className="card" style={{ padding: 12 }}>
                  <small className="mudo">{p.formato}</small>
                  <div style={{ fontWeight: 700, margin: "4px 0", color: "var(--ink)" }}>{p.titulo || p.gancho}</div>
                  {p.titulo && p.gancho && <small className="mudo" style={{ display: "block" }}>{p.gancho}</small>}
                  {p.angulo && <small className="mudo" style={{ display: "block", marginTop: 4 }}>{p.angulo}</small>}
                  <div className="linha mt" style={{ gap: 6 }}>
                    <Link className="btn s peq" href={`/empresa/conteudo/post?id=${p.id}&perfil=${perfil}`}>Abrir</Link>
                    <button type="button" className="btn p peq" onClick={async () => { await salvarPost(p.id, { status: "Planejado", data: p.data ?? hoje() }); router.push(`/empresa/conteudo/post?id=${p.id}&perfil=${perfil}`); }}>Planejar</button>
                    {apagar(p, recarregar)}
                  </div>
                </div>
              ))}
            </div>
          </>
        );
      })() : (() => {
        const postados = posts.filter((p) => p.status === "Postado").sort((a, b) => (taxaEnvio(b) ?? -1) - (taxaEnvio(a) ?? -1));
        return (
          <div className="card">
            <h3>Envios por alcance</h3>
            <p className="mudo" style={{ fontSize: "var(--fs-texto-p)" }}>A métrica-norte: quanto do alcance virou envio. Lance os números na sexta e veja os campeões no topo.</p>
            {!postados.length ? <p className="mudo">Nenhum post marcado como Postado ainda.</p> : (
              <div className="tabela-wrap">
                <table className="tabela">
                  <thead><tr><th>Dia</th><th>Post</th><th>Formato</th><th>Alcance</th><th>Envios</th><th>Envios/alcance</th></tr></thead>
                  <tbody>
                    {postados.map((p) => {
                      const t = taxaEnvio(p);
                      return (
                        <tr key={p.id}>
                          <td>{p.data ? dia(p.data).slice(0, 5) : "—"}</td>
                          <td><Link href={`/empresa/conteudo/post?id=${p.id}&perfil=${perfil}`}>{p.titulo || p.gancho}</Link></td>
                          <td>{p.formato}</td>
                          <td><input type="number" min={0} defaultValue={p.alcance ?? ""} style={{ width: 110 }} onBlur={async (e) => { await salvarPost(p.id, { alcance: e.target.value ? Number(e.target.value) : null }); recarregar(); }} /></td>
                          <td><input type="number" min={0} defaultValue={p.envios ?? ""} style={{ width: 90 }} onBlur={async (e) => { await salvarPost(p.id, { envios: e.target.value ? Number(e.target.value) : null }); recarregar(); }} /></td>
                          <td><b>{t == null ? "—" : `${t.toFixed(2).replace(".", ",")}%`}</b></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })()}
    </>
  );
}

export default function Pagina() {
  return <Suspense fallback={<Carregando />}><Conteudo /></Suspense>;
}
