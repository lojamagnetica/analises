// Capas de reel da Camilla (Minha área): cada capa fica no estúdio dela (estudio_docs, só a dona vê)
// e é desenhada num canvas 1080×1920, com o que importa dentro do corte 3:4 do grid (y 240 a 1680).
// Fundo: foto (colorida ou P&B) ou uma das artes da identidade Animal Print (veludo, zebra, preto, marfim, areia).
import { BASE } from "@/lib/config";
import { criarDoc, salvarDoc, type DocEstudio } from "@/lib/estudio";
import { supabaseBrowser } from "@/lib/supabase/client";

export const PROJETO_CAPAS = "Capas de reel";
export const TIPO_CAPA = "Capa de reel";
export const W = 1080, H = 1920;
const ZONA = { y: 240, h: 1440 };

export type Fundo = "foto" | "vinho" | "zebra" | "preto" | "marfim" | "areia";
export const FUNDOS: { id: Fundo; nome: string }[] = [
  { id: "foto", nome: "Foto" }, { id: "vinho", nome: "Veludo bordô" }, { id: "zebra", nome: "Zebra" },
  { id: "preto", nome: "Preto" }, { id: "marfim", nome: "Marfim" }, { id: "areia", nome: "Areia" },
];

/** Fotos do ensaio que já ficam no Hub (o id da foto é o próprio endereço). As que ela sobe vão para conteudo_fotos. */
export const ENSAIO = ["cafe", "arara", "escritorio", "atendimento", "museu", "livros", "abajur", "blazer"].map((n) => ({
  id: `${BASE}/marca/camilla-ribeiro/ensaio/${n}.jpg`, nome: `Ensaio · ${n}`, mini: `${BASE}/marca/camilla-ribeiro/ensaio/mini-${n}.jpg`,
}));
export const fotoNoSite = (id: string) => id.startsWith("/") || id.startsWith("http");

export type Capa = {
  fundo: Fundo;
  foto: string | null; // id em conteudo_fotos ou endereço de uma foto do ensaio
  pb: boolean;
  zoom: number; // 1 a 3
  x: number; // -1 a 1 (enquadramento)
  y: number; // -1 a 1
  etiqueta: string;
  l1: string;
  l2: string;
  altura: number; // onde começa o texto (px no canvas)
};

export const CAPA_NOVA: Capa = { fundo: "foto", foto: null, pb: false, zoom: 1, x: 0, y: 0, etiqueta: "Gestão de loja", l1: "Primeira linha", l2: "segunda linha.", altura: 1190 };

export function lerCapa(conteudo: string): Capa {
  try { return { ...CAPA_NOVA, ...(JSON.parse(conteudo) as Partial<Capa>) }; } catch { return { ...CAPA_NOVA }; }
}

export type CapaDoc = Pick<DocEstudio, "id" | "titulo" | "ref" | "ordem" | "atualizado_em"> & { capa: Capa };

const sb = () => supabaseBrowser();

export async function listarCapas(): Promise<CapaDoc[]> {
  const { data, error } = await sb().from("estudio_docs").select("id, titulo, ref, ordem, conteudo, atualizado_em")
    .eq("tipo", TIPO_CAPA).order("ordem").order("titulo");
  if (error) throw new Error(error.message);
  return ((data ?? []) as (DocEstudio)[]).map((d) => ({ id: d.id, titulo: d.titulo, ref: d.ref, ordem: d.ordem, atualizado_em: d.atualizado_em, capa: lerCapa(d.conteudo) }));
}

export const tituloDaCapa = (c: Capa) => `${c.l1} ${c.l2}`.trim().slice(0, 120) || "Capa de reel";

export async function salvarCapa(id: string | null, capa: Capa, ref: string | null, ordem = 0) {
  const d = { projeto: PROJETO_CAPAS, tipo: TIPO_CAPA, status: "Pronto", titulo: tituloDaCapa(capa), ref, ordem, conteudo: JSON.stringify(capa) };
  if (id) { await salvarDoc(id, d); return id; }
  return criarDoc(d);
}

