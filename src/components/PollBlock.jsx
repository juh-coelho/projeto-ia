import React, { useEffect, useMemo, useState } from "react";
import { closePollManually, voteOnPoll } from "../services/pollService";
import "./PollBlock.css";

const PIE_COLORS = [
  "#2d4a3e",
  "#b85d3b",
  "#4c7a68",
  "#c48b3f",
  "#5b6e8c",
  "#8c4a5e",
  "#6e8546",
  "#9c6b43",
  "#486b73",
  "#7a5c8a",
];

function polarToCartesian(cx, cy, r, angleInDegrees) {
  const angleInRadians = ((angleInDegrees - 90) * Math.PI) / 180.0;
  return {
    x: cx + r * Math.cos(angleInRadians),
    y: cy + r * Math.sin(angleInRadians),
  };
}

function createPieSlicePath(cx, cy, r, startAngle, endAngle) {
  const sweep = endAngle - startAngle;
  if (sweep >= 359.99) {
    return `M ${cx} ${cy - r} A ${r} ${r} 0 1 0 ${cx} ${cy + r} A ${r} ${r} 0 1 0 ${cx} ${cy - r} Z`;
  }
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = sweep > 180 ? "1" : "0";
  return [
    "M",
    cx,
    cy,
    "L",
    start.x,
    start.y,
    "A",
    r,
    r,
    0,
    largeArcFlag,
    0,
    end.x,
    end.y,
    "Z",
  ].join(" ");
}

function PollPieChart({ slices, totalVotesCount }) {
  if (totalVotesCount <= 0) {
    return (
      <div className="ec-poll-pie-empty">
        <svg viewBox="0 0 140 140" className="ec-poll-pie-svg" aria-hidden="true">
          <circle
            cx="70"
            cy="70"
            r="56"
            fill="none"
            stroke="var(--ec-border, #e7e2da)"
            strokeWidth="16"
          />
        </svg>
        <p className="ec-poll-pie-empty-text">
          Ainda não há votos para gerar a distribuição do gráfico.
        </p>
      </div>
    );
  }

  let currentAngle = 0;
  const segments = slices
    .map((slice) => {
      if (slice.votes <= 0) return null;
      const angle = (slice.votes / totalVotesCount) * 360;
      const startAngle = currentAngle;
      const endAngle = currentAngle + angle;
      currentAngle = endAngle;
      return {
        ...slice,
        path: createPieSlicePath(70, 70, 62, startAngle, endAngle),
      };
    })
    .filter(Boolean);

  return (
    <div className="ec-poll-pie-wrap">
      <svg
        viewBox="0 0 140 140"
        className="ec-poll-pie-svg"
        role="img"
        aria-label="Gráfico de pizza dos votos da enquete"
      >
        {segments.map((seg) => (
          <path
            key={seg.id}
            d={seg.path}
            fill={seg.color}
            stroke="var(--ec-surface, #ffffff)"
            strokeWidth="2"
          >
            <title>
              {seg.text}: {seg.percentage}% ({seg.votes}{" "}
              {seg.votes === 1 ? "voto" : "votos"})
            </title>
          </path>
        ))}
      </svg>

      <ul className="ec-poll-pie-legend">
        {slices.map((slice) => (
          <li key={slice.id} className="ec-poll-pie-legend-item">
            <span className="ec-poll-pie-left">
              <span
                className="ec-poll-pie-swatch"
                style={{ backgroundColor: slice.color }}
                aria-hidden="true"
              />
              <span className="ec-poll-pie-label">{slice.text}</span>
            </span>
            <span className="ec-poll-pie-value">
              {slice.percentage}% ({slice.votes})
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function PollBlock({
  postId,
  poll,
  currentUserId,
  authorId,
  isMember,
  onPollUpdated,
  compact = false,
}) {
  const userCurrentVotes = useMemo(() => {
    if (!poll || !currentUserId) return [];
    return poll.options
      .filter((opt) => opt.voterIds.includes(currentUserId))
      .map((opt) => opt.id);
  }, [poll, currentUserId]);

  const [selectedIds, setSelectedIds] = useState(userCurrentVotes);
  const [viewMode, setViewMode] = useState("bars"); // "bars" | "pie"
  const [submitting, setSubmitting] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [closingPoll, setClosingPoll] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    setSelectedIds(userCurrentVotes);
  }, [userCurrentVotes]);

  if (!poll) return null;

  const isAuthor = Boolean(currentUserId && authorId && currentUserId === authorId);
  const hasVoted = userCurrentVotes.length > 0;
  const canInteract = Boolean(currentUserId && isMember && !poll.isClosed);

  const totalVotesCount = useMemo(() => {
    return poll.options.reduce((acc, opt) => acc + opt.voterIds.length, 0);
  }, [poll.options]);

  const enrichedOptions = useMemo(() => {
    return poll.options.map((opt, idx) => {
      const votes = opt.voterIds.length;
      const percentage =
        totalVotesCount > 0 ? Math.round((votes / totalVotesCount) * 100) : 0;
      return {
        ...opt,
        votes,
        percentage,
        color: PIE_COLORS[idx % PIE_COLORS.length],
        isChecked: selectedIds.includes(opt.id),
        isUserChoice: userCurrentVotes.includes(opt.id),
      };
    });
  }, [poll.options, totalVotesCount, selectedIds, userCurrentVotes]);

  const handleToggleOption = (optionId) => {
    if (!canInteract || submitting) return;
    setErrorMsg("");

    if (!poll.allowMultiple) {
      setSelectedIds((prev) => (prev[0] === optionId ? [] : [optionId]));
      return;
    }

    setSelectedIds((prev) =>
      prev.includes(optionId)
        ? prev.filter((id) => id !== optionId)
        : [...prev, optionId]
    );
  };

  const handleSubmitVote = async (e) => {
    e.preventDefault();
    e.stopPropagation();

    if (!currentUserId) {
      setErrorMsg("Faça login para participar da votação.");
      return;
    }
    if (!isMember) {
      setErrorMsg("Apenas membros do clube podem votar nesta enquete.");
      return;
    }
    if (poll.isClosed) {
      setErrorMsg("Esta votação já foi encerrada.");
      return;
    }

    setSubmitting(true);
    setErrorMsg("");

    try {
      const updatedPost = await voteOnPoll({
        postId,
        userId: currentUserId,
        isMember,
        selectedOptionIds: selectedIds,
      });
      if (onPollUpdated && updatedPost?.poll) {
        onPollUpdated(postId, updatedPost.poll);
      }
    } catch (err) {
      setErrorMsg(err.message || "Não foi possível registrar seu voto.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleClosePoll = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAuthor || poll.isClosed || closingPoll) return;

    setClosingPoll(true);
    setErrorMsg("");

    try {
      const closedPoll = await closePollManually({
        postId,
        rawPoll: {
          question: poll.question,
          allowMultiple: poll.allowMultiple,
          closesAt: poll.closesAt,
          options: poll.options,
          totalVoters: poll.totalVoters,
        },
      });
      setConfirmClose(false);
      if (onPollUpdated && closedPoll) {
        onPollUpdated(postId, closedPoll);
      }
    } catch (err) {
      setErrorMsg(err.message || "Não foi possível encerrar a enquete.");
    } finally {
      setClosingPoll(false);
    }
  };

  return (
    <div
      className={`ec-poll-box ${compact ? "is-compact" : ""}`}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="ec-poll-head">
        <div>
          <div className="ec-poll-badges-row">
            <span
              className={`ec-poll-badge ${poll.isClosed ? "is-closed" : ""}`}
            >
              {poll.isClosed
                ? "Votação encerrada"
                : poll.allowMultiple
                ? "Múltipla escolha"
                : "Voto único"}
            </span>
          </div>
          {poll.question && (
            <h4 className="ec-poll-question">{poll.question}</h4>
          )}
        </div>

        <div className="ec-poll-head-right">
          <span className="ec-poll-meta">
            {poll.totalVoters} {poll.totalVoters === 1 ? "voto" : "votos"}
            {poll.closesAt && (
              <>
                {" · "}
                {poll.isClosed && !poll.closedManually
                  ? "Encerrada em "
                  : "Até "}
                {poll.closesAt.toLocaleString("pt-BR", {
                  day: "2-digit",
                  month: "2-digit",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </>
            )}
          </span>

          <div
            className="ec-poll-view-switch"
            role="group"
            aria-label="Modo de visualização dos resultados"
          >
            <button
              type="button"
              className={`ec-poll-view-btn ${viewMode === "bars" ? "is-active" : ""}`}
              onClick={() => setViewMode("bars")}
            >
              Barras
            </button>
            <button
              type="button"
              className={`ec-poll-view-btn ${viewMode === "pie" ? "is-active" : ""}`}
              onClick={() => setViewMode("pie")}
            >
              Pizza
            </button>
          </div>
        </div>
      </div>

      {!isMember && !poll.isClosed && (
        <p className="ec-poll-locked-note">
          Entre no clube para votar e participar das decisões.
        </p>
      )}

      {viewMode === "pie" ? (
        <PollPieChart
          slices={enrichedOptions}
          totalVotesCount={totalVotesCount}
        />
      ) : (
        <form onSubmit={handleSubmitVote} className="ec-poll-options">
          {enrichedOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={!canInteract || submitting}
              onClick={() => handleToggleOption(opt.id)}
              className={`ec-poll-option ${opt.isChecked ? "is-selected" : ""} ${
                opt.isUserChoice ? "is-voted" : ""
              } ${!canInteract ? "is-disabled" : ""}`}
            >
              <span
                className="ec-poll-progress"
                style={{ width: `${opt.percentage}%` }}
                aria-hidden="true"
              />
              <span className="ec-poll-option-content">
                <span className="ec-poll-indicator">
                  {poll.allowMultiple
                    ? opt.isChecked
                      ? "☑"
                      : "☐"
                    : opt.isChecked
                    ? "◉"
                    : "○"}
                </span>
                <span className="ec-poll-option-text">{opt.text}</span>
              </span>
              <span className="ec-poll-option-stats">
                {opt.percentage}% ({opt.votes})
              </span>
            </button>
          ))}

          {canInteract && (
            <div className="ec-poll-actions">
              <button
                type="submit"
                className="ec-poll-submit-btn"
                disabled={submitting}
              >
                {submitting
                  ? "Salvando..."
                  : hasVoted
                  ? selectedIds.length === 0
                    ? "Remover voto"
                    : "Atualizar voto"
                  : "Registrar voto"}
              </button>
            </div>
          )}
        </form>
      )}

      {isAuthor && !poll.isClosed && (
        <div className="ec-poll-author-bar">
          {!confirmClose ? (
            <button
              type="button"
              className="ec-poll-close-btn"
              onClick={() => {
                setErrorMsg("");
                setConfirmClose(true);
              }}
            >
              Encerrar enquete agora
            </button>
          ) : (
            <div className="ec-poll-close-confirm">
              <span>Encerrar votação definitivamente?</span>
              <button
                type="button"
                className="ec-poll-close-confirm-btn"
                disabled={closingPoll}
                onClick={handleClosePoll}
              >
                {closingPoll ? "Encerrando..." : "Confirmar"}
              </button>
              <button
                type="button"
                className="ec-poll-close-cancel-btn"
                disabled={closingPoll}
                onClick={() => setConfirmClose(false)}
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
      )}

      {errorMsg && <p className="ec-poll-error">{errorMsg}</p>}
    </div>
  );
}