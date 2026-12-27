"use client";

// Modelos de card da campanha: a arte é um HTML pronto (cores, logo e letras travados) e a loja
// só troca os campos marcados com data-campo. O HTML fica no Storage; a imagem sai pelo próprio navegador
// (igual à prévia) e, só se ele recusar, pelo html2canvas.
import { supabaseBrowser } from "@/lib/supabase/client";
import { fotografarDocumento } from "@/lib/foto-nativa";

const sb = () => supabaseBrowser();
const BALDE = "relatorios";

export type TipoCampo = "texto" | "linhas" | "foto";
export type Campo = { chave: string; rotulo: string; tipo: TipoCampo; valor: string };
export type Modelo = {
  id: string; portal_id: string; nome: string; grupo: string; largura: number; altura: number;
  arquivo: string; campos: Campo[]; ordem: number;
  /** Logo inicial definida pela equipe na liberação ("" como no modelo, "sem", ou um canto). A loja ainda pode mudar. */
  logo_preset?: string;
  /** O que a equipe salvou no modelo (textos, posições, tamanhos, camadas, cores): é assim que ele abre para as lojas. */
  ajustes?: Record<string, string>;
};
export type Valores = Record<string, string>;

export async function listarModelos(portalId: string): Promise<Modelo[]> {
  const { data, error } = await sb().from("loja_modelos").select("*").eq("portal_id", portalId).order("grupo").order("ordem");
  if (error) throw new Error(error.message);
  return (data ?? []) as Modelo[];
}

export async function lerModelo(id: string): Promise<Modelo | null> {
  const { data } = await sb().from("loja_modelos").select("*").eq("id", id).maybeSingle();
  return (data as Modelo) ?? null;
}

const cacheHtml = new Map<string, string>();
/** Guarda um HTML já pronto (ex.: o design vestido com o Kit da marca em Avisos e datas) para o editor abrir por este arquivo. */
export const guardarHtml = (arquivo: string, html: string) => { cacheHtml.set(arquivo, html); };
/** Esquece o HTML guardado de um modelo (depois que a equipe salva fotos nele). */
export const esquecerHtml = (...ids: string[]) => { for (const k of [...cacheHtml.keys()]) if (ids.every((id) => k.includes(id))) cacheHtml.delete(k); };

/** Fotos de exemplo salvas pela equipe no modelo: vão dentro do HTML e valem enquanto a loja não põe a dela. */
export function comFotosDoModelo(html: string, fotos: Record<string, string>): string {
  const cheias = Object.fromEntries(Object.entries(fotos).filter(([, f]) => !!f));
  if (!Object.keys(cheias).length) return html;
  const bloco = `<script type="application/json" id="fotos-modelo">${JSON.stringify(cheias).replace(/</g, "\\u003c")}</script>`;
  return /<\/head>/i.test(html) ? html.replace(/<\/head>/i, () => `${bloco}</head>`) : html + bloco;
}
const lerFotos = (t: string | null | undefined): Record<string, string> => { try { return JSON.parse(t || "{}"); } catch { return {}; } };
export const fotosDoHtml = (html: string) => lerFotos(html.match(/<script[^>]*id="fotos-modelo"[^>]*>([\s\S]*?)<\/script>/)?.[1]);
const fotosPorDoc = new WeakMap<Document, Record<string, string>>();
function fotosDoDoc(doc: Document) {
  let f = fotosPorDoc.get(doc);
  if (!f) { f = lerFotos(doc.getElementById("fotos-modelo")?.textContent); fotosPorDoc.set(doc, f); }
  return f;
}

export async function htmlDoModelo(m: Modelo): Promise<string> {
  const c = cacheHtml.get(m.arquivo); if (c) return c;
  // Designs da biblioteca (kits do Canva): o HTML mora na linha de modelos_design.
  // "design:<id>@<carrossel>": a tela dentro de um carrossel, com as fotos de exemplo dele por cima das da peça.
  if (m.arquivo.startsWith("design:")) {
    const [id, carrossel] = m.arquivo.slice(7).split("@");
    const [{ data, error }, car] = await Promise.all([
      sb().from("modelos_design").select("html, fotos_modelo").eq("id", id).single(),
      carrossel ? sb().from("modelos_carrossel").select("fotos").eq("id", carrossel).maybeSingle() : null,
    ]);
    if (error || !data) throw new Error("Não consegui abrir o design.");
    const doCarrossel = (car?.data?.fotos ?? {}) as Record<string, Record<string, string>>;
    const html = comFotosDoModelo(data.html as string, { ...((data.fotos_modelo ?? {}) as Record<string, string>), ...(doCarrossel[id] ?? {}) });
    cacheHtml.set(m.arquivo, html);
    return html;
  }
  const { data } = await sb().storage.from(BALDE).createSignedUrl(m.arquivo, 3600);
  if (!data?.signedUrl) throw new Error("Não consegui abrir o modelo.");
  const t = await (await fetch(data.signedUrl)).text();
  cacheHtml.set(m.arquivo, t);
  return t;
}

