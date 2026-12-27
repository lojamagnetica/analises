// Avisos e datas (Conteúdo da loja): a gaveta de posts utilitários. Horários, contratação, datas e avisos.
// Não é tarefa nem pauta: a loja abre quando precisa, escolhe o modelo pela capa, confere o que veio
// preenchido e baixa a arte. Os modelos são os designs da equipe (modelos_design com categoria) e,
// em Datas, também os modelos de data comemorativa do Montador (modelos_datas).
import { BASE } from "@/lib/config";
import { datasMoveis } from "@/lib/calendario-varejo";
import { lojaFechada, type EscalaMes } from "@/lib/escala";
import type { Identidade } from "@/lib/montador";
import type { Valores, Campo } from "@/lib/modelos";
import { luz } from "@/lib/marca-paleta";

export const CATEGORIAS = [
  { id: "horarios", nome: "Horários", icone: "cal", ajuda: "Horário de funcionamento, horário especial, feriado e domingo." },
  { id: "contratacao", nome: "Contratação", icone: "users", ajuda: "Estamos contratando, com as variações de vaga." },
  { id: "datas", nome: "Datas comemorativas", icone: "gift", ajuda: "Dia das Mães, Dia do Cliente e as outras datas do ano." },
  { id: "avisos", nome: "Avisos", icone: "note", ajuda: "Novo endereço, novo WhatsApp, fechamento temporário e retorno de férias." },
] as const;
export type Categoria = (typeof CATEGORIAS)[number]["id"];
export const ehCategoria = (c: unknown): c is Categoria => CATEGORIAS.some((x) => x.id === c);

/** Cores neutras da paleta do Hub, para a loja que ainda não salvou o Kit da marca. */
export const CORES_HUB = { fundo: "#FFFDFB", apoio: "#F5EEE7", destaque: "#D9481A", texto: "#1C100C" };

/** O que o Hub já sabe da loja e entra sozinho no modelo. */
export type DadosLoja = { loja: string; cidade: string; whatsapp: string; horarios: string; horariosDaEscala: boolean };

