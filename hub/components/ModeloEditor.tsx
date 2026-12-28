"use client";

// Editor de um modelo de card: os campos à esquerda, a prévia ao vivo à direita.
// Como no Canva: todo elemento do card (texto, imagem, enfeite, logo) pode ser escolhido na prévia ou na lista de camadas,
// arrastado, aumentado, mandado para frente/trás e tirado do card. Tudo fica nos valores DESTE card (o modelo base não muda),
// e a imagem baixada sai pelo mesmo aplicar da prévia: o que a loja vê é o que baixa.
import { avisar, confirmar } from "@/components/Confirmar";
import { MinhasPecas, useTratarFoto } from "@/components/FotoDaPeca";
import { soltarPeca } from "@/lib/foto-peca";
import { useEffect, useMemo, useRef, useState } from "react";
import { camadasDoCard, chaveFora, elementosDe, lerOrdem, type Camada } from "@/lib/modelos";
import { MarcaDagua } from "@/components/MarcaDagua";
import { useMarcaParaPecas } from "@/lib/marca-pecas";
import { LIVRE0, chaveLivre, gravarLivre, lerLivre, type Livre, POSICOES_LOGO, SEM, VAZIA, MARCA, FORCA_DA_MARCA, temFundoDaMarca, fotosDoHtml, aplicar, coresDoHtml, coresTrocadas, trocarCores, chaveAjuste, logosDoCard, gerarImagem, htmlDoModelo, lugaresDePeca, lerAjuste, lerFoto, montarNoFrame, nomeArquivo, posicaoDoModelo, valoresPadrao, type Modelo, type Valores } from "@/lib/modelos";

/** Fundo da arte pelos papéis da paleta: cada loja vê a cor dela. */
const FUNDOS = [{ id: "fundo", nome: "Fundo", cor: "fundo" }, { id: "apoio", nome: "Apoio", cor: "apoio" }, { id: "destaque", nome: "Destaque", cor: "destaque" }, { id: "texto", nome: "Cor do texto", cor: "texto" }];

type Props = {
  modelo: Modelo;
  inicial?: Valores;
  /** Botão principal. Recebe o PNG e os valores (ex.: salvar no post). Sem ele, o botão é "Baixar". */
  aoSalvar?: (png: Blob, valores: Valores) => Promise<void>;
  rotuloSalvar?: string;
  aoFechar?: () => void;
  /** Rascunho guardado (fotos e textos ainda não salvos) e aviso a cada mudança, para não perder ao trocar de modelo. */
  rascunho?: Valores;
  aoMudar?: (v: Valores) => void;
  /** Com aoSalvar: mostra também "Só baixar" (Montador de conteúdo: a peça sem data fica pronta e não entra na semana). */
  baixarTambem?: boolean;
  /** Sem os botões de baixar: quem baixa é o carrossel que está em volta. */
  semBaixar?: boolean;
  /** A equipe ajustando o modelo: pode deixar vazio um lugar que tem foto de exemplo. */
  equipe?: boolean;
  /** Muda quando o rascunho foi alterado fora do editor (textos e fotos na tela do carrossel): lê de novo. */
  sinc?: number;
};

