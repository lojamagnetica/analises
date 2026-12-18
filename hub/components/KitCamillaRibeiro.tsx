"use client";

import { useState } from "react";
import { BASE } from "@/lib/config";
import { Ampliar } from "@/components/Ampliar";

// Kit do perfil pessoal da Camilla (@camillaribeiromentora), em alta para baixar.
// Desde 18/12/2026 a identidade é a do pack Animal Print (paleta e letras abaixo). Os stories dos destaques foram refeitos no pack
// (os arquivos bordô antigos continuam em /stories, fora da página).
type Arquivo = { arq: string; rotulo: string; alto?: boolean; largo?: boolean };

const PASTA = "/marca/camilla-ribeiro";
const AP = "animal-print";

const AP_DESTAQUES: Arquivo[] = [
  ["comece-aqui", "Comece aqui"], ["quem-sou", "Quem sou"], ["metodo", "Método"],
  ["formacao", "Formação"], ["resultados", "Resultados"], ["palestras", "Palestras"],
].map(([a, r]) => ({ arq: `${AP}/destaques/capa-${a}.png`, rotulo: r, alto: true }));
const AP_FRASES: Arquivo[] = [
  { arq: `${AP}/feed/frase-01-meta-zebra.png`, rotulo: "Frase · Bateu a meta? Comemore." },
  { arq: `${AP}/feed/frase-02-dono-veludo.png`, rotulo: "Frase · Ninguém vai querer mais que o dono." },
  { arq: `${AP}/feed/frase-03-reflexo-azul.png`, rotulo: "Frase · A loja é reflexo do dono." },
  { arq: `${AP}/feed/fixado-muito-prazer.png`, rotulo: "Fixado · Muito prazer, sou a Camilla" },
];
const AP_CHIQUE: Arquivo[] = ["01-capa", "02", "03", "04", "05", "06", "07-fim"].map((n, i) => ({ arq: `${AP}/feed/chique-${n}.png`, rotulo: `Coisas que deixam uma loja chique · ${i + 1}` }));
const AP_PRAZER: Arquivo[] = Array.from({ length: 8 }, (_, i) => ({ arq: `${AP}/feed/muito-prazer-0${i + 1}.png`, rotulo: `Muito prazer, sou a Camilla · ${i + 1}` }));
const AP_REELS: Arquivo[] = [
  { arq: `${AP}/reels/capa-reel-3-coisas.png`, rotulo: "Capa de reel · 3 coisas na sua loja", alto: true },
  { arq: `${AP}/reels/capa-reel-meta-do-time.png`, rotulo: "Capa de reel · O time sabe a meta de hoje?", alto: true },
];
const AP_HUB: Arquivo[] = [
  ...Array.from({ length: 8 }, (_, i) => ({ arq: `${AP}/hub/slide-${i + 1}.png`, rotulo: `Hub · 4 frentes da loja · ${i + 1}` })),
  { arq: `${AP}/hub/story-capa.png`, rotulo: "Story · Calendário de conteúdo", alto: true },
];
const CANVA = [
  { href: "https://www.canva.com/d/KPsR2XmO8-xJAHb", rotulo: "Carrossel Muito prazer (8 slides)" },
  { href: "https://www.canva.com/design/DAHeGN3kMoM/edit", rotulo: "Modelos Animal Print (4 modelos)" },
];

const DESTAQUES: { pasta: string; nome: string; stories: number }[] = [
  { pasta: "01-comece-aqui", nome: "Comece aqui", stories: 4 },
  { pasta: "02-quem-sou", nome: "Quem sou", stories: 7 },
  { pasta: "03-metodo", nome: "Método", stories: 4 },
  { pasta: "04-formacao", nome: "Formação", stories: 5 },
  { pasta: "05-resultados", nome: "Resultados", stories: 2 },
  { pasta: "06-palestras", nome: "Palestras", stories: 3 },
];

const storiesDe = (d: (typeof DESTAQUES)[number]): Arquivo[] =>
  Array.from({ length: d.stories }, (_, i) => {
    const n = String(i + 1).padStart(2, "0");
    return { arq: `${AP}/stories/${d.pasta}/${d.pasta}-${n}.png`, rotulo: `${d.nome} · ${n}`, alto: true };
  });

const CORES = [
  { nome: "Marfim", hex: "#F8F4ED", papel: "Fundo claro e texto no escuro", texto: "#030303" },
  { nome: "Areia", hex: "#B5AB9B", papel: "Apoio e detalhes", texto: "#030303" },
  { nome: "Vinho", hex: "#380B09", papel: "Fundo de destaque", texto: "#F8F4ED" },
  { nome: "Preto", hex: "#030303", papel: "Fundo principal e texto", texto: "#F8F4ED" },
  { nome: "Azul tinta", hex: "#121720", papel: "Apoio escuro", texto: "#F8F4ED" },
];

