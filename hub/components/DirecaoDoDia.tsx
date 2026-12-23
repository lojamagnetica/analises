"use client";

// Início da loja como direção do dia (método da Camilla): em segundos, como a loja está, o que importa hoje e o que fazer.
// Hoje (ritmo do dia + a ação nº 1) · Sua semana (lista única de pendências) · Suas 4 frentes · Seu mês.
// Regra: nenhum número sem a frase do que ele significa e o botão do que fazer. Contas em lib/direcao-calculo.ts.
import { EmAtualizacao } from "@/components/EmAtualizacao";
import Link from "next/link";
import { useState } from "react";
import { Icone } from "@/components/Icone";
import { useDados, useHub } from "@/lib/hub";
import { dataCurta, dataHora, moeda } from "@/lib/formato";
import { marcarCombinado } from "@/lib/combinados";
import { gravarAtalhoVisto } from "@/lib/atalho-visto";
import { marcarVisto, podeMarcarVisto } from "@/lib/atalho-novo";
import { buscarDirecao, type Direcao, type OpcoesDirecao } from "@/lib/direcao";
import { fraseDoRitmo } from "@/lib/meu-dia";
import { atrasada, paraHoje, type Cor, type Curva, type Pend } from "@/lib/direcao-calculo";

const ICONE_FRENTE = { estoque: "box", pessoas: "users", clientes: "heart", conteudo: "insta" } as const;
const NOME_COR: Record<Cor, string> = { vermelho: "Urgente", amarelo: "Atenção", verde: "Em dia", apagada: "Sem fonte" };
const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const semanaDia = (d: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", weekday: "long" }).format(new Date(`${d}T12:00:00Z`)).replace("-feira", "");

/** Semáforo de 3 luzes: a posição acesa diz o estado (a cor fica na paleta do Hub), com o rótulo escrito. */
function Semaforo({ cor }: { cor: Cor }) {
  return (
    <span className={`semaforo ${cor}`} title={NOME_COR[cor]}>
      <i className={cor === "vermelho" ? "acesa" : ""} /><i className={cor === "amarelo" ? "acesa" : ""} /><i className={cor === "verde" ? "acesa" : ""} />
      <small>{NOME_COR[cor]}</small>
    </span>
  );
}

/** Curva do mês: a venda de cada dia em barras e a linha do ritmo que a meta pede por dia.
 *  No dia que ficou abaixo da linha, o vão até ela aparece (o que faltou); hoje (ainda aberto) sai só com o contorno. */
function CurvaDoMes({ curva }: { curva: Curva }) {
  const L = 10, H = 100;
  const y = (v: number) => H - (v / curva.teto) * (H - 6);
  const fim = curva.dias.length;
  return (
    <figure className="dd-curva" aria-label="Venda de cada dia do mês e o ritmo esperado">
      <svg viewBox={`0 0 ${fim * L} ${H}`} preserveAspectRatio="none" role="img">
        {curva.dias.map((d, i) => {
          const rot = `${ddmm(d.dia)}: ${d.domingo && !d.valor ? "domingo" : d.semCaixa && !d.futuro && !d.hoje ? "sem caixa lançado" : moeda(d.valor)}${d.abaixo ? " · abaixo do ritmo" : ""}${d.hoje ? " · hoje, ainda aberto" : ""}`;
          if (d.futuro || d.semCaixa || (d.hoje && !d.valor) || (d.domingo && !d.valor)) return <rect key={d.dia} className="dd-c-vazio" x={i * L + 2} y={H - 2} width={L - 4} height={2}><title>{rot}</title></rect>;
          const topo = Math.min(y(d.valor), H - 2);
          return (
            <g key={d.dia}>
              {/* O que faltou para o ritmo naquele dia: o vão entre a barra e a linha. */}
              {d.abaixo && curva.alvo ? <rect className="dd-c-falta" x={i * L + 1.5} y={y(curva.alvo)} width={L - 3} height={topo - y(curva.alvo)} /> : null}
              <rect className={d.hoje ? "dd-c-hoje" : "dd-c-barra"} x={i * L + 1.5} y={topo} width={L - 3} height={H - topo} rx={1.5}><title>{rot}</title></rect>
            </g>
          );
        })}
        {curva.alvo ? <line className="dd-c-ritmo" x1={0} x2={fim * L} y1={y(curva.alvo)} y2={y(curva.alvo)} vectorEffect="non-scaling-stroke" /> : null}
      </svg>
      <div className="dd-curva-eixo"><span>01</span><span>15</span><span>{String(fim).padStart(2, "0")}</span></div>
      <figcaption>
        <span><i className="dd-leg-barra" />venda do dia</span>
        {curva.alvo ? <span><i className="dd-leg-ritmo" />ritmo da meta: {moeda(curva.alvo)} por dia</span> : null}
        {curva.alvo && curva.diasFechados ? <span><i className="dd-leg-falta" />o que faltou: {curva.diasAbaixo} de {curva.diasFechados} {curva.diasFechados === 1 ? "dia lançado" : "dias lançados"} abaixo do ritmo</span> : null}
      </figcaption>
    </figure>
  );
}

function Prazo({ p, hoje }: { p: Pend; hoje: string }) {
  if (!p.prazo) return <span className="prazo sem">sem prazo</span>;
  if (atrasada(p, hoje)) return <span className="prazo atrasado">venceu {ddmm(p.prazo)}</span>;
  if (paraHoje(p, hoje)) return <span className="prazo hoje">hoje</span>;
  return <span className="prazo">até {ddmm(p.prazo)}</span>;
}

function Botao({ href, children, principal = false, onClick }: { href: string; children: React.ReactNode; principal?: boolean; onClick?: () => void }) {
  const cls = `btn ${principal ? "p" : "s"} peq`;
  if (/^https?:/.test(href)) return <a className={cls} href={href} target="_blank" rel="noopener" onClick={onClick}>{children} ↗</a>;
  return <Link className={cls} href={href} onClick={onClick}>{children}</Link>;
}

export function DirecaoDoDia(props: OpcoesDirecao) {
  const daEquipe = useHub().equipe;
  const { dados, recarregar } = useDados<Direcao | string>(() => buscarDirecao(props).catch((e: Error) => e.message || "erro"),
    [props.portalId, props.loja, props.modo.solo, props.modo.vendaDiaria, props.campanha, props.ocultos.join("|")]);
  const [todas, setTodas] = useState(false);
  const [erro, setErro] = useState("");
  if (dados == null) return <div className="direcao carregando mt" aria-busy="true"><div className="dd-esqueleto" /><div className="dd-esqueleto" /></div>;
  if (typeof dados === "string") return <div className="aviso mt">Não deu para montar a direção do dia agora. Atualize a página.</div>;
  const d = dados, p = d.placar;
  const lista = todas ? d.semana : d.semana.slice(0, 6);
  const atrasadas = d.semana.filter((x) => atrasada(x, d.hoje)).length;

  const feito = async (id: string) => {
    setErro("");
    const { error } = await marcarCombinado(id, true);
    if (error) setErro("Não deu para marcar. Tente de novo."); else recarregar();
  };
  const abriuLeitura = () => {
    if (!podeMarcarVisto(daEquipe)) return;
    const em = marcarVisto(props.portalId, "/leitura");
    gravarAtalhoVisto(props.portalId, "/leitura", em).catch(() => undefined);
  };
  const feitoPct = p.meta ? Math.round((p.vendido / p.meta) * 100) : 0;
  const deveriaPct = Math.round(p.esperado * 100);

  return (
    <div className="direcao mt">
      {/* 1. HOJE: o ritmo do dia e a ação nº 1, em destaque único. */}
      <section className="dd-hoje" aria-label="Hoje">
        <div className="dd-ritmo">
          <span className="dd-rotulo">Hoje · {semanaDia(d.hoje)}, {ddmm(d.hoje)}</span>
          {p.meta ? (
            <>
              <div className="dd-num">{moeda(p.metaHoje ?? 0)}</div>
              <p className="dd-frase">
                {p.ontem != null
                  ? p.metaOntem
                    ? p.ontem >= p.metaOntem
                      ? <>é a meta de hoje. Ontem a loja fez <b>{moeda(p.ontem)}</b> e bateu a meta do dia.</>
                      : <>é a meta de hoje. Ontem a loja fez <b>{moeda(p.ontem)}</b>, <b className="dd-alerta">{moeda(p.metaOntem - p.ontem)} abaixo</b> da meta de ontem ({moeda(p.metaOntem)}): a diferença entrou aqui.</>
                    : <>é a meta de hoje. Ontem a loja fez <b>{moeda(p.ontem)}</b>.</>
                  : <>é a meta de hoje. <b className="dd-alerta">O caixa de ontem não foi lançado</b>: sem ele, esta meta não está certa.</>}
              </p>
              {p.deHoje > 0 && <small className="dd-sub">Já lançado hoje: {moeda(p.deHoje)} · faltam {moeda(Math.max(0, (p.metaHoje ?? 0) - p.deHoje))}</small>}
            </>
          ) : (
            <>
              <div className="dd-num dd-num-apagado">Sem meta</div>
              <p className="dd-frase">Sem a meta do mês, o Hub não calcula quanto a loja precisa vender hoje.</p>
              <Botao href={`/planeje/mes?m=${d.hoje.slice(0, 7)}`}>Definir a meta</Botao>
            </>
          )}
        </div>
        <div className={`dd-acao${d.acao?.urgente ? " urgente" : ""}`}>
          <span className="dd-rotulo">Ação nº 1 do dia</span>
          {d.acao ? (
            <>
              <h2>{d.acao.titulo}</h2>
              <p>{d.acao.porque}</p>
              <div className="linha" style={{ gap: 10, flexWrap: "wrap" }}>
                <Botao href={d.acao.href} principal>{d.acao.botao}</Botao>
                {d.fila.length > 1 && <small className="dd-depois">Resolvida esta, a próxima aparece aqui.</small>}
              </div>
            </>
          ) : (
            <>
              <h2>Tudo em dia. Hoje é dia de vender.</h2>
              <p>Nada travando a loja: siga a rotina de hoje e a direção do time.</p>
              <Botao href="/inicio#meu-dia" principal>Ver a rotina de hoje</Botao>
            </>
          )}
        </div>
      </section>

      {/* 2. SUA SEMANA: tudo o que está pendente com a loja, num lugar só, por prazo. */}
      <section className="dd-bloco" aria-label="Sua semana">
        <div className="dd-cab">
          <h3>Sua semana</h3>
          <small className="mudo">{d.semana.length ? `${d.semana.length} ${d.semana.length === 1 ? "pendência" : "pendências"}${atrasadas ? ` · ${atrasadas} ${atrasadas === 1 ? "venceu" : "venceram"}` : ""}` : "nada pendente"}</small>
        </div>
        {erro && <div className="aviso mb">{erro}</div>}
        {!d.semana.length ? (
          <p className="dd-vazio">Nada pendente com a loja esta semana. Tudo o que a equipe acompanhar aparece aqui, com o prazo.</p>
        ) : (
          <ul className="dd-lista">
            {lista.map((x) => (
              <li key={x.chave} className={atrasada(x, d.hoje) ? "atrasada" : ""}>
                <div className="dd-item">
                  <span className="dd-item-texto">{x.texto}</span>
                  {x.detalhe && <small className="mudo">{x.detalhe}</small>}
                </div>
                <Prazo p={x} hoje={d.hoje} />
                <span className="dd-item-acoes">
                  {x.combinadoId && <button type="button" className="btn s peq" onClick={() => feito(x.combinadoId!)}><Icone nome="check" tamanho={14} /> Feito</button>}
                  {/* Só a equipe vê: as outras saídas reais (cancelar, reagendar, excluir) ficam em Leituras da semana, abaixo da análise. */}
                  {daEquipe && x.combinadoId && <Link className="btn s peq" href={`/equipe/leituras?loja=${props.portalId}#ajustes-da-semana`}>Ajustar</Link>}
                  {x.href && x.botao && <Botao href={x.href}>{x.botao}</Botao>}
                </span>
              </li>
            ))}
          </ul>
        )}
        {d.semana.length > 6 && <button type="button" className="link-loja dd-mais" onClick={() => setTodas(!todas)}>{todas ? "Ver menos" : `Ver todas (${d.semana.length})`}</button>}
      </section>

      {/* 3. SUAS 4 FRENTES: semáforo e uma frase; sem fonte, o caminho de ativação. */}
      <section className="dd-bloco" aria-label="Suas 4 frentes">
        <div className="dd-cab"><h3>Suas 4 frentes</h3></div>
        <div className="dd-frentes">
          {d.frentes.map((f) => (
            <div key={f.id} className={`dd-frente ${f.cor}`}>
              <div className="linha entre" style={{ gap: 8 }}>
                <span className="dd-frente-nome"><Icone nome={ICONE_FRENTE[f.id]} tamanho={16} />{f.nome}</span>
                <Semaforo cor={f.cor} />
              </div>
              <p>{f.frase}</p>
              <Link className="link-loja dd-frente-link" href={f.href}>{f.botao} →</Link>
            </div>
          ))}
        </div>
      </section>

      {/* 4. SEU MÊS: ritmo, projeção, a leitura da semana e a próxima reunião. */}
      <section className="dd-bloco dd-mes" aria-label="Seu mês">
        <div className="dd-cab"><h3>Seu mês</h3><EmAtualizacao portalId={props.portalId} superficie="total_mes" />{p.meta ? <small className="mudo">meta {moeda(p.meta)}</small> : null}</div>
        {/* Ordem de leitura (23/12/2026): vendido até hoje, quanto falta, as duas linhas de apoio e, depois, o gráfico.
            Os números são os da conta única da G2a (placar: venda_do_mes e metaDoPlano); nenhuma conta nova. */}
        <div className="dd-mes-nums">
          <div className="dd-mes-vendido" data-vendido-mes><span className="dd-num-g">{moeda(p.vendido)}</span> <span className="dd-mes-rot">vendidos até hoje</span></div>
          {p.meta ? (p.vendido < p.meta
            ? <div className="dd-mes-falta" data-falta-mes>Faltam {moeda(p.meta - p.vendido)}</div>
            : <div className="dd-mes-falta dd-ok" data-falta-mes>Meta batida · {moeda(p.vendido - p.meta)} acima da meta</div>) : null}
          {p.meta ? <small className="dd-mes-apoio" data-frase-ritmo>Meta {moeda(p.meta)} · <span className={feitoPct >= deveriaPct ? "dd-ok" : "dd-alerta"}>{fraseDoRitmo(p)}</span></small> : null}
          {p.meta && d.mes.projecao != null ? (
            <small className="dd-mes-apoio">Projeção: {moeda(d.mes.projecao)} ({Math.round((d.mes.projecao / p.meta) * 100)}% da meta){p.vendido < p.meta && p.metaHoje ? ` · faltam ${moeda(p.metaHoje)} por dia` : ""}</small>
          ) : null}
        </div>
        <CurvaDoMes curva={d.mes.curva} />
        <p className="dd-frase">{d.mes.frase}</p>
        <Botao href={p.meta ? "/gestao/resultado" : `/planeje/mes?m=${d.hoje.slice(0, 7)}`}>{p.meta ? "Ver o resultado do mês" : "Definir a meta"}</Botao>
        <div className="dd-mes-grade">
          <div className="dd-mes-lado">
            <div className="dd-mini">
              <span className="dd-mini-rot"><Icone nome="chart" tamanho={15} />Leitura da semana{d.mes.leitura?.nova && <span className="selo-novo">novo</span>}</span>
              {d.mes.leitura
                ? d.mes.leitura.aviso
                  ? <><p><b>Sua Leitura da semana não foi realizada:</b> o caixa da semana não chegou completo. Veja o que faltou.</p>
                      <Botao href="/leitura" principal={d.mes.leitura.nova} onClick={abriuLeitura}>Ver o que faltou</Botao></>
                  : <><p>{d.mes.leitura.nova ? "A sua Leitura da semana saiu: abra e veja o que fazer." : `A Leitura da semana de ${dataCurta(d.mes.leitura.semana)} está aberta para você rever.`}</p>
                    <Botao href="/leitura" principal={d.mes.leitura.nova} onClick={abriuLeitura}>Abrir a leitura</Botao></>
                : <p className="mudo">A Leitura sai na segunda de manhã para as lojas com o caixa da semana 100% lançado até sábado.</p>}
            </div>
            <div className="dd-mini">
              <span className="dd-mini-rot"><Icone nome="cal" tamanho={15} />Próxima reunião</span>
              {d.mes.reuniao
                ? <><p><b>{dataHora(d.mes.reuniao.data)}</b> · {d.mes.reuniao.titulo}{/claudia/i.test(d.mes.reuniao.titulo) ? "" : " com a Camilla"}</p>
                    {d.mes.reuniao.meet_url ? <Botao href={d.mes.reuniao.meet_url} principal>Entrar no Meet</Botao> : <Botao href="/reunioes">Ver as reuniões</Botao>}</>
                : <><p className="mudo">Nenhuma reunião marcada.</p><Botao href="/reunioes">Ver as reuniões</Botao></>}
            </div>
          </div>
        </div>
        {p.origem && <small className="mudo dd-mes-fonte">Fonte: {p.origem}</small>}
      </section>
    </div>
  );
}
