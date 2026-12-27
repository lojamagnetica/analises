"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { avisar } from "@/components/Confirmar";
import { Icone } from "@/components/Icone";
import { Introducao } from "@/components/calendario2027/Introducao";
import { Material } from "@/components/calendario2027/Material";
import { Mes } from "@/components/calendario2027/Mes";
import { BarraDoRascunho, useVerRascunho } from "@/components/calendario2027/Rascunho";
import { Pagina, SemAcesso } from "@/components/calendario2027/Pagina";
import { ROTA, abertoNaVisao, buscarModulo, marcarEtapa, quandoAbre, salvarResposta, type DadosDoModulo } from "@/lib/calendario2027";
import { hoje } from "@/lib/formato";
import { Carregando, useDados, useHub } from "@/lib/hub";

export type PropsModulo = {
  d: DadosDoModulo; respostas: Record<string, string>; feitas: string[]; equipe: boolean;
  /** Sem participante (a equipe sem portal aberto): só leitura. */
  salvar?: (campo: string, valor: string) => Promise<void>;
  marcar?: (etapa: string, feita: boolean) => void;
  recarregar: () => void;
};

function Conteudo({ d, recarregar }: { d: DadosDoModulo; recarregar: () => void }) {
  const hub = useHub();
  const [respostas, setRespostas] = useState(d.respostas);
  const [feitas, setFeitas] = useState(d.feitas);
  const m = d.modulo!, p = d.participante;
  const props: PropsModulo = {
    d, respostas, feitas, equipe: hub.equipe && !hub.comoLoja, recarregar,
    salvar: p ? async (campo, valor) => { await salvarResposta(p, m.id, campo, valor); setRespostas((r) => ({ ...r, [campo]: valor })); } : undefined,
    marcar: p ? (etapa, feita) => {
      setFeitas((f) => (feita ? [...f.filter((x) => x !== etapa), etapa] : f.filter((x) => x !== etapa)));
      marcarEtapa(p, m.id, etapa, feita).catch(() => { setFeitas((f) => (feita ? f.filter((x) => x !== etapa) : [...f, etapa])); avisar("Não salvou. Tente de novo."); });
    } : undefined,
  };
  return m.id === 0 ? <Introducao {...props} /> : m.id > 12 ? <Material {...props} /> : <Mes {...props} />;
}

function Modulo() {
  const n = Number(useSearchParams().get("n") ?? 0);
  const hub = useHub();
  const ver = useVerRascunho();
  const { dados: d, recarregar } = useDados(() => buscarModulo(Number.isInteger(n) ? n : 0, hub.portal?.id ?? null, ver.rascunho), [n, hub.portal?.id, ver.rascunho]);
  if (!d) return <Carregando />;
  if (d.acesso === "nenhum") return <SemAcesso e={d} />;
  const barra = d.temRascunho && <BarraDoRascunho ver={ver} modulos={[n]} recarregar={recarregar} />;
  const comoLoja = hub.equipe && hub.comoLoja;
  const fechado = comoLoja && !!d.modulo && !abertoNaVisao(d.modulo, hub.comprador, hoje());
  if (!d.modulo || !d.conteudo || fechado) return (
    <Pagina voltar>
      {barra}
      <section className="c27-cartao c27-fechado">
        <Icone nome="lock" tamanho={34} />
        <h1>{d.modulo?.titulo ?? "Este módulo"}</h1>
        <p>{quandoAbre(d.modulo, comoLoja ? (hub.comprador ? "comprador" : "mentorado") : d.acesso, hoje())}.</p>
        <Link className="c27-btn" href={ROTA}>Ver os módulos</Link>
      </section>
    </Pagina>
  );
  return <Pagina voltar>{barra}<Conteudo key={`${n}-${d.participante}-${d.rascunho}`} d={d} recarregar={recarregar} /></Pagina>;
}

export default function PaginaModulo() {
  return <Suspense fallback={<Carregando />}><Modulo /></Suspense>;
}
