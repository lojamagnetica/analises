"use client";

import { Icone } from "@/components/Icone";
import Link from "next/link";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CelularDoPortal, TelaDoPortal } from "@/components/TelaDoPortal";
import { Copiar } from "@/components/Copiar";
import { Carregando, useDados } from "@/lib/hub";
import { dataCurta } from "@/lib/formato";
import { buscarJornada } from "@/lib/jornada";
import { buscarEntregaCompleta, type Entrega } from "@/lib/apresentacao-entrega";
import { exibirLoja } from "@/lib/nome-loja";

// Apresentação da entrega: a CS mostra à loja tudo o que a equipe montou e como usar cada área do Hub.
// Clicável, tela a tela, com o Hub dela ao vivo no celular e o roteiro da CS. Só navegar: o que salvar fica na conta da loja.
// Serve para a CS conduzir mesmo sem ter visto o material antes. Áreas escondidas da loja não entram.

type Tela = { id: string; titulo: string; sub?: string; roteiro: string[]; corpo: React.ReactNode; area?: string };

const primeiro = (n: string) => n.trim().split(/\s|,| e /)[0] || "";
const dm = (d: string) => dataCurta(d).slice(0, 5);
const visivel = (e: Entrega, caminho: string) => !e.oculto.includes(caminho);

/** Número grande para a abertura: o tamanho do que foi preparado. */
function Numero({ n, rotulo }: { n: number; rotulo: string }) {
  return (
    <div style={{ padding: "16px 10px", borderRadius: 16, background: "rgba(255,255,255,.06)", border: "1px solid rgba(255,255,255,.14)", textAlign: "center" }}>
      <div style={{ fontFamily: "var(--font)", fontSize: "var(--fs-numero-g)", lineHeight: 1, fontWeight: 600 }}>{n}</div>
      <div style={{ fontSize: "var(--fs-apoio)", marginTop: 6, opacity: .85, lineHeight: 1.3 }}>{rotulo}</div>
    </div>
  );
}

/** Os passos de uso, numerados: o "como você usa" de cada área. */
function ComoUsar({ passos }: { passos: string[] }) {
  return (
    <ol style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 10 }}>
      {passos.map((p, i) => (
        <li key={i} className="linha" style={{ gap: 12, alignItems: "flex-start" }}>
          <span style={{ flex: "0 0 30px", height: 30, borderRadius: 99, background: "var(--red)", color: "var(--bg)", display: "grid", placeItems: "center", fontWeight: 700 }}>{i + 1}</span>
          <span style={{ fontSize: "var(--fs-cartao)", lineHeight: 1.45, paddingTop: 3 }} dangerouslySetInnerHTML={{ __html: p }} />
        </li>
      ))}
    </ol>
  );
}

