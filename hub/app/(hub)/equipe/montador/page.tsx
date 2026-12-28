"use client";

// Montador da equipe: a mesma tela das lojas (components/MontadorDaLoja), só com permissões a mais: ver o rascunho, ajustar
// e salvar no modelo, aprovar, tirar das lojas e excluir. A marca é a de exemplo ou a de uma loja, só para ver como fica.
import { useEffect, useMemo, useState } from "react";
import { TelaDoMontador } from "@/components/MontadorDaLoja";
import { Carregando, useDados, type Portal } from "@/lib/hub";
import { PortalDaPeca } from "@/lib/marca-pecas";
import { exibirLoja } from "@/lib/nome-loja";
import { supabaseBrowser } from "@/lib/supabase/client";

type Loja = Pick<Portal, "id" | "loja" | "segmento" | "segmentos" | "segmento_capa">;
const EXEMPLO: Loja = { id: "", loja: "Sua loja", segmento: null, segmentos: ["feminino"], segmento_capa: "feminino" } as Loja;

export default function MontadorDaEquipe() {
  const [id, setId] = useState("");
  // Link direto para uma loja: /equipe/montador?loja=<portal>.
  useEffect(() => { setId(new URLSearchParams(location.search).get("loja") ?? ""); }, []);
  const { dados } = useDados(async () => {
    const { data, error } = await supabaseBrowser().from("portais").select("id, loja, segmento, segmentos, segmento_capa").eq("ativo", true).order("loja");
    if (error) throw new Error(error.message);
    return (data ?? []) as Loja[];
  }, []);
  const portal = useMemo(() => dados?.find((l) => l.id === id) ?? EXEMPLO, [dados, id]);
  if (!dados) return <Carregando />;
  return (
    <PortalDaPeca.Provider value={portal.id}>
      <TelaDoMontador key={portal.id} portal={portal} loja="" equipe gestao doCadastro={null} postId={null} escolherMarca={
        <label className="linha" style={{ gap: 8 }}><span className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>Ver com a marca de</span>
          <select value={id} onChange={(e) => setId(e.target.value)} style={{ width: "auto" }}>
            <option value="">Marca de exemplo</option>
            {dados.map((l) => <option key={l.id} value={l.id}>{exibirLoja(l.loja)}</option>)}
          </select></label>
      } />
    </PortalDaPeca.Provider>
  );
}
