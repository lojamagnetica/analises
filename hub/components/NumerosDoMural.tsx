"use client";

// O topo do Mural nasce do caixa e do plano (número nunca é digitado): venda de ontem e do mês × meta (a mesma conta
// do Resultado), o ritmo, a campanha da semana e o foco. O que a loja escreve à mão continua abaixo, como recado.
import { supabaseBrowser } from "@/lib/supabase/client";
import { useDados } from "@/lib/hub";
import { hoje, moeda } from "@/lib/formato";
import { numerosDeVenda } from "@/lib/frentes";
import { campanhaAtivada, campanhaNoFoco, statusCampanha } from "@/lib/acoes-mes";

export function NumerosDoMural({ portalId, loja }: { portalId: string; loja?: string }) {
  const { dados: d } = useDados(async () => {
    const hj = hoje();
    const [v, camp, ficha] = await Promise.all([
      numerosDeVenda(portalId, loja || undefined),
      // A campanha em foco pelo status único (a mesma do Início), da loja marcada (ou das lojas juntas).
      supabaseBrowser().from("loja_campanhas").select("nome, chamada, preparo_desde, inicio, fim, status, loja").eq("portal_id", portalId).gte("fim", hj).order("inicio"),
      supabaseBrowser().from("fichas").select("foco_curto").eq("portal_id", portalId).maybeSingle(),
    ]);
    type C = { nome: string; chamada: string | null; preparo_desde: string; inicio: string; fim: string; status: string; loja: string | null };
    const noFoco = ((camp.data ?? []) as C[]).filter((c) => campanhaNoFoco(c, campanhaAtivada(c), hj));
    const c = (loja ? noFoco.find((x) => x.loja === loja) : undefined) ?? noFoco.find((x) => !x.loja) ?? (loja ? null : noFoco[0]) ?? null;
    return { v, campanha: c ? { ...c, st: statusCampanha(c, true, hj) } : null, foco: (ficha.data?.foco_curto as string | null) ?? null };
  }, [portalId, loja]);
  if (!d) return null;
  const vm = d.v.vm;
  return (
    <section className="mural-numeros mb">
      <div className="linha entre" style={{ gap: 8 }}>
        <b>Os números de hoje</b>
        <small className="mudo">{d.v.origem && d.v.origem !== "Fechamento de caixa" ? `venda: ${d.v.origem}` : "vêm do caixa e do plano, não se digitam"}</small>
      </div>
      {!d.v.temVenda ? (
        <p className="mudo" style={{ margin: "6px 0 0" }}>Assim que o caixa do dia for lançado no Fechamento, a venda e a meta aparecem aqui sozinhas.</p>
      ) : (
        <div className="mural-numeros-grade">
          <div><small>Ontem</small><b>{vm.ontem != null ? moeda(vm.ontem) : "sem caixa"}</b></div>
          <div><small>No mês</small><b>{moeda(vm.vendido)}</b>{vm.meta ? <small>{Math.round((vm.pct ?? 0) * 100)}% de {moeda(vm.meta)}</small> : <small>sem meta no plano</small>}</div>
          {vm.meta ? <div><small>{vm.noRitmo ? "No ritmo da meta" : "Para bater a meta"}</small><b>{vm.noRitmo ? "Segue assim" : `${moeda(vm.porDia ?? 0)}/dia`}</b><small>{vm.falta ? `faltam ${moeda(vm.falta)}` : "meta batida"}</small></div> : null}
        </div>
      )}
      {(d.campanha || d.foco) && (
        <div className="mural-numeros-rodape">
          {d.campanha && <span><small>Campanha da semana</small> {d.campanha.nome} <span className={`selo ${d.campanha.st.classe}`} data-status-campanha>{d.campanha.st.texto}</span></span>}
          {d.foco && <span><small>Foco</small> {d.foco}</span>}
        </div>
      )}
    </section>
  );
}
