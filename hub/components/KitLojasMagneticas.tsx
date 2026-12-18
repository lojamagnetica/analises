"use client";

import { Copiar } from "@/components/Copiar";
import { BASE } from "@/lib/config";

// Kit da marca Lojas Magnéticas (@lojasmagneticas): tudo em alta para baixar e usar no perfil da empresa.
type Arquivo = { arq: string; rotulo: string; fundo?: string; alto?: boolean; largo?: boolean };

const PASTA = "/marca/lojas-magneticas";
const CLARO = "#F4F2EC";
const ESCURO = "#1A1A18";

const LOGOS: Arquivo[] = [
  { arq: "logo-principal-preto.png", rotulo: "Logo principal · preto", fundo: CLARO, largo: true },
  { arq: "logo-principal-off-white.png", rotulo: "Logo principal · off-white", fundo: ESCURO, largo: true },
  { arq: "logo-nome-preto.png", rotulo: "Só o nome · preto", fundo: CLARO, largo: true },
  { arq: "logo-nome-off-white.png", rotulo: "Só o nome · off-white", fundo: ESCURO, largo: true },
  { arq: "logo-vertical-preto.png", rotulo: "Logo vertical · preto", fundo: CLARO, alto: true },
  { arq: "logo-vertical-off-white.png", rotulo: "Logo vertical · off-white", fundo: ESCURO, alto: true },
];

const SIMBOLOS: Arquivo[] = [
  { arq: "simbolo-ima-preto.png", rotulo: "Ímã · preto", fundo: CLARO },
  { arq: "simbolo-ima-off-white.png", rotulo: "Ímã · off-white", fundo: ESCURO },
  { arq: "simbolo-ima-pedra.png", rotulo: "Ímã · pedra (marca d'água)", fundo: CLARO },
  { arq: "monograma-l-ima-m-preto.png", rotulo: "Monograma l·ímã·m · preto", fundo: CLARO, largo: true },
  { arq: "monograma-l-ima-m-off-white.png", rotulo: "Monograma l·ímã·m · off-white", fundo: ESCURO, largo: true },
  { arq: "selo-ima-circulo-preto.png", rotulo: "Selo · preto", fundo: CLARO },
  { arq: "selo-ima-circulo-off-white.png", rotulo: "Selo · off-white", fundo: ESCURO },
];

const PERFIL: Arquivo[] = [
  { arq: "foto-perfil-nome.png", rotulo: "Foto de perfil · clara (oficial)" },
  { arq: "foto-perfil-nome-escura.png", rotulo: "Foto de perfil · escura" },
  { arq: "foto-perfil-simbolo.png", rotulo: "Foto de perfil · ímã" },
  { arq: "simulacao-perfil.png", rotulo: "Simulação do perfil", alto: true },
];

// Destaques definidos pela Mila (16/12/2026): capa (destaques/) + sequência de stories (stories/<pasta>/).
const DESTAQUES: { pasta: string; nome: string; stories: number }[] = [
  { pasta: "01-comece-aqui", nome: "Comece aqui", stories: 4 },
  { pasta: "02-formacao", nome: "Formação", stories: 5 },
  { pasta: "03-metodo", nome: "Método", stories: 4 },
  { pasta: "04-conteudo", nome: "Conteúdo", stories: 3 },
  { pasta: "05-eventos", nome: "Eventos", stories: 3 },
  { pasta: "06-marcas", nome: "Marcas", stories: 4 },
];
const destaques = (tema: "claro" | "escuro"): Arquivo[] =>
  DESTAQUES.map((d) => ({ arq: `destaques/destaque-${d.pasta}-${tema}.png`, rotulo: d.nome, alto: true }));
const storiesDe = (d: (typeof DESTAQUES)[number]): Arquivo[] =>
  Array.from({ length: d.stories }, (_, i) => {
    const n = String(i + 1).padStart(2, "0");
    return { arq: `stories/${d.pasta}/${d.pasta}-${n}.png`, rotulo: `${d.nome} · ${n}`, alto: true };
  });

const ESTAMPAS: Arquivo[] = ["preta", "off-white", "grafite"].flatMap((c) => [
  { arq: `estampa-imas-${c}-feed.png`, rotulo: `Estampa ${c} · feed`, alto: true },
  { arq: `estampa-imas-${c}-story.png`, rotulo: `Estampa ${c} · story`, alto: true },
]);

const VISUAL: Arquivo[] = [
  { arq: "codigos-visuais.png", rotulo: "Códigos visuais (página única)", largo: true },
  { arq: "paleta.png", rotulo: "Paleta", largo: true },
  { arq: "letras-outfit-lato.png", rotulo: "Letras: Outfit e Lato", largo: true },
  { arq: "mockup-planner-tags.jpg", rotulo: "Mockup · planner e tags", largo: true },
  { arq: "mockup-caneca.jpg", rotulo: "Mockup · caneca" },
];

const CORES = [
  { nome: "Preto", hex: "#1A1A18", papel: "Cor principal: logo, texto, fundos fortes", texto: CLARO },
  { nome: "Grafite", hex: "#3A3A36", papel: "Apoio escuro, estampa", texto: CLARO },
  { nome: "Pedra", hex: "#8C8A84", papel: "Texto de apoio, marca d'água", texto: ESCURO },
  { nome: "Névoa", hex: "#D9D6CF", papel: "Linhas e fundos de apoio", texto: ESCURO },
  { nome: "Off-white", hex: "#F4F2EC", papel: "Fundo principal", texto: ESCURO },
];

