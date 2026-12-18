import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useNotify } from "../context/NotifyContext";

import {
  getPublicProfile,
  getProfileBanner,
  followUser,
  unfollowUser,
  isFollowingUser,
  getFollowCounts
} from "../services/userService";

import * as clubService from "../services/clubService";
import * as postService from "../services/postService";
import FollowListModal from "../components/FollowListModal";

import "./Profile.css";

function formatDate(timestamp) {
  if (!timestamp) return "—";
  if (typeof timestamp.toDate === "function") {
    return timestamp.toDate().toLocaleDateString("pt-BR");
  }
  const parsed = new Date(timestamp);
  return Number.isNaN(parsed.getTime()) ? "—" : parsed.toLocaleDateString("pt-BR");
}

function getInitials(name = "") {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "EC";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getClubCoverSrc(club) {
  if (!club || typeof club !== "object") return null;
  const candidates = [
    club.photoURL,
    club.coverURL,
    club.coverUrl,
    club.image,
    club.imageURL,
    club.imageUrl,
    club.bannerURL,
    club.bannerUrl
  ];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) {
      return candidate.trim();
    }
  }
  return null;
}

async function resolveClubsWithImages(rawClubs) {
  const list = Array.isArray(rawClubs) ? rawClubs : [];

  return Promise.all(
    list.map(async (club) => {
      const directSrc = getClubCoverSrc(club);
      if (directSrc) {
        return { ...club, resolvedCover: directSrc };
      }

      if (typeof clubService.getClubImage === "function") {
        try {
          const fetchedImg = await clubService.getClubImage(club.id);
          const resolvedSrc =
            typeof fetchedImg === "string"
              ? fetchedImg
              : getClubCoverSrc(fetchedImg);
          if (resolvedSrc) {
            return { ...club, resolvedCover: resolvedSrc };
          }
        } catch {
          // segue sem capa caso não exista
        }
      }

      return { ...club, resolvedCover: null };
    })
  );
}

