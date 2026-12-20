"use client";

// Visão por loja (equipe): o estado de cada área do portal desta loja (liberações, dez/2026), com o que falta e de quem.
// Enquanto a Camilla não aprova o relatório de estados, nenhuma loja tem estado gravado e o portal segue pelo "Liberar tudo".
import { useState } from "react";
import { confirmar } from "@/components/Confirmar";
import { useDados, useEquipe, useHub } from "@/lib/hub";
import { buscarFontes, FRENTES } from "@/lib/fontes";
import { AREAS_PORTAL, buscarEstadosDaLoja, estadoNoPortal, FRENTE_DA_AREA, liberarArea, tirarCadeado } from "@/lib/liberacoes";
import { supabaseBrowser } from "@/lib/supabase/client";

const SELO: Record<string, string> = { liberada: "feito", em_montagem: "andamento", nao_montada: "espera", nao_se_aplica: "espera" };

export function EstadosDasAreas({ portalId }: { portalId: string }) {
  const { monta } = useEquipe();
  const { abrirPortal } = useHub();
  const [erro, setErro] = useState("");
  const { dados, recarregar } = useDados(async () => {
    const [estados, fontes, p] = await Promise.all([buscarEstadosDaLoja(portalId), buscarFontes(portalId).catch(() => null),
      supabaseBrowser().from("portais").select("menu_trancado").eq("id", portalId).maybeSingle()]);
    if (p.error) throw new Error(p.error.message);
    return { estados, fontes, trancados: ((p.data?.menu_trancado ?? []) as string[]) };
  }, [portalId]);
  if (!dados) return null;
  if (!dados.estados.length) return (
    <div className="card mudo">Estado das áreas: ainda não gravado para esta loja (o relatório das 27 lojas espera a aprovação da Camilla). Hoje vale o &quot;Liberar tudo&quot; da Entrada da loja.</div>
  );
  const nome = (a: string) => AREAS_PORTAL.find((x) => x.id === a)?.nome ?? a;
  // Área cuja fonte está "sem fonte" não é liberada: mostra o caminho de ativação.
  const semFonte = (area: string) => (FRENTE_DA_AREA[area] ?? []).filter((f) => dados.fontes?.[f]?.estado === "sem_fonte").map((f) => FRENTES.find((x) => x.id === f)?.ativar ?? f);
  return (
    <div className="card">
      <h3 style={{ marginTop: 0 }}>Estado das áreas</h3>
      {erro && <div className="aviso mb">{erro}</div>}
      {dados.estados.map((e) => {
        // A mesma regra do portal: com cadeado, a área está fechada para a loja (nunca "Liberada" na ficha).
        const vale = estadoNoPortal(e, dados.trancados);
        const aberta = e.estado === "em_montagem" || e.estado === "nao_montada";
        const fonte = aberta ? semFonte(e.area) : [];
        return (
          <div key={e.area} data-area={e.area} className="linha entre" style={{ padding: "6px 0", borderTop: "1px solid var(--line)", gap: 8, flexWrap: "wrap" }}>
            <span>
              <b>{nome(e.area)}</b>
              {e.falta ? <small className="mudo"> · falta: {e.falta} ({e.falta_de === "loja" ? "passo da loja, ela vê o cartão" : "da equipe, a loja não vê"})</small> : null}
              {fonte.length > 0 && <small className="mudo"> · sem fonte: {fonte.join(" ")}</small>}
            </span>
            <span className="linha" style={{ gap: 6 }}>
              <span className={`selo ${vale.cadeado ? "alerta" : SELO[e.estado] ?? "espera"}`}>{vale.rotulo}</span>
              {monta && vale.cadeado && e.estado === "liberada" && (
                <button type="button" className="btn s peq" onClick={async () => {
                  if (!(await confirmar(`Tirar o cadeado de ${nome(e.area)}? A loja passa a ver a área aberta.`, "Sim, tirar o cadeado"))) return;
                  setErro("");
                  try { await tirarCadeado(portalId, e.area); recarregar(); } catch (x) { setErro((x as Error).message); }
                }}>Tirar o cadeado</button>
              )}
              {/* O Plano Mensal só abre pelo checklist do plano do mês, nunca pelo botão geral. */}
              {monta && aberta && e.area === "plano_mensal" && <button type="button" className="btn s peq" onClick={() => abrirPortal(portalId, "/plano-mensal")}>Abrir o checklist do plano</button>}
              {monta && aberta && !fonte.length && e.area !== "plano_mensal" && (
                <button type="button" className="btn s peq" onClick={async () => {
                  if (!(await confirmar(`Liberar a área ${nome(e.area)}? A loja passa a ver, e a Camilla vê no resumo dela.`))) return;
                  setErro("");
                  try { await liberarArea(portalId, e.area); recarregar(); } catch (x) { setErro((x as Error).message); }
                }}>Liberar a área</button>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}
