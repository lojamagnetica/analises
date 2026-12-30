import { Icone } from "@/components/Icone";
import { BASE } from "@/lib/config";
import { PILARES } from "@/lib/curso";

// Capa do Club (identidade de 29/12/2026): foto em preto e branco e a faixa vinho com o código e o nome.
// Cada fundamento tem a sua foto (public/curso/pb-*.jpg); o que não está na lista usa os cabides.
const FOTOS: Record<string, [foto: string, posicao: string]> = {
  "00": ["livros", "50% 12%"], "0": ["livros", "50% 12%"],
  "01.1": ["escritorio", "60% 20%"], "01.2": ["cabides", "50% 50%"], "01.3": ["arara", "60% 20%"], "01.4": ["livros", "50% 12%"],
  "02.1": ["atendimento", "50% 15%"], "02.2": ["loja", "45% 50%"], "02.3": ["blazer", "50% 15%"], "02.4": ["abajur", "50% 40%"],
  "03.1": ["cafe", "50% 15%"], "03.2": ["atendimento", "78% 15%"], "03.3": ["roupas", "50% 50%"], "03.4": ["museu", "30% 30%"],
  "04.1": ["modelo", "62% 20%"], "04.2": ["museu", "30% 30%"], "04.3": ["casaco", "25% 50%"], "04.4": ["arara", "60% 20%"],
  "+": ["blazer", "50% 15%"],
};

export function CapaCurso({ codigo, titulo, topo, pilar, progresso, bloqueado, feito, grande }: {
  codigo: string; titulo?: string; topo?: string; pilar?: string | null;
  progresso?: number; bloqueado?: boolean; feito?: boolean; grande?: boolean;
}) {
  const [foto, posicao] = FOTOS[codigo] ?? ["cabides", "50% 50%"];
  const area = pilar ? PILARES[pilar] : topo;
  return (
    <div className={`capa-curso${grande ? " grande" : ""}${bloqueado ? " fechada" : ""}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="capa-img" src={`${BASE}/curso/pb-${foto}.jpg`} alt="" loading="lazy" style={{ objectPosition: posicao }} />
      {feito && <span className="capa-ok">✓</span>}
      {bloqueado && <span className="capa-cadeado" role="img" aria-label="bloqueado"><Icone nome="lock" tamanho={15} /></span>}
      <div className="capa-faixa">
        <small>{codigo}{!pilar && area && area !== codigo && area !== titulo ? ` · ${area}` : ""}</small>
        <b>{titulo ?? topo}</b>
      </div>
      {progresso != null && progresso > 0 && <i className="capa-prog" style={{ width: `${Math.min(progresso, 1) * 100}%` }} />}
    </div>
  );
}