/** Lê o bloco <script type="application/json" id="modelo"> do HTML: nome, tamanho e campos. */
export function lerDefinicao(html: string): { nome: string; grupo: string; largura: number; altura: number; ordem: number; campos: Campo[] } {
  const m = html.match(/<script[^>]*id=["']modelo["'][^>]*>([\s\S]*?)<\/script>/i);
  if (!m) throw new Error("Este arquivo não tem a definição do modelo.");
  const d = JSON.parse(m[1]);
  return { nome: d.nome ?? "Modelo", grupo: d.grupo ?? "", largura: d.largura ?? 1080, altura: d.altura ?? 1350, ordem: d.ordem ?? 0, campos: d.campos ?? [] };
}

/** A equipe sobe um modelo novo (.html com a definição dentro). */
export async function subirModelo(portalId: string, arquivo: File): Promise<Modelo> {
  const html = await arquivo.text();
  const d = lerDefinicao(html);
  const limpo = arquivo.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "_").slice(-60);
  const path = `${portalId}/modelos/${Date.now()}__${limpo}`;
  const { error } = await sb().storage.from(BALDE).upload(path, new Blob([html], { type: "text/html" }), { upsert: false, contentType: "text/html" });
  if (error) throw new Error("Não deu para subir o modelo.");
  const { data, error: e2 } = await sb().from("loja_modelos")
    .insert({ portal_id: portalId, nome: d.nome, grupo: d.grupo, largura: d.largura, altura: d.altura, ordem: d.ordem, campos: d.campos, arquivo: path })
    .select("*").single();
  if (e2) { await sb().storage.from(BALDE).remove([path]); throw new Error(e2.message); }
  return data as Modelo;
}

export async function apagarModelo(m: Modelo) {
  const { error } = await sb().from("loja_modelos").delete().eq("id", m.id);
  if (error) throw new Error(error.message);
  await sb().storage.from(BALDE).remove([m.arquivo]).catch(() => null);
}

export const valoresPadrao = (m: Modelo): Valores => ({ ...Object.fromEntries(m.campos.map((c) => [c.chave, c.valor ?? ""])), ...(m.logo_preset ? { __logo: m.logo_preset } : {}), ...(m.ajustes ?? {}) });

/** Põe os valores nos elementos com data-campo, dentro do documento do modelo. */
/** Ajuste da foto (posição e zoom), guardado no valor "<campo>__ajuste" como "x,y,zoom" (x e y de 0 a 100; zoom 1 a 3). */
export const chaveAjuste = (campo: string) => `${campo}__ajuste`;
export function lerAjuste(v: Valores, campo: string): { x: number; y: number; z: number } | null {
  const n = (v[chaveAjuste(campo)] ?? "").split(",").map(Number);
  return n.length === 3 && n.every((x) => Number.isFinite(x)) ? { x: n[0], y: n[1], z: n[2] } : null;
}
/** Liberdade no editor: mover (dx, dy em px do design), ampliar/reduzir o elemento (s) e a letra (fs).
 *  Guardado em "<campo>__livre" como "dx,dy,s,fs". Vale na prévia e na imagem baixada (mesmo aplicar). */
export const chaveLivre = (campo: string) => `${campo}__livre`;
export type Livre = { dx: number; dy: number; s: number; fs: number };
export const LIVRE0: Livre = { dx: 0, dy: 0, s: 1, fs: 1 };
export function lerLivre(v: Valores, campo: string): Livre {
  const n = (v[chaveLivre(campo)] ?? "").split(",").map(Number);
  return n.length === 4 && n.every((x) => Number.isFinite(x)) ? { dx: n[0], dy: n[1], s: n[2], fs: n[3] } : LIVRE0;
}
export const gravarLivre = (l: Livre) => `${Math.round(l.dx)},${Math.round(l.dy)},${+l.s.toFixed(2)},${+l.fs.toFixed(2)}`;
function aplicarLivre(el: HTMLElement, l: Livre, texto: boolean) {
  // Guarda o estilo que o design já trazia (tamanho da letra e transform do próprio design): nada do original se perde.
  el.dataset.fsi ??= el.style.fontSize;
  el.dataset.tri ??= el.style.transform;
  el.dataset.toi ??= el.style.transformOrigin;
  if (texto) {
    el.dataset.fs0 ??= getComputedStyle(el).fontSize;
    el.style.fontSize = l.fs === 1 ? el.dataset.fsi : `${parseFloat(el.dataset.fs0) * l.fs}px`;
  }
  const mexe = l.dx || l.dy || l.s !== 1;
  el.style.transform = mexe ? `translate(${l.dx}px, ${l.dy}px) scale(${l.s}) ${el.dataset.tri}`.trim() : el.dataset.tri;
  el.style.transformOrigin = mexe ? "center" : el.dataset.toi;
}
/** Editor livre (como no Canva): todo elemento do card pode ser escolhido, movido, aumentado, mandado para frente/trás
 *  ou tirado do card. Os campos usam a própria chave; o resto (imagens, enfeites, traços, logo) ganha "el-N" pela ordem
 *  no HTML do modelo, marcada antes de qualquer mudança: o número é sempre o mesmo, na prévia e na imagem baixada.
 *  Tudo fica nos valores do card (o modelo base não muda): "<id>__livre", "<id>__fora" e "__ordem" (de trás para frente). */
export const chaveFora = (id: string) => `${id}__fora`;
export const lerOrdem = (v: Valores): string[] => (v.__ordem ?? "").split(",").filter(Boolean);
export function marcarElementos(doc: Document) {
  const raiz = doc.body.firstElementChild as HTMLElement | null;
  if (!raiz || raiz.dataset.marcado) return;
  raiz.dataset.marcado = "1";
  let n = 0;
  const visitar = (el: Element) => {
    for (const f of Array.from(el.children) as HTMLElement[]) {
      if (["SCRIPT", "STYLE", "BR", "TEMPLATE", "LINK", "META"].includes(f.tagName.toUpperCase())) continue;
      if (f.dataset.campo) continue;
      // Um grupo sem campo dentro (ex.: a fileira de ícones, o quadro do cupom) mexe junto; com campo, desce nele.
      if (f.querySelector("[data-campo]")) { visitar(f); continue; }
      f.dataset.el = `el-${++n}`;
    }
  };
  visitar(raiz);
}
/** Os elementos de um id (um campo pode aparecer em mais de um lugar). */
export function elementosDe(doc: Document, id: string): HTMLElement[] {
  return Array.from(doc.querySelectorAll<HTMLElement>(id.startsWith("el-") ? `[data-el="${id}"]` : `[data-campo="${CSS.escape(id)}"]`));
}
const temTexto = (el: Element) => !!el.textContent?.trim() && !/^(IMG|SVG|CANVAS|VIDEO)$/i.test(el.tagName) && !el.querySelector("img,svg,canvas,video");
function aplicarElementos(doc: Document, v: Valores) {
  const raiz = doc.body.firstElementChild as HTMLElement | null;
  doc.querySelectorAll<HTMLElement>("[data-el]").forEach((el) => aplicarLivre(el, lerLivre(v, el.dataset.el!), temTexto(el)));
  // Tirar do card (e voltar): guarda como o elemento era exibido.
  doc.querySelectorAll<HTMLElement>("[data-el],[data-campo]").forEach((el) => {
    const id = el.dataset.el ?? el.dataset.campo!;
    if (v[chaveFora(id)]) { if (!el.dataset.fora) { el.dataset.dis0 = el.style.display; el.dataset.fora = "1"; } el.style.display = "none"; }
    else if (el.dataset.fora) { if (el.dataset.el) el.style.display = el.dataset.dis0 ?? ""; delete el.dataset.fora; } // o campo já volta sozinho
  });
  // Ordem das camadas: quem está na lista ganha z-index pela posição (o card isola, para nada sumir atrás do fundo).
  const ordem = lerOrdem(v);
  doc.querySelectorAll<HTMLElement>("[data-el],[data-campo]").forEach((el) => {
    el.dataset.z0 ??= el.style.zIndex; el.dataset.p0 ??= el.style.position;
    el.style.zIndex = el.dataset.z0; el.style.position = el.dataset.p0;
  });
  if (raiz) raiz.style.isolation = ordem.length ? "isolate" : "";
  ordem.forEach((id, i) => elementosDe(doc, id).forEach((el) => {
    if (getComputedStyle(el).position === "static") el.style.position = "relative";
    el.style.zIndex = String(i + 1);
  }));
}
/** Os elementos que a loja pode escolher, na ordem em que aparecem (de trás para frente), com um nome simples. */
export type Camada = { id: string; nome: string; texto: boolean; grande: boolean; fora: boolean };
export function camadasDoCard(doc: Document, m: Modelo, v: Valores): Camada[] {
  const raiz = doc.body.firstElementChild as HTMLElement | null;
  if (!raiz) return [];
  const area = raiz.clientWidth * raiz.clientHeight || 1;
  const logos = new Set(logosDoCard(doc));
  const vistos = new Set<string>();
  const cont: Record<string, number> = {};
  const numero = (k: string) => (cont[k] = (cont[k] ?? 0) + 1);
  const lista: (Camada & { z: number; i: number })[] = [];
  Array.from(raiz.querySelectorAll<HTMLElement>("[data-el],[data-campo]")).forEach((el, i) => {
    const id = el.dataset.el ?? el.dataset.campo!;
    if (vistos.has(id)) return;
    const fora = !!v[chaveFora(id)];
    const r = el.getBoundingClientRect();
    if (!fora && (r.width < 2 || r.height < 2 || getComputedStyle(el).display === "none" || getComputedStyle(el).visibility === "hidden")) return;
    vistos.add(id);
    const campo = el.dataset.campo ? m.campos.find((c) => c.chave === el.dataset.campo) : undefined;
    let nome: string;
    if (id === MARCA) nome = "Marca d'água";
    else if (campo) nome = campo.rotulo;
    else if (logos.has(el) || el.querySelector("[data-logo]") || el.dataset.logo !== undefined) nome = "Logo";
    else if (el.tagName === "IMG" || getComputedStyle(el).backgroundImage !== "none") nome = `Imagem ${numero("img")}`;
    else if (temTexto(el)) { const t = el.textContent!.trim().replace(/\s+/g, " "); nome = `Texto “${t.length > 16 ? t.slice(0, 15) + "…" : t}”`; }
    else if (el.tagName.toUpperCase() === "SVG" || el.querySelector("svg")) nome = `Ícone ${numero("ic")}`;
    else if (Math.min(r.width, r.height) <= 8) nome = `Traço ${numero("tr")}`;
    else nome = `Enfeite ${numero("en")}`;
    const z = parseInt(getComputedStyle(el).zIndex) || 0;
    lista.push({ id, nome, texto: campo ? campo.tipo !== "foto" : temTexto(el), grande: r.width * r.height >= area * 0.8, fora, z, i });
  });
  return lista.sort((a, b) => a.z - b.z || a.i - b.i).map(({ z: _z, i: _i, ...c }) => c);
}

/** Posição original da foto no modelo (em %), para o ajuste começar de onde a arte já estava. */
export function posicaoDoModelo(doc: Document, campo: string): { x: number; y: number } {
  const el = doc.querySelector<HTMLElement>(`[data-campo="${campo}"]`);
  const pos = el ? (el.dataset.pos0 ?? getComputedStyle(el).backgroundPosition) : "";
  const pct = (t: string | undefined, pad: number) => { if (!t) return pad; if (t === "left" || t === "top") return 0; if (t === "right" || t === "bottom") return 100; if (t === "center") return 50; const n = parseFloat(t); return t.endsWith("%") && Number.isFinite(n) ? n : pad; };
  const [a, b] = pos.split(/\s+/);
  return { x: pct(a, 50), y: pct(b, 50) };
}

/** Cores do design: as que aparecem no HTML (hex ou rgb/rgba), da mais usada para a menos usada, sem o branco e o preto puros. */
const hex2 = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
function normHex(h: string) { const x = h.replace("#", "").toLowerCase(); return "#" + (x.length === 3 ? x.split("").map((c) => c + c).join("") : x); }
const semDados = (html: string) => html.replace(/data:[^)"']*/g, "");
export function coresDoHtml(html: string, max = 6): string[] {
  const conta = new Map<string, number>();
  const somar = (c: string) => conta.set(c, (conta.get(c) ?? 0) + 1);
  const t = semDados(html);
  for (const m of t.matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-z_-])/gi)) somar(normHex(m[0]));
  for (const m of t.matchAll(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/gi)) somar(`#${hex2(+m[1])}${hex2(+m[2])}${hex2(+m[3])}`);
  return [...conta.entries()].filter(([c]) => c !== "#ffffff" && c !== "#000000").sort((a, b) => b[1] - a[1]).slice(0, max).map(([c]) => c);
}
/** As cores trocadas pela loja ficam no valor "__cores" como {"#original":"#nova"}. */
export function lerCores(v: Valores): Record<string, string> {
  try { const o = JSON.parse(v.__cores || "{}"); return o && typeof o === "object" ? o : {}; } catch { return {}; }
}
/** Troca as cores no HTML (hex e rgb/rgba, mantendo a transparência). As fotos e letras embutidas não mudam. */
/** Cor salva pela equipe no modelo aponta para o papel da paleta ("@destaque"), nunca para a cor de uma loja:
 *  aqui ela vira a cor da loja que está com a peça aberta (as variáveis do kit no HTML vestido). */
