import React, { useEffect, useMemo, useState } from "react";
import {
  Home, Users, Globe, Film, Bell, MessageCircle, User, Settings,
  Heart, MessageSquare, Bookmark, Flag, Share2, Send, Plus, Check, X, UserMinus, UserPlus, Radio
} from "lucide-react";
import { api, resolveMediaUrl } from "../api";
import MediaUploadPicker from "./MediaUploadPicker";
import VideoPlayer from "./VideoPlayer";
import { formatRelativeTime, getConceptGradient, getInitials } from "../utils/cosmicArt";

export default function FacebookModeView({
  activeGod,
  dashboard,
  savedBookmarkKeys = new Set(),
  onOpenGod,
  onOpenWorld,
  onOpenWhispers,
  onOpenSettings,
  onOpenNotifications,
  onGoLive,
  onRefreshDashboard,
  notify
}) {
  const [section, setSection] = useState("HOME"); // HOME | FRIENDS | WORLDS | VIDEO
  const [feedFilter, setFeedFilter] = useState("ALL"); // ALL | PHOTO | VIDEO | FRIENDS
  const [fyp, setFyp] = useState({ heavenly_posts: [], recommended_worlds: [], recommended_gods: [] });
  const [social, setSocial] = useState({ neighbors: [], pending_received: [], pending_sent: [], directory: [] });
  const [stories, setStories] = useState([]);
  const [worlds, setWorlds] = useState([]);
  const [loading, setLoading] = useState(true);

  // Composer
  const [postTitle, setPostTitle] = useState("");
  const [postBody, setPostBody] = useState("");
  const [postMediaUrl, setPostMediaUrl] = useState("");
  const [postMediaType, setPostMediaType] = useState("TEXT"); // TEXT | IMAGE | VIDEO
  const [postVisibility, setPostVisibility] = useState("PUBLIC");

  // Comments
  const [openCommentsId, setOpenCommentsId] = useState(null);
  const [commentsByPost, setCommentsByPost] = useState({});
  const [commentText, setCommentText] = useState({});

  const loadAll = async () => {
    setLoading(true);
    try {
      const [fypRes, socRes, stRes, wRes] = await Promise.all([
        api.getFyp(),
        api.getSocialOverview().catch(() => ({ neighbors: [], pending_received: [], pending_sent: [], directory: [] })),
        api.getStories().catch(() => ({ trays: [] })),
        api.listWorlds().catch(() => ({ worlds: [] }))
      ]);
      setFyp(fypRes);
      setSocial(socRes);
      setStories(stRes.trays || []);
      setWorlds(wRes.worlds || []);
    } catch (err) {
      notify(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const friendIds = useMemo(() => {
    const set = new Set();
    (social.neighbors || []).forEach((n) => set.add(String(n.god_id || n.neighbor_god_id || "")));
    return set;
  }, [social.neighbors]);

  const posts = useMemo(() => {
    const list = fyp.heavenly_posts || [];
    if (section === "VIDEO") return list.filter((p) => p.post_type === "VIDEO");
    if (feedFilter === "PHOTO") return list.filter((p) => p.post_type === "IMAGE");
    if (feedFilter === "VIDEO") return list.filter((p) => p.post_type === "VIDEO");
    if (feedFilter === "FRIENDS") return list.filter((p) => friendIds.has(String(p.author_god_id)) || p.author_god_id === activeGod?.god_id);
    return list;
  }, [fyp.heavenly_posts, section, feedFilter, friendIds, activeGod?.god_id]);

  const handleCreatePost = async (e) => {
    e.preventDefault();
    if (!postBody.trim() && !postMediaUrl) return;
    try {
      await api.createHeavenlyPost({
        title: postTitle.trim(),
        body: postBody.trim(),
        post_type: postMediaUrl ? (postMediaType === "VIDEO" ? "VIDEO" : "IMAGE") : "TEXT",
        media_url: postMediaUrl,
        visibility: postVisibility
      });
      setPostTitle("");
      setPostBody("");
      setPostMediaUrl("");
      setPostMediaType("TEXT");
      notify("Shared to Pantheon feed!");
      await Promise.all([loadAll(), onRefreshDashboard()]);
    } catch (err) {
      notify(err.message);
    }
  };

  const toggleComments = async (postId) => {
    if (openCommentsId === postId) {
      setOpenCommentsId(null);
      return;
    }
    setOpenCommentsId(postId);
    try {
      const res = await api.getHeavenlyPostComments(postId);
      setCommentsByPost((prev) => ({ ...prev, [postId]: res.comments || [] }));
    } catch {}
  };

  const handleAddComment = async (postId) => {
    const body = String(commentText[postId] || "").trim();
    if (!body) return;
    try {
      const res = await api.addHeavenlyPostComment(postId, body);
      setCommentsByPost((prev) => ({
        ...prev,
        [postId]: [...(prev[postId] || []), res.comment || { author_label: activeGod.godname, body }]
      }));
      setCommentText((prev) => ({ ...prev, [postId]: "" }));
      await loadAll();
    } catch (err) {
      notify(err.message);
    }
  };

  const handleNeighborAction = async (fn, successMsg) => {
    try {
      await fn();
      notify(successMsg);
      await Promise.all([loadAll(), onRefreshDashboard()]);
    } catch (err) {
      notify(err.message);
    }
  };

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(200px, 240px) minmax(0, 1fr) minmax(220px, 270px)", gap: "1rem", alignItems: "start" }} className="pantheon-mode-grid">
      {/* Left Navigation Rail */}
      <aside className="card" style={{ position: "sticky", top: 12, padding: "0.75rem", display: "flex", flexDirection: "column", gap: "0.25rem" }}>
        <div style={{ padding: "0.25rem 0.5rem 0.6rem", borderBottom: "1px solid var(--border-subtle)", marginBottom: "0.25rem" }}>
          <strong style={{ color: "var(--gold)", fontSize: "1.05rem" }}>Pantheon Mode</strong>
          <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>GOD'S TALES Social Hub</div>
        </div>
        {[
          { id: "HOME", label: "Home Feed", icon: Home },
          { id: "FRIENDS", label: `Friends (${(social.neighbors || []).length})`, icon: Users },
          { id: "WORLDS", label: `Worlds / Groups (${worlds.length})`, icon: Globe },
          { id: "VIDEO", label: "Video Watch", icon: Film }
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button key={item.id} className={`nav-btn ${section === item.id ? "active" : ""}`} onClick={() => setSection(item.id)}>
              <Icon size={17} /> {item.label}
            </button>
          );
        })}
        <hr style={{ borderColor: "var(--border-subtle)", width: "100%", margin: "0.35rem 0" }} />
        <button className="nav-btn" onClick={onOpenWhispers}><MessageCircle size={17} /> Whisper</button>
        <button className="nav-btn" onClick={onOpenNotifications}><Bell size={17} /> Notifications</button>
        <button className="nav-btn" onClick={() => onOpenGod(activeGod?.god_id)}><User size={17} /> My Profile</button>
        <button className="nav-btn" onClick={onOpenSettings}><Settings size={17} /> Domain & Settings</button>
        <button className="btn btn-pill" onClick={onGoLive} style={{ marginTop: "0.5rem", background: "#fe2c55", color: "#fff", border: "none", justifyContent: "center" }}>
          <Radio size={14} /> Go Live
        </button>
      </aside>

      {/* Center Column */}
      <section style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: "0.9rem" }}>
        {(section === "HOME" || section === "VIDEO") && (
          <>
            {/* Stories strip */}
            {section === "HOME" && stories.length > 0 && (
              <div className="story-strip card" style={{ padding: "0.75rem" }}>
                {stories.map((tray, idx) => (
                  <button key={tray.god_id} type="button" className="story-item" onClick={() => onOpenGod(tray.god_id)}>
                    <div className="story-ring" style={{ background: tray.has_unseen ? "linear-gradient(135deg, #38bdf8, #a855f7, #f5c451)" : "var(--border-subtle)" }}>
                      <div className="story-ring-inner" style={{ background: getConceptGradient("Time").background }}>
                        {tray.avatar_url ? <img src={resolveMediaUrl(tray.avatar_url)} alt="" width={52} height={52} loading={idx < 6 ? "eager" : "lazy"} decoding="async" className="avatar-img" /> : getInitials(tray.godname)}
                      </div>
                    </div>
                    <span style={{ fontSize: "0.72rem", color: "var(--text-high)" }}>{tray.godname}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Post Composer */}
            {section === "HOME" && (
              <form className="card" onSubmit={handleCreatePost}>
                <div style={{ display: "flex", gap: "0.6rem", alignItems: "center", marginBottom: "0.6rem" }}>
                  <div className="avatar-orb" style={{ width: 38, height: 38, background: getConceptGradient("Time").background }}>
                    {activeGod?.avatar_url ? <img src={resolveMediaUrl(activeGod.avatar_url)} alt="" width={38} height={38} loading="lazy" decoding="async" className="avatar-img" /> : getInitials(activeGod?.godname)}
                  </div>
                  <input
                    className="input"
                    style={{ marginTop: 0, borderRadius: 999 }}
                    value={postBody}
                    onChange={(e) => setPostBody(e.target.value)}
                    placeholder={`What's happening in your Domain, ${activeGod?.godname}?`}
                  />
                </div>
                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center", marginBottom: "0.5rem" }}>
                  <input className="input" style={{ marginTop: 0, flex: 1, minWidth: 160 }} placeholder="Optional title…" value={postTitle} onChange={(e) => setPostTitle(e.target.value)} />
                  <select className="select" style={{ marginTop: 0, width: 130 }} value={postVisibility} onChange={(e) => setPostVisibility(e.target.value)}>
                    <option value="PUBLIC">Public</option>
                    <option value="NEIGHBORS">Friends Only</option>
                    <option value="PRIVATE">Only Me</option>
                  </select>
                </div>
                <MediaUploadPicker
                  accept="image/*,video/*"
                  label="Attach Photo or Video"
                  valueUrl={postMediaUrl}
                  mediaType={postMediaType === "VIDEO" ? "VIDEO" : "IMAGE"}
                  onUploaded={({ file_url, media_type }) => {
                    setPostMediaUrl(file_url);
                    setPostMediaType(String(media_type || "IMAGE").toUpperCase());
                  }}
                  onUrlChange={(u) => {
                    setPostMediaUrl(u);
                    if (/\.(mp4|webm|mov|m4v)(\?|$)/i.test(u)) setPostMediaType("VIDEO");
                    else if (u) setPostMediaType("IMAGE");
                  }}
                  notify={notify}
                />
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "0.65rem" }}>
                  <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap" }}>
                    {["ALL", "PHOTO", "VIDEO", "FRIENDS"].map((f) => (
                      <button key={f} type="button" className={`btn btn-pill ${feedFilter === f ? "btn-primary" : ""}`} style={{ padding: "0.22rem 0.6rem", fontSize: "0.72rem" }} onClick={() => setFeedFilter(f)}>
                        {f}
                      </button>
                    ))}
                  </div>
                  <button className="btn btn-primary btn-pill" type="submit"><Send size={13} /> Post</button>
                </div>
              </form>
            )}

            {/* Feed Cards */}
            {loading && posts.length === 0 ? (
              <div className="card" style={{ textAlign: "center", color: "var(--text-muted)" }}>Loading Pantheon feed…</div>
            ) : posts.length === 0 ? (
              <div className="card" style={{ textAlign: "center", color: "var(--text-muted)" }}>No matching posts yet.</div>
            ) : (
              posts.map((p) => {
                const isSaved = savedBookmarkKeys.has(`HEAVENLY_POST:${p.post_id}`);
                const mediaUrl = resolveMediaUrl(p.media_url);
                const comments = commentsByPost[p.post_id] || [];
                return (
                  <article key={p.post_id} className="card" style={{ padding: "0.9rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.55rem" }}>
                      <div style={{ display: "flex", gap: "0.6rem", alignItems: "center", cursor: "pointer" }} onClick={() => onOpenGod(p.author_god_id)}>
                        <div className="avatar-orb" style={{ width: 38, height: 38, background: getConceptGradient(p.primary_concept_name).background }}>
                          {p.author_avatar_url ? <img src={resolveMediaUrl(p.author_avatar_url)} alt="" width={38} height={38} loading="lazy" decoding="async" className="avatar-img" /> : getInitials(p.author_godname)}
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: "0.92rem" }}>{p.author_godname}</div>
                          <div style={{ fontSize: "0.74rem", color: "var(--text-muted)" }}>
                            {formatRelativeTime(p.created_at)} • {p.visibility || "PUBLIC"}
                          </div>
                        </div>
                      </div>
                      <button
                        className="btn btn-ghost"
                        title="Report content"
                        onClick={async () => {
                          try {
                            await api.submitReport({ target_type: "HEAVENLY_POST", target_id: p.post_id, reason: "Flagged from Pantheon feed" });
                            notify("Content reported to Governance.");
                          } catch (err) {
                            notify(err.message);
                          }
                        }}
                      >
                        <Flag size={14} />
                      </button>
                    </div>

                    {p.title && <h4 style={{ margin: "0 0 0.35rem" }}>{p.title}</h4>}
                    {p.body && <p style={{ margin: "0 0 0.65rem", lineHeight: 1.55 }}>{p.body}</p>}

                    {mediaUrl && p.post_type === "VIDEO" && (
                      <div style={{ borderRadius: 12, overflow: "hidden", background: "#000", marginBottom: "0.6rem" }}>
                        <VideoPlayer url={mediaUrl} title={p.title || ""} description={p.body || ""} variant="theater" muted={false} />
                      </div>
                    )}
                    {mediaUrl && p.post_type !== "VIDEO" && (
                      <img src={mediaUrl} alt={p.title || ""} width={800} height={460} loading="lazy" decoding="async" style={{ width: "100%", maxHeight: 460, objectFit: "contain", background: "#000", borderRadius: 12, marginBottom: "0.6rem" }} />
                    )}

                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid var(--border-subtle)", paddingTop: "0.5rem", gap: "0.35rem", flexWrap: "wrap" }}>
                      <button className="btn btn-ghost" style={{ color: p.my_reaction ? "#fe2c55" : undefined }} onClick={async () => { await api.reactHeavenlyPost(p.post_id, "LIKE"); await loadAll(); }}>
                        <Heart size={15} fill={p.my_reaction ? "#fe2c55" : "none"} /> {p.likes_count || 0}
                      </button>
                      <button className="btn btn-ghost" onClick={() => toggleComments(p.post_id)}>
                        <MessageSquare size={15} /> {p.comments_count || 0}
                      </button>
                      <button className="btn btn-ghost" onClick={async () => {
                        await api.toggleBookmark({ target_type: "HEAVENLY_POST", target_id: p.post_id, title: p.title || p.body?.slice(0, 60) || "Saved", subtitle: `@${p.author_godname}` });
                        notify("Updated saved posts.");
                        await onRefreshDashboard();
                      }}>
                        <Bookmark size={15} fill={isSaved ? "var(--gold)" : "none"} /> {isSaved ? "Saved" : "Save"}
                      </button>
                      <button className="btn btn-ghost" onClick={() => {
                        const url = `${window.location.origin}/#tab=HEAVENLY&post=${p.post_id}`;
                        navigator.clipboard?.writeText(url).catch(() => {});
                        notify("Post link copied!");
                      }}>
                        <Share2 size={15} /> Share
                      </button>
                    </div>

                    {openCommentsId === p.post_id && (
                      <div style={{ marginTop: "0.65rem", borderTop: "1px solid var(--border-subtle)", paddingTop: "0.55rem" }}>
                        {comments.map((cm, idx) => (
                          <div key={cm.comment_id || idx} style={{ padding: "0.4rem 0.6rem", background: "var(--bg-elevated)", borderRadius: 8, marginBottom: "0.35rem", fontSize: "0.84rem" }}>
                            <strong style={{ color: "var(--cyan)" }}>@{cm.author_label}</strong>: {cm.body}
                          </div>
                        ))}
                        <div style={{ display: "flex", gap: "0.4rem" }}>
                          <input className="input" style={{ marginTop: 0 }} placeholder="Write a comment…" value={commentText[p.post_id] || ""} onChange={(e) => setCommentText((prev) => ({ ...prev, [p.post_id]: e.target.value }))} onKeyDown={(e) => { if (e.key === "Enter") handleAddComment(p.post_id); }} />
                          <button className="btn btn-primary" onClick={() => handleAddComment(p.post_id)}>Send</button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </>
        )}

        {section === "FRIENDS" && (
          <div className="card">
            <h3 style={{ marginTop: 0 }}><Users size={18} color="var(--gold)" /> Friends & Neighbor Requests</h3>
            {(social.pending_received || []).length > 0 && (
              <div style={{ marginBottom: "1rem" }}>
                <div className="label">Incoming Requests</div>
                {social.pending_received.map((req) => (
                  <div key={req.neighbor_id || req.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.5rem 0", borderBottom: "1px solid var(--border-subtle)" }}>
                    <strong>{req.godname || req.requester_godname}</strong>
                    <div style={{ display: "flex", gap: "0.35rem" }}>
                      <button className="btn btn-primary" onClick={() => handleNeighborAction(() => api.respondNeighbor(req.neighbor_id || req.id, "ACCEPT"), "Friend request accepted!")}><Check size={14} /> Accept</button>
                      <button className="btn" onClick={() => handleNeighborAction(() => api.respondNeighbor(req.neighbor_id || req.id, "DECLINE"), "Request declined.")}><X size={14} /> Decline</button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="label">Your Friends ({(social.neighbors || []).length})</div>
            {(social.neighbors || []).length === 0 ? (
              <p style={{ color: "var(--text-muted)" }}>No connected friends yet. Send requests from suggestions below!</p>
            ) : (
              social.neighbors.map((n) => (
                <div key={n.god_id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.55rem 0", borderBottom: "1px solid var(--border-subtle)" }}>
                  <div style={{ display: "flex", gap: "0.55rem", alignItems: "center", cursor: "pointer" }} onClick={() => onOpenGod(n.god_id)}>
                    <div className="avatar-orb" style={{ width: 34, height: 34, background: getConceptGradient("Time").background }}>
                      {n.avatar_url ? <img src={resolveMediaUrl(n.avatar_url)} alt="" width={36} height={36} loading="lazy" decoding="async" className="avatar-img" /> : getInitials(n.godname)}
                    </div>
                    <div>
                      <strong>{n.godname}</strong>
                      <div style={{ fontSize: "0.74rem", color: "var(--text-muted)" }}>{n.domain_name || "God"}</div>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "0.35rem" }}>
                    <button className="btn" onClick={onOpenWhispers}><MessageCircle size={13} /> Whisper</button>
                    <button className="btn" onClick={() => handleNeighborAction(() => api.removeNeighbor(n.god_id), "Removed friend.")}><UserMinus size={13} /></button>
                  </div>
                </div>
              ))
            )}

            <div className="label" style={{ marginTop: "1rem" }}>People You May Know</div>
            {(fyp.recommended_gods || []).map((g) => (
              <div key={g.god_id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.5rem 0", borderBottom: "1px solid var(--border-subtle)" }}>
                <span><strong>{g.godname}</strong> <span className="badge badge-cyan">{g.primary_concept_name || "Cosmos"}</span></span>
                <button className="btn btn-primary" onClick={() => handleNeighborAction(() => api.requestNeighbor(g.god_id), `Sent friend request to ${g.godname}!`)}><UserPlus size={13} /> Add</button>
              </div>
            ))}
          </div>
        )}

        {section === "WORLDS" && (
          <div className="card">
            <h3 style={{ marginTop: 0 }}><Globe size={18} color="var(--gold)" /> Worlds & Community Groups</h3>
            <div className="grid-2">
              {worlds.map((w) => (
                <div key={w.world_id} className="card" style={{ marginBottom: 0, background: "var(--bg-elevated)" }}>
                  {w.cover_url && (
                    <img src={resolveMediaUrl(w.cover_url)} alt="" width={400} height={110} loading="lazy" decoding="async" style={{ width: "100%", height: 110, objectFit: "cover", borderRadius: 10, marginBottom: "0.5rem" }} />
                  )}
                  <div style={{ display: "flex", justifyContent: "space-between", gap: "0.35rem", marginBottom: "0.3rem" }}>
                    <span className="badge badge-cyan">{w.category || w.template_type || "GROUP"}</span>
                    <span className="badge">{w.visibility}</span>
                  </div>
                  <h4 style={{ margin: "0 0 0.2rem" }}>{w.name}</h4>
                  <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginBottom: "0.5rem" }}>{w.member_count || 0} members • {w.tale_count || 0} tales</div>
                  <button className="btn btn-primary" style={{ width: "100%" }} onClick={() => onOpenWorld(w.world_id)}>
                    {w.is_member ? "Open Group" : "Explore / Join"}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Right Rail: Worlds & Suggestions */}
      <aside style={{ position: "sticky", top: 12, display: "flex", flexDirection: "column", gap: "0.85rem" }}>
        <div className="card" style={{ padding: "0.85rem" }}>
          <h4 style={{ margin: "0 0 0.55rem" }}><Globe size={15} color="var(--gold)" /> Suggested Worlds</h4>
          {worlds.slice(0, 4).map((w) => (
            <div key={w.world_id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.4rem 0", borderBottom: "1px solid var(--border-subtle)" }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: "0.84rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{w.name}</div>
                <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>{w.member_count || 0} members</div>
              </div>
              <button className="btn" style={{ padding: "0.2rem 0.55rem", fontSize: "0.72rem" }} onClick={() => onOpenWorld(w.world_id)}>Open</button>
            </div>
          ))}
        </div>

        <div className="card" style={{ padding: "0.85rem" }}>
          <h4 style={{ margin: "0 0 0.55rem" }}><Users size={15} color="var(--cyan)" /> Active Gods</h4>
          {(fyp.recommended_gods || []).slice(0, 5).map((g) => (
            <div key={g.god_id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.35rem 0" }}>
              <span style={{ fontSize: "0.83rem", cursor: "pointer" }} onClick={() => onOpenGod(g.god_id)}>
                <span style={{ color: g.is_online ? "#22c55e" : "#64748b", marginRight: 5 }}>●</span>
                {g.godname}
              </span>
              <button className="btn btn-ghost" style={{ padding: "0.15rem 0.45rem", fontSize: "0.72rem" }} onClick={() => onOpenGod(g.god_id)}>View</button>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}
