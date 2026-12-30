import React, { useEffect, useState } from "react";
import { History, Radio, Search, ExternalLink, Sparkles, Gamepad2, Heart, MessageSquare, Gift, Users, Coins } from "lucide-react";
import { api } from "../api";
import { formatRelativeTime } from "../utils/cosmicArt";
import { formatDPText, formatNumber, formatViews } from "../utils/format";

const CATEGORIES = [
  { key: "ALL", label: "All Activity" },
  { key: "POST", label: "Posts" },
  { key: "LIKE", label: "Likes" },
  { key: "COMMENT", label: "Comments" },
  { key: "ECHO", label: "Echoes" },
  { key: "LIVE", label: "Live" },
  { key: "GIFT", label: "Gifts" },
  { key: "DP", label: "DP" },
  { key: "GAME", label: "Games" },
  { key: "FOLLOW", label: "Following" }
];

export default function ActivityHistoryView({
  onOpenGod,
  onOpenWorld,
  onOpenGames,
  onOpenPost,
  onOpenHeavenly,
  notify
}) {
  const [section, setSection] = useState("TIMELINE"); // TIMELINE | MY_LIVE | HOST_LIVE | MY_CONTENT
  const [category, setCategory] = useState("ALL");
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);

  // Host Live Analytics state
  const [hostedStreams, setHostedStreams] = useState([]);
  const [selectedStreamId, setSelectedStreamId] = useState("");
  const [liveTypeFilter, setLiveTypeFilter] = useState("ALL");
  const [liveActorFilter, setLiveActorFilter] = useState("");
  const [hostSummary, setHostSummary] = useState({});

  // My Content state
  const [myContent, setMyContent] = useState({ posts: [], videos: [], echoes: [], stories: [], games: [], comments: [] });

  const loadSection = async (nextPage = 1, append = false) => {
    setLoading(true);
    try {
      if (section === "TIMELINE") {
        const res = await api.getActivity({
          page: nextPage,
          limit: 25,
          category,
          q: search.trim(),
          from: fromDate || undefined,
          to: toDate ? `${toDate}T23:59:59Z` : undefined
        });
        setItems((prev) => (append ? [...prev, ...(res.items || [])] : (res.items || [])));
        setPage(res.page || nextPage);
        setHasMore(Boolean(res.has_more));
        setTotal(res.total || 0);
      } else if (section === "MY_LIVE") {
        const res = await api.getMyLiveActivity({ page: nextPage, limit: 25, type: liveTypeFilter });
        setItems((prev) => (append ? [...prev, ...(res.items || [])] : (res.items || [])));
        setPage(res.page || nextPage);
        setHasMore(Boolean(res.has_more));
        setTotal(res.total || 0);
      } else if (section === "HOST_LIVE") {
        const res = await api.getHostedLiveActivity({
          page: nextPage,
          limit: 25,
          stream_id: selectedStreamId || undefined,
          type: liveTypeFilter,
          actor: liveActorFilter.trim() || undefined,
          from: fromDate || undefined,
          to: toDate ? `${toDate}T23:59:59Z` : undefined
        });
        setHostedStreams(res.streams || []);
        setHostSummary(res.summary || {});
        setItems((prev) => (append ? [...prev, ...(res.items || [])] : (res.items || [])));
        setPage(res.page || nextPage);
        setHasMore(Boolean(res.has_more));
        setTotal(res.total || 0);
      } else if (section === "MY_CONTENT") {
        const res = await api.getMyContentActivity();
        setMyContent(res);
      }
    } catch (err) {
      notify?.(err.message || "Failed to load activity history.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSection(1, false);
  }, [section, category, liveTypeFilter, selectedStreamId]);

  const openDeepLink = (item) => {
    const tType = String(item.target_type || "").toUpperCase();
    const tId = item.target_id || "";
    const meta = item.metadata && typeof item.metadata === "object" ? item.metadata : {};
    if (tType === "GOD" && tId) return onOpenGod?.(tId);
    if (tType === "GAME") return onOpenGames?.(tId || null);
    if (tType === "WORLD" && tId) return onOpenWorld?.(tId);
    if (tType === "HEAVENLY_POST" && tId) return onOpenPost?.(tId, meta.comment_id || null);
    if (tType === "LIVE_STREAM" && item.host_god_id) return onOpenGod?.(item.host_god_id);
    if (tType === "LIVE_STREAM" && item.target_owner_god_id) return onOpenGod?.(item.target_owner_god_id);
    return onOpenHeavenly?.();
  };

  const handleDeleteContent = async (kind, id) => {
    try {
      if (kind === "post") await api.deleteHeavenlyPost(id);
      else if (kind === "story") await api.deleteStory(id);
      else if (kind === "game") await api.deleteGame(id);
      notify?.("Deleted successfully.");
      await loadSection(1, false);
    } catch (err) {
      notify?.(err.message || "Failed to delete item.");
    }
  };

  const renderBadgeIcon = (cat) => {
    switch (cat) {
      case "LIKE": return <Heart size={13} />;
      case "COMMENT": return <MessageSquare size={13} />;
      case "GIFT": return <Gift size={13} />;
      case "DP": return <Coins size={13} />;
      case "GAME": return <Gamepad2 size={13} />;
      case "FOLLOW": return <Users size={13} />;
      case "LIVE": return <Radio size={13} />;
      default: return <Sparkles size={13} />;
    }
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem", marginBottom: "1rem" }}>
        <div>
          <h2 style={{ margin: 0 }}><History size={21} color="var(--gold)" /> Activity History & Live Analytics</h2>
          <div style={{ fontSize: "0.84rem", color: "var(--text-muted)" }}>
            Complete cross-platform record of your interactions, broadcasts, content, DP rewards, and games.
          </div>
        </div>
      </div>

      <div className="tux-tab-bar" style={{ marginBottom: "1rem" }}>
        <button className={`tux-tab ${section === "TIMELINE" ? "active" : ""}`} onClick={() => setSection("TIMELINE")}>All Activity</button>
        <button className={`tux-tab ${section === "MY_LIVE" ? "active" : ""}`} onClick={() => setSection("MY_LIVE")}>My Live Interactions</button>
        <button className={`tux-tab ${section === "HOST_LIVE" ? "active" : ""}`} onClick={() => setSection("HOST_LIVE")}>Host Broadcast Analytics (Private)</button>
        <button className={`tux-tab ${section === "MY_CONTENT" ? "active" : ""}`} onClick={() => setSection("MY_CONTENT")}>My Published Content</button>
      </div>

      {section === "TIMELINE" && (
        <div className="card" style={{ marginBottom: "1rem" }}>
          <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", marginBottom: "0.75rem" }}>
            {CATEGORIES.map((c) => (
              <button
                key={c.key}
                type="button"
                className={`btn btn-pill ${category === c.key ? "btn-primary" : ""}`}
                style={{ padding: "0.3rem 0.75rem", fontSize: "0.78rem" }}
                onClick={() => setCategory(c.key)}
              >
                {c.label}
              </button>
            ))}
          </div>
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
            <input className="input" style={{ flex: 1, minWidth: 180, marginTop: 0 }} placeholder="Search activity..." value={search} onChange={(e) => setSearch(e.target.value)} />
            <input className="input" type="date" style={{ width: 155, marginTop: 0 }} value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
            <input className="input" type="date" style={{ width: 155, marginTop: 0 }} value={toDate} onChange={(e) => setToDate(e.target.value)} />
            <button className="btn btn-primary" onClick={() => loadSection(1, false)}><Search size={14} /> Filter</button>
          </div>
        </div>
      )}

      {(section === "MY_LIVE" || section === "HOST_LIVE") && (
        <div className="card" style={{ marginBottom: "1rem" }}>
          {section === "HOST_LIVE" && (
            <div className="grid-4" style={{ marginBottom: "0.85rem" }}>
              <div className="card" style={{ marginBottom: 0, background: "var(--bg-elevated)" }}>
                <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>COMMENTS</div>
                <div style={{ fontSize: "1.25rem", fontWeight: 800 }}>{hostSummary.total_comments || 0}</div>
              </div>
              <div className="card" style={{ marginBottom: 0, background: "var(--bg-elevated)" }}>
                <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>LIKES</div>
                <div style={{ fontSize: "1.25rem", fontWeight: 800, color: "var(--rose)" }}>{hostSummary.total_likes || 0}</div>
              </div>
              <div className="card" style={{ marginBottom: 0, background: "var(--bg-elevated)" }}>
                <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>GIFTS</div>
                <div style={{ fontSize: "1.25rem", fontWeight: 800, color: "var(--gold)" }}>{hostSummary.total_gifts || 0}</div>
              </div>
              <div className="card" style={{ marginBottom: 0, background: "var(--bg-elevated)" }}>
                <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>VIEWER DP SPENT</div>
                <div className="tabular-nums" style={{ fontSize: "1.25rem", fontWeight: 800, color: "var(--cyan)" }}>{formatDPText(hostSummary.total_dp_spent || 0)}</div>
              </div>
            </div>
          )}
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
            <select className="select" style={{ width: 155, marginTop: 0 }} value={liveTypeFilter} onChange={(e) => setLiveTypeFilter(e.target.value)}>
              <option value="ALL">All Types</option>
              <option value="COMMENT">Comments</option>
              <option value="LIKE">Likes</option>
              <option value="GIFT">Gifts</option>
              <option value="JOIN">Joins</option>
            </select>
            {section === "HOST_LIVE" && (
              <>
                <select className="select" style={{ width: 220, marginTop: 0 }} value={selectedStreamId} onChange={(e) => setSelectedStreamId(e.target.value)}>
                  <option value="">All Hosted Streams</option>
                  {hostedStreams.map((s) => (
                    <option key={s.stream_id} value={s.stream_id}>{s.title} ({s.status})</option>
                  ))}
                </select>
                <input className="input" style={{ flex: 1, minWidth: 160, marginTop: 0 }} placeholder="Filter by viewer Godname..." value={liveActorFilter} onChange={(e) => setLiveActorFilter(e.target.value)} />
                <button className="btn btn-primary" onClick={() => loadSection(1, false)}>Apply</button>
              </>
            )}
          </div>
        </div>
      )}

      {section === "MY_CONTENT" ? (
        <div className="grid-2">
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Posts & Videos ({myContent.posts.length})</h3>
            {myContent.posts.length === 0 ? <p style={{ color: "var(--text-muted)" }}>No published posts yet.</p> : (
              myContent.posts.map((p) => (
                <div key={p.post_id} style={{ padding: "0.55rem 0", borderBottom: "1px solid var(--border-subtle)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem", alignItems: "center" }}>
                    <strong>{p.title || p.post_type}</strong>
                    <div style={{ display: "flex", gap: "0.35rem", alignItems: "center" }}>
                      <span className="badge">{p.post_type}</span>
                      <button className="btn tap-target" onClick={() => onOpenPost?.(p.post_id, null)}>Read Story</button>
                      <button className="btn tap-target" onClick={() => handleDeleteContent("post", p.post_id)}>Delete Post</button>
                    </div>
                  </div>
                  {p.body && <div style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>{p.body.slice(0, 120)}</div>}
                  <div style={{ fontSize: "0.75rem", color: "var(--gold)", marginTop: "0.2rem" }}>❤️ {p.likes_count} • {formatRelativeTime(p.created_at)}</div>
                </div>
              ))
            )}
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Stories ({myContent.stories.length}) & Games ({myContent.games.length})</h3>
            {myContent.games.map((g) => (
              <div key={g.game_id} style={{ padding: "0.5rem 0", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", gap: "0.4rem", alignItems: "center" }}>
                <span><strong>{g.title}</strong> ({g.status})</span>
                <div style={{ display: "flex", gap: "0.35rem" }}>
                  <button className="btn tap-target" onClick={() => onOpenGames?.(g.game_id)}>Play Game</button>
                  <button className="btn tap-target" onClick={() => handleDeleteContent("game", g.game_id)}>Delete Game</button>
                </div>
              </div>
            ))}
            {myContent.stories.map((s) => (
              <div key={s.story_id} style={{ padding: "0.5rem 0", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", gap: "0.4rem", alignItems: "center" }}>
                <span><strong>{s.caption || s.media_type}</strong> — <span className="tabular-nums">{formatViews(s.view_count)}</span> • {formatRelativeTime(s.created_at)}</span>
                <button className="btn tap-target" onClick={() => handleDeleteContent("story", s.story_id)}>Delete Story</button>
              </div>
            ))}
            {myContent.games.length === 0 && myContent.stories.length === 0 && (
              <p style={{ color: "var(--text-muted)" }}>No uploaded games or stories yet.</p>
            )}
          </div>
        </div>
      ) : (
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
            <strong>{total} recorded event(s)</strong>
            {loading && <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>Loading…</span>}
          </div>
          {items.length === 0 && !loading ? (
            <p style={{ color: "var(--text-muted)", padding: "1.5rem 0", textAlign: "center" }}>No activity records match your filters yet.</p>
          ) : (
            items.map((it) => {
              const id = it.activity_id || it.interaction_id;
              const label = it.title || it.stream_title || it.interaction_type || it.action_type;
              const desc = it.summary || it.body || (Number(it.dp_spent || 0) > 0 ? `${it.dp_spent} DP spent` : "");
              const badge = it.category || it.interaction_type || "LIVE";
              const who = section === "HOST_LIVE" ? `@${it.actor_godname}` : section === "MY_LIVE" ? `Host: @${it.host_godname || "God"}` : "";
              return (
                <div key={id} style={{ padding: "0.65rem 0", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", gap: "0.75rem", alignItems: "center" }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", flexWrap: "wrap" }}>
                      <span className="badge badge-cyan">{renderBadgeIcon(badge)} {badge}</span>
                      {who && <span className="badge badge-gold">{who}</span>}
                      <strong>{label}</strong>
                    </div>
                    {desc && <div style={{ fontSize: "0.84rem", color: "#cbd5e1", marginTop: "0.2rem" }}>{desc}</div>}
                    <div style={{ fontSize: "0.74rem", color: "var(--text-muted)", marginTop: "0.15rem" }}>{formatRelativeTime(it.created_at)}</div>
                  </div>
                  <button className="btn" onClick={() => openDeepLink(it)} title="Open destination">
                    <ExternalLink size={14} /> Open
                  </button>
                </div>
              );
            })
          )}
          {hasMore && (
            <button className="btn btn-primary" style={{ width: "100%", marginTop: "0.85rem" }} disabled={loading} onClick={() => loadSection(page + 1, true)}>
              {loading ? "Loading…" : "Load More History"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
