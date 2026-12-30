import React, { useEffect, useState } from "react";
import { api } from "../api";
import { formatDPText } from "../utils/format";
import ExMachinaAdminPanel from "./ExMachinaAdminPanel";

export default function AdminSecurityPanels({ notify }) {
  const [subTab, setSubTab] = useState("SYSTEM");
  const [sysInfo, setSysInfo] = useState(null);
  const [coupons, setCoupons] = useState([]);
  const [couponCode, setCouponCode] = useState("");
  const [couponDp, setCouponDp] = useState(100);
  const [couponMaxUses, setCouponMaxUses] = useState(50);
  const [auditLogs, setAuditLogs] = useState([]);
  const [failedLogs, setFailedLogs] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [blockedIps, setBlockedIps] = useState([]);
  const [ipDraft, setIpDraft] = useState("");
  const [ipReason, setIpReason] = useState("");
  const [posts, setPosts] = useState([]);
  const [twoFaSetup, setTwoFaSetup] = useState(null);
  const [totpCode, setTotpCode] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [userQuery, setUserQuery] = useState("");
  const [users, setUsers] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [annTitle, setAnnTitle] = useState("");
  const [annMsg, setAnnMsg] = useState("");

  const loadPanel = async (tab) => {
    try {
      if (tab === "SYSTEM") setSysInfo(await api.getAdminSystem());
      else if (tab === "COUPONS") setCoupons((await api.getAdminCoupons()).coupons || []);
      else if (tab === "AUDIT") setAuditLogs((await api.getAdminAuditLog()).logs || []);
      else if (tab === "FAILED") setFailedLogs((await api.getAdminFailedLogins()).logs || []);
      else if (tab === "SESSIONS") setSessions((await api.getAdminSessions()).sessions || []);
      else if (tab === "IPS") setBlockedIps((await api.getBlockedIps()).blocked_ips || []);
      else if (tab === "POSTS") setPosts((await api.getAdminPosts()).posts || []);
      else if (tab === "USERS") setUsers((await api.searchAdminGods(userQuery)).gods || []);
      else if (tab === "ANNOUNCEMENTS") setAnnouncements((await api.getAdminAnnouncements()).announcements || []);
    } catch (err) {
      notify(err.message);
    }
  };

  useEffect(() => {
    loadPanel(subTab);
  }, [subTab]);

  return (
    <div className="card" style={{ marginTop: "1rem" }}>
      <h3 style={{ marginTop: 0, color: "var(--gold)" }}>GOD Governance Extensions & Security</h3>
      <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap", marginBottom: "0.85rem" }}>
        {[
          ["SYSTEM", "System"],
          ["USERS", "Users & Roles"],
          ["POSTS", "Pin / Hide Posts"],
          ["COUPONS", "Coupons"],
          ["ANNOUNCEMENTS", "Announcements"],
          ["2FA", "GOD 2FA"],
          ["SESSIONS", "Sessions"],
          ["IPS", "Blocked IPs"],
          ["FAILED", "Failed Logins"],
          ["AUDIT", "Audit Log"],
          ["EXMACHINA", "Ex Machina AI"]
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`btn btn-pill ${subTab === key ? "btn-primary" : ""}`}
            onClick={() => setSubTab(key)}
            style={{ fontSize: "0.75rem" }}
          >
            {label}
          </button>
        ))}
      </div>

      {subTab === "SYSTEM" && sysInfo && (
        <div className="grid-2" style={{ gap: "0.6rem", fontSize: "0.86rem" }}>
          <div><strong>OS Uptime:</strong> {Math.round((sysInfo.uptime_sec || 0) / 60)} min</div>
          <div><strong>Process Uptime:</strong> {Math.round((sysInfo.process_uptime_sec || 0) / 60)} min</div>
          <div><strong>RAM Free:</strong> {sysInfo.memory_free_gb} / {sysInfo.memory_total_gb} GB</div>
          <div><strong>Node:</strong> {sysInfo.node_version}</div>
          <div><strong>SSD (Uploads):</strong> {sysInfo.ssd ? `${sysInfo.ssd.free_gb} / ${sysInfo.ssd.total_gb} GB free` : "N/A"}</div>
          <div><strong>D: HDD:</strong> {sysInfo.hdd ? `${sysInfo.hdd.free_gb} / ${sysInfo.hdd.total_gb} GB free` : "Not mounted"}</div>
        </div>
      )}

      {subTab === "USERS" && (
        <div>
          <div style={{ display: "flex", gap: "0.5rem", marginBottom: "0.65rem" }}>
            <input className="input" style={{ marginTop: 0 }} placeholder="Search username, email, or ID…" value={userQuery} onChange={(e) => setUserQuery(e.target.value)} />
            <button type="button" className="btn btn-primary" onClick={() => loadPanel("USERS")}>Search</button>
          </div>
          {users.map((u) => (
            <div key={u.god_id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", padding: "0.45rem 0", borderBottom: "1px solid var(--border-subtle)", flexWrap: "wrap" }}>
              <div>
                <strong>{u.godname}</strong> <span className="badge badge-cyan">{u.role || (u.is_admin ? "GOD" : "USER")}</span>
                <div className="caption tabular-nums">{u.email} • {formatDPText(u.dp_balance || 0)} {u.banned_until ? `• Banned until ${u.banned_until}` : ""}</div>
              </div>
              <div style={{ display: "flex", gap: "0.3rem", flexWrap: "wrap" }}>
                <button type="button" className="btn" onClick={async () => { await api.banAdminGod(u.god_id, "1d", "Admin moderation"); notify("Banned 1d"); loadPanel("USERS"); }}>Ban 1d</button>
                <button type="button" className="btn" onClick={async () => { await api.unbanAdminGod(u.god_id); notify("Unbanned"); loadPanel("USERS"); }}>Unban</button>
                <button type="button" className="btn" onClick={async () => { const next = u.role === "MODERATOR" ? "USER" : "MODERATOR"; await api.changeAdminGodRole(u.god_id, next); notify(`Set ${next}`); loadPanel("USERS"); }}>
                  {u.role === "MODERATOR" ? "Demote" : "Make Mod"}
                </button>
                <button type="button" className="btn" style={{ color: "var(--rose)" }} onClick={() => { setDeleteTarget(u); setDeleteConfirm(""); }}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {subTab === "POSTS" && posts.map((p) => (
        <div key={p.post_id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", padding: "0.45rem 0", borderBottom: "1px solid var(--border-subtle)", flexWrap: "wrap" }}>
          <div>
            <strong>{p.title || "(Untitled)"}</strong> by {p.author_godname}
            {p.is_pinned && <span className="badge badge-gold" style={{ marginLeft: 6 }}>PINNED</span>}
            {p.is_hidden && <span className="badge badge-rose" style={{ marginLeft: 6 }}>HIDDEN</span>}
          </div>
          <div style={{ display: "flex", gap: "0.3rem" }}>
            <button type="button" className="btn" onClick={async () => { p.is_pinned ? await api.unpinAdminPost(p.post_id) : await api.pinAdminPost(p.post_id); notify("Updated pin"); loadPanel("POSTS"); }}>
              {p.is_pinned ? "Unpin" : "Pin"}
            </button>
            <button type="button" className="btn" onClick={async () => { await api.hideAdminPost(p.post_id, !p.is_hidden, "Removed by GOD"); notify("Updated visibility"); loadPanel("POSTS"); }}>
              {p.is_hidden ? "Restore" : "Hide"}
            </button>
            <button type="button" className="btn" style={{ color: "var(--rose)" }} onClick={async () => { await api.deleteAdminPost(p.post_id); notify("Post deleted"); loadPanel("POSTS"); }}>Delete</button>
          </div>
        </div>
      ))}

      {subTab === "COUPONS" && (
        <div>
          <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", marginBottom: "0.6rem" }}>
            <input className="input" style={{ marginTop: 0, width: 140 }} placeholder="PASKO100" value={couponCode} onChange={(e) => setCouponCode(e.target.value)} />
            <input className="input" type="number" style={{ marginTop: 0, width: 100 }} value={couponDp} onChange={(e) => setCouponDp(Number(e.target.value))} />
            <input className="input" type="number" style={{ marginTop: 0, width: 100 }} value={couponMaxUses} onChange={(e) => setCouponMaxUses(Number(e.target.value))} />
            <button type="button" className="btn btn-primary" onClick={async () => { await api.saveAdminCoupon({ code: couponCode, dp_amount: couponDp, max_uses: couponMaxUses }); setCouponCode(""); notify("Coupon saved"); loadPanel("COUPONS"); }}>Save Coupon</button>
          </div>
          {coupons.map((c) => (
            <div key={c.code} style={{ display: "flex", justifyContent: "space-between", padding: "0.35rem 0", borderBottom: "1px solid var(--border-subtle)" }}>
              <span><strong>{c.code}</strong> — {c.dp_amount} DP ({c.uses}/{c.max_uses} used)</span>
              <button type="button" className="btn" style={{ color: "var(--rose)" }} onClick={async () => { await api.deleteAdminCoupon(c.code); loadPanel("COUPONS"); }}>Delete</button>
            </div>
          ))}
        </div>
      )}

      {subTab === "ANNOUNCEMENTS" && (
        <div>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem", marginBottom: "0.6rem" }}>
            <input className="input" style={{ marginTop: 0 }} placeholder="Announcement title…" value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} />
            <input className="input" style={{ marginTop: 0 }} placeholder="Message…" value={annMsg} onChange={(e) => setAnnMsg(e.target.value)} />
            <button type="button" className="btn btn-primary" onClick={async () => { await api.createAdminAnnouncement({ title: annTitle, message: annMsg }); setAnnTitle(""); setAnnMsg(""); notify("Announcement posted"); loadPanel("ANNOUNCEMENTS"); }}>Post Announcement</button>
          </div>
          {announcements.map((a) => (
            <div key={a.announcement_id} style={{ display: "flex", justifyContent: "space-between", padding: "0.35rem 0", borderBottom: "1px solid var(--border-subtle)" }}>
              <span><strong>{a.title}:</strong> {a.message}</span>
              <button type="button" className="btn" style={{ color: "var(--rose)" }} onClick={async () => { await api.deleteAdminAnnouncement(a.announcement_id); loadPanel("ANNOUNCEMENTS"); }}>Delete</button>
            </div>
          ))}
        </div>
      )}

      {subTab === "2FA" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button type="button" className="btn btn-primary" onClick={async () => { setTwoFaSetup(await api.setupAdmin2fa()); notify("Scan QR code with authenticator app."); }}>Generate 2FA QR</button>
            <button type="button" className="btn" style={{ color: "var(--rose)" }} onClick={async () => { await api.disableAdmin2fa(); setTwoFaSetup(null); notify("2FA disabled."); }}>Disable 2FA</button>
          </div>
          {twoFaSetup?.qr_data_url && (
            <div>
              <img src={twoFaSetup.qr_data_url} alt="2FA QR Code" style={{ width: 180, height: 180, background: "#fff", padding: 6, borderRadius: 8 }} />
              <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: 4 }}>Secret: {twoFaSetup.base32}</div>
              <div style={{ display: "flex", gap: "0.4rem", marginTop: "0.5rem" }}>
                <input className="input" style={{ marginTop: 0, width: 140 }} placeholder="6-digit code" value={totpCode} onChange={(e) => setTotpCode(e.target.value)} />
                <button type="button" className="btn btn-primary" onClick={async () => { await api.enableAdmin2fa(totpCode); setTotpCode(""); notify("GOD 2FA Enabled!"); }}>Verify & Enable</button>
              </div>
            </div>
          )}
        </div>
      )}

      {subTab === "SESSIONS" && (
        <div>
          <button type="button" className="btn" style={{ color: "var(--rose)", marginBottom: "0.6rem" }} onClick={async () => { await api.kickAllSessions(); notify("All other sessions revoked."); loadPanel("SESSIONS"); }}>Kick All Other Devices</button>
          {sessions.map((s) => (
            <div key={s.session_id} style={{ fontSize: "0.8rem", padding: "0.3rem 0", borderBottom: "1px solid var(--border-subtle)" }}>
              <strong>{s.godname}</strong> ({s.platform}) — {s.device_label}
            </div>
          ))}
        </div>
      )}

      {subTab === "IPS" && (
        <div>
          <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", marginBottom: "0.6rem" }}>
            <input className="input" style={{ marginTop: 0, width: 160 }} placeholder="IP address" value={ipDraft} onChange={(e) => setIpDraft(e.target.value)} />
            <input className="input" style={{ marginTop: 0, flex: 1 }} placeholder="Reason" value={ipReason} onChange={(e) => setIpReason(e.target.value)} />
            <button type="button" className="btn btn-primary" onClick={async () => { await api.blockIp(ipDraft, ipReason); setIpDraft(""); setIpReason(""); loadPanel("IPS"); }}>Block IP</button>
          </div>
          {blockedIps.map((b) => (
            <div key={b.ip_address} style={{ display: "flex", justifyContent: "space-between", padding: "0.3rem 0", borderBottom: "1px solid var(--border-subtle)" }}>
              <span>{b.ip_address} — {b.reason}</span>
              <button type="button" className="btn" onClick={async () => { await api.unblockIp(b.ip_address); loadPanel("IPS"); }}>Unblock</button>
            </div>
          ))}
        </div>
      )}

      {subTab === "FAILED" && (
        <div style={{ maxHeight: 260, overflowY: "auto" }}>
          {failedLogs.map((l) => (
            <div key={l.log_id} style={{ fontSize: "0.78rem", padding: "0.3rem 0", borderBottom: "1px solid var(--border-subtle)" }}>
              <strong>{l.identifier}</strong> • {l.ip_address} • {l.reason} • {new Date(l.created_at).toLocaleString()}
            </div>
          ))}
        </div>
      )}

      {subTab === "AUDIT" && (
        <div style={{ maxHeight: 260, overflowY: "auto" }}>
          {auditLogs.map((l) => (
            <div key={l.log_id} style={{ fontSize: "0.78rem", padding: "0.3rem 0", borderBottom: "1px solid var(--border-subtle)" }}>
              <strong>{l.action_type}</strong> by {l.actor_godname || "SYSTEM"} on {l.target_type}:{l.target_id} • {new Date(l.created_at).toLocaleString()}
            </div>
          ))}
        </div>
      )}

      {subTab === "EXMACHINA" && <ExMachinaAdminPanel notify={notify} />}

      {deleteTarget && (
        <div className="modal-backdrop" onClick={() => setDeleteTarget(null)}>
          <div className="card modal-card" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <h4 style={{ marginTop: 0, color: "var(--rose)" }}>Delete {deleteTarget.godname}?</h4>
            <p style={{ fontSize: "0.84rem", color: "var(--text-muted)" }}>Type <strong>DELETE</strong> to permanently remove this account and all associated data.</p>
            <input className="input" value={deleteConfirm} onChange={(e) => setDeleteConfirm(e.target.value)} placeholder="Type DELETE to confirm" />
            <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.75rem" }}>
              <button type="button" className="btn btn-primary" disabled={deleteConfirm !== "DELETE"} onClick={async () => { await api.deleteAdminGod(deleteTarget.god_id, deleteConfirm); setDeleteTarget(null); notify("User deleted."); loadPanel("USERS"); }}>Confirm Delete</button>
              <button type="button" className="btn" onClick={() => setDeleteTarget(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
