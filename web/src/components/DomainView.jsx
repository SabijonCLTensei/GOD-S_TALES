import React, { useState } from "react";
import { Bookmark, ExternalLink, Image as ImageIcon, Play, X } from "lucide-react";
import { api, resolveMediaUrl } from "../api";
import MediaUploadPicker from "./MediaUploadPicker";
import DeveloperServerCard from "./DeveloperServerCard";
import VideoPlayer from "./VideoPlayer";
import { formatRelativeTime, getAuraBannerStyle, getConceptGradient, getInitials } from "../utils/cosmicArt";
import { DP_PER_PESO_DEFAULT, dpToPeso, formatDP, formatNumber, formatPeso } from "../utils/format";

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
  const [hideAiAccounts, setHideAiAccounts] = useState(Boolean(god.hide_ai_accounts));
  const [invAvatarName, setInvAvatarName] = useState("");
  const [vaultFilter, setVaultFilter] = useState("ALL");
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
    if (bm.is_unavailable) {
      setPreviewBookmark(bm);
      return;
    }
    if (bm.target_type === "GAME") {
      if (onOpenGames) onOpenGames();
      return;
    }
    if (bm.target_type === "TALE") {
      if (bm.world_id && onOpenWorld) {
        onOpenWorld(bm.world_id);
        return;
      }
      setPreviewBookmark(bm);
      return;
    }
    // Saved Videos & Images (both HEAVENLY_POST and MEDIA) play directly inside GOD'S TALES!
    if (bm.media_url && (bm.media_type === "VIDEO" || bm.media_type === "IMAGE")) {
      setPreviewBookmark(bm);
      return;
    }
    if (bm.target_type === "HEAVENLY_POST") {
      try {
        const res = await api.getHeavenlyPost(bm.target_id);
        if (res.post) {
          setPreviewBookmark({
            ...bm,
            title: res.post.title || bm.title,
            body: res.post.body || bm.body,
            media_type: res.post.post_type || bm.media_type,
            media_url: res.post.media_url || bm.media_url,
            author_godname: res.post.author_godname || bm.author_godname,
            author_avatar_url: res.post.author_avatar_url || bm.author_avatar_url
          });
          return;
        }
      } catch (err) {
        setPreviewBookmark({
          ...bm,
          is_unavailable: true,
          unavailable_reason: err.message || "This saved post is unavailable or private."
        });
        return;
      }
    }
    setPreviewBookmark(bm);
  };

  const [avatarFailed, setAvatarFailed] = useState(false);
  const profileDirty =
    editBio !== (god.bio || "") ||
    avatarUrl.trim() !== (god.avatar_url || "").trim() ||
    coverUrl.trim() !== (god.cover_url || "").trim() ||
    auraTheme !== (god.aura_theme || "CELESTIAL_GOLD") ||
    profileVis !== (god.profile_visibility || "PUBLIC") ||
    conceptVis !== (god.concept_visibility || "PUBLIC") ||
    worldVis !== (god.world_visibility || "PUBLIC") ||
    followerVis !== (god.follower_visibility || "PUBLIC") ||
    allowPm !== (god.allow_pm_from || "EVERYONE") ||
    videoVis !== (god.video_visibility || "PUBLIC") ||
    likedVis !== (god.liked_visibility || "PRIVATE") ||
    echoVis !== (god.echo_visibility || "PUBLIC") ||
    followingVis !== (god.following_visibility || "PUBLIC") ||
    commentVis !== (god.comment_visibility || "PUBLIC") ||
    activityVis !== (god.activity_visibility || "PRIVATE");
  const primaryConcept = (dashboard.concepts || []).find((c) => c.association_role === "PRIMARY");
  const resolvedAvatar = resolveMediaUrl(god.avatar_url);
  const resolvedCover = resolveMediaUrl(god.cover_url);
  const dpFmt = formatDP(god.dp_balance);

  return (
    <div>
      <div className="card" style={getAuraBannerStyle(god.aura_theme)}>
        {resolvedCover && <img src={resolvedCover} alt="Domain Cover" width={800} height={180} loading="lazy" decoding="async" className="domain-cover-banner" />}
        <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "1rem", alignItems: "center" }}>
          <div style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
              <div className="dp-badge-wrap" title={`${dpFmt.full} · ${formatNumber(DP_PER_PESO_DEFAULT * 100)} DP = ${formatPeso(100)}`}>
                <span className="dp-badge">{dpFmt.text}</span>
                <span className="dp-value-hint">{formatPeso(dpToPeso(god.dp_balance))} value</span>
              </div>
              <a
                href="#change-photo"
                onClick={(e) => {
                  e.preventDefault();
                  document.getElementById("domain-profile-settings")?.scrollIntoView({ behavior: "smooth" });
                }}
                className="avatar-upload-trigger profile-dp-to-avatar"
                aria-label="Change Photo"
              >
                <div className="avatar-orb avatar-profile" style={{ background: getConceptGradient(primaryConcept?.name).background }}>
                  {resolvedAvatar && !avatarFailed ? (
                    <img src={resolvedAvatar} alt={god.godname} width={96} height={96} loading="lazy" decoding="async" className="avatar-img" onError={() => setAvatarFailed(true)} />
                  ) : getInitials(god.godname)}
                </div>
                <span className="avatar-upload-overlay">📷 Change Photo</span>
              </a>
              <button
                type="button"
                className="btn tap-target"
                style={{ marginTop: 8, fontSize: "0.78rem" }}
                onClick={() => document.getElementById("domain-profile-settings")?.scrollIntoView({ behavior: "smooth" })}
              >
                Change Photo
              </button>
            </div>
            <div className="profile-avatar-to-name">
              <span className="badge">DOMAIN: {god.domain_name}</span>{" "}
              <span className="badge">{god.aura_theme}</span>
              <h1 style={{ margin: "0.35rem 0 0.2rem" }}>
                {god.godname}{" "}
                {god.is_admin && <span className="crown-premium" title="Premium / Sovereign User" aria-label="Premium User">👑</span>}
              </h1>
              <p style={{ color: "#e5e7eb", margin: 0 }}>{god.bio}</p>
            </div>
          </div>
          <div style={{ display: "flex", gap: "8px", alignItems: "flex-start", flexWrap: "wrap" }}>
            <input
              className="input"
              style={{ width: 210, marginTop: 0 }}
              placeholder="Rename Domain..."
              value={newDomainName}
              onChange={(e) => setNewDomainName(e.target.value)}
            />
            <button className="btn tap-target" onClick={handleRename}>
              Rename ({isFreeRename ? "Free" : `${formatNumber(renamePolicy.dp_cost)} DP / ${formatNumber(renamePolicy.alt_angel_threshold)} Angels`})
            </button>
          </div>
        </div>

        <div className="grid-4" style={{ marginTop: "1.25rem" }}>
          <div className="card" style={{ marginBottom: 0 }}>
            <div className="caption">PRIMARY CONCEPT</div>
            <div style={{ fontSize: "1.25rem", fontWeight: 800, color: "var(--cyan)" }}>{primaryConcept?.name || "None"}</div>
          </div>
          <div className="card" style={{ marginBottom: 0 }} title={`${dpFmt.full} · ${formatNumber(DP_PER_PESO_DEFAULT * 100)} DP = ${formatPeso(100)}`}>
            <div className="caption">DIVINE POWER</div>
            <div className="tabular-nums" style={{ fontSize: "1.25rem", fontWeight: 800 }}>{dpFmt.text}</div>
            <div className="dp-value-hint">{formatPeso(dpToPeso(god.dp_balance))} value</div>
          </div>
          <div className="card" style={{ marginBottom: 0 }}>
            <div className="caption">ANGELS (FOLLOWERS)</div>
            <div className="tabular-nums" style={{ fontSize: "1.25rem", fontWeight: 800 }}>{formatNumber(dashboard.stats?.angel_count ?? 0)}</div>
          </div>
          <div className="card" style={{ marginBottom: 0 }}>
            <div className="caption">NEIGHBORS (FRIENDS)</div>
            <div className="tabular-nums" style={{ fontSize: "1.25rem", fontWeight: 800 }}>{formatNumber(dashboard.stats?.neighbor_count ?? 0)}</div>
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
              <button className="btn tap-target" onClick={() => onOpenWorld(w.world_id)}>Read Story</button>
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

      {/* COSMIC VAULT (BOOKMARKS & SAVED VIDEOS) */}
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.75rem" }}>
          <h3 style={{ margin: 0 }}><Bookmark size={16} color="var(--gold)" /> Cosmic Vault — Saved Videos & Lore ({bookmarks.length})</h3>
          <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap" }}>
            {[
              ["ALL", "All"],
              ["VIDEO", "Videos"],
              ["IMAGE", "Photos"],
              ["HEAVENLY_POST", "Posts"],
              ["MEDIA", "World Media"],
              ["TALE", "Tales"],
              ["GAME", "Games"]
            ].map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                className={`btn btn-pill ${vaultFilter === k ? "btn-primary" : ""}`}
                style={{ padding: "0.24rem 0.65rem", fontSize: "0.75rem" }}
                onClick={() => setVaultFilter(k)}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
        {bookmarks.length === 0 ? (
          <p style={{ color: "var(--text-muted)", margin: 0 }}>Use the Save button on any feed post or Short to bookmark it here.</p>
        ) : (
          <div className="grid-2">
            {bookmarks
              .filter((bm) => {
                if (vaultFilter === "ALL") return true;
                if (vaultFilter === "VIDEO" || vaultFilter === "IMAGE") return String(bm.media_type || "").toUpperCase() === vaultFilter;
                return String(bm.target_type || "").toUpperCase() === vaultFilter;
              })
              .map((bm) => {
                const isVideo = !bm.is_unavailable && String(bm.media_type || "").toUpperCase() === "VIDEO" && Boolean(bm.media_url);
                const isImage = !bm.is_unavailable && String(bm.media_type || "").toUpperCase() === "IMAGE" && Boolean(bm.media_url);
                const thumbSrc = resolveMediaUrl(bm.media_url);
                return (
                  <div key={bm.bookmark_id} className="card" style={{ background: "var(--bg-elevated)", marginBottom: 0, display: "flex", flexDirection: "column", gap: "0.55rem" }}>
                    <div style={{ display: "flex", gap: "0.75rem", alignItems: "center", cursor: "pointer" }} onClick={() => handleOpenBookmark(bm)}>
                      <div
                        style={{
                          width: 92,
                          height: 68,
                          borderRadius: 10,
                          overflow: "hidden",
                          background: "#000",
                          flexShrink: 0,
                          position: "relative",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center"
                        }}
                      >
                        {isVideo && (
                          <>
                            <video src={thumbSrc} muted preload="none" playsInline style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                            <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.32)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                              <Play size={22} color="#fff" fill="#fff" />
                            </div>
                          </>
                        )}
                        {isImage && <img src={thumbSrc} alt={bm.title} loading="lazy" decoding="async" style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
                        {!isVideo && !isImage && <Bookmark size={22} color={bm.is_unavailable ? "var(--rose)" : "var(--gold)"} />}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap", alignItems: "center" }}>
                          <span className="badge badge-cyan">{bm.media_type || bm.target_type}</span>
                          {bm.is_unavailable && <span className="badge badge-rose">Unavailable</span>}
                        </div>
                        <div style={{ fontWeight: 700, marginTop: "0.2rem", color: "var(--gold)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{bm.title}</div>
                        <div style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>
                          {bm.author_godname ? `@${bm.author_godname}` : bm.subtitle}
                          {bm.world_name ? ` • ${bm.world_name}` : ""}
                          {bm.created_at ? ` • Saved ${formatRelativeTime(bm.created_at)}` : ""}
                        </div>
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: "0.35rem", justifyContent: "flex-end" }}>
                      <button className="btn btn-primary" onClick={() => handleOpenBookmark(bm)} title="Open saved item">
                        {isVideo ? <><Play size={14} /> Watch Video</> : <><ExternalLink size={14} /> Open</>}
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
                );
              })}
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
      <form id="domain-profile-settings" onSubmit={handleSaveProfile} className="card">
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
          <div>
            <label className="label">Ex Machina AI Visibility</label>
            <label style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 44, marginTop: 4, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={hideAiAccounts}
                onChange={async (e) => {
                  const next = e.target.checked;
                  setHideAiAccounts(next);
                  try {
                    await api.setHideAiAccounts(next);
                    notify(next ? "AI accounts are now hidden from your feed." : "AI accounts are visible again.");
                    await onRefresh();
                  } catch (err) {
                    setHideAiAccounts(!next);
                    notify(err.message);
                  }
                }}
                style={{ width: 20, height: 20 }}
              />
              <span>Hide AI accounts</span>
            </label>
          </div>
        </div>
        <button className="btn btn-primary tap-target" type="submit" disabled={!profileDirty} style={{ marginTop: "1rem" }}>
          Save Profile
        </button>
        {!profileDirty && <div className="disabled-reason">Change something to enable Save</div>}
      </form>

      {previewBookmark && (
        <div className="modal-backdrop" onClick={() => setPreviewBookmark(null)}>
          <div className="card modal-card" style={{ maxWidth: 760 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
              <div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
                <span className="badge badge-cyan">{previewBookmark.media_type || previewBookmark.target_type}</span>
                {previewBookmark.author_godname && <strong style={{ color: "var(--gold)", fontSize: "0.86rem" }}>@{previewBookmark.author_godname}</strong>}
              </div>
              <button className="btn" onClick={() => setPreviewBookmark(null)}><X size={15} /></button>
            </div>
            <h3 style={{ margin: "0.25rem 0" }}>{previewBookmark.title}</h3>
            <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginBottom: "0.75rem" }}>
              {previewBookmark.world_name ? `${previewBookmark.world_name} • ` : ""}
              {previewBookmark.created_at ? `Saved ${formatRelativeTime(previewBookmark.created_at)}` : previewBookmark.subtitle}
            </div>
            {previewBookmark.is_unavailable ? (
              <div className="card" style={{ background: "rgba(251,113,133,0.12)", borderColor: "var(--rose)", textAlign: "center" }}>
                {previewBookmark.unavailable_reason || "This saved content has been deleted or made private."}
              </div>
            ) : (
              <>
                {String(previewBookmark.media_type || "").toUpperCase() === "VIDEO" && previewBookmark.media_url && (
                  <div style={{ width: "100%", height: "min(62vh, 460px)", borderRadius: 12, overflow: "hidden", background: "#000", marginBottom: "0.75rem" }}>
                    <VideoPlayer
                      url={previewBookmark.media_url}
                      title={previewBookmark.title}
                      description={previewBookmark.body}
                      variant="theater"
                      muted={false}
                    />
                  </div>
                )}
                {String(previewBookmark.media_type || "").toUpperCase() === "IMAGE" && previewBookmark.media_url && (
                  <img
                    src={resolveMediaUrl(previewBookmark.media_url)}
                    alt={previewBookmark.title}
                    style={{ width: "100%", maxHeight: "62vh", objectFit: "contain", borderRadius: 12, background: "#000", marginBottom: "0.75rem" }}
                  />
                )}
                {previewBookmark.body && <p style={{ lineHeight: 1.6, marginBottom: "0.5rem" }}>{previewBookmark.body}</p>}
              </>
            )}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "0.65rem" }}>
              {previewBookmark.world_id && onOpenWorld ? (
                <button className="btn" onClick={() => { const w = previewBookmark.world_id; setPreviewBookmark(null); onOpenWorld(w); }}>
                  <ExternalLink size={14} /> Open World
                </button>
              ) : <span />}
              <button
                className="btn"
                onClick={async () => {
                  await api.toggleBookmark({ target_type: previewBookmark.target_type, target_id: previewBookmark.target_id });
                  setPreviewBookmark(null);
                  await onRefresh();
                }}
              >
                Remove from Saved
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
