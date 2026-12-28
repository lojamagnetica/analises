"use client";

// Página do post da loja, no mesmo jeito do calendário da Camilla:
// o que falta fazer (quando falta) → arquivos prontos para baixar → roteiro → legenda → postado → resultado.
import { confirmar } from "@/components/Confirmar";
import { faltaNoPost } from "@/lib/post-pronto";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Copiar } from "@/components/Copiar";
import { ModeloEditor } from "@/components/ModeloEditor";
import { lerModelo, listarModelos, type Modelo, type Valores } from "@/lib/modelos";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, usePortal } from "@/lib/hub";
import { dia } from "@/lib/formato";
import { variaveisDaLoja } from "@/lib/scripts";
import {
  DIAS_SEMANA, OBJETIVOS, STATUS, diaDaSemana, ehVideo, lerPostLoja, postApagar, postImagemBaixar, postImagemSubir, postImagemTirar,
  postImagemUrl, postSalvar, type ImagemPost, type Post,
} from "@/lib/instagram";

/** Links no texto (ex.: o vídeo de referência) viram clicáveis. */
function comLinks(t: string) {
  return t.split(/(https?:\/\/[^\s)]+)/g).map((p, i) => /^https?:\/\//.test(p)
    ? <a key={i} href={p} target="_blank" rel="noopener noreferrer" style={{ color: "var(--acento)", textDecoration: "underline" }}>{p}</a>
    : p);
}

