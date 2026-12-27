// Montador de carrossel: a loja sobe a foto feita com IA e o montador põe a tipografia da campanha.
// A identidade de cada coleção (logo, cores, textos) vem do banco (loja_montadores), nunca do código.
import { BASE } from "@/lib/config";
import { supabaseBrowser } from "@/lib/supabase/client";
import { pastaDe } from "@/lib/biblioteca";
import { desenharPack, ehPack, type FormatoPack } from "@/lib/montador-pack";
import { compor, gravar, nomeTexto, type Edicao, type ElementoCanvas } from "@/lib/camadas-canvas";

export type Formato = "dupla" | "look" | "capa" | "story" | "frase" | "etiqueta" | "foto" | "cena" | "preco"
  | "numero" | "quiz" | "manchete" | "lista" | "comparar" | "roteiro"
  | "chamada" | "passos" | "post" | "meme" | "tendencia" | "destaque" | "tweet" | "citacao"
  | "live" | "celular" | "motivo" | "abertura" | "ficha" | "enquete"
  | FormatoPack;

export type Identidade = {
  cores?: { fundo?: string; apoio?: string; destaque?: string; texto?: string };
  logo_svg_path?: string;
  /** Logo em imagem (PNG, de preferência com fundo transparente): a que a loja sobe no Kit da marca. Vale quando não há logo_svg_path. */
  logo_img?: string;
  /** Marca d'água escolhida para a peça aberta (só na tela, não fica no kit). */
  marca_dagua?: { lugar: string; forca: number; cor: string };
  /** O arquivo do kit (loja_marca_arquivos) que é a logo principal; sem ele, a principal veio só como imagem. */
  logo_arquivo?: string;
  logo_viewbox?: [number, number, number, number];
  linha_de_cima?: { dupla?: string; outros?: string; capa?: string };
  frase?: string;
  rodape?: string;
  semanas?: { rotulo: string; titulo: string }[];
  chamada?: string;
  precos_exemplo?: string;
  fotos?: string[];
  prompts?: { nome: string; texto: string }[];
  cenarios?: string;
  aviso?: string;
  perfil?: { nome?: string; arroba?: string; assinatura?: string };
  campanha?: string; // nome da campanha escrito no rodapé das peças de live (ex.: ENCONTROS)
  canto_img?: string; // imagem do símbolo da campanha que entra de lado no canto de baixo (link, data URL ou arquivo de public/, ex.: simbolos/presentes-veludo.webp)
  /** true: o fundo das artes é sempre a cor de fundo (os cartões internos ficam com a cor de apoio). */
  fundo_sempre?: boolean;
  /** Cor da logo (rodapé e foto do perfil) e o fundo da bolinha do perfil. Sem isso: rodapé na cor do texto, perfil preto no branco. */
  logo_cor?: string;
  logo_fundo?: string;
  /** Cor do fundo das fotos de produto tratadas (manequim invisível). Sem isso: creme #FEFAF1. */
  fundo_produto?: string;
  /** Largura da logo dentro da bolinha do perfil, em fração do diâmetro (padrão 0,78). */
  logo_escala?: number;
  /** "citacao": a Frase da semana sai como citação (logo no alto, frase grande em serifa com o trecho entre *asteriscos* em itálico, traço e a logo grande bem clara ao fundo). */
  frase_estilo?: "citacao";
  /** Letra dos textos de apoio, escolhida no Kit da marca (padrão: Montserrat). Os títulos seguem em Cormorant. */
  letra_apoio?: LetraApoio;
  /** Sugestões de frase da semana para a loja ver prontas e usar no montador. */
  frases_sugeridas?: string[];
  /** "festa": títulos e textos em Bricolage Grotesque (títulos em negrito, letra mais junta) e a frase de apoio em Instrument Serif itálico. */
  /** "montserrat": tudo em Montserrat, como o feed do Mercadão (títulos em Montserrat 600 com letra mais junta; a serifa pequena vira Montserrat 400). */
  tipografia?: "festa" | "montserrat";
  /** Assinatura em texto no rodapé, à esquerda, quando a loja ainda não tem a logo no Hub (ex.: nome da loja e, embaixo, a cidade). */
  assinatura?: { nome: string; linha?: string; cor_linha?: string };
  /** Cores dos balões desenhados no canto de cima (enfeite da loja infantil). Vazio: sem balões. */
  baloes?: string[];
};

// Imagem do canto: carrega uma vez e avisa a tela para desenhar de novo quando chegar.
const cantos = new Map<string, HTMLImageElement>();
function imagemDoCanto(src?: string) {
  if (!src || typeof Image === "undefined") return null;
  if (!/^(data:|https?:|\/)/.test(src)) src = `${BASE}/${src}`;
  let im = cantos.get(src);
  if (!im) { im = new Image(); im.onload = () => window.dispatchEvent(new Event("montador-imagem")); im.src = src; cantos.set(src, im); }
  return im.complete && im.naturalWidth ? im : null;
}

export type Montador = { id: string; portal_id: string; colecao: string; liberado: boolean; identidade: Identidade };

/** exemplo e exemplo2: foto de exemplo do slide (caminho em public/ ou link), só para a loja ver como fica antes de trocar pela dela. */
export type SlideModelo = { tipo: Formato; kic: string; tit: string; pre: string; dica?: string; exemplo?: string; exemplo2?: string };
export type ModeloMes = {
  id: string; mes: string; segmento: string; ordem: number; nome: string; descricao: string | null;
  referencia_url: string | null; referencia_perfil: string | null; referencia_data: string | null;
  curtidas: number | null; comentarios: number | null; slides: SlideModelo[]; liberado: boolean;
};

export async function buscarMontador(portalId: string, equipe: boolean) {
  const sb = supabaseBrowser();
  let q = sb.from("loja_montadores").select("id, portal_id, colecao, liberado, identidade").eq("portal_id", portalId).eq("ativo", true).order("created_at", { ascending: false }).limit(10);
  if (!equipe) q = q.eq("liberado", true);
  const { data } = await q;
  // O kit da marca vale sempre (G2c). A identidade de uma montagem de campanha só entra quando a campanha em foco tem
  // o visual próprio cadastrado pela equipe (loja_campanhas.visual preenchido); sem isso, o Montador abre com o kit.
  const lista = ((data ?? []) as Montador[]).filter((m) => m.colecao !== "Kit da marca");
  const { buscarKit } = await import("@/lib/kit");
  const kit = await buscarKit(portalId);
  if (lista[0]) {
    const { buscarCampanhaAtiva } = await import("@/lib/campanha");
    const camp = await buscarCampanhaAtiva(portalId, undefined, "", equipe).catch(() => null);
    const comVisual = !!camp?.visual && Object.keys(camp.visual).length > 0;
    if (comVisual || !kit) return lista[0];
  }
  return kit;
}

/** Os nichos que têm modelos (para a loja escolher qual quer aplicar). */
export async function listarNichos(equipe: boolean) {
  const sb = supabaseBrowser();
  let q = sb.from("modelos_mes").select("segmento");
  let d = sb.from("modelos_design").select("segmento");
  if (!equipe) { q = q.eq("liberado", true); d = d.eq("liberado", true); }
  const [{ data }, { data: designs }] = await Promise.all([q, d]);
  // Os nichos dos carrosséis e também os dos designs prontos (ex.: "Joias e semijoias"); "Todos os nichos" não vira escolha.
  const todos = [...((data ?? []) as { segmento: string }[]), ...((designs ?? []) as { segmento: string }[])].map((m) => m.segmento);
  return [...new Set(todos)].filter((s) => s && s !== "Todos os nichos").sort();
}

/** Modelos de data comemorativa (Dia das Mães, Dia dos Pais, Estamos contratando…): valem para todos os nichos
 *  ("Todos") ou para um nicho só. Cada slide pode trazer uma foto de exemplo. Tabela modelos_datas. */
export type ModeloData = {
  id: string; data_comemorativa: string; segmento: string; ordem: number; nome: string; descricao: string | null;
  referencia_url: string | null; referencia_perfil: string | null; curtidas: number | null; comentarios: number | null;
  slides: SlideModelo[]; liberado: boolean;
};
/** A ordem das datas no ano; as que não estão aqui vêm depois, em ordem alfabética. */
export const CALENDARIO_DATAS = ["Dia da Mulher", "Dia do Consumidor", "Páscoa", "Dia das Mães", "Dia dos Namorados", "Dia dos Pais", "Dia do Cliente", "Dia das Crianças", "Black Friday", "Natal", "Ano Novo", "Estamos contratando"];
const posData = (d: string) => { const i = CALENDARIO_DATAS.indexOf(d); return i < 0 ? 99 : i; };
export const ordenarDatas = (l: string[]) => [...l].sort((a, b) => posData(a) - posData(b) || a.localeCompare(b, "pt-BR"));

const normNicho = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
/** Os modelos de data que valem para todos e os do nicho da loja. */
/** Com `pastas` (os segmentos da loja, multimarca), vale a data de qualquer um deles; `segmento` é o nicho escolhido na tela. */
export async function buscarDatas(segmento: string | null, equipe: boolean, pastas?: string[]) {
  let q = supabaseBrowser().from("modelos_datas").select("*").order("ordem");
  if (!equipe) q = q.eq("liberado", true);
  const { data } = await q;
  const seg = segmento ? normNicho(segmento) : "";
  return ((data ?? []) as ModeloData[]).filter((m) => m.segmento === "Todos"
    || (seg ? normNicho(m.segmento) === seg || seg.includes(normNicho(m.segmento)) : !!pastas?.includes(pastaDe(m.segmento))));
}

const exemplos = new Map<string, Promise<HTMLImageElement | null>>();
/** Carrega a foto de exemplo de um slide (uma vez só por endereço). */
export function fotoDeExemplo(src?: string): Promise<HTMLImageElement | null> {
  if (!src || typeof Image === "undefined") return Promise.resolve(null);
  if (!/^(data:|https?:|\/)/.test(src)) src = `${BASE}/${src}`;
  let p = exemplos.get(src);
  if (!p) {
    p = new Promise((ok) => { const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src!; });
    exemplos.set(src, p);
  }
  return p;
}

