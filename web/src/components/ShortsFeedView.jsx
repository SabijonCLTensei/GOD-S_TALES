import React, { useState, useRef, useEffect, useMemo } from "react";
import { Heart, Star, MessageSquare, Globe, Volume2, VolumeX, Play } from "lucide-react";
import { api, resolveMediaUrl } from "../api";

function getItemId(item) {
  return (
    item.id ||
    item.key ||
    (item.post_id ? `hp-${item.post_id}` : null) ||
    (item.tale_id ? `tale-${item.tale_id}` : null) ||
    (item.media_id ? `media-${item.media_id}` : null) ||
    "unknown"
  );
}

function getItemKind(item) {
  if (item.kind) return item.kind;
  if (item.post_id) return "HEAVENLY_POST";
  if (item.tale_id) return "TALE";
  return "MEDIA";
}

function getTargetId(item) {
  return item.post_id || item.tale_id || item.media_id || item.id;
}

export default function ShortsFeedView({
  activeGod = null,
  items = [],
  onLikeToggle = () => {},
  onFollowAuthor = null,
  onDivineBundle = () => {},
  onOpenWorld = () => {},
  onOpenGod = () => {},
  onNotify = null,
  notify = null
}) {
  const emitNotify = onNotify || notify || (() => {});

  const [mode, setMode] = useState("PANTHEON"); // PANTHEON | FOLLOWING | WORLDS
  const [likedMap, setLikedMap] = useState({});
  const [followedMap, setFollowedMap] = useState({});

  useEffect(() => {
    api.getSocialOverview()
      .then((res) => {
        const map = {};
        (res.angels_following || res.following || []).forEach((g) => {
          const id = g.followed_god_id || g.god_id;
          if (id) map[id] = true;
        });
        setFollowedMap((prev) => ({ ...map, ...prev }));
      })
      .catch(() => {});
  }, [activeGod?.god_id]);
  const [expandedMap, setExpandedMap] = useState({});
  const [burstMap, setBurstMap] = useState({});
  const [pausedMap, setPausedMap] = useState({});
  const [muted, setMuted] = useState(false);
  const [activeId, setActiveId] = useState(null);

  const [activeCommentsItem, setActiveCommentsItem] = useState(null);
  const [commentInput, setCommentInput] = useState("");
  const [commentsList, setCommentsList] = useState([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [bundleInFlight, setBundleInFlight] = useState({});
  const [followInFlight, setFollowInFlight] = useState({});

  const containerRef = useRef(null);
  const videoRefs = useRef({});
  const cardRefs = useRef({});
  const clickTimerRef = useRef({});
  const bundleInFlightRef = useRef({});

  const filteredItems = useMemo(() => {
    if (mode === "WORLDS") {
      return items.filter((it) => Boolean(it.worldId || it.world_id));
    }
    if (mode === "FOLLOWING") {
      return items.filter((it) => {
        const authorId = it.authorGodId || it.author_god_id || it.revealed_author_god_id || it.revealed_uploader_god_id;
        return Boolean(authorId && (followedMap[authorId] || authorId === activeGod?.god_id));
      });
    }
    return items;
  }, [items, mode, followedMap, activeGod?.god_id]);

  // Reset scroll index cleanly on mode switch
  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTo({ top: 0, behavior: "auto" });
    }
    const first = filteredItems[0];
    setActiveId(first ? getItemId(first) : null);
  }, [mode, filteredItems.length]);

  // Windowed video lifecycle: only the snapped active card plays; off-screen videos pause
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return undefined;
    const root = containerRef.current;
    if (!root) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = entry.target.getAttribute("data-short-id");
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            setActiveId(id);
          }
        }
      },
      { root, threshold: [0.6] }
    );

    Object.values(cardRefs.current).forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [filteredItems]);

  useEffect(() => {
    Object.entries(videoRefs.current).forEach(([id, vid]) => {
      if (!vid) return;
      if (id === activeId && !pausedMap[id]) {
        vid.play().catch(() => {});
      } else {
        vid.pause();
      }
    });
  }, [activeId, pausedMap, filteredItems]);

  // Close comments modal on Escape without touching scroll position
  useEffect(() => {
    if (!activeCommentsItem) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setActiveCommentsItem(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeCommentsItem]);

  const handleVideoTap = (id) => {
    if (clickTimerRef.current[id]) {
      clearTimeout(clickTimerRef.current[id]);
    }
    clickTimerRef.current[id] = setTimeout(() => {
      const vid = videoRefs.current[id];
      if (!vid) return;
      if (vid.paused) {
        vid.play().catch(() => {});
        setPausedMap((prev) => ({ ...prev, [id]: false }));
      } else {
        vid.pause();
        setPausedMap((prev) => ({ ...prev, [id]: true }));
      }
    }, 240);
  };

  const handleDoubleTap = (item, e) => {
    e.preventDefault();
    const id = getItemId(item);
    // Cancel pending single-tap pause so double-tap never accidentally pauses video
    if (clickTimerRef.current[id]) {
      clearTimeout(clickTimerRef.current[id]);
      delete clickTimerRef.current[id];
    }
    setBurstMap((prev) => ({ ...prev, [id]: Date.now() }));
    const wasLiked = likedMap[id] ?? Boolean(item.isLiked);
    if (!wasLiked) {
      setLikedMap((prev) => ({ ...prev, [id]: true }));
      Promise.resolve(onLikeToggle(id)).catch(() => {
        setLikedMap((prev) => ({ ...prev, [id]: false }));
      });
    }
  };

  const handleFollow = async (authorId, authorLabel) => {
    if (!authorId || authorId === activeGod?.god_id || followInFlight[authorId]) return;
    setFollowInFlight((prev) => ({ ...prev, [authorId]: true }));
    const prevFollowed = Boolean(followedMap[authorId]);
    setFollowedMap((prev) => ({ ...prev, [authorId]: true }));
    try {
      if (onFollowAuthor) {
        await onFollowAuthor(authorId);
      } else {
        await api.followAngel(authorId);
      }
      emitNotify(`Following @${authorLabel} as an Angel!`);
    } catch (err) {
      const msg = String(err.message || "");
      if (!msg.toLowerCase().includes("already an angel")) {
        setFollowedMap((prev) => ({ ...prev, [authorId]: prevFollowed }));
        emitNotify(msg || "Failed to follow creator.");
      } else {
        emitNotify(`Already following @${authorLabel}.`);
      }
    } finally {
      setFollowInFlight((prev) => ({ ...prev, [authorId]: false }));
    }
  };

  const executeDivineBundle = async (item) => {
    const id = getItemId(item);
    if (bundleInFlightRef.current[id]) return;
    bundleInFlightRef.current[id] = true;
    setBundleInFlight((prev) => ({ ...prev, [id]: true }));

    const authorId = item.authorGodId || item.author_god_id || item.revealed_author_god_id || item.revealed_uploader_god_id;
    const isSelf = Boolean(activeGod?.god_id && authorId && authorId === activeGod.god_id);
    const prevLiked = likedMap[id] ?? Boolean(item.isLiked);
    const prevFollowed = Boolean(authorId && followedMap[authorId]);

    // Optimistic state (single source — do NOT double-call onLikeToggle here!)
    if (!prevLiked) setLikedMap((prev) => ({ ...prev, [id]: true }));
    if (!isSelf && authorId && !prevFollowed) setFollowedMap((prev) => ({ ...prev, [authorId]: true }));

    try {
      const res = await onDivineBundle(item);
      if (res && typeof res === "object") {
        if (!res.liked) setLikedMap((prev) => ({ ...prev, [id]: prevLiked }));
        if (!isSelf && authorId && !res.followed) {
          setFollowedMap((prev) => ({ ...prev, [authorId]: prevFollowed }));
        }
        if (res.isSelf || isSelf) {
          emitNotify(res.errors?.length ? `Self-post liked (partial issue: ${res.errors.join("; ")})` : "Liked your own post (self-gift & self-follow skipped).");
        } else if (res.errors?.length) {
          const parts = [];
          if (res.liked) parts.push("Liked");
          if (res.gifted) parts.push("10:100 DP sent");
          if (res.followed) parts.push("Followed");
          emitNotify(`Partial Bundle (${parts.join(" · ") || "none"}) — ${res.errors.join("; ")}`);
        } else {
          emitNotify(`Divine Bundle → @${item.authorGodname || item.authorLabel || "God"}: Liked · 10:100 DP Blessing · Followed!`);
        }
      } else {
        emitNotify(`Divine Bundle → @${item.authorGodname || item.authorLabel || "God"} complete!`);
      }
    } catch (err) {
      setLikedMap((prev) => ({ ...prev, [id]: prevLiked }));
      if (!isSelf && authorId) {
        setFollowedMap((prev) => ({ ...prev, [authorId]: prevFollowed }));
      }
      emitNotify(err.message || "Divine Bundle failed. State rolled back.");
    } finally {
      bundleInFlightRef.current[id] = false;
      setBundleInFlight((prev) => ({ ...prev, [id]: false }));
    }
  };

  const openComments = async (item) => {
    setActiveCommentsItem(item);
    setCommentsList([]);
    setCommentsLoading(true);
    try {
      const kind = getItemKind(item);
      const targetId = getTargetId(item);
      const wId = item.worldId || item.world_id;
      let res = { comments: [] };
      if (kind === "HEAVENLY_POST") {
        res = await api.getHeavenlyPostComments(targetId);
      } else if (kind === "TALE" && wId) {
        res = await api.getTaleComments(wId, targetId);
      } else if (kind === "MEDIA" && wId) {
        res = await api.getMediaComments(wId, targetId);
      }
      setCommentsList(res.comments || []);
    } catch (err) {
      emitNotify(err.message || "Failed to load comments.");
    } finally {
      setCommentsLoading(false);
    }
  };

  const submitComment = async () => {
    const body = commentInput.trim();
    if (!body || !activeCommentsItem) return;
    try {
      const kind = getItemKind(activeCommentsItem);
      const targetId = getTargetId(activeCommentsItem);
      const wId = activeCommentsItem.worldId || activeCommentsItem.world_id;
      let res = {};
      if (kind === "HEAVENLY_POST") {
        res = await api.addHeavenlyPostComment(targetId, body);
      } else if (kind === "TALE" && wId) {
        res = await api.addTaleComment(wId, targetId, body);
      } else if (kind === "MEDIA" && wId) {
        res = await api.addMediaComment(wId, targetId, body);
      }
      const created = res.comment || { author_label: activeGod?.godname || "You", body };
      setCommentsList((prev) => [...prev, created]);
      setCommentInput("");
      emitNotify("Comment posted!");
    } catch (err) {
      emitNotify(err.message || "Failed to post comment.");
    }
  };

  return (
    <div style={{ position: "relative" }}>
      {/* Top Mode Switcher */}
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          gap: "0.45rem",
          marginBottom: "0.65rem"
        }}
      >
        {[
          { key: "FOLLOWING", label: "Following" },
          { key: "PANTHEON", label: "Pantheon" },
          { key: "WORLDS", label: "Worlds" }
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            className={`btn btn-pill ${mode === tab.key ? "btn-primary" : "btn-ghost"}`}
            onClick={() => setMode(tab.key)}
            style={{ padding: "0.3rem 0.85rem", fontSize: "0.82rem" }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {!filteredItems.length ? (
        <div className="shorts-snap-container" style={{ display: "grid", placeItems: "center" }}>
          <p style={{ color: "#94a3b8", fontSize: "1.02rem" }}>
            {mode === "FOLLOWING" ? "Follow creators to see their Shorts here." : "No Tales or Shorts in this celestial feed yet."}
          </p>
        </div>
      ) : (
        <div ref={containerRef} className="shorts-snap-container">
          {filteredItems.map((item) => {
            const id = getItemId(item);
            const isLiked = likedMap[id] ?? Boolean(item.isLiked);
            const baseLikes = Number(item.likesCount ?? item.likes_count ?? item.likes ?? 0);
            const delta = isLiked === Boolean(item.isLiked) ? 0 : isLiked ? 1 : -1;
            const displayLikes = Math.max(0, baseLikes + delta);
            const author = item.authorGodname || item.authorLabel || item.author || "Unknown God";
            const authorId = item.authorGodId || item.author_god_id || item.revealed_author_god_id || item.revealed_uploader_god_id;
            const isSelf = Boolean(activeGod?.god_id && authorId && authorId === activeGod.god_id);
            const isFollowed = Boolean(authorId && followedMap[authorId]);
            const world = item.worldName || item.world_name || "Eternal Realm";
            const worldId = item.worldId || item.world_id;
            const concept = item.conceptTag || item.primaryConcept || item.primary_concept_name || "Concept";
            const mediaUrl = resolveMediaUrl(item.videoUrl || item.file_url || item.media_url);
            const isVideo =
              mediaUrl.toLowerCase().endsWith(".mp4") ||
              mediaUrl.toLowerCase().endsWith(".webm") ||
              item.mediaType === "VIDEO" ||
              item.media_type === "VIDEO";
            const isExpanded = Boolean(expandedMap[id]);
            const hasBurst = Boolean(burstMap[id]);
            const isInFlight = Boolean(bundleInFlight[id]);
            const isPaused = Boolean(pausedMap[id]);

            return (
              <article
                key={id}
                data-short-id={id}
                ref={(el) => {
                  if (el) cardRefs.current[id] = el;
                  else delete cardRefs.current[id];
                }}
                className="shorts-snap-card"
                onDoubleClick={(e) => handleDoubleTap(item, e)}
              >
                {/* Media Backdrop / Video Stage */}
                {isVideo && mediaUrl ? (
                  <div className="short-video-wrapper" onClick={() => handleVideoTap(id)}>
                    <video
                      ref={(el) => {
                        if (el) videoRefs.current[id] = el;
                        else delete videoRefs.current[id];
                      }}
                      src={mediaUrl}
                      className="short-video-el"
                      loop
                      muted={muted}
                      playsInline
                    />
                    {isPaused && (
                      <div className="short-play-indicator">
                        <Play size={28} color="#fff" fill="#fff" />
                      </div>
                    )}
                  </div>
                ) : mediaUrl ? (
                  <img
                    src={mediaUrl}
                    alt=""
                    style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain", background: "#000", zIndex: 0, opacity: 1 }}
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

                {/* Right-Hand TUX Action Rail */}
                <div className="shorts-action-rail">
                  {/* Creator Avatar & Live Follow '+' Pip */}
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginBottom: "0.25rem" }}>
                    <div
                      className="avatar-orb"
                      style={{ width: 46, height: 46, border: "1.5px solid #fff", background: "linear-gradient(135deg, #face15, #20d5ec)", cursor: authorId ? "pointer" : "default" }}
                      onClick={() => authorId && onOpenGod(authorId)}
                    >
                      {author.slice(0, 2).toUpperCase()}
                    </div>
                    {!isSelf && !isFollowed && authorId && (
                      <button
                        type="button"
                        disabled={Boolean(followInFlight[authorId])}
                        onClick={() => handleFollow(authorId, author)}
                        style={{ width: 20, height: 20, borderRadius: "999px", background: "#fe2c55", color: "#fff", border: "none", marginTop: "-10px", display: "grid", placeItems: "center", cursor: "pointer", fontSize: "13px", fontWeight: "bold", lineHeight: 1 }}
                        title="Follow Creator as Angel"
                      >
                        +
                      </button>
                    )}
                  </div>

                  {/* Like Toggle */}
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                    <button
                      type="button"
                      className="rail-btn"
                      onClick={() => {
                        const nextLiked = !isLiked;
                        setLikedMap((prev) => ({ ...prev, [id]: nextLiked }));
                        Promise.resolve(onLikeToggle(id)).catch(() => {
                          setLikedMap((prev) => ({ ...prev, [id]: isLiked }));
                        });
                      }}
                      style={{ color: isLiked ? "#fe2c55" : "#fff", borderColor: isLiked ? "#fe2c55" : "rgba(255,255,255,0.22)" }}
                    >
                      <Heart size={22} fill={isLiked ? "#fe2c55" : "none"} />
                    </button>
                    <span className="rail-label">{displayLikes}</span>
                  </div>

                  {/* Divine Bundle Hero Button */}
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                    <button
                      type="button"
                      className="rail-btn"
                      onClick={() => executeDivineBundle(item)}
                      disabled={isInFlight}
                      title="Single-Button Divine Bundle (Like + 10:100 DP + Follow)"
                      style={{
                        background: "#face15",
                        borderColor: "#face15",
                        color: "#000000",
                        opacity: isInFlight ? 0.65 : 1
                      }}
                    >
                      <Star size={22} fill={isInFlight ? "none" : "#000000"} />
                    </button>
                    <span className="rail-label" style={{ color: "#face15" }}>{isInFlight ? "Sending…" : "10:100"}</span>
                  </div>

                  {/* Comments / Convo Drawer */}
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                    <button
                      type="button"
                      className="rail-btn"
                      onClick={() => openComments(item)}
                    >
                      <MessageSquare size={20} />
                    </button>
                    <span className="rail-label">{item.commentsCount ?? item.comments_count ?? 0}</span>
                  </div>

                  {/* Enter World */}
                  {worldId && (
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                      <button
                        type="button"
                        className="rail-btn"
                        onClick={() => onOpenWorld(worldId)}
                        style={{ borderColor: "rgba(32,213,236,0.45)", background: "rgba(32,213,236,0.16)" }}
                      >
                        <Globe size={20} color="#20d5ec" />
                      </button>
                      <span className="rail-label" style={{ color: "#20d5ec" }}>World</span>
                    </div>
                  )}
                </div>

                {/* Bottom-Left Metadata Overlay */}
                <div style={{ zIndex: 3, position: "relative", paddingRight: "4.5rem" }}>
                  <span className="badge badge-cyan" style={{ marginBottom: "0.35rem" }}>
                    #{concept}
                  </span>
                  <h4 style={{ margin: "0.15rem 0 0.2rem 0", color: "#face15", fontSize: "0.98rem", fontWeight: 700 }}>
                    @{author}
                  </h4>
                  <h2 style={{ margin: "0 0 0.35rem 0", color: "#ffffff", fontSize: "1.22rem", fontWeight: 700, lineHeight: 1.25 }}>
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
                    {item.body || item.excerpt || item.content || ""}
                  </p>
                  {worldId && (
                    <button
                      type="button"
                      onClick={() => onOpenWorld(worldId)}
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
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Interactive Live Comments Drawer Modal (preserves scroll position) */}
      {activeCommentsItem && (
        <div className="modal-backdrop" onClick={() => setActiveCommentsItem(null)}>
          <div className="modal-card card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
              <h3 style={{ margin: 0, color: "var(--gold)" }}>Comments • {activeCommentsItem.title}</h3>
              <button className="btn btn-ghost btn-pill" onClick={() => setActiveCommentsItem(null)}>Close</button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", maxHeight: "320px", overflowY: "auto", marginBottom: "1rem" }}>
              {commentsLoading ? (
                <p style={{ color: "var(--text-muted)", fontSize: "0.9rem", textAlign: "center", padding: "1.5rem 0" }}>Loading whispers…</p>
              ) : commentsList.length === 0 ? (
                <p style={{ color: "var(--text-muted)", fontSize: "0.9rem", textAlign: "center", padding: "1.5rem 0" }}>
                  No whispers in this thread yet. Be the first God to comment!
                </p>
              ) : (
                commentsList.map((c, i) => (
                  <div key={c.comment_id || i} className="card" style={{ padding: "0.75rem", margin: 0 }}>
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
                onKeyDown={(e) => { if (e.key === "Enter") submitComment(); }}
                style={{ margin: 0 }}
              />
              <button type="button" className="btn btn-primary" onClick={submitComment}>
                Send
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
