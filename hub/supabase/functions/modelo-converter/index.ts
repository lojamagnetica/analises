// Agente do Montador: converte um design validado (print, arquivo ou link do Canva) em modelo editável.
// Regra de ouro: MAPEAR os pontos trocáveis SOBRE o design original, nunca redesenhar. O original é a base do modelo;
// por cima entram só os campos de texto (na posição, tamanho relativo, peso e alinhamento do original, já preenchidos
// com o texto do design como sugestão), os slots de foto (mesmo enquadramento) e o lugar da logo. Cor, letra e logo
// vêm da Marca da loja (variáveis --texto, --destaque, --fonte-apoio e a img data-logo, vestidas pelo Hub).
// Logo sobre fundo liso: coberta, e sem logo na Marca o lugar fica limpo. Logo carimbada sobre foto: presa à foto (sai junto quando a loja troca a foto).
// O que não der para reproduzir com fidelidade (texto sobre foto ou degradê, efeito, textura) vira "não reproduzível",
// com o elemento e o motivo. Todo modelo nasce fora da biblioteca: cai em "Modelos para revisar" até a Camilla aprovar.
// Corpo: { original, url, largura, altura, nome, ordem, segmento, objetivo, colecao } ou { canva, segmento, objetivo, colecao }.
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { comLoja, registrarCusto } from "../_shared/custo.ts";

