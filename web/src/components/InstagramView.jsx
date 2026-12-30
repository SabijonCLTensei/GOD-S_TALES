import React, { useEffect, useMemo, useState } from "react";
import {
  Heart, MessageCircle, Send, Bookmark, Plus, Grid, Compass, Film,
  User, Home, Radio, X, ChevronLeft, ChevronRight, Star, Sliders
} from "lucide-react";
import { api, resolveMediaUrl } from "../api";
import MediaUploadPicker from "./MediaUploadPicker";
import { formatRelativeTime, getConceptGradient, getInitials } from "../utils/cosmicArt";
import { formatDPText, formatNumber } from "../utils/format";

export default function InstagramView({
  activeGod,
  dashboard,
  savedBookmarkKeys = new Set(),
  onOpenGod,
  onOpenWorld,
  onGoLive,
  onWatchLive,
  onOpenWhispers,
  onOpenShorts,
  onToggleInstagramMode,
  onRefreshDashboard,
  notify
}) {
  const [subTab, setSubTab] = useState("HOME"); // HOME | EXPLORE | CREATE | PROFILE
  const [fyp, setFyp] = useState({ heavenly_posts: [], recent_tales: [], recent_media: [] });
  const [storyTrays, setStoryTrays] = useState([]);
  const [liveStreams, setLiveStreams] = useState([]);
  const [carouselIdx, setCarouselIdx] = useState({});
  const [burstMap, setBurstMap] = useState({});

  // Story Viewer
  const [activeTray, setActiveTray] = useState(null);
  const [activeStoryIdx, setActiveStoryIdx] = useState(0);
  const [storyReply, setStoryReply] = useState("");

  // Create Post / Story modal state
  const [createKind, setCreateKind] = useState("POST"); // POST | STORY
  const [postCaption, setPostCaption] = useState("");
  const [postTitle, setPostTitle] = useState("");
  const [mediaUrls, setMediaUrls] = useState([]);
  const [postMediaTypes, setPostMediaTypes] = useState([]);
  const [exploreQuery, setExploreQuery] = useState("");
  const [storyType, setStoryType] = useState("TEXT");
  const [storyCaption, setStoryCaption] = useState("");
  const [storyMediaUrl, setStoryMediaUrl] = useState("");

  // Comments Drawer
  const [commentsItem, setCommentsItem] = useState(null);
  const [commentsList, setCommentsList] = useState([]);
  const [commentInput, setCommentInput] = useState("");

  const [profileTab, setProfileTab] = useState("POSTS"); // POSTS | SAVED

  const loadAll = async () => {
    try {
      const [fypRes, storiesRes, liveRes] = await Promise.all([
        api.getFyp(),
        api.getStories().catch(() => ({ trays: [] })),
        api.getActiveLiveStreams().catch(() => ({ streams: [] }))
      ]);
      setFyp(fypRes);
      setStoryTrays(storiesRes.trays || []);
      setLiveStreams(liveRes.streams || []);
    } catch (err) {
      notify(err.message);
    }
  };

  useEffect(() => {
    loadAll();
    const id = setInterval(() => {
      api.getActiveLiveStreams().then((r) => setLiveStreams(r.streams || [])).catch(() => {});
    }, 10000);
    return () => clearInterval(id);
  }, []);

  const feedPosts = useMemo(() => {
    const hp = (fyp.heavenly_posts || []).map((p) => {
      const carousel = Array.isArray(p.carousel_urls) ? p.carousel_urls.filter(Boolean) : [];
      const slides = carousel.length > 0 ? carousel : p.media_url ? [p.media_url] : [];
      return {
        key: `hp-${p.post_id}`,
        kind: "HEAVENLY_POST",
        id: p.post_id,
        authorId: p.author_god_id,
        authorName: p.author_godname,
        authorAvatar: p.author_avatar_url,
        concept: p.primary_concept_name || "Cosmos",
        title: p.title,
        caption: p.body,
        slides,
        isVideo: p.post_type === "VIDEO",
        likesCount: Number(p.likes_count || 0),
        commentsCount: Number(p.comments_count || 0),
        isLiked: Boolean(p.my_reaction),
        createdAt: p.created_at
      };
    });
    const media = (fyp.recent_media || []).map((m) => ({
      key: `media-${m.media_id}`,
      kind: "MEDIA",
      id: m.media_id,
      worldId: m.world_id,
      worldName: m.world_name,
      authorId: m.revealed_uploader_god_id,
      authorName: m.uploader_label,
      concept: m.primary_concept_name || "World",
      title: m.title,
      caption: m.description,
      slides: m.file_url ? [m.file_url] : [],
      isVideo: m.media_type === "VIDEO",
      likesCount: Number(m.likes_count || 0),
      commentsCount: Number(m.comments_count || 0),
      isLiked: Boolean(m.is_liked),
      createdAt: m.created_at
    }));
    return [...hp, ...media].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [fyp]);

  const myPosts = useMemo(
    () => feedPosts.filter((p) => p.authorId === activeGod?.god_id),
    [feedPosts, activeGod?.god_id]
  );

  const handleLike = async (item) => {
    try {
      if (item.kind === "HEAVENLY_POST") await api.reactHeavenlyPost(item.id, "LIKE");
      else if (item.kind === "MEDIA" && item.worldId) await api.likeMedia(item.worldId, item.id);
      await loadAll();
    } catch (err) {
      notify(err.message);
    }
  };

  const handleGift = async (item) => {
    if (!item.authorId || item.authorId === activeGod?.god_id) {
      notify("Cannot gift your own post.");
      return;
    }
    try {
      await api.sendGift10x({ recipient_god_id: item.authorId, spend_amount: 10, note: "Gram 10:100 Blessing" });
      notify(`Blessed @${item.authorName} with 100 DP!`);
      await onRefreshDashboard();
    } catch (err) {
      notify(err.message);
    }
  };

  const handleSave = async (item) => {
    try {
      const res = await api.toggleBookmark({
        target_type: item.kind,
        target_id: item.id,
        title: item.title || item.caption?.slice(0, 60) || "Saved Post",
        subtitle: item.worldName || `@${item.authorName}`
      });
      notify(res.message || "Updated saved posts.");
      await onRefreshDashboard();
    } catch (err) {
      notify(err.message);
    }
  };

  const openComments = async (item) => {
    setCommentsItem(item);
    setCommentsList([]);
    try {
      const res = item.kind === "HEAVENLY_POST"
        ? await api.getHeavenlyPostComments(item.id)
        : await api.getMediaComments(item.worldId, item.id);
      setCommentsList(res.comments || []);
    } catch (err) {
      notify(err.message);
    }
  };

  const submitComment = async () => {
    const body = commentInput.trim();
    if (!body || !commentsItem) return;
    try {
      const res = commentsItem.kind === "HEAVENLY_POST"
        ? await api.addHeavenlyPostComment(commentsItem.id, body)
        : await api.addMediaComment(commentsItem.worldId, commentsItem.id, body);
      setCommentsList((prev) => [...prev, res.comment || { author_label: activeGod.godname, body }]);
      setCommentInput("");
      await loadAll();
    } catch (err) {
      notify(err.message);
    }
  };

  const openStoryTray = (tray) => {
    setActiveTray(tray);
    setActiveStoryIdx(0);
    const first = tray.stories[0];
    if (first) api.viewStory(first.story_id).catch(() => {});
  };

  const advanceStory = (delta) => {
    if (!activeTray) return;
    const next = activeStoryIdx + delta;
    if (next < 0) return;
    if (next >= activeTray.stories.length) {
      setActiveTray(null);
      loadAll();
      return;
    }
    setActiveStoryIdx(next);
    api.viewStory(activeTray.stories[next].story_id).catch(() => {});
  };

  const handlePublishPost = async (e) => {
    e.preventDefault();
    const hasVideo = postMediaTypes.some((t) => String(t).toUpperCase() === "VIDEO") || mediaUrls.some((u) => /\.(mp4|webm|mov|m4v)(\?|$)/i.test(u));
    try {
      await api.createHeavenlyPost({
        title: postTitle.trim(),
        body: postCaption.trim(),
        post_type: mediaUrls.length > 0 ? (hasVideo ? "VIDEO" : "IMAGE") : "TEXT",
        media_url: mediaUrls[0] || "",
        carousel_urls: mediaUrls
      });
      setPostTitle("");
      setPostCaption("");
      setMediaUrls([]);
      setPostMediaTypes([]);
      notify("Posted to your Gram feed!");
      setSubTab("HOME");
      await Promise.all([loadAll(), onRefreshDashboard()]);
    } catch (err) {
      notify(err.message);
    }
  };

  const handlePublishStory = async (e) => {
    e.preventDefault();
    try {
      await api.createStory({
        media_type: storyType,
        media_url: storyType === "TEXT" ? "" : storyMediaUrl,
        caption: storyCaption.trim()
      });
      setStoryCaption("");
      setStoryMediaUrl("");
      notify("Story posted for 24 hours!");
      setSubTab("HOME");
      await loadAll();
    } catch (err) {
      notify(err.message);
    }
  };

  const currentStory = activeTray?.stories?.[activeStoryIdx];

  return (
    <div style={{ maxWidth: 680, margin: "0 auto", paddingBottom: "4.5rem" }}>
      {/* Clean-room Instagram-style Header */}
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.75rem 0.25rem", borderBottom: "1px solid var(--border-subtle)", marginBottom: "0.85rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
          <strong style={{ fontSize: "1.35rem", letterSpacing: "-0.02em", background: "linear-gradient(135deg, #f5c451, #fe2c55, #a855f7)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
            God's Tales Gram
          </strong>
        </div>
        <div style={{ display: "flex", gap: "0.45rem", alignItems: "center" }}>
          <button className="btn btn-pill" onClick={onGoLive} style={{ background: "#fe2c55", color: "#fff", border: "none", fontSize: "0.78rem" }}>
            <Radio size={13} /> Live
          </button>
          <button className="btn btn-ghost" onClick={onOpenWhispers} title="Whispers (Direct)">
            <Send size={18} />
          </button>
          <button className="btn btn-ghost" onClick={onToggleInstagramMode} title="Switch back to Classic Mode" style={{ fontSize: "0.76rem" }}>
            <Sliders size={15} /> Classic
          </button>
        </div>
      </header>

      {/* Stories & Active Live Strip */}
      {subTab === "HOME" && (
        <div className="story-strip" style={{ marginBottom: "0.9rem" }}>
          <button type="button" className="story-item" onClick={() => { setCreateKind("STORY"); setSubTab("CREATE"); }}>
            <div className="story-ring" style={{ background: "var(--border-control)" }}>
              <div className="story-ring-inner" style={{ background: "var(--bg-elevated)" }}>
                <Plus size={20} color="var(--gold)" />
              </div>
            </div>
            <span style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>Your Story</span>
          </button>

          {liveStreams.map((ls, idx) => (
            <button key={`live-${ls.stream_id}`} type="button" className="story-item" onClick={() => onWatchLive(ls)}>
              <div className="story-ring" style={{ background: "linear-gradient(135deg, #fe2c55, #f59e0b)", position: "relative" }}>
                <div className="story-ring-inner" style={{ background: getConceptGradient("Fire").background }}>
                  {ls.host_avatar_url ? <img src={resolveMediaUrl(ls.host_avatar_url)} alt="" width={52} height={52} loading={idx < 6 ? "eager" : "lazy"} decoding="async" className="avatar-img" /> : getInitials(ls.host_godname)}
                </div>
                <span style={{ position: "absolute", bottom: -4, left: "50%", transform: "translateX(-50%)", background: "#fe2c55", color: "#fff", fontSize: "0.58rem", fontWeight: 800, padding: "1px 5px", borderRadius: 4 }}>LIVE</span>
              </div>
              <span style={{ fontSize: "0.72rem", color: "#fff", fontWeight: 600 }}>{ls.host_godname}</span>
            </button>
          ))}

          {storyTrays.map((tray, idx) => (
            <button key={tray.god_id} type="button" className="story-item" onClick={() => openStoryTray(tray)}>
              <div className="story-ring" style={{ background: tray.has_unseen ? "linear-gradient(135deg, #f59e0b, #ec4899, #8b5cf6)" : "var(--border-subtle)" }}>
                <div className="story-ring-inner" style={{ background: getConceptGradient("Time").background }}>
                  {tray.avatar_url ? <img src={resolveMediaUrl(tray.avatar_url)} alt="" width={52} height={52} loading={liveStreams.length + idx < 6 ? "eager" : "lazy"} decoding="async" className="avatar-img" /> : getInitials(tray.godname)}
                </div>
              </div>
              <span style={{ fontSize: "0.72rem", color: "var(--text-high)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", width: "100%" }}>{tray.godname}</span>
            </button>
          ))}
        </div>
      )}

      {/* HOME: 4:5 / 1:1 Visual Feed with Carousels */}
      {subTab === "HOME" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "1.1rem" }}>
          {feedPosts.length === 0 ? (
            <div className="card" style={{ textAlign: "center", padding: "3rem 1rem", color: "var(--text-muted)" }}>
              No visual dispatches yet. Tap + to share a photo, carousel, or story!
            </div>
          ) : feedPosts.map((item) => {
            const slideIdx = carouselIdx[item.key] || 0;
            const slideUrl = item.slides[slideIdx] ? resolveMediaUrl(item.slides[slideIdx]) : "";
            const isSaved = savedBookmarkKeys.has(`${item.kind}:${item.id}`);
            const hasBurst = Boolean(burstMap[item.key]);

            return (
              <article key={item.key} className="card" style={{ padding: 0, overflow: "hidden" }}>
                {/* Header */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.7rem 0.9rem" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", cursor: item.authorId ? "pointer" : "default" }} onClick={() => item.authorId && onOpenGod(item.authorId)}>
                    <div className="avatar-orb" style={{ width: 34, height: 34, background: getConceptGradient(item.concept).background }}>
                      {item.authorAvatar ? <img src={resolveMediaUrl(item.authorAvatar)} alt="" width={36} height={36} loading="lazy" decoding="async" className="avatar-img" /> : getInitials(item.authorName)}
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: "0.88rem" }}>{item.authorName}</div>
                      <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>{item.worldName || `#${item.concept}`} • {formatRelativeTime(item.createdAt)}</div>
                    </div>
                  </div>
                  {item.worldId && (
                    <button className="btn" style={{ padding: "0.2rem 0.6rem", fontSize: "0.72rem" }} onClick={() => onOpenWorld(item.worldId)}>World</button>
                  )}
                </div>

                {/* Media / Carousel Stage */}
                <div
                  style={{ position: "relative", width: "100%", minHeight: slideUrl ? undefined : 260, maxHeight: "75vh", background: "#000", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}
                  onDoubleClick={() => {
                    setBurstMap((p) => ({ ...p, [item.key]: Date.now() }));
                    if (!item.isLiked) handleLike(item);
                  }}
                >
                  {slideUrl ? (
                    item.isVideo ? (
                      <video src={slideUrl} controls playsInline preload="metadata" style={{ width: "100%", height: "auto", maxHeight: "75vh", objectFit: "contain", display: "block" }} />
                    ) : (
                      <img src={slideUrl} alt={item.title || ""} width={800} height={800} loading="lazy" decoding="async" style={{ width: "100%", height: "auto", maxHeight: "75vh", objectFit: "contain", display: "block" }} />
                    )
                  ) : (
                    <div style={{ padding: "2rem", textAlign: "center", background: getConceptGradient(item.concept).background, width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center" }}>
                      {item.title && <h2 style={{ margin: "0 0 0.6rem" }}>{item.title}</h2>}
                      <p style={{ margin: 0, fontSize: "1.05rem", lineHeight: 1.55 }}>{item.caption}</p>
                    </div>
                  )}

                  {hasBurst && <div key={burstMap[item.key]} className="heart-burst-overlay">♥</div>}

                  {item.slides.length > 1 && (
                    <>
                      {slideIdx > 0 && (
                        <button type="button" onClick={() => setCarouselIdx((p) => ({ ...p, [item.key]: slideIdx - 1 }))} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", width: 32, height: 32, borderRadius: "999px", border: "none", background: "rgba(0,0,0,0.6)", color: "#fff", cursor: "pointer", display: "grid", placeItems: "center" }}>
                          <ChevronLeft size={18} />
                        </button>
                      )}
                      {slideIdx < item.slides.length - 1 && (
                        <button type="button" onClick={() => setCarouselIdx((p) => ({ ...p, [item.key]: slideIdx + 1 }))} style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", width: 32, height: 32, borderRadius: "999px", border: "none", background: "rgba(0,0,0,0.6)", color: "#fff", cursor: "pointer", display: "grid", placeItems: "center" }}>
                          <ChevronRight size={18} />
                        </button>
                      )}
                      <div style={{ position: "absolute", bottom: 10, left: "50%", transform: "translateX(-50%)", display: "flex", gap: 5 }}>
                        {item.slides.map((_, i) => (
                          <span key={i} style={{ width: 6, height: 6, borderRadius: "999px", background: i === slideIdx ? "#fff" : "rgba(255,255,255,0.45)" }} />
                        ))}
                      </div>
                    </>
                  )}
                </div>

                {/* Actions Row */}
                <div style={{ padding: "0.75rem 0.9rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.45rem" }}>
                    <div style={{ display: "flex", gap: "0.85rem", alignItems: "center" }}>
                      <button className="btn btn-ghost" style={{ padding: 0, color: item.isLiked ? "#fe2c55" : "#fff" }} onClick={() => handleLike(item)}>
                        <Heart size={22} fill={item.isLiked ? "#fe2c55" : "none"} />
                      </button>
                      <button className="btn btn-ghost" style={{ padding: 0 }} onClick={() => openComments(item)}>
                        <MessageCircle size={22} />
                      </button>
                      <button className="btn btn-ghost" style={{ padding: 0, color: "var(--gold)" }} onClick={() => handleGift(item)} title="10:100 DP Blessing">
                        <Star size={22} />
                      </button>
                    </div>
                    <button className="btn btn-ghost" style={{ padding: 0, color: isSaved ? "var(--gold)" : "#fff" }} onClick={() => handleSave(item)}>
                      <Bookmark size={22} fill={isSaved ? "var(--gold)" : "none"} />
                    </button>
                  </div>
                  <div style={{ fontSize: "0.84rem", fontWeight: 700, marginBottom: "0.2rem" }}>{item.likesCount} likes • {item.commentsCount} comments</div>
                  {(item.title || item.caption) && (
                    <div style={{ fontSize: "0.88rem", lineHeight: 1.45 }}>
                      <strong>{item.authorName}</strong> {item.title ? `${item.title} — ` : ""}{item.caption}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* EXPLORE: Search + 3-Column Mosaic Grid */}
      {subTab === "EXPLORE" && (
        <div>
          <input
            className="input"
            style={{ marginTop: 0, marginBottom: "0.75rem", borderRadius: 999 }}
            placeholder="Search posts, creators, #concepts…"
            value={exploreQuery}
            onChange={(e) => setExploreQuery(e.target.value)}
          />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 3 }}>
          {feedPosts
            .filter((it) => {
              const q = exploreQuery.trim().toLowerCase();
              if (!q) return true;
              return (
                String(it.title || "").toLowerCase().includes(q) ||
                String(it.caption || "").toLowerCase().includes(q) ||
                String(it.authorName || "").toLowerCase().includes(q) ||
                String(it.concept || "").toLowerCase().includes(q)
              );
            })
            .map((item) => {
            const thumb = item.slides[0] ? resolveMediaUrl(item.slides[0]) : "";
            return (
              <div
                key={item.key}
                onClick={() => openComments(item)}
                style={{ aspectRatio: "1 / 1", background: getConceptGradient(item.concept).background, position: "relative", overflow: "hidden", cursor: "pointer" }}
              >
                {thumb && !item.isVideo ? (
                  <img src={thumb} alt="" width={300} height={300} loading="lazy" decoding="async" style={{ width: "100%", height: "100%", objectFit: "contain", background: "#000" }} />
                ) : thumb && item.isVideo ? (
                  <video src={thumb} muted preload="none" playsInline style={{ width: "100%", height: "100%", objectFit: "contain", background: "#000" }} />
                ) : (
                  <div style={{ padding: "0.65rem", fontSize: "0.78rem", fontWeight: 700 }}>{item.title || item.caption?.slice(0, 60)}</div>
                )}
                {item.slides.length > 1 && <span style={{ position: "absolute", top: 6, right: 6, background: "rgba(0,0,0,0.65)", borderRadius: 4, padding: "2px 5px", fontSize: "0.65rem" }}>{item.slides.length}</span>}
              </div>
            );
          })}
          </div>
        </div>
      )}

      {/* CREATE: Post / Carousel / 24h Story */}
      {subTab === "CREATE" && (
        <div className="card">
          <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1rem" }}>
            <button className={`btn btn-pill ${createKind === "POST" ? "btn-primary" : "btn-ghost"}`} onClick={() => setCreateKind("POST")}>Post / Carousel</button>
            <button className={`btn btn-pill ${createKind === "STORY" ? "btn-primary" : "btn-ghost"}`} onClick={() => setCreateKind("STORY")}>24h Story</button>
          </div>

          {createKind === "POST" ? (
            <form onSubmit={handlePublishPost}>
              <label className="label">Title (optional)</label>
              <input className="input" value={postTitle} onChange={(e) => setPostTitle(e.target.value)} placeholder="Evening over Olympus" />
              <label className="label">Caption</label>
              <textarea className="textarea" rows={3} value={postCaption} onChange={(e) => setPostCaption(e.target.value)} placeholder="Write a caption or #hashtags…" />
              <MediaUploadPicker
                accept="image/*,video/*"
                label="Add Photo / Video Slide (repeat for Carousel)"
                valueUrl=""
                mediaType="IMAGE"
                onUploaded={({ file_url, media_type }) => {
                  setMediaUrls((prev) => [...prev, file_url]);
                  setPostMediaTypes((prev) => [...prev, String(media_type || "IMAGE").toUpperCase()]);
                }}
                onUrlChange={(u) => {
                  if (!u) return;
                  setMediaUrls((prev) => [...prev, u]);
                  setPostMediaTypes((prev) => [...prev, /\.(mp4|webm|mov|m4v)(\?|$)/i.test(u) ? "VIDEO" : "IMAGE"]);
                }}
                notify={notify}
              />
              {mediaUrls.length > 0 && (
                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginTop: "0.5rem" }}>
                  {mediaUrls.map((u, i) => (
                    <div key={i} className="badge badge-cyan" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                      Slide {i + 1}
                      <X size={12} style={{ cursor: "pointer" }} onClick={() => setMediaUrls((p) => p.filter((_, idx) => idx !== i))} />
                    </div>
                  ))}
                </div>
              )}
              <button className="btn btn-primary" type="submit" style={{ marginTop: "1rem", width: "100%" }}>Share to Gram Feed</button>
            </form>
          ) : (
            <form onSubmit={handlePublishStory}>
              <label className="label">Story Format</label>
              <select className="select" value={storyType} onChange={(e) => setStoryType(e.target.value)}>
                <option value="TEXT">Text Story</option>
                <option value="IMAGE">Image Story</option>
                <option value="VIDEO">Video Story</option>
              </select>
              {storyType !== "TEXT" && (
                <MediaUploadPicker
                  accept={storyType === "VIDEO" ? "video/*" : "image/*"}
                  label={`Upload Story ${storyType}`}
                  valueUrl={storyMediaUrl}
                  mediaType={storyType}
                  onUploaded={({ file_url }) => setStoryMediaUrl(file_url)}
                  onUrlChange={setStoryMediaUrl}
                  notify={notify}
                />
              )}
              <label className="label">Caption</label>
              <textarea className="textarea" rows={3} value={storyCaption} onChange={(e) => setStoryCaption(e.target.value)} placeholder="Share a 24-hour divine moment…" />
              <button className="btn btn-primary" type="submit" style={{ marginTop: "1rem", width: "100%" }}>Post 24h Story</button>
            </form>
          )}
        </div>
      )}

      {/* PROFILE: 3-Col Grid */}
      {subTab === "PROFILE" && (
        <div>
          <div className="card" style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
            <div className="avatar-orb avatar-profile" style={{ background: getConceptGradient("Time").background }}>
              {activeGod?.avatar_url ? <img src={resolveMediaUrl(activeGod.avatar_url)} alt={activeGod?.godname || "Avatar"} width={96} height={96} loading="lazy" decoding="async" className="avatar-img" /> : getInitials(activeGod?.godname)}
            </div>
            <div style={{ flex: 1 }}>
              <h3 style={{ margin: 0 }}>{activeGod?.godname}</h3>
              <div className="caption" style={{ margin: "0.25rem 0" }}>{activeGod?.domain_name}</div>
              <div style={{ display: "flex", gap: "1rem", fontSize: "0.82rem", flexWrap: "wrap" }} className="tabular-nums">
                <span><strong>{formatNumber(myPosts.length)}</strong> posts</span>
                <span><strong>{formatNumber(dashboard?.stats?.angel_count || 0)}</strong> angels</span>
                <span><strong>{formatDPText(activeGod?.dp_balance || 0)}</strong></span>
              </div>
            </div>
          </div>
          <div style={{ display: "flex", gap: "0.5rem", marginBottom: "0.65rem" }}>
            <button className={`btn btn-pill ${profileTab === "POSTS" ? "btn-primary" : "btn-ghost"}`} onClick={() => setProfileTab("POSTS")}><Grid size={14} /> Posts</button>
            <button className={`btn btn-pill ${profileTab === "SAVED" ? "btn-primary" : "btn-ghost"}`} onClick={() => setProfileTab("SAVED")}><Bookmark size={14} /> Saved</button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 3 }}>
            {(profileTab === "POSTS" ? myPosts : feedPosts.filter((p) => savedBookmarkKeys.has(`${p.kind}:${p.id}`))).map((item) => {
              const thumb = item.slides[0] ? resolveMediaUrl(item.slides[0]) : "";
              return (
                <div key={item.key} onClick={() => openComments(item)} style={{ aspectRatio: "1 / 1", background: getConceptGradient(item.concept).background, overflow: "hidden", cursor: "pointer" }}>
                  {thumb && !item.isVideo ? <img src={thumb} alt="" width={300} height={300} loading="lazy" decoding="async" style={{ width: "100%", height: "100%", objectFit: "contain", background: "#000" }} /> : <div style={{ padding: "0.5rem", fontSize: "0.75rem" }}>{item.title || item.caption?.slice(0, 48)}</div>}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Instagram Bottom Nav */}
      <nav style={{ position: "fixed", bottom: 0, left: 0, right: 0, height: 56, background: "rgba(9,11,20,0.96)", borderTop: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-around", alignItems: "center", zIndex: 900 }}>
        <button className="btn btn-ghost" onClick={() => setSubTab("HOME")} style={{ color: subTab === "HOME" ? "var(--gold)" : "#fff" }}><Home size={22} /></button>
        <button className="btn btn-ghost" onClick={() => setSubTab("EXPLORE")} style={{ color: subTab === "EXPLORE" ? "var(--gold)" : "#fff" }}><Compass size={22} /></button>
        <button className="btn btn-ghost" onClick={() => { setCreateKind("POST"); setSubTab("CREATE"); }} style={{ color: subTab === "CREATE" ? "var(--gold)" : "#fff" }}><Plus size={24} /></button>
        <button className="btn btn-ghost" onClick={onOpenShorts} title="Reels / Shorts"><Film size={22} /></button>
        <button className="btn btn-ghost" onClick={() => setSubTab("PROFILE")} style={{ color: subTab === "PROFILE" ? "var(--gold)" : "#fff" }}><User size={22} /></button>
      </nav>

      {/* Fullscreen Story Viewer */}
      {activeTray && currentStory && (
        <div style={{ position: "fixed", inset: 0, zIndex: 2200, background: "#000", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "1rem" }}>
          <div>
            <div style={{ display: "flex", gap: 4, marginBottom: "0.75rem" }}>
              {activeTray.stories.map((s, i) => (
                <div key={s.story_id} style={{ flex: 1, height: 3, borderRadius: 99, background: i <= activeStoryIdx ? "#fff" : "rgba(255,255,255,0.3)" }} />
              ))}
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong>@{activeTray.godname} • {formatRelativeTime(currentStory.created_at)}</strong>
              <button className="btn btn-ghost" onClick={() => { setActiveTray(null); loadAll(); }}><X size={20} /></button>
            </div>
          </div>

          <div
            style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", position: "relative", margin: "0.75rem 0", borderRadius: 14, overflow: "hidden", background: getConceptGradient("Time").background }}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              if (e.clientX - rect.left < rect.width / 2) advanceStory(-1);
              else advanceStory(1);
            }}
          >
            {currentStory.media_type === "IMAGE" && currentStory.media_url && <img src={resolveMediaUrl(currentStory.media_url)} alt="" style={{ width: "100%", height: "100%", objectFit: "contain" }} />}
            {currentStory.media_type === "VIDEO" && currentStory.media_url && <video src={resolveMediaUrl(currentStory.media_url)} autoPlay playsInline controls style={{ width: "100%", height: "100%", objectFit: "contain" }} />}
            {currentStory.caption && (
              <div style={{ position: currentStory.media_type === "TEXT" ? "static" : "absolute", bottom: 16, left: 16, right: 16, background: currentStory.media_type === "TEXT" ? "transparent" : "rgba(0,0,0,0.6)", padding: "0.75rem 1rem", borderRadius: 12, textAlign: "center", fontSize: currentStory.media_type === "TEXT" ? "1.35rem" : "0.92rem", fontWeight: 600 }}>
                {currentStory.caption}
              </div>
            )}
          </div>

          {activeTray.god_id !== activeGod?.god_id && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!storyReply.trim()) return;
                await api.sendMessage({ recipient_god_id: activeTray.god_id, body: `Replied to your Story: ${storyReply.trim()}` });
                setStoryReply("");
                notify("Reply sent via Whispers!");
              }}
              style={{ display: "flex", gap: "0.5rem" }}
            >
              <input className="input" value={storyReply} onChange={(e) => setStoryReply(e.target.value)} placeholder={`Reply to @${activeTray.godname}…`} style={{ marginTop: 0, borderRadius: 999 }} />
              <button className="btn btn-primary btn-pill" type="submit"><Send size={15} /></button>
            </form>
          )}
        </div>
      )}

      {/* Comments Modal */}
      {commentsItem && (
        <div className="modal-backdrop" onClick={() => setCommentsItem(null)}>
          <div className="card modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
              <strong>Comments</strong>
              <button className="btn" onClick={() => setCommentsItem(null)}><X size={15} /></button>
            </div>
            <div style={{ maxHeight: 280, overflowY: "auto", display: "flex", flexDirection: "column", gap: "0.5rem", marginBottom: "0.75rem" }}>
              {commentsList.map((c, i) => (
                <div key={c.comment_id || i} style={{ padding: "0.45rem 0.65rem", background: "var(--bg-base)", borderRadius: 8 }}>
                  <strong style={{ color: "var(--cyan)", fontSize: "0.82rem" }}>@{c.author_label}</strong>
                  <div style={{ fontSize: "0.88rem" }}>{c.body}</div>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", gap: "0.5rem" }}>
              <input className="input" value={commentInput} onChange={(e) => setCommentInput(e.target.value)} placeholder="Add a comment…" style={{ marginTop: 0 }} />
              <button className="btn btn-primary" onClick={submitComment}>Post</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
