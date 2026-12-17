import { useState, useEffect, useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useNotify } from "../context/NotifyContext";
import * as clubService from "../services/clubService";
import * as postService from "../services/postService";
import { getUserLikedPostIds } from "../services/postService";
import FormattedContent from "../components/FormattedContent";
import LikeButton from "../components/LikeButton";
import "./Home.css";

const DAY_MS = 1000 * 60 * 60 * 24;

function toDateObj(timestamp) {
  if (!timestamp) return null;
  if (typeof timestamp.toDate === "function") return timestamp.toDate();
  if (timestamp instanceof Date) return timestamp;
  const parsed = new Date(timestamp);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatDateTime(timestamp) {
  const date = toDateObj(timestamp);
  if (!date) return "Agora mesmo";
  return date.toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short"
  });
}

function getInitials(name = "") {
  const parts = String(name || "EC")
    .replace(/^@/, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "EC";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function Home({ user }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const notify = useNotify();
  const searchQuery = searchParams.get("q") || "";

  const [clubs, setClubs] = useState([]);
  const [cycleHighlights, setCycleHighlights] = useState([]);
  const [feedPosts, setFeedPosts] = useState([]);
  const [likedPostIds, setLikedPostIds] = useState(() => new Set());
  const [feedFilter, setFeedFilter] = useState("all"); // all | no-spoiler | featured
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function loadHomeData() {
      setLoading(true);

      try {
        const clubsList =
          typeof clubService.getClubs === "function"
            ? await clubService.getClubs(user?.uid)
            : [];

        const visibleClubs = Array.isArray(clubsList)
          ? clubsList.filter((c) => c.status !== "archived")
          : [];

        if (!active) return;
        setClubs(visibleClubs);

        // Deslogado: SOMENTE clubes públicos
        // Logado: clubes onde participa + clubes públicos
        const allowedClubs = visibleClubs.filter((c) =>
          user
            ? Boolean(c.isMember) || c.visibility === "public"
            : c.visibility === "public"
        );

        const cycleClubs = user
          ? allowedClubs.filter((c) => c.format === "cycles").slice(0, 6)
          : [];

        if (
          typeof clubService.getClubCycles === "function" &&
          cycleClubs.length > 0
        ) {
          const now = new Date();
          const summaries = await Promise.all(
            cycleClubs.map(async (club) => {
              try {
                const cycles = await clubService.getClubCycles(club.id);
                const activeCycle = cycles.find((cy) => cy.status === "active");

                if (activeCycle) {
                  const end = toDateObj(activeCycle.endAt);
                  const remainingDays = end
                    ? Math.max(0, Math.ceil((end - now) / DAY_MS))
                    : null;

                  return {
                    clubId: club.id,
                    clubName: club.name,
                    cycleTitle: activeCycle.title,
                    type: "active",
                    remainingDays
                  };
                }

                const upcoming = cycles
                  .filter(
                    (cy) => cy.status === "scheduled" && toDateObj(cy.startAt)
                  )
                  .sort((a, b) => toDateObj(a.startAt) - toDateObj(b.startAt))[0];

                if (upcoming) {
                  const start = toDateObj(upcoming.startAt);
                  const daysUntilStart = Math.max(
                    0,
                    Math.ceil((start - now) / DAY_MS)
                  );
                  return {
                    clubId: club.id,
                    clubName: club.name,
                    cycleTitle: upcoming.title,
                    type: "upcoming",
                    daysUntilStart
                  };
                }

                return null;
              } catch {
                return null;
              }
            })
          );

          if (active) {
            setCycleHighlights(summaries.filter(Boolean));
          }
        } else if (active) {
          setCycleHighlights([]);
        }

        const targetClubs = allowedClubs.slice(0, 6);
        const collected = [];

        if (
          typeof postService.getClubPosts === "function" &&
          targetClubs.length > 0
        ) {
          for (const c of targetClubs) {
            try {
              const posts = await postService.getClubPosts(
                c.id,
                "general",
                null
              );
              if (Array.isArray(posts)) {
                posts.slice(0, 4).forEach((p) => {
                  if (!user && c.visibility !== "public") return;
                  collected.push({
                    ...p,
                    clubId: c.id,
                    clubName: c.name,
                    clubVisibility: c.visibility
                  });
                });
              }
            } catch {
              // Ignora falhas individuais de consulta
            }
          }

          collected.sort((a, b) => {
            const timeA = toDateObj(a.createdAt)?.getTime() || 0;
            const timeB = toDateObj(b.createdAt)?.getTime() || 0;
            return timeB - timeA;
          });
        }

        const q = searchQuery.trim().toLowerCase();
        const finalPosts = q
          ? collected.filter((p) =>
              `${p.title || ""} ${p.content || ""} ${p.authorName || ""} ${
                p.clubName || ""
              }`
                .toLowerCase()
                .includes(q)
            )
          : collected;

        if (active) {
          setFeedPosts(finalPosts);
        }

        if (
          user?.uid &&
          finalPosts.length > 0 &&
          typeof getUserLikedPostIds === "function"
        ) {
          const likedSet = await getUserLikedPostIds(
            user.uid,
            finalPosts.map((p) => p.id)
          );
          if (active) setLikedPostIds(likedSet);
        } else if (active) {
          setLikedPostIds(new Set());
        }
      } catch (error) {
        console.error("Erro ao carregar página inicial:", error);
        if (active) {
          notify.error(
            error?.message || "Não foi possível carregar o feed inicial."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadHomeData();

    return () => {
      active = false;
    };
  }, [user, searchQuery, notify]);

  const filteredPosts = useMemo(() => {
    return feedPosts.filter((post) => {
      if (!user && post.clubVisibility !== "public") return false;
      if (feedFilter === "no-spoiler" && post.hasSpoiler) return false;
      if (feedFilter === "featured" && !post.isFeatured && !post.isPinned) {
        return false;
      }
      return true;
    });
  }, [feedPosts, feedFilter, user]);

  const suggestedClubs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const pool = user
      ? clubs
      : clubs.filter((c) => c.visibility === "public");

    const filtered = q
      ? pool.filter((c) =>
          `${c.name || ""} ${c.category || ""} ${c.description || ""}`
            .toLowerCase()
            .includes(q)
        )
      : pool;

    return filtered.slice(0, 4);
  }, [clubs, user, searchQuery]);

  function handleClearQuery() {
    const next = new URLSearchParams(searchParams);
    next.delete("q");
    setSearchParams(next, { replace: true });
  }

  return (
    <main className="ec-home">
      <section className="ec-hero-banner">
        <div>
          <span className="ec-hero-eyebrow">ENTRECLUBES · COMUNIDADE</span>
          <h1>Encontre sua comunidade.</h1>
          <p>
            {user
              ? "Acompanhe as conversas dos clubes que você participa e descubra publicações abertas da comunidade."
              : "Explore publicações de clubes públicos e encontre espaços para conversar sobre o que você gosta."}
          </p>
        </div>

        <div className="ec-hero-actions">
          <Link to="/explorar" className="ec-hero-btn-primary">
            Explorar clubes
          </Link>
          {user ? (
            <Link to="/criar-clube" className="ec-hero-btn-secondary">
              + Criar clube
            </Link>
          ) : (
            <Link to="/login" className="ec-hero-btn-secondary">
              Entrar
            </Link>
          )}
        </div>
      </section>

      <div className="ec-home-grid">
        <section className="ec-home-feed">
          <div className="ec-home-section-head">
            <div>
              <h2>
                {user
                  ? "Publicações recentes"
                  : "Publicações de clubes públicos"}
              </h2>
              {searchQuery.trim() && (
                <p className="ec-home-search-hint">
                  Filtrando por <strong>&ldquo;{searchQuery.trim()}&rdquo;</strong>{" "}
                  ·{" "}
                  <button
                    type="button"
                    className="ec-home-inline-clear"
                    onClick={handleClearQuery}
                  >
                    Limpar busca
                  </button>
                </p>
              )}
            </div>

            {feedPosts.length > 0 && (
              <div className="ec-home-filter-pills">
                {[
                  { id: "all", label: "Tudo" },
                  { id: "no-spoiler", label: "Sem spoiler" },
                  { id: "featured", label: "Fixadas / Destaque" }
                ].map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    className={`ec-home-pill ${
                      feedFilter === pill.id ? "is-active" : ""
                    }`}
                    onClick={() => setFeedFilter(pill.id)}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {loading ? (
            <p className="ec-home-empty">Carregando publicações...</p>
          ) : filteredPosts.length === 0 ? (
            <div className="ec-home-empty">
              <h3>
                {searchQuery.trim()
                  ? "Nenhuma publicação corresponde à busca"
                  : "Nenhuma publicação encontrada por aqui"}
              </h3>
              <p>
                {searchQuery.trim()
                  ? "Tente outro termo ou busque em todos os clubes e pessoas."
                  : user
                  ? "Entre em clubes ou explore novas comunidades para ver mais publicações no seu feed."
                  : "Ainda não há publicações em clubes públicos no momento."}
              </p>
              <div className="ec-home-empty-actions">
                {searchQuery.trim() && (
                  <>
                    <Link
                      to={`/buscar?q=${encodeURIComponent(searchQuery.trim())}`}
                      className="ec-hero-btn-primary"
                    >
                      Buscar em tudo
                    </Link>
                    <button
                      type="button"
                      className="ec-hero-btn-secondary"
                      onClick={handleClearQuery}
                    >
                      Limpar busca
                    </button>
                  </>
                )}
                {!searchQuery.trim() && (
                  <Link to="/explorar" className="ec-hero-btn-primary">
                    Explorar clubes
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <div className="ec-home-posts-list">
              {filteredPosts.map((post) => {
                const hasSpoiler = Boolean(post.hasSpoiler);
                return (
                  <article
                    className="ec-home-post-card"
                    key={`${post.clubId}-${post.id}`}
                  >
                    <div className="ec-home-post-top">
                      <div className="ec-home-post-author">
                        <span className="ec-home-avatar">
                          {post.authorPhotoURL ? (
                            <img
                              src={post.authorPhotoURL}
                              alt={post.authorName || "Usuário"}
                              style={{
                                width: "100%",
                                height: "100%",
                                objectFit: "cover",
                                borderRadius: "50%"
                              }}
                            />
                          ) : (
                            getInitials(post.authorName)
                          )}
                        </span>
                        <div>
                          {post.authorId ? (
                            <Link
                              to={`/usuario/${post.authorId}`}
                              className="author-profile-link"
                            >
                              <strong>{post.authorName || "Usuário"}</strong>
                            </Link>
                          ) : (
                            <strong>{post.authorName || "Usuário"}</strong>
                          )}
                          <small>
                            em{" "}
                            <Link
                              to={`/clube/${post.clubId}`}
                              className="ec-home-club-link"
                            >
                              {post.clubName}
                            </Link>{" "}
                            · {formatDateTime(post.createdAt)}
                          </small>
                        </div>
                      </div>

                      {hasSpoiler && (
                        <span className="ec-home-spoiler-badge">
                          Spoiler
                          {post.spoilerDescription
                            ? `: ${post.spoilerDescription}`
                            : ""}
                        </span>
                      )}
                    </div>

                    <Link
                      to={`/clube/${post.clubId}/post/${post.id}`}
                      className="ec-home-post-link"
                    >
                      <h3>{post.title || "Publicação"}</h3>

                      <div className="ec-home-post-excerpt">
                        <div
                          className={
                            hasSpoiler ? "ec-spoiler-blur-wrap" : undefined
                          }
                        >
                          <FormattedContent
                            content={post.content || ""}
                            preview={true}
                            blurred={hasSpoiler}
                          />
                        </div>
                      </div>
                    </Link>

                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        marginTop: "10px",
                        gap: "12px"
                      }}
                    >
                      <LikeButton
                        postId={post.id}
                        clubId={post.clubId}
                        user={user}
                        initialLiked={likedPostIds.has(post.id)}
                        initialCount={post.likesCount || 0}
                        onChange={({ liked, likesCount }) => {
                          setLikedPostIds((prev) => {
                            const next = new Set(prev);
                            if (liked) next.add(post.id);
                            else next.delete(post.id);
                            return next;
                          });
                          setFeedPosts((prev) =>
                            prev.map((item) =>
                              item.id === post.id ? { ...item, likesCount } : item
                            )
                          );
                        }}
                      />

                      <Link
                        to={`/clube/${post.clubId}/post/${post.id}`}
                        className="ec-home-read-more"
                      >
                        {hasSpoiler
                          ? "Publicação com spoiler — abrir para revelar →"
                          : "Ler discussão →"}
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <aside className="ec-home-sidebar">
          {user && cycleHighlights.length > 0 && (
            <div className="ec-home-side-card">
              <h3>Ciclos em movimento</h3>
              <ul className="ec-home-cycle-list">
                {cycleHighlights.map((item) => (
                  <li key={item.clubId} className="ec-home-cycle-item">
                    <Link to={`/clube/${item.clubId}`}>
                      <strong>{item.cycleTitle}</strong>
                      <span>{item.clubName}</span>
                      <small
                        className={
                          item.type === "upcoming" ? "is-upcoming" : ""
                        }
                      >
                        {item.type === "active"
                          ? item.remainingDays === 0
                            ? "Encerra hoje"
                            : `${item.remainingDays} ${
                                item.remainingDays === 1
                                  ? "dia restante"
                                  : "dias restantes"
                              }`
                          : item.daysUntilStart === 0
                          ? "Começa hoje"
                          : `Começa em ${item.daysUntilStart} ${
                              item.daysUntilStart === 1 ? "dia" : "dias"
                            }`}
                      </small>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="ec-home-side-card">
            <div className="ec-home-side-head">
              <h3>{user ? "Clubes para explorar" : "Clubes públicos"}</h3>
              <Link to="/explorar">Ver todos</Link>
            </div>

            {suggestedClubs.length === 0 ? (
              <p className="ec-home-side-empty">
                Nenhum clube disponível no momento.
              </p>
            ) : (
              <ul className="ec-home-clubs-list">
                {suggestedClubs.map((club) => (
                  <li key={club.id}>
                    <Link
                      to={`/clube/${club.id}`}
                      className="ec-home-mini-club"
                    >
                      <div>
                        <strong>{club.name}</strong>
                        <small>
                          {club.category} ·{" "}
                          {club.format === "forum" ? "Fórum" : "Por ciclos"}
                        </small>
                      </div>
                      <span>→</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}

export default Home;