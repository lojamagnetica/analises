// Conferências bloqueantes do Diagnóstico (padrão novo, pedido da Mila em 18/12/2026, Parte D).
// Funções puras, sem dependências: usadas pelo agente do Diagnóstico (Deno) e testadas no Node (lib/diagnostico-conferencia.test.ts).
//   D1 FONTE: todo número do texto existe nos dados DESTA loja (ou numa conta declarada que confere).
//   D2 OUTRA LOJA: nome ou valor de outra loja no texto bloqueia tudo.
//   D3 DEGENERAÇÃO: frase/parágrafo repetido em laço, seções iguais, alertas idênticos = rascunho inválido.
//   D4 CONTAS: a conta declarada (soma, média, %) confere com os números da fonte; divergência bloqueia.

export type Motivo = {
  tipo: "fonte" | "outra_loja" | "repeticao" | "conta";
  texto: string;
  /** Onde apareceu (caminho do campo, ex.: "numeros.vendas.leitura[2]"). */
  onde?: string;
  /** O número ou o trecho em questão. */
  valor?: string;
};
export type Conta = { valor: string; conta: string; fonte?: string };
export type OutraLoja = { loja: string; termos: string[]; numeros: number[] };
export type Resultado = {
  /** Contaminação, repetição em laço ou conta errada: nunca aparece como pronto. */
  bloqueia: boolean;
  /** Vale pedir de novo ao agente (repetição em laço costuma sumir na segunda tentativa). */
  regenerar: boolean;
  bloqueios: Motivo[];
  /** Números sem lastro: seguram a parada e a liberação até a Camilla decidir (D1/D5). */
  semLastro: Motivo[];
};

const sem = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// ───── Números ─────

/** Lê um número escrito em português ("24.364", "9.602,67", "24,4") ou em formato de sistema ("24364.00", "1,234.50"). */
export function lerNumero(bruto: string): number[] {
  const s = bruto.replace(/\s/g, "");
  if (!/\d/.test(s)) return [];
  const pontos = (s.match(/\./g) ?? []).length, virgulas = (s.match(/,/g) ?? []).length;
  const pt = () => Number(s.replace(/\./g, "").replace(",", "."));
  const en = () => Number(s.replace(/,/g, ""));
  const out = new Set<number>();
  if (!pontos && !virgulas) out.add(Number(s));
  else if (virgulas && !pontos) {
    // "24,4" (pt) ou "1,234" (en, milhar)
    out.add(pt());
    if (virgulas === 1 && /,\d{3}$/.test(s)) out.add(en());
  } else if (pontos && !virgulas) {
    // "24.364" (pt, milhar) ou "24364.00" / "1.49" (en, decimal)
    if (pontos === 1 && !/\.\d{3}$/.test(s)) out.add(Number(s));
    else { out.add(Number(s.replace(/\./g, ""))); if (pontos === 1) out.add(Number(s)); }
  } else {
    // Os dois: o último separador é o decimal.
    out.add(s.lastIndexOf(",") > s.lastIndexOf(".") ? pt() : en());
  }
  return [...out].filter((n) => Number.isFinite(n));
}

export type NumeroTexto = { bruto: string; valor: number; tolerancia: number; moeda: boolean; pct: boolean; isento: boolean };

const ESCALA: Record<string, number> = { mil: 1e3, milhao: 1e6, milhoes: 1e6, mi: 1e6, k: 1e3 };