const PAPEIS_DO_KIT = ["fundo", "apoio", "destaque", "texto"] as const;
function coresDoKit(html: string): Record<string, string> {
  const raiz = html.match(/<style data-kit>[\s\S]*?:root\{([^}]*)\}/)?.[1] ?? "";
  return Object.fromEntries(PAPEIS_DO_KIT.map((p) => [`@${p}`, raiz.match(new RegExp(`--${p}:([^;}]+)`))?.[1]?.trim() ?? ""]).filter(([, c]) => c));
}
export function coresTrocadas(html: string, v: Valores): Record<string, string> {
  const kit = coresDoKit(html);
  return Object.fromEntries(Object.entries(lerCores(v)).map(([a, b]) => [a.startsWith("@") ? kit[a] : a, b.startsWith("@") ? kit[b] : b]).filter(([a, b]) => a && b));
}
/** O caminho de volta: a cor da paleta da loja aberta vira o papel dela, para acompanhar a paleta de cada loja. */
export function coresPorPapel(html: string, v: Valores): string {
  const kit = Object.entries(coresDoKit(html));
  const papel = (c: string) => (c.startsWith("@") ? c : kit.find(([, k]) => normHex(k) === normHex(c))?.[0] ?? c);
  const m = Object.fromEntries(Object.entries(lerCores(v)).map(([a, b]) => [papel(a), papel(b)]));
  return Object.keys(m).length ? JSON.stringify(m) : "";
}
export function trocarCores(html: string, mapa: Record<string, string>): string {
  const pares = Object.entries(mapa).filter(([a, b]) => a && b && normHex(a) !== normHex(b));
  if (!pares.length) return html;
  const novo = new Map(pares.map(([a, b]) => [normHex(a), normHex(b)]));
  // Não mexe dentro das fotos e letras embutidas (data:...).
  return html.split(/(data:[^)"']*)/g).map((parte, i) => i % 2 ? parte : parte
    .replace(/#([0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-z_-])/gi, (m) => novo.get(normHex(m)) ?? m)
    .replace(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(,\s*[\d.]+\s*)?\)/gi, (m, r, g, b, a) => {
      const n = novo.get(`#${hex2(+r)}${hex2(+g)}${hex2(+b)}`);
      if (!n) return m;
      const [R, G, B] = [1, 3, 5].map((k) => parseInt(n.slice(k, k + 2), 16));
      return a ? `rgba(${R},${G},${B}${a})` : `rgb(${R},${G},${B})`;
    })).join("");
}

/** Valor que marca "não usar" (a foto ou o detalhe some do card). */
export const SEM = "__sem__";
/** Equipe: a foto de exemplo sai do modelo e o lugar volta a ficar vazio. */
export const VAZIA = "__vazia__";
/** Os traços e enfeites que acompanham um campo: data-se="campo" ou a linha fina (.ln) colada nele. */
function acompanhantes(doc: Document, el: HTMLElement, chave: string): HTMLElement[] {
  const l = Array.from(doc.querySelectorAll<HTMLElement>(`[data-se="${chave}"]`));
  const prox = el.nextElementSibling as HTMLElement | null;
  if (prox?.classList.contains("ln")) l.push(prox);
  const ant = el.previousElementSibling as HTMLElement | null;
  if (ant?.classList.contains("ln") && !(ant.previousElementSibling as HTMLElement | null)?.dataset.campo) l.push(ant);
  return l;
}

/** A logo do card: marcada com data-logo no modelo ou, nos modelos antigos, a imagem pequena (até 400 px) fora dos campos. */
export function logosDoCard(doc: Document): HTMLElement[] {
  const marcadas = Array.from(doc.querySelectorAll<HTMLElement>("[data-logo]"));
  if (marcadas.length) return marcadas;
  const raiz = doc.body.firstElementChild;
  const nivel = (el: Element) => { let n = 0; for (let x: Element | null = el; x && x !== raiz; x = x.parentElement) n++; return n; };
  // Até 2 níveis abaixo do card: a logo solta ou ao lado de um texto. Mais fundo é enfeite dentro de um quadro.
  return Array.from(doc.querySelectorAll<HTMLImageElement>("img:not([data-campo])"))
    .filter((i) => i.dataset.el !== MARCA && !i.closest("[data-campo]") && (i.width || parseFloat(i.style.width)) <= 400 && nivel(i) <= 2);
}
const lugarOriginal = new WeakMap<HTMLElement, { pai: Node; depois: Node | null }>();
export const POSICOES_LOGO = [
  { id: "", rotulo: "Como no modelo" }, { id: "sup-esq", rotulo: "↖ Em cima, à esquerda" }, { id: "sup-dir", rotulo: "↗ Em cima, à direita" },
  { id: "inf-esq", rotulo: "↙ Embaixo, à esquerda" }, { id: "inf-dir", rotulo: "↘ Embaixo, à direita" }, { id: "sem", rotulo: "Sem logo" },
] as const;
/** Logos e símbolos do kit da loja (editor único da marca): id → imagem (data URL). A escolha de qual vai em cada
 *  peça (regra de 20/12) fica em v.__logo_id; sem escolha, vale a logo do modelo (a principal da loja). */
const LOGOS_DA_MARCA = new Map<string, string>();
export function registrarLogos(l: { id: string; src: string }[]) { LOGOS_DA_MARCA.clear(); for (const x of l) LOGOS_DA_MARCA.set(x.id, x.src); }
function trocarImagemDaLogo(logos: HTMLElement[], v: Valores) {
  const src = v.__logo_id ? LOGOS_DA_MARCA.get(v.__logo_id) : null;
  for (const el of logos) {
    if (el.tagName !== "IMG") continue;
    const img = el as HTMLImageElement;
    if (img.dataset.src0 === undefined) img.dataset.src0 = img.getAttribute("src") ?? "";
    const alvo = src ?? img.dataset.src0;
    if (img.getAttribute("src") !== alvo) img.setAttribute("src", alvo);
  }
}
/** Muda a logo de lugar (4 cantos fixos) ou tira do card, conforme v.__logo; troca qual logo vai, conforme v.__logo_id. */
function aplicarLogo(doc: Document, v: Valores) {
  const logos = logosDoCard(doc);
  if (!logos.length) return;
  trocarImagemDaLogo(logos, v);
  const raiz = doc.body.firstElementChild as HTMLElement | null;
  const modo = v.__logo ?? "";
  // A principal é a maior. Se ela está num grupo só de logo (ex.: o OB com o nome ao lado, sem campos), o grupo vai junto.
  const principal = [...logos].sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0];
  const pai = principal.parentElement;
  const alvo = pai && pai !== raiz && !pai.querySelector("[data-campo]") ? pai : principal;
  const guardar = (el: HTMLElement) => {
    if (el.dataset.estilo0 === undefined) { const r = el.getBoundingClientRect(); el.dataset.estilo0 = el.getAttribute("style") ?? ""; el.dataset.w0 = String(r.width); el.dataset.h0 = String(r.height); }
    if (!lugarOriginal.has(el) && el.parentNode) lugarOriginal.set(el, { pai: el.parentNode, depois: el.nextSibling });
  };
  const restaurar = (el: HTMLElement) => {
    el.setAttribute("style", el.dataset.estilo0 ?? "");
    const orig = lugarOriginal.get(el);
    if (orig && el.parentNode !== orig.pai) orig.pai.insertBefore(el, orig.depois);
  };
  [...logos, alvo].forEach(guardar);
  [...logos, alvo].forEach(restaurar);
  if (modo === "sem") { logos.forEach((el) => { el.style.display = "none"; }); if (alvo !== principal) alvo.style.display = "none"; return; }
  if (!modo) return;
  if (raiz && alvo.parentElement !== raiz) raiz.appendChild(alvo);
  const m = 64;
  Object.assign(alvo.style, { position: "absolute", width: `${alvo.dataset.w0}px`, height: `${alvo.dataset.h0}px`, left: "", right: "", top: "", bottom: "", inset: "", zIndex: "5", margin: "0" });
  if (modo.startsWith("sup")) alvo.style.top = `${m}px`; else alvo.style.bottom = `${m}px`;
  if (modo.endsWith("esq")) alvo.style.left = `${m}px`; else alvo.style.right = `${m}px`;
}