function Grade({ itens }: { itens: Arquivo[] }) {
  const [ver, setVer] = useState<number | null>(null);
  return (
    <>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: 12 }}>
      {itens.map((i) => (
        <div key={i.arq} className="card" style={{ padding: 10, display: "flex", flexDirection: "column", gap: 8, minWidth: 0, gridColumn: i.largo ? "1 / -1" : undefined }}>
          <div style={{ background: "var(--soft)", borderRadius: 10, aspectRatio: i.alto ? "9 / 16" : i.largo ? undefined : "1", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`${BASE}${PASTA}/${i.arq}`} alt={i.rotulo} loading="lazy" onClick={() => setVer(itens.indexOf(i))} title="Ver grande" style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain", cursor: "zoom-in" }} />
          </div>
          <span style={{ fontSize: "var(--fs-apoio)", fontWeight: 600, overflowWrap: "anywhere" }}>{i.rotulo}</span>
          <a className="btn s peq" href={`${BASE}${PASTA}/${i.arq}`} download={i.arq.split("/").pop()}>Baixar</a>
        </div>
      ))}
    </div>
    <Ampliar itens={itens.map((i) => ({ src: `${BASE}${PASTA}/${i.arq}`, nome: i.rotulo }))} indice={ver} aoMudar={setVer}
      aoBaixar={(k) => { const a = document.createElement("a"); a.href = `${BASE}${PASTA}/${itens[k].arq}`; a.download = itens[k].arq.split("/").pop() ?? "arquivo.png"; a.click(); }} />
    </>
  );
}

export function KitCamillaRibeiro() {
  return (
    <>
      <div className="card mb">
        <h2>Identidade Animal Print</h2>
        <p className="mudo" style={{ fontSize: "var(--fs-texto-p)" }}>A identidade do perfil desde 18/12/2026. Textos sempre alinhados à esquerda, linhas juntas, Poppins fina com as palavras-chave em negrito. Fotos coloridas nos posts de foto e reels; preto e branco nas capas e slides. O carrossel tweet não muda.</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 10 }}>
          {CORES.map((c) => (
            <div key={c.hex} style={{ background: c.hex, color: c.texto, borderRadius: 12, padding: 12, border: "1px solid var(--line)", display: "flex", flexDirection: "column", gap: 4 }}>
              <strong>{c.nome}</strong>
              <span style={{ fontSize: "var(--fs-apoio)" }}>{c.hex}</span>
              <span style={{ fontSize: "var(--fs-legenda)", opacity: 0.85 }}>{c.papel}</span>
            </div>
          ))}
        </div>
        <p className="ajuda" style={{ marginTop: 10 }}>Letras: <strong>Fraunces</strong> e <strong>Poppins</strong> nos títulos e textos, sempre em tamanho clean; <strong>Handsome</strong> (letra cursiva) só em uma palavra de assinatura, como o nome.</p>
        <div className="linha" style={{ gap: 8, flexWrap: "wrap", marginTop: 10 }}>
          {CANVA.map((c) => <a key={c.href} className="btn s peq" href={c.href} target="_blank" rel="noreferrer">Abrir no Canva · {c.rotulo}</a>)}
        </div>
      </div>

      <div className="card mb">
        <h2>Capas dos destaques</h2>
        <p className="mudo" style={{ fontSize: "var(--fs-texto-p)" }}>Capas 1080×1920 do pack. O nome embaixo de cada destaque é digitado no próprio Instagram.</p>
        <Grade itens={AP_DESTAQUES} />
      </div>

      <div className="card mb">
        <h2>Stories dos destaques</h2>
        <p className="mudo" style={{ fontSize: "var(--fs-texto-p)" }}>A sequência de cada destaque refeita no pack (veludo, zebra, arco, polaroid, selo e pastas), 1080×1920, na ordem de postar.</p>
        {DESTAQUES.map((d) => (
          <div key={d.pasta}>
            <h3 style={{ margin: "16px 0 8px" }}>{d.nome}</h3>
            <Grade itens={storiesDe(d)} />
          </div>
        ))}
      </div>

      <div className="card mb">
        <h2>Posts prontos do feed</h2>
        <h3 style={{ margin: "8px 0 8px" }}>Frases e fixado</h3>
        <Grade itens={AP_FRASES} />
        <h3 style={{ margin: "16px 0 8px" }}>Carrossel · Muito prazer, sou a Camilla (post de 23/12)</h3>
        <Grade itens={AP_PRAZER} />
        <h3 style={{ margin: "16px 0 8px" }}>Carrossel · Coisas que deixam uma loja chique</h3>
        <Grade itens={AP_CHIQUE} />
        <h3 style={{ margin: "16px 0 8px" }}>Capas de reel</h3>
        <Grade itens={AP_REELS} />
      </div>

      <div className="card mb">
        <h2>Carrossel · Hub: 4 frentes da loja</h2>
        <p className="mudo" style={{ fontSize: "var(--fs-texto-p)" }}>As 4 frentes da loja (estoque, pessoas, clientes e conteúdo) com telas reais do Hub e uma loja de exemplo. 8 slides 4:5 e a capa de story.</p>
        <Grade itens={AP_HUB} />
      </div>

    </>
  );
}
