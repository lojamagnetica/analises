"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BASE } from "@/lib/config";
import { confirmar } from "@/components/Confirmar";
import { guardarFoto, lerFotos, listarFotos, type FotoMini, type Montagem, type Perfil, type SlideMontagem } from "@/lib/conteudo-casa";

// Montador de carrossel: cada slide é uma arte de 1080x1350 em HTML (classes mc-*).
// Na arte dá para escrever direto nos textos, trocar e reposicionar fotos, mudar o fundo,
// escolher qualquer elemento (texto, foto, forma, traço) para arrastar, mudar o tamanho, trazer para frente/trás ou tirar,
// e baixar o PNG pronto (html2canvas, já usado no Carrossel tweet).

const W = 1080;
const H = 1350;
const FONTES = "https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;600&family=Fraunces:ital,wght@0,400;1,400&family=Caveat:wght@500&display=swap";
const PALETA = [
  { nome: "Verde escuro", cor: "#002626" },
  { nome: "Verde petróleo", cor: "#0E4749" },
  { nome: "Verde limão", cor: "#95C623" },
  { nome: "Laranja", cor: "#E55812" },
  { nome: "Linho", cor: "#EFE7DA" },
  { nome: "Cinza claro", cor: "#E4E2DD" },
  { nome: "Branco", cor: "#FFFFFF" },
];

const BASE_CSS = `
.mc-s{width:${W}px;height:${H}px;position:relative;overflow:hidden;font-family:Poppins,sans-serif;color:#002626;text-align:left;line-height:normal}
.mc-s *{box-sizing:border-box;margin:0;padding:0}
`;
const EXTRA_CSS = `
.mc-s .mc-ph{background-size:cover;background-repeat:no-repeat}
.mc-edit [contenteditable="true"]{cursor:text;border-radius:4px}
.mc-edit [contenteditable="true"]:hover{outline:3px dashed rgba(149,198,35,.9);outline-offset:4px}
.mc-edit [contenteditable="true"]:focus{outline:3px solid #95C623;outline-offset:4px}
.mc-edit [data-foto]{cursor:pointer}
.mc-edit [data-foto]:hover{outline:4px dashed #E55812;outline-offset:-4px}
.mc-edit .mc-sel{outline:6px solid #E55812!important;outline-offset:-6px}
.mc-edit .mc-s *:not([contenteditable="true"]){touch-action:none}
.mc-mini{position:relative;overflow:hidden;border-radius:6px;cursor:pointer;border:2px solid transparent}
.mc-mini.on{border-color:#E55812}
.mc-mini>div{transform-origin:0 0;pointer-events:none}
.mc-gal{display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:6px;max-height:260px;overflow:auto;padding:2px}
.mc-gal button{padding:0;border:2px solid transparent;border-radius:6px;overflow:hidden;cursor:pointer;aspect-ratio:3/4;background:#ddd}
.mc-gal button.on{border-color:#E55812}
.mc-gal img{width:100%;height:100%;object-fit:cover;display:block}
.mc-cores{display:flex;flex-wrap:wrap;gap:6px}
.mc-cores button{width:30px;height:30px;border-radius:50%;border:2px solid rgba(0,0,0,.15);cursor:pointer;padding:0}
.mc-setas{display:grid;grid-template-columns:repeat(3,40px);gap:4px}
.mc-setas button{height:40px;padding:0}
`;

type H2C = (el: HTMLElement, o: Record<string, unknown>) => Promise<HTMLCanvasElement>;
let h2cPromessa: Promise<H2C> | null = null;
function html2canvas(): Promise<H2C> {
  const w = window as unknown as { html2canvas?: H2C };
  if (w.html2canvas) return Promise.resolve(w.html2canvas);
  h2cPromessa ??= new Promise((ok, erro) => {
    const s = document.createElement("script");
    s.src = `${BASE}/vendor/html2canvas.min.js`;
    s.onload = () => (w.html2canvas ? ok(w.html2canvas) : erro(new Error("html2canvas")));
    s.onerror = () => erro(new Error("html2canvas"));
    document.head.appendChild(s);
  });
  return h2cPromessa;
}

