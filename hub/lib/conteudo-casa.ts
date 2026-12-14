// Conteúdo da casa: planejamento do perfil da empresa (@lojasmagneticas, antes @magnetica.hub), do perfil da Camilla, o calendário da Claudia e o perfil @aclaudiamergulhao.
// A Camilla vê todos; quem tem perfil próprio vê só os dele (perfis.perfil_conteudo, um ou mais separados por vírgula).
import { supabaseBrowser } from "@/lib/supabase/client";

export type Perfil = "magnetica" | "camilla" | "claudia" | "claudiamergulhao";
export type StatusCasa = "Ideia" | "Planejado" | "Roteiro pronto" | "Gravado ou arte pronta" | "Postado";

export type PostCasa = {
  id: string;
  perfil: Perfil;
  data: string | null;
  horario: string | null;
  formato: string;
  funcao: string | null;
  editoria: string | null;
  titulo: string;
  gancho: string;
  angulo: string;
  palavra_chave: string | null;
  conteudo: string;
  legenda: string;
  comentario_fixado: string | null;
  status: StatusCasa;
  alcance: number | null;
  envios: number | null;
  notion_url: string | null;
  /** URLs públicas dos PNGs prontos para postar, na ordem dos slides. */
  midias?: string[] | null;
  /** Montador de carrossel: slides editáveis (texto e foto) que viram PNG no navegador. */
  montagem?: Montagem | null;
};

export type SlideMontagem = { bg: string; html: string };
export type Montagem = {
  /** CSS dos slides (classes com prefixo mc-), medidas de 1080x1350. */
  css: string;
  /** Galeria: ids "foto:<uuid>" de conteudo_fotos (ensaio + fotos que a pessoa sobe). */
  fotos: string[];
  slides: SlideMontagem[];
  aprovado?: { por: string; em: string } | null;
};

export const PERFIS: Record<Perfil, { nome: string; arroba: string; titulo: string; avatar: string; editorias: string[] }> = {
  magnetica: {
    nome: "Lojas Magnéticas",
    arroba: "@lojasmagneticas",
    titulo: "Empresa · @lojasmagneticas",
    avatar: "/conteudo/avatar-lojas-magneticas.jpg",
    editorias: ["O que postar esta semana", "Dado do varejo", "Na prática", "Estratégia de loja", "Caso de loja", "Calendário do mês", "Fundadoras", "Convite"],
  },
  camilla: {
    nome: "Camilla Ribeiro",
    arroba: "@camillaribeiromentora",
    titulo: "Meu perfil · @camillaribeiromentora",
    avatar: "/conteudo/avatar-camilla.jpg",
    editorias: ["Prática de atendimento", "Gestão do dono", "Data e contexto", "Prova e transformação"],
  },
  claudia: {
    nome: "Claudia",
    arroba: "Conteúdos estratégicos",
    titulo: "Calendário da Claudia · Conteúdos estratégicos",
    avatar: "/conteudo/avatar-magnetica.jpg",
    editorias: ["Método", "Bastidores da casa", "Prova e transformação", "Dúvidas das lojas", "Turmas e eventos"],
  },
  claudiamergulhao: {
    nome: "Cláudia Mergulhão",
    arroba: "@aclaudiamergulhao",
    titulo: "Cláudia Mergulhão · @aclaudiamergulhao",
    avatar: "/conteudo/avatar-magnetica.jpg",
    editorias: ["Meus acertos de lojista", "Frase da segunda", "Dicas que vendem", "Datas e calendário", "Respiro"],
  },
};

/** Os perfis que a pessoa vê: a Camilla, todos; quem tem um perfil próprio (a Claudia), só o dele. */
export const perfisVisiveis = (aprova: boolean, meu: string | null): Perfil[] =>
  aprova ? (Object.keys(PERFIS) as Perfil[]) : (meu ?? "").split(",").map((x) => x.trim()).filter((x): x is Perfil => x in PERFIS);

export const STATUS_CASA: StatusCasa[] = ["Ideia", "Planejado", "Roteiro pronto", "Gravado ou arte pronta", "Postado"];
export const FORMATOS_CASA = ["Carrossel tweet", "Carrossel", "Split-screen", "Reel no carro", "Reel 35s", "Post de frase", "Post de foto", "Stories"];
export const FUNCOES = ["Atrair", "Educar mentalidade", "Gerar desejo", "Gerar lead", "Conectar", "Reativar"];
export const HORARIOS = ["06h", "08h", "12h", "18h", "19h"];

export const ehCarrossel = (formato: string) => /carrossel/i.test(formato);

const sb = () => supabaseBrowser();

export async function listarPosts(perfil: Perfil) {
  const { data, error } = await sb().from("conteudo_casa").select("*").eq("perfil", perfil).order("data", { nullsFirst: false }).order("horario");
  if (error) throw new Error(error.message);
  return (data ?? []) as PostCasa[];
}

export async function lerPost(id: string) {
  const { data, error } = await sb().from("conteudo_casa").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data as PostCasa | null;
}