/** Os modelos do mês do segmento da loja (o mês atual e, se não houver, o mais recente). Com `pastas` (os segmentos da
 *  loja, multimarca) e sem nicho escolhido na tela: os do mês mais recente de CADA segmento da loja, juntos. */
export async function buscarModelos(segmento: string | null, equipe: boolean, pastas?: string[]) {
  const sb = supabaseBrowser();
  let q = sb.from("modelos_mes").select("*").order("mes", { ascending: false }).order("ordem");
  if (!equipe) q = q.eq("liberado", true);
  const { data } = await q;
  const todos = (data ?? []) as ModeloMes[];
  const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  if (!segmento && pastas?.length) {
    const daLoja = todos.filter((m) => pastas.includes(pastaDe(m.segmento)));
    if (daLoja.length) {
      const ultimo = new Map<string, string>();
      for (const m of daLoja) if (!ultimo.has(m.segmento)) ultimo.set(m.segmento, m.mes);
      return daLoja.filter((m) => ultimo.get(m.segmento) === m.mes);
    }
  }
  const seg = segmento ? norm(segmento) : "";
  const doSeg = seg ? todos.filter((m) => norm(m.segmento) === seg || seg.includes(norm(m.segmento)) || norm(m.segmento).includes(seg)) : [];
  const lista = doSeg.length ? doSeg : todos;
  const mes = lista[0]?.mes;
  return lista.filter((m) => m.mes === mes);
}

/** Todos os modelos do mês, de todos os meses e segmentos (a loja, só os liberados): a pasta "Campanhas do mês". */
export async function buscarModelosDosMeses(equipe: boolean): Promise<ModeloMes[]> {
  let q = supabaseBrowser().from("modelos_mes").select("*").order("mes").order("segmento").order("ordem");
  if (!equipe) q = q.eq("liberado", true);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as ModeloMes[];
}

/** Letras de apoio que a loja pode escolher no Kit da marca. */
export const LETRAS_APOIO = { montserrat: { nome: "Montserrat", familia: "MontMS" }, prompt: { nome: "Prompt", familia: "MontPR" }, poppins: { nome: "Poppins", familia: "MontPP" } } as const;
export type LetraApoio = keyof typeof LETRAS_APOIO;
/** Família da letra de apoio em uso no desenho atual (troca a cada desenhar, conforme o kit da loja). */
let FA: string = "MontMS";

let fontesProntas: Promise<void> | null = null;
/** Carrega as fontes da campanha uma vez (ficam em public/fontes). */
export function carregarFontes() {
  if (fontesProntas) return fontesProntas;
  const f = (familia: string, arquivo: string, estilo: string, peso: string) =>
    new FontFace(familia, `url(${BASE}/fontes/${arquivo})`, { style: estilo, weight: peso }).load().then((x) => { document.fonts.add(x); });
  fontesProntas = Promise.all([
    f("MontCG", "cormorant-300-italico.woff2", "italic", "300"),
    f("MontCG", "cormorant-500-italico.woff2", "italic", "500"),
    f("MontCGR", "cormorant-300.woff2", "normal", "300"),
    // As três letras de apoio do Kit da marca (Montserrat, Prompt, Poppins), cada uma com o seu nome.
    f("MontMS", "montserrat-400.woff2", "normal", "400"),
    f("MontMS", "montserrat-600.woff2", "normal", "600"),
    f("MontPR", "prompt-400.woff2", "normal", "400"),
    f("MontPR", "prompt-600.woff2", "normal", "600"),
    f("MontPP", "poppins-400.woff2", "normal", "400"),
    f("MontPP", "poppins-600.woff2", "normal", "600"),
    // Tipografia "festa": Bricolage Grotesque (arquivo variável, do 200 ao 800) e Instrument Serif itálico.
    f("MontBG", "bricolage-variavel.woff2", "normal", "200 800"),
    f("MontIS", "instrument-serif-italico.woff2", "italic", "400"),
    // Letras dos modelos de datas comemorativas, iguais às do pack do Canva (montador-pack.ts).
    f("PkAllura", "allura-400.woff2", "normal", "400"),
    f("PkMao", "homemade-apple-400.woff2", "normal", "400"),
    f("PkDM", "dm-serif-display-400.woff2", "normal", "400"),
    f("PkPF", "playfair-400.woff2", "normal", "400"),
    f("PkPFI", "playfair-700-italico.woff2", "italic", "700"),
  ]).then(() => undefined).catch(() => undefined);
  return fontesProntas;
}

export type Foto = { img: HTMLImageElement | null; zoom: number; altura: number };
export type Dados = { kic: string; tit: string; pre: string; cta: string; f1: Foto; f2: Foto; n?: number; cores?: Cores; /** Letra maior ou menor no slide (1 = a do modelo). */ letra?: number;
  /** O que a loja mexeu nos elementos deste slide (mover, tamanho, tirar, frente/trás). Só vale para este slide. */
  edicao?: Edicao };
export type Cores = { fundo?: string; apoio?: string; destaque?: string; texto?: string };
export type Papel = keyof Required<Cores>;
export const PAPEIS: Record<Papel, string> = { fundo: "do fundo", apoio: "dos quadros e do fundo das fotos", destaque: "dos detalhes", texto: "do texto" };

/** As cores da marca (Kit da marca), sem repetir, para a loja trocar a cor de uma área do slide. */
export function coresDaMarca(id: Identidade) {
  const lista = [id.cores?.fundo, id.cores?.apoio, id.cores?.destaque, id.cores?.texto, id.logo_cor, id.logo_fundo]
    .filter((c): c is string => !!c && /^#[0-9a-f]{3,8}$/i.test(c)).map((c) => c.toUpperCase());
  return [...new Set(lista)];
}

const rgb = (h: string) => { let s = h.replace("#", ""); if (s.length === 3) s = [...s].map((l) => l + l).join(""); return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)); };
const luz = (h: string) => rgb(h).map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
/** Contraste entre duas cores (1 a 21, regra de leitura da web). */
export const contraste = (a: string, b: string) => { const [p, q] = [luz(a), luz(b)].sort((m, n) => n - m); return (p + 0.05) / (q + 0.05); };
const melhorSobre = (fundo: string, opcoes: string[], atual: string) => opcoes.reduce((m, k) => (contraste(k, fundo) > contraste(m, fundo) ? k : m), atual);
/** As cores do slide: as do kit, as trocadas pela loja e, se o fundo trocado apagar o texto (ex.: fundo claro com
 *  letra clara), o texto passa para a cor da marca que mais aparece sobre esse fundo. Cor escolhida pela loja vale. */
export function coresEmUso(id: Identidade, cores?: Cores) {
  const c = { ...CORES, ...(id.cores ?? {}), ...(cores ?? {}) };
  const marca = coresDaMarca(id);
  if (!cores?.texto && contraste(c.texto, c.fundo) < 3) c.texto = melhorSobre(c.fundo, marca, c.texto);
  if (!cores?.destaque && contraste(c.destaque, c.fundo) < 1.4) c.destaque = melhorSobre(c.fundo, marca.filter((k) => k !== c.texto.toUpperCase()), c.destaque);
  return c;
}

/** Qual área (fundo, quadros, detalhes, texto) está no ponto tocado do slide: a cor do pixel mais perto de uma das cores em uso. */
export function papelNoPonto(cv: HTMLCanvasElement, px: number, py: number, id: Identidade, cores?: Cores): Papel | null {
  const x = cv.getContext("2d"); if (!x) return null;
  const c = coresEmUso(id, cores) as Required<Cores>;
  // Uma janela pequena ao redor do toque, para acertar o texto fino.
  const r = 6, X = Math.max(0, Math.round(px) - r), Y = Math.max(0, Math.round(py) - r);
  const dd = x.getImageData(X, Y, r * 2 + 1, r * 2 + 1).data;
  // Conta, para cada área, quantos pontos da janela têm a cor dela. Texto, detalhes e quadros ganham do fundo (são finos).
  const conta: Record<Papel, number> = { fundo: 0, apoio: 0, destaque: 0, texto: 0 };
  const alvo = (Object.keys(PAPEIS) as Papel[]).map((p) => [p, rgb(c[p])] as const);
  for (let i = 0; i < dd.length; i += 4) {
    let perto: Papel | null = null, dist = 1600;
    for (const [p, [a, b, e]] of alvo) { const d = (dd[i] - a) ** 2 + (dd[i + 1] - b) ** 2 + (dd[i + 2] - e) ** 2; if (d < dist) { dist = d; perto = p; } }
    if (perto) conta[perto]++;
  }
  const finos = (["texto", "destaque", "apoio"] as Papel[]).filter((p) => conta[p] > 0).sort((p, q) => conta[q] - conta[p]);
  return finos[0] ?? (conta.fundo > 0 ? "fundo" : null);
}

const CORES = { fundo: "#F7F2EA", apoio: "#E8DCCB", destaque: "#A8743F", texto: "#3A2A20" };

export function tamanho(formato: Formato) {
  return formato === "story" ? { w: 1080, h: 1920 } : { w: 1080, h: 1350 };
}

/** Desenha um slide no canvas. Tudo em pixels de 1080 de largura. */
export function desenhar(cv: HTMLCanvasElement, formato: Formato, d: Dados, id: Identidade, ed?: Edicao): ElementoCanvas[] {
  const { w, h } = tamanho(formato);
  cv.width = w; cv.height = h;
  const real = cv.getContext("2d");
  if (!real) return [];
  // Desenha num rascunho gravando cada elemento; depois compõe no canvas com o que a loja mexeu.
  const rasc = document.createElement("canvas"); rasc.width = w; rasc.height = h;
  const rc = rasc.getContext("2d")!;
  trocarLetras(rc, id.tipografia, d.letra ?? 1);
  const g = gravar(rc);
  pintar(g.x, g.grupo, formato, d, id, w, h);
  const els = g.terminar();
  compor(real, els, ed ?? d.edicao, w, h);
  marcaDagua(real, id, w, h);
  return els;
}

