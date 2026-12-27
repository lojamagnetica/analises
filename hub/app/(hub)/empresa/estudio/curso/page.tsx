"use client";

// Roteiros do curso (Minha área da Camilla): o Club módulo por módulo, com o roteiro de gravação de cada aula e as ferramentas.
// Só lê: a aula e a ferramenta vêm do curso (curso_*), o roteiro vem do estúdio dela (estudio_docs, só a dona vê), ligados pelo código.
import Link from "next/link";
import { MinhaArea } from "@/components/MinhaArea";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { buscarCurso, type Ferramenta } from "@/lib/curso";
import { PROJETO_CURSO, classeStatus, listarDocs } from "@/lib/estudio";

const abrirFerramenta = (f: Ferramenta) =>
  f.url ? f.url : f.formato !== "No Hub" ? null : f.nome.startsWith("Raio-X") ? "/cursos/raio-x" : "/cursos/fundamento?c=fim";

export default function RoteirosDoCurso() {
  const { estudio, aprova } = useEquipe();
  const pode = estudio && aprova;
  const { dados } = useDados(async () => {
    if (!pode) return null;
    const [curso, docs] = await Promise.all([buscarCurso(null), listarDocs()]);
    return { curso, roteiros: docs.filter((d) => d.projeto === PROJETO_CURSO) };
  }, [pode]);

  if (!pode) return <><Titulo titulo="Roteiros do curso" /><div className="card"><p className="mudo" style={{ margin: 0 }}>Área particular da Camilla.</p></div></>;
  if (!dados) return <Carregando />;

  const { curso: c, roteiros } = dados;
  const roteiroDe = (codigo: string) => roteiros.find((d) => d.ref === codigo);
  const semAula = roteiros.filter((d) => !c.aulas.some((a) => a.codigo === d.ref));
  const numeros = [
    { rotulo: "Aulas com roteiro", valor: `${c.aulas.filter((a) => roteiroDe(a.codigo)).length} de ${c.aulas.length}` },
    { rotulo: "Aulas com vídeo", valor: `${c.aulas.filter((a) => a.video_url).length} de ${c.aulas.length}` },
    { rotulo: "Ferramentas prontas", valor: `${c.ferramentas.filter(abrirFerramenta).length} de ${c.ferramentas.length}` },
  ];

  return (
    <>
      <MinhaArea aba="curso" />
      <p className="ajuda mb">O curso completo, módulo por módulo: abra a aula para ler, editar ou gravar com o teleprompter. Só você vê os roteiros.</p>

      <div className="grade g3 mb">
        {numeros.map((n) => <div key={n.rotulo} className="card estudio-cont" style={{ cursor: "default" }}><small>{n.rotulo}</small><b>{n.valor}</b></div>)}
      </div>

      {c.modulos.map((m) => {
        const aulas = c.aulas.filter((a) => a.modulo_id === m.id);
        const ferramentas = c.ferramentas.filter((f) => f.modulo_id === m.id);
        return (
          <section key={m.id} className="card mb">
            <div className="linha entre" style={{ marginBottom: 6 }}>
              <h2 style={{ margin: 0 }}>{m.titulo}</h2>
              <span className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>{aulas.length} {aulas.length === 1 ? "aula" : "aulas"} · {ferramentas.length} ferramentas</span>
            </div>
            {aulas.map((a) => {
              const d = roteiroDe(a.codigo);
              const linha = (
                <>
                  <span className="estudio-ref">{a.codigo}</span>
                  <span className="estudio-tit"><b>{a.titulo}</b><small>{a.duracao ? `${a.duracao} min · ` : ""}{a.video_url ? "vídeo no Hub" : "sem vídeo"}</small></span>
                  <span className={`selo ${d ? classeStatus(d.status) : "alerta"}`}>{d ? d.status : "Sem roteiro"}</span>
                </>
              );
              return d
                ? <Link key={a.id} href={`/empresa/estudio/doc?id=${d.id}`} className="estudio-item">{linha}</Link>
                : <div key={a.id} className="estudio-item">{linha}</div>;
            })}
            {ferramentas.length > 0 && (
              <details className="mt">
                <summary style={{ cursor: "pointer" }}>Ferramentas do módulo ({ferramentas.filter(abrirFerramenta).length} de {ferramentas.length} prontas)</summary>
                {ferramentas.map((f) => {
                  const href = abrirFerramenta(f);
                  return (
                    <div key={f.id} className="estudio-item">
                      <span className="estudio-ref">{f.fundamento ?? "·"}</span>
                      <span className="estudio-tit"><b>{f.nome}</b><small>{f.formato}</small></span>
                      {!href ? <span className="selo espera">Em produção</span>
                        : f.url ? <a className="btn s peq" href={href} target="_blank" rel="noopener">Abrir</a>
                        : <Link className="btn s peq" href={href}>Abrir</Link>}
                    </div>
                  );
                })}
              </details>
            )}
          </section>
        );
      })}

      {semAula.length > 0 && (
        <section className="card mb">
          <h2 style={{ marginTop: 0 }}>Roteiros sem aula no Club</h2>
          {semAula.map((d) => (
            <Link key={d.id} href={`/empresa/estudio/doc?id=${d.id}`} className="estudio-item">
              <span className="estudio-ref">{d.ref ?? "·"}</span>
              <span className="estudio-tit"><b>{d.titulo}</b><small>{d.tipo}</small></span>
              <span className={`selo ${classeStatus(d.status)}`}>{d.status}</span>
            </Link>
          ))}
        </section>
      )}
    </>
  );
}
