// Datas sempre no horário de Recife (UTC−3, sem horário de verão).
export const FUSO = "America/Recife";

/** Quando é a reunião: com a hora, ou "horário a combinar" (reunião salva só com a data). */
export function quandoReuniao(r: { data: string | null | undefined; hora_a_combinar?: boolean | null }) {
  if (!r.data) return "—";
  const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  if (!r.hora_a_combinar) return maiuscula(dataHora(r.data));
  return `${maiuscula(new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, weekday: "short", day: "2-digit", month: "2-digit" }).format(new Date(r.data)).replace(".", ""))} · horário a combinar`;
}

export function dataHora(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO, weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
  }).format(new Date(iso)).replace(".", "");
}

export function dataCurta(iso: string | null | undefined) {
  if (!iso) return "—";
  // Data sem hora ("2026-10-20") é o próprio dia: não passa pelo fuso, senão vira o dia anterior.
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return dia(iso);
  return new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(iso));
}

export function haQuanto(iso: string | null | undefined) {
  if (!iso) return "nunca";
  const dias = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (dias <= 0) return "hoje";
  if (dias === 1) return "ontem";
  return `há ${dias} dias`;
}

export function diasDesde(iso: string | null | undefined) {
  if (!iso) return Infinity;
  return (Date.now() - new Date(iso).getTime()) / 86_400_000;
}

/** "2026-10-06T10:00" digitado no formulário → ISO no fuso de Recife. */
export function localParaIso(valor: string) {
  return new Date(`${valor}:00-03:00`).toISOString();
}

/** ISO → valor de <input type="datetime-local"> no fuso de Recife. */
export function isoParaLocal(iso: string) {
  const d = new Date(new Date(iso).getTime() - 3 * 3_600_000);
  return d.toISOString().slice(0, 16);
}

export function mesAtual() {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: FUSO, month: "numeric" }).format(new Date())) - 1;
}

export const moeda = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

export const MESES_ABREV = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** Data sem hora ("2026-12-28") → "28/12/2026", sem passar por fuso (senão volta um dia). */
export function dia(d: string | null | undefined) {
  if (!d) return "—";
  const [a, m, x] = d.slice(0, 10).split("-");
  return `${x}/${m}/${a}`;
}

/** Hoje no fuso de Recife, como "2026-10-23". */
export function hoje() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(new Date());
}

/** Dias de hoje até a data (negativo = já passou). */
export function diasAte(d: string | null | undefined) {
  if (!d) return Infinity;
  return Math.round((Date.parse(d.slice(0, 10)) - Date.parse(hoje())) / 86_400_000);
}
