"use client";

// Marca da loja (fonte única do Hub): logo, cores por papel, letra e perfil ficam em loja_marca_kit.identidade,
// junto da paleta, das fontes e dos arquivos da página Marca. O Montador, as campanhas e as peças leem daqui.
// As linhas antigas de loja_montadores (coleção "Kit da marca") ficaram só como histórico: o Hub não lê nem grava mais nelas.
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Identidade, Montador } from "@/lib/montador";

export const KIT = "Kit da marca";
export type Paleta = { nome: string; cores: Required<NonNullable<Identidade["cores"]>> };

/** Paletas prontas para quem ainda não sabe as cores da marca. */
export const PALETAS: Paleta[] = [
  { nome: "Preto e dourado", cores: { fundo: "#111111", apoio: "#2A2620", destaque: "#C9A24B", texto: "#F5EFE3" } },
  { nome: "Areia", cores: { fundo: "#F7F2EA", apoio: "#E8DCCB", destaque: "#A8743F", texto: "#3A2A20" } },
  { nome: "Rosa antigo", cores: { fundo: "#F8EEEC", apoio: "#EBD3CF", destaque: "#B5646A", texto: "#4A2C2E" } },
  { nome: "Verde oliva", cores: { fundo: "#F1F0E8", apoio: "#D9D8C4", destaque: "#6B6B3A", texto: "#2E2E1F" } },
  { nome: "Azul marinho", cores: { fundo: "#F2F4F7", apoio: "#D7DEE8", destaque: "#1F3A5F", texto: "#14202F" } },
  { nome: "Terracota", cores: { fundo: "#FAF3EE", apoio: "#EED9CB", destaque: "#BC4914", texto: "#3B1D0F" } },
];

/** A marca da loja no formato do Montador (id = portal_id). null: a loja ainda não salvou a marca. */
export async function buscarKit(portalId: string): Promise<Montador | null> {
  const { data } = await supabaseBrowser().from("loja_marca_kit").select("portal_id, identidade").eq("portal_id", portalId).maybeSingle();
  const d = data as { portal_id: string; identidade: Identidade | null } | null;
  return d?.identidade ? { id: d.portal_id, portal_id: d.portal_id, colecao: KIT, liberado: true, identidade: d.identidade } : null;
}

/** Salva a marca na fonte única (vale para o Hub inteiro). Confere a gravação: sem linha, é erro. */
export async function salvarKit(portalId: string, _id: string | null, identidade: Identidade) {
  const { data, error } = await supabaseBrowser().from("loja_marca_kit")
    .upsert({ portal_id: portalId, identidade, updated_at: new Date().toISOString() }, { onConflict: "portal_id" }).select("portal_id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não salvou: nada mudou no banco.");
  return portalId;
}

/** Reduz a logo para no máximo 600 px e guarda como imagem PNG (mantém o fundo transparente). */
export function logoEmPng(arquivo: File): Promise<string> {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onerror = rej;
    fr.onload = () => {
      const im = new Image();
      im.onerror = rej;
      im.onload = () => {
        const s = Math.min(1, 600 / Math.max(im.width, im.height));
        const c = document.createElement("canvas"); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
        c.getContext("2d")!.drawImage(im, 0, 0, c.width, c.height);
        res(semFundo(c).toDataURL("image/png"));
      };
      im.src = String(fr.result);
    };
    fr.readAsDataURL(arquivo);
  });
}

/** Logo que veio com fundo liso (ex.: logo dourada num quadrado preto): tira o fundo e corta a sobra,
 *  para a logo se ajustar à bolinha do perfil e ao rodapé de qualquer cor. Logo já transparente fica como está. */
export function semFundo(c: HTMLCanvasElement): HTMLCanvasElement {
  const x = c.getContext("2d")!, { width: w, height: h } = c;
  const img = x.getImageData(0, 0, w, h), d = img.data;
  const px = (i: number, j: number) => { const k = (j * w + i) * 4; return [d[k], d[k + 1], d[k + 2], d[k + 3]]; };
  const cantos = [px(1, 1), px(w - 2, 1), px(1, h - 2), px(w - 2, h - 2)];
  const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  // Só mexe quando os quatro cantos são opacos e da mesma cor (fundo liso).
  if (cantos.some((q) => q[3] < 200 || dist(q, cantos[0]) > 30)) return c;
  const fundo = [0, 1, 2].map((n) => cantos.reduce((a, q) => a + q[n], 0) / 4);
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = (j * w + i) * 4, e = dist([d[k], d[k + 1], d[k + 2]], fundo);
    // Perto da cor do fundo some; na borda da letra fica meio transparente (sem serrilhado).
    const a = e < 35 ? 0 : e < 90 ? Math.round(((e - 35) / 55) * 255) : 255;
    d[k + 3] = Math.min(d[k + 3], a);
    if (d[k + 3] > 20) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
  }
  if (x1 < 0) return c;
  x.putImageData(img, 0, 0);
  const m = 6, cw = Math.min(w, x1 - x0 + 1 + m * 2), ch = Math.min(h, y1 - y0 + 1 + m * 2);
  const out = document.createElement("canvas"); out.width = cw; out.height = ch;
  out.getContext("2d")!.drawImage(c, Math.max(0, x0 - m), Math.max(0, y0 - m), cw, ch, 0, 0, cw, ch);
  return out;
}

/** As cores mais fortes da logo, para sugerir a paleta a partir dela. */
export function coresDaLogo(src: string): Promise<string[]> {
  return new Promise((res) => {
    const im = new Image();
    im.onload = () => {
      const c = document.createElement("canvas"); c.width = 60; c.height = 60;
      const x = c.getContext("2d")!; x.drawImage(im, 0, 0, 60, 60);
      const d = x.getImageData(0, 0, 60, 60).data; const conta = new Map<string, number>();
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 200) continue;
        const k = [d[i], d[i + 1], d[i + 2]].map((v) => Math.min(255, Math.round(v / 32) * 32).toString(16).padStart(2, "0")).join("");
        conta.set(k, (conta.get(k) ?? 0) + 1);
      }
      res([...conta.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k]) => `#${k.toUpperCase()}`));
    };
    im.onerror = () => res([]);
    im.src = src;
  });
}
