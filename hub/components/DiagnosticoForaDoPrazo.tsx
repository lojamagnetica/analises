"use client";

// Topo do Meu dia da Camilla: o que espera a assinatura dela há 5 dias úteis ou mais (estouro de prazo), inclusive a
// parada do Diagnóstico bloqueada pela conferência. Só assinatura: o operacional é da Claudia. Some sozinho quando não há nada.
import Link from "next/link";
import { useDados } from "@/lib/hub";
import { buscarParaAprovar } from "@/lib/aprovar";

export function DiagnosticoForaDoPrazo() {
  const { dados } = useDados(async () => {
    const { itens, ativos } = await buscarParaAprovar();
    return itens.filter((i) => i.natureza === "assinatura" && i.estouro).map((i) => ({ ...i, loja: i.portal ? ativos.get(i.portal) ?? "Loja" : "Para todas" }));
  }, []);
  if (!dados?.length) return null;
  return (
    <div className="card card-borda mb" style={{ ["--c" as string]: "var(--red)" }}>
      <h3 style={{ marginTop: 0 }}>Assinatura fora do prazo · {dados.length}</h3>
      {dados.map((i) => (
        <div key={i.chave} className="linha entre" style={{ gap: 8, padding: "6px 0", borderTop: "1px solid var(--line)", flexWrap: "wrap" }}>
          <span><b>{i.loja}</b> · {i.tipo} · {i.titulo}</span>
          <Link className="btn p peq" href={i.href ?? "/equipe/aprovar"}>Abrir</Link>
        </div>
      ))}
    </div>
  );
}
