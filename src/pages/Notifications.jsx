import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  NOTIFICATION_CATEGORIES,
  isClubInviteNotification,
  subscribeUserNotifications,
  markNotificationAsRead,
  markNotificationsAsRead,
  deleteNotification,
  deleteNotifications,
  acceptClubInviteNotification,
  declineClubInviteNotification
} from "../services/notificationService";
import "./Notifications.css";

function toDateObj(timestamp) {
  if (!timestamp) return null;
  if (typeof timestamp.toDate === "function") return timestamp.toDate();
  if (timestamp instanceof Date) return timestamp;
  const parsed = new Date(timestamp);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatFullDateTime(timestamp) {
  const date = toDateObj(timestamp);
  if (!date) return "Agora mesmo";
  return date.toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short"
  });
}

function resolveNotificationLink(item) {
  if (item.clubId && item.postId) {
    return `/clube/${item.clubId}/post/${item.postId}`;
  }
  if (item.link) {
    return item.link.replace("/publicacao/", "/post/");
  }
  if (item.postUrl) {
    return item.postUrl.replace("/publicacao/", "/post/");
  }
  if (item.clubId) {
    return `/clube/${item.clubId}`;
  }
  return "";
}

function isSharedPostNotification(item) {
  return (
    item?.type === "shared_post" ||
    item?.category === "shared_post" ||
    (!isClubInviteNotification(item) && Boolean(item?.clubId && item?.postId))
  );
}

