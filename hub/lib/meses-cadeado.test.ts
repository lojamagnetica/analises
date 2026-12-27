import assert from "node:assert";
import { comCadeado, mesFechado } from "./meses-cadeado.ts";

const c = { fevereiro: "2026-12-27", dezembro: "2027-01-01" };
assert(mesFechado(c, "fevereiro", "2026-12-27"));
assert(!mesFechado(c, "janeiro", "2026-12-27") && !mesFechado(c, null, "2026-12-27"));
assert(!mesFechado(c, "dezembro", "2026-12-31") && mesFechado(c, "dezembro", "2027-01-01"), "dezembro fecha só quando o mês acaba");
assert.deepEqual(comCadeado(c, "fevereiro", false, "2027-01-20"), { dezembro: "2027-01-01" });
assert.deepEqual(comCadeado({}, "março", true, "2027-01-20"), { março: "2027-01-20" });
console.log("meses-cadeado: tudo certo");