// ───── Desenho ─────

let fontes: Promise<void> | null = null;
/** Montserrat (fotos, padrão aprovado das capas) e Poppins (artes do pack). */
export function carregarFontes() {
  fontes ??= (async () => {
    if (!document.querySelector("link[data-capas]")) {
      const l = document.createElement("link");
      l.rel = "stylesheet"; l.dataset.capas = "1";
      l.href = "https://fonts.googleapis.com/css2?family=Montserrat:wght@300;700&family=Poppins:wght@300;600&display=swap";
      document.head.appendChild(l);
      await new Promise((r) => { l.onload = r; l.onerror = r; setTimeout(r, 3000); });
    }
    await Promise.all(["300 54px Montserrat", "700 62px Montserrat", "300 60px Poppins", "600 60px Poppins"].map((f) => document.fonts.load(f).catch(() => null)));
  })();
  return fontes;
}

const imagens = new Map<string, Promise<HTMLImageElement>>();
export function imagem(src: string) {
  if (!imagens.has(src)) {
    imagens.set(src, new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => erro(new Error("imagem")); i.src = src; }));
  }
  return imagens.get(src)!;
}
export const textura = (nome: "veludo" | "zebra" | "preto") => imagem(`${BASE}/marca/camilla-ribeiro/animal-print/texturas/${nome}.jpg`);

/** Medidas da foto dentro da zona 3:4, com zoom e enquadramento. */
export function caixaFoto(iw: number, ih: number, c: Capa) {
  const s = Math.max(W / iw, ZONA.h / ih) * Math.max(1, c.zoom);
  const dw = iw * s, dh = ih * s;
  return { dw, dh, dx: (W - dw) / 2 + (c.x * (dw - W)) / 2, dy: ZONA.y + (ZONA.h - dh) / 2 + (c.y * (dh - ZONA.h)) / 2 };
}

function quebrar(ctx: CanvasRenderingContext2D, texto: string, max: number) {
  const linhas: string[] = []; let atual = "";
  for (const p of texto.split(/\s+/).filter(Boolean)) {
    const t = atual ? `${atual} ${p}` : p;
    if (ctx.measureText(t).width > max && atual) { linhas.push(atual); atual = p; } else atual = t;
  }
  if (atual) linhas.push(atual);
  return linhas;
}

function espacado(ctx: CanvasRenderingContext2D, texto: string, x: number, y: number, esp: number, alinhar: "centro" | "esquerda") {
  const letras = [...texto];
  const largura = letras.reduce((s, l) => s + ctx.measureText(l).width + esp, -esp);
  let px = alinhar === "centro" ? x - largura / 2 : x;
  ctx.textAlign = "left";
  for (const l of letras) { ctx.fillText(l, px, y); px += ctx.measureText(l).width + esp; }
}

