"use client";

// Mapa de fontes da loja (equipe, na ativação): de onde vem o número de cada frente. O Hub espera e cobra só o que está aqui.
import { useState } from "react";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { AJUDA_ESTADO, FRENTES, NOME_ESTADO, buscarFontes, salvarFonte, type EstadoFonte, type Frente } from "@/lib/fontes";

const ESTADOS: EstadoFonte[] = ["automatico", "parcial", "manual", "sem_fonte", "nao_se_aplica"];

export function MapaDeFontes({ portalId }: { portalId: string }) {
  const { nome } = useEquipe();
  const { dados, recarregar } = useDados(() => buscarFontes(portalId), [portalId]);
  const [erro, setErro] = useState(""); const [ok, setOk] = useState("");
  if (!dados) return <Carregando />;
  const salvar = async (frente: Frente, estado: EstadoFonte, alternativa?: string | null) => {
    setErro(""); setOk("");
    try { await salvarFonte(portalId, { frente, estado, alternativa: alternativa ?? dados[frente].alternativa }, (nome ?? "").split(" ")[0] || "Equipe"); setOk("Mapa de fontes salvo."); recarregar(); }
    catch (e) { setErro((e as Error).message); }
  };
  return (
    <div className="mapa-fontes">
      <p className="ajuda" style={{ marginTop: 0 }}>Para cada frente, de onde vem o número nesta loja. O Hub espera e cobra só o que estiver aqui. Sem registro, ele deduz pelo que a loja já mandou (marcado como "deduzido").</p>
      {FRENTES.map((f) => {
        const atual = dados[f.id];
        return (
          <div key={f.id} className="mapa-fonte">
            <div className="linha entre" style={{ gap: 8 }}>
              <b>{f.nome}</b>
              {!atual.registrado && <small className="mudo">deduzido</small>}
            </div>
            <small className="mudo">Relatório: {f.relatorio}</small>
            <div className="chips" style={{ marginTop: 8 }}>
              {ESTADOS.map((e) => (
                <button key={e} type="button" title={AJUDA_ESTADO[e]} className={`chip${atual.registrado && atual.estado === e ? " escolhido" : ""}`}
                  onClick={() => salvar(f.id, e, e === "parcial" ? (atual.alternativa || f.alternativa) : atual.alternativa)}>{NOME_ESTADO[e]}</button>
              ))}
            </div>
            {atual.registrado && atual.estado === "parcial" && (
              <input className="mt" defaultValue={atual.alternativa ?? f.alternativa} placeholder="De onde vem o número" onBlur={(ev) => ev.target.value !== (atual.alternativa ?? "") && salvar(f.id, "parcial", ev.target.value)} />
            )}
            {atual.registrado && atual.estado === "manual" && f.manual !== "—" && <small className="mudo">A loja dá por semana: {f.manual}.</small>}
            {atual.registrado && atual.estado === "sem_fonte" && <small className="mudo">Caminho de ativação: {f.ativar}</small>}
          </div>
        );
      })}
      {ok && <div className="aviso ok mt">{ok}</div>}
      {erro && <div className="aviso mt" style={{ color: "var(--red)" }}>{erro}</div>}
    </div>
  );
}
