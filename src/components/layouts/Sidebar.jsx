import { useState, useEffect, useMemo } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import * as clubService from "../../services/clubService";
import "./Sidebar.css";

function getClubInitials(name = "") {
  const parts = String(name || "EC")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "EC";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function Sidebar({ user, mobileOpen = false, onCloseMobile = () => {} }) {
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(() => {
    return localStorage.getItem("ec-sidebar-collapsed") === "true";
  });

  const [forumsExpanded, setForumsExpanded] = useState(true);
  const [myClubs, setMyClubs] = useState([]);
  const [loadingClubs, setLoadingClubs] = useState(false);
  const [activeClubInfo, setActiveClubInfo] = useState(null);

  const clubMatch = location.pathname.match(/^\/clube\/([^/]+)/);
  const currentClubId = clubMatch ? clubMatch[1] : null;

  useEffect(() => {
    localStorage.setItem("ec-sidebar-collapsed", String(collapsed));
  }, [collapsed]);

  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  useEffect(() => {
    let cancelled = false;

    async function loadUserClubs() {
      if (!user?.uid) {
        if (!cancelled) {
          setMyClubs([]);
          setLoadingClubs(false);
        }
        return;
      }

      setLoadingClubs(true);
      try {
        if (typeof clubService.getUserClubs === "function") {
          const list = await clubService.getUserClubs(user.uid);
          if (!cancelled && Array.isArray(list)) {
            setMyClubs(list);
            setLoadingClubs(false);
            return;
          }
        }

        if (typeof clubService.getClubs === "function") {
          const allClubs = await clubService.getClubs(user.uid);
          if (!cancelled && Array.isArray(allClubs)) {
            const joined = allClubs.filter(
              (c) => c.creatorId === user.uid || Boolean(c.isMember)
            );
            setMyClubs(joined);
          }
        }
      } catch (err) {
        console.error("Erro ao carregar fóruns na barra lateral:", err);
      } finally {
        if (!cancelled) setLoadingClubs(false);
      }
    }

    loadUserClubs();

    return () => {
      cancelled = true;
    };
  }, [user, location.pathname]);

  useEffect(() => {
    let cancelled = false;

    async function loadCurrentClubContext() {
      if (!currentClubId || typeof clubService.getClubById !== "function") {
        if (!cancelled) setActiveClubInfo(null);
        return;
      }

      try {
        const clubData = await clubService.getClubById(currentClubId);
        let activeCycle = null;

        if (
          clubData?.format === "cycles" &&
          typeof clubService.getClubCycles === "function"
        ) {
          const cyclesList = await clubService.getClubCycles(currentClubId);
          activeCycle = cyclesList.find((c) => c.status === "active") || null;
        }

        if (!cancelled && clubData) {
          setActiveClubInfo({
            id: clubData.id,
            name: clubData.name,
            format: clubData.format,
            activeCycle
          });
        }
      } catch {
        if (!cancelled) setActiveClubInfo(null);
      }
    }

    loadCurrentClubContext();

    return () => {
      cancelled = true;
    };
  }, [currentClubId, location.search]);

  const { ownedClubs, followedClubs } = useMemo(() => {
    if (!user?.uid) return { ownedClubs: [], followedClubs: [] };

    const owned = [];
    const followed = [];

    myClubs.forEach((club) => {
      if (club.creatorId === user.uid || club.myRole === "admin") {
        owned.push(club);
      } else {
        followed.push(club);
      }
    });

    return { ownedClubs: owned, followedClubs: followed };
  }, [myClubs, user?.uid]);

  function goToClubArea(areaType, cycleId = null) {
    if (!currentClubId) return;
    onCloseMobile();
    if (areaType === "cycle" && cycleId) {
      navigate(`/clube/${currentClubId}?area=cycle&cycleId=${cycleId}`);
    } else {
      navigate(`/clube/${currentClubId}?area=general`);
    }
  }

  const isCompact = collapsed && !mobileOpen;

  function renderForumItem(club, isOwner = false) {
    const isCurrent = currentClubId === club.id;
    return (
      <Link
        key={club.id}
        to={`/clube/${club.id}`}
        onClick={onCloseMobile}
        title={`${club.name}${isOwner ? " (Seu fórum)" : ""}`}
        className={`ec-club-shortcut ${isCurrent ? "is-active" : ""}`}
      >
        <span className="ec-club-mini-avatar">
          {club.photoURL ? (
            <img src={club.photoURL} alt={club.name} />
          ) : (
            getClubInitials(club.name)
          )}
        </span>

        {!isCompact && (
          <>
            <span className="ec-truncate">{club.name}</span>
            {isOwner && (
              <span className="ec-owner-badge" title="Você administra este fórum">
                Dono
              </span>
            )}
          </>
        )}
      </Link>
    );
  }

  return (
    <>
      {mobileOpen && (
        <div
          className="ec-sidebar-backdrop"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`ec-sidebar ${isCompact ? "is-collapsed" : ""} ${
          mobileOpen ? "is-mobile-open" : ""
        }`}
        aria-label="Menu lateral"
      >
        <div className="ec-sidebar-card">
          <div className="ec-sidebar-top">
            {!isCompact && <span className="ec-sidebar-heading">Menu</span>}

            <button
              type="button"
              className="ec-collapse-btn ec-desktop-only"
              onClick={() => setCollapsed((prev) => !prev)}
              title={isCompact ? "Expandir menu lateral" : "Recolher menu lateral"}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                className={isCompact ? "is-rotated" : ""}
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M18.75 19.5l-7.5-7.5 7.5-7.5m-6 15L5.25 12l7.5-7.5"
                />
              </svg>
              {!isCompact && <span>Recolher</span>}
            </button>

            <button
              type="button"
              className="ec-collapse-btn ec-mobile-only"
              onClick={onCloseMobile}
              aria-label="Fechar menu"
            >
              <span>✕ Fechar</span>
            </button>
          </div>

          <nav className="ec-sidebar-nav">
            <Link
              to="/"
              onClick={onCloseMobile}
              className={`ec-nav-item ${location.pathname === "/" ? "is-active" : ""}`}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M2.25 12l8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25"
                />
              </svg>
              {!isCompact && <span>Início</span>}
            </Link>

            <Link
              to="/explorar"
              onClick={onCloseMobile}
              className={`ec-nav-item ${
                location.pathname === "/explorar" ? "is-active" : ""
              }`}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25"
                />
              </svg>
              {!isCompact && <span>Explorar clubes</span>}
            </Link>

            <Link
              to="/pessoas"
              onClick={onCloseMobile}
              className={`ec-nav-item ${
                location.pathname === "/pessoas" ? "is-active" : ""
              }`}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z"
                />
              </svg>
              {!isCompact && <span>Pessoas</span>}
            </Link>

            {user && (
              <Link
                to="/criar-clube"
                onClick={onCloseMobile}
                className={`ec-nav-item ${
                  location.pathname === "/criar-clube" ? "is-active" : ""
                }`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 4.5v15m7.5-7.5h-15"
                  />
                </svg>
                {!isCompact && <span>Criar clube</span>}
              </Link>
            )}
          </nav>

          {activeClubInfo && !isCompact && (
            <div className="ec-sidebar-section">
              <span className="ec-sidebar-heading">Neste clube</span>
              <div className="ec-sidebar-club-shortcuts">
                <button
                  type="button"
                  className="ec-subnav-btn"
                  onClick={() => goToClubArea("general")}
                >
                  <span># Geral</span>
                </button>

                {activeClubInfo.format === "cycles" && activeClubInfo.activeCycle && (
                  <button
                    type="button"
                    className="ec-subnav-btn"
                    onClick={() =>
                      goToClubArea("cycle", activeClubInfo.activeCycle.id)
                    }
                  >
                    <span className="ec-subnav-dot" />
                    <span className="ec-truncate">
                      {activeClubInfo.activeCycle.title}
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Aba Meus fóruns (criados + seguidos/participando) */}
          {user && (
            <div className="ec-sidebar-section">
              {!isCompact ? (
                <button
                  type="button"
                  className="ec-sidebar-accordion-trigger"
                  onClick={() => setForumsExpanded((prev) => !prev)}
                  aria-expanded={forumsExpanded}
                >
                  <span className="ec-sidebar-heading">
                    Meus fóruns {myClubs.length > 0 ? `(${myClubs.length})` : ""}
                  </span>
                  <span
                    className={`ec-sidebar-chevron ${
                      forumsExpanded ? "is-open" : ""
                    }`}
                  >
                    ▾
                  </span>
                </button>
              ) : null}

              {(isCompact || forumsExpanded) && (
                <div className="ec-sidebar-clubs">
                  {loadingClubs && myClubs.length === 0 ? (
                    !isCompact && (
                      <p className="ec-sidebar-empty">Carregando fóruns...</p>
                    )
                  ) : myClubs.length === 0 ? (
                    !isCompact && (
                      <div className="ec-sidebar-empty-box">
                        <p className="ec-sidebar-empty">
                          Você ainda não participa de nenhum fórum.
                        </p>
                        <Link
                          to="/explorar"
                          onClick={onCloseMobile}
                          className="ec-sidebar-explore-link"
                        >
                          Explorar fóruns →
                        </Link>
                      </div>
                    )
                  ) : (
                    <>
                      {ownedClubs.map((club) => renderForumItem(club, true))}
                      {followedClubs.map((club) => renderForumItem(club, false))}
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </>
  );
}

export default Sidebar;