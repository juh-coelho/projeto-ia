import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { collection, getDocs, limit, query } from "firebase/firestore";
import { db } from "../firebase";
import { useNotify } from "../context/NotifyContext";
import { searchPublicProfiles } from "../services/postService";
import {
  getFollowCounts,
  getProfileBanner,
  getPublicProfile
} from "../services/userService";
import { getUserClubs } from "../services/clubService";
import "./People.css";

function parseInterests(data = {}) {
  const candidate =
    data.interests ??
    data.interesses ??
    data.tags ??
    data.hobbies ??
    data.topics ??
    data.interestList ??
    data.userInterests ??
    [];

  const list = Array.isArray(candidate)
    ? candidate
    : typeof candidate === "string"
      ? candidate.split(",")
      : [];

  return list
    .map((item) => {
      if (typeof item === "string") {
        return item.trim().replace(/^#+/, "");
      }
      if (item && typeof item === "object") {
        return String(item.label || item.name || item.tag || "")
          .trim()
          .replace(/^#+/, "");
      }
      return "";
    })
    .filter(Boolean);
}

function parseCount(data = {}, countKeys = [], arrayKeys = []) {
  for (const key of countKeys) {
    const val = data[key];
    if (typeof val === "number" && !Number.isNaN(val)) {
      return val;
    }
    if (
      typeof val === "string" &&
      val.trim() !== "" &&
      !Number.isNaN(Number(val))
    ) {
      return Number(val);
    }
  }

  for (const key of arrayKeys) {
    const val = data[key];
    if (Array.isArray(val)) return val.length;
    if (val && typeof val === "object") return Object.keys(val).length;
  }

  return 0;
}

function normalizeProfile(raw, id) {
  const data = raw || {};
  const cleanHandle = String(
    data.username || data.handle || data.userName || ""
  )
    .trim()
    .replace(/^@/, "");

  const createdDate =
    data.createdAt?.toDate?.() ||
    (data.createdAt ? new Date(data.createdAt) : null);

  const followersCount = parseCount(
    data,
    ["followersCount", "followerCount", "seguidoresCount"],
    ["followers", "followerIds", "seguidores"]
  );

  const clubsCount = parseCount(
    data,
    ["clubsCount", "clubesCount", "joinedClubsCount"],
    ["clubs", "joinedClubs", "memberClubs", "clubes"]
  );

  return {
    id: data.id || data.uid || id,
    name: data.name || data.displayName || data.nome || "Membro",
    username: cleanHandle,
    bio: data.bio || data.about || data.description || data.sobre || "",
    photoURL:
      data.photoURL ||
      data.avatarURL ||
      data.photo ||
      data.avatar ||
      data.foto ||
      "",
    bannerURL:
      data.bannerURL ||
      data.coverURL ||
      data.banner ||
      data.cover ||
      data.capa ||
      "",
    interests: parseInterests(data),
    followersCount,
    clubsCount,
    joinedLabel:
      createdDate && !Number.isNaN(createdDate.getTime())
        ? createdDate.toLocaleDateString("pt-BR", {
            month: "short",
            year: "numeric"
          })
        : ""
  };
}

async function hydrateProfilesWithBannerAndInterests(profiles) {
  if (!Array.isArray(profiles) || profiles.length === 0) return profiles;

  return Promise.all(
    profiles.map(async (person) => {
      if (!person.id) return person;

      const nextPerson = { ...person };

      if (!nextPerson.bannerURL && typeof getProfileBanner === "function") {
        try {
          const bannerImg = await getProfileBanner(person.id);
          if (bannerImg) {
            nextPerson.bannerURL = bannerImg;
          }
        } catch {
          // Mantém sem banner se não houver ou falhar
        }
      }

      if (typeof getFollowCounts === "function") {
        try {
          const followCounts = await getFollowCounts(person.id);
          if (followCounts && typeof followCounts.followers === "number") {
            nextPerson.followersCount = followCounts.followers;
          }
        } catch {
          // Mantém contagem anterior em caso de falha pontual
        }
      }

      if (typeof getUserClubs === "function") {
        try {
          const userClubs = await getUserClubs(person.id);
          if (Array.isArray(userClubs)) {
            nextPerson.clubsCount = userClubs.length;
          }
        } catch {
          // Mantém contagem anterior em caso de falha pontual
        }
      }

      if (
        nextPerson.interests.length === 0 &&
        typeof getPublicProfile === "function"
      ) {
        try {
          const pub = await getPublicProfile(person.id);
          if (pub) {
            const parsed = parseInterests(pub);
            if (parsed.length > 0) {
              nextPerson.interests = parsed;
            }
            if (!nextPerson.photoURL && pub.photoURL) {
              nextPerson.photoURL = pub.photoURL;
            }
            if (!nextPerson.bio && pub.bio) {
              nextPerson.bio = pub.bio;
            }
          }
        } catch {
          // Ignora erro individual de leitura do perfil público
        }
      }

      return nextPerson;
    })
  );
}

async function loadCommunityProfiles(currentUserId) {
  try {
    const serviceResult = await searchPublicProfiles("", currentUserId);
    if (Array.isArray(serviceResult) && serviceResult.length > 0) {
      const mapped = serviceResult.map((item, idx) =>
        normalizeProfile(item, item.id || item.uid || `member-${idx}`)
      );
      return hydrateProfilesWithBannerAndInterests(mapped);
    }
  } catch {
    // Segue para leitura direta em publicProfiles
  }

  const snap = await getDocs(
    query(collection(db, "publicProfiles"), limit(50))
  );

  const list = [];
  snap.forEach((docSnap) => {
    if (currentUserId && docSnap.id === currentUserId) return;
    list.push(normalizeProfile(docSnap.data(), docSnap.id));
  });

  return hydrateProfilesWithBannerAndInterests(list);
}

function getInitials(name = "M") {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "M";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function People({ user }) {
  const navigate = useNavigate();
  const notify = useNotify();

  const [term, setTerm] = useState("");
  const [profiles, setProfiles] = useState([]);
  const [remoteMatches, setRemoteMatches] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [filterMode, setFilterMode] = useState("all"); // "all" | "with-bio" | "with-photo" | "with-interests"
  const [sortBy, setSortBy] = useState("name-asc"); // "name-asc" | "name-desc" | "followers-desc" | "clubs-desc"

  useEffect(() => {
    let cancelled = false;

    async function init() {
      setLoading(true);
      try {
        const items = await loadCommunityProfiles(user?.uid);
        if (!cancelled) setProfiles(items);
      } catch (err) {
        console.error("Erro ao carregar pessoas:", err);
        if (!cancelled) {
          notify.error(
            err?.message || "Não foi possível carregar os membros da comunidade."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    init();
    return () => {
      cancelled = true;
    };
  }, [user?.uid, notify]);

  async function handleSearchSubmit(event) {
    event.preventDefault();
    const clean = term.trim();
    if (clean.length < 2) {
      setRemoteMatches(null);
      return;
    }

    setSearching(true);
    try {
      const res = await searchPublicProfiles(clean, user?.uid);
      if (Array.isArray(res)) {
        const mapped = res.map((item, idx) =>
          normalizeProfile(item, item.id || item.uid || `search-${idx}`)
        );
        setRemoteMatches(await hydrateProfilesWithBannerAndInterests(mapped));
      } else {
        setRemoteMatches([]);
      }
    } catch (err) {
      console.error("Erro na busca de pessoas:", err);
      setRemoteMatches(null);
      notify.error(
        err?.message || "Não foi possível concluir a busca de pessoas."
      );
    } finally {
      setSearching(false);
    }
  }

  function handleClear() {
    setTerm("");
    setRemoteMatches(null);
  }

  function handleResetFilters() {
    setTerm("");
    setRemoteMatches(null);
    setFilterMode("all");
    setSortBy("name-asc");
  }

  const visibleProfiles = useMemo(() => {
    const queryText = term.trim().toLowerCase();

    const baseList = queryText
      ? profiles.filter(
          (p) =>
            p.name.toLowerCase().includes(queryText) ||
            p.username.toLowerCase().includes(queryText) ||
            p.bio.toLowerCase().includes(queryText) ||
            p.interests.some((tag) => tag.toLowerCase().includes(queryText))
        )
      : profiles;

    const merged = new Map();
    baseList.forEach((p) => merged.set(p.id, p));

    if (Array.isArray(remoteMatches)) {
      remoteMatches.forEach((p) => {
        if (!merged.has(p.id)) merged.set(p.id, p);
      });
    }

    let result = Array.from(merged.values());

    if (filterMode === "with-bio") {
      result = result.filter((p) => Boolean(p.bio && p.bio.trim()));
    } else if (filterMode === "with-photo") {
      result = result.filter((p) => Boolean(p.photoURL));
    } else if (filterMode === "with-interests") {
      result = result.filter((p) => p.interests.length > 0);
    }

    if (sortBy === "name-desc") {
      result.sort((a, b) => b.name.localeCompare(a.name, "pt-BR"));
    } else if (sortBy === "followers-desc") {
      result.sort((a, b) => b.followersCount - a.followersCount);
    } else if (sortBy === "clubs-desc") {
      result.sort((a, b) => b.clubsCount - a.clubsCount);
    } else {
      result.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    }

    return result;
  }, [profiles, remoteMatches, term, filterMode, sortBy]);

  const hasFilters =
    Boolean(term.trim()) || filterMode !== "all" || sortBy !== "name-asc";

  function openMemberProfile(memberId) {
    if (!memberId) return;
    navigate(`/usuario/${memberId}`);
  }

  return (
    <main className="ec-people-page">
      <div className="ec-people-shell">
        <header className="ec-people-header">
          <div>
            <h1>Pessoas</h1>
            <p>
              Conheça os membros da comunidade e clique em qualquer cartão para
              abrir o perfil.
            </p>
          </div>
          <span className="ec-people-count">
            {visibleProfiles.length}{" "}
            {visibleProfiles.length === 1 ? "membro" : "membros"}
          </span>
        </header>

        <section className="ec-people-controls" aria-label="Pesquisa e filtros">
          <form onSubmit={handleSearchSubmit} className="ec-people-search-row">
            <div className="ec-people-input-wrap">
              <input
                type="search"
                className="ec-people-search-input"
                value={term}
                onChange={(e) => {
                  const next = e.target.value;
                  setTerm(next);
                  if (!next.trim()) setRemoteMatches(null);
                }}
                placeholder="Buscar por nome, @usuário, bio ou interesse..."
                aria-label="Buscar pessoas"
              />
              {term && (
                <button
                  type="button"
                  className="ec-people-clear-btn"
                  onClick={handleClear}
                >
                  Limpar
                </button>
              )}
            </div>

            <button
              type="submit"
              className="ec-people-search-btn"
              disabled={searching || term.trim().length < 2}
            >
              {searching ? "Buscando..." : "Buscar"}
            </button>
          </form>

          <div className="ec-people-filters-row">
            <div className="ec-people-pills" role="group" aria-label="Filtros">
              <button
                type="button"
                className={`ec-people-pill ${filterMode === "all" ? "is-active" : ""}`}
                onClick={() => setFilterMode("all")}
              >
                Todos
              </button>
              <button
                type="button"
                className={`ec-people-pill ${filterMode === "with-bio" ? "is-active" : ""}`}
                onClick={() => setFilterMode("with-bio")}
              >
                Com bio
              </button>
              <button
                type="button"
                className={`ec-people-pill ${filterMode === "with-photo" ? "is-active" : ""}`}
                onClick={() => setFilterMode("with-photo")}
              >
                Com foto
              </button>
              <button
                type="button"
                className={`ec-people-pill ${filterMode === "with-interests" ? "is-active" : ""}`}
                onClick={() => setFilterMode("with-interests")}
              >
                Com interesses
              </button>
            </div>

            <div className="ec-people-sort">
              <label htmlFor="ec-people-sort-select">Ordenar:</label>
              <select
                id="ec-people-sort-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
              >
                <option value="name-asc">Nome (A–Z)</option>
                <option value="name-desc">Nome (Z–A)</option>
                <option value="followers-desc">Mais seguidores</option>
                <option value="clubs-desc">Mais clubes</option>
              </select>
            </div>
          </div>

          {hasFilters && (
            <div className="ec-people-active-bar">
              <span>
                {term.trim() ? `Busca: “${term.trim()}”` : "Filtros ativos"}
              </span>
              <button
                type="button"
                className="ec-people-reset-all"
                onClick={handleResetFilters}
              >
                Resetar tudo
              </button>
            </div>
          )}
        </section>

        {loading ? (
          <div className="ec-people-grid">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="ec-person-card is-skeleton"
                aria-hidden="true"
              >
                <div className="ec-person-banner" />
                <div className="ec-person-body">
                  <div className="ec-person-avatar" />
                  <div className="ec-skel-line" style={{ width: "55%" }} />
                  <div className="ec-skel-line" style={{ width: "35%" }} />
                  <div
                    className="ec-skel-line"
                    style={{ width: "90%", height: 34 }}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : visibleProfiles.length === 0 ? (
          <div className="ec-people-empty">
            <h2>Nenhuma pessoa encontrada</h2>
            <p>Tente outro termo de pesquisa ou limpe os filtros.</p>
            {hasFilters && (
              <button
                type="button"
                className="ec-people-search-btn"
                onClick={handleResetFilters}
              >
                Mostrar todos os membros
              </button>
            )}
          </div>
        ) : (
          <div className="ec-people-grid">
            {visibleProfiles.map((person) => (
              <article
                key={person.id}
                role="link"
                tabIndex={0}
                className="ec-person-card is-clickable"
                aria-label={`Abrir perfil de ${person.name}`}
                onClick={() => openMemberProfile(person.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openMemberProfile(person.id);
                  }
                }}
              >
                <div
                  className="ec-person-banner"
                  style={
                    person.bannerURL
                      ? { backgroundImage: `url(${person.bannerURL})` }
                      : undefined
                  }
                />

                <div className="ec-person-body">
                  <div className="ec-person-top">
                    {person.photoURL ? (
                      <img
                        src={person.photoURL}
                        alt={person.name}
                        className="ec-person-avatar"
                      />
                    ) : (
                      <div className="ec-person-avatar ec-person-avatar-fallback">
                        {getInitials(person.name)}
                      </div>
                    )}
                  </div>

                  <div className="ec-person-identity">
                    <h2 className="ec-person-name">{person.name}</h2>
                    {person.username && (
                      <p className="ec-person-handle">@{person.username}</p>
                    )}
                  </div>

                  <p className="ec-person-bio">
                    {person.bio && person.bio.trim()
                      ? person.bio.trim()
                      : "Membro da comunidade EntreClubes."}
                  </p>

                  {person.interests.length > 0 && (
                    <div
                      className="ec-person-interests"
                      aria-label="Interesses"
                    >
                      {person.interests.slice(0, 4).map((tag) => (
                        <span key={tag} className="ec-person-tag">
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="ec-person-meta">
                    <span>
                      <strong>{person.followersCount}</strong>{" "}
                      {person.followersCount === 1
                        ? "seguidor"
                        : "seguidores"}
                    </span>
                    <span>
                      <strong>{person.clubsCount}</strong>{" "}
                      {person.clubsCount === 1 ? "clube" : "clubes"}
                    </span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

export default People;