export function ModeloEditor({ modelo, inicial, aoSalvar, rotuloSalvar = "Salvar no post", aoFechar, rascunho, aoMudar, baixarTambem, semBaixar, equipe, sinc }: Props) {
  const [v, setV] = useState<Valores>({ ...valoresPadrao(modelo), ...(inicial ?? {}), ...(rascunho ?? {}) });
  const tratar = useTratarFoto();
  const primeira = useRef(true);
  useEffect(() => { if (primeira.current) { primeira.current = false; return; } aoMudar?.(v); }, [v]); // eslint-disable-line react-hooks/exhaustive-deps
  const sincLido = useRef(sinc);
  useEffect(() => { if (sincLido.current === sinc) return; sincLido.current = sinc; setV({ ...valoresPadrao(modelo), ...(inicial ?? {}), ...(rascunho ?? {}) }); }, [sinc]); // eslint-disable-line react-hooks/exhaustive-deps
  const [html, setHtml] = useState("");
  const [msg, setMsg] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const [escala, setEscala] = useState(0.3);
  const montado = useRef(false);
  const [temLogo, setTemLogo] = useState(false);
  // O elemento escolhido na prévia (chave do campo ou "el-N") e a lista de camadas do card.
  const [sel, setSel] = useState<string | null>(null);
  const selRef = useRef(sel); selRef.current = sel;
  const escRef = useRef(0.3);
  const [camadas, setCamadas] = useState<Camada[]>([]);
  // A marca da loja (editor único): a paleta do kit é a única cor e as logos/símbolos podem ir em cada peça.
  const marca = useMarcaParaPecas();

  useEffect(() => { htmlDoModelo(modelo).then(setHtml).catch((e) => setMsg((e as Error).message)); }, [modelo]);
  useEffect(() => {
    if (!html || !frame.current) return;
    montado.current = false;
    montarNoFrame(frame.current, trocarCores(html, coresTrocadas(html, v)), modelo, v).then((d) => { montado.current = true; setTemLogo(logosDoCard(d).length > 0); arrastar(d); depois(d); });
  }, [html, v.__cores]); // eslint-disable-line react-hooks/exhaustive-deps
  const cores = html ? coresDoHtml(html) : [];
  const trocadas = coresTrocadas(html, v);
  // Fotos de exemplo salvas no modelo: valem enquanto o lugar não tem outra foto.
  const doModelo = useMemo(() => fotosDoHtml(html), [html]);
  const comFoto = (k: string) => { const x = v[k] ?? ""; return x === SEM || x === VAZIA ? false : !!(x || doModelo[k]); };
  const doKit = (papel: string) => html.match(new RegExp(`--${papel}:(#[0-9a-fA-F]{3,8})`))?.[1] ?? "transparent";
  const mudarCor = (orig: string, nova: string) => mudar("__cores", JSON.stringify({ ...trocadas, [orig]: nova }));
  // Atualiza a prévia a cada letra, sem recarregar o modelo.
  useEffect(() => {
    const d = frame.current?.contentDocument;
    if (montado.current && d) aplicar(d, modelo, v).then(() => depois(d));
  }, [v, modelo, marca]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const d = frame.current?.contentDocument; if (montado.current && d) depois(d); }, [sel, escala]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const ajustar = () => { const w = caixa.current?.clientWidth ?? 320; setEscala(Math.min(w, 420) / modelo.largura); };
    ajustar(); window.addEventListener("resize", ajustar); return () => window.removeEventListener("resize", ajustar);
  }, [modelo.largura]);

  escRef.current = escala;
  const mudar = (k: string, val: string) => setV((x) => ({ ...x, [k]: val }));
  // Foto nova entra sem o ajuste (zoom e posição) da anterior.
  const porFoto = async (k: string, f: File) => {
    let img = "";
    if (lugaresDePeca(html).includes(k)) {
      img = (await soltarPeca(f).catch(() => null)) ?? "";
      if (!img) { avisar("Esta foto tem coisas no fundo e não dá para soltar a peça. Use uma foto com fundo liso ou a versão tratada."); return; }
    }
    img ||= await lerFoto(f); setV((x) => { const y = { ...x, [k]: img }; delete y[chaveAjuste(k)]; return y; });
  };
  // Liberdade real: letra maior/menor, elemento maior/menor e arrastar na prévia (o arraste vale na imagem baixada).
  const vRef = useRef(v); vRef.current = v;
  const livre = (campo: string, parte: Partial<Livre>) => setV((x) => {
    const l = { ...lerLivre(x, campo), ...parte };
    const y = { ...x };
    if (l.dx === 0 && l.dy === 0 && l.s === 1 && l.fs === 1) delete y[chaveLivre(campo)]; else y[chaveLivre(campo)] = gravarLivre(l);
    return y;
  });
  // Depois de cada mudança: marca o escolhido, põe a alça de tamanho no canto dele e atualiza a lista de camadas.
  const depois = (d: Document) => {
    d.querySelectorAll(".sel-ativo").forEach((e) => e.classList.remove("sel-ativo"));
    const lista = camadasDoCard(d, modelo, vRef.current);
    setCamadas((velha) => (JSON.stringify(velha) === JSON.stringify(lista) ? velha : lista));
    lista.forEach((c) => elementosDe(d, c.id).forEach((e) => e.classList.toggle("grande", c.grande)));
    const alca = d.getElementById("alca-tamanho");
    const id = selRef.current;
    const els = id ? elementosDe(d, id).filter((e) => e.style.display !== "none") : [];
    els.forEach((e) => e.classList.add("sel-ativo"));
    if (!alca) return;
    if (!els.length) { alca.style.display = "none"; return; }
    const r = els[0].getBoundingClientRect();
    const t = 30 / escRef.current; // ~30 px na tela, qualquer que seja a escala da prévia
    Object.assign(alca.style, { display: "block", width: `${t}px`, height: `${t}px`, left: `${Math.max(0, Math.min(modelo.largura - t, r.right - t / 2))}px`, top: `${Math.max(0, Math.min(modelo.altura - t, r.bottom - t / 2))}px`, borderWidth: `${3 / escRef.current}px` });
    d.documentElement.style.setProperty("--borda-sel", `${3 / escRef.current}px`);
  };
  const arrastar = (d: Document) => {
    if ((d as Document & { _arrasta?: boolean })._arrasta) return;
    (d as Document & { _arrasta?: boolean })._arrasta = true;
    const st = d.createElement("style");
    st.textContent = `[data-campo],[data-el]{cursor:pointer;touch-action:none}
      [data-campo].grande,[data-el].grande{touch-action:auto}
      .sel-ativo{outline:var(--borda-sel,3px) solid #D9481A!important;outline-offset:4px;cursor:move!important;touch-action:none!important}
      #alca-tamanho{position:fixed;z-index:2147483647;display:none;border-radius:50%;background:#fff;border:3px solid #D9481A;box-sizing:border-box;cursor:nwse-resize;touch-action:none}`;
    d.head.appendChild(st);
    const alca = d.createElement("div"); alca.id = "alca-tamanho"; alca.setAttribute("aria-label", "Arraste para aumentar ou diminuir"); d.body.appendChild(alca);
    type Ativo = { modo: "mover" | "tamanho"; id: string; x: number; y: number; l: Livre; cx: number; cy: number; dist: number; moveu: boolean };
    let ativo: Ativo | null = null;
    d.addEventListener("pointerdown", (e) => {
      const alvo = e.target as HTMLElement;
      if (alvo.id === "alca-tamanho" && selRef.current) {
        e.preventDefault();
        const el = elementosDe(d, selRef.current)[0]; if (!el) return;
        const r = el.getBoundingClientRect();
        ativo = { modo: "tamanho", id: selRef.current, x: e.clientX, y: e.clientY, l: lerLivre(vRef.current, selRef.current), cx: 0, cy: 0, dist: Math.max(20, Math.hypot(r.width, r.height) / 2), moveu: false };
        alca.setPointerCapture?.(e.pointerId);
        return;
      }
      const el = alvo.closest<HTMLElement>("[data-campo],[data-el]");
      if (!el) { setSel(null); return; }
      const id = el.dataset.el ?? el.dataset.campo!;
      const jaEscolhido = selRef.current === id;
      setSel(id); selRef.current = id;
      // Fundo grande: o primeiro toque só escolhe (deixa a página rolar); arrasta depois de escolhido.
      if (el.classList.contains("grande") && !jaEscolhido) return;
      e.preventDefault();
      ativo = { modo: "mover", id, x: e.clientX, y: e.clientY, l: lerLivre(vRef.current, id), cx: 0, cy: 0, dist: 1, moveu: false };
      el.setPointerCapture?.(e.pointerId);
    });
    d.addEventListener("pointermove", (e) => {
      if (!ativo) return;
      ativo.moveu = true;
      if (ativo.modo === "mover") livre(ativo.id, { dx: ativo.l.dx + (e.clientX - ativo.x), dy: ativo.l.dy + (e.clientY - ativo.y) });
      else {
        // Puxar para baixo/direita aumenta, para cima/esquerda diminui (a alça pode estar presa na borda do card).
        const delta = ((e.clientX - ativo.x) + (e.clientY - ativo.y)) / 2;
        livre(ativo.id, { s: Math.min(4, Math.max(0.2, ativo.l.s * (ativo.dist + delta) / ativo.dist)) });
      }
    });
    const soltar = () => { ativo = null; };
    d.addEventListener("pointerup", soltar); d.addEventListener("pointercancel", soltar);
  };
  // Camadas: a ordem de trás para frente; mexer em uma grava a lista inteira em "__ordem".
  const mudarOrdem = (id: string, passo: "frente" | "tras" | "topo" | "fundo") => {
    const visiveis = camadas.filter((c) => !c.fora).map((c) => c.id);
    const base = lerOrdem(v).filter((x) => visiveis.includes(x));
    const ordem = [...base, ...visiveis.filter((x) => !base.includes(x))];
    const i = ordem.indexOf(id); if (i < 0) return;
    ordem.splice(i, 1);
    const j = passo === "topo" ? ordem.length : passo === "fundo" ? 0 : passo === "frente" ? Math.min(ordem.length, i + 1) : Math.max(0, i - 1);
    ordem.splice(j, 0, id);
    mudar("__ordem", ordem.join(","));
  };
  const tirar = (id: string, fora: boolean) => {
    if (id === MARCA) { mudar("__marca", ""); setSel(null); return; }
    setV((x) => { const y = { ...x }; if (fora) y[chaveFora(id)] = "1"; else delete y[chaveFora(id)]; return y; });
    if (fora) setSel(null); else setSel(id);
  };
  // Modelo travado (data-travado no HTML): a loja troca foto e texto; letra, cores e lugares são os da marca.
  const travado = html.includes("data-travado");
  const escolhida = camadas.find((c) => c.id === sel && !c.fora);
  const editarTexto = (id: string) => {
    const t = document.getElementById(`campo-${modelo.id}-${id}`) as HTMLTextAreaElement | null;
    if (t) { t.scrollIntoView({ behavior: "smooth", block: "center" }); setTimeout(() => t.focus(), 300); }
  };
  const Livres = ({ campo, texto }: { campo: string; texto: boolean }) => {
    const l = lerLivre(v, campo);
    const mexeu = l.dx !== 0 || l.dy !== 0 || l.s !== 1 || l.fs !== 1;
    return (
      <div className="livres">
        {texto && <span className="livre-par"><small>Letra</small><button type="button" aria-label="Letra menor" onClick={() => livre(campo, { fs: Math.max(0.4, l.fs - 0.08) })}>A−</button><button type="button" aria-label="Letra maior" onClick={() => livre(campo, { fs: Math.min(2.5, l.fs + 0.08) })}>A+</button></span>}
        <span className="livre-par"><small>Tamanho</small><button type="button" aria-label="Reduzir o elemento" onClick={() => livre(campo, { s: Math.max(0.4, l.s - 0.08) })}>−</button><button type="button" aria-label="Ampliar o elemento" onClick={() => livre(campo, { s: Math.min(2.5, l.s + 0.08) })}>+</button></span>
        {mexeu && <button type="button" className="livre-volta" onClick={() => livre(campo, LIVRE0)}>Voltar ao lugar</button>}
      </div>
    );
  };
  // Ajustar a foto: mexer para os lados, para cima e para baixo e dar zoom, a partir de onde a arte já deixava.
  const ajuste = (campo: string) => {
    const a = lerAjuste(v, campo);
    if (a) return a;
    const d = frame.current?.contentDocument;
    const p = d ? posicaoDoModelo(d, campo) : { x: 50, y: 50 };
    return { ...p, z: 1 };
  };
  const ajustar = (campo: string, parte: "x" | "y" | "z", n: number) => {
    const a = { ...ajuste(campo), [parte]: n };
    mudar(chaveAjuste(campo), `${a.x},${a.y},${a.z}`);
  };
  const gerar = async () => gerarImagem(modelo, v);
  const salvar = async () => {
    setOcupado(true); setMsg("Gerando a imagem…");
    try {
      const png = await gerar();
      if (aoSalvar) { await aoSalvar(png, v); setMsg("Salvo."); }
      else baixarPng(png);
    } catch (e) { setMsg((e as Error).message); }
    setOcupado(false);
  };
  const baixarPng = (png: Blob) => {
    const a = document.createElement("a"); a.href = URL.createObjectURL(png); a.download = nomeArquivo(modelo); a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000); setMsg("");
  };
  const soBaixar = async () => {
    setOcupado(true); setMsg("Gerando a imagem…");
    try { baixarPng(await gerar()); } catch (e) { setMsg((e as Error).message); }
    setOcupado(false);
  };
  const compartilhar = async () => {
    setOcupado(true);
    try {
      const png = await gerar();
      const f = new File([png], nomeArquivo(modelo), { type: "image/png" });
      const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
      if (nav.canShare?.({ files: [f] })) await nav.share({ files: [f] });
      else { const a = document.createElement("a"); a.href = URL.createObjectURL(png); a.download = f.name; a.click(); }
    } catch (e) { if ((e as Error).name !== "AbortError") setMsg((e as Error).message); }
    setOcupado(false);
  };

  // Barra do elemento escolhido + lista de camadas (para achar o que ficou escondido embaixo de outro).
  const Elemento = () => {
    const l = escolhida ? lerLivre(v, escolhida.id) : LIVRE0;
    const mexeu = l.dx !== 0 || l.dy !== 0 || l.s !== 1 || l.fs !== 1;
    const foraDoCard = camadas.filter((c) => c.fora);
    return (
      <div className="editor-elemento" style={{ width: "100%", maxWidth: 420 }}>
        {escolhida ? (
          <div className="card" style={{ padding: 12, display: "grid", gap: 8 }}>
            <div className="linha entre" style={{ gap: 8 }}><b style={{ fontSize: "var(--fs-texto-p)" }}>{escolhida.nome}</b>
              <button type="button" className="livre-volta" onClick={() => setSel(null)}>fechar</button></div>
            <div className="livres">
              <span className="livre-par"><small>Tamanho</small>
                <button type="button" aria-label="Diminuir o elemento" onClick={() => livre(escolhida.id, { s: Math.max(0.2, l.s - 0.08) })}>−</button>
                <button type="button" aria-label="Aumentar o elemento" onClick={() => livre(escolhida.id, { s: Math.min(4, l.s + 0.08) })}>+</button></span>
              {escolhida.texto && <span className="livre-par"><small>Letra</small>
                <button type="button" aria-label="Letra menor" onClick={() => livre(escolhida.id, { fs: Math.max(0.4, l.fs - 0.08) })}>A−</button>
                <button type="button" aria-label="Letra maior" onClick={() => livre(escolhida.id, { fs: Math.min(2.5, l.fs + 0.08) })}>A+</button></span>}
              <span className="livre-par"><small>Camada</small>
                <button type="button" aria-label="Trazer para a frente" title="Trazer para a frente" onClick={() => mudarOrdem(escolhida.id, "topo")}>Frente</button>
                <button type="button" aria-label="Mandar para trás" title="Mandar para trás" onClick={() => mudarOrdem(escolhida.id, "tras")}>Trás</button></span>
            </div>
            <div className="linha" style={{ gap: 12, flexWrap: "wrap" }}>
              {escolhida.texto && modelo.campos.some((c) => c.chave === escolhida.id) && <button type="button" className="btn s peq" onClick={() => editarTexto(escolhida.id)}>Editar o texto</button>}
              <button type="button" className="btn s peq" onClick={() => tirar(escolhida.id, true)}>Excluir do card</button>
              {mexeu && <button type="button" className="livre-volta" onClick={() => livre(escolhida.id, LIVRE0)}>Voltar ao lugar</button>}
            </div>
          </div>
        ) : <small className="mudo">Toque num elemento do card para mover, mudar o tamanho ou excluir.</small>}
        {camadas.length > 0 && (
          <details className="mt">
            <summary style={{ cursor: "pointer", fontSize: "var(--fs-apoio)" }}>Camadas do card ({camadas.filter((c) => !c.fora).length})</summary>
            <small className="mudo">De cima para baixo. Toque para escolher, mesmo o que ficou escondido embaixo de outro.</small>
            <div className="chips mt">
              {[...camadas].filter((c) => !c.fora).reverse().map((c) => <button key={c.id} type="button" className={`chip${sel === c.id ? " escolhido" : ""}`} onClick={() => setSel(c.id)}>{c.nome}</button>)}
            </div>
          </details>
        )}
        {foraDoCard.length > 0 && (
          <div className="mt" style={{ fontSize: "var(--fs-apoio)" }}>
            <span className="mudo">Fora do card: </span>
            {foraDoCard.map((c, i) => <span key={c.id}>{i > 0 && " · "}{c.nome} <button type="button" className="livre-volta" onClick={() => tirar(c.id, false)}>voltar</button></span>)}
          </div>
        )}
      </div>
    );
  };

  const qualLogo = marca && marca.logos.length > 1 ? <>
              <b style={{ fontSize: 13.5, marginTop: 6 }}>Qual logo</b>
              <div className="chips" role="group" aria-label="Qual logo vai nesta peça">
                {marca.logos.map((l) => (
                  <button key={l.id} type="button" className={`chip${(v.__logo_id || "principal") === l.id ? " escolhido" : ""}`} aria-pressed={(v.__logo_id || "principal") === l.id}
                    onClick={() => mudar("__logo_id", l.id === "principal" ? "" : l.id)} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <img src={l.src} alt="" style={{ height: 18, maxWidth: 40, objectFit: "contain" }} />{l.nome}
                  </button>
                ))}
              </div>
            </> : null;

  return (
    <div className="grade" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 18, alignItems: "start" }}>
      <div style={{ display: "grid", gap: 12 }}>
        {modelo.campos.map((c) => (
          <div key={c.chave} style={{ display: "grid", gap: 4 }}>
            <b style={{ fontSize: 13.5 }}>{c.rotulo}</b>
            {c.tipo === "foto" ? (
              <>
                {v[c.chave] === SEM ? (
                  <div className="card" style={{ textAlign: "center", padding: 12, borderStyle: "dashed" }}>
                    <span className="mudo">Fora do card</span>{" · "}
                    <button type="button" style={{ background: "none", border: 0, padding: 0, cursor: "pointer", textDecoration: "underline", font: "inherit" }} onClick={() => mudar(c.chave, "")}>usar de novo</button>
                  </div>
                ) : <>
                <label className="card" style={{ display: "block", cursor: "pointer", textAlign: "center", padding: 12, borderStyle: comFoto(c.chave) ? "solid" : "dashed" }}>
                  <input type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; const pronta = f && (await tratar(f, c.rotulo)); if (pronta) porFoto(c.chave, pronta); }} />
                  {!comFoto(c.chave) ? "Toque para escolher a foto" : v[c.chave] ? "✓ Foto escolhida · toque para trocar" : "Foto de exemplo · toque para pôr a sua"}
                </label>
                <MinhasPecas rotulo={c.rotulo} aoEscolher={(f) => porFoto(c.chave, f)} />
                {(!v[c.chave] || v[c.chave] === VAZIA) && <button type="button" style={{ background: "none", border: 0, padding: 0, cursor: "pointer", fontSize: 12.5, textDecoration: "underline", justifySelf: "start" }} onClick={() => mudar(c.chave, SEM)}>Não usar esta foto (sai do card)</button>}
                </>}
                {comFoto(c.chave) && (
                  <div style={{ display: "grid", gap: 2, fontSize: 13, padding: "2px 4px" }}>
                    <span className="linha entre"><span>Zoom</span>
                      <span className="linha" style={{ gap: 12 }}>
                        <button type="button" style={{ background: "none", border: 0, padding: 0, cursor: "pointer", fontSize: 12.5, textDecoration: "underline" }} onClick={() => setV((x) => { const y = { ...x }; delete y[chaveAjuste(c.chave)]; return y; })}>Voltar ao original</button>
                        <button type="button" style={{ background: "none", border: 0, padding: 0, cursor: "pointer", fontSize: 12.5, textDecoration: "underline", color: "var(--red, #b42318)" }} onClick={async () => { if ((await confirmar("Tirar esta foto do card?"))) setV((x) => { const y = { ...x, [c.chave]: equipe && !x[c.chave] ? VAZIA : "" }; delete y[chaveAjuste(c.chave)]; return y; }); }} hidden={!v[c.chave] && !equipe}>Tirar a foto</button>
                      </span>
                    </span>
                    <input type="range" min={1} max={3} step={0.02} value={ajuste(c.chave).z} onChange={(e) => ajustar(c.chave, "z", Number(e.target.value))} />
                    <span>Esquerda ↔ direita</span>
                    <input type="range" min={0} max={100} step={1} value={ajuste(c.chave).x} onChange={(e) => ajustar(c.chave, "x", Number(e.target.value))} />
                    <span>Cima ↕ baixo</span>
                    <input type="range" min={0} max={100} step={1} value={ajuste(c.chave).y} onChange={(e) => ajustar(c.chave, "y", Number(e.target.value))} />
                  </div>
                )}
              </>
            ) : (
              <textarea id={`campo-${modelo.id}-${c.chave}`} value={v[c.chave] ?? ""} rows={c.tipo === "linhas" ? 4 : Math.min(4, Math.max(1, (v[c.chave] ?? "").split("\n").length))}
                onChange={(e) => mudar(c.chave, e.target.value)} style={{ width: "100%", font: "inherit", fontSize: 15, padding: 10, borderRadius: 10, border: "1px solid var(--linha, #e5e0d8)", resize: "vertical" }} />
            )}
            {!travado && v[c.chave] !== SEM && <Livres campo={c.chave} texto={c.tipo !== "foto"} />}
            {c.tipo === "linhas" && <small className="mudo">Um item por linha.</small>}
            {c.tipo === "texto" && !(v[c.chave] ?? "").trim() && <small className="mudo">Vazio: sai do card (com o traço, se tiver).</small>}
          </div>
        ))}
        {temLogo && (
          <div style={{ display: "grid", gap: 4 }}>
            <b style={{ fontSize: 13.5 }}>Logo</b>
            <div className="chips">
              {POSICOES_LOGO.map((o) => <button key={o.id} type="button" className={`chip${(v.__logo ?? "") === o.id ? " escolhido" : ""}`} onClick={() => mudar("__logo", o.id)}>{o.rotulo}</button>)}
            </div>
            <small className="mudo">Se a logo atrapalhar a foto, mude de canto ou tire.</small>
            {/* Qual logo ou símbolo vai nesta peça (regra de 20/12): vem do kit da marca (editor único). */}
            {(v.__logo ?? "") !== "sem" && qualLogo}
          </div>
        )}
        {temFundoDaMarca(html) && (
          <div style={{ display: "grid", gap: 4 }} data-cor-do-fundo>
            <b style={{ fontSize: "var(--fs-texto-p)" }}>Cor do fundo</b>
            <div className="chips" role="group" aria-label="Cor do fundo">
              {[{ id: "", nome: "Da paleta da loja", cor: "" }, ...FUNDOS, ...(marca?.paleta ?? []).filter((p) => !p.papel).map((p) => ({ id: p.hex, nome: p.nome || p.hex, cor: p.hex })), { id: "neutro", nome: "Neutro", cor: "#EFE9E0" }].map((o) => (
                <button key={o.id} type="button" className={`chip${(v.__fundo ?? "") === o.id ? " escolhido" : ""}`} aria-pressed={(v.__fundo ?? "") === o.id} onClick={() => mudar("__fundo", o.id)} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  {o.cor && <span style={{ width: 14, height: 14, borderRadius: 7, border: "1px solid var(--line)", background: o.cor.startsWith("#") ? o.cor : doKit(o.cor) }} />}{o.nome}
                </button>
              ))}
            </div>
            <small className="mudo">Fundo neutro abre sozinho na cor da paleta da loja. Escolha outra cor da marca se preferir.</small>
          </div>
        )}
        {!travado && <MarcaDagua valor={{ lugar: v.__marca ?? "", forca: Number(v.__marca_forca) || FORCA_DA_MARCA, cor: v.__marca_cor ?? "" }} temLogo={!!marca?.logos.length || html.includes('id="logo-loja"')}
          mudar={(n) => setV((x) => ({ ...x, __marca: n.lugar, __marca_forca: String(n.forca), __marca_cor: n.cor }))} />}
        {!travado && !!v.__marca && (!temLogo || v.__logo === "sem") && qualLogo && <div>{qualLogo}</div>}
        {!travado && cores.length > 0 && (
          <div style={{ display: "grid", gap: 4 }}>
            <span className="linha entre"><b style={{ fontSize: 13.5 }}>Cores</b>
              {Object.keys(trocadas).length > 0 && <button type="button" style={{ background: "none", border: 0, padding: 0, cursor: "pointer", fontSize: 12.5, textDecoration: "underline" }} onClick={() => mudar("__cores", "")}>Voltar às cores do modelo</button>}
            </span>
            <div className="linha" style={{ gap: 10, flexWrap: "wrap" }}>
              {/* Na loja: cada cor do card só troca por uma cor da paleta do kit (a única cor da marca). */}
              {marca === undefined ? <small className="mudo">Carregando as cores da sua marca…</small> : marca && !marca.paleta.length ? (
                <small className="mudo">A sua paleta ainda está vazia: monte as cores da marca em Editar minha marca, no Montador, e elas aparecem aqui.</small>
              ) : marca ? cores.map((c) => (
                <div key={c} className="cor-da-peca" style={{ display: "grid", gap: 4, justifyItems: "start" }}>
                  <span style={{ width: 44, height: 28, borderRadius: 8, background: trocadas[c] ?? c, border: "1px solid var(--linha, #e5e0d8)" }} title="Cor do card" />
                  <span className="linha" style={{ gap: 4, flexWrap: "wrap" }} role="group" aria-label="Trocar por uma cor da paleta">
                    {marca.paleta.map((p) => (
                      <button key={p.hex} type="button" title={p.nome || p.hex} aria-label={`Usar ${p.nome || p.hex}`} onClick={() => mudarCor(c, p.hex)}
                        style={{ width: 22, height: 22, borderRadius: 11, background: p.hex, border: (trocadas[c] ?? c).toUpperCase() === p.hex ? "2px solid var(--ink)" : "1px solid #0003", cursor: "pointer", padding: 0 }} />
                    ))}
                  </span>
                </div>
              )) : cores.map((c) => (
                <label key={c} title="Toque para trocar esta cor" style={{ cursor: "pointer", display: "grid", justifyItems: "center", gap: 2 }}>
                  <input type="color" value={trocadas[c] ?? c} onChange={(e) => mudarCor(c, e.target.value)} style={{ width: 44, height: 44, border: "1px solid var(--linha, #e5e0d8)", borderRadius: 10, padding: 2, background: "#fff", cursor: "pointer" }} />
                </label>
              ))}
            </div>
            <small className="mudo">{marca && marca.paleta.length > 0 ? "Toque numa cor da sua paleta para trocar. A paleta muda em Editar minha marca, no Montador. As fotos não mudam de cor." : "Toque numa cor e escolha a da sua marca. As fotos não mudam de cor."}</small>
          </div>
        )}
        {travado ? <small className="mudo">Troque as fotos e os textos à vontade. O tamanho da letra e as cores já estão no padrão da marca.</small> : <small className="mudo">Toque em qualquer parte do card (texto, imagem, enfeite ou logo) para escolher: arraste para mudar de lugar, puxe a bolinha do canto para aumentar ou diminuir. Para destacar uma palavra em itálico, escreva entre asteriscos: *você*.</small>}
      </div>
      <div ref={caixa} style={{ display: "grid", gap: 10, justifyItems: "center" }}>
        <div style={{ width: modelo.largura * escala, height: modelo.altura * escala, overflow: "hidden", borderRadius: 4, boxShadow: "0 10px 28px rgba(20,18,16,.16)", background: "#eee" }}>
          <iframe ref={frame} title={`Prévia: ${modelo.nome}`} style={{ width: modelo.largura, height: modelo.altura, border: 0, transform: `scale(${escala})`, transformOrigin: "0 0", ...(travado ? { pointerEvents: "none" } : {}) }} />
        </div>
        {!travado && Elemento()}
        {msg && <div className="aviso" style={{ width: "100%" }}>{msg}</div>}
        <div className="linha" style={{ gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
          {!semBaixar && <button type="button" className="btn p" disabled={ocupado || !html} onClick={salvar}>{aoSalvar ? rotuloSalvar : "Baixar imagem"}</button>}
          {aoSalvar && baixarTambem && <button type="button" className="btn s" disabled={ocupado || !html} onClick={soBaixar}>Só baixar (sem data)</button>}
          {!semBaixar && (!aoSalvar || baixarTambem) && <button type="button" className="btn s" disabled={ocupado || !html} onClick={compartilhar}>Salvar no celular</button>}
          <button type="button" className="btn s" disabled={ocupado} onClick={() => setV({ ...valoresPadrao(modelo), ...(inicial ?? {}) })}>{inicial ? "Desfazer as mudanças" : "Voltar ao texto do modelo"}</button>
          {aoFechar && <button type="button" className="btn s" onClick={aoFechar}>Fechar</button>}
        </div>
      </div>
    </div>
  );
}