/** Linhas "FOTO DE EXEMPLO:" e "VÍDEO DE REFERÊNCIA:" com link do Instagram: a loja vê o post ali mesmo, sem sair do Hub. */
function Exemplos({ roteiro }: { roteiro: string }) {
  const itens = roteiro.split("\n").flatMap((l) => {
    const m = l.match(/^\s*(FOTO DE EXEMPLO|VÍDEO DE REFERÊNCIA)\s*:\s*(https?:\/\/(?:www\.)?instagram\.com\/(?:[\w.]+\/)?(?:p|reel|reels)\/([\w-]+))\/?\s*(.*)$/i);
    return m ? [{ tipo: m[1].toUpperCase(), id: m[3], nota: m[4].trim() }] : [];
  });
  if (!itens.length) return null;
  return (
    <div className="card mb">
      <h3 style={{ marginTop: 0 }}>Veja como vai ficar</h3>
      <div className="grade" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 12 }}>
        {itens.map((x) => (
          <div key={x.id}>
            <p className="ajuda" style={{ margin: "0 0 6px" }}><b>{x.tipo.startsWith("FOTO") ? "Exemplo do seu Instagram" : "Vídeo de referência"}</b>{x.nota ? ` · ${x.nota}` : ""}</p>
            <iframe title={x.tipo} src={`https://www.instagram.com/p/${x.id}/embed/`} loading="lazy" style={{ width: "100%", height: 520, border: "1px solid var(--borda)", borderRadius: 12, background: "#fff" }} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** "Veja como vai ficar" com as artes prontas: o post do jeito que aparece no Instagram (feed ou story),
 *  passando as imagens na ordem, com o @ da loja e o começo da legenda. Substitui o exemplo quando o post já está pronto. */
function ComoVaiFicar({ p, imagens, loja, insta }: { p: Post; imagens: ImagemPost[]; loja: string; insta: string }) {
  const [urls, setUrls] = useState<string[]>([]);
  const [k, setK] = useState(0);
  const [tudo, setTudo] = useState(false);
  useEffect(() => {
    let vivo = true;
    Promise.all(imagens.map((i) => postImagemUrl(i.path))).then((u) => { if (vivo) setUrls(u); });
    return () => { vivo = false; };
  }, [imagens]);
  const story = /stor/i.test(p.formato);
  const n = imagens.length;
  const atual = imagens[Math.min(k, n - 1)];
  const nome = (insta || loja).replace(/^@/, "").toLowerCase().replace(/\s+/g, "");
  const legenda = (p.legenda ?? "").trim();
  const seta = (d: number, lado: "left" | "right") => (
    <button type="button" aria-label={d < 0 ? "Anterior" : "Próximo"} onClick={() => setK((x) => Math.max(0, Math.min(n - 1, x + d)))}
      style={{ position: "absolute", top: "50%", [lado]: 8, transform: "translateY(-50%)", width: 30, height: 30, borderRadius: "50%", border: 0, background: "rgba(255,255,255,.85)", cursor: "pointer", fontSize: "var(--fs-texto)", lineHeight: 1 }}>{d < 0 ? "‹" : "›"}</button>
  );
  const midia = urls[k]
    ? ehVideo(atual.nome)
      ? <video src={urls[k]} controls playsInline style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", background: "#000" }} />
      // eslint-disable-next-line @next/next/no-img-element
      : <img src={urls[k]} alt={`Imagem ${k + 1} de ${n}`} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
    : <div style={{ width: "100%", height: "100%", background: "#e8e4dc" }} />;
  return (
    <div className="card mb">
      <h3 style={{ marginTop: 0 }}>Veja como vai ficar</h3>
      <p className="ajuda" style={{ margin: "0 0 10px" }}>{story ? "Assim o story aparece no celular de quem te segue." : "Assim o post aparece no feed, com as artes que já estão prontas."}{n > 1 ? " Passe com as setas." : ""}</p>
      <div style={{ maxWidth: story ? 300 : 380, margin: "0 auto", border: "1px solid var(--borda)", borderRadius: story ? 18 : 10, overflow: "hidden", background: "#fff", color: "#111", fontFamily: "-apple-system, system-ui, sans-serif" }}>
        {!story && (
          <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 10px" }}>
            <span style={{ width: 28, height: 28, borderRadius: "50%", background: "linear-gradient(45deg,#f9ce34,#ee2a7b,#6228d7)", display: "grid", placeItems: "center" }}>
              <span style={{ width: 24, height: 24, borderRadius: "50%", background: "#fff", display: "grid", placeItems: "center", fontSize: "var(--fs-legenda)", fontWeight: 700 }}>{nome.slice(0, 1).toUpperCase()}</span>
            </span>
            <b style={{ fontSize: "var(--fs-apoio)" }}>{nome}</b>
          </div>
        )}
        <div style={{ position: "relative", aspectRatio: story ? "9 / 16" : "4 / 5", background: "#000" }}>
          {midia}
          {story && (
            <div style={{ position: "absolute", left: 0, right: 0, top: 0, padding: "8px 10px", background: "linear-gradient(rgba(0,0,0,.35),transparent)", color: "#fff" }}>
              <div style={{ display: "flex", gap: 3, marginBottom: 6 }}>{imagens.map((_, j) => <span key={j} style={{ flex: 1, height: 2, borderRadius: 2, background: j <= k ? "#fff" : "rgba(255,255,255,.4)" }} />)}</div>
              <b style={{ fontSize: "var(--fs-apoio)" }}>{nome}</b>
            </div>
          )}
          {k > 0 && seta(-1, "left")}
          {k < n - 1 && seta(1, "right")}
          {!story && n > 1 && <span style={{ position: "absolute", top: 10, right: 10, background: "rgba(0,0,0,.6)", color: "#fff", borderRadius: 12, fontSize: "var(--fs-legenda)", padding: "2px 8px" }}>{k + 1}/{n}</span>}
        </div>
        {!story && (
          <div style={{ padding: "8px 10px 10px", fontSize: "var(--fs-apoio)" }}>
            {n > 1 && <div style={{ display: "flex", justifyContent: "center", gap: 4, marginBottom: 6 }}>{imagens.map((_, j) => <span key={j} style={{ width: 6, height: 6, borderRadius: "50%", background: j === k ? "#0095f6" : "#c7c7c7" }} />)}</div>}
            {legenda
              ? <div style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}><b>{nome}</b> {tudo || legenda.length <= 120 ? legenda : <>{legenda.slice(0, 120).trimEnd()}… <button type="button" onClick={() => setTudo(true)} style={{ background: "none", border: 0, padding: 0, color: "#737373", cursor: "pointer", font: "inherit" }}>mais</button></>}</div>
              : <span style={{ color: "#737373" }}>Sem legenda ainda.</span>}
          </div>
        )}
      </div>
    </div>
  );
}

/** Junta o roteiro e a mensagem da lista de transmissão de volta num texto só. */
function juntarRoteiro(roteiro: string, msg: string) {
  return msg.trim() ? `${roteiro.trim()}\nMENSAGEM DA LISTA DE TRANSMISSÃO:\n${msg.trim()}` : roteiro.trim();
}

/** Os textos que o roteiro já escreveu para um modelo: Rótulo do campo "valor", na linha que cita o modelo. */
function textosDoRoteiro(linha: string, m: Modelo): Valores {
  const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const resto = linha.slice(linha.indexOf(m.nome) + m.nome.length);
  const v: Valores = {};
  for (const c of m.campos) {
    if (c.tipo === "foto") continue;
    const x = resto.match(new RegExp(`${esc(c.rotulo)}\\s*[:=]?\\s*“?"([^"]*)"`, "i")) ?? resto.match(new RegExp(`${esc(c.rotulo)}\\s*[:=]?\\s*“([^”]*)”`, "i"));
    if (x) v[c.chave] = x[1].replace(/\s+\/\s+/g, "\n");
  }
  return v;
}

/** Arquivos prontos (imagens e vídeos). A loja também sobe o que aprovou por fora. */
function Arquivos({ p, aoMudar }: { p: Post; aoMudar: () => void }) {
  const itens = p.imagens ?? [];
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const [editando, setEditando] = useState<{ img: ImagemPost; modelo: Modelo } | null>(null);
  // Montar aqui: os modelos da loja abrem dentro do post e o card pronto entra em "Pronto para postar".
  const [modelos, setModelos] = useState<Modelo[]>([]);
  const [criando, setCriando] = useState<Modelo | null>(null);
  const [outros, setOutros] = useState(false);
  // Rascunhos por modelo: trocar de modelo antes de salvar não perde as fotos nem o texto (fica guardado nesta aba do navegador).
  const chaveRasc = `rascunho-cards:${p.id}`;
  const [rascunhos, setRascunhos] = useState<Record<string, Valores>>(() => {
    try { return JSON.parse(sessionStorage.getItem(chaveRasc) ?? "{}"); } catch { return {}; }
  });
  const guardarRascunho = (id: string, val: Valores | null) => setRascunhos((r) => {
    const n = { ...r }; if (val) n[id] = val; else delete n[id];
    try { sessionStorage.setItem(chaveRasc, JSON.stringify(n)); } catch { /* foto grande demais para guardar: fica só na memória */ }
    return n;
  });
  useEffect(() => { listarModelos(p.portal_id).then(setModelos).catch(() => setModelos([])); }, [p.portal_id]);
  // Os modelos citados no roteiro, na ordem em que aparecem, vêm primeiro.
  const texto = `${p.roteiro ?? ""}\n${p.fazer ?? ""}`;
  const sugeridos = modelos.filter((m) => texto.includes(m.nome)).sort((a, b) => texto.indexOf(a.nome) - texto.indexOf(b.nome));
  const resto = modelos.filter((m) => !sugeridos.includes(m));
  // Carrossel montado slide a slide: o roteiro diz "SLIDE 1 · <modelo>:" ou "SLIDES 2 a 4 · <modelo>:".
  // Cada slide já vem com o texto do roteiro: Rótulo do campo "valor" (ex.: Estilo "A vaidosa"). O campo "numero" sai sozinho (1, 2, 3…).
  // Post de uma arte só: a linha "ARTE · <modelo>: …" do roteiro já traz o texto do card.
  const textoDaArte = (m: Modelo) => { const l = (p.roteiro ?? "").split("\n").find((x) => /^\s*ARTE\s*·/i.test(x) && x.includes(m.nome)); return l ? textosDoRoteiro(l, m) : undefined; };
  const plano: { n: number; modelo: Modelo; valores: Valores }[] = [];
  if (p.formato === "Carrossel") {
    const contagem: Record<string, number> = {};
    for (const linha of (p.roteiro ?? "").split("\n")) {
      const r = linha.match(/^\s*SLIDES?\s+(\d+)(?:\s*(?:a|-|até)\s*(\d+))?\s*·/i);
      const m = r && modelos.find((x) => linha.includes(x.nome));
      if (!r || !m) continue;
      const base = textosDoRoteiro(linha, m);
      for (let n = Number(r[1]); n <= Number(r[2] ?? r[1]); n++) {
        contagem[m.id] = (contagem[m.id] ?? 0) + 1;
        const valores = { ...base };
        if (m.campos.some((c) => c.chave === "numero") && !valores.numero) valores.numero = String(contagem[m.id]);
        plano.push({ n, modelo: m, valores });
      }
    }
    plano.sort((a, b) => a.n - b.n);
  }
  const doSlide = (n: number) => itens.find((i) => i.valores?.__slide === String(n));
  const prontos = plano.filter((v) => doSlide(v.n)).length;
  const [vaga, setVaga] = useState<number | null>(null);
  const vagaAtual = plano.find((v) => v.n === vaga) ?? null;
  const salvarSlide = async (png: Blob, valores: Valores) => {
    if (!vagaAtual) return;
    const n = vagaAtual.n;
    const nome = `${String(n).padStart(2, "0")}-slide.png`;
    const novo = await postImagemSubir(p.portal_id, p.id, new File([png], nome, { type: "image/png" }));
    const antigo = doSlide(n);
    const item: ImagemPost = { ...novo, nome, modelo_id: vagaAtual.modelo.id, valores: { ...valores, __slide: String(n) } };
    // Mantém a ordem do carrossel: os slides numerados primeiro, na ordem; o resto depois.
    const lista = [...itens.filter((x) => x !== antigo), item];
    const num = (x: ImagemPost) => Number(x.valores?.__slide ?? 999);
    await salvarLista(lista.sort((a, b) => num(a) - num(b)));
    if (antigo) await postImagemTirar(antigo).catch(() => null);
    guardarRascunho(`slide-${n}`, null);
    // Vai para o próximo slide que ainda falta.
    const prox = plano.find((v) => v.n > n && !doSlide(v.n)) ?? plano.find((v) => v.n !== n && !doSlide(v.n));
    setVaga(prox ? prox.n : null);
  };
  const criarCard = async (png: Blob, valores: Valores) => {
    if (!criando) return;
    const base = `${String(itens.length + 1).padStart(2, "0")}-${criando.nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w]+/g, "-").toLowerCase()}`;
    const novo = await postImagemSubir(p.portal_id, p.id, new File([png], `${base}.png`, { type: "image/png" }));
    await salvarLista([...itens, { ...novo, nome: `${base}.png`, modelo_id: criando.id, valores }]);
    guardarRascunho(criando.id, null);
    setCriando(null);
  };
  // Ver grande antes de baixar: toque na imagem abre em tela cheia, com as setas para passar.
  const [ver, setVer] = useState<number | null>(null);
  useEffect(() => {
    if (ver === null) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") setVer(null);
      if (e.key === "ArrowRight") setVer((v) => (v === null ? v : Math.min(itens.length - 1, v + 1)));
      if (e.key === "ArrowLeft") setVer((v) => (v === null ? v : Math.max(0, v - 1)));
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [ver, itens.length]);
  const abrirEditor = async (img: ImagemPost) => {
    if (!img.modelo_id) return;
    const m = await lerModelo(img.modelo_id);
    if (!m) { setMsg("Não encontrei o modelo deste card."); return; }
    setEditando({ img, modelo: m });
  };
  // Salva o card editado no lugar do antigo, na mesma posição.
  const salvarCard = async (png: Blob, valores: Valores) => {
    if (!editando) return;
    const base = editando.img.nome.replace(/\.[^.]+$/, "");
    const novo = await postImagemSubir(p.portal_id, p.id, new File([png], `${base}.png`, { type: "image/png" }));
    const item: ImagemPost = { ...novo, nome: `${base}.png`, modelo_id: editando.modelo.id, valores };
    await salvarLista(itens.map((x) => (x.path === editando.img.path ? item : x)));
    await postImagemTirar(editando.img).catch(() => null);
    setEditando(null);
  };
  useEffect(() => {
    let vivo = true;
    Promise.all(itens.map(async (i) => [i.path, await postImagemUrl(i.path)] as const)).then((xs) => { if (vivo) setUrls(Object.fromEntries(xs)); });
    return () => { vivo = false; };
  }, [p.imagens]); // eslint-disable-line react-hooks/exhaustive-deps
  const salvarLista = async (lista: ImagemPost[]) => { await postSalvar(p.id, { imagens: lista }); aoMudar(); };
  const subir = async (fs: FileList | null) => {
    if (!fs?.length) return; setMsg("Subindo…");
    try { const novos: ImagemPost[] = []; for (const f of Array.from(fs)) novos.push(await postImagemSubir(p.portal_id, p.id, f)); await salvarLista([...itens, ...novos]); setMsg(""); }
    catch (e) { setMsg((e as Error).message); }
  };
  const tirar = async (i: ImagemPost) => {
    if (!(await confirmar("Tirar este arquivo do post? Não dá para desfazer."))) return;
    try { await postImagemTirar(i); await salvarLista(itens.filter((x) => x.path !== i.path)); } catch (e) { setMsg((e as Error).message); }
  };
  const mover = async (k: number, d: -1 | 1) => {
    const l = [...itens]; const j = k + d; if (j < 0 || j >= l.length) return; [l[k], l[j]] = [l[j], l[k]]; await salvarLista(l);
  };
  const salvarTodas = async () => {
    setMsg("Preparando os arquivos…");
    try {
      const fs = await Promise.all(itens.map(async (i) => { const b = await (await fetch(await postImagemUrl(i.path))).blob(); return new File([b], i.nome, { type: b.type }); }));
      const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
      if (nav.canShare?.({ files: fs })) { await nav.share({ files: fs }); setMsg(""); return; }
      for (const i of itens) { await postImagemBaixar(i); await new Promise((r) => setTimeout(r, 350)); }
      setMsg("");
    } catch (e) { setMsg((e as Error).name === "AbortError" ? "" : "Não consegui baixar agora. Toque e segure em cada imagem para salvar."); }
  };
  return (
    <div className="card mb">
      <div className="linha entre">
        <h2 style={{ margin: 0 }}>{itens.length && !faltaNoPost(p) ? "Pronto para postar" : "Arquivos do post"}</h2>
        {itens.length > 0 && <button type="button" className="btn p peq" onClick={salvarTodas}>Salvar no celular ({itens.length})</button>}
      </div>
      <p className="mudo" style={{ fontSize: "var(--fs-texto-p)" }}>
        {itens.length
          ? "Na ordem de postagem. Toque na imagem para ver grande antes de baixar. No celular, o botão abre o compartilhar: escolha “Salvar imagens”."
          : "Ainda não tem arquivo neste post. Suba aqui as fotos das peças, o vídeo gravado ou uma arte que você aprovou por fora: fica tudo junto do post."}
      </p>
      {msg && <div className="aviso">{msg}</div>}
      {itens.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(120px, 1fr))", gap: 10, marginTop: 10 }}>
          {itens.map((i, k) => (
            <div key={i.path} style={{ display: "grid", gap: 4 }}>
              {urls[i.path]
                ? ehVideo(i.nome)
                  ? <video src={urls[i.path]} controls playsInline style={{ width: "100%", aspectRatio: "4 / 5", objectFit: "cover", borderRadius: 8, background: "#000" }} />
                  // eslint-disable-next-line @next/next/no-img-element
                  : <img src={urls[i.path]} alt={`Arquivo ${k + 1}`} loading="lazy" onClick={() => setVer(k)} title="Ver grande" style={{ width: "100%", aspectRatio: "4 / 5", objectFit: "contain", background: "#f3efe9", borderRadius: 8, border: "1px solid var(--borda)", cursor: "zoom-in" }} />
                : <div style={{ width: "100%", aspectRatio: "4 / 5", background: "#e8e4dc", borderRadius: 8 }} />}
              <button type="button" className="btn s peq" onClick={() => postImagemBaixar(i).catch((e) => setMsg(e.message))}>Baixar {k + 1}</button>
              {i.modelo_id
                ? <button type="button" className="btn s peq" onClick={() => abrirEditor(i)}>Editar o card</button>
                : !ehVideo(i.nome) && <small className="mudo" style={{ fontSize: "var(--fs-legenda)", lineHeight: 1.3 }}>Arte pronta da equipe. Viu um erro? Avise a Claudia: a equipe corrige.</small>}
              <div className="linha entre" style={{ fontSize: "var(--fs-legenda)" }}>
                <span className="linha" style={{ gap: 6 }}>
                  {k > 0 && <button type="button" className="link-loja" onClick={() => mover(k, -1)} aria-label="Mover para antes">←</button>}
                  {k < itens.length - 1 && <button type="button" className="link-loja" onClick={() => mover(k, 1)} aria-label="Mover para depois">→</button>}
                </span>
                <button type="button" className="link-loja" onClick={() => tirar(i)}>excluir</button>
              </div>
            </div>
          ))}
        </div>
      )}
      {ver !== null && itens[ver] && (
        <div role="dialog" aria-label={`Arquivo ${ver + 1} de ${itens.length}`} onClick={() => setVer(null)}
          style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(12,12,12,.92)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "56px 12px 16px" }}>
          <button type="button" onClick={() => setVer(null)} aria-label="Fechar" style={{ position: "absolute", top: 10, right: 14, background: "none", border: 0, color: "#fff", fontSize: "var(--fs-numero)", cursor: "pointer" }}>×</button>
          <div style={{ position: "absolute", top: 18, left: 0, right: 0, textAlign: "center", color: "#fff", fontSize: "var(--fs-texto-p)" }}>{ver + 1} de {itens.length}</div>
          <div onClick={(e) => e.stopPropagation()} style={{ display: "flex", alignItems: "center", gap: 8, maxWidth: "100%", flex: 1, minHeight: 0 }}>
            <button type="button" onClick={() => setVer(Math.max(0, ver - 1))} disabled={ver === 0} aria-label="Anterior" style={{ background: "none", border: 0, color: "#fff", fontSize: "var(--fs-numero-g)", cursor: "pointer", opacity: ver === 0 ? 0.25 : 1 }}>‹</button>
            {ehVideo(itens[ver].nome)
              ? <video src={urls[itens[ver].path]} controls playsInline autoPlay style={{ maxWidth: "calc(100vw - 100px)", maxHeight: "calc(100vh - 140px)", borderRadius: 6, background: "#000" }} />
              // eslint-disable-next-line @next/next/no-img-element
              : <img src={urls[itens[ver].path]} alt={`Arquivo ${ver + 1}`} style={{ maxWidth: "calc(100vw - 100px)", maxHeight: "calc(100vh - 140px)", objectFit: "contain", borderRadius: 6 }} />}
            <button type="button" onClick={() => setVer(Math.min(itens.length - 1, ver + 1))} disabled={ver === itens.length - 1} aria-label="Próximo" style={{ background: "none", border: 0, color: "#fff", fontSize: "var(--fs-numero-g)", cursor: "pointer", opacity: ver === itens.length - 1 ? 0.25 : 1 }}>›</button>
          </div>
          <button type="button" className="btn p peq" style={{ marginTop: 12 }} onClick={(e) => { e.stopPropagation(); postImagemBaixar(itens[ver]).catch((er) => setMsg(er.message)); }}>Baixar {ver + 1}</button>
        </div>
      )}
      {editando && (
        <div className="card mt" style={{ borderColor: "var(--acento)" }}>
          <div className="linha entre"><b>Editar o card · {editando.modelo.nome}</b></div>
          <p className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>Troque o texto e veja o card mudar ao lado. Ao salvar, o card novo entra no lugar deste, na mesma ordem.</p>
          <ModeloEditor key={editando.img.path} modelo={editando.modelo} inicial={editando.img.valores} aoSalvar={salvarCard} aoFechar={() => setEditando(null)} />
        </div>
      )}
      {/^reels?$/i.test(p.formato) && !itens.some((i) => ehVideo(i.nome)) && (
        // Reels sem o vídeo: um lugar claro para subir o vídeo pronto, junto da capa.
        <label className="card mt" style={{ display: "block", cursor: "pointer", textAlign: "center", padding: 16, borderStyle: "dashed", borderColor: "var(--acento)" }}>
          <b>Falta o vídeo do Reels</b>
          <div className="mudo" style={{ fontSize: "var(--fs-apoio)", marginTop: 4 }}>Toque aqui para subir o vídeo pronto. Ele fica junto da capa e você baixa tudo daqui na hora de postar.</div>
          <input type="file" accept="video/*" hidden onChange={(e) => { subir(e.target.files); e.target.value = ""; }} />
        </label>
      )}
      {plano.length > 0 && !editando && (
        <div className="mt" style={{ borderTop: "1px solid var(--borda)", paddingTop: 12 }}>
          <div className="linha entre"><b>Monte o carrossel aqui</b><span className={`selo ${prontos === plano.length ? "feito" : "andamento"}`}>{prontos} de {plano.length} slides prontos</span></div>
          <p className="mudo" style={{ fontSize: "var(--fs-apoio)", margin: "4px 0 10px" }}>São {plano.length} slides, na ordem em que aparecem no Instagram. Toque em cada número, coloque as suas fotos e o texto e salve. Quando todos estiverem prontos, toque em qualquer imagem acima para ver o carrossel inteiro, passando com as setas, e depois é só salvar no celular e postar.</p>
          <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 6 }}>
            {plano.map((v) => {
              const feito = doSlide(v.n);
              const ativo = vaga === v.n;
              return (
                <button key={v.n} type="button" onClick={() => setVaga(ativo ? null : v.n)} aria-label={`Slide ${v.n}`}
                  style={{ flex: "0 0 86px", height: 108, borderRadius: 8, padding: 0, cursor: "pointer", position: "relative", overflow: "hidden", background: feito ? "#fff" : "var(--bg2, #f6f2ec)",
                    border: ativo ? "2px solid var(--acento)" : feito ? "1px solid var(--borda)" : "1px dashed #b9b0a3" }}>
                  {feito && urls[feito.path]
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={urls[feito.path]} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    : <span style={{ display: "grid", placeItems: "center", height: "100%", padding: 6 }}><b style={{ fontSize: "var(--fs-numero)" }}>{v.n}</b><small style={{ fontSize: "var(--fs-legenda)", lineHeight: 1.2 }}>{v.modelo.nome.replace(/^[^·]+·\s*/, "")}</small></span>}
                  <span style={{ position: "absolute", left: 4, top: 4, background: feito ? "var(--feito)" : "rgba(0,0,0,.55)", color: "#fff", borderRadius: 10, fontSize: "var(--fs-legenda)", padding: "1px 6px" }}>{feito ? `✓ ${v.n}` : v.n}</span>
                  {rascunhos[`slide-${v.n}`] && !feito && <span style={{ position: "absolute", left: 0, right: 0, bottom: 0, background: "#fff8e1", fontSize: "var(--fs-legenda)" }}>não salvo</span>}
                </button>
              );
            })}
          </div>
          {vagaAtual && (
            <div className="card mt" style={{ borderColor: "var(--acento)" }}>
              <b>Slide {vagaAtual.n} de {plano.length} · {vagaAtual.modelo.nome.replace(/^[^·]+·\s*/, "")}</b>
              {doSlide(vagaAtual.n) && <p className="mudo" style={{ fontSize: "var(--fs-apoio)", margin: "4px 0 0" }}>Este slide já está pronto. Mude o que quiser e salve: o novo entra no lugar.</p>}
              <ModeloEditor key={`slide-${vagaAtual.n}`} modelo={vagaAtual.modelo} inicial={doSlide(vagaAtual.n)?.valores ?? vagaAtual.valores} rascunho={rascunhos[`slide-${vagaAtual.n}`]}
                aoMudar={(val) => guardarRascunho(`slide-${vagaAtual.n}`, val)} rotuloSalvar={`Salvar o slide ${vagaAtual.n}`} aoSalvar={salvarSlide} aoFechar={() => setVaga(null)} />
            </div>
          )}
        </div>
      )}
      {modelos.length > 0 && !editando && plano.length === 0 && (
        <div className="mt" style={{ borderTop: "1px solid var(--borda)", paddingTop: 12 }}>
          <b>Montar aqui no Hub</b>
          <p className="mudo" style={{ fontSize: "var(--fs-apoio)", margin: "4px 0 8px" }}>Toque no modelo, coloque as suas fotos e o texto e salve: o card entra em “Pronto para postar”, na ordem. Monte um slide de cada vez.</p>
          <div className="chips">
            {sugeridos.map((m, k) => <button key={m.id} type="button" className={`chip${criando?.id === m.id ? " on" : ""}`} onClick={() => setCriando(m)}>{sugeridos.length > 1 ? `${k + 1} · ` : ""}{m.nome.replace(/^[^·]+·\s*/, "")}{rascunhos[m.id] ? " · não salvo" : ""}</button>)}
            {(outros || !sugeridos.length) && resto.map((m) => <button key={m.id} type="button" className={`chip${criando?.id === m.id ? " on" : ""}`} onClick={() => setCriando(m)}>{m.nome}{rascunhos[m.id] ? " · não salvo" : ""}</button>)}
            {sugeridos.length > 0 && resto.length > 0 && !outros && <button type="button" className="chip" onClick={() => setOutros(true)}>Outros modelos</button>}
          </div>
          {criando && (
            <div className="card mt" style={{ borderColor: "var(--acento)" }}>
              <b>{criando.nome}</b>
              {rascunhos[criando.id] && <p className="mudo" style={{ fontSize: "var(--fs-apoio)", margin: "4px 0 0" }}>Voltou de onde você parou. Toque em “Salvar no post” para o card entrar em “Pronto para postar”.</p>}
              <ModeloEditor key={criando.id} modelo={criando} inicial={textoDaArte(criando)} rascunho={rascunhos[criando.id]} aoMudar={(val) => guardarRascunho(criando.id, val)} aoSalvar={criarCard} aoFechar={() => setCriando(null)} />
            </div>
          )}
        </div>
      )}
      <label className="btn s peq mt" style={{ display: "inline-block", cursor: "pointer" }}>
        {itens.length ? "Adicionar fotos ou vídeo" : "Subir fotos ou vídeo"}
        <input type="file" accept="image/*,video/*" multiple hidden onChange={(e) => { subir(e.target.files); e.target.value = ""; }} />
      </label>
    </div>
  );
}

