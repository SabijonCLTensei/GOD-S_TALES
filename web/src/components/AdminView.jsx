import React, { useEffect, useState } from "react";
import { api, resolveMediaUrl } from "../api";
import { formatDPText, formatPeso } from "../utils/format";
import AdminSecurityPanels from "./AdminSecurityPanels";

const CATEGORIES = [
  "1. Platform Overview",
  "2. Users & Accounts",
  "3. Content Management",
  "4. Modes & Navigation",
  "5. Whisper & Communication",
  "6. Live Streaming",
  "7. Arcade & Games",
  "8. Worlds & Communities",
  "9. Divine Power & Payments",
  "10. Notifications",
  "11. Media & Storage",
  "12. Security & Privacy",
  "13. System Configuration"
];

const POLICY_FORMATS = {
  DP_PACKAGES: [
    { package_id: "DP_10K", dp_amount: 10000, php_amount: 100, title: "10,000 DP", description: "₱100 PHP — Basic Divine Spark", enabled: true }
  ],
  MODE_CONFIG: { CLASSIC: true, GRAM: true, PANTHEON: true, default_mode: "CLASSIC" },
  AUTOPLAY_CONFIG: { gram_reels_autoplay: true, pantheon_feed_autoplay: false, visibility_threshold: 0.6, default_muted: true },
  WHISPER_CONFIG: { max_attachment_mb: 25, allow_voice_calls: true, allow_video_calls: true, ring_timeout_sec: 30 },
  LIVE_CONFIG: { heartbeat_ttl_sec: 45, max_concurrent_per_god: 1, default_fit: "contain" },
  "OD-01_WORLD_CREATE_THRESHOLDS": { min_angels: 500, min_dp: 5000, free_first_world: true },
  "OD-02_WORLD_CREATE_LOGIC": { operator: "OR" },
  "OD-03_ANGEL_FOLLOW_COST": { dp_cost: 50 },
  "OD-04_POST_REWARD": { text_dp: 0.1, media_dp: 0.1, daily_cap_dp: 25 },
  "OD-05_DOMAIN_RENAME": { free_edits: 1, dp_cost: 500, alt_angel_threshold: 50 },
  "OD-06_GIFT_10X_LIMITS": { multiplier: 10, min_spend: 1, max_per_tx: 100, daily_spend_cap: 500 },
  "OD-10_MEDIA_LIMITS": { max_mb: 100, allowed_types: ["IMAGE", "VIDEO", "DOCUMENT"] }
};

