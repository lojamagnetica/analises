"use client";

import Link from "next/link";
import { Copiar } from "@/components/Copiar";
import { GeradorCracha } from "@/components/GeradorCracha";
import { FotosDoTopo } from "@/components/FotosDoTopo";
import { KitLojasMagneticas } from "@/components/KitLojasMagneticas";
import { Titulo } from "@/components/Titulo";
import { BASE } from "@/lib/config";
import { useEquipe } from "@/lib/hub";

type Arquivo = { arq: string; rotulo: string; fundo?: string; alto?: boolean };

const LOGOS: Arquivo[] = [
  { arq: "logo-horizontal-black.png", rotulo: "Logo horizontal · black", fundo: "#F5F0EA" },
  { arq: "logo-horizontal-off-white.png", rotulo: "Logo horizontal · off-white", fundo: "#141210" },
  { arq: "logo-magnetica-hub-black.png", rotulo: "magnética.hub · black", fundo: "#F5F0EA" },
  { arq: "logo-magnetica-hub-off-white.png", rotulo: "magnética.hub · off-white", fundo: "#141210" },
  { arq: "logo-simbolo-black.png", rotulo: "Símbolo · black", fundo: "#F5F0EA" },
  { arq: "logo-simbolo-off-white.png", rotulo: "Símbolo · off-white", fundo: "#141210" },
  { arq: "logo-simbolo-laranja.png", rotulo: "Símbolo · laranja", fundo: "#F5F0EA" },
];

const INSTAGRAM: Arquivo[] = [
  { arq: "foto-perfil-nome-claro.png", rotulo: "Foto de perfil · clara" },
  { arq: "foto-perfil-nome-escuro.png", rotulo: "Foto de perfil · escura" },
  { arq: "foto-perfil-simbolo.png", rotulo: "Foto de perfil · símbolo" },
  { arq: "previa-perfil.png", rotulo: "Prévia do perfil" },
  { arq: "destaque-01-comece-aqui.png", rotulo: "Destaque · Comece aqui", alto: true },
  { arq: "destaque-02-metodo.png", rotulo: "Destaque · Método", alto: true },
  { arq: "destaque-03-mentoria.png", rotulo: "Destaque · Mentoria", alto: true },
  { arq: "destaque-04-resultados.png", rotulo: "Destaque · Resultados", alto: true },
  { arq: "destaque-05-socios.png", rotulo: "Destaque · Quem somos", alto: true },
  { arq: "destaque-06-eventos.png", rotulo: "Destaque · Eventos", alto: true },
  { arq: "cracha-premium.png", rotulo: "Boas-vindas · Premium", alto: true },
  { arq: "cracha-gold.png", rotulo: "Boas-vindas · Gold", alto: true },
  { arq: "cracha-start.png", rotulo: "Boas-vindas · Start", alto: true },
  { arq: "cracha-consultoria.png", rotulo: "Boas-vindas · Consultoria", alto: true },
  { arq: "simulacao-feed-magnetica-hub.png", rotulo: "Simulação do feed", alto: true },
];

/** Reativar a marca antiga da magnética.hub nesta página: true. */
const MARCA_ANTIGA = false;

const CORES = [
  { nome: "Preto", hex: "#1A1A18", papel: "Cor principal: fundos fortes, títulos, botões, logo", texto: "#F4F2EC" },
  { nome: "Grafite", hex: "#3A3A36", papel: "Texto e fundos escuros de apoio", texto: "#F4F2EC" },
  { nome: "Pedra", hex: "#8C8A84", papel: "Texto de apoio, linhas", texto: "#1A1A18" },
  { nome: "Névoa", hex: "#D9D6CF", papel: "Apoio, bordas, fundos de foto", texto: "#1A1A18" },
  { nome: "Off-white", hex: "#F4F2EC", papel: "Fundo principal", texto: "#1A1A18" },
];

const BIO = "Magnética · Varejo de Moda\nEducação e estratégia para lojistas de moda\nCasa do Método Loja Magnética · Mentoria · Cursos · Eventos\n↓ Entre na lista";

