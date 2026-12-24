import { acharCabecalho, extrair, mapaServe, numero, notaDaExtracao } from "./planilha-estoque.ts";
const ok = (c: boolean, m: string) => { if (!c) throw new Error("FALHOU: " + m); console.log("✓", m); };
ok(numero("1.234,56") === 1234.56 && numero("1234.56") === 1234.56 && numero("R$ 1.234") === 1234 && numero("(12)") === -12 && numero("abc") === null, "números do jeito brasileiro");
const linhas = [
  ["Relatório de estoque - Loja Exemplo"], [],
  ["Código", "Descrição", "Grupo", "Marca", "Qtde", "Preço Custo", "Preço Venda", "Últ. Entrada"],
  ["001", "Vestido Midi", "Vestidos", "Marca A", 3, "120,00", "299,90", "10/11/2026"],
  ["002", "Blusa Seda", "Blusas", "Marca B", 2, 80, 199.9, 46300],
  ["003", "Saia Jeans", "Saias", "Marca A", -1, 50, 129.9, ""],
  ["004", "Calça", "Calças", "", 0, 70, 159.9, ""],
  ["", "TOTAL", "", "", 4, "", "", ""],
];
const c = acharCabecalho(linhas)!;
ok(c.cabecalho === 2 && mapaServe(c.mapa), "acha o cabeçalho e as colunas pelo nome");
const e = extrair("Estoque", linhas, c.cabecalho, c.mapa);
ok(e.pecas === 5 && e.valor_custo === 520 && e.valor_venda === 1299.5, "soma peças, custo e venda (negativas fora)");
ok(e.linhas_produto === 4 && e.negativas === 1 && e.referencias === 4, "conta produtos, referências e negativas");
ok(e.total_da_planilha?.pecas === 4, "a linha TOTAL vira conferência, não produto");
ok(e.produtos[0].produto === "Vestido Midi" && e.produtos[0].categoria === "Vestidos" && e.produtos[0].ultima_entrada === "2026-11-10", "lista com categoria e data, maior valor parado primeiro");
ok(/^20\d\d-\d\d-\d\d$/.test(e.produtos[1].ultima_entrada), "data em número do Excel vira data");
console.log(notaDaExtracao(e, false));

// Sistema que chama a venda de "Revenda total" (custo e revenda por linha, já multiplicados pela quantidade).
{
  const ls = [["ID", "SKU", "Nome", "Estoque", "Vendidos", "Custo total", "Revenda total"], [1, "a1", "Regata", 6, 52, 209.7, 419.4], [2, "a2", "Blusa", 3, 9, 135, 299.7]];
  const c2 = acharCabecalho(ls)!;
  const e2 = extrair("Worksheet", ls, c2.cabecalho, c2.mapa);
  ok(c2.mapa.venda_total === 6 && c2.mapa.custo_total === 5 && c2.mapa.quantidade === 3, "reconhece \"Revenda total\" como preço de venda total");
  ok(e2.pecas === 9 && e2.valor_custo === 344.7 && e2.valor_venda === 719.1, "soma custo e revenda totais por linha");
}
