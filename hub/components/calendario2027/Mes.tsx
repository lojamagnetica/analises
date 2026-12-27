"use client";

import { useRef, useState } from "react";
import type { PropsModulo } from "@/app/(hub)/cursos/calendario/modulo/page";
import { formatoBR } from "@/lib/numero-br";
import { ETAPAS_DO_MES, salvarVideo, somarDias, totalDeEtapas, vendasNecessarias, type Dia, type Fase, type Opcao } from "@/lib/calendario2027";
import { hoje } from "@/lib/formato";
import { Acao, Anexos, LigacaoComMetodo } from "./Anexos";
import { ListaDeDatas } from "./Material";
import { Barra, BotaoPdf, Campo, Capa, Rico, Tarefa, Video } from "./Partes";

const FASES: Record<Exclude<Fase, "fim">, string> = { curiosidade: "Curiosidade", data: "Data marcada", pronta: "Pronta para comprar", no_ar: "Campanha no ar" };
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const diaMes = (iso: string) => `${iso.slice(8)}/${iso.slice(5, 7)}`;
const dataValida = (v?: string) => (v && /^20\d\d-\d\d-\d\d$/.test(v) ? v : null);
const diaDaSemana = (iso: string) => SEMANA[new Date(`${iso}T12:00:00Z`).getUTCDay()];

function Estrategia({ o, tarefa }: { o: Opcao; tarefa: React.ReactNode }) {
  const x = o.dados;
  return (
    <article className={`c27-cartao c27-op op-${o.letra}`}>
      <header><span className="c27-letra">{o.letra}</span><small>Opção {o.letra}: {o.nome}</small></header>
      <h3 className="c27-h"><Rico t={x.titulo} /></h3>
      <h4>O problema</h4><p>{x.problema}</p>
      <h4>A saída</h4><p>{x.saida}</p>
      {x.escada && <ol className="c27-escada">{x.escada.map(([s, t, n]) => <li key={s}><small>{s}</small><b>{t}</b><span>{n}</span></li>)}</ol>}
      {x.destaque && <div className="c27-destaque"><strong>{x.destaque[0]}</strong>{x.destaque.slice(1).map((t) => <p key={t}><Rico t={t} /></p>)}</div>}
      {x.nota && <p className="c27-nota">{x.nota}</p>}
      {x.pilar && <p className="c27-pilar">Pilar do método: <b>{x.pilar}</b></p>}
      {tarefa}
    </article>
  );
}

type ComAbertura = { o: Opcao; respostas: Record<string, string>; salvar?: (campo: string, valor: string) => Promise<void> };

/** Campanha contada da abertura: a loja marca o dia dela e as datas da preparação e do calendário acompanham. */
function MinhaAbertura({ o, respostas, salvar }: ComAbertura) {
  const campo = `abertura_${o.letra}`;
  return (
    <div className="c27-abertura">
      <Campo rotulo="Minha abertura" tipo="date" valor={respostas[campo] ?? ""} salvar={salvar && ((v) => salvar(campo, v))} />
      {!dataValida(respostas[campo]) && <p className="c27-aviso">Exemplo de datas, com abertura em {diaMes(o.dados.abertura!)}: troque pelas suas.</p>}
    </div>
  );
}

function Preparacao({ o, respostas, salvar }: ComAbertura) {
  const x = o.dados, minha = x.abertura ? dataValida(respostas[`abertura_${o.letra}`]) : null;
  const quando = (i: number, d: string) => (minha && x.preparacao_dias ? diaMes(somarDias(minha, x.preparacao_dias[i])) : d);
  return (
    <article className={`c27-cartao c27-op op-${o.letra}`}>
      <header><span className="c27-letra">{o.letra}</span><b>{o.nome}</b></header>
      {x.abertura && <MinhaAbertura o={o} respostas={respostas} salvar={salvar} />}
      <ol className={`c27-prep${x.abertura && !minha ? " exemplo" : ""}`}>{x.preparacao.map(([d, q, t], i, l) => <li key={d + q} className={i === l.length - 1 ? "abre" : ""}><strong>{quando(i, d)}</strong><small>{q}</small><p>{t}</p></li>)}</ol>
    </article>
  );
}

