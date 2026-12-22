"use client";

// Planejador de campanha (Vendas): a loja escolhe o Dia D, quantos dias de antecipação e quanto tempo a oferta fica aberta.
// O Hub monta a régua de datas e o quadro dos dias (3 fases da antecipação) e salva como campanha em rascunho
// (loja_campanhas.planejada). A Camilla revisa e libera; aí ela vira a "Sua campanha" com o Antes e as Semanas.
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Campanha, PassoCampanha, DiaCampanha } from "@/lib/campanha";
import type { ModeloCampanha } from "@/lib/campanhas-modelo";

export const FASES = [
  { nome: "Despertar", ajuda: "Curiosidade: mostre pedaços, sem entregar tudo." },
  { nome: "Aquecer", ajuda: "A data, os motivos e os detalhes que fazem querer." },
  { nome: "Contagem", ajuda: "Urgência: lista de espera, quanto falta e como comprar." },
] as const;

/** Tipos de conteúdo de cada fase, com um exemplo do que fazer. */
export const TIPOS: { nome: string; ex: string }[][] = [
  [
    { nome: "Bastidor", ex: "Mostre a arara chegando, as cores da coleção, sem a peça inteira." },
    { nome: "Pergunta nos stories", ex: "Caixinha ou enquete que puxa o assunto da campanha." },
    { nome: "Clima da campanha", ex: "Vídeo curto com o clima, a luz e a música, sem mostrar tudo." },
  ],
  [
    { nome: "Anúncio da data", ex: "Arte ou vídeo com o nome da campanha e o Dia D." },
    { nome: "Detalhe de peça", ex: "Close de um detalhe com o benefício para a cliente (veste bem, não amassa)." },
    { nome: "Por que essa campanha", ex: "Conte em 30 segundos de onde veio a ideia." },
    { nome: "Cliente que já viu", ex: "Print ou fala de uma cliente animada com o que vem aí." },
  ],
  [
    { nome: "Lista de espera", ex: "Peça para responder QUERO e entrar na lista para comprar primeiro." },
    { nome: "Faltam poucos dias", ex: "Contagem com o que ela ganha comprando no Dia D." },
    { nome: "É amanhã: como comprar", ex: "Horário, como comprar e a mensagem da lista de transmissão." },
  ],
];
export const FORMATOS_DIA = ["Stories", "Reels", "Carrossel", "Post", "Lista de transmissão"];

export type DiaPlano = { tipo: string; ideia: string; formato: string };
export type Plano = {
  nome: string; chamada: string; diaD: string; hora: string;
  antecipacao: number; janela: number; preparo: number; fases: [number, number, number];
  quadro: Record<string, DiaPlano>;
};

const DIA = 86_400_000;
const ms = (d: string) => new Date(`${d}T12:00:00Z`).getTime();
export const somar = (d: string, n: number) => new Date(ms(d) + n * DIA).toISOString().slice(0, 10);
export const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
export const diaDaSemana = (d: string) => SEMANA[new Date(ms(d)).getUTCDay()];

/** Divisão sugerida da antecipação nas 3 fases (a do meio é a maior). */
export function sugestaoFases(n: number): [number, number, number] {
  if (n <= 3) return [1, 1, 1];
  const a = Math.max(1, Math.round(n * 0.3)), c = Math.max(1, Math.round(n * 0.3));
  return [a, n - a - c, c];
}

/** Os dias da antecipação (do primeiro até a véspera do Dia D), com a fase de cada um. */
export function diasDaAntecipacao(p: Plano) {
  const ini = somar(p.diaD, -p.antecipacao);
  const lista: { data: string; n: number; fase: 0 | 1 | 2 }[] = [];
  for (let i = 0; i < p.antecipacao; i++) {
    const fase = (i < p.fases[0] ? 0 : i < p.fases[0] + p.fases[1] ? 1 : 2) as 0 | 1 | 2;
    lista.push({ data: somar(ini, i), n: i + 1, fase });
  }
  return lista;
}

/** O tipo sugerido para um dia: gira pelos tipos da fase; a véspera é sempre "É amanhã: como comprar". */
export function tipoSugerido(p: Plano, i: number, fase: 0 | 1 | 2) {
  if (i === p.antecipacao - 1) return "É amanhã: como comprar";
  const antes = fase === 0 ? 0 : fase === 1 ? p.fases[0] : p.fases[0] + p.fases[1];
  const tipos = TIPOS[fase].filter((t) => t.nome !== "É amanhã: como comprar");
  return tipos[(i - antes) % tipos.length].nome;
}

/** O dia do quadro: o que a loja escreveu ou a sugestão. */
export function diaDoQuadro(p: Plano, data: string, i: number, fase: 0 | 1 | 2): DiaPlano {
  return p.quadro[data] ?? { tipo: tipoSugerido(p, i, fase), ideia: "", formato: fase === 2 ? "Stories" : i % 2 ? "Reels" : "Stories" };
}

export const fimDaOferta = (p: Plano) => somar(p.diaD, Math.max(1, p.janela) - 1);
export const diaPronto = (p: Plano) => somar(p.diaD, -p.antecipacao - p.preparo);

