"use client";

// Estoque e Compras › Relatórios de estoque (mapa final, G1): a porta única do relatório de estoque.
// Fica aberta mesmo com a área de Estoque ainda com cadeado: o relatório sobe desde o começo e alimenta tudo de uma vez.
import Link from "next/link";
import { Titulo } from "@/components/Titulo";
import { RelatoriosGestao } from "@/components/RelatoriosGestao";
import { usePortal, useLojaFoco } from "@/lib/hub";
import { RELATORIOS_DA_AREA } from "@/lib/mapa-final";

export default function RelatoriosDeEstoque() {
  const { portal, lojaTravada } = usePortal();
  const [lojaFoco] = useLojaFoco();
  const loja = lojaTravada || lojaFoco;
  const lojas = lojaTravada ? [lojaTravada] : portal.lojas ?? [];
  return (
    <>
      <Titulo titulo="Relatórios de estoque" sub="O estoque da semana e o estoque por marca sobem aqui, e só aqui. O mesmo arquivo alimenta o Diagnóstico do estoque, o Guia de compras, o Início e o Plano do mês." />
      <div id="relatorios"><RelatoriosGestao portalId={portal.id} lojas={loja ? [loja] : lojas} chaves={RELATORIOS_DA_AREA.estoque} frentes={["estoque"]} titulo="Relatórios de estoque" /></div>
      <p className="ajuda"><Link className="link-loja" href="/personalizacao/etapa?n=8">Ver o que o Hub já recebeu e o que a análise fez com cada arquivo →</Link></p>
    </>
  );
}