function DiaADia({ o, respostas, salvar }: ComAbertura) {
  const agora = hoje(), x = o.dados, minha = x.abertura ? dataValida(respostas[`abertura_${o.letra}`]) : null;
  const dataDe = (d: Dia) => d.data ?? (minha && d.salto != null ? somarDias(minha, d.salto) : null);
  return (
    <article className={`c27-cartao c27-op op-${o.letra}`}>
      <header><span className="c27-letra">{o.letra}</span><b>{o.nome}, <em>dia a dia</em></b></header>
      {x.dias_antes && <p>{x.dias_antes}</p>}
      {x.abertura && <MinhaAbertura o={o} respostas={respostas} salvar={salvar} />}
      <ul className="c27-legenda">{(Object.keys(FASES) as (keyof typeof FASES)[]).map((f) => <li key={f}><i className={`fase-${f}`} />{FASES[f]}</li>)}</ul>
      <ol className="c27-dias">{x.dias.map((d) => {
        const data = dataDe(d), semana = data && (data === agora ? "hoje" : diaDaSemana(data));
        return (
          <li key={d.quando ?? d.data} className={`fase-${d.fase}${data === agora ? " hoje" : ""}`}>
            <div><strong>{d.quando ?? diaMes(data!)}</strong>{data && <small>{d.quando ? `${diaMes(data)}, ${semana}` : semana}</small>}<i>{d.canal}</i></div>
            <p>{d.texto}</p>
          </li>);
      })}</ol>
      {x.dias_depois && <p><b>{x.dias_depois[0]}:</b> {x.dias_depois[1]}</p>}
      {x.pos_venda && <><h4>Pós-venda</h4><p>{x.pos_venda}</p></>}
    </article>
  );
}

/** Mês ainda sem a aula completa: as opções, para quem é cada uma e as datas. */
function MesEmMontagem({ d, equipe, recarregar }: PropsModulo) {
  const m = d.modulo!, x = d.conteudo!.dados;
  return (
    <>
      <header className="c27-mes-topo"><small>Módulo {m.id}</small><h1>{m.titulo}</h1></header>
      <Capa url={d.capa} titulo={`${m.titulo}: ${m.resumo ?? ""}`} />
      <p className="c27-aviso">A aula completa deste mês entra em breve. Por enquanto, veja as opções e as datas.</p>
      <h2>As opções <em>do mês</em></h2>
      <div className={`c27-lado${d.opcoes.length > 2 ? " tres" : ""}`}>{d.opcoes.map((o) => (
        <article key={o.letra} className={`c27-escolha op-${o.letra}`}><header><span className="c27-letra">{o.letra}</span><b>{o.nome}</b></header><p>{o.dados.para_quem}</p></article>))}</div>
      <div className="c27-cartao"><h2>As datas <em>do mês</em></h2><ListaDeDatas datas={x.datas ?? []} /></div>
      <Anexos ids={x.anexos} d={d} equipe={equipe} recarregar={recarregar} />
    </>
  );
}

export function Mes(p: PropsModulo) {
  return p.d.conteudo!.dados.base ? <MesEmMontagem {...p} /> : <MesCompleto {...p} />;
}

