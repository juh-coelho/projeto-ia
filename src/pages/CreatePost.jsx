import { useEffect, useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams
} from "react-router-dom";
import { useNotify } from "../context/NotifyContext";

import {
  getClubById,
  getClubMembership,
  getClubCycles
} from "../services/clubService";

import { createClubPost } from "../services/postService";
import { buildPollPayload } from "../services/pollService";
import PostImagePicker from "../components/common/PostImagePicker";
import { getPostOptions } from "../data/postCategories";
import RichTextEditor from "../components/RichTextEditor";

import "./CreatePost.css";

function CreatePost({ user }) {
  const { clubId } = useParams();
  const navigate = useNavigate();
  const notify = useNotify();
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

  // Estados da votação
  const [pollEnabled, setPollEnabled] = useState(false);
  const [pollQuestion, setPollQuestion] = useState("");
  const [allowMultiple, setAllowMultiple] = useState(false);
  const [pollOptions, setPollOptions] = useState(["", ""]);
  const [pollClosesAt, setPollClosesAt] = useState("");

  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [accessMessage, setAccessMessage] = useState("");

  const options = getPostOptions(club?.category);

  const backUrl =
    areaType === "cycle" && cycleId
      ? `/clube/${clubId}?area=cycle&cycleId=${cycleId}`
      : `/clube/${clubId}?area=general`;

  useEffect(() => {
    async function loadClub() {
      setLoading(true);
      setAccessMessage("");

      try {
        if (!user) {
          setAccessMessage("Você precisa entrar na sua conta para publicar.");
          return;
        }

        const clubData = await getClubById(clubId);

        if (!clubData) {
          setAccessMessage("Clube não encontrado.");
          return;
        }

        const membership = await getClubMembership(clubId, user.uid);
        const isCreator = clubData.creatorId === user.uid;

        if (!membership && !isCreator) {
          setAccessMessage(
            "Somente membros deste clube podem criar publicações."
          );
          return;
        }

        if (areaType === "cycle") {
          if (clubData.format !== "cycles" || !cycleId) {
            setAccessMessage("O ciclo selecionado não é válido.");
            return;
          }

          const clubCycles = await getClubCycles(clubId);

          const selectedCycle = clubCycles.find(
            (item) => item.id === cycleId
          );

          if (!selectedCycle) {
            setAccessMessage("Este ciclo não foi encontrado.");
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
        setAccessMessage("Não foi possível carregar o formulário.");
        notify.error("Não foi possível carregar o formulário de publicação.");
      } finally {
        setLoading(false);
      }
    }

    loadClub();
  }, [clubId, user, areaType, cycleId, notify]);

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
      notify.warning("Você pode adicionar no máximo 20 tags.");
      return;
    }

    setTags((previous) => [...previous, cleanTag]);
    setNewTag("");
  }

  function removeTag(tagToRemove) {
    setTags((previous) =>
      previous.filter((tag) => tag !== tagToRemove)
    );
  }

  function handlePollToggle(enabled) {
    setPollEnabled(enabled);
    if (!enabled) {
      setPollQuestion("");
      setAllowMultiple(false);
      setPollOptions(["", ""]);
      setPollClosesAt("");
    }
  }

  function handlePollOptionChange(index, value) {
    setPollOptions((prev) =>
      prev.map((item, idx) => (idx === index ? value : item))
    );
  }

  function handleAddPollOption() {
    if (pollOptions.length >= 10) return;
    setPollOptions((prev) => [...prev, ""]);
  }

  function handleRemovePollOption(index) {
    if (pollOptions.length <= 2) return;
    setPollOptions((prev) => prev.filter((_, idx) => idx !== index));
  }

  const validPollOptionsCount = pollOptions.filter(
    (opt) => opt.trim().length > 0
  ).length;
  const isPollValid = !pollEnabled || validPollOptionsCount >= 2;

  async function handleSubmit(event) {
    event.preventDefault();

    if (!user || !club || publishing) return;

    if (hasSpoiler && !spoilerDescription.trim()) {
      notify.warning("Informe de qual parte é o spoiler da publicação.");
      return;
    }

    if (pollEnabled && validPollOptionsCount < 2) {
      notify.warning(
        "Adicione pelo menos 2 opções válidas para a votação."
      );
      return;
    }

    setPublishing(true);

    try {
      const pollData = pollEnabled
        ? buildPollPayload({
            enabled: true,
            question: pollQuestion,
            allowMultiple,
            options: pollOptions,
            closesAt: pollClosesAt || null
          })
        : null;

      await createClubPost(clubId, user, {
        title,
        content,
        category,
        tags,
        areaType,
        cycleId,
        hasSpoiler,
        spoilerDescription: hasSpoiler ? spoilerDescription.trim() : null,
        image: postImage || null,
        poll: pollData
      });

      notify.success("Publicação criada com sucesso!");
      navigate(backUrl);
    } catch (error) {
      console.error("Erro ao criar publicação:", error);
      notify.error(
        error?.message || "Não foi possível criar a publicação."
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
        <p>{accessMessage || "Não foi possível acessar este clube."}</p>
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

          <div className="ec-poll-builder">
            <div className="ec-poll-builder-header">
              <div>
                <span className="ec-poll-builder-title">
                  Votação na publicação
                </span>
                <p className="ec-poll-builder-hint">
                  Adicione uma enquete para os membros do clube votarem.
                </p>
              </div>

              <label className="ec-poll-switch">
                <input
                  type="checkbox"
                  checked={pollEnabled}
                  onChange={(event) => handlePollToggle(event.target.checked)}
                />
                <span>{pollEnabled ? "Ativada" : "Desativada"}</span>
              </label>
            </div>

            {pollEnabled && (
              <div className="ec-poll-builder-body">
                <label className="ec-poll-field">
                  <span>Pergunta da votação (opcional)</span>
                  <input
                    type="text"
                    value={pollQuestion}
                    onChange={(event) => setPollQuestion(event.target.value)}
                    placeholder="Ex.: Qual será a próxima leitura ou escolha do grupo?"
                    maxLength={160}
                  />
                </label>

                <div className="ec-poll-mode-row">
                  <button
                    type="button"
                    className={`ec-poll-mode-btn ${!allowMultiple ? "is-active" : ""}`}
                    onClick={() => setAllowMultiple(false)}
                  >
                    Voto único
                  </button>
                  <button
                    type="button"
                    className={`ec-poll-mode-btn ${allowMultiple ? "is-active" : ""}`}
                    onClick={() => setAllowMultiple(true)}
                  >
                    Múltipla escolha
                  </button>
                </div>

                <div className="ec-poll-options-list">
                  {pollOptions.map((optionText, index) => (
                    <div key={index} className="ec-poll-option-input-row">
                      <input
                        type="text"
                        value={optionText}
                        onChange={(event) =>
                          handlePollOptionChange(index, event.target.value)
                        }
                        placeholder={`Opção ${index + 1}`}
                        maxLength={120}
                      />
                      {pollOptions.length > 2 && (
                        <button
                          type="button"
                          className="ec-poll-remove-opt-btn"
                          onClick={() => handleRemovePollOption(index)}
                          aria-label={`Remover opção ${index + 1}`}
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {!isPollValid && (
                  <p className="ec-poll-error">
                    Preencha pelo menos 2 opções para ativar a votação.
                  </p>
                )}

                <div className="ec-poll-builder-footer">
                  <button
                    type="button"
                    className="ec-poll-add-opt-btn"
                    onClick={handleAddPollOption}
                    disabled={pollOptions.length >= 10}
                  >
                    + Adicionar opção
                  </button>

                  <label className="ec-poll-date-field">
                    <span>Encerrar em (opcional)</span>
                    <input
                      type="datetime-local"
                      value={pollClosesAt}
                      onChange={(event) => setPollClosesAt(event.target.value)}
                    />
                  </label>
                </div>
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

          <div className="create-post-actions">
            <Link to={backUrl}>Cancelar</Link>

            <button
              type="submit"
              disabled={
                publishing ||
                !title.trim() ||
                !content.trim() ||
                !category ||
                !isPollValid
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