"use client";
import { Ampliar } from "@/components/Ampliar";

import { confirmar, avisar } from "@/components/Confirmar";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { CarrosselTweet } from "@/components/CarrosselTweet";
import { MontadorCarrossel } from "@/components/MontadorCarrossel";
import { Copiar } from "@/components/Copiar";
import { Texto } from "@/components/Texto";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { dia } from "@/lib/formato";
import { DIAS_SEMANA, diaDaSemana } from "@/lib/instagram";
import {
  FORMATOS_CASA, FUNCOES, HORARIOS, PERFIS, STATUS_CASA, apagarPost, ehCarrossel, lerPost, lerSlides, salvarPost, subirMidias, taxaEnvio,
  type PostCasa, type StatusCasa,
} from "@/lib/conteudo-casa";

/** Um trecho do material pelo título da seção (ex.: "Teleprompter"), sem o título. */
function secao(md: string, nome: string) {
  const m = md.replace(/\r/g, "").match(new RegExp(`(^|\\n)## ${nome}[^\\n]*\\n([\\s\\S]*?)(?=\\n## |$)`, "i"));
  return m ? m[2].trim() : "";
}

/** Subir o vídeo ou as imagens prontas do post, direto do celular ou do computador. */
function SubirPronto({ p, aoFim }: { p: PostCasa; aoFim: () => void }) {
  const [msg, setMsg] = useState("");
  const tem = (p.midias?.length ?? 0) > 0;
  const subir = async (lista: FileList | null) => {
    const fs = [...(lista ?? [])]; if (!fs.length) return;
    setMsg(fs.length === 1 ? "Subindo o arquivo… (vídeo pode levar uns minutos)" : `Subindo ${fs.length} arquivos…`);
    try { await subirMidias(p, fs); setMsg("Pronto ✓"); aoFim(); }
    catch (e) { setMsg(`Não consegui subir: ${(e as Error).message}`); }
  };
  const tirar = async () => {
    if (!(await confirmar("Tirar o vídeo e as imagens prontas deste post?"))) return;
    try { await salvarPost(p.id, { midias: [] }); aoFim(); } catch (e) { setMsg((e as Error).message); }
  };
  return (
    <div className="card mb linha entre" style={{ flexWrap: "wrap", gap: 8 }}>
      <span><b>{tem ? "Trocar ou somar arquivos prontos" : "Subir o vídeo ou as imagens prontas"}</b>{msg && <span className="mudo" style={{ fontSize: "var(--fs-apoio)" }}> · {msg}</span>}</span>
      <span className="linha" style={{ gap: 8 }}>
        <label className="btn p peq" style={{ cursor: "pointer" }}>
          {tem ? "Subir mais" : "Escolher arquivo"}
          <input type="file" accept="video/*,image/*" multiple style={{ display: "none" }} onChange={(e) => subir(e.target.files)} />
        </label>
        {tem && <button type="button" className="btn s peq" onClick={tirar}>Tirar os arquivos</button>}
      </span>
    </div>
  );
}