const BIO = "Lojas Magnéticas\nO Hub que transforma multimarcas em lojas lucrativas e magnéticas.\nPor @camillaribeiromentora e @aclaudiamergulhao\nConheça o Clube ⬇️";

function Grade({ itens }: { itens: Arquivo[] }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: 12 }}>
      {itens.map((i) => (
        <div key={i.arq} className="card" style={{ padding: 10, display: "flex", flexDirection: "column", gap: 8, minWidth: 0, gridColumn: i.largo ? "span 2" : undefined }}>
          <div style={{ background: i.fundo ?? "var(--soft)", borderRadius: 10, aspectRatio: i.alto ? "9 / 16" : i.largo ? "16 / 9" : "1", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", padding: i.fundo ? 12 : 0 }}>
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

export function KitLojasMagneticas() {
  return (
    <>

      <div className="card mb">
        <h2>Logos</h2>
        <p className="mudo" style={{ fontSize: "var(--fs-texto-p)" }}>Fundo transparente. Preto sobre fundo claro, off-white sobre fundo escuro. O nome é sempre em minúsculas, &quot;lojas&quot; e &quot;magnéticas&quot; do mesmo tamanho e alinhados à esquerda.</p>
        <Grade itens={LOGOS} />
      </div>

      <div className="card mb">
        <h2>Símbolos e assinaturas</h2>
        <p className="mudo" style={{ fontSize: "var(--fs-texto-p)" }}>O ímã sozinho, sem nome, é a assinatura dos posts e a marca d&apos;água. Monograma e selo entram em destaques, materiais e brindes.</p>
        <Grade itens={SIMBOLOS} />
      </div>

      <div className="card mb">
        <h2>Perfil e bio</h2>
        <p className="mudo" style={{ fontSize: "var(--fs-texto-p)" }}>Foto de perfil 1080×1080: a oficial é o nome escrito sobre off-white.</p>
        <Grade itens={PERFIL} />
        <label className="rotulo" htmlFor="bio" style={{ marginTop: 16 }}>Bio do @lojasmagneticas</label>
        <textarea id="bio" readOnly rows={4} value={BIO} />
        <div className="linha mt"><Copiar texto={BIO} rotulo="Copiar bio" /></div>
      </div>

      <div className="card mb">
        <h2>Destaques</h2>
        <p className="mudo" style={{ fontSize: "var(--fs-texto-p)" }}>Comece aqui, Formação, Método, Conteúdo, Eventos e Marcas. Capas 1080×1920 em duas versões (a off-white é a da foto de perfil). O nome embaixo de cada destaque é digitado no próprio Instagram.</p>
        <h3 style={{ margin: "8px 0" }}>Off-white</h3>
        <Grade itens={destaques("claro")} />
        <h3 style={{ margin: "16px 0 8px" }}>Preto</h3>
        <Grade itens={destaques("escuro")} />
      </div>

      <div className="card mb">
        <h2>Stories dos destaques</h2>
        <p className="mudo" style={{ fontSize: "var(--fs-texto-p)" }}>A sequência que explica cada destaque, na ordem de postar. Poste os stories e adicione cada um ao destaque com a capa acima.</p>
        {DESTAQUES.map((d) => (
          <div key={d.pasta}>
            <h3 style={{ margin: "16px 0 8px" }}>{d.nome}</h3>
            <Grade itens={storiesDe(d)} />
          </div>
        ))}
      </div>

      <div className="card mb">
        <h2>Estampa de ímãs</h2>
        <p className="mudo" style={{ fontSize: "var(--fs-texto-p)" }}>Fundo de stories, capas, telão de evento e embalagens.</p>
        <Grade itens={ESTAMPAS} />
      </div>

      <div className="card mb">
        <h2>Códigos visuais, letras e mockups</h2>
        <Grade itens={VISUAL} />
      </div>

      <div className="grade g2">
        <div className="card">
          <h2>Cores</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 10 }}>
            {CORES.map((c) => (
              <div key={c.hex} style={{ background: c.hex, color: c.texto, borderRadius: 12, padding: 12, border: "1px solid var(--line)", display: "flex", flexDirection: "column", gap: 4 }}>
                <strong>{c.nome}</strong>
                <span style={{ fontSize: "var(--fs-apoio)" }}>{c.hex}</span>
                <span style={{ fontSize: "var(--fs-legenda)", opacity: 0.85 }}>{c.papel}</span>
              </div>
            ))}
          </div>
          <p className="ajuda" style={{ marginTop: 10 }}>Letras: <strong>Outfit</strong> no nome e nos títulos, <strong>Lato</strong> nos textos e nos descritores em caixa alta espaçada. As duas são gratuitas no Google Fonts.</p>
        </div>
        <div className="card">
          <h2>Regras rápidas</h2>
          <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 6, fontSize: "var(--fs-texto-p)" }}>
            <li>O perfil é da empresa: fala &quot;nós&quot;, e cada fundadora assina o tema dela.</li>
            <li>Preto e off-white dominam o feed. A cor fica por conta das fotos das lojas e das marcas.</li>
            <li>O símbolo é sempre de uma cor só.</li>
            <li>Todo post prático termina com uma palavra para comentar.</li>
            <li>Séries fixas: O que postar esta semana, Dado do varejo, Na prática, Estratégia de loja, Caso de loja e Calendário do mês.</li>
          </ul>
        </div>
      </div>
    </>
  );
}