function MesCompleto({ d, respostas, feitas, equipe, salvar, marcar, recarregar }: PropsModulo) {
  const m = d.modulo!, c = d.conteudo!, x = c.dados, ex = x.exemplos ?? {};
  const [etapa, setEtapa] = useState(1);
  const [verOutra, setVerOutra] = useState<string | null>(null);
  const topo = useRef<HTMLDivElement>(null);
  const escolhida = d.opcoes.find((o) => o.letra === respostas.opcao);
  // Escolheu: as etapas 4, 5 e 7 mostram só a dela, com o botão para espiar a outra. Sem escolha, mostram todas.
  const naTela = escolhida ? [d.opcoes.find((o) => o.letra === verOutra) ?? escolhida] : d.opcoes;
  const ir = (n: number) => { setEtapa(n); setVerOutra(null); requestAnimationFrame(() => topo.current?.scrollIntoView({ behavior: "smooth", block: "start" })); };
  const guardar = (campo: string) => salvar && ((v: string) => salvar(campo, v));
  const tarefa = (n: number, texto?: React.ReactNode) => texto ? <Tarefa texto={texto} feita={feitas.includes(String(n))} marcar={marcar ? (s) => marcar(String(n), s) : undefined} /> : null;
  const daOpcao = (campo: "tarefa_estrategia" | "tarefa_dias") => escolhida ? naTela[0].dados[campo] : <>{d.opcoes.map((o) => <span key={o.letra} className="c27-tarefa-op"><b>{o.letra}</b> {o.dados[campo]}</span>)}</>;
  const escolher = (letra: string) => { setVerOutra(null); void salvar?.("opcao", letra).catch(() => undefined); };
  const trocaDeOpcao = !escolhida
    ? <p className="c27-aviso">Você ainda não marcou a opção do mês. <button type="button" onClick={() => ir(3)}>Escolher agora</button></p>
    : <div className="c27-outra"><span>Sua opção: <b>{escolhida.letra}, {escolhida.nome}</b></span>
        {d.opcoes.filter((o) => o.letra !== naTela[0].letra).map((o) => <button key={o.letra} type="button" className="c27-btn fino" onClick={() => setVerOutra(o.letra === escolhida.letra ? null : o.letra)}>{o.letra === escolhida.letra ? "Voltar para a minha" : `Ver a opção ${o.letra}`}</button>)}</div>;
  const meta = respostas.meta ?? "", ticket = respostas.ticket ?? "";
  const necessarias = vendasNecessarias(meta, ticket);
  const foraDoFormato = (v: string) => (formatoBR(v) ? null : "Escreva como 100.000 ou 250,00.");
  const opcoesDeEscolha = (
    <div className="c27-marcar" role="radiogroup" aria-label="Minha opção">
      {d.opcoes.map((o) => <button key={o.letra} type="button" role="radio" aria-checked={escolhida?.letra === o.letra} disabled={!salvar} className={`op-${o.letra}`} onClick={() => escolher(o.letra)}><b>{o.letra}</b><span>{o.nome}</span>{escolhida?.letra === o.letra && <i>✓</i>}</button>)}
    </div>
  );

  return (
    <>
      <header className="c27-mes-topo"><small>Módulo {m.id}</small><h1>{m.titulo}</h1></header>
      <Video url={c.video_url} titulo={`${m.titulo}: ${m.resumo ?? ""}`} capa={d.capa} editar={equipe ? async (url) => { await salvarVideo({ modulo: m.id }, url); recarregar(); } : undefined} />
      <div className="c27-linha">
        {c.pdf_branco && <BotaoPdf caminho={c.pdf_branco} nome={`${m.titulo.toLowerCase()}-guia.pdf`}>Baixar o guia do mês</BotaoPdf>}
        {c.pdf_exemplo && <BotaoPdf fino caminho={c.pdf_exemplo} nome={`${m.titulo.toLowerCase()}-exemplo.pdf`}>Ver exemplo preenchido</BotaoPdf>}
      </div>
      <Anexos ids={x.anexos} d={d} equipe={equipe} recarregar={recarregar} />
      {x.acao && <Acao texto={x.acao} />}
      <Barra feitas={feitas.length} total={totalDeEtapas(m.id)} />
      {!salvar && <p className="c27-aviso">Você está vendo como equipe. Abra o portal de uma loja para preencher.</p>}

      <div ref={topo} className="c27-etapas-ancora" />
      <nav className="c27-etapas" aria-label="Etapas do mês">
        {ETAPAS_DO_MES.map((t, i) => <button key={t} type="button" aria-current={etapa === i + 1 ? "step" : undefined} onClick={() => ir(i + 1)}><b>{feitas.includes(String(i + 1)) ? "✓" : i + 1}</b>{t}</button>)}
      </nav>

      <section className="c27-etapa" key={etapa}>
        {etapa === 1 && <>
          <div className="c27-cartao">
            <h2>{m.titulo}: <em>objetivo e datas</em></h2>
            <p className="c27-grande">Objetivo: {x.objetivo}</p>
            <h3>As datas do mês</h3>
            <ListaDeDatas datas={x.datas ?? []} />
          </div>
          {tarefa(1, x.tarefas?.["1"])}
        </>}
        {etapa === 2 && <>
          <h2>As opções <em>lado a lado</em></h2>
          <div className={`c27-lado${d.opcoes.length > 2 ? " tres" : ""}`}>{d.opcoes.map((o) => <Estrategia key={o.letra} o={o} tarefa={null} />)}</div>
          {tarefa(2, daOpcao("tarefa_estrategia"))}
        </>}
        {etapa === 3 && <>
          <h2><Rico t={x.escolha?.titulo ?? "Qual escolher"} /></h2>
          <p className="c27-grande">{x.escolha?.texto}</p>
          <div className={`c27-lado${d.opcoes.length > 2 ? " tres" : ""}`}>{d.opcoes.map((o) => (
            <article key={o.letra} className={`c27-escolha op-${o.letra}${escolhida?.letra === o.letra ? " marcada" : ""}`}>
              <header><span className="c27-letra">{o.letra}</span><b>{o.nome}</b></header>
              {o.dados.para_quem && <p>{o.dados.para_quem}</p>}
              <p>É pra sua loja se:</p>
              <ul>{o.dados.para.map((t) => <li key={t}>{t}</li>)}</ul>
              <button type="button" className="c27-btn" disabled={!salvar} aria-pressed={escolhida?.letra === o.letra} onClick={() => escolher(o.letra)}>{escolhida?.letra === o.letra ? "✓ Minha opção" : `Escolher a opção ${o.letra}`}</button>
            </article>))}</div>
          {tarefa(3, x.tarefas?.["3"])}
        </>}
        {etapa === 4 && <>
          <h2>Comece pela data de abrir e volte <em>de trás pra frente</em></h2>
          {trocaDeOpcao}
          {naTela.map((o) => <Preparacao key={o.letra} o={o} respostas={respostas} salvar={salvar} />)}
          {x.comecou_agora && <div className="c27-cartao"><h3>Começou <em>agora?</em></h3><p>Ainda dá. Faça nesta ordem.</p><ol className="c27-prep">{x.comecou_agora.map(([dia, t]) => <li key={dia}><strong>{dia}</strong><p>{t}</p></li>)}</ol></div>}
          {tarefa(4, x.tarefas?.["4"])}
        </>}
        {etapa === 5 && <>
          <h2>O calendário, <em>dia a dia</em></h2>
          {trocaDeOpcao}
          {naTela.map((o) => <DiaADia key={o.letra} o={o} respostas={respostas} salvar={salvar} />)}
          {tarefa(5, daOpcao("tarefa_dias"))}
        </>}
        {etapa === 6 && <>
          <div className="c27-cartao c27-erros">
            <h2>O erro que derruba <em>o mês</em></h2>
            {d.opcoes.map((o) => <div key={o.letra}><span className="c27-letra">{o.letra}</span><div><b>{o.dados.erro[0]}</b><p>{o.dados.erro[1]}</p></div></div>)}
          </div>
          <div className="c27-cartao">
            <h2>O que <em>medir</em></h2>
            <dl className="c27-medir">{(x.medir ?? []).map(([t, s]) => <div key={t}><dt>{t}</dt><dd>{s}</dd></div>)}</dl>
            {x.medir_nota && <p className="c27-nota">{x.medir_nota}</p>}
          </div>
          {tarefa(6, x.tarefas?.["6"])}
        </>}
        {etapa === 7 && <>
          <div className="c27-cartao">
            <h2>{m.titulo} <em>na sua loja</em></h2>
            <p className="c27-breve">Em cinza, o exemplo: meta de R$ 100 mil, ticket de R$ 250. O que você escrever salva sozinho.</p>
            <h4>Minha opção</h4>
            {escolhida ? trocaDeOpcao : opcoesDeEscolha}
            {verOutra && <p className="c27-nota">Opção {naTela[0].letra}, {naTela[0].nome}: {naTela[0].dados.para.join("; ")}.</p>}
            {escolhida && <button type="button" className="c27-equipe-link" onClick={() => ir(3)}>Trocar a minha opção</button>}
            <div className="c27-campos">
              <div className="inteiro"><Campo rotulo="Meu objetivo neste mês" valor={respostas.objetivo ?? ""} exemplo={ex.objetivo} salvar={guardar("objetivo")} /></div>
              <Campo rotulo="Meta em R$" prefixo="R$" numerico valor={meta} exemplo={ex.meta} salvar={guardar("meta")} ajuda={foraDoFormato(meta)} />
              <Campo rotulo="Ticket médio" prefixo="R$" numerico valor={ticket} exemplo={ex.ticket} salvar={guardar("ticket")} ajuda={foraDoFormato(ticket)} />
              <div className="c27-conta" aria-live="polite"><span>Vendas necessárias</span><strong className={necessarias == null ? "exemplo" : ""}>{necessarias == null ? ex.vendas_necessarias : necessarias.toLocaleString("pt-BR")}</strong><small>meta ÷ ticket médio</small></div>
              <Campo rotulo="Quantas pessoas precisam ver" valor={respostas.pessoas ?? ""} exemplo={ex.pessoas} salvar={guardar("pessoas")} />
              <div className="inteiro"><Campo rotulo="Peças da campanha" linhas={4} valor={respostas.pecas ?? ""} exemplo={ex.pecas} salvar={guardar("pecas")} /></div>
              <Campo rotulo="Tudo pronto" valor={respostas.tudo_pronto ?? ""} exemplo={ex.tudo_pronto} salvar={guardar("tudo_pronto")} />
              <Campo rotulo="Aquece" valor={respostas.aquece ?? ""} exemplo={ex.aquece} salvar={guardar("aquece")} />
              <Campo rotulo="Abre" valor={respostas.abre ?? ""} exemplo={ex.abre} salvar={guardar("abre")} />
              <Campo rotulo="Encerra" valor={respostas.encerra ?? ""} exemplo={ex.encerra} salvar={guardar("encerra")} />
              <div className="inteiro"><Campo rotulo="Benefício (um só)" valor={respostas.beneficio ?? ""} exemplo={ex.beneficio} salvar={guardar("beneficio")} /></div>
            </div>
          </div>
          <div className="c27-cartao c27-resultado">
            <h2>Resultado</h2>
            <div className="c27-campos">
              <Campo rotulo="Faturou" prefixo="R$" numerico valor={respostas.faturou ?? ""} exemplo={ex.faturou} salvar={guardar("faturou")} />
              <Campo rotulo="Vendas" numerico valor={respostas.vendas ?? ""} exemplo={ex.vendas} salvar={guardar("vendas")} />
              <Campo rotulo="Peças que saíram" numerico valor={respostas.pecas_sairam ?? ""} exemplo={ex.pecas_sairam} salvar={guardar("pecas_sairam")} />
              <Campo rotulo={`${m.titulo} do ano passado`} prefixo="R$" numerico valor={respostas.ano_passado ?? ""} exemplo={ex.ano_passado} salvar={guardar("ano_passado")} />
            </div>
          </div>
          {tarefa(7, x.tarefas?.["7"])}
        </>}
      </section>
      {x.metodo && <LigacaoComMetodo m={x.metodo} />}
      <div className="c27-linha entre">
        {etapa > 1 ? <button type="button" className="c27-btn fino" onClick={() => ir(etapa - 1)}>← {ETAPAS_DO_MES[etapa - 2]}</button> : <span />}
        {etapa < 7 && <button type="button" className="c27-btn" onClick={() => ir(etapa + 1)}>{ETAPAS_DO_MES[etapa]} →</button>}
      </div>
    </>
  );
}
