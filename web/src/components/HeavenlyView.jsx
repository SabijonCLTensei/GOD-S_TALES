import React, { useEffect, useMemo, useRef, useState } from "react";
import { Compass, Film, Users, MessageCircle, Send, Sparkles, Trophy, Video, Phone, Trash2, Edit3, CornerUpLeft, Paperclip, Copy, Download, ChevronLeft, MoreHorizontal } from "lucide-react";
import { api, resolveMediaUrl } from "../api";
import { callClient } from "../utils/callClient";
import LiveBadgeAvatar from "./LiveBadgeAvatar";
import ShortsFeedView from "./ShortsFeedView";
import PantheonFeedView from "./PantheonFeedView";
import { formatRelativeTime, getConceptGradient, getInitials } from "../utils/cosmicArt";
import { formatDPText, formatNumber } from "../utils/format";

export default function HeavenlyView({
  activeGod,
  dashboard,
  savedBookmarkKeys = new Set(),
  subModeRequest = null,
  feedTopBar,
  followCostDp = 50,
  onOpenGod,
  onOpenWorld,
  onStartCall,
  onRefreshDashboard,
  notify
}) {
  const [subMode, setSubMode] = useState("FEED");
  const [fyp, setFyp] = useState({
    recommended_gods: [],
    recommended_worlds: [],
    recent_tales: [],
    recent_media: [],
    heavenly_posts: [],
    following_feed: [],
    trending_tags: []
  });
  const [feedLoading, setFeedLoading] = useState(true);
  const [feedError, setFeedError] = useState("");
  const [leaderboard, setLeaderboard] = useState([]);
  const [sortBy, setSortBy] = useState("angels");
  const [messages, setMessages] = useState([]);
  const [callHistory, setCallHistory] = useState([]);
  const [activePeerId, setActivePeerId] = useState("");
  const [mobileShowingThread, setMobileShowingThread] = useState(false);
  const [peerSearch, setPeerSearch] = useState("");
  const [pmBody, setPmBody] = useState("");
  const [attUploading, setAttUploading] = useState(false);
  const [pendingAttachment, setPendingAttachment] = useState(null);
  const [replyTo, setReplyTo] = useState(null);
  const [editingPmId, setEditingPmId] = useState(null);
  const [editBody, setEditBody] = useState("");
  const [onlineIds, setOnlineIds] = useState(new Set());
  const chatBottomRef = useRef(null);

  useEffect(() => {
    if (subModeRequest?.mode) {
      setSubMode(subModeRequest.mode);
    }
  }, [subModeRequest]);

  useEffect(() => {
    if (subMode !== "WHISPERS") setMobileShowingThread(false);
  }, [subMode]);

  const loadAll = async (sort = sortBy) => {
    setFeedLoading(true);
    setFeedError("");
    try {
      const [feedRes, discoverRes, fypRes, lbRes, msgRes] = await Promise.all([
        api.getFeed().catch(() => ({ feed: [] })),
        api.getDiscover().catch(() => ({ recommended_gods: [], recommended_worlds: [] })),
        api.getFyp(),
        api.getLeaderboard(sort).catch(() => ({ leaderboard: [] })),
        api.getMessages().catch(() => ({ messages: [] }))
      ]);
      setFyp({
        ...fypRes,
        following_feed: feedRes.feed || fypRes.following_feed || [],
        recommended_gods: discoverRes.recommended_gods || fypRes.recommended_gods || [],
        recommended_worlds: discoverRes.recommended_worlds || fypRes.recommended_worlds || [],
        trending_tags: discoverRes.trending_tags || fypRes.trending_tags || []
      });
      setLeaderboard(lbRes.leaderboard || []);
      setMessages(msgRes.messages || []);
      if (!activePeerId) {
        const firstMsgPeer = (msgRes.messages || [])[0];
        if (firstMsgPeer) {
          const peerId = firstMsgPeer.sender_god_id === activeGod.god_id
            ? firstMsgPeer.recipient_god_id
            : firstMsgPeer.sender_god_id;
          setActivePeerId(peerId);
        } else if ((fypRes.recommended_gods || []).length > 0) {
          setActivePeerId(fypRes.recommended_gods[0].god_id);
        }
      }
    } catch (err) {
      setFeedError(err.message || "The feed could not be loaded.");
      notify(err.message);
    } finally {
      setFeedLoading(false);
    }
  };

  useEffect(() => {
    loadAll(sortBy);
  }, [sortBy]);

  // Real-time Whisper push + call history refresh + online presence via authenticated /ws/calls socket
  useEffect(() => {
    setOnlineIds(new Set(callClient.onlineGodIds));
    const unsub = callClient.subscribe((msg) => {
      if (msg.type === "CALL_WS_READY" || msg.type === "PRESENCE_UPDATE") {
        setOnlineIds(new Set(callClient.onlineGodIds));
      } else if (["WHISPER_MESSAGE", "WHISPER_EDIT", "WHISPER_DELETE", "WHISPER_REACT", "WHISPER_READ"].includes(msg.type)) {
        api.getMessages().then((res) => setMessages(res.messages || [])).catch(() => {});
      } else if (["CALL_END", "CALL_DECLINE", "CALL_MISSED", "CALL_BUSY", "CALL_HISTORY_UPDATED"].includes(msg.type)) {
        if (activePeerId) {
          api.getCallHistory(activePeerId).then((r) => setCallHistory(r.calls || [])).catch(() => {});
        }
      }
    });
    return unsub;
  }, [activePeerId]);

  // Load private call history for selected peer & mark messages read
  useEffect(() => {
    if (subMode !== "WHISPERS" || !activePeerId) return undefined;
    api.getCallHistory(activePeerId).then((r) => setCallHistory(r.calls || [])).catch(() => {});
    api.markMessagesRead(activePeerId).catch(() => {});
    const id = setInterval(() => {
      api.getMessages().then((res) => setMessages(res.messages || [])).catch(() => {});
      api.getCallHistory(activePeerId).then((r) => setCallHistory(r.calls || [])).catch(() => {});
    }, 15_000);
    return () => clearInterval(id);
  }, [subMode, activePeerId]);

  const shortsItems = useMemo(() => {
    const heavenly = (fyp.heavenly_posts || []).map((p) => ({
      id: `hp-${p.post_id}`,
      key: `hp-${p.post_id}`,
      kind: "HEAVENLY_POST",
      authorLabel: p.author_godname,
      authorGodname: p.author_godname,
      authorGodId: p.author_god_id,
      worldName: "Heavenly Realm",
      conceptTag: p.primary_concept_name || "Cosmos",
      body: p.body || "",
      likesCount: Number(p.likes_count || 0),
      commentsCount: Number(p.comments_count || 0),
      isLiked: Boolean(p.my_reaction),
      media_type: p.post_type,
      mediaType: p.post_type,
      file_url: p.media_url,
      videoUrl: p.media_url,
      ...p
    }));
    const tales = (fyp.recent_tales || []).map((t) => ({
      id: `tale-${t.tale_id}`,
      key: `tale-${t.tale_id}`,
      kind: "TALE",
      authorLabel: t.author_display_name,
      authorGodname: t.author_display_name,
      authorGodId: t.revealed_author_god_id || null,
      worldId: t.world_id,
      worldName: t.world_name,
      conceptTag: t.primary_concept_name || "Lore",
      body: t.excerpt || t.summary || "",
      likesCount: Number(t.likes_count || 0),
      commentsCount: Number(t.comments_count || 0),
      isLiked: Boolean(t.is_liked),
      mediaType: "TALE",
      ...t
    }));
    const media = (fyp.recent_media || []).map((m) => ({
      id: `media-${m.media_id}`,
      key: `media-${m.media_id}`,
      kind: "MEDIA",
      authorLabel: m.uploader_label,
      authorGodname: m.uploader_label,
      authorGodId: m.revealed_uploader_god_id || null,
      worldId: m.world_id,
      worldName: m.world_name,
      conceptTag: m.primary_concept_name || "Artifact",
      body: m.description || "",
      likesCount: Number(m.likes_count || 0),
      commentsCount: Number(m.comments_count || 0),
      isLiked: Boolean(m.is_liked),
      mediaType: m.media_type,
      videoUrl: m.file_url,
      ...m
    }));
    return [...heavenly, ...tales, ...media].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }, [fyp]);

  // Build Messenger conversation threads
  const peers = useMemo(() => {
    const map = new Map();
    for (const g of fyp.recommended_gods || []) {
      if (g.god_id !== activeGod.god_id) {
        map.set(g.god_id, {
          god_id: g.god_id,
          godname: g.godname,
          avatar_url: g.avatar_url,
          concept: g.primary_concept_name,
          lastMsg: null
        });
      }
    }
    for (const pm of messages) {
      const isMe = pm.sender_god_id === activeGod.god_id;
      const peerId = isMe ? pm.recipient_god_id : pm.sender_god_id;
      const peerName = isMe ? pm.recipient_godname : pm.sender_godname;
      const existing = map.get(peerId) || { god_id: peerId, godname: peerName, avatar_url: "", concept: "Cosmos", lastMsg: null };
      if (!existing.lastMsg || new Date(pm.created_at) > new Date(existing.lastMsg.created_at)) {
        existing.lastMsg = pm;
      }
      map.set(peerId, existing);
    }
    return Array.from(map.values())
      .filter((p) => !peerSearch.trim() || p.godname.toLowerCase().includes(peerSearch.trim().toLowerCase()))
      .sort((a, b) => {
        if (a.lastMsg && !b.lastMsg) return -1;
        if (!a.lastMsg && b.lastMsg) return 1;
        if (a.lastMsg && b.lastMsg) return new Date(b.lastMsg.created_at) - new Date(a.lastMsg.created_at);
        return a.godname.localeCompare(b.godname);
      });
  }, [fyp.recommended_gods, messages, activeGod.god_id, peerSearch]);

  const activeThreadMessages = useMemo(() => {
    if (!activePeerId) return [];
    return messages
      .filter((pm) =>
        (pm.sender_god_id === activeGod.god_id && pm.recipient_god_id === activePeerId) ||
        (pm.recipient_god_id === activeGod.god_id && pm.sender_god_id === activePeerId)
      )
      .slice()
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  }, [messages, activePeerId, activeGod.god_id]);

  useEffect(() => {
    if (subMode === "WHISPERS" && chatBottomRef.current) {
      chatBottomRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [activeThreadMessages.length, activePeerId, subMode]);

  const activePeer = peers.find((p) => p.god_id === activePeerId);

  const handleFollow = async (godId) => {
    try {
      const res = await api.followAngel(godId);
      notify(res.message);
      await Promise.all([loadAll(), onRefreshDashboard()]);
    } catch (err) {
      notify(err.message);
    }
  };

  const handleLikeToggle = async (item) => {
    try {
      if (item.kind === "TALE" || item.tale_id) {
        await api.likeTale(item.world_id || item.worldId, item.tale_id || item.id);
      } else if (item.kind === "MEDIA" || item.media_id) {
        await api.likeMedia(item.world_id || item.worldId, item.media_id || item.id);
      } else {
        await api.reactHeavenlyPost(item.post_id || item.id, "LIKE");
      }
    } catch (err) {
      notify(err.message);
    }
  };

  const handleDivineBundle = async (item) => {
    const outcome = { liked: false, gifted: false, followed: false, isSelf: false, errors: [] };
    try {
      await handleLikeToggle(item);
      outcome.liked = true;
    } catch (err) {
      outcome.errors.push(`Like: ${err.message}`);
    }

    const authorId = item.authorGodId || item.author_god_id || item.revealed_author_god_id || item.revealed_uploader_god_id;
    if (authorId && authorId === activeGod.god_id) {
      outcome.isSelf = true;
    } else if (authorId) {
      try {
        await api.sendGift10x({
          recipient_god_id: authorId,
          spend_amount: 10,
          idempotency_key: `bundle-${activeGod.god_id}-${item.id || item.key}-${Date.now()}`,
          note: "Divine Bundle Blessing"
        });
        outcome.gifted = true;
      } catch (err) {
        outcome.errors.push(`10:100 DP Gift: ${err.message}`);
      }
      try {
        await api.followAngel(authorId);
        outcome.followed = true;
      } catch (err) {
        if (!String(err.message || "").toLowerCase().includes("already an angel")) {
          outcome.errors.push(`Follow: ${err.message}`);
        } else {
          outcome.followed = true;
        }
      }
    }
    await Promise.all([loadAll(), onRefreshDashboard()]);
    return outcome;
  };

  const handleNeighbor = async (godId) => {
    try {
      await api.requestNeighbor(godId);
      notify("Neighbor request sent!");
    } catch (err) {
      notify(err.message);
    }
  };

  const handleSendPm = async (e) => {
    e.preventDefault();
    if (!activePeerId || (!pmBody.trim() && !pendingAttachment)) return;
    try {
      await api.sendMessage({
        recipient_god_id: activePeerId,
        body: pmBody.trim(),
        ...(replyTo?.pm_id ? { reply_to_pm_id: replyTo.pm_id } : {}),
        ...(pendingAttachment || {})
      });
      setPmBody("");
      setReplyTo(null);
      setPendingAttachment(null);
      await loadAll();
    } catch (err) {
      notify(err.message);
    }
  };

  const handleAttachFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setAttUploading(true);
    try {
      const uploaded = await api.uploadWhisperAttachment(file);
      setPendingAttachment(uploaded);
      notify(`Attached ${uploaded.attachment_name}`);
    } catch (err) {
      notify(err.message || "Attachment upload failed.");
    } finally {
      setAttUploading(false);
    }
  };

  return (
    <div className="heavenly-view-shell">
      <div className="heavenly-feed-nav-row">
        <div className="tux-tab-bar heavenly-feed-tabs">
          <button className={`tux-tab ${subMode === "FEED" ? "active" : ""}`} onClick={() => setSubMode("FEED")}>
            <Compass size={12} /> Feed
          </button>
          <button className={`tux-tab ${subMode === "SHORTS" ? "active" : ""}`} onClick={() => setSubMode("SHORTS")}>
            <Film size={12} /> Shorts <span className="heavenly-tab-count">({shortsItems.length})</span>
          </button>
          <button className={`tux-tab ${subMode === "DISCOVER" ? "active" : ""}`} onClick={() => setSubMode("DISCOVER")}>
            <Trophy size={12} /> Discover
          </button>
          <button className={`tux-tab ${subMode === "WHISPERS" ? "active" : ""}`} onClick={() => setSubMode("WHISPERS")}>
            <MessageCircle size={12} /> Whispers <span className="heavenly-tab-count">({messages.length})</span>
          </button>
        </div>
        {feedTopBar}
      </div>

      {subMode === "FEED" && (
        <PantheonFeedView
          activeGod={activeGod}
          dashboard={dashboard}
          fyp={fyp}
          isFeedLoading={feedLoading}
          feedError={feedError}
          savedBookmarkKeys={savedBookmarkKeys}
          onOpenGod={onOpenGod}
          onOpenWorld={onOpenWorld}
          onOpenShorts={() => setSubMode("SHORTS")}
          onRefreshFeed={() => loadAll()}
          onRefreshDashboard={onRefreshDashboard}
          notify={notify}
        />
      )}

      {subMode === "SHORTS" && (
        <ShortsFeedView
          activeGod={activeGod}
          items={shortsItems}
          savedBookmarkKeys={savedBookmarkKeys}
          onLikeToggle={(id) => {
            const item = shortsItems.find((s) => s.id === id || s.key === id || s.tale_id === id || s.post_id === id || s.media_id === id);
            if (item) return handleLikeToggle(item);
            return Promise.resolve();
          }}
          onFollowAuthor={async (authorId) => {
            const res = await api.followAngel(authorId);
            await Promise.all([loadAll(), onRefreshDashboard()]);
            return res;
          }}
          onDivineBundle={handleDivineBundle}
          onOpenGod={onOpenGod}
          onOpenWorld={(itemOrId) => {
            const wId = typeof itemOrId === "string" ? itemOrId : (itemOrId?.worldId || itemOrId?.world_id);
            if (wId) onOpenWorld(wId);
          }}
          onRefreshFeed={() => loadAll()}
          onRefreshDashboard={onRefreshDashboard}
          onNotify={notify}
          notify={notify}
        />
      )}

      {subMode === "DISCOVER" && (
        <div className="grid-2">
          <div className="card">
            <h3 style={{ marginTop: 0 }}><Sparkles size={16} color="var(--gold)" /> Suggested Gods</h3>
            {fyp.recommended_gods.map((g) => {
              const gAvatar = resolveMediaUrl(g.avatar_url);
              return (
                <div key={g.god_id} style={{ padding: "0.75rem 0", borderBottom: "1px solid var(--border-subtle)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                    <div style={{ display: "flex", gap: "0.65rem", alignItems: "center" }}>
                      <div className="avatar-orb" style={{ background: getConceptGradient(g.primary_concept_name).background }}>
                        {gAvatar ? <img src={gAvatar} alt={g.godname} width={44} height={44} loading="lazy" decoding="async" className="avatar-img" /> : getInitials(g.godname)}
                      </div>
                      <div>
                        <a href="#god" onClick={(e) => { e.preventDefault(); onOpenGod(g.god_id); }} style={{ color: "var(--text-main)", fontWeight: 700, textDecoration: "none" }}>
                          {g.godname}
                        </a>{" "}
                        <span className="badge badge-cyan">{g.primary_concept_name || "Unbound"}</span>
                        <div className="caption tabular-nums">
                          {g.domain_name} • {formatNumber(g.angel_count)} Angels • {formatDPText(g.dp_balance)}
                        </div>
                        <div style={{ fontSize: "0.75rem", color: "var(--emerald)", marginTop: "0.15rem" }}>{g.recommendation_reason}</div>
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: "0.4rem" }}>
                      <button className="btn" onClick={() => handleNeighbor(g.god_id)}>+ Neighbor</button>
                      <button className="btn btn-primary" onClick={() => handleFollow(g.god_id)}>
                        Follow ({followCostDp} DP)
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            <h4 style={{ marginTop: "1.25rem" }}>Featured Worlds</h4>
            {fyp.recommended_worlds.map((w) => (
              <div key={w.world_id} style={{ padding: "0.6rem 0", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <strong>{w.name}</strong> <span className="badge badge-gold">{w.primary_concept_name || "Custom"}</span>
                  <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>{w.recommendation_reason} • {w.member_count} Avatars</div>
                </div>
                <button className="btn" onClick={() => onOpenWorld(w.world_id)}>Explore</button>
              </div>
            ))}
          </div>

          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
              <h3 style={{ margin: 0 }}><Trophy size={16} color="var(--gold)" /> Pantheon Leaderboard</h3>
              <select className="select" style={{ width: 160, marginTop: 0 }} value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                <option value="angels">Most Angels</option>
                <option value="earned_dp">Earned DP</option>
                <option value="neighbors">Most Neighbors</option>
                <option value="worlds">Most Worlds</option>
              </select>
            </div>
            {leaderboard.map((g, idx) => (
              <div key={g.god_id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.55rem 0", borderBottom: "1px solid var(--border-subtle)", fontSize: "0.88rem" }}>
                <span>
                  <span className={`badge ${idx === 0 ? "badge-gold" : ""}`} style={{ marginRight: "0.4rem" }}>#{idx + 1}</span>
                  <a href="#god" onClick={(e) => { e.preventDefault(); onOpenGod(g.god_id); }} style={{ color: "var(--gold)", fontWeight: 700, textDecoration: "none" }}>
                    {g.godname}
                  </a>{" "}
                  <span style={{ color: "var(--text-muted)" }}>({g.primary_concept || "—"})</span>
                </span>
                <span className="tabular-nums">{formatNumber(g.angel_count)} Angels • {formatDPText(g.earned_dp)} Earned</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {subMode === "WHISPERS" && (
        <div className="card whisper-messenger-card">
          {/* Chat Heads strip with real-time online & clickable LIVE indicators */}
          {peers.length > 0 && (
            <div className="whisper-chat-heads" style={{ display: "flex", gap: "0.7rem", overflowX: "auto", paddingBottom: "0.7rem", marginBottom: "0.7rem", borderBottom: "1px solid var(--border-subtle)" }}>
              {peers.slice(0, 14).map((p) => (
                <div
                  key={`head-${p.god_id}`}
                  onClick={() => { setActivePeerId(p.god_id); setMobileShowingThread(true); }}
                  style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, minWidth: 56, cursor: "pointer", opacity: activePeerId === p.god_id ? 1 : 0.85 }}
                >
                  <LiveBadgeAvatar
                    godId={p.god_id}
                    godname={p.godname}
                    avatarUrl={p.avatar_url}
                    conceptName={p.concept}
                    size={44}
                    isOnline={onlineIds.has(String(p.god_id))}
                  />
                  <span style={{ fontSize: "0.68rem", maxWidth: 58, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {p.godname}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className={`messenger-grid ${mobileShowingThread ? "mobile-show-thread" : ""}`}>
            <div className="chat-thread-list">
              <div className="chat-thread-heading">
                <MessageCircle size={14} /> Conversations
              </div>
              <input
                className="input whisper-peer-search"
                style={{ marginTop: 0, marginBottom: "0.45rem", padding: "0.45rem 0.65rem", fontSize: "0.82rem" }}
                placeholder="Search Gods..."
                value={peerSearch}
                onChange={(e) => setPeerSearch(e.target.value)}
              />
              {peers.map((p) => (
                <button
                  key={p.god_id}
                  className={`nav-btn ${activePeerId === p.god_id ? "active" : ""}`}
                  style={{ padding: "0.55rem 0.65rem" }}
                  onClick={() => { setActivePeerId(p.god_id); setMobileShowingThread(true); }}
                >
                  <LiveBadgeAvatar
                    godId={p.god_id}
                    godname={p.godname}
                    avatarUrl={p.avatar_url}
                    conceptName={p.concept}
                    size={36}
                    isOnline={onlineIds.has(String(p.god_id))}
                  />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: "0.86rem", display: "flex", alignItems: "center", gap: 5 }}>
                      <span>{p.godname}</span>
                    </div>
                    <div style={{ fontSize: "0.74rem", color: "var(--text-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {p.lastMsg ? (p.lastMsg.attachment_name ? `📎 ${p.lastMsg.attachment_name}` : p.lastMsg.body) : "Start a whisper..."}
                    </div>
                  </div>
                </button>
              ))}
              {peers.length === 0 && (
                <div className="whisper-empty-state">
                  <MessageCircle size={20} />
                  <strong>{peerSearch.trim() ? "No Gods found" : "No conversations yet"}</strong>
                  <span>{peerSearch.trim() ? "Try a different name." : "Start a Whisper from a God's profile."}</span>
                </div>
              )}
            </div>

            <div className="messenger-chat-pane" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", minHeight: 400 }}>
              <div className="messenger-chat-content">
                <div className="messenger-chat-header">
                  <button
                    type="button"
                    className="whisper-mobile-back"
                    aria-label="Back to conversations"
                    title="Back to conversations"
                    onClick={() => setMobileShowingThread(false)}
                  >
                    <ChevronLeft size={19} />
                  </button>
                  <div className="messenger-peer-summary">
                    <strong title={activePeer?.godname}>{activePeer ? `Whispering with ${activePeer.godname}` : "Select a God"}</strong>
                    {activePeer && (
                      <div style={{ fontSize: "0.72rem", color: onlineIds.has(String(activePeer.god_id)) ? "#22c55e" : "var(--text-muted)" }}>
                        {onlineIds.has(String(activePeer.god_id)) ? "Online now" : "Offline"}
                      </div>
                    )}
                  </div>
                  {activePeer && (
                    <div className="messenger-header-actions">
                      {onStartCall && (
                        <>
                          <button
                            className="btn btn-pill whisper-header-action"
                            type="button"
                            aria-label="Start voice call"
                            title="Voice Call"
                            onClick={() => onStartCall(activePeer, "AUDIO")}
                            style={{ background: "rgba(34,197,94,0.18)", color: "#86efac", border: "1px solid rgba(34,197,94,0.4)" }}
                          >
                            <Phone size={14} /> <span className="whisper-action-label">Audio</span>
                          </button>
                          <button
                            className="btn btn-pill whisper-header-action"
                            type="button"
                            aria-label="Start video call"
                            title="Video Call"
                            onClick={() => onStartCall(activePeer, "VIDEO")}
                            style={{ background: "rgba(56,189,248,0.18)", color: "#7dd3fc", border: "1px solid rgba(56,189,248,0.4)" }}
                          >
                            <Video size={14} /> <span className="whisper-action-label">Video</span>
                          </button>
                        </>
                      )}
                      <button
                        className="btn btn-pill whisper-header-action whisper-domain-action"
                        type="button"
                        aria-label="View peer domain"
                        title="View Domain"
                        onClick={() => onOpenGod(activePeer.god_id)}
                      >
                        <Compass size={14} /> <span className="whisper-domain-label">Domain</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="whisper-message-list">
                  {(() => {
                    const timeline = [
                      ...activeThreadMessages.map((pm) => ({
                        kind: "MESSAGE",
                        id: `pm-${pm.pm_id}`,
                        at: new Date(pm.created_at).getTime() || 0,
                        pm
                      })),
                      ...callHistory.map((ch) => ({
                        kind: "CALL",
                        id: `call-${ch.call_id}`,
                        at: new Date(ch.ended_at || ch.started_at).getTime() || 0,
                        ch
                      }))
                    ].sort((a, b) => a.at - b.at);

                    if (timeline.length === 0) {
                      return <p style={{ color: "var(--text-muted)", fontSize: "0.86rem" }}>No whispers yet. Send the first message below.</p>;
                    }

                    return timeline.map((entry) => {
                      if (entry.kind === "CALL") {
                        const ch = entry.ch;
                        const isCallerMe = String(ch.caller_god_id) === String(activeGod.god_id);
                        const isAudio = String(ch.call_type || "VIDEO").toUpperCase() === "AUDIO";
                        const status = String(ch.status || "ENDED").toUpperCase();
                        const durSec = Number(ch.duration_sec || 0);
                        const durLabel = durSec > 0
                          ? `${Math.floor(durSec / 60)}:${String(durSec % 60).padStart(2, "0")}`
                          : "";
                        const outcomeLabel =
                          status === "MISSED" ? `Missed ${isAudio ? "voice" : "video"} call`
                          : status === "DECLINED" ? "Call declined"
                          : status === "BUSY" ? "User was busy"
                          : status === "FAILED" ? "Call failed"
                          : `${isAudio ? "Voice" : "Video"} call ended`;
                        const accent = status === "MISSED" || status === "DECLINED" ? "#fb7185" : "var(--cyan)";
                        const targetPeer = isCallerMe
                          ? { god_id: ch.recipient_god_id, godname: ch.recipient_godname || activePeer?.godname || "User", avatar_url: ch.recipient_avatar_url || activePeer?.avatar_url || "" }
                          : { god_id: ch.caller_god_id, godname: ch.caller_godname || activePeer?.godname || "Caller", avatar_url: ch.caller_avatar_url || activePeer?.avatar_url || "" };
                        const canCallBack = Boolean(onStartCall && ch.peer_active !== false && ["MISSED", "DECLINED", "ENDED", "BUSY", "FAILED"].includes(status));

                        return (
                          <div
                            key={entry.id}
                            style={{
                              alignSelf: "center",
                              width: "min(92%, 380px)",
                              background: "rgba(255,255,255,0.04)",
                              border: `1px solid ${status === "MISSED" ? "rgba(251,113,133,0.45)" : "var(--border-subtle)"}`,
                              borderRadius: 12,
                              padding: "0.55rem 0.75rem",
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              gap: "0.6rem"
                            }}
                          >
                            <div style={{ minWidth: 0 }}>
                              <div style={{ display: "flex", alignItems: "center", gap: "0.35rem", fontWeight: 700, fontSize: "0.82rem", color: accent }}>
                                {isAudio ? <Phone size={13} /> : <Video size={13} />}
                                <span>{outcomeLabel}</span>
                              </div>
                              <div style={{ fontSize: "0.72rem", color: "var(--text-muted)", marginTop: "0.15rem" }}>
                                {isCallerMe ? `You called ${targetPeer.godname}` : `${targetPeer.godname} called you`}
                                {durLabel ? ` • ${durLabel}` : ""}
                                {` • ${formatRelativeTime(ch.started_at)}`}
                              </div>
                              {ch.peer_active === false && (
                                <div style={{ fontSize: "0.68rem", color: "#fb7185", marginTop: "0.1rem" }}>
                                  Unavailable or blocked
                                </div>
                              )}
                            </div>
                            {canCallBack && (
                              <button
                                type="button"
                                className="btn btn-primary btn-pill"
                                onClick={() => onStartCall(targetPeer, isAudio ? "AUDIO" : "VIDEO")}
                                style={{ fontSize: "0.72rem", padding: "0.28rem 0.65rem", flexShrink: 0 }}
                              >
                                Call Back
                              </button>
                            )}
                          </div>
                        );
                      }

                      const pm = entry.pm;
                      const isMe = pm.sender_god_id === activeGod.god_id;
                      const isEditing = editingPmId === pm.pm_id;
                      return (
                        <div key={entry.id} className={`chat-bubble ${isMe ? "chat-bubble-me" : "chat-bubble-them"}`}>
                          {pm.is_deleted ? (
                            <em style={{ opacity: 0.65 }}>Message removed</em>
                          ) : isEditing ? (
                            <div style={{ display: "flex", gap: "0.35rem" }}>
                              <input className="input" style={{ marginTop: 0 }} value={editBody} onChange={(e) => setEditBody(e.target.value)} />
                              <button className="btn btn-primary" onClick={async () => {
                                await api.editMessage(pm.pm_id, editBody);
                                setEditingPmId(null);
                                const r = await api.getMessages();
                                setMessages(r.messages || []);
                              }}>Save</button>
                            </div>
                          ) : (
                            <div>
                              {pm.reply_to_body && (
                                <div style={{ fontSize: "0.7rem", color: "var(--cyan)", opacity: 0.9, borderLeft: "2px solid var(--cyan)", paddingLeft: "0.4rem", marginBottom: "0.25rem" }}>
                                  {pm.reply_to_sender_godname ? `${pm.reply_to_sender_godname}: ` : ""}{String(pm.reply_to_body).slice(0, 80)}
                                </div>
                              )}
                              {pm.body}
                              {pm.reactions && typeof pm.reactions === "object" && Object.keys(pm.reactions).length > 0 && (
                                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.25rem", marginTop: "0.25rem" }}>
                                  {Object.entries(
                                    Object.values(pm.reactions).reduce((acc, emoji) => {
                                      if (!emoji) return acc;
                                      acc[emoji] = (acc[emoji] || 0) + 1;
                                      return acc;
                                    }, {})
                                  ).map(([emoji, count]) => (
                                    <span key={emoji} style={{ fontSize: "0.7rem", background: "rgba(255,255,255,0.08)", borderRadius: 999, padding: "0.08rem 0.4rem" }}>
                                      {emoji}{count > 1 ? ` ${count}` : ""}
                                    </span>
                                  ))}
                                </div>
                              )}
                              {pm.attachment_url && (
                                <div style={{ marginTop: "0.35rem" }}>
                                  {pm.attachment_type === "IMAGE" ? (
                                    <img src={resolveMediaUrl(pm.attachment_url)} alt={pm.attachment_name || "Attachment"} loading="lazy" style={{ maxWidth: 220, maxHeight: 200, borderRadius: 8, display: "block", objectFit: "contain", background: "#000" }} />
                                  ) : pm.attachment_type === "VIDEO" ? (
                                    <video src={resolveMediaUrl(pm.attachment_url)} controls playsInline preload="none" style={{ maxWidth: 240, maxHeight: 190, borderRadius: 8, display: "block", background: "#000" }} />
                                  ) : pm.attachment_type === "AUDIO" ? (
                                    <audio src={resolveMediaUrl(pm.attachment_url)} controls preload="none" style={{ maxWidth: 220 }} />
                                  ) : (
                                    <a
                                      href={resolveMediaUrl(pm.attachment_url)}
                                      download={pm.attachment_name || "attachment"}
                                      style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: "0.78rem", color: "var(--cyan)", textDecoration: "underline" }}
                                    >
                                      <Download size={12} /> {pm.attachment_name || "Download attachment"}
                                    </a>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                          <div className="chat-message-meta" style={{ justifyContent: isMe ? "flex-end" : "flex-start" }}>
                            <span>{formatRelativeTime(pm.created_at)}{pm.edited_at ? " (edited)" : ""}{isMe && pm.read_at ? " · Seen" : ""}</span>
                            {!pm.is_deleted && (
                              <details className="chat-message-action-menu">
                                <summary aria-label="Message actions" title="Message actions"><MoreHorizontal size={14} /></summary>
                                <div className="chat-message-action-list">
                                  <button type="button" onClick={() => setReplyTo(pm)} style={{ background: "none", border: "none", color: "var(--cyan)", cursor: "pointer", padding: 0 }} title="Reply"><CornerUpLeft size={11} /><span className="chat-action-label">Reply</span></button>
                                  <button type="button" onClick={() => { navigator.clipboard?.writeText(pm.body || ""); notify("Copied message"); }} style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", padding: 0 }} title="Copy"><Copy size={11} /><span className="chat-action-label">Copy</span></button>
                                  <button type="button" onClick={async () => { await api.reactMessage(pm.pm_id, "❤️"); api.getMessages().then((r) => setMessages(r.messages || [])).catch(() => {}); }} style={{ background: "none", border: "none", cursor: "pointer", padding: 0 }} title="React">❤️ <span className="chat-action-label">React</span></button>
                                  <button type="button" onClick={async () => { await api.deleteMessageScope(pm.pm_id, "me"); api.getMessages().then((r) => setMessages(r.messages || [])).catch(() => {}); notify("Removed for you"); }} style={{ background: "none", border: "none", color: "#94a3b8", cursor: "pointer", padding: 0, fontSize: "0.65rem" }} title="Delete for me">Hide</button>
                                  {isMe && (
                                    <>
                                      <button type="button" onClick={() => { setEditingPmId(pm.pm_id); setEditBody(pm.body); }} style={{ background: "none", border: "none", color: "var(--gold)", cursor: "pointer", padding: 0 }} title="Edit"><Edit3 size={11} /><span className="chat-action-label">Edit</span></button>
                                      <button type="button" onClick={async () => { await api.deleteMessageScope(pm.pm_id, "everyone"); api.getMessages().then((r) => setMessages(r.messages || [])).catch(() => {}); }} style={{ background: "none", border: "none", color: "#fb7185", cursor: "pointer", padding: 0 }} title="Delete for everyone"><Trash2 size={11} /><span className="chat-action-label">Delete</span></button>
                                    </>
                                  )}
                                </div>
                              </details>
                            )}
                          </div>
                        </div>
                      );
                    });
                  })()}
                  <div ref={chatBottomRef} />
                </div>
              </div>

              {replyTo && (
                <div style={{ fontSize: "0.75rem", color: "var(--cyan)", display: "flex", justifyContent: "space-between", background: "var(--bg-elevated)", padding: "0.3rem 0.6rem", borderRadius: 8, marginTop: "0.4rem" }}>
                  <span>Replying to: {replyTo.body?.slice(0, 60)}</span>
                  <button type="button" style={{ background: "none", border: "none", color: "#fff", cursor: "pointer" }} onClick={() => setReplyTo(null)}>✕</button>
                </div>
              )}

              {pendingAttachment && (
                <div style={{ fontSize: "0.75rem", color: "var(--gold)", display: "flex", justifyContent: "space-between", background: "var(--bg-elevated)", padding: "0.3rem 0.6rem", borderRadius: 8, marginTop: "0.4rem" }}>
                  <span>📎 {pendingAttachment.attachment_name} ({pendingAttachment.attachment_type})</span>
                  <button type="button" style={{ background: "none", border: "none", color: "#fff", cursor: "pointer" }} onClick={() => setPendingAttachment(null)}>✕</button>
                </div>
              )}

              <form className="whisper-composer" onSubmit={handleSendPm}>
                <label className="btn btn-pill whisper-attachment-button" title="Attach image, video, audio, document, or archive" style={{ cursor: "pointer", opacity: attUploading ? 0.6 : 1, flexShrink: 0 }}>
                  <Paperclip size={15} />
                  <input type="file" aria-label="Attach a file" onChange={handleAttachFile} disabled={!activePeerId || attUploading} style={{ display: "none" }} />
                </label>
                <input
                  className="input whisper-composer-input"
                  style={{ marginTop: 0 }}
                  placeholder={activePeer ? `Whisper to ${activePeer.godname}...` : "Select a God first..."}
                  value={pmBody}
                  onChange={(e) => setPmBody(e.target.value)}
                />
                <button className="btn btn-primary whisper-send-button" type="submit" aria-label="Send whisper" disabled={!activePeerId || attUploading}><Send size={15} /><span className="whisper-send-label">Send</span></button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
