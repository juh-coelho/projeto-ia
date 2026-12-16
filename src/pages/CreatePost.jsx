
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import {
  getClubById,
  getClubMembership
} from "../services/clubService";

import { createClubPost } from "../services/postService";
import { savePostImage } from "../services/postImageService";
import PostImagePicker from "../components/common/PostImagePicker";
import { getPostOptions } from "../data/postCategories";

import "./CreatePost.css";

function CreatePost({ user }) {
  const { clubId } = useParams();
  const navigate = useNavigate();
  const contentRef = useRef(null);

  const [club, setClub] = useState(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [category, setCategory] = useState("");
  const [tags, setTags] = useState([]);
  const [newTag, setNewTag] = useState("");
  const [postImage, setPostImage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [message, setMessage] = useState("");

  const options = getPostOptions(club?.category);

  useEffect(() => {
    async function loadClub() {
      setLoading(true);

      try {
        if (!user) {
          setMessage("Você precisa entrar na sua conta para publicar.");
          return;
        }

        const clubData = await getClubById(clubId);

        if (!clubData) {
          setMessage("Clube não encontrado.");
          return;
        }

        const membership = await getClubMembership(clubId, user.uid);
        const isCreator = clubData.creatorId === user.uid;

        if (!membership && !isCreator) {
          setMessage("Somente membros deste clube podem criar publicações.");
          return;
        }

        setClub(clubData);
        setCategory(getPostOptions(clubData.category).categories[0]);
      } catch (error) {
        console.error("Erro ao carregar formulário:", error);
        setMessage("Não foi possível carregar o formulário.");
      } finally {
        setLoading(false);
      }
    }

    loadClub();
  }, [clubId, user]);

  function applyInlineFormat(before, after = before, placeholder = "texto") {
    const textarea = contentRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;

    const selectedText = content.substring(start, end) || placeholder;

    const newContent =
      content.substring(0, start) +
      before +
      selectedText +
      after +
      content.substring(end);

    setContent(newContent);

    requestAnimationFrame(() => {
      textarea.focus();

      const selectionStart = start + before.length;
      const selectionEnd = selectionStart + selectedText.length;

      textarea.setSelectionRange(selectionStart, selectionEnd);
    });
  }

  function applyLineFormat(prefix) {
    const textarea = contentRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;

    const lineStart = content.lastIndexOf("\n", start - 1) + 1;
    const nextLineBreak = content.indexOf("\n", end);
    const lineEnd = nextLineBreak === -1 ? content.length : nextLineBreak;

    const selectedText = content.substring(lineStart, lineEnd);
    const lines = selectedText.split("\n");

    const formattedText = lines
      .map((line) => prefix + line)
      .join("\n");

    const newContent =
      content.substring(0, lineStart) +
      formattedText +
      content.substring(lineEnd);

    setContent(newContent);

    requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(
        lineStart,
        lineStart + formattedText.length
      );
    });
  }

  function addTag(tagValue) {
    const cleanTag = tagValue.trim().replace(/^#/, "");

    if (!cleanTag) return;

    if (tags.some((tag) => tag.toLowerCase() === cleanTag.toLowerCase())) {
      setNewTag("");
      return;
    }

    if (tags.length >= 20) {
      setMessage("Você pode adicionar no máximo 20 tags.");
      return;
    }

    setTags((previous) => [...previous, cleanTag]);
    setNewTag("");
    setMessage("");
  }

  function removeTag(tagToRemove) {
    setTags((previous) => previous.filter((tag) => tag !== tagToRemove));
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (!user || !club || publishing) return;

    setPublishing(true);
    setMessage("");

    try {
      const postId = await createClubPost(clubId, user, {
        title,
        content,
        category,
        tags
      });

      if (postImage) {
        try {
          await savePostImage(postId, clubId, postImage);
        } catch (imageError) {
          console.error("Erro ao salvar imagem da publicação:", imageError);

          window.alert(
            "A publicação foi criada, mas não foi possível salvar a imagem."
          );
        }
      }

      navigate(`/clube/${clubId}`);
    } catch (error) {
      console.error("Erro ao criar publicação:", error);
      setMessage(error.message || "Não foi possível criar a publicação.");
    } finally {
      setPublishing(false);
    }
  }

  if (loading) {
    return (
      <main className="create-post-page">
        <p>Carregando formulário...</p>
      </main>
    );
  }

  if (!club) {
    return (
      <main className="create-post-page">
        <p>{message || "Não foi possível acessar este clube."}</p>
        <Link to="/explorar">Voltar para explorar clubes</Link>
      </main>
    );
  }

  return (
    <main className="create-post-page">
      <Link to={`/clube/${clubId}`} className="create-post-back">
        ← Voltar para {club.name}
      </Link>

      <section className="create-post-container">
        <header className="create-post-header">
          <span>{club.category}</span>
          <h1>Nova publicação</h1>
          <p>
            Publicando em <strong>{club.name}</strong>
          </p>
        </header>

        <form onSubmit={handleSubmit} className="create-post-form">
          <label htmlFor="post-title">Título</label>

          <input
            id="post-title"
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Dê um título à sua publicação"
            required
          />

          <label htmlFor="post-category">Categoria</label>

          <select
            id="post-category"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            required
          >
            {options.categories.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <label htmlFor="post-content">Texto da publicação</label>

          <div className="format-toolbar">
            <button type="button" onClick={() => applyInlineFormat("**", "**")} title="Negrito">
              <strong>B</strong>
            </button>

            <button type="button" onClick={() => applyInlineFormat("*", "*")} title="Itálico">
              <em>I</em>
            </button>

            <button type="button" onClick={() => applyInlineFormat("`", "`")} title="Código">
              {"</>"}
            </button>

            <span className="toolbar-divider" />

            <button type="button" onClick={() => applyLineFormat("## ")} title="Título">
              H2
            </button>

            <button type="button" onClick={() => applyLineFormat("### ")} title="Subtítulo">
              H3
            </button>

            <span className="toolbar-divider" />

            <button type="button" onClick={() => applyLineFormat("- ")} title="Lista">
              • Lista
            </button>

            <button type="button" onClick={() => applyLineFormat("1. ")} title="Lista numerada">
              1. Lista
            </button>

            <button type="button" onClick={() => applyLineFormat("> ")} title="Citação">
              ❝
            </button>
          </div>

          <textarea
            ref={contentRef}
            id="post-content"
            value={content}
            onChange={(event) => setContent(event.target.value)}
            placeholder="Escreva o que deseja compartilhar com o clube..."
            rows={12}
            required
          />

          <small className="format-help">
            Selecione um trecho do texto e escolha uma formatação.
          </small>

          <div className="create-post-image">
            <label>Imagem (opcional)</label>

            <PostImagePicker
              value={postImage}
              onChange={setPostImage}
              disabled={publishing}
            />
          </div>

          <div className="create-post-tags">
            <label>Tags</label>
            <p>Escolha algumas sugestões ou crie suas próprias.</p>

            <div className="suggested-tags">
              {options.suggestedTags.map((tag) => {
                const selected = tags.includes(tag);

                return (
                  <button
                    type="button"
                    key={tag}
                    className={selected ? "suggested-tag selected" : "suggested-tag"}
                    onClick={() => selected ? removeTag(tag) : addTag(tag)}
                  >
                    {selected ? "✓ " : "+ "}
                    {tag}
                  </button>
                );
              })}
            </div>

            <div className="add-tag-row">
              <input
                type="text"
                value={newTag}
                onChange={(event) => setNewTag(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addTag(newTag);
                  }
                }}
                placeholder="Digite uma nova tag"
              />

              <button
                type="button"
                onClick={() => addTag(newTag)}
                disabled={!newTag.trim() || tags.length >= 20}
              >
                Adicionar
              </button>
            </div>

            <div className="selected-tags">
              {tags.map((tag) => (
                <span className="selected-tag" key={tag}>
                  #{tag}
                  <button
                    type="button"
                    onClick={() => removeTag(tag)}
                    aria-label={`Remover tag ${tag}`}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>

            <small>{tags.length}/20 tags</small>
          </div>

          {message && <p className="create-post-message">{message}</p>}

          <div className="create-post-actions">
            <Link to={`/clube/${clubId}`}>Cancelar</Link>

            <button
              type="submit"
              disabled={
                publishing ||
                !title.trim() ||
                !content.trim() ||
                !category
              }
            >
              {publishing ? "Publicando..." : "Publicar"}
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}

export default CreatePost;