function Editar({ p, aoSalvar }: { p: PostCasa; aoSalvar: () => void }) {
  const router = useRouter();
  const [f, setF] = useState(p);
  const [aviso, setAviso] = useState("");
  const campo = <K extends keyof PostCasa>(k: K, v: PostCasa[K]) => setF({ ...f, [k]: v });
  const editorias = PERFIS[p.perfil].editorias;
  return (
    <details className="card mt" open={!p.conteudo && !p.legenda}>
      <summary style={{ cursor: "pointer" }}><b>Editar o post</b> <span className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>· dia, formato, gancho, material e legenda</span></summary>
      <div className="grade g3 mt" style={{ gap: "0 12px" }}>
        <div><label className="rotulo">Dia</label><input type="date" value={f.data ?? ""} onChange={(e) => campo("data", e.target.value || null)} /></div>
        <div><label className="rotulo">Horário</label><select value={f.horario ?? ""} onChange={(e) => campo("horario", e.target.value || null)}><option value="">—</option>{[...new Set([...HORARIOS, f.horario ?? ""])].filter(Boolean).map((h) => <option key={h}>{h}</option>)}</select></div>
        <div><label className="rotulo">Formato</label><select value={f.formato} onChange={(e) => campo("formato", e.target.value)}>{[...new Set([...FORMATOS_CASA, f.formato])].map((x) => <option key={x}>{x}</option>)}</select></div>
        <div><label className="rotulo">Função</label><select value={f.funcao ?? ""} onChange={(e) => campo("funcao", e.target.value || null)}><option value="">—</option>{[...new Set([...FUNCOES, f.funcao ?? ""])].filter(Boolean).map((x) => <option key={x}>{x}</option>)}</select></div>
        <div><label className="rotulo">Editoria</label><select value={f.editoria ?? ""} onChange={(e) => campo("editoria", e.target.value || null)}><option value="">—</option>{[...new Set([...editorias, f.editoria ?? ""])].filter(Boolean).map((x) => <option key={x}>{x}</option>)}</select></div>
        <div><label className="rotulo">Palavra-chave</label><input type="text" value={f.palavra_chave ?? ""} onChange={(e) => campo("palavra_chave", e.target.value.toUpperCase() || null)} placeholder="só no último slide e no comentário" /></div>
      </div>
      <label className="rotulo">Tema</label><input type="text" value={f.titulo} onChange={(e) => campo("titulo", e.target.value)} />
      <label className="rotulo">Gancho</label><input type="text" value={f.gancho} onChange={(e) => campo("gancho", e.target.value)} />
      <label className="rotulo">Ângulo e prática</label><textarea rows={3} value={f.angulo} onChange={(e) => campo("angulo", e.target.value)} />
      <label className="rotulo">Material pronto</label>
      <textarea rows={14} value={f.conteudo} onChange={(e) => campo("conteudo", e.target.value)} style={{ fontFamily: "ui-monospace, Menlo, monospace", fontSize: "var(--fs-apoio)" }} />
      <p className="ajuda">Carrossel: um slide por bloco, no padrão <b>**Slide 1 (gancho):** texto</b> e <b>**Slide 2 · Prática 1: título.**</b> com a explicação na linha de baixo. Reel: seção <b>## Teleprompter</b> com uma frase por linha.</p>
      <label className="rotulo">Legenda</label><textarea rows={7} value={f.legenda} onChange={(e) => campo("legenda", e.target.value)} />
      <label className="rotulo">Comentário fixado</label><input type="text" value={f.comentario_fixado ?? ""} onChange={(e) => campo("comentario_fixado", e.target.value || null)} />
      {aviso && <div className="aviso mt">{aviso}</div>}
      <div className="linha mt">
        <button type="button" className="btn p" onClick={async () => {
          setAviso("");
          try {
            // A montagem é salva só pelo montador (senão uma versão antiga apagaria os ajustes).
            const { id: _id, montagem: _m, ...resto } = f;
            await salvarPost(p.id, resto); aoSalvar();
          } catch (e) { setAviso((e as Error).message); }
        }}>Salvar</button>
        <button type="button" className="btn s" onClick={async () => {
          if (!(await confirmar("Apagar este post?"))) return;
          await apagarPost(p.id); router.replace(`/empresa/conteudo?perfil=${p.perfil}`);
        }}>Apagar</button>
      </div>
    </details>
  );
}

const ehVideo = (u: string) => /\.(mp4|mov|m4v|webm)($|\?)/i.test(u);

/** Vídeo pronto no card, tocado a partir do arquivo já baixado (tipo video/mp4, que o Safari do iPhone aceita). */
function VideoPronto({ arquivo, url }: { arquivo: File | null | "erro"; url: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!arquivo || arquivo === "erro") return;
    const obj = URL.createObjectURL(arquivo); setSrc(obj);
    return () => URL.revokeObjectURL(obj);
  }, [arquivo]);
  const estilo = { width: "100%", aspectRatio: "9 / 16", objectFit: "cover" as const, borderRadius: 8, border: "1px solid var(--borda)", background: "#000" };
  if (arquivo === "erro") return <a href={url} target="_blank" rel="noreferrer" style={{ ...estilo, display: "grid", placeItems: "center", color: "#fff", fontSize: "var(--fs-apoio)" }}>Abrir o vídeo</a>;
  if (!src) return <div style={{ ...estilo, display: "grid", placeItems: "center", color: "#fff", fontSize: "var(--fs-apoio)" }}>Carregando o vídeo…</div>;
  return <video src={src} controls playsInline preload="metadata" style={estilo} />;
}

type Nav = Navigator & { canShare?: (d: { files: File[] }) => boolean };

