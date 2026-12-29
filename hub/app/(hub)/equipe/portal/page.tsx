"use client";

import { confirmar, avisar } from "@/components/Confirmar";
import { SEGMENTOS, gravarSegmentos, nomeSegmento, segmentoDaLoja, segmentosDaLoja, type Segmento } from "@/lib/capa";
import Link from "next/link";
import { NovaTarefaPlano } from "@/components/NovaTarefaPlano";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnotacoesDaCliente } from "@/components/Anotacoes";
import { CamposPortal } from "@/components/CamposPortal";
import { Copiar } from "@/components/Copiar";
import { FichaLoja } from "@/components/FichaLoja";
import { FocoPorLoja } from "@/components/FocoPorLoja";
import { LinkAcesso } from "@/components/LinkAcesso";
import { LinhaDoTempo } from "@/components/LinhaDoTempo";
import { PendenciasDoPortal } from "@/components/Pendencias";
import { PerfilDoLojista } from "@/components/PerfilDoLojista";
import { RascunhoReuniao } from "@/components/RascunhoReuniao";
import { periodoDoMes } from "@/lib/periodo-plano";
import { Titulo } from "@/components/Titulo";
import { CHAVE_RESULTADO, Carregando, JEITO_ANTIGO, useDados, useEquipe, type Portal } from "@/lib/hub";
import { supabaseBrowser } from "@/lib/supabase/client";
import { ETAPAS, tituloMes, type Respostas } from "@/lib/conteudo";
import { TituloMesPlano } from "@/components/TituloMesPlano";
import { dataHora, haQuanto, isoParaLocal, quandoReuniao } from "@/lib/formato";
import { concluirEntrada, liberarTudo } from "@/lib/entrada";
import {
  atualizarPortal, convidarPessoa, desligarPessoa, gerarLink, linkFixoVendedora, planoApagar, reuniaoApagar, reuniaoSalvar,
  type Acesso,
} from "@/lib/acoes";


import { Icone } from "@/components/Icone";
import { exibirLoja } from "@/lib/nome-loja";
// Exclui o portal e tudo o que é dele (plano, reuniões, fichas, contratos...). Pede o nome da loja para confirmar.
function ExcluirPortal({ p, pessoas }: { p: Portal; pessoas: number }) {
  const router = useRouter();
  const hub = useEquipe();
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState("");
  const [erro, setErro] = useState("");
  const confere = nome.trim().toLowerCase() === p.loja.trim().toLowerCase();
  const excluir = async () => {
    setErro("");
    const { error } = await supabaseBrowser().from("portais").delete().eq("id", p.id);
    if (error) { setErro("Não deu certo: " + error.message); return; }
    hub.abrirPortal(null);
    router.push("/equipe/lojas");
  };
  return (
    <div className="card mt" style={{ borderColor: "var(--red)" }}>
      {!aberto ? (
        <div className="linha entre">
          <span className="mudo">Cadastro de teste ou duplicado? Dá para excluir.</span>
          <button type="button" className="btn s peq" style={{ color: "var(--red)" }} onClick={() => setAberto(true)}>Excluir portal</button>
        </div>
      ) : (
        <>
          <b>Excluir {exibirLoja(p.loja)} de vez</b>
          <p className="ajuda">Apaga o portal e tudo o que está nele: plano, reuniões, ficha, contrato, mensagens e dados da loja. Não dá para desfazer.
            {pessoas > 0 && <> <b style={{ color: "var(--red)" }}>Atenção: {pessoas} {pessoas === 1 ? "pessoa tem" : "pessoas têm"} acesso a este portal.</b></>}
            {" "}Se for uma cliente que só parou, prefira desmarcar &quot;Portal ativo&quot;.</p>
          <label className="rotulo">Para confirmar, escreva o nome da loja: <b>{exibirLoja(p.loja)}</b></label>
          <input type="text" value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="off" />
          {erro && <div className="aviso mt">{erro}</div>}
          <div className="linha mt" style={{ gap: 8 }}>
            <button type="button" className="btn p peq" disabled={!confere} style={{ background: confere ? "var(--red)" : undefined }} onClick={excluir}>Excluir para sempre</button>
            <button type="button" className="btn s peq" onClick={() => { setAberto(false); setNome(""); }}>Cancelar</button>
          </div>
        </>
      )}
    </div>
  );
}

type Reuniao = { id: string; titulo: string; data: string; hora_a_combinar?: boolean; selecionar: string; status: string; gravacao_url: string | null; ata: string | null; meet_url: string | null };

