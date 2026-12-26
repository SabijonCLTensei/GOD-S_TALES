import React, { useEffect, useState } from "react";
import { api, resolveMediaUrl } from "../api";

export default function AdminView({ notify, onRefreshDashboard }) {
  const [overview, setOverview] = useState(null);
  const [policyDrafts, setPolicyDrafts] = useState({});
  const [dpTargetGodId, setDpTargetGodId] = useState("");
  const [dpAction, setDpAction] = useState("CREATE");
  const [dpAmount, setDpAmount] = useState(100);
  const [dpReason, setDpReason] = useState("");
  const [gameDrafts, setGameDrafts] = useState({});
  const [previewGameId, setPreviewGameId] = useState(null);

  const loadAdmin = async () => {
    try {
      const res = await api.getAdminOverview();
      setOverview(res);
      setPolicyDrafts(res.policies || {});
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
    } catch (err) {
      notify(err.message);
    }
  };

  useEffect(() => {
    loadAdmin();
  }, []);

  if (!overview) return <p style={{ color: "var(--text-muted)" }}>Loading Platform Governance Console...</p>;

  const savePolicy = async (key) => {
    try {
      await api.updatePolicy(key, policyDrafts[key]);
      notify(`Updated ${key}`);
      loadAdmin();
    } catch (err) {
      notify(err.message);
    }
  };

  const handleAdjustDp = async (e) => {
    e.preventDefault();
    if (!dpTargetGodId) return;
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

  const [activeCategory, setActiveCategory] = useState("1. Platform Overview");

  const categories = [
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

  return (
    <div>
      <h2>Platform Governance — 13 Admin Categories</h2>

      <div style={{ display: "flex", gap: "0.4rem", overflowX: "auto", paddingBottom: "0.5rem", marginBottom: "1rem" }}>
        {categories.map((cat) => (
          <button
            key={cat}
            className={`btn ${activeCategory === cat ? "btn-primary" : ""}`}
            onClick={() => setActiveCategory(cat)}
            style={{ fontSize: "0.78rem", whiteSpace: "nowrap", flexShrink: 0 }}
          >
            {cat}
          </button>
        ))}
      </div>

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
          <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>TOTAL AVATARS</div>
          <div style={{ fontSize: "1.4rem", fontWeight: 800 }}>{overview.metrics.total_avatars}</div>
        </div>
        <div className="card" style={{ marginBottom: 0 }}>
          <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>TOTAL ISSUED DP</div>
          <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "var(--gold)" }}>{Number(overview.metrics.total_issued_dp).toFixed(1)}</div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Pending Concept Dictionary Submissions</h3>
          {overview.pending_concepts.length === 0 ? (
            <p style={{ color: "var(--text-muted)" }}>No pending concept proposals.</p>
          ) : (
            overview.pending_concepts.map((c) => (
              <div key={c.concept_id} style={{ padding: "0.55rem 0", borderBottom: "1px solid var(--border-subtle)" }}>
                <strong>{c.name}</strong> ({c.category})
                <div style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>{c.description}</div>
                <div style={{ display: "flex", gap: "0.4rem", marginTop: "0.4rem" }}>
                  <button className="btn btn-primary" onClick={async () => { await api.reviewConcept(c.concept_id, "APPROVED"); loadAdmin(); }}>Approve</button>
                  <button className="btn" onClick={async () => { await api.reviewConcept(c.concept_id, "REJECTED"); loadAdmin(); }}>Reject</button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Content & Safety Reports</h3>
          {overview.reports.length === 0 ? (
            <p style={{ color: "var(--text-muted)" }}>No open reports.</p>
          ) : (
            overview.reports.map((r) => (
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
            ))
          )}
        </div>
      </div>

      {/* SOVEREIGN DIVINE POWER CONTROL & GAME PaaS APPROVALS */}
      <div className="grid-2">
        <form onSubmit={handleAdjustDp} className="card" style={{ borderColor: "var(--gold)" }}>
          <h3 style={{ marginTop: 0 }}>Divine Power Sovereign Control (GOD Aspects)</h3>
          <p style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
            Exercise <strong>Creation</strong> (mint DP), <strong>Destruction</strong> (erase DP), or <strong>Modification</strong> (set exact DP balance).
          </p>
          <label className="label">Target God</label>
          <select className="select" value={dpTargetGodId} onChange={(e) => setDpTargetGodId(e.target.value)}>
            {(overview.gods || []).map((g) => (
              <option key={g.god_id} value={g.god_id}>
                {g.godname} (Current: {Number(g.dp_balance).toFixed(1)} DP)
              </option>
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
              <label className="label">{dpAction === "MODIFY" ? "New Exact Balance (DP)" : "DP Amount"}</label>
              <input className="input" type="number" min={0} step="0.1" value={dpAmount} onChange={(e) => setDpAmount(e.target.value)} required />
            </div>
          </div>
          <label className="label">Sovereign Decree / Reason</label>
          <input className="input" value={dpReason} onChange={(e) => setDpReason(e.target.value)} placeholder="e.g. Celestial tournament blessing" />
          <button className="btn btn-primary" type="submit" style={{ marginTop: "0.85rem" }}>
            Execute {dpAction} Divine Power
          </button>
        </form>

        <div className="card" style={{ borderColor: "var(--cyan)" }}>
          <h3 style={{ marginTop: 0 }}>Celestial Game PaaS App Approvals</h3>
          {(overview.games || []).length === 0 ? (
            <p style={{ color: "var(--text-muted)" }}>No PaaS game submissions yet.</p>
          ) : (
            (overview.games || []).map((gm) => {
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
                  <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                    Creator: {gm.creator_godname} • {gm.runtime_type}
                  </div>
                  <div style={{ fontSize: "0.82rem", margin: "0.25rem 0" }}>{gm.description}</div>

                  <div className="grid-2" style={{ gap: "0.5rem", marginTop: "0.4rem" }}>
                    <div>
                      <label className="label" style={{ marginTop: 0 }}>DP / Win</label>
                      <input
                        className="input"
                        style={{ marginTop: 0 }}
                        type="number"
                        min={0}
                        max={25}
                        value={draft.dp_reward_per_win}
                        onChange={(e) => setGameDrafts({
                          ...gameDrafts,
                          [gm.game_id]: { ...draft, dp_reward_per_win: Number(e.target.value) }
                        })}
                      />
                    </div>
                    <div>
                      <label className="label" style={{ marginTop: 0 }}>Daily Win Cap</label>
                      <input
                        className="input"
                        style={{ marginTop: 0 }}
                        type="number"
                        min={1}
                        max={20}
                        value={draft.daily_win_cap}
                        onChange={(e) => setGameDrafts({
                          ...gameDrafts,
                          [gm.game_id]: { ...draft, daily_win_cap: Number(e.target.value) }
                        })}
                      />
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: "0.4rem", marginTop: "0.5rem", flexWrap: "wrap" }}>
                    <button className="btn" onClick={() => setPreviewGameId(isPreviewing ? null : gm.game_id)}>
                      {isPreviewing ? "Hide Preview" : "Preview Sandbox"}
                    </button>
                    {gm.status !== "APPROVED" && (
                      <button
                        className="btn btn-primary"
                        onClick={async () => {
                          const res = await api.reviewPaaSGame(gm.game_id, {
                            status: "APPROVED",
                            review_note: "Approved by GOD.",
                            dp_reward_per_win: draft.dp_reward_per_win,
                            daily_win_cap: draft.daily_win_cap
                          });
                          notify(res.message);
                          loadAdmin();
                        }}
                      >
                        Approve Game
                      </button>
                    )}
                    {gm.status !== "REJECTED" && (
                      <button
                        className="btn"
                        onClick={async () => {
                          const res = await api.reviewPaaSGame(gm.game_id, {
                            status: "REJECTED",
                            review_note: "Needs revision.",
                            dp_reward_per_win: draft.dp_reward_per_win,
                            daily_win_cap: draft.daily_win_cap
                          });
                          notify(res.message);
                          loadAdmin();
                        }}
                      >
                        Reject
                      </button>
                    )}
                  </div>

                  {isPreviewing && (
                    <div style={{ marginTop: "0.6rem" }}>
                      {gm.runtime_type === "SANDBOX_HTML" ? (
                        <iframe
                          className="game-iframe"
                          style={{ height: 260 }}
                          sandbox="allow-scripts"
                          title={`Preview ${gm.title}`}
                          srcDoc={gm.html_bundle}
                        />
                      ) : (
                        <iframe
                          className="game-iframe"
                          style={{ height: 260 }}
                          sandbox="allow-scripts allow-same-origin"
                          title={`Preview ${gm.title}`}
                          src={resolveMediaUrl(gm.app_url)}
                        />
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* MODIFICATION: OPEN CONFIGURATION REGISTER */}
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Open Configuration Policies (OD-01 – OD-10)</h3>
        <div className="grid-2">
          {Object.entries(policyDrafts).map(([key, val]) => (
            <div key={key} style={{ padding: "0.6rem", background: "var(--bg-elevated)", borderRadius: 10 }}>
              <strong style={{ fontSize: "0.82rem", color: "var(--gold)" }}>{key}</strong>
              <textarea
                className="textarea"
                rows={2}
                value={typeof val === "string" ? val : JSON.stringify(val)}
                onChange={(e) => {
                  try {
                    const parsed = JSON.parse(e.target.value);
                    setPolicyDrafts({ ...policyDrafts, [key]: parsed });
                  } catch {
                    setPolicyDrafts({ ...policyDrafts, [key]: e.target.value });
                  }
                }}
              />
              <button className="btn" style={{ marginTop: "0.4rem" }} onClick={() => savePolicy(key)}>Save {key.split("_")[0]}</button>
            </div>
          ))}
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>God Accounts</h3>
          {overview.gods.map((g) => (
            <div key={g.god_id} style={{ padding: "0.45rem 0", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.85rem" }}>
              <span><strong>{g.godname}</strong> ({g.status}) • {Number(g.dp_balance).toFixed(0)} DP</span>
              {!g.is_admin && (
                <button
                  className="btn"
                  onClick={async () => {
                    await api.setGodStatus(g.god_id, g.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE");
                    loadAdmin();
                  }}
                >
                  {g.status === "ACTIVE" ? "Suspend" : "Restore"}
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Audit Log</h3>
          <div style={{ maxHeight: 260, overflowY: "auto" }}>
            {overview.audit_logs.map((a) => (
              <div key={a.audit_id} style={{ fontSize: "0.8rem", padding: "0.35rem 0", borderBottom: "1px solid var(--border-subtle)" }}>
                <strong>{a.action_type}</strong> by {a.actor_godname || "System"} on {a.target_type} ({a.target_id.slice(0, 8)}…)
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
