// Modelos de datas comemorativas com o desenho fiel ao pack do Canva (Dia das Mães, …).
// Cada formato copia um layout do pack: a foto ocupa o post inteiro e o texto fica onde está no Canva.
// As cores e as letras são as do pack (não as do kit da loja); só a foto, os textos e o @ / logo mudam.
import type { Foto } from "@/lib/montador";

export type FormatoPack =
  | "pk_capa" | "pk_palavra" | "pk_pergunta" | "pk_notas" | "pk_notas_cartao" | "pk_arroba" | "pk_lado" | "pk_linha"
  | "pk_manuscrito" | "pk_legenda" | "pk_polaroid" | "pk_centro" | "pk_data_palavra" | "pk_virgula" | "pk_faixas"
  | "pk_feliz" | "pk_titulo_fino" | "pk_serifa" | "pk_pilula" | "pk_pilula_pb" | "pk_feliz_script" | "pk_recorte"
  | "pk_oferta" | "pk_combo";

/** Nome de cada formato e o que vai em cada campo (título, linha de cima, texto de baixo). Campo sem rótulo não aparece no desenho. */
export const PACK: Record<FormatoPack, { nome: string; tit: string; kic?: string; pre?: string; fotos: 0 | 1 | 2 }> = {
  pk_capa: { nome: "Capa lisa", tit: "Texto (| quebra a linha)", fotos: 0 },
  pk_palavra: { nome: "Palavra ao fundo", tit: "Texto (*negrito*)", pre: "Palavra grande ao fundo", fotos: 1 },
  pk_pergunta: { nome: "Pergunta em preto e branco", tit: "Pergunta", fotos: 1 },
  pk_notas: { nome: "Notas do celular", tit: "Texto (*negrito*)", fotos: 1 },
  pk_notas_cartao: { nome: "Cartão do Notas", tit: "Texto (*destaque colorido*)", fotos: 1 },
  pk_arroba: { nome: "Frase com @", tit: "Texto (*destaque*)", fotos: 1 },
  pk_lado: { nome: "Texto ao lado com seta", tit: "Texto", fotos: 1 },
  pk_linha: { nome: "Texto com traço", tit: "Texto", fotos: 1 },
  pk_manuscrito: { nome: "Escrito à mão", tit: "Frase escrita à mão", fotos: 1 },
  pk_legenda: { nome: "Leia a legenda", tit: "Texto (*destaque*)", pre: "Botão", fotos: 1 },
  pk_polaroid: { nome: "Polaroids", tit: "Frase escrita à mão", kic: "Texto em volta do círculo", fotos: 2 },
  pk_centro: { nome: "Texto no centro", tit: "Texto (*negrito*)", fotos: 1 },
  pk_data_palavra: { nome: "Data e palavra embaixo", tit: "Texto (*destaque colorido*)", kic: "Data (| quebra a linha)", pre: "Palavra grande embaixo", fotos: 1 },
  pk_virgula: { nome: "Palavra escrita e data", tit: "Palavra escrita à mão", kic: "Data (| quebra a linha)", pre: "Texto (*negrito*)", fotos: 1 },
  pk_faixas: { nome: "Texto em faixas", tit: "Texto (| quebra a linha; *negrito*)", kic: "Data (*negrito*)", pre: "Palavra grande embaixo", fotos: 1 },
  pk_feliz: { nome: "Feliz dia, título grande", tit: "Palavra grande", kic: "Antes da palavra (| quebra a linha)", pre: "Texto de baixo", fotos: 1 },
  pk_titulo_fino: { nome: "Título fino", tit: "Título (| quebra a linha)", kic: "Data", pre: "Texto (*negrito*)", fotos: 1 },
  pk_serifa: { nome: "Frase em serifa", tit: "Texto (*em cor*)", kic: "Data (| quebra a linha)", fotos: 1 },
  pk_pilula: { nome: "Data na pílula", tit: "Palavra grande", kic: "Data", pre: "Antes da palavra (| quebra a linha)", fotos: 1 },
  pk_pilula_pb: { nome: "Pílula em preto e branco", tit: "Texto (*negrito*)", kic: "Data", fotos: 1 },
  pk_feliz_script: { nome: "Feliz dia escrito", tit: "Título em maiúsculas", kic: "Data (| quebra a linha)", pre: "Texto (*negrito*)", fotos: 1 },
  pk_recorte: { nome: "Foto no quadro", tit: "Palavra grande", kic: "Data", pre: "Texto", fotos: 1 },
  pk_oferta: { nome: "Oferta com botão", tit: "Texto (*negrito*)", kic: "Etiqueta", pre: "Botão", fotos: 1 },
  pk_combo: { nome: "Preço em destaque", tit: "Preço (ex.: R$ 249,90)", kic: "Título do cartão (| quebra a linha)", pre: "Validade", fotos: 1 },
};
export const ehPack = (f: string): f is FormatoPack => f in PACK;

