import { dataCurta } from "@/lib/formato";
import { PRAZO_DIAGNOSTICO, dadosCompletos, prazoDiagnostico, type Entrada } from "@/lib/entrada";

export type Estado = "feito" | "aberto" | "fechado";
export type PassoGuia = { titulo: string; href: string; estado: Estado; nota: string };

/** A jornada real da loja, lida do mesmo Entrada dos cadeados. */
export function primeirosPassos(e: Entrada | null, persFaltam: number): PassoGuia[] {
  const livre = !e || e.livre;
  const video = livre || e.video;
  const enviado = !!e && dadosCompletos(e);
  const diag = livre || e.diagnostico;
  const estado = (feito: boolean, aberto: boolean): Estado => (feito ? "feito" : aberto ? "aberto" : "fechado");
  return [
    { titulo: "Assistir ao vídeo de boas-vindas", href: "/comece", estado: estado(!!e?.video, true), nota: "Explica como a mentoria funciona." },
    {
      titulo: "Preencher os Dados da loja", href: "/personalizacao", estado: estado(!!e?.loja, video),
      nota: video ? (e?.loja ? "Todas as etapas respondidas." : `Falta${persFaltam > 1 ? "m" : ""} ${persFaltam} etapa${persFaltam > 1 ? "s" : ""}.`) : "Abre quando você assistir ao vídeo.",
    },
    {
      titulo: "Cadastrar a sua equipe", href: "/personalizacao/etapa?n=5", estado: estado(!!e?.equipe, video),
      nota: video ? (e?.equipe ? `${e.pessoas} pessoa${e.pessoas > 1 ? "s" : ""} no time.` : "Na etapa Time de vendas, com o teste de perfil.") : "Abre quando você assistir ao vídeo.",
    },
    {
      titulo: "Receber o seu Diagnóstico", href: "/painel", estado: estado(!!e?.diagnostico, false),
      nota: e?.diagnostico ? `Liberado em ${dataCurta(e.diagnosticoEm)}.`
        : enviado && e?.dadosEm ? `A equipe está montando. Fica pronto até ${dataCurta(prazoDiagnostico(e.dadosEm))}.`
        : `Fica pronto na quarta-feira depois de ${PRAZO_DIAGNOSTICO} dias úteis do seu envio completo.`,
    },
    {
      titulo: "Seguir o Plano de Ação e usar as ferramentas", href: "/plano", estado: estado(false, diag),
      nota: diag ? "O Plano, Vendas, Clientes, Pessoas e Conteúdo já estão abertos." : "Abre junto com o Diagnóstico.",
    },
  ];
}

/** O passo de agora: o primeiro que falta fazer. Loja com a entrada concluída pela equipe vai direto ao Plano de Ação. */
export function passoDeAgora(e: Entrada | null, persFaltam: number): PassoGuia {
  const passos = primeirosPassos(e, persFaltam);
  if (!e || e.livre || e.concluida) return { ...passos[4], estado: "aberto", nota: "As tarefas do mês da sua loja, uma por vez." };
  return passos.find((p) => p.estado !== "feito") ?? passos[4];
}
