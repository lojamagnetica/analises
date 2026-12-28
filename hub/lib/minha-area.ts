"use client";

// Os posts da Camilla (perfil dela) usam o endereço /empresa/conteudo, o mesmo do Conteúdo da casa.
// A tela avisa por aqui que o conteúdo aberto é o da área privada, e o menu e as abas acendem "Minha área".
import { useEffect, useSyncExternalStore } from "react";

const HREF_MINHA_AREA = "/empresa/estudio";
let aberta = false;
const ouvintes = new Set<() => void>();
const mudar = (v: boolean) => { if (v !== aberta) { aberta = v; ouvintes.forEach((f) => f()); } };
const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };

/** A tela diz se o que está aberto é da área privada (sair da tela desfaz). */
export function useMarcarMinhaArea(sim: boolean) {
  useEffect(() => { mudar(sim); return () => mudar(false); }, [sim]);
}

/** O caminho que o menu e as abas devem acender. */
export function useCaminhoDoMenu(caminho: string) {
  const sim = useSyncExternalStore(assinar, () => aberta, () => false);
  return sim && caminho.startsWith("/empresa/conteudo") ? HREF_MINHA_AREA : caminho;
}
