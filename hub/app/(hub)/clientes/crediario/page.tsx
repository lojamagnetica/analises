"use client";

// Clientes › Crediário e relatórios (mapa final, G1): a porta única do crediário da semana, do contas a receber,
// das vendas por cliente e da base de clientes, com a leitura do crediário. Fica aberta mesmo com Clientes com cadeado.
import Link from "next/link";
import { Titulo } from "@/components/Titulo";
import { RelatoriosGestao } from "@/components/RelatoriosGestao";
import { RelatoriosDaBase } from "@/components/RelatoriosDaBase";
import { FrenteCrediario } from "@/components/FrenteCrediario";
import { usePortal, useLojaFoco } from "@/lib/hub";
import { RELATORIOS_DA_AREA } from "@/lib/mapa-final";

export default function CrediarioERelatorios() {
  const { portal, lojaTravada, nome } = usePortal();
  const [lojaFoco] = useLojaFoco();
  const loja = lojaTravada || lojaFoco;
  const lojas = lojaTravada ? [lojaTravada] : portal.lojas ?? [];
  return (
    <>
      <Titulo titulo="Crediário e relatórios" sub="Quem deve, quanto e o que está vencido, e os relatórios de clientes do sistema. Cada relatório sobe aqui, e só aqui." />
      {portal.venda_diaria && <p className="aviso ok"><Link className="link-loja" href="/gestao/crediario">Lançar e cobrar o crediário da loja →</Link></p>}
      <FrenteCrediario portalId={portal.id} />
      <div className="mt" id="relatorios"><RelatoriosGestao portalId={portal.id} lojas={loja ? [loja] : lojas} chaves={RELATORIOS_DA_AREA.clientes} frentes={["crediario", "clientes"]} titulo="Relatórios de clientes e crediário" /></div>
      <div className="mt"><RelatoriosDaBase portalId={portal.id} nome={nome} loja={portal.loja} aoMudar={() => undefined} chaves={RELATORIOS_DA_AREA.clientes} outros={false} /></div>
    </>
  );
}