/** A logo da loja bem clara por cima da peça pronta, no lugar escolhido. */
function marcaDagua(x: CanvasRenderingContext2D, id: Identidade, w: number, h: number) {
  const m = id.marca_dagua;
  if (!m?.lugar) return;
  const vb = id.logo_viewbox ?? [0, 0, 1000, 600];
  const img = id.logo_svg_path ? null : imagemDoCanto(id.logo_img);
  if (!img && !id.logo_svg_path) return;
  const lw = img ? img.width : vb[2], lh = img ? img.height : vb[3], centro = m.lugar === "centro";
  const s = Math.min((w * (centro ? 0.5 : 0.22)) / lw, (h * (centro ? 0.3 : 0.1)) / lh), W = lw * s, H = lh * s;
  const X = centro ? (w - W) / 2 : m.lugar.endsWith("esq") ? 64 : w - W - 64, Y = centro ? (h - H) / 2 : m.lugar.startsWith("sup") ? 64 : h - H - 64;
  // Numa folha à parte, para pintar a logo de branco ou preto sem tocar na peça.
  const f = document.createElement("canvas"); f.width = Math.max(1, Math.round(W)); f.height = Math.max(1, Math.round(H));
  const c = f.getContext("2d")!;
  if (img) c.drawImage(img, 0, 0, f.width, f.height);
  else { c.scale(s, s); c.translate(-vb[0], -vb[1]); c.fillStyle = id.cores?.destaque ?? "#000"; c.fill(new Path2D(id.logo_svg_path)); c.setTransform(1, 0, 0, 1, 0, 0); }
  if (m.cor) { c.globalCompositeOperation = "source-in"; c.fillStyle = m.cor === "branca" ? "#fff" : "#000"; c.fillRect(0, 0, f.width, f.height); }
  x.save(); x.globalAlpha = m.forca; x.drawImage(f, X, Y); x.restore();
}

