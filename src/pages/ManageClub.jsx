import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../firebase";
import {
  getClubById,
  getClubMembers,
  getClubMembership,
  updateClubDetails,
  deleteClub,
  updateClubMemberRole,
  removeClubMember,
  sendClubInvite,
  getClubReports,
  deleteReportedContentAndResolve,
  dismissClubReport,
  deleteClubReport
} from "../services/clubService";
import "./ClubPosts.css";

function formatDate(timestamp) {
  if (!timestamp) return "—";
  const date =
    typeof timestamp.toDate === "function"
      ? timestamp.toDate()
      : new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("pt-BR");
}

function getInitials(label = "") {
  const clean = String(label).replace(/^@/, "").trim();
  if (!clean) return "U";
  const parts = clean.split(/\s+/);
  return parts.length >= 2
    ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
    : clean.slice(0, 2).toUpperCase();
}

function UserAvatar({ photoURL, name, size = 36 }) {
  const [imgError, setImgError] = useState(false);
  const showPhoto = Boolean(photoURL) && !imgError;

  return (
    <span
      className="ec-user-avatar"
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

function ManageClub({ user }) {
  const { clubId } = useParams();
  const navigate = useNavigate();

  const [club, setClub] = useState(null);
  const [members, setMembers] = useState([]);
  const [allProfiles, setAllProfiles] = useState([]);
  const [reports, setReports] = useState([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingClub, setDeletingClub] = useState(false);
  const [activeTab, setActiveTab] = useState("info");
  const [feedback, setFeedback] = useState({ type: "", text: "" });
  const [confirmModal, setConfirmModal] = useState(null);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [visibility, setVisibility] = useState("public");
  const [status, setStatus] = useState("active");

  const [confirmPhrase, setConfirmPhrase] = useState("");

  const [inviteQuery, setInviteQuery] = useState("");
  const [selectedInviteUserId, setSelectedInviteUserId] = useState("");

  const requiredConfirmPhrase = (club?.name || "").trim();
  const isConfirmMatch =
    Boolean(requiredConfirmPhrase) &&
    confirmPhrase.trim() === requiredConfirmPhrase;

  async function loadManagementData() {
    setLoading(true);
    setFeedback({ type: "", text: "" });

    try {
      const clubData = await getClubById(clubId);
      setClub(clubData);

      if (!clubData) return;

      const userMembership = user
        ? await getClubMembership(clubId, user.uid)
        : null;
      const userIsAdmin = Boolean(
        user &&
          (clubData.creatorId === user.uid || userMembership?.role === "admin")
      );
      setIsAdmin(userIsAdmin);

      setName(clubData.name || "");
      setDescription(clubData.description || "");
      setCategory(clubData.category || "");
      setVisibility(clubData.visibility || "public");
      setStatus(clubData.status || "active");
      setConfirmPhrase("");

      if (!userIsAdmin) return;

      const [membersList, profilesSnap, reportsList] = await Promise.all([
        getClubMembers(clubId),
        getDocs(collection(db, "publicProfiles")),
        getClubReports(clubId).catch(() => [])
      ]);

      setMembers(membersList);
      setAllProfiles(
        profilesSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
      );
      setReports(reportsList);
    } catch (error) {
      console.error("Erro ao carregar gerenciamento do clube:", error);
      setFeedback({
        type: "error",
        text: "Não foi possível carregar os dados de gerenciamento."
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadManagementData();
  }, [clubId, user]);

  const memberIds = useMemo(
    () => new Set(members.map((m) => m.userId)),
    [members]
  );

  const invitableUsers = useMemo(() => {
    const q = inviteQuery.trim().toLowerCase();
    return allProfiles
      .filter((p) => !memberIds.has(p.id))
      .filter((p) => {
        if (!q) return true;
        const searchable = [
          p.name || "",
          p.username || "",
          p.email || "",
          p.id || ""
        ]
          .join(" ")
          .toLowerCase();
        return searchable.includes(q);
      });
  }, [allProfiles, memberIds, inviteQuery]);

  const selectedProfile = useMemo(
    () => allProfiles.find((p) => p.id === selectedInviteUserId) || null,
    [allProfiles, selectedInviteUserId]
  );

  async function handleSaveClubInfo(event) {
    event.preventDefault();
    setSaving(true);
    setFeedback({ type: "", text: "" });

    try {
      await updateClubDetails(clubId, {
        name,
        description,
        category,
        visibility,
        status
      });
      await loadManagementData();
      setFeedback({
        type: "success",
        text: "Informações do clube atualizadas com sucesso!"
      });
    } catch (error) {
      setFeedback({
        type: "error",
        text: error.message || "Erro ao salvar alterações do clube."
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteClubSubmit(event) {
    event.preventDefault();
    if (!isConfirmMatch || deletingClub) return;

    setDeletingClub(true);
    setFeedback({ type: "", text: "" });

    try {
      await deleteClub(clubId);
      navigate("/explorar", { replace: true });
    } catch (error) {
      console.error("Erro ao excluir clube:", error);
      setFeedback({
        type: "error",
        text: error.message || "Não foi possível excluir o clube."
      });
      setDeletingClub(false);
    }
  }

  async function handleToggleRole(member) {
    const nextRole = member.role === "admin" ? "member" : "admin";
    setSaving(true);
    setFeedback({ type: "", text: "" });

    try {
      await updateClubMemberRole(clubId, member.userId, nextRole);
      await loadManagementData();
      setFeedback({
        type: "success",
        text: `${member.name} agora é ${
          nextRole === "admin" ? "Administrador" : "Membro"
        }.`
      });
    } catch (error) {
      setFeedback({
        type: "error",
        text: error.message || "Não foi possível alterar o cargo."
      });
    } finally {
      setSaving(false);
    }
  }

  function handleExpelMember(member) {
    setConfirmModal({
      eyebrow: "MEMBROS",
      title: "Expulsar membro",
      description: `Tem certeza de que deseja remover ${member.name} do clube?`,
      confirmLabel: "Expulsar",
      onConfirm: async () => {
        setSaving(true);
        setFeedback({ type: "", text: "" });
        try {
          await removeClubMember(clubId, member.userId);
          await loadManagementData();
          setFeedback({
            type: "success",
            text: `${member.name} foi removido do clube.`
          });
        } catch (error) {
          setFeedback({
            type: "error",
            text: error.message || "Não foi possível remover o membro."
          });
        } finally {
          setSaving(false);
          setConfirmModal(null);
        }
      }
    });
  }

  async function handleSendInvite(event) {
    event.preventDefault();
    if (!selectedInviteUserId) return;

    setSaving(true);
    setFeedback({ type: "", text: "" });

    try {
      await sendClubInvite(clubId, selectedInviteUserId);
      setSelectedInviteUserId("");
      setInviteQuery("");
      setFeedback({
        type: "success",
        text: "Convite e notificação enviados com sucesso!"
      });
    } catch (error) {
      console.error("ERRO NO handleSendInvite:", error);
      setFeedback({
        type: "error",
        text: error.message || "Não foi possível enviar o convite."
      });
    } finally {
      setSaving(false);
    }
  }

  function handleDeleteReported(report) {
    setConfirmModal({
      eyebrow: "MODERAÇÃO",
      title: "Excluir conteúdo denunciado",
      description:
        "Esta ação exclui permanentemente o conteúdo denunciado e marca a denúncia como resolvida. Deseja continuar?",
      confirmLabel: "Excluir conteúdo",
      onConfirm: async () => {
        setSaving(true);
        setFeedback({ type: "", text: "" });
        try {
          await deleteReportedContentAndResolve(clubId, report);
          await loadManagementData();
          setFeedback({
            type: "success",
            text: "Conteúdo excluído e denúncia resolvida."
          });
        } catch (error) {
          setFeedback({
            type: "error",
            text: error.message || "Erro ao excluir conteúdo denunciado."
          });
        } finally {
          setSaving(false);
          setConfirmModal(null);
        }
      }
    });
  }

  async function handleDismissReport(report) {
    setSaving(true);
    setFeedback({ type: "", text: "" });

    try {
      await dismissClubReport(report);
      await loadManagementData();
      setFeedback({
        type: "success",
        text: "Denúncia dispensada."
      });
    } catch (error) {
      setFeedback({
        type: "error",
        text: error.message || "Erro ao dispensar denúncia."
      });
    } finally {
      setSaving(false);
    }
  }

  function handleDeleteReport(report) {
    setConfirmModal({
      eyebrow: "MODERAÇÃO",
      title: "Excluir registro de denúncia",
      description:
        "Excluir permanentemente este registro de denúncia da lista? Esta ação não pode ser desfeita.",
      confirmLabel: "Excluir registro",
      onConfirm: async () => {
        setSaving(true);
        setFeedback({ type: "", text: "" });
        try {
          await deleteClubReport(report);
          await loadManagementData();
          setFeedback({
            type: "success",
            text: "Registro de denúncia excluído."
          });
        } catch (error) {
          setFeedback({
            type: "error",
            text: error.message || "Não foi possível excluir a denúncia."
          });
        } finally {
          setSaving(false);
          setConfirmModal(null);
        }
      }
    });
  }

  if (loading) {
    return (
      <main className="club-details">
        <div className="editorial-shell">
          <p className="editorial-state">Carregando gerenciamento...</p>
        </div>
      </main>
    );
  }

  if (!club) {
    return (
      <main className="club-details">
        <div className="editorial-shell">
          <p className="editorial-state">Clube não encontrado.</p>
        </div>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="club-details">
        <div className="editorial-shell">
          <Link to={`/clube/${clubId}`} className="back-link">
            ← Voltar para o clube
          </Link>
          <p className="editorial-state">
            Apenas administradores podem acessar o gerenciamento deste clube.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="club-details">
      <div className="editorial-shell">
        <Link to={`/clube/${clubId}`} className="back-link">
          ← Voltar para {club.name}
        </Link>

        <section className="editorial-club-header">
          <div className="editorial-club-identity">
            <span className="editorial-pill">ADMINISTRAÇÃO DO CLUBE</span>
            <h1>Gerenciar {club.name}</h1>
            <p className="editorial-club-description">
              Edite os dados do clube, gerencie membros e convites ou modere
              denúncias de publicações e comentários.
            </p>
          </div>
        </section>

        <nav
          className="editorial-cycle-nav"
          aria-label="Seções de gerenciamento"
        >
          <div className="editorial-nav-primary">
            <button
              type="button"
              className={`editorial-nav-tab ${
                activeTab === "info" ? "is-active" : ""
              }`}
              onClick={() => setActiveTab("info")}
            >
              Informações e status
            </button>
            <button
              type="button"
              className={`editorial-nav-tab ${
                activeTab === "members" ? "is-active" : ""
              }`}
              onClick={() => setActiveTab("members")}
            >
              Membros e convites ({members.length})
            </button>
            <button
              type="button"
              className={`editorial-nav-tab ${
                activeTab === "reports" ? "is-active" : ""
              }`}
              onClick={() => setActiveTab("reports")}
            >
              Denúncias (
              {
                reports.filter(
                  (r) => r.status !== "resolved" && r.status !== "dismissed"
                ).length
              }
              )
            </button>
          </div>
        </nav>

        {feedback.text && <p className="club-message">{feedback.text}</p>}

        {activeTab === "info" && (
          <section className="cycle-management">
            <form className="cycle-create-form" onSubmit={handleSaveClubInfo}>
              <h3>Editar informações do clube</h3>

              <label htmlFor="manage-club-name">Nome do clube</label>
              <input
                id="manage-club-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />

              <label htmlFor="manage-club-category">Categoria</label>
              <input
                id="manage-club-category"
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                required
              />

              <label htmlFor="manage-club-description">Descrição</label>
              <textarea
                id="manage-club-description"
                rows="4"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />

              <div className="cycle-dates-grid">
                <div>
                  <label htmlFor="manage-club-visibility">Visibilidade</label>
                  <select
                    id="manage-club-visibility"
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value)}
                  >
                    <option value="public">Público</option>
                    <option value="private">Privado</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="manage-club-status">Status do clube</label>
                  <select
                    id="manage-club-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                  >
                    <option value="active">Ativo</option>
                    <option value="archived">Arquivado</option>
                  </select>
                </div>
              </div>

              <div className="cycle-form-actions">
                <button type="submit" disabled={saving || deletingClub}>
                  {saving ? "Salvando..." : "Salvar alterações"}
                </button>
              </div>
            </form>

            <form
              className="cycle-create-form"
              style={{
                marginTop: "24px",
                borderColor: "rgba(185, 28, 28, 0.35)"
              }}
              onSubmit={handleDeleteClubSubmit}
            >
              <h3 style={{ color: "#b91c1c" }}>Excluir clube permanentemente</h3>
              <p className="editorial-side-description">
                Esta ação apaga o clube, suas publicações, comentários, ciclos e
                vínculos de membros de forma permanente e não pode ser desfeita.
              </p>

              <label htmlFor="delete-club-confirm-input">
                Para confirmar, digite exatamente{" "}
                <strong>{requiredConfirmPhrase}</strong>
              </label>
              <input
                id="delete-club-confirm-input"
                type="text"
                value={confirmPhrase}
                onChange={(e) => setConfirmPhrase(e.target.value)}
                placeholder={requiredConfirmPhrase}
                disabled={deletingClub}
                autoComplete="off"
              />

              <div className="cycle-form-actions">
                <button
                  type="submit"
                  className="cycle-delete-button"
                  disabled={!isConfirmMatch || deletingClub || saving}
                >
                  {deletingClub
                    ? "Excluindo clube..."
                    : "Excluir clube permanentemente"}
                </button>
              </div>
            </form>
          </section>
        )}

        {activeTab === "members" && (
          <div className="editorial-workspace-grid">
            <section className="editorial-side-card">
              <h3>Membros atuais ({members.length})</h3>
              <ul className="editorial-member-list">
                {members.map((member) => {
                  const isOriginalCreator = member.userId === club.creatorId;
                  const isSelf = member.userId === user?.uid;

                  return (
                    <li key={member.id} className="editorial-member-item">
                      <div className="editorial-member-left">
                        <UserAvatar
                          photoURL={member.photoURL}
                          name={member.name}
                          size={36}
                        />
                        <div className="editorial-member-text">
                          <strong>
                            {member.name}{" "}
                            {isOriginalCreator ? "(Criador)" : ""}
                          </strong>
                          <small>
                            {member.role === "admin"
                              ? "Administrador"
                              : "Membro"}{" "}
                            · Desde {formatDate(member.joinedAt)}
                          </small>
                        </div>
                      </div>

                      {!isOriginalCreator && !isSelf && (
                        <div className="cycle-admin-actions">
                          <button
                            type="button"
                            className="ec-btn-promote"
                            onClick={() => handleToggleRole(member)}
                            disabled={saving}
                          >
                            {member.role === "admin"
                              ? "Tornar membro"
                              : "Tornar admin"}
                          </button>
                          <button
                            type="button"
                            className="ec-btn-expel"
                            onClick={() => handleExpelMember(member)}
                            disabled={saving}
                          >
                            Expulsar
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>

            <section className="editorial-side-card">
              <h3>Enviar convite</h3>
              <p className="editorial-side-description">
                Busque por nome, @usuário ou e-mail e escolha quem convidar.
              </p>

              <form className="ec-invite-form" onSubmit={handleSendInvite}>
                <div className="ec-invite-search-row">
                  <label htmlFor="invite-search">Buscar pessoa</label>
                  <input
                    id="invite-search"
                    type="text"
                    placeholder="Nome, @usuário ou e-mail..."
                    value={inviteQuery}
                    onChange={(e) => setInviteQuery(e.target.value)}
                  />
                </div>

                <div className="ec-invite-picker-wrap">
                  <span className="ec-invite-picker-label">
                    Selecionar pessoa ({invitableUsers.length})
                  </span>

                  {invitableUsers.length === 0 ? (
                    <p className="ec-invite-empty">
                      Nenhum usuário disponível encontrado.
                    </p>
                  ) : (
                    <ul
                      className="ec-invite-candidate-list"
                      role="listbox"
                      aria-label="Usuários encontrados"
                    >
                      {invitableUsers.map((profile) => {
                        const isSelected = profile.id === selectedInviteUserId;
                        const handle = profile.username
                          ? `@${profile.username.replace(/^@/, "")}`
                          : "";
                        const displayName =
                          profile.name || handle || profile.id;

                        return (
                          <li key={profile.id}>
                            <button
                              type="button"
                              className={`ec-invite-candidate ${
                                isSelected ? "is-selected" : ""
                              }`}
                              onClick={() =>
                                setSelectedInviteUserId(
                                  isSelected ? "" : profile.id
                                )
                              }
                            >
                              <UserAvatar
                                photoURL={profile.photoURL}
                                name={displayName}
                                size={36}
                              />
                              <span className="ec-invite-candidate-info">
                                <strong>{displayName}</strong>
                                <small>
                                  {[handle, profile.email]
                                    .filter(Boolean)
                                    .join(" · ") || "Membro da plataforma"}
                                </small>
                              </span>
                              <span className="ec-invite-check">
                                {isSelected ? "Selecionado" : "Escolher"}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                {selectedProfile && (
                  <p className="ec-invite-selected-hint">
                    Convidando:{" "}
                    <strong>
                      {selectedProfile.name ||
                        (selectedProfile.username
                          ? `@${selectedProfile.username.replace(/^@/, "")}`
                          : selectedProfile.id)}
                    </strong>
                  </p>
                )}

                <div className="cycle-form-actions">
                  <button
                    type="submit"
                    disabled={saving || !selectedInviteUserId}
                  >
                    {saving ? "Enviando..." : "Enviar convite"}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}

        {activeTab === "reports" && (
          <section className="cycle-management">
            {reports.length === 0 ? (
              <p className="posts-empty">
                Nenhuma denúncia registrada neste clube.
              </p>
            ) : (
              <div className="ec-reports-list">
                {reports.map((report) => {
                  const statusValue = report.status || "pending";
                  const isClosed =
                    statusValue === "resolved" || statusValue === "dismissed";

                  const statusLabel =
                    statusValue === "resolved"
                      ? "Resolvida"
                      : statusValue === "dismissed"
                      ? "Dispensada"
                      : "Pendente";

                  const previewText =
                    report.targetPreview ||
                    report.contentPreview ||
                    report.postContent ||
                    "";

                  const reportedAuthorId =
                    report.targetAuthorId ||
                    report.authorId ||
                    report.userId ||
                    "";
                  const reportedMember = reportedAuthorId
                    ? members.find((m) => m.userId === reportedAuthorId) || null
                    : null;
                  const canExpelReportedAuthor = Boolean(
                    reportedMember &&
                      reportedMember.userId !== club.creatorId &&
                      reportedMember.userId !== user?.uid
                  );

                  return (
                    <article
                      className={`ec-report-card is-${statusValue}`}
                      key={report.id}
                    >
                      <div className="ec-report-card-top">
                        <div className="ec-report-card-meta">
                          <div className="ec-report-badges">
                            <span className="editorial-pill">
                              {report.targetType === "comment"
                                ? "Comentário denunciado"
                                : "Publicação denunciada"}
                            </span>
                            <span
                              className={`ec-report-status-pill is-${statusValue}`}
                            >
                              {statusLabel}
                            </span>
                            <span className="ec-report-date">
                              Em {formatDate(report.createdAt)}
                            </span>
                          </div>

                          <h3 className="ec-report-reason-title">
                            Motivo: {report.reason || "Não especificado"}
                          </h3>

                          {report.details && (
                            <p className="ec-report-user-details">
                              <strong>Observação do denunciante:</strong>{" "}
                              {report.details}
                            </p>
                          )}
                        </div>

                        <div className="ec-report-card-actions">
                          {!isClosed ? (
                            <>
                              <button
                                type="button"
                                className="ec-btn-expel"
                                onClick={() => handleDeleteReported(report)}
                                disabled={saving}
                              >
                                Excluir conteúdo
                              </button>
                              <button
                                type="button"
                                className="cycle-edit-button"
                                onClick={() => handleDismissReport(report)}
                                disabled={saving}
                              >
                                Dispensar
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              className="ec-btn-expel"
                              onClick={() => handleDeleteReport(report)}
                              disabled={saving}
                            >
                              Excluir
                            </button>
                          )}

                          {canExpelReportedAuthor && (
                            <button
                              type="button"
                              className="ec-btn-expel"
                              onClick={() => handleExpelMember(reportedMember)}
                              disabled={saving}
                            >
                              Expulsar autor
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="ec-report-preview-box">
                        <div className="ec-report-preview-head">
                          <span className="ec-report-preview-label">
                            Conteúdo denunciado
                            {report.targetAuthorName
                              ? ` · por ${report.targetAuthorName}`
                              : ""}
                          </span>

                          {report.targetType === "post" && report.postId && (
                            <Link
                              to={`/clube/${clubId}/post/${report.postId}`}
                              className="ec-report-open-link"
                            >
                              Abrir publicação →
                            </Link>
                          )}
                        </div>

                        {report.targetTitle && (
                          <strong className="ec-report-preview-title">
                            {report.targetTitle}
                          </strong>
                        )}

                        <p className="ec-report-preview-text">
                          {previewText ||
                            "Prévia não disponível para esta denúncia."}
                        </p>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>

      {confirmModal && (
        <div
          className="ec-report-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget && !saving) {
              setConfirmModal(null);
            }
          }}
        >
          <section
            className="ec-report-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-modal-title"
          >
            <div className="ec-report-head">
              <div>
                <span className="ec-report-eyebrow">
                  {confirmModal.eyebrow || "CONFIRMAÇÃO"}
                </span>
                <h2 id="confirm-modal-title">{confirmModal.title}</h2>
              </div>
              <button
                type="button"
                className="ec-report-close"
                aria-label="Fechar modal"
                onClick={() => setConfirmModal(null)}
                disabled={saving}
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
                disabled={saving}
              >
                Cancelar
              </button>

              <button
                type="button"
                className="ec-report-btn-submit"
                onClick={() => confirmModal.onConfirm?.()}
                disabled={saving}
              >
                {saving ? "Processando..." : confirmModal.confirmLabel}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

export default ManageClub;