/** Bloco de texto do post com "editar" e "excluir": a loja corrige ou tira o texto sem abrir "Editar o post". */
function BlocoTexto({ titulo, texto, copiar, borda, ajuda, lista, aoSalvar, vazio }: {
  titulo: string; texto: string; copiar?: string; borda?: string; ajuda?: string; lista?: boolean;
  aoSalvar: (novo: string) => Promise<void>; vazio?: string;
}) {
  const [edit, setEdit] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const salvar = async (novo: string) => {
    setMsg("");
    try { await aoSalvar(novo); setEdit(null); } catch (e) { setMsg((e as Error).message); }
  };
  const passos = lista ? texto.split("\n").map((l) => l.replace(/^\s*[-•\d.)]+\s*/, "").trim()).filter(Boolean) : [];
  return (
    <div className={`card mb${borda ? " card-borda" : ""}`} style={borda ? { ["--c" as string]: borda } : undefined}>
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0 }}>{titulo}</h2>
        <span className="linha" style={{ gap: 10 }}>
          {texto && edit === null && copiar && <Copiar texto={texto} rotulo={copiar} />}
          {edit === null && <button type="button" className="link-loja" style={{ fontSize: "var(--fs-apoio)" }} onClick={() => setEdit(texto)}>{texto ? "editar" : "escrever"}</button>}
          {texto && edit === null && <button type="button" className="link-loja" style={{ color: "var(--red)", fontSize: "var(--fs-apoio)" }} onClick={async () => { if ((await confirmar(`Excluir o texto de "${titulo}"? Não dá para desfazer.`))) salvar(""); }}>excluir</button>}
        </span>
      </div>
      {ajuda && edit === null && texto && <p className="ajuda">{ajuda}</p>}
      {edit !== null ? (
        <>
          <textarea rows={Math.min(14, Math.max(4, edit.split("\n").length + 1))} value={edit} onChange={(e) => setEdit(e.target.value)} style={{ marginTop: 8 }} autoFocus />
          {lista && <p className="ajuda">Um passo por linha.</p>}
          <div className="linha mt" style={{ gap: 6 }}>
            <button type="button" className="btn p peq" onClick={() => salvar(edit.trim())}>Salvar</button>
            <button type="button" className="btn s peq" onClick={() => { setEdit(null); setMsg(""); }}>Cancelar</button>
          </div>
        </>
      ) : texto ? (
        lista
          ? <ol style={{ margin: "8px 0 0 18px", padding: 0, display: "grid", gap: 6 }}>{passos.map((s, k) => <li key={k}>{s}</li>)}</ol>
          : <div style={{ whiteSpace: "pre-wrap", marginTop: 8, fontSize: "var(--fs-texto)", lineHeight: 1.5, overflowWrap: "anywhere" }}>{comLinks(texto)}</div>
      ) : <p className="mudo" style={{ marginTop: 8 }}>{vazio ?? "Sem texto."}</p>}
      {msg && <div className="aviso mt">{msg}</div>}
    </div>
  );
}