type Perfil = { nome: string; arroba: string };
type Fonte = { fam: string; peso?: number; italico?: boolean };
const F = (f: Fonte, px: number) => `${f.italico ? "italic " : ""}${f.peso ?? 400} ${px}px ${f.fam}`;
const MS: Fonte = { fam: "MontMS, Arial" };
const MSB: Fonte = { fam: "MontMS, Arial", peso: 600 };
const PF: Fonte = { fam: "PkPF, Georgia, serif" };
const PFI: Fonte = { fam: "PkPFI, Georgia, serif", peso: 700, italico: true };
const ESCRITA: Fonte = { fam: "PkMao, cursive" };
const ALLURA: Fonte = { fam: "PkAllura, cursive" };
const DM: Fonte = { fam: "PkDM, Georgia, serif" };
const FINA: Fonte = { fam: "MontCGR, Georgia, serif", peso: 300 };

/** Desenha um formato do pack. bolinha(cx, cy, r) põe a logo da loja num círculo (a foto de perfil). */
export function desenharPack(
  x: CanvasRenderingContext2D, formato: FormatoPack,
  d: { kic: string; tit: string; pre: string; f1: Foto; f2: Foto },
  perfil: Perfil, bolinha: (cx: number, cy: number, r: number) => void,
  // Junta uma função de desenho num elemento só (camadas do editor). Sem ele, desenha direto.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  grupo: <G extends (...a: any[]) => any>(nome: string | ((...a: any[]) => string), fn: G) => G = (_n, fn) => fn,
) {
  const W = 1080, H = 1350;
  x.textBaseline = "alphabetic";
  const nomeT = (t: unknown) => { const s = String(t ?? "").replace(/[*|]/g, " ").replace(/\s+/g, " ").trim(); return s ? `Texto “${s.length > 18 ? s.slice(0, 17) + "…" : s}”` : "Texto"; };

  // Foto cobrindo a área; pb = preto e branco.
  const foto = grupo("Foto", (f: Foto, X = 0, Y = 0, w = W, h = H, pb = false) => {
    x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip();
    x.fillStyle = "#cfc6bc"; x.fillRect(X, Y, w, h);
    if (f.img) {
      const s = Math.max(w / f.img.width, h / f.img.height) * (f.zoom / 100);
      const iw = f.img.width * s, ih = f.img.height * s;
      if (pb) x.filter = "grayscale(1) contrast(1.05)";
      x.drawImage(f.img, X + (w - iw) / 2, Y + (h - ih) * (f.altura / 100), iw, ih);
      x.filter = "none";
    } else {
      x.fillStyle = "#8f8478"; x.font = F(MS, 28); x.textAlign = "center"; x.fillText("suba a foto", X + w / 2, Y + h / 2);
    }
    x.restore();
  });
  const veu = grupo("Véu", (a: number) => { x.fillStyle = `rgba(0,0,0,${a})`; x.fillRect(0, 0, W, H); });
  const degrade = grupo("Degradê", (y0: number, a0: number, y1: number, a1: number) => {
    const g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, `rgba(0,0,0,${a0})`); g.addColorStop(1, `rgba(0,0,0,${a1})`);
    x.fillStyle = g; x.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0));
  });
  // Letras espaçadas (letter-spacing) numa linha.
  const espacado = grupo(nomeT, (t: string, X: number, Y: number, px: number, f: Fonte, cor: string, alinhar: "left" | "center" | "right" = "left", sp = 0.18) => {
    x.font = F(f, px); x.fillStyle = cor; x.textAlign = "left";
    const ch = [...t], larg = ch.reduce((a, l) => a + x.measureText(l).width + px * sp, -px * sp);
    let p = alinhar === "center" ? X - larg / 2 : alinhar === "right" ? X - larg : X;
    ch.forEach((l) => { x.fillText(l, p, Y); p += x.measureText(l).width + px * sp; });
    return larg;
  });
  /** Texto com *destaque* e | para quebrar a linha. Devolve a altura usada. */
  const texto = grupo(nomeT, (t: string, o: {
    X: number; Y: number; max: number; px: number; f?: Fonte; forte?: Fonte; cor: string; corForte?: string;
    alinhar?: "left" | "center" | "right"; lh?: number; pintar?: boolean; sp?: number; faixa?: string;
  }) => {
    const f = o.f ?? MS, forte = o.forte ?? { ...f, peso: 600 }, lh = o.lh ?? 1.3, sp = o.sp ?? 0;
    const pal: { p: string; b: boolean; quebra?: boolean }[] = [];
    let b = false;
    (t || "").split(/(\*|\|)/).forEach((pedaco) => {
      if (pedaco === "*") { b = !b; return; }
      if (pedaco === "|") { pal.push({ p: "", b, quebra: true }); return; }
      pedaco.split(" ").forEach((w, k) => {
        if (!w) return;
        if (k === 0 && /^[.,!?;:…)]/.test(w) && pal.length && !pal[pal.length - 1].quebra && !pedaco.startsWith(" ")) { pal[pal.length - 1].p += w; return; }
        pal.push({ p: w, b });
      });
    });
    const med = (w: { p: string; b: boolean }) => { x.font = F(w.b ? forte : f, o.px); return x.measureText(w.p).width + [...w.p].length * o.px * sp; };
    x.font = F(f, o.px); const esp = x.measureText(" ").width + o.px * sp;
    const linhas: { p: string; b: boolean }[][] = [[]]; let larg = 0;
    pal.forEach((w) => {
      if (w.quebra) { linhas.push([]); larg = 0; return; }
      const m = med(w);
      if (larg + m > o.max && linhas[linhas.length - 1].length) { linhas.push([]); larg = 0; }
      linhas[linhas.length - 1].push(w); larg += m + esp;
    });
    if (o.pintar !== false) linhas.forEach((ln, k) => {
      const total = ln.reduce((a, w) => a + med(w) + esp, -esp);
      let p = o.alinhar === "center" ? o.X - total / 2 : o.alinhar === "right" ? o.X - total : o.X;
      const y = o.Y + k * o.px * lh;
      if (o.faixa && ln.length) { x.fillStyle = o.faixa; x.fillRect(p - o.px * 0.3, y - o.px * 0.95, total + o.px * 0.6, o.px * 1.3); }
      ln.forEach((w) => {
        x.font = F(w.b ? forte : f, o.px); x.fillStyle = w.b ? o.corForte ?? o.cor : o.cor; x.textAlign = "left";
        if (sp) { [...w.p].forEach((l) => { x.fillText(l, p, y); p += x.measureText(l).width + o.px * sp; }); p += esp; }
        else { x.fillText(w.p, p, y); p += med(w) + esp; }
      });
    });
    return linhas.length * o.px * lh;
  });
  const sombra = (on: boolean, blur = 14) => { x.shadowColor = on ? "rgba(0,0,0,.35)" : "transparent"; x.shadowBlur = on ? blur : 0; x.shadowOffsetY = on ? 2 : 0; };
  const redondo = (X: number, Y: number, w: number, h: number, r: number) => { x.beginPath(); x.roundRect(X, Y, w, h, r); };
  const pilula = grupo(nomeT, (t: string, X: number, Y: number, cor: string, alinhar: "left" | "right" = "left") => {
    x.font = F(MS, 26); const w = x.measureText(t).width + 80;
    const X0 = alinhar === "right" ? X - w : X;
    x.strokeStyle = cor; x.lineWidth = 2; redondo(X0, Y, w, 56, 28); x.stroke();
    x.fillStyle = cor; x.textAlign = "center"; x.fillText(t, X0 + w / 2, Y + 37);
  });
  const arroba = () => (perfil.arroba ? (perfil.arroba.startsWith("@") ? perfil.arroba : `@${perfil.arroba}`) : "@seuinstagram");
  const avatar = grupo("Logo", (cx: number, cy: number, r: number) => {
    x.save(); x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fillStyle = "#fff"; x.fill(); x.restore();
    bolinha(cx, cy, r);
  });
  const palavraFundo = grupo(nomeT, (t: string, cx: number, base: number, px: number, f: Fonte, cor: string) => {
    if (!t) return;
    x.font = F(f, px); x.fillStyle = cor; x.textAlign = "center"; x.fillText(t, cx, base);
  });

  switch (formato) {
    case "pk_capa": {
      x.fillStyle = "#735342"; x.fillRect(0, 0, W, H);
      const h = texto(d.tit, { X: 0, Y: 0, max: 700, px: 78, f: PF, cor: "#F6EDE4", alinhar: "center", lh: 1.12, pintar: false });
      texto(d.tit, { X: 540, Y: 675 - h / 2 + 60, max: 700, px: 78, f: PF, cor: "#F6EDE4", alinhar: "center", lh: 1.12 });
      break;
    }
    case "pk_palavra": {
      foto(d.f1); veu(0.18); degrade(650, 0, 1350, 0.45);
      palavraFundo(d.pre, 640, 300, 460, { fam: "MontCG, Georgia, serif", peso: 300, italico: true }, "rgba(255,255,255,.16)");
      avatar(408, 772, 32);
      sombra(true); x.font = F(MSB, 30); x.fillStyle = "#fff"; x.textAlign = "left"; x.fillText(perfil.nome || "Nome da loja", 458, 783);
      texto(d.tit, { X: 540, Y: 900, max: 520, px: 37, cor: "#fff", alinhar: "center", lh: 1.28, sp: 0.04 }); sombra(false);
      break;
    }
    case "pk_pergunta": {
      foto(d.f1, 0, 0, W, H, true); veu(0.08);
      sombra(true, 10);
      texto(d.tit, { X: 540, Y: 890, max: 420, px: 34, f: { ...MSB, italico: true }, cor: "#F4D348", alinhar: "center", lh: 1.25 });
      sombra(false);
      break;
    }
    case "pk_notas": {
      foto(d.f1); veu(0.22); degrade(0, 0.35, 300, 0);
      x.strokeStyle = "#fff"; x.lineWidth = 4; x.beginPath(); x.moveTo(160, 140); x.lineTo(146, 158); x.lineTo(160, 176); x.stroke();
      x.font = F(MS, 40); x.fillStyle = "#fff"; x.textAlign = "left"; x.fillText("Notas", 178, 172);
      // ícones: compartilhar e mais
      x.lineWidth = 3; x.strokeRect(830, 150, 30, 32); x.beginPath(); x.moveTo(845, 130); x.lineTo(845, 162); x.moveTo(835, 140); x.lineTo(845, 128); x.lineTo(855, 140); x.stroke();
      x.beginPath(); x.arc(922, 158, 21, 0, Math.PI * 2); x.stroke(); [912, 922, 932].forEach((cx) => { x.beginPath(); x.arc(cx, 158, 3, 0, Math.PI * 2); x.fillStyle = "#fff"; x.fill(); });
      sombra(true, 8);
      texto(d.tit, { X: 140, Y: 770, max: 360, px: 40, cor: "#fff", lh: 1.36 });
      sombra(false);
      break;
    }
    case "pk_notas_cartao": {
      foto(d.f1);
      const h = texto(d.tit, { X: 0, Y: 0, max: 520, px: 31, f: MSB, cor: "#5B4A3F", alinhar: "center", pintar: false, lh: 1.3 });
      const hh = Math.max(290, h + 150);
      x.fillStyle = "#fff"; x.fillRect(230, 318, 620, hh);
      const laranja = "#E2A23C";
      x.strokeStyle = laranja; x.lineWidth = 3; x.beginPath(); x.moveTo(275, 350); x.lineTo(265, 362); x.lineTo(275, 374); x.stroke();
      x.font = F(MS, 27); x.fillStyle = laranja; x.textAlign = "left"; x.fillText("Notas", 285, 372);
      x.strokeRect(733, 350, 22, 24); x.beginPath(); x.arc(800, 362, 16, 0, Math.PI * 2); x.stroke();
      texto(d.tit, { X: 540, Y: 452, max: 520, px: 31, f: MSB, cor: "#5B4A3F", corForte: "#B07A3B", alinhar: "center", lh: 1.3 });
      break;
    }
    case "pk_arroba": {
      foto(d.f1, 0, 0, W, H, true); veu(0.3); degrade(700, 0, 1350, 0.35);
      x.beginPath(); x.arc(732, 124, 13, 0, Math.PI * 2); x.fillStyle = "#4A90E2"; x.fill();
      x.strokeStyle = "#fff"; x.lineWidth = 3; x.beginPath(); x.moveTo(726, 124); x.lineTo(731, 129); x.lineTo(739, 119); x.stroke();
      x.font = F(MS, 27); x.fillStyle = "#fff"; x.textAlign = "left"; x.fillText(arroba(), 754, 133);
      texto(d.tit, { X: 188, Y: 830, max: 380, px: 40, cor: "#fff", corForte: "#E9C9AE", lh: 1.36, sp: 0.02 });
      break;
    }
    case "pk_lado": {
      foto(d.f1);
      sombra(true, 12);
      const h = texto(d.tit, { X: 935, Y: 540, max: 330, px: 36, f: PF, cor: "#fff", alinhar: "right", lh: 1.3 });
      sombra(false);
      const y = 540 + h + 40;
      x.strokeStyle = "#fff"; x.lineWidth = 2.5; redondo(865, y, 72, 42, 21); x.stroke();
      x.beginPath(); x.moveTo(882, y + 21); x.lineTo(918, y + 21); x.moveTo(908, y + 12); x.lineTo(918, y + 21); x.lineTo(908, y + 30); x.stroke();
      break;
    }
    case "pk_linha": {
      foto(d.f1); degrade(1000, 0, 1350, 0.35);
      sombra(true, 10);
      const h = texto(d.tit, { X: 660, Y: 300, max: 320, px: 33, cor: "#fff", lh: 1.3, sp: 0.03 });
      sombra(false);
      x.fillStyle = "#D2A86A"; x.fillRect(624, 262, 3, h + 10);
      avatar(662, 1180, 34);
      x.font = F(MSB, 26); x.fillStyle = "#fff"; x.textAlign = "left"; x.fillText(perfil.nome || "Nome da loja", 712, 1175);
      x.font = F(MS, 19); x.fillStyle = "rgba(255,255,255,.7)"; x.fillText(arroba(), 712, 1202);
      break;
    }
    case "pk_manuscrito": {
      foto(d.f1, 0, 0, W, H, true); veu(0.12);
      x.save(); x.translate(540, 360); x.rotate(-0.12);
      sombra(true, 8);
      const h = texto(d.tit, { X: 0, Y: 0, max: 430, px: 32, f: ESCRITA, cor: "#fff", alinhar: "center", lh: 1.55 });
      sombra(false);
      // coração
      x.strokeStyle = "#E8C7A6"; x.lineWidth = 3; const hx = 230, hy = h - 40;
      x.beginPath(); x.moveTo(hx, hy + 14); x.bezierCurveTo(hx - 26, hy - 4, hx - 12, hy - 26, hx, hy - 10); x.bezierCurveTo(hx + 12, hy - 26, hx + 26, hy - 4, hx, hy + 14); x.stroke();
      x.restore();
      break;
    }
    case "pk_legenda": {
      foto(d.f1);
      const h = texto(d.tit, { X: 0, Y: 0, max: 400, px: 31, cor: "#4A4A4A", alinhar: "center", lh: 1.3, pintar: false, sp: 0.02 });
      const top = 675, alt = h + 175;
      x.fillStyle = "#fff"; redondo(295, top, 490, alt, 26); x.fill();
      texto(d.tit, { X: 540, Y: top + 70, max: 400, px: 31, cor: "#4A4A4A", corForte: "#5E7B69", alinhar: "center", lh: 1.3, sp: 0.02 });
      x.fillStyle = "#E4E4E4"; redondo(332, top + alt - 92, 416, 60, 14); x.fill();
      espacado((d.pre || "Leia a legenda").toUpperCase(), 540, top + alt - 54, 18, MS, "#8A8A8A", "center", 0.12);
      break;
    }
    case "pk_polaroid": {
      x.fillStyle = "#E7E4DE"; x.fillRect(0, 0, W, H);
      x.strokeStyle = "rgba(0,0,0,.05)"; x.lineWidth = 2; [270, 720, 1170].forEach((y) => { x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke(); });
      [360, 720].forEach((X) => { x.beginPath(); x.moveTo(X, 0); x.lineTo(X, H); x.stroke(); });
      const polaroid = (f: Foto, cx: number, cy: number, w: number, h: number, ang: number) => {
        x.save(); x.translate(cx, cy); x.rotate(ang);
        x.shadowColor = "rgba(0,0,0,.25)"; x.shadowBlur = 18; x.shadowOffsetY = 6;
        x.fillStyle = "#F8F6F1"; x.fillRect(-w / 2, -h / 2, w, h); x.shadowColor = "transparent";
        foto(f, -w / 2 + 18, -h / 2 + 18, w - 36, h - 100);
        x.restore();
      };
      polaroid(d.f1, 410, 660, 330, 380, -0.03);
      polaroid(d.f2, 660, 520, 310, 360, 0.04);
      // texto em volta do círculo
      if (d.kic) {
        x.save(); x.translate(250, 520); x.font = F(MS, 13); x.fillStyle = "rgba(90,90,90,.7)"; x.textAlign = "center";
        const ch = [...d.kic.toUpperCase()], passo = (Math.PI * 1.6) / Math.max(ch.length, 1);
        ch.forEach((l, i) => { x.save(); x.rotate(-Math.PI * 0.95 + i * passo); x.fillText(l, 0, -70); x.restore(); });
        x.restore();
      }
      x.save(); x.translate(640, 900); x.rotate(-0.06);
      texto(d.tit, { X: 0, Y: 0, max: 360, px: 36, f: ESCRITA, cor: "#545454", alinhar: "center", lh: 1.5 });
      x.restore();
      break;
    }
    case "pk_centro": {
      foto(d.f1); degrade(150, 0.25, 650, 0);
      sombra(true, 10);
      texto(d.tit, { X: 540, Y: 330, max: 400, px: 36, cor: "#fff", alinhar: "center", lh: 1.3, sp: 0.03 });
      sombra(false);
      break;
    }
    case "pk_data_palavra": {
      foto(d.f1);
      texto((d.kic || "").toUpperCase(), { X: 110, Y: 120, max: 600, px: 23, cor: "#7E7E7E", lh: 1.2, sp: 0.12 });
      texto(d.tit, { X: 128, Y: 580, max: 340, px: 36, cor: "#3F3F3F", corForte: "#C28A4B", lh: 1.3 });
      palavraFundo(d.pre, 540, 1330, 520, ALLURA, "rgba(255,255,255,.9)");
      break;
    }
    case "pk_virgula": {
      foto(d.f1); veu(0.22);
      x.strokeStyle = "#fff"; x.lineWidth = 2.5; [100, 112, 124].forEach((y) => { x.beginPath(); x.moveTo(70, y); x.lineTo(110, y); x.stroke(); });
      sombra(true, 10);
      palavraFundo(d.tit, 540, 530, 190, ESCRITA, "#fff");
      texto(d.pre, { X: 540, Y: 600, max: 420, px: 28, cor: "#fff", alinhar: "center", lh: 1.3, sp: 0.03 });
      sombra(false);
      texto((d.kic || "").toUpperCase(), { X: 540, Y: 1235, max: 500, px: 21, cor: "rgba(255,255,255,.85)", alinhar: "center", lh: 1.25, sp: 0.12 });
      break;
    }
    case "pk_faixas": {
      foto(d.f1);
      texto((d.kic || "").toUpperCase(), { X: 105, Y: 82, max: 800, px: 23, cor: "rgba(255,255,255,.9)", corForte: "#fff", lh: 1.2, sp: 0.06 });
      texto(d.tit, { X: 130, Y: 660, max: 420, px: 31, cor: "#fff", lh: 1.38, faixa: "rgba(150,124,100,.82)", sp: 0.02 });
      palavraFundo(d.pre, 560, 1360, 600, ALLURA, "rgba(255,255,255,.55)");
      break;
    }
    case "pk_feliz": {
      foto(d.f1); const g = x.createLinearGradient(0, 0, 700, 0); g.addColorStop(0, "rgba(0,0,0,.35)"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, W, H);
      const h = texto(d.kic, { X: 145, Y: 470, max: 500, px: 44, cor: "#fff", lh: 1.15 });
      x.font = F(DM, 160); x.fillStyle = "#E4B7AB"; x.textAlign = "left"; x.fillText(d.tit, 138, 470 + h + 110);
      x.fillStyle = "#fff"; x.fillRect(145, 470 + h + 170, 72, 3);
      texto(d.pre, { X: 145, Y: 1060, max: 520, px: 28, cor: "#fff", lh: 1.4, sp: 0.02 });
      break;
    }
    case "pk_titulo_fino": {
      foto(d.f1); const g = x.createLinearGradient(0, 0, 650, 0); g.addColorStop(0, "rgba(0,0,0,.3)"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, W, H);
      espacado((d.kic || "").toUpperCase(), 108, 505, 22, MS, "#fff", "left", 0.14);
      const h = texto((d.tit || "").toUpperCase(), { X: 104, Y: 640, max: 640, px: 118, f: FINA, cor: "#F3D6C4", lh: 0.95, sp: 0.04 });
      texto(d.pre, { X: 108, Y: 640 + h + 10, max: 390, px: 32, cor: "#fff", lh: 1.3 });
      break;
    }
    case "pk_serifa": {
      foto(d.f1); veu(0.18);
      texto((d.kic || "").toUpperCase(), { X: 108, Y: 118, max: 600, px: 21, cor: "rgba(255,255,255,.85)", lh: 1.2, sp: 0.12 });
      sombra(true, 10);
      texto(d.tit, { X: 128, Y: 690, max: 420, px: 41, f: PF, forte: PF, cor: "#fff", corForte: "#E7B796", lh: 1.22 });
      sombra(false);
      break;
    }
    case "pk_pilula": {
      foto(d.f1); degrade(500, 0, 1000, 0.25);
      pilula(d.kic, 108, 106, "#fff");
      sombra(true, 12);
      const h = texto(d.pre, { X: 225, Y: 680, max: 400, px: 46, f: MSB, cor: "#fff", lh: 1.1 });
      x.font = F(PFI, 170); x.fillStyle = "#fff"; x.textAlign = "left"; x.fillText(d.tit, 220, 680 + h + 100);
      sombra(false);
      x.fillStyle = "#fff"; x.fillRect(225, 680 + h + 140, 70, 3);
      espacado(arroba().toUpperCase(), 108, 1228, 20, MS, "#fff", "left", 0.1);
      break;
    }
    case "pk_pilula_pb": {
      foto(d.f1, 0, 0, W, H, true); veu(0.15);
      pilula(d.kic, 970, 106, "#fff", "right");
      sombra(true, 10);
      texto(d.tit, { X: 950, Y: 660, max: 440, px: 44, f: PF, forte: { fam: "PkPF, Georgia, serif", peso: 700 }, cor: "#fff", alinhar: "right", lh: 1.22 });
      sombra(false);
      break;
    }
    case "pk_feliz_script": {
      foto(d.f1); veu(0.12);
      texto((d.kic || "").toUpperCase(), { X: 540, Y: 120, max: 600, px: 22, cor: "#fff", alinhar: "center", lh: 1.15, sp: 0.1 });
      sombra(true, 12);
      palavraFundo("feliz dia", 520, 830, 120, ALLURA, "#F5DCC8");
      espacado((d.tit || "").toUpperCase(), 540, 900, 76, MSB, "#F5DCC8", "center", 0.12);
      texto(d.pre, { X: 540, Y: 955, max: 520, px: 28, f: MSB, cor: "#fff", alinhar: "center", lh: 1.3 });
      sombra(false);
      espacado(arroba().toUpperCase(), 540, 1282, 19, MS, "#fff", "center", 0.1);
      break;
    }
    case "pk_recorte": {
      x.fillStyle = "#F6F2EE"; x.fillRect(0, 0, W, H);
      x.fillStyle = "#E3D4C9"; redondo(150, 195, 400, 950, 34); x.fill();
      x.save(); redondo(80, 170, 470, 1000, 34); x.clip(); foto(d.f1, 80, 170, 470, 1000); x.restore();
      pilula(d.kic, 935, 195, "#B9A193", "right");
      x.font = F(MSB, 46); x.fillStyle = "#8D6E5D"; x.textAlign = "left"; x.fillText("Dia das", 648, 545);
      x.font = F(PFI, 150); x.fillStyle = "#C8A08A"; x.fillText(d.tit, 636, 660);
      const h = texto(d.pre, { X: 690, Y: 745, max: 300, px: 29, cor: "#6E5E56", lh: 1.35 });
      x.fillStyle = "#C8A08A"; x.fillRect(660, 712, 3, h + 6);
      espacado(arroba().toUpperCase(), 935, 1228, 19, MS, "#8D7C72", "right", 0.1);
      break;
    }
    case "pk_oferta": {
      foto(d.f1); veu(0.12); degrade(500, 0, 1350, 0.3);
      x.font = F(MS, 31); const lw = (d.kic || "").length ? x.measureText((d.kic || "").toUpperCase()).width + (d.kic.length * 31 * 0.12) + 40 : 0;
      if (lw) { x.fillStyle = "rgba(205,160,140,.92)"; x.fillRect(180, 640, lw, 58); espacado((d.kic || "").toUpperCase(), 200, 681, 31, MS, "#fff", "left", 0.12); }
      const h = texto(d.tit, { X: 235, Y: 775, max: 400, px: 32, cor: "#fff", lh: 1.3, sp: 0.03 });
      x.fillStyle = "#fff"; x.fillRect(196, 745, 2.5, h + 10);
      x.fillStyle = "#C79D88"; redondo(240, 1272, 600, 100, 40); x.fill();
      x.font = F(MS, 29); x.fillStyle = "#fff"; x.textAlign = "center"; x.fillText(d.pre, 540, 1320);
      break;
    }
    case "pk_combo": {
      foto(d.f1); veu(0.12);
      x.fillStyle = "rgba(255,255,255,.12)"; redondo(225, 690, 630, 455, 32); x.fill();
      x.strokeStyle = "rgba(255,255,255,.75)"; x.lineWidth = 2; x.stroke();
      texto(d.kic, { X: 540, Y: 765, max: 540, px: 37, f: MSB, cor: "#F7DCCB", alinhar: "center", lh: 1.15 });
      x.font = F(MS, 31); x.fillStyle = "#fff"; x.textAlign = "center"; x.fillText("a partir de", 540, 885);
      // preço: "R$" pequeno, o inteiro grande e os centavos em cima
      const m = (d.tit || "").replace(/\s+/g, " ").match(/^(R\$)?\s*([\d.]+)(?:,(\d+))?/);
      const moeda = m?.[1] ?? "R$", inteiro = m?.[2] ?? d.tit, cent = m?.[3];
      x.font = F(MS, 54); const w1 = x.measureText(moeda).width;
      x.font = F(MS, 138); const w2 = x.measureText(`${inteiro}${cent ? "," : ""}`).width;
      x.font = F(MS, 42); const w3 = cent ? x.measureText(cent).width : 0;
      let p = 540 - (w1 + 10 + w2 + w3) / 2; x.textAlign = "left"; x.fillStyle = "#fff";
      x.font = F(MS, 54); x.fillText(moeda, p, 1000); p += w1 + 10;
      x.font = F(MS, 138); x.fillText(`${inteiro}${cent ? "," : ""}`, p, 1000); p += w2;
      if (cent) { x.font = F(MS, 42); x.fillText(cent, p, 935); }
      x.fillStyle = "rgba(255,255,255,.6)"; x.fillRect(310, 1045, 460, 2);
      espacado((d.pre || "").toUpperCase(), 540, 1100, 20, MS, "#fff", "center", 0.1);
      break;
    }
  }
}
