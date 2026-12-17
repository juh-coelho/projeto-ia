import { useState, useEffect, useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useNotify } from "../context/NotifyContext";
import { getClubs } from "../services/clubService";
import ClubAvatar from "../components/ClubAvatar";
import "./ExploreClubs.css";

function formatDate(timestamp) {
  if (!timestamp) return "Data não disponível";
  if (typeof timestamp.toDate === "function") {
    return timestamp.toDate().toLocaleDateString("pt-BR");
  }
  const parsed = new Date(timestamp);
  return Number.isNaN(parsed.getTime())
    ? "Data não disponível"
    : parsed.toLocaleDateString("pt-BR");
}

function ExploreClubs({ user }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const notify = useNotify();

  const [clubs, setClubs] = useState([]);
  const [loading, setLoading] = useState(true);

  const [localSearch, setLocalSearch] = useState(searchParams.get("q") || "");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedFormat, setSelectedFormat] = useState("all"); // all | cycles | forum
  const [selectedVisibility, setSelectedVisibility] = useState("all"); // all | public | private
  const [participationFilter, setParticipationFilter] = useState(
    searchParams.get("participacao") || "all" // all | joined | available
  );

  const urlQuery = searchParams.get("q") || "";
  const urlParticipation = searchParams.get("participacao") || "all";

  useEffect(() => {
    setLocalSearch(urlQuery);
  }, [urlQuery]);

  useEffect(() => {
    setParticipationFilter(urlParticipation);
  }, [urlParticipation]);

  useEffect(() => {
    let active = true;

    async function loadClubs() {
      setLoading(true);

      try {
        const clubsList = await getClubs(user?.uid);

        if (active) {
          setClubs(clubsList.filter((club) => club.status !== "archived"));
        }
      } catch (error) {
        console.error("Erro ao buscar clubes:", error);
        if (active) {
          notify.error(
            error?.message || "Não foi possível carregar os clubes."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadClubs();

    return () => {
      active = false;
    };
  }, [user, notify]);

  function handleSearchChange(value) {
    setLocalSearch(value);
    const nextParams = new URLSearchParams(searchParams);
    if (value.trim()) {
      nextParams.set("q", value);
    } else {
      nextParams.delete("q");
    }
    setSearchParams(nextParams, { replace: true });
  }

  function handleParticipationChange(nextValue) {
    setParticipationFilter(nextValue);
    const nextParams = new URLSearchParams(searchParams);
    if (nextValue && nextValue !== "all") {
      nextParams.set("participacao", nextValue);
    } else {
      nextParams.delete("participacao");
    }
    setSearchParams(nextParams, { replace: true });
  }

  const categories = useMemo(() => {
    const unique = new Set(
      clubs.map((c) => c.category).filter(Boolean)
    );
    return Array.from(unique).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [clubs]);

  const filteredClubs = useMemo(() => {
    const q = localSearch.trim().toLowerCase();

    return clubs.filter((club) => {
      if (selectedCategory !== "all" && club.category !== selectedCategory) {
        return false;
      }

      if (selectedFormat !== "all" && club.format !== selectedFormat) {
        return false;
      }

      if (
        selectedVisibility !== "all" &&
        club.visibility !== selectedVisibility
      ) {
        return false;
      }

      if (participationFilter === "joined" && !club.isMember) {
        return false;
      }

      if (participationFilter === "available" && club.isMember) {
        return false;
      }

      if (!q) return true;

      const haystack = [
        club.name || "",
        club.description || "",
        club.category || "",
        club.creatorName || ""
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(q);
    });
  }, [
    clubs,
    localSearch,
    selectedCategory,
    selectedFormat,
    selectedVisibility,
    participationFilter
  ]);

  const hasActiveFilters =
    Boolean(localSearch.trim()) ||
    selectedCategory !== "all" ||
    selectedFormat !== "all" ||
    selectedVisibility !== "all" ||
    participationFilter !== "all";

  function clearAllFilters() {
    setLocalSearch("");
    setSelectedCategory("all");
    setSelectedFormat("all");
    setSelectedVisibility("all");
    setParticipationFilter("all");
    setSearchParams({}, { replace: true });
  }

  if (loading) {
    return (
      <main className="explore-page">
        <p className="explore-state">Carregando clubes...</p>
      </main>
    );
  }

  return (
    <main className="explore-page">
      <header className="explore-header">
        <div>
          <span className="explore-eyebrow">ENCONTRE SUA COMUNIDADE</span>
          <h1>Explorar clubes</h1>
          <p>
            Descubra espaços para compartilhar interesses e conversar com outras
            pessoas.
          </p>
        </div>

        {user && (
          <Link to="/criar-clube" className="create-club-link">
            + Criar clube
          </Link>
        )}
      </header>

      {/* Barra de busca + filtros */}
      <section className="explore-filters-bar" aria-label="Filtros de clubes">
        <div className="explore-search-row">
          <div className="explore-search-input-wrap">
            <input
              type="text"
              value={localSearch}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Buscar por nome, descrição, categoria ou criador..."
            />
            {localSearch && (
              <button
                type="button"
                className="explore-clear-btn"
                onClick={() => handleSearchChange("")}
                title="Limpar busca"
              >
                ×
              </button>
            )}
          </div>

          <span className="explore-results-count">
            {filteredClubs.length}{" "}
            {filteredClubs.length === 1 ? "clube" : "clubes"}
          </span>
        </div>

        <div className="explore-filter-controls">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            aria-label="Filtrar por categoria"
          >
            <option value="all">Todas as categorias</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={selectedFormat}
            onChange={(e) => setSelectedFormat(e.target.value)}
            aria-label="Filtrar por formato"
          >
            <option value="all">Todos os formatos</option>
            <option value="cycles">Por ciclos</option>
            <option value="forum">Fórum</option>
          </select>

          <select
            value={selectedVisibility}
            onChange={(e) => setSelectedVisibility(e.target.value)}
            aria-label="Filtrar por visibilidade"
          >
            <option value="all">Públicos e privados</option>
            <option value="public">Apenas públicos</option>
            <option value="private">Apenas privados</option>
          </select>

          {user && (
            <div className="explore-participation-pills">
              {[
                { id: "all", label: "Todos" },
                { id: "joined", label: "Meus clubes" },
                { id: "available", label: "Não participo" }
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`explore-pill-btn ${
                    participationFilter === item.id ? "is-active" : ""
                  }`}
                  onClick={() => handleParticipationChange(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              className="explore-reset-btn"
              onClick={clearAllFilters}
            >
              Limpar filtros
            </button>
          )}
        </div>
      </section>

      {filteredClubs.length === 0 ? (
        <section className="empty-clubs">
          <h2>
            {hasActiveFilters
              ? "Nenhum clube encontrado com esses filtros"
              : "Nenhum clube encontrado"}
          </h2>
          <p>
            {hasActiveFilters
              ? "Tente ajustar sua busca ou limpar os filtros aplicados."
              : "Que tal criar o primeiro?"}
          </p>
          {hasActiveFilters ? (
            <button
              type="button"
              className="create-club-link"
              onClick={clearAllFilters}
            >
              Limpar filtros
            </button>
          ) : (
            user && (
              <Link to="/criar-clube" className="create-club-link">
                Criar clube
              </Link>
            )
          )}
        </section>
      ) : (
        <section className="clubs-grid">
          {filteredClubs.map((club) => (
            <article className="club-card" key={club.id}>
              <div className="club-card-top">
                <span className="club-category">{club.category}</span>

                <span
                  className={`club-visibility ${
                    club.visibility === "public" ? "is-public" : "is-private"
                  }`}
                >
                  {club.visibility === "public" ? "Público" : "Privado"}
                </span>
              </div>

              <div className="club-card-header">
                <ClubAvatar name={club.name} photoURL={club.photoURL} />
                <h2>{club.name}</h2>
              </div>

              <p className="club-description">
                {club.description || "Este clube ainda não possui descrição."}
              </p>

              <div className="club-card-details">
                <p>
                  <span>Funcionamento</span>
                  {club.format === "forum" ? "Fórum" : "Por ciclos"}
                </p>

                <p>
                  <span>Criado por</span>
                  {club.creatorName || "Criador"}
                </p>

                <p>
                  <span>Criado em</span>
                  {formatDate(club.createdAt)}
                </p>

                <p>
                  <span>Participantes</span>
                  {club.memberCount === null || club.memberCount === undefined
                    ? "Visível para membros"
                    : `${club.memberCount} ${
                        club.memberCount === 1 ? "membro" : "membros"
                      }`}
                </p>
              </div>

              {club.isMember && (
                <p className="club-member-status">
                  ✓ Você participa deste clube
                  {club.myRole === "admin" ? " como administrador" : ""}
                </p>
              )}

              <Link to={`/clube/${club.id}`} className="club-card-link">
                Ver clube →
              </Link>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}

export default ExploreClubs;