const URL_SB = Deno.env.get("SUPABASE_URL")!;
const SERVICO = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const CHAVE = Deno.env.get("ANTHROPIC_API_KEY");
const MODELO = "claude-opus-5-5";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (c: unknown, s = 200) => new Response(JSON.stringify(c), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

type Elemento = {
  tipo: "texto" | "foto" | "logo" | "cor"; nome: string; x: number; y: number; w: number; h: number; texto: string;
  altura_linha: number; peso: number; italico: boolean; alinhamento: "left" | "center" | "right"; cor: string;
  papel: "texto" | "destaque" | "fundo" | "apoio" | "original"; fundo_liso: boolean; cor_fundo: string; familia: "serifa" | "sem_serifa" | "manuscrita";
};
type Leitura = { reproduzivel: boolean; motivo: string; objetivo?: string; elementos: Elemento[] };

const ESQUEMA = {
  type: "object", additionalProperties: false, required: ["reproduzivel", "motivo", "objetivo", "elementos"],
  properties: {
    reproduzivel: { type: "boolean" },
    motivo: { type: "string" },
    objetivo: { type: "string", enum: ["vender", "desejo", "prova", "novidade"] },
    elementos: { type: "array", items: {
      type: "object", additionalProperties: false,
      required: ["tipo", "nome", "x", "y", "w", "h", "texto", "altura_linha", "peso", "italico", "alinhamento", "cor", "papel", "fundo_liso", "cor_fundo", "familia"],
      properties: {
        tipo: { type: "string", enum: ["texto", "foto", "logo", "cor"] }, nome: { type: "string" },
        x: { type: "number" }, y: { type: "number" }, w: { type: "number" }, h: { type: "number" },
        texto: { type: "string" }, altura_linha: { type: "number" }, peso: { type: "integer" }, italico: { type: "boolean" },
        alinhamento: { type: "string", enum: ["left", "center", "right"] }, cor: { type: "string" },
        papel: { type: "string", enum: ["texto", "destaque", "fundo", "apoio", "original"] },
        fundo_liso: { type: "boolean" }, cor_fundo: { type: "string" }, familia: { type: "string", enum: ["serifa", "sem_serifa", "manuscrita"] },
      },
    } },
  },
};

const SISTEMA = `Você converte um design de Instagram (de loja de moda) em MODELO EDITÁVEL para o Montador da Loja Magnética.
Você NÃO redesenha nada. O design original continua sendo a base, idêntico. Seu trabalho é só MAPEAR, sobre ele, os pontos trocáveis:
- "texto": cada bloco de texto editável. x, y, w, h = a caixa do texto em % da largura (x, w) e da altura (y, h) da imagem, bem justa ao texto.
  texto = o texto exatamente como está (com quebras de linha \\n). altura_linha = altura de UMA linha desse texto em % da altura da imagem.
  peso (300 a 900), italico, alinhamento, cor (hex do texto), familia (serifa, sem_serifa ou manuscrita).
  fundo_liso = true só se o fundo logo atrás do texto for uma cor lisa; cor_fundo = o hex dessa cor (o Hub cobre o texto original com ela).
  papel = qual cor da marca da loja substitui a cor do texto: "texto" (texto comum), "destaque" (palavra ou bloco de destaque) ou "original" (manter).
- "foto": cada foto de produto/pessoa/ambiente que a loja troca pela dela. x, y, w, h = a moldura exata da foto. Os outros campos: valores neutros.
- "logo": onde está a logo da marca do design (a loja põe a dela no mesmo lugar). fundo_liso e cor_fundo = o fundo atrás da logo.
  Logo carimbada SOBRE uma foto (comum nos packs, ex.: "SUA LOJA" em cima da foto) é normal e NÃO impede o modelo: marque a logo
  com a caixa dela e fundo_liso = false. Ela fica presa à foto: quando a loja troca a foto, a logo de exemplo sai junto e a da loja entra no mesmo lugar.
- "cor": retângulos ou faixas de COR LISA (ex.: faixa, botão, moldura) que podem virar a cor da loja; papel = destaque, apoio ou fundo.
  OBRIGATÓRIO: todo cartão, painel ou faixa de cor lisa que fica POR CIMA de uma foto (ex.: um cartão claro sobre a foto de fundo,
  com textos e fotos menores dentro) é um elemento "cor" com a caixa exata do cartão inteiro (papel = fundo, cor_fundo = a cor dele).
  Sem isso, quando a loja troca a foto de fundo, o cartão some. Nunca deixe texto de fundo liso sobre uma foto sem o "cor" do cartão por baixo.
objetivo = para que serve o post: "vender" (produto com preço, oferta, chamada para comprar), "desejo" (inspiração, look, estilo, bastidor),
"prova" (depoimento, avaliação, cliente usando, antes e depois) ou "novidade" (chegou, lançamento, coleção nova, aviso).
Use nome curto em português para cada elemento (ex.: "Título", "Preço", "Chamada", "Foto principal").
FIDELIDADE: se algum TEXTO estiver sobre foto, degradê ou textura (fundo_liso = false), ou se houver efeito que o Hub não reproduz
nos pontos trocáveis (texto curvo, contorno, texto recortado na foto, elemento 3D, foto em recorte irregular/silhueta), marque reproduzivel = false
e escreva em motivo QUAL elemento e POR QUÊ, em português simples. Nunca aproxime. Se estiver tudo certo, motivo = "".
NÃO são motivo para reprovar: a logo sobre a foto (ver acima) e efeitos que ficam no fundo e não são trocados (sombra suave de cartão,
moldura, textura do fundo atrás das fotos): o original continua como base, idêntico.`;

const hex = (c: string, padrao = "#000000") => (/^#[0-9a-f]{3,8}$/i.test((c ?? "").trim()) ? c.trim() : padrao);
const pct = (n: number) => Math.max(0, Math.min(100, Number(n) || 0));
const esc = (t: string) => (t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** O modelo em HTML: o original como base e, por cima, só os pontos trocáveis (nada é redesenhado). */
function montarHtml(url: string, W: number, H: number, nome: string, colecao: string, ordem: number, els: Elemento[]) {
  const campos: { chave: string; rotulo: string; tipo: "texto" | "foto"; valor: string }[] = [];
  const partes: string[] = [];
  const caixa = (e: Elemento) => `left:${pct(e.x)}%;top:${pct(e.y)}%;width:${pct(e.w)}%;height:${pct(e.h)}%`;
  let nt = 0, nf = 0;
  // A tampa do texto acompanha a faixa de cor em que ele está (se a faixa vira a cor da loja, a tampa vira junto).
  const fundoDe = (e: Elemento) => {
    const cx = pct(e.x) + pct(e.w) / 2, cy = pct(e.y) + pct(e.h) / 2;
    const z = els.find((c) => c.tipo === "cor" && c.papel !== "original" && c.papel !== "texto" && cx >= pct(c.x) && cx <= pct(c.x) + pct(c.w) && cy >= pct(c.y) && cy <= pct(c.y) + pct(c.h));
    return z ? `var(--${z.papel}, ${hex(z.cor_fundo || z.cor)})` : hex(e.cor_fundo, "#ffffff");
  };
  // Logo carimbada sobre uma foto: fica DENTRO do slot da foto (posição e tamanho relativos a ela). A foto nova cobre a de
  // exemplo com a logo de exemplo junto, e a logo da loja aparece por cima, no mesmo lugar. Nada a cobrir.
  const fotoDaLogo = (l: Elemento) => {
    const cx = pct(l.x) + pct(l.w) / 2, cy = pct(l.y) + pct(l.h) / 2;
    // A menor foto que contém a logo (se a logo está numa foto pequena por cima da foto de fundo, vai com a pequena).
    return els.filter((f) => f.tipo === "foto" && cx >= pct(f.x) && cx <= pct(f.x) + pct(f.w) && cy >= pct(f.y) && cy <= pct(f.y) + pct(f.h))
      .sort((a, b) => pct(a.w) * pct(a.h) - pct(b.w) * pct(b.h))[0] ?? null;
  };
  const relativa = (l: Elemento, f: Elemento) => {
    const r = (v: number) => Math.round(v * 100) / 100;
    return `left:${r(((pct(l.x) - pct(f.x)) / Math.max(1, pct(f.w))) * 100)}%;top:${r(((pct(l.y) - pct(f.y)) / Math.max(1, pct(f.h))) * 100)}%;width:${r((pct(l.w) / Math.max(1, pct(f.w))) * 100)}%;height:${r((pct(l.h) / Math.max(1, pct(f.h))) * 100)}%`;
  };
  const logosNaFoto = els.filter((e) => e.tipo === "logo" && fotoDaLogo(e));
  // Ordem das camadas igual à do design: a foto de fundo (a que tem outros elementos por cima) fica embaixo de tudo;
  // depois as faixas de cor (ex.: o cartão), e por cima os textos, as outras fotos e a logo.
  // "o" está dentro de "f": a caixa inteira de "o" cabe em "f" (com folga de 1%) e "o" é menor.
  const dentro = (o: Elemento, f: Elemento) => o !== f && pct(o.w) * pct(o.h) < pct(f.w) * pct(f.h)
    && pct(o.x) >= pct(f.x) - 1 && pct(o.y) >= pct(f.y) - 1 && pct(o.x) + pct(o.w) <= pct(f.x) + pct(f.w) + 1 && pct(o.y) + pct(o.h) <= pct(f.y) + pct(f.h) + 1;
  const deFundo = (f: Elemento) => f.tipo === "foto" && els.some((o) => (o.tipo === "cor" || o.tipo === "texto" || o.tipo === "foto") && dentro(o, f));
  const ordenados = [...els.filter(deFundo), ...els.filter((e) => e.tipo === "cor"), ...els.filter((e) => e.tipo !== "cor" && !deFundo(e))];
  for (const e of ordenados) {
    if (e.tipo === "texto" && e.fundo_liso) {
      const chave = `t${++nt}`;
      const fs = Math.max(8, Math.round(((Number(e.altura_linha) || 3) * H) / 100 / 1.18));
      const cor = e.papel === "original" ? hex(e.cor) : `var(--${e.papel}, ${hex(e.cor)})`;
      const familia = e.familia === "serifa" ? "'MontCGR', Georgia, serif" : "var(--fonte-apoio, Arial, sans-serif)";
      partes.push(`<div class="tampa" style="${caixa(e)};background:${fundoDe(e)}"></div>`);
      partes.push(`<div class="campo" data-campo="${chave}" style="${caixa(e)};font-size:${fs}px;font-weight:${Math.max(100, Math.min(900, Number(e.peso) || 400))};${e.italico ? "font-style:italic;" : ""}color:${cor};font-family:${familia};text-align:${e.alinhamento}">${esc(e.texto).replace(/\n/g, "<br>")}</div>`);
      campos.push({ chave, rotulo: e.nome || `Texto ${nt}`, tipo: "texto", valor: e.texto ?? "" });
    } else if (e.tipo === "foto") {
      const chave = `f${++nf}`;
      const logos = logosNaFoto.filter((l) => fotoDaLogo(l) === e).map((l) => `<img class="logo logo-na-foto" data-logo alt="" style="${relativa(l, e)}">`).join("");
      partes.push(`<div class="foto" data-campo="${chave}" style="${caixa(e)}">${logos}</div>`);
      campos.push({ chave, rotulo: e.nome || `Foto ${nf}`, tipo: "foto", valor: "" });
    } else if (e.tipo === "logo" && !fotoDaLogo(e)) {
      partes.push(`<div class="tampa tampa-logo" style="${caixa(e)};background:${hex(e.cor_fundo, "transparent")}"></div>`);
      partes.push(`<img class="logo" data-logo alt="" style="${caixa(e)}">`);
    } else if (e.tipo === "cor" && e.papel !== "original" && e.papel !== "texto") {
      partes.push(`<div class="cor" style="${caixa(e)};background:var(--${e.papel}, ${hex(e.cor_fundo || e.cor)})"></div>`);
    }
  }
  const def = { nome, grupo: colecao, largura: W, altura: H, ordem, campos };
  const html = `<!doctype html><html><head><meta charset="utf-8">
<style>html,body{margin:0;padding:0}body{width:${W}px;height:${H}px;position:relative;overflow:hidden}
.base{position:absolute;left:0;top:0;width:100%;height:100%}.tampa,.campo,.foto,.logo,.cor{position:absolute;box-sizing:border-box}
.campo{display:flex;flex-direction:column;justify-content:center;line-height:1.18;white-space:pre-wrap;overflow-wrap:anywhere}
.foto{background-size:cover;background-position:center}.logo{object-fit:contain}
body.sem-logo .logo{display:none}.logo-na-foto{display:none}.foto[style*="background-image"] .logo-na-foto{display:block}
body.sem-logo .foto .logo-na-foto{display:none}</style>
<script type="application/json" id="modelo">${JSON.stringify(def)}</script></head>
<body class="sem-logo"><img class="base" src="${esc(url)}" alt="">${partes.join("")}</body></html>`;
  return { html, campos };
}

async function ler(url: string): Promise<Leitura> {
  if (!CHAVE) throw new Error("O agente está sem a chave do Claude (ANTHROPIC_API_KEY).");
  const client = new Anthropic({ apiKey: CHAVE });
  const r = await client.messages.stream({
    model: MODELO, max_tokens: 16000,
    thinking: { type: "adaptive" },
    output_config: { effort: "high", format: { type: "json_schema", schema: ESQUEMA } },
    system: SISTEMA,
    messages: [{ role: "user", content: [{ type: "image", source: { type: "url", url } }, { type: "text", text: "Mapeie este design. Responda só com o JSON pedido." }] as never }],
  } as never).finalMessage();
  await registrarCusto({ analise: "modelo_converter", etapa: null, modelo: r.model, uso: r.usage });
  if (r.stop_reason === "refusal") throw new Error("O agente recusou ler esta imagem.");
  const t = r.content.find((x) => x.type === "text");
  if (!t || t.type !== "text") throw new Error("O agente não devolveu o mapa do design.");
  return JSON.parse(t.text) as Leitura;
}

/** Tamanho em px de um PNG ou JPEG (para o link do Canva, quando a imagem vem de fora). */
function dimensoes(b: Uint8Array): { w: number; h: number } | null {
  if (b[0] === 0x89 && b[1] === 0x50) return { w: (b[16] << 24) | (b[17] << 16) | (b[18] << 8) | b[19], h: (b[20] << 24) | (b[21] << 16) | (b[22] << 8) | b[23] };
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1], len = (b[i + 2] << 8) | b[i + 3];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8] };
      i += 2 + len;
    }
  }
  return null;
}