function Editar({ p, aoSalvar }: { p: Post; aoSalvar: () => void }) {
  const router = useRouter();
  const [f, setF] = useState(p);
  const [aviso, setAviso] = useState("");
  const campo = <K extends keyof Post>(k: K, v: Post[K]) => setF({ ...f, [k]: v });
  const salvar = async () => {
    setAviso("");
    try {
      const { id: _i, portal_id: _p, created_at: _c, imagens: _m, ...resto } = f;
      await postSalvar(p.id, resto); setAviso("Salvo."); aoSalvar();
    } catch (e) { setAviso((e as Error).message); }
  };
  return (
    <details className="card mb">
      <summary style={{ cursor: "pointer" }}><b>Editar o post</b></summary>
      <div className="grade g2 mt" style={{ gap: "0 8px" }}>
        <div><label className="rotulo">Dia</label><input type="date" value={f.data} onChange={(e) => campo("data", e.target.value)} /></div>
        <div><label className="rotulo">Horário</label><input type="time" value={f.hora ?? ""} onChange={(e) => campo("hora", e.target.value)} /></div>
        <div><label className="rotulo">Formato</label><input type="text" value={f.formato} onChange={(e) => campo("formato", e.target.value)} /></div>
        <div><label className="rotulo">Objetivo</label><select value={f.objetivo} onChange={(e) => campo("objetivo", e.target.value as Post["objetivo"])}>{OBJETIVOS.map((x) => <option key={x}>{x}</option>)}</select></div>
      </div>
      <label className="rotulo">Tema</label><input type="text" value={f.tema} onChange={(e) => campo("tema", e.target.value)} />
      <label className="rotulo">Gancho (falado e escrito na tela)</label><input type="text" value={f.gancho} onChange={(e) => campo("gancho", e.target.value)} />
      <label className="rotulo">O que você precisa fazer (um passo por linha; em branco quando o post já vai pronto)</label>
      <textarea rows={4} value={f.fazer ?? ""} onChange={(e) => campo("fazer", e.target.value)} />
      <label className="rotulo">Roteiro</label><textarea rows={6} value={f.roteiro} onChange={(e) => campo("roteiro", e.target.value)} />
      <label className="rotulo">Legenda</label><textarea rows={5} value={f.legenda} onChange={(e) => campo("legenda", e.target.value)} />
      {aviso && <div className="aviso mt">{aviso}</div>}
      <div className="linha mt" style={{ gap: 6 }}>
        <button type="button" className="btn p peq" onClick={salvar}>Salvar</button>
        <button type="button" className="btn s peq" onClick={async () => {
          if (!(await confirmar("Apagar este post da programação? Não dá para desfazer."))) return;
          await postApagar(p.id); router.replace("/conteudo/semana");
        }}>Apagar</button>
      </div>
    </details>
  );
}

