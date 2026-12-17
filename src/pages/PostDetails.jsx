import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useNotify } from "../context/NotifyContext";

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
import PollBlock from "../components/PollBlock";

import "./PostDetails.css";

function formatDateTime(timestamp) {
  if (!timestamp) return "Agora mesmo";
  if (typeof timestamp.toDate === "function") {
    return timestamp.toDate().toLocaleString("pt-BR", {
      dateStyle: "short",
      timeStyle: "short"
    });
  }
  if (timestamp instanceof Date) {
    return timestamp.toLocaleString("pt-BR", {
      dateStyle: "short",
      timeStyle: "short"
    });
  }
  const parsed = new Date(timestamp);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toLocaleString("pt-BR", {
      dateStyle: "short",
      timeStyle: "short"
    });
  }
  return "Agora mesmo";
}

function getInitials(label = "") {
  const clean = String(label || "").replace(/^@/, "").trim();
  if (!clean) return "U";
  const parts = clean.split(/\s+/);
  return parts.length >= 2
    ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
    : clean.slice(0, 2).toUpperCase();
}

function AuthorAvatar({ name, photoURL, size = 36 }) {
  const [imgError, setImgError] = useState(false);
  const showPhoto = Boolean(photoURL) && !imgError;

  return (
    <span
      className="ec-author-avatar"
      style={{
        width: size,
        height: size,
        fontSize: Math.max(11, Math.round(size * 0.34))
      }}
      aria-hidden="true"
    >
      {showPhoto ? (
        <img
          src={photoURL}
          alt={name || "Usuário"}
          onError={() => setImgError(true)}
        />
      ) : (
        getInitials(name)
      )}
    </span>
  );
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
  const notify = useNotify();

  const [club, setClub] = useState(null);
  const [post, setPost] = useState(null);
  const [likedByMe, setLikedByMe] = useState(false);
  const [comments, setComments] = useState([]);
  const [membership, setMembership] = useState(null);

  const [commentContent, setCommentContent] = useState("");
  const [commentHasSpoiler, setCommentHasSpoiler] = useState(false);
  const [commentSpoilerTopic, setCommentSpoilerTopic] = useState("");

  const [replyingTo, setReplyingTo] = useState(null);
  const [replyContent, setReplyContent] = useState("");
  const [replyHasSpoiler, setReplyHasSpoiler] = useState(false);
  const [replySpoilerTopic, setReplySpoilerTopic] = useState("");
  const [replySubmitting, setReplySubmitting] = useState(false);

  const [spoilerBypassed, setSpoilerBypassed] = useState(false);

  const [loading, setLoading] = useState(true);
  const [commentLoading, setCommentLoading] = useState(false);
  const [accessMessage, setAccessMessage] = useState("");

  const [confirmModal, setConfirmModal] = useState(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const isCreator = Boolean(user && club?.creatorId === user.uid);
  const isMember = Boolean(membership) || isCreator;
  const isAdmin = isCreator || membership?.role === "admin";

  async function loadPostData() {
    setLoading(true);
    setAccessMessage("");

    try {
      const [clubData, postData] = await Promise.all([
        getClubById(clubId),
        getClubPost(postId)
      ]);

      if (!clubData || !postData || postData.clubId !== clubId) {
        setClub(null);
        setPost(null);
        setAccessMessage("Publicação não encontrada.");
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
        setAccessMessage(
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
      setAccessMessage("Não foi possível carregar esta publicação.");
      notify.error("Não foi possível carregar esta publicação.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setSpoilerBypassed(false);
    setReplyingTo(null);
    setReplyContent("");
    setReplyHasSpoiler(false);
    setReplySpoilerTopic("");
    setConfirmModal(null);
    loadPostData();
  }, [clubId, postId, user]);

  async function refreshComments() {
    const [updatedComments, updatedPost] = await Promise.all([
      getPostComments(postId, clubId),
      getClubPost(postId)
    ]);
    setComments(updatedComments);
    if (updatedPost) {
      setPost(updatedPost);
    }
  }

  function handlePollUpdated(targetPostId, updatedPoll) {
    if (targetPostId !== postId) return;
    setPost((prev) => (prev ? { ...prev, poll: updatedPoll } : prev));
  }

  async function handleCreateComment(event) {
    event.preventDefault();

    if (!user) {
      notify.warning("Faça login para comentar.");
      return;
    }

    if (!isMember) {
      notify.warning("Somente membros do clube podem comentar.");
      return;
    }

    if (commentHasSpoiler && !commentSpoilerTopic.trim()) {
      notify.warning("Informe sobre o que é o spoiler do comentário.");
      return;
    }

    setCommentLoading(true);

    try {
      await createPostComment(postId, clubId, user, commentContent, {
        hasSpoiler: commentHasSpoiler,
        spoilerDescription: commentHasSpoiler
          ? commentSpoilerTopic.trim()
          : null
      });

      setCommentContent("");
      setCommentHasSpoiler(false);
      setCommentSpoilerTopic("");

      await refreshComments();
    } catch (error) {
      console.error("Erro ao criar comentário:", error);
      notify.error(error?.message || "Não foi possível enviar o comentário.");
    } finally {
      setCommentLoading(false);
    }
  }

  function handleOpenReply(comment, rootParentId) {
    if (!user) {
      notify.warning("Faça login para responder a comentários.");
      return;
    }

    if (!isMember) {
      notify.warning(
        "Somente membros do clube podem responder a comentários."
      );
      return;
    }

    const targetId = comment.id;
    if (replyingTo?.commentId === targetId) {
      setReplyingTo(null);
      setReplyContent("");
      setReplyHasSpoiler(false);
      setReplySpoilerTopic("");
      return;
    }

    setReplyingTo({
      commentId: targetId,
      rootParentId: rootParentId || comment.parentCommentId || targetId,
      authorId: comment.authorId || null,
      authorName: comment.authorName || "Usuário"
    });
    setReplyContent("");
    setReplyHasSpoiler(false);
    setReplySpoilerTopic("");
  }

  async function handleCreateReply(event) {
    event.preventDefault();

    if (!replyingTo || !replyContent.trim()) return;

    if (!user) {
      notify.warning("Faça login para responder.");
      return;
    }

    if (!isMember) {
      notify.warning("Somente membros do clube podem responder.");
      return;
    }

    if (replyHasSpoiler && !replySpoilerTopic.trim()) {
      notify.warning("Informe sobre o que é o spoiler da resposta.");
      return;
    }

    setReplySubmitting(true);

    try {
      await createPostComment(postId, clubId, user, replyContent, {
        hasSpoiler: replyHasSpoiler,
        spoilerDescription: replyHasSpoiler ? replySpoilerTopic.trim() : null,
        parentCommentId: replyingTo.rootParentId,
        repliedCommentId: replyingTo.commentId,
        repliedAuthorId: replyingTo.authorId,
        replyToAuthorName: replyingTo.authorName
      });

      setReplyingTo(null);
      setReplyContent("");
      setReplyHasSpoiler(false);
      setReplySpoilerTopic("");

      await refreshComments();
    } catch (error) {
      console.error("Erro ao enviar resposta:", error);
      notify.error(error?.message || "Não foi possível enviar a resposta.");
    } finally {
      setReplySubmitting(false);
    }
  }

  function handleDeleteComment(commentId) {
    setConfirmModal({
      eyebrow: "COMENTÁRIOS",
      title: "Excluir comentário",
      description:
        "Deseja excluir este comentário permanentemente? Esta ação não pode ser desfeita.",
      confirmLabel: "Excluir comentário",
      onConfirm: async () => {
        setConfirmLoading(true);
        try {
          await deletePostComment(commentId);
          if (
            replyingTo?.commentId === commentId ||
            replyingTo?.rootParentId === commentId
          ) {
            setReplyingTo(null);
          }
          await refreshComments();
          setConfirmModal(null);
          notify.success("Comentário excluído.");
        } catch (error) {
          console.error("Erro ao excluir comentário:", error);
          setConfirmModal(null);
          notify.error("Não foi possível excluir o comentário.");
        } finally {
          setConfirmLoading(false);
        }
      }
    });
  }

  function handleDeletePost() {
    setConfirmModal({
      eyebrow: "PUBLICAÇÃO",
      title: "Excluir publicação",
      description:
        "Tem certeza de que deseja excluir esta publicação e todos os seus comentários de forma permanente?",
      confirmLabel: "Excluir publicação",
      onConfirm: async () => {
        setConfirmLoading(true);
        try {
          await deleteClubPost(postId, clubId);
          setConfirmModal(null);
          notify.success("Publicação excluída.");
          navigate(`/clube/${clubId}`);
        } catch (error) {
          console.error("Erro ao excluir publicação:", error);
          setConfirmModal(null);
          notify.error("Não foi possível excluir a publicação.");
        } finally {
          setConfirmLoading(false);
        }
      }
    });
  }

  async function handleTogglePin() {
    try {
      await togglePinPost(postId, post.isPinned);
      await loadPostData();
      notify.success(
        post.isPinned ? "Publicação desafixada." : "Publicação fixada."
      );
    } catch (error) {
      console.error("Erro ao fixar publicação:", error);
      notify.error("Não foi possível atualizar a publicação.");
    }
  }

  const { topLevelComments, repliesByParentId, commentMap } = useMemo(() => {
    const map = new Map(comments.map((c) => [c.id, c]));
    const roots = [];
    const groupedReplies = new Map();

    function resolveRootId(comment) {
      let currentParentId = comment.parentCommentId || comment.replyToCommentId;
      const visited = new Set([comment.id]);

      while (currentParentId && !visited.has(currentParentId)) {
        visited.add(currentParentId);
        const parent = map.get(currentParentId);
        if (!parent) {
          return currentParentId;
        }
        const nextParent = parent.parentCommentId || parent.replyToCommentId;
        if (!nextParent) {
          return parent.id;
        }
        currentParentId = nextParent;
      }

      return null;
    }

    for (const comment of comments) {
      const rootId = resolveRootId(comment);
      if (!rootId) {
        roots.push(comment);
      } else {
        const list = groupedReplies.get(rootId) || [];
        list.push(comment);
        groupedReplies.set(rootId, list);
      }
    }

    return {
      topLevelComments: roots,
      repliesByParentId: groupedReplies,
      commentMap: map
    };
  }, [comments]);

  function getReplyDepth(replyItem, rootId) {
    let depth = 1;
    let currentId = replyItem.repliedCommentId || replyItem.parentCommentId;
    const visited = new Set([replyItem.id, rootId]);

    while (currentId && currentId !== rootId && !visited.has(currentId)) {
      visited.add(currentId);
      const parent = commentMap.get(currentId);
      if (!parent) break;
      depth += 1;
      currentId = parent.repliedCommentId || parent.parentCommentId;
    }

    return Math.min(depth, 3);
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
        <p>{accessMessage || "Publicação não encontrada."}</p>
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

  const totalCommentsCount = Math.max(
    comments.length,
    Number(post.commentsCount) || 0
  );

  function renderReplyForm(rootParentId) {
    if (!replyingTo || replyingTo.rootParentId !== rootParentId) {
      return null;
    }

    return (
      <form
        className="post-details-comment-form post-reply-form"
        onSubmit={handleCreateReply}
        style={{ marginTop: "10px", marginLeft: "24px" }}
      >
        <div className="post-reply-composer-head">
          <span>
            ↳ Respondendo a <strong>{replyingTo.authorName}</strong>
          </span>
          <button
            type="button"
            className="post-reply-cancel-btn"
            onClick={() => {
              setReplyingTo(null);
              setReplyContent("");
              setReplyHasSpoiler(false);
              setReplySpoilerTopic("");
            }}
          >
            Cancelar
          </button>
        </div>

        <textarea
          value={replyContent}
          onChange={(event) => setReplyContent(event.target.value)}
          placeholder={`Escreva uma resposta para ${replyingTo.authorName}...`}
          rows={2}
          required
        />

        <div className="comment-spoiler-box">
          <label className="comment-spoiler-checkbox">
            <input
              type="checkbox"
              checked={replyHasSpoiler}
              onChange={(event) => {
                setReplyHasSpoiler(event.target.checked);
                if (!event.target.checked) {
                  setReplySpoilerTopic("");
                }
              }}
            />
            <span>Esta resposta contém spoiler</span>
          </label>

          {replyHasSpoiler && (
            <input
              type="text"
              className="comment-spoiler-input"
              value={replySpoilerTopic}
              onChange={(event) => setReplySpoilerTopic(event.target.value)}
              placeholder="Sobre o que é o spoiler?"
              required
            />
          )}
        </div>

        <button
          type="submit"
          disabled={replySubmitting || !replyContent.trim()}
        >
          {replySubmitting ? "Enviando resposta..." : "Responder"}
        </button>
      </form>
    );
  }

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

          {user && (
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
          <div className="post-author-with-avatar">
            <AuthorAvatar
              name={post.authorName}
              photoURL={post.authorPhotoURL}
              size={38}
            />
            <div className="post-comment-author-meta">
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
              <small>{formatDateTime(post.createdAt)}</small>
            </div>
          </div>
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

        {post.poll && !showSpoilerModal && (
          <PollBlock
            postId={post.id}
            poll={post.poll}
            currentUserId={user?.uid}
            authorId={post.authorId}
            isMember={isMember}
            onPollUpdated={handlePollUpdated}
          />
        )}

        <div
          style={{
            marginTop: "16px",
            display: "flex",
            alignItems: "center",
            gap: "14px"
          }}
        >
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

          <span style={{ fontSize: "0.9rem", color: "var(--ec-text-muted)" }}>
            💬 {totalCommentsCount}{" "}
            {totalCommentsCount === 1 ? "comentário" : "comentários"}
          </span>
        </div>
      </article>

      <section className="post-comments-section">
        <h2>Comentários ({totalCommentsCount})</h2>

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

        {topLevelComments.length === 0 ? (
          <p className="post-comments-empty">
            Ainda não há comentários. Que tal começar a conversa?
          </p>
        ) : (
          <div className="post-details-comments">
            {topLevelComments.map((comment) => {
              const canDeleteComment =
                user && (user.uid === comment.authorId || isAdmin);
              const replies = repliesByParentId.get(comment.id) || [];

              return (
                <div key={comment.id} className="post-comment-thread">
                  <article
                    id={`comment-${comment.id}`}
                    className="post-details-comment"
                  >
                    <div className="post-details-comment-header">
                      <div className="post-comment-author-row">
                        <AuthorAvatar
                          name={comment.authorName}
                          photoURL={comment.authorPhotoURL}
                          size={32}
                        />
                        <div className="post-comment-author-meta">
                          {comment.authorId ? (
                            <Link
                              to={`/usuario/${comment.authorId}`}
                              className="author-profile-link"
                            >
                              <strong>{comment.authorName || "Usuário"}</strong>
                            </Link>
                          ) : (
                            <strong>{comment.authorName || "Usuário"}</strong>
                          )}
                          <small>{formatDateTime(comment.createdAt)}</small>
                        </div>
                      </div>

                      <div className="post-comment-actions">
                        {isMember && user && (
                          <button
                            type="button"
                            onClick={() => handleOpenReply(comment, comment.id)}
                          >
                            {replyingTo?.commentId === comment.id
                              ? "Fechar resposta"
                              : "Responder"}
                          </button>
                        )}

                        {canDeleteComment && (
                          <button
                            type="button"
                            onClick={() => handleDeleteComment(comment.id)}
                          >
                            Excluir
                          </button>
                        )}
                      </div>
                    </div>

                    <CommentSpoilerBody comment={comment} />
                  </article>

                  {replies.length > 0 && (
                    <div className="post-comment-replies">
                      {replies.map((reply) => {
                        const canDeleteReply =
                          user && (user.uid === reply.authorId || isAdmin);
                        const parentRef =
                          (reply.repliedCommentId &&
                            commentMap.get(reply.repliedCommentId)) ||
                          comment;
                        const mentionName =
                          reply.replyToAuthorName ||
                          parentRef?.authorName ||
                          comment.authorName;
                        const visualDepth = getReplyDepth(reply, comment.id);

                        return (
                          <article
                            key={reply.id}
                            id={`comment-${reply.id}`}
                            data-depth={visualDepth}
                            className="post-details-comment post-comment-reply"
                          >
                            <div className="post-reply-banner">
                              <span className="post-reply-pill">Resposta</span>
                              {mentionName && (
                                <span className="post-reply-target">
                                  ↳ em resposta a <strong>{mentionName}</strong>
                                </span>
                              )}
                            </div>

                            {parentRef?.content && !parentRef?.hasSpoiler && (
                              <blockquote className="post-reply-quote">
                                “{String(parentRef.content).trim().slice(0, 90)}
                                {String(parentRef.content).trim().length > 90
                                  ? "..."
                                  : ""}
                                ”
                              </blockquote>
                            )}

                            <div className="post-details-comment-header">
                              <div className="post-comment-author-row">
                                <AuthorAvatar
                                  name={reply.authorName}
                                  photoURL={reply.authorPhotoURL}
                                  size={28}
                                />
                                <div className="post-comment-author-meta">
                                  {reply.authorId ? (
                                    <Link
                                      to={`/usuario/${reply.authorId}`}
                                      className="author-profile-link"
                                    >
                                      <strong>
                                        {reply.authorName || "Usuário"}
                                      </strong>
                                    </Link>
                                  ) : (
                                    <strong>
                                      {reply.authorName || "Usuário"}
                                    </strong>
                                  )}
                                  <small>
                                    {formatDateTime(reply.createdAt)}
                                  </small>
                                </div>
                              </div>

                              <div className="post-comment-actions">
                                {isMember && user && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleOpenReply(reply, comment.id)
                                    }
                                  >
                                    Responder
                                  </button>
                                )}

                                {canDeleteReply && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteComment(reply.id)}
                                  >
                                    Excluir
                                  </button>
                                )}
                              </div>
                            </div>

                            <CommentSpoilerBody comment={reply} />
                          </article>
                        );
                      })}
                    </div>
                  )}

                  {renderReplyForm(comment.id)}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {confirmModal && (
        <div
          className="ec-report-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget && !confirmLoading) {
              setConfirmModal(null);
            }
          }}
        >
          <section
            className="ec-report-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="post-confirm-modal-title"
          >
            <div className="ec-report-head">
              <div>
                <span className="ec-report-eyebrow">
                  {confirmModal.eyebrow || "CONFIRMAÇÃO"}
                </span>
                <h2 id="post-confirm-modal-title">{confirmModal.title}</h2>
              </div>
              <button
                type="button"
                className="ec-report-close"
                aria-label="Fechar modal"
                onClick={() => setConfirmModal(null)}
                disabled={confirmLoading}
              >
                ×
              </button>
            </div>

            <p className="ec-report-subtitle" style={{ marginTop: "14px" }}>
              {confirmModal.description}
            </p>

            <div className="ec-report-actions" style={{ marginTop: "20px" }}>
              <button
                type="button"
                className="ec-report-btn-cancel"
                onClick={() => setConfirmModal(null)}
                disabled={confirmLoading}
              >
                Cancelar
              </button>

              <button
                type="button"
                className="ec-report-btn-submit"
                onClick={() => confirmModal.onConfirm?.()}
                disabled={confirmLoading}
              >
                {confirmLoading ? "Excluindo..." : confirmModal.confirmLabel}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

export default PostDetails;