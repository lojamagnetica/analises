// Escala do mês do mural e a conferência das regras da jornada (vale para todas as lojas).
// Regras da transição do fim da escala 6x1 (PEC 221/2019), as mesmas da ferramenta "Escala sem susto" da Camilla:
// hoje 44h e 1 folga por semana; a partir de 16/12/2026, 42h e 2 folgas; a partir de 16/12/2027, 40h e 2 folgas.
// Sem banco aqui (dá para testar). A convenção coletiva da categoria pode ter regras próprias: é orientação.
import { feriadoNacional } from "./feriados.ts";

/** Os códigos de cada dia, sempre escritos na folha: T trabalha, F folga, FE feriado, FS férias. Tocar no dia passa para o próximo. */
export const ESCALA = [
  // Cores da paleta do Hub (trava de cor, 18/12/2026), fixas porque a escala vai impressa no papel.
  { c: "T", nome: "Trabalha", cor: "#DCC9B8", letra: "#1C100C" },
  { c: "F", nome: "Folga", cor: "#D9481A", letra: "#FFF8F3" },
  { c: "FE", nome: "Feriado", cor: "#5A0F0F", letra: "#FFF8F3" },
  { c: "FS", nome: "Férias", cor: "#1C100C", letra: "#FFF8F3" },
];
/** O código gravado, com o nome antigo de férias ("FÉ") convertido. */
const gravado = (c: string | undefined) => (c === "FÉ" ? "FS" : c ?? "");
/** O que o dia é quando ninguém marcou: loja fechada é folga; feriado nacional é feriado; o resto, trabalho. */
export const codigoPadrao = (e: Pick<EscalaMes, "abreDomingo" | "fecha">, d: string) =>
  lojaFechada(e, new Date(`${d}T12:00:00Z`).getUTCDay()) ? "F" : feriadoNacional(d) ? "FE" : "T";
/** O código do dia da pessoa (o marcado ou o padrão). */
export const codigoDoDia = (e: Pick<EscalaMes, "abreDomingo" | "fecha">, p: Pick<PessoaEscala, "dias">, d: string) => gravado(p.dias[d.slice(8)]) || codigoPadrao(e, d);
/** Tocar no dia: passa para o próximo código e só grava o que for diferente do padrão. */
export function trocarCodigo(e: Pick<EscalaMes, "abreDomingo" | "fecha">, p: Pick<PessoaEscala, "dias">, d: string): Record<string, string> {
  const ordem = ESCALA.map((x) => x.c);
  const prox = ordem[(ordem.indexOf(codigoDoDia(e, p, d)) + 1) % ordem.length];
  const dias = { ...p.dias };
  if (prox === codigoPadrao(e, d)) delete dias[d.slice(8)]; else dias[d.slice(8)] = prox;
  return dias;
}