/** Tela de área: o que é + como usar, ao lado do Hub dela ao vivo no celular (ou em tela grande). */
function Area({ e, caminho, oque, passos, extra }: { e: Entrega; caminho: string; oque: string; passos: string[]; extra?: React.ReactNode }) {
  const [grande, setGrande] = useState(false);
  return (
    <>
      <div className="linha" style={{ gap: 28, alignItems: "flex-start", flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 340px", minWidth: 0 }}>
          <p style={{ fontSize: "var(--fs-cartao)", marginTop: 0, lineHeight: 1.5 }}>{oque}</p>
          <h3 style={{ margin: "18px 0 10px" }}>Como você usa</h3>
          <ComoUsar passos={passos} />
          {extra}
          <button type="button" className="link-loja mt" onClick={() => setGrande((g) => !g)}>{grande ? "Voltar para o celular" : "Ver em tela grande"}</button>
        </div>
        {!grande && <CelularDoPortal portalId={e.id} caminho={caminho} />}
      </div>
      {grande && <div className="mt"><TelaDoPortal portalId={e.id} caminho={caminho} /></div>}
    </>
  );
}

function montarTelas(e: Entrega, nome: string): Tela[] {
  const c1 = e.campanhas[0];
  const totalDias = e.campanhas.length * 15;
  const ate = e.campanhas.at(-1)?.fim;
  const telas: Tela[] = [];

  telas.push({
    id: "abertura",
    titulo: "",
    roteiro: [
      `Abra com calma e com orgulho: "${nome}, hoje eu vou te mostrar tudo o que a equipe da Camilla preparou para a sua loja."`,
      "Leia os números devagar, um por um. A mensagem é: o trabalho pesado já foi feito. Ela não precisa criar nada do zero.",
      "Não explique nada ainda; só deixe ela ver o tamanho.",
    ],
    corpo: (
      <div style={{ margin: "-28px -32px", padding: "44px 36px", borderRadius: 18, background: "var(--escuro-fundo)", color: "var(--escuro-texto)" }}>
        <div style={{ fontSize: "var(--fs-apoio)", letterSpacing: 3, textTransform: "uppercase", opacity: .7 }}>Mentoria Loja Magnética</div>
        <h1 style={{ fontSize: "var(--fs-tela)", margin: "10px 0 6px", color: "var(--escuro-texto)", fontFamily: "var(--font)" }}>{nome}, está tudo pronto para você vender.</h1>
        <p style={{ fontSize: "var(--fs-secao)", opacity: .85, margin: "0 0 26px", maxWidth: 680 }}>
          {totalDias ? `${totalDias} dias de campanha planejados${ate ? `, até ${dataCurta(ate)}` : ""}. ` : ""}A equipe preparou; você publica e atende.
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 10 }}>
          {e.campanhas.length > 0 && <Numero n={e.campanhas.length} rotulo="campanhas prontas" />}
          {e.posts > 0 && <Numero n={e.posts} rotulo="posts com legenda pronta" />}
          {e.reels > 0 && <Numero n={e.reels} rotulo="roteiros de Reels com vídeo de referência" />}
          {e.avisos > 0 && <Numero n={e.avisos} rotulo="mensagens prontas para o Grupo VIP" />}
          {e.artes > 0 && <Numero n={e.artes} rotulo="artes prontas no calendário" />}
          {e.plano.length > 0 && <Numero n={e.plano.reduce((s, m) => s + m.n, 0)} rotulo="passos no Plano de ação" />}
        </div>
        {e.vitrine.length > 0 && (
          <div className="linha" style={{ gap: 8, marginTop: 22, overflow: "hidden" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {e.vitrine.map((u) => <img key={u} src={u} alt="" style={{ width: 92, height: 115, objectFit: "cover", borderRadius: 10, flexShrink: 0 }} />)}
          </div>
        )}
      </div>
    ),
  });

  telas.push({
    id: "como",
    titulo: "Como vai funcionar",
    sub: "Três papéis, e o seu é o mais simples.",
    roteiro: [
      "Esta é a tela mais importante para tirar o peso dela. Diga: \"Você não precisa pensar no que postar nem no que escrever. Está tudo no Hub, dia a dia.\"",
      "Reforce que nada depende de horário fixo: o que tem hora sai programado.",
    ],
    corpo: (
      <div className="grade g3" style={{ gap: 14 }}>
        {[
          ["A equipe prepara", "Campanhas, posts, legendas, roteiros, artes e as mensagens do grupo. Já está tudo no seu Hub."],
          ["Você publica", "Abre o Hub, vê o que é do dia, copia e posta. Leva poucos minutos."],
          ["Você atende", "As clientes chamam no WhatsApp e no grupo. O seu tempo vai para atender e vender."],
        ].map(([t, d], i) => (
          <div key={t} className="card card-borda" style={{ ["--c" as string]: "var(--red)", margin: 0 }}>
            <div style={{ fontSize: "var(--fs-numero-g)", fontWeight: 700 }}>{i + 1}</div>
            <h3 style={{ margin: "4px 0" }}>{t}</h3>
            <p className="mudo" style={{ margin: 0, fontSize: "var(--fs-texto)" }}>{d}</p>
          </div>
        ))}
      </div>
    ),
  });

  // Análise do perfil: a CS só mostra, sem detalhar. Quem explica é a Camilla, no vídeo dentro da análise.
  const pgCampanhas = e.paginas.find((x) => /campanha/i.test(x.titulo));
  if (e.analise && visivel(e, "/conteudo")) telas.push({
    id: "analise", area: "Início › Análise do perfil",
    titulo: "A análise do seu Instagram",
    sub: "Onde o perfil trava hoje e o que muda primeiro. A Camilla explica tudo no vídeo.",
    roteiro: [
      "Só mostre, sem detalhar: role a página por cima para ela ver o tamanho do material.",
      "Diga: \"a Camilla gravou um vídeo explicando cada ponto, ele está dentro da análise. Assista com calma depois.\"",
      "Ligue com a próxima tela: \"tudo o que a análise pede já virou campanha pronta\".",
    ],
    corpo: <Area e={e} caminho="/conteudo" oque="A leitura completa do seu perfil, com o vídeo da Camilla explicando cada ponto."
      passos={["No <b>Início</b>, toque no atalho da <b>Análise do perfil</b> (ou no menu, em Conteúdo › Análise do Instagram).", "Assista ao vídeo da Camilla dentro da análise.", "Os ajustes que ela pede já estão no seu <b>Plano de ação</b>."]} />,
  });

  if (e.campanhas.length) telas.push({
    id: "campanhas", area: "Início › Campanhas",
    titulo: `${e.campanhas.length} campanhas prontas`,
    sub: "Uma campanha a cada 15 dias. Você já sabe o que vem depois.",
    roteiro: [
      "Mostre o atalho Campanhas no Início e abra a lista.",
      `Fale das campanhas como um calendário: "a de agora é ${c1?.nome ?? "a primeira"}; as próximas já estão prontas para você se antecipar".`,
      "O que estiver entre colchetes (valor, brinde) é decisão dela: combine na hora ou marque para a próxima conversa.",
    ],
    corpo: (
      <Area e={e} caminho={e.areaCampanhas ? "/campanhas" : "/campanha"} oque="Cada campanha tem começo, meio e fim, com tudo o que você posta e manda, dia a dia."
        passos={["No <b>Início</b>, toque em <b>Campanhas</b>.", "A campanha de agora aparece em destaque; as próximas ficam logo abaixo.", "Toque na campanha para ver o passo a passo."]}
        extra={(
          <div className="mt" style={{ display: "grid", gap: 6 }}>
            {e.campanhas.map((c, i) => (
              <div key={c.id} className="linha" style={{ gap: 10, padding: "8px 12px", borderRadius: 10, background: i === 0 ? "var(--red)" : "var(--red-soft)", color: i === 0 ? "var(--bg)" : "inherit" }}>
                <b style={{ flex: "0 0 104px", fontSize: "var(--fs-texto-p)" }}>{dm(c.inicio)} a {dm(c.fim)}</b>
                <span style={{ fontSize: "var(--fs-texto)" }}>{c.nome}</span>
              </div>
            ))}
          </div>
        )} />
    ),
  });

  if (pgCampanhas) telas.push({
    id: "mes-a-mes", area: "O que você recebeu",
    titulo: "As campanhas, mês a mês",
    sub: "Tudo num documento só, para ver de uma vez e se antecipar.",
    roteiro: [
      "Mostre que, além do Hub, ela tem o mapa completo: mês a mês, com a oferta, os stories, os posts, os Reels e as mensagens do grupo de cada campanha.",
      "Mostre a página de dezembro e diga o que ela decide (o que está entre colchetes).",
      "Reforce: o dia a dia ela segue pelo Hub; este documento é para ver o todo e se antecipar.",
    ],
    corpo: <Area e={e} caminho={`/consultoria/materiais/ver?id=${pgCampanhas.id}`} oque="O plano das campanhas de dezembro a março: cada campanha com oferta, gatilho, stories do suspense, posts, Reels com vídeo de referência e as 3 mensagens do Grupo VIP."
      passos={["No menu, toque em <b>O que você recebeu</b>.", "Abra <b>As campanhas, mês a mês</b>.", "Antes de cada campanha, decida o que está entre colchetes (valor, brinde)."]} />,
  });

  if (c1) telas.push({
    id: "15d", area: "Campanha › Semanas",
    titulo: "O passo a passo de 15 dias",
    sub: "Toda campanha segue o mesmo ritmo. Aprendeu uma, sabe todas.",
    roteiro: [
      "Explique o ritmo dos 15 dias com a faixa colorida: primeiro o suspense, depois a abertura, os posts e a última chamada.",
      "Abra a semana de hoje no celular e mostre um dia: o que postar, a legenda para copiar e o roteiro do Reels com o vídeo de referência.",
      "Diga que ela marca o que fez e o Hub guarda.",
    ],
    corpo: (
      <Area e={e} caminho={`/campanha?id=${c1.id}&aba=semanas`} oque="Cada dia da campanha diz o que fazer: o story, o post com a legenda pronta, o Reels com roteiro e vídeo de referência e, nos dias certos, a mensagem do grupo."
        passos={["Abra a campanha e toque em <b>Semanas</b>.", "Veja o dia de hoje: cada item tem o texto pronto e o botão <b>Copiar</b>.", "Fez? Marque como feito."]}
        extra={(
          <div className="mt" style={{ display: "grid", gridTemplateColumns: "3fr 1fr 8fr 3fr", gap: 4, fontSize: "var(--fs-apoio)", textAlign: "center" }}>
            {[["Dias 1 a 3", "Suspense nos stories"], ["Dia 4", "Abertura"], ["Dias 5 a 12", "Posts e Reels"], ["Dias 13 a 15", "Última chamada"]].map(([d, t], i) => (
              <div key={d} style={{ padding: "8px 4px", borderRadius: 8, background: i === 1 ? "var(--red)" : "var(--red-soft)", color: i === 1 ? "var(--bg)" : "inherit" }}><b>{d}</b><br />{t}</div>
            ))}
          </div>
        )} />
    ),
  });

  if (e.avisosPrimeira.length && c1) telas.push({
    id: "vip", area: "Campanha › Grupo VIP",
    titulo: "Grupo VIP: as mensagens já estão escritas",
    sub: `Só ${e.avisosPrimeira.length} mensagens por campanha. Nada de mensagem todo dia.`,
    roteiro: [
      "Tire o medo de parecer insistente: são poucas mensagens, no tom certo, e já escritas.",
      "Mostre o botão Copiar a mensagem e cole num bloco de notas para ela ver como fica.",
      "Nos outros dias, se ela quiser, só compartilha no grupo o post do dia.",
    ],
    corpo: (
      <Area e={e} caminho={`/campanha?id=${c1.id}&aba=semanas`} oque="Na página da campanha, o bloco Grupo VIP traz as mensagens em ordem, com o dia de mandar."
        passos={["Abra a campanha e desça até <b>Grupo VIP: as mensagens prontas</b>.", "No dia marcado, toque em <b>Copiar a mensagem</b>.", "Cole no grupo e pronto."]}
        extra={(
          <div className="mt" style={{ display: "grid", gap: 8 }}>
            {e.avisosPrimeira.map((a) => (
              <div key={a.dia + a.titulo} className="card" style={{ margin: 0, padding: "10px 12px" }}>
                <div className="linha entre" style={{ gap: 8 }}><b style={{ fontSize: "var(--fs-texto-p)" }}>{dm(a.dia)} · {a.titulo}</b><Copiar texto={a.texto} rotulo="Copiar" /></div>
                <p className="mudo" style={{ margin: "4px 0 0", fontSize: "var(--fs-texto-p)", whiteSpace: "pre-line" }}>{a.texto}</p>
              </div>
            ))}
          </div>
        )} />
    ),
  });

  if (e.conteudos && visivel(e, "/conteudo/semana")) telas.push({
    id: "conteudo", area: "Conteúdo › Programação da semana",
    titulo: "O calendário de conteúdo",
    sub: `${e.conteudos} conteúdos no calendário: ${e.carrosseis} carrosséis com ${e.artes} artes prontas${e.conteudos - e.carrosseis > 0 ? ` e ${e.conteudos - e.carrosseis} Reels com roteiro` : ""}.`,
    roteiro: [
      "Mostre o calendário: cada dia já tem o carrossel com as artes feitas com as fotos da loja.",
      "Abra um post e mostre a legenda pronta e o botão de baixar as artes.",
      "Abra um Reels e mostre o roteiro cena a cena e o vídeo de referência: ela assiste antes de gravar, e pode ser só a mão e a peça, sem aparecer.",
      "Conte que a cada 15 dias entra um carrossel de frases, feito para as clientes encaminharem.",
    ],
    corpo: <Area e={e} caminho="/conteudo/semana" oque="Os carrosséis da campanha com as suas fotos, os Reels com roteiro e vídeo de referência e as frases da quinzena. Cada post tem o dia de postar e a legenda pronta."
      passos={["No menu, toque em <b>Conteúdo › Programação da semana</b>.", "Toque no post do dia.", "Carrossel: baixe as artes e copie a legenda. Reels: assista à referência e grave seguindo o roteiro."]} />,
  });

  if (e.modelos && visivel(e, "/conteudo/montador")) telas.push({
    id: "montador", area: "Conteúdo › Montador de conteúdo",
    titulo: "O Montador: mude uma arte em segundos",
    sub: `${e.modelos} modelos com a sua marca, prontos para trocar foto ou texto.`,
    roteiro: [
      "Mostre que ela não depende de ninguém para ajustar uma arte: troca a foto ou o texto e baixa.",
      "Mostre o caminho ao vivo, sem salvar: o que for salvo aqui fica na conta dela.",
    ],
    corpo: <Area e={e} caminho="/conteudo/montador" oque="Todas as artes nasceram de modelos com as cores e a logo da loja. Precisou trocar uma foto ou um preço? É aqui."
      passos={["No menu, toque em <b>Conteúdo › Montador de conteúdo</b>.", "Escolha o modelo e toque na foto ou no texto para trocar.", "Coloque a data e toque em <b>Salvar com data</b>: a peça entra no Conteúdo da semana."]} />,
  });

  if (visivel(e, "/clientes")) telas.push({
    id: "clientes", area: "Carteira ativa › Minhas clientes",
    titulo: "Suas clientes, num lugar só",
    sub: e.clientes ? `${e.clientes} clientes já anotadas.` : "Comece anotando quem compra.",
    roteiro: [
      "Mostre que cada venda lançada já guarda a cliente.",
      "Mostre como anotar uma cliente nova em segundos (nome e WhatsApp bastam).",
      "Se ela gostar, mostre também Ações por tipo de cliente e o Top 10 campanhas.",
    ],
    corpo: <Area e={e} caminho="/clientes" oque="Quem compra fica guardada aqui, com o WhatsApp e o que levou. É a base para as próximas campanhas."
      passos={["No menu, toque em <b>Carteira ativa › Minhas clientes</b>.", "Toque em <b>+ Adicionar cliente</b>: nome e WhatsApp bastam.", "Na próxima campanha, é daqui que sai a lista de quem chamar."]} />,
  });

  if (e.plano.length && visivel(e, "/plano")) telas.push({
    id: "plano", area: "Minha mentoria › Plano de ação",
    titulo: "O Plano de ação, mês a mês",
    sub: "Um passo de cada vez, até o fim da mentoria.",
    roteiro: [
      "Mostre que o plano tem poucos passos por mês, todos ligados às campanhas.",
      "Mostre como marcar um passo como feito.",
    ],
    corpo: (
      <Area e={e} caminho="/plano" oque="O caminho completo: o que ajustar e qual campanha puxa a venda em cada mês."
        passos={["No menu, toque em <b>Minha mentoria › Plano de ação</b>.", "Veja os passos do mês de agora.", "Fez? Marque, e a gente acompanha junto."]}
        extra={(
          <div className="mt" style={{ display: "grid", gap: 6 }}>
            {e.plano.map((m) => (
              <div key={m.mes} className="linha" style={{ gap: 10, padding: "8px 12px", borderRadius: 10, background: "var(--red-soft)" }}>
                <b style={{ flex: "0 0 64px", fontSize: "var(--fs-texto-p)" }}>{m.n} passos</b>
                <span style={{ fontSize: "var(--fs-texto)" }}>{m.titulo || `Mês ${m.mes}`}</span>
              </div>
            ))}
          </div>
        )} />
    ),
  });

  if (e.materiais.length || e.bio) telas.push({
    id: "materiais", area: "Campanha › Materiais da campanha",
    titulo: "Para imprimir e para a bio",
    sub: "O que vai na sacola, no presente e no link da bio.",
    roteiro: [
      "Mostre cada material e para que serve. O cartão vai em toda compra e leva a cliente para o Grupo VIP.",
      "Diga onde baixar: na página da campanha, em Materiais da campanha.",
    ],
    corpo: (
      <div className="grade g3" style={{ gap: 14 }}>
        {e.materiais.map((m) => (
          <div key={m.campanha + m.id} className="card" style={{ margin: 0 }}>
            {m.capaUrl
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={m.capaUrl} alt={m.titulo} style={{ width: "100%", height: 200, objectFit: "contain", background: "var(--red-soft)", borderRadius: 10 }} />
              : <div style={{ height: 200, borderRadius: 10, background: "var(--red-soft)", display: "grid", placeItems: "center", color: "var(--red)" }}><Icone nome={m.tipo === "imprimir" ? "note" : m.tipo === "link" ? "link" : "arquivo"} tamanho={44} /></div>}
            <h3 style={{ margin: "10px 0 4px" }}>{m.titulo}</h3>
            {m.texto && <p className="mudo" style={{ margin: 0, fontSize: "var(--fs-texto)" }}>{m.texto}</p>}
            <small className="mudo">{m.campanha}</small>
          </div>
        ))}
        {e.bio && (
          <div className="card" style={{ margin: 0 }}>
            <div style={{ height: 200, borderRadius: 10, background: "var(--red-soft)", display: "grid", placeItems: "center", color: "var(--red)" }}><Icone nome="link" tamanho={44} /></div>
            <h3 style={{ margin: "10px 0 4px" }}>Link da bio</h3>
            <p className="mudo" style={{ margin: 0, fontSize: "var(--fs-texto)" }}>{e.bio.publicada ? "Publicado." : "Pronto para publicar."} Fica em Conteúdo › Link da Bio.</p>
          </div>
        )}
      </div>
    ),
  });

  // Link da bio novo: o que é, onde fica no Hub e como trocar no Instagram.
  const linkBio = e.materiais.find((m) => /bio/i.test(m.titulo) && (m.link || m.arquivo));
  const camBio = linkBio ? e.campanhas.find((c) => c.nome === linkBio.campanha) : undefined;
  if (linkBio || e.bio) telas.push({
    id: "bio", area: linkBio ? `Campanha › Materiais · ${linkBio.campanha}` : "Conteúdo › Link da Bio",
    titulo: "O link da bio novo",
    sub: "A porta de entrada do Grupo VIP, com o cupom de primeira compra.",
    roteiro: [
      "Explique para que serve: quem chega no perfil toca no link e entra no Grupo VIP; é para lá que o QR do cartão também leva.",
      "Mostre onde está no Hub e faça a troca no Instagram junto com ela, no celular dela, se der tempo.",
      "Aproveite para colar a bio nova (está na análise do perfil).",
    ],
    corpo: (
      <div className="grade g2" style={{ gap: 16 }}>
        <div className="card" style={{ margin: 0 }}>
          <h3 style={{ marginTop: 0 }}>Onde fica no Hub</h3>
          <ComoUsar passos={linkBio
            ? ["No <b>Início</b>, toque em <b>Campanhas</b>.", `Abra <b>${camBio?.nome ?? linkBio.campanha}</b> e desça até <b>Materiais da campanha</b>.`, `Em <b>${linkBio.titulo}</b>, toque no botão para abrir e copiar o endereço.`]
            : ["No menu, toque em <b>Conteúdo › Link da Bio</b>.", "Confira os botões e toque em <b>Publicar</b>.", "Copie o endereço da página."]} />
        </div>
        <div className="card" style={{ margin: 0 }}>
          <h3 style={{ marginTop: 0 }}>Como trocar no Instagram</h3>
          <ComoUsar passos={["No seu perfil, toque em <b>Editar perfil</b>.", "Toque em <b>Links</b> › <b>Adicionar link externo</b>.", "Cole o endereço, dê um nome (ex.: Grupo VIP) e toque em <b>Concluir</b>.", "Tire o link antigo, para ficar só o novo."]} />
        </div>
      </div>
    ),
  });

  telas.push({
    id: "dia",
    titulo: "O seu dia com o Hub",
    sub: "Poucos minutos, quando der. Sem horário fixo.",
    roteiro: [
      "Feche com a rotina simples. Peça para ela repetir com as palavras dela.",
      "Combine a primeira ação concreta (ex.: publicar o primeiro story do suspense) e quem decide o que está entre colchetes.",
      "Pergunte o que ficou de dúvida e anote nos combinados.",
    ],
    corpo: (
      <div className="grade g4" style={{ gap: 12 }}>
        {[
          ["Abra o Início", "O que é de hoje aparece primeiro."],
          ["Veja a campanha", "O dia de hoje: story, post, Reels ou mensagem do grupo."],
          ["Copie e publique", "Legenda e mensagem já escritas. Ponto laranja mostra o que é novo."],
          ["Atenda", "Quem comentar ou chamar, você atende no WhatsApp."],
        ].map(([t, d], i) => (
          <div key={t} className="card card-borda" style={{ ["--c" as string]: "var(--red)", margin: 0 }}>
            <div style={{ fontSize: "var(--fs-numero)", fontWeight: 700 }}>{i + 1}</div>
            <h3 style={{ margin: "4px 0" }}>{t}</h3>
            <p className="mudo" style={{ margin: 0, fontSize: "var(--fs-texto)" }}>{d}</p>
          </div>
        ))}
        {c1 && <div className="aviso ok" style={{ gridColumn: "1 / -1", fontSize: "var(--fs-cartao)", margin: 0 }}>A primeira campanha, <b>{c1.nome}</b>, começa em <b>{dataCurta(c1.inicio)}</b>.</div>}
      </div>
    ),
  });
  return telas;
}

function Escolher() {
  const { dados } = useDados(() => buscarJornada(), []);
  const [busca, setBusca] = useState("");
  if (!dados) return <Carregando />;
  const t = busca.trim().toLowerCase();
  const lista = dados.filter((c) => !t || `${c.loja} ${c.responsavel ?? ""}`.toLowerCase().includes(t));
  return (
    <div className="card" style={{ maxWidth: 640, margin: "0 auto" }}>
      <h2 style={{ marginTop: 0 }}>Apresentação da entrega · para qual loja?</h2>
      <p className="mudo">Mostra tudo o que foi montado no Hub da loja e como usar cada área. Só entram as áreas que a loja vê.</p>
      <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar pela loja ou pelo nome" />
      <div className="mt" style={{ display: "grid", gap: 6 }}>
        {lista.map((c) => <Link key={c.id} className="btn s" href={`/equipe/central/apresentacao?id=${c.id}`} style={{ justifyContent: "flex-start" }}>{exibirLoja(c.loja)}{c.responsavel ? ` · ${c.responsavel}` : ""}</Link>)}
        {lista.length === 0 && <p className="mudo">Nenhuma loja encontrada.</p>}
      </div>
    </div>
  );
}

function Apresentacao() {
  const id = useSearchParams().get("id") ?? "";
  const { dados } = useDados(async () => (id ? await buscarEntregaCompleta(id) : null), [id]);
  const [i, setI] = useState(0);
  const [roteiro, setRoteiro] = useState(false);
  const [nome, setNome] = useState("");
  const palco = useRef<HTMLDivElement>(null);
  useEffect(() => { if (dados) setNome(primeiro(dados.responsavel) || dados.loja); }, [dados]);
  const telas = dados ? montarTelas(dados, nome.trim() || dados.loja) : [];
  const total = telas.length;
  const ir = useCallback((d: number) => setI((x) => Math.min(Math.max(x + d, 0), Math.max(total - 1, 0))), [total]);
  useEffect(() => {
    const tecla = (ev: KeyboardEvent) => {
      if ((ev.target as HTMLElement)?.closest("input, textarea, select")) return;
      if (ev.key === "ArrowRight" || ev.key === "PageDown") ir(1);
      if (ev.key === "ArrowLeft" || ev.key === "PageUp") ir(-1);
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [ir]);

  if (!id) return <Escolher />;
  if (dados === undefined) return <Carregando />;
  if (!dados) return <div className="card">Loja não encontrada. <Link href="/equipe/central/apresentacao">Escolher outra</Link></div>;
  const tela = telas[Math.min(i, total - 1)];

  return (
    <div ref={palco} style={{ maxWidth: 1040, margin: "0 auto", background: "var(--bg)", padding: 16, overflow: "auto" }}>
      <div className="linha entre mb" style={{ gap: 8, flexWrap: "wrap" }}>
        <Link href={`/equipe/central/cliente?id=${dados.id}`} className="link-loja">← {exibirLoja(dados.loja)}</Link>
        <span className="linha" style={{ gap: 8, flexWrap: "wrap" }}>
          <input type="text" value={nome} onChange={(ev) => setNome(ev.target.value)} placeholder="Nome na abertura" style={{ width: 180 }} aria-label="Nome que aparece na abertura" />
          <button type="button" className="btn s peq" onClick={() => setRoteiro((r) => !r)}>{roteiro ? "Esconder o roteiro" : "Ver o roteiro da CS"}</button>
          <button type="button" className="btn s peq" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : palco.current?.requestFullscreen?.())?.catch?.(() => {})}>Tela cheia</button>
        </span>
      </div>
      {roteiro && (
        <div className="aviso mb" style={{ fontSize: "var(--fs-texto-p)" }}>
          <b>Roteiro desta tela</b> <small className="mudo">(esconda antes de compartilhar a tela)</small>
          <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>{tela.roteiro.map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
      )}
      <div className="card" style={{ minHeight: 520, padding: "28px 32px", overflow: "hidden" }}>
        {tela.titulo && (
          <>
            <div className="linha entre" style={{ gap: 8 }}><small className="mudo">{i + 1} de {total}</small>{tela.area && <span className="selo espera">{tela.area}</span>}</div>
            <h1 style={{ margin: "6px 0 4px" }}>{tela.titulo}</h1>
            {tela.sub && <p className="mudo" style={{ margin: "0 0 20px", fontSize: "var(--fs-cartao)" }}>{tela.sub}</p>}
          </>
        )}
        {tela.corpo}
      </div>
      <div className="linha entre mt" style={{ gap: 8 }}>
        <button type="button" className="btn s" onClick={() => ir(-1)} disabled={i === 0}>← Voltar</button>
        <div className="linha" style={{ gap: 5, flexWrap: "wrap", justifyContent: "center" }}>
          {telas.map((t, k) => (
            <button key={t.id} type="button" aria-label={t.titulo || "Abertura"} title={t.titulo || "Abertura"} onClick={() => setI(k)}
              style={{ width: 10, height: 10, borderRadius: 99, border: 0, padding: 0, cursor: "pointer", background: k === i ? "var(--red)" : "var(--line)" }} />
          ))}
        </div>
        <button type="button" className="btn p" onClick={() => ir(1)} disabled={i === total - 1}>Avançar →</button>
      </div>
      <p className="ajuda" style={{ textAlign: "center" }}>Use as setas do teclado para passar as telas. O Hub no celular é o da loja, ao vivo: só navegue, porque o que for salvo fica na conta dela.</p>
    </div>
  );
}

export default function Pagina() {
  return <Suspense fallback={<Carregando />}><Apresentacao /></Suspense>;
}
