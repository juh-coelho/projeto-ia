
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
  onTogglePin
}) {
  const [open, setOpen] = useState(false);
  const [reporting, setReporting] = useState(false);

  async function handleReport() {
    const reason = window.prompt(
      "Por que você deseja denunciar esta publicação?"
    );

    if (!reason?.trim()) return;

    const details = window.prompt(
      "Se quiser, explique melhor o motivo da denúncia:"
    );

    setReporting(true);

    try {
      await reportPost(
        post.id,
        post.clubId,
        user,
        reason.trim(),
        details || ""
      );

      window.alert("Denúncia enviada. Obrigado por nos avisar!");
      setOpen(false);
    } catch (error) {
      console.error("Erro ao denunciar publicação:", error);
      window.alert(error.message || "Não foi possível enviar a denúncia.");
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
        <div className="post-options-dropdown">
          {canReport && (
            <button
              type="button"
              onClick={handleReport}
              disabled={reporting}
            >
              {reporting ? "Enviando..." : "Denunciar"}
            </button>
          )}

          {canDelete && (
            <button
              type="button"
              className="post-option-delete"
              onClick={() => {
                setOpen(false);
                onDelete();
              }}
            >
              Excluir
            </button>
          )}

          {canPin && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onTogglePin();
              }}
            >
              {post.isPinned ? "Desafixar publicação" : "Fixar publicação"}
            </button>
          )}

          {canShare && (
            <button type="button" onClick={handleShare}>
              Compartilhar
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default PostOptionsMenu;
