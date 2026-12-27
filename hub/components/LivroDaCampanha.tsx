"use client";

// O livro da campanha como página do Hub: as mesmas folhas, na mesma ordem e com a mesma cara, lidas no celular.
// As folhas vêm do banco (campanha_aprovacao.livro) e só a equipe escreve.
import { useEffect, useMemo, type ReactNode } from "react";
import { limparHtml, type PaginaDoLivro } from "@/lib/campanha-aprovacao";

export function LivroDaCampanha({ paginas, fim }: { paginas: PaginaDoLivro[]; fim?: ReactNode }) {
  const folhas = useMemo(() => paginas.map((p) => ({ ...p, html: limparHtml(p.html) })), [paginas]);
  useEffect(() => {
    const id = "fonte-montserrat-livro";
    if (document.getElementById(id)) return;
    const l = document.createElement("link");
    l.id = id; l.rel = "stylesheet"; l.href = "https://fonts.googleapis.com/css2?family=Montserrat:wght@300;400;500;600;700;800&display=swap";
    document.head.appendChild(l);
  }, []);
  return (
    <div className="lv">
      <style>{CSS}</style>
      <label className="lv-ir">Ir para
        <select defaultValue="" onChange={(e) => { document.getElementById(e.target.value)?.scrollIntoView({ behavior: "smooth", block: "start" }); e.target.value = ""; }}>
          <option value="" disabled>Escolha uma parte da campanha</option>
          {folhas.map((p) => <option key={p.id} value={`lv-${p.id}`}>{p.capitulo ? `${p.capitulo}: ${p.titulo}` : p.titulo}</option>)}
          {fim && <option value="aprovacao">Aprovação</option>}
        </select>
      </label>
      {folhas.map((p) => <section key={p.id} id={`lv-${p.id}`} className={`lv-f ${p.fundo}`} dangerouslySetInnerHTML={{ __html: p.html }} />)}
      {fim}
    </div>
  );
}

