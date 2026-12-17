import { useEffect, useMemo, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../firebase"; // ajuste para o caminho do seu db
import { reportPost } from "../services/postService";
import { sharePostWithUser } from "../services/shareService";
import { getClubById, getClubMembers } from "../services/clubService";

const REPORT_REASONS = [
  "Conteúdo ofensivo ou abusivo",
  "Discurso de ódio ou discriminação",
  "Spam ou propaganda",
  "Informação enganosa",
  "Conteúdo inadequado",
  "Outro"
];

function normalizeText(value = "") {
  return String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function PostOptionsMenu({
  post,
  user,
  clubName: clubNameProp,
  clubVisibility: clubVisibilityProp,
  members: membersProp,
  canDelete,
  canReport,
  canShare,
  canPin,
  onDelete,
  onTogglePin,
  onToggleFeature,
  onShared
}) {
  const [open, setOpen] = useState(false);

  // Estado do modal de denúncia
  const [showReportModal, setShowReportModal] = useState(false);
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [reporting, setReporting] = useState(false);
  const [reportMessage, setReportMessage] = useState("");
  const [reportSuccess, setReportSuccess] = useState(false);

  // Estado do modal de compartilhamento
  const [showShareModal, setShowShareModal] = useState(false);
  const [resolvedClubName, setResolvedClubName] = useState(clubNameProp || "");
  const [resolvedVisibility, setResolvedVisibility] = useState(
    clubVisibilityProp || "public"
  );
  const [recipientOptions, setRecipientOptions] = useState([]);
  const [loadingRecipients, setLoadingRecipients] = useState(false);
  const [recipientSearch, setRecipientSearch] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [selectedRecipient, setSelectedRecipient] = useState(null);
  const [shareNote, setShareNote] = useState("");
  const [sharing, setSharing] = useState(false);
  const [shareMessage, setShareMessage] = useState("");
  const [shareSuccess, setShareSuccess] = useState(false);

  useEffect(() => {
    if (clubNameProp) {
      setResolvedClubName(clubNameProp);
    }
  }, [clubNameProp]);

  useEffect(() => {
    if (clubVisibilityProp) {
      setResolvedVisibility(clubVisibilityProp);
    }
  }, [clubVisibilityProp]);

  useEffect(() => {
    if (!showShareModal || !post?.clubId) return;

    let active = true;

    async function loadShareContext() {
      setLoadingRecipients(true);
      setShareMessage("");

      try {
        let clubData = null;
        if (typeof getClubById === "function") {
          clubData = await getClubById(post.clubId);
        }

        if (!active) return;

        const name = clubNameProp || clubData?.name || "";
        const visibility =
          clubVisibilityProp || clubData?.visibility || "public";

        setResolvedClubName(name);
        setResolvedVisibility(visibility);

        let list = [];

        if (visibility === "private") {
          if (Array.isArray(membersProp)) {
            list = membersProp.map((m) => ({
              id: m.id || m.userId,
              name:
                m.name ||
                m.userName ||
                m.displayName ||
                m.id ||
                m.userId
            }));
          } else if (typeof getClubMembers === "function") {
            const clubMembers = await getClubMembers(post.clubId);
            list = (clubMembers || []).map((m) => ({
              id: m.userId || m.id,
              name:
                m.userName ||
                m.displayName ||
                m.name ||
                m.email ||
                m.userId ||
                m.id
            }));
          }
        } else {
          const snap = await getDocs(collection(db, "publicProfiles"));
          list = snap.docs.map((docSnap) => {
            const data = docSnap.data() || {};
            return {
              id: docSnap.id,
              name:
                data.displayName ||
                data.name ||
                data.username ||
                docSnap.id
            };
          });
        }

        const filtered = list
          .filter((item) => item.id && item.id !== user?.uid)
          .sort((a, b) =>
            String(a.name || "").localeCompare(String(b.name || ""), "pt-BR")
          );

        if (!active) return;
        setRecipientOptions(filtered);
      } catch (error) {
        console.error("Erro ao carregar destinatários para compartilhar:", error);
        if (active) {
          setShareMessage(
            "Não foi possível carregar os usuários disponíveis para compartilhar."
          );
        }
      } finally {
        if (active) setLoadingRecipients(false);
      }
    }

    loadShareContext();

    return () => {
      active = false;
    };
  }, [
    showShareModal,
    post?.clubId,
    clubNameProp,
    clubVisibilityProp,
    membersProp,
    user?.uid
  ]);

  const filteredRecipients = useMemo(() => {
    const query = normalizeText(recipientSearch);
    if (!query) return recipientOptions;
    return recipientOptions.filter((item) =>
      normalizeText(item.name).includes(query)
    );
  }, [recipientOptions, recipientSearch]);

  function closeReportModal() {
    if (reporting) return;
    setShowReportModal(false);
    setReason("");
    setDetails("");
    setReportMessage("");
    setReportSuccess(false);
  }

  function openShareModal() {
    setOpen(false);
    setShareMessage("");
    setShareSuccess(false);
    setShareNote("");
    setRecipientSearch("");
    setSelectedRecipient(null);
    setDropdownOpen(false);
    setShowShareModal(true);
  }

  function closeShareModal() {
    if (sharing) return;
    setShowShareModal(false);
    setShareNote("");
    setRecipientSearch("");
    setSelectedRecipient(null);
    setDropdownOpen(false);
    setShareMessage("");
    setShareSuccess(false);
  }

  function handleSelectRecipient(item) {
    setSelectedRecipient(item);
    setRecipientSearch(item.name);
    setDropdownOpen(false);
    setShareMessage("");
  }

  async function handleReport(event) {
    event.preventDefault();

    if (!reason) {
      setReportMessage("Selecione um motivo para a denúncia.");
      return;
    }

    if (reason === "Outro" && !details.trim()) {
      setReportMessage("Explique o motivo da denúncia.");
      return;
    }

    setReporting(true);
    setReportMessage("");

    try {
      await reportPost(post.id, post.clubId, user, reason, details.trim());
      setReportSuccess(true);
      setTimeout(() => {
        closeReportModal();
      }, 1200);
    } catch (error) {
      console.error("Erro ao denunciar publicação:", error);
      setReportMessage(
        error.message || "Não foi possível enviar a denúncia."
      );
    } finally {
      setReporting(false);
    }
  }

  async function handleShareSubmit(event) {
    event.preventDefault();

    if (!user?.uid) {
      setShareMessage("Faça login para compartilhar esta publicação.");
      return;
    }

    const targetId = selectedRecipient?.id?.trim() || "";
    const targetName = selectedRecipient?.name?.trim() || "";

    if (!targetId) {
      setShareMessage("Pesquise e selecione um usuário da lista.");
      return;
    }

    if (targetId === user.uid) {
      setShareMessage("Você não pode compartilhar consigo mesmo.");
      return;
    }

    setSharing(true);
    setShareMessage("");

    try {
      await sharePostWithUser({
        post,
        clubId: post.clubId,
        clubName: resolvedClubName,
        sender: user,
        recipientId: targetId,
        recipientName: targetName,
        note: shareNote.trim()
      });

      setShareSuccess(true);
      onShared?.();

      setTimeout(() => {
        closeShareModal();
      }, 1200);
    } catch (error) {
      console.error("Erro ao compartilhar publicação:", error);
      setShareMessage(
        error.message || "Não foi possível compartilhar a publicação."
      );
    } finally {
      setSharing(false);
    }
  }

  function handleDelete() {
    setOpen(false);
    onDelete?.();
  }

  function handlePin() {
    setOpen(false);
    onTogglePin?.();
  }

  function handleFeature() {
    setOpen(false);
    onToggleFeature?.();
  }

  const isPrivateClub = resolvedVisibility === "private";

  return (
    <div className="post-options-menu">
      <button
        type="button"
        className="post-options-trigger"
        aria-label="Opções da publicação"
        aria-expanded={open}
        onClick={() => setOpen((previous) => !previous)}
      >
        ⋯
      </button>

      {open && (
        <>
          <button
            type="button"
            className="post-options-backdrop"
            aria-label="Fechar opções"
            onClick={() => setOpen(false)}
          />

          <div className="post-options-dropdown">
            {canPin && (
              <div className="post-options-group">
                <button type="button" onClick={handlePin}>
                  {post.isPinned
                    ? "Desafixar publicação"
                    : "Fixar publicação"}
                </button>

                <button type="button" onClick={handleFeature}>
                  {post.isFeatured
                    ? "Tirar destaque"
                    : "Destacar publicação"}
                </button>
              </div>
            )}

            {canReport && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setShowReportModal(true);
                }}
              >
                Denunciar
              </button>
            )}

            {canDelete && (
              <button
                type="button"
                className="post-option-delete"
                onClick={handleDelete}
              >
                Excluir
              </button>
            )}

            {canShare && (
              <button type="button" onClick={openShareModal}>
                Compartilhar
              </button>
            )}
          </div>
        </>
      )}

      {showShareModal && (
        <div
          className="ec-report-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeShareModal();
            }
          }}
        >
          <section
            className="ec-report-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="share-modal-title"
          >
            <div className="ec-report-head">
              <div>
                <span className="ec-report-eyebrow">COMPARTILHAR</span>
                <h2 id="share-modal-title">Enviar publicação</h2>
              </div>
              <button
                type="button"
                className="ec-report-close"
                aria-label="Fechar modal"
                onClick={closeShareModal}
                disabled={sharing}
              >
                ×
              </button>
            </div>

            {shareSuccess ? (
              <div className="ec-report-success">
                <strong>Publicação compartilhada!</strong>
                <p>
                  A pessoa receberá uma notificação com o link direto para este post.
                </p>
              </div>
            ) : (
              <form className="ec-report-form" onSubmit={handleShareSubmit}>
                <p className="ec-report-subtitle">
                  {isPrivateClub
                    ? "Clube privado: pesquise apenas entre os membros deste clube."
                    : "Clube público: pesquise pelo nome de qualquer usuário da plataforma."}
                </p>

                {loadingRecipients ? (
                  <p className="ec-report-subtitle">
                    Carregando usuários...
                  </p>
                ) : recipientOptions.length > 0 ? (
                  <div style={{ position: "relative" }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "8px"
                      }}
                    >
                      <label
                        className="ec-report-label"
                        htmlFor="share-recipient-search"
                      >
                        Enviar para
                      </label>
                      {selectedRecipient && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedRecipient(null);
                            setRecipientSearch("");
                            setDropdownOpen(true);
                          }}
                          style={{
                            border: "none",
                            background: "transparent",
                            color: "var(--ec-accent, #2d4a3e)",
                            fontSize: "0.78rem",
                            fontWeight: 600,
                            cursor: "pointer",
                            padding: 0
                          }}
                        >
                          Limpar seleção
                        </button>
                      )}
                    </div>

                    <input
                      id="share-recipient-search"
                      type="text"
                      autoComplete="off"
                      className="ec-report-textarea"
                      style={{ minHeight: "auto", padding: "10px 12px" }}
                      value={recipientSearch}
                      onFocus={() => setDropdownOpen(true)}
                      onChange={(event) => {
                        const value = event.target.value;
                        setRecipientSearch(value);
                        setDropdownOpen(true);
                        setShareMessage("");
                        if (
                          selectedRecipient &&
                          normalizeText(value) !==
                            normalizeText(selectedRecipient.name)
                        ) {
                          setSelectedRecipient(null);
                        }
                      }}
                      placeholder="Digite o nome da pessoa para buscar..."
                    />

                    {dropdownOpen && (
                      <div
                        role="listbox"
                        aria-label="Resultados da busca de usuários"
                        style={{
                          position: "absolute",
                          top: "calc(100% + 4px)",
                          left: 0,
                          right: 0,
                          maxHeight: "190px",
                          overflowY: "auto",
                          zIndex: 20,
                          border: "1px solid var(--ec-border-strong, #d8d0c3)",
                          borderRadius: "8px",
                          background: "var(--ec-surface, #ffffff)",
                          boxShadow: "0 8px 24px rgba(0, 0, 0, 0.08)"
                        }}
                      >
                        {filteredRecipients.length > 0 ? (
                          filteredRecipients.map((item) => {
                            const isChosen = selectedRecipient?.id === item.id;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                role="option"
                                aria-selected={isChosen}
                                onClick={() => handleSelectRecipient(item)}
                                style={{
                                  width: "100%",
                                  padding: "9px 12px",
                                  border: "none",
                                  borderBottom:
                                    "1px solid var(--ec-border, #ece7df)",
                                  background: isChosen
                                    ? "var(--ec-accent-soft, #ebf1ee)"
                                    : "transparent",
                                  color: "var(--ec-text, #222)",
                                  textAlign: "left",
                                  fontSize: "0.88rem",
                                  fontWeight: isChosen ? 600 : 400,
                                  cursor: "pointer",
                                  display: "block"
                                }}
                              >
                                {item.name}
                              </button>
                            );
                          })
                        ) : (
                          <div
                            style={{
                              padding: "10px 12px",
                              fontSize: "0.84rem",
                              color: "var(--ec-text-muted, #666)"
                            }}
                          >
                            Nenhum usuário encontrado com esse nome.
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="ec-report-error">
                    {isPrivateClub
                      ? "Não há outros membros neste clube privado para compartilhar."
                      : "Não há outros usuários disponíveis para compartilhar."}
                  </p>
                )}

                <label className="ec-report-label" htmlFor="share-note">
                  Recado (opcional)
                </label>
                <textarea
                  id="share-note"
                  className="ec-report-textarea"
                  value={shareNote}
                  onChange={(event) => setShareNote(event.target.value)}
                  placeholder="Escreva um comentário curto para acompanhar o post..."
                  rows={2}
                  maxLength={180}
                />

                {shareMessage && (
                  <p className="ec-report-error">{shareMessage}</p>
                )}

                <div className="ec-report-actions">
                  <button
                    type="button"
                    className="ec-report-btn-cancel"
                    onClick={closeShareModal}
                    disabled={sharing}
                  >
                    Cancelar
                  </button>

                  <button
                    type="submit"
                    className="ec-report-btn-submit"
                    disabled={sharing || !selectedRecipient?.id}
                  >
                    {sharing ? "Enviando..." : "Enviar publicação"}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}

      {showReportModal && (
        <div
          className="ec-report-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeReportModal();
            }
          }}
        >
          <section
            className="ec-report-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-modal-title"
          >
            <div className="ec-report-head">
              <div>
                <span className="ec-report-eyebrow">MODERAÇÃO</span>
                <h2 id="report-modal-title">Denunciar publicação</h2>
              </div>
              <button
                type="button"
                className="ec-report-close"
                aria-label="Fechar modal"
                onClick={closeReportModal}
                disabled={reporting}
              >
                ×
              </button>
            </div>

            {reportSuccess ? (
              <div className="ec-report-success">
                <strong>Denúncia enviada!</strong>
                <p>A equipe de administração do clube irá analisar este conteúdo.</p>
              </div>
            ) : (
              <form className="ec-report-form" onSubmit={handleReport}>
                <p className="ec-report-subtitle">
                  Selecione o motivo que melhor descreve o problema nesta
                  publicação.
                </p>

                <div
                  className="ec-report-reasons"
                  role="radiogroup"
                  aria-label="Motivo da denúncia"
                >
                  {REPORT_REASONS.map((item) => {
                    const active = reason === item;
                    return (
                      <button
                        key={item}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={`ec-report-reason-chip ${
                          active ? "is-selected" : ""
                        }`}
                        onClick={() => {
                          setReason(item);
                          setReportMessage("");
                        }}
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>

                <label className="ec-report-label" htmlFor="report-details">
                  Detalhes adicionais{" "}
                  {reason === "Outro" ? "(obrigatório)" : "(opcional)"}
                </label>

                <textarea
                  id="report-details"
                  className="ec-report-textarea"
                  value={details}
                  onChange={(event) => setDetails(event.target.value)}
                  placeholder="Explique melhor o que aconteceu..."
                  rows={3}
                />

                {reportMessage && (
                  <p className="ec-report-error">{reportMessage}</p>
                )}

                <div className="ec-report-actions">
                  <button
                    type="button"
                    className="ec-report-btn-cancel"
                    onClick={closeReportModal}
                    disabled={reporting}
                  >
                    Cancelar
                  </button>

                  <button
                    type="submit"
                    className="ec-report-btn-submit"
                    disabled={reporting || !reason}
                  >
                    {reporting ? "Enviando..." : "Enviar denúncia"}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export default PostOptionsMenu;