/** Fontes do Google embutidas (data URL), para a foto do slide sair com as mesmas letras da tela. */
let fontesPromessa: Promise<string> | null = null;
const paraDataUrl = (b: Blob) => new Promise<string>((ok, erro) => { const f = new FileReader(); f.onload = () => ok(String(f.result)); f.onerror = () => erro(f.error); f.readAsDataURL(b); });
function fontesEmbutidas(): Promise<string> {
  fontesPromessa ??= (async () => {
    const css = await (await fetch(FONTES)).text();
    const blocos = css.split(/(?=\/\*)/).filter((b) => /^\/\*\s*(latin|latin-ext)\s*\*\//.test(b));
    const out: string[] = [];
    for (const b of blocos) {
      const m = b.match(/url\((https:[^)]+)\)/);
      out.push(m ? b.replace(m[1], await paraDataUrl(await (await fetch(m[1])).blob())) : b);
    }
    return out.join("\n");
  })();
  fontesPromessa.catch(() => { fontesPromessa = null; });
  return fontesPromessa;
}
/** Fotografa o slide com o próprio navegador (SVG foreignObject): sai igual ao que aparece na tela,
 *  com rotações, filtros e fontes. Se o navegador recusar, o montador cai no html2canvas. */
async function fotografarNativo(html: string, bg: string, css: string): Promise<Blob> {
  const fontes = await fontesEmbutidas();
  const caixa = document.createElement("div");
  caixa.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
  caixa.innerHTML = `<style>${fontes}\n${css}</style><div class="mc-s" style="background:${bg}">${html}</div>`;
  const xml = new XMLSerializer().serializeToString(caixa);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><foreignObject x="0" y="0" width="${W}" height="${H}">${xml}</foreignObject></svg>`;
  const img = new Image();
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await img.decode();
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const c = cv.getContext("2d")!;
  const pintar = () => { c.fillStyle = bg; c.fillRect(0, 0, W, H); c.drawImage(img, 0, 0, W, H); };
  pintar(); await new Promise((r) => setTimeout(r, 250)); pintar(); // Safari só pinta as fotos na 2ª vez
  return await new Promise<Blob>((ok, erro) => { try { cv.toBlob((b) => (b ? ok(b) : erro(new Error("png"))), "image/png"); } catch (e) { erro(e as Error); } });
}

function useFontes() {
  useEffect(() => {
    if (document.querySelector(`link[data-mc-fontes]`)) return;
    const l = document.createElement("link");
    l.rel = "stylesheet"; l.href = FONTES; l.dataset.mcFontes = "1";
    document.head.appendChild(l);
  }, []);
}

const ID = /foto:([0-9a-f-]{36})/g;
const idsDe = (html: string) => [...new Set([...html.matchAll(ID)].map((m) => m[1]))];
/** url(foto:<id>) em qualquer grafia. O navegador, ao salvar o slide, escreve url("foto:<id>") e, dentro do
 *  atributo style, url(&quot;foto:<id>&quot;); sem aceitar as aspas a foto sumia depois de qualquer edição. */
const REF = /url\((?:&quot;|["'])?foto:([0-9a-f-]{36})(?:&quot;|["'])?\)/g;
/** Troca as referências foto:<id> pelas imagens carregadas (ou a miniatura enquanto carrega). */
const mostrar = (html: string, fotos: Record<string, string>) => html.replace(REF, (_, id) => `url(${fotos[id] ?? ""})`);

/** Tira o que o editor colocou e qualquer coisa perigosa antes de salvar. As fotos voltam a ser foto:<id>. */
function limpar(html: string) {
  const d = document.createElement("div");
  d.innerHTML = html;
  d.querySelectorAll<HTMLElement>("[data-foto-id]").forEach((el) => { el.style.backgroundImage = `url(foto:${el.dataset.fotoId})`; });
  d.querySelectorAll("script,style,iframe,object,embed,link,meta").forEach((n) => n.remove());
  d.querySelectorAll("*").forEach((el) => {
    el.removeAttribute("contenteditable");
    el.removeAttribute("spellcheck");
    el.classList.remove("mc-sel");
    if (!el.getAttribute("class")) el.removeAttribute("class");
    [...el.attributes].forEach((a) => { if (/^on/i.test(a.name) || /javascript:/i.test(a.value)) el.removeAttribute(a.name); });
  });
  return d.innerHTML.replace(REF, "url(foto:$1)");
}

/** Elementos com texto próprio viram editáveis (o mais de fora, para não aninhar). */
function marcarEditaveis(raiz: HTMLElement) {
  raiz.querySelectorAll<HTMLElement>("*").forEach((el) => {
    if (el.closest("[contenteditable='true']")) return;
    const temTexto = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
    if (temTexto) { el.contentEditable = "true"; el.spellcheck = true; }
  });
}

const posicao = (el: HTMLElement) => {
  const [x, y] = (el.style.backgroundPosition || "50% 50%").split(" ").map((v) => parseFloat(v));
  return { x: isNaN(x) ? 50 : x, y: isNaN(y) ? 50 : y };
};

/** UUID v5 (namespace URL), o mesmo id que os carrosséis prontos usam para cada foto do ensaio. */
async function uuid5(nome: string) {
  const ns = "6ba7b8119dad11d180b400c04fd430c8".match(/../g)!.map((h) => parseInt(h, 16));
  const dados = new Uint8Array([...ns, ...new TextEncoder().encode(nome)]);
  const b = new Uint8Array(await crypto.subtle.digest("SHA-1", dados)).slice(0, 16);
  b[6] = (b[6] & 0x0f) | 0x50; b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

async function reduzir(f: File, lado: number, q: number): Promise<string> {
  const img = await createImageBitmap(f);
  const k = Math.min(1, lado / Math.min(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", q);
}

function Mini({ s, css, on, n, fotos, aoClicar }: { s: SlideMontagem; css: string; on: boolean; n: number; fotos: Record<string, string>; aoClicar: () => void }) {
  const k = 0.16;
  return (
    <button type="button" className={`mc-mini${on ? " on" : ""}`} style={{ width: W * k + 4, height: H * k + 4, padding: 0, background: "none" }} onClick={aoClicar} aria-label={`Slide ${n}`}>
      <div style={{ transform: `scale(${k})` }}>
        <style>{css}</style>
        <div className="mc-s" style={{ background: s.bg }} dangerouslySetInnerHTML={{ __html: mostrar(s.html, fotos) }} />
      </div>
    </button>
  );
}

export function MontadorCarrossel({ perfil, montagem, arquivo, quem, aoSalvar, aoAprovar }: {
  perfil: Perfil;
  montagem: Montagem;
  arquivo: string;
  quem: string;
  aoSalvar: (m: Montagem) => Promise<void>;
  aoAprovar: (m: Montagem) => Promise<void>;
}) {
  useFontes();
  const original = useRef(montagem);
  const [slides, setSlides] = useState<SlideMontagem[]>(montagem.slides);
  const [galeria, setGaleria] = useState<FotoMini[]>([]);
  const [cache, setCache] = useState<Record<string, string>>({});
  const [pronto, setPronto] = useState(false);
  const [i, setI] = useState(0);
  const [mudou, setMudou] = useState(false);
  const [msg, setMsg] = useState("");
  const [foto, setFoto] = useState<HTMLElement | null>(null);
  const [alvo, setAlvo] = useState<HTMLElement | null>(null);
  const [forma, setForma] = useState(false);
  const [pos, setPos] = useState({ x: 50, y: 50 });
  const [largura, setLargura] = useState(420);
  const caixa = useRef<HTMLDivElement>(null);
  const arte = useRef<HTMLDivElement>(null);
  const css = BASE_CSS + montagem.css + EXTRA_CSS;
  const escala = Math.min(1, largura / W);
  const s = slides[i];

  useEffect(() => {
    const el = caixa.current; if (!el) return;
    const ro = new ResizeObserver(() => setLargura(Math.min(540, el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Galeria (miniaturas) e as fotos que os slides usam.
  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const [g, f] = await Promise.all([listarFotos(perfil), lerFotos(idsDe(montagem.slides.map((x) => x.html).join(" ")))]);
        if (!vivo) return;
        setGaleria(g); setCache(f);
      } catch (e) { if (vivo) setMsg(`Não consegui carregar as fotos: ${(e as Error).message}`); }
      if (vivo) setPronto(true);
    })();
    return () => { vivo = false; };
  }, [perfil, montagem.slides]);
  const vistas = useMemo(() => ({ ...Object.fromEntries(galeria.filter((g) => g.mini).map((g) => [g.id, g.mini!])), ...cache }), [galeria, cache]);

  // Monta o slide escolhido na área de edição (sem o React reescrever a cada letra).
  useEffect(() => {
    const el = arte.current; if (!el || !pronto) return;
    el.innerHTML = mostrar(slides[i].html, vistas);
    marcarEditaveis(el);
    setFoto(null); setAlvo(null); setForma(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, original.current, pronto]);

  const guardar = useCallback(() => {
    const el = arte.current; if (!el) return;
    const html = limpar(el.innerHTML);
    setSlides((v) => v.map((x, k) => (k === i ? { ...x, html } : x)));
    setMudou(true);
  }, [i]);

  const clicarArte = (e: React.MouseEvent) => {
    if (arrastou.current) { arrastou.current = false; return; }
    const t = e.target as HTMLElement;
    const f = t.closest<HTMLElement>("[data-foto]");
    arte.current?.querySelectorAll(".mc-sel").forEach((n) => n.classList.remove("mc-sel"));
    if (f && !t.closest("[contenteditable='true']")) {
      f.classList.add("mc-sel"); setFoto(f); setAlvo(f); setForma(false); setPos(posicao(f));
      return;
    }
    setFoto(null);
    const ed = t.closest<HTMLElement>("[contenteditable='true']");
    if (ed) { setAlvo(ed); setForma(false); return; }
    // Forma, traço ou enfeite: o elemento tocado (o de fora, se ele estiver dentro de um bloco solto na arte).
    const el = t !== arte.current && arte.current?.contains(t) ? t : null;
    if (el) el.classList.add("mc-sel");
    setAlvo(el); setForma(!!el);
  };
  // Arrastar (dedo ou mouse) o elemento escolhido que não é texto: foto, forma, traço.
  const arrasto = useRef<{ x: number; y: number; l: number; t: number; el: HTMLElement } | null>(null);
  const arrastou = useRef(false);
  const pegar = (e: React.PointerEvent) => {
    const el = alvo; const t = e.target as HTMLElement;
    if (!el || !el.contains(t) || t.closest("[contenteditable='true']")) return;
    const cs = getComputedStyle(el); if (cs.position !== "absolute") return;
    arrastou.current = false;
    arrasto.current = { x: e.clientX, y: e.clientY, l: parseFloat(cs.left) || 0, t: parseFloat(cs.top) || 0, el };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const levar = (e: React.PointerEvent) => {
    const a = arrasto.current; if (!a) return;
    if (Math.hypot(e.clientX - a.x, e.clientY - a.y) > 3) arrastou.current = true;
    a.el.style.left = `${Math.round(a.l + (e.clientX - a.x) / escala)}px`; a.el.style.top = `${Math.round(a.t + (e.clientY - a.y) / escala)}px`;
    if (a.el.style.right) a.el.style.right = "auto";
    if (a.el.style.bottom) a.el.style.bottom = "auto";
  };
  const soltar = () => { if (arrasto.current) { arrasto.current = null; guardar(); } };
  const camada = (frente: boolean) => {
    const el = alvo; if (!el) return;
    const z = [...(el.parentElement?.children ?? [])].map((n) => parseInt(getComputedStyle(n).zIndex) || 0);
    el.style.zIndex = String(frente ? Math.max(0, ...z) + 1 : Math.min(0, ...z) - 1);
    if (getComputedStyle(el).position === "static") el.style.position = "relative";
    guardar();
  };
  const tirar = async () => {
    const el = alvo; if (!el) return;
    if (!(await confirmar("Tirar este elemento do slide? Até salvar, “Voltar este slide ao salvo” traz de volta."))) return;
    el.remove(); setAlvo(null); setFoto(null); setForma(false); guardar();
  };

  const trocarFoto = async (id: string) => {
    if (!foto) return;
    let dados = cache[id];
    if (!dados) {
      setMsg("Carregando a foto…");
      try { const f = await lerFotos([id]); dados = f[id]; setCache((c) => ({ ...c, ...f })); setMsg(""); }
      catch (e) { setMsg(`Não consegui carregar a foto: ${(e as Error).message}`); return; }
    }
    foto.dataset.fotoId = id;
    foto.style.backgroundImage = `url(${dados})`;
    foto.style.backgroundPosition = "50% 50%"; setPos({ x: 50, y: 50 });
    guardar();
  };
  const mexerPos = (x: number, y: number) => {
    if (!foto) return;
    setPos({ x, y }); foto.style.backgroundPosition = `${x}% ${y}%`; guardar();
  };
  const subir = async (f: File | undefined) => {
    if (!f) return;
    setMsg("Guardando a foto…");
    try {
      const [dados, mini] = await Promise.all([reduzir(f, 1350, 0.8), reduzir(f, 200, 0.7)]);
      const id = await guardarFoto(perfil, f.name, dados, mini);
      setGaleria((v) => [{ id, nome: f.name, mini }, ...v]);
      setCache((c) => ({ ...c, [id]: dados }));
      if (foto) { foto.dataset.fotoId = id; foto.style.backgroundImage = `url(${dados})`; foto.style.backgroundPosition = "50% 50%"; setPos({ x: 50, y: 50 }); guardar(); }
      setMsg("");
    } catch (e) { setMsg(`Não consegui subir a foto: ${(e as Error).message}`); }
  };

  // Fotos que os slides usam e ainda não estão no Hub (antes da importação das fotos do ensaio).
  const faltando = useMemo(() => (pronto ? idsDe(slides.map((x) => x.html).join(" ")).filter((id) => !cache[id]) : []), [pronto, slides, cache]);
  const importar = async (lista: FileList | null) => {
    const fs = [...(lista ?? [])]; if (!fs.length) return;
    const novas: Record<string, string> = {};
    for (let k = 0; k < fs.length; k++) {
      const f = fs[k];
      setMsg(`Importando ${k + 1} de ${fs.length}…`);
      const nome = f.name.replace(/\.[^.]+$/, "");
      const id = await uuid5(`${perfil}-ensaio-${nome.replace(/^IMG_/i, "")}`);
      try {
        const [dados, mini] = await Promise.all([reduzir(f, 1350, 0.85), reduzir(f, 200, 0.7)]);
        await guardarFoto(perfil, nome, dados, mini, id);
        novas[id] = dados;
      } catch (e) { setMsg(`Não consegui importar ${f.name}: ${(e as Error).message}`); return; }
    }
    setCache((c) => ({ ...c, ...novas }));
    setGaleria(await listarFotos(perfil).catch(() => galeria));
    const el = arte.current;
    if (el) { el.innerHTML = mostrar(slides[i].html, { ...vistas, ...novas }); marcarEditaveis(el); }
    setMsg(`${Object.keys(novas).length} fotos importadas ✓`);
  };

  const mover = (dx: number, dy: number) => {
    const el = alvo; if (!el) return;
    const cs = getComputedStyle(el);
    if (cs.position !== "absolute") { setMsg("Este texto acompanha o bloco dele. Mova o bloco de fora ou só edite o texto."); return; }
    el.style.left = `${parseFloat(cs.left) + dx}px`;
    if (cs.right !== "auto" && el.style.right) el.style.right = `${parseFloat(cs.right) - dx}px`;
    el.style.top = `${parseFloat(cs.top) + dy}px`;
    guardar();
  };
  const tamanho = (d: number) => {
    const el = alvo; if (!el) return;
    if (foto || forma) {
      // Foto e forma: largura e altura juntas, a partir do centro.
      const b = el.getBoundingClientRect(), k = 1 + d / 50, w = b.width / escala, h = b.height / escala, cs = getComputedStyle(el);
      el.style.width = `${Math.round(w * k)}px`; el.style.height = `${Math.round(h * k)}px`;
      if (cs.position === "absolute") { el.style.left = `${Math.round((parseFloat(cs.left) || 0) - (w * k - w) / 2)}px`; el.style.top = `${Math.round((parseFloat(cs.top) || 0) - (h * k - h) / 2)}px`; if (el.style.right) el.style.right = "auto"; if (el.style.bottom) el.style.bottom = "auto"; }
      guardar(); return;
    }
    const atual = parseFloat(getComputedStyle(el).fontSize);
    el.style.fontSize = `${Math.max(14, atual + d)}px`; guardar();
  };
  const corTexto = (c: string) => { if (alvo && !foto) { document.execCommand("foreColor", false, c); guardar(); } };
  const negrito = () => { if (alvo && !foto) { document.execCommand("bold"); guardar(); } };
  const fundo = (c: string) => { setSlides((v) => v.map((x, k) => (k === i ? { ...x, bg: c } : x))); setMudou(true); };

  const desfazerSlide = () => {
    const o = original.current.slides[i]; if (!o) return;
    setSlides((v) => v.map((x, k) => (k === i ? o : x)));
    if (arte.current) { arte.current.innerHTML = mostrar(o.html, vistas); marcarEditaveis(arte.current); }
    setMudou(true);
  };

  const montagemAtual = useMemo<Montagem>(() => ({ ...montagem, slides }), [montagem, slides]);

  const salvar = async () => {
    setMsg("Salvando…");
    try { await aoSalvar(montagemAtual); original.current = montagemAtual; setMudou(false); setMsg("Salvo ✓"); }
    catch (e) { setMsg(`Não salvou: ${(e as Error).message}`); }
  };

  const renderizar = async (k: number) => {
    await document.fonts.ready;
    const faltam = idsDe(slides[k].html).filter((id) => !cache[id]);
    const novas = faltam.length ? await lerFotos(faltam) : {};
    if (faltam.length) setCache((c) => ({ ...c, ...novas }));
    const nome = `${arquivo}-${String(k + 1).padStart(2, "0")}.png`;
    try {
      const b = await fotografarNativo(mostrar(slides[k].html, { ...cache, ...novas }), slides[k].bg, css);
      return new File([b], nome, { type: "image/png" });
    } catch { /* cai no html2canvas abaixo */ }
    const h2c = await html2canvas();
    const fora = document.createElement("div");
    fora.style.cssText = "position:fixed;left:-20000px;top:0;";
    fora.innerHTML = `<style>${css}</style><div class="mc-s" style="background:${slides[k].bg}">${mostrar(slides[k].html, { ...cache, ...novas })}</div>`;
    document.body.appendChild(fora);
    try {
      const alvoEl = fora.querySelector<HTMLElement>(".mc-s")!;
      const cv = await h2c(alvoEl, { scale: 1, width: W, height: H, backgroundColor: slides[k].bg, useCORS: true, logging: false });
      return await new Promise<File>((ok) => cv.toBlob((b) => ok(new File([b!], nome, { type: "image/png" })), "image/png"));
    } finally { fora.remove(); }
  };
  const baixar = (f: File) => {
    const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  const baixarUm = async () => {
    setMsg("Gerando o PNG…");
    try { baixar(await renderizar(i)); setMsg(""); } catch (e) { setMsg(`Não consegui gerar: ${(e as Error).message}`); }
  };
  const baixarTodos = async () => {
    try {
      const fs: File[] = [];
      for (let k = 0; k < slides.length; k++) { setMsg(`Gerando ${k + 1} de ${slides.length}…`); fs.push(await renderizar(k)); }
      const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
      if (nav.canShare?.({ files: fs })) { await nav.share({ files: fs }); setMsg(""); return; }
      for (const f of fs) { baixar(f); await new Promise((r) => setTimeout(r, 350)); }
      setMsg("");
    } catch (e) { if ((e as Error).name !== "AbortError") setMsg(`Não consegui gerar: ${(e as Error).message}`); else setMsg(""); }
  };
  const aprovar = async () => {
    setMsg("Aprovando…");
    try {
      const m = { ...montagemAtual, aprovado: { por: quem, em: new Date().toISOString() } };
      await aoAprovar(m); original.current = m; setMudou(false); setMsg("Carrossel aprovado ✓");
    } catch (e) { setMsg(`Não aprovou: ${(e as Error).message}`); }
  };

  const fotoAtual = foto?.dataset.fotoId ?? "";

  return (
    <div className="card mb">
      <style>{css}</style>
      <div className="linha entre">
        <h2 style={{ margin: 0 }}>Montador do carrossel</h2>
        <div className="linha" style={{ gap: 8 }}>
          {montagem.aprovado && !mudou && <span className="selo feito">Aprovado por {montagem.aprovado.por}</span>}
          <button type="button" className="btn p peq" disabled={!mudou} onClick={salvar}>Salvar alterações</button>
          <button type="button" className="btn s peq" onClick={aprovar}>Aprovar carrossel</button>
        </div>
      </div>
      {faltando.length > 0 && (
        <div className="card" style={{ border: "2px dashed #E55812", padding: 12, margin: "8px 0" }}>
          <b>Faltam {faltando.length} {faltando.length === 1 ? "foto" : "fotos"} do ensaio neste carrossel.</b>
          <p className="ajuda" style={{ margin: "4px 0 8px" }}>Toque em importar e escolha todas as fotos da pasta do ensaio de uma vez (IMG_4739.jpg, IMG_4362-pb.jpg…). Elas ficam guardadas para todos os carrosséis.</p>
          <label className="btn p peq" style={{ display: "inline-block", cursor: "pointer" }}>
            Importar fotos do ensaio
            <input type="file" accept="image/*" multiple style={{ display: "none" }} onChange={(e) => importar(e.target.files)} />
          </label>
        </div>
      )}
      <p className="mudo" style={{ fontSize: 14 }}>
        Toque num texto da arte para escrever por cima. Toque numa foto para trocar por outra do ensaio, subir uma nova ou ajustar o enquadramento.
        Toque em qualquer forma, traço ou foto para arrastar, mudar o tamanho, trazer para a frente ou tirar do slide.
        Depois, salve e baixe os PNGs.
      </p>
      {msg && <div className="aviso">{msg}</div>}

      <div style={{ display: "flex", gap: 8, overflowX: "auto", padding: "8px 2px" }}>
        {slides.map((x, k) => <Mini key={k} s={x} css={css} n={k + 1} on={k === i} fotos={vistas} aoClicar={() => setI(k)} />)}
      </div>

      <div className="grade g2 mt" style={{ alignItems: "start" }}>
        <div ref={caixa}>
          <div style={{ width: W * escala, height: H * escala, overflow: "hidden", borderRadius: 10, boxShadow: "0 6px 24px rgba(0,0,0,.15)" }}>
            <div className="mc-edit" style={{ transform: `scale(${escala})`, transformOrigin: "0 0", width: W, height: H }}>
              <div ref={arte} className="mc-s" style={{ background: s.bg }} onClick={clicarArte} onPointerDown={pegar} onPointerMove={levar} onPointerUp={soltar} onPointerCancel={soltar} onInput={guardar} onBlur={guardar}
                onPaste={(e) => { e.preventDefault(); document.execCommand("insertText", false, e.clipboardData.getData("text/plain")); }} />
            </div>
          </div>
          <div className="linha entre mt" style={{ gap: 8 }}>
            <button type="button" className="btn s peq" disabled={i === 0} onClick={() => setI(i - 1)}>← Anterior</button>
            <span className="mudo">Slide {i + 1} de {slides.length}</span>
            <button type="button" className="btn s peq" disabled={i === slides.length - 1} onClick={() => setI(i + 1)}>Próximo →</button>
          </div>
        </div>

        <div style={{ display: "grid", gap: 14 }}>
          {foto ? (
            <div>
              <b>Foto</b>
              <p className="ajuda" style={{ margin: "4px 0 8px" }}>Escolha outra foto ou suba uma nova.</p>
              <div className="mc-gal">
                {galeria.map((g) => (
                  <button type="button" key={g.id} className={g.id === fotoAtual ? "on" : ""} title={g.nome ?? ""} onClick={() => trocarFoto(g.id)}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={g.mini ?? ""} alt={g.nome ?? ""} loading="lazy" />
                  </button>
                ))}
              </div>
              <label className="btn s peq mt" style={{ display: "inline-block", cursor: "pointer" }}>
                Subir foto nova
                <input type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => subir(e.target.files?.[0])} />
              </label>
              <label className="rotulo">Enquadramento: lados</label>
              <input type="range" min={0} max={100} value={pos.x} onChange={(e) => mexerPos(Number(e.target.value), pos.y)} />
              <label className="rotulo">Enquadramento: altura</label>
              <input type="range" min={0} max={100} value={pos.y} onChange={(e) => mexerPos(pos.x, Number(e.target.value))} />
            </div>
          ) : (
            <div>
              <b>Texto</b>
              <p className="ajuda" style={{ margin: "4px 0 8px" }}>{alvo ? "Selecione palavras para pintar ou deixar em negrito." : "Toque num texto da arte para editar."}</p>
              <div className="linha" style={{ gap: 6 }}>
                <button type="button" className="btn s peq" disabled={!alvo} onMouseDown={(e) => e.preventDefault()} onClick={negrito}><b>N</b> negrito</button>
                <button type="button" className="btn s peq" disabled={!alvo} onClick={() => tamanho(-4)}>A−</button>
                <button type="button" className="btn s peq" disabled={!alvo} onClick={() => tamanho(4)}>A+</button>
              </div>
              <label className="rotulo">Cor das palavras selecionadas</label>
              <div className="mc-cores">
                {PALETA.map((c) => <button type="button" key={c.cor} title={c.nome} aria-label={c.nome} style={{ background: c.cor }} onMouseDown={(e) => e.preventDefault()} onClick={() => corTexto(c.cor)} />)}
              </div>
            </div>
          )}
          {alvo && (
            <div>
              <b>{foto ? "Foto escolhida" : forma ? "Elemento escolhido" : "Texto escolhido"}</b>
              <div className="linha mt" style={{ gap: 6, flexWrap: "wrap" }}>
                {(foto || forma) && <><button type="button" className="btn s peq" aria-label="Diminuir o elemento" onClick={() => tamanho(-4)}>Tamanho −</button>
                  <button type="button" className="btn s peq" aria-label="Aumentar o elemento" onClick={() => tamanho(4)}>Tamanho +</button></>}
                <button type="button" className="btn s peq" aria-label="Trazer para a frente" onClick={() => camada(true)}>Frente</button>
                <button type="button" className="btn s peq" aria-label="Mandar para trás" onClick={() => camada(false)}>Trás</button>
                <button type="button" className="btn s peq" onClick={tirar}>Tirar do slide</button>
              </div>
              {(foto || forma) && <p className="ajuda">Arraste na arte para mudar de lugar.</p>}
            </div>
          )}
          <div>
            <b>Mover {foto ? "a foto" : forma ? "o elemento" : "o texto"}</b>
            <div className="mc-setas mt">
              <span /><button type="button" className="btn s" disabled={!alvo} onClick={() => mover(0, -10)} aria-label="Para cima">↑</button><span />
              <button type="button" className="btn s" disabled={!alvo} onClick={() => mover(-10, 0)} aria-label="Para a esquerda">←</button>
              <button type="button" className="btn s" disabled={!alvo} onClick={() => mover(0, 10)} aria-label="Para baixo">↓</button>
              <button type="button" className="btn s" disabled={!alvo} onClick={() => mover(10, 0)} aria-label="Para a direita">→</button>
            </div>
            <p className="ajuda">Mantenha os textos longe das bordas (margem do Instagram).</p>
          </div>
          <div>
            <b>Fundo do slide</b>
            <div className="mc-cores mt">
              {PALETA.map((c) => <button type="button" key={c.cor} title={c.nome} aria-label={c.nome} style={{ background: c.cor, outline: s.bg === c.cor ? "3px solid #E55812" : "none" }} onClick={() => fundo(c.cor)} />)}
            </div>
          </div>
          <div className="linha" style={{ gap: 8 }}>
            <button type="button" className="btn p peq" onClick={baixarUm}>Baixar este slide</button>
            <button type="button" className="btn s peq" onClick={baixarTodos}>Baixar todos ({slides.length})</button>
            <button type="button" className="btn s peq" onClick={desfazerSlide}>Voltar este slide ao salvo</button>
          </div>
        </div>
      </div>
    </div>
  );
}