/** Marca d'água: a logo da loja bem clara por cima da arte, em qualquer modelo. É um elemento do card como os outros
 *  (arrasta, aumenta, muda de camada). v.__marca = lugar ("" = sem), v.__marca_forca (0.05 a 1), v.__marca_cor. */
export const MARCA = "el-marca";
export const LUGARES_DA_MARCA = [
  { id: "", rotulo: "Sem marca d'água" }, { id: "centro", rotulo: "No centro" }, { id: "sup-esq", rotulo: "↖ Em cima, à esquerda" }, { id: "sup-dir", rotulo: "↗ Em cima, à direita" },
  { id: "inf-esq", rotulo: "↙ Embaixo, à esquerda" }, { id: "inf-dir", rotulo: "↘ Embaixo, à direita" },
] as const;
export const CORES_DA_MARCA = [{ id: "", rotulo: "Cor da logo" }, { id: "branca", rotulo: "Branca" }, { id: "preta", rotulo: "Preta" }] as const;
export const FORCA_DA_MARCA = 0.25;
export const filtroDaMarca = (cor?: string) => (cor === "branca" ? "brightness(0) invert(1)" : cor === "preta" ? "brightness(0)" : "");
function aplicarMarca(doc: Document, v: Valores) {
  const raiz = doc.body.firstElementChild as HTMLElement | null;
  let el = doc.querySelector<HTMLImageElement>(`[data-el="${MARCA}"]`);
  const lugar = v.__marca ?? "";
  const src = (v.__logo_id && LOGOS_DA_MARCA.get(v.__logo_id)) || doc.getElementById("logo-loja")?.textContent || LOGOS_DA_MARCA.get("principal");
  if (!raiz || !lugar || !src) { el?.remove(); return; }
  if (!el) {
    el = doc.createElement("img"); el.dataset.el = MARCA; el.alt = "";
    if (getComputedStyle(raiz).position === "static") raiz.style.position = "relative";
    el.style.zIndex = "20"; raiz.appendChild(el);
  }
  if (el.getAttribute("src") !== src) el.src = src;
  const W = raiz.clientWidth, H = raiz.clientHeight, m = "64px", centro = lugar === "centro";
  Object.assign(el.style, {
    position: "absolute", objectFit: "contain", display: "block", width: "auto", height: "auto",
    maxWidth: `${Math.round(W * (centro ? 0.5 : 0.22))}px`, maxHeight: `${Math.round(H * (centro ? 0.3 : 0.1))}px`,
    margin: centro ? "auto" : "0", top: centro ? "0" : lugar.startsWith("sup") ? m : "auto", bottom: centro ? "0" : lugar.startsWith("inf") ? m : "auto",
    left: centro ? "0" : lugar.endsWith("esq") ? m : "auto", right: centro ? "0" : lugar.endsWith("dir") ? m : "auto",
    opacity: String(Number(v.__marca_forca) || FORCA_DA_MARCA), filter: filtroDaMarca(v.__marca_cor),
  });
}

