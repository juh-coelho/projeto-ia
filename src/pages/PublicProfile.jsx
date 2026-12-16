import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import {
  getPublicProfile,
  getProfileBanner,
  followUser,
  unfollowUser,
  isFollowingUser,
  getFollowCounts
} from "../services/userService";

import { getUserClubs } from "../services/clubService";
import FollowListModal from "../components/FollowListModal";

import "./Profile.css";

function formatDate(timestamp) {
  if (!timestamp || typeof timestamp.toDate !== "function") {
    return "—";
  }

  return timestamp.toDate().toLocaleDateString("pt-BR");
}

function PublicProfile({ user }) {
  const { userId } = useParams();

  const [profile, setProfile] = useState(null);
  const [banner, setBanner] = useState(null);
  const [counts, setCounts] = useState({ followers: 0, following: 0 });
  const [following, setFollowing] = useState(false);
  const [followModalTab, setFollowModalTab] = useState(null);

  const [clubs, setClubs] = useState([]);
  const [clubsLoading, setClubsLoading] = useState(true);

  const [loading, setLoading] = useState(true);
  const [followLoading, setFollowLoading] = useState(false);
  const [error, setError] = useState("");

  const isOwnProfile = Boolean(user && user.uid === userId);

  useEffect(() => {
    let active = true;
    setFollowModalTab(null);

    async function loadProfileData() {
      setLoading(true);
      setError("");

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
          setError("Usuário não encontrado.");
          return;
        }

        setProfile(publicProfile);
        setCounts(followCounts);
        setFollowing(alreadyFollowing);
      } catch (err) {
        console.error("Erro ao carregar perfil público:", err);
        if (active) setError("Não foi possível carregar este perfil.");
      } finally {
        if (active) setLoading(false);
      }
    }

    loadProfileData();

    return () => {
      active = false;
    };
  }, [userId, user]);

  useEffect(() => {
    let active = true;
    setBanner(null);

    if (!user) return;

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
  }, [userId, user]);

  useEffect(() => {
    let active = true;
    setClubsLoading(true);

    getUserClubs(userId)
      .then((userClubs) => {
        if (active) setClubs(userClubs);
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

  async function handleToggleFollow() {
    if (!user || isOwnProfile || followLoading) return;

    setFollowLoading(true);
    setError("");

    try {
      if (following) {
        await unfollowUser(userId);
        setFollowing(false);
        setCounts((prev) => ({
          ...prev,
          followers: Math.max(0, prev.followers - 1)
        }));
      } else {
        await followUser(userId);
        setFollowing(true);
        setCounts((prev) => ({
          ...prev,
          followers: prev.followers + 1
        }));
      }
    } catch (err) {
      console.error("Erro ao atualizar seguidor:", err);
      setError("Não foi possível atualizar esta ação.");
    } finally {
      setFollowLoading(false);
    }
  }

  if (loading) {
    return (
      <main className="profile-page">
        <p>Carregando perfil...</p>
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="profile-page">
        <p>{error || "Perfil não encontrado."}</p>
        <Link to="/pessoas">Voltar para Pessoas</Link>
      </main>
    );
  }

  const displayName = profile.name || "Membro";
  const photoURL = profile.photoURL || null;

  return (
    <main className="profile-page">
      <section className="profile-banner">
        {banner ? (
          <img src={banner} alt={`Banner de ${displayName}`} />
        ) : (
          <div className="profile-banner-empty" />
        )}
      </section>

      <section className="profile-summary">
        {photoURL ? (
          <img
            className="profile-avatar"
            src={photoURL}
            alt={`Foto de ${displayName}`}
          />
        ) : (
          <div className="profile-avatar" aria-hidden="true">
            {displayName.charAt(0).toUpperCase()}
          </div>
        )}

        <div>
          <h1>{displayName}</h1>

          {profile.username && (
            <p>@{profile.username.replace(/^@/, "")}</p>
          )}

          {profile.bio && (
            <p className="profile-bio" style={{ whiteSpace: "pre-line", marginTop: "6px" }}>
              {profile.bio}
            </p>
          )}

          <p>
            <button
              type="button"
              onClick={() => setFollowModalTab("followers")}
              style={{
                background: "none",
                border: "none",
                padding: 0,
                font: "inherit",
                color: "inherit",
                cursor: "pointer",
                textDecoration: "underline"
              }}
            >
              <strong>{counts.followers}</strong>{" "}
              {counts.followers === 1 ? "seguidor" : "seguidores"}
            </button>
            {" • "}
            <button
              type="button"
              onClick={() => setFollowModalTab("following")}
              style={{
                background: "none",
                border: "none",
                padding: 0,
                font: "inherit",
                color: "inherit",
                cursor: "pointer",
                textDecoration: "underline"
              }}
            >
              <strong>{counts.following}</strong> seguindo
            </button>
          </p>

          <p>Membro desde {formatDate(profile.createdAt)}</p>

          <div className="profile-image-actions">
            {isOwnProfile ? (
              <Link to="/perfil">Editar meu perfil</Link>
            ) : user ? (
              <button
                type="button"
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
              <Link to="/login">Entre para seguir</Link>
            )}
          </div>
        </div>
      </section>

      {error && (
        <p className="profile-feedback profile-feedback-error" role="alert">
          {error}
        </p>
      )}

      <section className="profile-clubs">
        <h2>Clubes e fóruns em que participa</h2>

        {clubsLoading && <p>Carregando clubes...</p>}

        {!clubsLoading && clubs.length === 0 && (
          <p>Este usuário ainda não participa de nenhum clube ou fórum.</p>
        )}

        {clubs.length > 0 && (
          <ul className="profile-club-list">
            {clubs.map((club) => (
              <li key={club.id}>
                <Link to={`/clube/${club.id}`}>{club.name}</Link>
                <span className="profile-club-meta">
                  {club.category}
                  {" • "}
                  {club.visibility === "private" ? "Privado" : "Público"}
                  {" • "}
                  {club.myRole === "admin" ? "Administrador" : "Membro"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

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