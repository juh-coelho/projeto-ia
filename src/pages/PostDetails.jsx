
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
  deleteClubPost
} from "../services/postService";

import FormattedContent from "../components/FormattedContent";
import PostImage from "../components/common/PostImage";

import "./PostDetails.css";

function formatDateTime(timestamp) {
  if (!timestamp?.toDate) return "Agora mesmo";

  return timestamp.toDate().toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short"
  });
}

function PostDetails({ user }) {
  const { clubId, postId } = useParams();
  const navigate = useNavigate();

  const [club, setClub] = useState(null);
  const [post, setPost] = useState(null);
  const [comments, setComments] = useState([]);
  const [membership, setMembership] = useState(null);
  const [commentContent, setCommentContent] = useState("");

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
        Boolean(userMembership) || clubData.creatorId === user?.uid;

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

      const commentsList = await getPostComments(postId, clubId);
      setComments(commentsList);
    } catch (error) {
      console.error("Erro ao carregar publicação:", error);
      setMessage("Não foi possível carregar esta publicação.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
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

    setCommentLoading(true);
    setMessage("");

    try {
      await createPostComment(
        postId,
        clubId,
        user,
        commentContent
      );

      setCommentContent("");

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
    if (!window.confirm(
      "Tem certeza de que deseja excluir esta publicação e todos os seus comentários?"
    )) {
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

  const canDeletePost =
    user && (user.uid === post.authorId || isAdmin);

  return (
    <main className="post-details-page">
      <Link to={`/clube/${clubId}`} className="post-details-back">
        ← Voltar para {club.name}
      </Link>

      <article className="post-details-card">
        <div className="post-details-top">
          <span className="post-details-category">
            {post.category || "Publicação"}
          </span>

          {post.isPinned && (
            <span className="post-details-pinned">
              Publicação fixada
            </span>
          )}
        </div>

        <h1>{post.title || "Sem título"}</h1>

        <div className="post-details-author">
          <strong>{post.authorName || "Usuário"}</strong>
          <span>{formatDateTime(post.createdAt)}</span>
        </div>

        <PostImage
          postId={post.id}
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

        {canDeletePost && (
          <div className="post-details-actions">
            <button
              type="button"
              className="post-delete-button"
              onClick={handleDeletePost}
            >
              Excluir publicação
            </button>
          </div>
        )}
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
                      <strong>{comment.authorName || "Usuário"}</strong>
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

                  <p>{comment.content}</p>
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
