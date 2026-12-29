import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Heart, MessageCircle, Globe, Sparkles, BookOpen, Image, Film,
  FileText, Send, PlusCircle, Gift, Bookmark, Repeat2, Pencil,
  Trash2, Flag, Hash, X
} from "lucide-react";
import { api, resolveMediaUrl } from "../api";
import MediaUploadPicker from "./MediaUploadPicker";
import VideoPlayer from "./VideoPlayer";
import {
  formatRelativeTime,
  getConceptGradient,
  getInitials
} from "../utils/cosmicArt";
import { fetchDailyWhisperQuote } from "../utils/quote";
import { fetchGodVerse } from "../utils/bible";

const REACTIONS = [
  { key: "LIKE", emoji: "❤️", label: "Like" },
  { key: "FIRE", emoji: "🔥", label: "Fire" },
  { key: "COSMIC", emoji: "✨", label: "Cosmic" },
  { key: "CROWN", emoji: "👑", label: "Crown" }
];

function renderTextWithHashtags(text, onTagClick) {
  if (!text) return null;
  const parts = String(text).split(/(#[A-Za-z0-9_]{2,32})/g);
  return parts.map((part, idx) => {
    if (/^#[A-Za-z0-9_]{2,32}$/.test(part)) {
      return (
        <a
          key={idx}
          href="#tag"
          onClick={(e) => {
            e.preventDefault();
            onTagClick(part);
          }}
          style={{ color: "var(--cyan)", fontWeight: 700, textDecoration: "none" }}
        >
          {part}
        </a>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export default function PantheonFeedView({
  activeGod,
  dashboard,
  fyp,
  isFeedLoading = false,
  feedError = "",
  savedBookmarkKeys = new Set(),
  onOpenGod,
  onOpenWorld,
  onOpenShorts,
  onRefreshFeed,
  onRefreshDashboard,
  notify
}) {
  const [feedScope, setFeedScope] = useState("FOR_YOU");
  const [activeTag, setActiveTag] = useState("");
  const [showAllTrending, setShowAllTrending] = useState(false);
  const [feedMuted, setFeedMuted] = useState(false);
  const [immersiveFeed, setImmersiveFeed] = useState(false);
  const [expandedComments, setExpandedComments] = useState({});
  const [commentInputs, setCommentInputs] = useState({});
  const [dailyQuote, setDailyQuote] = useState(null);
  const [godVerses, setGodVerses] = useState({});
  const [optimisticRx, setOptimisticRx] = useState({});
  const [extraItems, setExtraItems] = useState([]);
  const [extraPage, setExtraPage] = useState(1);
  const [hasMoreFeed, setHasMoreFeed] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const loadMoreRef = useRef(null);

  useEffect(() => {
    let active = true;
    fetchDailyWhisperQuote().then((q) => {
      if (active && q?.content) setDailyQuote(q);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const handleLoadMoreFeed = async () => {
    if (loadingMore || !hasMoreFeed) return;
    setLoadingMore(true);
    try {
      const nextPage = extraPage + 1;
      const res = await api.getFeed("ALL", nextPage, 10);
      const incoming = res.feed || [];
      setExtraItems((prev) => {
        const seen = new Set(prev.map((x) => `${x.feed_type}-${x.post_id || x.tale_id || x.media_id}`));
        const fresh = incoming.filter((x) => !seen.has(`${x.feed_type}-${x.post_id || x.tale_id || x.media_id}`));
        return [...prev, ...fresh];
      });
      setExtraPage(nextPage);
      setHasMoreFeed(Boolean(res.hasMore));
    } catch (err) {
      notify(err.message || "Could not load more stories.");
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || !hasMoreFeed || typeof IntersectionObserver === "undefined") return undefined;
    const obs = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) handleLoadMoreFeed();
    }, { rootMargin: "240px" });
    obs.observe(el);
    return () => obs.disconnect();
  }, [hasMoreFeed, extraPage, loadingMore]);

  const handleToggleGodVerse = async (itemKey) => {
    if (godVerses[itemKey]) {
      setGodVerses((prev) => {
        const next = { ...prev };
        delete next[itemKey];
        return next;
      });
      return;
    }
    const verse = await fetchGodVerse("john 3:16");
    setGodVerses((prev) => ({ ...prev, [itemKey]: verse }));
  };

  // Quick Composer (progressive disclosure modal/sheet)
  const [showComposer, setShowComposer] = useState(false);
  const [targetDestination, setTargetDestination] = useState("HEAVENLY");
  const [composerMode, setComposerMode] = useState("TEXT"); // TEXT | VIDEO | IMAGE
  const [composerTitle, setComposerTitle] = useState("");
  const [composerBody, setComposerBody] = useState("");
  const [composerVisibility, setComposerVisibility] = useState("PUBLIC");
  const [composerUrl, setComposerUrl] = useState("");
  const [composerMediaType, setComposerMediaType] = useState("VIDEO");
  const [composerFileSize, setComposerFileSize] = useState(0);
  const draftStorageKey = `gods_tales_post_draft_${activeGod?.god_id || "guest"}`;
  const draftRef = useRef(null);
  const clearSavedDraft = () => {
    try {
      localStorage.removeItem(draftStorageKey);
    } catch (err) {
      console.error("Could not clear saved post draft:", err);
    }
  };
  draftRef.current = {
    composerTitle,
    composerBody,
    composerVisibility,
    composerUrl,
    composerMode,
    composerMediaType,
    composerFileSize,
    targetDestination
  };

  useEffect(() => {
    let draft = null;
    try {
      draft = JSON.parse(localStorage.getItem(draftStorageKey) || "null");
    } catch (err) {
      console.error("Could not read saved post draft:", err);
    }
    setComposerTitle(String(draft?.composerTitle || ""));
    setComposerBody(String(draft?.composerBody || ""));
    setComposerVisibility(draft?.composerVisibility === "NEIGHBORS" ? "NEIGHBORS" : "PUBLIC");
    setComposerUrl(String(draft?.composerUrl || ""));
    setComposerMode(["TEXT", "VIDEO", "IMAGE"].includes(draft?.composerMode) ? draft.composerMode : "TEXT");
    setComposerMediaType(["VIDEO", "IMAGE"].includes(draft?.composerMediaType) ? draft.composerMediaType : "VIDEO");
    setComposerFileSize(Number(draft?.composerFileSize || 0));
    setTargetDestination(String(draft?.targetDestination || "HEAVENLY"));

    const intervalId = setInterval(() => {
      const current = draftRef.current;
      if (!current) return;
      try {
        if (!current.composerTitle && !current.composerBody && !current.composerUrl) {
          localStorage.removeItem(draftStorageKey);
          return;
        }
        localStorage.setItem(draftStorageKey, JSON.stringify(current));
      } catch (err) {
        console.error("Could not save post draft:", err);
      }
    }, 10000);
    return () => clearInterval(intervalId);
  }, [draftStorageKey]);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 900px)");
    const updateImmersiveFeed = () => setImmersiveFeed(mediaQuery.matches);
    updateImmersiveFeed();
    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener("change", updateImmersiveFeed);
      return () => mediaQuery.removeEventListener("change", updateImmersiveFeed);
    }
    mediaQuery.addListener(updateImmersiveFeed);
    return () => mediaQuery.removeListener(updateImmersiveFeed);
  }, []);

  // Echo, Edit, Report Modals
  const [echoTarget, setEchoTarget] = useState(null);
  const [echoComment, setEchoComment] = useState("");
  const [editTarget, setEditTarget] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editBody, setEditBody] = useState("");
  const [editVisibility, setEditVisibility] = useState("PUBLIC");
  const [reportTarget, setReportTarget] = useState(null);
  const [reportReason, setReportReason] = useState("");

  const writableWorlds = useMemo(() => {
    const owned = (dashboard?.my_worlds || []).map((w) => ({ world_id: w.world_id, name: w.name }));
    const joined = (dashboard?.my_avatars || [])
      .filter((a) => a.role_name)
      .map((a) => ({ world_id: a.world_id, name: a.world_name }));
    const merged = [...owned, ...joined];
    const seen = new Set();
    return merged.filter((w) => {
      if (seen.has(w.world_id)) return false;
      seen.add(w.world_id);
      return true;
    });
  }, [dashboard]);

  // @Mention autocomplete candidates when typing @ in composerBody
  const mentionSuggestions = useMemo(() => {
    const match = composerBody.match(/@([A-Za-z0-9_ ]{0,24})$/);
    if (!match) return [];
    const q = match[1].toLowerCase();
    return (fyp.recommended_gods || [])
      .filter((g) => g.godname.toLowerCase().includes(q))
      .slice(0, 5);
  }, [composerBody, fyp.recommended_gods]);

  const applyMention = (godname) => {
    setComposerBody((prev) => prev.replace(/@([A-Za-z0-9_ ]{0,24})$/, `@${godname} `));
  };

  const resetComposer = () => {
    setComposerTitle("");
    setComposerBody("");
    setComposerUrl("");
    setComposerFileSize(0);
    setComposerMode("TEXT");
    setComposerMediaType("VIDEO");
    setComposerVisibility("PUBLIC");
    setTargetDestination("HEAVENLY");
  };

  const closeComposer = () => {
    setShowComposer(false);
  };

  const openComposer = (mode = "TEXT") => {
    if (mode !== "TEXT") {
      setComposerMode(mode);
      setComposerMediaType(mode === "IMAGE" ? "IMAGE" : "VIDEO");
    }
    setShowComposer(true);
  };

  const allFeedItems = useMemo(() => {
    const heavenly = (fyp.heavenly_posts || []).map((p) => ({
      key: `hp-${p.post_id}`,
      feed_type: "HEAVENLY_POST",
      authorLabel: p.author_godname,
      authorAvatarUrl: p.author_avatar_url,
      revealedGodId: p.author_god_id,
      media_type: p.post_type,
      file_url: p.media_url,
      ...p
    }));
    const tales = (fyp.recent_tales || []).map((t) => ({
      key: `tale-${t.tale_id}`,
      feed_type: "TALE",
      authorLabel: t.author_display_name,
      revealedGodId: t.revealed_author_god_id,
      ...t
    }));
    const media = (fyp.recent_media || []).map((m) => ({
      key: `media-${m.media_id}`,
      feed_type: "MEDIA",
      authorLabel: m.uploader_label,
      revealedGodId: m.revealed_uploader_god_id,
      ...m
    }));
    return [...heavenly, ...tales, ...media].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }, [fyp]);

  const displayedItems = useMemo(() => {
    let list;
    if (feedScope === "FOLLOWING") {
      list = (fyp.following_feed || []).map((item) => ({
        key: `${item.feed_type}-${item.post_id || item.tale_id || item.media_id}`,
        authorLabel: item.author_godname || item.author_display_name || item.uploader_label,
        authorAvatarUrl: item.author_avatar_url,
        revealedGodId: item.author_god_id || item.revealed_author_god_id || item.revealed_uploader_god_id,
        media_type: item.media_type || item.post_type,
        file_url: item.file_url || item.media_url,
        ...item
      }));
    } else if (feedScope === "VIDEOS") {
      list = allFeedItems.filter((i) => i.media_type === "VIDEO" || i.post_type === "VIDEO");
    } else if (feedScope === "TALES") {
      list = allFeedItems.filter((i) => i.feed_type === "TALE");
    } else if (feedScope === "HEAVENLY") {
      list = allFeedItems.filter((i) => i.feed_type === "HEAVENLY_POST");
    } else {
      list = allFeedItems;
    }

    if (activeTag) {
      const needle = activeTag.toLowerCase();
      list = list.filter((i) =>
        `${i.title || ""} ${i.body || ""} ${i.summary || ""} ${i.excerpt || ""}`.toLowerCase().includes(needle)
      );
    }
    return list;
  }, [feedScope, allFeedItems, fyp, activeTag]);

  const handleQuickPublish = async (e) => {
    e.preventDefault();
    if (composerMode !== "TEXT" && !composerUrl.trim()) {
      notify("Upload or select an image/video before publishing.");
      return;
    }
    try {
      if (targetDestination === "HEAVENLY") {
        const postType = composerMode === "TEXT" ? "TEXT" : composerMediaType || composerMode;
        const res = await api.createHeavenlyPost({
          title: composerTitle.trim(),
          body: composerBody.trim(),
          post_type: postType,
          media_url: composerMode === "TEXT" ? "" : composerUrl.trim(),
          visibility: composerVisibility
        });
        notify(res.message || "Posted to Heavenly Realm!");
      } else if (composerMode === "TEXT") {
        if (!composerTitle.trim() || !composerBody.trim()) {
          notify("Title and story text are required for a World Tale.");
          return;
        }
        const res = await api.createTale(targetDestination, {
          title: composerTitle.trim(),
          chapter_title: "Chapter 1",
          content: composerBody.trim()
        });
        notify(res.message || "Tale published to World!");
      } else {
        if (!composerTitle.trim() || !composerUrl.trim()) {
          notify("Upload a file or paste a URL along with a title.");
          return;
        }
        const res = await api.createMedia(targetDestination, {
          title: composerTitle.trim(),
          media_type: composerMediaType || composerMode,
          category: composerMode === "VIDEO" ? "CHARACTER_ART" : "ILLUSTRATION",
          file_url: composerUrl.trim(),
          file_size_bytes: composerFileSize || undefined,
          description: composerBody.trim()
        });
        notify(res.message || "Media shared to World!");
      }

      clearSavedDraft();
      resetComposer();
      setShowComposer(false);
      await Promise.all([onRefreshFeed(), onRefreshDashboard()]);
    } catch (err) {
      notify(err.message);
    }
  };

  const handleToggleComments = async (item) => {
    if (expandedComments[item.key]) {
      const next = { ...expandedComments };
      delete next[item.key];
      setExpandedComments(next);
      return;
    }
    try {
      const res = item.feed_type === "HEAVENLY_POST"
        ? await api.getHeavenlyPostComments(item.post_id)
        : item.feed_type === "TALE"
        ? await api.getTaleComments(item.world_id, item.tale_id)
        : await api.getMediaComments(item.world_id, item.media_id);
      setExpandedComments({ ...expandedComments, [item.key]: res.comments || [] });
    } catch (err) {
      notify(err.message);
    }
  };

  const handlePostComment = async (item) => {
    const txt = (commentInputs[item.key] || "").trim();
    if (!txt) return;
    try {
      if (item.feed_type === "HEAVENLY_POST") {
        await api.addHeavenlyPostComment(item.post_id, txt);
        const res = await api.getHeavenlyPostComments(item.post_id);
        setExpandedComments({ ...expandedComments, [item.key]: res.comments || [] });
      } else if (item.feed_type === "TALE") {
        await api.addTaleComment(item.world_id, item.tale_id, txt);
        const res = await api.getTaleComments(item.world_id, item.tale_id);
        setExpandedComments({ ...expandedComments, [item.key]: res.comments || [] });
      } else {
        await api.addMediaComment(item.world_id, item.media_id, txt);
        const res = await api.getMediaComments(item.world_id, item.media_id);
        setExpandedComments({ ...expandedComments, [item.key]: res.comments || [] });
      }
      setCommentInputs({ ...commentInputs, [item.key]: "" });
      onRefreshFeed();
    } catch (err) {
      notify(err.message);
    }
  };

  const handleLikeOrReact = async (item, reactionType = "LIKE") => {
    const prevRx = item.my_reaction || null;
    const prevCount = Number(item.likes_count || 0);
    const toggledOff = prevRx === reactionType;
    const optNext = {
      my_reaction: toggledOff ? null : reactionType,
      likes_count: Math.max(0, prevCount + (toggledOff ? -1 : prevRx ? 0 : 1))
    };
    setOptimisticRx((prev) => ({ ...prev, [item.key]: optNext }));
    try {
      const res = item.feed_type === "HEAVENLY_POST"
        ? await api.reactHeavenlyPost(item.post_id, reactionType)
        : item.feed_type === "TALE"
        ? await api.likeTale(item.world_id, item.tale_id)
        : await api.likeMedia(item.world_id, item.media_id);
      if (res.removed) {
        notify("Reaction removed.");
      } else {
        notify(res.already_liked ? `Reaction updated (${reactionType}).` : `Appreciated! (+${res.dp_rewarded ?? 0.1} DP to creator)`);
      }
      await Promise.all([onRefreshFeed(), onRefreshDashboard()]);
      setOptimisticRx((prev) => {
        const next = { ...prev };
        delete next[item.key];
        return next;
      });
    } catch (err) {
      setOptimisticRx((prev) => {
        const next = { ...prev };
        delete next[item.key];
        return next;
      });
      notify("Failed, try again");
    }
  };

  const handleQuickGift = async (item) => {
    if (!item.revealedGodId || item.revealedGodId === activeGod.god_id) return;
    try {
      await api.sendGift10x({
        recipient_god_id: item.revealedGodId,
        spend_amount: 10,
        note: `Pantheon Feed blessing for ${item.title || "post"}`
      });
      notify(`Sent 10 DP → ${item.authorLabel} received 100 DP!`);
      await onRefreshDashboard();
    } catch (err) {
      notify(err.message);
    }
  };

  const handleBookmark = async (item) => {
    try {
      const targetId = item.post_id || item.tale_id || item.media_id;
      const res = await api.toggleBookmark({
        target_type: item.feed_type,
        target_id: targetId,
        title: item.title || item.body?.slice(0, 60) || "Saved Post",
        subtitle: item.world_name || "Heavenly Realm"
      });
      notify(res.message);
      await onRefreshDashboard();
    } catch (err) {
      notify(err.message);
    }
  };

  const handleEchoSubmit = async (e) => {
    e.preventDefault();
    if (!echoTarget) return;
    try {
      const targetId = echoTarget.post_id || echoTarget.tale_id || echoTarget.media_id;
      const res = await api.createHeavenlyPost({
        body: echoComment.trim(),
        post_type: "TEXT",
        echo_target_type: echoTarget.feed_type,
        echo_target_id: targetId
      });
      notify(res.message || "Echoed to Heavenly Realm!");
      setEchoTarget(null);
      setEchoComment("");
      await Promise.all([onRefreshFeed(), onRefreshDashboard()]);
    } catch (err) {
      notify(err.message);
    }
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    try {
      await api.updateHeavenlyPost(editTarget.post_id, {
        title: editTitle,
        body: editBody,
        visibility: editVisibility
      });
      notify("Post updated.");
      setEditTarget(null);
      await onRefreshFeed();
    } catch (err) {
      notify(err.message);
    }
  };

  const handleDeletePost = async (item) => {
    try {
      await api.deleteHeavenlyPost(item.post_id);
      notify("Post deleted.");
      await onRefreshFeed();
    } catch (err) {
      notify(err.message);
    }
  };

  const handleReportSubmit = async (e) => {
    e.preventDefault();
    if (!reportTarget || !reportReason.trim()) return;
    try {
      const targetId = reportTarget.post_id || reportTarget.tale_id || reportTarget.media_id;
      const res = await api.submitReport({
        target_type: reportTarget.feed_type,
        target_id: targetId,
        reason: reportReason.trim()
      });
      notify(res.message || "Report submitted.");
      setReportTarget(null);
      setReportReason("");
    } catch (err) {
      notify(err.message);
    }
  };

  const myAvatarSrc = resolveMediaUrl(activeGod?.avatar_url);

  return (
    <div>
      {feedError && (
        <p role="alert" className="card" style={{ color: "var(--rose)", marginBottom: "0.75rem" }}>
          Feed could not be refreshed: {feedError}
        </p>
      )}
      {isFeedLoading && (
        <div className="feed-skeleton" aria-label="Loading feed" aria-busy="true">
          <div className="feed-skeleton-card">
            <div className="feed-skeleton-line short" />
            <div className="feed-skeleton-line" />
            <div className="feed-skeleton-line medium" />
            <div className="feed-skeleton-media" />
          </div>
          <div className="feed-skeleton-card">
            <div className="feed-skeleton-line short" />
            <div className="feed-skeleton-line" />
            <div className="feed-skeleton-line medium" />
            <div className="feed-skeleton-media" />
          </div>
          <div className="feed-skeleton-card">
            <div className="feed-skeleton-line short" />
            <div className="feed-skeleton-line" />
            <div className="feed-skeleton-line medium" />
            <div className="feed-skeleton-media" />
          </div>
        </div>
      )}
      {dailyQuote && (
        <div className="card" style={{ padding: "0.7rem 1rem", marginBottom: "0.75rem", borderLeft: "3px solid var(--gold)" }}>
          <div style={{ fontSize: "0.72rem", color: "var(--gold)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em" }}>
            Today&apos;s Whisper
          </div>
          <div style={{ fontSize: "0.88rem", color: "var(--text-main)", marginTop: "0.2rem" }}>
            &ldquo;{dailyQuote.content}&rdquo; <span style={{ color: "var(--text-muted)" }}>— {dailyQuote.author}</span>
          </div>
        </div>
      )}
      {/* Facebook-style Story Rings Strip */}
      <div className="card" style={{ padding: "0.9rem 1rem" }}>
        <div
          className="tux-composer-trigger"
          onClick={() => openComposer()}
          style={{ padding: "0 0 0.75rem", marginBottom: "0.75rem", borderBottom: "1px solid var(--border-subtle)" }}
        >
          <div className="avatar-orb" style={{ width: 36, height: 36, background: getConceptGradient("Time").background }}>
            {myAvatarSrc ? <img src={myAvatarSrc} alt={activeGod.godname} className="avatar-img" /> : getInitials(activeGod.godname)}
          </div>
          <div className="tux-composer-fake-input">
            Share a dispatch, tale, or video…
          </div>
          <button
            type="button"
            className="tux-icon-btn"
            title="Post Video"
            onClick={(e) => { e.stopPropagation(); openComposer("VIDEO"); }}
          >
            <Film size={18} color="#fe2c55" />
          </button>
          <button
            type="button"
            className="tux-icon-btn"
            title="Post Photo"
            onClick={(e) => { e.stopPropagation(); openComposer("IMAGE"); }}
          >
            <Image size={18} color="#20d5ec" />
          </button>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.4rem", flexWrap: "wrap", gap: "0.4rem" }}>
          <strong style={{ fontSize: "0.86rem", color: "var(--gold)" }}>✦ Active Gods & Realms</strong>
          <button className="btn btn-pill btn-primary" onClick={onOpenShorts}>
            <Film size={13} /> Watch Celestial Shorts
          </button>
        </div>
        <div className="story-strip">
          {(fyp.recommended_worlds || []).map((w) => {
            const grad = getConceptGradient(w.primary_concept_name);
            return (
              <button key={`w-${w.world_id}`} className="story-item" onClick={() => onOpenWorld(w.world_id)}>
                <div className="story-ring">
                  <div className="story-ring-inner" style={{ background: grad.background }}>
                    {getInitials(w.name)}
                  </div>
                </div>
                <span style={{ fontSize: "0.73rem", color: "var(--text-main)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", width: "100%" }}>
                  {w.name}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2-Column Facebook/X Desktop Feed Layout */}
      <div className="pantheon-grid" style={{ display: isFeedLoading ? "none" : undefined }}>
        <div>
          {/* Composer Sheet Modal */}
          {showComposer && (
            <div className="modal-backdrop" onClick={closeComposer}>
              <form
                onSubmit={handleQuickPublish}
                className="modal-card card"
                onClick={(e) => e.stopPropagation()}
                style={{ padding: "1.15rem" }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.85rem", paddingBottom: "0.65rem", borderBottom: "1px solid var(--border-subtle)" }}>
                  <strong style={{ fontSize: "1rem" }}>Create Dispatch</strong>
                  <button type="button" className="tux-icon-btn" onClick={closeComposer} aria-label="Close">
                    <X size={18} />
                  </button>
                </div>

                <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", marginBottom: "0.75rem" }}>
                  <button type="button" className={`btn btn-pill ${composerMode === "TEXT" ? "btn-primary" : ""}`} onClick={() => setComposerMode("TEXT")}>
                    <BookOpen size={13} /> Post / Story
                  </button>
                  <button
                    type="button"
                    className={`btn btn-pill ${composerMode === "VIDEO" ? "btn-primary" : ""}`}
                    onClick={() => { setComposerMode("VIDEO"); setComposerMediaType("VIDEO"); }}
                  >
                    <Film size={13} /> Video
                  </button>
                  <button
                    type="button"
                    className={`btn btn-pill ${composerMode === "IMAGE" ? "btn-primary" : ""}`}
                    onClick={() => { setComposerMode("IMAGE"); setComposerMediaType("IMAGE"); }}
                  >
                    <Image size={13} /> Photo / Art
                  </button>
                </div>

                <div className="grid-2" style={{ gap: "0.65rem", marginBottom: "0.6rem" }}>
                  <select className="select" style={{ marginTop: 0 }} value={targetDestination} onChange={(e) => setTargetDestination(e.target.value)}>
                    <option value="HEAVENLY">✦ Heavenly Realm</option>
                    {writableWorlds.map((w) => (
                      <option key={w.world_id} value={w.world_id}>World: {w.name}</option>
                    ))}
                  </select>
                  <input
                    className="input"
                    style={{ marginTop: 0 }}
                    placeholder={composerMode === "VIDEO" ? "Video Title…" : composerMode === "IMAGE" ? "Photo Title…" : "Post or Tale Title…"}
                    value={composerTitle}
                    onChange={(e) => setComposerTitle(e.target.value)}
                  />
                </div>

                {composerMode !== "TEXT" && (
                  <div style={{ marginBottom: "0.65rem" }}>
                    <MediaUploadPicker
                      accept={composerMode === "VIDEO" ? "video/*" : "image/*,.pdf"}
                      label={composerMode === "VIDEO" ? "Upload Video (.mp4, .webm, .mov)" : "Upload Image or Document"}
                      valueUrl={composerUrl}
                      mediaType={composerMediaType}
                      onUploaded={({ file_url, media_type, file_size_bytes, titleSuggestion }) => {
                        setComposerUrl(file_url);
                        setComposerMediaType(media_type);
                        setComposerFileSize(file_size_bytes);
                        if (!composerTitle.trim() && titleSuggestion) setComposerTitle(titleSuggestion);
                      }}
                      onUrlChange={(val) => {
                        setComposerUrl(val);
                        setComposerMediaType(composerMode === "VIDEO" ? "VIDEO" : "IMAGE");
                      }}
                      notify={notify}
                    />
                  </div>
                )}

                <textarea
                  className="textarea"
                  rows={3}
                  placeholder={composerMode === "TEXT" ? "What is happening across your Domain? Try #TimeWeave or @Lyra Astra" : "Caption or description (optional)…"}
                  value={composerBody}
                  onChange={(e) => setComposerBody(e.target.value)}
                />

                {mentionSuggestions.length > 0 && (
                  <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap", marginTop: "0.45rem" }}>
                    <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>Mention:</span>
                    {mentionSuggestions.map((g) => (
                      <button key={g.god_id} type="button" className="hashtag-pill" onClick={() => applyMention(g.godname)}>
                        @{g.godname}
                      </button>
                    ))}
                  </div>
                )}

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", marginTop: "0.85rem", flexWrap: "wrap" }}>
                  {targetDestination === "HEAVENLY" ? (
                    <select className="select" style={{ width: 170, marginTop: 0 }} value={composerVisibility} onChange={(e) => setComposerVisibility(e.target.value)}>
                      <option value="PUBLIC">Public Universe</option>
                      <option value="NEIGHBORS">Neighbors Only</option>
                    </select>
                  ) : <span />}
                  <button className="btn btn-primary" type="submit">
                    <PlusCircle size={15} /> {targetDestination === "HEAVENLY" ? "Publish Post" : "Publish to World"}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Feed Filter Pills + Active Hashtag Pill */}
          <div className="immersive-feed-filters" style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center", marginBottom: "1rem" }}>
            {[
              { id: "FOR_YOU", label: `For You (${allFeedItems.length})` },
              { id: "FOLLOWING", label: `Following (${(fyp.following_feed || []).length})` },
              { id: "VIDEOS", label: "Videos" },
              { id: "HEAVENLY", label: "Heavenly Posts" },
              { id: "TALES", label: "World Tales" }
            ].map((tab) => (
              <button
                key={tab.id}
                className={`btn btn-pill ${feedScope === tab.id ? "btn-primary" : ""}`}
                onClick={() => setFeedScope(tab.id)}
              >
                {tab.label}
              </button>
            ))}
            {activeTag && (
              <button className="hashtag-pill active" onClick={() => setActiveTag("")}>
                <Hash size={12} /> {activeTag.replace(/^#/, "")} ×
              </button>
            )}
          </div>

          {/* Pantheon Stream */}
          {displayedItems.length === 0 ? (
            <div className="card">
              <p style={{ color: "var(--text-muted)", margin: 0 }}>
                No posts match this filter yet. Post above or clear your filter!
              </p>
            </div>
          ) : (
            <div className="immersive-feed-scroll">
              {displayedItems.map((item) => {
              const grad = getConceptGradient(item.primary_concept_name);
              const canGift = Boolean(item.revealedGodId && item.revealedGodId !== activeGod.god_id);
              const isOwner = item.feed_type === "HEAVENLY_POST" && (item.author_god_id === activeGod.god_id || activeGod.is_admin);
              const isVideo = item.media_type === "VIDEO" || item.post_type === "VIDEO";
              const isImage = item.media_type === "IMAGE" || item.post_type === "IMAGE";
              const mediaSrc = resolveMediaUrl(item.file_url || item.media_url);
              const itemId = item.post_id || item.tale_id || item.media_id;
              const isSaved = savedBookmarkKeys.has(`${item.feed_type}:${itemId}`);
              const authorAvatar = resolveMediaUrl(item.authorAvatarUrl);
              const hasMedia = Boolean(mediaSrc && (isVideo || isImage));

              return (
                <article key={item.key} className={`card card-interactive immersive-feed-card${hasMedia ? " has-media" : " text-only"}`}>
                  <div className="immersive-feed-header">
                    <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
                      <div className="avatar-orb" style={{ background: grad.background }}>
                        {authorAvatar ? <img src={authorAvatar} alt={item.authorLabel} className="avatar-img" /> : getInitials(item.authorLabel)}
                      </div>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", flexWrap: "wrap" }}>
                          {item.revealedGodId ? (
                            <a
                              href="#god"
                              onClick={(e) => { e.preventDefault(); onOpenGod(item.revealedGodId); }}
                              style={{ color: "var(--text-main)", fontWeight: 700, textDecoration: "none" }}
                            >
                              {item.authorLabel}
                            </a>
                          ) : (
                            <strong>🎭 {item.authorLabel}</strong>
                          )}
                          {item.primary_concept_name && <span className="badge badge-cyan">{item.primary_concept_name}</span>}
                          {item.visibility === "NEIGHBORS" && <span className="badge badge-gold">Neighbors</span>}
                        </div>
                        <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                          {item.world_id ? (
                            <>in <a href="#world" onClick={(e) => { e.preventDefault(); onOpenWorld(item.world_id); }} style={{ color: "var(--gold)", textDecoration: "none" }}>{item.world_name}</a> • </>
                          ) : (
                            <>in <span style={{ color: "var(--gold)" }}>Heavenly Realm</span> • </>
                          )}
                          {formatRelativeTime(item.created_at)}
                        </div>
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: "0.35rem", alignItems: "center" }}>
                      <span className={`badge ${item.feed_type === "TALE" ? "badge-emerald" : isVideo ? "badge-cyan" : "badge-violet"}`}>
                        {item.feed_type === "TALE" ? item.canon_status : item.media_type || item.post_type}
                      </span>
                      {isOwner && (
                        <>
                          <button
                            className="btn"
                            title="Edit Post"
                            onClick={() => {
                              setEditTarget(item);
                              setEditTitle(item.title || "");
                              setEditBody(item.body || "");
                              setEditVisibility(item.visibility || "PUBLIC");
                            }}
                          >
                            <Pencil size={13} />
                          </button>
                          <button className="btn" title="Delete Post" onClick={() => handleDeletePost(item)}>
                            <Trash2 size={13} color="var(--rose)" />
                          </button>
                        </>
                      )}
                      {!isOwner && (
                        <button className="btn" title="Report Content" onClick={() => setReportTarget(item)}>
                          <Flag size={13} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="immersive-feed-caption">
                    <div className={`immersive-feed-backdrop${hasMedia ? " has-media" : " text-only"}`} style={{ background: grad.background }}>
                      {isVideo && mediaSrc && (
                        <div className="immersive-feed-media-slot">
                          <VideoPlayer
                            url={mediaSrc}
                            title={item.title || "Video"}
                            description={item.description || item.body}
                            conceptName={item.primary_concept_name}
                            variant={immersiveFeed ? "short" : "feed"}
                            muted={feedMuted}
                            onToggleMute={() => setFeedMuted((muted) => !muted)}
                          />
                        </div>
                      )}
                      {isImage && mediaSrc && (
                        <img
                          src={mediaSrc}
                          alt={item.title || "Post artwork"}
                          loading="lazy"
                          decoding="async"
                          width={800}
                          height={450}
                          className="immersive-feed-media-image"
                          style={{ background: "rgba(255,255,255,0.06)" }}
                        />
                      )}
                      {hasMedia && <div className="immersive-feed-scrim" />}
                    </div>
                    <div className="immersive-feed-copy">
                    {item.title && <h3 style={{ margin: "0 0 0.35rem" }}>{renderTextWithHashtags(item.title, setActiveTag)}</h3>}
                    {item.recommendation_reason && (
                      <div style={{ fontSize: "0.75rem", color: "var(--emerald)", marginBottom: "0.45rem" }}>
                        <Sparkles size={11} /> {item.recommendation_reason}
                      </div>
                    )}
                    {(isImage || isVideo) && !mediaSrc && (
                      <p style={{ color: "var(--rose)", margin: "0.3rem 0", fontSize: "0.82rem" }}>
                        No image or video file was attached to this post. Re-upload it in a new post to display it.
                      </p>
                    )}

                    {item.feed_type === "TALE" ? (
                      <>
                        {item.summary && <p style={{ color: "var(--text-muted)", margin: "0 0 0.4rem", fontSize: "0.88rem" }}>{renderTextWithHashtags(item.summary, setActiveTag)}</p>}
                        {item.excerpt && (
                          <div style={{ background: "rgba(9, 13, 28, 0.65)", padding: "0.85rem 1rem", borderRadius: 12, borderLeft: "3px solid var(--gold)" }}>
                            {item.chapter_title && <div style={{ fontSize: "0.76rem", color: "var(--gold)", fontWeight: 700 }}>{item.chapter_title}</div>}
                            <p className="tale-reader-body" style={{ marginBottom: 0 }}>{renderTextWithHashtags(item.excerpt, setActiveTag)}</p>
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        {(item.media_type === "DOCUMENT" || item.post_type === "DOCUMENT") && (
                          <div style={{ background: "rgba(245, 196, 81, 0.08)", border: "1px solid rgba(245, 196, 81, 0.25)", padding: "0.9rem", borderRadius: 12, marginBottom: "0.45rem" }}>
                            <FileText size={16} color="var(--gold)" /> <strong style={{ color: "var(--gold)" }}>Lore Document</strong>
                          </div>
                        )}
                        {(item.body || item.description) && (
                          <p style={{ margin: "0.3rem 0 0", fontSize: "0.92rem", color: "#e2e8f0", lineHeight: 1.55 }}>
                            {renderTextWithHashtags(item.body || item.description, setActiveTag)}
                          </p>
                        )}
                      </>
                    )}

                    {/* Echoed / Quoted Lore Card */}
                    {item.echo_preview && (
                      <div className="echo-card">
                        <div style={{ fontSize: "0.75rem", color: "var(--cyan)", fontWeight: 700, marginBottom: "0.2rem" }}>
                          <Repeat2 size={12} /> Echoed {item.echo_preview.target_type} from {item.echo_preview.author_label}
                          {item.echo_preview.world_name ? ` • ${item.echo_preview.world_name}` : ""}
                        </div>
                        {item.echo_preview.title && <div style={{ fontWeight: 700 }}>{item.echo_preview.title}</div>}
                        {item.echo_preview.excerpt && (
                          <div style={{ fontSize: "0.84rem", color: "var(--text-muted)", marginTop: "0.2rem" }}>
                            {item.echo_preview.excerpt}
                          </div>
                        )}
                        {item.echo_preview.world_id && (
                          <button className="btn" style={{ marginTop: "0.45rem" }} onClick={() => onOpenWorld(item.echo_preview.world_id)}>
                            <Globe size={13} /> Open World
                          </button>
                        )}
                      </div>
                    )}
                    </div>
                  </div>

                  {/* Action Bar */}
                  <div className="immersive-feed-action-bar" style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap", alignItems: "center", marginTop: "0.85rem", paddingTop: "0.75rem", borderTop: "1px solid var(--border-subtle)" }}>
                    {item.feed_type === "HEAVENLY_POST" ? (
                      <div className="immersive-feed-reactions" style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap" }}>
                        {REACTIONS.map((rx) => {
                          const opt = optimisticRx[item.key];
                          const activeRx = opt ? opt.my_reaction : item.my_reaction;
                          const baseCount = item.reaction_counts?.[rx.key] ?? (rx.key === "LIKE" ? item.likes_count || 0 : 0);
                          const count = opt && rx.key === "LIKE" ? opt.likes_count : baseCount;
                          return (
                            <button
                              key={rx.key}
                              className={`reaction-pill ${activeRx === rx.key ? "active" : ""}`}
                              onClick={() => handleLikeOrReact(item, rx.key)}
                              title={rx.label}
                            >
                              {rx.emoji} {count > 0 && <span className="immersive-feed-count">{count}</span>}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <button className="btn" title="Like" aria-label="Like post" onClick={() => handleLikeOrReact(item, "LIKE")}>
                        <Heart size={14} color="var(--rose)" fill={optimisticRx[item.key]?.my_reaction ? "var(--rose)" : "none"} />{" "}
                        <span className="immersive-feed-count">{optimisticRx[item.key]?.likes_count ?? (item.likes_count || 0)}</span>
                      </button>
                    )}
                    {String(item.primary_concept_name || "").toUpperCase() === "GOD" && (
                      <button className="btn" title="Read WEB Scripture" onClick={() => handleToggleGodVerse(item.key)}>
                        <BookOpen size={14} color="var(--gold)" /> {godVerses[item.key] ? "Hide WEB Verse" : "WEB Verse"}
                      </button>
                    )}

                    <button className="btn" title="Comments" aria-label={`Open ${item.comments_count || 0} comments`} onClick={() => handleToggleComments(item)}>
                      <MessageCircle size={14} color="var(--cyan)" /> <span className="immersive-feed-count">{item.comments_count || 0}</span>
                    </button>
                    <button className="btn" onClick={() => { setEchoTarget(item); setEchoComment(""); }} title="Echo / Repost to Heavenly Realm" aria-label="Echo post">
                      <Repeat2 size={14} color="var(--emerald)" /> Echo
                    </button>
                    <button
                      className={`btn ${isSaved ? "btn-primary" : ""}`}
                      onClick={() => handleBookmark(item)}
                      title="Save to Cosmic Vault"
                      aria-label={isSaved ? "Remove saved post" : "Save post"}
                    >
                      <Bookmark size={14} /> {isSaved ? "Saved" : "Save"}
                    </button>
                    {canGift && (
                      <button className="btn" onClick={() => handleQuickGift(item)} title="Gift 10:100 DP" aria-label="Gift 10:100 DP">
                        <Gift size={14} color="var(--gold)" /> 10:100
                      </button>
                    )}
                    {item.world_id && (
                      <button className="btn" style={{ marginLeft: "auto" }} onClick={() => onOpenWorld(item.world_id)} title="Open world" aria-label="Open world">
                        <Globe size={14} /> World
                      </button>
                    )}
                  </div>

                  {godVerses[item.key] && (
                    <div style={{ marginTop: "0.65rem", padding: "0.65rem 0.85rem", borderRadius: 10, background: "rgba(250, 206, 21, 0.08)", borderLeft: "3px solid var(--gold)", fontSize: "0.85rem" }}>
                      <div style={{ fontSize: "0.72rem", color: "var(--gold)", fontWeight: 700, marginBottom: "0.2rem" }}>
                        {godVerses[item.key].reference} ({godVerses[item.key].translation || "WEB"})
                      </div>
                      <div style={{ color: "var(--text-main)", fontStyle: "italic" }}>{godVerses[item.key].text}</div>
                    </div>
                  )}

                  {/* Inline Comments */}
                  {expandedComments[item.key] && (
                    <div className="immersive-feed-comments" style={{ marginTop: "0.75rem", paddingTop: "0.7rem", borderTop: "1px solid rgba(255,255,255,0.06)" }}>
                      {expandedComments[item.key].length === 0 ? (
                        <div style={{ fontSize: "0.82rem", color: "var(--text-muted)", marginBottom: "0.45rem" }}>No comments yet.</div>
                      ) : (
                        expandedComments[item.key].map((cm) => (
                          <div key={cm.comment_id} style={{ fontSize: "0.84rem", marginBottom: "0.35rem" }}>
                            <strong style={{ color: "var(--gold)" }}>{cm.author_label}:</strong> {cm.body}
                          </div>
                        ))
                      )}
                      <div style={{ display: "flex", gap: "0.4rem", marginTop: "0.45rem" }}>
                        <input
                          className="input"
                          style={{ marginTop: 0 }}
                          placeholder="Write a comment..."
                          value={commentInputs[item.key] || ""}
                          onChange={(e) => setCommentInputs({ ...commentInputs, [item.key]: e.target.value })}
                        />
                        <button className="btn btn-primary" onClick={() => handlePostComment(item)}>
                          <Send size={14} />
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
              })}
              <div ref={loadMoreRef} style={{ textAlign: "center", padding: "0.75rem 0" }}>
                {hasMoreFeed ? (
                  <button type="button" className="btn btn-pill" onClick={handleLoadMoreFeed} disabled={loadingMore}>
                    {loadingMore ? "Loading more…" : "Load More Stories"}
                  </button>
                ) : (
                  <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>You&apos;ve reached the end of the timeline.</span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Right Rail (Facebook / X Desktop Convenience) */}
        <aside className="pantheon-rail">
          <div className="card" style={{ marginBottom: 0 }}>
            <h4 style={{ margin: "0 0 0.5rem" }}><Hash size={15} color="var(--cyan)" /> Trending Across Realms</h4>
            {(fyp.trending_tags || []).length === 0 ? (
              <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", margin: 0 }}>
                Add #hashtags to your Heavenly posts to start a cosmic trend!
              </p>
            ) : (
              <>
                <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                  {(showAllTrending ? fyp.trending_tags : fyp.trending_tags.slice(0, 3)).map((t) => (
                    <button
                      key={t.tag}
                      className={`hashtag-pill ${activeTag.toLowerCase() === t.tag.toLowerCase() ? "active" : ""}`}
                      onClick={() => setActiveTag((prev) => (prev.toLowerCase() === t.tag.toLowerCase() ? "" : t.tag))}
                    >
                      {t.tag} <span style={{ opacity: 0.75 }}>({t.count})</span>
                    </button>
                  ))}
                </div>
                {fyp.trending_tags.length > 3 && (
                  <button
                    className="btn btn-ghost"
                    type="button"
                    onClick={() => setShowAllTrending((show) => !show)}
                    style={{ marginTop: "0.45rem", padding: "0.2rem 0.35rem", minHeight: 0, color: "var(--cyan)" }}
                  >
                    {showAllTrending ? "See less" : "See more"}
                  </button>
                )}
              </>
            )}
          </div>
        </aside>
      </div>

      {/* Echo Modal */}
      {echoTarget && (
        <div className="modal-backdrop" onClick={() => setEchoTarget(null)}>
          <form className="card modal-card" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()} onSubmit={handleEchoSubmit}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0 }}><Repeat2 size={17} color="var(--emerald)" /> Echo to Heavenly Realm</h3>
              <button className="btn" type="button" onClick={() => setEchoTarget(null)}><X size={15} /></button>
            </div>
            <p style={{ fontSize: "0.84rem", color: "var(--text-muted)" }}>
              Sharing <strong>{echoTarget.title || echoTarget.authorLabel}</strong> to your followers and the Pantheon Feed.
            </p>
            <textarea
              className="textarea"
              rows={3}
              placeholder="Add your divine commentary or #hashtags (optional)..."
              value={echoComment}
              onChange={(e) => setEchoComment(e.target.value)}
            />
            <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.8rem" }}>
              <button className="btn btn-primary" type="submit">Publish Echo</button>
              <button className="btn" type="button" onClick={() => setEchoTarget(null)}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Post Modal */}
      {editTarget && (
        <div className="modal-backdrop" onClick={() => setEditTarget(null)}>
          <form className="card modal-card" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()} onSubmit={handleEditSubmit}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0 }}>Edit Heavenly Post</h3>
              <button className="btn" type="button" onClick={() => setEditTarget(null)}><X size={15} /></button>
            </div>
            <label className="label">Title</label>
            <input className="input" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
            <label className="label">Body</label>
            <textarea className="textarea" rows={3} value={editBody} onChange={(e) => setEditBody(e.target.value)} />
            <label className="label">Visibility</label>
            <select className="select" value={editVisibility} onChange={(e) => setEditVisibility(e.target.value)}>
              <option value="PUBLIC">Public</option>
              <option value="NEIGHBORS">Neighbors Only</option>
            </select>
            <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.85rem" }}>
              <button className="btn btn-primary" type="submit">Save Changes</button>
              <button className="btn" type="button" onClick={() => setEditTarget(null)}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      {/* Report Modal */}
      {reportTarget && (
        <div className="modal-backdrop" onClick={() => setReportTarget(null)}>
          <form className="card modal-card" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()} onSubmit={handleReportSubmit}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0 }}><Flag size={16} color="var(--rose)" /> Report Content</h3>
              <button className="btn" type="button" onClick={() => setReportTarget(null)}><X size={15} /></button>
            </div>
            <p style={{ fontSize: "0.84rem", color: "var(--text-muted)" }}>
              Flagging "{reportTarget.title || reportTarget.authorLabel}" for Admin review.
            </p>
            <input className="input" value={reportReason} onChange={(e) => setReportReason(e.target.value)} placeholder="Describe the issue..." required />
            <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.8rem" }}>
              <button className="btn btn-primary" type="submit">Submit Report</button>
              <button className="btn" type="button" onClick={() => setReportTarget(null)}>Cancel</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