/** Os números de um texto da resposta, com a tolerância do jeito que foram escritos ("24,4 mil" vale de 24.350 a 24.450). */
export function numerosDoTexto(texto: string): NumeroTexto[] {
  const out: NumeroTexto[] = [];
  const re = /(R\$\s?)?(\d{1,3}(?:[.\s]\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?)(\s?(?:mil\b|milh(?:ão|ao|ões|oes)\b|mi\b|k\b))?(\s?%|\s?por\s?cento)?/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(texto))) {
    const [bruto, rs, num, esc, pct] = m;
    const antes = texto.slice(Math.max(0, m.index - 1), m.index), depois = texto.slice(m.index + bruto.length, m.index + bruto.length + 3);
    const numLimpo = num.replace(/\s/g, ".");
    const base = lerNumero(numLimpo)[0];
    if (base === undefined || !Number.isFinite(base)) continue;
    const escala = esc ? ESCALA[sem(esc.trim())] ?? 1 : 1;
    const decimais = (numLimpo.match(/,(\d+)$/)?.[1] ?? (/\.\d{1,2}$/.test(numLimpo) ? numLimpo.split(".").pop()! : "")).length;
    const valor = base * escala;
    const tolerancia = escala > 1 ? 0.5 * 10 ** -decimais * escala + 1e-9 : (decimais ? 0.5 * 10 ** -decimais : 0.5) + 1e-9;
    const moeda = !!rs, ehPct = !!pct;
    // Isentos: datas e horas (12/03, 10h, 16:00), anos, numeração de seção, notas de 0 a 10 com uma casa,
    // contagens pequenas (dias, meses, peças por venda sem casas), regras fixas do método (20%, 100%, 24 h, 30/60/90 dias).
    const dataHora = /[/:]/.test(antes) || /^[/:h]/i.test(depois) || /^\s?(h\b|horas?|min)/i.test(depois);
    const ano = !moeda && !ehPct && !esc && Number.isInteger(valor) && valor >= 2000 && valor <= 2099;
    const pequeno = !moeda && !ehPct && !esc && Number.isInteger(valor) && valor <= 31 && !decimais;
    const nota = !moeda && !ehPct && !esc && decimais === 1 && valor <= 10;
    const metodo = (ehPct && [20, 50, 100].includes(valor)) || (!moeda && !ehPct && [60, 90, 120].includes(valor) && /^\s?dias/i.test(depois));
    out.push({ bruto: bruto.trim(), valor, tolerancia, moeda, pct: ehPct, isento: dataHora || ano || pequeno || nota || metodo });
  }
  return out;
}

/** Todos os números de um material de fonte (relatórios lidos, Dados da loja, caixa), em ordem, para procurar com tolerância. */
export function lastroDe(corpus: string): number[] {
  const out: number[] = [];
  for (const m of corpus.matchAll(/\d[\d.,]*/g)) {
    const bruto = m[0].replace(/[.,]+$/, "");
    for (const n of lerNumero(bruto)) out.push(n);
  }
  return out.sort((a, b) => a - b);
}

/** Procura no lastro (ordenado) um número dentro da tolerância. */
export function temNoLastro(lastro: number[], valor: number, tolerancia: number) {
  let lo = 0, hi = lastro.length - 1;
  const alvo = Math.abs(valor);
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lastro[mid] < alvo - tolerancia) lo = mid + 1;
    else if (lastro[mid] > alvo + tolerancia) hi = mid - 1;
    else return true;
  }
  return false;
}

// ───── Contas declaradas (D4) ─────

/** Avalia uma conta simples ("268007 / 11", "(9602,67 / 24408,67) * 100"). Só números, + - * / e parênteses. */
export function avaliar(conta: string): number | null {
  const toks: string[] = [];
  const s = conta.replace(/×/g, "*").replace(/÷/g, "/").replace(/R\$/g, "");
  const re = /\s*(\d[\d.,]*|[()+\-*/])\s*/gy;
  let m: RegExpExecArray | null;
  let pos = 0;
  while (pos < s.length && (m = re.exec(s))) { toks.push(m[1]); pos = re.lastIndex; }
  if (pos < s.trimEnd().length) return null;
  let i = 0;
  const num = (): number | null => {
    const t = toks[i++];
    if (t === "(") { const v = soma(); if (toks[i++] !== ")") return null; return v; }
    if (t === "-") { const v = num(); return v === null ? null : -v; }
    if (!t || !/\d/.test(t)) return null;
    return lerNumero(t)[0] ?? null;
  };
  const prod = (): number | null => {
    let v = num();
    while (v !== null && (toks[i] === "*" || toks[i] === "/")) {
      const op = toks[i++], w = num();
      if (w === null) return null;
      v = op === "*" ? v * w : w === 0 ? null : v / w;
    }
    return v;
  };
  const soma = (): number | null => {
    let v = prod();
    while (v !== null && (toks[i] === "+" || toks[i] === "-")) {
      const op = toks[i++], w = prod();
      if (w === null) return null;
      v = op === "+" ? v + w : v - w;
    }
    return v;
  };
  const v = soma();
  return i === toks.length ? v : null;
}