function Notifications({ user }) {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all"); // all | unread | read
  const [sortOrder, setSortOrder] = useState("newest"); // newest | oldest
  const [selectedIds, setSelectedIds] = useState([]);
  const [activeNotificationId, setActiveNotificationId] = useState(null);
  const [respondedInvites, setRespondedInvites] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });
  const [confirmModal, setConfirmModal] = useState(null);

  useEffect(() => {
    if (!user?.uid) {
      setNotifications([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubscribe = subscribeUserNotifications(
      user.uid,
      (items) => {
        setNotifications(items);
        setLoading(false);
      },
      () => setLoading(false)
    );

    return () => unsubscribe();
  }, [user?.uid]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const visibleNotifications = useMemo(() => {
    const filtered = notifications.filter((n) => {
      if (filter === "unread") return !n.isRead;
      if (filter === "read") return Boolean(n.isRead);
      return true;
    });

    return [...filtered].sort((a, b) => {
      const timeA = toDateObj(a.createdAt)?.getTime() || 0;
      const timeB = toDateObj(b.createdAt)?.getTime() || 0;
      return sortOrder === "oldest" ? timeA - timeB : timeB - timeA;
    });
  }, [notifications, filter, sortOrder]);

  useEffect(() => {
    const visibleSet = new Set(visibleNotifications.map((n) => n.id));
    setSelectedIds((prev) => prev.filter((id) => visibleSet.has(id)));
  }, [visibleNotifications]);

  const activeNotification = useMemo(
    () => notifications.find((n) => n.id === activeNotificationId) || null,
    [notifications, activeNotificationId]
  );

  const allVisibleSelected =
    visibleNotifications.length > 0 &&
    visibleNotifications.every((n) => selectedIds.includes(n.id));

  function toggleSelectOne(id) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function handleToggleSelectAll() {
    if (allVisibleSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(visibleNotifications.map((n) => n.id));
    }
  }

  async function markSingleReadSafely(item) {
    if (!item?.id || item.isRead) return;
    try {
      await markNotificationAsRead(item.id);
    } catch (error) {
      console.error("Erro ao marcar notificação como lida:", error);
    }
  }

  async function handleOpenNotification(item) {
    setFeedback({ type: "", text: "" });
    setActiveNotificationId(item.id);
    await markSingleReadSafely(item);
  }

  function handleDeleteSingleFromDetail(id) {
    setConfirmModal({
      title: "Excluir notificação",
      description:
        "Tem certeza de que deseja excluir esta notificação? Esta ação não pode ser desfeita.",
      confirmLabel: "Excluir notificação",
      onConfirm: async () => {
        setBulkBusy(true);
        try {
          await deleteNotification(id);
          setActiveNotificationId(null);
          setConfirmModal(null);
          setFeedback({ type: "success", text: "Notificação excluída." });
        } catch (error) {
          console.error("Erro ao excluir notificação:", error);
          setConfirmModal(null);
          setFeedback({
            type: "error",
            text: "Não foi possível excluir a notificação."
          });
        } finally {
          setBulkBusy(false);
        }
      }
    });
  }

  async function handleAcceptInvite(event, item) {
    event.stopPropagation();
    setBusyId(item.id);
    setFeedback({ type: "", text: "" });
    try {
      await acceptClubInviteNotification(item, user);
      setRespondedInvites((prev) => ({ ...prev, [item.id]: "accepted" }));
      setFeedback({
        type: "success",
        text: `Convite aceito. Agora você é membro do clube ${
          item.clubName ? `"${item.clubName}"` : ""
        }.`
      });
    } catch (error) {
      console.error("Erro ao aceitar convite:", error);
      setFeedback({
        type: "error",
        text:
          error?.message ||
          "Não foi possível aceitar o convite. Verifique as permissões no Firestore."
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeclineInvite(event, item) {
    event.stopPropagation();
    setBusyId(item.id);
    setFeedback({ type: "", text: "" });
    try {
      await declineClubInviteNotification(item);
      setRespondedInvites((prev) => ({ ...prev, [item.id]: "declined" }));
      setFeedback({ type: "success", text: "Convite recusado." });
    } catch (error) {
      console.error("Erro ao recusar convite:", error);
      setFeedback({
        type: "error",
        text: error?.message || "Não foi possível recusar o convite agora."
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleBulkMarkRead() {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    setFeedback({ type: "", text: "" });
    try {
      await markNotificationsAsRead(selectedIds);
      setSelectedIds([]);
      setFeedback({
        type: "success",
        text: "Notificações selecionadas marcadas como lidas."
      });
    } catch {
      setFeedback({
        type: "error",
        text: "Erro ao marcar selecionadas como lidas."
      });
    } finally {
      setBulkBusy(false);
    }
  }

  function handleBulkDelete() {
    if (selectedIds.length === 0) return;
    const count = selectedIds.length;
    setConfirmModal({
      title: "Excluir notificações selecionadas",
      description: `Excluir ${count} ${
        count === 1 ? "notificação selecionada" : "notificações selecionadas"
      }?`,
      confirmLabel: "Excluir selecionadas",
      onConfirm: async () => {
        setBulkBusy(true);
        setFeedback({ type: "", text: "" });
        try {
          await deleteNotifications(selectedIds);
          if (activeNotificationId && selectedIds.includes(activeNotificationId)) {
            setActiveNotificationId(null);
          }
          setSelectedIds([]);
          setConfirmModal(null);
          setFeedback({
            type: "success",
            text: "Notificações selecionadas excluídas."
          });
        } catch {
          setConfirmModal(null);
          setFeedback({
            type: "error",
            text: "Erro ao excluir notificações selecionadas."
          });
        } finally {
          setBulkBusy(false);
        }
      }
    });
  }

  function getCategoryLabel(item) {
    if (isClubInviteNotification(item)) {
      return NOTIFICATION_CATEGORIES.invite;
    }
    if (isSharedPostNotification(item)) {
      return NOTIFICATION_CATEGORIES.shared_post || "Post compartilhado";
    }
    return NOTIFICATION_CATEGORIES[item.category] || "Notificação";
  }

  function renderInviteRightActions(item, isDetailView = false) {
    if (!isClubInviteNotification(item) || !item.clubId) return null;

    const status =
      respondedInvites[item.id] || item.inviteStatus || "pending";
    const isBusy = busyId === item.id;

    if (status === "accepted") {
      return (
        <div
          className="ec-notif-invite-status-wrap"
          onClick={(e) => e.stopPropagation()}
        >
          <span className="ec-notif-status-chip is-accepted">
            Convite aceito. Agora você é membro do clube{" "}
            {item.clubName ? `"${item.clubName}"` : ""}.
          </span>
          <Link
            to={`/clube/${item.clubId}`}
            className="ec-notif-btn-primary"
          >
            Entrar no clube →
          </Link>
        </div>
      );
    }

    if (status === "declined") {
      return (
        <div
          className="ec-notif-invite-status-wrap"
          onClick={(e) => e.stopPropagation()}
        >
          <span className="ec-notif-status-chip is-declined">
            Convite recusado.
          </span>
        </div>
      );
    }

    return (
      <div
        className={`ec-notif-invite-actions ${
          isDetailView ? "is-detail" : ""
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="ec-notif-btn-primary"
          disabled={isBusy}
          onClick={(e) => handleAcceptInvite(e, item)}
        >
          {isBusy ? "Aceitando..." : "Aceitar convite"}
        </button>
        <button
          type="button"
          className="ec-notif-btn-secondary"
          disabled={isBusy}
          onClick={(e) => handleDeclineInvite(e, item)}
        >
          {isBusy ? "Recusando..." : "Recusar convite"}
        </button>
      </div>
    );
  }

  return (
    <main className="ec-notif-page">
      <div className="ec-notif-shell">
        <header className="ec-notif-header">
          <div>
            <span className="ec-notif-eyebrow">CENTRAL DE ATIVIDADES</span>
            <div className="ec-notif-title-row">
              <h1>Notificações</h1>
              <span
                className={`ec-notif-unread-badge ${
                  unreadCount > 0 ? "has-unread" : ""
                }`}
              >
                {unreadCount === 0
                  ? "Nenhuma não lida"
                  : `${unreadCount} ${
                      unreadCount === 1 ? "não lida" : "não lidas"
                    }`}
              </span>
            </div>
            <p>
              {activeNotification
                ? "Visualização detalhada da notificação selecionada."
                : "Acompanhe convites para clubes, posts compartilhados com você, respostas e avisos da sua conta."}
            </p>
          </div>
        </header>

        {feedback.text && (
          <p
            className={`ec-notif-feedback ${
              feedback.type === "error" ? "is-error" : ""
            }`}
          >
            {feedback.text}
          </p>
        )}

        {activeNotification ? (
          <section
            className="ec-notif-detail-view"
            aria-label="Detalhes da notificação"
          >
            <div className="ec-notif-detail-topbar">
              <button
                type="button"
                className="ec-notif-back-btn"
                onClick={() => {
                  setActiveNotificationId(null);
                  setFeedback({ type: "", text: "" });
                }}
              >
                ← Voltar para notificações
              </button>

              <span className="ec-notif-category-pill">
                {getCategoryLabel(activeNotification)}
              </span>
            </div>

            <article className="ec-notif-detail-card">
              <div className="ec-notif-detail-head">
                <h2>{activeNotification.title}</h2>
                <div className="ec-notif-detail-meta">
                  <span>{formatFullDateTime(activeNotification.createdAt)}</span>
                  {(activeNotification.senderName ||
                    activeNotification.actorName) && (
                    <>
                      <span>·</span>
                      <span>
                        Enviado por{" "}
                        <strong>
                          {activeNotification.senderName ||
                            activeNotification.actorName}
                        </strong>
                      </span>
                    </>
                  )}
                </div>
              </div>

              {activeNotification.message && (
                <p className="ec-notif-detail-body">
                  {activeNotification.message}
                </p>
              )}

              {(activeNotification.clubName || activeNotification.postTitle) && (
                <div className="ec-notif-detail-refs">
                  {activeNotification.clubName && (
                    <div className="ec-notif-ref-box">
                      <span className="ec-notif-ref-label">Clube</span>
                      <strong>{activeNotification.clubName}</strong>
                    </div>
                  )}
                  {activeNotification.postTitle && (
                    <div className="ec-notif-ref-box">
                      <span className="ec-notif-ref-label">Publicação</span>
                      <strong>{activeNotification.postTitle}</strong>
                    </div>
                  )}
                </div>
              )}

              <div className="ec-notif-detail-actions">
                {renderInviteRightActions(activeNotification, true)}

                {!isClubInviteNotification(activeNotification) &&
                  resolveNotificationLink(activeNotification) && (
                    <Link
                      to={resolveNotificationLink(activeNotification)}
                      className="ec-notif-btn-primary"
                    >
                      {isSharedPostNotification(activeNotification)
                        ? activeNotification.actionLabel || "Ir para o post →"
                        : "Acessar conteúdo →"}
                    </Link>
                  )}

                <button
                  type="button"
                  className="ec-notif-btn-danger"
                  onClick={() =>
                    handleDeleteSingleFromDetail(activeNotification.id)
                  }
                >
                  Excluir notificação
                </button>
              </div>
            </article>
          </section>
        ) : (
          <>
            <section className="ec-notif-toolbar" aria-label="Filtros e ordenação">
              <div className="ec-notif-filters">
                {[
                  { id: "all", label: `Todas (${notifications.length})` },
                  { id: "unread", label: `Não lidas (${unreadCount})` },
                  {
                    id: "read",
                    label: `Lidas (${Math.max(
                      0,
                      notifications.length - unreadCount
                    )})`
                  }
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    className={`ec-notif-filter-btn ${
                      filter === tab.id ? "is-active" : ""
                    }`}
                    onClick={() => setFilter(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="ec-notif-sort">
                <label htmlFor="ec-notif-sort-select">Ordenar:</label>
                <select
                  id="ec-notif-sort-select"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                >
                  <option value="newest">Mais recentes primeiro</option>
                  <option value="oldest">Mais antigas primeiro</option>
                </select>
              </div>
            </section>

            {visibleNotifications.length > 0 && (
              <section className="ec-notif-bulk-bar">
                <label className="ec-notif-select-all">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={handleToggleSelectAll}
                  />
                  <span>Selecionar todas ({visibleNotifications.length})</span>
                </label>

                {selectedIds.length > 0 && (
                  <div className="ec-notif-bulk-actions">
                    <span className="ec-notif-selected-count">
                      {selectedIds.length}{" "}
                      {selectedIds.length === 1
                        ? "selecionada"
                        : "selecionadas"}
                    </span>
                    <button
                      type="button"
                      className="ec-notif-btn-secondary"
                      onClick={handleBulkMarkRead}
                      disabled={bulkBusy}
                    >
                      Marcar como lidas
                    </button>
                    <button
                      type="button"
                      className="ec-notif-btn-danger"
                      onClick={handleBulkDelete}
                      disabled={bulkBusy}
                    >
                      Excluir selecionadas
                    </button>
                  </div>
                )}
              </section>
            )}

            {loading ? (
              <div className="ec-notif-empty">Carregando notificações...</div>
            ) : visibleNotifications.length === 0 ? (
              <div className="ec-notif-empty">
                <h3>Nenhuma notificação por aqui</h3>
                <p>
                  {filter === "unread"
                    ? "Você já leu todas as suas notificações."
                    : filter === "read"
                    ? "Nenhuma notificação lida neste filtro."
                    : "Quando você receber convites para clubes ou novidades da comunidade, elas aparecerão aqui."}
                </p>
              </div>
            ) : (
              <ul className="ec-notif-list">
                {visibleNotifications.map((item) => {
                  const isSelected = selectedIds.includes(item.id);
                  const isInvite = isClubInviteNotification(item);
                  const isSharedPost = isSharedPostNotification(item);
                  const targetLink = resolveNotificationLink(item);

                  return (
                    <li
                      key={item.id}
                      className={`ec-notif-item ${
                        !item.isRead ? "is-unread" : "is-read"
                      } ${isSelected ? "is-selected" : ""}`}
                      onClick={() => handleOpenNotification(item)}
                    >
                      <div
                        className="ec-notif-checkbox-col"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectOne(item.id)}
                          aria-label={`Selecionar notificação: ${item.title}`}
                        />
                      </div>

                      <div className="ec-notif-main-col">
                        <div className="ec-notif-item-top">
                          <div className="ec-notif-item-badges">
                            {!item.isRead && (
                              <span
                                className="ec-notif-dot-indicator"
                                title="Não lida"
                              />
                            )}
                            <span className="ec-notif-category-pill">
                              {getCategoryLabel(item)}
                            </span>
                            {item.clubName && (
                              <span className="ec-notif-club-tag">
                                {item.clubName}
                              </span>
                            )}
                          </div>

                          <time className="ec-notif-time">
                            {formatFullDateTime(item.createdAt)}
                          </time>
                        </div>

                        <div className="ec-notif-row-content">
                          <div className="ec-notif-text-block">
                            <h3 className="ec-notif-item-title">
                              {item.title}
                            </h3>
                            {item.message && (
                              <p className="ec-notif-item-excerpt">
                                {item.message}
                              </p>
                            )}
                          </div>

                          {isInvite && (
                            <div className="ec-notif-right-actions">
                              {renderInviteRightActions(item)}
                            </div>
                          )}

                          {!isInvite && isSharedPost && targetLink && (
                            <div
                              className="ec-notif-right-actions"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Link
                                to={targetLink}
                                className="ec-notif-btn-primary"
                                onClick={() => markSingleReadSafely(item)}
                              >
                                {item.actionLabel || "Ir para o post →"}
                              </Link>
                            </div>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}

        {confirmModal && (
          <div
            className="ec-report-overlay"
            onClick={(event) => {
              if (event.target === event.currentTarget && !bulkBusy) {
                setConfirmModal(null);
              }
            }}
          >
            <section
              className="ec-report-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="notif-confirm-title"
            >
              <div className="ec-report-head">
                <div>
                  <span className="ec-report-eyebrow">NOTIFICAÇÕES</span>
                  <h2 id="notif-confirm-title">{confirmModal.title}</h2>
                </div>
                <button
                  type="button"
                  className="ec-report-close"
                  aria-label="Fechar modal"
                  disabled={bulkBusy}
                  onClick={() => setConfirmModal(null)}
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
                  disabled={bulkBusy}
                  onClick={() => setConfirmModal(null)}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="ec-report-btn-submit"
                  disabled={bulkBusy}
                  onClick={() => confirmModal.onConfirm?.()}
                >
                  {bulkBusy ? "Excluindo..." : confirmModal.confirmLabel}
                </button>
              </div>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}

export default Notifications;