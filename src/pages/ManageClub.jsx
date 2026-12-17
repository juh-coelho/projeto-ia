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
  dismissClubReport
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
        const label = `${p.name || ""} ${p.username || ""} ${p.id}`.toLowerCase();
        return label.includes(q);
      });
  }, [allProfiles, memberIds, inviteQuery]);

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

  async function handleExpelMember(member) {
    if (
      !window.confirm(
        `Tem certeza de que deseja remover ${member.name} do clube?`
      )
    ) {
      return;
    }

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
    }
  }

  async function handleSendInvite(event) {
    event.preventDefault();
    if (!selectedInviteUserId) return;

    setSaving(true);
    setFeedback({ type: "", text: "" });

    try {
      await sendClubInvite(clubId, selectedInviteUserId);
      setSelectedInviteUserId("");
      setFeedback({
        type: "success",
        text: "Convite enviado com sucesso!"
      });
    } catch (error) {
      setFeedback({
        type: "error",
        text: error.message || "Não foi possível enviar o convite."
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteReported(report) {
    if (
      !window.confirm(
        "Excluir permanentemente este conteúdo denunciado e resolver a denúncia?"
      )
    ) {
      return;
    }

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
    }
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
                            className="cycle-edit-button"
                            onClick={() => handleToggleRole(member)}
                            disabled={saving}
                          >
                            {member.role === "admin"
                              ? "Tornar membro"
                              : "Tornar admin"}
                          </button>
                          <button
                            type="button"
                            className="cycle-delete-button"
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
                Convide usuários que ainda não participam do clube.
              </p>

              <form
                className="cycle-create-form"
                style={{ border: "none", padding: "12px 0 0" }}
                onSubmit={handleSendInvite}
              >
                <label htmlFor="invite-search">Buscar usuário</label>
                <input
                  id="invite-search"
                  type="text"
                  placeholder="Nome ou @usuário..."
                  value={inviteQuery}
                  onChange={(e) => setInviteQuery(e.target.value)}
                />

                <label htmlFor="invite-user-select">Selecionar pessoa</label>
                <select
                  id="invite-user-select"
                  value={selectedInviteUserId}
                  onChange={(e) => setSelectedInviteUserId(e.target.value)}
                >
                  <option value="">Escolha um usuário...</option>
                  {invitableUsers.map((profile) => (
                    <option key={profile.id} value={profile.id}>
                      {profile.username
                        ? `@${profile.username.replace(/^@/, "")}`
                        : profile.name || profile.id}
                    </option>
                  ))}
                </select>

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
              <div className="club-posts-list">
                {reports.map((report) => {
                  const isClosed =
                    report.status === "resolved" ||
                    report.status === "dismissed";

                  return (
                    <article className="club-post-card" key={report.id}>
                      <div className="post-card-top">
                        <div>
                          <span className="editorial-pill">
                            {report.targetType === "comment"
                              ? "Comentário denunciado"
                              : "Publicação denunciada"}
                          </span>
                          <h3 style={{ margin: "8px 0 4px" }}>
                            Motivo: {report.reason || "Não especificado"}
                          </h3>
                          <small style={{ color: "var(--ec-text-muted)" }}>
                            Status: {report.status || "pending"} · Em{" "}
                            {formatDate(report.createdAt)}
                          </small>
                        </div>

                        {!isClosed && (
                          <div className="cycle-admin-actions">
                            <button
                              type="button"
                              className="cycle-delete-button"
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
                          </div>
                        )}
                      </div>

                      {report.targetPreview && (
                        <p className="post-content" style={{ marginTop: 10 }}>
                          {report.targetPreview}
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}

export default ManageClub;