export async function criarPost(p: Partial<PostCasa> & { perfil: Perfil }) {
  const { data, error } = await sb().from("conteudo_casa").insert(p).select("id").single();
  if (error) throw new Error(error.message);
  return data.id as string;
}

export async function salvarPost(id: string, p: Partial<PostCasa>) {
  const { error } = await sb().from("conteudo_casa").update({ ...p, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function apagarPost(id: string) {
  const { error } = await sb().from("conteudo_casa").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

// ───── Fotos do montador (conteudo_fotos: só quem aprova e a dona do perfil veem) ─────

export type FotoMini = { id: string; nome: string | null; mini: string | null };

export async function listarFotos(perfil: Perfil) {
  const { data, error } = await sb().from("conteudo_fotos").select("id, nome, mini").eq("perfil", perfil).order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as FotoMini[];
}

export async function lerFotos(ids: string[]) {
  if (!ids.length) return {} as Record<string, string>;
  const { data, error } = await sb().from("conteudo_fotos").select("id, dados").in("id", ids);
  if (error) throw new Error(error.message);
  return Object.fromEntries(((data ?? []) as { id: string; dados: string }[]).map((f) => [f.id, f.dados]));
}

/** Guarda uma foto do montador. Com `id`, grava naquele id (importação das fotos do ensaio). */
export async function guardarFoto(perfil: Perfil, nome: string, dados: string, mini: string, id?: string) {
  const q = id
    ? sb().from("conteudo_fotos").upsert({ id, perfil, nome, dados, mini })
    : sb().from("conteudo_fotos").insert({ perfil, nome, dados, mini });
  const { data, error } = await q.select("id").single();
  if (error) throw new Error(error.message);
  return data.id as string;
}

/** Sobe o vídeo ou as imagens prontas do post (pasta do post no bucket "conteudo") e soma em `midias`. */
export async function subirMidias(post: Pick<PostCasa, "id" | "midias">, arquivos: File[]) {
  const urls: string[] = [];
  for (const f of arquivos) {
    const nome = f.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9.]+/g, "-");
    const caminho = `${post.id}/${Date.now()}-${nome}`;
    const { error } = await sb().storage.from("conteudo").upload(caminho, f, { contentType: f.type || undefined, upsert: false });
    if (error) throw new Error(error.message);
    urls.push(sb().storage.from("conteudo").getPublicUrl(caminho).data.publicUrl);
  }
  const midias = [...(post.midias ?? []), ...urls];
  await salvarPost(post.id, { midias });
  return midias;
}

/** Métrica-norte: envios por alcance, em %. */
export function taxaEnvio(p: Pick<PostCasa, "alcance" | "envios">) {
  return p.alcance && p.envios != null ? (p.envios / p.alcance) * 100 : null;
}

// ───── Carrossel tweet (modelo validado do perfil) ─────

export type Slide =
  | { tipo: "hook"; texto: string }
  | { tipo: "pratica"; titulo: string; texto: string }
  | { tipo: "par"; pares: { nao: string; sim: string }[] };

/**
 * Lê os slides do material escrito no padrão do Sistema CCC:
 * "**Slide 1 (gancho):** texto" · "**Slide 2 · Prática 1: título.**" + explicação · "❌ … ✅ …".
 */
export function lerSlides(md: string): Slide[] {
  const corpo = md.replace(/\r/g, "").split(/\n## (?!Slides)/)[0];
  const marcas = [...corpo.matchAll(/\*\*Slide\s+\d+([^*]*)\*\*/g)];
  if (!marcas.length) {
    // Formato em lista: "1. **(gancho)** texto" · "2. **Prática 1: título.** explicação"
    return [...corpo.matchAll(/^\d+\.\s+\*\*([^*]+)\*\*\s*(.*)$/gm)].map((m) => {
      const pratica = m[1].trim().match(/^(Prática\s+\d+\s*:\s*.+?)\.?$/i);
      return pratica ? { tipo: "pratica", titulo: pratica[1], texto: m[2].trim() } : { tipo: "hook", texto: m[2].trim() };
    });
  }
  return marcas.map((m, i) => {
    const fim = i + 1 < marcas.length ? marcas[i + 1].index! : corpo.length;
    const cab = m[1].trim();
    const resto = corpo.slice(m.index! + m[0].length, fim).replace(/^\s*:?\s*/, "").trim();
    const pratica = cab.match(/(Prática\s+\d+\s*:\s*.+?)\.?\s*:?$/i);
    if (pratica) return { tipo: "pratica", titulo: pratica[1].trim(), texto: resto };
    const linhas = resto.split("\n").map((l) => l.trim()).filter(Boolean);
    const pares = linhas.filter((l) => l.includes("❌") && l.includes("✅"));
    if (pares.length) {
      return {
        tipo: "par",
        pares: pares.map((l) => {
          const [a, b] = l.split("✅");
          return { nao: a.replace("❌", "").replace(/[·|]\s*$/, "").trim(), sim: b.trim() };
        }),
      };
    }
    return { tipo: "hook", texto: resto };
  });
}
