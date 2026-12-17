import { useEffect, useRef, useState } from "react";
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

import { getUserClubs } from "../services/clubService";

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

function formatDate(timestamp) {
  if (!timestamp || typeof timestamp.toDate !== "function") {
    return "—";
  }

  return timestamp.toDate().toLocaleDateString("pt-BR");
}

function Profile({ user, onAvatarChange }) {
  const [profile, setProfile] = useState(null);
  const [userDoc, setUserDoc] = useState(null);
  const [counts, setCounts] = useState({ followers: 0, following: 0 });
  const [followModalTab, setFollowModalTab] = useState(null);
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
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

        setProfile(publicProfile);
        setUserDoc(privateDoc);
        setCounts(followCounts);
        setName(publicProfile?.name || user.displayName || "");
        setBio(publicProfile?.bio || "");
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

    async function loadClubs() {
      try {
        const userClubs = await getUserClubs(user.uid);

        if (active) setClubs(userClubs);
      } catch (error) {
        console.error("Erro ao carregar clubes do usuário:", error);

        if (active) {
          setClubsError("Não foi possível carregar seus clubes.");
        }
      } finally {
        if (active) setClubsLoading(false);
      }
    }

    loadClubs();

    return () => {
      active = false;
    };
  }, [user.uid]);

  async function handleSubmit(event) {
    event.preventDefault();
    setFeedback({ type: "", text: "" });
    setSaving(true);

    try {
      const saved = await updateUserProfile({ name, bio });

      setName(saved.name);
      setBio(saved.bio);
      setProfile((previous) => ({
        ...previous,
        name: saved.name,
        bio: saved.bio
      }));
      setFeedback({ type: "success", text: "Perfil atualizado." });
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
      <main className="profile-page">
        <p>Carregando perfil...</p>
      </main>
    );
  }

  const savedName = profile?.name || user.displayName || "Membro";
  const savedBio = profile?.bio || "";
  const hasChanges =
    name.trim() !== savedName || bio.trim() !== savedBio;
  const photoURL = profile?.photoURL || null;

  return (
    <main className="profile-page">
      <section className="profile-banner">
        {banner ? (
          <img src={banner} alt="Banner do seu perfil" />
        ) : (
          <div className="profile-banner-empty">
            Você ainda não adicionou um banner.
          </div>
        )}
      </section>

      <div className="profile-image-actions">
        <button
          type="button"
          onClick={() => bannerInputRef.current?.click()}
        >
          {banner ? "Alterar banner" : "Adicionar banner"}
        </button>

        {banner && (
          <button type="button" onClick={handleRemoveBanner}>
            Remover banner
          </button>
        )}

        <input
          ref={bannerInputRef}
          type="file"
          accept={ACCEPTED_IMAGE_TYPES}
          onChange={(event) => handleFileSelected("banner", event)}
          hidden
        />
      </div>

      <section className="profile-summary">
        {photoURL ? (
          <img
            className="profile-avatar"
            src={photoURL}
            alt={`Foto de ${savedName}`}
          />
        ) : (
          <div className="profile-avatar" aria-hidden="true">
            {savedName.charAt(0).toUpperCase()}
          </div>
        )}

        <div>
          <h1>{savedName}</h1>
          <p>{userDoc?.email || user.email}</p>

          {savedBio && (
            <p className="profile-bio" style={{ whiteSpace: "pre-line", marginTop: "6px" }}>
              {savedBio}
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

          <p>
            Membro desde {formatDate(userDoc?.createdAt || profile?.createdAt)}
          </p>

          <div className="profile-image-actions">
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
            >
              {photoURL ? "Alterar foto" : "Adicionar foto"}
            </button>

            {photoURL && (
              <button type="button" onClick={handleRemoveAvatar}>
                Remover foto
              </button>
            )}

            <input
              ref={avatarInputRef}
              type="file"
              accept={ACCEPTED_IMAGE_TYPES}
              onChange={(event) => handleFileSelected("avatar", event)}
              hidden
            />
          </div>
        </div>
      </section>

      {imageFeedback.text && (
        <p
          className={`profile-feedback profile-feedback-${imageFeedback.type}`}
          role={imageFeedback.type === "error" ? "alert" : "status"}
        >
          {imageFeedback.text}
        </p>
      )}

      <section className="profile-edit">
        <h2>Editar perfil</h2>

        <form onSubmit={handleSubmit}>
          <label htmlFor="profile-name">Nome</label>
          <input
            id="profile-name"
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={60}
            required
          />

          <label htmlFor="profile-bio">
            Bio ({bio.length}/{MAX_BIO_LENGTH})
          </label>
          <textarea
            id="profile-bio"
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            placeholder="Conte um pouco sobre você, seus livros ou interesses..."
            rows={3}
            maxLength={MAX_BIO_LENGTH}
          />

          <label htmlFor="profile-email">E-mail</label>
          <input
            id="profile-email"
            type="email"
            value={userDoc?.email || user.email || ""}
            disabled
          />

          <button type="submit" disabled={saving || !hasChanges}>
            {saving ? "Salvando..." : "Salvar alterações"}
          </button>
        </form>

        {feedback.text && (
          <p
            className={`profile-feedback profile-feedback-${feedback.type}`}
            role={feedback.type === "error" ? "alert" : "status"}
          >
            {feedback.text}
          </p>
        )}
      </section>

      <section className="profile-clubs">
        <h2>Meus clubes</h2>

        {clubsLoading && <p>Carregando clubes...</p>}

        {clubsError && (
          <p className="profile-feedback profile-feedback-error" role="alert">
            {clubsError}
          </p>
        )}

        {!clubsLoading && !clubsError && clubs.length === 0 && (
          <p>
            Você ainda não participa de nenhum clube.{" "}
            <Link to="/explorar">Explorar clubes</Link>
          </p>
        )}

        {clubs.length > 0 && (
          <ul className="profile-club-list">
            {clubs.map((club) => (
              <li key={club.id}>
                <Link to={`/clube/${club.id}`}>{club.name}</Link>
                <span className="profile-club-meta">
                  {club.category}
                  {" • "}
                  {club.myRole === "admin" ? "Administrador" : "Membro"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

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