// ───── Textos da resposta ─────

/** Junta todos os textos de uma resposta (JSON) com o caminho de cada um. Pula a lista de contas e as fontes. */
export function textos(x: unknown, onde = ""): { onde: string; texto: string }[] {
  if (typeof x === "string") return x.trim() ? [{ onde, texto: x }] : [];
  if (typeof x === "number") return [{ onde, texto: String(x).replace(".", ",") }];
  if (Array.isArray(x)) return x.flatMap((v, i) => textos(v, `${onde}[${i}]`));
  if (x && typeof x === "object") {
    return Object.entries(x as Record<string, unknown>).flatMap(([k, v]) =>
      k === "contas" || k === "fonte" || k === "fontes" || k === "tempo" || k === "nota" && typeof v === "number" ? [] : textos(v, onde ? `${onde}.${k}` : k));
  }
  return [];
}

// ───── D3: repetição em laço ─────

const frases = (t: string) => t.split(/(?<=[.!?…])\s+|\n+/).map((f) => sem(f).replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim()).filter((f) => f.length >= 30);

export function repeticoes(itens: { onde: string; texto: string }[]): Motivo[] {
  const out: Motivo[] = [];
  // 1) A mesma frase 3 vezes ou mais em toda a resposta.
  const vezes = new Map<string, { n: number; onde: string }>();
  for (const it of itens) for (const f of frases(it.texto)) { const v = vezes.get(f); vezes.set(f, { n: (v?.n ?? 0) + 1, onde: v?.onde ?? it.onde }); }
  for (const [f, v] of vezes) if (v.n >= 3) out.push({ tipo: "repeticao", texto: `A mesma frase aparece ${v.n} vezes`, onde: v.onde, valor: f.slice(0, 120) });
  // 2) Dois campos longos com o mesmo texto (seções iguais, alertas idênticos).
  const campos = new Map<string, string>();
  for (const it of itens) {
    const k = sem(it.texto).replace(/\s+/g, " ").trim();
    if (k.length < 60) continue;
    const ja = campos.get(k);
    if (ja) out.push({ tipo: "repeticao", texto: "Dois trechos com o mesmo texto", onde: `${ja} e ${it.onde}`, valor: it.texto.slice(0, 120) });
    else campos.set(k, it.onde);
  }
  // 3) Laço dentro de um mesmo texto: a mesma sequência de 8 palavras 3 vezes ou mais.
  for (const it of itens) {
    const p = sem(it.texto).replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean);
    if (p.length < 24) continue;
    const seq = new Map<string, number>();
    for (let i = 0; i + 8 <= p.length; i++) { const k = p.slice(i, i + 8).join(" "); seq.set(k, (seq.get(k) ?? 0) + 1); }
    const pior = [...seq].sort((a, b) => b[1] - a[1])[0];
    if (pior && pior[1] >= 3) out.push({ tipo: "repeticao", texto: `Texto em laço (o mesmo trecho ${pior[1]} vezes)`, onde: it.onde, valor: pior[0] });
  }
  // Uma vez por trecho.
  const vistos = new Set<string>();
  return out.filter((m) => { const k = `${m.onde}|${m.valor}`; if (vistos.has(k)) return false; vistos.add(k); return true; });
}