function CamposReuniao({ r }: { r?: Reuniao }) {
  return (
    <>
      <div className="grade g2" style={{ gap: 12 }}>
        <div><label className="rotulo">Tema</label><input type="text" name="titulo" defaultValue={r?.titulo ?? ""} /></div>
        {/* A hora pode ficar em branco: a reunião salva só com a data e aparece como "horário a combinar". */}
        <div className="linha" style={{ gap: 8, alignItems: "flex-end" }}>
          <div style={{ flex: 1 }}><label className="rotulo">Data</label><input type="date" name="dia" required={!r} defaultValue={r ? isoParaLocal(r.data).slice(0, 10) : ""} /></div>
          <div style={{ flex: 1 }}><label className="rotulo">Hora (Recife) · em branco = a combinar</label><input type="time" name="hora" defaultValue={r && !r.hora_a_combinar ? isoParaLocal(r.data).slice(11, 16) : ""} /></div>
        </div>
        <div>
          <label className="rotulo">Selecionar</label>
          <select name="selecionar" defaultValue={r?.selecionar ?? "Pendente"}><option>Pendente</option><option>Adiado</option><option>Realizado</option></select>
        </div>
        <div>
          <label className="rotulo">Status</label>
          <select name="status" defaultValue={r?.status ?? "Não iniciada"}><option>Não iniciada</option><option>Em andamento</option><option>Concluído</option></select>
        </div>
      </div>
      <label className="rotulo">Link do Google Meet</label>
      <input type="url" name="meet_url" defaultValue={r?.meet_url ?? ""} placeholder="https://meet.google.com/… (vem sozinho da Agenda)" />
      <label className="rotulo">Link da gravação</label>
      <input type="url" name="gravacao_url" defaultValue={r?.gravacao_url ?? ""} />
      <label className="rotulo">Ata / combinados</label>
      <textarea name="ata" defaultValue={r?.ata ?? ""} />
    </>
  );
}

