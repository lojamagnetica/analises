// Painel de base do Diagnóstico (padrão novo, Parte A): o que a loja já mandou para o diagnóstico e o que falta,
// insumo por insumo, validado pelo CONTEÚDO (período coberto, detalhe de produto, campos essenciais), nunca pela
// presença do arquivo. Arquivo duplicado não conta. Funções puras: usadas pela função diagnostico-base (Deno) e pela tela.

export type Insumo = "vendas" | "vendas_produto" | "estoque" | "crediario" | "clientes" | "formulario" | "transcricoes" | "instagram";
export type Estado = "recebido" | "parcial" | "nao_enviado" | "nao_tem" | "verificar";
export type Acao = "pedir" | "nao_tem" | "verificar";

export const INSUMOS: { v: Insumo; nome: string }[] = [
  { v: "vendas", nome: "Vendas de 12 meses" },
  { v: "vendas_produto", nome: "Vendas por produto ou marca" },
  { v: "estoque", nome: "Relatório de estoque" },
  { v: "crediario", nome: "Crediário (contas a receber)" },
  { v: "clientes", nome: "Relatório de clientes" },
  { v: "formulario", nome: "Formulário da loja" },
  { v: "transcricoes", nome: "Transcrições (Comercial e onboarding)" },
  { v: "instagram", nome: "Análise do Instagram" },
];
export const ROTULO_ESTADO: Record<Estado, string> = {
  recebido: "Recebido", parcial: "Parcial", nao_enviado: "Não enviado", nao_tem: "Não tem", verificar: "A verificar",
};
export const ROTULO_ACAO: Record<Acao, string> = { pedir: "Só pedir", nao_tem: "Não tem", verificar: "A verificar" };

/** O que a leitura de um arquivo achou (tabela diagnostico_arquivos). */
export type ArquivoLido = {
  arquivo: string;
  insumo: string | null;
  meses: string[] | null;
  tem_produto: boolean | null;
  campos_ok: boolean | null;
  legivel: boolean | null;
  cortado: boolean | null;
  motivo: string | null;
  duplicado_de: string | null;
  estado: string; // lendo | lido | erro
};
/** O que a Claudia anotou para um insumo (tabela diagnostico_base). */
export type Classificacao = { insumo: Insumo; estado: "nao_tem" | "verificar" | null; acao: Acao | null; alternativa: string | null; pedido: string | null; nota: string | null };

export type Entrada = {
  /** Último mês fechado que entra nos 12 meses (AAAA-MM). */
  ate: string;
  arquivos: ArquivoLido[];
  /** Etapas dos Dados da loja: as que faltam (títulos) e se a loja mandou tudo. */
  formulario: { faltam: string[]; enviado: boolean };
  transcricoes: { comercial: boolean; onboarding: boolean; outras?: boolean };
  instagram: boolean;
  /** Meses com fechamento de caixa lançado no Hub (contam como vendas do mês). */
  mesesCaixa: string[];
  /** Respostas à mão nos Dados da loja (valem como base declarada quando não há relatório). */
  manual: { crediario?: string; estoque?: string; vendas12m?: string };
  /** Frentes que não existem na loja (mapa de fontes: nao_se_aplica). */
  naoSeAplica: Insumo[];
  classificacao: Classificacao[];
};

export type Linha = {
  insumo: Insumo; nome: string; estado: Estado;
  /** O que falta, nomeado (mês, detalhe, relatório). */
  falta: string;
  /** O pedido exato da Claudia para a loja. */
  pedido: string;
  acao: Acao | null; alternativa: string; nota: string;
  arquivos: number; duplicados: number;
  cobertura?: { mes: string; ok: boolean }[];
  /** O que o diagnóstico vai usar deste insumo. */
  base: string;
};
export type Painel = { linhas: Linha[]; completa: boolean; faltam: number; duplicados: string[] };

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const CURTO = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const mesNome = (m: string) => { const [a, n] = m.split("-"); return `${MESES[Number(n) - 1] ?? n}/${(a ?? "").slice(2)}`; };
export const mesCurto = (m: string) => { const [a, n] = m.split("-"); return `${CURTO[Number(n) - 1] ?? n}/${(a ?? "").slice(2)}`; };

