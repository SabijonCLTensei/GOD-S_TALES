import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Heart, MessageCircle, Gift, Globe, Share2, ChevronUp, ChevronDown,
  BookOpen, Film, FileText, Sparkles, X, Send, Bookmark, Repeat2
} from "lucide-react";
import { api, resolveMediaUrl } from "../api";
import VideoPlayer from "./VideoPlayer";
import {
  buildSvgCoverDataUri,
  formatRelativeTime,
  getConceptGradient
} from "../utils/cosmicArt";

export default function ShortsFeedView({
  activeGod,
  items,
  savedBookmarkKeys = new Set(),
  onOpenGod,
  onOpenWorld,
  onRefreshFeed,
  onRefreshDashboard,
  notify
}) {
  const viewportRef = useRef(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [videosOnly, setVideosOnly] = useState(false);
  const [muted, setMuted] = useState(true);
  const [commentsDrawer, setCommentsDrawer] = useState(null);
  const [commentsList, setCommentsList] = useState([]);
  const [commentText, setCommentText] = useState("");
  const [giftTarget, setGiftTarget] = useState(null);
  const [giftAmount, setGiftAmount] = useState(10);

  const visibleItems = useMemo(() => {
    if (!videosOnly) return items;
    return items.filter((i) => i.media_type === "VIDEO" || i.post_type === "VIDEO");
  }, [items, videosOnly]);

  useEffect(() => {
    setActiveIndex(0);
  }, [videosOnly]);

  const scrollToSlide = (idx) => {
    const clamped = Math.max(0, Math.min(visibleItems.length - 1, idx));
    setActiveIndex(clamped);
    const el = viewportRef.current;
    if (el && el.children[clamped]) {
      el.children[clamped].scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        scrollToSlide(activeIndex + 1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        scrollToSlide(activeIndex - 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIndex, visibleItems.length]);

  const handleScroll = () => {
    const el = viewportRef.current;
    if (!el || !el.clientHeight) return;
    const idx = Math.round(el.scrollTop / el.clientHeight);
    if (idx !== activeIndex && idx >= 0 && idx < visibleItems.length) {
      setActiveIndex(idx);
    }
  };

  const handleLike = async (item) => {
    try {
      const res = item.kind === "HEAVENLY_POST"
        ? await api.reactHeavenlyPost(item.post_id, "LIKE")
        : item.kind === "TALE"
        ? await api.likeTale(item.world_id, item.tale_id)
        : await api.likeMedia(item.world_id, item.media_id);
      if (res.removed) notify("Reaction removed.");
      else notify(res.already_liked ? "Already appreciated this lore." : `Liked! (+${res.dp_rewarded ?? 0.1} DP to creator)`);
      await Promise.all([onRefreshFeed(), onRefreshDashboard()]);
    } catch (err) {
      notify(err.message);
    }
  };

  const openComments = async (item) => {
    setCommentsDrawer(item);
    setCommentsList([]);
    try {
      const res = item.kind === "HEAVENLY_POST"
        ? await api.getHeavenlyPostComments(item.post_id)
        : item.kind === "TALE"
        ? await api.getTaleComments(item.world_id, item.tale_id)
        : await api.getMediaComments(item.world_id, item.media_id);
      setCommentsList(res.comments || []);
    } catch (err) {
      notify(err.message);
    }
  };

  const submitComment = async (e) => {
    e.preventDefault();
    if (!commentsDrawer || !commentText.trim()) return;
    try {
      if (commentsDrawer.kind === "HEAVENLY_POST") {
        await api.addHeavenlyPostComment(commentsDrawer.post_id, commentText.trim());
        const res = await api.getHeavenlyPostComments(commentsDrawer.post_id);
        setCommentsList(res.comments || []);
      } else if (commentsDrawer.kind === "TALE") {
        await api.addTaleComment(commentsDrawer.world_id, commentsDrawer.tale_id, commentText.trim());
        const res = await api.getTaleComments(commentsDrawer.world_id, commentsDrawer.tale_id);
        setCommentsList(res.comments || []);
      } else {
        await api.addMediaComment(commentsDrawer.world_id, commentsDrawer.media_id, commentText.trim());
        const res = await api.getMediaComments(commentsDrawer.world_id, commentsDrawer.media_id);
        setCommentsList(res.comments || []);
      }
      setCommentText("");
      onRefreshFeed();
    } catch (err) {
      notify(err.message);
    }
  };

  const handleSendGift = async (e) => {
    e.preventDefault();
    if (!giftTarget) return;
    try {
      const res = await api.sendGift10x({
        recipient_god_id: giftTarget.godId,
        spend_amount: Number(giftAmount),
        note: `Short appreciation gift for "${giftTarget.title}"`
      });
      notify(`Blessed ${giftTarget.label}: spent ${giftAmount} DP → recipient gained ${Number(res.transaction.recipient_credit)} DP!`);
      setGiftTarget(null);
      await onRefreshDashboard();
    } catch (err) {
      notify(err.message);
    }
  };

  const handleBookmark = async (item) => {
    try {
      const targetId = item.post_id || item.tale_id || item.media_id;
      const res = await api.toggleBookmark({
        target_type: item.kind,
        target_id: targetId,
        title: item.title || item.body?.slice(0, 60) || "Saved Short",
        subtitle: item.world_name || "Heavenly Realm"
      });
      notify(res.message);
      onRefreshDashboard();
    } catch (err) {
      notify(err.message);
    }
  };

  const handleEcho = async (item) => {
    try {
      const targetId = item.post_id || item.tale_id || item.media_id;
      const res = await api.createHeavenlyPost({
        body: "",
        post_type: "TEXT",
        echo_target_type: item.kind,
        echo_target_id: targetId
      });
      notify(res.message || "Echoed to Pantheon Feed!");
      await onRefreshFeed();
    } catch (err) {
      notify(err.message);
    }
  };

  const handleShare = async (item) => {
    const shareText = `${item.title || "Cosmic Dispatch"} — ${item.world_name || "Heavenly Realm"} (${item.authorLabel}) on GOD'S TALES`;
    try {
      await navigator.clipboard.writeText(shareText);
      notify("Copied lore snippet to clipboard!");
    } catch {
      notify(shareText);
    }
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "center", gap: "0.5rem", marginBottom: "0.75rem" }}>
        <button className={`btn btn-pill ${!videosOnly ? "btn-primary" : ""}`} onClick={() => setVideosOnly(false)}>
          All Shorts ({items.length})
        </button>
        <button className={`btn btn-pill ${videosOnly ? "btn-primary" : ""}`} onClick={() => setVideosOnly(true)}>
          <Film size={14} /> Videos Only
        </button>
      </div>

      {visibleItems.length === 0 ? (
        <div className="card" style={{ textAlign: "center", padding: "2.5rem" }}>
          <Sparkles size={28} color="var(--gold)" />
          <h3>No Celestial Shorts Yet</h3>
          <p style={{ color: "var(--text-muted)" }}>Post a video or story in Pantheon Feed to illuminate the Shorts stream.</p>
        </div>
      ) : (
        <div className="shorts-shell">
          <div className="shorts-viewport" ref={viewportRef} onScroll={handleScroll}>
            {visibleItems.map((item, idx) => {
              const grad = getConceptGradient(item.primary_concept_name);
              const isVideo = item.media_type === "VIDEO" || item.post_type === "VIDEO";
              const isImage = item.media_type === "IMAGE" || item.post_type === "IMAGE";
              const mediaUrl = resolveMediaUrl(item.file_url || item.media_url);
              const backdropUrl = isImage && mediaUrl
                ? mediaUrl
                : buildSvgCoverDataUri(item.title || item.authorLabel, item.world_name || "Heavenly Realm", item.primary_concept_name);
              const creatorGodId = item.kind === "HEAVENLY_POST"
                ? item.author_god_id
                : item.kind === "TALE"
                ? item.revealed_author_god_id
                : item.revealed_uploader_god_id;
              const canGiftCreator = Boolean(creatorGodId && creatorGodId !== activeGod?.god_id);
              const itemId = item.post_id || item.tale_id || item.media_id;
              const isSaved = savedBookmarkKeys.has(`${item.kind}:${itemId}`);

              return (
                <section
                  key={item.key}
                  className="short-slide"
                  style={{ background: grad.background }}
                >
                  {isVideo && mediaUrl ? (
                    <VideoPlayer
                      url={mediaUrl}
                      title={item.title || "Video Short"}
                      description={item.description || item.body}
                      conceptName={item.primary_concept_name}
                      variant="short"
                      isActive={idx === activeIndex}
                      muted={muted}
                      onToggleMute={() => setMuted((m) => !m)}
                    />
                  ) : (
                    <img className="short-media-backdrop" src={backdropUrl} alt={item.title || "Short"} />
                  )}
                  <div className="short-gradient-scrim" />

                  <div className="short-content-layer" style={{ pointerEvents: isVideo ? "none" : "auto" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", flexWrap: "wrap", pointerEvents: "auto" }}>
                      <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                        <span className="badge badge-gold">
                          {item.kind === "TALE" ? <BookOpen size={12} /> : isVideo ? <Film size={12} /> : <FileText size={12} />}
                          {item.kind === "TALE" ? item.canon_status : item.media_type || item.post_type}
                        </span>
                        {item.primary_concept_name && <span className="badge badge-cyan">{item.primary_concept_name}</span>}
                        <span className="badge">{item.world_name || "Heavenly Realm"}</span>
                      </div>
                      <span className="badge" style={{ opacity: 0.85 }}>{idx + 1} / {visibleItems.length}</span>
                    </div>

                    {!isVideo && (
                      <div style={{ margin: "auto 0", padding: "0.75rem 0" }}>
                        <div style={{ fontSize: "0.76rem", color: "var(--emerald)", fontWeight: 700, marginBottom: "0.45rem" }}>
                          ✦ {item.recommendation_reason}
                        </div>

                        {isImage && mediaUrl && (
                          <img
                            src={mediaUrl}
                            alt={item.title || "Short image"}
                            style={{ width: "100%", maxHeight: 245, objectFit: "cover", borderRadius: 14, border: "1px solid rgba(255,255,255,0.2)", marginBottom: "0.65rem" }}
                          />
                        )}

                        {(item.media_type === "DOCUMENT" || item.post_type === "DOCUMENT" || (item.kind === "HEAVENLY_POST" && item.post_type === "TEXT")) && (
                          <div className="card" style={{ background: "rgba(14, 18, 36, 0.82)", borderColor: "rgba(245, 196, 81, 0.35)", marginBottom: "0.65rem" }}>
                            <p className="tale-reader-body" style={{ fontSize: "0.96rem", margin: 0 }}>
                              {item.body || item.description}
                            </p>
                          </div>
                        )}

                        {item.kind === "TALE" && (
                          <div className="card" style={{ background: "rgba(10, 14, 30, 0.72)", borderColor: "rgba(245, 196, 81, 0.28)", marginBottom: "0.5rem" }}>
                            {item.chapter_title && (
                              <div style={{ fontSize: "0.78rem", color: "var(--gold)", fontWeight: 700, marginBottom: "0.3rem" }}>
                                {item.chapter_title}
                              </div>
                            )}
                            <p className="tale-reader-body" style={{ margin: 0 }}>
                              “{item.excerpt || item.summary}”
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="short-bottom-grid" style={{ pointerEvents: "auto" }}>
                      <div style={{ minWidth: 0 }}>
                        {item.title && <h2 style={{ margin: "0 0 0.3rem", fontSize: "1.3rem" }}>{item.title}</h2>}
                        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap", fontSize: "0.85rem" }}>
                          {creatorGodId ? (
                            <button
                              className="btn btn-pill"
                              style={{ padding: "0.25rem 0.65rem" }}
                              onClick={() => onOpenGod(creatorGodId)}
                            >
                              ✦ {item.authorLabel}
                            </button>
                          ) : (
                            <span className="badge">🎭 {item.authorLabel}</span>
                          )}
                          <span style={{ color: "var(--text-muted)" }}>{formatRelativeTime(item.created_at)}</span>
                        </div>
                        {(item.summary || (isVideo && (item.body || item.description))) && (
                          <p style={{ margin: "0.4rem 0 0", fontSize: "0.84rem", color: "#cbd5e1" }}>
                            {item.summary || item.body || item.description}
                          </p>
                        )}
                      </div>

                      <div className="short-action-rail">
                        <div>
                          <button className="rail-btn" onClick={() => handleLike(item)} title="Like (+0.1 DP)">
                            <Heart size={20} color="var(--rose)" />
                          </button>
                          <div className="rail-label">{item.likes_count || 0}</div>
                        </div>

                        <div>
                          <button className="rail-btn" onClick={() => openComments(item)} title="Comments">
                            <MessageCircle size={20} color="var(--cyan)" />
                          </button>
                          <div className="rail-label">{item.comments_count || 0}</div>
                        </div>

                        <div>
                          <button className="rail-btn" onClick={() => handleEcho(item)} title="Echo to Feed">
                            <Repeat2 size={18} color="var(--emerald)" />
                          </button>
                          <div className="rail-label">Echo</div>
                        </div>

                        <div>
                          <button
                            className="rail-btn"
                            style={{ borderColor: isSaved ? "var(--gold)" : undefined, background: isSaved ? "rgba(245,196,81,0.25)" : undefined }}
                            onClick={() => handleBookmark(item)}
                            title="Save to Cosmic Vault"
                          >
                            <Bookmark size={18} color="var(--gold)" />
                          </button>
                          <div className="rail-label">{isSaved ? "Saved" : "Save"}</div>
                        </div>

                        {canGiftCreator && (
                          <div>
                            <button
                              className="rail-btn"
                              onClick={() => setGiftTarget({ godId: creatorGodId, label: item.authorLabel, title: item.title || "Short" })}
                              title="Send 10:100 DP Gift"
                            >
                              <Gift size={20} color="var(--gold)" />
                            </button>
                            <div className="rail-label">10:100</div>
                          </div>
                        )}

                        {item.world_id && (
                          <div>
                            <button className="rail-btn" onClick={() => onOpenWorld(item.world_id)} title="Enter World">
                              <Globe size={20} color="var(--emerald)" />
                            </button>
                            <div className="rail-label">World</div>
                          </div>
                        )}

                        <div>
                          <button className="rail-btn" onClick={() => handleShare(item)} title="Share Lore">
                            <Share2 size={18} />
                          </button>
                          <div className="rail-label">Share</div>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>
              );
            })}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", alignItems: "center" }}>
            <button className="rail-btn" disabled={activeIndex <= 0} onClick={() => scrollToSlide(activeIndex - 1)} title="Previous (↑)">
              <ChevronUp size={20} />
            </button>
            <div className="badge">{activeIndex + 1}/{visibleItems.length}</div>
            <button className="rail-btn" disabled={activeIndex >= visibleItems.length - 1} onClick={() => scrollToSlide(activeIndex + 1)} title="Next (↓)">
              <ChevronDown size={20} />
            </button>
          </div>
        </div>
      )}

      {/* Comments Drawer Modal */}
      {commentsDrawer && (
        <div className="modal-backdrop" onClick={() => setCommentsDrawer(null)}>
          <div className="card modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
              <div>
                <span className="badge badge-cyan">{commentsDrawer.world_name || "Heavenly Realm"}</span>
                <h3 style={{ margin: "0.35rem 0 0" }}>Comments — {commentsDrawer.title || "Post"}</h3>
              </div>
              <button className="btn" onClick={() => setCommentsDrawer(null)}><X size={16} /></button>
            </div>
            <div style={{ maxHeight: 280, overflowY: "auto", marginBottom: "0.75rem" }}>
              {commentsList.length === 0 ? (
                <p style={{ color: "var(--text-muted)" }}>No comments yet. Be the first voice here.</p>
              ) : (
                commentsList.map((cm) => (
                  <div key={cm.comment_id} style={{ padding: "0.55rem 0", borderBottom: "1px solid var(--border-subtle)" }}>
                    <strong>{cm.author_label}</strong>
                    <div style={{ fontSize: "0.88rem", marginTop: "0.2rem" }}>{cm.body}</div>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={submitComment} style={{ display: "flex", gap: "0.5rem" }}>
              <input
                className="input"
                style={{ marginTop: 0 }}
                placeholder="Write a comment..."
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
              />
              <button className="btn btn-primary" type="submit"><Send size={15} /> Post</button>
            </form>
          </div>
        </div>
      )}

      {/* Quick 10:100 DP Gift Modal */}
      {giftTarget && (
        <div className="modal-backdrop" onClick={() => setGiftTarget(null)}>
          <form className="card modal-card" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()} onSubmit={handleSendGift}>
            <h3 style={{ marginTop: 0 }}>Send 10:100 Divine Blessing</h3>
            <p style={{ fontSize: "0.86rem", color: "var(--text-muted)" }}>
              Rewarding <strong>{giftTarget.label}</strong> for <em>{giftTarget.title}</em>. Every 1 DP spent grants 10 DP (9x newly issued).
            </p>
            <label className="label">Spend Amount (DP)</label>
            <input
              className="input"
              type="number"
              min={1}
              max={100}
              value={giftAmount}
              onChange={(e) => setGiftAmount(e.target.value)}
            />
            <div style={{ marginTop: "0.6rem", fontSize: "0.85rem", color: "var(--gold)" }}>
              Recipient receives: <strong>{(Number(giftAmount || 0) * 10).toFixed(0)} DP</strong>
            </div>
            <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.9rem" }}>
              <button className="btn btn-primary" type="submit">Confirm Blessing</button>
              <button className="btn" type="button" onClick={() => setGiftTarget(null)}>Cancel</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
