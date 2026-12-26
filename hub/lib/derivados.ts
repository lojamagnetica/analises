"use client";

// REGRA GERAL: o caixa diário completo (com o detalhe de produtos do fechamento) é a fonte. Dele o Hub tira sozinho
// os Mais vendidos do mês, os Produtos vendidos no período (lista de vendas) e o Estoque por marca (cruzando com a
// lista de estoque). Atendidos pelo caixa, esses relatórios nunca são cobrados da loja (migração 0311).
import { supabaseBrowser } from "@/lib/supabase/client";
import { buscarEstoqueUnico } from "@/lib/estoque-unico";
import { fotoUnica } from "@/lib/estoque-unico-calculo";

export type SlotDerivado = "mais_vendidos" | "lista_vendas" | "estoque_marca" | "vendas_cliente";
export type Derivado = { estado: "derivado" | "derivado_parcial"; texto: string };
export type Derivados = { mes: string; dias_caixa: number; dias_com_produtos: number; completo: boolean; na_fila?: number; foto_estoque: string | null; itens: Partial<Record<SlotDerivado, Derivado>> };

export const NOME_DERIVADO: Record<SlotDerivado, string> = { mais_vendidos: "Mais vendidos do mês", lista_vendas: "Produtos vendidos no período", estoque_marca: "Estoque por marca", vendas_cliente: "Vendas por cliente" };

const sb = () => supabaseBrowser();

export async function buscarDerivados(portalId: string, mes: string, loja = ""): Promise<Derivados | null> {
  const { data, error } = await sb().rpc("relatorios_derivados", { p_portal: portalId, p_mes: mes, p_loja: loja || null });
  if (error) return null;
  return (data ?? null) as Derivados | null;
}

/** O relatório já veio pelo caixa (pronto ou parcial)? Então não se cobra. */
export const atendidoPeloCaixa = (d: Derivados | null | undefined, slot: string): Derivado | null => d?.itens?.[slot as SlotDerivado] ?? null;

type Item = { produto: string; codigo: string | null; quantidade: number; valor: number; vendedora: string | null; marca: string | null };
const chave = (p: { produto: string; codigo: string | null }) => (p.codigo?.trim() || p.produto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim());