/** Os 12 meses que terminam em `ate` (AAAA-MM), do mais antigo ao mais novo. */
export function dozeMeses(ate: string) {
  const [a, m] = ate.split("-").map(Number);
  const out: string[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(a, m - 1 - i, 1));
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  return out;
}
/** O último mês fechado antes de uma data (AAAA-MM-DD). */
export const mesFechado = (dia: string) => { const [a, m] = dia.split("-").map(Number); const d = new Date(Date.UTC(a, m - 2, 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`; };

/** Junta meses em faixas legíveis: ["2026-01","2026-02","2026-04"] → "janeiro/26 e fevereiro/26, abril/26". */
export function listaMeses(ms: string[]) {
  if (!ms.length) return "";
  if (ms.length > 4) {
    // Faixas contínuas: "de dez/25 a mar/26".
    const ord = [...ms].sort();
    const faixas: string[][] = [];
    for (const m of ord) {
      const ult = faixas[faixas.length - 1];
      const prox = (x: string) => { const [a, n] = x.split("-").map(Number); const d = new Date(Date.UTC(a, n, 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`; };
      if (ult && prox(ult[ult.length - 1]) === m) ult.push(m); else faixas.push([m]);
    }
    return faixas.map((f) => (f.length > 2 ? `de ${mesCurto(f[0])} a ${mesCurto(f[f.length - 1])}` : f.map(mesCurto).join(" e "))).join(", ");
  }
  const n = ms.map(mesNome);
  return n.length === 1 ? n[0] : `${n.slice(0, -1).join(", ")} e ${n[n.length - 1]}`;
}

const nomeArquivo = (a: string) => a.split("/").pop()!.replace(/^\d{13}-/, "").replace(/^drive-[A-Za-z0-9_-]{20,}?-/, "").replace(/^[a-z0-9_]+__/, "");

