import React, { useEffect, useState } from "react";
import { Gamepad2, Trophy, PlusCircle, Sparkles, Play, Code2, CheckCircle2, Clock } from "lucide-react";
import { api, resolveMediaUrl } from "../api";
import MediaUploadPicker from "./MediaUploadPicker";
import { getConceptGradient } from "../utils/cosmicArt";

const STARTER_GAME_HTML = `<!DOCTYPE html>
<html>
<head>
<style>
  body { margin: 0; background: radial-gradient(circle at top, #1e1b4b, #070913); color: #f8fafc; font-family: sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; }
  h2 { color: #f5c451; margin: 0 0 8px; }
  button { padding: 14px 28px; border-radius: 999px; border: none; background: linear-gradient(135deg, #f5c451, #d99b26); color: #090b14; font-weight: 800; font-size: 16px; cursor: pointer; }
  #status { margin-top: 12px; color: #38bdf8; font-weight: 700; }
</style>
</head>
<body>
  <h2>Star-Core Tap Challenge</h2>
  <p>Tap 10 times to charge the Star-Core and claim DP!</p>
  <button id="tap">Charge Core (0 / 10)</button>
  <div id="status"></div>
  <script>
    let count = 0;
    const btn = document.getElementById("tap");
    const status = document.getElementById("status");
    btn.onclick = () => {
      if (count >= 10) return;
      count++;
      btn.textContent = "Charge Core (" + count + " / 10)";
      if (count === 10) {
        status.textContent = "VICTORY! Sending win signal to GOD'S TALES...";
        window.parent.postMessage({ type: "GODS_TALES_GAME_WIN", score: 100 }, "*");
      }
    };
  </script>
</body>
</html>`;

