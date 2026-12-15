
import { useState } from "react";
import { reportPost } from "../services/postService";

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
      await reportPost(
        post.id,
        post.clubId,
        user,
        reason,
        details.trim()
      );

      setShowReportModal(false);
      setReason("");
      setDetails("");
      setOpen(false);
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
                <button
                  type="button"
                  onClick={handlePin}
                >
                  {post.isPinned
                    ? "Desafixar publicação"
                    : "Fixar publicação"}
                </button>

                <button
                  type="button"
                  onClick={handleFeature}
                >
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
              <button
                type="button"
                onClick={handleShare}
              >
                Compartilhar
              </button>
            )}
          </div>
        </>
      )}

      {showReportModal && (
        <div
          className="post-modal-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget && !reporting) {
              setShowReportModal(false);
            }
          }}
        >
          <section
            className="post-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-modal-title"
          >
            <h2 id="report-modal-title">
              Denunciar publicação
            </h2>

            <p>
              Selecione o motivo que melhor descreve o problema.
            </p>

            <form onSubmit={handleReport}>
              <label htmlFor="report-reason">
                Motivo da denúncia
              </label>

              <select
                id="report-reason"
                value={reason}
                onChange={(event) => {
                  setReason(event.target.value);
                  setReportMessage("");
                }}
                required
              >
                <option value="">Selecione um motivo</option>
                <option value="Conteúdo ofensivo ou abusivo">
                  Conteúdo ofensivo ou abusivo
                </option>
                <option value="Discurso de ódio ou discriminação">
                  Discurso de ódio ou discriminação
                </option>
                <option value="Spam ou propaganda">
                  Spam ou propaganda
                </option>
                <option value="Informação enganosa">
                  Informação enganosa
                </option>
                <option value="Conteúdo inadequado">
                  Conteúdo inadequado
                </option>
                <option value="Outro">Outro</option>
              </select>

              <label htmlFor="report-details">
                Detalhes adicionais (opcional)
              </label>

              <textarea
                id="report-details"
                value={details}
                onChange={(event) => setDetails(event.target.value)}
                placeholder="Explique melhor o que aconteceu..."
                rows={4}
              />

              {reportMessage && (
                <p className="post-modal-message">
                  {reportMessage}
                </p>
              )}

              <div className="post-modal-actions">
                <button
                  type="button"
                  onClick={() => {
                    setShowReportModal(false);
                    setReportMessage("");
                  }}
                  disabled={reporting}
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  disabled={reporting || !reason}
                >
                  {reporting ? "Enviando..." : "Enviar denúncia"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

export default PostOptionsMenu;
