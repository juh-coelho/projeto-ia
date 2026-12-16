import { useEffect, useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams
} from "react-router-dom";

import {
  getClubById,
  getClubMembership,
  getClubCycles
} from "../services/clubService";

import { createClubPost } from "../services/postService";
import PostImagePicker from "../components/common/PostImagePicker";
import { getPostOptions } from "../data/postCategories";
import RichTextEditor from "../components/RichTextEditor";

import "./CreatePost.css";

function CreatePost({ user }) {
  const { clubId } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const requestedArea = searchParams.get("area");
  const requestedCycleId = searchParams.get("cycleId");

  const areaType =
    requestedArea === "cycle" ? "cycle" : "general";

  const cycleId =
    areaType === "cycle" ? requestedCycleId : null;

  const [club, setClub] = useState(null);
  const [cycle, setCycle] = useState(null);

  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [category, setCategory] = useState("");
  const [tags, setTags] = useState([]);
  const [newTag, setNewTag] = useState("");

  const [hasSpoiler, setHasSpoiler] = useState(false);
  const [spoilerDescription, setSpoilerDescription] = useState("");

  const [postImage, setPostImage] = useState(null);

  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [message, setMessage] = useState("");

  const options = getPostOptions(club?.category);

  const backUrl =
    areaType === "cycle" && cycleId
      ? `/clube/${clubId}?area=cycle&cycleId=${cycleId}`
      : `/clube/${clubId}?area=general`;

  useEffect(() => {
    async function loadClub() {
      setLoading(true);
      setMessage("");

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
          setMessage(
            "Somente membros deste clube podem criar publicações."
          );
          return;
        }

        if (areaType === "cycle") {
          if (clubData.format !== "cycles" || !cycleId) {
            setMessage("O ciclo selecionado não é válido.");
            return;
          }

          const clubCycles = await getClubCycles(clubId);

          const selectedCycle = clubCycles.find(
            (item) => item.id === cycleId
          );

          if (!selectedCycle) {
            setMessage("Este ciclo não foi encontrado.");
            return;
          }

          setCycle(selectedCycle);
        } else {
          setCycle(null);
        }

        setClub(clubData);

        const postOptions = getPostOptions(clubData.category);
        setCategory(postOptions.categories[0]);
      } catch (error) {
        console.error("Erro ao carregar formulário:", error);
        setMessage("Não foi possível carregar o formulário.");
      } finally {
        setLoading(false);
      }
    }

    loadClub();
  }, [clubId, user, areaType, cycleId]);

  function addTag(tagValue) {
    const cleanTag = tagValue.trim().replace(/^#/, "");

    if (!cleanTag) return;

    if (
      tags.some(
        (tag) => tag.toLowerCase() === cleanTag.toLowerCase()
      )
    ) {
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
    setTags((previous) =>
      previous.filter((tag) => tag !== tagToRemove)
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (!user || !club || publishing) return;

    if (hasSpoiler && !spoilerDescription.trim()) {
      setMessage("Informe de qual parte é o spoiler da publicação.");
      return;
    }

    setPublishing(true);
    setMessage("");

    try {
      await createClubPost(clubId, user, {
        title,
        content,
        category,
        tags,
        areaType,
        cycleId,
        hasSpoiler,
        spoilerDescription: hasSpoiler ? spoilerDescription.trim() : null,
        image: postImage?.image || null,
        imageThumb: postImage?.thumb || null
      });

      navigate(backUrl);
    } catch (error) {
      console.error("Erro ao criar publicação:", error);
      setMessage(
        error.message || "Não foi possível criar a publicação."
      );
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
      <Link to={backUrl} className="create-post-back">
        ← Voltar para {club.name}
      </Link>

      <section className="create-post-container">
        <header className="create-post-header">
          <span>{club.category}</span>

          <h1>Nova publicação</h1>

          <p>
            Publicando em <strong>{club.name}</strong>
          </p>

          {club.format === "cycles" && (
            <p className="create-post-area">
              Área:{" "}
              <strong>
                {areaType === "general"
                  ? "Geral"
                  : cycle?.title || "Ciclo"}
              </strong>
            </p>
          )}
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

          <label htmlFor="post-content">
            Texto da publicação
          </label>

          <RichTextEditor
            id="post-content"
            value={content}
            onChange={setContent}
            placeholder="Escreva o que deseja compartilhar com o clube..."
            minHeight={220}
          />

          <small className="format-help">
            Use os botões para formatar o texto visualmente ou selecione um trecho e clique em &ldquo;Ocultar spoiler&rdquo; para esconder uma parte específica.
          </small>

          <div className="spoiler-post-box">
            <label htmlFor="post-has-spoiler">
              Esta publicação contém spoilers?
            </label>

            <div className="spoiler-radio-row" id="post-has-spoiler">
              <label className="spoiler-radio-option">
                <input
                  type="radio"
                  name="postSpoiler"
                  checked={!hasSpoiler}
                  onChange={() => {
                    setHasSpoiler(false);
                    setSpoilerDescription("");
                    setMessage("");
                  }}
                />
                <span>Não</span>
              </label>

              <label className="spoiler-radio-option">
                <input
                  type="radio"
                  name="postSpoiler"
                  checked={hasSpoiler}
                  onChange={() => {
                    setHasSpoiler(true);
                    setMessage("");
                  }}
                />
                <span>Sim</span>
              </label>
            </div>

            {hasSpoiler && (
              <div className="spoiler-detail-field">
                <label htmlFor="post-spoiler-description">
                  De qual parte é o spoiler?
                </label>
                <input
                  id="post-spoiler-description"
                  type="text"
                  value={spoilerDescription}
                  onChange={(event) =>
                    setSpoilerDescription(event.target.value)
                  }
                  placeholder="Ex.: Capítulo 4, final da 2ª temporada, chefe final..."
                  required
                />
              </div>
            )}
          </div>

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

            <p>
              Escolha algumas sugestões ou crie suas próprias.
            </p>

            <div className="suggested-tags">
              {options.suggestedTags.map((tag) => {
                const selected = tags.includes(tag);

                return (
                  <button
                    type="button"
                    key={tag}
                    className={
                      selected
                        ? "suggested-tag selected"
                        : "suggested-tag"
                    }
                    onClick={() =>
                      selected ? removeTag(tag) : addTag(tag)
                    }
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

          {message && (
            <p className="create-post-message">{message}</p>
          )}

          <div className="create-post-actions">
            <Link to={backUrl}>Cancelar</Link>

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