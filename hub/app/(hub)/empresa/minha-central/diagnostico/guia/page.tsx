"use client";

// O guia da reunião de diagnóstico em tela cheia. Sem `loja=1`: a versão de trabalho (falas, perguntas, notas).
// Com `loja=1`: como a loja vai ver no portal depois da liberação.
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Titulo } from "@/components/Titulo";
import { GuiaDiagnostico } from "@/components/GuiaDiagnostico";
import { Carregando, useEquipe } from "@/lib/hub";
import { buscarPreparo, pendentes, type Preparo } from "@/lib/diagnostico-preparo";

const quando = (iso?: string | null) => (iso ? new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Recife", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "—");

function Pagina() {
  const q = useSearchParams();
  const p = q.get("p") ?? "";
  const loja = q.get("loja") === "1";
  const eu = useEquipe();
  const [prep, setPrep] = useState<Preparo | null | undefined>(undefined);
  const [lidoEm, setLidoEm] = useState("");
  // Lê sempre a linha gravada da preparação no banco (sem cópia): o carimbo diz de qual gravação é o texto na tela.
  const ler = () => buscarPreparo(p).then((x) => { setPrep(x); setLidoEm(new Date().toISOString()); }).catch(() => setPrep(null));
  useEffect(() => { if (p) ler(); }, [p]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!eu || prep === undefined) return <Carregando />;
  const voltar = { href: `/empresa/minha-central/diagnostico?p=${p}`, rotulo: "Preparação do Diagnóstico" };
  if (!prep?.guia) return <><Titulo titulo="Guia da reunião" voltar={voltar} /><p className="aviso">O guia ainda não foi gerado para esta loja.</p></>;
  const falta = pendentes(prep);
  return (
    <>
      <Titulo titulo={loja ? "Como a loja vai ver" : "Guia da reunião"} sub={loja ? "Prévia do portal: sem falas, perguntas nem notas internas." : "Versão de trabalho: falas, perguntas e notas da reunião."} voltar={voltar} />
      <p className="chips">
        <Link className={`btn ${loja ? "sec" : ""}`} href={`/empresa/minha-central/diagnostico/guia?p=${p}`}>Versão de trabalho</Link>
        <Link className={`btn ${loja ? "" : "sec"}`} href={`/empresa/minha-central/diagnostico/guia?p=${p}&loja=1`}>Como a loja vê</Link>
      </p>
      <p className="mudo" data-gravado-em={prep.updated_at ?? ""}><small>Texto gravado na preparação em {quando(prep.updated_at)} · lido do banco agora, às {quando(lidoEm)}.{" "}
        <button type="button" className="link-loja" onClick={() => ler()}>Recarregar do banco</button></small></p>
      {falta > 0 && <p className="aviso">Este guia ainda tem {falta} {falta === 1 ? "ponto" : "pontos"} para conferir antes da liberação.</p>}
      <GuiaDiagnostico g={prep.guia} modo={loja ? "loja" : "trabalho"} escolhido={prep.escolha} />
    </>
  );
}

export default function GuiaPagina() {
  return <Suspense fallback={<Carregando />}><Pagina /></Suspense>;
}