function EditarPortal() {
  const id = useSearchParams().get("id") ?? "";
  const hub = useEquipe();
  const [aviso, setAviso] = useState<{ ok?: string; erro?: string; acesso?: Acesso; pessoa?: boolean; fixo?: { nome: string; link: string } }>({});
  const [salvo, setSalvo] = useState(false);
  const [erroReuniao, setErroReuniao] = useState("");
  const [apagarReuniao, setApagarReuniao] = useState("");

  useEffect(() => {
    try {
      const r = JSON.parse(sessionStorage.getItem(CHAVE_RESULTADO) ?? "null");
      if (r) {
        sessionStorage.removeItem(CHAVE_RESULTADO);
        setAviso({ ok: r.criado ? "Portal criado." : undefined, acesso: r.acesso, erro: r.aviso });
      }
    } catch { /* sem armazenamento */ }
  }, []);

  const { dados, recarregar } = useDados(async () => {
    const sb = supabaseBrowser();
    const [{ data: portal }, { data: pessoas }, { data: plano }, { data: reunioes }, { data: pers }, { data: entrada }, { count: equipeLoja }, { data: passos }] = await Promise.all([
      sb.from("portais").select("*").eq("id", id).maybeSingle(),
      sb.from("perfis").select("id, nome, email, ultimo_acesso, so_caixa, ve_conteudo, loja_acesso, vendedora, gerente").eq("portal_id", id),
      sb.from("plano_itens").select("id, mes, texto, feito").eq("portal_id", id).order("mes").order("ordem"),
      sb.from("reunioes").select("*").eq("portal_id", id).order("data", { ascending: false }),
      sb.from("personalizacao").select("etapa, respostas, concluida").eq("portal_id", id),
      sb.from("portal_entrada").select("video_visto_em, livre, concluida_em, concluida_por, historico").eq("portal_id", id).maybeSingle(),
      sb.from("loja_equipe").select("id", { count: "exact", head: true }).eq("portal_id", id).eq("ativo", true),
      sb.from("jornada_passos").select("numero, titulo").order("numero"),
    ]);
    // Com o estado por área gravado (liberações, dez/2026), o "Liberar tudo" deixa de existir para esta loja.
    const { count: nEstados } = await sb.from("loja_area_estado").select("area", { count: "exact", head: true }).eq("portal_id", id);
    // Passo 4 da entrada: a marca cadastrada (o kit da loja), com o estado real.
    const { count: nKit } = await sb.from("loja_marca_kit").select("portal_id", { count: "exact", head: true }).eq("portal_id", id).not("identidade", "is", null);
    return {
      portal: portal as Portal | null, pessoas: pessoas ?? [], plano: plano ?? [], reunioes: (reunioes ?? []) as Reuniao[], pers: pers ?? [],
      entrada: entrada as { video_visto_em: string | null; livre: boolean; concluida_em: string | null; concluida_por: string | null; historico: { em: string; por: string; acao: string }[] | null } | null, equipeLoja: equipeLoja ?? 0,
      passos: (passos ?? []) as { numero: number; titulo: string }[], porEstado: (nEstados ?? 0) > 0, marca: (nKit ?? 0) > 0,
    };
  }, [id]);
  if (!dados) return <Carregando />;
  const p = dados.portal;
  if (!p) return <div className="card">Portal não encontrado.</div>;

  const acesso = async (fazer: () => Promise<{ acesso?: Acesso; aviso?: string }>) => {
    const r = await fazer();
    setAviso({ acesso: r.acesso, erro: r.aviso, pessoa: true });
    recarregar();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <>
      <Titulo voltar={{ href: "/equipe/lojas", rotulo: "Lojas" }} titulo={exibirLoja(p.loja)} sub={`${p.tipo} · passo ${p.passo_atual} de 7`} />
      {aviso.ok && <div className="aviso ok mb">{aviso.ok}</div>}
      {aviso.acesso && <LinkAcesso acesso={aviso.acesso} nome={aviso.pessoa ? "" : p.responsavel ?? ""} whatsapp={aviso.pessoa ? null : p.whatsapp} pessoaDoTime={!!aviso.pessoa} />}
      {aviso.fixo && (
        <div className="card card-borda mb" style={{ ["--c" as string]: "var(--green)" }}>
          <h3>Link fixo de {aviso.fixo.nome}</h3>
          <p className="mudo" style={{ fontSize: "var(--fs-texto-p)" }}>É só desta pessoa e não vence: ela toca, toca em Entrar e já está no app, sem e-mail nem senha. Se o link for parar com outra pessoa, toque em &quot;Trocar link&quot; e o antigo deixa de valer.</p>
          <input type="text" readOnly value={aviso.fixo.link} />
          <div className="linha mt"><Copiar texto={aviso.fixo.link} rotulo="Copiar o link" /></div>
        </div>
      )}
      {aviso.erro && <div className="aviso mb">{aviso.erro}</div>}
      <div className="mb"><button className="btn p" type="button" onClick={() => hub.abrirPortal(p.id)}>Abrir o portal da loja</button></div>

      {(() => {
        const etapas = ETAPAS.filter((e) => dados.pers.find((x) => x.etapa === e.numero)?.concluida).length;
        const livre = !!dados.entrada?.livre;
        return (
          <div className="card mb">
            <div className="linha entre">
              <h2 style={{ margin: 0 }}>Entrada da loja</h2>
              {!dados.porEstado && <label className="marcar" style={{ margin: 0 }}>
                <input type="checkbox" checked={livre} onChange={async (e) => { await liberarTudo(p.id, e.target.checked); recarregar(); }} />
                <span>Liberar tudo mesmo assim</span>
              </label>}
            </div>
            <div className="grade g4 mt" style={{ gap: 10 }}>
              <div><span className={`selo ${dados.entrada?.video_visto_em ? "feito" : "espera"}`}>{dados.entrada?.video_visto_em ? "✓" : "1"}</span> Vídeo de boas-vindas<div className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>{dados.entrada?.video_visto_em ? `assistido ${dataHora(dados.entrada.video_visto_em)}` : "ainda não assistiu"}</div></div>
              <div><span className={`selo ${etapas === ETAPAS.length ? "feito" : "espera"}`}>{etapas === ETAPAS.length ? "✓" : "2"}</span> Dados da loja<div className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>{etapas} de {ETAPAS.length} etapas</div></div>
              <div><span className={`selo ${dados.equipeLoja > 0 ? "feito" : "espera"}`}>{dados.equipeLoja > 0 ? "✓" : "3"}</span> Equipe cadastrada<div className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>{dados.equipeLoja} {dados.equipeLoja === 1 ? "pessoa" : "pessoas"}</div></div>
              <div><span className={`selo ${dados.marca ? "feito" : "espera"}`}>{dados.marca ? "✓" : "4"}</span> Marca cadastrada<div className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>{dados.marca ? "kit da marca salvo" : "ainda sem a marca"}</div></div>
            </div>
            {/* Loja veterana: a equipe conclui a entrada. Só muda o que a loja vê; os passos acima seguem com o estado real. */}
            <div className="card mt" style={{ background: "var(--bg)" }} data-entrada-concluir>
              {dados.entrada?.concluida_em ? (
                <>
                  <b>Entrada concluída pela equipe</b>
                  <p className="mudo" style={{ margin: "4px 0 8px", fontSize: "var(--fs-apoio)" }}>Por {dados.entrada.concluida_por ?? "Equipe"} em {dataHora(dados.entrada.concluida_em)}. A loja cai direto no Início, sem o "Comece aqui", e nenhum passo pendente trava área. O vídeo e a marca continuam com o estado real acima.</p>
                  <button type="button" className="btn s peq" onClick={async () => { if (!(await confirmar("Reabrir a entrada? A loja volta a ver o \"Comece aqui\" e os passos que faltam."))) return; try { await concluirEntrada(p.id, false); recarregar(); } catch (e) { avisar((e as Error).message); } }}>Reabrir a entrada</button>
                </>
              ) : (
                <>
                  <b>Entrada aberta</b>
                  <p className="mudo" style={{ margin: "4px 0 8px", fontSize: "var(--fs-apoio)" }}>Para loja que já passou da entrada (mentorado atual): concluir tira o "Comece aqui" da frente dela. Não marca o vídeo como assistido nem preenche a marca.</p>
                  <button type="button" className="btn p peq" onClick={async () => { if (!(await confirmar("Concluir a entrada desta loja? Ela passa a cair direto no Início."))) return; try { await concluirEntrada(p.id, true); recarregar(); } catch (e) { avisar((e as Error).message); } }}>Concluir a entrada desta loja</button>
                </>
              )}
              {(dados.entrada?.historico ?? []).length > 0 && (
                <details className="mt"><summary style={{ cursor: "pointer", fontSize: "var(--fs-apoio)" }}>Registro</summary>
                  {(dados.entrada?.historico ?? []).slice().reverse().map((h, i) => <div key={i} className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>{dataHora(h.em)} · {h.por} {h.acao === "concluiu" ? "concluiu a entrada" : "reabriu a entrada"}</div>)}
                </details>
              )}
            </div>
            <p className="ajuda">{dados.porEstado ? "Cada área desta loja abre pelo seu estado (veja Estado das áreas na visão da loja)." : livre ? "Todas as áreas estão abertas para esta loja, mesmo sem as etapas." : "As áreas abrem conforme a loja avança. Marque \"Liberar tudo\" para casos especiais."}</p>
          </div>
        );
      })()}

      <div className="card mb">
        <h2 style={{ marginTop: 0 }}>Loja sem equipe</h2>
        <label className="marcar">
          <input type="checkbox" checked={!!p.sem_equipe} onChange={async (e) => {
            const { error } = await supabaseBrowser().from("portais").update({ sem_equipe: e.target.checked }).eq("id", p.id);
            setAviso(error ? { erro: error.message } : { ok: e.target.checked ? "Pronto: as áreas de time saíram do portal da loja." : "As áreas de time voltaram para o portal da loja." });
            recarregar();
          }} />
          <span>A dona vende sozinha (sem Gestão de pessoas, mural e missão do time; o passo &quot;cadastrar a equipe&quot; não trava)</span>
        </label>
        <label className="marcar">
          <input type="checkbox" checked={!!p.venda_diaria} onChange={async (e) => {
            const { error } = await supabaseBrowser().from("portais").update({ venda_diaria: e.target.checked }).eq("id", p.id);
            setAviso(error ? { erro: error.message } : { ok: e.target.checked ? "Vendas do dia, Crediário e Compras entraram no portal da loja." : "Vendas do dia, Crediário e Compras saíram do portal da loja." });
            recarregar();
          }} />
          <span>Loja na mão: Vendas do dia (cada venda pelo celular, o caixa soma sozinho), Crediário e Compras</span>
        </label>
        <label className="marcar">
          <input type="checkbox" checked={!!p.sem_relatorios} onChange={async (e) => {
            const { error } = await supabaseBrowser().from("portais").update({ sem_relatorios: e.target.checked }).eq("id", p.id);
            setAviso(error ? { erro: error.message } : { ok: e.target.checked ? "Pronto: o caixa já basta para a análise da semana desta loja." : "A loja volta a mandar o estoque e o crediário toda semana." });
            recarregar();
          }} />
          <span>Loja sem relatórios do sistema: o caixa da semana basta para a análise (o Hub não cobra estoque nem crediário)</span>
        </label>
        <label className="ajuda" style={{ display: "block" }}><b style={{ color: "var(--ink)" }}>Quem ajuda no conteúdo</b> (aparece no menu Conteúdo)
          <input key={p.apoio_conteudo ?? ""} defaultValue={p.apoio_conteudo ?? ""} placeholder="Ex.: as filhas, uma social media" style={{ display: "block", marginTop: 4, maxWidth: 360 }} onBlur={async (e) => {
            const v = e.target.value.trim() || null;
            if (v === (p.apoio_conteudo ?? null)) return;
            const { error } = await supabaseBrowser().from("portais").update({ apoio_conteudo: v }).eq("id", p.id);
            setAviso(error ? { erro: error.message } : { ok: "Apoio de conteúdo salvo." });
            recarregar();
          }} />
        </label>
      </div>

      <div className="card mb">
        <h2 style={{ marginTop: 0 }}>Áreas que esta loja vê</h2>
        <p className="ajuda" style={{ marginTop: -4 }}>Para personalizar consultorias: desmarque o que não faz sentido para esta loja. Some do menu e dos atalhos dela (você continua vendo tudo).</p>
        <div className="chips">
          {AREAS_MENU.map(([id, nome]) => {
            const oculto = (p.menu_oculto ?? []).includes(id);
            return (
              <label key={id} className="chip" style={{ cursor: "pointer", opacity: oculto ? 0.55 : 1 }}>
                <input type="checkbox" checked={!oculto} style={{ marginRight: 6 }} onChange={async (e) => {
                  const lista = e.target.checked ? (p.menu_oculto ?? []).filter((x) => x !== id) : [...(p.menu_oculto ?? []), id];
                  const { error } = await supabaseBrowser().from("portais").update({ menu_oculto: lista }).eq("id", p.id);
                  setAviso(error ? { erro: error.message } : { ok: e.target.checked ? `${nome} voltou para o menu da loja.` : `${nome} saiu do menu da loja.` });
                  recarregar();
                }} />
                {nome}
              </label>
            );
          })}
          {/* Um botão só para o conjunto: Planejar o próximo mês, Calendário anual, Construir campanha e "Montar a minha semana". */}
          {(() => {
            const oculto = JEITO_ANTIGO.every((x) => (p.menu_oculto ?? []).includes(x));
            return (
              <label className="chip" style={{ cursor: "pointer", opacity: oculto ? 0.55 : 1 }}>
                <input type="checkbox" checked={!oculto} style={{ marginRight: 6 }} onChange={async (e) => {
                  const resto = (p.menu_oculto ?? []).filter((x) => !JEITO_ANTIGO.includes(x));
                  const { data, error } = await supabaseBrowser().from("portais").update({ menu_oculto: e.target.checked ? resto : [...resto, ...JEITO_ANTIGO] }).eq("id", p.id).select("id");
                  setAviso(error || !data?.length ? { erro: error?.message ?? "Nada mudou no banco." } : { ok: e.target.checked ? "O planejamento por conta própria voltou para a loja." : "O planejamento por conta própria saiu da loja: ela usa o plano, a campanha e os posts prontos." });
                  recarregar();
                }} />
                Planejar por conta própria (jeito antigo)
              </label>
            );
          })()}
        </div>
      </div>

      <div className="card mb">
        <h2 style={{ marginTop: 0 }}>Páginas ativadas só nesta loja</h2>
        <p className="ajuda" style={{ marginTop: -4 }}>Páginas novas que ficam invisíveis em todas as lojas. Marque para aparecer no menu desta loja (sem cadeado).</p>
        <div className="chips">
          {PAGINAS_ATIVAVEIS.map(([id, nome]) => {
            const ativa = (p.menu_extra ?? []).includes(id);
            return (
              <label key={id} className={`chip ${ativa ? "escolhido" : ""}`} style={{ cursor: "pointer" }}>
                <input type="checkbox" checked={ativa} style={{ marginRight: 6 }} onChange={async (e) => {
                  const lista = e.target.checked ? [...(p.menu_extra ?? []), id] : (p.menu_extra ?? []).filter((x) => x !== id);
                  const { data, error } = await supabaseBrowser().from("portais").update({ menu_extra: lista }).eq("id", p.id).select("id");
                  setAviso(error ? { erro: error.message } : !data?.length ? { erro: "Não salvou: nada mudou no banco." }
                    : { ok: e.target.checked ? `${nome} apareceu no menu da loja.` : `${nome} saiu do menu da loja.` });
                  recarregar();
                }} />
                {nome}
              </label>
            );
          })}
        </div>
      </div>

      <div className="card mb">
        <h2 style={{ marginTop: 0 }}>Segmentos da loja e foto do topo do Início</h2>
        <SegmentosDaLoja p={p} setAviso={setAviso} recarregar={recarregar} />
      </div>

      <div className="card mb">
        <h2 style={{ marginTop: 0 }}>Áreas com cadeado</h2>
        <p className="ajuda" style={{ marginTop: -4 }}>A área continua no menu da loja com cadeado e as páginas mostram que ela abre em breve. Desmarque para liberar.</p>
        <div className="chips">
          {AREAS_MENU.map(([id, nome]) => {
            const trancada = (p.menu_trancado ?? []).includes(id);
            return (
              <label key={id} className={`chip ${trancada ? "escolhido" : ""}`} style={{ cursor: "pointer" }}>
                <input type="checkbox" checked={trancada} style={{ marginRight: 6 }} onChange={async (e) => {
                  const lista = e.target.checked ? [...(p.menu_trancado ?? []), id] : (p.menu_trancado ?? []).filter((x) => x !== id);
                  const { error } = await supabaseBrowser().from("portais").update({ menu_trancado: lista }).eq("id", p.id);
                  setAviso(error ? { erro: error.message } : { ok: e.target.checked ? `${nome} ficou com cadeado para a loja.` : `${nome} foi liberada para a loja.` });
                  recarregar();
                }} />
                {trancada ? <><Icone nome="lock" className="tranca" /> </> : null}{nome}
              </label>
            );
          })}
        </div>
      </div>

      <div className="grade g2">
        <form className="card" action={async (f) => { setSalvo(false); try { await atualizarPortal(p.id, f); setSalvo(true); recarregar(); } catch (e) { avisar(`Não salvou: ${(e as Error).message}`); } }}>
          <h2>Dados do portal</h2>
          <CamposPortal p={p} />
          <div className="grade g2" style={{ gap: 12 }}>
            <div>
              <label className="rotulo">Passo da jornada (o que a loja vê)</label>
              <p style={{ margin: 0 }}><b>{p.passo_atual} · {dados.passos.find((x) => x.numero === p.passo_atual)?.titulo ?? ""}</b></p>
              <p className="ajuda" style={{ margin: "4px 0 0" }}>Segue sozinho a etapa da jornada da equipe. Para mudar, mude a etapa em <Link className="link-loja" href={`/equipe/central/cliente?id=${p.id}`}>Jornada da loja</Link>.</p>
            </div>
            <label className="marcar" style={{ alignSelf: "end" }}><input type="checkbox" name="ativo" defaultChecked={p.ativo} /><span>Portal ativo</span></label>
          </div>
          {salvo && <div className="aviso ok mt">Dados salvos.</div>}
          <div className="linha mt"><button className="btn p" type="submit">Salvar</button></div>
        </form>

        <div className="card">
          <h2>Quem acessa</h2>
          {dados.pessoas.length === 0 && <p className="mudo">Ninguém ainda. Crie o acesso abaixo.</p>}
          {dados.pessoas.map((u) => (
            <div key={u.id} className="linha entre marcar" style={{ cursor: "default" }}>
              <div>
                <b>{u.nome}</b>{u.so_caixa ? <span className="selo andamento" style={{ marginLeft: 6 }}>{u.gerente ? "link gerencial" : u.vendedora ? "vendedora" : "só envios e caixa"}</span> : <span className="selo feito" style={{ marginLeft: 6 }}>vê o portal inteiro</span>}
                <div className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>{u.email} · último acesso {haQuanto(u.ultimo_acesso)}</div>
                <label className="linha" style={{ gap: 6, fontSize: "var(--fs-apoio)", cursor: "pointer", marginTop: 4 }}>
                  <input type="checkbox" checked={!!u.so_caixa} onChange={async (e) => {
                    const { error } = await supabaseBrowser().from("perfis").update({ so_caixa: e.target.checked }).eq("id", u.id);
                    setAviso(error ? { erro: error.message } : { ok: e.target.checked ? `${u.nome ?? "A pessoa"} agora vê só os Envios, o Fechamento de caixa, o mural e o Fale com a Camilla.` : `${u.nome ?? "A pessoa"} voltou a ver o portal inteiro.` });
                    recarregar();
                  }} />
                  Limitar a envios e caixa (para quem só manda o caixa e os relatórios, como o ADM da loja). Desmarcado = vê o portal inteiro.
                </label>
                {u.so_caixa && (p.lojas?.length ?? 0) > 1 && (
                  <label className="linha" style={{ gap: 6, fontSize: "var(--fs-apoio)", marginTop: 4, alignItems: "center" }}>
                    Vê só a loja:
                    <select value={u.loja_acesso ?? ""} style={{ maxWidth: 220 }} onChange={async (e) => {
                      const { error } = await supabaseBrowser().from("perfis").update({ loja_acesso: e.target.value || null }).eq("id", u.id);
                      setAviso(error ? { erro: error.message } : { ok: e.target.value ? `${u.nome ?? "A pessoa"} agora vê só o caixa da ${e.target.value}.` : `${u.nome ?? "A pessoa"} volta a ver as duas lojas.` });
                      recarregar();
                    }}>
                      <option value="">Todas as lojas</option>
                      {(p.lojas ?? []).map((l: string) => <option key={l} value={l}>{exibirLoja(l)}</option>)}
                    </select>
                  </label>
                )}
                {u.so_caixa && (
                  <label className="linha" style={{ gap: 6, fontSize: "var(--fs-apoio)", cursor: "pointer", marginTop: 4 }}>
                    <input type="checkbox" checked={!!u.vendedora} onChange={async (e) => {
                      const { error } = await supabaseBrowser().from("perfis").update(e.target.checked ? { vendedora: true, gerente: false } : { vendedora: false }).eq("id", u.id);
                      setAviso(error ? { erro: error.message } : { ok: e.target.checked ? `${u.nome ?? "A pessoa"} agora entra como vendedora: sem boletos, sem corrigir ou excluir e sem editar o Mural.` : `${u.nome ?? "A pessoa"} voltou ao acesso de envios completo.` });
                      recarregar();
                    }} />
                    É vendedora (sem boletos, sem corrigir ou excluir caixa e relatórios, sem editar o Mural; no Fale com a Camilla vê só as conversas dela)
                  </label>
                )}
                {u.so_caixa && (
                  <label className="linha" style={{ gap: 6, fontSize: "var(--fs-apoio)", cursor: "pointer", marginTop: 4 }}>
                    <input type="checkbox" checked={!!u.gerente} onChange={async (e) => {
                      const { error } = await supabaseBrowser().from("perfis").update(e.target.checked ? { gerente: true, vendedora: false } : { gerente: false }).eq("id", u.id);
                      setAviso(error ? { erro: error.message } : { ok: e.target.checked ? `${u.nome ?? "A pessoa"} agora entra pelo link gerencial: Resultado e meta, Fechamento de caixa, Planejamento do mês, Conteúdo, Montador e Fale com a Camilla.` : `${u.nome ?? "A pessoa"} voltou ao acesso de envios completo.` });
                      recarregar();
                    }} />
                    É gerente: link gerencial (Resultado e meta, Fechamento de caixa, Planejamento do mês, Conteúdo, Montador de conteúdo e Fale com a Camilla)
                  </label>
                )}
                {u.so_caixa && !u.gerente && (
                  <label className="linha" style={{ gap: 6, fontSize: "var(--fs-apoio)", cursor: "pointer", marginTop: 4 }}>
                    <input type="checkbox" checked={!!u.ve_conteudo} onChange={async (e) => {
                      const { error } = await supabaseBrowser().from("perfis").update({ ve_conteudo: e.target.checked }).eq("id", u.id);
                      setAviso(error ? { erro: error.message } : { ok: e.target.checked ? `${u.nome ?? "A pessoa"} agora também vê o Conteúdo.` : `${u.nome ?? "A pessoa"} deixou de ver o Conteúdo.` });
                      recarregar();
                    }} />
                    Também vê o Conteúdo (quando é ela quem faz o conteúdo da loja)
                  </label>
                )}
              </div>
              <div className="linha" style={{ flexWrap: "nowrap" }}>
                <button className="btn s peq" type="button" onClick={() => acesso(async () => {
                  try { return { acesso: await gerarLink(u.email ?? "", u.nome ?? "") }; } catch (e) { return { aviso: (e as Error).message }; }
                })}>Nova senha</button>
                {(u.vendedora || u.gerente) && <>
                  <button className="btn s peq" type="button" onClick={async () => {
                    try { setAviso({ fixo: { nome: u.nome ?? "a vendedora", link: await linkFixoVendedora(u.id) } }); } catch (e) { setAviso({ erro: (e as Error).message }); }
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}>Link fixo</button>
                  <button className="btn s peq" type="button" onClick={async () => {
                    if (!(await confirmar(`Trocar o link fixo de ${u.nome ?? "a vendedora"}? O link antigo deixa de valer.`))) return;
                    try { setAviso({ fixo: { nome: u.nome ?? "a vendedora", link: await linkFixoVendedora(u.id, true) } }); } catch (e) { setAviso({ erro: (e as Error).message }); }
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}>Trocar link</button>
                </>}
                <button className="btn s peq" type="button" onClick={async () => { await desligarPessoa(p.id, u.id); recarregar(); }}>Remover</button>
              </div>
            </div>
          ))}
          <form action={(f) => acesso(() => convidarPessoa(p.id, f))} className="mt">
            <div className="grade g2" style={{ gap: 12 }}>
              <div><label className="rotulo">Nome</label><input type="text" name="nome" /></div>
              <div><label className="rotulo">E-mail</label><input type="email" name="email" required /></div>
            </div>
            <div className="linha mt"><button className="btn p peq" type="submit">Criar acesso</button></div>
          </form>

          <h2 className="mt">Dados da loja</h2>
          {ETAPAS.map((e, i) => {
            const linha = dados.pers.find((x) => x.etapa === e.numero);
            const r = (linha?.respostas ?? {}) as Respostas;
            return (
              <details key={e.numero} className="marcar" style={{ display: "block" }}>
                <summary style={{ cursor: "pointer" }}>
                  <span className={`selo ${linha?.concluida ? "feito" : "espera"}`} style={{ marginRight: 8 }}>{linha?.concluida ? "feito" : "pendente"}</span>
                  {i + 1}. {e.titulo}
                </summary>
                <div style={{ fontSize: "var(--fs-apoio)", marginTop: 8 }}>
                  {e.campos.map((c) => {
                    const v = r[c.id];
                    const t = Array.isArray(v) ? v.join(", ") : v;
                    const st = r[`${c.id}__st`];
                    if (st === "nao_tenho") return <p key={c.id} style={{ margin: "0 0 6px" }}><b>{c.rotulo}:</b> <span className="selo alerta">ainda não tem</span></p>;
                    return t ? <p key={c.id} style={{ margin: "0 0 6px" }}><b>{c.rotulo}:</b> {t}{st === "estimado" && <span className="selo espera" style={{ marginLeft: 6 }}>estimado</span>}</p> : null;
                  })}
                </div>
              </details>
            );
          })}
        </div>
      </div>

      <FichaLoja portalId={p.id} />
      {(p.lojas?.length ?? 0) > 1 && <FocoPorLoja portalId={p.id} lojas={p.lojas ?? []} />}

      <div className="card mt">
        <h2>Plano de Ação</h2>
        <div className="grade g3">
          {Array.from({ length: Math.max(p.plano_meses ?? 4, ...dados.plano.map((i) => i.mes)) }, (_, k) => k + 1).map((m) => (
            <div key={m}>
              <TituloMesPlano portalId={p.id} mes={m} titulos={p.plano_titulos} editar aoSalvar={recarregar} />
              {periodoDoMes(m, p.plano_inicio, p.inicio) && <div className="mudo mb" style={{ fontSize: "var(--fs-apoio)", fontWeight: 600 }}>{periodoDoMes(m, p.plano_inicio, p.inicio)}</div>}
              {dados.plano.filter((i) => i.mes === m).map((i) => (
                <div key={i.id} className="linha entre marcar" style={{ cursor: "default", flexWrap: "nowrap" }}>
                  <span style={{ textDecoration: i.feito ? "line-through" : undefined }}>{i.feito ? "✓ " : ""}{i.texto}</span>
                  <button className="btn s peq" type="button" aria-label="Apagar" onClick={async () => { if (!(await confirmar("Apagar esta tarefa do plano?"))) return; try { await planoApagar(i.id); recarregar(); } catch (e) { avisar((e as Error).message); } }}>✕</button>
                </div>
              ))}
              <NovaTarefaPlano portalId={p.id} mes={m} rotuloMes={tituloMes(m, p.plano_titulos)} aoIncluir={recarregar} />
            </div>
          ))}
        </div>
      </div>

      <div className="card mt" id="reunioes">
        <h2>Reuniões</h2>
        <details className="mb">
          <summary className="btn s peq" style={{ display: "inline-flex" }}>+ Nova reunião</summary>
          <form action={async (f) => { try { await reuniaoSalvar(p.id, null, f); setErroReuniao(""); recarregar(); } catch (e) { setErroReuniao((e as Error).message); } }} className="mt">
            <CamposReuniao />
            <div className="linha mt"><button className="btn p peq" type="submit">Criar</button></div>
          </form>
        </details>
        <p className="ajuda" style={{ marginTop: 0 }}>A reunião criada aqui (ou marcada na Agenda com o nome da loja no título) aparece na hora para a loja em Suas reuniões, com o link do Meet.</p>
        {erroReuniao && <div className="aviso mb">{erroReuniao}</div>}
        {dados.reunioes.map((r) => (
          <details key={r.id} className="marcar" style={{ display: "block" }}>
            <summary style={{ cursor: "pointer" }}>{quandoReuniao(r)} · <b>{r.titulo}</b> · {r.selecionar}{r.gravacao_url ? " · ▶" : ""}</summary>
            <form action={async (f) => { try { await reuniaoSalvar(p.id, r.id, f); setErroReuniao(""); recarregar(); } catch (e) { setErroReuniao((e as Error).message); } }} className="mt">
              <CamposReuniao r={r} />
              <div className="linha mt"><button className="btn p peq" type="submit">Salvar</button></div>
            </form>
            <RascunhoReuniao reuniaoId={r.id} portalId={p.id} ataLiberada={r.ata} aoMudar={recarregar} />
            {/* Confirmação na própria tela, nunca a janela do navegador. */}
            {apagarReuniao === r.id ? (
              <div className="aviso mt">
                Apagar esta reunião? Ela sai também do portal da loja.
                <div className="linha mt" style={{ gap: 8 }}>
                  <button className="btn p peq" type="button" onClick={async () => { try { await reuniaoApagar(r.id); setErroReuniao(""); } catch (e) { setErroReuniao((e as Error).message); } setApagarReuniao(""); recarregar(); }}>Sim, apagar</button>
                  <button className="btn s peq" type="button" onClick={() => setApagarReuniao("")}>Cancelar</button>
                </div>
              </div>
            ) : <button className="btn s peq mt" type="button" onClick={() => setApagarReuniao(r.id)}>Apagar reunião</button>}
          </details>
        ))}
      </div>

      <PerfilDoLojista portalId={id} nome={hub.nome} />

      <AnotacoesDaCliente portalId={id} nome={hub.nome} />

      <LinhaDoTempo portalId={id} />

      <PendenciasDoPortal portalId={id} nome={hub.nome} />

      <ExcluirPortal p={p} pessoas={dados.pessoas.length} />
    </>
  );
}

// As áreas guardam o lugar antigo de cada página: o menu da loja agora é pelas 4 frentes, mas o cadeado e o esconder continuam por área.
const AREAS_MENU: [string, string][] = [
  ["loja", "Minha loja, diagnóstico e escala"], ["marca", "Nossa marca"], ["gestao", "Caixa, resultado, envios e lista da vez"], ["estoque", "Estoque e compras"], ["pessoas", "Pessoas"],
  ["vendas", "Campanhas, calendário e plano"], ["clientes", "Clientes"], ["conteudo", "Conteúdo"],
  // Páginas soltas que dá para esconder sem tirar a área inteira.
  ["/conteudo/montador", "Montador de conteúdo"],
];

/** Páginas novas que só aparecem quando ativadas loja a loja (portais.menu_extra). */
const PAGINAS_ATIVAVEIS: [string, string][] = [["vip", "Grupo VIP"], ["live", "Live Shop"]];

export default function Pagina() {
  return <Suspense fallback={<Carregando />}><EditarPortal /></Suspense>;
}

/** Segmentos da loja (multimarca marca mais de um) e o principal, que define a foto oficial do topo do Início.
 *  Os outros valem para o Montador e as Pautas quentes. */
function SegmentosDaLoja({ p, setAviso, recarregar }: { p: Portal; setAviso: (a: { ok?: string; erro?: string }) => void; recarregar: () => void }) {
  const atuais = segmentosDaLoja(p);
  const [marcados, setMarcados] = useState<Segmento[]>(atuais);
  const [principal, setPrincipal] = useState<Segmento>(atuais[0]);
  const [salvando, setSalvando] = useState(false);
  const mudou = principal !== atuais[0] || marcados.length !== atuais.length || marcados.some((x) => !atuais.includes(x));
  const alternar = (id: Segmento) => {
    if (marcados.includes(id)) {
      if (marcados.length === 1) return;
      const resto = marcados.filter((x) => x !== id);
      setMarcados(resto);
      if (principal === id) setPrincipal(resto[0]);
    } else setMarcados([...marcados, id]);
  };
  const salvar = async () => {
    setSalvando(true);
    try {
      const r = await gravarSegmentos(p.id, marcados, principal);
      setAviso({ ok: `Segmentos salvos: ${r.segmentos.map(nomeSegmento).join(", ")}. Foto do topo: ${nomeSegmento(r.segmento_capa).toLowerCase()}.` });
      recarregar();
    } catch (e) { setAviso({ erro: (e as Error).message }); }
    setSalvando(false);
  };
  return (
    <div data-segmentos-da-loja>
      <p className="ajuda" style={{ marginTop: -4 }}>Marque todos os segmentos que a loja vende: o Montador e as Pautas mostram os modelos de todos eles. O <b>principal</b> define a foto do topo do Início (a foto oficial do segmento, em Empresa › Marca; a loja não sobe essa foto). Hoje: <b>{atuais.map(nomeSegmento).join(", ")}</b>, principal <b>{nomeSegmento(atuais[0]).toLowerCase()}</b>{p.segmento_capa ? "" : " (deduzido pelo segmento e pelo nome)"}.</p>
      <div className="grade g3" style={{ gap: 8 }}>
        {SEGMENTOS.map((sg) => {
          const on = marcados.includes(sg.id);
          return (
            <div key={sg.id} className="marcar linha entre" style={{ gap: 8 }}>
              <label className="linha" style={{ gap: 8 }}><input type="checkbox" checked={on} onChange={() => alternar(sg.id)} data-segmento={sg.id} /> {sg.nome}</label>
              {on && (principal === sg.id
                ? <span className="selo feito">principal</span>
                : <button type="button" className="btn s peq" onClick={() => setPrincipal(sg.id)} data-principal={sg.id}>Tornar principal</button>)}
            </div>
          );
        })}
      </div>
      <button type="button" className="btn p peq mt" disabled={!mudou || salvando} onClick={salvar}>{salvando ? "Salvando…" : "Salvar os segmentos"}</button>
    </div>
  );
}
