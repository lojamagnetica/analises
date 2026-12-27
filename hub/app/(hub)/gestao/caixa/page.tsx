"use client";

import { EmAtualizacao } from "@/components/EmAtualizacao";
import { Icone } from "@/components/Icone";
import { confirmar, perguntar } from "@/components/Confirmar";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Titulo } from "@/components/Titulo";
import { CaixaAbas } from "@/components/CaixaAbas";
import { Carregando, useDados, useLojaFoco, usePortal } from "@/lib/hub";
import { dia, hoje, moeda } from "@/lib/formato";
import {
  FORMAS, buscarCaixa, daLoja, diaDaSemana, fmtPa, indicadores, mensagemCaixa, mesDeHoje, mesValido, nomeMes, numeroDe, removerCaixa, salvarCaixa,
  acharPessoa, juntar, lerArquivosDoCaixa, problemasDoCaixa, somaPagamentos, somar, somarCadastros, somarMalinha, somarMes, somarPagamentos, somarVendedoras, type Caixa, type Forma, type LinhaVendedora, type Pagamentos, lerCompradoras, textoCompradoras, textoFormas,
} from "@/lib/caixa";
import { AJUDA_VALE, reais, travaDasFormas, valeDe } from "@/lib/caixa-trava";
import { supabaseBrowser } from "@/lib/supabase/client";
import { feriadoNacional } from "@/lib/feriados";
import { buscarPlano, metaDoPlano, metasDasPessoas } from "@/lib/plano-mes";
import { quemVende, soDono } from "@/lib/pessoas";
import { RelatoriosGestao } from "@/components/RelatoriosGestao";
import { ArquivosDoCaixa } from "@/components/ArquivosDoCaixa";
import { RegrasDoCaixa } from "@/components/RegrasDoCaixa";
import { AulaDoCaixa } from "@/components/AulaDoCaixa";
import { LerRelatorioDoCaixa } from "@/components/LerRelatorioDoCaixa";
import { BoletosMes } from "@/components/BoletosMes";
import { exibirLoja } from "@/lib/nome-loja";
import { metasDasVendedoras } from "@/lib/metas-vendedoras";

const NUM = { fontVariantNumeric: "tabular-nums" } as const;

type Numeros = { faturamento: string; vendas: string; pecas: string };
type Form = {
  id?: string; dia: string; loja: string; faturamento: string; vendas: string; pecas: string; obs: string; pag: Partial<Record<Forma, string>>;
  /** Parte da venda paga com vale-troca (crédito de uma troca): conta na venda do dia, mas não é dinheiro recebido. */
  vale: string;
  /** Por vendedora (chave = id da pessoa ou "outras"). */
  vend: Record<string, Numeros>;
  /** Lançar só o total da loja, sem dividir. */
  soTotal: boolean;
  /** A parte do dia que foi malinha (a cliente leva as peças para provar em casa). */
  mal: Numeros & { saidas: string };
  /** Clientes novas cadastradas no dia. */
  cad: string;
  /** O motivo de fechar com algo faltando ou que não bate. */
  just: string;
  /** Só a equipe: o motivo de salvar com as formas diferentes do faturamento (o banco guarda quem forçou). */
  forca: string;
  /** Quem comprou com cada vendedora (uma cliente por linha): vira o pós-venda de amanhã no link dela. */
  cli: Record<string, string>;
};
const novo = (loja: string, soTotal = false): Form => ({ dia: hoje(), loja, faturamento: "", vendas: "", pecas: "", obs: "", pag: {}, vale: "", vend: {}, soTotal, mal: { faturamento: "", vendas: "", pecas: "", saidas: "" }, cad: "", just: "", forca: "", cli: {} });
const OUTRAS = "outras";
const texto = (n: number) => String(n).replace(".", ",");
const centavos = (n: number) => Math.round(n * 100);

function Indicadores({ faturamento, vendas, pecas }: { faturamento: number; vendas: number; pecas: number }) {
  const i = indicadores({ faturamento, vendas, pecas, dias: 1 });
  return (
    <span style={NUM}>
      PA {i.pa != null ? fmtPa(i.pa) : "—"} · TKM {i.tkm != null ? moeda(i.tkm) : "—"} · PM {i.pm != null ? moeda(i.pm) : "—"}
    </span>
  );
}

