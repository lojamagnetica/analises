"use client";

import { supabaseBrowser } from "@/lib/supabase/client";

// Foto da loja (pele 2026): topo do Início, Leitura da semana e cabeçalho da vendedora.
// Fica no bucket público "marcas", na pasta da loja; sem foto, o Hub usa a seda bordô (var --seda).
const sb = () => supabaseBrowser();

/** O endereço público da foto (ou null). */
export const urlCapa = (caminho: string | null | undefined) =>
  caminho ? sb().storage.from("marcas").getPublicUrl(caminho).data.publicUrl : null;

/** O estilo que põe a foto na camada de fundo (a seda bordô fica quando não tem foto). */
export const estiloCapa = (caminho: string | null | undefined): React.CSSProperties => {
  const url = urlCapa(caminho);
  return url ? ({ ["--foto-loja" as string]: `url("${url}")` } as React.CSSProperties) : {};
};

/** A loja (ou a equipe) troca a foto. Apaga a anterior depois que a nova entrou. */
export async function trocarCapa(portalId: string, arquivo: File, antiga: string | null | undefined) {
  if (!arquivo.type.startsWith("image/")) throw new Error("Escolha uma foto.");
  if (arquivo.size > 15 * 1024 * 1024) throw new Error("A foto passa de 15 MB.");
  const ext = (arquivo.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const caminho = `${portalId}/capa-${Date.now()}.${ext}`;
  const { error } = await sb().storage.from("marcas").upload(caminho, arquivo, { upsert: false, contentType: arquivo.type });
  if (error) throw new Error("Não deu para subir a foto. Confira a internet e tente de novo.");
  const { error: e2 } = await sb().rpc("portal_foto_capa", { p: portalId, p_foto: caminho });
  if (e2) { await sb().storage.from("marcas").remove([caminho]).catch(() => null); throw new Error(e2.message); }
  if (antiga) await sb().storage.from("marcas").remove([antiga]).catch(() => null);
  return caminho;
}

/** Volta para a seda bordô. */
export async function tirarCapa(portalId: string, antiga: string | null | undefined) {
  const { error } = await sb().rpc("portal_foto_capa", { p: portalId, p_foto: "" });
  if (error) throw new Error(error.message);
  if (antiga) await sb().storage.from("marcas").remove([antiga]).catch(() => null);
}
