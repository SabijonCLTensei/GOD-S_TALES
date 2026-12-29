import React, { useEffect, useState } from "react";
import { api } from "../api";

const BOOL_TOGGLES = [
  ["ENABLE_FEED_INTERACTIONS", "Heavenly Feed Interactions"],
  ["ENABLE_AUTONOMOUS_POSTS", "Autonomous Heavenly Posts"],
  ["ENABLE_AUTONOMOUS_STORIES", "Autonomous 24h Stories"],
  ["ENABLE_WORLD_INTERACTIONS", "World Tales / Chapters / Convo"],
  ["ENABLE_AUTO_WORLD_JOIN", "Auto-Join Public Worlds"],
  ["ENABLE_DP_GIFTS", "Autonomous 10:100 DP Gifts"],
  ["ENABLE_VISION", "Vision Mode (--mmproj)"]
];

const NUM_FIELDS = [
  ["MAX_BULK_COMMENTS_PER_CMD", "Max Bulk Comments / Cmd"],
  ["MAX_FEED_COMMENTS_PER_HOUR", "Max Feed Comments / Hr"],
  ["MAX_AUTO_POSTS_PER_DAY", "Max Auto Posts / Day"],
  ["MAX_AUTO_STORIES_PER_DAY", "Max Auto Stories / Day"],
  ["OWN_WORLD_INTERVAL_MS", "Own World Interval (ms)"],
  ["OTHER_WORLD_INTERVAL_MS", "Other World Interval (ms)"],
  ["MIN_DP_RESERVE", "Min DP Reserve"],
  ["MAX_GIFT_DP_PER_DAY", "Max Gift DP / Day"],
  ["MAX_FOLLOW_DP_PER_DAY", "Max Follow DP / Day"]
];

const QUICK_TRIGGERS = [
  ["COMMENT_ALL_POSTS", "Comment All Posts"],
  ["REACT_ALL_POSTS", "React All Posts"],
  ["CREATE_POST", "Publish Heavenly Post"],
  ["CREATE_STORY", "Post 24h Story"],
  ["OWN_WORLD_TALE", "Write Tale (Own World)"],
  ["OWN_WORLD_CHAPTER", "Add Chapter (Own World)"],
  ["OWN_WORLD_CONVO", "Post Convo (Own World)"],
  ["OWN_WORLD_IDEA", "Propose Idea (Own World)"],
  ["VIEW_STORIES", "View Active Stories"],
  ["CLAIM_CHECKIN", "Claim Check-In"],
  ["CHECK_TASKS", "Check Delegated Tasks"],
  ["ACCEPT_INVITATIONS", "Accept World Invites"],
  ["OTHER_WORLD_CYCLE", "Explore Other Worlds"],
  ["FEED_CYCLE", "Run Feed Cycle"],
  ["GET_STATUS", "Log Status"]
];