const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const hora = (t: string) => { const [h, m] = t.split(":").map(Number); return Number.isFinite(h) ? (m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`) : ""; };
const minutos = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + (m || 0); };
/** Arredonda para a meia hora: quem entra às 08:06 não muda o horário da loja (8h). */
const meiaHora = (min: number, paraCima: boolean) => { const r = paraCima ? Math.ceil(min / 30) * 30 : Math.floor(min / 30) * 30; return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, "0")}`; };

/** O horário da loja tirado da escala do mês (Mural): abre com quem entra primeiro e fecha com quem sai por último,
 *  dia a dia da semana, juntando os dias seguidos com o mesmo horário. Ex.: "Segunda a sexta · 8h às 18h". */
export function horariosDaEscala(e: EscalaMes | null | undefined): string | null {
  const pessoas = Object.values(e?.pessoas ?? {}).filter((p) => p?.entrada && p?.saida);
  if (!e || !pessoas.length) return null;
  const doDia = (wd: number) => {
    if (lojaFechada(e, wd)) return "fechado";
    const h = pessoas.map((p) => (wd === 6 && p.sabado?.entrada ? p.sabado : p));
    const abre = meiaHora(Math.min(...h.map((x) => minutos(x.entrada))), false);
    const fecha = meiaHora(Math.max(...h.map((x) => minutos(x.saida))), true);
    return `${hora(abre)} às ${hora(fecha)}`;
  };
  // Segunda a domingo, nessa ordem.
  const ordem = [1, 2, 3, 4, 5, 6, 0];
  const grupos: { de: number; ate: number; txt: string }[] = [];
  for (const wd of ordem) {
    const txt = doDia(wd);
    const ult = grupos[grupos.length - 1];
    if (ult && ult.txt === txt && ult.ate !== 0) ult.ate = wd; else grupos.push({ de: wd, ate: wd, txt });
  }
  return grupos.map((g) => {
    const nome = g.de === g.ate ? DIAS[g.de] : `${DIAS[g.de]} a ${DIAS[g.ate].toLowerCase()}`;
    return `${nome} · ${g.txt === "fechado" ? "fechado" : g.txt}`;
  }).join("\n");
}

/** A escala mais recente do Mural (a do mês atual ou a última que a loja montou). */
export function escalaMaisRecente(escala: Record<string, EscalaMes> | undefined, hoje = new Date()): EscalaMes | null {
  const meses = Object.keys(escala ?? {}).sort();
  if (!meses.length) return null;
  const atual = hoje.toISOString().slice(0, 7);
  const ate = meses.filter((m) => m <= atual);
  return escala![(ate.length ? ate[ate.length - 1] : meses[0])] ?? null;
}

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
/** Datas fixas do ano (mês 1 a 12, dia). As móveis vêm do calendário do varejo. */
const FIXAS: Record<string, [number, number]> = {
  "dia da mulher": [3, 8], "dia do consumidor": [3, 15], "dia dos namorados": [6, 12], "dia do cliente": [9, 15],
  "dia das criancas": [10, 12], "natal": [12, 25], "ano novo": [1, 1], "dia da amizade": [7, 20], "dia dos avos": [7, 26],
};
const sem = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
/** A próxima vez que a data acontece (hoje conta), em "AAAA-MM-DD", ou null se o Hub não conhece a data. */
export function proximaData(nome: string, hoje = new Date()): string | null {
  const n = sem(nome);
  const hojeIso = new Date(hoje.getTime() - 3 * 3600e3).toISOString().slice(0, 10); // America/Recife
  for (const ano of [Number(hojeIso.slice(0, 4)), Number(hojeIso.slice(0, 4)) + 1]) {
    const fixa = Object.entries(FIXAS).find(([k]) => n.includes(k))?.[1];
    const d = fixa ? `${ano}-${String(fixa[0]).padStart(2, "0")}-${String(fixa[1]).padStart(2, "0")}` : datasMoveis(ano).find((x) => sem(x.titulo) === n || n.includes(sem(x.titulo)))?.data;
    if (!d) return null;
    if (d >= hojeIso) return d;
  }
  return null;
}
/** "9 de maio". */
export const dataPorExtenso = (iso: string) => `${Number(iso.slice(8, 10))} de ${MESES[Number(iso.slice(5, 7)) - 1]}`;

const RE_EXTENSO = new RegExp(`\\b\\d{1,2} de (${MESES.join("|")})\\b`, "gi");
/** Troca a data escrita no modelo ("9 de maio", "de 03 a 09/05") pela data certa da próxima vez que ela acontece. */
export function comDataCerta(texto: string, nomeDaData: string, hoje = new Date()): string {
  const d = proximaData(nomeDaData, hoje);
  if (!d || !texto) return texto;
  const fim = new Date(`${d}T12:00:00Z`), ini = new Date(fim); ini.setUTCDate(ini.getUTCDate() - 6);
  const dm = (x: Date) => `${String(x.getUTCDate()).padStart(2, "0")}/${String(x.getUTCMonth() + 1).padStart(2, "0")}`;
  return texto
    .replace(RE_EXTENSO, dataPorExtenso(d))
    .replace(/\bde \d{2} a \d{2}\/\d{2}\b/gi, `de ${dm(ini).slice(0, 2)} a ${dm(fim)}`);
}

/** Troca as marcas {loja}, {cidade}, {horarios}, {whatsapp}, {ano} e {dia:Nome da data} pelo que o Hub sabe da loja. */
export function preencher(texto: string, d: DadosLoja, hoje = new Date()): string {
  const ano = String(new Date(hoje.getTime() - 3 * 3600e3).getUTCFullYear());
  return texto
    .replace(/\{loja\}/g, d.loja)
    .replace(/\{cidade\}/g, d.cidade || "Sua cidade")
    .replace(/\{horarios\}/g, d.horarios)
    .replace(/\{whatsapp\}/g, d.whatsapp || "(00) 00000-0000")
    .replace(/\{ano\}/g, ano)
    .replace(/\{dia:([^}]+)\}/g, (_t, nome: string) => { const x = proximaData(nome, hoje); return x ? dataPorExtenso(x) : nome; });
}
/** Os valores iniciais do modelo, já com os dados da loja. */
export const valoresIniciais = (campos: Campo[], d: DadosLoja): Valores =>
  Object.fromEntries(campos.filter((c) => c.tipo !== "foto").map((c) => [c.chave, preencher(c.valor ?? "", d)]));

