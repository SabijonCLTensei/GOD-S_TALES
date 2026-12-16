import React, { useEffect, useState } from "react";
import { api } from "../api";

export default function SocialView({ dashboard, onOpenGod, onRefreshDashboard, notify }) {
  const [social, setSocial] = useState({ neighbors: [], angels: [], following: [], blocked: [] });
  const [angelTarget, setAngelTarget] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDesc, setTaskDesc] = useState("");
  const [taskReward, setTaskReward] = useState(20);
  const [submissionNote, setSubmissionNote] = useState("");

  const godId = dashboard.god.god_id;
  const followCost = dashboard.policies?.["OD-03_ANGEL_FOLLOW_COST"]?.dp_cost ?? 50;

  const loadSocial = async () => {
    try {
      const res = await api.getSocialOverview();
      setSocial(res);
      if (!angelTarget && (res.angels || []).length > 0) {
        setAngelTarget(res.angels[0].god_id);
      }
    } catch (err) {
      notify(err.message);
    }
  };

  useEffect(() => {
    loadSocial();
  }, []);

  const handleRespondNeighbor = async (neighborId, action) => {
    try {
      await api.respondNeighbor(neighborId, action);
      notify(`Neighbor request ${action.toLowerCase()}.`);
      await Promise.all([loadSocial(), onRefreshDashboard()]);
    } catch (err) {
      notify(err.message);
    }
  };

  const handleDelegate = async (e) => {
    e.preventDefault();
    if (!angelTarget || !taskTitle.trim() || !taskDesc.trim()) return;
    try {
      await api.delegateTask({
        angel_god_id: angelTarget,
        title: taskTitle.trim(),
        description: taskDesc.trim(),
        dp_reward: Number(taskReward)
      });
      setTaskTitle("");
      setTaskDesc("");
      notify("Delegated task assigned to Angel.");
      await onRefreshDashboard();
    } catch (err) {
      notify(err.message);
    }
  };

  const handleTaskAction = async (taskId, action) => {
    try {
      await api.updateTask(taskId, {
        action,
        submission_note: action === "SUBMIT" ? submissionNote || "Completed as decreed." : undefined
      });
      setSubmissionNote("");
      notify(`Task ${action.toLowerCase()}ed!`);
      await onRefreshDashboard();
    } catch (err) {
      notify(err.message);
    }
  };

  const pendingIncoming = social.neighbors.filter((n) => n.status === "PENDING" && n.addressee_god_id === godId);
  const acceptedNeighbors = social.neighbors.filter((n) => n.status === "ACCEPTED");

  return (
    <div>
      <h2>Neighbors, Angels & Task Delegation</h2>

      <div className="grid-2">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Neighbors (Mutual Friends)</h3>
          {pendingIncoming.length > 0 && (
            <div style={{ marginBottom: "1rem" }}>
              <strong style={{ color: "var(--gold)" }}>Pending Requests</strong>
              {pendingIncoming.map((n) => (
                <div key={n.neighbor_id} style={{ padding: "0.5rem 0", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span>{n.godname} ({n.primary_concept})</span>
                  <div style={{ display: "flex", gap: "0.4rem" }}>
                    <button className="btn btn-primary" onClick={() => handleRespondNeighbor(n.neighbor_id, "ACCEPTED")}>Accept</button>
                    <button className="btn" onClick={() => handleRespondNeighbor(n.neighbor_id, "DECLINED")}>Decline</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {acceptedNeighbors.length === 0 ? (
            <p style={{ color: "var(--text-muted)" }}>No Neighbors yet. Discover Gods in the Heavenly Realm.</p>
          ) : (
            acceptedNeighbors.map((n) => (
              <div key={n.neighbor_id} style={{ padding: "0.55rem 0", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <a href="#god" onClick={(e) => { e.preventDefault(); onOpenGod(n.god_id); }} style={{ color: "var(--text-main)", fontWeight: 700, textDecoration: "none" }}>
                    {n.godname}
                  </a>{" "}
                  <span className="badge badge-cyan">{n.primary_concept}</span>
                  <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>{n.domain_name}</div>
                </div>
                <button
                  className="btn"
                  onClick={async () => {
                    await api.removeNeighbor(n.god_id);
                    notify("Neighbor removed.");
                    loadSocial();
                  }}
                >
                  Remove
                </button>
              </div>
            ))
          )}
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Angels (Followers & Linked Concepts)</h3>
          <p style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
            Following costs {followCost} DP and atomically links the Angel's primary concept to your hierarchy.
          </p>
          {social.angels.length === 0 ? (
            <p style={{ color: "var(--text-muted)" }}>No Angels following you yet.</p>
          ) : (
            social.angels.map((a) => (
              <div key={a.follow_id} style={{ padding: "0.5rem 0", borderBottom: "1px solid var(--border-subtle)" }}>
                <strong>{a.godname}</strong> → Linked Concept: <span className="badge badge-cyan">{a.contributed_concept || "None"}</span>
              </div>
            ))
          )}

          <h4 style={{ marginTop: "1.15rem" }}>Gods I Follow ({social.following.length})</h4>
          {social.following.map((f) => (
            <div key={f.follow_id} style={{ padding: "0.45rem 0", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>{f.godname} ({f.primary_concept})</span>
              <button
                className="btn"
                onClick={async () => {
                  await api.unfollowAngel(f.god_id);
                  notify(`Unfollowed ${f.godname}.`);
                  loadSocial();
                  onRefreshDashboard();
                }}
              >
                Unfollow
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* TASK DELEGATION */}
      <div className="grid-2">
        <form onSubmit={handleDelegate} className="card">
          <h3 style={{ marginTop: 0 }}>Delegate Task to an Angel</h3>
          {social.angels.length === 0 ? (
            <p style={{ color: "var(--text-muted)" }}>Wait for a God to follow you as an Angel to delegate work.</p>
          ) : (
            <>
              <label className="label">Select Angel</label>
              <select className="select" value={angelTarget} onChange={(e) => setAngelTarget(e.target.value)}>
                {social.angels.map((a) => <option key={a.god_id} value={a.god_id}>{a.godname}</option>)}
              </select>
              <label className="label">Task Title</label>
              <input className="input" value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} placeholder="e.g. Chronicle the Tidal Archives" required />
              <label className="label">Instructions</label>
              <textarea className="textarea" rows={2} value={taskDesc} onChange={(e) => setTaskDesc(e.target.value)} required />
              <label className="label">DP Reward</label>
              <input className="input" type="number" min={1} max={500} value={taskReward} onChange={(e) => setTaskReward(e.target.value)} />
              <button className="btn btn-primary" type="submit" style={{ marginTop: "0.85rem" }}>Assign Mandate</button>
            </>
          )}
        </form>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Active & Completed Delegations</h3>
          {(dashboard.delegated_tasks || []).length === 0 ? (
            <p style={{ color: "var(--text-muted)" }}>No delegated tasks yet.</p>
          ) : (
            dashboard.delegated_tasks.map((t) => {
              const isAssigner = t.assigner_god_id === godId;
              const isAngel = t.angel_god_id === godId;
              return (
                <div key={t.task_id} style={{ padding: "0.65rem 0", borderBottom: "1px solid var(--border-subtle)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <strong>{t.title}</strong>
                    <span className="badge badge-gold">{t.status} • {t.dp_reward} DP</span>
                  </div>
                  <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                    {t.assigner_godname} → {t.angel_godname}: {t.description}
                  </div>
                  {t.submission_note && (
                    <div style={{ fontSize: "0.8rem", color: "var(--cyan)" }}>Submission: {t.submission_note}</div>
                  )}
                  {isAngel && t.status === "ASSIGNED" && (
                    <div style={{ display: "flex", gap: "0.4rem", marginTop: "0.4rem" }}>
                      <input className="input" style={{ marginTop: 0 }} placeholder="Submission note..." value={submissionNote} onChange={(e) => setSubmissionNote(e.target.value)} />
                      <button className="btn btn-primary" onClick={() => handleTaskAction(t.task_id, "SUBMIT")}>Submit</button>
                    </div>
                  )}
                  {isAssigner && (t.status === "ASSIGNED" || t.status === "SUBMITTED") && (
                    <div style={{ display: "flex", gap: "0.4rem", marginTop: "0.4rem" }}>
                      <button className="btn btn-primary" onClick={() => handleTaskAction(t.task_id, "APPROVE")}>Approve & Reward</button>
                      <button className="btn" onClick={() => handleTaskAction(t.task_id, "REJECT")}>Reject</button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
