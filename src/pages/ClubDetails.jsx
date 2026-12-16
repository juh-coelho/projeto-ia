
import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";

import {
  getClubById,
  getClubMembers,
  getClubMembership,
  requestToJoinClub,
  hasPendingJoinRequest,
  joinPublicClub,
  leaveClub,
  updateClubPhoto
} from "../services/clubService";

import ImageCropper from "../components/common/ImageCropper";
import {
  ACCEPTED_IMAGE_TYPES,
  AVATAR_OUTPUT,
  MAX_AVATAR_LENGTH,
  readFileAsDataUrl,
  validateImageFile
} from "../utils/imageUtils";
import ClubAvatar from "../components/ClubAvatar";

import { getClubPosts } from "../services/postService";

import "./ClubPosts.css";

import {
  deleteClubPost,
  togglePinPost
} from "../services/postService";

import PostOptionsMenu from "../components/PostOptionsMenu";

function formatDate(timestamp) {
  if (!timestamp?.toDate) return "Data não disponível";
  return timestamp.toDate().toLocaleDateString("pt-BR");
}

function formatDateTime(timestamp) {
  if (!timestamp?.toDate) return "Agora mesmo";

  return timestamp.toDate().toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short"
  });
}

function formatRole(role) {
  if (role === "admin") return "Administrador";
  return "Membro";
}