/** Os três relatórios montados a partir do caixa do mês (e da lista de estoque vigente). */
export async function montarDerivados(portalId: string, mes: string, loja = "") {
  const fim = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).toISOString().slice(0, 10);
  const itens: Item[] = [];
  for (let de = 0; ; de += 1000) {
    let q = sb().from("loja_itens_vendidos").select("produto, codigo, quantidade, valor, vendedora, marca").eq("portal_id", portalId)
      .gte("dia", `${mes}-01`).lte("dia", fim).or("arquivo.like.%/caixa_%,arquivo.like.tela:%").order("id").range(de, de + 999);
    if (loja) q = q.or(`loja.eq."${loja}",loja.is.null`);
    const { data } = await q;
    itens.push(...((data ?? []) as Item[]).map((i) => ({ ...i, quantidade: Number(i.quantidade) || 0, valor: Number(i.valor) || 0 })));
    if (!data || data.length < 1000) break;
  }
  // Mais vendidos e produtos vendidos no período (por produto e por vendedora).
  const porProduto = new Map<string, { produto: string; pecas: number; valor: number }>();
  const porVendedora = new Map<string, { nome: string; pecas: number; valor: number }>();
  for (const i of itens) {
    const k = chave(i); const a = porProduto.get(k) ?? { produto: i.produto, pecas: 0, valor: 0 };
    a.pecas += i.quantidade; a.valor += i.valor; porProduto.set(k, a);
    if (i.vendedora?.trim()) { const v = porVendedora.get(i.vendedora.trim()) ?? { nome: i.vendedora.trim(), pecas: 0, valor: 0 }; v.pecas += i.quantidade; v.valor += i.valor; porVendedora.set(v.nome, v); }
  }
  const produtos = [...porProduto.values()].sort((a, b) => b.valor - a.valor);
  // Fonte única (regra de 26/12/2026): a marca vem do resumo calculado da extração inteira. Sem coluna de marca no arquivo, nenhuma marca.
  const unico = await buscarEstoqueUnico(portalId, loja);
  if (unico) {
    const m = new Map<string, { marca: string; pecas: number; custo: number; venda: number; vendidas: number }>();
    const porMarcaMes = new Map<string, number>();
    for (const i of itens) if (i.marca?.trim()) porMarcaMes.set(i.marca.trim().toLowerCase(), (porMarcaMes.get(i.marca.trim().toLowerCase()) ?? 0) + i.quantidade);
    for (const x of unico.vigentes) for (const g of x.resumo.por_marca) {
      const nome = g.nome === "Sem nome no relatório" ? "Sem marca na lista" : g.nome;
      const a = m.get(nome) ?? { marca: nome, pecas: 0, custo: 0, venda: 0, vendidas: porMarcaMes.get(nome.toLowerCase()) ?? 0 };
      a.pecas += g.pecas; a.custo += g.custo ?? 0; a.venda += g.venda ?? 0; m.set(nome, a);
    }
    return { produtos, vendedoras: [...porVendedora.values()].sort((a, b) => b.valor - a.valor), marcas: [...m.values()].sort((a, b) => b.custo - a.custo || b.venda - a.venda), fotoEstoque: fotoUnica(unico)?.data ?? null, listaCompleta: true, listaLida: 1,
      pecas: itens.reduce((t, i) => t + i.quantidade, 0), valor: itens.reduce((t, i) => t + i.valor, 0) };
  }
  // Estoque por marca: a lista de estoque vigente (última foto completa), cruzada com o que vendeu no mês.
  let fq = sb().from("loja_estoque_foto").select("id, data, pecas, pecas_listadas, lista_completa").eq("portal_id", portalId).eq("completa", true).order("data", { ascending: false }).limit(1);
  if (loja) fq = fq.in("loja", [loja, ""]);
  const { data: fotos } = await fq;
  const foto = (fotos?.[0] ?? null) as { id: string; data: string; pecas: number | null; pecas_listadas: number | null; lista_completa: boolean } | null;
  // Leitura total: estoque por marca só com a lista inteira lida (98% das peças); antes disso, nenhum número de amostra.
  const listaLida = foto && Number(foto.pecas) > 0 ? Math.min(1, Number(foto.pecas_listadas ?? 0) / Number(foto.pecas)) : 0;
  let marcas: { marca: string; pecas: number; custo: number; venda: number; vendidas: number }[] = [];
  if (foto?.lista_completa) {
    const { data: pos } = await sb().from("loja_estoque_posicao").select("produto, codigo, quantidade, custo, venda, marca").eq("foto_id", foto.id).limit(5000);
    const vendeu = new Map<string, number>();
    for (const i of itens) vendeu.set(chave(i), (vendeu.get(chave(i)) ?? 0) + i.quantidade);
    const m = new Map<string, { marca: string; pecas: number; custo: number; venda: number; vendidas: number }>();
    for (const p of (pos ?? []) as { produto: string; codigo: string | null; quantidade: number | null; custo: number | null; venda: number | null; marca: string | null }[]) {
      const nome = p.marca?.trim() || "Sem marca na lista";
      const a = m.get(nome) ?? { marca: nome, pecas: 0, custo: 0, venda: 0, vendidas: 0 };
      a.pecas += Number(p.quantidade) || 0; a.custo += (Number(p.quantidade) || 0) * (Number(p.custo) || 0); a.venda += (Number(p.quantidade) || 0) * (Number(p.venda) || 0); a.vendidas += vendeu.get(chave(p)) ?? 0;
      m.set(nome, a);
    }
    marcas = [...m.values()].sort((a, b) => b.custo - a.custo);
  }
  return {
    produtos, vendedoras: [...porVendedora.values()].sort((a, b) => b.valor - a.valor), marcas, fotoEstoque: foto?.data ?? null,
    listaCompleta: !!foto?.lista_completa, listaLida,
    pecas: itens.reduce((t, i) => t + i.quantidade, 0), valor: itens.reduce((t, i) => t + i.valor, 0),
  };
}