function Grade({ itens }: { itens: Arquivo[] }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: 12 }}>
      {itens.map((i) => (
        <div key={i.arq} className="card" style={{ padding: 10, display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>
          <div style={{ background: i.fundo ?? "var(--soft)", borderRadius: 10, aspectRatio: i.alto ? "9 / 16" : "1", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`${BASE}/marca/${i.arq}`} alt={i.rotulo} loading="lazy" style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} />
          </div>
          <span style={{ fontSize: "var(--fs-apoio)", fontWeight: 600, overflowWrap: "anywhere" }}>{i.rotulo}</span>
          <a className="btn s peq" href={`${BASE}/marca/${i.arq}`} download={i.arq}>Baixar</a>
        </div>
      ))}
    </div>
  );
}

export default function Marca() {
  useEquipe();
  return (
    <>
      <Titulo titulo="Marca" sub="Lojas Magnéticas (@lojasmagneticas): logos, símbolos, destaques, estampa e cores em alta para baixar. Mais abaixo, o crachá de boas-vindas." />
      <FotosDoTopo />
      <KitLojasMagneticas />
      <h2 style={{ marginTop: 32 }}>Crachá de boas-vindas da casa</h2>

      <div className="card mb">
        <h2>Crachá de boas-vindas</h2>
        <div className="aviso mb" style={{ fontSize: "var(--fs-texto-p)" }}><b>Cliente nova?</b> Faça o post de entrada pela <Link href="/equipe/central">Central do Cliente</Link> (ficha da cliente › Post de entrada): ele já vem com o nome, a foto e o plano dela e marca o passo no checklist.</div>
        <p className="mudo" style={{ fontSize: "var(--fs-texto-p)" }}>Aqui fica o crachá para a casa: as fundadoras (Camilla e Claudia), convidadas, turma e bastidores. Escolha o plano, coloque o nome e a foto e baixe o story.</p>
        <GeradorCracha />
      </div>

      {/* Marca antiga da magnética.hub (logos, Instagram, cores e regras): estacionada em 17/12/2026, a vigente é o kit
          acima. Os arquivos continuam em public/marca; os crachás seguem em uso no post de entrada da Central. */}
      {MARCA_ANTIGA && (
        <>
      <div className="card mb">
        <h2>Logos</h2>
        <p className="mudo" style={{ fontSize: "var(--fs-texto-p)" }}>Arquivos com fundo transparente. Use o black sobre fundo claro e o off-white sobre fundo escuro. O laranja é para detalhe. O símbolo é sempre de uma cor só.</p>
        <Grade itens={LOGOS} />
      </div>

      <div className="card mb">
        <h2>Instagram</h2>
        <p className="mudo" style={{ fontSize: "var(--fs-texto-p)" }}>Foto de perfil (1080×1080) e capas dos destaques (1080×1920). O nome embaixo de cada destaque é digitado no próprio Instagram.</p>
        <Grade itens={INSTAGRAM} />
        <label className="rotulo" htmlFor="bio" style={{ marginTop: 16 }}>Bio do @magnetica.hub</label>
        <textarea id="bio" readOnly rows={4} value={BIO} />
        <div className="linha mt"><Copiar texto={BIO} rotulo="Copiar bio" /></div>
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
          <p className="ajuda" style={{ marginTop: 10 }}>Letras: Outfit no nome escrito "lojas magnéticas" (sempre em minúsculas) e nos títulos; Lato nos textos. Símbolo: os dois ímãs encaixados, numa cor só (preto ou off-white).</p>
        </div>
        <div className="card">
          <h2>Regras rápidas</h2>
          <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 6, fontSize: "var(--fs-texto-p)" }}>
            <li>A marca é <strong>magnética</strong>, em minúsculas. O @ é <strong>@magnetica.hub</strong>.</li>
            <li>Mostre a casa: as fundadoras (Camilla e Claudia), convidadas, turma e bastidores, cada uma com o crachá.</li>
            <li>Black e off-white dominam o feed; o laranja aparece pouco, só para destacar.</li>
            <li>Lema do método: <strong>ATRAIR. VENDER. MULTIPLICAR.</strong></li>
            <li>Os crachás de boas-vindas mantêm a cor de cada plano (Premium azul-noite, Gold black, Start laranja, Consultoria off-white).</li>
            <li>Nunca: símbolo de duas cores, azul-noite fora dos crachás, laranja neon, vermelho carmim ou a palavra &quot;Group&quot;.</li>
          </ul>
        </div>
      </div>
        </>
      )}
    </>
  );
}