function FechamentoCaixa() {
  const params = useSearchParams();
  const { portal, soCaixa, lojaTravada, nome, vendedora, gerente, equipe: daEquipe } = usePortal();
  const lojas = lojaTravada ? [lojaTravada] : portal.lojas ?? [];
  const varias = (portal.lojas ?? []).length > 1;
  const [mes, setMes] = useState(() => { const m = params.get("mes"); return mesValido(m) ? m : mesDeHoje(); });
  const [filtro, setFiltro] = useLojaFoco();
  const [f, setF] = useState<Form>(() => {
    // Uma loja por vez: o caixa abre na loja escolhida no topo; com "As duas lojas", pede para escolher.
    const n = novo(varias ? (lojaTravada || filtro) : "");
    // Vindo da Conferência do caixa (?dia=): já abre no dia que ficou sem lançamento.
    const d = params.get("dia");
    return d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= hoje() ? { ...n, dia: d } : n;
  });
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [enviar, setEnviar] = useState<string | null>(null);
  // Dias em que o agente já procurou nos arquivos (para não procurar de novo a cada toque).
  const [buscou, setBuscou] = useState<Record<string, string>>({});
  const { dados: tudo, recarregar } = useDados(async () => {
    const [caixa, { data: equipe }, plano] = await Promise.all([
      buscarCaixa(portal.id, mes),
      supabaseBrowser().from("loja_equipe").select("id, nome, funcao, loja, apelidos").eq("portal_id", portal.id).eq("ativo", true).order("nome"),
      buscarPlano(portal.id, mes).catch(() => null),
    ]);
    // Só quem vende (quem já tem venda lançada no mês continua aparecendo).
    const lancados = caixa.flatMap((c) => (c.vendedoras ?? []).map((v) => v.pessoa_id ?? ""));
    type P = { id: string; nome: string; funcao: string | null; loja?: string | null; apelidos?: string[] | null; dono?: boolean };
    const time: P[] = quemVende((equipe ?? []) as P[], lancados);
    // Dono pode passar venda no nome dele em qualquer loja da empresa, mas não entra como vendedor (meta, ranking).
    const donos: P[] = time.length ? ((equipe ?? []) as P[]).filter((p) => soDono(p.funcao)).map((p) => ({ ...p, loja: null, dono: true })) : [];
    const meta = plano ? metaDoPlano(plano.dados) : null;
    return { caixa, equipe: [...time, ...donos], meta, planoDados: plano?.dados ?? null, premiacao: plano?.dados.premiacao?.trim() ?? "", metas: plano ? metasDasVendedoras(plano.dados, (equipe ?? []) as P[]) : {} };
  }, [portal.id, mes]);
  // Vindo da Conferência do caixa (?corrigir=<id>): já abre aquele dia para corrigir.
  const [abriuDoLink, setAbriuDoLink] = useState(false);
  useEffect(() => {
    const id = params.get("corrigir");
    if (abriuDoLink || !id || !tudo) return;
    setAbriuDoLink(true);
    const c = tudo.caixa.find((x) => x.id === id);
    if (c) editar(c);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tudo]);
  // Trocou a loja no topo (ou nos botões abaixo): o formulário, os arquivos e os relatórios passam para ela.
  useEffect(() => {
    if (!varias || lojaTravada) return;
    setF((atual) => (atual.loja === filtro ? atual : { ...novo(filtro, atual.soTotal), dia: atual.dia }));
    setErro(""); setAviso(""); setEnviar(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtro]);
  if (!tudo) return <Carregando />;
  const dados = tudo.caixa;
  const equipe = tudo.equipe;
  // Com time cadastrado, o dia é lançado por vendedora e o total da loja é a soma.
  const porPessoa = equipe.length > 0 && !f.soTotal;
  // O que falta ou não bate no que está digitado agora (o motivo só aparece quando precisa).
  const faltaAgora = (fat: number, vendas: number, pecas: number) => problemasDoCaixa({ dia: f.dia, faturamento: fat, vendas, pecas, pagamentos: Object.keys(pag).length ? pag : null, vendedoras: porPessoa ? linhasVend.filter((v) => v.faturamento || v.vendas || v.pecas) : null }, equipe.length > 0, !!portal.regras_caixa);
  // Dias do mês com número faltando ou que não bate (a loja corrige daqui).
  const comErro = dados.filter((c) => daLoja(c, filtro)).map((c) => ({ c, p: problemasDoCaixa(c, equipe.length > 0, !!portal.regras_caixa) })).filter((x) => x.p.length).sort((a, b) => b.c.dia.localeCompare(a.c.dia));
  // Com várias lojas, só o time da loja escolhida (quem está sem loja trabalha nas duas; dono aparece em todas).
  const doTime = equipe.filter((p) => !varias || !p.loja || !f.loja || p.loja === f.loja);
  // Primeiro nome; se duas pessoas têm o mesmo (Ana Lúcia e Ana Rita), vai o nome completo.
  const prim1 = (n: string) => n.trim().split(" ")[0];
  const nomeCurto = (n: string) => (equipe.filter((x) => prim1(x.nome) === prim1(n)).length > 1 ? n.trim() : prim1(n));
  const papel = (p: { funcao: string | null }) => (p.funcao ?? "").match(/dono|dona|s[óo]ci[ao]|propriet[áa]ri[ao]/i)?.[0].toLowerCase() ?? "dono";
  const pessoas = [...doTime.map((p) => ({ chave: p.id, nome: p.dono ? `${nomeCurto(p.nome)} (${papel(p)})` : nomeCurto(p.nome) })), { chave: OUTRAS, nome: "Outras vendas" }];
  const linhasVend: LinhaVendedora[] = pessoas.map((p) => ({
    pessoa_id: p.chave === OUTRAS ? null : p.chave, nome: p.chave === OUTRAS ? "Outras vendas" : p.nome,
    faturamento: numeroDe(f.vend[p.chave]?.faturamento) ?? 0, vendas: numeroDe(f.vend[p.chave]?.vendas) ?? 0, pecas: numeroDe(f.vend[p.chave]?.pecas) ?? 0,
    ...(p.chave !== OUTRAS && f.cli[p.chave]?.trim() ? { clientes: lerCompradoras(f.cli[p.chave]) } : {}),
  }));
  const somaVend = linhasVend.reduce((a, v) => ({ faturamento: a.faturamento + v.faturamento, vendas: a.vendas + v.vendas, pecas: a.pecas + v.pecas }), { faturamento: 0, vendas: 0, pecas: 0 });
  const mudarVend = (chave: string, campo: keyof Numeros, v: string) =>
    setF({ ...f, vend: { ...f.vend, [chave]: { ...(f.vend[chave] ?? { faturamento: "", vendas: "", pecas: "" }), [campo]: v } } });
  /** O mês até o dia (mesma loja), com a meta do plano, para a mensagem do WhatsApp. */
  const mesAte = (c: Pick<Caixa, "dia" | "loja">, extra?: number) => {
    const ate = dados.filter((x) => x.dia <= c.dia && x.dia.slice(0, 7) === c.dia.slice(0, 7) && (x.loja ?? "") === (c.loja ?? ""));
    const s = somar(ate);
    return { faturamento: s.faturamento + (extra ?? 0), dias: s.dias + (extra != null ? 1 : 0), meta: c.dia.slice(0, 7) === mes ? (tudo.planoDados ? metaDoPlano(tudo.planoDados, c.loja ?? "") : tudo.meta) : null };
  };
  const linkWhats = (c: Omit<Caixa, "id">, mesInfo: ReturnType<typeof mesAte>) =>
    `https://wa.me/?text=${encodeURIComponent(mensagemCaixa(c, portal.loja, mesInfo))}`;
  const vendMes = somarVendedoras(dados.filter((c) => daLoja(c, filtro)));

  const lista = dados.filter((c) => daLoja(c, filtro));
  const t = indicadores(somar(lista));
  const noMesAtual = mes === mesDeHoje();
  const valor = porPessoa ? somaVend : { faturamento: numeroDe(f.faturamento) ?? 0, vendas: numeroDe(f.vendas) ?? 0, pecas: numeroDe(f.pecas) ?? 0 };
  const pag: Pagamentos = {};
  for (const x of FORMAS) { const v = numeroDe(f.pag[x.chave]); if (v) pag[x.chave] = v; }
  const vale = numeroDe(f.vale) ?? 0;
  if (vale) (pag as Record<string, number>).vale_troca = vale;
  const malinha = { faturamento: numeroDe(f.mal.faturamento) ?? 0, vendas: numeroDe(f.mal.vendas) ?? 0, pecas: numeroDe(f.mal.pecas) ?? 0, saidas: numeroDe(f.mal.saidas) ?? 0 };
  const temMalinha = malinha.faturamento > 0 || malinha.vendas > 0 || malinha.pecas > 0 || malinha.saidas > 0;
  const somaPag = somaPagamentos(pag) + vale;
  // A trava (todas as lojas): formas + vale-troca têm que somar o faturamento. Na loja com Regras do caixa próprias a venda e
  // o recebido são diferentes por regra dela: lá continua valendo o motivo escrito.
  const trava = portal.regras_caixa ? null : travaDasFormas(valor.faturamento || somaPag, somaPag, vale);
  const daTrava = (x: string) => !!trava && (x.startsWith("as formas de pagamento somam") || x === "faltam as formas de pagamento");
  const faltaNoForm = faltaAgora(valor.faturamento || somaPag, valor.vendas, valor.pecas).filter((x) => !daTrava(x));
  const difere = !trava && somaPag > 0 && valor.faturamento > 0 && centavos(somaPag) !== centavos(valor.faturamento);
  const malMes = somarMalinha(lista);
  const formasMes = somarPagamentos(lista);
  const cadMes = somarCadastros(lista);
  const somaMes = somaPagamentos(formasMes);
  const mudar = (campo: "dia" | "loja" | "faturamento" | "vendas" | "pecas" | "obs") => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [campo]: e.target.value });

  /** Salva o dia como loja fechada (tudo zero e o motivo escrito). */
  async function fecharDia(motivo: string) {
    const texto = motivo === "Outro motivo" ? (await perguntar("Qual foi o motivo de a loja ficar fechada?"))?.trim() : motivo.toLowerCase();
    if (!texto) return;
    if (varias && !f.loja) return setErro("Escolha a loja no topo: o caixa é de uma loja por vez.");
    const loja = varias ? f.loja : null;
    const ja = dados!.find((c) => c.dia === f.dia && (c.loja ?? "") === (loja ?? ""));
    if (ja && !(await confirmar(`Já tem fechamento em ${dia(f.dia)}${loja ? ` na ${exibirLoja(loja)}` : ""}. Trocar por "loja fechada"?`))) return;
    setSalvando(true); setErro("");
    try {
      await salvarCaixa(portal.id, { id: f.id ?? ja?.id, loja, dia: f.dia, faturamento: 0, vendas: 0, pecas: 0, obs: null, pagamentos: null, vendedoras: null, malinha: null, justificativa: `Loja fechada: ${texto}` });
      setAviso(`${dia(f.dia)} salvo como loja fechada (${texto}).`); setEnviar(null);
      setF(novo(f.loja, f.soTotal));
      recarregar();
    } catch (x) { setErro((x as Error).message); } finally { setSalvando(false); }
  }

  /** Preenche o formulário com o que o agente leu nos arquivos do caixa do dia. */
  function comArquivos(lido: NonNullable<Awaited<ReturnType<typeof lerArquivosDoCaixa>>>, trocar: boolean): Form {
    // trocar = refazer o dia pelos arquivos (troca o que já estava digitado).
    const vazio = (x?: string) => trocar || !x || !x.trim();
    const nf: Form = trocar ? { ...f, faturamento: "", vendas: "", pecas: "", pag: {}, vend: {} } : { ...f };
    if (!porPessoa && vazio(f.faturamento) && lido.faturamento) nf.faturamento = texto(lido.faturamento);
    if (!porPessoa && vazio(f.vendas) && lido.vendas) nf.vendas = String(lido.vendas);
    if (!porPessoa && vazio(f.pecas) && lido.pecas) nf.pecas = String(lido.pecas);
    // O vale entra se as formas também vieram do arquivo ou se ele cobre exatamente o que falta para o faturamento.
    const valeLido = valeDe(lido.pagamentos);
    const semFormas = !Object.values(f.pag).some((v) => !vazio(v));
    if (trocar) nf.vale = "";
    if (vazio(f.vale) && valeLido > 0 && (semFormas || centavos(valor.faturamento) === centavos(somaPag + valeLido))) nf.vale = texto(valeLido);
    if (semFormas && lido.pagamentos)
      nf.pag = Object.fromEntries(FORMAS.filter((x) => (lido.pagamentos?.[x.chave] ?? 0) > 0).map((x) => [x.chave, texto(lido.pagamentos![x.chave]!)]));
    if (porPessoa && !Object.values(f.vend).some((v) => !vazio(v.faturamento)) && lido.vendedoras?.length) {
      const vend: Form["vend"] = {};
      for (const v of lido.vendedoras) {
        // Nome completo ou apelido do cadastro primeiro; primeiro nome ou login do sistema só se uma pessoa só combinar.
        const p = acharPessoa(doTime, v.nome);
        const k = p?.id ?? OUTRAS; const a = vend[k];
        vend[k] = { faturamento: texto((numeroDe(a?.faturamento) ?? 0) + v.faturamento), vendas: String((numeroDe(a?.vendas) ?? 0) + v.vendas), pecas: String((numeroDe(a?.pecas) ?? 0) + v.pecas) };
      }
      nf.vend = vend;
    } else if (porPessoa && trocar && lido.faturamento) {
      // O arquivo não separa por vendedora: o total entra em "Outras vendas" para a loja dividir.
      nf.vend = { [OUTRAS]: { faturamento: texto(lido.faturamento), vendas: String(lido.vendas || ""), pecas: String(lido.pecas || "") } };
    }
    return nf;
  }

  /** Refaz o dia pelos arquivos anexados (a loja trocou o arquivo ou lançou errado). */
  async function refazerComArquivos() {
    if (!f.dia) return;
    if ((f.faturamento || Object.values(f.vend).some((v) => v.faturamento)) && !(await confirmar(`Trocar os números de ${dia(f.dia)} pelos arquivos do caixa anexados neste dia?`))) return;
    setErro(""); setSalvando(true); setAviso("Lendo os arquivos do caixa deste dia…");
    let falhou = "";
    const lido = await lerArquivosDoCaixa(portal.id, f.dia, varias ? f.loja : "").catch((x) => { falhou = (x as Error).message; return null; });
    setSalvando(false);
    if (falhou) { setAviso(""); return setErro(falhou); }
    if (!lido?.achou) { setAviso(""); return setErro("Não achei os números nos arquivos deste dia. Confira se o arquivo é deste dia ou digite à mão."); }
    setF(comArquivos(lido, true));
    setAviso(`Preenchi com os arquivos do caixa deste dia (${lido.observacao}) Confira os números e toque em salvar.`);
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro(""); setAviso("");
    const { vendas, pecas } = valor;
    const forcando = !!trava && daEquipe && !!f.forca.trim();
    // Sem faturamento digitado, vale a soma das formas de pagamento.
    const faturamento = valor.faturamento || somaPag;
    if (!f.dia) return setErro("Escolha o dia.");
    if (f.dia > hoje()) return setErro("Esse dia ainda não chegou.");
    if (varias && !f.loja) return setErro("Escolha a loja.");
    if (faturamento < 0 || vendas < 0 || pecas < 0 || FORMAS.some((x) => (pag[x.chave] ?? 0) < 0)) return setErro("Os números não podem ser negativos.");
    if (!Number.isInteger(vendas) || !Number.isInteger(pecas)) return setErro("Vendas e peças são números inteiros.");
    if (porPessoa) {
      for (const v of linhasVend) {
        if (v.faturamento < 0 || v.vendas < 0 || v.pecas < 0) return setErro(`${v.nome}: os números não podem ser negativos.`);
        if (!Number.isInteger(v.vendas) || !Number.isInteger(v.pecas)) return setErro(`${v.nome}: vendas e peças são números inteiros.`);
        if (v.faturamento > 0 && v.vendas === 0) return setErro(`${v.nome}: teve faturamento, informe quantas vendas foram.`);
        if (v.vendas > 0 && v.pecas === 0) return setErro(`${v.nome}: informe quantas peças saíram.`);
      }
    }
    if (temMalinha) {
      if (malinha.faturamento < 0 || malinha.vendas < 0 || malinha.pecas < 0 || malinha.saidas < 0) return setErro("Malinha: os números não podem ser negativos.");
      if (!Number.isInteger(malinha.vendas) || !Number.isInteger(malinha.pecas) || !Number.isInteger(malinha.saidas)) return setErro("Malinha: vendas, peças e malinhas que saíram são números inteiros.");
      if (malinha.faturamento > 0 && malinha.vendas === 0) return setErro("Malinha: teve faturamento, informe quantas vendas foram.");
      if (malinha.vendas > 0 && malinha.pecas === 0) return setErro("Malinha: informe quantas peças saíram.");
      if (malinha.faturamento > faturamento || malinha.vendas > vendas || malinha.pecas > pecas) return setErro("A malinha faz parte do total do dia: ela não pode ser maior que o faturamento, as vendas ou as peças do dia.");
    }
    const cadastros = f.cad.trim() === "" ? null : numeroDe(f.cad);
    if (f.cad.trim() !== "" && (cadastros == null || cadastros < 0 || !Number.isInteger(cadastros))) return setErro("Clientes novas cadastradas: use um número inteiro (0 se nenhuma).");
    // Antes de dizer que falta, o agente procura nos arquivos do caixa que a loja anexou e preenche o que estiver vazio.
    const chaveBusca = `${f.dia}|${varias ? f.loja : ""}`;
    if ((trava ? !forcando : faltaAgora(faturamento, vendas, pecas).length > 0 && !f.just.trim()) && !(chaveBusca in buscou)) {
      setSalvando(true); setAviso("Procurando nos arquivos do caixa deste dia…");
      let falhou = "";
      const lido = await lerArquivosDoCaixa(portal.id, f.dia, varias ? f.loja : "").catch((x) => { falhou = (x as Error).message; return null; });
      setSalvando(false);
      if (falhou) { setBuscou({ ...buscou, [chaveBusca]: "" }); setAviso(""); return setErro(falhou); }
      const nf = lido?.achou ? comArquivos(lido, false) : null;
      // O arquivo só interrompe o salvar quando trouxe algo que faltava; senão, segue para dizer o que não bate.
      if (lido && nf && JSON.stringify(nf) !== JSON.stringify(f)) {
        setF(nf); setBuscou({ ...buscou, [chaveBusca]: lido.observacao });
        setAviso(`Completei com os arquivos do caixa deste dia (${lido.observacao}) Confira os números e toque em salvar.`);
        return;
      }
      setBuscou({ ...buscou, [chaveBusca]: "" }); setAviso("");
    }
    // Não há "salvar assim mesmo" para a loja; a equipe só passa com o motivo escrito (o banco confere e guarda quem forçou).
    if (trava && !forcando) return setErro(trava);
    if (faturamento > 0 && vendas === 0 && !f.just.trim()) return setErro("Teve faturamento: informe quantas vendas foram, ou escreva abaixo o motivo.");
    if (vendas > 0 && pecas === 0 && !f.just.trim()) return setErro("Informe quantas peças saíram nessas vendas, ou escreva abaixo o motivo.");
    // O caixa só fecha completo e batendo: o que falta ou não bate aparece aqui e não deixa salvar.
    const falta = faltaAgora(faturamento, vendas, pecas).filter((x) => !daTrava(x));
    // Faturamento diferente da soma das formas (regra geral, mesmo na loja com as Regras do caixa): não salva sem o motivo.
    if (difere && !falta.some((x) => x.startsWith("as formas de pagamento somam"))) falta.push(`as formas de pagamento somam ${moeda(somaPag)} e o faturamento é ${moeda(valor.faturamento)}`);
    if (falta.length && !f.just.trim()) return setErro(`O caixa ainda não pode fechar: ${juntar(falta)}. Corrija, ou escreva abaixo o motivo para fechar assim.`);
    const loja = varias ? f.loja : null;
    let id = f.id;
    if (!id) {
      const ja = dados!.find((c) => c.dia === f.dia && (c.loja ?? "") === (loja ?? ""));
      if (ja) {
        if (!(await confirmar(`Já tem fechamento em ${dia(f.dia)}${loja ? ` na ${exibirLoja(loja)}` : ""}. Trocar pelos números novos?`))) return;
        id = ja.id;
      }
    }
    setSalvando(true);
    try {
      const vendedoras = porPessoa ? linhasVend.filter((v) => v.faturamento || v.vendas || v.pecas || v.clientes?.length) : null;
      const salvo = { loja, dia: f.dia, faturamento, vendas, pecas, obs: f.obs.trim() || null, pagamentos: Object.keys(pag).length ? pag : null, vendedoras, malinha: temMalinha ? malinha : null, cadastros, justificativa: [falta.length ? f.just.trim() : "", forcando ? f.forca.trim() : ""].filter(Boolean).join(" · ") || null, forcado_motivo: forcando ? f.forca.trim() : null };
      await salvarCaixa(portal.id, { id, ...salvo });
      // Mês até este dia, sem contar a versão antiga do mesmo dia.
      const antes = dados!.filter((x) => x.id !== id);
      const ate = antes.filter((x) => x.dia <= f.dia && x.dia.slice(0, 7) === f.dia.slice(0, 7) && (x.loja ?? "") === (loja ?? ""));
      const s = somar(ate);
      setEnviar(linkWhats(salvo, { faturamento: s.faturamento + faturamento, dias: s.dias + 1, meta: f.dia.slice(0, 7) === mes ? (tudo!.planoDados ? metaDoPlano(tudo!.planoDados, loja ?? "") : tudo!.meta) : null }));
      setAviso(`Fechamento de ${dia(f.dia)} salvo.`);
      setF(novo(f.loja, f.soTotal));
      if (f.dia.slice(0, 7) !== mes) setMes(f.dia.slice(0, 7));
      else recarregar();
    } catch (x) {
      setErro((x as Error).message);
    } finally {
      setSalvando(false);
    }
  }

  function editar(c: Caixa) {
    setErro(""); setAviso(""); setEnviar(null);
    setF({ id: c.id, dia: c.dia, loja: c.loja ?? "", faturamento: texto(c.faturamento), vendas: String(c.vendas), pecas: String(c.pecas), obs: c.obs ?? "",
      pag: Object.fromEntries(FORMAS.filter((x) => c.pagamentos?.[x.chave]).map((x) => [x.chave, texto(c.pagamentos![x.chave]!)])),
      vale: (c.pagamentos as Record<string, number> | null)?.vale_troca ? texto((c.pagamentos as Record<string, number>).vale_troca) : "",
      vend: Object.fromEntries((c.vendedoras ?? []).map((v) => [v.pessoa_id ?? OUTRAS, { faturamento: texto(v.faturamento), vendas: String(v.vendas), pecas: String(v.pecas) }])),
      // Dia antigo lançado só no total continua só no total.
      soTotal: !c.vendedoras?.length && c.faturamento > 0,
      mal: c.malinha ? { faturamento: texto(c.malinha.faturamento), vendas: String(c.malinha.vendas), pecas: String(c.malinha.pecas), saidas: c.malinha.saidas ? String(c.malinha.saidas) : "" } : { faturamento: "", vendas: "", pecas: "", saidas: "" },
      cad: c.cadastros != null ? String(c.cadastros) : "", just: c.forcado_motivo ? "" : c.justificativa ?? "", forca: "",
      cli: Object.fromEntries((c.vendedoras ?? []).filter((v) => v.pessoa_id && v.clientes?.length).map((v) => [v.pessoa_id as string, textoCompradoras(v.clientes)])) });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function remover(c: Caixa) {
    if (!(await confirmar(`Tirar o fechamento de ${dia(c.dia)}${c.loja ? ` da ${exibirLoja(c.loja)}` : ""}?`))) return;
    try {
      await removerCaixa(c.id);
      if (f.id === c.id) setF(novo(f.loja, f.soTotal));
      recarregar();
    } catch (x) {
      setErro((x as Error).message);
    }
  }

  return (
    <>
      <Titulo titulo="Fechamento de caixa" sub="Todo dia, ao fechar a loja: o que cada vendedora vendeu e as formas de pagamento. Depois é só mandar no WhatsApp. É daqui que saem o Resultado do mês e a performance do Diagnóstico." />
      <CaixaAbas atual="fechar" />
      <AulaDoCaixa />
      {comErro.length > 0 && (
        <div className="aviso mb" role="alert">
          <b style={{ fontSize: "var(--fs-texto)" }}>{comErro.length === 1 ? "1 dia do caixa precisa de correção" : `${comErro.length} dias do caixa precisam de correção`}</b>
          {comErro.map(({ c, p }) => (
            <div key={c.id} className="linha entre mt" style={{ gap: 8, flexWrap: "wrap" }}>
              <span><b>{dia(c.dia)}{c.loja ? ` · ${exibirLoja(c.loja)}` : ""}</b>: {juntar(p)}.</span>
              {vendedora ? <small className="mudo">A gestão corrige.</small> : <button type="button" className="btn p peq" onClick={() => { editar(c); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Corrigir</button>}
            </div>
          ))}
        </div>
      )}

      <form className="card card-borda mb" style={{ ["--c" as string]: "var(--red)" }} onSubmit={salvar}>
        <div className="linha entre">
          <h3 style={{ margin: 0 }}>{f.id ? `Corrigindo ${dia(f.dia)}` : "Lançar o dia"}</h3>
          {f.id && <button type="button" className="btn s peq" onClick={() => setF(novo(f.loja, f.soTotal))}>Cancelar</button>}
        </div>
        <div className="grade" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "0 12px" }}>
          <div>
            <label className="rotulo" htmlFor="cx-dia">Dia</label>
            <input id="cx-dia" type="date" value={f.dia} max={hoje()} onChange={mudar("dia")} required />
          </div>
          {varias && (
            <div>
              <label className="rotulo" htmlFor="cx-loja">Loja</label>
              {/* Com uma loja escolhida no topo, o caixa é só dela; com "As duas lojas", escolher aqui troca a loja do Hub. */}
              <select id="cx-loja" value={f.loja} onChange={(e) => { if (!f.id) setFiltro(e.target.value); else setF({ ...f, loja: e.target.value }); }} required disabled={!!filtro && !f.id} title={filtro && !f.id ? "Para lançar outra loja, troque a loja no topo" : undefined}>
                {!f.loja && <option value="">Escolha a loja</option>}
                {lojas.map((l) => <option key={l} value={l}>{exibirLoja(l)}</option>)}
              </select>
            </div>
          )}
          {!porPessoa && (
            <>
              <div>
                <label className="rotulo" htmlFor="cx-fat">Faturamento (R$)</label>
                <input id="cx-fat" type="text" inputMode="decimal" placeholder="Ex.: 2.340,00" value={f.faturamento} onChange={mudar("faturamento")} style={NUM} />
              </div>
              <div>
                <label className="rotulo" htmlFor="cx-vendas">Número de vendas</label>
                <input id="cx-vendas" type="text" inputMode="numeric" placeholder="Ex.: 12" value={f.vendas} onChange={mudar("vendas")} style={NUM} />
              </div>
              <div>
                <label className="rotulo" htmlFor="cx-pecas">Peças vendidas</label>
                <input id="cx-pecas" type="text" inputMode="numeric" placeholder="Ex.: 25" value={f.pecas} onChange={mudar("pecas")} style={NUM} />
              </div>
            </>
          )}
        </div>
        {porPessoa && (
          <div className="tabela-wrap mt">
            <table className="tabela">
              <thead><tr><th>Quem vendeu</th><th>Faturamento (R$)</th><th>Vendas</th><th>Peças</th><th /></tr></thead>
              <tbody>
                {pessoas.map((p, n) => {
                  const v = linhasVend[n];
                  return (
                    <tr key={p.chave}>
                      <td><b>{p.nome}</b></td>
                      {(["faturamento", "vendas", "pecas"] as const).map((campo) => (
                        <td key={campo}>
                          <input type="text" inputMode={campo === "faturamento" ? "decimal" : "numeric"} aria-label={`${campo} de ${p.nome}`} style={{ ...NUM, minWidth: 80 }}
                            placeholder={campo === "faturamento" ? "0,00" : "0"} value={f.vend[p.chave]?.[campo] ?? ""} onChange={(e) => mudarVend(p.chave, campo, e.target.value)} />
                        </td>
                      ))}
                      <td className="mudo" style={{ fontSize: "var(--fs-apoio)", whiteSpace: "nowrap" }}>{v.vendas > 0 ? <Indicadores {...v} /> : ""}</td>
                    </tr>
                  );
                })}
                <tr>
                  <td><b>Total da loja</b></td>
                  <td style={NUM}><b>{moeda(somaVend.faturamento)}</b></td>
                  <td style={NUM}><b>{somaVend.vendas}</b></td>
                  <td style={NUM}><b>{somaVend.pecas}</b></td>
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
        )}
        {porPessoa && pessoas.length > 1 && (
          <details className="mt" open={Object.values(f.cli).some((t) => t.trim())}>
            <summary><b>Quem comprou hoje</b> <span className="mudo">· vira o pós-venda de amanhã no link de cada vendedora</span></summary>
            <p className="ajuda" style={{ margin: "6px 0" }}>Uma cliente por linha, com o WhatsApp se tiver (ex.: Ana Souza 73 99999-1234). Pode colar a lista do sistema. Não é obrigatório.</p>
            <div className="grade g3" style={{ gap: 10 }}>
              {pessoas.filter((p) => p.chave !== OUTRAS).map((p) => (
                <div key={p.chave}>
                  <label className="rotulo" htmlFor={`cx-cli-${p.chave}`}>{p.nome}</label>
                  <textarea id={`cx-cli-${p.chave}`} rows={3} value={f.cli[p.chave] ?? ""} placeholder="Nome e WhatsApp"
                    onChange={(e) => setF({ ...f, cli: { ...f.cli, [p.chave]: e.target.value } })} />
                </div>
              ))}
            </div>
          </details>
        )}
        <div className="ajuda">
          Vendas = atendimentos que viraram venda (cupons). Peças = total de peças dessas vendas.
          {porPessoa && " \"Outras vendas\" é o que não foi de nenhuma vendedora (a dona, o online)."}
          {equipe.length > 0 && f.soTotal && (
            <> <button type="button" className="link-loja" onClick={() => setF({ ...f, soTotal: false })}>Lançar por vendedora</button></>
          )}
          {!equipe.length && !soCaixa && <> Cadastre o time em <Link className="link-loja" href="/pessoas">Minha equipe</Link> para lançar por vendedora.</>}
        </div>
        <div className="grade mt" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", ...NUM }}>
          <div className="kpi"><small>Total do dia</small><b style={{ fontSize: "var(--fs-secao)" }}>{moeda(valor.faturamento || somaPag)}</b></div>
        </div>
        <label className="rotulo" style={{ marginTop: 10 }}>Formas de pagamento (R$)</label>
        <p className="ajuda" style={{ marginTop: 0 }}>Use o total e as formas da Lista de Vendas do sistema. O Fechamento de Caixa do sistema tira o vale e a devolução do total.</p>
        <div className="grade" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: "0 12px" }}>
          {FORMAS.map((x) => (
            <div key={x.chave}>
              <label className="rotulo" htmlFor={`cx-${x.chave}`} style={{ fontWeight: 400 }}>{x.nome}</label>
              <input id={`cx-${x.chave}`} type="text" inputMode="decimal" placeholder="0,00" value={f.pag[x.chave] ?? ""} style={NUM}
                onChange={(e) => setF({ ...f, pag: { ...f.pag, [x.chave]: e.target.value } })} />
            </div>
          ))}
        </div>
        <div className="mt" data-vale style={{ border: "2px solid var(--orange)", borderRadius: 14, background: "var(--soft)", padding: "10px 14px", marginBottom: 8 }}>
          <label className="rotulo" htmlFor="cx-vale" style={{ marginTop: 0 }}>Vale-troca usado (R$)</label>
          <input id="cx-vale" type="text" inputMode="decimal" placeholder="0,00" value={f.vale} style={{ ...NUM, maxWidth: 220 }} aria-describedby="cx-vale-ajuda" onChange={(e) => setF({ ...f, vale: e.target.value })} />
          <div id="cx-vale-ajuda" className="ajuda" style={{ marginBottom: 0 }}>{AJUDA_VALE}</div>
        </div>
        <div className="ajuda" data-soma-formas style={difere || trava ? { color: "var(--red)" } : undefined}>
          {trava ? trava : somaPag > 0
            ? difere
              ? `Soma das formas: ${moeda(somaPag)}. Está diferente do faturamento (${moeda(valor.faturamento)}): o dia só salva quando bater, ou com o motivo escrito abaixo.`
              : `Soma das formas${vale ? " com o vale-troca" : ""}: ${reais(somaPag)}${valor.faturamento ? " ✓ bate com o faturamento" : " (vira o faturamento do dia)"}.`
            : "Coloque quanto entrou em cada forma. A soma precisa bater com o faturamento."}
        </div>
        <label className="rotulo" htmlFor="cx-obs">Observação</label>
        <input id="cx-obs" type="text" maxLength={500} placeholder="Ex.: chuva forte, ação de sábado, vitrine nova" value={f.obs} onChange={mudar("obs")} />
        {(faltaNoForm.length > 0 || difere) && (valor.faturamento || somaPag) > 0 && (
          <div className="aviso mt" role="status">
            <b>Para fechar assim, falta corrigir: {juntar(difere && !faltaNoForm.some((x) => x.startsWith("as formas de pagamento somam")) ? [...faltaNoForm, `as formas de pagamento somam ${moeda(somaPag)} e o faturamento é ${moeda(valor.faturamento)}`] : faltaNoForm)}.</b>
            <div className="ajuda" style={{ margin: "4px 0 0" }}>Anexou os arquivos do caixa do dia aqui embaixo? Ao salvar, o Hub procura neles primeiro e preenche o que faltar.</div>
            <label className="rotulo" htmlFor="cx-just" style={{ marginTop: 8 }}>Não dá para corrigir agora? Escreva o motivo e feche assim mesmo</label>
            <textarea id="cx-just" rows={2} maxLength={500} placeholder="O motivo foi… Ex.: a maquininha não separa por forma de pagamento; a vendedora não anotou as peças" value={f.just} onChange={(e) => setF({ ...f, just: e.target.value })} />
          </div>
        )}
        {trava && daEquipe && (
          <div className="aviso mt" data-forcar>
            <label className="rotulo" htmlFor="cx-forca" style={{ marginTop: 0 }}>Só a equipe: salvar com a diferença</label>
            <textarea id="cx-forca" rows={2} maxLength={500} placeholder="Por que este dia precisa ser salvo sem bater" value={f.forca} onChange={(e) => setF({ ...f, forca: e.target.value })} />
            <div className="ajuda" style={{ margin: "4px 0 0" }}>Fica registrado o seu nome, a hora e o motivo. A loja não tem esta opção.</div>
          </div>
        )}
        {valor.vendas > 0 && <div className="ajuda mt">Este dia: <Indicadores {...valor} faturamento={valor.faturamento || somaPag} /></div>}
        {erro && <div className="aviso mt" role="alert" style={{ fontWeight: 700, fontSize: "var(--fs-texto)" }}>{erro}</div>}
        {aviso && (
          <div className="aviso ok mt linha entre" role="status">
            <span>{aviso}</span>
            {enviar && <a className="btn p peq" href={enviar} target="_blank" rel="noopener">Enviar no WhatsApp</a>}
          </div>
        )}
        <div className="linha mt" style={{ gap: 8, flexWrap: "wrap" }}>
          <button className="btn p" type="submit" disabled={salvando || (difere && !f.just.trim())} title={difere && !f.just.trim() ? "O faturamento está diferente da soma das formas: corrija ou escreva o motivo" : undefined}>{salvando ? "Salvando…" : trava && daEquipe && f.forca.trim() ? "Forçar e salvar" : f.id ? "Salvar correção" : "Salvar o dia"}</button>
        </div>
        {/* Loja não abriu: salva o dia fechado com o motivo (não fica como caixa faltando nem para corrigir). */}
        <details className="mt">
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>A loja não abriu em {dia(f.dia)}?{feriadoNacional(f.dia) ? ` (${feriadoNacional(f.dia)})` : ""}</summary>
          <p className="ajuda">Domingo e feriado nacional já não contam como caixa faltando. Use aqui para registrar outro dia em que a loja ficou fechada.</p>
          <div className="linha" style={{ gap: 8, flexWrap: "wrap" }}>
            {["Feriado", "Domingo", "Outro motivo"].map((m) => (
              <button key={m} type="button" className="btn s peq" disabled={salvando} onClick={() => fecharDia(m)}>Loja fechada: {m.toLowerCase()}</button>
            ))}
          </div>
        </details>
      </form>

      {varias && !f.loja && <div className="aviso mb">Escolha a loja no topo (ou no formulário) para lançar o caixa e subir os arquivos: o caixa é de uma loja por vez.</div>}
      {(!varias || f.loja) && <LerRelatorioDoCaixa portalId={portal.id} loja={varias ? f.loja : ""} equipe={doTime.map((p) => ({ id: p.id, nome: p.nome, apelidos: p.apelidos }))} aoLancar={recarregar} />}
      {f.dia && (!varias || f.loja) && <ArquivosDoCaixa portalId={portal.id} dia={f.dia} loja={varias ? f.loja : ""} soEnviar={vendedora} />}
      {f.dia && !vendedora && (
        <div className="linha mb" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <button type="button" className="btn s peq" disabled={salvando} onClick={refazerComArquivos}>Refazer {dia(f.dia)} pelos arquivos anexados</button>
          <small className="mudo">Trocou o arquivo ou o dia ficou errado? O Hub lê os arquivos de novo e preenche o formulário para você conferir e salvar.</small>
        </div>
      )}

      {portal.regras_caixa && <RegrasDoCaixa portalId={portal.id} nome={nome} abertoDeInicio={params.get("regras") === "1"} />}
      {/* Login de vendedora: só a loja dela, sem trocar/excluir relatórios e sem os boletos (são da gestão). */}
      {/* Com uma loja escolhida, os relatórios e os boletos são só dela. */}
      <RelatoriosGestao portalId={portal.id} lojas={lojaTravada ? [lojaTravada] : filtro ? [filtro] : portal.lojas ?? []} soEnviar={vendedora} />
      {!vendedora && <BoletosMes portalId={portal.id} lojas={lojaTravada ? [lojaTravada] : filtro ? [filtro] : portal.lojas ?? []} />}

      <div className="linha entre mb">
        <div className="linha" style={{ gap: 6 }}>
          <button type="button" className="btn s peq" aria-label="Mês anterior" onClick={() => setMes(somarMes(mes, -1))}>‹</button>
          <b style={{ minWidth: 150, textAlign: "center" }}>{nomeMes(mes)}</b>
          <button type="button" className="btn s peq" aria-label="Próximo mês" disabled={noMesAtual} onClick={() => setMes(somarMes(mes, 1))}>›</button>
        </div>
        {(!soCaixa || gerente) && <Link className="btn s peq" href={`/gestao/resultado?mes=${mes}`}>Ver o resultado do mês</Link>}
      </div>

      {varias && !lojaTravada && (
        <div className="linha mb" style={{ gap: 8 }} role="group" aria-label="Ver por loja">
          {["", ...lojas].map((l) => (
            <button key={l || "todas"} type="button" className="chip" aria-pressed={filtro === l} onClick={() => setFiltro(l)}
              style={filtro === l ? { background: "var(--ink)", color: "var(--card)", borderColor: "var(--ink)" } : undefined}>
              {l || (lojas.length === 2 ? "As duas lojas" : "Todas as lojas")}
            </button>
          ))}
        </div>
      )}

      <div className="card mb">
        <div className="linha entre">
          <h3 style={{ margin: 0 }}>Total do mês{filtro ? ` · ${filtro}` : ""} <EmAtualizacao portalId={portal.id} superficie="total_mes" /></h3>
          <span className="mudo" style={NUM}>{t.dias} {t.dias === 1 ? "dia lançado" : "dias lançados"}</span>
        </div>
        <div className="grade mt" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", ...NUM }}>
          <div className="kpi"><small>Faturamento</small><b style={{ fontSize: "var(--fs-numero-p)" }}>{moeda(t.faturamento)}</b></div>
          <div className="kpi"><small>Vendas</small><b style={{ fontSize: "var(--fs-numero-p)" }}>{t.vendas}</b></div>
          <div className="kpi"><small>Peças</small><b style={{ fontSize: "var(--fs-numero-p)" }}>{t.pecas}</b></div>
          <div className="kpi"><small>PA</small><b style={{ fontSize: "var(--fs-numero-p)" }}>{t.pa != null ? fmtPa(t.pa) : "—"}</b></div>
          <div className="kpi"><small>Ticket médio</small><b style={{ fontSize: "var(--fs-numero-p)" }}>{t.tkm != null ? moeda(t.tkm) : "—"}</b></div>
          <div className="kpi"><small>Preço médio</small><b style={{ fontSize: "var(--fs-numero-p)" }}>{t.pm != null ? moeda(t.pm) : "—"}</b></div>
        </div>
        {somaMes > 0 && (
          <>
            <h3 className="mt">Formas de pagamento</h3>
            <div className="grade" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", ...NUM }}>
              {FORMAS.map((x) => (
                <div key={x.chave} className="kpi">
                  <small>{x.nome}</small>
                  <b style={{ fontSize: "var(--fs-secao)" }}>{moeda(formasMes[x.chave] ?? 0)}</b>
                  <small className="mudo">{Math.round(((formasMes[x.chave] ?? 0) / somaMes) * 100)}%</small>
                </div>
              ))}
            </div>
            {(formasMes.crediario ?? 0) / somaMes > 0.05 && (
              <div className="ajuda">O crediário passou de 5% do que entrou no mês. Acompanhe o saldo em aberto de cada cliente.</div>
            )}
          </>
        )}
      </div>

      {vendMes.length > 0 && (
        <div className="card mb">
          <h3 style={{ marginTop: 0 }}>Por vendedora no mês{filtro ? ` · ${filtro}` : ""} <EmAtualizacao portalId={portal.id} superficie="metas_vendedoras" /></h3>
          <div className="tabela-wrap">
            <table className="tabela">
              <thead><tr><th>Quem</th><th>Faturamento</th>{tudo.meta && equipe.length > 0 && <th>Meta</th>}<th>Vendas</th><th>Peças</th><th>PA</th><th>Ticket médio</th><th>Preço médio</th></tr></thead>
              <tbody>
                {vendMes.map((v) => {
                  const i = indicadores({ ...v, dias: 1 });
                  // A meta de cada vendedora (ajustada no Plano do mês ou a meta da loja dividida por igual).
                  const meta = v.pessoa_id ? tudo.metas[v.pessoa_id] || null : null;
                  return (
                    <tr key={v.pessoa_id ?? OUTRAS} style={NUM}>
                      <td><b>{v.nome}</b></td>
                      <td>{moeda(v.faturamento)}</td>
                      {tudo.meta && equipe.length > 0 && <td>{meta ? `${moeda(meta)} · ${Math.round((v.faturamento / meta) * 100)}%` : "—"}</td>}
                      <td>{v.vendas}</td>
                      <td>{v.pecas}</td>
                      <td>{i.pa != null ? fmtPa(i.pa) : "—"}</td>
                      <td>{i.tkm != null ? moeda(i.tkm) : "—"}</td>
                      <td>{i.pm != null ? moeda(i.pm) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {tudo.premiacao && <div className="aviso ok mt" style={{ whiteSpace: "pre-wrap" }}><b>Premiação do mês</b>{"\n"}{tudo.premiacao}</div>}
        </div>
      )}

      <div className="card">
        <h3>Dias lançados</h3>
        {!lista.length && <p className="mudo" style={{ margin: 0 }}>Nenhum fechamento em {nomeMes(mes).toLowerCase()}{filtro ? ` na ${filtro}` : ""}.</p>}
        {lista.map((c) => (
          <div key={c.id} className="marcar" style={{ cursor: "default", alignItems: "center" }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <b>{diaDaSemana(c.dia)}, {dia(c.dia).slice(0, 5)}</b>
              {varias && c.loja && <span className="chip" style={{ fontSize: "var(--fs-legenda)", padding: "1px 8px", marginLeft: 8 }}>{exibirLoja(c.loja)}</span>}
              <div style={{ fontSize: "var(--fs-texto-p)", ...NUM }}>
                {moeda(c.faturamento)} · {c.vendas} {c.vendas === 1 ? "venda" : "vendas"} · {c.pecas} {c.pecas === 1 ? "peça" : "peças"}
              </div>
              {c.vendas > 0 && <div className="mudo" style={{ fontSize: "var(--fs-apoio)" }}><Indicadores {...c} /></div>}
              {c.vendedoras && <div className="mudo" style={{ fontSize: "var(--fs-apoio)", ...NUM }}>{c.vendedoras.map((v) => `${v.nome} ${moeda(v.faturamento)}`).join(" · ")}</div>}
              {c.pagamentos && <div className="mudo" style={{ fontSize: "var(--fs-apoio)", ...NUM }}>{textoFormas(c.pagamentos)}</div>}
              {c.obs && <div className="ajuda" style={{ margin: 0 }}>{c.obs}</div>}
              {c.justificativa && <div className="ajuda" style={{ margin: 0 }}>Fechado com motivo: {c.justificativa}{c.forcado_por ? ` (salvo com diferença por ${c.forcado_por})` : ""}</div>}
            </div>
            <div className="linha" style={{ flexWrap: "nowrap", gap: 6 }}>
              <a className="btn s peq" href={linkWhats(c, mesAte(c))} target="_blank" rel="noopener" aria-label={`Enviar o fechamento de ${dia(c.dia)} no WhatsApp`}><Icone nome="wpp" tamanho={16} /></a>
              {!vendedora && <button type="button" className="btn s peq" onClick={() => editar(c)}>Corrigir</button>}
              {!vendedora && <button type="button" className="btn s peq" aria-label={`Tirar o fechamento de ${dia(c.dia)}`} onClick={() => remover(c)}>✕</button>}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

export default function Pagina() {
  return <Suspense fallback={<Carregando />}><FechamentoCaixa /></Suspense>;
}
