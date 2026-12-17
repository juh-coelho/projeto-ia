import { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useNotify } from "../context/NotifyContext";
import * as clubService from "../services/clubService";
import {
  searchAccessiblePosts,
  searchPublicProfiles
} from "../services/postService";
import FormattedContent from "../components/FormattedContent";
import "./SearchResults.css";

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

function SearchResults({ user }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const notify = useNotify();
  const queryText = searchParams.get("q") || "";

  const [inputValue, setInputValue] = useState(queryText);
  const [activeTab, setActiveTab] = useState("all"); // all | clubs | posts | people

  const [matchedClubs, setMatchedClubs] = useState([]);
  const [matchedPosts, setMatchedPosts] = useState([]);
  const [matchedPeople, setMatchedPeople] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setInputValue(queryText);
  }, [queryText]);

  useEffect(() => {
    let active = true;

    async function runGlobalSearch() {
      const term = queryText.trim();

      if (!term) {
        setMatchedClubs([]);
        setMatchedPosts([]);
        setMatchedPeople([]);
        setLoading(false);
        return;
      }

      setLoading(true);

      try {
        const allClubs =
          typeof clubService.getClubs === "function"
            ? await clubService.getClubs(user?.uid)
            : [];

        const visibleClubs = Array.isArray(allClubs)
          ? allClubs.filter((c) => c.status !== "archived")
          : [];

        const lowerTerm = term.toLowerCase();

        // 1. Clubes que batem com o termo
        const clubsFiltered = visibleClubs.filter((club) => {
          const haystack = [
            club.name || "",
            club.description || "",
            club.category || "",
            club.creatorName || ""
          ]
            .join(" ")
            .toLowerCase();

          return haystack.includes(lowerTerm);
        });

        // 2. Publicações: apenas de clubes públicos ou onde o usuário é membro
        const allowedClubs = visibleClubs.filter((c) =>
          user
            ? Boolean(c.isMember) || c.visibility === "public"
            : c.visibility === "public"
        );

        const [postsFound, peopleFound] = await Promise.all([
          searchAccessiblePosts(term, allowedClubs, 20),
          term.length >= 2
            ? searchPublicProfiles(term, user?.uid || null)
            : Promise.resolve([])
        ]);

        if (!active) return;
        setMatchedClubs(clubsFiltered);
        setMatchedPosts(postsFound);
        setMatchedPeople(peopleFound);
      } catch (error) {
        console.error("Erro na busca global:", error);
        if (active) {
          notify.error(
            error?.message || "Não foi possível concluir a busca."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    runGlobalSearch();

    return () => {
      active = false;
    };
  }, [queryText, user, notify]);

  function handleSubmit(event) {
    event.preventDefault();
    const trimmed = inputValue.trim();
    if (trimmed) {
      setSearchParams({ q: trimmed });
    } else {
      setSearchParams({});
    }
  }

  const totalCount =
    matchedClubs.length + matchedPosts.length + matchedPeople.length;

  const showClubs = activeTab === "all" || activeTab === "clubs";
  const showPosts = activeTab === "all" || activeTab === "posts";
  const showPeople = activeTab === "all" || activeTab === "people";

  return (
    <main className="ec-search-page">
      <header className="ec-search-header">
        <div>
          <span className="ec-search-eyebrow">BUSCA GLOBAL</span>
          <h1>
            {queryText.trim()
              ? `Resultados para "${queryText.trim()}"`
              : "Pesquisar no EntreClubes"}
          </h1>
        </div>

        <form className="ec-search-form" onSubmit={handleSubmit}>
          <input
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="Buscar clubes, publicações, #tags ou pessoas..."
          />
          <button type="submit">Buscar</button>
        </form>

        {queryText.trim() && (
          <div className="ec-search-tabs" role="tablist">
            {[
              { id: "all", label: `Tudo (${totalCount})` },
              { id: "clubs", label: `Clubes (${matchedClubs.length})` },
              { id: "posts", label: `Publicações (${matchedPosts.length})` },
              { id: "people", label: `Pessoas (${matchedPeople.length})` }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                className={`ec-search-tab ${
                  activeTab === tab.id ? "is-active" : ""
                }`}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
      </header>

      {!queryText.trim() ? (
        <section className="ec-search-empty">
          <h2>Digite algo para pesquisar</h2>
          <p>
            Você pode buscar clubes por tema, publicações por título ou tag, e
            pessoas pelo nome ou @usuário.
          </p>
        </section>
      ) : loading ? (
        <p className="ec-search-state">Buscando no EntreClubes...</p>
      ) : totalCount === 0 ? (
        <section className="ec-search-empty">
          <h2>Nenhum resultado encontrado</h2>
          <p>
            Não encontramos clubes, publicações acessíveis ou pessoas para{" "}
            <strong>&ldquo;{queryText.trim()}&rdquo;</strong>.
          </p>
          <Link to="/explorar" className="ec-search-explore-btn">
            Explorar todos os clubes
          </Link>
        </section>
      ) : (
        <div className="ec-search-sections">
          {/* Clubes */}
          {showClubs && matchedClubs.length > 0 && (
            <section className="ec-search-block">
              <div className="ec-search-block-head">
                <h2>Clubes ({matchedClubs.length})</h2>
                {activeTab === "all" && matchedClubs.length > 4 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("clubs")}
                  >
                    Ver todos
                  </button>
                )}
              </div>

              <div className="ec-search-clubs-grid">
                {(activeTab === "all"
                  ? matchedClubs.slice(0, 4)
                  : matchedClubs
                ).map((club) => (
                  <article className="ec-search-club-card" key={club.id}>
                    <div className="ec-search-club-badges">
                      <span>{club.category}</span>
                      <span
                        className={
                          club.visibility === "public"
                            ? "is-public"
                            : "is-private"
                        }
                      >
                        {club.visibility === "public" ? "Público" : "Privado"}
                      </span>
                    </div>

                    <h3>{club.name}</h3>
                    <p>
                      {club.description ||
                        "Este clube ainda não possui descrição."}
                    </p>

                    <div className="ec-search-club-footer">
                      <span>
                        {club.format === "forum" ? "Fórum" : "Por ciclos"}
                      </span>
                      <Link to={`/clube/${club.id}`}>Ver clube →</Link>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* Publicações */}
          {showPosts && matchedPosts.length > 0 && (
            <section className="ec-search-block">
              <div className="ec-search-block-head">
                <h2>Publicações ({matchedPosts.length})</h2>
                {activeTab === "all" && matchedPosts.length > 5 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("posts")}
                  >
                    Ver todas
                  </button>
                )}
              </div>

              <div className="ec-search-posts-list">
                {(activeTab === "all"
                  ? matchedPosts.slice(0, 5)
                  : matchedPosts
                ).map((post) => {
                  const hasSpoiler = Boolean(post.hasSpoiler);
                  return (
                    <article
                      className="ec-search-post-card"
                      key={`${post.clubId}-${post.id}`}
                    >
                      <div className="ec-search-post-meta">
                        <span>
                          <strong>{post.authorName || "Usuário"}</strong> em{" "}
                          <Link to={`/clube/${post.clubId}`}>
                            {post.clubName}
                          </Link>{" "}
                          · {formatDateTime(post.createdAt)}
                        </span>

                        {hasSpoiler && (
                          <span className="ec-search-spoiler-badge">
                            Spoiler
                          </span>
                        )}
                      </div>

                      <Link
                        to={`/clube/${post.clubId}/post/${post.id}`}
                        className="ec-search-post-link"
                      >
                        <h3>{post.title || "Publicação"}</h3>
                        <div className="ec-search-post-excerpt">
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
                        <span className="ec-search-open-post">
                          {hasSpoiler
                            ? "Publicação com spoiler — abrir para revelar →"
                            : "Abrir publicação →"}
                        </span>
                      </Link>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {/* Pessoas */}
          {showPeople && matchedPeople.length > 0 && (
            <section className="ec-search-block">
              <div className="ec-search-block-head">
                <h2>Pessoas ({matchedPeople.length})</h2>
              </div>

              <div className="ec-search-people-grid">
                {matchedPeople.map((person) => (
                  <div className="ec-search-person-card" key={person.id}>
                    <span className="ec-search-person-avatar">
                      {getInitials(person.name || person.username)}
                    </span>
                    <div className="ec-search-person-info">
                      <strong>{person.name || "Membro"}</strong>
                      {person.username && (
                        <small>@{person.username.replace(/^@/, "")}</small>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </main>
  );
}

export default SearchResults;