export function montarPainel(e: Entrada): Painel {
  const doze = dozeMeses(e.ate);
  const validos = e.arquivos.filter((a) => !a.duplicado_de && a.estado === "lido");
  const duplicados = e.arquivos.filter((a) => a.duplicado_de).map((a) => nomeArquivo(a.arquivo));
  const lendo = e.arquivos.filter((a) => !a.duplicado_de && a.estado === "lendo");
  const de = (ins: string[]) => validos.filter((a) => a.insumo && ins.includes(a.insumo));
  const dupDe = (ins: string[]) => e.arquivos.filter((a) => a.duplicado_de && a.insumo && ins.includes(a.insumo)).length;
  const ruins = (xs: ArquivoLido[]) => xs.filter((a) => a.legivel === false || a.cortado);
  const motivos = (xs: ArquivoLido[]) => ruins(xs).map((a) => `${nomeArquivo(a.arquivo)}: ${a.motivo || (a.cortado ? "veio cortado" : "não dá para ler")}`);
  const linhas: Linha[] = [];

  const linha = (insumo: Insumo, x: Omit<Linha, "insumo" | "nome" | "acao" | "alternativa" | "nota">): Linha => {
    const c = e.classificacao.find((k) => k.insumo === insumo);
    let estado = x.estado;
    // A Claudia classificou o que falta: "não tem" (com a alternativa combinada) ou "a verificar".
    if (estado !== "recebido" && c?.estado === "nao_tem") estado = "nao_tem";
    else if (estado !== "recebido" && c?.estado === "verificar") estado = "verificar";
    if (e.naoSeAplica.includes(insumo) && estado !== "recebido") estado = "nao_tem";
    return {
      insumo, nome: INSUMOS.find((i) => i.v === insumo)!.nome, ...x, estado,
      pedido: c?.pedido?.trim() || x.pedido,
      acao: estado === "recebido" ? null : c?.acao ?? (estado === "nao_tem" ? "nao_tem" : estado === "verificar" ? "verificar" : null),
      alternativa: c?.alternativa?.trim() || (e.naoSeAplica.includes(insumo) ? "A loja não trabalha com isso" : ""),
      nota: c?.nota?.trim() ?? "",
    };
  };

  // Vendas de 12 meses: cobertura mês a mês. Relatório por produto e caixa lançado no Hub também cobrem o mês.
  {
    const arqs = de(["vendas", "vendas_produto"]).filter((a) => a.legivel !== false);
    const cobertos = new Set<string>([...arqs.flatMap((a) => a.meses ?? []), ...e.mesesCaixa]);
    const cobertura = doze.map((m) => ({ mes: m, ok: cobertos.has(m) }));
    const faltam = cobertura.filter((c) => !c.ok).map((c) => c.mes);
    const ruim = motivos(de(["vendas"]));
    const algum = cobertura.some((c) => c.ok);
    const estado: Estado = !algum ? (e.manual.vendas12m ? "parcial" : "nao_enviado") : faltam.length || ruim.length ? "parcial" : "recebido";
    const falta = [
      !algum ? "nenhum mês de vendas" : faltam.length ? `enviou; faltou ${listaMeses(faltam)}` : "",
      ...ruim,
    ].filter(Boolean).join(" · ");
    linhas.push(linha("vendas", {
      estado, falta, cobertura,
      pedido: faltam.length ? `o relatório de vendas de ${listaMeses(faltam)}` : ruim.length ? `de novo, inteiro: ${ruim.map((r) => r.split(":")[0]).join(", ")}` : "",
      arquivos: de(["vendas"]).length, duplicados: dupDe(["vendas"]),
      base: algum ? `Vendas de ${listaMeses(doze.filter((m) => cobertos.has(m)))}${e.mesesCaixa.length ? " (com o caixa do Hub)" : ""}` : e.manual.vendas12m ? `Faturamento declarado no formulário: ${e.manual.vendas12m}` : "",
    }));
  }

  // Vendas por produto ou marca: sem detalhe de produto, não conta como recebido.
  {
    const comProduto = de(["vendas_produto", "vendas"]).filter((a) => a.tem_produto && a.legivel !== false);
    const semProduto = de(["vendas_produto", "vendas"]).filter((a) => !a.tem_produto);
    const meses = new Set(comProduto.flatMap((a) => a.meses ?? []));
    const faltam = doze.filter((m) => !meses.has(m));
    const estado: Estado = !comProduto.length ? "nao_enviado" : faltam.length > 0 ? "parcial" : "recebido";
    const falta = !comProduto.length
      ? semProduto.length ? "os relatórios de vendas vieram sem o produto de cada venda" : "nenhum relatório com o produto"
      : faltam.length ? `com produto só ${listaMeses([...meses].filter((m) => doze.includes(m)).sort()) || "fora dos 12 meses"}; faltou ${listaMeses(faltam)}` : "";
    linhas.push(linha("vendas_produto", {
      estado, falta,
      pedido: !comProduto.length ? `o relatório de vendas por produto (com o nome ou código de cada peça) de ${listaMeses(doze)}` : faltam.length ? `o relatório de vendas por produto de ${listaMeses(faltam)}` : "",
      arquivos: comProduto.length, duplicados: dupDe(["vendas_produto"]),
      base: comProduto.length ? `Vendas por produto de ${listaMeses([...meses].sort())}` : "",
    }));
  }

  // Estoque, crediário e clientes: um relatório legível com os campos essenciais.
  const simples = (insumo: Insumo, pedido: string, campos: string, manual?: string) => {
    const arqs = de([insumo]);
    const bons = arqs.filter((a) => a.legivel !== false && !a.cortado && a.campos_ok !== false);
    const ruim = motivos(arqs);
    const semCampos = arqs.filter((a) => a.legivel !== false && !a.cortado && a.campos_ok === false).map((a) => `${nomeArquivo(a.arquivo)}: ${a.motivo || `sem ${campos}`}`);
    const estado: Estado = bons.length ? "recebido" : arqs.length || manual ? "parcial" : "nao_enviado";
    const falta = bons.length ? "" : [...ruim, ...semCampos, !arqs.length && manual ? "só o declarado pela loja, sem o relatório" : ""].filter(Boolean).join(" · ") || "nenhum relatório";
    linhas.push(linha(insumo, {
      estado, falta, pedido: bons.length ? "" : pedido,
      arquivos: arqs.length, duplicados: dupDe([insumo]),
      base: bons.length ? `${bons.length === 1 ? nomeArquivo(bons[0].arquivo) : `${bons.length} relatórios`}` : manual ? `Declarado pela loja: ${manual}` : "",
    }));
  };
  simples("estoque", "o relatório de estoque atual, com quantidade, custo e preço de venda de cada produto", "quantidade, custo ou preço", e.manual.estoque);
  simples("crediario", "o relatório de contas a receber do crediário, com o valor de cada cliente, o vencimento e o que está atrasado", "valor, vencimento ou atraso", e.manual.crediario);
  simples("clientes", "o relatório de clientes do sistema, com a data da última compra, o número de compras e o valor total de cada cliente", "última compra ou valor por cliente");

  // Formulário da loja (Dados da loja no Hub ou o formulário do Drive).
  {
    const pdf = de(["formulario"]).filter((a) => a.legivel !== false);
    const ok = e.formulario.enviado || !e.formulario.faltam.length || pdf.length > 0;
    linhas.push(linha("formulario", {
      estado: ok ? "recebido" : e.formulario.faltam.length < 8 ? "parcial" : "nao_enviado",
      falta: ok ? "" : `faltam as etapas: ${e.formulario.faltam.join(", ")}`,
      pedido: ok ? "" : `terminar os Dados da loja no Hub: ${e.formulario.faltam.join(", ")}`,
      arquivos: pdf.length, duplicados: 0,
      base: ok ? (pdf.length && !e.formulario.enviado ? "Formulário Diagnóstico da Sua Loja (Drive)" : "Dados da loja no Hub") : "",
    }));
  }
  // Transcrições: do Comercial e do onboarding. As anotações e conversas coladas também são base (o agente lê),
  // e o painel diz isso, para o rodapé do diagnóstico e o painel contarem a mesma história.
  {
    const t = e.transcricoes;
    const faltam = [!t.comercial && "a do Comercial", !t.onboarding && "a do onboarding"].filter(Boolean) as string[];
    const temAlgo = t.comercial || t.onboarding || !!t.outras;
    linhas.push(linha("transcricoes", {
      estado: !faltam.length ? "recebido" : temAlgo ? "parcial" : "nao_enviado",
      falta: faltam.length ? `falta ${faltam.join(" e ")}` : "",
      pedido: faltam.length ? `colar a transcrição ${faltam.join(" e ")} na preparação do Diagnóstico` : "",
      arquivos: 0, duplicados: 0,
      base: [t.comercial && "Comercial", t.onboarding && "onboarding", t.outras && "anotações e conversas"].filter(Boolean).join(", "),
    }));
  }
  // Análise do Instagram.
  linhas.push(linha("instagram", {
    estado: e.instagram ? "recebido" : "nao_enviado",
    falta: e.instagram ? "" : "a análise do perfil ainda não foi feita",
    pedido: e.instagram ? "" : "fazer a Análise do Instagram da loja",
    arquivos: 0, duplicados: 0, base: e.instagram ? "Análise do Instagram do Hub" : "",
  }));

  // Arquivo ainda sendo lido: o painel avisa e não dá a base como completa.
  if (lendo.length) for (const l of linhas) if (l.estado !== "recebido" && ["vendas", "vendas_produto", "estoque", "crediario", "clientes"].includes(l.insumo)) l.falta = [l.falta, `${lendo.length} arquivo(s) ainda em leitura`].filter(Boolean).join(" · ");
  const completa = !lendo.length && linhas.every((l) => l.estado === "recebido" || l.estado === "nao_tem");
  return { linhas, completa, faltam: linhas.filter((l) => l.estado !== "recebido" && l.estado !== "nao_tem").length, duplicados };
}