// ───── D2: outra loja ─────

const COMUNS = new Set(["boutique", "moda", "modas", "kids", "baby", "store", "brand", "tecidos", "conceito", "parfums", "joias", "miudezas", "mercadao", "intima", "calcados", "loja", "brecho", "concept", "fashion", "use"]);

/** Termos que identificam uma loja: o nome inteiro e a palavra mais marcante do nome (6 letras ou mais, que não é palavra comum). */
export function termosDaLoja(loja: string, extras: string[] = []): string[] {
  const nome = loja.trim();
  const out = new Set<string>([nome]);
  const palavras = sem(nome).split(/[^a-z0-9]+/).filter((w) => w.length >= 6 && !COMUNS.has(w));
  for (const w of palavras) out.add(w);
  for (const e of extras) if (e.trim().split(/\s+/).length >= 2) out.add(e.trim()); // pessoas: só nome completo
  return [...out].filter((t) => t.length >= 4);
}

export function outraLoja(itens: { onde: string; texto: string }[], outras: OutraLoja[], corpusDaLoja: string, lastroDaLoja: number[]): Motivo[] {
  const out: Motivo[] = [];
  const proprio = sem(corpusDaLoja);
  for (const o of outras) {
    for (const termo of o.termos) {
      const t = sem(termo);
      // O termo também está no material desta loja (ex.: a mesma marca de fornecedor): não é contaminação.
      const re = new RegExp(`(^|[^a-z0-9])${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`);
      if (re.test(proprio)) continue;
      const it = itens.find((x) => re.test(sem(x.texto)));
      if (it) out.push({ tipo: "outra_loja", texto: `Nome de outra loja no texto (${o.loja})`, onde: it.onde, valor: termo });
    }
    // Valores marcantes da outra loja (4 dígitos ou mais, não redondos) que não existem no material desta loja.
    const marcantes = o.numeros.filter((n) => Math.abs(n) >= 1000 && Math.round(n) % 100 !== 0);
    if (!marcantes.length) continue;
    const delas = [...marcantes].sort((a, b) => a - b);
    for (const it of itens) {
      for (const n of numerosDoTexto(it.texto)) {
        if (n.isento || n.valor < 1000 || Math.round(n.valor) % 100 === 0 || n.tolerancia > 1) continue;
        if (temNoLastro(delas, n.valor, n.tolerancia) && !temNoLastro(lastroDaLoja, n.valor, n.tolerancia)) {
          out.push({ tipo: "outra_loja", texto: `Valor de outra loja no texto (${o.loja})`, onde: it.onde, valor: n.bruto });
        }
      }
    }
  }
  return out;
}

// ───── D4: o texto diz que bate, mas não bate ─────

/** "Os dois números batem" com R$ 76 mil e R$ 76.583,17 no mesmo trecho: a afirmação é falsa e bloqueia. */
export function afirmaQueBate(itens: { onde: string; texto: string }[]): Motivo[] {
  const out: Motivo[] = [];
  for (const it of itens) {
    const t = sem(it.texto);
    if (!/(^|[^a-z])(batem|bate|conferem|confere|fecham|coincidem|sao iguais)([^a-z]|$)/.test(t)) continue;
    if (!/(^|[^a-z])(batem|bate|conferem|confere|fecham|coincidem|sao iguais)([^a-z]|$)/.test(t.replace(/\bnao (batem|bate|conferem|confere|fecham|coincidem|sao iguais)\b/g, ""))) continue;
    const nums = numerosDoTexto(it.texto).filter((n) => !n.isento && !n.pct && n.valor >= 100);
    let achou: Motivo | null = null;
    for (let i = 0; i < nums.length && !achou; i++) for (let j = i + 1; j < nums.length && !achou; j++) {
      const a = nums[i], b = nums[j], dif = Math.abs(a.valor - b.valor);
      if (dif > Math.max(a.tolerancia, b.tolerancia) && dif / Math.max(a.valor, b.valor) <= 0.05) {
        achou = { tipo: "conta", texto: `O texto diz que os números batem, mas ${a.bruto} e ${b.bruto} são diferentes (diferença de ${dif.toLocaleString("pt-BR", { maximumFractionDigits: 2 })})`, onde: it.onde, valor: `${a.bruto} × ${b.bruto}` };
      }
    }
    if (achou) out.push(achou);
  }
  return out;
}

