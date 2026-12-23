"use client";

import { confirmar, perguntar } from "@/components/Confirmar";
import { useState } from "react";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { dataHora } from "@/lib/formato";
import { exibirLoja } from "@/lib/nome-loja";
import { supabaseBrowser } from "@/lib/supabase/client";
import { buscarLiberacoes, NOME_OPERACIONAL, recolherLiberacao, type TipoOperacional } from "@/lib/liberacoes";

/** Liberações da equipe: tudo o que a trilha de montagem liberou (o quê, em qual loja, quando, por quem), com Recolher.
 *  Não conta em nenhum "para revisar": é para ver depois, não para aprovar antes. */
export default function Liberado() {
  const { aprova } = useEquipe();
  const [erro, setErro] = useState("");
  const [quem, setQuem] = useState("");
  const { dados, recarregar } = useDados(async () => {
    const [lista, { data: portais }] = await Promise.all([buscarLiberacoes(30), supabaseBrowser().from("portais").select("id, loja")]);
    return { lista, lojas: new Map((portais ?? []).map((p) => [p.id as string, p.loja as string])) };
  }, []);
  if (!dados) return <Carregando />;
  // Quem liberou de verdade (o registro guarda a pessoa), com filtro por pessoa.
  const pessoas = [...new Set(dados.lista.map((l) => l.liberado_por_nome ?? "equipe"))].sort();
  const lista = quem ? dados.lista.filter((l) => (l.liberado_por_nome ?? "equipe") === quem) : dados.lista;
  const ativas = lista.filter((l) => !l.recolhido_em).length;

  return (
    <>
      <Titulo titulo="Liberações da equipe" sub="O que saiu pela trilha de montagem nos últimos 30 dias, com o checklist completo conferido pelo Hub e o nome de quem liberou. Recolher volta para rascunho (nada é apagado) e a loja deixa de ver." />
      {pessoas.length > 0 && (
        <div className="chips mb" data-filtro-quem>
          <button type="button" className={`chip${!quem ? " escolhido" : ""}`} onClick={() => setQuem("")}>Todas as pessoas</button>
          {pessoas.map((p) => <button key={p} type="button" className={`chip${quem === p ? " escolhido" : ""}`} onClick={() => setQuem(p)}>Liberado por {p}</button>)}
        </div>
      )}
      <p className="ajuda mb">{ativas} no ar · {lista.length - ativas} {lista.length - ativas === 1 ? "recolhido" : "recolhidos"}.</p>
      {erro && <div className="aviso mb">{erro}</div>}
      {!lista.length && <div className="card mudo">Nada liberado pela trilha de montagem nos últimos 30 dias{quem ? ` por ${quem}` : ""}.</div>}
      {lista.length > 0 && (
        <div className="card">
          {lista.map((l) => (
            <div key={l.id} className="linha entre" style={{ padding: "8px 0", borderTop: "1px solid var(--line)", gap: 8, flexWrap: "wrap" }}>
              <span>
                <span className="selo espera" style={{ marginRight: 8 }}>{l.tipo === "area" ? "Área" : NOME_OPERACIONAL[l.tipo as TipoOperacional] ?? l.tipo}</span>
                <b>{exibirLoja(dados.lojas.get(l.portal_id ?? "") ?? "Loja")}</b> · {l.titulo}
                <small className="mudo"> · {dataHora(l.liberado_em)} · </small><small data-liberado-por>liberado por <b>{l.liberado_por_nome ?? "equipe"}</b></small>
                {l.recolhido_em && <small className="mudo"> · recolhido {dataHora(l.recolhido_em)}{l.motivo_recolher ? ` (${l.motivo_recolher})` : ""}</small>}
              </span>
              {aprova && !l.recolhido_em && (
                <button type="button" className="btn s peq" onClick={async () => {
                  if (!(await confirmar(`Recolher "${l.titulo}"? Volta para rascunho e a loja deixa de ver.`))) return;
                  const motivo = await perguntar("Quer deixar o motivo para a Claudia? (pode ficar em branco)");
                  setErro("");
                  try { await recolherLiberacao(l.id, motivo || undefined); recarregar(); } catch (e) { setErro((e as Error).message); }
                }}>Recolher</button>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
