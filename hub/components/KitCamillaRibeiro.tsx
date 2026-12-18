"use client";

import { BASE } from "@/lib/config";

// Kit do perfil pessoal da Camilla (@camillaribeiromentora): capas e stories dos destaques, em alta para baixar.
// Aprovado pela Mila em 16/12/2026. Paleta pessoal: creme, bordô, Mystic Navy, taupe e preto. Ícone dos ímãs como assinatura. Letras Outfit + Lato.
type Arquivo = { arq: string; rotulo: string; alto?: boolean; largo?: boolean };

const PASTA = "/marca/camilla-ribeiro";

const DESTAQUES: { pasta: string; nome: string; stories: number }[] = [
  { pasta: "01-comece-aqui", nome: "Comece aqui", stories: 4 },
  { pasta: "02-quem-sou", nome: "Quem sou", stories: 7 },
  { pasta: "03-metodo", nome: "Método", stories: 4 },
  { pasta: "04-formacao", nome: "Formação", stories: 5 },
  { pasta: "05-resultados", nome: "Resultados", stories: 3 },
  { pasta: "06-palestras", nome: "Palestras", stories: 3 },
];

const TONS: { id: string; nome: string }[] = [
  { id: "vinho", nome: "Bordô (o escolhido)" },
  { id: "claro", nome: "Creme" },
];

const capas = (tom: string): Arquivo[] =>
  DESTAQUES.map((d) => ({ arq: `destaques/destaque-${d.pasta}-${tom}.png`, rotulo: d.nome, alto: true }));
const storiesDe = (d: (typeof DESTAQUES)[number]): Arquivo[] =>
  Array.from({ length: d.stories }, (_, i) => {
    const n = String(i + 1).padStart(2, "0");
    return { arq: `stories/${d.pasta}/${d.pasta}-${n}.png`, rotulo: `${d.nome} · ${n}`, alto: true };
  });

const ICONE: Arquivo[] = [
  { arq: "icone/icone-imas-bordo.png", rotulo: "Ícone dos ímãs · bordô" },
  { arq: "icone/icone-imas-creme.png", rotulo: "Ícone dos ímãs · creme" },
  { arq: "paleta-camilla-story.png", rotulo: "Minha paleta (story)", alto: true },
];

const DIA_A_DIA: Arquivo[] = [
  { arq: "dia-a-dia/01-bastidor.png", rotulo: "Bastidor: foto real e frase com fundo bordô", alto: true },
  { arq: "dia-a-dia/02-frase-do-dia.png", rotulo: "Frase do dia: fundo bordô, letra creme", alto: true },
  { arq: "dia-a-dia/03-enquete.png", rotulo: "Enquete: foto e pergunta", alto: true },
  { arq: "dia-a-dia/04-caixinha.png", rotulo: "Caixinha: fundo creme, texto bordô", alto: true },
  { arq: "dia-a-dia/05-chamada.png", rotulo: "Chamada: foto, frase e link por último", alto: true },
  { arq: "dia-a-dia/06-pessoal.png", rotulo: "Pessoal: foto inteira no creme", alto: true },
];

const CORES = [
  { nome: "Creme", hex: "#ECEBE0", papel: "Fundo claro", texto: "#090706" },
  { nome: "Bordô", hex: "#3A060A", papel: "Cor principal, fundo escuro", texto: "#ECEBE0" },
  { nome: "Mystic Navy", hex: "#13273F", papel: "Apoio escuro", texto: "#ECEBE0" },
  { nome: "Taupe", hex: "#5A4941", papel: "Detalhes e descritores", texto: "#ECEBE0" },
  { nome: "Preto", hex: "#090706", papel: "Texto", texto: "#ECEBE0" },
];