/** Horário de exemplo quando a loja ainda não montou a escala no Mural. */
export const HORARIO_EXEMPLO = "Segunda a sexta · 9h às 18h\nSábado · 9h às 13h\nDomingo · fechado";

const FONTES_APOIO: Record<string, string> = { montserrat: "MontMS", prompt: "MontPR", poppins: "MontPP" };
const fonteFace = (familia: string, arquivo: string, peso: string, estilo = "normal") =>
  `@font-face{font-family:'${familia}';src:url('${BASE}/fontes/${arquivo}') format('woff2');font-weight:${peso};font-style:${estilo}}`;

/** Veste o HTML do design com o Kit da marca: cores (variáveis --fundo, --apoio, --destaque, --texto),
 *  letra de apoio e a logo (img com data-logo). Sem kit, fica com a paleta neutra do Hub e o nome da loja escrito. */
export function vestirHtml(html: string, kit: Identidade | null): string {
  const c = { ...CORES_HUB, ...(kit?.cores ?? {}) };
  // Fundo neutro (linho, areia, sombra) na cor da loja: a cor de apoio da paleta; se o texto não for ler bem nela, a de fundo.
  const tinta = luz(c.apoio) - luz(c.texto) >= 0.4 ? c.apoio : c.fundo;
  const apoio = FONTES_APOIO[kit?.letra_apoio ?? "montserrat"] ?? "MontMS";
  const estilo = `<style data-kit>${[
    fonteFace("MontCGR", "cormorant-300.woff2", "300"), fonteFace("MontCG", "cormorant-500-italico.woff2", "500", "italic"),
    fonteFace("MontMS", "montserrat-400.woff2", "400"), fonteFace("MontMS", "montserrat-600.woff2", "600"),
    fonteFace("MontPR", "prompt-400.woff2", "400"), fonteFace("MontPR", "prompt-600.woff2", "600"),
    fonteFace("MontPP", "poppins-400.woff2", "400"), fonteFace("MontPP", "poppins-600.woff2", "600"),
  ].join("")}:root{--fundo:${c.fundo};--apoio:${c.apoio};--destaque:${c.destaque};--texto:${c.texto};--tinta:${tinta};--fonte-apoio:'${apoio}',Arial,sans-serif}</style>${kit?.logo_img ? `<script type="text/plain" id="logo-loja">${kit.logo_img}</script>` : ""}`;
  let h = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, () => `${estilo}</head>`) : estilo + html;
  const logo = kit?.logo_img;
  if (logo) {
    h = h.replace(/<img([^>]*?)\sdata-logo([^>]*)>/gi, (_t, a: string, b: string) => `<img${(a + b).replace(/\ssrc=(["'])[^"']*\1/i, "")} data-logo src="${logo}">`);
    h = h.replace(/<body([^>]*?)class=(["'])([^"']*)sem-logo/i, "<body$1class=$2$3tem-logo");
  }
  return h;
}

/** Identidade neutra do Hub para os modelos de data (desenho no canvas), quando a loja não tem kit. */
export const identidadeNeutra = (d: DadosLoja): Identidade => ({ cores: { ...CORES_HUB }, assinatura: { nome: d.loja, linha: d.cidade || undefined } });