/** Imagens e vídeos prontos (gravados pelo Claude no card). Os arquivos são baixados assim que o card abre:
 *  o iPhone só abre o compartilhar logo depois do toque, então no toque eles já precisam estar prontos. */
function ImagensProntas({ urls, nomeBase }: { urls: string[]; nomeBase: string }) {
  const [msg, setMsg] = useState("");
  const [arqs, setArqs] = useState<(File | null | "erro")[]>(() => urls.map(() => null));
  const [ver, setVer] = useState<number | null>(null);
  const temVideo = urls.some(ehVideo);
  const nomeDe = (i: number, u: string) => `${nomeBase}-${String(i + 1).padStart(2, "0")}.${ehVideo(u) ? "mp4" : /\.jpe?g($|\?)/i.test(u) ? "jpg" : "png"}`;
  // O GitHub entrega tudo como "application/octet-stream": o tipo certo vem da extensão, senão o vídeo vira .png e não abre.
  const tipoDe = (u: string, b: Blob) => (ehVideo(u) ? "video/mp4" : /\.jpe?g($|\?)/i.test(u) ? "image/jpeg" : b.type.startsWith("image/") ? b.type : "image/png");
  const chave = urls.join("|");
  useEffect(() => {
    let vivo = true;
    setArqs(urls.map(() => null));
    urls.forEach((u, i) => {
      fetch(u).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.blob(); })
        .then((b) => vivo && setArqs((v) => v.map((x, j) => (j === i ? new File([b], nomeDe(i, u), { type: tipoDe(u, b) }) : x))))
        .catch(() => vivo && setArqs((v) => v.map((x, j) => (j === i ? "erro" : x))));
    });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);
  const prontos = arqs.filter((f): f is File => f instanceof File);
  const carregando = arqs.some((f) => f === null);
  const baixar = (f: File) => {
    const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  // Sem nenhum await antes do share: o toque ainda vale e o iPhone abre o compartilhar.
  const compartilhar = (fs: File[], plano: () => void) => {
    const nav = navigator as Nav;
    if (fs.length && nav.canShare?.({ files: fs })) {
      nav.share({ files: fs }).then(() => setMsg("")).catch((e: Error) => { if (e.name !== "AbortError") plano(); });
      return;
    }
    plano();
  };
  const salvarTodas = () => {
    if (carregando) { setMsg(temVideo ? "O vídeo ainda está carregando. Toque de novo em alguns segundos." : "As imagens ainda estão carregando. Toque de novo em alguns segundos."); return; }
    setMsg("");
    compartilhar(prontos, () => {
      prontos.forEach((f, k) => setTimeout(() => baixar(f), k * 350));
      arqs.forEach((f, i) => { if (f === "erro") window.open(urls[i], "_blank"); });
    });
  };
  const salvarUma = (i: number) => {
    const f = arqs[i];
    if (f === null) { setMsg("Ainda carregando. Toque de novo em alguns segundos."); return; }
    if (f === "erro") { window.open(urls[i], "_blank"); return; }
    setMsg("");
    // Vídeo: abre o compartilhar com "Salvar vídeo"; se o celular não deixar, baixa ou abre o link.
    compartilhar([f], () => { try { baixar(f); } catch { window.open(urls[i], "_blank"); } });
  };
  return (
    <div className="card mb">
      <div className="linha entre">
        <h2 style={{ margin: 0 }}>{temVideo ? "Pronto para postar" : "Imagens prontas para postar"}</h2>
        <button type="button" className="btn p peq" onClick={salvarTodas} disabled={carregando} aria-busy={carregando}>
          {carregando ? "Carregando…" : `Salvar no celular (${urls.length})`}
        </button>
      </div>
      <p className="mudo" style={{ fontSize: "var(--fs-texto-p)" }}>{temVideo
        ? "No celular, o botão abre o compartilhar: escolha “Salvar vídeo” e “Salvar imagem”. Se não abrir, use “Baixar o vídeo” logo abaixo."
        : "Na ordem de postagem. No celular, o botão abre o compartilhar: escolha “Salvar imagens”. Também dá para tocar e segurar em cada uma."}</p>
      {msg && <div className="aviso">{msg}</div>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(120px, 1fr))", gap: 10, marginTop: 10 }}>
        {urls.map((u, i) => (
          <div key={u} style={{ display: "grid", gap: 4 }}>
            {ehVideo(u) ? <VideoPronto arquivo={arqs[i]} url={u} /> : (
              // eslint-disable-next-line @next/next/no-img-element
<<<<<<< HEAD
              <img src={u} alt={`Slide ${i + 1}`} loading="lazy" onClick={() => setVer(i)} title="Ver grande" style={{ width: "100%", aspectRatio: "4 / 5", objectFit: "cover", borderRadius: 8, border: "1px solid var(--linha, #e5e0d8)", cursor: "zoom-in" }} />
=======
              <img src={u} alt={`Slide ${i + 1}`} loading="lazy" onClick={() => setVer(i)} title="Ver grande" style={{ width: "100%", aspectRatio: "4 / 5", objectFit: "cover", borderRadius: 8, border: "1px solid var(--borda)", cursor: "zoom-in" }} />
>>>>>>> origin/main
            )}
            <button type="button" className="btn s peq" onClick={() => salvarUma(i)}>{ehVideo(u) ? "Baixar o vídeo" : `Baixar ${i + 1}`}</button>
          </div>
        ))}
      </div>
      <Ampliar itens={urls.map((u, i) => ({ src: u, video: ehVideo(u), nome: ehVideo(u) ? "Vídeo" : `Slide ${i + 1}` }))} indice={ver} aoMudar={setVer} aoBaixar={salvarUma} />
    </div>
  );
}

