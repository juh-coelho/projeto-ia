import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useNotify } from "../context/NotifyContext";
import {
  fetchAdminDashboardOverview,
  fetchAllUsersAdmin,
  setUserPlatformRole,
  deleteUserAccountAdmin,
  fetchAllClubsAdmin,
  setClubStatusAdmin,
  deleteClubAdmin,
  fetchReportsAdmin,
  resolveReportAdmin,
  deleteReportAdmin,
  fetchContactMessagesAdmin,
  replyContactMessageAdmin,
  sendAdminNotification,
  fetchAdminNotifications,
  fetchAuditLogsAdmin,
  normalizeRoleLabel,
  formatStamp
} from "../services/adminService";
import "./AdminConsole.css";

const SECTION_META = {
  dashboard: [
    "Dashboard",
    "Visão geral de saúde, crescimento e moderação da plataforma EntreClubes."
  ],
  users: [
    "Gerenciamento de usuários",
    "Consulte contas, cargos, participações e aplique ações administrativas."
  ],
  clubs: [
    "Gerenciamento de clubes",
    "Supervisione clubes públicos e privados, membros, alertas e arquivamento."
  ],
  reports: [
    "Central de denúncias",
    "Analise denúncias de publicações, comentários, usuários e clubes com parecer."
  ],
  messages: [
    "Mensagens e contato",
    "Responda dúvidas e solicitações enviadas à plataforma em threads contínuas."
  ],
  notifications: [
    "Enviar notificações",
    "Dispare avisos segmentados ou gerais e acompanhe o histórico de envios."
  ],
  audit: [
    "Histórico administrativo",
    "Registro de auditoria de todas as ações executadas no console."
  ]
};

function roleBadgeClass(roleLabel) {
  if (roleLabel === "Admin Geral") return "adm-badge-geral";
  if (roleLabel === "Admin de clube") return "adm-badge-clube";
  return "adm-badge-comum";
}

function clubStatusBadge(status) {
  if (status === "Denunciado") return "adm-badge-danger";
  if (status === "Arquivado") return "adm-badge-warn";
  return "adm-badge-ok";
}

