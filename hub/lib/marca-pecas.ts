"use client";

// A marca da loja para as peças (editor único, 22/12/2026): a paleta do kit (a única cor) e as logos e símbolos,
// para o editor de peças mostrar só as cores da paleta e deixar escolher qual logo vai em cada peça.
import { createContext, useContext, useEffect, useState } from "react";
import { useHub } from "@/lib/hub";
import { buscarKit, logoEmPng } from "@/lib/kit";
import { arquivoDaLogo, buscarKitMarca, ehImagem } from "@/lib/marca-kit";
import { comPapeis, type CorDaPaleta } from "@/lib/marca-paleta";
import { registrarLogos } from "@/lib/modelos";

export type LogoDaMarca = { id: string; nome: string; src: string; principal: boolean };
export type MarcaParaPecas = { paleta: CorDaPaleta[]; logos: LogoDaMarca[] };

/** No Montador da equipe: a loja cuja marca está na tela ("" = a marca de exemplo). */
export const PortalDaPeca = createContext<string | null>(null);

/** null: fora de um portal (equipe montando modelos); undefined: a marca da loja ainda carregando. */
export function useMarcaParaPecas(): MarcaParaPecas | null | undefined {
  const { portal } = useHub();
  const daTela = useContext(PortalDaPeca);
  const id = (daTela ?? portal?.id) || null;
  const [m, setM] = useState<MarcaParaPecas | null | undefined>(id ? undefined : null);
  useEffect(() => {
    if (!id) { setM(null); return; }
    setM(undefined);
    let vivo = true;
    (async () => {
      const [kit, marca] = await Promise.all([buscarKit(id), buscarKitMarca(id)]);
      const ident = kit?.identidade;
      const logos: LogoDaMarca[] = [];
      if (ident?.logo_img) logos.push({ id: "principal", nome: "Logo principal", src: ident.logo_img, principal: true });
      for (const a of marca.arquivos.filter((x) => x.tipo === "logo" && ehImagem(x.arquivo) && !x.arquivo.endsWith(".svg"))) {
        if (a.id === ident?.logo_arquivo) continue; // é a principal (já está na lista)
        try { logos.push({ id: a.id, nome: a.nome, src: await logoEmPng(await arquivoDaLogo(a)), principal: false }); } catch { /* arquivo que não abre: fica fora da escolha */ }
      }
      registrarLogos(logos);
      if (vivo) setM({ paleta: comPapeis(marca.kit.cores ?? []), logos });
    })().catch(() => { if (vivo) setM({ paleta: [], logos: [] }); });
    return () => { vivo = false; };
  }, [id]);
  return m;
}