export async function desenhar(cv: HTMLCanvasElement, c: Capa, foto: string | null) {
  await carregarFontes();
  cv.width = W; cv.height = H;
  const g = cv.getContext("2d")!;
  const escuro = c.fundo !== "marfim" && c.fundo !== "areia";
  const tinta = escuro ? "#F8F4ED" : "#121720";

  if (c.fundo === "foto") {
    g.fillStyle = "#121720"; g.fillRect(0, 0, W, H);
    if (foto) {
      const im = await imagem(foto);
      const b = caixaFoto(im.naturalWidth, im.naturalHeight, c);
      g.save(); g.beginPath(); g.rect(0, ZONA.y, W, ZONA.h); g.clip();
      g.drawImage(im, b.dx, b.dy, b.dw, b.dh); g.restore();
      if (c.pb) {
        const d = g.getImageData(0, ZONA.y, W, ZONA.h); const p = d.data;
        for (let i = 0; i < p.length; i += 4) { const v = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]; p[i] = p[i + 1] = p[i + 2] = v; }
        g.putImageData(d, 0, ZONA.y);
      }
    }
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, "#121720"); gr.addColorStop(0.125, "#121720"); gr.addColorStop(0.26, "rgba(18,23,32,0)");
    gr.addColorStop(0.45, "rgba(18,23,32,0)"); gr.addColorStop(0.62, "rgba(18,23,32,.8)"); gr.addColorStop(0.78, "#121720"); gr.addColorStop(1, "#121720");
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // Padrão aprovado das capas: marfim, centralizado, Montserrat fina + pesada.
    g.fillStyle = tinta; g.font = "300 22px Montserrat";
    espacado(g, c.etiqueta.toUpperCase(), W / 2, c.altura + 22, 7.5, "centro");
    g.fillRect(W / 2 - 32, c.altura + 44, 64, 1.5);
    g.textAlign = "center"; let y = c.altura + 44 + 22;
    g.font = "300 54px Montserrat";
    for (const l of quebrar(g, c.l1, 920)) { y += 56; g.fillText(l, W / 2, y); }
    g.font = "700 62px Montserrat";
    for (const l of quebrar(g, c.l2, 920)) { y += 64; g.fillText(l, W / 2, y); }
    return;
  }

  // Artes da identidade: textura ou cor lisa, texto à esquerda em Poppins (fina + negrito).
  const lisa: Record<string, string> = { marfim: "#F8F4ED", areia: "#B5AB9B", preto: "#030303", vinho: "#380B09", zebra: "#F8F4ED" };
  g.fillStyle = lisa[c.fundo]; g.fillRect(0, 0, W, H);
  const tex = c.fundo === "vinho" ? "veludo" : c.fundo === "zebra" ? "zebra" : c.fundo === "preto" ? "preto" : null;
  if (tex) {
    try { const im = await textura(tex); const pat = g.createPattern(im, "repeat"); if (pat) { g.fillStyle = pat; g.fillRect(0, 0, W, H); } } catch { /* fica a cor lisa */ }
  }
  const x = 120, max = 820;
  g.font = "300 60px Poppins"; const ls1 = quebrar(g, c.l1, max);
  g.font = "600 60px Poppins"; const ls2 = quebrar(g, c.l2, max);
  const alto = 70 + (ls1.length + ls2.length) * 64;
  if (c.fundo === "zebra") { g.fillStyle = "#380B09"; g.fillRect(0, c.altura - 60, W, alto + 110); }
  const cor = c.fundo === "zebra" ? "#F8F4ED" : tinta;
  g.fillStyle = cor; g.font = "300 20px Poppins";
  espacado(g, c.etiqueta.toUpperCase(), x, c.altura, 6, "esquerda");
  g.textAlign = "left"; let y = c.altura + 20;
  g.font = "300 60px Poppins"; for (const l of ls1) { y += 64; g.fillText(l, x, y); }
  g.font = "600 60px Poppins"; for (const l of ls2) { y += 64; g.fillText(l, x, y); }
  // Linha em L do pack, discreta, abaixo do texto.
  g.globalAlpha = 0.7; g.fillRect(x, y + 40, 1.5, 140); g.fillRect(x, y + 180, 360, 1.5); g.globalAlpha = 1;
}

/** Foto que a Camilla sobe: reduz para no máximo 1600 px e gera a miniatura da galeria. */
export async function prepararFoto(f: File) {
  const url = URL.createObjectURL(f);
  try {
    const im = await imagem(url);
    const reduzir = (lado: number, q: number) => {
      const s = Math.min(1, lado / Math.max(im.naturalWidth, im.naturalHeight));
      const c = document.createElement("canvas"); c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s);
      c.getContext("2d")!.drawImage(im, 0, 0, c.width, c.height); return c.toDataURL("image/jpeg", q);
    };
    return { dados: reduzir(1600, 0.86), mini: reduzir(240, 0.7) };
  } finally { imagens.delete(url); URL.revokeObjectURL(url); }
}