function PostDaLoja() {
  const { portal, comoLoja, pers } = usePortal();
  const vars = variaveisDaLoja(pers.get(2)?.respostas, portal.loja);
  const params = useSearchParams();
  const id = params.get("id") ?? "";
  const { dados, recarregar } = useDados(async () => ({ post: id ? await lerPostLoja(id) : null }), [id]);
  const p = dados?.post;
  useEffect(() => { if (p) document.title = `${p.gancho || p.tema || "Post"} · magnética.hub`; }, [p]);
  if (!dados) return <Carregando />;
  if (!p || p.portal_id !== portal.id) return <p className="mudo">Post não encontrado. <Link href="/conteudo/semana">Voltar</Link></p>;
  if (comoLoja && portal.conteudo_ate && p.data > portal.conteudo_ate) return <p className="mudo">Este post ainda está em preparo: a Camilla libera a semana dele antes de ela começar. <Link href="/conteudo/semana">Voltar</Link></p>;

  const proximo = STATUS[STATUS.indexOf(p.status) + 1];
  const salvarNum = (k: "alcance" | "envios" | "salvamentos" | "vendas") => async (e: React.FocusEvent<HTMLInputElement>) => {
    await postSalvar(p.id, { [k]: e.target.value ? Number(e.target.value) : null }); recarregar();
  };

  // "MENSAGEM DA LISTA DE TRANSMISSÃO:" no roteiro vira um quadro próprio, com botão de copiar.
  const partesMsg = (p.roteiro ?? "").split(/\n?MENSAGEM DA LISTA DE TRANSMISSÃO:\s*/i);
  const roteiroSemMsg = partesMsg[0].trim();
  const msgLista = (partesMsg[1] ?? "").trim();
  return (
    <>
      {params.get("de") === "campanha"
        ? <Link className="voltar" href="/campanha">← Voltar para a campanha</Link>
        : <Link className="voltar" href="/conteudo/semana">← Conteúdo da semana</Link>}
      <Titulo titulo={p.gancho || p.tema || "Post"} sub={[`${DIAS_SEMANA[diaDaSemana(p.data)]} ${dia(p.data)}`, p.hora, p.formato].filter(Boolean).join(" · ")} />

      <div className="card mb">
        <div className="linha" style={{ gap: 8 }}>
          <select value={p.status} style={{ width: "auto" }} onChange={async (e) => { await postSalvar(p.id, { status: e.target.value as Post["status"] }); recarregar(); }}>
            {STATUS.map((s) => <option key={s}>{s}</option>)}
          </select>
          {proximo && <button type="button" className="btn p peq" onClick={async () => { await postSalvar(p.id, { status: proximo }); recarregar(); }}>Marcar: {proximo}</button>}
        </div>
        {p.tema && p.gancho && <p className="mudo" style={{ margin: "10px 0 0" }}>{p.tema}</p>}
      </div>

      {p.status !== "Publicado" && (
        <BlocoTexto titulo="O que você precisa fazer" texto={p.fazer ?? ""} lista borda="var(--orange)" vazio="Este post já vai pronto: não tem passo a fazer."
          aoSalvar={async (t) => { await postSalvar(p.id, { fazer: t }); recarregar(); }} />
      )}

      {/* Artes prontas: mostra o reflexo do que vai ao ar. Sem artes (ou faltando), o exemplo do roteiro. */}
      {(p.imagens?.length ?? 0) > 0 && !faltaNoPost(p)
        ? <ComoVaiFicar key={(p.imagens ?? []).map((i) => i.path).join("|")} p={p} imagens={p.imagens ?? []} loja={vars.loja} insta={vars.instagram} />
        : <Exemplos roteiro={p.roteiro ?? ""} />}

      <Arquivos p={p} aoMudar={recarregar} />

      <BlocoTexto titulo="Roteiro" texto={roteiroSemMsg} copiar="Copiar roteiro" vazio="Sem roteiro neste post."
        ajuda={/\[[^\]]+\]/.test(roteiroSemMsg) ? "Este roteiro é um molde: troque o que está entre [ ] pelas suas peças e pela sua loja. O que está entre ( ) é dica de como gravar e não aparece no vídeo. Toque em “editar” para escrever a sua versão." : undefined}
        aoSalvar={async (t) => { await postSalvar(p.id, { roteiro: juntarRoteiro(t, msgLista) }); recarregar(); }} />

      {msgLista && (
        <BlocoTexto titulo="Mensagem para a lista de transmissão" texto={msgLista} copiar="Copiar a mensagem" borda="var(--texto-apoio)"
          ajuda="Cada pessoa da equipe manda pela lista de transmissão dela, trocando [seu nome] pelo próprio nome."
          aoSalvar={async (t) => { await postSalvar(p.id, { roteiro: juntarRoteiro(roteiroSemMsg, t) }); recarregar(); }} />
      )}

      <BlocoTexto titulo={p.formato === "Stories" ? "Texto do story" : "Legenda"} texto={p.legenda ?? ""} copiar={p.formato === "Stories" ? "Copiar o texto" : "Copiar legenda"}
        vazio="Sem legenda ainda. Toque em “escrever”." aoSalvar={async (t) => { await postSalvar(p.id, { legenda: t }); recarregar(); }} />

      {p.status === "Publicado" && (
        <div className="card mb">
          <h2>Resultado</h2>
          <p className="mudo" style={{ fontSize: "var(--fs-texto-p)" }}>Dois ou três dias depois de postar, anote o que o Instagram mostra.</p>
          <div className="grade g4" style={{ gap: "0 8px" }}>
            <div><label className="rotulo">Alcance</label><input type="number" min={0} defaultValue={p.alcance ?? ""} onBlur={salvarNum("alcance")} /></div>
            <div><label className="rotulo">Envios</label><input type="number" min={0} defaultValue={p.envios ?? ""} onBlur={salvarNum("envios")} /></div>
            <div><label className="rotulo">Salvamentos</label><input type="number" min={0} defaultValue={p.salvamentos ?? ""} onBlur={salvarNum("salvamentos")} /></div>
            <div><label className="rotulo">Vendas</label><input type="number" min={0} defaultValue={p.vendas ?? ""} onBlur={salvarNum("vendas")} /></div>
          </div>
        </div>
      )}

      <Editar key={p.id + p.status} p={p} aoSalvar={recarregar} />
    </>
  );
}

export default function Pagina() {
  return <Suspense fallback={<Carregando />}><PostDaLoja /></Suspense>;
}
