import { Icone } from "@/components/Icone";
import { Simbolo } from "@/components/Simbolo";
import { PILARES } from "@/lib/curso";

// Capa do Club: o desenho das capas do Calendário Estratégico, na cor do ciclo de outubro a dezembro, com o símbolo em neon.
// Uma cor só para todos os módulos (escolha da Camilla, 27/12/2026).
export function CapaCurso({ codigo, titulo, topo, pilar, progresso, bloqueado, feito, grande }: {
  codigo: string; titulo?: string; topo?: string; pilar?: string | null;
  progresso?: number; bloqueado?: boolean; feito?: boolean; grande?: boolean;
}) {
  const area = pilar ? PILARES[pilar] : topo;
  return (
    <div className={`capa-curso${grande ? " grande" : ""}`}>
      <div className="capa-topo">
        <span><b>{codigo}</b>{area && area !== codigo && <> {area}</>}</span>
        {feito && <span className="capa-ok">✓</span>}
        {bloqueado && <span className="capa-cadeado" role="img" aria-label="bloqueado"><Icone nome="lock" /></span>}
      </div>
      <div className="capa-ima"><Simbolo /></div>
      <span className="capa-tit">{titulo ?? topo}</span>
      {progresso != null && progresso > 0 && <i className="capa-prog" style={{ width: `${Math.min(progresso, 1) * 100}%` }} />}
    </div>
  );
}
