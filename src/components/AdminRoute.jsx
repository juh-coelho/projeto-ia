import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { isPlatformAdmin } from "../services/adminService";

function AdminRoute({ user, children }) {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [authorized, setAuthorized] = useState(false);

  useEffect(() => {
    let active = true;

    async function verifyRole() {
      if (!user?.uid) {
        if (active) {
          setAuthorized(false);
          setChecking(false);
        }
        return;
      }

      setChecking(true);
      const allowed = await isPlatformAdmin(user.uid);
      if (active) {
        setAuthorized(allowed);
        setChecking(false);
      }
    }

    verifyRole();
    return () => {
      active = false;
    };
  }, [user?.uid]);

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (checking) {
    return (
      <div
        style={{
          minHeight: "60vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#FAF8F5",
          color: "#6A6158",
          fontFamily: "'Plus Jakarta Sans', sans-serif",
          fontSize: "0.92rem"
        }}
      >
        Verificando permissões de Administrador Geral...
      </div>
    );
  }

  if (!authorized) {
    return (
      <div
        style={{
          minHeight: "70vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
          background: "#FAF8F5",
          color: "#24201C",
          fontFamily: "'Plus Jakarta Sans', sans-serif"
        }}
      >
        <div
          style={{
            maxWidth: "440px",
            width: "100%",
            background: "#FFFFFF",
            border: "1px solid #E7E2DA",
            borderRadius: "16px",
            padding: "24px",
            boxShadow: "0 4px 16px rgba(36, 32, 28, 0.05)"
          }}
        >
          <span
            style={{
              display: "inline-block",
              fontSize: "0.72rem",
              fontWeight: 700,
              textTransform: "uppercase",
              padding: "3px 8px",
              borderRadius: "6px",
              background: "#F8ECE7",
              color: "#9E5A40",
              marginBottom: "10px"
            }}
          >
            Acesso restrito
          </span>
          <h1
            style={{
              margin: "0 0 8px",
              fontFamily: "'Newsreader', Georgia, serif",
              fontSize: "1.65rem",
              fontWeight: 600
            }}
          >
            Área exclusiva de Administração Geral
          </h1>
          <p
            style={{
              margin: "0 0 18px",
              fontSize: "0.88rem",
              color: "#6A6158",
              lineHeight: 1.55
            }}
          >
            Sua conta não possui o cargo <strong>admingeral</strong>.
            Administradores de clube gerenciam apenas seus próprios clubes; a
            supervisão global da plataforma é restrita.
          </p>
          <button
            type="button"
            onClick={() => navigate("/")}
            style={{
              padding: "9px 16px",
              borderRadius: "8px",
              border: "none",
              background: "#2D4A3E",
              color: "#FFFFFF",
              fontWeight: 600,
              fontSize: "0.85rem",
              cursor: "pointer"
            }}
          >
            Voltar ao EntreClubes
          </button>
        </div>
      </div>
    );
  }

  return children;
}

export default AdminRoute;