type Grupo = ReturnType<typeof gravar>["grupo"];
function pintar(x: CanvasRenderingContext2D, grupo: Grupo, formato: Formato, d: Dados, id: Identidade, w: number, h: number) {
  FA = LETRAS_APOIO[id.letra_apoio ?? "montserrat"]?.familia ?? "MontMS";
  const c = coresEmUso(id, d.cores);
  const logoPath = id.logo_svg_path ? new Path2D(id.logo_svg_path) : null;
  const vb = id.logo_viewbox ?? [0, 0, 1000, 600];
  const logoImg = logoPath ? null : imagemDoCanto(id.logo_img);
  // Logo em imagem dentro da bolinha do perfil.
  const logoNaBolinha = grupo("Logo", (cx: number, cy: number, r: number) => {
    if (!logoImg) {
      // Sem logo: a inicial da assinatura na bolinha.
      if (!logoPath && id.assinatura?.nome) { x.save(); x.font = `600 ${Math.round(r * 1.1)}px MontMS, Arial`; x.fillStyle = c.destaque; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(id.assinatura.nome.trim()[0]?.toUpperCase() ?? "", cx, cy + r * 0.06); x.restore(); }
      return;
    }
    const lw = 2 * r * (id.logo_escala ?? 0.78), s2 = Math.min(lw / logoImg.width, lw / logoImg.height);
    x.save(); x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.clip();
    x.drawImage(logoImg, cx - (logoImg.width * s2) / 2, cy - (logoImg.height * s2) / 2, logoImg.width * s2, logoImg.height * s2); x.restore();
  });

  const foto = grupo("Foto", (f: Foto, X: number, Y: number, W: number, H: number, multiplicar = false, pb = false) => {
    x.save(); x.beginPath(); x.rect(X, Y, W, H); x.clip();
    if (!multiplicar) { x.fillStyle = c.apoio; x.fillRect(X, Y, W, H); }
    if (f.img) {
      const s = Math.max(W / f.img.width, H / f.img.height) * (f.zoom / 100);
      const iw = f.img.width * s, ih = f.img.height * s;
      if (multiplicar) x.globalCompositeOperation = "multiply";
      if (pb) x.filter = "grayscale(1) contrast(1.05)";
      x.drawImage(f.img, X + (W - iw) / 2, Y + (H - ih) * (f.altura / 100), iw, ih);
      x.globalCompositeOperation = "source-over"; x.filter = "none";
    } else {
      x.fillStyle = "#b8a78e"; x.font = `400 26px ${FA}, Arial`; x.textAlign = "center"; x.fillText("suba a foto", X + W / 2, Y + H / 2);
    }
    x.restore();
  });
  const logo = grupo("Logo", (cx: number, cy: number, largura: number) => {
    if (!logoPath) {
      if (!logoImg) {
        // Sem logo no Hub: a assinatura em texto, no rodapé à esquerda (nome e, embaixo, a linha da cidade).
        if (id.assinatura?.nome) {
          x.save(); x.textAlign = "left"; x.fillStyle = c.destaque; x.font = "600 40px MontMS, Arial"; x.fillText(id.assinatura.nome, 70, cy);
          if (id.assinatura.linha) espacadoEsq(id.assinatura.linha, 17, 72, cy + 30, id.assinatura.cor_linha ?? c.texto);
          x.restore();
        }
        return;
      }
      const s3 = Math.min(largura / logoImg.width, (largura * 0.6) / logoImg.height);
      x.drawImage(logoImg, cx - (logoImg.width * s3) / 2, cy - (logoImg.height * s3) / 2, logoImg.width * s3, logoImg.height * s3);
      return;
    }
    const s = largura / vb[2];
    x.save(); x.translate(cx - largura / 2 - vb[0] * s, cy - (vb[3] * s) / 2 - vb[1] * s); x.scale(s, s); x.fillStyle = id.logo_cor ?? c.texto; x.fill(logoPath); x.restore();
  });
  const espacado = grupo(nomeTexto, (t: string, px: number, cx: number, y: number, cor: string, peso = 400) => {
    x.font = `${peso} ${px}px ${FA}, Arial`; x.fillStyle = cor; x.textAlign = "left";
    const sp = px * 0.3, ch = [...(t || "").toUpperCase()];
    const largura = ch.reduce((a, l) => a + x.measureText(l).width + sp, -sp);
    let p = cx - largura / 2;
    ch.forEach((l) => { x.fillText(l, p, y); p += x.measureText(l).width + sp; });
  });
  const espacadoEsq = grupo(nomeTexto, (t: string, px: number, X: number, y: number, cor: string) => {
    x.font = `600 ${px}px MontMS, Arial`; x.fillStyle = cor; x.textAlign = "left";
    let p = X; [...(t || "").toUpperCase()].forEach((l) => { x.fillText(l, p, y); p += x.measureText(l).width + px * 0.2; });
  });
  const titulo = grupo(nomeTexto, (t: string, px: number, cx: number, y: number, max: number, peso = 300) => {
    x.font = `italic ${peso} ${px}px MontCG, Georgia, serif`; x.fillStyle = c.texto; x.textAlign = "center";
    const linhas: string[] = []; let l = "";
    (t || "").split(" ").forEach((p) => { const tt = l ? `${l} ${p}` : p; if (x.measureText(tt).width > max && l) { linhas.push(l); l = p; } else l = tt; });
    linhas.push(l);
    linhas.forEach((ln, k) => x.fillText(ln, cx, y + k * px * 1.08));
    return linhas.length;
  });

  // Texto corrido centralizado, quebrando em linhas.
  const corrido = grupo(nomeTexto, (t: string, px: number, cx: number, y: number, max: number, cor: string, peso = 400) => {
    x.font = `${peso} ${px}px ${FA}, Arial`; x.fillStyle = cor; x.textAlign = "center";
    const linhas: string[] = []; let l = "";
    (t || "").split(" ").forEach((p) => { const tt = l ? `${l} ${p}` : p; if (x.measureText(tt).width > max && l) { linhas.push(l); l = p; } else l = tt; });
    linhas.push(l);
    linhas.forEach((ln, k) => x.fillText(ln, cx, y + k * px * 1.45));
    return linhas.length;
  });
  if (ehPack(formato)) {
    // Modelos de data comemorativa: desenho fiel ao pack do Canva; da loja entram só a foto, os textos, o nome, o @ e a logo.
    const bolinha = (cx: number, cy: number, r: number) => {
      x.fillStyle = id.logo_fundo ?? "#FFFFFF"; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
      if (logoPath) { x.save(); x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.clip(); const lw = 2 * r * (id.logo_escala ?? 0.775), s2 = lw / vb[2]; x.translate(cx - lw / 2 - vb[0] * s2, cy - (vb[3] * s2) / 2 - vb[1] * s2); x.scale(s2, s2); x.fillStyle = id.logo_cor ?? "#151515"; x.fill(logoPath); x.restore(); } else logoNaBolinha(cx, cy, r);
    };
    desenharPack(x, formato, d, { nome: id.perfil?.nome || id.assinatura?.nome || "", arroba: id.perfil?.arroba || "" }, grupo("Logo", bolinha), grupo);
    return;
  }
  x.fillStyle = c.fundo; x.fillRect(0, 0, w, h);
  if (formato === "dupla") {
    espacado(d.kic, 22, 540, 96, c.destaque, 600);
    const n = titulo(d.tit, 70, 540, 178, 900);
    const top = n > 1 ? 300 : 236, H = 1350 - top - 230;
    foto(d.f1, 60, top, 470, H); foto(d.f2, 550, top, 470, H);
    x.fillStyle = c.destaque; x.fillRect(470, top + H + 40, 140, 1);
    espacado(d.pre, 21, 540, top + H + 88, c.texto); logo(540, 1350 - 78, 150);
  }
  if (formato === "look") {
    foto(d.f1, 60, 60, 960, 930);
    espacado(d.kic, 20, 540, 1050, c.destaque, 600); titulo(d.tit, 62, 540, 1122, 940);
    espacado(d.pre, 19, 540, 1196, c.texto); logo(540, 1350 - 70, 130);
  }
  if (formato === "capa") {
    espacado(d.kic, 22, 540, 96, c.destaque, 600);
    const partes = (d.tit || "").split(",");
    const l1 = partes.length > 1 ? `${partes[0]},` : "";
    const l2 = partes.length > 1 ? partes.slice(1).join(",").trim() : d.tit;
    if (l1) { x.font = "italic 300 72px MontCG, Georgia, serif"; x.fillStyle = c.texto; x.textAlign = "center"; x.fillText(l1, 540, 182); }
    const n2 = titulo(l2, l1 ? 128 : 96, 540, l1 ? 300 : 210, 960);
    const top = l1 ? 360 : 260 + (n2 - 1) * 100;
    foto(d.f1, 60, top, 960, 1350 - top - 200, true);
    x.fillStyle = c.destaque; x.fillRect(470, 1350 - 150, 140, 1);
    espacado(d.pre || id.rodape || "", 19, 540, 1350 - 92, c.texto);
  }
  if (formato === "frase") {
    // Slide só de texto: a virada do carrossel.
    const n = titulo(d.tit, 84, 540, 520, 900);
    corrido(d.pre, 30, 540, 520 + n * 92 + 40, 820, c.destaque);
    espacado(d.kic, 20, 540, 1350 - 120, c.destaque, 600);
    logo(540, 1350 - 70, 110);
  }
  if (formato === "etiqueta") {
    // Uma etiqueta desenhada com a frase dentro e a explicação embaixo.
    x.save(); x.translate(540, 470); x.rotate(-0.12);
    const W = 760, H = 420, r = 36, bico = 150;
    const forma = () => {
      x.beginPath();
      x.moveTo(-W / 2 + bico, -H / 2);
      x.lineTo(W / 2 - r, -H / 2); x.quadraticCurveTo(W / 2, -H / 2, W / 2, -H / 2 + r);
      x.lineTo(W / 2, H / 2 - r); x.quadraticCurveTo(W / 2, H / 2, W / 2 - r, H / 2);
      x.lineTo(-W / 2 + bico, H / 2); x.lineTo(-W / 2, 0); x.closePath();
    };
    x.translate(18, 18); forma(); x.fillStyle = c.apoio; x.fill(); x.translate(-18, -18);
    forma(); x.fillStyle = c.fundo; x.fill(); x.lineWidth = 7; x.strokeStyle = c.texto; x.stroke();
    x.beginPath(); x.arc(-W / 2 + 90, 0, 26, 0, Math.PI * 2); x.stroke();
    x.beginPath(); x.moveTo(-W / 2 + 90, -26); x.bezierCurveTo(-W / 2 + 40, -260, -W / 2 - 160, -200, -W / 2 - 60, -330); x.lineWidth = 6; x.stroke();
    x.restore();
    x.save(); x.translate(560, 470); x.rotate(-0.12);
    x.font = "italic 300 56px MontCG, Georgia, serif"; x.fillStyle = c.texto; x.textAlign = "center";
    const ls: string[] = []; let l = "";
    (`“${d.tit}”`).split(" ").forEach((p) => { const tt = l ? `${l} ${p}` : p; if (x.measureText(tt).width > 520 && l) { ls.push(l); l = p; } else l = tt; });
    ls.push(l);
    ls.forEach((ln, k) => x.fillText(ln, 40, (k - (ls.length - 1) / 2) * 62 + 18));
    x.restore();
    espacado(d.kic, 26, 540, 860, c.destaque, 600);
    corrido(d.pre, 32, 540, 930, 900, c.texto);
    logo(540, 1350 - 70, 110);
  }
  if (formato === "foto") {
    // Foto cheia, limpa, só uma faixa fina embaixo (estilo "os mais pedidos").
    foto(d.f1, 0, 0, 1080, 1350);
    const g = x.createLinearGradient(0, 1050, 0, 1350); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.45)");
    x.fillStyle = g; x.fillRect(0, 1050, 1080, 300);
    x.save(); x.textAlign = "left"; x.fillStyle = "#fff";
    x.font = `600 22px ${FA}, Arial`; x.fillText((d.kic || "").toUpperCase(), 64, 1232);
    x.font = `400 30px ${FA}, Arial`; x.fillText(d.pre || "", 64, 1282); x.restore();
  }
  if (formato === "cena") {
    // A peça no cenário, com o nome do encontro numa etiqueta clara no alto.
    foto(d.f1, 0, 0, 1080, 1350);
    x.save(); x.font = `600 22px ${FA}, Arial`;
    const t = (d.kic || "").toUpperCase(); const sp = 22 * 0.3;
    const largura = [...t].reduce((a, l) => a + x.measureText(l).width + sp, -sp) + 64;
    x.fillStyle = c.fundo; x.beginPath(); x.roundRect(540 - largura / 2, 64, largura, 58, 29); x.fill(); x.restore();
    espacado(d.kic, 22, 540, 101, c.destaque, 600);
    if (d.tit) {
      x.save(); x.fillStyle = "rgba(247,242,234,.92)"; x.fillRect(0, 1350 - 190, 1080, 190); x.restore();
      titulo(d.tit, 52, 540, 1350 - 112, 940);
      espacado(d.pre, 19, 540, 1350 - 48, c.texto);
    }
  }
  if (formato === "preco") {
    // Flat lay com a etiqueta de preço desenhada no canto.
    foto(d.f1, 0, 0, 1080, 1350);
    espacado(d.kic, 22, 540, 92, c.texto, 600);
    x.save(); x.translate(800, 1090); x.rotate(-0.18);
    const W = 360, H = 170;
    x.beginPath(); x.moveTo(-W / 2 + 60, -H / 2); x.lineTo(W / 2, -H / 2); x.lineTo(W / 2, H / 2); x.lineTo(-W / 2 + 60, H / 2); x.lineTo(-W / 2, 0); x.closePath();
    x.fillStyle = c.fundo; x.fill(); x.lineWidth = 4; x.strokeStyle = c.texto; x.stroke();
    x.beginPath(); x.arc(-W / 2 + 40, 0, 12, 0, Math.PI * 2); x.stroke();
    x.textAlign = "center"; x.fillStyle = c.texto;
    x.font = "italic 300 40px MontCG, Georgia, serif"; x.fillText(d.tit || "", 30, -8);
    x.font = `600 22px ${FA}, Arial`; x.fillStyle = c.destaque; x.fillText((d.pre || "").toUpperCase(), 30, 40);
    x.restore();
  }
  // Itens separados por "|" (opções do quiz, manchetes, rótulos das fotos, paradas do roteiro).
  const itens = (t: string) => (t || "").split("|").map((v) => v.trim()).filter(Boolean);
  const pilula = grupo(nomeTexto, (t: string, cx: number, cy: number, px: number, fundo: string, cor: string) => {
    x.save(); x.font = `600 ${px}px ${FA}, Arial`;
    const tt = t.toUpperCase(), sp = px * 0.22;
    const larg = [...tt].reduce((a, l) => a + x.measureText(l).width + sp, -sp) + px * 2.4;
    x.fillStyle = fundo; x.beginPath(); x.roundRect(cx - larg / 2, cy - px * 1.25, larg, px * 2.5, px * 1.25); x.fill(); x.restore();
    espacado(tt, px, cx, cy + px * 0.36, cor, 600);
  });
  if (formato === "numero") {
    // Ranking: número grande sobre a foto cheia, nome e preço embaixo.
    foto(d.f1, 0, 0, 1080, 1350);
    const [num, ...resto] = (d.kic || "").split("·").map((v) => v.trim());
    x.save(); x.fillStyle = c.fundo; x.fillRect(0, 0, 330, 300); x.restore();
    x.font = "italic 300 190px MontCG, Georgia, serif"; x.fillStyle = c.destaque; x.textAlign = "center";
    x.fillText(num || "", 165, 215, 290);
    x.save(); x.fillStyle = "rgba(247,242,234,.94)"; x.fillRect(0, 1350 - 170, 1080, 170); x.restore();
    if (resto.length) espacado(resto.join(" · "), 22, 540, 1350 - 104, c.texto, 600);
    titulo(d.tit || d.pre, 46, 540, 1350 - 46, 940, 500);
  }
  if (formato === "quiz") {
    // Pergunta em cima, foto no meio, opções em botões embaixo.
    espacado(d.kic, 22, 540, 92, c.destaque, 600);
    const n = titulo(d.tit, 64, 540, 172, 940);
    const top = 172 + n * 70, ops = itens(d.pre), base = 1350 - 90 - ops.length * 0;
    foto(d.f1, 90, top, 900, 1350 - top - 250);
    const letras = ["A", "B", "C", "D"];
    const lg = ops.length ? 900 / ops.length : 900;
    ops.slice(0, 4).forEach((o, i) => {
      const cx = 90 + lg * i + lg / 2;
      x.save(); x.fillStyle = c.apoio; x.beginPath(); x.roundRect(cx - lg / 2 + 10, base - 120, lg - 20, 96, 48); x.fill(); x.restore();
      x.font = `600 30px ${FA}, Arial`; x.fillStyle = c.texto; x.textAlign = "center";
      x.fillText(`${letras[i]}  ${o}`, cx, base - 60, lg - 50);
    });
  }
  if (formato === "manchete") {
    // Capa de revista: nome no alto, foto cheia, manchetes do lado.
    foto(d.f1, 0, 0, 1080, 1350);
    const g = x.createLinearGradient(0, 0, 0, 1350); g.addColorStop(0, "rgba(0,0,0,.35)"); g.addColorStop(.35, "rgba(0,0,0,0)"); g.addColorStop(.7, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.5)");
    x.fillStyle = g; x.fillRect(0, 0, 1080, 1350);
    espacado(d.kic, 70, 540, 150, "#fff", 600);
    x.fillStyle = "#fff"; x.fillRect(64, 190, 952, 2);
    x.save(); x.textAlign = "left"; x.fillStyle = "#fff"; x.shadowColor = "rgba(0,0,0,.55)"; x.shadowBlur = 14;
    itens(d.pre).slice(0, 4).forEach((m, i) => {
      x.font = `600 20px ${FA}, Arial`; x.fillText(`0${i + 1}`, 64, 300 + i * 120);
      x.font = "italic 500 40px MontCG, Georgia, serif"; x.fillText(m, 64, 350 + i * 120, 560);
    });
    x.restore();
    x.save(); x.font = "italic 300 84px MontCG, Georgia, serif"; x.fillStyle = "#fff"; x.textAlign = "left";
    const ls: string[] = []; let l = "";
    (d.tit || "").split(" ").forEach((p) => { const tt = l ? `${l} ${p}` : p; if (x.measureText(tt).width > 940 && l) { ls.push(l); l = p; } else l = tt; });
    ls.push(l); ls.forEach((ln, k) => x.fillText(ln, 64, 1350 - 80 - (ls.length - 1 - k) * 90));
    x.restore();
  }
  if (formato === "lista") {
    // Item de guia: foto no alto, número grande, título e explicação.
    foto(d.f1, 60, 60, 960, 820);
    const [num, ...resto] = (d.kic || "").split("·").map((v) => v.trim());
    x.font = "italic 300 150px MontCG, Georgia, serif"; x.fillStyle = c.destaque; x.textAlign = "left";
    x.fillText(num || "", 60, 1040, 300);
    x.save(); x.textAlign = "left"; x.font = `600 22px ${FA}, Arial`; x.fillStyle = c.destaque;
    x.fillText(resto.join(" · ").toUpperCase(), 330, 960, 690);
    x.font = "italic 300 56px MontCG, Georgia, serif"; x.fillStyle = c.texto; x.fillText(d.tit || "", 330, 1030, 690);
    x.font = `400 28px ${FA}, Arial`; x.fillText(d.pre || "", 330, 1085, 690); x.restore();
    x.fillStyle = c.destaque; x.fillRect(60, 1150, 960, 1);
    logo(540, 1350 - 80, 120);
  }
  if (formato === "comparar") {
    // Duas fotos lado a lado com um rótulo em cada (antes e depois, este ou este).
    const [r1, r2] = itens(d.pre);
    espacado(d.kic, 22, 540, 92, c.destaque, 600);
    foto(d.f1, 40, 140, 490, 1000); foto(d.f2, 550, 140, 490, 1000);
    if (r1) pilula(r1, 285, 1080, 22, c.fundo, c.texto);
    if (r2) pilula(r2, 795, 1080, 22, c.texto, c.fundo);
    titulo(d.tit, 56, 540, 1240, 960);
    logo(540, 1350 - 46, 100);
  }
  if (formato === "roteiro") {
    // Foto de um lado, o roteiro (paradas, fases, dias) numerado do outro.
    foto(d.f1, 0, 0, 560, 1350);
    x.save(); x.textAlign = "left";
    x.font = `600 22px ${FA}, Arial`; x.fillStyle = c.destaque; x.fillText((d.kic || "").toUpperCase(), 620, 170, 420);
    x.font = "italic 300 60px MontCG, Georgia, serif"; x.fillStyle = c.texto;
    const ls: string[] = []; let l = "";
    (d.tit || "").split(" ").forEach((p) => { const tt = l ? `${l} ${p}` : p; if (x.measureText(tt).width > 410 && l) { ls.push(l); l = p; } else l = tt; });
    ls.push(l); ls.forEach((ln, k) => x.fillText(ln, 620, 250 + k * 66));
    const y0 = 250 + ls.length * 66 + 60, ps = itens(d.pre).slice(0, 5);
    x.strokeStyle = c.destaque; x.lineWidth = 2;
    if (ps.length > 1) { x.beginPath(); x.moveTo(642, y0); x.lineTo(642, y0 + (ps.length - 1) * 150); x.stroke(); }
    ps.forEach((p, i) => {
      const y = y0 + i * 150;
      x.fillStyle = c.fundo; x.beginPath(); x.arc(642, y, 22, 0, Math.PI * 2); x.fill(); x.stroke();
      x.font = `600 20px ${FA}, Arial`; x.fillStyle = c.destaque; x.textAlign = "center"; x.fillText(String(i + 1), 642, y + 7);
      x.textAlign = "left"; x.font = `400 30px ${FA}, Arial`; x.fillStyle = c.texto; x.fillText(p, 690, y + 10, 360);
    });
    x.restore();
    logo(800, 1350 - 80, 120);
  }
  // Texto com palavras fortes: o que está entre *asteriscos* sai em negrito e na cor de destaque.
  const rico = grupo(nomeTexto, (t: string, px: number, X: number, Y: number, max: number, cor: string, forte: string, alinhar: "left" | "center" = "left", lh = 1.22, pintar = true) => {
    const pal: { p: string; f: boolean }[] = [];
    let f = false;
    (t || "").split(/(\*)/).forEach((pedaco) => {
      if (pedaco === "*") { f = !f; return; }
      // pontuação logo depois do negrito fica grudada na palavra anterior
      pedaco.split(" ").forEach((w, k) => { if (!w) return; if (k === 0 && /^[.,!?;:…]/.test(w) && pal.length && !pedaco.startsWith(" ")) { pal[pal.length - 1].p += w; return; } pal.push({ p: w, f }); });
    });
    const fonte = (b: boolean) => `${b ? 600 : 400} ${px}px ${FA}, Arial`;
    const med = (w: { p: string; f: boolean }) => { x.font = fonte(w.f); return x.measureText(w.p).width; };
    x.font = fonte(false); const esp = x.measureText(" ").width;
    const linhas: { p: string; f: boolean }[][] = [[]]; let larg = 0;
    pal.forEach((w) => { const m = med(w); if (larg + m > max && linhas[linhas.length - 1].length) { linhas.push([]); larg = 0; } linhas[linhas.length - 1].push(w); larg += m + esp; });
    if (!pintar) return linhas.length;
    linhas.forEach((ln, k) => {
      const total = ln.reduce((a, w) => a + med(w) + esp, -esp);
      let px0 = alinhar === "center" ? X - total / 2 : X;
      ln.forEach((w) => { x.font = fonte(w.f); x.fillStyle = w.f ? forte : cor; x.textAlign = "left"; x.fillText(w.p, px0, Y + k * px * lh); px0 += med(w) + esp; });
    });
    return linhas.length;
  });
  const moldura = (X: number, Y: number, W: number, H: number, cor: string) => { x.save(); x.strokeStyle = cor; x.lineWidth = 3; x.strokeRect(X, Y, W, H); x.restore(); };
  if (formato === "chamada") {
    // Foto em preto e branco cheia, frase de cima pequena e a chamada grande embaixo (estilo campanha).
    foto(d.f1, 0, 0, 1080, 1350, false, true);
    const g = x.createLinearGradient(0, 0, 0, 1350); g.addColorStop(0, "rgba(0,0,0,.45)"); g.addColorStop(.3, "rgba(0,0,0,0)"); g.addColorStop(.55, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.7)");
    x.fillStyle = g; x.fillRect(0, 0, 1080, 1350);
    rico(d.kic, 38, 80, 170, 560, "rgba(255,255,255,.88)", c.destaque);
    const n = rico(d.tit, 76, 540, 0, 920, "#fff", c.apoio, "center", 1.22, false);
    const y = 1350 - 150 - (n - 1) * 76 * 1.22;
    rico(d.tit, 76, 540, y, 920, "#fff", c.apoio, "center");
    if (d.pre) rico(d.pre, 26, 540, 1350 - 70, 920, "rgba(255,255,255,.85)", "#fff", "center");
  }
  if (formato === "passos") {
    // Etiquetas penduradas com o passo a passo (como participar, como funciona).
    x.fillStyle = id.fundo_sempre ? c.fundo : c.apoio; x.fillRect(0, 0, 1080, 1350);
    const tag = (X: number, Y: number, W: number, H: number, rot: number, cor: string) => {
      x.save(); x.translate(X, Y); x.rotate(rot);
      x.strokeStyle = c.texto; x.lineWidth = 3; x.beginPath(); x.moveTo(0, -Y); x.lineTo(0, 10); x.stroke();
      x.fillStyle = cor; x.beginPath(); x.roundRect(-W / 2, 0, W, H, 26); x.fill();
      x.fillStyle = c.apoio; x.beginPath(); x.arc(0, 46, 16, 0, Math.PI * 2); x.fill(); x.strokeStyle = c.texto; x.stroke();
      x.restore();
    };
    tag(760, 250, 420, 900, 0.03, "rgba(255,255,255,.35)");
    tag(470, 180, 700, 1080, -0.015, id.fundo_sempre ? c.apoio : c.fundo);
    x.save(); x.translate(470, 180); x.rotate(-0.015);
    let pk = 44; x.font = `600 ${pk}px ${FA}, Arial`;
    while (x.measureText(d.kic || "").width > 560 && pk > 26) { pk -= 2; x.font = `600 ${pk}px ${FA}, Arial`; }
    const tw = x.measureText(d.kic || "").width;
    moldura(-300, 120, tw + 50, 80, c.destaque);
    x.fillStyle = c.destaque; x.textAlign = "left"; x.fillText(d.kic || "", -275, 160 + pk * 0.36);
    let y = 300;
    itens(d.pre).slice(0, 4).forEach((p) => {
      x.fillStyle = c.destaque; x.font = `600 40px ${FA}, Arial`; x.fillText("✦", -300, y + 4);
      const n = rico(p, 40, -240, y, 520, c.texto, c.destaque, "left", 1.3);
      y += n * 40 * 1.3 + 60;
    });
    x.restore();
    if (d.tit) rico(d.tit, 30, 540, 1350 - 60, 960, c.texto, c.destaque, "center");
  }
  if (formato === "post") {
    // Cartão de post (estilo tweet) com a foto embaixo: humor do dia a dia da cliente.
    x.fillStyle = id.fundo_sempre ? c.fundo : c.apoio; x.fillRect(0, 0, 1080, 1350);
    x.fillStyle = id.fundo_sempre ? c.apoio : c.fundo; x.beginPath(); x.roundRect(80, 200, 920, 1010, 36); x.fill();
    x.fillStyle = id.logo_fundo ?? "#FFFFFF"; x.beginPath(); x.arc(190, 320, 64, 0, Math.PI * 2); x.fill(); x.lineWidth = 2; x.strokeStyle = "rgba(0,0,0,.12)"; x.stroke();
    if (logoPath) { x.save(); x.beginPath(); x.arc(190, 320, 64, 0, Math.PI * 2); x.clip(); const lw = 128 * (id.logo_escala ?? 0.78), s2 = lw / vb[2]; x.translate(190 - lw / 2 - vb[0] * s2, 320 - (vb[3] * s2) / 2 - vb[1] * s2); x.scale(s2, s2); x.fillStyle = id.logo_cor ?? "#151515"; x.fill(logoPath); x.restore(); } else logoNaBolinha(190, 320, 64);
    const [nome, arroba] = (d.kic || "").split("·").map((v) => v.trim());
    x.textAlign = "left"; x.font = `600 36px ${FA}, Arial`; x.fillStyle = c.destaque; x.fillText(nome || "", 280, 312);
    x.font = `400 26px ${FA}, Arial`; x.fillStyle = c.texto; x.fillText(arroba || "", 280, 352);
    const n = rico(d.tit, 38, 140, 470, 800, c.destaque, c.texto, "left", 1.32);
    const top = 470 + n * 50 + 20;
    foto(d.f1, 140, top, 800, 1150 - top);
    if (d.pre) { x.font = "italic 500 30px MontCG, Georgia, serif"; x.fillStyle = c.texto; x.textAlign = "center"; x.fillText(d.pre, 540, 1290); }
  }
  if (formato === "meme") {
    // Cartão com rótulo (expectativa, realidade) e a foto com legenda de filme.
    x.fillStyle = id.fundo_sempre ? c.fundo : c.apoio; x.fillRect(0, 0, 1080, 1350);
    x.fillStyle = id.fundo_sempre ? c.apoio : c.fundo; x.beginPath(); x.roundRect(90, 260, 900, 960, 36); x.fill();
    x.textAlign = "left"; x.font = `400 40px ${FA}, Arial`; x.fillStyle = c.destaque; x.fillText(d.kic || "", 150, 360);
    foto(d.f1, 150, 410, 780, 740);
    if (d.pre) {
      x.font = "italic 500 40px MontCG, Georgia, serif"; x.textAlign = "center"; x.lineWidth = 6; x.strokeStyle = "rgba(0,0,0,.6)"; x.strokeText(d.pre, 540, 1110); x.fillStyle = "#F4E27A"; x.fillText(d.pre, 540, 1110);
    }
    if (d.tit) rico(d.tit, 32, 540, 170, 900, c.texto, c.destaque, "center");
    logo(540, 1350 - 66, 110);
  }
  if (formato === "tendencia") {
    // Duas fotos desencontradas, título numa caixa por cima e a explicação embaixo.
    x.fillStyle = c.texto; x.fillRect(0, 0, 1080, 1350);
    foto(d.f1, 50, 120, 470, 940); foto(d.f2, 560, 60, 470, 800);
    espacado(d.kic, 20, 290, 96, c.fundo, 600);
    x.font = `600 54px ${FA}, Arial`;
    const ls: string[] = []; let l = "";
    (d.tit || "").split(" ").forEach((p) => { const tt = l ? `${l} ${p}` : p; if (x.measureText(tt).width > 560 && l) { ls.push(l); l = p; } else l = tt; });
    ls.push(l);
    const bh = ls.length * 64 + 50;
    x.fillStyle = c.destaque; x.fillRect(250, 760, 640, bh);
    x.fillStyle = c.fundo; x.textAlign = "center"; ls.forEach((ln, k) => x.fillText(ln, 570, 760 + 72 + k * 64));
    rico(d.pre, 30, 600, 760 + bh + 80, 420, c.fundo, c.apoio, "left", 1.35);
  }
  if (formato === "destaque") {
    // Foto em preto e branco, pergunta em cima e um valor circulado à mão.
    foto(d.f1, 0, 0, 1080, 1350, false, true);
    x.fillStyle = "rgba(0,0,0,.3)"; x.fillRect(0, 0, 1080, 1350);
    rico(d.kic, 52, 120, 200, 840, "#fff", "#fff", "left", 1.2);
    if (d.tit) {
      x.font = `600 92px ${FA}, Arial`; const tw = x.measureText(d.tit).width;
      x.save(); x.fillStyle = "rgba(255,255,255,.92)"; x.beginPath(); x.roundRect(540 - tw / 2 - 40, 640, tw + 80, 140, 20); x.fill(); x.restore();
      x.fillStyle = c.texto; x.textAlign = "center"; x.fillText(d.tit, 540, 742);
      x.save(); x.strokeStyle = c.destaque; x.lineWidth = 7; x.beginPath(); x.ellipse(540, 712, tw / 2 + 90, 115, -0.06, 0.15, Math.PI * 2 - 0.1); x.stroke(); x.restore();
    }
    if (d.pre) rico(d.pre, 32, 540, 1350 - 110, 900, "#fff", c.apoio, "center");
  }
  if ((formato === "tweet" && id.frase_estilo === "citacao") || formato === "citacao") {
    // Frase como citação: a logo bem clara ao fundo, a logo no alto, a frase centralizada e um traço.
    // Vale para a logo desenhada e para a logo em imagem do Kit da marca.
    x.save(); x.globalAlpha = logoPath ? 0.05 : 0.07; logo(540, 800, 1040); x.restore();
    logo(540, 180, 130);
    const px = 96, lh = 1.12, max = 860;
    // pedaços: normal ou itálico (*...*); "|" força a quebra de linha
    const pal: { p: string; i: boolean; q?: boolean }[] = [];
    let it = false;
    (d.tit || "").split(/(\*|\|)/).forEach((pd) => {
      if (pd === "*") { it = !it; return; }
      if (pd === "|") { pal.push({ p: "", i: it, q: true }); return; }
      pd.split(" ").forEach((w, k) => { if (!w) return; if (k === 0 && /^[.,!?;:…]/.test(w) && pal.length && !pd.startsWith(" ")) { pal[pal.length - 1].p += w; return; } pal.push({ p: w, i: it }); });
    });
    const fonte = (i: boolean) => (i ? `italic 300 ${px}px MontCG, Georgia, serif` : `300 ${px}px MontCGR, Georgia, serif`);
    const med = (w: { p: string; i: boolean }) => { x.font = fonte(w.i); return x.measureText(w.p).width; };
    x.font = fonte(false); const esp = x.measureText(" ").width;
    const linhas: { p: string; i: boolean }[][] = [[]]; let larg = 0;
    pal.forEach((w) => {
      if (w.q) { if (linhas[linhas.length - 1].length) { linhas.push([]); larg = 0; } return; }
      const m = med(w); if (larg + m > max && linhas[linhas.length - 1].length) { linhas.push([]); larg = 0; }
      linhas[linhas.length - 1].push(w); larg += m + esp;
    });
    const alto = linhas.length * px * lh;
    const y0 = 700 - alto / 2 + px * 0.8;
    linhas.forEach((ln, k) => {
      const total = ln.reduce((a, w) => a + med(w) + esp, -esp);
      let p0 = 540 - total / 2;
      ln.forEach((w) => { x.font = fonte(w.i); x.fillStyle = c.texto; x.textAlign = "left"; x.fillText(w.p, p0, y0 + k * px * lh); p0 += med(w) + esp; });
    });
    x.fillStyle = id.logo_cor && contraste(id.logo_cor, c.fundo) >= 2 ? id.logo_cor : c.destaque; x.fillRect(510, y0 + (linhas.length - 1) * px * lh + 80, 60, 3);
  } else if (formato === "tweet") {
    // Frase da semana no formato de post (tweet): logo, nome e @ da loja, a frase com o começo em negrito.
    const [nome0, arroba0] = (d.kic || "").split("·").map((v) => v.trim());
    const nome = nome0 || id.perfil?.nome || "", arroba = arroba0 || id.perfil?.arroba || "";
    const cx = 150, cy = 330, r = 62;
    // a bolinha repete a foto do perfil: a logo na cor da marca (logo_cor/logo_fundo) ou preta no branco
    x.fillStyle = id.logo_fundo ?? "#FFFFFF"; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill(); x.lineWidth = 2; x.strokeStyle = "rgba(0,0,0,.12)"; x.stroke();
    if (logoPath) { x.save(); x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.clip(); const lw = 2 * r * (id.logo_escala ?? 0.775), s2 = lw / vb[2]; x.translate(cx - lw / 2 - vb[0] * s2, cy - (vb[3] * s2) / 2 - vb[1] * s2); x.scale(s2, s2); x.fillStyle = id.logo_cor ?? "#151515"; x.fill(logoPath); x.restore(); } else logoNaBolinha(cx, cy, r);
    x.textAlign = "left"; x.font = `600 38px ${FA}, Arial`; x.fillStyle = c.texto; x.fillText(nome, 240, 322);
    const nw = x.measureText(nome).width;
    if (nome) { x.fillStyle = c.destaque; x.beginPath(); x.arc(240 + nw + 30, 309, 17, 0, Math.PI * 2); x.fill();
      x.strokeStyle = "#fff"; x.lineWidth = 4; x.beginPath(); x.moveTo(240 + nw + 22, 309); x.lineTo(240 + nw + 28, 316); x.lineTo(240 + nw + 39, 302); x.stroke(); }
    x.font = `400 30px ${FA}, Arial`; x.fillStyle = "#8a7a6a"; x.fillText(arroba, 240, 364);
    const n = rico(d.tit, 62, 90, 0, 900, c.texto, c.texto, "left", 1.25, false);
    const y = Math.max(500, 760 - (n * 62 * 1.25) / 2);
    rico(d.tit, 62, 90, y, 900, c.texto, c.texto, "left", 1.25);
    x.fillStyle = c.texto; x.globalAlpha = .35; x.fillRect(90, 1350 - 130, 900, 2); x.globalAlpha = 1;
    espacado(d.pre || id.perfil?.assinatura || id.perfil?.nome || "", 18, 540, 1350 - 80, c.texto);
  }
  // Peças de live: centralizadas, com a logo no alto, a bolinha de "ao vivo", o nome da campanha e o símbolo de lado no canto.
  const canto = (largura: number) => {
    const im = imagemDoCanto(id.canto_img); if (!im) return;
    const hh = largura * im.naturalHeight / im.naturalWidth;
    x.save(); x.translate(1080 - largura * 0.22, 1350 - hh * 0.2); x.rotate(-0.14); x.drawImage(im, -largura / 2, -hh / 2, largura, hh); x.restore();
  };
  const aoVivo = (y: number) => {
    x.font = `600 24px ${FA}, Arial`; const t = (d.kic || "").toUpperCase(), sp = 24 * 0.32;
    const larg = [...t].reduce((a, l) => a + x.measureText(l).width + sp, -sp) + 34;
    let p = 540 - larg / 2;
    x.fillStyle = c.destaque; x.beginPath(); x.arc(p + 9, y - 8, 9, 0, Math.PI * 2); x.fill(); p += 34;
    x.fillStyle = c.texto; x.textAlign = "left"; [...t].forEach((l) => { x.fillText(l, p, y); p += x.measureText(l).width + sp; });
  };
  const marca = (y: number) => {
    if (id.campanha) { x.font = "300 30px MontCGR, Georgia, serif"; x.fillStyle = c.texto; x.textAlign = "left"; const t = id.campanha.toUpperCase(), sp = 30 * 0.32; const lg = [...t].reduce((a, l) => a + x.measureText(l).width + sp, -sp); let p = 540 - lg / 2; [...t].forEach((l) => { x.fillText(l, p, y); p += x.measureText(l).width + sp; }); }
    if (id.perfil?.arroba) espacado(`no perfil ${id.perfil.arroba}`, 18, 540, y + 40, c.texto);
  };
  const tituloCentro = (t: string, px: number, y: number, max: number) => {
    x.font = `italic 300 ${px}px MontCG, Georgia, serif`;
    const ls: string[] = []; let l = "";
    (t || "").split(" ").forEach((p) => { const tt = l ? `${l} ${p}` : p; if (x.measureText(tt).width > max && l) { ls.push(l); l = p; } else l = tt; });
    ls.push(l); x.fillStyle = c.texto; x.textAlign = "center"; ls.forEach((ln, k) => x.fillText(ln, 540, y + k * px * 1.08)); return ls.length;
  };
  if (formato === "live") {
    canto(520);
    logo(540, 150, 170);
    aoVivo(360);
    const n = tituloCentro(d.tit, 112, 515, 860);
    let y = 515 + (n - 1) * 121 + 80;
    if (d.pre) { const k = rico(d.pre, 32, 540, y, 760, "#3a3a3a", c.destaque, "center", 1.4); y += k * 45 + 40; }
    x.fillStyle = c.texto; x.globalAlpha = .3; x.fillRect(480, y, 120, 2); x.globalAlpha = 1;
    marca(y + 70);
  }
  if (formato === "motivo") {
    canto(450);
    logo(540, 150, 170);
    aoVivo(330);
    const n = tituloCentro(d.tit, 96, 465, 860);
    let y = 465 + (n - 1) * 104 + 90;
    const lista = itens(d.pre), chamada = lista.find((v) => v.startsWith("→"));
    lista.filter((v) => !v.startsWith("→")).slice(0, 4).forEach((it, i) => {
      if (i) { x.fillStyle = c.texto; x.globalAlpha = .18; x.fillRect(440, y - 52, 200, 1); x.globalAlpha = 1; }
      const k = rico(it, 31, 540, y, 760, "#3a3a3a", c.destaque, "center", 1.35); y += k * 42 + 50;
    });
    if (chamada) { y += 10; rico(chamada.replace(/^→\s*/, ""), 31, 540, y, 760, c.texto, c.destaque, "center", 1.35); y += 70; }
    x.fillStyle = c.texto; x.globalAlpha = .3; x.fillRect(480, y, 120, 2); x.globalAlpha = 1;
    marca(y + 70);
  }
  if (formato === "celular") {
    // Moldura de celular "ao vivo": a foto da peça na tela, a frase em cima e o recado embaixo.
    canto(340);
    logo(540, 120, 150);
    if (d.kic) { x.font = "italic 300 58px MontCG, Georgia, serif"; x.fillStyle = c.texto; x.textAlign = "center"; x.fillText(d.kic, 540, 255, 940); }
    const PX = 300, PY = 300, PW = 480, PH = 880, R = 66, B = 16;
    x.save(); x.shadowColor = "rgba(0,0,0,.22)"; x.shadowBlur = 50; x.shadowOffsetY = 24;
    x.fillStyle = "#121212"; x.beginPath(); x.roundRect(PX, PY, PW, PH, R); x.fill(); x.restore();
    x.save(); x.beginPath(); x.roundRect(PX + B, PY + B, PW - 2 * B, PH - 2 * B, R - B); x.clip();
    foto(d.f1, PX + B, PY + B, PW - 2 * B, PH - 2 * B);
    const g = x.createLinearGradient(0, PY + PH - 380, 0, PY + PH); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.55)");
    x.fillStyle = g; x.fillRect(PX, PY + PH - 380, PW, 380);
    x.restore();
    x.fillStyle = "#121212"; x.beginPath(); x.roundRect(540 - 60, PY + 30, 120, 30, 15); x.fill();
    x.fillStyle = "#E0245E"; x.beginPath(); x.roundRect(PX + 38, PY + 80, 118, 38, 7); x.fill();
    x.fillStyle = "#fff"; x.font = `600 19px ${FA}, Arial`; x.textAlign = "center"; x.fillText("AO VIVO", PX + 97, PY + 106);
    const arroba = id.perfil?.arroba || "";
    if (arroba) { x.font = `600 19px ${FA}, Arial`; const aw = x.measureText(arroba).width + 26; x.fillStyle = "rgba(0,0,0,.45)"; x.beginPath(); x.roundRect(PX + PW - 38 - aw, PY + 80, aw, 38, 7); x.fill(); x.fillStyle = "#fff"; x.fillText(arroba, PX + PW - 38 - aw / 2, PY + 106); }
    x.textAlign = "left"; x.font = `400 20px ${FA}, Arial`; x.fillStyle = "#fff"; x.shadowColor = "rgba(0,0,0,.6)"; x.shadowBlur = 6;
    ["eu quero!!", "qual o tamanho?", "separa pra mim"].forEach((t, i) => x.fillText(t, PX + 40, PY + PH - 230 + i * 36));
    x.shadowBlur = 0;
    if (d.tit) {
      x.fillStyle = "rgba(255,255,255,.94)"; x.beginPath(); x.roundRect(PX + 34, PY + PH - 106, PW - 68, 70, 16); x.fill();
      x.fillStyle = c.texto; x.font = `600 21px ${FA}, Arial`; x.textAlign = "center"; x.fillText(d.tit, 540, PY + PH - 63, PW - 100);
    }
    if (d.pre) { const k = rico(d.pre, 28, 540, 0, 560, c.texto, c.destaque, "center", 1.3, false); rico(d.pre, 28, 540, 1350 - 70 - (k - 1) * 36, 560, c.texto, c.destaque, "center", 1.3); }
  }
  // Lookbook editorial (abertura, ficha do look e enquete): títulos em caixa alta, letras espaçadas e muito respiro.
  const caixaAlta = (t: string, px: number, cx: number, y: number, max: number, cor: string, peso = 600) => {
    x.font = `${peso} ${px}px ${FA}, Arial`; x.fillStyle = cor; x.textAlign = "center";
    const ls: string[] = []; let l = "";
    (t || "").toUpperCase().split(" ").forEach((p) => { const tt = l ? `${l} ${p}` : p; if (x.measureText(tt).width > max && l) { ls.push(l); l = p; } else l = tt; });
    ls.push(l); ls.forEach((ln, k) => x.fillText(ln, cx, y + k * px * 1.05)); return ls.length;
  };
  // Recorte de um pedaço da foto (os detalhes da ficha saem da própria foto do look).
  const recorte = (f: Foto, fy: number, X: number, Y: number, W: number, H: number) => {
    x.save(); x.beginPath(); x.rect(X, Y, W, H); x.clip(); x.fillStyle = c.apoio; x.fillRect(X, Y, W, H);
    if (f.img) {
      const s = Math.max(W / f.img.width, H / f.img.height) * 3.4, iw = f.img.width * s, ih = f.img.height * s;
      x.drawImage(f.img, X + W / 2 - iw / 2, Y + H / 2 - ih * fy, iw, ih);
    }
    x.restore();
  };
  if (formato === "abertura") {
    // Capa de lookbook: foto cheia, título grande em cima e a assinatura espaçada embaixo.
    foto(d.f1, 0, 0, 1080, 1350);
    let g = x.createLinearGradient(0, 0, 0, 520); g.addColorStop(0, "rgba(0,0,0,.5)"); g.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = g; x.fillRect(0, 0, 1080, 520);
    g = x.createLinearGradient(0, 930, 0, 1350); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.6)");
    x.fillStyle = g; x.fillRect(0, 930, 1080, 420);
    x.save(); x.shadowColor = "rgba(0,0,0,.35)"; x.shadowBlur = 18;
    caixaAlta(d.tit, 104, 540, 230, 900, "#fff");
    x.restore();
    espacado(d.kic, 24, 540, 1150, "#fff", 400);
    if (d.pre) rico(d.pre, 30, 540, 1215, 820, "#fff", "#fff", "center", 1.3);
  }
  if (formato === "ficha") {
    // Ficha do look: número grande de fundo, 3 detalhes, o look, a peça sozinha com os nomes dos detalhes e o texto.
    const n = String(d.n ?? 1);
    x.save(); x.font = `600 1060px ${FA}, Arial`; x.fillStyle = c.apoio; x.globalAlpha = .55; x.textAlign = "left";
    x.fillText(n, 20, 1180, 1040); x.restore();
    espacado(d.kic, 21, 540, 104, c.destaque, 400);
    [0.3, 0.52, 0.8].forEach((fy, i) => recorte(d.f1, fy, 130, 330 + i * 212, 205, 202));
    foto(d.f1, 300, 250, 420, 900, true);
    foto(d.f2, 735, 380, 285, 470, true);
    itens(d.tit).slice(0, 2).forEach((rot, i) => {
      const X = i ? 1010 : 745, al: CanvasTextAlign = i ? "right" : "left";
      x.font = `600 20px ${FA}, Arial`; x.fillStyle = c.texto; x.textAlign = al;
      const ps = rot.toUpperCase().split(" "), meio = Math.ceil(ps.length / 2);
      const ls = ps.length > 1 ? [ps.slice(0, meio).join(" "), ps.slice(meio).join(" ")] : ps;
      ls.forEach((ln, k) => x.fillText(ln, X, 268 + k * 24));
      const lx = i ? X - 18 : X + 6;
      x.fillStyle = c.texto; x.fillRect(lx, 268 + ls.length * 24 - 10, 2, 120);
    });
    let y = 910;
    itens(d.pre).slice(0, 2).forEach((par) => { const k = rico(par, 25, 735, y, 285, "#4a4a4a", c.texto, "left", 1.38); y += k * 25 * 1.38 + 24; });
    espacado(id.rodape || id.perfil?.nome || "", 21, 540, 1350 - 70, c.destaque, 400);
  }
  if (formato === "enquete") {
    // Fechamento com enquete: a pergunta grande, os números dos looks para comentar e os ícones de interação.
    espacado(d.kic, 22, 540, 380, c.destaque, 400);
    const k = caixaAlta(d.tit, 78, 540, 490, 900, c.destaque);
    const y = 490 + (k - 1) * 82 + 90;
    const total = Math.min(4, Math.max(2, d.n ?? 3)), r = 70, esp = 190;
    for (let i = 0; i < total; i++) {
      const cx = 540 + (i - (total - 1) / 2) * esp, cy = y + r;
      x.lineWidth = 6; x.strokeStyle = c.texto; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.stroke();
      x.font = `600 64px ${FA}, Arial`; x.fillStyle = c.texto; x.textAlign = "center"; x.fillText(String(i + 1), cx, cy + 23);
    }
    const ny = rico(d.pre, 32, 540, y + 2 * r + 90, 720, "#4a4a4a", c.texto, "center", 1.35);
    const iy = y + 2 * r + 90 + ny * 43 + 60;
    x.save(); x.translate(540, iy); x.scale(1.7, 1.7); x.translate(-550, -iy);
    x.fillStyle = c.destaque; x.strokeStyle = c.destaque; x.lineWidth = 4;
    const ic = [480, 527, 574, 621];
    x.save(); x.translate(ic[0] - 10, iy); x.beginPath(); x.moveTo(10, 16); x.bezierCurveTo(-14, 0, -2, -18, 10, -6); x.bezierCurveTo(22, -18, 34, 0, 10, 16); x.fill(); x.restore();
    x.beginPath(); x.arc(ic[1], iy, 14, 0, Math.PI * 2); x.fill(); x.beginPath(); x.moveTo(ic[1] - 12, iy + 6); x.lineTo(ic[1] - 16, iy + 16); x.lineTo(ic[1] - 4, iy + 12); x.fill();
    x.beginPath(); x.moveTo(ic[2] - 15, iy - 13); x.lineTo(ic[2] + 15, iy - 13); x.lineTo(ic[2], iy + 15); x.closePath(); x.fill();
    x.beginPath(); x.moveTo(ic[3] - 11, iy - 15); x.lineTo(ic[3] + 11, iy - 15); x.lineTo(ic[3] + 11, iy + 15); x.lineTo(ic[3], iy + 6); x.lineTo(ic[3] - 11, iy + 15); x.closePath(); x.fill();
    x.restore();
  }
  if (formato === "story") {
    foto(d.f1, 0, 0, 1080, 1440);
    x.fillStyle = c.fundo; x.fillRect(0, 1440, 1080, 480);
    espacado(d.kic, 22, 540, 1520, c.destaque, 600);
    const n = titulo(d.tit, 66, 540, 1596, 940), y2 = 1596 + (n - 1) * 72;
    espacado(d.pre, 20, 540, y2 + 70, c.texto);
    x.font = "italic 500 34px MontCG, Georgia, serif"; x.fillStyle = c.destaque; x.textAlign = "center"; x.fillText(d.cta, 540, y2 + 132);
    logo(540, 1920 - 70, 120);
  }
  if ((id.baloes ?? []).length) baloes(x, id.baloes!);
}

