"use client";

// Topo do Meu dia: parada do Diagnóstico pronta há mais de 5 dias úteis sem decisão (prazo prometido à loja quebrado)
// ou bloqueada pela conferência. Some sozinho quando não há nada.
import Link from "next/link";
import { useDados } from "@/lib/hub";
import { buscarParaAprovar } from "@/lib/aprovar";

export function DiagnosticoForaDoPrazo() {
  const { dados } = useDados(async () => {
    const { itens, ativos } = await buscarParaAprovar();
    return itens.filter((i) => i.tipo === "Preparação do Diagnóstico" && i.atrasado).map((i) => ({ ...i, loja: ativos.get(i.portal ?? "") ?? "Loja" }));
  }, []);
  if (!dados?.length) return null;
  return (
    <div className="card card-borda mb" style={{ ["--c" as string]: "var(--red)" }}>
      <h3 style={{ marginTop: 0 }}>Diagnóstico fora do prazo · {dados.length}</h3>
      {dados.map((i) => (
        <div key={i.chave} className="linha entre" style={{ gap: 8, padding: "6px 0", borderTop: "1px solid var(--line)", flexWrap: "wrap" }}>
          <span><b>{i.loja}</b> · {i.titulo}</span>
          {i.href && <Link className="btn p peq" href={i.href}>Abrir</Link>}
        </div>
      ))}
    </div>
  );
}