function ClubDetails({ user }) {
  const { clubId } = useParams();

  const [club, setClub] = useState(null);
  const [members, setMembers] = useState([]);
  const [membership, setMembership] = useState(null);
  const [isMember, setIsMember] = useState(false);
  const [hasPendingRequest, setHasPendingRequest] = useState(false);
  const [posts, setPosts] = useState([]);

  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [cropSrc, setCropSrc] = useState(null);
  const [photoMessage, setPhotoMessage] = useState("");

  const isCreator = Boolean(user && club?.creatorId === user.uid);
  const myRole = isCreator ? "admin" : membership?.role;
  const isAdmin = myRole === "admin";

  async function loadClubData() {
    setLoading(true);

    try {
      const clubData = await getClubById(clubId);

      setClub(clubData);

      if (!clubData) {
        setMembers([]);
        setMembership(null);
        setIsMember(false);
        setPosts([]);
        return;
      }

      let userMembership = null;

      if (user) {
        userMembership = await getClubMembership(clubId, user.uid);
      }

      const userIsMember =
        Boolean(userMembership) ||
        Boolean(user && clubData.creatorId === user.uid);

      setMembership(userMembership);
      setIsMember(userIsMember);

      const canSeeMembers =
        clubData.visibility === "public" || userIsMember;

      if (canSeeMembers) {
        const membersList = await getClubMembers(clubId);
        setMembers(membersList);
      } else {
        setMembers([]);
      }

      if (user && clubData.visibility === "private" && !userIsMember) {
        const pending = await hasPendingJoinRequest(clubId, user.uid);
        setHasPendingRequest(pending);
      } else {
        setHasPendingRequest(false);
      }

      if (clubData.visibility === "public" || userIsMember) {
        const postsList = await getClubPosts(clubId);
        setPosts(postsList);
      } else {
        setPosts([]);
      }
    } catch (error) {
      console.error("Erro ao carregar clube:", error);
      setMessage("Não foi possível carregar as informações do clube.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadClubData();
  }, [clubId, user]);

  async function handleJoin() {
    if (!user) {
      setMessage("Faça login para entrar neste clube.");
      return;
    }

    setActionLoading(true);
    setMessage("");

    try {
      if (club.visibility === "public") {
        await joinPublicClub(clubId, user);
        setMessage("Você entrou no clube!");
        await loadClubData();
      } else {
        await requestToJoinClub(clubId, user);
        setHasPendingRequest(true);
        setMessage("Sua solicitação foi enviada!");
      }
    } catch (error) {
      console.error(error);
      setMessage(error.message || "Não foi possível realizar a ação.");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleLeave() {
    if (!user) return;

    setActionLoading(true);
    setMessage("");

    try {
      await leaveClub(clubId, user);
      setMessage("Você saiu do clube.");
      await loadClubData();
    } catch (error) {
      console.error(error);
      setMessage(error.message || "Não foi possível sair do clube.");
    } finally {
      setActionLoading(false);
    }
  }

  async function handlePhotoChange(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setPhotoMessage("");

    try {
      validateImageFile(file);
      setCropSrc(await readFileAsDataUrl(file));
    } catch (error) {
      setPhotoMessage(error.message);
    }
  }

  async function handleCropConfirm(dataUrl) {
    try {
      await updateClubPhoto(clubId, dataUrl);
      setClub((current) => ({ ...current, photoURL: dataUrl }));
      setPhotoMessage("Foto do clube atualizada.");
      setCropSrc(null);
    } catch (error) {
      console.error("Erro ao salvar foto:", error);
      throw new Error("Não foi possível salvar a imagem. Tente novamente.");
    }
  }

  async function handleRemovePhoto() {
    setPhotoMessage("");

    try {
      await updateClubPhoto(clubId, null);
      setClub((current) => ({ ...current, photoURL: null }));
      setPhotoMessage("Foto do clube removida.");
    } catch (error) {
      console.error("Erro ao remover foto:", error);
      setPhotoMessage("Não foi possível remover a foto.");
    }
  }

  async function handleDeletePost(post) {
  if (!window.confirm(
    "Tem certeza de que deseja excluir esta publicação e seus comentários?"
  )) {
    return;
  }

  try {
    await deleteClubPost(post.id, clubId);
    await loadClubData();
  } catch (error) {
    console.error("Erro ao excluir publicação:", error);
    setMessage("Não foi possível excluir a publicação.");
  }
}

async function handleTogglePin(post) {
  try {
    await togglePinPost(post.id, post.isPinned);
    await loadClubData();
  } catch (error) {
    console.error("Erro ao fixar publicação:", error);
    setMessage("Não foi possível atualizar a publicação.");
  }
}
  

  if (loading) {
    return <main className="club-details"><p>Carregando clube...</p></main>;
  }

  if (!club) {
    return <main className="club-details"><p>Clube não encontrado.</p></main>;
  }

  const canSeeMembers = club.visibility === "public" || isMember;
  const canSeePosts = club.visibility === "public" || isMember;

  return (
    <main className="club-details">
      <Link to="/explorar" className="back-link">
        ← Voltar para explorar
      </Link>

      <section className="club-details-header">
        <div className="club-details-tags">
          <span>{club.category}</span>
          <span>{club.visibility === "public" ? "Público" : "Privado"}</span>
          <span>{club.format === "forum" ? "Fórum" : "Por ciclos"}</span>
        </div>

        <ClubAvatar name={club.name} photoURL={club.photoURL} size={96} />

        {isAdmin && (
          <div>
            <label>
              Alterar foto:{" "}
              <input
                type="file"
                accept={ACCEPTED_IMAGE_TYPES}
                onChange={handlePhotoChange}
                disabled={actionLoading}
              />
            </label>

            {club.photoURL && (
              <button
                onClick={handleRemovePhoto}
                disabled={actionLoading}
              >
                Remover foto
              </button>
            )}
          </div>
        )}

        {photoMessage && <p role="status">{photoMessage}</p>}

        <h1>{club.name}</h1>
        <p>{club.description}</p>

        <div className="club-details-info">
          <p>Criado por: {club.creatorName || "Criador"}</p>
          <p>Criado em: {formatDate(club.createdAt)}</p>

          {canSeeMembers && (
            <p>
              {members.length} {members.length === 1 ? "membro" : "membros"}
            </p>
          )}
        </div>
      </section>

      {isMember && (
        <section className="club-participation">
          <h2>Sua participação</h2>
          <p>Você já é membro deste clube ✓</p>
          <p>Seu cargo: {formatRole(myRole)}</p>
        </section>
      )}

      {!isCreator && (
        <section className="club-actions">
          {isMember ? (
            <button onClick={handleLeave} disabled={actionLoading}>
              {actionLoading ? "Aguarde..." : "Sair do clube"}
            </button>
          ) : club.visibility === "public" ? (
            <button onClick={handleJoin} disabled={actionLoading}>
              {actionLoading ? "Entrando..." : "Entrar no clube"}
            </button>
          ) : (
            <button
              onClick={handleJoin}
              disabled={actionLoading || hasPendingRequest}
            >
              {actionLoading
                ? "Enviando..."
                : hasPendingRequest
                ? "Solicitação enviada ✓"
                : "Solicitar entrada"}
            </button>
          )}
        </section>
      )}

      {isCreator && (
        <section className="club-participation">
          <p>Você é o criador e administrador deste clube.</p>

          {club.visibility === "private" && (
            <Link to={`/clube/${clubId}/solicitacoes`}>
              Gerenciar solicitações de entrada
            </Link>
          )}
        </section>
      )}

      {message && <p className="club-message">{message}</p>}

      <section className="club-members-section">
        <h2>Membros do clube</h2>

        {canSeeMembers ? (
          members.length === 0 ? (
            <p>Nenhum membro encontrado.</p>
          ) : (
            <div className="club-members-list">
              {members.map((member) => (
                <article className="club-member-card" key={member.id}>
                  <strong>{member.name || "Perfil não encontrado"}</strong>
                  <span>{formatRole(member.role)}</span>
                  <small>Entrou em: {formatDate(member.joinedAt)}</small>
                </article>
              ))}
            </div>
          )
        ) : (
          <p>
            A lista de participantes deste clube privado é visível somente
            para seus membros.
          </p>
        )}
      </section>

      <section className="club-posts-section">
        <div className="club-posts-heading">
          <h2>Publicações</h2>

          {isMember && (
            <Link
              to={`/clube/${clubId}/nova-publicacao`}
              className="new-post-button"
            >
              + Nova publicação
            </Link>
          )}
        </div>

        {!isMember && club.visibility === "public" && (
          <p className="post-login-message">
            Entre no clube para criar publicações e comentar.
          </p>
        )}

        {!canSeePosts ? (
          <p>
            As publicações deste clube privado são visíveis somente para membros.
          </p>
        ) : posts.length === 0 ? (
          <p className="posts-empty">
            Ainda não há publicações neste clube.
          </p>
        ) : (
                <div className="club-posts-list">
            {posts.map((post) => {
              const isPostAuthor = user?.uid === post.authorId;
              const canDelete = Boolean(user && (isPostAuthor || isAdmin));
              const canReport = Boolean(
                user && isMember && (isAdmin || !isPostAuthor)
              );

              return (
                <article className="club-post-card" key={post.id}>
                  <div className="post-card-top">
                    <div className="post-header">
                      <div>
                        <strong>{post.authorName || "Usuário"}</strong>
                        <small>{formatDateTime(post.createdAt)}</small>
                      </div>

                      {post.isPinned && (
                        <span className="post-pinned-label">Fixada</span>
                      )}
                    </div>

                    {isMember && user && (
                      <PostOptionsMenu
                        post={post}
                        user={user}
                        canDelete={canDelete}
                        canReport={canReport}
                        canShare={true}
                        canPin={isAdmin}
                        onDelete={() => handleDeletePost(post)}
                        onTogglePin={() => handleTogglePin(post)}
                      />
                    )}
                  </div>

                  <Link
                    to={`/clube/${clubId}/post/${post.id}`}
                    className="club-post-card-link"
                  >
                    <div className="post-card-info">
                      <span>{post.category || "Publicação"}</span>
                    </div>

                    <h3>{post.title || "Sem título"}</h3>

                    <p className="post-content">
                      {post.content?.length > 220
                        ? `${post.content.slice(0, 220)}...`
                        : post.content}
                    </p>

                    {post.tags?.length > 0 && (
                      <div className="post-card-tags">
                        {post.tags.map((tag) => (
                          <span key={tag}>#{tag}</span>
                        ))}
                      </div>
                    )}

                    <small className="post-open-label">
                      Abrir publicação →
                    </small>
                  </Link>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {cropSrc && (
        <ImageCropper
          imageSrc={cropSrc}
          aspect={1}
          output={AVATAR_OUTPUT}
          maxLength={MAX_AVATAR_LENGTH}
          cropShape="rect"
          title="Recortar foto do clube"
          onConfirm={handleCropConfirm}
          onCancel={() => setCropSrc(null)}
        />
      )}
    </main>
  );
}

export default ClubDetails;