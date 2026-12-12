"use client";

// Kit da marca: a loja cadastra as cores, a logo e as fotos, e o Montador de carrossel passa a sair com a cara dela.
// Fica em loja_montadores com a coleção "Kit da marca". A montagem de uma campanha (feita pela equipe) vem antes do kit.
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

export async function buscarKit(portalId: string) {
  const { data } = await supabaseBrowser().from("loja_montadores").select("id, portal_id, colecao, liberado, identidade")
    .eq("portal_id", portalId).eq("colecao", KIT).eq("ativo", true).limit(1);
  return (data?.[0] as Montador | undefined) ?? null;
}

export async function salvarKit(portalId: string, id: string | null, identidade: Identidade) {
  const sb = supabaseBrowser();
  const r = id
    ? await sb.from("loja_montadores").update({ identidade, updated_at: new Date().toISOString() }).eq("id", id).select("id").single()
    : await sb.from("loja_montadores").insert({ portal_id: portalId, colecao: KIT, ativo: true, liberado: true, identidade }).select("id").single();
  if (r.error) throw new Error(r.error.message);
  return r.data.id as string;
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
        res(c.toDataURL("image/png"));
      };
      im.src = String(fr.result);
    };
    fr.readAsDataURL(arquivo);
  });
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