const nomeArquivo = (t: string) => (t || "post").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);

function Post() {
  const hub = useEquipe();
  const params = useSearchParams();
  const id = params.get("id") ?? "";
  const { dados, recarregar } = useDados(async () => ({ post: id ? await lerPost(id) : null }), [id]);
  const p = dados?.post;
  useEffect(() => { if (p) document.title = `${p.titulo || "Post"} · magnética.hub`; }, [p]);
  if (!dados) return <Carregando />;
  if (!p) return <p className="mudo">Post não encontrado. <Link href="/empresa/conteudo">Voltar</Link></p>;

  const cfg = PERFIS[p.perfil];
  const slides = ehCarrossel(p.formato) ? lerSlides(p.conteudo) : [];
  const teleprompter = secao(p.conteudo, "Teleprompter");
  const proximo = STATUS_CASA[STATUS_CASA.indexOf(p.status) + 1] as StatusCasa | undefined;
  const t = taxaEnvio(p);

  return (
    <>
      <Link className="voltar" href={`/empresa/conteudo?perfil=${p.perfil}`}>← Conteúdo · {cfg.arroba}</Link>
      <Titulo titulo={p.titulo || p.gancho || "Post sem título"} sub={[p.data && `${DIAS_SEMANA[diaDaSemana(p.data)]} ${dia(p.data)}`, p.horario, p.formato, p.funcao, p.editoria].filter(Boolean).join(" · ")} />

      <div className="card mb">
        <div className="linha entre">
          <div className="linha" style={{ gap: 8 }}>
            <select value={p.status} style={{ width: "auto" }} onChange={async (e) => { await salvarPost(p.id, { status: e.target.value as StatusCasa }); recarregar(); }}>
              {STATUS_CASA.map((s) => <option key={s}>{s}</option>)}
            </select>
            {proximo && <button type="button" className="btn p peq" onClick={async () => { await salvarPost(p.id, { status: proximo }); recarregar(); }}>Marcar: {proximo}</button>}
            {/* Dia e horário salvam na hora: o post vai para a semana escolhida no calendário. */}
            <label className="linha" style={{ gap: 6 }}><span className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>Dia</span>
              <input type="date" style={{ width: "auto" }} defaultValue={p.data ?? ""} key={`d${p.data}`}
                onChange={async (e) => { try { await salvarPost(p.id, { data: e.target.value || null }); recarregar(); } catch (x) { avisar((x as Error).message); } }} /></label>
            <label className="linha" style={{ gap: 6 }}><span className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>Horário</span>
              <select style={{ width: "auto" }} value={p.horario ?? ""}
                onChange={async (e) => { try { await salvarPost(p.id, { horario: e.target.value || null }); recarregar(); } catch (x) { avisar((x as Error).message); } }}>
                <option value="">—</option>{[...new Set([...HORARIOS, p.horario ?? ""])].filter(Boolean).map((h) => <option key={h}>{h}</option>)}
              </select></label>
          </div>
          <div className="linha" style={{ gap: 8 }}>
            {p.palavra_chave && <span className="chip">Palavra-chave: <b>{p.palavra_chave}</b></span>}
            {t != null && <span className="chip">Envios/alcance: <b>{t.toFixed(2).replace(".", ",")}%</b></span>}
          </div>
        </div>
        {p.gancho && <p className="mt" style={{ fontSize: "var(--fs-cartao)", fontWeight: 700, color: "var(--ink)", margin: "14px 0 4px" }}>{p.gancho}</p>}
        {p.angulo && <p className="mudo" style={{ margin: 0 }}>{p.angulo}</p>}
      </div>

      {p.montagem?.slides?.length ? (
        <MontadorCarrossel
          key={p.id}
          perfil={p.perfil}
          montagem={p.montagem}
          quem={hub.nome}
          arquivo={nomeArquivo(p.titulo)}
          aoSalvar={async (m) => { await salvarPost(p.id, { montagem: m }); }}
          aoAprovar={async (m) => { await salvarPost(p.id, { montagem: m, status: "Gravado ou arte pronta" }); recarregar(); }}
        />
      ) : null}

      {!p.montagem && <SubirPronto p={p} aoFim={recarregar} />}

      {(p.midias?.length ?? 0) > 0 && !p.montagem && (
        <ImagensProntas urls={p.midias!} nomeBase={(p.titulo || "post").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40)} />
      )}

      {slides.length > 0 && !(p.midias?.length) && !p.montagem && (
        <div className="card mb">
          <h2>Carrossel pronto</h2>
          <p className="mudo" style={{ fontSize: "var(--fs-texto-p)" }}>No modelo tweet validado do perfil, com o cabeçalho de {cfg.nome}. Baixe os PNGs e poste na ordem.</p>
          <CarrosselTweet slides={slides} nome={cfg.nome} arroba={cfg.arroba} avatar={cfg.avatar} arquivo={`carrossel-${(p.titulo || "post").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`} />
        </div>
      )}

      <div className="grade g2" style={{ alignItems: "start" }}>
        <div className="card">
          <div className="linha entre"><h2 style={{ margin: 0 }}>{slides.length ? "Texto dos slides" : "Roteiro"}</h2>{teleprompter && <Copiar texto={teleprompter} rotulo="Copiar teleprompter" />}</div>
          <div className="mt">{p.conteudo ? <Texto md={p.conteudo} /> : <p className="mudo">Ainda sem material. Use “Editar o post” para escrever ou colar.</p>}</div>
        </div>
        <div style={{ display: "grid", gap: 16 }}>
          <div className="card">
            <div className="linha entre"><h2 style={{ margin: 0 }}>Legenda</h2>{p.legenda && <Copiar texto={p.legenda} rotulo="Copiar legenda" />}</div>
            <p className="mt" style={{ whiteSpace: "pre-wrap", margin: "12px 0 0" }}>{p.legenda || <span className="mudo">Sem legenda ainda.</span>}</p>
          </div>
          {p.comentario_fixado && (
            <div className="card">
              <div className="linha entre"><h2 style={{ margin: 0 }}>Comentário fixado</h2><Copiar texto={p.comentario_fixado} rotulo="Copiar" /></div>
              <p className="mt" style={{ margin: "12px 0 0" }}>{p.comentario_fixado}</p>
            </div>
          )}
          {p.status === "Postado" && (
            <div className="card">
              <h2>Resultado</h2>
              <div className="grade g2" style={{ gap: "0 12px" }}>
                <div><label className="rotulo">Alcance</label><input type="number" min={0} defaultValue={p.alcance ?? ""} onBlur={async (e) => { await salvarPost(p.id, { alcance: e.target.value ? Number(e.target.value) : null }); recarregar(); }} /></div>
                <div><label className="rotulo">Envios</label><input type="number" min={0} defaultValue={p.envios ?? ""} onBlur={async (e) => { await salvarPost(p.id, { envios: e.target.value ? Number(e.target.value) : null }); recarregar(); }} /></div>
              </div>
            </div>
          )}
        </div>
      </div>

      <Editar key={p.id + p.status + p.conteudo.length + p.legenda.length} p={p} aoSalvar={recarregar} />
    </>
  );
}

export default function Pagina() {
  return <Suspense fallback={<Carregando />}><Post /></Suspense>;
}
