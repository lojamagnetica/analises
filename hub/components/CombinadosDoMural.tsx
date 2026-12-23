"use client";

// Mural da loja (G2c, L9): os combinados da semana com o time, na parede. Fonte única: a própria linha do combinado
// (loja_combinados). Só vai para a parede o que a dona ou a gestora marcou (no_mural); o combinado só da dona com a
// Camilla nunca aparece para o time. A semana é de hoje até sábado (no domingo, a semana que começa).
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useDados } from "@/lib/hub";
import { hoje } from "@/lib/formato";
import { avisar } from "@/components/Confirmar";

type C = { id: string; texto: string; prazo: string | null; status: string; no_mural: boolean };
const dia = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export function sabadoDaSemana(h: string) { const dow = new Date(`${h}T12:00:00Z`).getUTCDay(); return dia(h, dow === 0 ? 6 : 6 - dow); }

export function CombinadosDoMural({ portalId, pode }: { portalId: string; pode: boolean }) {
  const h = hoje(), ate = sabadoDaSemana(h);
  const { dados, recarregar } = useDados(async () => ((await supabaseBrowser().from("loja_combinados").select("id, texto, prazo, status, no_mural")
    .eq("portal_id", portalId).eq("quem", "loja").eq("status", "aberto").gte("prazo", h).lte("prazo", ate).order("prazo")).data ?? []) as C[], [portalId, h]);
  const [ocupado, setOcupado] = useState("");
  if (!dados) return null;
  const naParede = dados.filter((c) => c.no_mural);
  const marcar = async (c: C, sim: boolean) => {
    setOcupado(c.id);
    const { error } = await supabaseBrowser().rpc("combinado_no_mural", { p_id: c.id, p_sim: sim });
    setOcupado("");
    if (error) avisar(error.message); else recarregar();
  };
  const ddmm = (d: string | null) => (d ? `${d.slice(8)}/${d.slice(5, 7)}` : "");
  return (
    <section className="card mb" data-combinados-do-mural>
      <b>Combinados desta semana</b> <small className="mudo">· com o time, até {ddmm(ate)}</small>
      {naParede.length ? (
        <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
          {naParede.map((c) => <li key={c.id}>{c.texto}{c.prazo ? <small className="mudo"> · até {ddmm(c.prazo)}</small> : null}</li>)}
        </ul>
      ) : <p className="mudo" style={{ margin: "6px 0 0" }}>Nenhum combinado com o time na parede esta semana.</p>}
      {pode && dados.length > 0 && (
        <details className="mt mu-edita">
          <summary style={{ cursor: "pointer", fontSize: "var(--fs-apoio)" }}>Escolher o que vai para a parede (só você vê)</summary>
          <p className="ajuda" style={{ margin: "6px 0" }}>Os combinados da loja que vencem esta semana. Ponha na parede só os que são com o time; o que é só seu com a Camilla fica fora.</p>
          {dados.map((c) => (
            <div key={c.id} className="linha entre" style={{ gap: 8, marginTop: 4, flexWrap: "wrap" }}>
              <span style={{ fontSize: "var(--fs-apoio)" }}>{c.texto} <small className="mudo">· até {ddmm(c.prazo)}</small></span>
              <button type="button" className={`btn ${c.no_mural ? "s" : "p"} peq`} disabled={ocupado === c.id} onClick={() => marcar(c, !c.no_mural)}>
                {c.no_mural ? "Tirar da parede" : "Pôr na parede do time"}
              </button>
            </div>
          ))}
        </details>
      )}
    </section>
  );
}