// ───── Tudo junto ─────

export function conferir(saida: unknown, ctx: { corpus: string; outras: OutraLoja[]; contas?: Conta[] }): Resultado {
  const itens = textos(saida);
  const lastro = lastroDe(ctx.corpus);
  const bloqueios: Motivo[] = [];
  const semLastro: Motivo[] = [];

  // D4: cada conta declarada confere, e os números que ela usa existem na fonte.
  const contasOk: { valor: number; tolerancia: number }[] = [];
  for (const c of ctx.contas ?? []) {
    const declarado = numerosDoTexto(c.valor)[0];
    const calculado = avaliar(c.conta);
    if (!declarado || calculado === null) { bloqueios.push({ tipo: "conta", texto: "Conta que não dá para refazer", valor: `${c.valor} = ${c.conta}` }); continue; }
    const tol = Math.max(declarado.tolerancia, Math.abs(declarado.valor) * 0.002);
    // Conta escrita na mesma escala do texto ("R$ 83,4 mil = 30,5 + 27,5 + 25,4"): os números da conta estão em mil.
    const escala = [1, 1e3, 1e6].find((e) => Math.abs(calculado * e - declarado.valor) <= tol) ?? 1;
    const calc = declarado.pct && Math.abs(calculado) <= 1.5 && declarado.valor > 1.5 ? calculado * 100 : calculado * escala;
    if (Math.abs(calc - declarado.valor) > tol) {
      bloqueios.push({ tipo: "conta", texto: `A conta não bate: dá ${calc.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}`, valor: `${c.valor} = ${c.conta}` });
      continue;
    }
    const usados = numerosDoTexto(c.conta.replace(/[()+\-*/×÷]/g, " ")).map((u) => ({ ...u, valor: u.valor * escala, tolerancia: u.tolerancia * escala }));
    const faltam = usados.filter((u) => !u.isento && !temNoLastro(lastro, u.valor, u.tolerancia) && !contasOk.some((k) => Math.abs(k.valor - u.valor) <= k.tolerancia) && ![100, 12, 30, 7].includes(u.valor));
    if (faltam.length) semLastro.push({ tipo: "fonte", texto: "Conta com número que não está nos dados da loja", valor: `${c.valor} = ${c.conta} (sem fonte: ${faltam.map((f) => f.bruto).join(", ")})` });
    contasOk.push({ valor: declarado.valor, tolerancia: tol });
  }

  // D1: todo número do texto tem lastro na fonte ou numa conta que confere.
  const vistos = new Set<string>();
  for (const it of itens) {
    for (const n of numerosDoTexto(it.texto)) {
      if (n.isento) continue;
      const ok = temNoLastro(lastro, n.valor, n.tolerancia) || contasOk.some((k) => Math.abs(k.valor - n.valor) <= Math.max(k.tolerancia, n.tolerancia));
      if (ok || vistos.has(n.bruto)) continue;
      vistos.add(n.bruto);
      semLastro.push({ tipo: "fonte", texto: "Número sem fonte nos dados desta loja", onde: it.onde, valor: n.bruto });
    }
  }

  const rep = repeticoes(itens);
  const contam = outraLoja(itens, ctx.outras, ctx.corpus, lastro);
  bloqueios.push(...contam, ...rep, ...afirmaQueBate(itens));
  return { bloqueia: bloqueios.length > 0, regenerar: rep.length > 0 || contam.length > 0, bloqueios, semLastro };
}
