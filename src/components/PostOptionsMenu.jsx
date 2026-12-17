import { useState } from "react";
import { reportPost } from "../services/postService";

const REPORT_REASONS = [
  "Conteúdo ofensivo ou abusivo",
  "Discurso de ódio ou discriminação",
  "Spam ou propaganda",
  "Informação enganosa",
  "Conteúdo inadequado",
  "Outro"
];

function PostOptionsMenu({
  post,
  user,
  canDelete,
  canReport,
  canShare,
  canPin,
  onDelete,
  onTogglePin,
  onToggleFeature
}) {
  const [open, setOpen] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [reporting, setReporting] = useState(false);
  const [reportMessage, setReportMessage] = useState("");
  const [reportSuccess, setReportSuccess] = useState(false);

  function closeReportModal() {
    if (reporting) return;
    setShowReportModal(false);
    setReason("");
    setDetails("");
    setReportMessage("");
    setReportSuccess(false);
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

  function handleShare() {
    window.alert(
      "O compartilhamento entre usuários estará disponível em breve!"
    );
    setOpen(false);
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
              <button type="button" onClick={handleShare}>
                Compartilhar
              </button>
            )}
          </div>
        </>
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

                <div className="ec-report-reasons" role="radiogroup" aria-label="Motivo da denúncia">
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
                  Detalhes adicionais {reason === "Outro" ? "(obrigatório)" : "(opcional)"}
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