/** Abre o link do Canva e pega as imagens das páginas, na ordem. O Canva pode não deixar: aí o erro diz o que fazer. */
async function paginasDoCanva(admin: SupabaseClient, link: string) {
  if (!/^https:\/\/(www\.)?canva\.(com|link)\//i.test(link)) throw new Error("Cole o link de visualização do Canva (canva.com/design/…/view).");
  const r = await fetch(link, { headers: { "User-Agent": "Mozilla/5.0 (compatible; HubLojaMagnetica/1.0)" }, redirect: "follow" });
  if (!r.ok) throw new Error(`O Canva não abriu o link (erro ${r.status}). Confira se o link está público (Compartilhar › Qualquer pessoa com o link) ou baixe as páginas em PNG e suba como arquivo.`);
  const pagina = await r.text();
  const urls = new Set<string>();
  for (const m of pagina.matchAll(/https:\\?\/\\?\/[^"'\s<>]+?\.(?:png|jpe?g)(?:\?[^"'\s<>]*)?/gi)) {
    const u = m[0].replace(/\\\//g, "/").replace(/\\u0026/g, "&");
    if (/canva|cloudfront|media/i.test(u) && !/favicon|logo|icon|avatar|sprite/i.test(u)) urls.add(u);
  }
  const og = /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i.exec(pagina)?.[1];
  const lista = urls.size ? [...urls] : og ? [og] : [];
  if (!lista.length) throw new Error("O Canva não mostrou as páginas deste link para o Hub. Baixe as páginas em PNG (Compartilhar › Baixar) e suba como arquivo: o resultado é o mesmo.");
  const paginas: { caminho: string; url: string; largura: number; altura: number }[] = [];
  for (const u of lista.slice(0, 30)) {
    const img = await fetch(u); if (!img.ok) continue;
    const buf = new Uint8Array(await img.arrayBuffer());
    const d = dimensoes(buf); if (!d || d.w < 300 || d.h < 300) continue;
    const ext = buf[0] === 0x89 ? "png" : "jpg";
    const caminho = `biblioteca/originais/${crypto.randomUUID()}.${ext}`;
    const { error } = await admin.storage.from("conteudo").upload(caminho, buf, { contentType: ext === "png" ? "image/png" : "image/jpeg" });
    if (error) continue;
    paginas.push({ caminho, url: admin.storage.from("conteudo").getPublicUrl(caminho).data.publicUrl, largura: d.w, altura: d.h });
  }
  if (!paginas.length) throw new Error("Não consegui baixar as páginas deste link do Canva. Baixe em PNG e suba como arquivo.");
  return paginas;
}

async function converterUm(admin: SupabaseClient, p: { caminho: string; url: string; largura: number; altura: number; nome: string; ordem: number }, o: { segmento: string; objetivo: string; colecao: string; origem: "print" }) {
  let leitura: Leitura;
  try { leitura = await ler(p.url); }
  catch (e) { leitura = { reproduzivel: false, motivo: `O agente não conseguiu ler o design: ${(e as Error).message}`, elementos: [] }; }
  const textosNaoLisos = leitura.elementos.filter((e) => e.tipo === "texto" && !e.fundo_liso);
  let motivo = leitura.motivo?.trim() ?? "";
  if (textosNaoLisos.length && !motivo) motivo = `Texto sobre foto, degradê ou textura: ${textosNaoLisos.map((e) => `"${e.nome}"`).join(", ")}. O Hub não consegue trocar esse texto sem refazer o fundo.`;
  // Trava: texto de fundo liso dentro de uma foto de fundo, sem o cartão ("cor") marcado por baixo. A loja troca a foto e o cartão some.
  const dentroDe = (o: Elemento, f: Elemento) => { const cx = pct(o.x) + pct(o.w) / 2, cy = pct(o.y) + pct(o.h) / 2; return cx >= pct(f.x) && cx <= pct(f.x) + pct(f.w) && cy >= pct(f.y) && cy <= pct(f.y) + pct(f.h); };
  const fotos = leitura.elementos.filter((e) => e.tipo === "foto");
  const semCartao = leitura.elementos.filter((t) => t.tipo === "texto" && t.fundo_liso
    && fotos.some((f) => dentroDe(t, f) && pct(f.w) * pct(f.h) > pct(t.w) * pct(t.h) * 4)
    && !leitura.elementos.some((c) => c.tipo === "cor" && dentroDe(t, c)));
  if (semCartao.length && !motivo) motivo = `O cartão atrás de ${semCartao.map((e) => `"${e.nome}"`).join(", ")} fica sobre a foto de fundo e não foi marcado. Quando a loja trocar a foto, o cartão sumiria. Use "Reconverter".`;
  const reproduzivel = leitura.reproduzivel && !textosNaoLisos.length && !semCartao.length && leitura.elementos.length > 0;
  if (!leitura.elementos.length && !motivo) motivo = "O agente não achou nenhum ponto trocável (texto, foto ou logo) neste design.";
  const { html, campos } = montarHtml(p.url, p.largura, p.altura, p.nome, o.colecao, p.ordem, leitura.elementos);
  const { data, error } = await admin.from("modelos_design").insert({
    segmento: o.segmento, colecao: o.colecao, nome: p.nome, grupo: o.colecao, ordem: p.ordem, largura: p.largura, altura: p.altura,
    campos, html, liberado: false, objetivo: o.objetivo === "auto" ? (leitura.objetivo || "desejo") : o.objetivo, capa: p.url, origem: o.origem, original: p.caminho,
    situacao: reproduzivel ? "revisar" : "nao_reproduzivel", motivo: reproduzivel ? null : motivo, zonas: leitura.elementos,
  }).select("id").single();
  if (error) throw new Error(error.message);
  return { id: data.id as string, nome: p.nome, situacao: reproduzivel ? "revisar" : "nao_reproduzivel", motivo: reproduzivel ? null : motivo };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const admin = createClient(URL_SB, SERVICO);
    // Quem chama: a equipe (pela tela) ou o banco (fila em lote, com a chave x-aviso).
    const { data: cfg } = await admin.rpc("push_config");
    const doBanco = !!cfg?.aviso_chave && req.headers.get("x-aviso") === cfg.aviso_chave;
    if (!doBanco) {
      const usuario = createClient(URL_SB, ANON, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
      const { data: equipe } = await usuario.rpc("is_equipe");
      if (!equipe) return json({ erro: "Só a equipe sobe modelos." }, 403);
    }
    const b = await req.json();
    // Fila: converte a próxima página pendente do lote.
    if (b.fila) {
      const { data: f } = await admin.rpc("modelos_fila_proxima");
      if (!f?.id) return json({ fila: "vazia" });
      try {
        const r = await converterUm(admin, { caminho: f.original, url: f.url, largura: f.largura, altura: f.altura, nome: f.nome, ordem: f.ordem }, { segmento: f.segmento, objetivo: f.objetivo, colecao: f.colecao, origem: "print" });
        await admin.from("modelos_fila").update({ situacao: "feito", modelo_id: r.id, erro: null, atualizado_em: new Date().toISOString() }).eq("id", f.id);
        return json({ modelos: [r] });
      } catch (e) {
        await admin.from("modelos_fila").update({ situacao: "erro", erro: (e as Error).message, atualizado_em: new Date().toISOString() }).eq("id", f.id);
        return json({ erro: (e as Error).message }, 500);
      }
    }
    // Lote: baixa as páginas (links que expiram, como os do Canva) para o Hub e põe na fila. A conversão vem depois, pela fila.
    if (Array.isArray(b.lote)) {
      const lote = String(b.nome_lote || b.colecao || "Lote");
      let n = 0; const falhas: string[] = [];
      for (const it of b.lote as { url: string; nome: string; ordem: number }[]) {
        try {
          const img = await fetch(it.url); if (!img.ok) throw new Error(`erro ${img.status}`);
          const buf = new Uint8Array(await img.arrayBuffer());
          const d = dimensoes(buf); if (!d) throw new Error("não é PNG nem JPG");
          const ext = buf[0] === 0x89 ? "png" : "jpg";
          const caminho = `biblioteca/originais/${crypto.randomUUID()}.${ext}`;
          const { error } = await admin.storage.from("conteudo").upload(caminho, buf, { contentType: ext === "png" ? "image/png" : "image/jpeg" });
          if (error) throw new Error(error.message);
          const url = admin.storage.from("conteudo").getPublicUrl(caminho).data.publicUrl;
          const { error: e2 } = await admin.from("modelos_fila").insert({ lote, ordem: it.ordem, nome: it.nome, segmento: String(b.segmento || "Todos os nichos"), objetivo: String(b.objetivo || "auto"), colecao: String(b.colecao || lote), original: caminho, url, largura: d.w, altura: d.h });
          if (e2) throw new Error(e2.message);
          n++;
        } catch (e) { falhas.push(`${it.nome}: ${(e as Error).message}`); }
      }
      return json({ na_fila: n, falhas });
    }
    const o = { segmento: String(b.segmento || "Todos os nichos"), objetivo: String(b.objetivo || "desejo"), colecao: String(b.colecao || "Modelos da equipe"), origem: "print" as const };
    if (b.canva) {
      const paginas = await paginasDoCanva(admin, String(b.canva));
      const modelos = [];
      for (let i = 0; i < paginas.length; i++) modelos.push(await converterUm(admin, { ...paginas[i], nome: `${o.colecao} · ${i + 1}`, ordem: i }, o));
      return json({ modelos });
    }
    if (!b.original || !b.url || !b.largura || !b.altura) return json({ erro: "Falta a imagem do design." }, 400);
    return json({ modelos: [await converterUm(admin, { caminho: b.original, url: b.url, largura: Number(b.largura), altura: Number(b.altura), nome: String(b.nome || "Modelo"), ordem: Number(b.ordem) || 0 }, o)] });
  } catch (e) {
    return json({ erro: (e as Error).message }, 500);
  }
});
