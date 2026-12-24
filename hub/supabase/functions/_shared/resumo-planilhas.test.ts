// Dados inventados (nenhum dado de cliente real). Rode: deno run supabase/functions/_shared/resumo-planilhas.test.ts
import { resumoClientes, resumoPedidos, resumoProdutos, resumoReceber, resumoSaldo, resumoVendedoras, valor } from "./resumo-planilhas.ts";
const ok = (c: boolean, m: string) => { if (!c) throw new Error("FALHOU: " + m); console.log("✓", m); };

ok(valor("R$ 1.234,56") === 1234.56 && valor(39.8) === 39.8 && valor("R$ 39,80") === 39.8, "lê valor em real e do Excel");

const cli = resumoClientes([
  ["id", "Nome", "CPF/CNPJ", "Telefone", "Cadastro"],
  [1, "Cliente Deletado", "", "(11) 90000-0001", "01/01/2025"],
  [2, "MARIA TESTE", "", "(11) 90000-0002", "01/01/2025"],
  [3, "ANA EXEMPLO", "", "", "02/01/2025"],
  [4, "JOANA MODELO", "", "(11) 90000-0004", "03/01/2025"],
])!;
ok(cli.linhas === 4 && cli.reais === 3 && cli.com_telefone === 2 && cli.excluidos === 1, "clientes: reais sem 'Cliente Deletado' e com telefone");

const sal = resumoSaldo([["ID", "Cliente", "Saldo", "Registro"], [1, "A", 100.5, "x"], [2, "B", 0, "x"], [3, "C", -20, "x"], [4, "D", 50, "x"]])!;
ok(sal.clientes === 4 && sal.com_saldo === 2 && sal.saldo_total === 130.5 && sal.saldo_negativo === -20, "saldo: soma com negativos e quantas têm saldo");

const linhas: unknown[][] = [["Relatório", "", "", "", ""], ["Produto", "Qtd. vendida", "Faturamento", "Custo", "Lucro"]];
for (let i = 0; i < 12; i++) linhas.push([`Peça ${i}`, 200, "R$ 39,80", "R$ 18,58", "R$ 21,22"]);
const p = resumoProdutos(linhas)!;
ok(p.quantidade_x100 && p.pecas === 24 && p.faturamento === 477.6 && p.custo === 222.96 && p.lucro === 254.64, "produtos: quantidade ×100 detectada e somas");
ok(!p.tem_categoria && !p.tem_data && p.produtos === 12, "produtos: diz que não veio categoria nem data");
const cli2 = resumoClientes([
  ["Código", "Razão Social/Nome", "CNPJ/CPF", "Telefone", "Cidade", "Situação"],
  [1, "Cliente Padrão", "", "", "", "Ativo"],
  [2, "ANA EXEMPLO", "000.000.000-00", "(81) 90000-0001", "RECIFE", "Ativo"],
  [3, "ANA EXEMPLO", "", "81900000001", "", "Inativo"],
  [4, "BIA MODELO", "", "(81) 90000-0002", "", "Ativo"],
])!;
ok(cli2.reais === 3 && cli2.ativos === 2 && cli2.inativos === 1 && cli2.com_cpf === 1 && cli2.com_cidade === 1, "clientes: situação, CPF e cidade, sem o 'Cliente Padrão'");
ok(cli2.whatsapp_distintos === 2 && cli2.nomes_repetidos === 1, "clientes: WhatsApp distintos e nomes repetidos");

const ped = resumoPedidos([
  ["Número", "Modalidade de venda", "Data", "Sub-total (R$)", "Total (R$)", "Desconto (R$)", "Forma de pagto."],
  [1, "Pedido", "30/05/2026", 100, 90, 10, "Pix"],
  [2, "Pedido", "02/06/2026", 200, 200, 0, "Crediário"],
  [3, "Pedido", "03/06/2026", 100, 100, 0, "Dinheiro,Crediário"],
  ["", "", "", "", "", "", ""],
])!;
ok(ped.vendas === 3 && ped.faturamento === 390 && ped.desconto_pct === 2.5 && ped.ticket === 130, "pedidos: vendas, faturamento, ticket e desconto sobre o subtotal");
ok(ped.por_mes.length === 2 && ped.por_mes[1].faturamento === 300 && ped.crediario_puro === 200 && ped.crediario_misto === 100, "pedidos: mês a mês e crediário puro × misto");

const rec = resumoReceber([
  ["", "Código", "Razão social", "Data Vencto.", "Valor Total", "Valor devido"],
  ["", 1, "ANA", "13/12/2026", 100, 100],
  ["", 1, "ANA", "10/01/2027", 50, 50],
  ["", 2, "BIA", "01/05/2026", 30, 30],
  ["", "", "", "", 180, ""],
], "2026-12-23")!;
ok(rec.a_receber === 180 && rec.titulos === 3 && rec.clientes === 2 && rec.total_do_relatorio === 180, "a receber: soma, títulos, clientes e o total do sistema");
ok(rec.vencidos === 130 && rec.faixas[0].valor === 100 && rec.faixas[4].valor === 30, "a receber: vencidos por faixa de atraso");

const ven = resumoVendedoras([["Código", "% Com.", "Comissão", "Nome", "Total de Vendas"], [1, 0, 0, "Ana", 300], [2, 0, 0, "Bia", 100], ["Código", "% Com.", "Comissão", "Nome", "Total de Vendas"], [1, 0, 0, "Ana", 300]])!;
ok(ven.total === 400 && ven.pessoas[0].nome === "Ana" && ven.pessoas[0].pct === 75 && ven.comissao_toda_zero === true, "vendedoras: sem repetir a página, parte da loja e comissão zero");
const p2 = resumoProdutos([
  ["Código de barras", "Descrição", "Qtde.", "Valor Tot. Custo (R$)", "Sub-total (R$)", "Desconto (R$)", "Valor Tot. Venda (R$)", "Lucro (R$)"],
  ["1", "BLUSA A", 2, 100, 220, 20, 200, 100], ["2", "CALÇA B", 1, 60, 150, 0, 150, 90],
])!;
ok(p2.pecas === 3 && p2.faturamento === 350 && p2.custo === 160 && p2.lucro === 190, "produtos: lê 'Valor Tot. Venda' e 'Valor Tot. Custo'");
console.log("resumo-planilhas: tudo certo");