function AdminConsole({ user }) {
  const navigate = useNavigate();
  const notify = useNotify();
  const adminDisplayName = user?.displayName || user?.email || "Admin Geral";

  const [section, setSection] = useState("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [clubs, setClubs] = useState([]);
  const [reports, setReports] = useState([]);
  const [messages, setMessages] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  const [selectedUserId, setSelectedUserId] = useState(null);
  const [selectedClubId, setSelectedClubId] = useState(null);
  const [selectedReportId, setSelectedReportId] = useState(null);
  const [selectedMsgId, setSelectedMsgId] = useState(null);

  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState("Todos");
  const [userSort, setUserSort] = useState("recent");

  const [clubSearch, setClubSearch] = useState("");
  const [clubCatFilter, setClubCatFilter] = useState("Todas");
  const [clubVisFilter, setClubVisFilter] = useState("Todas");
  const [clubStatusFilter, setClubStatusFilter] = useState("Todas");

  const [reportStatusFilter, setReportStatusFilter] = useState("Pendentes");
  const [verdictInput, setVerdictInput] = useState("");

  const [msgStatusFilter, setMsgStatusFilter] = useState("Pendentes");
  const [replyInput, setReplyInput] = useState("");

  const [notifTargetType, setNotifTargetType] = useState("Todos os usuários");
  const [notifSpecificUserId, setNotifSpecificUserId] = useState("");
  const [notifTitle, setNotifTitle] = useState("");
  const [notifBody, setNotifBody] = useState("");

  const [confirmState, setConfirmState] = useState(null);
  const [dmTarget, setDmTarget] = useState(null);
  const [dmTitle, setDmTitle] = useState("");
  const [dmText, setDmText] = useState("");

  useEffect(() => {
    let active = true;

    async function loadAll() {
      setLoading(true);
      try {
        const [
          ovData,
          usersData,
          clubsData,
          reportsData,
          msgsData,
          notifsData,
          auditData
        ] = await Promise.all([
          fetchAdminDashboardOverview(),
          fetchAllUsersAdmin(),
          fetchAllClubsAdmin(),
          fetchReportsAdmin(),
          fetchContactMessagesAdmin(),
          fetchAdminNotifications(),
          fetchAuditLogsAdmin()
        ]);

        if (!active) return;

        setOverview(ovData);
        setUsers(usersData);
        setClubs(clubsData);
        setReports(reportsData);
        setMessages(msgsData);
        setNotifications(notifsData);
        setAuditLogs(auditData);

        setSelectedUserId(usersData[0]?.id || null);
        setSelectedClubId(clubsData[0]?.id || null);
        setSelectedReportId(reportsData[0]?.id || null);
        setSelectedMsgId(msgsData[0]?.id || null);
        setNotifSpecificUserId(usersData[0]?.id || "");
      } catch (error) {
        console.error("Erro ao carregar console administrativo:", error);
        if (active) {
          notify.error(
            error?.message || "Não foi possível carregar os dados do console."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadAll();
    return () => {
      active = false;
    };
  }, [notify]);

  const pendingReportsCount = useMemo(
    () => reports.filter((r) => r.status === "Pendentes").length,
    [reports]
  );

  const pendingMessagesCount = useMemo(
    () => messages.filter((m) => m.status === "Pendentes").length,
    [messages]
  );

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    const list = users.filter((u) => {
      const roleLabel = normalizeRoleLabel(u.role);
      const matchText =
        !q ||
        u.name.toLowerCase().includes(q) ||
        u.handle.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q);
      const matchRole =
        userRoleFilter === "Todos" || roleLabel === userRoleFilter;
      return matchText && matchRole;
    });

    if (userSort === "posts") {
      return [...list].sort((a, b) => b.posts - a.posts);
    }
    if (userSort === "name") {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    return list;
  }, [users, userSearch, userRoleFilter, userSort]);

  const selectedUser =
    users.find((u) => u.id === selectedUserId) || filteredUsers[0] || null;

  const filteredClubs = useMemo(() => {
    const q = clubSearch.trim().toLowerCase();
    return clubs.filter((c) => {
      const matchQ =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.creator.toLowerCase().includes(q);
      const matchCat =
        clubCatFilter === "Todas" || c.category === clubCatFilter;
      const matchVis =
        clubVisFilter === "Todas" || c.visibility === clubVisFilter;
      const matchSt =
        clubStatusFilter === "Todas" || c.status === clubStatusFilter;
      return matchQ && matchCat && matchVis && matchSt;
    });
  }, [clubs, clubSearch, clubCatFilter, clubVisFilter, clubStatusFilter]);

  const selectedClub =
    clubs.find((c) => c.id === selectedClubId) || filteredClubs[0] || null;

  const filteredReports = useMemo(
    () => reports.filter((r) => r.status === reportStatusFilter),
    [reports, reportStatusFilter]
  );

  const selectedReport =
    reports.find((r) => r.id === selectedReportId) || filteredReports[0] || null;

  useEffect(() => {
    setVerdictInput(selectedReport?.verdict || "");
  }, [selectedReport?.id, selectedReport?.verdict]);

  const filteredMessages = useMemo(
    () => messages.filter((m) => m.status === msgStatusFilter),
    [messages, msgStatusFilter]
  );

  const selectedMsg =
    messages.find((m) => m.id === selectedMsgId) || filteredMessages[0] || null;

  async function refreshAudit() {
    try {
      const logs = await fetchAuditLogsAdmin();
      setAuditLogs(logs);
    } catch (error) {
      console.error("Erro ao atualizar histórico de auditoria:", error);
    }
  }

  async function handleToggleUserRole(targetUser, promote) {
    const nextRole = promote ? "admingeral" : "usuario";
    try {
      await setUserPlatformRole(
        targetUser.id,
        nextRole,
        adminDisplayName,
        targetUser.name
      );
      setUsers((prev) =>
        prev.map((u) =>
          u.id === targetUser.id ? { ...u, role: nextRole } : u
        )
      );
      notify.success(
        promote
          ? `${targetUser.name} promovido a Admin Geral.`
          : `Cargo de Admin Geral removido de ${targetUser.name}.`
      );
      refreshAudit();
    } catch (error) {
      console.error("Erro ao alterar cargo do usuário:", error);
      notify.error(
        error?.message || "Não foi possível alterar o cargo do usuário."
      );
    }
  }

  function handleRequestDeleteUser(targetUser) {
    setConfirmState({
      title: `Excluir conta de ${targetUser.name}?`,
      desc: `Esta ação removerá a conta de ${targetUser.name} do EntreClubes e ficará registrada no histórico administrativo.`,
      onConfirm: async () => {
        try {
          await deleteUserAccountAdmin(
            targetUser.id,
            adminDisplayName,
            targetUser.name
          );
          setUsers((prev) => prev.filter((u) => u.id !== targetUser.id));
          setSelectedUserId(null);
          notify.success(`Conta de ${targetUser.name} excluída.`);
          refreshAudit();
        } catch (error) {
          console.error("Erro ao excluir conta:", error);
          notify.error(error?.message || "Não foi possível excluir a conta.");
        }
      }
    });
  }

  function openDirectMessageModal(targetUser) {
    setDmTarget(targetUser);
    setDmTitle(`Aviso para ${targetUser.name}`);
    setDmText("");
  }

  async function handleSendDm(e) {
    e.preventDefault();
    if (!dmTarget || !dmText.trim()) return;

    const finalTitle =
      dmTitle.trim() || `Aviso da administração para ${dmTarget.name}`;

    try {
      const created = await sendAdminNotification({
        title: finalTitle,
        target: `Usuário: ${dmTarget.name}`,
        targetType: "direct",
        targetUserId: dmTarget.id,
        targetUserName: dmTarget.name,
        body: dmText.trim(),
        adminName: adminDisplayName
      });

      setNotifications((prev) => [created, ...prev]);
      setDmTarget(null);
      setDmTitle("");
      setDmText("");
      notify.success(`Notificação enviada para ${dmTarget.name}.`);
      refreshAudit();
    } catch (error) {
      console.error("Erro ao enviar notificação direta:", error);
      notify.error(
        error?.message || "Não foi possível enviar a notificação direta."
      );
    }
  }

  async function handleToggleArchiveClub(targetClub) {
    const nextStatus =
      targetClub.status === "Arquivado" ? "Ativo" : "Arquivado";
    try {
      await setClubStatusAdmin(
        targetClub.id,
        nextStatus,
        adminDisplayName,
        targetClub.name
      );
      setClubs((prev) =>
        prev.map((c) =>
          c.id === targetClub.id ? { ...c, status: nextStatus } : c
        )
      );
      notify.success(`${targetClub.name} marcado como ${nextStatus}.`);
      refreshAudit();
    } catch (error) {
      console.error("Erro ao alterar status do clube:", error);
      notify.error(
        error?.message || "Não foi possível alterar a situação do clube."
      );
    }
  }

  function handleRequestDeleteClub(targetClub) {
    setConfirmState({
      title: `Excluir clube "${targetClub.name}"?`,
      desc: `A exclusão remove o clube (${targetClub.visibility}) e registra a ação no histórico administrativo.`,
      onConfirm: async () => {
        try {
          await deleteClubAdmin(
            targetClub.id,
            adminDisplayName,
            targetClub.name
          );
          setClubs((prev) => prev.filter((c) => c.id !== targetClub.id));
          setSelectedClubId(null);
          notify.success(`Clube "${targetClub.name}" excluído.`);
          refreshAudit();
        } catch (error) {
          console.error("Erro ao excluir clube:", error);
          notify.error(error?.message || "Não foi possível excluir o clube.");
        }
      }
    });
  }

  async function handleResolveReport(
    actionLabel,
    defaultVerdict,
    removeTarget = false
  ) {
    if (!selectedReport) return;
    const finalVerdict = verdictInput.trim() || defaultVerdict;

    try {
      await resolveReportAdmin({
        report: selectedReport,
        actionLabel,
        verdict: finalVerdict,
        adminName: adminDisplayName,
        removeTargetContent: removeTarget
      });

      setReports((prev) =>
        prev.map((r) =>
          r.id === selectedReport.id
            ? { ...r, status: "Resolvidas", verdict: finalVerdict }
            : r
        )
      );
      setReportStatusFilter("Resolvidas");
      notify.success(`Denúncia resolvida: ${actionLabel}.`);
      refreshAudit();
    } catch (error) {
      console.error("Erro ao resolver denúncia:", error);
      notify.error(error?.message || "Não foi possível resolver a denúncia.");
    }
  }

  function handleRequestDeleteReport(targetReport) {
    setConfirmState({
      title: "Excluir denúncia resolvida?",
      desc: `A denúncia referente a "${targetReport.targetTitle}" será removida permanentemente da lista. O registro permanecerá no histórico administrativo.`,
      onConfirm: async () => {
        try {
          await deleteReportAdmin({
            report: targetReport,
            adminName: adminDisplayName
          });
          setReports((prev) => prev.filter((r) => r.id !== targetReport.id));
          setSelectedReportId(null);
          notify.success("Denúncia resolvida excluída.");
          refreshAudit();
        } catch (error) {
          console.error("Erro ao excluir denúncia:", error);
          notify.error(
            error?.message || "Não foi possível excluir a denúncia."
          );
        }
      }
    });
  }

  async function handleReplyMessage(e) {
    e.preventDefault();
    if (!selectedMsg || !replyInput.trim()) return;
    const txt = replyInput.trim();

    try {
      const updatedThread = await replyContactMessageAdmin({
        message: selectedMsg,
        replyText: txt,
        adminName: adminDisplayName,
        nextStatus: "Respondidas"
      });

      setMessages((prev) =>
        prev.map((m) =>
          m.id === selectedMsg.id
            ? {
                ...m,
                thread: updatedThread,
                status: "Respondidas",
                updatedAt: formatStamp(new Date())
              }
            : m
        )
      );
      setReplyInput("");
      setMsgStatusFilter("Respondidas");
      notify.success(`Resposta enviada para ${selectedMsg.userName}.`);
      refreshAudit();
    } catch (error) {
      console.error("Erro ao responder mensagem:", error);
      notify.error(error?.message || "Não foi possível enviar a resposta.");
    }
  }

  async function handleArchiveMessage() {
    if (!selectedMsg) return;
    setMessages((prev) =>
      prev.map((m) =>
        m.id === selectedMsg.id
          ? { ...m, status: "Arquivadas", updatedAt: formatStamp(new Date()) }
          : m
      )
    );
    setMsgStatusFilter("Arquivadas");
    notify.info("Conversa arquivada.");
  }

  async function handleSendBroadcast(e) {
    e.preventDefault();
    if (!notifTitle.trim() || !notifBody.trim()) return;

    const targetUser =
      notifTargetType === "Usuário específico"
        ? users.find((u) => u.id === notifSpecificUserId)
        : null;

    const targetType = targetUser
      ? "direct"
      : notifTargetType === "Grupo: Admins de clube"
      ? "club_admins"
      : "all_users";

    const targetLabel = targetUser ? targetUser.name : notifTargetType;

    try {
      const created = await sendAdminNotification({
        title: notifTitle.trim(),
        target: targetLabel,
        targetType,
        targetUserId: targetUser?.id || null,
        targetUserName: targetUser?.name || null,
        body: notifBody.trim(),
        adminName: adminDisplayName
      });

      setNotifications((prev) => [created, ...prev]);
      setNotifTitle("");
      setNotifBody("");
      notify.success(
        targetUser
          ? `Notificação enviada para ${targetUser.name}.`
          : "Notificação enviada e registrada no histórico."
      );
      refreshAudit();
    } catch (error) {
      console.error("Erro ao publicar notificação:", error);
      notify.error(
        error?.message || "Não foi possível publicar a notificação."
      );
    }
  }

  const [pageTitle, pageSubtitle] = SECTION_META[section];

  return (
    <div className="ec-admin-root">
      <header className="adm-topbar">
        <div className="adm-topbar-left">
          <button
            type="button"
            className="adm-icon-btn"
            aria-label="Abrir menu lateral"
            onClick={() => setSidebarOpen((v) => !v)}
          >
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>
          <span className="ec-admin-serif" style={{ fontSize: "1.2rem", fontWeight: 600 }}>
            EntreClubes
          </span>
          <span className="adm-console-tag">Console da Plataforma</span>
        </div>

        <div className="adm-topbar-right">
          <div className="adm-identity">
            <span className="adm-dot" />
            <span>{adminDisplayName} · Admin Geral</span>
          </div>
        </div>
      </header>

      <div className="adm-shell">
        <aside className={`adm-sidebar ${sidebarOpen ? "is-open" : ""}`}>
          <div>
            <div className="adm-brand-box">
              <div className="adm-brand-title">
                <span>ENTRECLUBES ADMIN</span>
                <span className="adm-badge-geral">Admin Geral</span>
              </div>
              <div className="adm-brand-sub">
                Supervisão global · incl. clubes privados
              </div>
            </div>

            <nav className="adm-nav-list" aria-label="Navegação administrativa">
              {[
                { key: "dashboard", label: "Dashboard" },
                { key: "users", label: "Usuários" },
                { key: "clubs", label: "Clubes" },
                { key: "reports", label: "Denúncias", count: pendingReportsCount },
                { key: "messages", label: "Mensagens e contato", count: pendingMessagesCount },
                { key: "notifications", label: "Enviar notificações" },
                { key: "audit", label: "Histórico administrativo" }
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`adm-nav-btn ${section === item.key ? "is-active" : ""}`}
                  onClick={() => {
                    setSection(item.key);
                    setSidebarOpen(false);
                  }}
                >
                  <span className="adm-nav-btn-left">
                    <span>{item.label}</span>
                  </span>
                  {typeof item.count === "number" && (
                    <span className="adm-count-pill">{item.count}</span>
                  )}
                </button>
              ))}
            </nav>
          </div>

          <div className="adm-sidebar-footer">
            <button
              type="button"
              className="adm-back-btn"
              onClick={() => navigate("/")}
            >
              ← Voltar ao EntreClubes
            </button>
          </div>
        </aside>

        <main className="adm-main">
          <div className="adm-page-header">
            <div>
              <h1 className="adm-page-title">{pageTitle}</h1>
              <p className="adm-page-subtitle">{pageSubtitle}</p>
            </div>
            <span className="adm-badge adm-badge-geral">
              Console Clássico
            </span>
          </div>

          {loading ? (
            <div className="adm-card adm-card-pad">Carregando dados do console...</div>
          ) : (
            <>
              {section === "dashboard" && overview && (
                <>
                  <div className="adm-kpi-grid">
                    <div className="adm-kpi-card">
                      <span className="adm-kpi-label">Total de usuários</span>
                      <strong className="adm-kpi-value">{overview.totalUsers.toLocaleString("pt-BR")}</strong>
                      <span className="adm-kpi-meta">Contas cadastradas</span>
                    </div>
                    <div className="adm-kpi-card">
                      <span className="adm-kpi-label">Total de clubes</span>
                      <strong className="adm-kpi-value">{overview.totalClubs}</strong>
                      <span className="adm-kpi-meta">Supervisão global</span>
                    </div>
                    <div className="adm-kpi-card">
                      <span className="adm-kpi-label">Total de publicações</span>
                      <strong className="adm-kpi-value">{overview.totalPosts.toLocaleString("pt-BR")}</strong>
                      <span className="adm-kpi-meta">Coleção posts</span>
                    </div>
                    <div className="adm-kpi-card">
                      <span className="adm-kpi-label">Total de comentários</span>
                      <strong className="adm-kpi-value">{overview.totalComments.toLocaleString("pt-BR")}</strong>
                      <span className="adm-kpi-meta">Coleção comments</span>
                    </div>
                    <div className="adm-kpi-card">
                      <span className="adm-kpi-label">Usuários (últimos 7 dias)</span>
                      <strong className="adm-kpi-value">{overview.users7d}</strong>
                      <span className="adm-kpi-meta">Novos cadastros</span>
                    </div>
                    <div className="adm-kpi-card">
                      <span className="adm-kpi-label">Usuários (últimos 30 dias)</span>
                      <strong className="adm-kpi-value">{overview.users30d}</strong>
                      <span className="adm-kpi-meta">Crescimento mensal</span>
                    </div>
                    <div className="adm-kpi-card">
                      <span className="adm-kpi-label">Clubes recentes (30d)</span>
                      <strong className="adm-kpi-value">{overview.recentClubs30d}</strong>
                      <span className="adm-kpi-meta">Novas comunidades</span>
                    </div>
                    <div className="adm-kpi-card">
                      <span className="adm-kpi-label">Denúncias pendentes</span>
                      <strong className="adm-kpi-value">{pendingReportsCount}</strong>
                      <span className="adm-kpi-meta is-alert">Requer atenção</span>
                    </div>
                    <div className="adm-kpi-card">
                      <span className="adm-kpi-label">Mensagens aguardando</span>
                      <strong className="adm-kpi-value">{pendingMessagesCount}</strong>
                      <span className="adm-kpi-meta is-alert">Caixa de contato</span>
                    </div>
                  </div>

                  <div className="adm-charts-grid">
                    <div className="adm-card adm-card-pad">
                      <h3 className="adm-chart-title">Distribuição por categoria</h3>
                      <p className="adm-chart-sub">Proporção de clubes por tema</p>
                      <div className="adm-list-stack">
                        {Object.entries(overview.categories).length === 0 ? (
                          <p style={{ fontSize: "0.82rem", color: "var(--adm-text-muted)" }}>
                            Sem dados de categorias ainda.
                          </p>
                        ) : (
                          Object.entries(overview.categories).map(([cat, value]) => (
                            <div key={cat}>
                              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.8rem", marginBottom: 4 }}>
                                <span>{cat}</span>
                                <strong>{value}%</strong>
                              </div>
                              <div style={{ height: 7, borderRadius: 999, background: "var(--adm-surface-soft)", overflow: "hidden" }}>
                                <div style={{ width: `${Math.min(100, Number(value))}%`, height: "100%", background: "var(--adm-primary)", borderRadius: 999 }} />
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="adm-card adm-card-pad">
                      <h3 className="adm-chart-title">Atividade administrativa recente</h3>
                      <p className="adm-chart-sub">Últimas ações registradas no console</p>
                      <div className="adm-list-stack">
                        {auditLogs.length === 0 ? (
                          <p style={{ fontSize: "0.82rem", color: "var(--adm-text-muted)" }}>
                            Nenhuma ação administrativa registrada ainda.
                          </p>
                        ) : (
                          auditLogs.slice(0, 5).map((log) => (
                            <div key={log.id} style={{ paddingBottom: 8, borderBottom: "1px solid var(--adm-border)", fontSize: "0.82rem" }}>
                              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                                <strong>{log.action}</strong>
                                <span style={{ color: "var(--adm-text-subtle)", fontSize: "0.72rem" }}>{log.date}</span>
                              </div>
                              <div style={{ color: "var(--adm-text-muted)", fontSize: "0.76rem" }}>
                                Alvo: {log.target} · {log.details}
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </>
              )}

              {section === "users" && (
                <>
                  <div className="adm-toolbar">
                    <div className="adm-toolbar-left">
                      <div className="adm-search-box">
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <circle cx="11" cy="11" r="8" />
                          <line x1="21" y1="21" x2="16.65" y2="16.65" />
                        </svg>
                        <input
                          type="search"
                          value={userSearch}
                          onChange={(e) => setUserSearch(e.target.value)}
                          placeholder="Buscar nome ou e-mail..."
                        />
                      </div>
                      <select className="adm-select" value={userRoleFilter} onChange={(e) => setUserRoleFilter(e.target.value)}>
                        {["Todos", "Usuário comum", "Admin de clube", "Admin Geral"].map((r) => (
                          <option key={r} value={r}>Cargo: {r}</option>
                        ))}
                      </select>
                      <select className="adm-select" value={userSort} onChange={(e) => setUserSort(e.target.value)}>
                        <option value="recent">Ordenar: Mais recentes</option>
                        <option value="posts">Ordenar: Mais publicações</option>
                        <option value="name">Ordenar: A–Z</option>
                      </select>
                    </div>
                  </div>

                  <div className="adm-split">
                    <div className="adm-card adm-table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Usuário</th>
                            <th>Cargo</th>
                            <th>Publicações</th>
                            <th>Cadastro</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredUsers.map((u) => {
                            const roleLabel = normalizeRoleLabel(u.role);
                            return (
                              <tr
                                key={u.id}
                                className={`adm-clickable-row ${selectedUser?.id === u.id ? "is-selected" : ""}`}
                                onClick={() => setSelectedUserId(u.id)}
                              >
                                <td>
                                  <strong>{u.name}</strong>
                                  <div style={{ fontSize: "0.75rem", color: "var(--adm-text-subtle)" }}>{u.email}</div>
                                </td>
                                <td><span className={`adm-badge ${roleBadgeClass(roleLabel)}`}>{roleLabel}</span></td>
                                <td>{u.posts}</td>
                                <td style={{ color: "var(--adm-text-muted)" }}>{u.joined}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {selectedUser ? (
                      <div className="adm-inspector">
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                          <div>
                            <h3 style={{ margin: 0, fontSize: "1.25rem" }}>{selectedUser.name}</h3>
                            <div style={{ fontSize: "0.8rem", color: "var(--adm-text-muted)" }}>
                              {selectedUser.email}
                            </div>
                          </div>
                          <span className={`adm-badge ${roleBadgeClass(normalizeRoleLabel(selectedUser.role))}`}>
                            {normalizeRoleLabel(selectedUser.role)}
                          </span>
                        </div>
                        <div className="adm-detail-block">
                          <div className="adm-detail-row"><span>Cadastro</span><strong>{selectedUser.joined}</strong></div>
                          <div className="adm-detail-row"><span>Publicações</span><strong>{selectedUser.posts}</strong></div>
                          <div className="adm-detail-row"><span>Comentários</span><strong>{selectedUser.comments}</strong></div>
                          <div className="adm-detail-row"><span>Clubes</span><strong>{selectedUser.clubs?.join(", ") || "Nenhum"}</strong></div>
                        </div>
                        <div className="adm-action-stack">
                          <button type="button" className="adm-btn adm-btn-sm adm-btn-primary" onClick={() => openDirectMessageModal(selectedUser)}>
                            Enviar notificação direta
                          </button>
                          {normalizeRoleLabel(selectedUser.role) !== "Admin Geral" ? (
                            <button type="button" className="adm-btn adm-btn-sm adm-btn-outline" onClick={() => handleToggleUserRole(selectedUser, true)}>
                              Promover a Admin Geral
                            </button>
                          ) : (
                            <button type="button" className="adm-btn adm-btn-sm adm-btn-outline" onClick={() => handleToggleUserRole(selectedUser, false)}>
                              Remover Admin Geral
                            </button>
                          )}
                          <button type="button" className="adm-btn adm-btn-sm adm-btn-danger" onClick={() => handleRequestDeleteUser(selectedUser)}>
                            Excluir conta
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="adm-inspector">Nenhum usuário selecionado.</div>
                    )}
                  </div>
                </>
              )}

              {section === "clubs" && (
                <>
                  <div className="adm-toolbar">
                    <div className="adm-toolbar-left">
                      <div className="adm-search-box">
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <circle cx="11" cy="11" r="8" />
                          <line x1="21" y1="21" x2="16.65" y2="16.65" />
                        </svg>
                        <input
                          type="search"
                          value={clubSearch}
                          onChange={(e) => setClubSearch(e.target.value)}
                          placeholder="Buscar clube ou criador..."
                        />
                      </div>
                      <select className="adm-select" value={clubCatFilter} onChange={(e) => setClubCatFilter(e.target.value)}>
                        {["Todas", "Livros", "Jogos", "Filmes", "Séries", "Música"].map((x) => (
                          <option key={x} value={x}>Tema: {x}</option>
                        ))}
                      </select>
                      <select className="adm-select" value={clubVisFilter} onChange={(e) => setClubVisFilter(e.target.value)}>
                        {["Todas", "Público", "Privado"].map((x) => (
                          <option key={x} value={x}>Visibilidade: {x}</option>
                        ))}
                      </select>
                      <select className="adm-select" value={clubStatusFilter} onChange={(e) => setClubStatusFilter(e.target.value)}>
                        {["Todas", "Ativo", "Arquivado", "Denunciado"].map((x) => (
                          <option key={x} value={x}>Situação: {x}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="adm-split">
                    <div className="adm-card adm-table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Clube</th>
                            <th>Categoria</th>
                            <th>Visibilidade</th>
                            <th>Membros</th>
                            <th>Situação</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredClubs.map((c) => (
                            <tr
                              key={c.id}
                              className={`adm-clickable-row ${selectedClub?.id === c.id ? "is-selected" : ""}`}
                              onClick={() => setSelectedClubId(c.id)}
                            >
                              <td>
                                <strong>{c.name}</strong>
                                <div style={{ fontSize: "0.74rem", color: "var(--adm-text-subtle)" }}>{c.creator}</div>
                              </td>
                              <td>{c.category}</td>
                              <td>{c.visibility}</td>
                              <td>{c.membersCount}</td>
                              <td><span className={`adm-badge ${clubStatusBadge(c.status)}`}>{c.status}</span></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {selectedClub ? (
                      <div className="adm-inspector">
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                          <div>
                            <h3 style={{ margin: 0, fontSize: "1.25rem" }}>{selectedClub.name}</h3>
                            <div style={{ fontSize: "0.78rem", color: "var(--adm-text-muted)" }}>
                              {selectedClub.category} · {selectedClub.visibility}
                            </div>
                          </div>
                          <span className={`adm-badge ${clubStatusBadge(selectedClub.status)}`}>{selectedClub.status}</span>
                        </div>
                        <div className="adm-detail-block">
                          <div className="adm-detail-row"><span>Criador</span><strong>{selectedClub.creator}</strong></div>
                          <div className="adm-detail-row"><span>Admins</span><strong>{selectedClub.admins?.join(", ") || "—"}</strong></div>
                          <div className="adm-detail-row"><span>Membros</span><strong>{selectedClub.membersCount}</strong></div>
                          <div className="adm-detail-row"><span>Posts / Comentários</span><strong>{selectedClub.postsCount} / {selectedClub.commentsCount}</strong></div>
                          <div className="adm-detail-row"><span>Alertas ativos</span><strong>{selectedClub.alerts}</strong></div>
                        </div>
                        <div className="adm-action-stack">
                          <button type="button" className="adm-btn adm-btn-sm adm-btn-outline" onClick={() => handleToggleArchiveClub(selectedClub)}>
                            {selectedClub.status === "Arquivado" ? "Reativar clube" : "Arquivar clube"}
                          </button>
                          <button type="button" className="adm-btn adm-btn-sm adm-btn-outline" onClick={() => setSection("reports")}>
                            Ver denúncias
                          </button>
                          <button type="button" className="adm-btn adm-btn-sm adm-btn-danger" onClick={() => handleRequestDeleteClub(selectedClub)}>
                            Excluir clube
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="adm-inspector">Nenhum clube selecionado.</div>
                    )}
                  </div>
                </>
              )}

              {section === "reports" && (
                <>
                  <div className="adm-toolbar">
                    <div className="adm-pill-tabs">
                      {["Pendentes", "Em análise", "Resolvidas"].map((st) => (
                        <button
                          key={st}
                          type="button"
                          className={`adm-pill-tab ${reportStatusFilter === st ? "is-active" : ""}`}
                          onClick={() => setReportStatusFilter(st)}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="adm-split">
                    <div className="adm-list-stack">
                      {filteredReports.length === 0 ? (
                        <div className="adm-card adm-card-pad" style={{ fontSize: "0.84rem", color: "var(--adm-text-muted)" }}>
                          Nenhuma denúncia em {reportStatusFilter.toLowerCase()}.
                        </div>
                      ) : (
                        filteredReports.map((r) => (
                          <div
                            key={r.id}
                            className={`adm-card adm-card-pad adm-clickable-row ${selectedReport?.id === r.id ? "is-selected" : ""}`}
                            onClick={() => setSelectedReportId(r.id)}
                          >
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                              <div>
                                <span className="adm-badge adm-badge-clube">{r.targetType}</span>
                                <strong style={{ marginLeft: 8 }}>{r.targetTitle}</strong>
                              </div>
                              <span style={{ fontSize: "0.74rem", color: "var(--adm-text-subtle)" }}>{r.date}</span>
                            </div>
                            <div style={{ fontSize: "0.8rem", color: "var(--adm-text-muted)", marginTop: 6 }}>
                              Motivo: <strong>{r.reason}</strong> · Denunciado por {r.reporter} em <em>{r.clubName}</em>
                            </div>
                            {r.verdict && (
                              <div style={{ fontSize: "0.76rem", color: "var(--adm-primary)", marginTop: 6 }}>
                                Parecer: {r.verdict}
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </div>

                    {selectedReport ? (
                      <div className="adm-inspector">
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                          <div>
                            <span className="adm-badge adm-badge-clube" style={{ marginBottom: 4 }}>{selectedReport.targetType}</span>
                            <h3 style={{ margin: 0, fontSize: "1.2rem" }}>{selectedReport.targetTitle}</h3>
                          </div>
                          <span className={`adm-badge ${selectedReport.status === "Resolvidas" ? "adm-badge-ok" : "adm-badge-warn"}`}>
                            {selectedReport.status}
                          </span>
                        </div>
                        <div className="adm-detail-block">
                          <div className="adm-detail-row"><span>Motivo</span><strong>{selectedReport.reason}</strong></div>
                          <div className="adm-detail-row"><span>Denunciante</span><strong>{selectedReport.reporter}</strong></div>
                          <div className="adm-detail-row"><span>Alvo / Autor</span><strong>{selectedReport.targetAuthor}</strong></div>
                          <div className="adm-detail-row"><span>Clube</span><strong>{selectedReport.clubName}</strong></div>
                          <div className="adm-detail-row"><span>Data/hora</span><strong>{selectedReport.date}</strong></div>
                          <p style={{ marginTop: 8, color: "var(--adm-text-muted)" }}>
                            {selectedReport.description || "Sem observações adicionais do denunciante."}
                          </p>
                          {selectedReport.snippet && (
                            <div className="adm-quote-preview">
                              <strong>Conteúdo denunciado:</strong> “{selectedReport.snippet}”
                            </div>
                          )}
                          {selectedReport.clubDescription && (
                            <div style={{ fontSize: "0.78rem", color: "var(--adm-text-subtle)", marginTop: 6 }}>
                              Descrição do clube: {selectedReport.clubDescription}
                            </div>
                          )}
                        </div>

                        <div className="adm-field" style={{ marginTop: 12 }}>
                          <label htmlFor="adm-verdict">Parecer / resultado da análise</label>
                          <input
                            id="adm-verdict"
                            type="text"
                            value={verdictInput}
                            onChange={(e) => setVerdictInput(e.target.value)}
                            placeholder="Ex.: Conteúdo removido e autor avisado..."
                          />
                        </div>

                        <div className="adm-action-stack">
                          <button
                            type="button"
                            className="adm-btn adm-btn-sm adm-btn-danger"
                            onClick={() => handleResolveReport("Excluiu conteúdo denunciado", "Conteúdo removido por violar regras.", true)}
                          >
                            Excluir conteúdo
                          </button>
                          <button
                            type="button"
                            className="adm-btn adm-btn-sm adm-btn-accent"
                            onClick={() => handleResolveReport("Aplicou medida à conta/clube", `Medida aplicada ao alvo ${selectedReport.targetAuthor}.`)}
                          >
                            Aplicar medida
                          </button>
                          <button
                            type="button"
                            className="adm-btn adm-btn-sm adm-btn-primary"
                            onClick={() => handleResolveReport("Resolveu denúncia sem violação", "Analisado sem infração às diretrizes.")}
                          >
                            Resolver sem violação
                          </button>
                          {selectedReport.status === "Resolvidas" && (
                            <button
                              type="button"
                              className="adm-btn adm-btn-sm adm-btn-outline"
                              onClick={() => handleRequestDeleteReport(selectedReport)}
                            >
                              Excluir denúncia
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="adm-inspector">Nenhuma denúncia nesta etapa.</div>
                    )}
                  </div>
                </>
              )}

              {section === "messages" && (
                <>
                  <div className="adm-toolbar">
                    <div className="adm-pill-tabs">
                      {["Pendentes", "Respondidas", "Arquivadas"].map((st) => (
                        <button
                          key={st}
                          type="button"
                          className={`adm-pill-tab ${msgStatusFilter === st ? "is-active" : ""}`}
                          onClick={() => setMsgStatusFilter(st)}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="adm-split">
                    <div className="adm-list-stack">
                      {filteredMessages.length === 0 ? (
                        <div className="adm-card adm-card-pad" style={{ fontSize: "0.84rem", color: "var(--adm-text-muted)" }}>
                          Nenhuma mensagem em {msgStatusFilter.toLowerCase()}.
                        </div>
                      ) : (
                        filteredMessages.map((m) => (
                          <div
                            key={m.id}
                            className={`adm-card adm-card-pad adm-clickable-row ${selectedMsg?.id === m.id ? "is-selected" : ""}`}
                            onClick={() => setSelectedMsgId(m.id)}
                          >
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                              <strong>{m.topic}</strong>
                              <span className={`adm-badge ${m.status === "Pendentes" ? "adm-badge-warn" : "adm-badge-ok"}`}>{m.status}</span>
                            </div>
                            <div style={{ fontSize: "0.78rem", color: "var(--adm-text-muted)", marginTop: 4 }}>
                              {m.userName} · Atualizado {m.updatedAt}
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    {selectedMsg ? (
                      <div className="adm-inspector">
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                          <div>
                            <h3 style={{ margin: 0, fontSize: "1.2rem" }}>{selectedMsg.topic}</h3>
                            <div style={{ fontSize: "0.78rem", color: "var(--adm-text-muted)" }}>
                              {selectedMsg.userName}
                            </div>
                          </div>
                          <button type="button" className="adm-btn adm-btn-sm adm-btn-outline" onClick={handleArchiveMessage}>
                            Arquivar
                          </button>
                        </div>

                        <div className="adm-thread-box">
                          {(selectedMsg.thread || []).map((item, idx) => (
                            <div
                              key={idx}
                              className={`adm-msg-bubble ${item.sender === "admin" ? "adm-msg-admin" : "adm-msg-user"}`}
                            >
                              <div className="adm-msg-meta">{item.author} · {item.time}</div>
                              <div>{item.text}</div>
                            </div>
                          ))}
                        </div>

                        <form onSubmit={handleReplyMessage} style={{ marginTop: 12 }}>
                          <div className="adm-field">
                            <label htmlFor="adm-reply-input">Responder como Administrador Geral</label>
                            <textarea
                              id="adm-reply-input"
                              required
                              value={replyInput}
                              onChange={(e) => setReplyInput(e.target.value)}
                              placeholder={`Escreva sua resposta para ${selectedMsg.userName}...`}
                            />
                          </div>
                          <button type="submit" className="adm-btn adm-btn-sm adm-btn-primary">
                            Enviar resposta
                          </button>
                        </form>
                      </div>
                    ) : (
                      <div className="adm-inspector">Nenhuma mensagem nesta categoria.</div>
                    )}
                  </div>
                </>
              )}

              {section === "notifications" && (
                <div className="adm-split">
                  <div className="adm-card adm-card-pad">
                    <h3 style={{ margin: "0 0 12px", fontSize: "1.25rem" }}>Novo comunicado administrativo</h3>
                    <form onSubmit={handleSendBroadcast}>
                      <div className="adm-field">
                        <label htmlFor="adm-notif-target">Destino</label>
                        <select
                          id="adm-notif-target"
                          value={notifTargetType}
                          onChange={(e) => setNotifTargetType(e.target.value)}
                        >
                          <option value="Todos os usuários">Todos os usuários</option>
                          <option value="Grupo: Admins de clube">Grupo: Admins de clube</option>
                          <option value="Usuário específico">Usuário específico</option>
                        </select>
                      </div>

                      {notifTargetType === "Usuário específico" && (
                        <div className="adm-field">
                          <label htmlFor="adm-notif-user">Selecionar usuário</label>
                          <select
                            id="adm-notif-user"
                            value={notifSpecificUserId}
                            onChange={(e) => setNotifSpecificUserId(e.target.value)}
                          >
                            {users.map((u) => (
                              <option key={u.id} value={u.id}>{u.name}</option>
                            ))}
                          </select>
                        </div>
                      )}

                      <div className="adm-field">
                        <label htmlFor="adm-notif-title">Título do comunicado</label>
                        <input
                          id="adm-notif-title"
                          type="text"
                          required
                          value={notifTitle}
                          onChange={(e) => setNotifTitle(e.target.value)}
                          placeholder="Ex.: Atualização nas diretrizes de spoilers"
                        />
                      </div>

                      <div className="adm-field">
                        <label htmlFor="adm-notif-body">Mensagem</label>
                        <textarea
                          id="adm-notif-body"
                          required
                          value={notifBody}
                          onChange={(e) => setNotifBody(e.target.value)}
                          placeholder="Escreva o aviso que aparecerá para os destinatários..."
                        />
                      </div>

                      <button type="submit" className="adm-btn adm-btn-primary">
                        Publicar notificação
                      </button>
                    </form>
                  </div>

                  <div className="adm-card adm-card-pad">
                    <h3 style={{ margin: "0 0 12px", fontSize: "1.25rem" }}>
                      Notificações enviadas ({notifications.length})
                    </h3>
                    <div className="adm-list-stack">
                      {notifications.length === 0 ? (
                        <p style={{ fontSize: "0.82rem", color: "var(--adm-text-muted)" }}>
                          Nenhum comunicado enviado ainda.
                        </p>
                      ) : (
                        notifications.map((n) => (
                          <div
                            key={n.id}
                            style={{
                              padding: 12,
                              borderRadius: 12,
                              background: "var(--adm-bg)",
                              border: "1px solid var(--adm-border)"
                            }}
                          >
                            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                              <strong>{n.title}</strong>
                              <span style={{ fontSize: "0.72rem", color: "var(--adm-text-subtle)" }}>{n.date}</span>
                            </div>
                            <div style={{ fontSize: "0.74rem", color: "var(--adm-primary)", fontWeight: 600, marginTop: 3 }}>
                              Destino: {n.target}
                            </div>
                            <p style={{ fontSize: "0.82rem", color: "var(--adm-text-muted)", margin: "6px 0 0" }}>
                              {n.body}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}

              {section === "audit" && (
                <div className="adm-card adm-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Data / Hora</th>
                        <th>Administrador</th>
                        <th>Ação realizada</th>
                        <th>Alvo afetado</th>
                        <th>Detalhes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {auditLogs.length === 0 ? (
                        <tr>
                          <td colSpan="5" style={{ color: "var(--adm-text-muted)" }}>
                            Nenhuma ação registrada no histórico administrativo ainda.
                          </td>
                        </tr>
                      ) : (
                        auditLogs.map((a) => (
                          <tr key={a.id}>
                            <td style={{ whiteSpace: "nowrap", color: "var(--adm-text-subtle)", fontSize: "0.78rem" }}>{a.date}</td>
                            <td><strong>{a.admin}</strong></td>
                            <td><span className="adm-badge adm-badge-geral">{a.action}</span></td>
                            <td>{a.target}</td>
                            <td style={{ color: "var(--adm-text-muted)" }}>{a.details}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {confirmState && (
        <div className="adm-modal-backdrop" role="dialog" aria-modal="true">
          <div className="adm-modal-card">
            <h3>{confirmState.title}</h3>
            <p>{confirmState.desc}</p>
            <div className="adm-action-stack" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="adm-btn adm-btn-outline" onClick={() => setConfirmState(null)}>
                Cancelar
              </button>
              <button
                type="button"
                className="adm-btn adm-btn-danger"
                onClick={async () => {
                  await confirmState.onConfirm();
                  setConfirmState(null);
                }}
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}

      {dmTarget && (
        <div className="adm-modal-backdrop" role="dialog" aria-modal="true">
          <div className="adm-modal-card">
            <h3>Notificação direta para {dmTarget.name}</h3>
            <p>Destino: {dmTarget.name} ({dmTarget.email})</p>
            <form onSubmit={handleSendDm}>
              <div className="adm-field">
                <label htmlFor="adm-dm-title">Título do aviso</label>
                <input
                  id="adm-dm-title"
                  type="text"
                  required
                  value={dmTitle}
                  onChange={(e) => setDmTitle(e.target.value)}
                  placeholder={`Aviso para ${dmTarget.name}`}
                />
              </div>
              <div className="adm-field">
                <label htmlFor="adm-dm-input">Mensagem</label>
                <textarea
                  id="adm-dm-input"
                  required
                  value={dmText}
                  onChange={(e) => setDmText(e.target.value)}
                  placeholder={`Escreva o aviso para ${dmTarget.name}...`}
                />
              </div>
              <div className="adm-action-stack" style={{ justifyContent: "flex-end" }}>
                <button type="button" className="adm-btn adm-btn-outline" onClick={() => { setDmTarget(null); setDmTitle(""); setDmText(""); }}>
                  Cancelar
                </button>
                <button type="submit" className="adm-btn adm-btn-primary">
                  Enviar aviso
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminConsole;