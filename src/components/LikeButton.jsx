import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { togglePostLike } from "../services/postService";

function LikeButton({
  postId,
  clubId,
  user,
  initialLiked = false,
  initialCount = 0,
  onChange
}) {
  const navigate = useNavigate();
  const [liked, setLiked] = useState(Boolean(initialLiked));
  const [count, setCount] = useState(Math.max(0, Number(initialCount) || 0));
  const [pending, setPending] = useState(false);

  useEffect(() => {
    setLiked(Boolean(initialLiked));
  }, [initialLiked]);

  useEffect(() => {
    setCount(Math.max(0, Number(initialCount) || 0));
  }, [initialCount]);

  async function handleClick(event) {
    event.preventDefault();
    event.stopPropagation();

    if (!user?.uid) {
      navigate("/login");
      return;
    }

    if (pending) return;

    const prevLiked = liked;
    const prevCount = count;
    const optimisticLiked = !prevLiked;
    const optimisticCount = Math.max(0, prevCount + (optimisticLiked ? 1 : -1));

    setLiked(optimisticLiked);
    setCount(optimisticCount);
    setPending(true);

    try {
      const result = await togglePostLike(postId, clubId, user.uid);
      setLiked(result.liked);
      setCount(result.likesCount);
      if (typeof onChange === "function") {
        onChange(result);
      }
    } catch (error) {
      console.error("Erro ao curtir publicação:", error);
      setLiked(prevLiked);
      setCount(prevCount);
    } finally {
      setPending(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={pending}
      aria-pressed={liked}
      title={liked ? "Remover curtida" : "Curtir publicação"}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        padding: "5px 11px",
        borderRadius: "999px",
        border: liked
          ? "1px solid var(--ec-danger, #d94e4e)"
          : "1px solid var(--ec-border, #e2dcd5)",
        backgroundColor: liked
          ? "rgba(217, 78, 78, 0.1)"
          : "var(--ec-surface-subtle, #f7f4f0)",
        color: liked
          ? "var(--ec-danger, #d94e4e)"
          : "var(--ec-text-muted, #6b635b)",
        fontFamily: "inherit",
        fontSize: "12.5px",
        fontWeight: liked ? 600 : 500,
        cursor: "pointer",
        transition: "all 0.15s ease"
      }}
    >
      <svg
        viewBox="0 0 24 24"
        width="15"
        height="15"
        fill={liked ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z"
        />
      </svg>
      <span>{count}</span>
    </button>
  );
}

export default LikeButton;