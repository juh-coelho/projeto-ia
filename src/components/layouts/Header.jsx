import { useState, useEffect, useRef } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../../firebase";
import { getClubById } from "../../services/clubService";
import "./Header.css";

function getInitials(name = "", email = "") {
  const source = String(name || email || "EC").replace(/^@/, "").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "EC";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function Header({
  user,
  avatarUrl,
  onLogout,
  theme,
  onToggleTheme,
  unreadNotificationsCount = 0,
  onOpenMobileMenu
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [menuOpen, setMenuOpen] = useState(false);
  const [activeClubName, setActiveClubName] = useState("");
  const [searchValue, setSearchValue] = useState(searchParams.get("q") || "");
  const [profilePhoto, setProfilePhoto] = useState(null);
  const [profileName, setProfileName] = useState("");

  const userMenuRef = useRef(null);
  const isHomePage = location.pathname === "/";
  const isExplorePage = location.pathname === "/explorar";
  const clubMatch = location.pathname.match(/^\/clube\/([^/]+)/);
  const currentClubId = clubMatch ? clubMatch[1] : null;

  // Escuta o perfil público do usuário logado em tempo real
  useEffect(() => {
    if (!user?.uid) {
      setProfilePhoto(null);
      setProfileName("");
      return;
    }

    const unsubscribe = onSnapshot(
      doc(db, "publicProfiles", user.uid),
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data();
          setProfilePhoto(data.photoURL || null);
          setProfileName(
            data.username
              ? `@${data.username.replace(/^@/, "")}`
              : data.name || ""
          );
        } else {
          setProfilePhoto(null);
          setProfileName("");
        }
      },
      () => {
        setProfilePhoto(null);
        setProfileName("");
      }
    );

    return () => unsubscribe();
  }, [user?.uid]);

  useEffect(() => {
    let cancelled = false;

    if (!currentClubId) {
      const timeoutId = window.setTimeout(() => {
        if (!cancelled) setActiveClubName("");
      }, 0);
      return () => {
        cancelled = true;
        window.clearTimeout(timeoutId);
      };
    }

    getClubById(currentClubId)
      .then((clubData) => {
        if (!cancelled) {
          setActiveClubName(clubData?.name || "");
        }
      })
      .catch(() => {
        if (!cancelled) setActiveClubName("");
      });

    return () => {
      cancelled = true;
    };
  }, [currentClubId]);

  useEffect(() => {
    const nextQ = searchParams.get("q") || "";
    const timeoutId = window.setTimeout(() => {
      setSearchValue(nextQ);
    }, 0);
    return () => window.clearTimeout(timeoutId);
  }, [location.pathname, searchParams]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setMenuOpen(false);
    }, 0);
    return () => window.clearTimeout(timeoutId);
  }, [location.pathname]);

  useEffect(() => {
    function handleOutsideClick(event) {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  function handleSearchChange(event) {
    const value = event.target.value;
    setSearchValue(value);

    if (currentClubId || isExplorePage || isHomePage) {
      const nextParams = new URLSearchParams(searchParams);
      if (value.trim()) {
        nextParams.set("q", value);
      } else {
        nextParams.delete("q");
      }
      setSearchParams(nextParams, { replace: true });
    }
  }

  function handleSearchSubmit(e) {
    e.preventDefault();
    const trimmed = searchValue.trim();

    if (currentClubId || isExplorePage || isHomePage) {
      if (trimmed) {
        navigate(`${location.pathname}?q=${encodeURIComponent(trimmed)}`);
      } else {
        navigate(location.pathname);
      }
      return;
    }

    if (trimmed) {
      navigate(`/buscar?q=${encodeURIComponent(trimmed)}`);
    } else {
      navigate("/buscar");
    }
  }

  function handleClearSearch() {
    setSearchValue("");
    if (currentClubId || isExplorePage || isHomePage) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete("q");
      setSearchParams(nextParams, { replace: true });
    }
  }

  const avatarSrc = profilePhoto || user?.photoURL || null;
  const displayName =
    profileName ||
    user?.displayName ||
    (user?.email ? user.email.split("@")[0] : "Leitor");

  const searchPlaceholder = currentClubId
    ? `Pesquisar no clube ${activeClubName || "atual"}...`
    : "Buscar clubes, publicações públicas ou pessoas...";

  return (
    <header className="ec-topbar">
      <div className="ec-topbar-inner">
        {/* Esquerda: Botão Hambúrguer (mobile) + Logo */}
        <div className="ec-topbar-left">
          <button
            type="button"
            className="ec-mobile-menu-btn"
            onClick={onOpenMobileMenu}
            aria-label="Abrir menu de navegação"
            title="Abrir menu"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"
              />
            </svg>
          </button>

          <Link to="/" className="ec-brand">
            <span className="ec-brand-mark" aria-hidden="true">
              e
            </span>
            <span className="ec-brand-name">EntreClubes</span>
          </Link>
        </div>

        {/* Centro: Barra de pesquisa contextual */}
        <form className="ec-topbar-search" onSubmit={handleSearchSubmit} role="search">
          <svg
            className="ec-search-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"
            />
          </svg>

          <input
            type="text"
            value={searchValue}
            onChange={handleSearchChange}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
          />

          {searchValue && (
            <button
              type="button"
              className="ec-search-clear"
              onClick={handleClearSearch}
              title="Limpar pesquisa"
            >
              ×
            </button>
          )}
        </form>

        {/* Direita: Notificações + Menu do usuário */}
        <div className="ec-topbar-right">
          {user ? (
            <>
              <Link
                to="/notificacoes"
                className={`ec-icon-btn ${
                  location.pathname === "/notificacoes" ? "is-active" : ""
                }`}
                title="Notificações"
                aria-label="Notificações"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0"
                  />
                </svg>
                {unreadNotificationsCount > 0 && (
                  <span className="ec-notif-dot" aria-hidden="true" />
                )}
              </Link>

              <div className="ec-user-dropdown" ref={userMenuRef}>
                <button
                  type="button"
                  className={`ec-user-trigger ${menuOpen ? "is-open" : ""}`}
                  onClick={() => setMenuOpen((prev) => !prev)}
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                >
                  {avatarSrc ? (
                    <img
                      src={avatarSrc}
                      alt={displayName}
                      className="ec-user-avatar-img"
                    />
                  ) : (
                    <span className="ec-user-avatar-fallback">
                      {getInitials(displayName, user.email)}
                    </span>
                  )}

                  <span className="ec-user-name">{displayName}</span>

                  <svg
                    className={`ec-user-chevron ${menuOpen ? "is-open" : ""}`}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M19.5 8.25l-7.5 7.5-7.5-7.5"
                    />
                  </svg>
                </button>

                {menuOpen && (
                  <div className="ec-user-menu" role="menu">
                    <div className="ec-user-menu-header">
                      <strong>{displayName}</strong>
                      {user.email && <small>{user.email}</small>}
                    </div>

                    <div className="ec-user-menu-divider" />

                    <button
                      type="button"
                      className="ec-user-menu-item"
                      onClick={onToggleTheme}
                      role="menuitem"
                    >
                      <span className="ec-menu-item-label">
                        {theme === "dark" ? "☀️ Tema claro" : "🌙 Tema escuro"}
                      </span>
                      <span className="ec-theme-pill">
                        {theme === "dark" ? "Escuro" : "Claro"}
                      </span>
                    </button>

                    <Link
                      to="/perfil"
                      className="ec-user-menu-item"
                      role="menuitem"
                    >
                      <span>Ver perfil</span>
                    </Link>

                    <Link
                      to="/explorar?participacao=joined"
                      className="ec-user-menu-item"
                      role="menuitem"
                    >
                      <span>Meus clubes</span>
                    </Link>

                    <div className="ec-user-menu-divider" />

                    <button
                      type="button"
                      className="ec-user-menu-item is-danger"
                      onClick={() => {
                        setMenuOpen(false);
                        onLogout();
                      }}
                      role="menuitem"
                    >
                      <span>Sair da conta</span>
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="ec-auth-links">
              <button
                type="button"
                className="ec-icon-btn"
                onClick={onToggleTheme}
                title={theme === "dark" ? "Mudar para tema claro" : "Mudar para tema escuro"}
              >
                {theme === "dark" ? "☀️" : "🌙"}
              </button>
              <Link to="/login" className="ec-btn-login">
                Entrar
              </Link>
              <Link to="/cadastro" className="ec-btn-register">
                Cadastrar
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

export default Header;