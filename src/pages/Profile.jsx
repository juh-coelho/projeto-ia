import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";

import {
  getPublicProfile,
  getUserDocument,
  updateUserProfile,
  updateUserAvatar,
  removeUserAvatar,
  getProfileBanner,
  updateProfileBanner,
  removeProfileBanner,
  getFollowCounts,
  MAX_BIO_LENGTH
} from "../services/userService";

import { getUserClubs, getClubCycles } from "../services/clubService";
import * as postService from "../services/postService";

import ImageCropper from "../components/common/ImageCropper";
import FollowListModal from "../components/FollowListModal";

import {
  ACCEPTED_IMAGE_TYPES,
  AVATAR_OUTPUT,
  BANNER_OUTPUT,
  MAX_AVATAR_LENGTH,
  MAX_BANNER_LENGTH,
  readFileAsDataUrl,
  validateImageFile
} from "../utils/imageUtils";

import "./Profile.css";

const DAY_MS = 1000 * 60 * 60 * 24;

function toDateObj(timestamp) {
  if (!timestamp) return null;
  if (typeof timestamp.toDate === "function") return timestamp.toDate();
  if (timestamp instanceof Date) return timestamp;
  const parsed = new Date(timestamp);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatDate(timestamp) {
  const date = toDateObj(timestamp);
  if (!date) return "—";
  return date.toLocaleDateString("pt-BR");
}

function formatRelativeTime(timestamp) {
  const date = toDateObj(timestamp);
  if (!date) return "Recentemente";
  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return "Agora mesmo";
  if (diffMins < 60) return `Há ${diffMins} min`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `Há ${diffHours}h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "Ontem";
  if (diffDays < 7) return `Há ${diffDays} dias`;
  return formatDate(date);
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

function parseInterestsInput(rawValue) {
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

function buildCycleProgress(cycle, club) {
  const now = new Date();
  const start = toDateObj(cycle?.startAt);
  const end = toDateObj(cycle?.endAt);

  let totalDays = null;
  let elapsedDays = null;
  let remainingDays = null;
  let progressPercent = 50;

  if (start && end && end > start) {
    totalDays = Math.max(1, Math.round((end - start) / DAY_MS));
    elapsedDays = Math.min(
      totalDays,
      Math.max(1, Math.floor((now - start) / DAY_MS) + 1)
    );
    remainingDays = Math.max(0, Math.ceil((end - now) / DAY_MS));
    progressPercent = Math.min(
      100,
      Math.max(0, Math.round(((now - start) / (end - start)) * 100))
    );
  }

  return {
    id: `${club.id}-${cycle.id}`,
    clubId: club.id,
    clubName: club.name || "Clube",
    clubCategory: club.category || "",
    cycleId: cycle.id,
    cycleTitle: cycle.title || "Ciclo em andamento",
    totalDays,
    elapsedDays,
    remainingDays,
    progressPercent,
    endAt: cycle.endAt
  };
}

function Profile({ user, onAvatarChange }) {
  const [profile, setProfile] = useState(null);
  const [userDoc, setUserDoc] = useState(null);
  const [counts, setCounts] = useState({ followers: 0, following: 0 });
  const [followModalTab, setFollowModalTab] = useState(null);

  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [interestsInput, setInterestsInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const [banner, setBanner] = useState(null);
  const [cropping, setCropping] = useState(null);
  const [imageFeedback, setImageFeedback] = useState({
    type: "",
    text: ""
  });

  const [clubs, setClubs] = useState([]);
  const [clubsLoading, setClubsLoading] = useState(true);
  const [clubsError, setClubsError] = useState("");

  const [activeCycles, setActiveCycles] = useState([]);
  const [completedCyclesThisYear, setCompletedCyclesThisYear] = useState(0);
  const [cyclesLoading, setCyclesLoading] = useState(true);

  const [postsCreatedCount, setPostsCreatedCount] = useState(0);
  const [commentsCreatedCount, setCommentsCreatedCount] = useState(0);
  const [recentActivities, setRecentActivities] = useState([]);
  const [activityLoading, setActivityLoading] = useState(true);

  const [selectedCategory, setSelectedCategory] = useState("Todos");

  const avatarInputRef = useRef(null);
  const bannerInputRef = useRef(null);

  useEffect(() => {
    let active = true;

    async function loadData() {
      try {
        const [publicProfile, privateDoc, followCounts] = await Promise.all([
          getPublicProfile(user.uid),
          getUserDocument(user.uid),
          getFollowCounts(user.uid)
        ]);

        if (!active) return;

        const savedInterests = parseInterestsInput(
          publicProfile?.interests ?? privateDoc?.interests ?? []
        );

        setProfile(publicProfile);
        setUserDoc(privateDoc);
        setCounts(followCounts);
        setName(publicProfile?.name || user.displayName || "");
        setBio(publicProfile?.bio || "");
        setInterestsInput(savedInterests.join(", "));
      } catch (error) {
        console.error("Erro ao carregar perfil:", error);

        if (active) {
          setFeedback({
            type: "error",
            text: "Não foi possível carregar seu perfil."
          });
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadData();

    return () => {
      active = false;
    };
  }, [user.uid, user.displayName]);

  useEffect(() => {
    let active = true;

    getProfileBanner(user.uid)
      .then((image) => {
        if (active) setBanner(image);
      })
      .catch((error) => {
        console.error("Erro ao carregar banner:", error);
      });

    return () => {
      active = false;
    };
  }, [user.uid]);

  useEffect(() => {
    let active = true;

    async function loadClubsCyclesAndActivity() {
      setClubsLoading(true);
      setCyclesLoading(true);
      setActivityLoading(true);
      setClubsError("");

      try {
        const userClubs = await getUserClubs(user.uid);
        if (!active) return;

        const clubsList = Array.isArray(userClubs) ? userClubs : [];
        setClubs(clubsList);
        setClubsLoading(false);

        // Ciclos em andamento + ciclos encerrados neste ano
        const currentYear = new Date().getFullYear();
        const cycleClubs = clubsList.filter((club) => club.format === "cycles");

        if (cycleClubs.length === 0) {
          setActiveCycles([]);
          setCompletedCyclesThisYear(0);
          setCyclesLoading(false);
        } else {
          const cycleResults = await Promise.all(
            cycleClubs.map(async (club) => {
              try {
                const clubCycles = await getClubCycles(club.id);
                const list = Array.isArray(clubCycles) ? clubCycles : [];
                const ongoing = list
                  .filter((cycle) => cycle.status === "active")
                  .map((cycle) => buildCycleProgress(cycle, club));

                const finishedThisYear = list.filter((cycle) => {
                  if (cycle.status !== "finished") return false;
                  const endDate = toDateObj(cycle.endAt) || toDateObj(cycle.startAt);
                  return endDate ? endDate.getFullYear() === currentYear : false;
                }).length;

                return { ongoing, finishedThisYear };
              } catch (err) {
                console.error(`Erro ao carregar ciclos do clube ${club.id}:`, err);
                return { ongoing: [], finishedThisYear: 0 };
              }
            })
          );

          if (active) {
            setActiveCycles(cycleResults.flatMap((r) => r.ongoing));
            setCompletedCyclesThisYear(
              cycleResults.reduce((acc, r) => acc + r.finishedThisYear, 0)
            );
            setCyclesLoading(false);
          }
        }

        // Publicações, comentários e atividade recente do usuário nos clubes
        if (clubsList.length === 0 || typeof postService.getAllClubPosts !== "function") {
          if (active) {
            setPostsCreatedCount(0);
            setCommentsCreatedCount(0);
            setRecentActivities([]);
            setActivityLoading(false);
          }
          return;
        }

        const clubPostsPairs = await Promise.all(
          clubsList.map(async (club) => {
            try {
              const allPosts = await postService.getAllClubPosts(club.id);
              return {
                club,
                posts: Array.isArray(allPosts) ? allPosts : []
              };
            } catch {
              return { club, posts: [] };
            }
          })
        );

        let userPostCount = 0;
        let userCommentCount = 0;
        const events = [];

        for (const { club, posts } of clubPostsPairs) {
          for (const post of posts) {
            if (post.authorId === user.uid) {
              userPostCount += 1;
              events.push({
                id: `post-${post.id}`,
                type: "post",
                text: `Publicou em ${club.name}: “${post.title || "Publicação"}”`,
                clubName: club.name,
                to: `/clube/${club.id}/post/${post.id}`,
                timestamp: post.createdAt,
                sortTime: toDateObj(post.createdAt)?.getTime() || 0
              });
            }

            if (typeof postService.getPostComments === "function") {
              try {
                const postComments = await postService.getPostComments(
                  post.id,
                  club.id
                );
                for (const comment of Array.isArray(postComments) ? postComments : []) {
                  if (comment.authorId === user.uid) {
                    userCommentCount += 1;
                    events.push({
                      id: `comment-${comment.id}`,
                      type: "comment",
                      text: `Comentou em ${club.name} na publicação “${
                        post.title || "Publicação"
                      }”`,
                      clubName: club.name,
                      to: `/clube/${club.id}/post/${post.id}`,
                      timestamp: comment.createdAt,
                      sortTime: toDateObj(comment.createdAt)?.getTime() || 0
                    });
                  }
                }
              } catch {
                // ignora erro pontual de leitura de comentários
              }
            }
          }
        }

        events.sort((a, b) => b.sortTime - a.sortTime);

        if (active) {
          setPostsCreatedCount(userPostCount);
          setCommentsCreatedCount(userCommentCount);
          setRecentActivities(events.slice(0, 6));
          setActivityLoading(false);
        }
      } catch (error) {
        console.error("Erro ao carregar clubes e atividades:", error);
        if (active) {
          setClubsError("Não foi possível carregar seus clubes.");
          setClubsLoading(false);
          setCyclesLoading(false);
          setActivityLoading(false);
        }
      }
    }

    loadClubsCyclesAndActivity();

    return () => {
      active = false;
    };
  }, [user.uid]);

  const savedName = profile?.name || user.displayName || "Membro";
  const savedBio = profile?.bio || "";
  const savedInterests = useMemo(
    () => parseInterestsInput(profile?.interests ?? userDoc?.interests ?? []),
    [profile?.interests, userDoc?.interests]
  );
  const photoURL = profile?.photoURL || null;

  const hasChanges =
    name.trim() !== savedName.trim() ||
    bio.trim() !== savedBio.trim() ||
    parseInterestsInput(interestsInput).join(", ") !== savedInterests.join(", ");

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

  function handleOpenEdit() {
    setName(savedName);
    setBio(savedBio);
    setInterestsInput(savedInterests.join(", "));
    setFeedback({ type: "", text: "" });
    setIsEditing((prev) => !prev);
  }

  function handleCancelEdit() {
    setName(savedName);
    setBio(savedBio);
    setInterestsInput(savedInterests.join(", "));
    setFeedback({ type: "", text: "" });
    setIsEditing(false);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFeedback({ type: "", text: "" });
    setSaving(true);

    const parsedInterests = parseInterestsInput(interestsInput);

    try {
      const saved = await updateUserProfile({
        name,
        bio,
        interests: parsedInterests
      });

      const finalInterests = Array.isArray(saved?.interests)
        ? parseInterestsInput(saved.interests)
        : parsedInterests;

      setName(saved?.name ?? name.trim());
      setBio(saved?.bio ?? bio.trim());
      setInterestsInput(finalInterests.join(", "));
      setProfile((previous) => ({
        ...previous,
        name: saved?.name ?? name.trim(),
        bio: saved?.bio ?? bio.trim(),
        interests: finalInterests
      }));
      setFeedback({ type: "success", text: "Perfil atualizado." });
      setIsEditing(false);
    } catch (error) {
      console.error("Erro ao atualizar perfil:", error);

      setFeedback({
        type: "error",
        text:
          error.message ||
          "Não foi possível salvar as alterações. Tente novamente."
      });
    } finally {
      setSaving(false);
    }
  }

  // ----------------------------------------
  // IMAGENS
  // ----------------------------------------

  async function handleFileSelected(kind, event) {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) return;

    setImageFeedback({ type: "", text: "" });

    try {
      validateImageFile(file);
      const src = await readFileAsDataUrl(file);
      setCropping({ kind, src });
    } catch (error) {
      setImageFeedback({ type: "error", text: error.message });
    }
  }

  async function handleCropConfirm(dataUrl) {
    try {
      if (cropping.kind === "avatar") {
        await updateUserAvatar(dataUrl);
        setProfile((previous) => ({ ...previous, photoURL: dataUrl }));
        onAvatarChange?.(dataUrl);
        setImageFeedback({ type: "success", text: "Foto atualizada." });
      } else {
        await updateProfileBanner(dataUrl);
        setBanner(dataUrl);
        setImageFeedback({ type: "success", text: "Banner atualizado." });
      }

      setCropping(null);
    } catch (error) {
      console.error("Erro ao salvar imagem:", error);
      throw new Error("Não foi possível salvar a imagem. Tente novamente.");
    }
  }

  async function handleRemoveAvatar() {
    setImageFeedback({ type: "", text: "" });

    try {
      await removeUserAvatar();
      setProfile((previous) => ({ ...previous, photoURL: null }));
      onAvatarChange?.(null);
      setImageFeedback({ type: "success", text: "Foto removida." });
    } catch (error) {
      console.error("Erro ao remover foto:", error);
      setImageFeedback({
        type: "error",
        text: "Não foi possível remover a foto. Tente novamente."
      });
    }
  }

  async function handleRemoveBanner() {
    setImageFeedback({ type: "", text: "" });

    try {
      await removeProfileBanner();
      setBanner(null);
      setImageFeedback({ type: "success", text: "Banner removido." });
    } catch (error) {
      console.error("Erro ao remover banner:", error);
      setImageFeedback({
        type: "error",
        text: "Não foi possível remover o banner. Tente novamente."
      });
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

  return (
    <main className="profile-bento-page">
      <div className="profile-bento-shell">
        <input
          ref={bannerInputRef}
          type="file"
          accept={ACCEPTED_IMAGE_TYPES}
          onChange={(event) => handleFileSelected("banner", event)}
          hidden
        />
        <input
          ref={avatarInputRef}
          type="file"
          accept={ACCEPTED_IMAGE_TYPES}
          onChange={(event) => handleFileSelected("avatar", event)}
          hidden
        />

        {/* CARD PRINCIPAL DO PERFIL (BANNER + AVATAR + LÁPIS + IDENTIDADE + INTERESSES) */}
        <section className="bento-card profile-hero-card" aria-label="Perfil">
          <div
            className={`profile-bento-banner ${!banner ? "is-empty" : ""}`}
            tabIndex={0}
          >
            {banner ? (
              <img src={banner} alt={`Banner de ${savedName}`} />
            ) : (
              <div className="profile-banner-placeholder">
                <span>Passe o mouse para adicionar um banner</span>
              </div>
            )}

            <div className="profile-media-overlay">
              <button
                type="button"
                className="profile-overlay-btn"
                onClick={() => bannerInputRef.current?.click()}
              >
                {banner ? "Alterar banner" : "Adicionar banner"}
              </button>

              {banner && (
                <button
                  type="button"
                  className="profile-overlay-btn is-danger"
                  onClick={handleRemoveBanner}
                >
                  Remover
                </button>
              )}
            </div>
          </div>

          <div className="profile-hero-body">
            <div className="profile-hero-top">
              <div className="profile-bento-avatar" tabIndex={0}>
                {photoURL ? (
                  <img src={photoURL} alt={`Foto de ${savedName}`} />
                ) : (
                  <div className="profile-avatar-initials" aria-hidden="true">
                    {getInitials(savedName)}
                  </div>
                )}

                <div className="profile-media-overlay is-compact">
                  <button
                    type="button"
                    className="profile-overlay-btn is-sm"
                    onClick={() => avatarInputRef.current?.click()}
                  >
                    {photoURL ? "Alterar" : "Adicionar"}
                  </button>

                  {photoURL && (
                    <button
                      type="button"
                      className="profile-overlay-btn is-sm is-danger"
                      onClick={handleRemoveAvatar}
                    >
                      Remover
                    </button>
                  )}
                </div>
              </div>

              <button
                type="button"
                className={`profile-pencil-btn ${isEditing ? "is-active" : ""}`}
                onClick={handleOpenEdit}
                title={isEditing ? "Fechar edição de perfil" : "Editar perfil"}
                aria-label={
                  isEditing ? "Fechar edição de perfil" : "Editar perfil"
                }
                aria-expanded={isEditing}
              >
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                </svg>
              </button>
            </div>

            <div className="profile-identity">
              <h1>{savedName}</h1>

              <div className="profile-meta-row">
                <span>{userDoc?.email || user.email}</span>
                <span>•</span>
                <span>
                  Membro desde{" "}
                  {formatDate(userDoc?.createdAt || profile?.createdAt)}
                </span>
              </div>

              {savedBio ? (
                <p className="profile-bento-bio">{savedBio}</p>
              ) : (
                <p className="profile-bento-bio is-muted">
                  Nenhuma bio adicionada ainda. Clique no lápis para escrever
                  sobre você.
                </p>
              )}

              {savedInterests.length > 0 && (
                <div className="profile-interests-row" aria-label="Interesses">
                  {savedInterests.map((tag) => (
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

          {imageFeedback.text && (
            <p
              className={`profile-bento-feedback is-${imageFeedback.type}`}
              role={imageFeedback.type === "error" ? "alert" : "status"}
            >
              {imageFeedback.text}
            </p>
          )}

          {feedback.text && !isEditing && (
            <p
              className={`profile-bento-feedback is-${feedback.type}`}
              role={feedback.type === "error" ? "alert" : "status"}
            >
              {feedback.text}
            </p>
          )}

          {isEditing && (
            <form className="profile-edit-drawer" onSubmit={handleSubmit}>
              <div className="profile-edit-head">
                <h2>Editar perfil</h2>
                <button
                  type="button"
                  className="profile-close-x"
                  onClick={handleCancelEdit}
                  aria-label="Cancelar edição"
                >
                  ×
                </button>
              </div>

              <div className="profile-edit-grid">
                <div className="profile-field">
                  <label htmlFor="profile-name">Nome</label>
                  <input
                    id="profile-name"
                    type="text"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    maxLength={60}
                    required
                  />
                </div>

                <div className="profile-field">
                  <label htmlFor="profile-email">E-mail</label>
                  <input
                    id="profile-email"
                    type="email"
                    value={userDoc?.email || user.email || ""}
                    disabled
                  />
                </div>

                <div className="profile-field is-full">
                  <div className="profile-label-line">
                    <label htmlFor="profile-bio">Bio</label>
                    <span>
                      {bio.length}/{MAX_BIO_LENGTH}
                    </span>
                  </div>
                  <textarea
                    id="profile-bio"
                    value={bio}
                    onChange={(event) => setBio(event.target.value)}
                    placeholder="Conte um pouco sobre você, seus livros, jogos ou interesses..."
                    rows={3}
                    maxLength={MAX_BIO_LENGTH}
                  />
                </div>

                <div className="profile-field is-full">
                  <label htmlFor="profile-interests">
                    Interesses (separados por vírgula)
                  </label>
                  <input
                    id="profile-interests"
                    type="text"
                    value={interestsInput}
                    onChange={(event) => setInterestsInput(event.target.value)}
                    placeholder="Ex.: Fantasia, Survival Horror, Cinema, Séries"
                  />
                </div>
              </div>

              {feedback.text && (
                <p
                  className={`profile-bento-feedback is-${feedback.type}`}
                  role={feedback.type === "error" ? "alert" : "status"}
                >
                  {feedback.text}
                </p>
              )}

              <div className="profile-edit-actions">
                <button
                  type="button"
                  className="profile-btn-secondary"
                  onClick={handleCancelEdit}
                  disabled={saving}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="profile-btn-primary"
                  disabled={saving || !hasChanges}
                >
                  {saving ? "Salvando..." : "Salvar alterações"}
                </button>
              </div>
            </form>
          )}
        </section>

        {/* 3 CARDS DE MÉTRICAS DO TOPO (BENTO) */}
        <section className="profile-stats-row" aria-label="Resumo de participação">
          <div className="bento-card profile-stat-card">
            <div>
              <strong>{completedCyclesThisYear}</strong>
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
              <strong>{postsCreatedCount}</strong>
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
              <strong>{commentsCreatedCount}</strong>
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

        {/* GRID BENTO PRINCIPAL: MEUS CLUBES + CICLOS EM ANDAMENTO & ATIVIDADE RECENTE */}
        <div className="profile-bento-grid">
          <section
            className="bento-card profile-clubs-card"
            aria-label="Meus clubes"
          >
            <div className="bento-card-header">
              <h2>Meus clubes</h2>
              <span className="profile-subtle-count">
                {clubs.length}{" "}
                {clubs.length === 1 ? "comunidade ativa" : "comunidades ativas"}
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

            {clubsError && (
              <p className="profile-bento-feedback is-error" role="alert">
                {clubsError}
              </p>
            )}

            {!clubsLoading && !clubsError && clubs.length === 0 && (
              <div className="profile-empty-box">
                <p>
                  Você ainda não participa de nenhum clube.{" "}
                  <Link to="/explorar" className="profile-inline-link">
                    Explorar clubes
                  </Link>
                </p>
              </div>
            )}

            {!clubsLoading && !clubsError && filteredClubs.length > 0 && (
              <div className="profile-clubs-bento-grid">
                {filteredClubs.map((club) => {
                  const isOwner = club.creatorId === user.uid;
                  const isAdminRole = club.myRole === "admin" || isOwner;
                  const roleLabel = isOwner
                    ? "Dono"
                    : isAdminRole
                    ? "Administrador"
                    : "Membro";
                  const ongoingInClub = activeCycles.filter(
                    (c) => c.clubId === club.id
                  );

                  return (
                    <Link
                      key={club.id}
                      to={`/clube/${club.id}`}
                      className="profile-club-bento-item"
                    >
                      <div className="profile-club-item-top">
                        <span className="profile-club-mark" aria-hidden="true">
                          {getInitials(club.name)}
                        </span>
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
                        {ongoingInClub.length > 0 ? (
                          <span className="profile-club-cycle-tag">
                            {ongoingInClub[0].cycleTitle}
                          </span>
                        ) : (
                          <span>
                            {club.format === "forum" ? "Fórum" : "Por ciclos"}
                          </span>
                        )}
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          <div className="profile-side-stack">
            {/* CICLOS EM ANDAMENTO */}
            <section
              className="bento-card profile-side-section"
              aria-label="Ciclos em andamento"
            >
              <div className="bento-card-header">
                <h2>Ciclos em andamento</h2>
                <span className="bento-count-badge">{activeCycles.length}</span>
              </div>

              {cyclesLoading ? (
                <p className="profile-state-text">Buscando ciclos ativos...</p>
              ) : activeCycles.length === 0 ? (
                <div className="profile-empty-box">
                  <p>
                    Nenhum ciclo em andamento nos seus clubes no momento.
                  </p>
                </div>
              ) : (
                <div className="profile-cycles-list">
                  {activeCycles.map((item) => (
                    <Link
                      key={item.id}
                      to={`/clube/${item.clubId}?area=cycle&cycleId=${item.cycleId}`}
                      className="profile-cycle-item"
                    >
                      <div className="profile-cycle-top">
                        <span className="profile-cycle-club">
                          {item.clubName}
                        </span>
                        {item.remainingDays !== null && (
                          <span className="profile-cycle-days">
                            {item.remainingDays === 0
                              ? "Encerra hoje"
                              : `${item.remainingDays}d restantes`}
                          </span>
                        )}
                      </div>

                      <strong className="profile-cycle-title">
                        {item.cycleTitle}
                      </strong>

                      <div className="profile-cycle-sub">
                        <span>
                          {item.elapsedDays !== null && item.totalDays !== null
                            ? `Dia ${item.elapsedDays} de ${item.totalDays}`
                            : "Em andamento"}
                        </span>
                        {item.endAt && (
                          <span> · até {formatDate(item.endAt)}</span>
                        )}
                      </div>

                      <div className="profile-cycle-bar">
                        <div
                          className="profile-cycle-fill"
                          style={{ width: `${item.progressPercent}%` }}
                        />
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>

            {/* ATIVIDADE RECENTE */}
            <section
              className="bento-card profile-side-section"
              aria-label="Atividade recente"
            >
              <div className="bento-card-header">
                <h2>Atividade recente</h2>
              </div>

              {activityLoading ? (
                <p className="profile-state-text">Carregando atividades...</p>
              ) : recentActivities.length === 0 ? (
                <div className="profile-empty-box">
                  <p>
                    Suas publicações e comentários recentes aparecerão aqui.
                  </p>
                </div>
              ) : (
                <div className="profile-activity-list">
                  {recentActivities.map((act) => (
                    <Link
                      key={act.id}
                      to={act.to}
                      className="profile-activity-item"
                    >
                      <span className="profile-activity-dot" aria-hidden="true">
                        {act.type === "post" ? "✦" : "💬"}
                      </span>
                      <div className="profile-activity-body">
                        <p>{act.text}</p>
                        <small>{formatRelativeTime(act.timestamp)}</small>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>

      {cropping && (
        <ImageCropper
          imageSrc={cropping.src}
          aspect={cropping.kind === "avatar" ? 1 : 10 / 3}
          output={
            cropping.kind === "avatar" ? AVATAR_OUTPUT : BANNER_OUTPUT
          }
          maxLength={
            cropping.kind === "avatar"
              ? MAX_AVATAR_LENGTH
              : MAX_BANNER_LENGTH
          }
          cropShape={cropping.kind === "avatar" ? "round" : "rect"}
          title={
            cropping.kind === "avatar"
              ? "Recortar foto de perfil"
              : "Recortar banner"
          }
          onConfirm={handleCropConfirm}
          onCancel={() => setCropping(null)}
        />
      )}

      {followModalTab && (
        <FollowListModal
          userId={user.uid}
          initialTab={followModalTab}
          followersCount={counts.followers}
          followingCount={counts.following}
          onClose={() => setFollowModalTab(null)}
        />
      )}
    </main>
  );
}

export default Profile;