/** Fundo neutro na cor da loja: o modelo com data-fundo-marca já abre com a cor da paleta (variável --tinta do kit) e a
 *  loja escolhe outra em v.__fundo: um papel da paleta, uma cor dela ou "neutro" (a cor de origem do modelo). */
export const temFundoDaMarca = (html: string) => /<[^>]*\sdata-fundo-marca/.test(html);
function aplicarFundo(doc: Document, v: Valores) {
  const el = doc.querySelector<HTMLElement>("[data-fundo-marca]");
  if (!el) return;
  const f = v.__fundo ?? "";
  if (!f) el.style.removeProperty("--fundo-arte");
  else el.style.setProperty("--fundo-arte", f === "neutro" ? el.dataset.fundoMarca || "#EFE9E0" : f.startsWith("#") ? f : `var(--${f})`);
}

export function aplicar(doc: Document, m: Modelo, v: Valores): Promise<void> {
  const esperas: Promise<void>[] = [];
  const fotos = fotosDoDoc(doc);
  aplicarLogo(doc, v);
  aplicarFundo(doc, v);
  aplicarMarca(doc, v);
  for (const c of m.campos) {
    const bruto = v[c.chave] ?? c.valor ?? "";
    const sem = bruto === SEM;
    // Foto: a que está no card; sem ela, a de exemplo que a equipe salvou no modelo.
    const val = sem || bruto === VAZIA ? "" : bruto || (c.tipo === "foto" ? fotos[c.chave] ?? "" : "");
    doc.querySelectorAll<HTMLElement>(`[data-campo="${c.chave}"]`).forEach((el) => {
      // Campo de texto vazio ou foto "não usar": some junto com o traço que aponta para ele.
      const some = sem || (c.tipo !== "foto" && !val.trim());
      el.style.display = sem ? "none" : "";
      acompanhantes(doc, el, c.chave).forEach((a) => { a.style.display = some ? "none" : ""; });
      aplicarLivre(el, lerLivre(v, c.chave), c.tipo !== "foto");
      if (c.tipo === "foto") {
        if (el.tagName === "IMG") { if (val) (el as HTMLImageElement).src = val; return; }
        // Sem foto (ou foto tirada): volta ao fundo do próprio modelo.
        if (!val) { el.style.backgroundImage = ""; el.style.backgroundBlendMode = ""; el.style.backgroundPosition = ""; el.style.backgroundSize = ""; return; }
        el.style.backgroundImage = `url("${val}")`;
        el.style.backgroundBlendMode = "normal"; // a cor do fundo só tinge a textura do modelo, nunca a foto
        // Guarda como a arte posicionava a foto, antes de qualquer ajuste.
        const cs = getComputedStyle(el);
        el.dataset.pos0 ??= cs.backgroundPosition;
        el.dataset.tam0 ??= cs.backgroundSize;
        const aj = lerAjuste(v, c.chave);
        if (!aj) { el.style.backgroundPosition = el.dataset.pos0; el.style.backgroundSize = el.dataset.tam0; return; }
        el.style.backgroundPosition = `${aj.x}% ${aj.y}%`;
        esperas.push(new Promise<void>((ok) => {
          const img = new Image();
          img.onload = () => {
            const W = el.clientWidth, H = el.clientHeight;
            const base = el.dataset.tam0 === "contain" ? Math.min(W / img.width, H / img.height) : Math.max(W / img.width, H / img.height);
            const k = base * aj.z;
            el.style.backgroundSize = `${Math.round(img.width * k)}px ${Math.round(img.height * k)}px`;
            ok();
          };
          img.onerror = () => ok();
          img.src = val;
        }));
      } else if (c.tipo === "linhas") {
        el.replaceChildren(...val.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const li = doc.createElement("li"); li.textContent = l; return li; }));
      } else {
        // Quebra de linha vira <br>; *palavra* vira itálico (o destaque das artes).
        el.replaceChildren();
        val.split("\n").forEach((l, i) => {
          if (i) el.appendChild(doc.createElement("br"));
          l.split(/(\*[^*]+\*)/).forEach((p) => {
            if (/^\*[^*]+\*$/.test(p)) { const it = doc.createElement("i"); it.textContent = p.slice(1, -1); el.appendChild(it); }
            else if (p) el.appendChild(doc.createTextNode(p));
          });
        });
      }
    });
  }
  aplicarElementos(doc, v);
  remendarLogo(doc, v);
  return Promise.all(esperas).then(() => undefined);
}

