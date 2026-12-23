// Dados inventados (nenhum dado de cliente real). Rode: deno run supabase/functions/_shared/resumo-planilhas.test.ts
import { resumoClientes, resumoProdutos, resumoSaldo, valor } from "./resumo-planilhas.ts";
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
console.log("resumo-planilhas: tudo certo");
