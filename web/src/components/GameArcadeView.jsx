import React, { useEffect, useRef, useState } from "react";
import { Gamepad2, Trophy, PlusCircle, Sparkles, Play, Code2, CheckCircle2, Clock, Maximize2, Minimize2, History, Search, AlertTriangle, RefreshCw } from "lucide-react";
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

export default function GameArcadeView({ activeGod, initialGameId = null, onRefreshDashboard, notify }) {
  const [games, setGames] = useState([]);
  const [highScores, setHighScores] = useState([]);
  const [concepts, setConcepts] = useState([]);
  const [activeGame, setActiveGame] = useState(null);
  const [showForge, setShowForge] = useState(false);
  const [activeSession, setActiveSession] = useState(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [leaderPeriod, setLeaderPeriod] = useState("all");
  const [periodLeaders, setPeriodLeaders] = useState([]);
  const [gameHistory, setGameHistory] = useState([]);
  const [showHistory, setShowHistory] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [gameLoading, setGameLoading] = useState(false);
  const [gameLoadError, setGameLoadError] = useState("");
  const [reloadNonce, setReloadNonce] = useState(0);
  const iframeRef = useRef(null);

  // Deploy Game Form
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [conceptId, setConceptId] = useState("");
  const [runtimeType, setRuntimeType] = useState("SANDBOX_HTML");
  const [category, setCategory] = useState("CASUAL");
  const [orientation, setOrientation] = useState("RESPONSIVE");
  const [controlsHint, setControlsHint] = useState("");
  const [version, setVersion] = useState("1.0.0");
  const [appUrl, setAppUrl] = useState("");
  const [htmlBundle, setHtmlBundle] = useState(STARTER_GAME_HTML);
  const [dpReward, setDpReward] = useState(5);
  const [dailyCap, setDailyCap] = useState(5);

  const loadAll = async (cat = categoryFilter, q = searchQuery) => {
    try {
      const [gRes, cRes, lbRes, histRes] = await Promise.all([
        api.listGames({ category: cat, q: q.trim() }),
        api.getConcepts(),
        api.getGameLeaderboards(leaderPeriod, activeGame?.game_id || "").catch(() => ({ leaderboard: [] })),
        api.getGameHistory(20).catch(() => ({ history: [] }))
      ]);
      const list = gRes.games || [];
      setGames(list);
      setHighScores(gRes.high_scores || []);
      setPeriodLeaders(lbRes.leaderboard || []);
      setGameHistory(histRes.history || []);
      const usableConcepts = (cRes.concepts || []).filter((c) => !c.is_admin_only);
      setConcepts(usableConcepts);
      if (!conceptId && usableConcepts.length > 0) setConceptId(usableConcepts[0].concept_id);
      if (initialGameId) {
        const target = list.find((g) => g.game_id === initialGameId);
        if (target) setActiveGame(target);
        else notify("Referenced game is no longer available.");
      } else if (!activeGame) {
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
    loadAll(categoryFilter, searchQuery);
  }, [categoryFilter, leaderPeriod, initialGameId]);

  useEffect(() => {
    if (!activeGame?.game_id) return;
    api.getGameLeaderboards(leaderPeriod, activeGame.game_id)
      .then((lbRes) => setPeriodLeaders(lbRes.leaderboard || []))
      .catch(() => {});
  }, [activeGame?.game_id, leaderPeriod]);

  // Issue single-use server game session nonce & reset loading state when active game changes
  useEffect(() => {
    setGameLoadError("");
    if (!activeGame) {
      setGameLoading(false);
      setActiveSession(null);
      return;
    }
    const isSandbox = activeGame.runtime_type === "SANDBOX_HTML";
    const hasSrc = isSandbox ? Boolean(activeGame.html_bundle) : Boolean(activeGame.app_url);
    if (!hasSrc) {
      setGameLoading(false);
      setGameLoadError(`This game (${activeGame.runtime_type || "UNKNOWN"}) has no playable bundle or URL configured.`);
    } else if (activeGame.runtime_supported === false) {
      setGameLoading(false);
      setGameLoadError(`Runtime type "${activeGame.runtime_type}" is not supported in this Arcade.`);
    } else {
      setGameLoading(true);
    }

    if (activeGame.status !== "APPROVED") {
      setActiveSession(null);
      return undefined;
    }
    api.startGameSession(activeGame.game_id)
      .then((res) => setActiveSession(res.session || null))
      .catch(() => setActiveSession(null));

    const timer = setTimeout(() => {
      setGameLoading((still) => {
        if (still) setGameLoadError("Game timed out while loading (10s). Check its URL, CORS headers, or click Retry.");
        return false;
      });
    }, 10_000);
    return () => clearTimeout(timer);
  }, [activeGame?.game_id, reloadNonce]);

  // Listen for sandboxed iframe win messages (strictly validates event.source against our iframe!)
  useEffect(() => {
    const onMessage = async (event) => {
      if (!activeGame || event.data?.type !== "GODS_TALES_GAME_WIN") return;
      if (iframeRef.current && event.source !== iframeRef.current.contentWindow) return;
      if (activeGame.status !== "APPROVED") {
        notify("Preview win! Once GOD approves this game, wins award real DP.");
        return;
      }
      try {
        const payload = {
          outcome: "WON",
          score: Number(event.data.score || 100),
          ...(activeSession ? { session_id: activeSession.session_id, nonce: activeSession.nonce } : {})
        };
        const res = await api.recordGameWin(activeGame.game_id, payload);
        notify(res.message);
        setActiveSession(null);
        api.startGameSession(activeGame.game_id).then((r) => setActiveSession(r.session || null)).catch(() => {});
        await Promise.all([loadAll(), onRefreshDashboard()]);
      } catch (err) {
        notify(err.message);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [activeGame, activeSession]);

  const handleDeployGame = async (e) => {
    e.preventDefault();
    try {
      const res = await api.deployGame({
        title,
        description,
        concept_id: conceptId || undefined,
        runtime_type: runtimeType,
        category,
        orientation,
        controls_hint: controlsHint,
        version,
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
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <button className="btn" onClick={() => setShowHistory((v) => !v)}>
            <History size={15} /> {showHistory ? "Hide History" : `History (${gameHistory.length})`}
          </button>
          <button className="btn btn-primary" onClick={() => setShowForge((v) => !v)}>
            <PlusCircle size={15} /> {showForge ? "Back to Arcade" : "Deploy / Import Game"}
          </button>
        </div>
      </div>

      {/* Category Filter & Search */}
      <div className="card" style={{ marginBottom: "1rem", padding: "0.75rem 1rem" }}>
        <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", marginBottom: "0.6rem" }}>
          {["ALL", "ACTION", "PUZZLE", "CASUAL", "STRATEGY", "MULTIPLAYER", "ARCADE", "COMMUNITY"].map((cat) => (
            <button key={cat} type="button" className={`btn btn-pill ${categoryFilter === cat ? "btn-primary" : ""}`} style={{ padding: "0.26rem 0.7rem", fontSize: "0.76rem" }} onClick={() => setCategoryFilter(cat)}>
              {cat}
            </button>
          ))}
        </div>
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <input className="input" style={{ flex: 1, minWidth: 180, marginTop: 0 }} placeholder="Search Arcade games..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") loadAll(categoryFilter, searchQuery); }} />
          <button className="btn btn-primary" onClick={() => loadAll(categoryFilter, searchQuery)}><Search size={14} /> Search</button>
        </div>
      </div>

      {showHistory && (
        <div className="card" style={{ marginBottom: "1rem" }}>
          <h4 style={{ marginTop: 0 }}><History size={15} color="var(--gold)" /> My Recently Played Games</h4>
          {gameHistory.length === 0 ? <p style={{ color: "var(--text-muted)", margin: 0 }}>No games played yet.</p> : (
            gameHistory.map((h) => (
              <div key={h.play_id} style={{ display: "flex", justifyContent: "space-between", padding: "0.4rem 0", borderBottom: "1px solid var(--border-subtle)", fontSize: "0.84rem" }}>
                <span><strong>{h.game_title}</strong> ({h.outcome}) • Score: {h.score}</span>
                <span style={{ color: "var(--gold)" }}>{Number(h.dp_awarded) > 0 ? `+${h.dp_awarded} DP` : "—"}</span>
              </div>
            ))
          )}
        </div>
      )}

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
                <option value="UPLOADED_HTML">Upload .html Game File (Drag & Drop)</option>
                <option value="WASM_WEB">WebAssembly / Rust / C++ Web Package</option>
                <option value="UNITY_WEBGL">Unity WebGL Export URL</option>
                <option value="GODOT_HTML5">Godot HTML5 Export URL</option>
                <option value="EXTERNAL_URL">External Hosted Web App URL</option>
              </select>
              <div className="grid-2" style={{ gap: "0.6rem" }}>
                <div>
                  <label className="label">Category</label>
                  <select className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
                    {["CASUAL", "ACTION", "PUZZLE", "STRATEGY", "MULTIPLAYER", "ARCADE", "COMMUNITY"].map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Orientation</label>
                  <select className="select" value={orientation} onChange={(e) => setOrientation(e.target.value)}>
                    <option value="RESPONSIVE">Responsive</option>
                    <option value="PORTRAIT">Portrait</option>
                    <option value="LANDSCAPE">Landscape</option>
                  </select>
                </div>
              </div>
              <div
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={async (e) => {
                  e.preventDefault();
                  setDragOver(false);
                  const file = e.dataTransfer?.files?.[0];
                  if (!file) return;
                  if (file.name.toLowerCase().endsWith(".html") || file.type === "text/html") {
                    const txt = await file.text();
                    setHtmlBundle(txt);
                    setRuntimeType("SANDBOX_HTML");
                    if (!title) setTitle(file.name.replace(/\.html?$/i, ""));
                    notify(`Loaded "${file.name}" into inline HTML5 sandbox!`);
                  } else {
                    notify("Drop an .html game file (or use Uploaded URL for WASM/Unity/Godot exports).");
                  }
                }}
                style={{
                  marginTop: "0.6rem",
                  padding: "0.75rem",
                  borderRadius: 12,
                  border: `1.5px dashed ${dragOver ? "var(--gold)" : "var(--border-subtle)"}`,
                  background: dragOver ? "rgba(250,206,21,0.08)" : "transparent",
                  fontSize: "0.8rem",
                  color: "var(--text-muted)",
                  textAlign: "center"
                }}
              >
                Drag &amp; drop an <strong>.html</strong> game file here to auto-import (no backend execution)
              </div>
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
                <div>
                  <label className="label">Version</label>
                  <input className="input" value={version} onChange={(e) => setVersion(e.target.value)} placeholder="1.0.0" />
                </div>
                <div>
                  <label className="label">Controls Hint</label>
                  <input className="input" value={controlsHint} onChange={(e) => setControlsHint(e.target.value)} placeholder="Tap / Arrow Keys" />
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

          {(runtimeType === "EXTERNAL_URL" || runtimeType === "WASM_WEB" || runtimeType === "UNITY_WEBGL" || runtimeType === "GODOT_HTML5") && (
            <div style={{ marginTop: "0.85rem" }}>
              <label className="label">
                {runtimeType === "WASM_WEB"
                  ? "WebAssembly / Compiled Web Export URL (HTTPS)"
                  : runtimeType === "UNITY_WEBGL"
                  ? "Unity WebGL index.html URL (HTTPS)"
                  : runtimeType === "GODOT_HTML5"
                  ? "Godot HTML5 Export URL (HTTPS)"
                  : "Hosted Game URL (HTTPS)"}
              </label>
              <input className="input" value={appUrl} onChange={(e) => setAppUrl(e.target.value)} placeholder="https://your-game-host.example/index.html" required />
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
                    try {
                      let sess = activeSession;
                      if (!sess) {
                        const sr = await api.startGameSession(activeGame.game_id);
                        sess = sr.session;
                      }
                      const res = await api.recordGameWin(activeGame.game_id, {
                        outcome: "WON",
                        score: 100,
                        session_id: sess?.session_id,
                        nonce: sess?.nonce
                      });
                      notify(res.message);
                      setActiveSession(null);
                      api.startGameSession(activeGame.game_id).then((r) => setActiveSession(r.session || null)).catch(() => {});
                      await Promise.all([loadAll(), onRefreshDashboard()]);
                    } catch (err) {
                      notify(err.message);
                    }
                  }}
                >
                  Claim External Win (+{Number(activeGame.dp_reward_per_win)} DP)
                </button>
              )}
            </div>

            <div style={{ position: "relative", width: "100%", minHeight: 380, borderRadius: 12, overflow: "hidden", background: "#0d1224", border: "1px solid var(--border-subtle)" }}>
              {gameLoadError ? (
                <div style={{ padding: "3rem 1.5rem", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: "0.75rem" }}>
                  <AlertTriangle size={34} color="#f59e0b" />
                  <h4 style={{ margin: 0 }}>Unable to launch {activeGame.title}</h4>
                  <p style={{ margin: 0, maxWidth: 440, color: "var(--text-muted)", fontSize: "0.86rem" }}>{gameLoadError}</p>
                  <button className="btn btn-primary" onClick={() => setReloadNonce((n) => n + 1)}>
                    <RefreshCw size={14} /> Retry Launch
                  </button>
                </div>
              ) : activeGame.runtime_type === "SANDBOX_HTML" ? (
                <iframe
                  ref={iframeRef}
                  key={`${activeGame.game_id}-${reloadNonce}`}
                  className="game-iframe"
                  sandbox="allow-scripts"
                  title={activeGame.title}
                  srcDoc={activeGame.html_bundle}
                  onLoad={() => setGameLoading(false)}
                  onError={() => { setGameLoading(false); setGameLoadError("Sandbox failed to render this HTML5 game."); }}
                  style={{
                    background: "#0d1224",
                    ...(fullscreen ? { position: "fixed", inset: 0, width: "100vw", height: "100dvh", zIndex: 9998, borderRadius: 0 } : {})
                  }}
                />
              ) : (
                <iframe
                  ref={iframeRef}
                  key={`${activeGame.game_id}-${reloadNonce}`}
                  className="game-iframe"
                  sandbox="allow-scripts allow-same-origin allow-pointer-lock"
                  allow="autoplay; fullscreen; gamepad"
                  title={activeGame.title}
                  src={resolveMediaUrl(activeGame.app_url)}
                  onLoad={() => setGameLoading(false)}
                  onError={() => { setGameLoading(false); setGameLoadError("Failed to load external game URL. Verify the host allows embedding."); }}
                  style={{
                    background: "#0d1224",
                    ...(fullscreen ? { position: "fixed", inset: 0, width: "100vw", height: "100dvh", zIndex: 9998, borderRadius: 0 } : {})
                  }}
                />
              )}

              {gameLoading && !gameLoadError && (
                <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "rgba(13,18,36,0.92)", gap: "0.65rem", pointerEvents: "none" }}>
                  <RefreshCw size={26} color="var(--gold)" />
                  <span style={{ fontSize: "0.86rem", color: "#e2e8f0" }}>Loading {activeGame.title}…</span>
                </div>
              )}
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "0.5rem", gap: "0.5rem", flexWrap: "wrap" }}>
              <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                {activeGame.category || "CASUAL"} • {activeGame.orientation || "RESPONSIVE"} • v{activeGame.version || "1.0.0"}
                {activeGame.controls_hint ? ` • Controls: ${activeGame.controls_hint}` : ""}
                {activeSession ? " • Signed Session Active" : " • Preview"}
              </span>
              <div style={{ display: "flex", gap: "0.4rem" }}>
                <button className="btn btn-pill" onClick={() => setReloadNonce((n) => n + 1)}><RefreshCw size={13} /> Reload</button>
                <button className="btn btn-pill" onClick={() => setFullscreen((f) => !f)} style={fullscreen ? { position: "fixed", top: 14, right: 14, zIndex: 9999 } : undefined}>
                  {fullscreen ? <><Minimize2 size={14} /> Exit Fullscreen</> : <><Maximize2 size={14} /> Fullscreen</>}
                </button>
              </div>
            </div>

            <p style={{ fontSize: "0.86rem", color: "var(--text-muted)", margin: "0.65rem 0 0" }}>
              {activeGame.description}
            </p>
          </div>

          <div className="card" style={{ marginBottom: 0 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem", gap: "0.4rem" }}>
              <h4 style={{ margin: 0 }}><Trophy size={16} color="var(--gold)" /> Leaderboard</h4>
              <select className="select" style={{ width: 112, marginTop: 0, padding: "0.25rem 0.45rem", fontSize: "0.76rem" }} value={leaderPeriod} onChange={(e) => setLeaderPeriod(e.target.value)}>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="all">All-Time</option>
              </select>
            </div>
            {(periodLeaders.length > 0 ? periodLeaders : gameLeaders).length === 0 ? (
              <p style={{ fontSize: "0.84rem", color: "var(--text-muted)" }}>No victories recorded yet. Be the first champion!</p>
            ) : (
              (periodLeaders.length > 0 ? periodLeaders : gameLeaders).slice(0, 10).map((h, i) => (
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
