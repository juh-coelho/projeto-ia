import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import {
  getClubById,
  getClubMembership
} from "../services/clubService";

import {
  getClubPost,
  getPostComments,
  createPostComment,
  deletePostComment,
  deleteClubPost,
  togglePinPost,
  hasUserLikedPost
} from "../services/postService";

import FormattedContent from "../components/FormattedContent";
import PostOptionsMenu from "../components/PostOptionsMenu";
import PostImage from "../components/common/PostImage";
import LikeButton from "../components/LikeButton";

import "./PostDetails.css";

function formatDateTime(timestamp) {
  if (!timestamp?.toDate) return "Agora mesmo";

  return timestamp.toDate().toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short"
  });
}

function CommentSpoilerBody({ comment }) {
  const [revealed, setRevealed] = useState(false);

  if (!comment.hasSpoiler) {
    return <FormattedContent content={comment.content} />;
  }

  const label = comment.spoilerDescription || "Comentário com spoiler";

  return (
    <div className="comment-spoiler-wrapper">
      <div className="comment-spoiler-bar">
        <span className="comment-spoiler-label">
          Spoiler: {label}
        </span>

        <button
          type="button"
          className="comment-spoiler-toggle"
          onClick={() => setRevealed((previous) => !previous)}
        >
          {revealed ? "Ocultar comentário" : "Mostrar comentário"}
        </button>
      </div>

      <div
        className={
          revealed
            ? "comment-spoiler-content is-revealed"
            : "comment-spoiler-content is-blurred"
        }
        onClick={() => {
          if (!revealed) setRevealed(true);
        }}
        title={
          revealed
            ? undefined
            : `Spoiler: ${label} — clique para mostrar`
        }
      >
        <FormattedContent content={comment.content} />
      </div>
    </div>
  );
}