/** Balões desenhados no canto de cima, à direita: elipse, brilho branco e a cordinha. */
function baloes(x: CanvasRenderingContext2D, cores: string[]) {
  const pos = [{ cx: 1000, cy: 118, r: 46 }, { cx: 930, cy: 72, r: 36 }, { cx: 1046, cy: 44, r: 28 }];
  pos.slice(0, Math.min(3, cores.length)).forEach((b, i) => {
    x.save();
    x.strokeStyle = "rgba(90,42,68,.45)"; x.lineWidth = 2; x.beginPath(); x.moveTo(b.cx, b.cy + b.r * 1.2);
    x.bezierCurveTo(b.cx - 10, b.cy + b.r * 1.7, b.cx + 10, b.cy + b.r * 2.1, b.cx - 4, b.cy + b.r * 2.7); x.stroke();
    x.fillStyle = cores[i]; x.beginPath(); x.ellipse(b.cx, b.cy, b.r * 0.86, b.r * 1.12, 0, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.moveTo(b.cx - 6, b.cy + b.r * 1.22); x.lineTo(b.cx + 6, b.cy + b.r * 1.22); x.lineTo(b.cx, b.cy + b.r * 1.08); x.closePath(); x.fill();
    x.fillStyle = "rgba(255,255,255,.45)"; x.beginPath(); x.ellipse(b.cx - b.r * 0.3, b.cy - b.r * 0.42, b.r * 0.16, b.r * 0.3, -0.5, 0, Math.PI * 2); x.fill();
    x.restore();
  });
}

/** Tipografia "festa": troca as letras do montador (Cormorant e Montserrat) por Bricolage Grotesque e Instrument Serif,
 *  sem mexer em cada formato. Título grande vira Bricolage em negrito com letra mais junta; serifa pequena vira a frase de apoio. */
const FONTE = typeof CanvasRenderingContext2D === "undefined" ? undefined : Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, "font");
function trocarLetras(x: CanvasRenderingContext2D, modo?: Identidade["tipografia"], escala = 1) {
  if (!FONTE?.set || !FONTE.get) return;
  if (!modo && escala === 1) { delete (x as unknown as { font?: string }).font; return; }
  const set = FONTE.set, get = FONTE.get;
  Object.defineProperty(x, "font", {
    configurable: true,
    get() { return get.call(x); },
    set(v0: string) {
      // Letra maior ou menor (escolha da loja no Montador): todo tamanho em px do slide multiplica pela escala.
      const v = escala === 1 ? v0 : (v0 || "").replace(/([\d.]+)px/, (_t, n: string) => `${+(Number(n) * escala).toFixed(1)}px`);
      if (!modo) { set.call(x, v); return; }
      const m = /^(italic )?(\d+) ([\d.]+)px (\w+)/.exec(v || "");
      if (!m) { set.call(x, v); return; }
      const peso = Number(m[2]), px = Number(m[3]), fam = m[4];
      let nova = v, junta = 0;
      if (modo === "montserrat") {
        if (fam === "MontCG" || fam === "MontCGR") { if (px >= 46) { nova = `600 ${px * 0.8}px MontMS, Arial`; junta = -0.02 * px * 0.8; } else nova = `400 ${px * 0.9}px MontMS, Arial`; }
        set.call(x, nova); x.letterSpacing = `${junta}px`; return;
      }
      if (fam === "MontCG" || fam === "MontCGR") {
        if (px >= 46) { const t = Math.round(px * 0.74); nova = `700 ${t}px MontBG, Arial`; junta = -0.03 * t; } else nova = `italic 400 ${px * 1.12}px MontIS, Georgia, serif`;
      } else if (/^Mont(MS|PR|PP)$/.test(fam)) nova = `${peso >= 600 ? 700 : 400} ${px}px MontBG, Arial`;
      set.call(x, nova);
      x.letterSpacing = `${junta}px`;
    },
  });
}

export function lerImagem(arquivo: File) {
  return new Promise<HTMLImageElement>((res, rej) => {
    const r = new FileReader();
    r.onload = () => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = String(r.result); };
    r.onerror = rej;
    r.readAsDataURL(arquivo);
  });
}

export function baixarCanvas(cv: HTMLCanvasElement, nome: string) {
  return new Promise<void>((res) => cv.toBlob((b) => {
    if (!b) return res();
    const a = document.createElement("a"); a.download = nome; a.href = URL.createObjectURL(b); a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000); res();
  }, "image/png"));
}

export function compartilharCanvas(cv: HTMLCanvasElement, nome: string) {
  return new Promise<void>((res) => cv.toBlob(async (b) => {
    if (!b) return res();
    const f = new File([b], nome, { type: "image/png" });
    try {
      if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f] });
      else await baixarCanvas(cv, nome);
    } catch { /* cancelado */ }
    res();
  }, "image/png"));
}
