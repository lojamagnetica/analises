// Campanha da loja a partir de um modelo com cenário (Ações do Mês): conta pura, testada em campanha-cenario-calculo.test.ts.
// Tudo no modelo é contado a partir do dia principal (a abertura); a loja só escolhe a data de abertura dela e tudo anda junto
// (ex.: Plano B do Cenário A, abrir em 15/01 em vez de 08/01, soma 7 dias a todas as datas).

export type DiaModelo = {
  id: string; acao_id: string; ordem: number; dia: number; tipo: "post" | "destaque" | "semana" | "marco";
  semana: number | null; hora: string | null; formato: string | null; objetivo: string | null; tema: string | null;
  fazer: string | null; roteiro: string | null; legenda: string | null; modelo: string | null; meta_pct: number | null;
};
type AcaoBase = { id: string; titulo: string; resumo: string | null; data_acao: string; inicio: string; fim: string; cenario?: string | null };
type EtapaBase = { id: string; ordem: number; quando: string; dias: number | null; titulo: string; tarefas: string[] };
type MaterialBase = { id: string; ordem: number; tipo: string; titulo: string; texto: string };

const DIA = 86_400_000;
const ms = (d: string) => Date.parse(`${d.slice(0, 10)}T12:00:00Z`);
export const somar = (d: string, n: number) => new Date(ms(d) + n * DIA).toISOString().slice(0, 10);
export const diasEntre = (a: string, b: string) => Math.round((ms(b) - ms(a)) / DIA);
const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** Regra de linguagem da Camilla: peça de verão em campanha é última peça, última chance, seleção final; nunca "sobrou". */
export const temSobra = (t: string | null | undefined) => /\bsobr(ou|aram|as)\b|o que sobra/i.test(t ?? "");

/** Troca {loja}, {whatsapp} pelo que o Hub sabe da loja (o resto, como {seu_nome}, a loja completa no post). */
export const trocar = (t: string | null | undefined, trocas: Record<string, string>) =>
  Object.entries(trocas).reduce((s, [k, v]) => s.split(k).join(v), t ?? "");
const trocarCampos = trocar;

/** {d+N} vira "DD/MM", {s+N} vira "SEXTA, DD/MM" (roteiro) e {w+N} vira "sexta, DD/MM" (legenda e mensagem),
 *  contando N dias a partir da abertura (igual a campanha_datas no banco). */
const SEMANA = ["DOMINGO", "SEGUNDA", "TERÇA", "QUARTA", "QUINTA", "SEXTA", "SÁBADO"];
export const datasNoTexto = (t: string, abertura: string) => t.replace(/\{([dsw])([+-]?\d+)\}/g, (_, k: string, n: string) => {
  const d = somar(abertura, Number(n));
  const nome = SEMANA[new Date(ms(d)).getUTCDay()];
  return (k === "s" ? `${nome}, ` : k === "w" ? `${nome.toLowerCase()}, ` : "") + dm(d);
});

/** As datas da campanha da loja e o que vai para a "Sua campanha" (o Antes, os destaques do dia e da semana, as
 *  conferências e os materiais). Os posts e as conferências viram dado só quando a campanha é liberada (no banco). */
