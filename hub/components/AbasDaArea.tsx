"use client";

// Abas da área (mapa final, G1): no topo de cada página de uma área com mais de uma página, as abas dela.
// Lê a mesma lista do menu lateral (listaDoMenu): nenhuma cópia de nome, endereço, cadeado ou esconder.
import Link from "next/link";
import { Icone } from "@/components/Icone";
import type { Grupo } from "@/components/Menu";

/** A área do mapa e a aba desta página: o endereço exato primeiro; senão, o item de endereço mais longo que contém a página. */
export function abaDaPagina(lista: Grupo[], caminho: string) {
  const areas = lista.filter((g) => g.area);
  for (const g of areas) for (const i of g.itens) if (i.href.split(/[?#]/)[0] === caminho) return { g, i };
  let melhor: { g: Grupo; i: Grupo["itens"][number]; n: number } | null = null;
  for (const g of areas) for (const i of g.itens) {
    const h = i.href.split(/[?#]/)[0];
    if (h !== "/" && caminho.startsWith(h + "/") && (!melhor || h.length > melhor.n)) melhor = { g, i, n: h.length };
  }
  return melhor ? { g: melhor.g, i: melhor.i } : null;
}

export function AbasDaArea({ lista, caminho, trancado }: { lista: Grupo[]; caminho: string; trancado: (href: string, area?: string) => boolean }) {
  const achou = abaDaPagina(lista, caminho);
  if (!achou || achou.g.itens.length < 2) return null;
  const { g, i: atual } = achou;
  return (
    <nav className="abas-area" aria-label={`Abas de ${g.rotulo}`}>
      <small className="abas-area-nome">{g.rotulo}</small>
      <div className="chips">
        {g.itens.map((i) => (
          <Link key={i.href} href={i.href} className={`chip${i.href === atual.href ? " escolhido" : ""}`} aria-current={i.href === atual.href ? "page" : undefined}>
            {i.rotulo}{trancado(i.href.split(/[?#]/)[0], i.area) ? <Icone nome="lock" className="tranca" /> : null}
          </Link>
        ))}
      </div>
    </nav>
  );
}
