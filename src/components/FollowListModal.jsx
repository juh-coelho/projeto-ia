import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  getFollowersList,
  getFollowingList
} from "../services/userService";

function getInitials(name = "") {
  const parts = String(name || "M")
    .replace(/^@/, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "M";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function FollowListModal({
  userId,
  initialTab = "followers",
  followersCount = 0,
  followingCount = 0,
  onClose
}) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [followers, setFollowers] = useState([]);
  const [following, setFollowing] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    let active = true;
    setLoading(true);

    Promise.all([
      getFollowersList(userId),
      getFollowingList(userId)
    ])
      .then(([followersList, followingList]) => {
        if (!active) return;
        setFollowers(followersList);
        setFollowing(followingList);
      })
      .catch((error) => {
        console.error("Erro ao carregar seguidores/seguindo:", error);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [userId]);

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const currentList = activeTab === "followers" ? followers : following;

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Seguidores e seguindo"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 90,
        backgroundColor: "rgba(20, 17, 14, 0.5)",
        backdropFilter: "blur(2px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px"
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: "440px",
          maxHeight: "80vh",
          backgroundColor: "var(--ec-surface, #ffffff)",
          border: "1px solid var(--ec-border, #e2dcd5)",
          borderRadius: "16px",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          boxShadow: "0 16px 40px rgba(0, 0, 0, 0.16)"
        }}
      >
        {/* Cabeçalho com abas */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "12px 16px",
            borderBottom: "1px solid var(--ec-border, #e2dcd5)"
          }}
        >
          <div style={{ display: "flex", gap: "8px" }}>
            <button
              type="button"
              onClick={() => setActiveTab("followers")}
              style={{
                padding: "6px 12px",
                borderRadius: "999px",
                border: "none",
                cursor: "pointer",
                fontFamily: "inherit",
                fontSize: "13px",
                fontWeight: activeTab === "followers" ? 600 : 500,
                backgroundColor:
                  activeTab === "followers"
                    ? "var(--ec-accent-soft, #f3ebe4)"
                    : "transparent",
                color:
                  activeTab === "followers"
                    ? "var(--ec-accent, #8b5a2b)"
                    : "var(--ec-text-muted, #6b635b)"
              }}
            >
              Seguidores ({loading ? followersCount : followers.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("following")}
              style={{
                padding: "6px 12px",
                borderRadius: "999px",
                border: "none",
                cursor: "pointer",
                fontFamily: "inherit",
                fontSize: "13px",
                fontWeight: activeTab === "following" ? 600 : 500,
                backgroundColor:
                  activeTab === "following"
                    ? "var(--ec-accent-soft, #f3ebe4)"
                    : "transparent",
                color:
                  activeTab === "following"
                    ? "var(--ec-accent, #8b5a2b)"
                    : "var(--ec-text-muted, #6b635b)"
              }}
            >
              Seguindo ({loading ? followingCount : following.length})
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            style={{
              background: "transparent",
              border: "none",
              fontSize: "20px",
              lineHeight: 1,
              cursor: "pointer",
              color: "var(--ec-text-muted, #6b635b)",
              padding: "4px 8px"
            }}
          >
            ×
          </button>
        </div>

        {/* Lista de usuários */}
        <div
          style={{
            padding: "12px 16px",
            overflowY: "auto",
            display: "flex",
            flexDirection: "column",
            gap: "10px"
          }}
        >
          {loading ? (
            <p style={{ margin: "12px 0", color: "var(--ec-text-muted, #6b635b)" }}>
              Carregando...
            </p>
          ) : currentList.length === 0 ? (
            <p style={{ margin: "12px 0", color: "var(--ec-text-muted, #6b635b)" }}>
              {activeTab === "followers"
                ? "Nenhum seguidor ainda."
                : "Ainda não segue ninguém."}
            </p>
          ) : (
            currentList.map((person) => {
              const displayName = person.name || "Membro";
              return (
                <Link
                  key={person.id}
                  to={`/usuario/${person.id}`}
                  onClick={onClose}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                    padding: "8px 10px",
                    borderRadius: "12px",
                    textDecoration: "none",
                    color: "var(--ec-text, #24201c)",
                    backgroundColor: "var(--ec-surface-subtle, #f7f4f0)"
                  }}
                >
                  <span
                    style={{
                      width: "38px",
                      height: "38px",
                      borderRadius: "50%",
                      backgroundColor: "var(--ec-accent-soft, #f3ebe4)",
                      color: "var(--ec-accent, #8b5a2b)",
                      fontWeight: 700,
                      fontSize: "13px",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                      overflow: "hidden"
                    }}
                  >
                    {person.photoURL ? (
                      <img
                        src={person.photoURL}
                        alt={displayName}
                        style={{
                          width: "100%",
                          height: "100%",
                          objectFit: "cover"
                        }}
                      />
                    ) : (
                      getInitials(displayName)
                    )}
                  </span>

                  <div style={{ minWidth: 0, flex: 1 }}>
                    <strong style={{ display: "block", fontSize: "14px" }}>
                      {displayName}
                    </strong>
                    {person.username && (
                      <small
                        style={{
                          display: "block",
                          color: "var(--ec-text-muted, #6b635b)",
                          fontSize: "12px"
                        }}
                      >
                        @{person.username.replace(/^@/, "")}
                      </small>
                    )}
                  </div>

                  <span style={{ color: "var(--ec-text-muted, #6b635b)", fontSize: "13px" }}>
                    Ver perfil →
                  </span>
                </Link>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

export default FollowListModal;