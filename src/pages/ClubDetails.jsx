import { useState, useEffect } from "react";
import { useParams, Link, useSearchParams } from "react-router-dom";

import {
  getClubById,
  getClubMembers,
  getClubMembership,
  requestToJoinClub,
  hasPendingJoinRequest,
  joinPublicClub,
  leaveClub,
  getClubCycles,
  createClubCycle
} from "../services/clubService";

import {
  getClubPosts,
  deleteClubPost,
  togglePinPost,
  toggleFeaturePost
} from "../services/postService";

import "./ClubPosts.css";

import PostOptionsMenu from "../components/PostOptionsMenu";
import FormattedContent from "../components/FormattedContent";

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

function formatCycleStatus(status) {
  if (status === "active") return "Em andamento";
  if (status === "scheduled") return "Agendado";
  if (status === "finished") return "Encerrado";
  return "";
}

function ClubDetails({ user }) {
  const { clubId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();

  const [club, setClub] = useState(null);
  const [members, setMembers] = useState([]);
  const [membership, setMembership] = useState(null);
  const [isMember, setIsMember] = useState(false);
  const [hasPendingRequest, setHasPendingRequest] = useState(false);

  const [posts, setPosts] = useState([]);
  const [cycles, setCycles] = useState([]);

  const [selectedAreaType, setSelectedAreaType] = useState("general");
  const [selectedCycleId, setSelectedCycleId] = useState(null);

  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [message, setMessage] = useState("");

  const [showCycleForm, setShowCycleForm] = useState(false);
  const [cycleTitle, setCycleTitle] = useState("");
  const [cycleDescription, setCycleDescription] = useState("");
  const [cycleStartAt, setCycleStartAt] = useState("");
  const [cycleEndAt, setCycleEndAt] = useState("");

  const isCreator = Boolean(user && club?.creatorId === user.uid);
  const myRole = isCreator ? "admin" : membership?.role;
  const isAdmin = myRole === "admin";

  async function loadPosts(areaType, cycleId = null) {
    try {
      const postsList = await getClubPosts(clubId, areaType, cycleId);
      setPosts(postsList);
    } catch (error) {
      console.error("Erro ao carregar publicações:", error);
      setPosts([]);
      setMessage("Não foi possível carregar as publicações.");
    }
  }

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
        setCycles([]);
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

      let loadedCycles = [];

      if (clubData.format === "cycles") {
        loadedCycles = await getClubCycles(clubId);
      }

      setCycles(loadedCycles);

      if (clubData.visibility === "public" || userIsMember) {
        let areaType = selectedAreaType;
        let cycleId = selectedCycleId;

        const hasAreaInUrl = searchParams.has("area");
        const requestedArea = searchParams.get("area");
        const requestedCycleId = searchParams.get("cycleId");

        if (hasAreaInUrl) {
          areaType = requestedArea;
          cycleId = requestedCycleId;
        }

        if (clubData.format === "cycles") {
          const selectedCycleExists = loadedCycles.some(
            (cycle) => cycle.id === cycleId
          );

          if (areaType === "cycle" && !selectedCycleExists) {
            areaType = "general";
            cycleId = null;
          }

          if (!hasAreaInUrl && !cycleId) {
            const activeCycle = loadedCycles.find(
              (cycle) => cycle.status === "active"
            );

            if (activeCycle) {
              areaType = "cycle";
              cycleId = activeCycle.id;
            } else {
              areaType = "general";
            }
          }

          if (areaType !== "cycle") {
            areaType = "general";
            cycleId = null;
          }
        } else {
          areaType = "general";
          cycleId = null;
        }

        setSelectedAreaType(areaType);
        setSelectedCycleId(cycleId);

        const nextParams = { area: areaType };

        if (areaType === "cycle" && cycleId) {
          nextParams.cycleId = cycleId;
        }

        if (
          searchParams.get("area") !== areaType ||
          searchParams.get("cycleId") !== (cycleId || null)
        ) {
          setSearchParams(nextParams, { replace: true });
        }

        const postsList = await getClubPosts(
          clubId,
          areaType,
          cycleId
        );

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

  async function handleSelectArea(areaType, cycleId = null) {
    setSelectedAreaType(areaType);
    setSelectedCycleId(cycleId);
    setMessage("");

    const nextParams = { area: areaType };

    if (areaType === "cycle" && cycleId) {
      nextParams.cycleId = cycleId;
    }

    setSearchParams(nextParams);

    await loadPosts(areaType, cycleId);
  }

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

  async function handleToggleFeature(post) {
    try {
      await toggleFeaturePost(post.id, post.isFeatured);
      await loadPosts(selectedAreaType, selectedCycleId);
    } catch (error) {
      console.error("Erro ao destacar publicação:", error);
      setMessage("Não foi possível atualizar o destaque.");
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

  async function handleDeletePost(post) {
    if (
      !window.confirm(
        "Tem certeza de que deseja excluir esta publicação e seus comentários?"
      )
    ) {
      return;
    }

    try {
      await deleteClubPost(post.id, clubId);
      await loadPosts(selectedAreaType, selectedCycleId);
    } catch (error) {
      console.error("Erro ao excluir publicação:", error);
      setMessage("Não foi possível excluir a publicação.");
    }
  }

  async function handleTogglePin(post) {
    try {
      await togglePinPost(post.id, post.isPinned);
      await loadPosts(selectedAreaType, selectedCycleId);
    } catch (error) {
      console.error("Erro ao fixar publicação:", error);
      setMessage("Não foi possível atualizar a publicação.");
    }
  }

  async function handleCreateCycle(event) {
    event.preventDefault();

    if (!cycleTitle.trim() || !cycleStartAt || !cycleEndAt) {
      setMessage("Preencha o título e as datas do ciclo.");
      return;
    }

    if (new Date(cycleEndAt) < new Date(cycleStartAt)) {
      setMessage("A data de encerramento não pode ser anterior ao início.");
      return;
    }

    setActionLoading(true);
    setMessage("");

    try {
      const newCycleId = await createClubCycle(clubId, {
        title: cycleTitle.trim(),
        description: cycleDescription.trim(),
        startAt: new Date(cycleStartAt),
        endAt: new Date(cycleEndAt)
      });

      setCycleTitle("");
      setCycleDescription("");
      setCycleStartAt("");
      setCycleEndAt("");
      setShowCycleForm(false);

      await loadClubData();

      if (newCycleId) {
        await handleSelectArea("cycle", newCycleId);
      }

      setMessage("Ciclo criado com sucesso!");
    } catch (error) {
      console.error("Erro ao criar ciclo:", error);
      setMessage(error.message || "Não foi possível criar o ciclo.");
    } finally {
      setActionLoading(false);
    }
  }

  if (loading) {
    return (
      <main className="club-details">
        <p>Carregando clube...</p>
      </main>
    );
  }

  if (!club) {
    return (
      <main className="club-details">
        <p>Clube não encontrado.</p>
      </main>
    );
  }

  const canSeeMembers = club.visibility === "public" || isMember;
  const canSeePosts = club.visibility === "public" || isMember;

  const activeCycle = cycles.find(
    (cycle) => cycle.status === "active"
  );

  const selectedCycle = cycles.find(
    (cycle) => cycle.id === selectedCycleId
  );

  return (
    <main className="club-details">
      <Link to="/explorar" className="back-link">
        ← Voltar para explorar
      </Link>

      <section className="club-details-header">
        <div className="club-details-tags">
          <span>{club.category}</span>
          <span>
            {club.visibility === "public" ? "Público" : "Privado"}
          </span>
          <span>
            {club.format === "forum" ? "Fórum" : "Por ciclos"}
          </span>
        </div>

        <h1>{club.name}</h1>
        <p>{club.description}</p>

        <div className="club-details-info">
          <p>Criado por: {club.creatorName || "Criador"}</p>
          <p>Criado em: {formatDate(club.createdAt)}</p>

          {canSeeMembers && (
            <p>
              {members.length}{" "}
              {members.length === 1 ? "membro" : "membros"}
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
        </div>

        {!isMember && club.visibility === "public" && (
          <p className="post-login-message">
            Entre no clube para criar publicações e comentar.
          </p>
        )}

        {club.format === "cycles" && (
          <div className="club-area-tabs">
            <button
              type="button"
              className={
                selectedAreaType === "general"
                  ? "club-area-tab active"
                  : "club-area-tab"
              }
              onClick={() => handleSelectArea("general")}
            >
              Geral
            </button>

            {activeCycle && (
              <button
                type="button"
                className={
                  selectedAreaType === "cycle" &&
                  selectedCycleId === activeCycle.id
                    ? "club-area-tab active current"
                    : "club-area-tab current"
                }
                onClick={() =>
                  handleSelectArea("cycle", activeCycle.id)
                }
              >
                {activeCycle.title}
                <span className="cycle-active-label">Em andamento</span>
              </button>
            )}

            {cycles
              .filter((cycle) => cycle.id !== activeCycle?.id)
              .map((cycle) => (
                <button
                  type="button"
                  key={cycle.id}
                  className={
                    selectedAreaType === "cycle" &&
                    selectedCycleId === cycle.id
                      ? "club-area-tab active"
                      : "club-area-tab"
                  }
                  onClick={() => handleSelectArea("cycle", cycle.id)}
                >
                  {cycle.title}
                  <span className="cycle-status-label">
                    {formatCycleStatus(cycle.status)}
                  </span>
                </button>
              ))}
          </div>
        )}

        <div className="club-posts-heading">
          <div>
            {club.format === "cycles" && (
              <h3>
                {selectedAreaType === "general"
                  ? "Assuntos gerais"
                  : selectedCycle?.title || "Publicações do ciclo"}
              </h3>
            )}
          </div>

          {isMember && (
            <Link
              to={
                selectedAreaType === "cycle"
                  ? `/clube/${clubId}/nova-publicacao?area=cycle&cycleId=${selectedCycleId}`
                  : `/clube/${clubId}/nova-publicacao?area=general`
              }
              className="new-post-button"
            >
              + Nova publicação
            </Link>
          )}
        </div>

        {club.format === "cycles" && isAdmin && (
          <div className="cycle-management">
            {!showCycleForm ? (
              <button
                type="button"
                onClick={() => setShowCycleForm(true)}
              >
                + Criar novo ciclo
              </button>
            ) : (
              <form
                className="cycle-create-form"
                onSubmit={handleCreateCycle}
              >
                <h3>Novo ciclo</h3>

                <label htmlFor="cycle-title">Nome do ciclo</label>
                <input
                  id="cycle-title"
                  type="text"
                  value={cycleTitle}
                  onChange={(event) => setCycleTitle(event.target.value)}
                  placeholder="Ex.: Leitura de dezembro"
                  required
                />

                <label htmlFor="cycle-description">Descrição</label>
                <textarea
                  id="cycle-description"
                  value={cycleDescription}
                  onChange={(event) =>
                    setCycleDescription(event.target.value)
                  }
                  placeholder="Sobre o que será este ciclo?"
                  rows="3"
                />

                <label htmlFor="cycle-start">Data de início</label>
                <input
                  id="cycle-start"
                  type="date"
                  value={cycleStartAt}
                  onChange={(event) => setCycleStartAt(event.target.value)}
                  required
                />

                <label htmlFor="cycle-end">Data de encerramento</label>
                <input
                  id="cycle-end"
                  type="date"
                  value={cycleEndAt}
                  onChange={(event) => setCycleEndAt(event.target.value)}
                  required
                />

                <div className="cycle-form-actions">
                  <button type="submit" disabled={actionLoading}>
                    {actionLoading ? "Criando..." : "Criar ciclo"}
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowCycleForm(false)}
                    disabled={actionLoading}
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {!canSeePosts ? (
          <p>
            As publicações deste clube privado são visíveis somente para
            membros.
          </p>
        ) : posts.length === 0 ? (
          <p className="posts-empty">
            Ainda não há publicações nesta área.
          </p>
        ) : (
          <div className="club-posts-list">
            {posts.map((post) => {
              const isPostAuthor = user?.uid === post.authorId;

              const canDelete = Boolean(
                user && (isPostAuthor || isAdmin)
              );

              const canReport = Boolean(
                user && isMember && (isAdmin || !isPostAuthor)
              );

              const hasPostSpoiler = Boolean(post.hasSpoiler);

              return (
                <article className="club-post-card" key={post.id}>
                  <div className="post-card-top">
                    <div className="post-header">
                      <div>
                        <strong>{post.authorName || "Usuário"}</strong>
                        <small>{formatDateTime(post.createdAt)}</small>
                      </div>

                      <div className="post-status-labels">
                        {post.isPinned && (
                          <span className="post-pinned-label">
                            Fixada
                          </span>
                        )}

                        {post.isFeatured && (
                          <span className="post-featured-label">
                            Destacada
                          </span>
                        )}

                        {hasPostSpoiler && (
                          <span className="post-spoiler-badge">
                            Spoiler: {post.spoilerDescription || "Marcado"}
                          </span>
                        )}
                      </div>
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
                        onToggleFeature={() => handleToggleFeature(post)}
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

                  <div className="post-content">
                    <FormattedContent
                      content={post.content || ""}
                      preview={true}
                      blurred={hasPostSpoiler}
                    />
                  </div>

                    {post.tags?.length > 0 && (
                      <div className="post-card-tags">
                        {post.tags.map((tag) => (
                          <span key={tag}>#{tag}</span>
                        ))}
                      </div>
                    )}

                    <small className="post-open-label">
                      {hasPostSpoiler
                        ? "Publicação com spoiler — abrir para ver aviso →"
                        : "Abrir publicação →"}
                    </small>
                  </Link>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}

export default ClubDetails;