const CSS = `
.lv{font-family:Montserrat,var(--font);font-size:15px;line-height:1.55;container-type:inline-size}
.lv-ir{display:block;font-size:14px;font-weight:600;margin-bottom:12px}.lv-ir select{display:block;width:100%;margin-top:4px;font-size:16px}
.lv-f,.lv .ap-quadro{scroll-margin-top:70px}
.lv-f{background:#FBFAF7;color:#252421;border:1px solid #E4DDD1;border-radius:18px;padding:48px 56px;margin-bottom:14px;overflow:hidden;overflow-wrap:break-word}
.lv-f *{box-sizing:border-box}
.lv-f.bege{background:#F3EFE8}.lv-f.navy{background:#020A6D;border-color:#020A6D;color:#fff}
.lv-f .ey{font-size:13px;font-weight:500;opacity:.75;margin-bottom:10px}
.lv-f h1{font:700 32px/1.15 Montserrat,var(--font);margin:0 0 14px;color:#020A6D}.lv-f h1 i,.lv-f .big i{font-style:normal;font-weight:300}
.lv-f h2{font:700 18px/1.3 Montserrat,var(--font);margin:26px 0 9px;color:#020A6D}.lv-f h3{font:600 20px/1.3 Montserrat,var(--font);margin:4px 0 8px;color:inherit}
.lv-f.navy h1,.lv-f.navy h2,.lv-f.navy h3{color:#fff}
.lv-f p{margin:0 0 10px}.lv-f .lead{font-size:17px;max-width:44em;margin-bottom:18px}
.lv-f .g{display:grid;gap:12px;margin:12px 0}.lv-f .g2{grid-template-columns:1fr 1fr}.lv-f .g3{grid-template-columns:repeat(3,1fr)}
.lv-f .c{background:#fff;border:1px solid #E4DDD1;padding:16px 18px;min-width:0}.lv-f .c.n{background:#020A6D;color:#fff;border-color:#020A6D}
.lv-f.navy .c{background:rgba(255,255,255,.07);border-color:rgba(255,255,255,.25)}
.lv-f .k{display:block;font-size:14px;font-weight:700;margin-bottom:5px;color:#020A6D}.lv-f .n .k,.lv-f.navy .k{color:#FFD23F}
.lv-f ul,.lv-f ol{margin:4px 0;padding-left:20px}.lv-f li{margin:5px 0}
.lv-f table{width:100%;border-collapse:collapse;margin:8px 0 14px;font-size:14px}
.lv-f th{text-align:left;font-weight:600;padding:8px 10px;border-bottom:2px solid #020A6D;vertical-align:bottom}
.lv-f td{padding:9px 10px;border-bottom:1px solid #DDD6CA;vertical-align:top}
.lv-f.navy th{border-color:#FFD23F}.lv-f.navy td{border-color:rgba(255,255,255,.22)}
.lv-f .tx{font-weight:600}.lv-f mark{background:#FFE68A;color:#252421;padding:0 3px;border-radius:3px}
.lv-f .bar{display:grid;grid-template-columns:150px 1fr;gap:14px;background:rgba(255,210,63,.18);border-radius:10px;padding:13px 16px;margin:12px 0}.lv-f .bar span{font-weight:700}
.lv-f .nota{font-size:13px;opacity:.85}.lv-f a{color:#020A6D;font-weight:600}.lv-f.navy a{color:#FFD23F}
.lv-f .q{font-size:17px;font-weight:500;color:#020A6D;background:#fff;border:1px solid #E4DDD1;border-radius:10px;padding:12px 16px}
.lv-f.capa{text-align:center;padding-top:70px}.lv-f.capa img{width:110px;margin:0 auto}.lv-f.capa .mid{margin:70px 0 80px}
.lv-f.capa .big{font-size:68px;line-height:1.05;font-weight:800;margin:22px 0}.lv-f.capa .mid p{font-size:20px;font-weight:300}
.lv-f .pe{display:flex;justify-content:space-between;gap:16px;font-size:14px;border-top:1px solid rgba(255,255,255,.35);padding-top:16px;text-align:left}
.lv-f .chart{display:flex;gap:18px;align-items:flex-end;height:250px;margin:14px 0 8px}
.lv-f .wb{flex:1;min-width:0;text-align:center;display:flex;flex-direction:column;align-items:center}.lv-f .wb i{width:100%;background:#020A6D;order:2}.lv-f .wb:last-child i{background:#E0A800}
.lv-f .wb span{order:1;font-weight:700;margin-bottom:5px;font-size:14px}.lv-f .wb em{order:3;font-style:normal;font-size:13px;padding-top:6px}
.lv-f .cal{display:grid;grid-template-columns:repeat(7,1fr);gap:5px}.lv-f .cal>b{font-size:13px;text-align:center}
.lv-f .cal>div{background:#fff;border:1px solid #E4DDD1;min-height:120px;padding:6px;min-width:0}.lv-f .cal .c1{border-top:4px solid #020A6D}.lv-f .cal .c2{border-top:4px solid #E0A800}
.lv-f .cal u{text-decoration:none;font-weight:700;font-size:16px;display:block;margin-bottom:3px}.lv-f .cal u small{display:none}
.lv-f .cal span,.lv-f .leg span{display:block;font-size:12px;line-height:1.3;padding:4px 6px;margin-bottom:3px;font-weight:500}
.lv-f span.p{background:#020A6D;color:#fff}.lv-f span.i{background:#FFD23F}.lv-f span.v{background:#CFEBD6}.lv-f span.s{background:#E6E3F7}.lv-f span.o{background:#EAE4DA}
.lv-f .leg{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.lv-f .rot{margin-bottom:16px;background:#fff;border:1px solid #E4DDD1;padding:18px}.lv-f .rh span{font-size:13px;font-weight:600;opacity:.75}.lv-f .rh b{display:block;font-size:19px;line-height:1.3;color:#020A6D}
.lv-f .rot td:first-child{white-space:nowrap}.lv-f .lg{background:#F3EFE8;border-radius:10px;padding:12px 14px;margin-bottom:8px}
.lv-f .pl{table-layout:fixed}.lv-f .pl td{height:36px;border:1px solid #DDD6CA}.lv-f .pl th:first-child{width:38%}
@container (max-width:700px){
.lv-f{padding:30px 18px;border-radius:16px}.lv-f h1{font-size:27px}
.lv-f .g2,.lv-f .g3{grid-template-columns:1fr}.lv-f .bar{grid-template-columns:1fr;gap:4px}
.lv-f.capa{padding-top:48px}.lv-f.capa .big{font-size:43px}.lv-f.capa .mid{margin:50px 0 56px}.lv-f .pe{flex-direction:column;gap:10px;text-align:center}
.lv-f .chart{gap:8px;height:230px}.lv-f .wb span,.lv-f .wb em{font-size:12px}
.lv-f table:not(.pl) tr:first-child{display:none}
.lv-f table:not(.pl),.lv-f table:not(.pl) tbody,.lv-f table:not(.pl) tr,.lv-f table:not(.pl) td{display:block;width:100%}
.lv-f table:not(.pl) tr{border-bottom:1px solid #CFC7B9;padding:10px 0}.lv-f.navy table:not(.pl) tr{border-color:rgba(255,255,255,.3)}
.lv-f table:not(.pl) td{border:0;padding:3px 0;white-space:normal!important}
.lv-f td[data-h]:not([data-h=""])::before{content:attr(data-h);display:block;font-size:13px;font-weight:600;opacity:.7;margin-top:4px}
.lv-f .pl{font-size:12px}.lv-f .pl th,.lv-f .pl td{padding:6px 4px}
.lv-f .cal{grid-template-columns:1fr;gap:6px}.lv-f .cal>b,.lv-f .cal>div.vazio{display:none}.lv-f .cal>div{min-height:0;padding:8px 10px}.lv-f .cal u small{display:inline;font-size:13px;font-weight:500;margin-left:6px}
.lv-f .cal span{font-size:14px}
}
`;