export function montarCampanha(a: AcaoBase, etapas: EtapaBase[], dias: DiaModelo[], materiais: MaterialBase[], abertura: string, trocasDaLoja: Record<string, string>) {
  const trocar = (t: string | null | undefined, tr: Record<string, string>) => datasNoTexto(trocarCampos(t, tr), abertura);
  const trocas = trocasDaLoja;
  const delta = diasEntre(a.data_acao, abertura);
  const data = (rel: number) => somar(a.data_acao, rel + delta);
  const inicio = abertura;
  const fim = somar(a.fim, delta);
  const preparo = [somar(a.inicio, delta), ...dias.map((d) => data(d.dia)), ...etapas.filter((e) => e.dias != null).map((e) => data(e.dias!))].sort()[0];
  // O Antes: as etapas que acontecem antes da abertura (preparo e antecipação).
  const antes = etapas.filter((e) => e.dias == null || e.dias < 0).sort((x, y) => (x.dias ?? -999) - (y.dias ?? -999) || x.ordem - y.ordem).map((e) => ({
    id: `etapa-${e.id}`, titulo: trocar(e.titulo, trocas),
    texto: e.tarefas.map((t) => `- ${trocar(t, trocas)}`).join("\n") || undefined,
    ate: e.dias != null ? dm(data(e.dias)) : e.quando,
  }));
  // Os dias da campanha: o resumo do dia, o foco de cada semana (semana-N) e as conferências de segunda.
  const porDia: Record<string, { destaque?: string }> = {};
  const juntar = (chave: string, texto: string) => { porDia[chave] = { destaque: porDia[chave]?.destaque ? `${porDia[chave].destaque}\n\n${texto}` : texto }; };
  for (const d of [...dias].sort((x, y) => x.dia - y.dia || x.ordem - y.ordem)) {
    if (d.tipo === "semana" && d.semana != null) juntar(`semana-${d.semana}`, trocar([d.tema, d.fazer].filter(Boolean).join("\n"), trocas));
    if (d.tipo === "destaque") juntar(data(d.dia), trocar([d.tema, d.fazer].filter(Boolean).join("\n"), trocas));
    if (d.tipo === "marco") juntar(data(d.dia), trocar(`Conferência${d.meta_pct != null ? ` (${d.meta_pct}% da meta da campanha)` : ""}: ${[d.tema, d.fazer].filter(Boolean).join(" · ")}`, trocas));
  }
  return {
    nome: trocar(a.titulo, trocas), chamada: trocar(a.resumo, trocas), preparo_desde: preparo < inicio ? preparo : inicio, inicio, fim,
    antes, dias: porDia,
    materiais: [...materiais].sort((x, y) => x.ordem - y.ordem).map((m) => ({ id: `mat-${m.id}`, titulo: trocar(m.titulo, trocas), texto: trocar(m.texto, trocas), tipo: m.tipo })),
    posts: dias.filter((d) => d.tipo === "post").length,
    conferencias: dias.filter((d) => d.tipo === "marco").map((d) => ({ data: data(d.dia), pct: d.meta_pct })),
  };
}

/** Os textos do modelo que ferem a regra de linguagem (onde está e o trecho), para a equipe corrigir antes de usar. */
export function textosComSobra(etapas: EtapaBase[], dias: DiaModelo[], materiais: MaterialBase[], a?: { titulo: string; resumo: string | null; oferta?: string | null }) {
  const achados: string[] = [];
  if (a && [a.titulo, a.resumo, a.oferta].some(temSobra)) achados.push("Dados da ação");
  for (const e of etapas) if ([e.titulo, ...e.tarefas].some(temSobra)) achados.push(`Etapa: ${e.titulo}`);
  for (const d of dias) if ([d.tema, d.fazer, d.roteiro, d.legenda].some(temSobra)) achados.push(`Dia ${d.dia}: ${d.tema ?? d.tipo}`);
  for (const m of materiais) if ([m.titulo, m.texto].some(temSobra)) achados.push(`Material: ${m.titulo}`);
  return achados;
}

/** Campanhas da mesma loja que vendem ao mesmo tempo (outra campanha no ar = a Camilla decide, nada é trocado sozinho).
 *  Compara só o período de venda (início ao fim): preparar janeiro enquanto a campanha de dezembro termina não é conflito. */
export function conflitos<C extends { id: string; nome: string; preparo_desde: string | null; inicio: string; fim: string; acao_id?: string | null; loja?: string | null; status: string }>(
  campanhas: C[], de: string, ate: string, acaoId: string, loja = "") {
  return campanhas.filter((c) => c.acao_id !== acaoId && c.inicio <= ate && c.fim >= de
    && (!loja || !c.loja || c.loja === loja));
}