/** "Sem logo" num modelo com a logo carimbada sobre a foto de exemplo (ex.: "SUA LOJA" em cima da foto): enquanto a loja
 *  não troca essa foto, o lugar da logo é coberto com um pedaço da própria foto, logo acima dela, com as bordas esfumadas.
 *  Trocou a foto ou voltou a logo: o remendo sai. */
function remendarLogo(doc: Document, v: Valores) {
  doc.querySelectorAll(".remendo-logo").forEach((r) => r.remove());
  if ((v.__logo ?? "") !== "sem") return;
  const base = doc.querySelector<HTMLImageElement>("img.base");
  if (!base?.src) return;
  const W = doc.body.clientWidth, H = doc.body.clientHeight;
  doc.querySelectorAll<HTMLElement>(".foto .logo-na-foto").forEach((logo) => {
    const foto = logo.closest<HTMLElement>(".foto");
    if (!foto || foto.style.backgroundImage) return;
    const f = { x: foto.offsetLeft, y: foto.offsetTop, w: foto.offsetWidth, h: foto.offsetHeight };
    const pc = (k: "left" | "top" | "width" | "height") => (parseFloat(logo.style[k]) || 0) / 100;
    const folga = 0.25;
    let w = pc("width") * f.w, h = pc("height") * f.h, x = f.x + pc("left") * f.w, y = f.y + pc("top") * f.h;
    x -= w * folga / 2; y -= h * folga; w *= 1 + folga; h *= 1 + folga * 2;
    // O pedaço vem de cima da logo (ou de baixo, se não houver espaço em cima), dentro da mesma foto.
    const deY = y - h >= f.y ? y - h : Math.min(y + h, f.y + f.h - h);
    const r = doc.createElement("div");
    r.className = "remendo-logo";
    // Bordas esfumadas nos quatro lados (duas máscaras que se cruzam).
    const borda = "linear-gradient(to right, transparent, #000 12%, #000 88%, transparent), linear-gradient(to bottom, transparent, #000 18%, #000 82%, transparent)";
    Object.assign(r.style, {
      position: "absolute", left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px`, pointerEvents: "none",
      zIndex: foto.style.zIndex, backgroundImage: `url("${base.src}")`, backgroundSize: `${W}px ${H}px`, backgroundPosition: `${-x}px ${-deY}px`,
    });
    r.style.setProperty("mask-image", borda); r.style.setProperty("-webkit-mask-image", borda);
    r.style.setProperty("mask-composite", "intersect"); r.style.setProperty("-webkit-mask-composite", "source-in");
    foto.after(r);
  });
}

/** Monta o modelo num iframe (fora da tela ou de prévia), aplica os valores e espera as letras. */
export async function montarNoFrame(frame: HTMLIFrameElement, html: string, m: Modelo, v: Valores) {
  await new Promise<void>((ok) => {
    frame.onload = () => ok();
    frame.srcdoc = html;
  });
  const doc = frame.contentDocument!;
  marcarElementos(doc);
  await aplicar(doc, m, v);
  await doc.fonts?.ready;
  await Promise.all(Array.from(doc.images).map((i) => (i.complete ? null : new Promise((r) => { i.onload = r; i.onerror = r; }))));
  return doc;
}

// As letras do modelo moram dentro do iframe, mas o html2canvas desenha num canvas da página.
// Sem elas na página, o canvas usa a letra padrão (Times) com as posições medidas na letra do modelo:
// as palavras se sobrepõem. Por isso cada @font-face do modelo é registrada também na página.
const fontesNaPagina = new Map<string, FontFace>();
async function levarFontesParaPagina(doc: Document) {
  const novas: Promise<unknown>[] = [];
  for (const folha of Array.from(doc.styleSheets)) {
    let regras: CSSRuleList;
    try { regras = folha.cssRules; } catch { continue; }
    for (const r of Array.from(regras)) {
      if (r.type !== 5) continue; // CSSRule.FONT_FACE_RULE
      const st = (r as CSSFontFaceRule).style;
      const familia = st.getPropertyValue("font-family").replace(/["']/g, "").trim();
      const src = st.getPropertyValue("src");
      if (!familia || !src) continue;
      const peso = st.getPropertyValue("font-weight") || "normal";
      const estilo = st.getPropertyValue("font-style") || "normal";
      const chave = `${familia}|${peso}|${estilo}`;
      const assinatura = `${src.length}:${src.slice(0, 80)}:${src.slice(-80)}`;
      const antiga = fontesNaPagina.get(chave);
      if (antiga && (antiga as FontFace & { _ass?: string })._ass === assinatura) continue;
      if (antiga) document.fonts.delete(antiga); // outro modelo com o mesmo nome de letra
      const f = new FontFace(familia, src, { weight: peso, style: estilo }) as FontFace & { _ass?: string };
      f._ass = assinatura;
      fontesNaPagina.set(chave, f);
      document.fonts.add(f);
      novas.push(f.load().catch(() => undefined));
    }
  }
  await Promise.all(novas);
  await document.fonts.ready;
}

/** Gera o PNG do card com os valores. */
/** Lugares de peça solta (data-peca): a foto entra sem fundo, por cima das outras. */
export const lugaresDePeca = (html: string) => Array.from(html.matchAll(/<[^>]*\sdata-peca[^>]*>/g)).map((t) => t[0].match(/data-campo="([^"]+)"/)?.[1] ?? "").filter(Boolean);
/** Lugar de peça que a loja não preencheu sai da imagem, com o nome e o traço dele: a silhueta é só um guia na tela. */
const semVazios = (html: string, v: Valores): Valores => ({ ...v, ...Object.fromEntries(lugaresDePeca(html).flatMap((c) => ((v[c] && v[c] !== VAZIA) || (!v[c] && fotosDoHtml(html)[c]) ? [] : [[c, SEM], [`nome_${c}`, ""]]))) });

export async function gerarImagem(m: Modelo, valores: Valores): Promise<Blob> {
  const html = await htmlDoModelo(m).then((h) => trocarCores(h, coresTrocadas(h, valores))), v = semVazios(html, valores);
  const frame = document.createElement("iframe");
  frame.style.cssText = `position:fixed;left:-${m.largura + 200}px;top:0;width:${m.largura}px;height:${m.altura}px;border:0;`;
  document.body.appendChild(frame);
  try {
    const doc = await montarNoFrame(frame, html, m, v);
    // 1º o navegador fotografa o card como ele aparece na prévia (espaços e entrelinhas certos).
    try { return await fotografarDocumento(doc, m.largura, m.altura); } catch { /* cai no html2canvas abaixo */ }
    const alvo = (doc.body.firstElementChild as HTMLElement) ?? doc.body;
    await levarFontesParaPagina(doc);
    const { default: html2canvas } = await import("html2canvas");
    const canvas = await html2canvas(alvo, { width: m.largura, height: m.altura, windowWidth: m.largura, windowHeight: m.altura, scale: 1, backgroundColor: null, useCORS: true, logging: false });
    return await new Promise<Blob>((ok, falha) => canvas.toBlob((b) => (b ? ok(b) : falha(new Error("Não consegui gerar a imagem."))), "image/png"));
  } finally {
    frame.remove();
  }
}

export function lerFoto(f: File): Promise<string> {
  return new Promise((ok, falha) => {
    const img = new Image();
    const url = URL.createObjectURL(f);
    img.onload = () => {
      // Reduz para no máximo 1600 px, para o card não ficar pesado.
      const k = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      ok(c.toDataURL("image/jpeg", 0.9));
    };
    img.onerror = () => { URL.revokeObjectURL(url); falha(new Error("Não consegui abrir a foto.")); };
    img.src = url;
  });
}

export const nomeArquivo = (m: Modelo) => `${m.nome.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w]+/g, "-").toLowerCase()}.png`;