/** `almoco` em minutos (1h a 2h pela CLT); `almocoDe` é a hora em que o almoço começa (ex.: "12:00"). */
export type Horario = { entrada: string; saida: string; almoco: number; almocoDe?: string };
/** O horário da pessoa no mês; `sabado` quando o sábado tem outro horário (ex.: a loja fecha mais cedo). */
export type PessoaEscala = Horario & { dias: Record<string, string>; sabado?: Horario };
/** `fecha`: os dias da semana em que a loja fica fechada (0 = domingo, 1 = segunda...), além do domingo quando não abre. */
/** `fora`: quem do time a loja tirou da escala do mês; `extras`: quem a loja incluiu à mão (sem cadastro no time). */
/** `almocoLoja`: a loja fecha no almoço (vale para todo o time, no lugar do almoço de cada pessoa). */
export type EscalaMes = { abreDomingo: boolean; fecha?: number[]; pessoas: Record<string, PessoaEscala>; fora?: string[]; extras?: string[]; almocoLoja?: { de: string; minutos: number } | null };
/** O horário da pessoa com o almoço que vale: o da loja, quando ela fecha no almoço; senão, o dela. */
export function comAlmocoDaLoja(e: Pick<EscalaMes, "almocoLoja">, p: PessoaEscala): PessoaEscala {
  const l = e.almocoLoja;
  if (!l) return p;
  const al = { almoco: l.minutos, almocoDe: l.de };
  return { ...p, ...al, ...(p.sabado ? { sabado: { ...p.sabado, ...al } } : {}) };
}
/** "12:00" + 60 min → "13:00". */
export const somarHora = (h: string, minutos: number) => { const t = min(h) + minutos; return `${String(Math.floor(t / 60) % 24).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; };
/** Dona, dono e sócios não entram na escala (dá para incluir à mão, se a loja quiser). */
export const ehDona = (funcao: string | null | undefined) => /\b(dona|dono|s[óo]ci[ao]|propriet[áa]ri[ao])\b/i.test(funcao ?? "");
/** Quem entra na escala do mês: o time (menos quem saiu) e quem a loja incluiu. */
export const pessoasDaEscala = (time: string[], e: Pick<EscalaMes, "fora" | "extras">) =>
  [...time, ...(e.extras ?? []).filter((n) => !time.includes(n))].filter((n) => !(e.fora ?? []).includes(n));
/** A loja fica fechada nesse dia da semana? */
export const lojaFechada = (e: Pick<EscalaMes, "abreDomingo" | "fecha">, diaDaSemana: number) => (diaDaSemana === 0 && !e.abreDomingo) || !!e.fecha?.includes(diaDaSemana);
/** O horário da pessoa naquele dia da semana. */
export const horarioDoDia = (p: PessoaEscala, diaDaSemana: number): Horario => (diaDaSemana === 6 && p.sabado ? p.sabado : p);
export const pessoaVazia = (): PessoaEscala => ({ entrada: "09:00", saida: "18:00", almoco: 60, almocoDe: "12:00", dias: {} });

/** As fases da lei: a partir da segunda-feira depois de cada data, vale a regra nova. */
export const FASES = [
  { desde: "2026-12-16", horas: 42, folgas: 2, nome: "Fase 1 (42h)" },
  { desde: "2027-12-16", horas: 40, folgas: 2, nome: "Fase 2 (40h)" },
];
/** A regra da semana que começa na segunda `seg`. */
export function regraDaSemana(seg: string) {
  let r = { horas: 44, folgas: 1, nome: "Regra de hoje (44h)" };
  for (const f of FASES) if (seg > f.desde) r = f;
  return r;
}

function min(h: string) { const [a, b] = (h || "0:0").split(":").map(Number); return (a || 0) * 60 + (b || 0); }
/** Horas trabalhadas num dia inteiro, sem o almoço. */
export const horasDoDia = (p: Horario) => Math.max(0, (min(p.saida) - min(p.entrada) - (Number(p.almoco) || 0)) / 60);
const fmtH = (h: number) => (Number.isInteger(h) ? `${h}h` : `${h.toFixed(1).replace(".", ",")}h`);

export type Alerta = { pessoa: string; regra: string; texto: string; erro: boolean };

/** Os dias do mês ("AAAA-MM" → "AAAA-MM-DD"). */
export function diasDoMes(mes: string) {
  const [a, m] = mes.split("-").map(Number);
  const n = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => `${mes}-${String(i + 1).padStart(2, "0")}`);
}
const diaSemana = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay();

/** As horas de cada semana inteira do mês (segunda a domingo) e o teto da regra daquela semana. */
export function horasDasSemanas(mes: string, e: EscalaMes, p0: PessoaEscala) {
  const p = comAlmocoDaLoja(e, p0);
  const dias = diasDoMes(mes);
  return dias.filter((d) => diaSemana(d) === 1).map((seg) => dias.slice(dias.indexOf(seg), dias.indexOf(seg) + 7)).filter((s) => s.length === 7)
    .map((s) => {
      const trab = s.filter((d) => codigoDoDia(e, p, d) === "T");
      return { seg: s[0], sabados: trab.filter((d) => diaSemana(d) === 6).length, horas: trab.reduce((t, d) => t + horasDoDia(horarioDoDia(p, diaSemana(d))), 0), dias: trab.length, teto: regraDaSemana(s[0]).horas, folgas: regraDaSemana(s[0]).folgas };
    });
}

/** Confere a escala do mês, regra por regra. As regras da semana valem para as semanas inteiras (segunda a domingo) do mês. */
export function conferirEscala(mes: string, e: EscalaMes): Alerta[] {
  const dias = diasDoMes(mes);
  const out: Alerta[] = [];
  for (const [nome, p0] of Object.entries(e.pessoas)) {
    const p = comAlmocoDaLoja(e, p0);
    const primeiro = nome.split(" ")[0];
    const add = (regra: string, texto: string, erro = true) => out.push({ pessoa: nome, regra, texto, erro });
    // O que cada dia é para a pessoa: horas trabalhadas (0 = folga, loja fechada ou férias).
    const codigo = (d: string) => codigoDoDia(e, p, d);
    const horas = (d: string) => (codigo(d) === "T" ? horasDoDia(horarioDoDia(p, diaSemana(d))) : 0);
    // O horário de todo dia e o do sábado (quando é outro): limite do dia, almoço e descanso.
    for (const [qual, x] of [["por dia", p], ["no sábado", p.sabado]] as const) {
      if (!x || (qual === "no sábado" && lojaFechada(e, 6))) continue;
      const h = horasDoDia(x);
      if (h > 10) add("Até 8h por dia", `${primeiro} fica ${fmtH(h)} ${qual}. Nem com acordo de compensação passa de 10h.`);
      else if (h > 8) add("Até 8h por dia", `${primeiro} fica ${fmtH(h)} ${qual}. Acima de 8h só com acordo de compensação (até 10h).`, false);
      if (h > 6 && (Number(x.almoco) || 0) < 60) add("Almoço", `${primeiro} trabalha mais de 6h ${qual} e o almoço tem ${x.almoco || 0} minutos. O mínimo é 1 hora.`);
      if ((Number(x.almoco) || 0) > 120) add("Almoço", `${primeiro} tem ${fmtH((Number(x.almoco) || 0) / 60)} de almoço ${qual}. Acima de 2h só com acordo escrito ou convenção coletiva.`, false);
      const descanso = 24 - (min(x.saida) - min(x.entrada)) / 60;
      if (descanso < 11) add("11h de descanso", `${primeiro} sai às ${x.saida} e volta às ${x.entrada}: só ${fmtH(descanso)} de descanso entre um dia e outro. O mínimo é 11h.`);
    }
    // Semanas inteiras do mês: horas e folgas.
    for (const seg of dias.filter((d) => diaSemana(d) === 1)) {
      const semana = dias.slice(dias.indexOf(seg), dias.indexOf(seg) + 7);
      if (semana.length < 7) continue;
      if (semana.every((d) => codigo(d) === "FS")) continue;
      const r = regraDaSemana(seg);
      const tot = semana.reduce((s, d) => s + horas(d), 0);
      const folgas = semana.filter((d) => horas(d) === 0).length;
      const quando = `semana de ${seg.slice(8)}/${seg.slice(5, 7)}`;
      if (tot > r.horas + 0.01) add(`Até ${r.horas}h por semana`, `${primeiro} soma ${fmtH(tot)} na ${quando}. O teto é ${r.horas}h.`);
      if (folgas < r.folgas) add(`${r.folgas} folga${r.folgas > 1 ? "s" : ""} por semana`, `${primeiro} tem ${folgas} folga${folgas === 1 ? "" : "s"} na ${quando}. Precisa de ${r.folgas}.`);
    }
    // 7 dias seguidos sem folga.
    let seguidos = 0;
    for (const d of dias) { seguidos = horas(d) > 0 ? seguidos + 1 : 0; if (seguidos === 7) { add("Folga antes do 7º dia", `${primeiro} chega ao 7º dia seguido de trabalho em ${d.slice(8)}/${d.slice(5, 7)}. A folga tem de vir antes.`); break; } }
    // Domingo de folga pelo menos a cada 3 semanas (comércio).
    if (e.abreDomingo) {
      const doms = dias.filter((d) => diaSemana(d) === 0);
      for (let i = 0; i + 3 <= doms.length; i++) if (doms.slice(i, i + 3).every((d) => horas(d) > 0)) { add("Domingo de folga", `${primeiro} trabalha 3 domingos seguidos (${doms.slice(i, i + 3).map((d) => d.slice(8)).join(", ")}). No comércio, folga 1 domingo a cada 3 semanas.`); break; }
    }
    // Feriado trabalhado: só com a convenção coletiva.
    const fer = dias.filter((d) => feriadoNacional(d) && horas(d) > 0);
    if (fer.length) add("Feriado", `${primeiro} está trabalhando no feriado ${fer.map((d) => `${d.slice(8)}/${d.slice(5, 7)} (${feriadoNacional(d)})`).join(", ")}. Só abra se a convenção coletiva autorizar.`, false);
  }
  return out;
}

/** O aviso da regra do mês: quando a fase muda dentro do mês, avisa. */
export function avisoDoMes(mes: string) {
  const f = FASES.find((x) => x.desde.slice(0, 7) === mes);
  if (f) return `A partir de ${f.desde.slice(8)}/${f.desde.slice(5, 7)} muda a regra (fim da escala 6x1): até ${f.horas}h por semana e ${f.folgas} folgas. As semanas a partir da segunda seguinte já são conferidas na regra nova.`;
  const r = regraDaSemana(`${mes}-01`);
  return r.horas === 44 ? "Regra de hoje: até 44h por semana e 1 folga. A partir de 16/12/2026, 42h e 2 folgas." : `Regra deste mês: até ${r.horas}h por semana e ${r.folgas} folgas.`;
}
