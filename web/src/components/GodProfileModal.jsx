import React, { useEffect, useState } from "react";
import { X, Users, Heart, Send, ShieldAlert, Ban, Globe, Sparkles, Play } from "lucide-react";
import { api, resolveMediaUrl } from "../api";
import { formatDP, formatDPText, formatNumber } from "../utils/format";
import { formatRelativeTime, getAuraBannerStyle, getConceptGradient, getInitials } from "../utils/cosmicArt";
import MediaViewerModal from "./MediaViewerModal";

export default function GodProfileModal({ godId, onClose, onOpenWorld, onWatchLive, onRefreshDashboard, notify }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [pmText, setPmText] = useState("");
  const [reportReason, setReportReason] = useState("");
  const [showReport, setShowReport] = useState(false);

  const [activeStream, setActiveStream] = useState(null);
  const [profileTab, setProfileTab] = useState("OVERVIEW"); // OVERVIEW | VIDEOS | ECHOES | LIKED | COMMENTS | GAMES
  const [viewerItem, setViewerItem] = useState(null);

  const load = async () => {
    try {
      setError(null);
      const res = await api.getGodProfile(godId);
      setData(res);
      if (res.active_live_stream) {
        setActiveStream(res.active_live_stream);
      } else {
        const streamsRes = await api.getActiveLiveStreams().catch(() => ({ streams: [] }));
        const found = (streamsRes.streams || []).find((s) => s.host_god_id === godId);
        setActiveStream(found || null);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const handleEnterLive = () => {
    if (!activeStream || !data?.god) return;
    const streamObj = {
      ...activeStream,
      host_god_id: activeStream.host_god_id || data.god.god_id,
      host_godname: activeStream.host_godname || data.god.godname
    };
    onClose();
    onWatchLive?.(streamObj);
  };

  useEffect(() => {
    if (godId) load();
  }, [godId]);

  if (!godId) return null;

  const handleNeighbor = async () => {
    try {
      await api.requestNeighbor(godId);
      notify("Neighbor request sent!");
      load();
    } catch (err) {
      notify(err.message);
    }
  };

  const handleToggleFollow = async () => {
    try {
      if (data.relationship.is_following) {
        const res = await api.unfollowAngel(godId);
        notify(res.message);
      } else {
        const res = await api.followAngel(godId);
        notify(res.message);
      }
      await load();
      await onRefreshDashboard();
    } catch (err) {
      notify(err.message);
    }
  };

  const handleSendPm = async (e) => {
    e.preventDefault();
    if (!pmText.trim()) return;
    try {
      await api.sendMessage({ recipient_god_id: godId, body: pmText.trim() });
      setPmText("");
      notify("Private whisper delivered.");
    } catch (err) {
      notify(err.message);
    }
  };

  const handleBlockToggle = async () => {
    try {
      if (data.relationship.is_blocked) {
        await api.unblockGod(godId);
        notify("God unblocked.");
      } else {
        await api.blockGod(godId);
        notify("God blocked.");
      }
      load();
    } catch (err) {
      notify(err.message);
    }
  };

  const handleReport = async (e) => {
    e.preventDefault();
    if (!reportReason.trim()) return;
    try {
      const res = await api.submitReport({ target_type: "GOD", target_id: godId, reason: reportReason });
      notify(res.message);
      setShowReport(false);
      setReportReason("");
    } catch (err) {
      notify(err.message);
    }
  };

  const avatarSrc = resolveMediaUrl(data?.god?.avatar_url);
  const coverSrc = resolveMediaUrl(data?.god?.cover_url);
  const primaryConcept = data?.concepts?.find((c) => c.association_role === "PRIMARY")?.name;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="card modal-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.6rem" }}>
          <h3 style={{ margin: 0 }}>God Profile</h3>
          <button className="btn" onClick={onClose}><X size={16} /></button>
        </div>

        {error && <p style={{ color: "var(--rose)" }}>{error}</p>}
        {!data && !error && <p style={{ color: "var(--text-muted)" }}>Loading celestial profile...</p>}

        {activeStream && (
          <div className="card" style={{ background: "rgba(254, 44, 85, 0.15)", border: "1px solid var(--crimson)", padding: "0.85rem 1rem", marginBottom: "0.85rem", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.65rem" }}>
              <div style={{ width: 12, height: 12, borderRadius: "999px", background: "var(--crimson)", boxShadow: "0 0 10px var(--crimson)" }} className="animate-icon-pulse" />
              <div>
                <strong>Streaming Live Right Now!</strong>
                <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>{activeStream.title} • {activeStream.viewer_count} watching</div>
              </div>
            </div>
            <button
              className="btn btn-primary btn-pill"
              style={{ background: "var(--crimson)" }}
              onClick={handleEnterLive}
            >
              🔴 Watch Live
            </button>
          </div>
        )}

        {data && (
          <div>
            <div className="card" style={{ ...getAuraBannerStyle(data.god.aura_theme), padding: "1rem", marginBottom: "0.85rem" }}>
              {coverSrc && <img src={coverSrc} alt="Domain cover" width={800} height={120} loading="lazy" decoding="async" className="domain-cover-banner" style={{ height: 120 }} />}
              <div style={{ display: "flex", gap: "0.85rem", alignItems: "center" }}>
                <div
                  className="avatar-orb"
                  onClick={activeStream ? handleEnterLive : undefined}
                  title={activeStream ? "Tap to Watch Live" : undefined}
                  style={{
                    width: 58,
                    height: 58,
                    border: activeStream ? "2.5px solid #fe2c55" : "2px solid var(--gold)",
                    boxShadow: activeStream ? "0 0 12px rgba(254,44,85,0.65)" : undefined,
                    cursor: activeStream ? "pointer" : "default",
                    background: getConceptGradient(primaryConcept).background,
                    position: "relative"
                  }}
                >
                  {avatarSrc ? <img src={avatarSrc} alt={data.god.godname} width={60} height={60} loading="lazy" decoding="async" className="avatar-img" /> : getInitials(data.god.godname)}
                </div>
                <div>
                  <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", alignItems: "center" }}>
                    <span className="badge badge-gold">DOMAIN: {data.god.domain_name}</span>
                    {activeStream ? (
                      <span
                        onClick={handleEnterLive}
                        className="badge"
                        style={{ background: "#fe2c55", color: "#fff", cursor: "pointer", fontWeight: 800 }}
                      >
                        ● LIVE
                      </span>
                    ) : data.god.is_online ? (
                      <span className="badge" style={{ background: "rgba(16,185,129,0.22)", color: "#6ee7b7", border: "1px solid rgba(16,185,129,0.45)" }}>
                        ● Online
                      </span>
                    ) : (
                      <span className="badge" style={{ background: "rgba(148,163,184,0.16)", color: "#94a3b8" }}>
                        ● Offline{data.god.last_seen_at ? ` • ${formatRelativeTime(data.god.last_seen_at)}` : ""}
                      </span>
                    )}
                  </div>
                  <h2 style={{ margin: "0.3rem 0 0.15rem" }}>
                    {data.god.godname}{" "}
                    {data.god.account_type === "ai" && <span className="badge" title="Ex Machina AI">🤖 AI</span>}
                  </h2>
                  {data.god.account_type === "ai" && (
                    <div className="status-pill status-pill-gray" role="status" style={{ margin: "6px 0" }}>
                      <span aria-hidden="true">🤖</span>
                      <span><strong>This is an AI account, not a real person.</strong></span>
                    </div>
                  )}
                  <p style={{ color: "#cbd5e1", fontSize: "0.88rem", margin: 0 }}>{data.god.bio}</p>
                </div>
              </div>
            </div>

            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginBottom: "0.75rem", alignItems: "center" }}>
              {(() => {
                const dp = formatDP(data.god.dp_balance);
                return <span className="dp-badge" title={dp.full}>{dp.text}</span>;
              })()}
              {data.god.angel_count !== null && <span className="badge tabular-nums">{formatNumber(data.god.angel_count)} Angels</span>}
              <span className="badge tabular-nums">{formatNumber(data.god.neighbor_count)} Neighbors</span>
            </div>

            <div style={{ marginBottom: "0.75rem" }}>
              <strong style={{ fontSize: "0.85rem" }}>Concepts:</strong>
              <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", marginTop: "0.3rem" }}>
                {data.concepts.map((c, i) => (
                  <span key={i} className="badge badge-gold">{c.name} ({c.association_role})</span>
                ))}
                {data.angel_contributed_concepts.map((ac, i) => (
                  <span key={i} className="badge badge-cyan">{ac.concept_name} ← {ac.angel_godname}</span>
                ))}
              </div>
            </div>

            <div className="tux-tab-bar" style={{ marginBottom: "0.75rem" }}>
              {[
                ["OVERVIEW", "Overview"],
                ["VIDEOS", `Videos (${(data.videos || []).length})`],
                ["ECHOES", `Echoes (${(data.echoes || []).length})`],
                ["LIKED", `Liked (${(data.liked_posts || []).length})`],
                ["COMMENTS", `Comments (${(data.public_comments || []).length})`],
                ["GAMES", `Games (${(data.games || []).length})`]
              ].map(([k, lbl]) => (
                <button key={k} type="button" className={`tux-tab ${profileTab === k ? "active" : ""}`} onClick={() => setProfileTab(k)}>{lbl}</button>
              ))}
            </div>

            {profileTab === "OVERVIEW" && data.worlds.length > 0 && (
              <div style={{ marginBottom: "0.85rem" }}>
                <strong style={{ fontSize: "0.85rem" }}>Public Worlds:</strong>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem", marginTop: "0.35rem" }}>
                  {data.worlds.map((w) => (
                    <div key={w.world_id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.85rem", padding: "0.35rem 0.5rem", background: "var(--bg-elevated)", borderRadius: 10 }}>
                      <span><strong>{w.name}</strong> <span className="badge badge-cyan">{w.primary_concept_name || "Universe"}</span></span>
                      {onOpenWorld && (
                        <button className="btn" onClick={() => onOpenWorld(w.world_id)}><Globe size={13} /> Enter</button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {profileTab === "OVERVIEW" && (data.heavenly_posts || []).length > 0 && (
              <div style={{ marginBottom: "0.85rem" }}>
                <strong style={{ fontSize: "0.85rem" }}><Sparkles size={13} color="var(--gold)" /> Recent Heavenly Dispatches ({data.heavenly_posts.length})</strong>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem", marginTop: "0.35rem", maxHeight: 190, overflowY: "auto" }}>
                  {data.heavenly_posts.map((hp) => (
                    <div key={hp.post_id} style={{ padding: "0.5rem 0.65rem", background: "var(--bg-elevated)", borderRadius: 10, fontSize: "0.84rem" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}>
                        <strong>{hp.title || hp.post_type}</strong>
                        <span style={{ color: "var(--text-muted)", fontSize: "0.75rem" }}>{formatRelativeTime(hp.created_at)}</span>
                      </div>
                      {hp.body && <div style={{ color: "#cbd5e1", marginTop: "0.2rem" }}>{hp.body.slice(0, 140)}</div>}
                      <div style={{ fontSize: "0.74rem", color: "var(--gold)", marginTop: "0.2rem" }}>
                        ❤️ {hp.likes_count || 0} • 💬 {hp.comments_count || 0}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {profileTab === "VIDEOS" && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: "0.5rem", marginBottom: "0.85rem" }}>
                {(data.videos || []).length === 0 ? (
                  <p style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>No public videos yet.</p>
                ) : (data.videos || []).map((v) => (
                  <button
                    key={v.post_id}
                    type="button"
                    className="card"
                    onClick={() => setViewerItem({
                      mediaType: "VIDEO",
                      url: v.media_url,
                      title: v.title || "Video",
                      caption: v.body || "",
                      authorGodId: data.god.god_id,
                      authorName: data.god.godname,
                      authorAvatar: data.god.avatar_url || ""
                    })}
                    style={{ padding: "0.5rem", marginBottom: 0, background: "var(--bg-elevated)", textAlign: "left", cursor: "pointer", border: "1px solid var(--border-subtle)" }}
                  >
                    <div style={{ width: "100%", height: 110, borderRadius: 8, background: "#050710", display: "grid", placeItems: "center", position: "relative" }}>
                      <Play size={28} color="#face15" />
                      <span style={{ position: "absolute", bottom: 6, right: 6, fontSize: "0.65rem", background: "rgba(0,0,0,0.72)", color: "#fff", padding: "1px 5px", borderRadius: 4 }}>VIDEO</span>
                    </div>
                    <div style={{ fontWeight: 700, fontSize: "0.82rem", marginTop: "0.3rem", color: "#fff" }}>{v.title || "Video"}</div>
                    <div style={{ fontSize: "0.72rem", color: "var(--gold)" }}>❤️ {v.likes_count || 0}</div>
                  </button>
                ))}
              </div>
            )}

            {profileTab === "ECHOES" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem", marginBottom: "0.85rem", maxHeight: 220, overflowY: "auto" }}>
                {(data.echoes || []).length === 0 ? (
                  <p style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>No echoed posts visible.</p>
                ) : (data.echoes || []).map((ep) => (
                  <div key={ep.post_id} className="card" style={{ padding: "0.55rem 0.7rem", marginBottom: 0, background: "var(--bg-elevated)", fontSize: "0.84rem" }}>
                    <span className="badge badge-cyan">Echo</span> <strong>{ep.title || ep.echo_target_type}</strong>
                    {ep.body && <div style={{ color: "#cbd5e1", marginTop: "0.2rem" }}>{ep.body}</div>}
                  </div>
                ))}
              </div>
            )}

            {profileTab === "LIKED" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem", marginBottom: "0.85rem", maxHeight: 220, overflowY: "auto" }}>
                {(data.liked_posts || []).length === 0 ? (
                  <p style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>
                    {data.privacy?.liked_visibility === "PRIVATE" && !data.relationship?.is_self
                      ? "This God's liked content is private."
                      : "No liked content to display."}
                  </p>
                ) : (data.liked_posts || []).map((lp) => (
                  <div key={lp.post_id} className="card" style={{ padding: "0.55rem 0.7rem", marginBottom: 0, background: "var(--bg-elevated)", fontSize: "0.84rem" }}>
                    <strong>{lp.title || lp.post_type}</strong> <span style={{ color: "var(--text-muted)" }}>by @{lp.author_godname}</span>
                  </div>
                ))}
              </div>
            )}

            {profileTab === "COMMENTS" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem", marginBottom: "0.85rem", maxHeight: 220, overflowY: "auto" }}>
                {(data.public_comments || []).length === 0 ? (
                  <p style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>No public comments visible.</p>
                ) : (data.public_comments || []).map((cm) => (
                  <div key={cm.comment_id} className="card" style={{ padding: "0.55rem 0.7rem", marginBottom: 0, background: "var(--bg-elevated)", fontSize: "0.84rem" }}>
                    <div style={{ fontSize: "0.75rem", color: "var(--cyan)" }}>On: {cm.post_title || "Heavenly Post"}</div>
                    <div>{cm.body}</div>
                  </div>
                ))}
              </div>
            )}

            {profileTab === "GAMES" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem", marginBottom: "0.85rem", maxHeight: 220, overflowY: "auto" }}>
                {(data.games || []).length === 0 ? (
                  <p style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>No published Arcade games yet.</p>
                ) : (data.games || []).map((gm) => (
                  <div key={gm.game_id} className="card" style={{ padding: "0.55rem 0.7rem", marginBottom: 0, background: "var(--bg-elevated)", fontSize: "0.84rem", display: "flex", justifyContent: "space-between" }}>
                    <span><strong>{gm.title}</strong> ({gm.category})</span>
                    <span className="badge badge-gold">+{Number(gm.dp_reward_per_win)} DP</span>
                  </div>
                ))}
              </div>
            )}

            {!data.relationship.is_self && (
              <>
                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginTop: "0.85rem" }}>
                  {!data.relationship.is_neighbor && (
                    <button
                      className="btn"
                      onClick={handleNeighbor}
                      disabled={data.relationship.neighbor_status === "PENDING_SENT"}
                    >
                      <Users size={14} />{" "}
                      {data.relationship.neighbor_status === "PENDING_SENT" ? "Pending" : "Add Neighbor"}
                    </button>
                  )}
                  <button className="btn btn-primary" onClick={handleToggleFollow}>
                    <Heart size={14} /> {data.relationship.is_following ? "Unfollow Angel" : "Follow as Angel"}
                  </button>
                  <button className="btn" onClick={handleBlockToggle}>
                    <Ban size={14} /> {data.relationship.is_blocked ? "Unblock" : "Block"}
                  </button>
                  <button className="btn" onClick={() => setShowReport((v) => !v)}>
                    <ShieldAlert size={14} /> Report
                  </button>
                </div>

                <form onSubmit={handleSendPm} style={{ display: "flex", gap: "0.4rem", marginTop: "0.85rem" }}>
                  <input className="input" style={{ marginTop: 0 }} value={pmText} onChange={(e) => setPmText(e.target.value)} placeholder={`Whisper to ${data.god.godname} (${data.god.allow_pm_from})...`} />
                  <button className="btn btn-primary" type="submit"><Send size={14} /></button>
                </form>

                {showReport && (
                  <form onSubmit={handleReport} style={{ marginTop: "0.75rem" }}>
                    <input className="input" value={reportReason} onChange={(e) => setReportReason(e.target.value)} placeholder="Reason for report..." required />
                    <button className="btn" type="submit" style={{ marginTop: "0.4rem" }}>Submit Report</button>
                  </form>
                )}
              </>
            )}
          </div>
        )}
      </div>
      {viewerItem && (
        <MediaViewerModal
          item={viewerItem}
          mode="CLASSIC"
          onClose={() => setViewerItem(null)}
        />
      )}
    </div>
  );
}