function parseInterests(rawValue) {
  if (Array.isArray(rawValue)) {
    return rawValue
      .map((item) => String(item || "").replace(/^#/, "").trim())
      .filter(Boolean);
  }
  return String(rawValue || "")
    .split(",")
    .map((item) => item.replace(/^#/, "").trim())
    .filter(Boolean);
}

function PublicProfile({ user }) {
  const { userId } = useParams();
  const notify = useNotify();

  const [profile, setProfile] = useState(null);
  const [banner, setBanner] = useState(null);
  const [counts, setCounts] = useState({ followers: 0, following: 0 });
  const [following, setFollowing] = useState(false);
  const [followModalTab, setFollowModalTab] = useState(null);

  const [clubs, setClubs] = useState([]);
  const [clubsLoading, setClubsLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState("Todos");

  const [completedCyclesThisYear, setCompletedCyclesThisYear] = useState(0);
  const [postsCreatedCount, setPostsCreatedCount] = useState(0);
  const [commentsCreatedCount, setCommentsCreatedCount] = useState(0);
  const [recentActivities, setRecentActivities] = useState([]);
  const [statsLoading, setStatsLoading] = useState(true);

  const [loading, setLoading] = useState(true);
  const [followLoading, setFollowLoading] = useState(false);
  const [notFoundError, setNotFoundError] = useState("");

  const isOwnProfile = Boolean(user && user.uid === userId);

  useEffect(() => {
    let active = true;
    setFollowModalTab(null);
    setSelectedCategory("Todos");

    async function loadProfileData() {
      setLoading(true);
      setNotFoundError("");

      try {
        const [publicProfile, followCounts, alreadyFollowing] =
          await Promise.all([
            getPublicProfile(userId),
            getFollowCounts(userId),
            user && user.uid !== userId
              ? isFollowingUser(user.uid, userId)
              : Promise.resolve(false)
          ]);

        if (!active) return;

        if (!publicProfile) {
          setProfile(null);
          setNotFoundError("Usuário não encontrado.");
          return;
        }

        setProfile(publicProfile);
        setCounts(followCounts);
        setFollowing(alreadyFollowing);
      } catch (err) {
        console.error("Erro ao carregar perfil público:", err);
        if (active) {
          setNotFoundError("Não foi possível carregar este perfil.");
          notify.error("Não foi possível carregar este perfil.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadProfileData();

    return () => {
      active = false;
    };
  }, [userId, user, notify]);

  useEffect(() => {
    let active = true;
    setBanner(null);

    getProfileBanner(userId)
      .then((image) => {
        if (active) setBanner(image);
      })
      .catch((err) => {
        console.error("Erro ao carregar banner público:", err);
      });

    return () => {
      active = false;
    };
  }, [userId]);

  useEffect(() => {
    let active = true;
    setClubsLoading(true);

    const fetchClubs =
      typeof clubService.getUserClubs === "function"
        ? clubService.getUserClubs(userId)
        : Promise.resolve([]);

    fetchClubs
      .then((userClubs) => resolveClubsWithImages(userClubs))
      .then((resolvedClubs) => {
        if (active) setClubs(resolvedClubs);
      })
      .catch((err) => {
        console.error("Erro ao carregar clubes do perfil público:", err);
        if (active) setClubs([]);
      })
      .finally(() => {
        if (active) setClubsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [userId]);

  useEffect(() => {
    let active = true;

    async function loadStatsAndActivity() {
      setStatsLoading(true);

      if (!clubs || clubs.length === 0) {
        if (active) {
          setCompletedCyclesThisYear(0);
          setPostsCreatedCount(0);
          setCommentsCreatedCount(0);
          setRecentActivities([]);
          setStatsLoading(false);
        }
        return;
      }

      try {
        const currentYear = new Date().getFullYear();
        const cycleClubs = clubs.filter((club) => club.format === "cycles");

        let finishedTotal = 0;

        if (
          cycleClubs.length > 0 &&
          typeof clubService.getClubCycles === "function"
        ) {
          const cycleLists = await Promise.all(
            cycleClubs.map(async (club) => {
              try {
                const list = await clubService.getClubCycles(club.id);
                return Array.isArray(list) ? list : [];
              } catch {
                return [];
              }
            })
          );

          for (const list of cycleLists) {
            for (const cycle of list) {
              if (cycle.status !== "finished") continue;
              const rawEnd = cycle.endAt || cycle.startAt;
              const dateObj =
                rawEnd && typeof rawEnd.toDate === "function"
                  ? rawEnd.toDate()
                  : rawEnd
                    ? new Date(rawEnd)
                    : null;
              if (
                dateObj &&
                !Number.isNaN(dateObj.getTime()) &&
                dateObj.getFullYear() === currentYear
              ) {
                finishedTotal += 1;
              }
            }
          }
        }

        let userPosts = 0;
        let userComments = 0;
        const events = [];

        if (typeof postService.getAllClubPosts === "function") {
          const pairs = await Promise.all(
            clubs.map(async (club) => {
              try {
                const posts = await postService.getAllClubPosts(club.id);
                return { club, posts: Array.isArray(posts) ? posts : [] };
              } catch {
                return { club, posts: [] };
              }
            })
          );

          for (const { club, posts } of pairs) {
            for (const post of posts) {
              if (post.authorId === userId) {
                userPosts += 1;
                const ms =
                  post.createdAt?.toMillis?.() ||
                  post.createdAt?.toDate?.()?.getTime?.() ||
                  0;
                events.push({
                  id: `post-${post.id}`,
                  type: "post",
                  text: `Publicou em ${club.name}: “${post.title || "Publicação"}”`,
                  to: `/clube/${club.id}/post/${post.id}`,
                  sortTime: ms
                });
              }

              if (typeof postService.getPostComments === "function") {
                try {
                  const comments = await postService.getPostComments(
                    post.id,
                    club.id
                  );
                  for (const comment of Array.isArray(comments)
                    ? comments
                    : []) {
                    if (comment.authorId === userId) {
                      userComments += 1;
                      const ms =
                        comment.createdAt?.toMillis?.() ||
                        comment.createdAt?.toDate?.()?.getTime?.() ||
                        0;
                      events.push({
                        id: `comment-${comment.id}`,
                        type: "comment",
                        text: `Comentou em ${club.name} na publicação “${
                          post.title || "Publicação"
                        }”`,
                        to: `/clube/${club.id}/post/${post.id}`,
                        sortTime: ms
                      });
                    }
                  }
                } catch {
                  // Ignora falha pontual em comentários
                }
              }
            }
          }
        }

        events.sort((a, b) => b.sortTime - a.sortTime);

        if (active) {
          setCompletedCyclesThisYear(finishedTotal);
          setPostsCreatedCount(userPosts);
          setCommentsCreatedCount(userComments);
          setRecentActivities(events.slice(0, 6));
        }
      } catch (err) {
        console.error("Erro ao carregar métricas e atividade do perfil:", err);
      } finally {
        if (active) setStatsLoading(false);
      }
    }

    loadStatsAndActivity();

    return () => {
      active = false;
    };
  }, [clubs, userId]);

  const categories = useMemo(() => {
    const unique = new Set(["Todos"]);
    for (const club of clubs) {
      if (club.category) unique.add(club.category);
    }
    return Array.from(unique);
  }, [clubs]);

  const filteredClubs = useMemo(() => {
    if (selectedCategory === "Todos") return clubs;
    return clubs.filter((club) => club.category === selectedCategory);
  }, [clubs, selectedCategory]);

  const interests = useMemo(
    () => parseInterests(profile?.interests),
    [profile?.interests]
  );

  async function handleToggleFollow() {
    if (!user || isOwnProfile || followLoading) return;

    setFollowLoading(true);
    const targetName = profile?.name || "este usuário";

    try {
      if (following) {
        await unfollowUser(userId);
        setFollowing(false);
        setCounts((prev) => ({
          ...prev,
          followers: Math.max(0, prev.followers - 1)
        }));
        notify.success(`Você deixou de seguir ${targetName}.`);
      } else {
        await followUser(userId);
        setFollowing(true);
        setCounts((prev) => ({
          ...prev,
          followers: prev.followers + 1
        }));
        notify.success(`Agora você está seguindo ${targetName}.`);
      }
    } catch (err) {
      console.error("Erro ao atualizar seguidor:", err);
      notify.error(err?.message || "Não foi possível atualizar esta ação.");
    } finally {
      setFollowLoading(false);
    }
  }

  if (loading) {
    return (
      <main className="profile-bento-page">
        <div className="profile-bento-shell">
          <p className="profile-state-text">Carregando perfil...</p>
        </div>
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="profile-bento-page">
        <div className="profile-bento-shell">
          <section className="bento-card profile-clubs-card">
            <p className="profile-state-text">
              {notFoundError || "Perfil não encontrado."}
            </p>
            <div style={{ marginTop: "12px" }}>
              <Link to="/pessoas" className="profile-inline-link">
                Voltar para Pessoas
              </Link>
            </div>
          </section>
        </div>
      </main>
    );
  }

  const displayName = profile.name || "Membro";
  const photoURL = profile.photoURL || null;

  return (
    <main className="profile-bento-page">
      <div className="profile-bento-shell">
        <section className="bento-card profile-hero-card" aria-label="Perfil">
          <div
            className={`profile-bento-banner ${!banner ? "is-empty" : ""}`}
          >
            {banner && <img src={banner} alt={`Banner de ${displayName}`} />}
          </div>

          <div className="profile-hero-body">
            <div className="profile-hero-top">
              <div className="profile-bento-avatar">
                {photoURL ? (
                  <img src={photoURL} alt={`Foto de ${displayName}`} />
                ) : (
                  <div className="profile-avatar-initials" aria-hidden="true">
                    {getInitials(displayName)}
                  </div>
                )}
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                {isOwnProfile ? (
                  <Link to="/perfil" className="profile-btn-secondary">
                    Editar meu perfil
                  </Link>
                ) : user ? (
                  <button
                    type="button"
                    className={
                      following ? "profile-btn-secondary" : "profile-btn-primary"
                    }
                    onClick={handleToggleFollow}
                    disabled={followLoading}
                  >
                    {followLoading
                      ? "Aguarde..."
                      : following
                        ? "Seguindo ✓"
                        : "Seguir"}
                  </button>
                ) : (
                  <Link to="/login" className="profile-btn-primary">
                    Entre para seguir
                  </Link>
                )}
              </div>
            </div>

            <div className="profile-identity">
              <h1>{displayName}</h1>

              <div className="profile-meta-row">
                {profile.username && (
                  <>
                    <span>@{profile.username.replace(/^@/, "")}</span>
                    <span>•</span>
                  </>
                )}
                <span>Membro desde {formatDate(profile.createdAt)}</span>
              </div>

              {profile.bio && (
                <p className="profile-bento-bio">{profile.bio}</p>
              )}

              {interests.length > 0 && (
                <div className="profile-interests-row" aria-label="Interesses">
                  {interests.map((tag) => (
                    <span key={tag} className="profile-interest-chip">
                      #{tag}
                    </span>
                  ))}
                </div>
              )}

              <div className="profile-metrics-bar">
                <button
                  type="button"
                  className="profile-metric-link"
                  onClick={() => setFollowModalTab("followers")}
                >
                  <strong>{counts.followers}</strong>{" "}
                  {counts.followers === 1 ? "seguidor" : "seguidores"}
                </button>

                <button
                  type="button"
                  className="profile-metric-link"
                  onClick={() => setFollowModalTab("following")}
                >
                  <strong>{counts.following}</strong> seguindo
                </button>

                <span className="profile-metric-static">
                  <strong>{clubs.length}</strong>{" "}
                  {clubs.length === 1 ? "clube" : "clubes"}
                </span>
              </div>
            </div>
          </div>
        </section>

        <section
          className="profile-stats-row"
          aria-label="Resumo de participação"
        >
          <div className="bento-card profile-stat-card">
            <div>
              <strong>{statsLoading ? "—" : completedCyclesThisYear}</strong>
              <span>Ciclos concluídos este ano</span>
            </div>
            <div className="profile-stat-icon" aria-hidden="true">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
              </svg>
            </div>
          </div>

          <div className="bento-card profile-stat-card">
            <div>
              <strong>{statsLoading ? "—" : postsCreatedCount}</strong>
              <span>Publicações criadas</span>
            </div>
            <div className="profile-stat-icon is-accent" aria-hidden="true">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
            </div>
          </div>

          <div className="bento-card profile-stat-card">
            <div>
              <strong>{statsLoading ? "—" : commentsCreatedCount}</strong>
              <span>Comentários em debates</span>
            </div>
            <div className="profile-stat-icon" aria-hidden="true">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
              </svg>
            </div>
          </div>
        </section>

        <section
          className="bento-card profile-clubs-card"
          style={{ gridColumn: "auto", width: "100%", boxSizing: "border-box" }}
          aria-label="Clubes e fóruns em que participa"
        >
          <div className="bento-card-header">
            <h2>Clubes e fóruns em que participa</h2>
            <span className="profile-subtle-count">
              {clubs.length} {clubs.length === 1 ? "comunidade" : "comunidades"}
            </span>
          </div>

          {categories.length > 2 && (
            <div className="profile-filter-row" role="tablist">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`profile-filter-chip ${
                    selectedCategory === cat ? "is-active" : ""
                  }`}
                  onClick={() => setSelectedCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          {clubsLoading && (
            <p className="profile-state-text">Carregando clubes...</p>
          )}

          {!clubsLoading && clubs.length === 0 && (
            <div className="profile-empty-box">
              <p>Este usuário ainda não participa de nenhum clube ou fórum.</p>
            </div>
          )}

          {!clubsLoading && filteredClubs.length > 0 && (
            <div className="profile-clubs-bento-grid">
              {filteredClubs.map((club) => {
                const isOwner = club.creatorId === userId;
                const isAdminRole = club.myRole === "admin" || isOwner;
                const roleLabel = isOwner
                  ? "Dono"
                  : isAdminRole
                    ? "Administrador"
                    : "Membro";

                return (
                  <Link
                    key={club.id}
                    to={`/clube/${club.id}`}
                    className="profile-club-bento-item"
                  >
                    <div className="profile-club-item-top">
                      {club.resolvedCover ? (
                        <img
                          src={club.resolvedCover}
                          alt={`Capa de ${club.name}`}
                          className="profile-club-cover-img"
                        />
                      ) : (
                        <span className="profile-club-mark" aria-hidden="true">
                          {getInitials(club.name)}
                        </span>
                      )}
                      <span
                        className={`profile-role-pill ${
                          isOwner
                            ? "is-owner"
                            : isAdminRole
                              ? "is-admin"
                              : "is-member"
                        }`}
                      >
                        {roleLabel}
                      </span>
                    </div>

                    <div className="profile-club-item-body">
                      <h3>{club.name}</h3>
                      {club.description && <p>{club.description}</p>}
                    </div>

                    <div className="profile-club-item-foot">
                      <span>{club.category || "Clube"}</span>
                      <span>
                        {club.visibility === "private" ? "Privado" : "Público"}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        <section
          className="bento-card profile-side-section"
          style={{ gridColumn: "auto", width: "100%", boxSizing: "border-box" }}
          aria-label="Atividade recente"
        >
          <div className="bento-card-header">
            <h2>Atividade recente</h2>
          </div>

          {statsLoading ? (
            <p className="profile-state-text">Carregando atividades...</p>
          ) : recentActivities.length === 0 ? (
            <div className="profile-empty-box">
              <p>Nenhuma atividade recente encontrada.</p>
            </div>
          ) : (
            <div className="profile-activity-list">
              {recentActivities.map((act) => (
                <Link key={act.id} to={act.to} className="profile-activity-item">
                  <span className="profile-activity-dot" aria-hidden="true">
                    {act.type === "post" ? "✦" : "💬"}
                  </span>
                  <div className="profile-activity-body">
                    <p>{act.text}</p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      {followModalTab && (
        <FollowListModal
          userId={userId}
          initialTab={followModalTab}
          followersCount={counts.followers}
          followingCount={counts.following}
          onClose={() => setFollowModalTab(null)}
        />
      )}
    </main>
  );
}

export default PublicProfile;