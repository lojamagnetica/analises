"use client";

import { BASE } from "@/lib/config";

// Kit do perfil pessoal da Camilla (@camillaribeiromentora): capas e stories dos destaques, em alta para baixar.
// Aprovado pela Mila em 16/12/2026. Paleta pessoal: off-white, vinho, Imperial Blue, taupe e preto. Letras Outfit + Lato.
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
  { id: "vinho", nome: "Vinho" },
  { id: "claro", nome: "Off-white" },
  { id: "azul", nome: "Imperial Blue" },
  { id: "preto", nome: "Preto" },
];

const capas = (tom: string): Arquivo[] =>
  DESTAQUES.map((d) => ({ arq: `destaques/destaque-${d.pasta}-${tom}.png`, rotulo: d.nome, alto: true }));
const storiesDe = (d: (typeof DESTAQUES)[number]): Arquivo[] =>
  Array.from({ length: d.stories }, (_, i) => {
    const n = String(i + 1).padStart(2, "0");
    return { arq: `stories/${d.pasta}/${d.pasta}-${n}.png`, rotulo: `${d.nome} · ${n}`, alto: true };
  });

const CORES = [
  { nome: "Off-white", hex: "#ECEBE0", papel: "Fundo claro", texto: "#090706" },
  { nome: "Vinho", hex: "#3A060A", papel: "Cor principal, fundo escuro", texto: "#ECEBE0" },
  { nome: "Imperial Blue", hex: "#001D51", papel: "Apoio escuro", texto: "#ECEBE0" },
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
          <span style={{ fontSize: 13, fontWeight: 600, overflowWrap: "anywhere" }}>{i.rotulo}</span>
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
        <p className="mudo" style={{ fontSize: 14 }}>Como o @camillaribeiromentora fica com os destaques em cada tom. O vinho é o recomendado.</p>
        <Grade itens={[{ arq: "simulacao-perfil-4-tons.png", rotulo: "Simulação nos 4 tons", largo: true }]} />
      </div>

      <div className="card mb">
        <h2>Capas dos destaques</h2>
        <p className="mudo" style={{ fontSize: 14 }}>Comece aqui, Quem sou, Método, Formação, Resultados e Palestras. Capas 1080×1920 em quatro tons. O nome embaixo de cada destaque é digitado no próprio Instagram.</p>
        {TONS.map((t) => (
          <div key={t.id}>
            <h3 style={{ margin: "16px 0 8px" }}>{t.nome}</h3>
            <Grade itens={capas(t.id)} />
          </div>
        ))}
      </div>

      <div className="card mb">
        <h2>Stories dos destaques</h2>
        <p className="mudo" style={{ fontSize: 14 }}>A sequência de cada destaque, na ordem de postar. Poste os stories e adicione cada um ao destaque com a capa acima.</p>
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
              <span style={{ fontSize: 13 }}>{c.hex}</span>
              <span style={{ fontSize: 12, opacity: 0.85 }}>{c.papel}</span>
            </div>
          ))}
        </div>
        <p className="ajuda" style={{ marginTop: 10 }}>Letras: <strong>Outfit</strong> nos títulos e <strong>Lato</strong> nos textos e descritores em caixa alta espaçada, as mesmas da Lojas Magnéticas.</p>
      </div>
    </>
  );
}
