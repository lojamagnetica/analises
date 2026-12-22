"use client";

import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, useLojaFoco, usePortal } from "@/lib/hub";
import { hoje } from "@/lib/formato";
import { buscarPlano, metaDoPlano } from "@/lib/plano-mes";
import { Calculadora } from "./Calculadora";

export default function Metas() {
  const { pers, portal } = usePortal();
  const [loja] = useLojaFoco();
  // A meta inicial é a do Plano Mensal deste mês (fonte única); sem plano, a da Personalização.
  const { dados: plano } = useDados(async () => ({ p: await buscarPlano(portal.id, hoje().slice(0, 7)).catch(() => null) }), [portal.id, loja]);
  const n = (etapa: number, campo: string, padrao: number) => {
    const v = Number(pers.get(etapa)?.respostas?.[campo]);
    return Number.isFinite(v) && v > 0 ? v : padrao;
  };
  if (!plano) return <Carregando />;
  const metaPlano = plano.p?.dados ? metaDoPlano(plano.p.dados, loja) : null;
  return (
    <>
      <Titulo titulo="Metas e calculadora" sub="Da meta do mês para o que precisa acontecer todo dia. A meta inicial é a do seu Plano Mensal; os outros valores vêm da sua Personalização." />
      <Calculadora key={`${loja}|${metaPlano ?? ""}`}
        inicial={{
          meta: metaPlano || n(6, "meta_mensal", 60000), dias: n(6, "dias_abertos", 26), ticket: n(6, "ticket", 280),
          conversao: n(6, "conversao", 30), markup: n(4, "markup", 2.6),
        }}
      />
    </>
  );
}
