import React, { useEffect, useState } from "react";
import {
  Globe, BookOpen, Image, MessageSquare, Eye, Settings,
  Plus, Lock, CheckCircle, XCircle, Heart, History, ShieldAlert,
  Film, FileText, Download, Play
} from "lucide-react";
import { api, resolveMediaUrl } from "../api";
import MediaUploadPicker from "./MediaUploadPicker";
import VideoPlayer from "./VideoPlayer";
import {
  buildSvgCoverDataUri,
  estimateReadTime,
  getConceptGradient,
  getInitials
} from "../utils/cosmicArt";

export default function WorldsView({ activeGod, dashboard, selectedWorldId, setSelectedWorldId, onRefreshDashboard, notify }) {
  const [worlds, setWorlds] = useState([]);
  const [concepts, setConcepts] = useState([]);
  const [worldDetail, setWorldDetail] = useState(null);
  const [tales, setTales] = useState([]);
  const [media, setMedia] = useState([]);
  const [convo, setConvo] = useState({ channels: [], messages: [] });
  const [subTab, setSubTab] = useState("TALES");

  // Tale forms & modals
  const [taleTitle, setTaleTitle] = useState("");
  const [taleChapter, setTaleChapter] = useState("Chapter 1");
  const [taleBody, setTaleBody] = useState("");
  const [newChapterTaleId, setNewChapterTaleId] = useState(null);
  const [newChapterTitle, setNewChapterTitle] = useState("");
  const [newChapterBody, setNewChapterBody] = useState("");
  const [editingChapter, setEditingChapter] = useState(null);
  const [versionsModal, setVersionsModal] = useState(null);
  const [commentsByTale, setCommentsByTale] = useState({});
  const [commentInput, setCommentInput] = useState({});

  // Media forms
  const [mediaTitle, setMediaTitle] = useState("");
  const [mediaCategory, setMediaCategory] = useState("MAP");
  const [mediaType, setMediaType] = useState("IMAGE");
  const [mediaUrl, setMediaUrl] = useState("");
  const [mediaFileSize, setMediaFileSize] = useState(0);
  const [mediaDesc, setMediaDesc] = useState("");
  const [mediaComments, setMediaComments] = useState({});
  const [mediaCommentInput, setMediaCommentInput] = useState({});
  const [selectedMediaId, setSelectedMediaId] = useState(null);
  const [mediaCategoryFilter, setMediaCategoryFilter] = useState("ALL");

  // Convo forms
  const [activeChannelId, setActiveChannelId] = useState("");
  const [convoBody, setConvoBody] = useState("");
  const [convoIsIdea, setConvoIsIdea] = useState(false);

  // Avatar & Entry forms
  const [avatarName, setAvatarName] = useState("");
  const [avatarBio, setAvatarBio] = useState("");
  const [avatarMsg, setAvatarMsg] = useState("");
  const [avatarHistoryModal, setAvatarHistoryModal] = useState(null);

  // Rules & Roles forms
  const [ruleTitle, setRuleTitle] = useState("");
  const [ruleBody, setRuleBody] = useState("");
  const [roleName, setRoleName] = useState("");
  const [roleRank, setRoleRank] = useState(2);
  const [roleCanReview, setRoleCanReview] = useState(false);
  const [roleCanCanon, setRoleCanCanon] = useState(false);
  const [roleCanPromote, setRoleCanPromote] = useState(false);

  // Create World form & Group discovery/management
  const [worldSearch, setWorldSearch] = useState("");
  const [worldCategoryFilter, setWorldCategoryFilter] = useState("ALL");
  const [showEditWorld, setShowEditWorld] = useState(false);
  const [editTagline, setEditTagline] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editCoverUrl, setEditCoverUrl] = useState("");
  const [editCategory, setEditCategory] = useState("GENERAL");
  const [editVisibility, setEditVisibility] = useState("PUBLIC");
  const [newChannelName, setNewChannelName] = useState("");
  const [convoIsAnnouncement, setConvoIsAnnouncement] = useState(false);
  const [newWorldName, setNewWorldName] = useState("");
  const [newWorldTagline, setNewWorldTagline] = useState("");
  const [newWorldTemplate, setNewWorldTemplate] = useState("KINGDOM");
  const [newWorldConceptId, setNewWorldConceptId] = useState("");
  const [newWorldScenario, setNewWorldScenario] = useState("");

  const loadWorldsList = async (q = worldSearch, cat = worldCategoryFilter) => {
    try {
      const [wRes, cRes] = await Promise.all([
        api.listWorlds({ q: q.trim() || undefined, category: cat !== "ALL" ? cat : undefined }),
        api.getConcepts()
      ]);
      const list = wRes.worlds || [];
      setWorlds(list);
      setConcepts((cRes.concepts || []).filter((c) => !c.is_admin_only));
      if (!selectedWorldId && list.length > 0) setSelectedWorldId(list[0].world_id);
      if (!newWorldConceptId && (cRes.concepts || []).length > 0) {
        const first = cRes.concepts.find((c) => !c.is_admin_only);
        if (first) setNewWorldConceptId(first.concept_id);
      }
    } catch (err) {
      notify(err.message);
    }
  };

  const loadSelectedWorld = async (wId) => {
    if (!wId) return;
    try {
      const [det, tRes, mRes, cRes] = await Promise.all([
        api.getWorld(wId),
        api.getTales(wId),
        api.getMedia(wId),
        api.getConvo(wId)
      ]);
      setWorldDetail(det);
      setTales(tRes.tales || []);
      const loadedMedia = mRes.media || [];
      setMedia(loadedMedia);
      setSelectedMediaId((prev) =>
        loadedMedia.some((m) => m.media_id === prev) ? prev : (loadedMedia[0]?.media_id || null)
      );
      setConvo(cRes);
      if ((cRes.channels || []).length > 0) {
        setActiveChannelId((prev) =>
          cRes.channels.some((ch) => ch.channel_id === prev) ? prev : cRes.channels[0].channel_id
        );
      }
    } catch (err) {
      notify(err.message);
    }
  };

  useEffect(() => {
    loadWorldsList();
  }, []);

  useEffect(() => {
    if (selectedWorldId) loadSelectedWorld(selectedWorldId);
  }, [selectedWorldId]);

  const handleCreateWorld = async (e) => {
    e.preventDefault();
    try {
      const res = await api.createWorld({
        name: newWorldName,
        tagline: newWorldTagline,
        template_type: newWorldTemplate,
        primary_concept_id: newWorldConceptId || undefined,
        main_scenario: newWorldScenario
      });
      setNewWorldName("");
      setNewWorldTagline("");
      setNewWorldScenario("");
      notify(res.message);
      await Promise.all([loadWorldsList(), onRefreshDashboard()]);
      setSelectedWorldId(res.world.world_id);
    } catch (err) {
      notify(err.message);
    }
  };

  const handlePublishTale = async (e) => {
    e.preventDefault();
    try {
      const res = await api.createTale(selectedWorldId, {
        title: taleTitle,
        chapter_title: taleChapter,
        content: taleBody
      });
      setTaleTitle("");
      setTaleBody("");
      notify(res.message);
      await Promise.all([loadSelectedWorld(selectedWorldId), onRefreshDashboard()]);
    } catch (err) {
      notify(err.message);
    }
  };

  const handleSaveChapterEdit = async (e) => {
    e.preventDefault();
    try {
      await api.editChapter(selectedWorldId, editingChapter.tale_id, editingChapter.chapter_id, {
        title: editingChapter.title,
        content: editingChapter.content
      });
      setEditingChapter(null);
      notify("Chapter updated & new version archived.");
      loadSelectedWorld(selectedWorldId);
    } catch (err) {
      notify(err.message);
    }
  };

  const handleAddChapter = async (e) => {
    e.preventDefault();
    try {
      await api.addChapter(selectedWorldId, newChapterTaleId, {
        title: newChapterTitle,
        content: newChapterBody
      });
      setNewChapterTaleId(null);
      setNewChapterTitle("");
      setNewChapterBody("");
      notify("New chapter added!");
      loadSelectedWorld(selectedWorldId);
    } catch (err) {
      notify(err.message);
    }
  };

  const handleAddMedia = async (e) => {
    e.preventDefault();
    try {
      const res = await api.createMedia(selectedWorldId, {
        title: mediaTitle,
        category: mediaCategory,
        media_type: mediaType,
        file_url: mediaUrl || buildSvgCoverDataUri(mediaTitle, world?.name || "World", world?.primary_concept_name),
        file_size_bytes: mediaFileSize || undefined,
        description: mediaDesc
      });
      setMediaTitle("");
      setMediaUrl("");
      setMediaFileSize(0);
      setMediaDesc("");
      notify(res.message);
      await Promise.all([loadSelectedWorld(selectedWorldId), onRefreshDashboard()]);
    } catch (err) {
      notify(err.message);
    }
  };

  const handleSendConvo = async (e) => {
    e.preventDefault();
    if (!convoBody.trim()) return;
    try {
      await api.sendConvo(selectedWorldId, {
        channel_id: activeChannelId || undefined,
        body: convoBody,
        is_idea_proposal: convoIsIdea
      });
      setConvoBody("");
      setConvoIsIdea(false);
      loadSelectedWorld(selectedWorldId);
    } catch (err) {
      notify(err.message);
    }
  };

  const handleCreateAvatar = async (e) => {
    e.preventDefault();
    try {
      const res = await api.createAvatar({
        world_id: selectedWorldId,
        avatar_name: avatarName,
        character_bio: avatarBio,
        application_message: avatarMsg
      });
      setAvatarName("");
      setAvatarBio("");
      setAvatarMsg("");
      notify(res.message);
      await Promise.all([loadSelectedWorld(selectedWorldId), onRefreshDashboard()]);
    } catch (err) {
      notify(err.message);
    }
  };

  const isCreator = Boolean(worldDetail?.is_creator);
  const perms = worldDetail?.my_permissions || {};
  const canModerate = isCreator || Boolean(perms.can_review_entry || perms.can_publish_canon || perms.can_promote_roles);
  const world = worldDetail?.world;

  const od01 = dashboard.policies?.["OD-01_WORLD_CREATE_THRESHOLDS"] || { min_angels: 500, min_dp: 5000, free_first_world: true };
  const od02 = dashboard.policies?.["OD-02_WORLD_CREATE_LOGIC"] || { operator: "OR" };

  return (
    <div>
      {/* Facebook-Groups-style World Discovery Bar */}
      <div className="card" style={{ marginBottom: "0.85rem", padding: "0.75rem 1rem" }}>
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center", marginBottom: "0.55rem" }}>
          <input
            className="input"
            style={{ flex: 1, minWidth: 180, marginTop: 0 }}
            placeholder="Search Worlds & Community Groups…"
            value={worldSearch}
            onChange={(e) => setWorldSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") loadWorldsList(worldSearch, worldCategoryFilter); }}
          />
          <button className="btn btn-primary" onClick={() => loadWorldsList(worldSearch, worldCategoryFilter)}>Search</button>
        </div>
        <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap" }}>
          {["ALL", "GENERAL", "FANTASY", "SCIFI", "MYTHOLOGY", "ACADEMY", "KINGDOM", "GAMING", "ART"].map((cat) => (
            <button
              key={cat}
              type="button"
              className={`btn btn-pill ${worldCategoryFilter === cat ? "btn-primary" : ""}`}
              style={{ padding: "0.22rem 0.65rem", fontSize: "0.72rem" }}
              onClick={() => { setWorldCategoryFilter(cat); loadWorldsList(worldSearch, cat); }}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginBottom: "1rem" }}>
        {worlds.map((w) => (
          <button
            key={w.world_id}
            className={`btn ${selectedWorldId === w.world_id ? "btn-primary" : ""}`}
            onClick={() => setSelectedWorldId(w.world_id)}
          >
            <Globe size={15} /> {w.name}
            {w.member_count !== undefined && <span style={{ opacity: 0.75, fontSize: "0.72rem" }}>({w.member_count})</span>}
          </button>
        ))}
      </div>

      {world && (
        <div className="card">
          {/* Group Cover Banner */}
          <div
            className="world-channel-banner"
            style={{
              background: world.cover_url
                ? `linear-gradient(rgba(9,13,26,0.6), rgba(9,13,26,0.88)), url("${resolveMediaUrl(world.cover_url)}") center/cover no-repeat`
                : getConceptGradient(world.primary_concept_name).background
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "1rem", alignItems: "center" }}>
              <div style={{ display: "flex", gap: "0.9rem", alignItems: "center", flex: 1, minWidth: 240 }}>
                <div className="avatar-orb" style={{ width: 60, height: 60, fontSize: "1.25rem", background: "rgba(9,13,26,0.75)", border: "2px solid rgba(245,196,81,0.55)" }}>
                  {getInitials(world.name)}
                </div>
                <div>
                  <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", marginBottom: "0.3rem" }}>
                    <span className="badge badge-cyan">{world.category || world.primary_concept_name || "Universal"}</span>
                    <span className="badge">{world.visibility}</span>
                    <span className="badge">Creator: {world.creator_godname}</span>
                    <span className="badge badge-emerald">{world.status}</span>
                    <span className="badge">{worldDetail.members.length} Members</span>
                  </div>
                  <h2 style={{ margin: "0.15rem 0" }}>{world.name}</h2>
                  <p style={{ color: "var(--text-muted)", margin: 0, fontSize: "0.88rem" }}>{world.tagline || world.main_scenario}</p>
                </div>
              </div>
              <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                {isCreator && (
                  <button
                    className="btn"
                    onClick={() => {
                      setEditTagline(world.tagline || "");
                      setEditDesc(world.description || "");
                      setEditCoverUrl(world.cover_url || "");
                      setEditCategory(world.category || "GENERAL");
                      setEditVisibility(world.visibility || "PUBLIC");
                      setShowEditWorld((v) => !v);
                    }}
                  >
                    <Settings size={14} /> Manage World
                  </button>
                )}
                {!isCreator && worldDetail.members.some((m) => m.is_mine) && (
                  <button
                    className="btn"
                    onClick={async () => {
                      if (!window.confirm(`Leave ${world.name}?`)) return;
                      try {
                        await api.leaveWorld(world.world_id);
                        notify(`Left ${world.name}.`);
                        loadSelectedWorld(world.world_id);
                        loadWorldsList();
                      } catch (err) {
                        notify(err.message);
                      }
                    }}
                  >
                    Leave Group
                  </button>
                )}
                <button
                  className="btn"
                  onClick={async () => {
                    const reason = window.prompt("Report reason for this World:");
                    if (reason) {
                      await api.submitReport({ target_type: "WORLD", target_id: world.world_id, reason });
                      notify("World report submitted.");
                    }
                  }}
                >
                  <ShieldAlert size={14} /> Report
                </button>
              </div>
            </div>
            {world.tagline && world.main_scenario && (
              <p style={{ color: "#cbd5e1", margin: "0.75rem 0 0", fontSize: "0.86rem", borderTop: "1px solid rgba(255,255,255,0.12)", paddingTop: "0.65rem" }}>
                {world.main_scenario}
              </p>
            )}
          </div>

          {showEditWorld && isCreator && (
            <form
              className="card"
              style={{ marginTop: "0.75rem", background: "var(--bg-elevated)", borderColor: "var(--gold)" }}
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await api.updateWorld(world.world_id, {
                    tagline: editTagline,
                    description: editDesc,
                    cover_url: editCoverUrl,
                    category: editCategory,
                    visibility: editVisibility
                  });
                  notify("World settings updated!");
                  setShowEditWorld(false);
                  await Promise.all([loadSelectedWorld(world.world_id), loadWorldsList()]);
                } catch (err) {
                  notify(err.message);
                }
              }}
            >
              <h4 style={{ marginTop: 0 }}>Edit World Settings &amp; Cover</h4>
              <div className="grid-2">
                <div>
                  <label className="label">Tagline</label>
                  <input className="input" value={editTagline} onChange={(e) => setEditTagline(e.target.value)} />
                  <label className="label">Category</label>
                  <select className="select" value={editCategory} onChange={(e) => setEditCategory(e.target.value)}>
                    {["GENERAL", "FANTASY", "SCIFI", "MYTHOLOGY", "ACADEMY", "KINGDOM", "GAMING", "ART"].map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <label className="label">Privacy</label>
                  <select className="select" value={editVisibility} onChange={(e) => setEditVisibility(e.target.value)}>
                    <option value="PUBLIC">Public</option>
                    <option value="RESTRICTED">Private (Approval Required)</option>
                  </select>
                </div>
                <div>
                  <label className="label">Description</label>
                  <textarea className="textarea" rows={3} value={editDesc} onChange={(e) => setEditDesc(e.target.value)} />
                  <MediaUploadPicker
                    accept="image/*"
                    label="Cover Image"
                    valueUrl={editCoverUrl}
                    mediaType="IMAGE"
                    onUploaded={({ file_url }) => setEditCoverUrl(file_url)}
                    onUrlChange={setEditCoverUrl}
                    notify={notify}
                  />
                </div>
              </div>
              <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.75rem", flexWrap: "wrap", alignItems: "center" }}>
                <button className="btn btn-primary" type="submit">Save World Settings</button>
                <input
                  className="input"
                  style={{ width: 200, marginTop: 0 }}
                  placeholder="New channel name…"
                  value={newChannelName}
                  onChange={(e) => setNewChannelName(e.target.value)}
                />
                <button
                  type="button"
                  className="btn"
                  onClick={async () => {
                    if (!newChannelName.trim()) return;
                    try {
                      await api.createWorldChannel(world.world_id, { name: newChannelName.trim() });
                      setNewChannelName("");
                      notify("Channel created!");
                      loadSelectedWorld(world.world_id);
                    } catch (err) {
                      notify(err.message);
                    }
                  }}
                >
                  + Channel
                </button>
                <button className="btn" type="button" onClick={() => setShowEditWorld(false)}>Close</button>
              </div>
            </form>
          )}

          <div className="tab-bar" style={{ marginTop: "1rem" }}>
            <button className={`btn ${subTab === "TALES" ? "btn-primary" : ""}`} onClick={() => setSubTab("TALES")}>
              <BookOpen size={15} /> Tales ({tales.length})
            </button>
            <button className={`btn ${subTab === "MEDIA" ? "btn-primary" : ""}`} onClick={() => setSubTab("MEDIA")}>
              <Image size={15} /> Media ({media.length})
            </button>
            <button className={`btn ${subTab === "CONVO" ? "btn-primary" : ""}`} onClick={() => setSubTab("CONVO")}>
              <MessageSquare size={15} /> Convo ({convo.messages.length})
            </button>
            <button className={`btn ${subTab === "AVATARS" ? "btn-primary" : ""}`} onClick={() => setSubTab("AVATARS")}>
              <Eye size={15} /> Avatars & Entry ({worldDetail.members.length})
            </button>
            <button className={`btn ${subTab === "RULES" ? "btn-primary" : ""}`} onClick={() => setSubTab("RULES")}>
              <Settings size={15} /> Rules & Roles
            </button>
          </div>

          {/* TALES TAB */}
          {subTab === "TALES" && (
            <div className="grid-2">
              <div>
                {tales.map((t) => (
                  <div key={t.tale_id} className="card" style={{ background: "var(--bg-elevated)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.4rem" }}>
                      <span className={`badge ${t.canon_status === "CANON" ? "badge-emerald" : "badge-gold"}`}>{t.canon_status}</span>
                      <div style={{ display: "flex", gap: "0.35rem" }}>
                        {(isCreator || perms.can_publish_canon) && t.canon_status !== "CANON" && (
                          <button
                            className="btn btn-primary"
                            onClick={async () => {
                              await api.ratifyCanon(selectedWorldId, t.tale_id, "CANON");
                              notify("Tale ratified into Canon!");
                              loadSelectedWorld(selectedWorldId);
                            }}
                          >
                            Ratify Canon
                          </button>
                        )}
                        <button
                          className="btn"
                          onClick={async () => {
                            const res = await api.getTaleVersions(selectedWorldId, t.tale_id);
                            setVersionsModal({ title: t.title, versions: res.versions });
                          }}
                        >
                          <History size={13} /> Versions
                        </button>
                      </div>
                    </div>
                    <h4 style={{ margin: "0.45rem 0 0.2rem" }}>{t.title}</h4>
                    <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginBottom: "0.5rem" }}>
                      By {t.author_display_name}
                    </div>
                    {(t.chapters || []).map((ch) => (
                      <div key={ch.chapter_id} style={{ marginBottom: "0.75rem", paddingTop: "0.45rem", borderTop: "1px solid rgba(255,255,255,0.06)" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.4rem", flexWrap: "wrap" }}>
                          <strong style={{ fontSize: "0.92rem", color: "var(--gold)" }}>
                            {ch.title} (v{ch.version_number}) • <span style={{ color: "var(--text-muted)", fontWeight: 500, fontSize: "0.78rem" }}>{estimateReadTime(ch.content)}</span>
                          </strong>
                          {(isCreator || perms.can_publish_canon || t.is_mine) && (
                            <button className="btn" onClick={() => setEditingChapter({ ...ch, tale_id: t.tale_id })}>Edit</button>
                          )}
                        </div>
                        <p className="tale-reader-body">{ch.content}</p>
                      </div>
                    ))}

                    <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
                      <button
                        className="btn"
                        onClick={async () => {
                          const res = await api.likeTale(selectedWorldId, t.tale_id);
                          notify(res.already_liked ? "Already liked." : `Liked Tale! (+${res.dp_rewarded} DP to author)`);
                          loadSelectedWorld(selectedWorldId);
                        }}
                      >
                        <Heart size={13} /> {t.likes_count}
                      </button>
                      <button
                        className="btn"
                        onClick={async () => {
                          const res = await api.getTaleComments(selectedWorldId, t.tale_id);
                          setCommentsByTale({ ...commentsByTale, [t.tale_id]: res.comments });
                        }}
                      >
                        Comments ({t.comments_count})
                      </button>
                      {(isCreator || perms.can_publish_canon || t.is_mine) && (
                        <button className="btn" onClick={() => setNewChapterTaleId(t.tale_id)}>+ Chapter</button>
                      )}
                    </div>

                    {commentsByTale[t.tale_id] && (
                      <div style={{ marginTop: "0.6rem", paddingTop: "0.5rem", borderTop: "1px solid var(--border-subtle)" }}>
                        {commentsByTale[t.tale_id].map((cm) => (
                          <div key={cm.comment_id} style={{ fontSize: "0.82rem", marginBottom: "0.3rem" }}>
                            <strong>{cm.author_label}:</strong> {cm.body}
                          </div>
                        ))}
                        <div style={{ display: "flex", gap: "0.35rem", marginTop: "0.35rem" }}>
                          <input
                            className="input"
                            style={{ marginTop: 0 }}
                            placeholder="Write comment..."
                            value={commentInput[t.tale_id] || ""}
                            onChange={(e) => setCommentInput({ ...commentInput, [t.tale_id]: e.target.value })}
                          />
                          <button
                            className="btn btn-primary"
                            onClick={async () => {
                              const txt = commentInput[t.tale_id];
                              if (!txt?.trim()) return;
                              await api.addTaleComment(selectedWorldId, t.tale_id, txt);
                              setCommentInput({ ...commentInput, [t.tale_id]: "" });
                              const res = await api.getTaleComments(selectedWorldId, t.tale_id);
                              setCommentsByTale({ ...commentsByTale, [t.tale_id]: res.comments });
                            }}
                          >
                            Post
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <form onSubmit={handlePublishTale} className="card" style={{ background: "var(--bg-elevated)" }}>
                <h4 style={{ marginTop: 0 }}>Write Tale or Contribution</h4>
                <label className="label">Tale Title</label>
                <input className="input" value={taleTitle} onChange={(e) => setTaleTitle(e.target.value)} required />
                <label className="label">Chapter Heading</label>
                <input className="input" value={taleChapter} onChange={(e) => setTaleChapter(e.target.value)} required />
                <label className="label">Narrative Text</label>
                <textarea className="textarea" rows={6} value={taleBody} onChange={(e) => setTaleBody(e.target.value)} required />
                <button className="btn btn-primary" type="submit" style={{ marginTop: "0.85rem" }}>Publish Tale</button>
              </form>
            </div>
          )}

          {/* MEDIA TAB — YouTube-Style Media Theater + 16:9 Grid */}
          {subTab === "MEDIA" && (() => {
            const filteredMedia = media.filter((m) =>
              mediaCategoryFilter === "ALL" || m.category === mediaCategoryFilter || m.media_type === mediaCategoryFilter
            );
            const featuredMedia = filteredMedia.find((m) => m.media_id === selectedMediaId) || filteredMedia[0] || null;
            const upNextMedia = filteredMedia.filter((m) => m.media_id !== featuredMedia?.media_id);

            return (
              <div>
                {/* Category Pills */}
                <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap", marginBottom: "1rem" }}>
                  {[
                    { id: "ALL", label: `All Media (${media.length})` },
                    { id: "MAP", label: "Maps" },
                    { id: "ILLUSTRATION", label: "Illustrations" },
                    { id: "CHARACTER_ART", label: "Character Art" },
                    { id: "LORE_DOCUMENT", label: "Lore Scrolls" },
                    { id: "VIDEO", label: "Videos" }
                  ].map((cat) => (
                    <button
                      key={cat.id}
                      className={`btn btn-pill ${mediaCategoryFilter === cat.id ? "btn-primary" : ""}`}
                      onClick={() => setMediaCategoryFilter(cat.id)}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                {/* YouTube-Style Theater Stage + Up Next */}
                {featuredMedia && (
                  <div className="theater-layout">
                    <div className="card" style={{ background: "var(--bg-elevated)", marginBottom: 0 }}>
                      <div className="media-stage-16x9">
                        {featuredMedia.media_type === "IMAGE" && (
                          <img
                            src={resolveMediaUrl(featuredMedia.file_url) || buildSvgCoverDataUri(featuredMedia.title, world.name, world.primary_concept_name)}
                            alt={featuredMedia.title}
                            width={800}
                            height={450}
                            loading="lazy"
                            decoding="async"
                            style={{ width: "100%", height: "100%", objectFit: "contain" }}
                          />
                        )}
                        {featuredMedia.media_type === "VIDEO" && (
                          <VideoPlayer
                            url={featuredMedia.file_url}
                            title={featuredMedia.title}
                            description={featuredMedia.description}
                            conceptName={world.primary_concept_name}
                            variant="theater"
                          />
                        )}
                        {featuredMedia.media_type === "DOCUMENT" && (
                          <div style={{ padding: "1.5rem", width: "100%", height: "100%", overflowY: "auto", background: "linear-gradient(135deg, rgba(245,196,81,0.08), rgba(10,14,28,0.96))" }}>
                            <span className="badge badge-gold"><FileText size={12} /> Lore Document</span>
                            <h3 style={{ marginTop: "0.6rem" }}>{featuredMedia.title}</h3>
                            <p className="tale-reader-body">{featuredMedia.description}</p>
                          </div>
                        )}
                      </div>

                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.75rem", flexWrap: "wrap", marginTop: "0.85rem" }}>
                        <div>
                          <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", marginBottom: "0.3rem" }}>
                            <span className="badge badge-cyan">{featuredMedia.category}</span>
                            <span className="badge">{featuredMedia.media_type}</span>
                          </div>
                          <h3 style={{ margin: "0.15rem 0" }}>{featuredMedia.title}</h3>
                          <div style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>Uploaded by {featuredMedia.uploader_label}</div>
                        </div>
                        <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                          <button
                            className="btn"
                            onClick={async () => {
                              const res = await api.likeMedia(selectedWorldId, featuredMedia.media_id);
                              notify(res.already_liked ? "Already appreciated." : `Liked media! (+${res.dp_rewarded ?? 0.1} DP)`);
                              loadSelectedWorld(selectedWorldId);
                            }}
                          >
                            <Heart size={14} color="var(--rose)" /> {featuredMedia.likes_count}
                          </button>
                          <button
                            className="btn"
                            onClick={async () => {
                              const res = await api.getMediaComments(selectedWorldId, featuredMedia.media_id);
                              setMediaComments({ ...mediaComments, [featuredMedia.media_id]: res.comments });
                            }}
                          >
                            Comments ({featuredMedia.comments_count})
                          </button>
                          {featuredMedia.allow_download && (
                            <a className="btn" href={resolveMediaUrl(featuredMedia.file_url)} download={featuredMedia.title} target="_blank" rel="noreferrer">
                              <Download size={14} /> Save
                            </a>
                          )}
                        </div>
                      </div>

                      {featuredMedia.description && (
                        <p style={{ fontSize: "0.88rem", color: "#cbd5e1", marginTop: "0.6rem" }}>{featuredMedia.description}</p>
                      )}

                      {mediaComments[featuredMedia.media_id] && (
                        <div style={{ marginTop: "0.75rem", paddingTop: "0.7rem", borderTop: "1px solid var(--border-subtle)" }}>
                          {mediaComments[featuredMedia.media_id].map((cm) => (
                            <div key={cm.comment_id} style={{ fontSize: "0.84rem", marginBottom: "0.3rem" }}>
                              <strong style={{ color: "var(--gold)" }}>{cm.author_label}:</strong> {cm.body}
                            </div>
                          ))}
                          <div style={{ display: "flex", gap: "0.35rem", marginTop: "0.45rem" }}>
                            <input
                              className="input"
                              style={{ marginTop: 0 }}
                              placeholder="Comment on this artifact..."
                              value={mediaCommentInput[featuredMedia.media_id] || ""}
                              onChange={(e) => setMediaCommentInput({ ...mediaCommentInput, [featuredMedia.media_id]: e.target.value })}
                            />
                            <button
                              className="btn btn-primary"
                              onClick={async () => {
                                const txt = mediaCommentInput[featuredMedia.media_id];
                                if (!txt?.trim()) return;
                                await api.addMediaComment(selectedWorldId, featuredMedia.media_id, txt);
                                setMediaCommentInput({ ...mediaCommentInput, [featuredMedia.media_id]: "" });
                                const res = await api.getMediaComments(selectedWorldId, featuredMedia.media_id);
                                setMediaComments({ ...mediaComments, [featuredMedia.media_id]: res.comments });
                              }}
                            >
                              Post
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Up Next Queue */}
                    <div className="card" style={{ background: "var(--bg-elevated)", marginBottom: 0 }}>
                      <h4 style={{ marginTop: 0 }}>Up Next in {world.name}</h4>
                      {upNextMedia.length === 0 ? (
                        <p style={{ fontSize: "0.84rem", color: "var(--text-muted)" }}>No other media items in this filter.</p>
                      ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                          {upNextMedia.map((m) => (
                            <button
                              key={m.media_id}
                              className="btn"
                              style={{ justifyContent: "flex-start", padding: "0.5rem", textAlign: "left", width: "100%" }}
                              onClick={() => setSelectedMediaId(m.media_id)}
                            >
                              <Play size={14} color="var(--gold)" />
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{ fontWeight: 700, fontSize: "0.84rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{m.title}</div>
                                <div style={{ fontSize: "0.74rem", color: "var(--text-muted)" }}>{m.media_type} • {m.uploader_label}</div>
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* 16:9 Thumbnail Grid + Upload Form */}
                <div className="grid-2" style={{ alignItems: "start" }}>
                  <div className="media-grid">
                    {filteredMedia.map((m) => {
                      const resolvedUrl = resolveMediaUrl(m.file_url);
                      const isDirectVid = m.media_type === "VIDEO" && resolvedUrl && !resolvedUrl.startsWith("cosmic-reel://") && !/youtube\.com|youtu\.be/i.test(resolvedUrl);
                      const thumb = m.media_type === "IMAGE" && resolvedUrl
                        ? resolvedUrl
                        : buildSvgCoverDataUri(m.title, `${m.media_type} • ${m.category}`, world.primary_concept_name);
                      return (
                        <div
                          key={m.media_id}
                          className="card card-interactive media-thumb-card"
                          style={{ borderColor: featuredMedia?.media_id === m.media_id ? "var(--gold)" : undefined }}
                          onClick={() => setSelectedMediaId(m.media_id)}
                        >
                          <div className="media-thumb-box">
                            {isDirectVid ? (
                              <video src={resolvedUrl} muted preload="none" playsInline style={{ width: "100%", height: "100%", objectFit: "contain", background: "#000" }} />
                            ) : (
                              <img src={thumb} alt={m.title} loading="lazy" decoding="async" style={{ width: "100%", height: "100%", objectFit: "contain", background: "#000" }} />
                            )}
                            <span className="badge badge-gold" style={{ position: "absolute", top: 8, left: 8 }}>{m.media_type}</span>
                          </div>
                          <div style={{ padding: "0.75rem" }}>
                            <strong style={{ fontSize: "0.9rem" }}>{m.title}</strong>
                            <div style={{ fontSize: "0.76rem", color: "var(--text-muted)", marginTop: "0.2rem" }}>
                              {m.uploader_label} • ❤️ {m.likes_count}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <form onSubmit={handleAddMedia} className="card" style={{ background: "var(--bg-elevated)" }}>
                    <h4 style={{ marginTop: 0 }}>Upload World Media (Video / Art / Scroll)</h4>
                    <MediaUploadPicker
                      accept="video/*,image/*,.pdf"
                      label="Choose Local Video, Image, or PDF"
                      valueUrl={mediaUrl}
                      mediaType={mediaType}
                      onUploaded={({ file_url, media_type, file_size_bytes, titleSuggestion }) => {
                        setMediaUrl(file_url);
                        setMediaType(media_type);
                        setMediaFileSize(file_size_bytes);
                        if (!mediaTitle.trim() && titleSuggestion) setMediaTitle(titleSuggestion);
                      }}
                      onUrlChange={(val) => setMediaUrl(val)}
                      notify={notify}
                    />
                    <label className="label">Media Title</label>
                    <input className="input" value={mediaTitle} onChange={(e) => setMediaTitle(e.target.value)} required />
                    <label className="label">Type</label>
                    <select className="select" value={mediaType} onChange={(e) => setMediaType(e.target.value)}>
                      <option value="VIDEO">VIDEO</option>
                      <option value="IMAGE">IMAGE</option>
                      <option value="DOCUMENT">DOCUMENT</option>
                    </select>
                    <label className="label">Category</label>
                    <select className="select" value={mediaCategory} onChange={(e) => setMediaCategory(e.target.value)}>
                      <option value="MAP">Map</option>
                      <option value="CHARACTER_ART">Character Design</option>
                      <option value="ILLUSTRATION">Illustration</option>
                      <option value="LORE_DOCUMENT">Historical Document</option>
                    </select>
                    <label className="label">Description / Lore Text</label>
                    <textarea className="textarea" rows={2} value={mediaDesc} onChange={(e) => setMediaDesc(e.target.value)} />
                    <button className="btn btn-primary" type="submit" style={{ marginTop: "0.85rem" }}>Add Media to World</button>
                  </form>
                </div>
              </div>
            );
          })()}

          {/* CONVO TAB */}
          {subTab === "CONVO" && (
            <div>
              <div style={{ display: "flex", gap: "0.4rem", marginBottom: "0.75rem", flexWrap: "wrap" }}>
                {convo.channels.map((ch) => (
                  <button
                    key={ch.channel_id}
                    className={`btn ${activeChannelId === ch.channel_id ? "btn-primary" : ""}`}
                    onClick={() => setActiveChannelId(ch.channel_id)}
                  >
                    #{ch.name}
                  </button>
                ))}
              </div>
              <div style={{ maxHeight: 300, overflowY: "auto", marginBottom: "0.85rem" }}>
                {convo.messages
                  .filter((m) => !activeChannelId || m.channel_id === activeChannelId)
                  .map((c) => (
                    <div key={c.message_id} className="card" style={{ background: "var(--bg-elevated)", padding: "0.75rem" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.8rem", flexWrap: "wrap", gap: "0.4rem" }}>
                        <span><strong>{c.sender_display_name}</strong> <span className="badge">{c.sender_role_badge}</span></span>
                        {c.is_idea_proposal && <span className="badge badge-gold">STORY IDEA ({c.idea_status})</span>}
                      </div>
                      <p style={{ margin: "0.4rem 0 0", fontSize: "0.9rem" }}>{c.body}</p>
                      {c.is_idea_proposal && canModerate && c.idea_status === "PROPOSED" && (
                        <div style={{ display: "flex", gap: "0.35rem", marginTop: "0.5rem", flexWrap: "wrap" }}>
                          <button className="btn btn-primary" onClick={async () => { await api.reviewConvoIdea(selectedWorldId, c.message_id, { idea_status: "CONVERTED_TO_TALE" }); notify("Converted idea into Tale Contribution!"); loadSelectedWorld(selectedWorldId); }}>Convert to Tale</button>
                          <button className="btn" onClick={async () => { await api.reviewConvoIdea(selectedWorldId, c.message_id, { idea_status: "APPROVED" }); loadSelectedWorld(selectedWorldId); }}>Approve</button>
                          <button className="btn" onClick={async () => { await api.reviewConvoIdea(selectedWorldId, c.message_id, { idea_status: "REVISION_REQUESTED" }); loadSelectedWorld(selectedWorldId); }}>Request Revision</button>
                          <button className="btn" onClick={async () => { await api.reviewConvoIdea(selectedWorldId, c.message_id, { idea_status: "REJECTED" }); loadSelectedWorld(selectedWorldId); }}>Reject</button>
                        </div>
                      )}
                    </div>
                  ))}
              </div>
              <form onSubmit={handleSendConvo} style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                <input className="input" style={{ flex: 1, marginTop: 0 }} value={convoBody} onChange={(e) => setConvoBody(e.target.value)} placeholder="Speak as your Avatar or propose a Story Idea..." />
                <label style={{ display: "flex", alignItems: "center", gap: "0.35rem", fontSize: "0.85rem" }}>
                  <input type="checkbox" checked={convoIsIdea} onChange={(e) => setConvoIsIdea(e.target.checked)} />
                  Story Idea
                </label>
                <button className="btn btn-primary" type="submit">Send</button>
              </form>
            </div>
          )}

          {/* AVATARS & ENTRY TAB */}
          {subTab === "AVATARS" && (
            <div className="grid-2">
              <div>
                <h4>Approved Avatars ({worldDetail.members.length})</h4>
                {worldDetail.members.map((m) => (
                  <div key={m.avatar_id} className="card" style={{ background: "var(--bg-elevated)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.4rem" }}>
                      <div>
                        <strong>{m.avatar_name}</strong> <span className="badge badge-cyan">{m.role_name}</span>
                        <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: "0.2rem" }}>
                          {m.is_identity_revealed && m.revealed_god ? (
                            <span style={{ color: "var(--gold)" }}>True God Revealed: {m.revealed_god.godname}</span>
                          ) : (
                            <span><Lock size={12} /> Anonymous God Identity</span>
                          )}
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap" }}>
                        {m.is_mine && !m.is_identity_revealed && (
                          <button
                            className="btn"
                            onClick={async () => {
                              if (window.confirm("Confirm Rite of Disclosure? Your true Godname will become permanently visible on this Avatar.")) {
                                const res = await api.revealAvatar(m.avatar_id);
                                notify(res.message);
                                loadSelectedWorld(selectedWorldId);
                              }
                            }}
                          >
                            Reveal My Godname
                          </button>
                        )}
                        <button
                          className="btn"
                          onClick={async () => {
                            const res = await api.getAvatarHistory(m.avatar_id);
                            setAvatarHistoryModal({ name: m.avatar_name, history: res.history });
                          }}
                        >
                          History
                        </button>
                      </div>
                    </div>
                    <p style={{ fontSize: "0.85rem", margin: "0.4rem 0" }}>{m.character_bio}</p>
                    {(isCreator || perms.can_promote_roles) && (
                      <div style={{ display: "flex", gap: "0.4rem", marginTop: "0.4rem", alignItems: "center" }}>
                        <select
                          className="select"
                          style={{ width: 170, marginTop: 0 }}
                          defaultValue=""
                          onChange={async (e) => {
                            if (!e.target.value) return;
                            await api.promoteMember(selectedWorldId, m.avatar_id, e.target.value);
                            notify("Avatar role updated.");
                            loadSelectedWorld(selectedWorldId);
                          }}
                        >
                          <option value="" disabled>Change Role…</option>
                          {worldDetail.roles.map((r) => (
                            <option key={r.role_id} value={r.role_id}>{r.name}</option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                ))}

                {(isCreator || perms.can_review_entry) && worldDetail.pending_requests.length > 0 && (
                  <div style={{ marginTop: "1rem" }}>
                    <h4>Pending Entry Requests</h4>
                    {worldDetail.pending_requests.map((r) => (
                      <div key={r.request_id} className="card" style={{ borderColor: "var(--gold)" }}>
                        <strong>{r.avatar_name}</strong> ({r.concept_name || "Traveler"})
                        <p style={{ fontSize: "0.85rem", margin: "0.3rem 0" }}>"{r.application_message}"</p>
                        <div style={{ display: "flex", gap: "0.5rem" }}>
                          <button
                            className="btn btn-primary"
                            onClick={async () => {
                              await api.reviewEntryRequest(selectedWorldId, r.request_id, { decision: "APPROVED" });
                              notify(`Approved ${r.avatar_name}!`);
                              loadSelectedWorld(selectedWorldId);
                            }}
                          >
                            <CheckCircle size={14} /> Approve
                          </button>
                          <button
                            className="btn"
                            onClick={async () => {
                              await api.reviewEntryRequest(selectedWorldId, r.request_id, { decision: "REJECTED" });
                              notify("Entry request rejected.");
                              loadSelectedWorld(selectedWorldId);
                            }}
                          >
                            <XCircle size={14} /> Reject
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <form onSubmit={handleCreateAvatar} className="card" style={{ background: "var(--bg-elevated)" }}>
                <h4 style={{ marginTop: 0 }}>Create World-Specific Avatar & Request Entry</h4>
                {worldDetail.my_entry_request && (
                  <p className="badge badge-gold">
                    Your Avatar "{worldDetail.my_entry_request.avatar_name}" status: {worldDetail.my_entry_request.status}
                  </p>
                )}
                <label className="label">Avatar Name</label>
                <input className="input" value={avatarName} onChange={(e) => setAvatarName(e.target.value)} placeholder="e.g. Kaelen of Boreal Gate" required />
                <label className="label">Character Bio</label>
                <textarea className="textarea" rows={3} value={avatarBio} onChange={(e) => setAvatarBio(e.target.value)} />
                <label className="label">Entry Request Message</label>
                <input className="input" value={avatarMsg} onChange={(e) => setAvatarMsg(e.target.value)} placeholder="Why do you seek entry?" />
                <button className="btn btn-primary" type="submit" style={{ marginTop: "0.9rem" }}>Submit Entry Request</button>
              </form>
            </div>
          )}

          {/* RULES & ROLES TAB */}
          {subTab === "RULES" && (
            <div className="grid-2">
              <div>
                <h4>World Laws & Rules</h4>
                {worldDetail.rules.map((r) => (
                  <div key={r.rule_id} className="card" style={{ background: "var(--bg-elevated)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <strong>{r.rule_order}. {r.title}</strong>
                      {(isCreator || perms.can_edit_rules) && (
                        <button className="btn" onClick={async () => { await api.deleteWorldRule(selectedWorldId, r.rule_id); loadSelectedWorld(selectedWorldId); }}>Remove</button>
                      )}
                    </div>
                    <p style={{ fontSize: "0.85rem", margin: "0.35rem 0 0" }}>{r.body}</p>
                  </div>
                ))}
                {(isCreator || perms.can_edit_rules) && (
                  <div className="card" style={{ background: "var(--bg-elevated)" }}>
                    <h4 style={{ marginTop: 0 }}>Add Rule</h4>
                    <input className="input" placeholder="Rule title" value={ruleTitle} onChange={(e) => setRuleTitle(e.target.value)} />
                    <textarea className="textarea" rows={2} placeholder="Rule details" value={ruleBody} onChange={(e) => setRuleBody(e.target.value)} />
                    <button
                      className="btn btn-primary"
                      style={{ marginTop: "0.6rem" }}
                      onClick={async () => {
                        await api.addWorldRule(selectedWorldId, { title: ruleTitle, body: ruleBody });
                        setRuleTitle("");
                        setRuleBody("");
                        loadSelectedWorld(selectedWorldId);
                      }}
                    >
                      Add Rule
                    </button>
                  </div>
                )}
              </div>

              <div>
                <h4>Role Hierarchy & Permissions</h4>
                {worldDetail.roles.map((r) => (
                  <div key={r.role_id} className="card" style={{ background: "var(--bg-elevated)" }}>
                    <strong>Rank {r.rank_order}: {r.name}</strong> {r.is_default && <span className="badge badge-gold">Default</span>}
                    <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: "0.3rem" }}>
                      Canon: {r.can_publish_canon ? "Yes" : "No"} • Review Entry: {r.can_review_entry ? "Yes" : "No"} • Promote: {r.can_promote_roles ? "Yes" : "No"}
                    </div>
                  </div>
                ))}
                {isCreator && (
                  <div className="card" style={{ background: "var(--bg-elevated)" }}>
                    <h4 style={{ marginTop: 0 }}>Create Custom Role</h4>
                    <input className="input" placeholder="Role name (e.g. Bishop, Knight)" value={roleName} onChange={(e) => setRoleName(e.target.value)} />
                    <label className="label">Rank Order</label>
                    <input className="input" type="number" min={1} value={roleRank} onChange={(e) => setRoleRank(Number(e.target.value))} />
                    <div style={{ display: "flex", gap: "0.8rem", flexWrap: "wrap", marginTop: "0.6rem", fontSize: "0.84rem" }}>
                      <label><input type="checkbox" checked={roleCanCanon} onChange={(e) => setRoleCanCanon(e.target.checked)} /> Publish Canon</label>
                      <label><input type="checkbox" checked={roleCanReview} onChange={(e) => setRoleCanReview(e.target.checked)} /> Review Entry</label>
                      <label><input type="checkbox" checked={roleCanPromote} onChange={(e) => setRoleCanPromote(e.target.checked)} /> Promote Roles</label>
                    </div>
                    <button
                      className="btn btn-primary"
                      style={{ marginTop: "0.75rem" }}
                      onClick={async () => {
                        await api.createWorldRole(selectedWorldId, {
                          name: roleName,
                          rank_order: roleRank,
                          is_moderator: roleCanCanon || roleCanReview || roleCanPromote,
                          can_publish_canon: roleCanCanon,
                          can_review_entry: roleCanReview,
                          can_promote_roles: roleCanPromote
                        });
                        setRoleName("");
                        loadSelectedWorld(selectedWorldId);
                      }}
                    >
                      Add Role
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* FORGE NEW WORLD */}
      <form onSubmit={handleCreateWorld} className="card">
        <h3 style={{ marginTop: 0 }}><Plus size={18} /> Forge a New World</h3>
        <p style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
          Policy (OD-01 / OD-02): {od01.free_first_world ? "First World is free; additional Worlds" : "Worlds"} require {od01.min_angels} Angels {od02.operator} {od01.min_dp} DP.
        </p>
        <div className="grid-2">
          <div>
            <label className="label">World Name</label>
            <input className="input" value={newWorldName} onChange={(e) => setNewWorldName(e.target.value)} required />
            <label className="label">Template</label>
            <select className="select" value={newWorldTemplate} onChange={(e) => setNewWorldTemplate(e.target.value)}>
              <option value="KINGDOM">Kingdom</option>
              <option value="ACADEMY">Academy</option>
              <option value="SCIFI">Sci-Fi</option>
              <option value="MYTHOLOGY">Mythology</option>
              <option value="DARK_FANTASY">Dark Fantasy</option>
              <option value="MODERN">Modern World</option>
            </select>
            <label className="label">Governing Concept</label>
            <select className="select" value={newWorldConceptId} onChange={(e) => setNewWorldConceptId(e.target.value)}>
              {concepts.map((c) => <option key={c.concept_id} value={c.concept_id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Tagline</label>
            <input className="input" value={newWorldTagline} onChange={(e) => setNewWorldTagline(e.target.value)} />
            <label className="label">Main Scenario</label>
            <textarea className="textarea" rows={5} value={newWorldScenario} onChange={(e) => setNewWorldScenario(e.target.value)} required />
          </div>
        </div>
        <button className="btn btn-primary" type="submit" style={{ marginTop: "0.9rem" }}>Create & Publish World</button>
      </form>

      {/* MODALS */}
      {editingChapter && (
        <div className="modal-backdrop" onClick={() => setEditingChapter(null)}>
          <form className="card modal-card" onClick={(e) => e.stopPropagation()} onSubmit={handleSaveChapterEdit}>
            <h3 style={{ marginTop: 0 }}>Edit Chapter (Saves New Version)</h3>
            <input className="input" value={editingChapter.title} onChange={(e) => setEditingChapter({ ...editingChapter, title: e.target.value })} required />
            <textarea className="textarea" rows={6} value={editingChapter.content} onChange={(e) => setEditingChapter({ ...editingChapter, content: e.target.value })} required />
            <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.75rem" }}>
              <button className="btn btn-primary" type="submit">Save Version</button>
              <button className="btn" type="button" onClick={() => setEditingChapter(null)}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      {newChapterTaleId && (
        <div className="modal-backdrop" onClick={() => setNewChapterTaleId(null)}>
          <form className="card modal-card" onClick={(e) => e.stopPropagation()} onSubmit={handleAddChapter}>
            <h3 style={{ marginTop: 0 }}>Add New Chapter</h3>
            <input className="input" placeholder="Chapter Title" value={newChapterTitle} onChange={(e) => setNewChapterTitle(e.target.value)} required />
            <textarea className="textarea" rows={6} placeholder="Chapter content..." value={newChapterBody} onChange={(e) => setNewChapterBody(e.target.value)} required />
            <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.75rem" }}>
              <button className="btn btn-primary" type="submit">Append Chapter</button>
              <button className="btn" type="button" onClick={() => setNewChapterTaleId(null)}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      {versionsModal && (
        <div className="modal-backdrop" onClick={() => setVersionsModal(null)}>
          <div className="card modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Revision History: {versionsModal.title}</h3>
            {versionsModal.versions.map((v) => (
              <div key={v.version_id} style={{ padding: "0.5rem 0", borderBottom: "1px solid var(--border-subtle)" }}>
                <strong>v{v.version_number}: {v.title}</strong> ({v.canon_status})
                <p style={{ fontSize: "0.84rem", color: "var(--text-muted)", margin: "0.25rem 0" }}>{v.content}</p>
              </div>
            ))}
            <button className="btn" style={{ marginTop: "0.75rem" }} onClick={() => setVersionsModal(null)}>Close</button>
          </div>
        </div>
      )}

      {avatarHistoryModal && (
        <div className="modal-backdrop" onClick={() => setAvatarHistoryModal(null)}>
          <div className="card modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Avatar History: {avatarHistoryModal.name}</h3>
            {avatarHistoryModal.history.map((h) => (
              <div key={h.history_id} style={{ padding: "0.45rem 0", borderBottom: "1px solid var(--border-subtle)", fontSize: "0.85rem" }}>
                <strong>{h.event_type}</strong> — {h.summary}
              </div>
            ))}
            <button className="btn" style={{ marginTop: "0.75rem" }} onClick={() => setAvatarHistoryModal(null)}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
