import React, { useState } from "react";

export default function ShortsFeedView({
  items = [],
  onLikeToggle = () => {},
  onGift10x = () => {},
  onOpenWorld = () => {},
}) {
  const [likedIds, setLikedIds] = useState({});

  const toggleLike = (id) => {
    setLikedIds((prev) => ({ ...prev, [id]: !prev[id] }));
    onLikeToggle(id);
  };

  if (!items.length) {
    return (
      <div className="shorts-snap-container" style={{ display: "grid", placeItems: "center" }}>
        <p style={{ color: "#94a3b8" }}>No Tales or Shorts in the feed yet.</p>
      </div>
    );
  }

  return (
    <div className="shorts-snap-container">
      {items.map((item) => {
        const isLiked = Boolean(likedIds[item.id]);
        const baseLikes = Number(item.likesCount ?? item.likes ?? 0);
        const displayLikes = baseLikes + (isLiked ? 1 : 0);
        const author = item.authorGodname || item.author || "Unknown God";
        const world = item.worldName || "The Kingdom of Eternal Winter";
        const concept = item.conceptTag || item.primaryConcept || "Concept";

        return (
          <article key={item.id} className="shorts-snap-card">
            <div className="shorts-action-rail">
              <button
                type="button"
                onClick={() => toggleLike(item.id)}
                title="Like"
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: "999px",
                  border: "none",
                  cursor: "pointer",
                  background: "rgba(0, 0, 0, 0.55)",
                  color: isLiked ? "#f43f5e" : "#ffffff",
                  fontSize: "1.15rem",
                }}
              >
                ♥
              </button>
              <span style={{ fontSize: "0.78rem", color: "#f8fafc" }}>{displayLikes}</span>

              <button
                type="button"
                onClick={() => onGift10x(item)}
                title="Send 10:100 DP Blessing"
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: "999px",
                  border: "1px solid rgba(245, 196, 81, 0.5)",
                  cursor: "pointer",
                  background: "rgba(245, 196, 81, 0.18)",
                  color: "#f5c451",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                }}
              >
                10:100
              </button>

              <button
                type="button"
                onClick={() => onOpenWorld(item)}
                title="Enter World"
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: "999px",
                  border: "1px solid rgba(56, 189, 248, 0.5)",
                  cursor: "pointer",
                  background: "rgba(56, 189, 248, 0.18)",
                  color: "#38bdf8",
                  fontSize: "0.78rem",
                  fontWeight: 700,
                }}
              >
                World
              </button>
            </div>

            <div style={{ maxWidth: "82%", display: "flex", flexDirection: "column", gap: "0.45rem" }}>
              <span
                style={{
                  alignSelf: "flex-start",
                  padding: "0.2rem 0.65rem",
                  borderRadius: "999px",
                  background: "rgba(56, 189, 248, 0.18)",
                  color: "#38bdf8",
                  fontSize: "0.78rem",
                  fontWeight: 600,
                }}
              >
                #{concept}
              </span>
              <strong style={{ color: "#f5c451", fontSize: "1rem" }}>@{author}</strong>
              <h3 style={{ margin: 0, color: "#ffffff", fontSize: "1.3rem" }}>{item.title}</h3>
              <p style={{ margin: 0, color: "#cbd5e1", fontSize: "0.92rem", lineHeight: 1.45 }}>
                {item.body || item.content || ""}
              </p>
              <button
                type="button"
                onClick={() => onOpenWorld(item)}
                style={{
                  alignSelf: "flex-start",
                  marginTop: "0.25rem",
                  background: "transparent",
                  border: "none",
                  padding: 0,
                  color: "#94a3b8",
                  fontSize: "0.82rem",
                  cursor: "pointer",
                }}
              >
                World: {world} →
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
