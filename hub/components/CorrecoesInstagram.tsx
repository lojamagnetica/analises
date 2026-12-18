"use client";

// As correções da Análise do perfil, liberada pela Camilla, viram tarefas da loja (combinados com prazo).
// Aparecem aqui, no Conteúdo da semana, para marcar quando fizer. A próxima análise confere o que foi feito.
import { useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useDados } from "@/lib/hub";
import { dataCurta, hoje } from "@/lib/formato";

type T = { id: string; texto: string; prazo: string | null; status: string };

export function CorrecoesInstagram({ portalId }: { portalId: string }) {
  const { dados, recarregar } = useDados(async () => {
    const { data } = await supabaseBrowser().from("loja_combinados").select("id, texto, prazo, status").eq("portal_id", portalId).eq("vinculo_origem", "analise_perfil").in("status", ["aberto", "feito"]).order("prazo");
    return (data ?? []) as T[];
  }, [portalId]);
  const [erro, setErro] = useState("");
  if (!dados?.length) return null;
  const abertas = dados.filter((t) => t.status === "aberto");
  const feito = async (t: T) => {
    setErro("");
    const { data, error } = await supabaseBrowser().from("loja_combinados").update({ status: "feito", feito_em: new Date().toISOString(), feito_por: "loja" }).eq("id", t.id).select("id");
    if (error || !data?.length) setErro("Não salvou. Tente de novo."); else recarregar();
  };
  return (
    <section className="card mb">
      <div className="linha entre" style={{ gap: 8 }}>
        <b>Correções do seu Instagram</b>
        <span className={`selo ${abertas.length ? "andamento" : "feito"}`}>{abertas.length ? `${abertas.length} para fazer` : "tudo feito"}</span>
      </div>
      <p className="ajuda" style={{ marginTop: 2 }}>Saíram da Análise do perfil. Marque quando fizer: a próxima análise confere o que mudou. <Link className="link-loja" href="/conteudo">Ver a análise</Link></p>
      <ul className="lista-tarefas">
        {dados.map((t) => (
          <li key={t.id} className={t.status === "feito" ? "feita" : ""}>
            <input type="checkbox" checked={t.status === "feito"} disabled={t.status === "feito"} onChange={() => feito(t)} aria-label={`Marcar feito: ${t.texto}`} />
            <span>{t.texto.replace(/^Instagram:\s*/, "")}</span>
            {t.status !== "feito" && t.prazo && <small className={t.prazo < hoje() ? "atrasada" : "mudo"}>até {dataCurta(t.prazo)}</small>}
          </li>
        ))}
      </ul>
      {erro && <div className="aviso mt" style={{ color: "var(--red)" }}>{erro}</div>}
    </section>
  );
}