export default function ExMachinaAdminPanel({ notify }) {
  const [status, setStatus] = useState(null);
  const [configDraft, setConfigDraft] = useState({});
  const [topic, setTopic] = useState("");
  const [targetName, setTargetName] = useState("");
  const [worldName, setWorldName] = useState("");
  const [customCmd, setCustomCmd] = useState("");
  const [busy, setBusy] = useState("");
  const [autoRefresh, setAutoRefresh] = useState(true);

  const load = async (syncDraft = false) => {
    try {
      const res = await api.getAdminExMachina();
      setStatus(res);
      if (syncDraft || Object.keys(configDraft).length === 0) {
        setConfigDraft(res.config || {});
      }
    } catch (err) {
      notify(err.message);
    }
  };

  useEffect(() => {
    load(true);
  }, []);

  useEffect(() => {
    if (!autoRefresh) return undefined;
    const id = setInterval(() => load(false), 5000);
    return () => clearInterval(id);
  }, [autoRefresh]);

  const runControl = async (action, label) => {
    setBusy(action);
    try {
      const res = await api.controlAdminExMachina(action);
      notify(res.message || `${label} done.`);
      setTimeout(() => load(false), 1200);
    } catch (err) {
      notify(err.message);
    } finally {
      setBusy("");
    }
  };

  const trigger = async (action, extra = {}) => {
    setBusy(action);
    try {
      const res = await api.triggerAdminExMachina({
        action,
        topic: topic.trim(),
        targetName: targetName.trim(),
        worldName: worldName.trim(),
        ...extra
      });
      notify(res.message || `Queued ${action}.`);
      setTimeout(() => load(false), 1000);
    } catch (err) {
      notify(err.message);
    } finally {
      setBusy("");
    }
  };

  const saveConfig = async () => {
    setBusy("SAVE_CONFIG");
    try {
      const res = await api.updateAdminExMachinaConfig(configDraft, true);
      notify(res.message || "Config saved & bot restarted.");
      setConfigDraft(res.config || configDraft);
      setTimeout(() => load(false), 1500);
    } catch (err) {
      notify(err.message);
    } finally {
      setBusy("");
    }
  };

  const s = status?.stateSummary;

  return (
    <div style={{ display: "grid", gap: "0.85rem" }}>
      {/* Status Summary */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "0.5rem" }}>
        <div className="card" style={{ marginBottom: 0, padding: "0.6rem" }}>
          <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>LLM (127.0.0.1:8088)</div>
          <strong style={{ color: status?.llmHealthy ? "#4ade80" : "var(--rose)" }}>
            {status?.llmHealthy ? "ONLINE" : "OFFLINE"}
          </strong>
          {status?.llamaPid ? <span style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}> (PID {status.llamaPid})</span> : null}
        </div>
        <div className="card" style={{ marginBottom: 0, padding: "0.6rem" }}>
          <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>Bot Process</div>
          <strong style={{ color: status?.botRunning ? "#4ade80" : "var(--rose)" }}>
            {status?.botRunning ? "RUNNING" : "STOPPED"}
          </strong>
          {status?.botPid ? <span style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}> (PID {status.botPid})</span> : null}
        </div>
        <div className="card" style={{ marginBottom: 0, padding: "0.6rem" }}>
          <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>Queue / Activity</div>
          <strong>{status?.queueLength || 0} queued</strong>
          <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>
            {s ? `${s.commentedPostsCount} cmts • ${s.viewedStoriesCount} stories` : "No state yet"}
          </div>
        </div>
        <div className="card" style={{ marginBottom: 0, padding: "0.6rem" }}>
          <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>Today (24h)</div>
          <strong>{s ? `${s.autoPosts24h} posts • ${s.autoStories24h} stories` : "—"}</strong>
          <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>
            {s ? `Gift: ${s.giftDpToday?.amount || 0} DP • Check-in: ${s.lastCheckinDate || "—"}` : ""}
          </div>
        </div>
      </div>

      {/* Lifecycle Controls */}
      <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap", alignItems: "center" }}>
        <button type="button" className="btn btn-primary" disabled={Boolean(busy)} onClick={() => runControl("START", "Start")}>Start</button>
        <button type="button" className="btn" disabled={Boolean(busy)} onClick={() => runControl("STOP", "Stop")} style={{ color: "var(--rose)" }}>Stop</button>
        <button type="button" className="btn" disabled={Boolean(busy)} onClick={() => runControl("RESTART_BOT", "Restart Bot")}>Restart Bot</button>
        <button type="button" className="btn" disabled={Boolean(busy)} onClick={() => runControl("RESTART", "Restart All")}>Restart All</button>
        <button type="button" className="btn" disabled={Boolean(busy)} onClick={() => runControl("CLEAR_LOGS", "Clear Logs")}>Clear Logs</button>
        <button type="button" className="btn" disabled={Boolean(busy)} onClick={() => runControl("RESET_SEEN", "Reset Seen Cache")}>Reset Seen</button>
        <button type="button" className="btn" onClick={() => load(true)}>Refresh</button>
        <label style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginLeft: "auto", display: "flex", alignItems: "center", gap: 4 }}>
          <input type="checkbox" checked={autoRefresh} onChange={(e) => setAutoRefresh(e.target.checked)} /> Auto-refresh
        </label>
      </div>

      {/* Action Triggers */}
      <div className="card" style={{ marginBottom: 0 }}>
        <h4 style={{ marginTop: 0, color: "var(--cyan)" }}>Instant GOD Command Triggers</h4>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "0.4rem", marginBottom: "0.55rem" }}>
          <input className="input" style={{ marginTop: 0 }} placeholder="Optional topic…" value={topic} onChange={(e) => setTopic(e.target.value)} />
          <input className="input" style={{ marginTop: 0 }} placeholder="Optional target God…" value={targetName} onChange={(e) => setTargetName(e.target.value)} />
          <input className="input" style={{ marginTop: 0 }} placeholder="Optional World name…" value={worldName} onChange={(e) => setWorldName(e.target.value)} />
        </div>
        <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap", marginBottom: "0.55rem" }}>
          {QUICK_TRIGGERS.map(([action, label]) => (
            <button key={action} type="button" className="btn btn-pill" disabled={Boolean(busy)} onClick={() => trigger(action)} style={{ fontSize: "0.73rem" }}>
              {label}
            </button>
          ))}
        </div>
        <div style={{ display: "flex", gap: "0.4rem" }}>
          <input
            className="input"
            style={{ marginTop: 0, flex: 1 }}
            placeholder="Custom instruction (e.g. 'Write a story about the drowned clocktower')…"
            value={customCmd}
            onChange={(e) => setCustomCmd(e.target.value)}
          />
          <button
            type="button"
            className="btn btn-primary"
            disabled={Boolean(busy) || !customCmd.trim()}
            onClick={() => { trigger("CUSTOM_CMD", { text: customCmd.trim() }); setCustomCmd(""); }}
          >
            Send Command
          </button>
        </div>
      </div>

      {/* Config Editor */}
      <div className="card" style={{ marginBottom: 0 }}>
        <h4 style={{ marginTop: 0, color: "var(--gold)" }}>Ex Machina Behavior & Guardrails (.env)</h4>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "0.35rem", marginBottom: "0.6rem" }}>
          {BOOL_TOGGLES.map(([key, label]) => (
            <label key={key} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.8rem" }}>
              <input
                type="checkbox"
                checked={Boolean(configDraft[key])}
                onChange={(e) => setConfigDraft((d) => ({ ...d, [key]: e.target.checked }))}
              />
              {label}
            </label>
          ))}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))", gap: "0.45rem", marginBottom: "0.6rem" }}>
          <div>
            <label style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>Trusted Commanders</label>
            <input className="input" style={{ marginTop: 2 }} value={configDraft.TRUSTED_COMMANDERS || ""} onChange={(e) => setConfigDraft((d) => ({ ...d, TRUSTED_COMMANDERS: e.target.value }))} />
          </div>
          <div>
            <label style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>Own World Name</label>
            <input className="input" style={{ marginTop: 2 }} value={configDraft.BOT_WORLD_NAME || ""} onChange={(e) => setConfigDraft((d) => ({ ...d, BOT_WORLD_NAME: e.target.value }))} />
          </div>
          {NUM_FIELDS.map(([key, label]) => (
            <div key={key}>
              <label style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>{label}</label>
              <input
                type="number"
                className="input"
                style={{ marginTop: 2 }}
                value={configDraft[key] ?? ""}
                onChange={(e) => setConfigDraft((d) => ({ ...d, [key]: Number(e.target.value) }))}
              />
            </div>
          ))}
        </div>
        <button type="button" className="btn btn-primary" disabled={busy === "SAVE_CONFIG"} onClick={saveConfig}>
          {busy === "SAVE_CONFIG" ? "Saving…" : "Save Config & Restart Bot"}
        </button>
      </div>

      {/* Live Logs */}
      <div className="card" style={{ marginBottom: 0 }}>
        <h4 style={{ marginTop: 0 }}>Live Logs (last 80 lines)</h4>
        <pre style={{
          maxHeight: 260,
          overflowY: "auto",
          background: "rgba(0,0,0,0.45)",
          border: "1px solid var(--border-subtle)",
          borderRadius: 8,
          padding: "0.65rem",
          fontSize: "0.72rem",
          lineHeight: 1.45,
          whiteSpace: "pre-wrap",
          wordBreak: "break-word",
          margin: 0
        }}>
          {(status?.recentLogs || []).length > 0 ? status.recentLogs.join("\n") : "No logs yet."}
        </pre>
      </div>
    </div>
  );
}
