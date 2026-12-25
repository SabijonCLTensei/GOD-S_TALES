import React, { useState } from "react";
import { Bookmark, ExternalLink, Image as ImageIcon, X } from "lucide-react";
import { api, resolveMediaUrl } from "../api";
import MediaUploadPicker from "./MediaUploadPicker";
import DeveloperServerCard from "./DeveloperServerCard";
import { getAuraBannerStyle, getConceptGradient, getInitials } from "../utils/cosmicArt";

export default function DomainView({
  dashboard,
  bookmarks = [],
  instagramMode = false,
  onToggleInstagramMode = null,
  onRefresh,
  onOpenWorld,
  onOpenGames,
  notify
}) {
  const god = dashboard.god;
  const policies = dashboard.policies || {};
  const renamePolicy = policies["OD-05_DOMAIN_RENAME"] || { free_edits: 1, dp_cost: 500, alt_angel_threshold: 50 };
  const isFreeRename = god.domain_rename_count < (renamePolicy.free_edits ?? 1);

  const [newDomainName, setNewDomainName] = useState("");
  const [editBio, setEditBio] = useState(god.bio || "");
  const [avatarUrl, setAvatarUrl] = useState(god.avatar_url || "");
  const [coverUrl, setCoverUrl] = useState(god.cover_url || "");
  const [auraTheme, setAuraTheme] = useState(god.aura_theme || "CELESTIAL_GOLD");
  const [profileVis, setProfileVis] = useState(god.profile_visibility || "PUBLIC");
  const [conceptVis, setConceptVis] = useState(god.concept_visibility || "PUBLIC");
  const [worldVis, setWorldVis] = useState(god.world_visibility || "PUBLIC");
  const [followerVis, setFollowerVis] = useState(god.follower_visibility || "PUBLIC");
  const [allowPm, setAllowPm] = useState(god.allow_pm_from || "EVERYONE");
  const [videoVis, setVideoVis] = useState(god.video_visibility || "PUBLIC");
  const [likedVis, setLikedVis] = useState(god.liked_visibility || "PRIVATE");
  const [echoVis, setEchoVis] = useState(god.echo_visibility || "PUBLIC");
  const [followingVis, setFollowingVis] = useState(god.following_visibility || "PUBLIC");
  const [commentVis, setCommentVis] = useState(god.comment_visibility || "PUBLIC");
  const [activityVis, setActivityVis] = useState(god.activity_visibility || "PRIVATE");
  const [invAvatarName, setInvAvatarName] = useState("");
  const [previewBookmark, setPreviewBookmark] = useState(null);

  const handleRename = async () => {
    if (!newDomainName.trim()) return;
    try {
      const res = await api.renameDomain({ new_domain_name: newDomainName.trim() });
      setNewDomainName("");
      notify(res.message);
      await onRefresh();
    } catch (err) {
      notify(err.message);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    try {
      await api.updateProfile({
        bio: editBio,
        avatar_url: avatarUrl.trim(),
        cover_url: coverUrl.trim(),
        aura_theme: auraTheme,
        profile_visibility: profileVis,
        concept_visibility: conceptVis,
        world_visibility: worldVis,
        follower_visibility: followerVis,
        allow_pm_from: allowPm,
        video_visibility: videoVis,
        liked_visibility: likedVis,
        echo_visibility: echoVis,
        following_visibility: followingVis,
        comment_visibility: commentVis,
        activity_visibility: activityVis
      });
      notify("Domain profile, visuals & privacy settings saved.");
      await onRefresh();
    } catch (err) {
      notify(err.message);
    }
  };

  const handleInvitation = async (inv, decision) => {
    try {
      const res = await api.respondInvitation(inv.world_id, inv.invitation_id, {
        decision,
        avatar_name: decision === "ACCEPTED" ? invAvatarName.trim() : undefined
      });
      setInvAvatarName("");
      notify(decision === "ACCEPTED" ? `Entered ${inv.world_name} as ${res.avatar?.avatar_name}!` : "Invitation declined.");
      await onRefresh();
    } catch (err) {
      notify(err.message);
    }
  };

  const handleOpenBookmark = async (bm) => {
    if (bm.target_type === "GAME") {
      if (onOpenGames) onOpenGames();
      return;
    }
    if (bm.target_type === "TALE" || bm.target_type === "MEDIA") {
      try {
        const fyp = await api.getFyp();
        const tale = (fyp.recent_tales || []).find((t) => t.tale_id === bm.target_id);
        const media = (fyp.recent_media || []).find((m) => m.media_id === bm.target_id);
        const worldId = tale?.world_id || media?.world_id;
        if (worldId && onOpenWorld) {
          onOpenWorld(worldId);
          return;
        }
      } catch (_) {}
    }
    if (bm.target_type === "HEAVENLY_POST") {
      try {
        const fyp = await api.getFyp();
        const post = (fyp.heavenly_posts || []).find((p) => p.post_id === bm.target_id);
        if (post) {
          setPreviewBookmark({ ...bm, post });
          return;
        }
      } catch (_) {}
    }
    setPreviewBookmark(bm);
  };

  const primaryConcept = (dashboard.concepts || []).find((c) => c.association_role === "PRIMARY");
  const resolvedAvatar = resolveMediaUrl(god.avatar_url);
  const resolvedCover = resolveMediaUrl(god.cover_url);

  return (
    <div>
      <div className="card" style={{ ...getAuraBannerStyle(god.aura_theme), borderColor: "rgba(245,196,81,0.45)" }}>
        {resolvedCover && <img src={resolvedCover} alt="Domain Cover" className="domain-cover-banner" />}
        <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "1rem", alignItems: "center" }}>
          <div style={{ display: "flex", gap: "0.9rem", alignItems: "center" }}>
            <div className="avatar-orb" style={{ width: 66, height: 66, fontSize: "1.3rem", background: getConceptGradient(primaryConcept?.name).background, border: "2px solid var(--gold)" }}>
              {resolvedAvatar ? <img src={resolvedAvatar} alt={god.godname} className="avatar-img" /> : getInitials(god.godname)}
            </div>
            <div>
              <span className="badge badge-gold">DOMAIN: {god.domain_name}</span>{" "}
              <span className="badge">{god.aura_theme}</span>
              <h1 style={{ margin: "0.35rem 0 0.2rem" }}>{god.godname}</h1>
              <p style={{ color: "#cbd5e1", margin: 0 }}>{god.bio}</p>
            </div>
          </div>
          <div style={{ display: "flex", gap: "0.5rem", alignItems: "flex-start" }}>
            <input
              className="input"
              style={{ width: 210, marginTop: 0 }}
              placeholder="Rename Domain..."
              value={newDomainName}
              onChange={(e) => setNewDomainName(e.target.value)}
            />
            <button className="btn" onClick={handleRename}>
              Rename ({isFreeRename ? "Free" : `${renamePolicy.dp_cost} DP / ${renamePolicy.alt_angel_threshold} Angels`})
            </button>
          </div>
        </div>

        <div className="grid-4" style={{ marginTop: "1.25rem" }}>
          <div className="card" style={{ marginBottom: 0 }}>
            <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>PRIMARY CONCEPT</div>
            <div style={{ fontSize: "1.25rem", fontWeight: 800, color: "var(--cyan)" }}>{primaryConcept?.name || "None"}</div>
          </div>
          <div className="card" style={{ marginBottom: 0 }}>
            <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>DIVINE POWER</div>
            <div style={{ fontSize: "1.25rem", fontWeight: 800, color: "var(--gold)" }}>{Number(god.dp_balance).toFixed(1)} DP</div>
          </div>
          <div className="card" style={{ marginBottom: 0 }}>
            <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>ANGELS (FOLLOWERS)</div>
            <div style={{ fontSize: "1.25rem", fontWeight: 800 }}>{dashboard.stats?.angel_count ?? 0}</div>
          </div>
          <div className="card" style={{ marginBottom: 0 }}>
            <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>NEIGHBORS (FRIENDS)</div>
            <div style={{ fontSize: "1.25rem", fontWeight: 800 }}>{dashboard.stats?.neighbor_count ?? 0}</div>
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Concept Hierarchy</h3>
          <p style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
            Owned concepts plus sub-concepts automatically contributed when Angels follow you (ownership remains with each Angel).
          </p>
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            {(dashboard.concepts || []).map((c) => (
              <span key={`${c.concept_id}-${c.association_role}`} className="badge badge-gold">
                {c.name} ({c.association_role})
              </span>
            ))}
            {(dashboard.angel_contributed_concepts || []).map((ac) => (
              <span key={ac.angel_concept_id} className="badge badge-cyan">
                {ac.concept_name} ← via Angel {ac.angel_godname}
              </span>
            ))}
          </div>

          {(dashboard.domain_history || []).length > 0 && (
            <div style={{ marginTop: "1.25rem" }}>
              <h4 style={{ marginBottom: "0.4rem" }}>Domain Name History</h4>
              {dashboard.domain_history.map((h) => (
                <div key={h.history_id} style={{ fontSize: "0.82rem", color: "var(--text-muted)", padding: "0.25rem 0" }}>
                  {h.old_domain_name} → <strong>{h.new_domain_name}</strong> ({Number(h.dp_cost) > 0 ? `${h.dp_cost} DP` : "Free / Threshold"})
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>My Worlds & My Avatars</h3>
          {(dashboard.my_worlds || []).length === 0 && (dashboard.my_avatars || []).length === 0 && (
            <p style={{ color: "var(--text-muted)" }}>You haven't created a World or Avatar yet.</p>
          )}
          {(dashboard.my_worlds || []).map((w) => (
            <div key={w.world_id} style={{ padding: "0.55rem 0", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <strong>{w.name}</strong> <span className="badge badge-emerald">{w.status}</span>
                <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>Creator • {w.member_count} Avatars</div>
              </div>
              <button className="btn" onClick={() => onOpenWorld(w.world_id)}>Open</button>
            </div>
          ))}
          {(dashboard.my_avatars || []).map((a) => (
            <div key={a.avatar_id} style={{ padding: "0.55rem 0", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <strong>{a.avatar_name}</strong> in <em>{a.world_name}</em>
                <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                  Role: {a.role_name || "Pending Approval"} • {a.is_identity_revealed ? "Identity Revealed" : "Anonymous"}
                </div>
              </div>
              <button className="btn" onClick={() => onOpenWorld(a.world_id)}>Enter</button>
            </div>
          ))}
        </div>
      </div>

      {(dashboard.pending_invitations || []).length > 0 && (
        <div className="card" style={{ borderColor: "var(--cyan)" }}>
          <h3 style={{ marginTop: 0 }}>Pending World Invitations</h3>
          <input
            className="input"
            style={{ maxWidth: 320, marginBottom: "0.75rem" }}
            placeholder="Avatar name to accept with..."
            value={invAvatarName}
            onChange={(e) => setInvAvatarName(e.target.value)}
          />
          {dashboard.pending_invitations.map((inv) => (
            <div key={inv.invitation_id} style={{ padding: "0.6rem 0", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
              <div>
                <strong>{inv.world_name}</strong> (Invited by {inv.inviter_godname})
                <div style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>{inv.message}</div>
              </div>
              <div style={{ display: "flex", gap: "0.4rem" }}>
                <button className="btn btn-primary" onClick={() => handleInvitation(inv, "ACCEPTED")}>Accept</button>
                <button className="btn" onClick={() => handleInvitation(inv, "DECLINED")}>Decline</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* COSMIC VAULT (BOOKMARKS) */}
      <div className="card">
        <h3 style={{ marginTop: 0 }}><Bookmark size={16} color="var(--gold)" /> Cosmic Vault — Saved Lore & Videos ({bookmarks.length})</h3>
        {bookmarks.length === 0 ? (
          <p style={{ color: "var(--text-muted)", margin: 0 }}>Use the Save button on any feed post or Short to bookmark it here.</p>
        ) : (
          <div className="grid-2">
            {bookmarks.map((bm) => (
              <div key={bm.bookmark_id} className="card" style={{ background: "var(--bg-elevated)", marginBottom: 0, display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
                <div style={{ cursor: "pointer", flex: 1 }} onClick={() => handleOpenBookmark(bm)}>
                  <span className="badge badge-cyan">{bm.target_type}</span>
                  <div style={{ fontWeight: 700, marginTop: "0.25rem", color: "var(--gold)" }}>{bm.title}</div>
                  <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>{bm.subtitle}</div>
                </div>
                <div style={{ display: "flex", gap: "0.35rem" }}>
                  <button className="btn btn-primary" onClick={() => handleOpenBookmark(bm)} title="Open saved item">
                    <ExternalLink size={14} /> Open
                  </button>
                  <button
                    className="btn"
                    onClick={async () => {
                      await api.toggleBookmark({ target_type: bm.target_type, target_id: bm.target_id });
                      await onRefresh();
                    }}
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* DISPLAY MODE SETTINGS */}
      {onToggleInstagramMode && (
        <div className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem" }}>
          <div>
            <h3 style={{ margin: "0 0 0.2rem" }}>Instagram-Style Mode (Gram View)</h3>
            <div style={{ fontSize: "0.84rem", color: "var(--text-muted)" }}>
              Toggle ON for 24h Stories, 4:5 carousel feed, 3-column Explore grid, and Instagram layout across GOD'S TALES.
            </div>
          </div>
          <button
            type="button"
            className={`btn btn-pill ${instagramMode ? "btn-primary" : ""}`}
            onClick={onToggleInstagramMode}
            style={{ minWidth: 88, fontWeight: 700 }}
          >
            {instagramMode ? "ON" : "OFF"}
          </button>
        </div>
      )}

      {/* DEVELOPER SERVER LINK SETTINGS */}
      <DeveloperServerCard
        notify={notify}
        onApplied={(_url, ok) => {
          if (ok && onRefresh) {
            Promise.resolve(onRefresh()).catch(() => {});
          }
        }}
      />

      {/* PRIVACY, AVATAR & COVER SETTINGS */}
      <form onSubmit={handleSaveProfile} className="card">
        <h3 style={{ marginTop: 0 }}><ImageIcon size={17} color="var(--gold)" /> Domain Avatar, Cover & Privacy Controls</h3>
        <div className="grid-2" style={{ gap: "0.85rem", marginBottom: "0.75rem" }}>
          <MediaUploadPicker
            accept="image/*"
            label="Upload God Avatar Portrait"
            valueUrl={avatarUrl}
            mediaType="IMAGE"
            onUploaded={({ file_url }) => setAvatarUrl(file_url)}
            onUrlChange={setAvatarUrl}
            notify={notify}
          />
          <MediaUploadPicker
            accept="image/*"
            label="Upload Domain Cover Banner"
            valueUrl={coverUrl}
            mediaType="IMAGE"
            onUploaded={({ file_url }) => setCoverUrl(file_url)}
            onUrlChange={setCoverUrl}
            notify={notify}
          />
        </div>

        <label className="label">God Bio</label>
        <textarea className="textarea" rows={2} value={editBio} onChange={(e) => setEditBio(e.target.value)} />
        <div className="grid-3">
          <div>
            <label className="label">Aura Theme</label>
            <select className="select" value={auraTheme} onChange={(e) => setAuraTheme(e.target.value)}>
              <option value="CELESTIAL_GOLD">Celestial Gold</option>
              <option value="ASTRAL_INDIGO">Astral Indigo</option>
              <option value="SOLAR_EMBER">Solar Ember</option>
              <option value="ABYSSAL_CYAN">Abyssal Cyan</option>
            </select>
          </div>
          <div>
            <label className="label">Profile Visibility</label>
            <select className="select" value={profileVis} onChange={(e) => setProfileVis(e.target.value)}>
              <option value="PUBLIC">Public</option>
              <option value="NEIGHBORS">Neighbors Only</option>
              <option value="PRIVATE">Private</option>
            </select>
          </div>
          <div>
            <label className="label">Concepts Visibility</label>
            <select className="select" value={conceptVis} onChange={(e) => setConceptVis(e.target.value)}>
              <option value="PUBLIC">Public</option>
              <option value="NEIGHBORS">Neighbors Only</option>
              <option value="PRIVATE">Private</option>
            </select>
          </div>
          <div>
            <label className="label">Worlds Visibility</label>
            <select className="select" value={worldVis} onChange={(e) => setWorldVis(e.target.value)}>
              <option value="PUBLIC">Public</option>
              <option value="NEIGHBORS">Neighbors Only</option>
              <option value="PRIVATE">Private</option>
            </select>
          </div>
          <div>
            <label className="label">Angel Count Visibility</label>
            <select className="select" value={followerVis} onChange={(e) => setFollowerVis(e.target.value)}>
              <option value="PUBLIC">Public</option>
              <option value="PRIVATE">Private</option>
            </select>
          </div>
          <div>
            <label className="label">Allow Private Messages From</label>
            <select className="select" value={allowPm} onChange={(e) => setAllowPm(e.target.value)}>
              <option value="EVERYONE">Everyone</option>
              <option value="NEIGHBORS">Neighbors Only</option>
              <option value="NONE">None</option>
            </select>
          </div>
          <div>
            <label className="label">Videos Visibility</label>
            <select className="select" value={videoVis} onChange={(e) => setVideoVis(e.target.value)}>
              <option value="PUBLIC">Public</option>
              <option value="NEIGHBORS">Followers/Neighbors</option>
              <option value="PRIVATE">Private</option>
            </select>
          </div>
          <div>
            <label className="label">Liked Content Visibility</label>
            <select className="select" value={likedVis} onChange={(e) => setLikedVis(e.target.value)}>
              <option value="PRIVATE">Private (Default)</option>
              <option value="NEIGHBORS">Followers/Neighbors</option>
              <option value="PUBLIC">Public</option>
            </select>
          </div>
          <div>
            <label className="label">Echoes / Reposts Visibility</label>
            <select className="select" value={echoVis} onChange={(e) => setEchoVis(e.target.value)}>
              <option value="PUBLIC">Public</option>
              <option value="NEIGHBORS">Followers/Neighbors</option>
              <option value="PRIVATE">Private</option>
            </select>
          </div>
          <div>
            <label className="label">Following Visibility</label>
            <select className="select" value={followingVis} onChange={(e) => setFollowingVis(e.target.value)}>
              <option value="PUBLIC">Public</option>
              <option value="NEIGHBORS">Followers/Neighbors</option>
              <option value="PRIVATE">Private</option>
            </select>
          </div>
          <div>
            <label className="label">Public Comments Visibility</label>
            <select className="select" value={commentVis} onChange={(e) => setCommentVis(e.target.value)}>
              <option value="PUBLIC">Public</option>
              <option value="NEIGHBORS">Followers/Neighbors</option>
              <option value="PRIVATE">Private</option>
            </select>
          </div>
          <div>
            <label className="label">Activity Visibility</label>
            <select className="select" value={activityVis} onChange={(e) => setActivityVis(e.target.value)}>
              <option value="PRIVATE">Private (Default)</option>
              <option value="NEIGHBORS">Followers/Neighbors</option>
              <option value="PUBLIC">Public</option>
            </select>
          </div>
        </div>
        <button className="btn btn-primary" type="submit" style={{ marginTop: "1rem" }}>Save Settings</button>
      </form>

      {previewBookmark && (
        <div className="modal-backdrop" onClick={() => setPreviewBookmark(null)}>
          <div className="card modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span className="badge badge-cyan">{previewBookmark.target_type}</span>
              <button className="btn" onClick={() => setPreviewBookmark(null)}><X size={15} /></button>
            </div>
            <h3 style={{ marginTop: "0.5rem" }}>{previewBookmark.title}</h3>
            <div style={{ fontSize: "0.82rem", color: "var(--text-muted)", marginBottom: "0.6rem" }}>{previewBookmark.subtitle}</div>
            {previewBookmark.post?.body && <p style={{ lineHeight: 1.6 }}>{previewBookmark.post.body}</p>}
            {previewBookmark.post?.media_url && (
              <div style={{ fontSize: "0.82rem", color: "var(--cyan)" }}>Media: {previewBookmark.post.media_url}</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
