import { Link } from "react-router-dom";
import "./Header.css";

function Header({ user, onLogout }) {
  return (
    <header className="header">
      <div className="header-logo">
        <Link to="/">
          <h1>EntreClubes</h1>
        </Link>
      </div>

      <nav className="header-nav">
        <Link to="/">Início</Link>
        <Link to="/explorar">Explorar clubes</Link>
        <Link to="/pessoas">Pessoas</Link>
      </nav>

      <div className="header-user">
        {user ? (
          <>
            <span>Meu perfil</span>
            <button onClick={onLogout}>Sair</button>
          </>
        ) : (
          <>
            <Link to="/login">Entrar</Link>
           <Link to="/cadastro">Cadastrar</Link>
          </>
        )}
      </div>
    </header>
  );
}

export default Header;