export default function GameArcadeView({ activeGod, onRefreshDashboard, notify }) {
  const [games, setGames] = useState([]);
  const [highScores, setHighScores] = useState([]);
  const [concepts, setConcepts] = useState([]);
  const [activeGame, setActiveGame] = useState(null);
  const [showForge, setShowForge] = useState(false);

  // Deploy Game Form
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [conceptId, setConceptId] = useState("");
  const [runtimeType, setRuntimeType] = useState("SANDBOX_HTML");
  const [appUrl, setAppUrl] = useState("");
  const [htmlBundle, setHtmlBundle] = useState(STARTER_GAME_HTML);
  const [dpReward, setDpReward] = useState(5);
  const [dailyCap, setDailyCap] = useState(5);

  const loadAll = async () => {
    try {
      const [gRes, cRes] = await Promise.all([api.listGames(), api.getConcepts()]);
      const list = gRes.games || [];
      setGames(list);
      setHighScores(gRes.high_scores || []);
      const usableConcepts = (cRes.concepts || []).filter((c) => !c.is_admin_only);
      setConcepts(usableConcepts);
      if (!conceptId && usableConcepts.length > 0) setConceptId(usableConcepts[0].concept_id);
      if (!activeGame) {
        const firstApproved = list.find((g) => g.status === "APPROVED");
        if (firstApproved) setActiveGame(firstApproved);
      } else {
        const refreshed = list.find((g) => g.game_id === activeGame.game_id);
        if (refreshed) setActiveGame(refreshed);
      }
    } catch (err) {
      notify(err.message);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  // Listen for sandboxed iframe win messages
  useEffect(() => {
    const onMessage = async (event) => {
      if (!activeGame || event.data?.type !== "GODS_TALES_GAME_WIN") return;
      if (activeGame.status !== "APPROVED") {
        notify("Preview win! Once GOD approves this game, wins award real DP.");
        return;
      }
      try {
        const res = await api.recordGameWin(activeGame.game_id, {
          outcome: "WON",
          score: Number(event.data.score || 100)
        });
        notify(res.message);
        await Promise.all([loadAll(), onRefreshDashboard()]);
      } catch (err) {
        notify(err.message);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [activeGame]);

  const handleDeployGame = async (e) => {
    e.preventDefault();
    try {
      const res = await api.deployGame({
        title,
        description,
        concept_id: conceptId || undefined,
        runtime_type: runtimeType,
        app_url: appUrl,
        html_bundle: htmlBundle,
        dp_reward_per_win: Number(dpReward),
        daily_win_cap: Number(dailyCap)
      });
      notify(res.message);
      setTitle("");
      setDescription("");
      setShowForge(false);
      await loadAll();
    } catch (err) {
      notify(err.message);
    }
  };

  const gameLeaders = activeGame
    ? highScores.filter((h) => h.game_id === activeGame.game_id)
    : [];

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem", marginBottom: "1rem" }}>
        <div>
          <h2 style={{ margin: 0 }}><Gamepad2 size={22} color="var(--gold)" /> Celestial Game PaaS & Arcade</h2>
          <div style={{ fontSize: "0.84rem", color: "var(--text-muted)" }}>
            Play GOD-approved mini-games to earn Divine Power, or deploy your own HTML5 / Web game app for GOD approval
          </div>
        </div>
        <button className="btn btn-primary" onClick={() => setShowForge((v) => !v)}>
          <PlusCircle size={15} /> {showForge ? "Back to Arcade" : "Deploy New Game App"}
        </button>
      </div>

      {showForge && (
        <form onSubmit={handleDeployGame} className="card" style={{ borderColor: "var(--gold)" }}>
          <h3 style={{ marginTop: 0 }}><Code2 size={18} color="var(--gold)" /> Game PaaS Forge — Submit Your App</h3>
          <p style={{ fontSize: "0.84rem", color: "var(--text-muted)" }}>
            Submitted games start in <strong>PENDING_APPROVAL</strong>. Once <strong>GOD</strong> approves, all players can play and win DP!
            Call <code>window.parent.postMessage(&#123; type: "GODS_TALES_GAME_WIN", score &#125;, "*")</code> inside your game on victory.
          </p>

          <div className="grid-2">
            <div>
              <label className="label">Game Title</label>
              <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Nebula Drift" required />
              <label className="label">Concept Alignment</label>
              <select className="select" value={conceptId} onChange={(e) => setConceptId(e.target.value)}>
                {concepts.map((c) => <option key={c.concept_id} value={c.concept_id}>{c.name}</option>)}
              </select>
              <label className="label">Runtime Deployment Mode</label>
              <select className="select" value={runtimeType} onChange={(e) => setRuntimeType(e.target.value)}>
                <option value="SANDBOX_HTML">Inline HTML5 / JS App (Instant Sandbox)</option>
                <option value="UPLOADED_HTML">Upload .html Game File</option>
                <option value="EXTERNAL_URL">External Hosted Web App URL</option>
              </select>
            </div>
            <div>
              <label className="label">Description</label>
              <textarea className="textarea" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="How to play and win..." />
              <div className="grid-2" style={{ gap: "0.6rem" }}>
                <div>
                  <label className="label">DP Reward per Win</label>
                  <input className="input" type="number" min={1} max={25} value={dpReward} onChange={(e) => setDpReward(e.target.value)} />
                </div>
                <div>
                  <label className="label">Daily Win Cap / Player</label>
                  <input className="input" type="number" min={1} max={20} value={dailyCap} onChange={(e) => setDailyCap(e.target.value)} />
                </div>
              </div>
            </div>
          </div>

          {runtimeType === "SANDBOX_HTML" && (
            <div style={{ marginTop: "0.85rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <label className="label" style={{ marginTop: 0 }}>HTML5 / JS Bundle</label>
                <button type="button" className="btn btn-pill" onClick={() => setHtmlBundle(STARTER_GAME_HTML)}>
                  Load Starter Clicker Template
                </button>
              </div>
              <textarea
                className="textarea"
                rows={8}
                style={{ fontFamily: "monospace", fontSize: "0.8rem" }}
                value={htmlBundle}
                onChange={(e) => setHtmlBundle(e.target.value)}
                required
              />
            </div>
          )}

          {runtimeType === "UPLOADED_HTML" && (
            <div style={{ marginTop: "0.85rem" }}>
              <MediaUploadPicker
                accept=".html,text/html"
                label="Upload Single-File HTML5 Game (.html)"
                valueUrl={appUrl}
                mediaType="DOCUMENT"
                onUploaded={({ file_url }) => setAppUrl(file_url)}
                onUrlChange={setAppUrl}
                notify={notify}
              />
            </div>
          )}

          {runtimeType === "EXTERNAL_URL" && (
            <div style={{ marginTop: "0.85rem" }}>
              <label className="label">Hosted Game URL (HTTPS)</label>
              <input className="input" value={appUrl} onChange={(e) => setAppUrl(e.target.value)} placeholder="https://your-game-host.example" required />
            </div>
          )}

          <button className="btn btn-primary" type="submit" style={{ marginTop: "1rem" }}>
            Submit Game App for GOD Approval
          </button>
        </form>
      )}

      {/* Active Game Player Stage */}
      {activeGame && (
        <div className="theater-layout">
          <div className="card" style={{ marginBottom: 0 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.75rem" }}>
              <div>
                <span className={`badge ${activeGame.status === "APPROVED" ? "badge-emerald" : "badge-gold"}`}>
                  {activeGame.status === "APPROVED" ? <CheckCircle2 size={12} /> : <Clock size={12} />} {activeGame.status}
                </span>{" "}
                <span className="badge badge-cyan">{activeGame.concept_name || "Cosmos"}</span>{" "}
                <span className="badge badge-gold">+{Number(activeGame.dp_reward_per_win)} DP / Win</span>
                <h3 style={{ margin: "0.35rem 0 0.15rem" }}>{activeGame.title}</h3>
                <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                  Built by {activeGame.creator_godname} • Today's rewarded wins: {activeGame.my_rewarded_wins_today || 0}/{activeGame.daily_win_cap}
                </div>
              </div>
              {activeGame.runtime_type === "EXTERNAL_URL" && activeGame.status === "APPROVED" && (
                <button
                  className="btn btn-primary"
                  onClick={async () => {
                    const res = await api.recordGameWin(activeGame.game_id, { outcome: "WON", score: 100 });
                    notify(res.message);
                    await Promise.all([loadAll(), onRefreshDashboard()]);
                  }}
                >
                  Claim External Win (+{Number(activeGame.dp_reward_per_win)} DP)
                </button>
              )}
            </div>

            {activeGame.runtime_type === "SANDBOX_HTML" ? (
              <iframe
                key={activeGame.game_id}
                className="game-iframe"
                sandbox="allow-scripts"
                title={activeGame.title}
                srcDoc={activeGame.html_bundle}
              />
            ) : (
              <iframe
                key={activeGame.game_id}
                className="game-iframe"
                sandbox="allow-scripts allow-same-origin"
                title={activeGame.title}
                src={resolveMediaUrl(activeGame.app_url)}
              />
            )}

            <p style={{ fontSize: "0.86rem", color: "var(--text-muted)", margin: "0.65rem 0 0" }}>
              {activeGame.description}
            </p>
          </div>

          <div className="card" style={{ marginBottom: 0 }}>
            <h4 style={{ marginTop: 0 }}><Trophy size={16} color="var(--gold)" /> Game Leaderboard</h4>
            {gameLeaders.length === 0 ? (
              <p style={{ fontSize: "0.84rem", color: "var(--text-muted)" }}>No victories recorded yet. Be the first champion!</p>
            ) : (
              gameLeaders.map((h, i) => (
                <div key={`${h.player_godname}-${i}`} style={{ display: "flex", justifyContent: "space-between", padding: "0.45rem 0", borderBottom: "1px solid var(--border-subtle)", fontSize: "0.85rem" }}>
                  <span>#{i + 1} <strong>{h.player_godname}</strong></span>
                  <span style={{ color: "var(--gold)" }}>{h.top_score} pts ({h.wins} wins)</span>
                </div>
              ))
            )}
            <div style={{ marginTop: "1rem", fontSize: "0.8rem", color: "var(--text-muted)" }}>
              Total Plays: <strong>{activeGame.play_count}</strong> • Total Wins: <strong>{activeGame.win_count}</strong>
            </div>
          </div>
        </div>
      )}

      {/* Arcade Catalog */}
      <h3 style={{ marginTop: "1.25rem" }}><Sparkles size={17} color="var(--gold)" /> All Celestial Apps ({games.length})</h3>
      <div className="grid-3">
        {games.map((g) => (
          <div
            key={g.game_id}
            className="card card-interactive"
            style={{
              background: getConceptGradient(g.concept_name).background,
              borderColor: activeGame?.game_id === g.game_id ? "var(--gold)" : undefined
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.4rem" }}>
              <span className={`badge ${g.status === "APPROVED" ? "badge-emerald" : "badge-gold"}`}>{g.status}</span>
              <span className="badge badge-gold">+{Number(g.dp_reward_per_win)} DP</span>
            </div>
            <h4 style={{ margin: "0.5rem 0 0.25rem" }}>{g.title}</h4>
            <div style={{ fontSize: "0.78rem", color: "#cbd5e1", marginBottom: "0.4rem" }}>
              By {g.creator_godname} • {g.win_count} Wins
            </div>
            <p style={{ fontSize: "0.82rem", color: "var(--text-muted)", minHeight: 38 }}>{g.description}</p>
            <button className="btn btn-primary" style={{ width: "100%" }} onClick={() => setActiveGame(g)}>
              <Play size={14} /> {g.status === "APPROVED" ? "Play & Win DP" : "Preview Submission"}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