function Grade({ itens }: { itens: Arquivo[] }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: 12 }}>
      {itens.map((i) => (
        <div key={i.arq} className="card" style={{ padding: 10, display: "flex", flexDirection: "column", gap: 8, minWidth: 0, gridColumn: i.largo ? "1 / -1" : undefined }}>
          <div style={{ background: "var(--soft)", borderRadius: 10, aspectRatio: i.alto ? "9 / 16" : i.largo ? undefined : "1", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`${BASE}${PASTA}/${i.arq}`} alt={i.rotulo} loading="lazy" style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} />
          </div>
          <span style={{ fontSize: "var(--fs-apoio)", fontWeight: 600, overflowWrap: "anywhere" }}>{i.rotulo}</span>
          <a className="btn s peq" href={`${BASE}${PASTA}/${i.arq}`} download={i.arq.split("/").pop()}>Baixar</a>
        </div>
      ))}
    </div>
  );
}

export function KitCamillaRibeiro() {
  return (
    <>
      <div className="card mb">
        <h2>Simulação do perfil</h2>
        <p className="mudo" style={{ fontSize: "var(--fs-texto-p)" }}>Como o @camillaribeiromentora fica com os destaques em bordô e em creme. O bordô é o escolhido.</p>
        <Grade itens={[{ arq: "simulacao-perfil-bordo-creme.png", rotulo: "Simulação: bordô e creme", largo: true }]} />
      </div>

      <div className="card mb">
        <h2>Ícone, paleta e stories do dia a dia</h2>
        <p className="mudo" style={{ fontSize: "var(--fs-texto-p)" }}>O ícone dos ímãs é a sua assinatura: sempre pequeno, no canto de cima à esquerda, bordô no fundo claro e creme no fundo escuro ou na foto. Salve os PNGs e a paleta no celular. No story, coloque como figurinha de foto e use o conta-gotas para pegar o tom certo.</p>
        <Grade itens={ICONE} />
        <h3 style={{ margin: "16px 0 8px" }}>Como usar no dia a dia</h3>
        <p className="mudo" style={{ fontSize: "var(--fs-texto-p)" }}>Uma ideia por story, letras em minúscula, só bordô e creme. A faixa atrás da frase sai no botão &quot;A&quot; com estrelinhas do Instagram.</p>
        <Grade itens={DIA_A_DIA} />
      </div>

      <div className="card mb">
        <h2>Capas dos destaques</h2>
        <p className="mudo" style={{ fontSize: "var(--fs-texto-p)" }}>Comece aqui, Quem sou, Método, Formação, Resultados e Palestras. Capas 1080×1920 em bordô e em creme. O nome embaixo de cada destaque é digitado no próprio Instagram.</p>
        {TONS.map((t) => (
          <div key={t.id}>
            <h3 style={{ margin: "16px 0 8px" }}>{t.nome}</h3>
            <Grade itens={capas(t.id)} />
          </div>
        ))}
      </div>

      <div className="card mb">
        <h2>Stories dos destaques</h2>
        <p className="mudo" style={{ fontSize: "var(--fs-texto-p)" }}>A sequência de cada destaque, na ordem de postar. Poste os stories e adicione cada um ao destaque com a capa acima.</p>
        {DESTAQUES.map((d) => (
          <div key={d.pasta}>
            <h3 style={{ margin: "16px 0 8px" }}>{d.nome}</h3>
            <Grade itens={storiesDe(d)} />
          </div>
        ))}
      </div>

      <div className="card">
        <h2>Cores e letras</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 10 }}>
          {CORES.map((c) => (
            <div key={c.hex} style={{ background: c.hex, color: c.texto, borderRadius: 12, padding: 12, border: "1px solid var(--line)", display: "flex", flexDirection: "column", gap: 4 }}>
              <strong>{c.nome}</strong>
              <span style={{ fontSize: "var(--fs-apoio)" }}>{c.hex}</span>
              <span style={{ fontSize: "var(--fs-legenda)", opacity: 0.85 }}>{c.papel}</span>
            </div>
          ))}
        </div>
        <p className="ajuda" style={{ marginTop: 10 }}>Letras: <strong>Outfit</strong> nos títulos e <strong>Lato</strong> nos textos e descritores em caixa alta espaçada, as mesmas da Lojas Magnéticas.</p>
      </div>
    </>
  );
}
