import React, { useEffect, useMemo, useRef, useState } from "react";
import { Compass, Film, Users, MessageCircle, Send, Sparkles, Trophy, Video, Phone, Trash2, Edit3, CornerUpLeft } from "lucide-react";
import { api, resolveMediaUrl } from "../api";
import { callClient } from "../utils/callClient";
import ShortsFeedView from "./ShortsFeedView";
import PantheonFeedView from "./PantheonFeedView";
import { formatRelativeTime, getConceptGradient, getInitials } from "../utils/cosmicArt";

export default function HeavenlyView({
  activeGod,
  dashboard,
  savedBookmarkKeys = new Set(),
  subModeRequest = null,
  followCostDp = 50,
  onOpenGod,
  onOpenWorld,
  onOpenGames,
  onOpenDomain,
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
  const [leaderboard, setLeaderboard] = useState([]);
  const [sortBy, setSortBy] = useState("angels");
  const [messages, setMessages] = useState([]);
  const [callHistory, setCallHistory] = useState([]);
  const [activePeerId, setActivePeerId] = useState("");
  const [peerSearch, setPeerSearch] = useState("");
  const [pmBody, setPmBody] = useState("");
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

  const loadAll = async (sort = sortBy) => {
    try {
      const [feedRes, discoverRes, fypRes, lbRes, msgRes] = await Promise.all([
        api.getFeed().catch(() => ({ feed: [] })),
        api.getDiscover().catch(() => ({ recommended_gods: [], recommended_worlds: [] })),
        api.getFyp().catch(() => ({})),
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
      notify(err.message);
    }
  };

  useEffect(() => {
    loadAll(sortBy);
  }, [sortBy]);

  // Real-time Whisper push + online presence via authenticated /ws/calls socket
  useEffect(() => {
    setOnlineIds(new Set(callClient.onlineGodIds));
    const unsub = callClient.subscribe((msg) => {
      if (msg.type === "CALL_WS_READY" || msg.type === "PRESENCE_UPDATE") {
        setOnlineIds(new Set(callClient.onlineGodIds));
      } else if (["WHISPER_MESSAGE", "WHISPER_EDIT", "WHISPER_DELETE", "WHISPER_REACT", "WHISPER_READ"].includes(msg.type)) {
        api.getMessages().then((res) => setMessages(res.messages || [])).catch(() => {});
      }
    });
    return unsub;
  }, []);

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
    if (!activePeerId || !pmBody.trim()) return;
    try {
      await api.sendMessage({ recipient_god_id: activePeerId, body: pmBody.trim() });
      setPmBody("");
      await loadAll();
    } catch (err) {
      notify(err.message);
    }
  };

  return (
    <div>
      <div className="tux-tab-bar">
        <button className={`tux-tab ${subMode === "FEED" ? "active" : ""}`} onClick={() => setSubMode("FEED")}>
          <Compass size={15} /> Feed
        </button>
        <button className={`tux-tab ${subMode === "SHORTS" ? "active" : ""}`} onClick={() => setSubMode("SHORTS")}>
          <Film size={15} /> Shorts ({shortsItems.length})
        </button>
        <button className={`tux-tab ${subMode === "DISCOVER" ? "active" : ""}`} onClick={() => setSubMode("DISCOVER")}>
          <Trophy size={15} /> Discover
        </button>
        <button className={`tux-tab ${subMode === "WHISPERS" ? "active" : ""}`} onClick={() => setSubMode("WHISPERS")}>
          <MessageCircle size={15} /> Whispers ({messages.length})
        </button>
      </div>

      {subMode === "FEED" && (
        <PantheonFeedView
          activeGod={activeGod}
          dashboard={dashboard}
          fyp={fyp}
          savedBookmarkKeys={savedBookmarkKeys}
          onOpenGod={onOpenGod}
          onOpenWorld={onOpenWorld}
          onOpenShorts={() => setSubMode("SHORTS")}
          onOpenGames={onOpenGames}
          onOpenDomain={onOpenDomain}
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
            <h3 style={{ marginTop: 0 }}><Sparkles size={16} color="var(--gold)" /> Concept-Aware Gods</h3>
            {fyp.recommended_gods.map((g) => {
              const gAvatar = resolveMediaUrl(g.avatar_url);
              return (
                <div key={g.god_id} style={{ padding: "0.75rem 0", borderBottom: "1px solid var(--border-subtle)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                    <div style={{ display: "flex", gap: "0.65rem", alignItems: "center" }}>
                      <div className="avatar-orb" style={{ background: getConceptGradient(g.primary_concept_name).background }}>
                        {gAvatar ? <img src={gAvatar} alt={g.godname} className="avatar-img" /> : getInitials(g.godname)}
                      </div>
                      <div>
                        <a href="#god" onClick={(e) => { e.preventDefault(); onOpenGod(g.god_id); }} style={{ color: "var(--text-main)", fontWeight: 700, textDecoration: "none" }}>
                          {g.godname}
                        </a>{" "}
                        <span className="badge badge-cyan">{g.primary_concept_name || "Unbound"}</span>
                        <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                          {g.domain_name} • {g.angel_count} Angels • {Number(g.dp_balance).toFixed(0)} DP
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
                <span>{g.angel_count} Angels • {Number(g.earned_dp).toFixed(0)} Earned DP</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {subMode === "WHISPERS" && (
        <div className="card">
          <div className="messenger-grid">
            <div className="chat-thread-list">
              <div style={{ fontSize: "0.8rem", fontWeight: 700, color: "var(--text-muted)", marginBottom: "0.35rem" }}>
                <Users size={13} /> GOD CONVERSATIONS
              </div>
              <input
                className="input"
                style={{ marginTop: 0, marginBottom: "0.45rem", padding: "0.45rem 0.65rem", fontSize: "0.82rem" }}
                placeholder="Filter Gods..."
                value={peerSearch}
                onChange={(e) => setPeerSearch(e.target.value)}
              />
              {peers.map((p) => {
                const pAvatar = resolveMediaUrl(p.avatar_url);
                return (
                  <button
                    key={p.god_id}
                    className={`nav-btn ${activePeerId === p.god_id ? "active" : ""}`}
                    style={{ padding: "0.55rem 0.65rem" }}
                    onClick={() => setActivePeerId(p.god_id)}
                  >
                    <div className="avatar-orb" style={{ width: 34, height: 34, fontSize: "0.78rem", background: getConceptGradient(p.concept).background }}>
                      {pAvatar ? <img src={pAvatar} alt={p.godname} className="avatar-img" /> : getInitials(p.godname)}
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontWeight: 700, fontSize: "0.86rem", display: "flex", alignItems: "center", gap: 5 }}>
                        <span style={{ width: 8, height: 8, borderRadius: "999px", background: onlineIds.has(String(p.god_id)) ? "#22c55e" : "#64748b", flexShrink: 0 }} />
                        <span>{p.godname}</span>
                      </div>
                      <div style={{ fontSize: "0.74rem", color: "var(--text-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {p.lastMsg ? p.lastMsg.body : "Start a whisper..."}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", minHeight: 400 }}>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingBottom: "0.65rem", borderBottom: "1px solid var(--border-subtle)", marginBottom: "0.75rem", gap: "0.5rem", flexWrap: "wrap" }}>
                  <div>
                    <strong>{activePeer ? `Whispering with ${activePeer.godname}` : "Select a God"}</strong>
                    {activePeer && (
                      <div style={{ fontSize: "0.72rem", color: onlineIds.has(String(activePeer.god_id)) ? "#22c55e" : "var(--text-muted)" }}>
                        {onlineIds.has(String(activePeer.god_id)) ? "Online now" : "Offline"}
                      </div>
                    )}
                  </div>
                  {activePeer && (
                    <div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
                      {onStartCall && (
                        <>
                          <button
                            className="btn btn-pill"
                            title="Voice Call"
                            onClick={() => onStartCall(activePeer, "AUDIO")}
                            style={{ background: "rgba(34,197,94,0.18)", color: "#86efac", border: "1px solid rgba(34,197,94,0.4)" }}
                          >
                            <Phone size={14} /> Audio
                          </button>
                          <button
                            className="btn btn-pill"
                            title="Video Call"
                            onClick={() => onStartCall(activePeer, "VIDEO")}
                            style={{ background: "rgba(56,189,248,0.18)", color: "#7dd3fc", border: "1px solid rgba(56,189,248,0.4)" }}
                          >
                            <Video size={14} /> Video Call
                          </button>
                        </>
                      )}
                      <button className="btn btn-pill" onClick={() => onOpenGod(activePeer.god_id)}>View Domain</button>
                    </div>
                  )}
                </div>

                {callHistory.length > 0 && (
                  <div style={{ marginBottom: "0.65rem", display: "flex", gap: "0.35rem", flexWrap: "wrap" }}>
                    {callHistory.slice(0, 3).map((ch) => (
                      <span key={ch.call_id} className="badge" style={{ fontSize: "0.68rem" }}>
                        {ch.call_type === "AUDIO" ? "📞" : "📹"} {ch.status}
                        {ch.duration_sec > 0 ? ` (${ch.duration_sec}s)` : ""} • {formatRelativeTime(ch.started_at)}
                      </span>
                    ))}
                  </div>
                )}

                <div style={{ display: "flex", flexDirection: "column", gap: "0.55rem", maxHeight: 300, overflowY: "auto", paddingRight: "0.3rem" }}>
                  {activeThreadMessages.length === 0 ? (
                    <p style={{ color: "var(--text-muted)", fontSize: "0.86rem" }}>No whispers yet. Send the first message below.</p>
                  ) : (
                    activeThreadMessages.map((pm) => {
                      const isMe = pm.sender_god_id === activeGod.god_id;
                      const isEditing = editingPmId === pm.pm_id;
                      return (
                        <div key={pm.pm_id} className={`chat-bubble ${isMe ? "chat-bubble-me" : "chat-bubble-them"}`}>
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
                            <div>{pm.body}</div>
                          )}
                          <div style={{ fontSize: "0.68rem", color: "var(--text-muted)", marginTop: "0.25rem", display: "flex", justifyContent: isMe ? "flex-end" : "flex-start", alignItems: "center", gap: "0.45rem" }}>
                            <span>{formatRelativeTime(pm.created_at)}{pm.edited_at ? " (edited)" : ""}{isMe && pm.read_at ? " · Seen" : ""}</span>
                            {!pm.is_deleted && (
                              <>
                                <button type="button" onClick={() => setReplyTo(pm)} style={{ background: "none", border: "none", color: "var(--cyan)", cursor: "pointer", padding: 0 }} title="Reply"><CornerUpLeft size={11} /></button>
                                <button type="button" onClick={async () => { await api.reactMessage(pm.pm_id, "❤️"); api.getMessages().then((r) => setMessages(r.messages || [])).catch(() => {}); }} style={{ background: "none", border: "none", cursor: "pointer", padding: 0 }} title="React">❤️</button>
                                {isMe && (
                                  <>
                                    <button type="button" onClick={() => { setEditingPmId(pm.pm_id); setEditBody(pm.body); }} style={{ background: "none", border: "none", color: "var(--gold)", cursor: "pointer", padding: 0 }} title="Edit"><Edit3 size={11} /></button>
                                    <button type="button" onClick={async () => { await api.deleteMessage(pm.pm_id); api.getMessages().then((r) => setMessages(r.messages || [])).catch(() => {}); }} style={{ background: "none", border: "none", color: "#fb7185", cursor: "pointer", padding: 0 }} title="Delete"><Trash2 size={11} /></button>
                                  </>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={chatBottomRef} />
                </div>
              </div>

              {replyTo && (
                <div style={{ fontSize: "0.75rem", color: "var(--cyan)", display: "flex", justifyContent: "space-between", background: "var(--bg-elevated)", padding: "0.3rem 0.6rem", borderRadius: 8, marginTop: "0.4rem" }}>
                  <span>Replying to: {replyTo.body?.slice(0, 60)}</span>
                  <button type="button" style={{ background: "none", border: "none", color: "#fff", cursor: "pointer" }} onClick={() => setReplyTo(null)}>✕</button>
                </div>
              )}

              <form onSubmit={(e) => {
                setReplyTo(null);
                handleSendPm(e);
              }} style={{ display: "flex", gap: "0.5rem", marginTop: "0.85rem" }}>
                <input
                  className="input"
                  style={{ marginTop: 0 }}
                  placeholder={activePeer ? `Whisper to ${activePeer.godname}...` : "Select a God first..."}
                  value={pmBody}
                  onChange={(e) => setPmBody(e.target.value)}
                />
                <button className="btn btn-primary" type="submit" disabled={!activePeerId}><Send size={15} /> Send</button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