export default function AdminView({ notify, onRefreshDashboard }) {
  // All hooks MUST be called before any conditional return (Rules of Hooks)
  const [activeCategory, setActiveCategory] = useState(CATEGORIES[0]);
  const [overview, setOverview] = useState(null);
  const [policyDrafts, setPolicyDrafts] = useState({});
  const [dpTargetGodId, setDpTargetGodId] = useState("");
  const [dpAction, setDpAction] = useState("CREATE");
  const [dpAmount, setDpAmount] = useState(100);
  const [dpReason, setDpReason] = useState("");
  const [gameDrafts, setGameDrafts] = useState({});
  const [previewGameId, setPreviewGameId] = useState(null);
  const [jsonDrafts, setJsonDrafts] = useState({});
  const [adminStorage, setAdminStorage] = useState(null);
  const [backupPathDraft, setBackupPathDraft] = useState("");
  const [storageError, setStorageError] = useState("");
  const [storageBusy, setStorageBusy] = useState("");
  const [backupVerification, setBackupVerification] = useState(null);

  const loadAdmin = async () => {
    try {
      const res = await api.getAdminOverview();
      setOverview(res);
      const pol = res.policies || {};
      setPolicyDrafts(pol);
      const nextJson = {};
      for (const [k, v] of Object.entries(pol)) {
        nextJson[k] = JSON.stringify(v, null, 2);
      }
      setJsonDrafts(nextJson);
      if (!dpTargetGodId && (res.gods || []).length > 0) {
        setDpTargetGodId(res.gods[0].god_id);
      }
      const nextDrafts = {};
      for (const gm of res.games || []) {
        nextDrafts[gm.game_id] = {
          dp_reward_per_win: Number(gm.dp_reward_per_win),
          daily_win_cap: Number(gm.daily_win_cap)
        };
      }
      setGameDrafts(nextDrafts);
      try {
        const storageRes = await api.getAdminStorage();
        setAdminStorage(storageRes.storage);
        setBackupPathDraft(storageRes.storage.backup_relative_path || "");
        setStorageError("");
      } catch (storageErr) {
        setStorageError(storageErr.message || "Could not load admin storage settings.");
      }
    } catch (err) {
      notify(err.message);
    }
  };

  useEffect(() => {
    loadAdmin();
  }, []);

  if (!overview) {
    return <p style={{ color: "var(--text-muted)" }}>Loading Platform Governance Console...</p>;
  }

  const savePolicyJson = async (key) => {
    try {
      const parsed = JSON.parse(jsonDrafts[key] || "{}");
      if (!window.confirm(`Apply changes to platform setting "${key}"?`)) return;
      await api.updatePolicy(key, parsed);
      notify(`Updated ${key}`);
      loadAdmin();
    } catch (err) {
      notify(err.message || `Invalid JSON for ${key}`);
    }
  };

  const handleAdjustDp = async (e) => {
    e.preventDefault();
    if (!dpTargetGodId) return;
    if (!window.confirm(`Confirm DP ${dpAction} of ${dpAmount} DP?`)) return;
    try {
      const res = await api.adjustGodDp({
        target_god_id: dpTargetGodId,
        action: dpAction,
        amount: Number(dpAmount),
        reason: dpReason
      });
      notify(res.message);
      setDpReason("");
      await Promise.all([loadAdmin(), onRefreshDashboard ? onRefreshDashboard() : Promise.resolve()]);
    } catch (err) {
      notify(err.message);
    }
  };

  const saveBackupPath = async () => {
    setStorageBusy("save");
    try {
      const res = await api.updateAdminStorage(backupPathDraft);
      setAdminStorage(res.storage);
      setStorageError("");
      notify(res.message);
    } catch (err) {
      setStorageError(err.message || "Could not save backup destination.");
    } finally {
      setStorageBusy("");
    }
  };

  const createMediaBackup = async () => {
    setStorageBusy("backup");
    setBackupVerification(null);
    try {
      const res = await api.createAdminMediaBackup();
      setAdminStorage(res.storage);
      setBackupPathDraft(res.storage.backup_relative_path || "");
      setBackupVerification(res.verification);
      setStorageError("");
      notify(res.message);
    } catch (err) {
      setStorageError(err.message || "Could not create and verify backup.");
    } finally {
      setStorageBusy("");
    }
  };

  const promoteMediaBackup = async () => {
    const backup = adminStorage?.last_backup_relative_path;
    if (!backup || !window.confirm(`Use the verified backup "${backup}" as the active upload storage? The current folder will not be deleted.`)) return;
    setStorageBusy("promote");
    try {
      const res = await api.promoteAdminMediaBackup(backup);
      setAdminStorage(res.storage);
      setStorageError("");
      notify(res.message);
    } catch (err) {
      setStorageError(err.message || "Could not promote the verified backup.");
    } finally {
      setStorageBusy("");
    }
  };

  const renderPolicyEditor = (key, title, description) => (
    <div className="card" key={key}>
      <h4 style={{ marginTop: 0, color: "var(--gold)" }}>{title}</h4>
      <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: 0 }}>{description}</p>
      <p style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginBottom: "0.3rem" }}>
        Edit the values in the box below. Use valid JSON: keep property names and value types, put text in double quotes, and leave numbers unquoted.
      </p>
      <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontSize: "0.76rem", padding: "0.6rem", borderRadius: 8, background: "var(--bg-elevated)", color: "var(--text-primary)" }}>
        {JSON.stringify(POLICY_FORMATS[key] || {}, null, 2)}
      </pre>
      <textarea
        className="input"
        aria-label={`${title} JSON configuration`}
        rows={6}
        style={{ fontFamily: "monospace", fontSize: "0.78rem" }}
        value={jsonDrafts[key] ?? JSON.stringify(policyDrafts[key] ?? POLICY_FORMATS[key] ?? {}, null, 2)}
        placeholder={JSON.stringify(POLICY_FORMATS[key] || {}, null, 2)}
        onChange={(e) => setJsonDrafts({ ...jsonDrafts, [key]: e.target.value })}
      />
      <button className="btn btn-primary" onClick={() => savePolicyJson(key)} style={{ marginTop: "0.5rem" }}>
        Save {key}
      </button>
    </div>
  );

  const sys = overview.system_status || {};
  const statusBadge = (ok, onLabel = "Configured", offLabel = "Not Configured") => (
    <span className={`badge ${ok ? "badge-emerald" : "badge-rose"}`}>{ok ? onLabel : offLabel}</span>
  );

  return (
    <div>
      <h2>Platform Governance — Organized Admin Console</h2>

      <div style={{ display: "flex", gap: "0.4rem", overflowX: "auto", paddingBottom: "0.6rem", marginBottom: "1rem" }}>
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            className={`btn ${activeCategory === cat ? "btn-primary" : ""}`}
            onClick={() => setActiveCategory(cat)}
            style={{ fontSize: "0.76rem", whiteSpace: "nowrap", flexShrink: 0 }}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* 1. PLATFORM OVERVIEW */}
      {activeCategory === "1. Platform Overview" && (
        <div>
          <div className="grid-4" style={{ marginBottom: "1rem" }}>
            <div className="card" style={{ marginBottom: 0 }}>
              <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>TOTAL GODS</div>
              <div style={{ fontSize: "1.4rem", fontWeight: 800 }}>{overview.metrics.total_gods}</div>
            </div>
            <div className="card" style={{ marginBottom: 0 }}>
              <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>ACTIVE WORLDS</div>
              <div style={{ fontSize: "1.4rem", fontWeight: 800 }}>{overview.metrics.total_worlds}</div>
            </div>
            <div className="card" style={{ marginBottom: 0 }}>
              <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>ACTIVE LIVES</div>
              <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "#fe2c55" }}>{overview.metrics.active_lives ?? 0}</div>
            </div>
            <div className="card" style={{ marginBottom: 0 }}>
              <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>TOTAL ISSUED DP</div>
              <div className="tabular-nums" style={{ fontSize: "1.4rem", fontWeight: 800 }}>{formatDPText(overview.metrics.total_issued_dp, { compact: false })}</div>
            </div>
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>System Service Status</h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "0.6rem" }}>
              <div>Database Mode: <span className="badge badge-cyan">{sys.dbMode || "POSTGRES"}</span></div>
              <div>Web Push (VAPID): {statusBadge(sys.webPushEnabled)}</div>
              <div>Android FCM: {statusBadge(sys.fcmEnabled)}</div>
              <div>PayMongo Checkout: {statusBadge(sys.paymongoConfigured)}</div>
              <div>Payment Webhook Secret: {statusBadge(sys.paymongoWebhookConfigured)}</div>
              <div>WebRTC TURN Relay: {statusBadge(sys.turnConfigured)}</div>
            </div>
          </div>
        </div>
      )}

      {/* 2. USERS & ACCOUNTS */}
      {activeCategory === "2. Users & Accounts" && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Users & Accounts ({(overview.gods || []).length})</h3>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.84rem" }}>
              <thead>
                <tr style={{ textAlign: "left", borderBottom: "1px solid var(--border-subtle)" }}>
                  <th style={{ padding: "0.5rem" }}>Godname</th>
                  <th>Domain</th>
                  <th>Balance</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {(overview.gods || []).map((g) => (
                  <tr key={g.god_id} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                    <td style={{ padding: "0.5rem" }}><strong>{g.godname}</strong></td>
                    <td>{g.domain_name}</td>
                    <td className="tabular-nums">{formatDPText(g.dp_balance)}</td>
                    <td>{g.is_admin ? `ADMIN (${g.admin_aspect || "ALL"})` : "GOD"}</td>
                    <td><span className={`badge ${g.status === "ACTIVE" ? "badge-emerald" : "badge-rose"}`}>{g.status}</span></td>
                    <td>
                      {!g.is_admin && (
                        <button
                          className="btn"
                          onClick={async () => {
                            const next = g.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
                            if (!window.confirm(`Set ${g.godname} status to ${next}?`)) return;
                            await api.setGodStatus(g.god_id, next);
                            loadAdmin();
                          }}
                        >
                          {g.status === "ACTIVE" ? "Suspend" : "Restore"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. CONTENT MANAGEMENT */}
      {activeCategory === "3. Content Management" && (
        <div className="grid-2">
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Pending Concept Dictionary Submissions</h3>
            {(overview.pending_concepts || []).length === 0 ? (
              <p style={{ color: "var(--text-muted)" }}>No pending concept proposals.</p>
            ) : overview.pending_concepts.map((c) => (
              <div key={c.concept_id} style={{ padding: "0.55rem 0", borderBottom: "1px solid var(--border-subtle)" }}>
                <strong>{c.name}</strong> ({c.category})
                <div style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>{c.description}</div>
                <div style={{ display: "flex", gap: "0.4rem", marginTop: "0.4rem" }}>
                  <button className="btn btn-primary" onClick={async () => { await api.reviewConcept(c.concept_id, "APPROVED"); loadAdmin(); }}>Approve</button>
                  <button className="btn" onClick={async () => { await api.reviewConcept(c.concept_id, "REJECTED"); loadAdmin(); }}>Reject</button>
                </div>
              </div>
            ))}
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Content & Safety Reports ({overview.metrics.open_reports ?? 0} open)</h3>
            {(overview.reports || []).length === 0 ? (
              <p style={{ color: "var(--text-muted)" }}>No reports.</p>
            ) : overview.reports.map((r) => (
              <div key={r.report_id} style={{ padding: "0.55rem 0", borderBottom: "1px solid var(--border-subtle)", fontSize: "0.85rem" }}>
                <div>
                  <span className="badge badge-rose">{r.status}</span> <strong>{r.target_type}</strong> reported by {r.reporter_godname}
                </div>
                <div style={{ color: "var(--text-muted)" }}>{r.reason}</div>
                {r.status === "OPEN" && (
                  <div style={{ display: "flex", gap: "0.4rem", marginTop: "0.35rem" }}>
                    <button className="btn btn-primary" onClick={async () => { await api.resolveReport(r.report_id, { status: "RESOLVED", resolution_note: "Action taken" }); loadAdmin(); }}>Resolve</button>
                    <button className="btn" onClick={async () => { await api.resolveReport(r.report_id, { status: "DISMISSED", resolution_note: "No violation" }); loadAdmin(); }}>Dismiss</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. MODES & NAVIGATION */}
      {activeCategory === "4. Modes & Navigation" && (
        <div className="grid-2">
          {renderPolicyEditor("MODE_CONFIG", "Mode Availability", "Enable/disable Classic, GRAM, and Pantheon modes globally.")}
          {renderPolicyEditor("AUTOPLAY_CONFIG", "Viewport Autoplay Thresholds", "Control Reels vs feed autoplay and default mute preferences.")}
        </div>
      )}

      {/* 5. WHISPER & COMMUNICATION */}
      {activeCategory === "5. Whisper & Communication" && (
        renderPolicyEditor("WHISPER_CONFIG", "Whisper Messaging & Call Configuration", "Configure attachment limits, voice/video calling availability, and ring timeouts.")
      )}

      {/* 6. LIVE STREAMING */}
      {activeCategory === "6. Live Streaming" && (
        <div>
          {renderPolicyEditor("LIVE_CONFIG", "Live Streaming Settings", "Configure heartbeat TTL, concurrent stream limits, and default video fit scaling.")}
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Recent Live Streams</h3>
            {(overview.live_streams || []).length === 0 ? (
              <p style={{ color: "var(--text-muted)" }}>No live stream records.</p>
            ) : overview.live_streams.map((ls) => (
              <div key={ls.stream_id} style={{ display: "flex", justifyContent: "space-between", padding: "0.45rem 0", borderBottom: "1px solid var(--border-subtle)", fontSize: "0.84rem" }}>
                <span><strong>{ls.host_godname}</strong> — {ls.title}</span>
                <span className={`badge ${ls.status === "LIVE" ? "badge-rose" : ""}`}>{ls.status} • {ls.viewer_count} watching</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 7. ARCADE & GAMES */}
      {activeCategory === "7. Arcade & Games" && (
        <div className="card" style={{ borderColor: "var(--cyan)" }}>
          <h3 style={{ marginTop: 0 }}>Celestial Game PaaS App Approvals</h3>
          {(overview.games || []).length === 0 ? (
            <p style={{ color: "var(--text-muted)" }}>No PaaS game submissions yet.</p>
          ) : overview.games.map((gm) => {
            const draft = gameDrafts[gm.game_id] || {
              dp_reward_per_win: Number(gm.dp_reward_per_win),
              daily_win_cap: Number(gm.daily_win_cap)
            };
            const isPreviewing = previewGameId === gm.game_id;
            return (
              <div key={gm.game_id} style={{ padding: "0.7rem 0", borderBottom: "1px solid var(--border-subtle)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.4rem", flexWrap: "wrap" }}>
                  <strong>{gm.title}</strong>
                  <span className={`badge ${gm.status === "APPROVED" ? "badge-emerald" : gm.status === "PENDING_APPROVAL" ? "badge-gold" : "badge-rose"}`}>
                    {gm.status}
                  </span>
                </div>
                <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>Creator: {gm.creator_godname} • {gm.runtime_type}</div>
                <div className="grid-2" style={{ gap: "0.5rem", marginTop: "0.4rem" }}>
                  <div>
                    <label className="label" style={{ marginTop: 0 }}>DP / Win</label>
                    <input className="input" style={{ marginTop: 0 }} type="number" min={0} max={25} value={draft.dp_reward_per_win} onChange={(e) => setGameDrafts({ ...gameDrafts, [gm.game_id]: { ...draft, dp_reward_per_win: Number(e.target.value) } })} />
                  </div>
                  <div>
                    <label className="label" style={{ marginTop: 0 }}>Daily Win Cap</label>
                    <input className="input" style={{ marginTop: 0 }} type="number" min={1} max={20} value={draft.daily_win_cap} onChange={(e) => setGameDrafts({ ...gameDrafts, [gm.game_id]: { ...draft, daily_win_cap: Number(e.target.value) } })} />
                  </div>
                </div>
                <div style={{ display: "flex", gap: "0.4rem", marginTop: "0.5rem", flexWrap: "wrap" }}>
                  <button className="btn btn-primary" onClick={async () => { await api.reviewPaaSGame(gm.game_id, { status: "APPROVED", ...draft }); loadAdmin(); }}>Approve</button>
                  <button className="btn" onClick={async () => { await api.reviewPaaSGame(gm.game_id, { status: "SUSPENDED", ...draft }); loadAdmin(); }}>Suspend</button>
                  <button className="btn" onClick={() => setPreviewGameId(isPreviewing ? null : gm.game_id)}>{isPreviewing ? "Hide Preview" : "Preview"}</button>
                </div>
                {isPreviewing && gm.launch_url && (
                  <iframe title={gm.title} src={resolveMediaUrl(gm.launch_url)} sandbox="allow-scripts allow-same-origin" style={{ width: "100%", height: 280, marginTop: "0.5rem", borderRadius: 10, border: "1px solid var(--border-subtle)" }} />
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 8. WORLDS & COMMUNITIES */}
      {activeCategory === "8. Worlds & Communities" && (
        <div className="grid-2">
          {renderPolicyEditor("OD-01_WORLD_CREATE_THRESHOLDS", "World Creation Threshold", "Set the Angel and DP requirements for creating additional Worlds, and whether the first World is free.")}
          {renderPolicyEditor("OD-02_WORLD_CREATE_LOGIC", "World Requirement Logic", "Choose whether users need to meet either the Angel or DP requirement (OR), or both (AND).")}
        </div>
      )}

      {/* 9. DIVINE POWER & PAYMENTS */}
      {activeCategory === "9. Divine Power & Payments" && (
        <div>
          <div className="grid-2">
            <form onSubmit={handleAdjustDp} className="card" style={{ borderColor: "var(--gold)" }}>
              <h3 style={{ marginTop: 0 }}>Divine Power Sovereign Control</h3>
              <label className="label">Target God</label>
              <select className="select" value={dpTargetGodId} onChange={(e) => setDpTargetGodId(e.target.value)}>
                {(overview.gods || []).map((g) => (
                  <option key={g.god_id} value={g.god_id}>{g.godname} ({formatDPText(g.dp_balance)})</option>
                ))}
              </select>
              <div className="grid-2" style={{ gap: "0.6rem" }}>
                <div>
                  <label className="label">Aspect Action</label>
                  <select className="select" value={dpAction} onChange={(e) => setDpAction(e.target.value)}>
                    <option value="CREATE">CREATE (Mint +DP)</option>
                    <option value="ERASE">ERASE (Burn -DP)</option>
                    <option value="MODIFY">MODIFY (Set Exact DP)</option>
                  </select>
                </div>
                <div>
                  <label className="label">DP Amount</label>
                  <input className="input" type="number" min={0} step="0.1" value={dpAmount} onChange={(e) => setDpAmount(e.target.value)} required />
                </div>
              </div>
              <label className="label">Reason</label>
              <input className="input" value={dpReason} onChange={(e) => setDpReason(e.target.value)} placeholder="e.g. Tournament blessing" />
              <button className="btn btn-primary" type="submit" style={{ marginTop: "0.85rem" }}>Execute {dpAction}</button>
            </form>

            {renderPolicyEditor("DP_PACKAGES", "PHP-to-DP Packages", "Configure DP amounts, PHP prices, labels, and availability.")}
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>DP Purchase Orders</h3>
            {(overview.dp_orders || []).length === 0 ? (
              <p style={{ color: "var(--text-muted)" }}>No DP purchase orders yet.</p>
            ) : overview.dp_orders.map((ord) => (
              <div key={ord.order_id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.5rem 0", borderBottom: "1px solid var(--border-subtle)", fontSize: "0.84rem", gap: "0.5rem", flexWrap: "wrap" }}>
                <div>
                  <strong>{ord.godname}</strong> • <span className="tabular-nums">{formatDPText(ord.dp_amount, { compact: false })} ({formatPeso(ord.php_amount)})</span>
                  <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>{ord.payment_provider} • {ord.status}</div>
                </div>
                {ord.status === "COMPLETED" && (
                  <button
                    className="btn"
                    onClick={async () => {
                      if (!window.confirm(`Refund and reverse ${ord.dp_amount} DP from ${ord.godname}?`)) return;
                      try {
                        const r = await api.refundDpOrder(ord.order_id, "Admin refund");
                        notify(r.message);
                        loadAdmin();
                      } catch (err) {
                        notify(err.message);
                      }
                    }}
                  >
                    Mark Refunded
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 10. NOTIFICATIONS */}
      {activeCategory === "10. Notifications" && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Push & Notification Provider Status</h3>
          <p style={{ fontSize: "0.84rem", color: "var(--text-muted)" }}>Secrets are managed via server environment variables and are never editable from the browser.</p>
          <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
            <div>Web Push (VAPID): {statusBadge(sys.webPushEnabled)}</div>
            <div>Android FCM: {statusBadge(sys.fcmEnabled)}</div>
          </div>
        </div>
      )}

      {/* 11. MEDIA & STORAGE */}
      {activeCategory === "11. Media & Storage" && (
        <div className="grid-2">
          {renderPolicyEditor("OD-10_MEDIA_LIMITS", "Media Upload Limits & Formats", "Configure maximum upload sizes and allowed media categories.")}
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Upload Backup & Active Storage</h3>
            <p style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
              Choose a server-side folder relative to MEDIA_STORAGE_ROOT. Set MEDIA_STORAGE_ROOT once in the backend environment; the browser cannot browse the server's drives.
            </p>
            {storageError && <p role="alert" style={{ color: "var(--rose)", fontSize: "0.84rem" }}>{storageError}</p>}
            {adminStorage && (
              <div style={{ fontSize: "0.82rem", marginBottom: "0.75rem" }}>
                <div><strong>Active upload folder:</strong> <code>{adminStorage.active_relative_path || "(storage root)"}</code></div>
                <div><strong>Backup destination:</strong> <code>{adminStorage.backup_relative_path || "Not set"}</code></div>
                <div><strong>Latest backup:</strong> <code>{adminStorage.last_backup_relative_path || "None"}</code></div>
                {adminStorage.last_backup_at && <div><strong>Created:</strong> {new Date(adminStorage.last_backup_at).toLocaleString()}</div>}
              </div>
            )}
            <label className="label" htmlFor="media-backup-destination">Backup folder under MEDIA_STORAGE_ROOT</label>
            <input
              id="media-backup-destination"
              className="input"
              value={backupPathDraft}
              onChange={(e) => setBackupPathDraft(e.target.value)}
              placeholder="backups/external-drive"
              disabled={Boolean(storageBusy)}
            />
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginTop: "0.65rem" }}>
              <button className="btn" type="button" onClick={saveBackupPath} disabled={Boolean(storageBusy) || !backupPathDraft.trim()}>
                {storageBusy === "save" ? "Saving…" : "Save Destination"}
              </button>
              <button className="btn btn-primary" type="button" onClick={createMediaBackup} disabled={Boolean(storageBusy) || !adminStorage?.backup_relative_path}>
                {storageBusy === "backup" ? "Copying & Verifying…" : "Create Verified Backup"}
              </button>
              <button
                className="btn"
                type="button"
                onClick={promoteMediaBackup}
                disabled={Boolean(storageBusy) || !adminStorage?.last_backup_relative_path}
              >
                {storageBusy === "promote" ? "Promoting…" : "Use Latest Backup as Storage"}
              </button>
            </div>
            {backupVerification && (
              <p role="status" style={{ fontSize: "0.82rem", color: "var(--emerald)" }}>
                Verified {backupVerification.file_count} files ({(backupVerification.total_bytes / (1024 * 1024)).toFixed(1)} MB).
                {backupVerification.skipped_symlinks > 0 && ` Skipped ${backupVerification.skipped_symlinks} symbolic links.`}
              </p>
            )}
            <p style={{ fontSize: "0.76rem", color: "var(--text-muted)", marginBottom: 0 }}>
              Backups are copied and SHA-256 verified; the app never deletes the previous active folder. Keep the drive connected and retain a separate backup before promoting.
            </p>
          </div>
        </div>
      )}

      {/* 12. SECURITY & PRIVACY */}
      {activeCategory === "12. Security & Privacy" && (
        <>
          <AdminSecurityPanels notify={notify} />
          <div className="card" style={{ marginTop: "1rem" }}>
            <h3 style={{ marginTop: 0 }}>Recent Security & Admin Audit Logs</h3>
            <div style={{ maxHeight: 420, overflowY: "auto" }}>
              {(overview.audit_logs || []).length === 0 ? (
                <p style={{ color: "var(--text-muted)" }}>No audit logs recorded yet.</p>
              ) : overview.audit_logs.map((log) => (
                <div key={log.log_id || log.audit_id} style={{ padding: "0.45rem 0", borderBottom: "1px solid var(--border-subtle)", fontSize: "0.8rem" }}>
                  <span className="badge badge-cyan">{log.action_type}</span> <strong>{log.actor_godname || "SYSTEM"}</strong> → {log.target_type} ({log.target_id})
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* 13. SYSTEM CONFIGURATION */}
      {activeCategory === "13. System Configuration" && (
        <div className="grid-2">
          <div className="card" style={{ gridColumn: "1 / -1", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <div>
              <strong>Ex Machina AI Personas (Offline Admin Panel)</strong>
              <div className="caption">Separate AI persona control panel, draft approval queue, PAUSE ALL kill switch, and immutable audit log.</div>
            </div>
            <a href="/admin/ex-machina.html" className="btn btn-primary tap-target" style={{ textDecoration: "none" }}>
              Open Ex Machina Panel
            </a>
          </div>
          {renderPolicyEditor("OD-03_ANGEL_FOLLOW_COST", "Angel Follow Cost", "DP cost for ascending as an Angel.")}
          {renderPolicyEditor("OD-04_POST_REWARD", "Post & Reaction DP Rewards", "Set DP rewards for text/media posts and reactions, plus the daily reward cap.")}
          {renderPolicyEditor("OD-05_DOMAIN_RENAME", "Domain Rename Policy", "Set free edits, the DP rename cost, and the alternate Angel threshold.")}
          {renderPolicyEditor("OD-06_GIFT_10X_LIMITS", "10:100 Gift Limits", "Multiplier, min/max spend, and daily gift cap.")}
        </div>
      )}
    </div>
  );
}
