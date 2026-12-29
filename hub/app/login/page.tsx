import { Login } from "./Login";
import { Simbolo } from "@/components/Simbolo";
import { NomeHub } from "@/components/NomeHub";

export const metadata = { title: "Entrar" };

export default function Pagina() {
  return (
    <div className="login">
      <div className="login-arte">
        <div className="linha">
          <div className="logo"><Simbolo /></div>
          <NomeHub tamanho={24} />
        </div>
        <div>
          <h1><span>Loja bonita atrai.</span><br /><b className="com-ponto">Loja magnética vende</b></h1>
          <p style={{ opacity: 0.8, maxWidth: 420 }}>
            Jornada, Plano de Ação, reuniões, scripts, planejamento e o Fale com a Camilla.
          </p>
        </div>
        <small style={{ opacity: 0.6 }}>Método Loja Magnética · um método magnética</small>
      </div>
      <div className="login-form">
        <Login />
      </div>
    </div>
  );
}