function PostDetails({ user }) {
  const { clubId, postId } = useParams();
  const navigate = useNavigate();

  const [club, setClub] = useState(null);
  const [post, setPost] = useState(null);
  const [likedByMe, setLikedByMe] = useState(false);
  const [comments, setComments] = useState([]);
  const [membership, setMembership] = useState(null);

  const [commentContent, setCommentContent] = useState("");
  const [commentHasSpoiler, setCommentHasSpoiler] = useState(false);
  const [commentSpoilerTopic, setCommentSpoilerTopic] = useState("");

  const [spoilerBypassed, setSpoilerBypassed] = useState(false);

  const [loading, setLoading] = useState(true);
  const [commentLoading, setCommentLoading] = useState(false);
  const [message, setMessage] = useState("");

  const isCreator = Boolean(user && club?.creatorId === user.uid);
  const isMember = Boolean(membership) || isCreator;
  const isAdmin = isCreator || membership?.role === "admin";

  async function loadPostData() {
    setLoading(true);
    setMessage("");

    try {
      const [clubData, postData] = await Promise.all([
        getClubById(clubId),
        getClubPost(postId)
      ]);

      if (!clubData || !postData || postData.clubId !== clubId) {
        setClub(null);
        setPost(null);
        setMessage("Publicação não encontrada.");
        return;
      }

      let userMembership = null;

      if (user) {
        userMembership = await getClubMembership(clubId, user.uid);
      }

      const userIsMember =
        Boolean(userMembership) ||
        Boolean(user && clubData.creatorId === user.uid);

      if (clubData.visibility === "private" && !userIsMember) {
        setClub(null);
        setPost(null);
        setMessage(
          "Esta publicação pertence a um clube privado. Você precisa ser membro para visualizá-la."
        );
        return;
      }

      setClub(clubData);
      setPost(postData);
      setMembership(userMembership);

      const [commentsList, isLiked] = await Promise.all([
        getPostComments(postId, clubId),
        user?.uid ? hasUserLikedPost(postId, user.uid) : Promise.resolve(false)
      ]);

      setComments(commentsList);
      setLikedByMe(isLiked);
    } catch (error) {
      console.error("Erro ao carregar publicação:", error);
      setMessage("Não foi possível carregar esta publicação.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setSpoilerBypassed(false);
    loadPostData();
  }, [clubId, postId, user]);

  async function handleCreateComment(event) {
    event.preventDefault();

    if (!user) {
      setMessage("Faça login para comentar.");
      return;
    }

    if (!isMember) {
      setMessage("Somente membros do clube podem comentar.");
      return;
    }

    if (commentHasSpoiler && !commentSpoilerTopic.trim()) {
      setMessage("Informe sobre o que é o spoiler do comentário.");
      return;
    }

    setCommentLoading(true);
    setMessage("");

    try {
      await createPostComment(
        postId,
        clubId,
        user,
        commentContent,
        {
          hasSpoiler: commentHasSpoiler,
          spoilerDescription: commentHasSpoiler
            ? commentSpoilerTopic.trim()
            : null
        }
      );

      setCommentContent("");
      setCommentHasSpoiler(false);
      setCommentSpoilerTopic("");

      const updatedComments = await getPostComments(postId, clubId);
      setComments(updatedComments);
    } catch (error) {
      console.error("Erro ao criar comentário:", error);
      setMessage(error.message || "Não foi possível enviar o comentário.");
    } finally {
      setCommentLoading(false);
    }
  }

  async function handleDeleteComment(commentId) {
    if (!window.confirm("Deseja excluir este comentário?")) return;

    try {
      await deletePostComment(commentId);

      const updatedComments = await getPostComments(postId, clubId);
      setComments(updatedComments);
    } catch (error) {
      console.error("Erro ao excluir comentário:", error);
      setMessage("Não foi possível excluir o comentário.");
    }
  }

  async function handleDeletePost() {
    if (
      !window.confirm(
        "Tem certeza de que deseja excluir esta publicação e todos os seus comentários?"
      )
    ) {
      return;
    }

    try {
      await deleteClubPost(postId, clubId);
      navigate(`/clube/${clubId}`);
    } catch (error) {
      console.error("Erro ao excluir publicação:", error);
      setMessage("Não foi possível excluir a publicação.");
    }
  }

  async function handleTogglePin() {
    try {
      await togglePinPost(postId, post.isPinned);
      await loadPostData();
    } catch (error) {
      console.error("Erro ao fixar publicação:", error);
      setMessage("Não foi possível atualizar a publicação.");
    }
  }

  if (loading) {
    return (
      <main className="post-details-page">
        <p>Carregando publicação...</p>
      </main>
    );
  }

  if (!post || !club) {
    return (
      <main className="post-details-page">
        <p>{message || "Publicação não encontrada."}</p>
        <Link to={`/clube/${clubId}`}>Voltar para o clube</Link>
      </main>
    );
  }

  const isPostAuthor = user?.uid === post.authorId;
  const canDeletePost = Boolean(user && (isPostAuthor || isAdmin));
  const canReportPost = Boolean(
    user && isMember && (isAdmin || !isPostAuthor)
  );

  const showSpoilerModal =
    Boolean(post.hasSpoiler) && !isPostAuthor && !spoilerBypassed;

  return (
    <main className="post-details-page">
      {showSpoilerModal && (
        <div
          className="spoiler-warning-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="post-spoiler-modal-title"
        >
          <section className="spoiler-warning-modal">
            <span className="spoiler-modal-badge">Aviso de spoiler</span>
            <h2 id="post-spoiler-modal-title">
              Esta publicação contém spoilers
            </h2>
            <p className="spoiler-modal-topic">
              Referente a:{" "}
              <strong>
                {post.spoilerDescription || "Conteúdo da obra"}
              </strong>
            </p>
            <p className="spoiler-modal-text">
              Se você ainda não chegou nessa parte, pode voltar para o clube sem ver o conteúdo.
            </p>

            <div className="spoiler-modal-actions">
              <button
                type="button"
                className="spoiler-btn-secondary"
                onClick={() => navigate(`/clube/${clubId}`)}
              >
                Voltar para o clube
              </button>

              <button
                type="button"
                className="spoiler-btn-primary"
                onClick={() => setSpoilerBypassed(true)}
              >
                Ver publicação mesmo assim
              </button>
            </div>
          </section>
        </div>
      )}

      <Link to={`/clube/${clubId}`} className="post-details-back">
        ← Voltar para {club.name}
      </Link>

      <article
        className={
          showSpoilerModal
            ? "post-details-card post-spoiler-locked"
            : "post-details-card"
        }
      >
        <div className="post-details-card-top">
          <div className="post-details-top">
            <span className="post-details-category">
              {post.category || "Publicação"}
            </span>

            {post.isPinned && (
              <span className="post-details-pinned">
                Publicação fixada
              </span>
            )}

            {post.hasSpoiler && (
              <span className="post-details-spoiler-tag">
                Spoiler: {post.spoilerDescription || "Marcado"}
              </span>
            )}
          </div>

          {isMember && user && (
            <PostOptionsMenu
              post={post}
              user={user}
              canDelete={canDeletePost}
              canReport={canReportPost}
              canShare={true}
              canPin={isAdmin}
              onDelete={handleDeletePost}
              onTogglePin={handleTogglePin}
            />
          )}
        </div>

        <h1>{post.title || "Sem título"}</h1>

        <div className="post-details-author">
          {post.authorId ? (
            <Link to={`/usuario/${post.authorId}`} className="author-profile-link">
              <strong>{post.authorName || "Usuário"}</strong>
            </Link>
          ) : (
            <strong>{post.authorName || "Usuário"}</strong>
          )}
          <span>{formatDateTime(post.createdAt)}</span>
        </div>

        <PostImage
          postId={post.id}
          hasImage={post.hasImage}
          alt={`Imagem da publicação: ${post.title || "sem título"}`}
        />

        <FormattedContent content={post.content} />

        {post.tags?.length > 0 && (
          <div className="post-details-tags">
            {post.tags.map((tag) => (
              <span key={tag}>#{tag}</span>
            ))}
          </div>
        )}

        <div style={{ marginTop: "16px", display: "flex", alignItems: "center", gap: "12px" }}>
          <LikeButton
            postId={post.id}
            clubId={clubId}
            user={user}
            initialLiked={likedByMe}
            initialCount={post.likesCount || 0}
            onChange={({ liked, likesCount }) => {
              setLikedByMe(liked);
              setPost((prev) => (prev ? { ...prev, likesCount } : prev));
            }}
          />
        </div>
      </article>

      <section className="post-comments-section">
        <h2>Comentários ({comments.length})</h2>

        {isMember ? (
          <form
            className="post-details-comment-form"
            onSubmit={handleCreateComment}
          >
            <textarea
              value={commentContent}
              onChange={(event) => setCommentContent(event.target.value)}
              placeholder="Escreva um comentário..."
              rows={3}
              required
            />

            <div className="comment-spoiler-box">
              <label className="comment-spoiler-checkbox">
                <input
                  type="checkbox"
                  checked={commentHasSpoiler}
                  onChange={(event) => {
                    setCommentHasSpoiler(event.target.checked);
                    if (!event.target.checked) {
                      setCommentSpoilerTopic("");
                    }
                  }}
                />
                <span>Este comentário contém spoiler</span>
              </label>

              {commentHasSpoiler && (
                <input
                  type="text"
                  className="comment-spoiler-input"
                  value={commentSpoilerTopic}
                  onChange={(event) =>
                    setCommentSpoilerTopic(event.target.value)
                  }
                  placeholder="Sobre o que é o spoiler? (ex.: Capítulo 4)"
                  required
                />
              )}
            </div>

            <button
              type="submit"
              disabled={commentLoading || !commentContent.trim()}
            >
              {commentLoading ? "Enviando..." : "Comentar"}
            </button>
          </form>
        ) : (
          <p className="post-comment-notice">
            {user
              ? "Entre no clube para participar dos comentários."
              : "Faça login e entre no clube para comentar."}
          </p>
        )}

        {comments.length === 0 ? (
          <p className="post-comments-empty">
            Ainda não há comentários. Que tal começar a conversa?
          </p>
        ) : (
          <div className="post-details-comments">
            {comments.map((comment) => {
              const canDeleteComment =
                user &&
                (user.uid === comment.authorId || isAdmin);

              return (
                <article className="post-details-comment" key={comment.id}>
                  <div className="post-details-comment-header">
                    <div>
                      {comment.authorId ? (
                        <Link to={`/usuario/${comment.authorId}`} className="author-profile-link">
                          <strong>{comment.authorName || "Usuário"}</strong>
                        </Link>
                      ) : (
                        <strong>{comment.authorName || "Usuário"}</strong>
                      )}
                      <small>{formatDateTime(comment.createdAt)}</small>
                    </div>

                    {canDeleteComment && (
                      <button
                        type="button"
                        onClick={() => handleDeleteComment(comment.id)}
                      >
                        Excluir
                      </button>
                    )}
                  </div>

                  <CommentSpoilerBody comment={comment} />
                </article>
              );
            })}
          </div>
        )}

        {message && (
          <p className="post-details-message">{message}</p>
        )}
      </section>
    </main>
  );
}

export default PostDetails;