import React, { useState, useRef } from "react";
import { Heart, Star, MessageSquare, Globe, UserPlus, Check, Volume2, VolumeX, Play, Pause } from "lucide-react";
import { resolveMediaUrl } from "../api";

export default function ShortsFeedView({
  items = [],
  onLikeToggle = () => {},
  onDivineBundle = () => {},
  onOpenWorld = () => {},
  onOpenGod = () => {},
  onNotify = () => {}
}) {
  const [likedMap, setLikedMap] = useState({});
  const [followedMap, setFollowedMap] = useState({});
  const [expandedMap, setExpandedMap] = useState({});
  const [burstMap, setBurstMap] = useState({});
  const [playingMap, setPlayingMap] = useState({});
  const [muted, setMuted] = useState(false);
  const [activeCommentsItem, setActiveCommentsItem] = useState(null);
  const [commentInput, setCommentInput] = useState("");
  const [commentsList, setCommentsList] = useState([]);
  const [bundleInFlight, setBundleInFlight] = useState({});

  const videoRefs = useRef({});

  const handleDoubleTap = (item, e) => {
    e.preventDefault();
    const id = item.id;
    // Trigger heart burst
    setBurstMap((prev) => ({ ...prev, [id]: Date.now() }));
    if (!likedMap[id]) {
      setLikedMap((prev) => ({ ...prev, [id]: true }));
      onLikeToggle(id);
    }
  };

  const togglePlay = (id) => {
    const vid = videoRefs.current[id];
    if (vid) {
      if (vid.paused) {
        vid.play().catch(() => {});
        setPlayingMap((prev) => ({ ...prev, [id]: true }));
      } else {
        vid.pause();
        setPlayingMap((prev) => ({ ...prev, [id]: false }));
      }
    }
  };

  const executeDivineBundle = async (item) => {
    const id = item.id;
    if (bundleInFlight[id]) return;
    setBundleInFlight((prev) => ({ ...prev, [id]: true }));

    try {
      // 1. Optimistic Like
      const wasLiked = Boolean(likedMap[id]);
      if (!wasLiked) {
        setLikedMap((prev) => ({ ...prev, [id]: true }));
        onLikeToggle(id);
      }

      // 2. 10:100 DP Blessing Gift & Follow
      const res = await onDivineBundle(item);

      // 3. Follow Author
      const authorId = item.authorGodId || item.author_god_id;
      if (authorId) {
        setFollowedMap((prev) => ({ ...prev, [authorId]: true }));
      }

      onNotify(`✨ Divine Bundle → @${item.authorGodname || "God"}: Liked · 10:100 DP Blessing · Followed!`);
    } catch (err) {
      onNotify(err.message || "Divine Bundle failed. Please check DP balance.");
    } finally {
      setBundleInFlight((prev) => ({ ...prev, [id]: false }));
    }
  };

  if (!items.length) {
    return (
      <div className="shorts-snap-container" style={{ display: "grid", placeItems: "center" }}>
        <p style={{ color: "#94a3b8", fontSize: "1.05rem" }}>No Tales or Shorts in the celestial feed yet.</p>
      </div>
    );
  }

  return (
    <div className="shorts-snap-container">
      {items.map((item, idx) => {
        const id = item.id;
        const isLiked = Boolean(likedMap[id]);
        const baseLikes = Number(item.likesCount ?? item.likes ?? 0);
        const displayLikes = baseLikes + (isLiked ? 1 : 0);
        const author = item.authorGodname || item.author || "Unknown God";
        const authorId = item.authorGodId || item.author_god_id;
        const isFollowed = Boolean(followedMap[authorId]);
        const world = item.worldName || "Eternal Realm";
        const concept = item.conceptTag || item.primaryConcept || "Concept";
        const mediaUrl = resolveMediaUrl(item.videoUrl || item.file_url);
        const isVideo = mediaUrl.endsWith(".mp4") || mediaUrl.endsWith(".webm") || item.mediaType === "VIDEO";
        const isExpanded = Boolean(expandedMap[id]);
        const hasBurst = Boolean(burstMap[id]);
        const isInFlight = Boolean(bundleInFlight[id]);

        return (
          <article
            key={id}
            className="shorts-snap-card"
            onDoubleClick={(e) => handleDoubleTap(item, e)}
          >
            {/* Media Backdrop / Video Stage */}
            {isVideo ? (
              <video
                ref={(el) => { if (el) videoRefs.current[id] = el; }}
                src={mediaUrl}
                className="short-video-el"
                style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", zIndex: 0 }}
                loop
                muted={muted}
                playsInline
                autoPlay={idx === 0}
                onClick={() => togglePlay(id)}
              />
            ) : mediaUrl ? (
              <img
                src={mediaUrl}
                alt=""
                style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", zIndex: 0, opacity: 0.82 }}
              />
            ) : (
              <div style={{ position: "absolute", inset: 0, background: "radial-gradient(circle at center, #1e1b4b 0%, #090b14 100%)", zIndex: 0 }} />
            )}

            {/* Gradient Scrim Overlay */}
            <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(9,11,20,0.4) 0%, rgba(9,11,20,0.1) 40%, rgba(5,7,20,0.92) 100%)", zIndex: 1, pointerEvents: "none" }} />

            {/* Double-Tap Heart Burst Animation */}
            {hasBurst && (
              <div key={burstMap[id]} className="heart-burst-overlay">
                ♥
              </div>
            )}

            {/* Mute toggle pill */}
            <button
              type="button"
              className="mute-pill"
              onClick={() => setMuted(!muted)}
              title={muted ? "Unmute" : "Mute"}
            >
              {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>

            {/* Right-Hand Action Rail */}
            <div className="shorts-action-rail" style={{ zIndex: 3, position: "absolute", right: "1rem", bottom: "5.5rem" }}>
              {/* Creator Avatar & Quick Follow */}
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginBottom: "0.5rem" }}>
                <div
                  className="avatar-orb"
                  style={{ width: 48, height: 48, background: "linear-gradient(135deg, #f5c451, #7c8cff)", cursor: "pointer" }}
                  onClick={() => authorId && onOpenGod(authorId)}
                >
                  {author.slice(0, 2).toUpperCase()}
                </div>
                {!isFollowed && authorId && (
                  <button
                    type="button"
                    onClick={() => setFollowedMap((prev) => ({ ...prev, [authorId]: true }))}
                    style={{ width: 22, height: 22, borderRadius: "999px", background: "#f43f5e", color: "#fff", border: "none", marginTop: "-11px", display: "grid", placeItems: "center", cursor: "pointer", fontSize: "12px", fontWeight: "bold" }}
                    title="Follow Creator"
                  >
                    +
                  </button>
                )}
              </div>

              {/* Like Toggle */}
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                <button
                  type="button"
                  className="rail-btn animate-icon-pulse"
                  onClick={() => {
                    setLikedMap((prev) => ({ ...prev, [id]: !isLiked }));
                    onLikeToggle(id);
                  }}
                  style={{ color: isLiked ? "#f43f5e" : "#fff", borderColor: isLiked ? "#f43f5e" : "rgba(255,255,255,0.22)" }}
                >
                  <Heart size={22} fill={isLiked ? "#f43f5e" : "none"} />
                </button>
                <span className="rail-label">{displayLikes}</span>
              </div>

              {/* Divine Bundle Hero Button */}
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                <button
                  type="button"
                  className="rail-btn animate-icon-pulse"
                  onClick={() => executeDivineBundle(item)}
                  disabled={isInFlight}
                  title="Single-Button Divine Bundle (Like + 10:100 DP + Follow)"
                  style={{
                    background: "linear-gradient(135deg, #f5c451 0%, #d99b26 100%)",
                    borderColor: "#f5c451",
                    color: "#0b0e17",
                    boxShadow: "0 0 20px rgba(245,196,81,0.45)"
                  }}
                >
                  <Star size={22} fill={isInFlight ? "none" : "#0b0e17"} />
                </button>
                <span className="rail-label" style={{ color: "#f5c451" }}>{isInFlight ? "Blessing..." : "Divine 10:100"}</span>
              </div>

              {/* Comments / Convo Drawer */}
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                <button
                  type="button"
                  className="rail-btn"
                  onClick={() => setActiveCommentsItem(item)}
                >
                  <MessageSquare size={20} />
                </button>
                <span className="rail-label">{item.commentsCount || 0}</span>
              </div>

              {/* Enter World */}
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                <button
                  type="button"
                  className="rail-btn"
                  onClick={() => onOpenWorld(item)}
                  style={{ borderColor: "rgba(56,189,248,0.45)", background: "rgba(56,189,248,0.15)" }}
                >
                  <Globe size={20} color="#38bdf8" />
                </button>
                <span className="rail-label" style={{ color: "#38bdf8" }}>World</span>
              </div>
            </div>

            {/* Bottom-Left Metadata Overlay */}
            <div style={{ zIndex: 3, position: "relative", paddingRight: "4.5rem" }}>
              <span className="badge badge-cyan" style={{ marginBottom: "0.35rem" }}>
                #{concept}
              </span>
              <h4 style={{ margin: "0.2rem 0 0.25rem 0", color: "#f5c451", fontFamily: "Cinzel, serif", fontSize: "1.1rem" }}>
                @{author}
              </h4>
              <h2 style={{ margin: "0 0 0.4rem 0", color: "#f8fafc", fontFamily: "Cinzel, serif", fontSize: "1.35rem" }}>
                {item.title}
              </h2>
              <p
                style={{
                  margin: 0,
                  color: "#cbd5e1",
                  fontSize: "0.92rem",
                  lineHeight: 1.5,
                  display: "-webkit-box",
                  WebkitLineClamp: isExpanded ? "unset" : 3,
                  WebkitBoxOrient: "vertical",
                  overflow: "hidden",
                  cursor: "pointer"
                }}
                onClick={() => setExpandedMap((prev) => ({ ...prev, [id]: !isExpanded }))}
                title="Tap to expand/collapse"
              >
                {item.body || item.content || ""}
              </p>
              <button
                type="button"
                onClick={() => onOpenWorld(item)}
                style={{
                  background: "transparent",
                  border: "none",
                  padding: 0,
                  color: "var(--gold)",
                  fontSize: "0.84rem",
                  fontWeight: 700,
                  cursor: "pointer",
                  marginTop: "0.45rem",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.25rem"
                }}
              >
                World: {world} →
              </button>
            </div>
          </article>
        );
      })}

      {/* Interactive Comments Drawer Modal */}
      {activeCommentsItem && (
        <div className="modal-backdrop" onClick={() => setActiveCommentsItem(null)}>
          <div className="modal-card card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
              <h3 style={{ margin: 0, color: "var(--gold)" }}>Comments • {activeCommentsItem.title}</h3>
              <button className="btn btn-ghost btn-pill" onClick={() => setActiveCommentsItem(null)}>Close</button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", maxHeight: "320px", overflowY: "auto", marginBottom: "1rem" }}>
              {commentsList.length === 0 ? (
                <p style={{ color: "var(--text-muted)", fontSize: "0.9rem", textAlign: "center", padding: "1.5rem 0" }}>
                  No whispers in this thread yet. Be the first God to comment!
                </p>
              ) : (
                commentsList.map((c, i) => (
                  <div key={i} className="card" style={{ padding: "0.75rem", margin: 0 }}>
                    <strong style={{ color: "var(--cyan)", fontSize: "0.85rem" }}>@{c.author_label || c.author_godname || "God"}</strong>
                    <p style={{ margin: "0.25rem 0 0 0", fontSize: "0.9rem", color: "var(--text-main)" }}>{c.body}</p>
                  </div>
                ))
              )}
            </div>

            <div style={{ display: "flex", gap: "0.5rem" }}>
              <input
                type="text"
                className="input"
                placeholder="Whisper a comment..."
                value={commentInput}
                onChange={(e) => setCommentInput(e.target.value)}
                style={{ margin: 0 }}
              />
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  if (!commentInput.trim()) return;
                  setCommentsList((prev) => [...prev, { author_label: "You", body: commentInput.trim() }]);
                  setCommentInput("");
                  onNotify("Comment posted successfully!");
                }}
              >
                Send
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