/** A régua: as datas que importam, em ordem. */
export function regua(p: Plano) {
  const fim = fimDaOferta(p);
  const r: { data: string; o_que: string; obs: string; principal?: boolean }[] = [
    { data: diaPronto(p), o_que: "Tudo pronto", obs: "Peças separadas, fotos, mensagens e a lista de clientes." },
    { data: somar(p.diaD, -p.antecipacao), o_que: "Começa a antecipação", obs: `${p.antecipacao} dias de conteúdo até o Dia D.` },
    { data: p.diaD, o_que: `Dia D: ${p.nome || "a campanha"} abre`, obs: p.hora ? `Abre às ${p.hora}.` : "Combine o horário de abertura.", principal: true },
  ];
  if (fim !== p.diaD) r.push({ data: fim, o_que: "Último dia da oferta", obs: "Avise quem ainda não comprou." });
  r.push({ data: somar(fim, 1), o_que: "Pós-venda", obs: "Em até 24 horas, agradeça quem comprou, sem oferecer nada." });
  return r;
}

/** Pontos de atenção da régua. */
export function avisos(p: Plano, hoje: string) {
  const a: string[] = [];
  if (!p.diaD) return a;
  if (somar(p.diaD, -p.antecipacao) < hoje) a.push("A antecipação já devia ter começado: diminua os dias ou mude o Dia D.");
  else if (diaPronto(p) < hoje) a.push("O dia de deixar tudo pronto já passou: comece hoje.");
  if (diaDaSemana(p.diaD) === "dom") a.push("O Dia D cai num domingo: confira se a loja abre.");
  if (p.antecipacao < 3) a.push("Antecipação de menos de 3 dias quase não aquece a cliente.");
  return a;
}

/** Transforma o plano na campanha do Hub: o Antes (tudo pronto e cada dia da antecipação) e os destaques do Dia D e do fim. */
export function paraCampanha(p: Plano): { preparo: string; inicio: string; fim: string; antes: PassoCampanha[]; dias: Record<string, DiaCampanha> } {
  const antes: PassoCampanha[] = [
    { id: "pronto", titulo: "Deixar tudo pronto", texto: "Peças separadas, fotos, mensagens e a lista de clientes.", ate: diaPronto(p) },
    ...diasDaAntecipacao(p).map((d, i) => {
      const x = diaDoQuadro(p, d.data, i, d.fase);
      return { id: `a-${d.data}`, titulo: `Dia ${d.n} · ${x.tipo}`, texto: [x.ideia, x.formato].filter(Boolean).join(" · "), ate: d.data, link: "/conteudo/semana", botao: "Abrir o conteúdo" };
    }),
  ];
  const fim = fimDaOferta(p);
  const dias: Record<string, DiaCampanha> = {
    [p.diaD]: { destaque: `Dia D: ${p.nome} abre${p.hora ? ` às ${p.hora}` : ""}.${p.chamada ? ` ${p.chamada}` : ""}` },
  };
  if (fim !== p.diaD) dias[fim] = { destaque: "Último dia da oferta: avise as clientes que ainda não compraram." };
  // Pós-venda (5ª fase do ciclo): em até 24 horas, agradecer quem comprou, sem oferecer nada.
  dias[somar(fim, 1)] = { destaque: "Pós-venda: em até 24 horas, agradeça quem comprou, sem oferecer nada." };
  return { preparo: diaPronto(p), inicio: p.diaD, fim, antes, dias };
}

/** Campanha-modelo do varejo já montada no ciclo de 15 dias: Despertar 5 · Aquecer 5 · Contagem 4 · Dia D (e o pós-venda). */
export function planoDoModelo(m: ModeloCampanha, ano: number): Plano {
  return { nome: m.nome, chamada: m.ideia, diaD: m.diaD(ano), hora: "", antecipacao: 14, janela: m.janela, preparo: 3, fases: [5, 5, 4], quadro: {} };
}

export function planoVazio(diaD: string, nome = ""): Plano {
  return { nome, chamada: "", diaD, hora: "", antecipacao: 7, janela: 7, preparo: 3, fases: sugestaoFases(7), quadro: {} };
}

const sb = () => supabaseBrowser();

export type Planejada = Campanha & { plano: Partial<Plano> };
export async function buscarPlanejadas(portalId: string) {
  const { data, error } = await sb().rpc("campanhas_planejadas", { p_portal: portalId });
  if (error) throw new Error(error.message);
  return (data ?? []) as Planejada[];
}
export async function salvarPlanejada(portalId: string, id: string | null, p: Plano) {
  const c = paraCampanha(p);
  const { data, error } = await sb().rpc("campanha_planejar", {
    p_portal: portalId, p_id: id, p_nome: p.nome, p_chamada: p.chamada, p_preparo: c.preparo, p_inicio: c.inicio, p_fim: c.fim,
    p_antes: c.antes, p_dias: c.dias, p_plano: p,
  });
  if (error) throw new Error(error.message);
  return data as string;
}
export async function excluirPlanejada(id: string) {
  const { error } = await sb().rpc("campanha_planejada_excluir", { p_id: id });
  if (error) throw new Error(error.message);
}
