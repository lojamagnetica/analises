"use client";

// Atalhos do uso diário na tela inicial da equipe (Meu dia): tudo o que cada uma usa todo dia, a um toque, com o número
// do que está esperando. Camilla: liberações e decisões, conversas, lojas, combinados. Claudia: solicitações, conversas,
// suporte, lojas, cobranças do dia e o Fale com a Camilla. Fixo no desenho da tela (não depende de menu).
import Link from "next/link";
import { Icone } from "@/components/Icone";
import { useDados } from "@/lib/hub";
import { hoje } from "@/lib/formato";
import { supabaseBrowser } from "@/lib/supabase/client";
import { buscarParaAprovar, meusCompromissos, paraRevisar, preparosDaClaudia } from "@/lib/aprovar";
import { buscarLiberacoes } from "@/lib/liberacoes";

type Atalho = { href: string; rotulo: string; icone: string; n?: number | null; alerta?: string | null };

async function contar() {
  const sb = supabaseBrowser();
  const conta = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;
  const [dem, conversas, lojas, comb] = await Promise.all([
    sb.from("demandas").select("dono, tipo, prazo, status, sugestao").neq("status", "feita").limit(3000),
    conta(sb.from("equipe_conversas").select("id", { count: "exact", head: true }).eq("status", "aberta")),
    conta(sb.from("portais").select("id", { count: "exact", head: true }).eq("ativo", true).eq("cs_acompanha", true)),
    sb.from("loja_combinados").select("quem, prazo").eq("status", "aberto").limit(3000),
  ]);
  // A fila de montagem da Claudia (Placar e campanhas em rascunho, reuniões de gestão a validar): conta à parte.
  const [ciclos, camps] = await Promise.all([
    conta(sb.from("loja_ciclo").select("portal_id", { count: "exact", head: true }).eq("liberado", false)),
    conta(sb.from("loja_campanhas").select("id", { count: "exact", head: true }).eq("status", "rascunho")),
  ]);
  // O lote "sugerido encerrar" não conta como pendência (fica na lista dele, contado à parte).
  const d = ((dem.data ?? []) as { dono: string; tipo: string; prazo: string | null; sugestao: { encerrar?: boolean } | null }[]).filter((x) => !x.sugestao?.encerrar);
  const c = (comb.data ?? []) as { quem: string; prazo: string | null }[];
  const venc = (x: { prazo: string | null }) => !!x.prazo && x.prazo < hoje();
  return {
    claudia: d.filter((x) => x.dono === "claudia"), triagem: d.filter((x) => x.dono === "a_definir").length,
    camilla: d.filter((x) => x.dono === "camilla"), suporte: d.filter((x) => x.dono === "claudia" && (x.tipo === "suporte" || x.tipo === "acesso")),
    conversas, lojas, combLoja: c.filter((x) => x.quem === "loja"), combTodos: c, venc, montagem: ciclos + camps,
  };
}

export function AtalhosEquipe({ camilla, cobrancas }: { camilla: boolean; cobrancas: number | null }) {
  const { dados: n } = useDados(contar, []);
  // A fila de liberações só conta para quem libera (a busca é maior).
  // Revisar (assinatura) e compromissos (tarefa dela) são dois números, nunca somados.
  const { dados: fila } = useDados(async () => {
    const { itens } = await buscarParaAprovar();
    // A Claudia: a preparação do Diagnóstico que é montagem entra no número do Liberar (a mesma lista da página).
    if (!camilla) return { preparos: preparosDaClaudia(itens).length } as { preparos: number; revisar?: number; estouros?: number; compromissos?: number; atrasados?: number; liberadas?: number };
    const comp = meusCompromissos(itens);
    const lib = await buscarLiberacoes(7).catch(() => []);
    return {
      preparos: 0, revisar: paraRevisar(itens).length, estouros: paraRevisar(itens).filter((i) => i.estouro).length,
      compromissos: comp.length, atrasados: comp.filter((i) => i.atrasado).length, liberadas: lib.filter((l) => !l.recolhido_em).length,
    };
  }, [camilla]);
  const vencidas = (l?: { prazo: string | null }[]) => (n && l ? l.filter(n.venc).length : 0);
  const atalhos: Atalho[] = camilla ? [
    { href: "/equipe/aprovar", rotulo: "Revisar e liberar", icone: "check", n: fila?.revisar, alerta: fila?.estouros ? `${fila.estouros} fora do prazo` : null },
    { href: "/equipe/aprovar?aba=compromissos", rotulo: "Meus compromissos", icone: "note", n: fila?.compromissos, alerta: fila?.atrasados ? `${fila.atrasados} atrasado${fila.atrasados > 1 ? "s" : ""}` : null },
    { href: "/empresa/solicitacoes?ver=camilla", rotulo: "Decisões", icone: "target", n: n?.camilla.length, alerta: vencidas(n?.camilla) ? `${vencidas(n?.camilla)} vencida${vencidas(n?.camilla) > 1 ? "s" : ""}` : null },
    { href: "/equipe/conversas", rotulo: "Conversas da equipe", icone: "chat", n: n?.conversas },
    { href: "/equipe/lojas", rotulo: "Lojas", icone: "users", n: n?.lojas },
    { href: "/empresa/combinados?quem=loja", rotulo: "Combinados das lojas", icone: "users", n: n?.combLoja.length, alerta: vencidas(n?.combLoja) ? `${vencidas(n?.combLoja)} vencido${vencidas(n?.combLoja) > 1 ? "s" : ""}` : null },
    // Ver depois, não aprovar antes: o que a Claudia liberou pela trilha de montagem nos últimos 7 dias.
    { href: "/equipe/liberado", rotulo: "Liberações da equipe", icone: "refresh", n: fila?.liberadas },
  ] : [
    { href: "/equipe/liberar", rotulo: "Liberar (montagem)", icone: "check", n: n && fila ? n.montagem + fila.preparos : undefined },
    { href: "/empresa/solicitacoes?ver=minhas", rotulo: "Solicitações", icone: "inbox", n: n?.claudia.length, alerta: vencidas(n?.claudia) ? `${vencidas(n?.claudia)} vencida${vencidas(n?.claudia) > 1 ? "s" : ""}` : n?.triagem ? `${n.triagem} a definir` : null },
    { href: "/equipe/conversas", rotulo: "Conversas da equipe", icone: "chat", n: n?.conversas },
    { href: "/empresa/solicitacoes?ver=minhas&tipo=suporte,acesso", rotulo: "Suporte e acesso", icone: "key", n: n?.suporte.length, alerta: vencidas(n?.suporte) ? `${vencidas(n?.suporte)} vencido${vencidas(n?.suporte) > 1 ? "s" : ""}` : null },
    { href: "/equipe/lojas", rotulo: "Lojas", icone: "users", n: n?.lojas },
    { href: "#demandas", rotulo: "Cobranças do dia", icone: "bolt", n: cobrancas },
    { href: "/equipe/duvidas", rotulo: "Fale com a Camilla", icone: "help" },
  ];
  return (
    <div className="mb">
      <div className="secao">Uso diário</div>
      <div className="atalhos atalhos-equipe">
        {atalhos.map((a) => (
          <Link key={a.href} href={a.href} className={`atalho${a.alerta ? " novo" : ""}`}>
            <span className="quadrado"><Icone nome={a.icone} /></span>
            {a.rotulo}
            {a.n != null && <b className="atalho-n">{a.n}</b>}
            {a.alerta && <small className="novidade" style={{ color: "var(--red)" }}>{a.alerta}</small>}
          </Link>
        ))}
      </div>
    </div>
  );
}
