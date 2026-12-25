import React, { useEffect, useMemo, useState } from "react";
import {
  Crown, Globe, Sparkles, Users, Coins, Compass, Shield, LogOut, Gamepad2, History
} from "lucide-react";
import { api, getToken, setToken, resolveMediaUrl } from "./api";
import AuthView from "./components/AuthView";
import TopUtilityBar from "./components/TopUtilityBar";
import GodProfileModal from "./components/GodProfileModal";
import DomainView from "./components/DomainView";
import HeavenlyView from "./components/HeavenlyView";
import WorldsView from "./components/WorldsView";
import SocialView from "./components/SocialView";
import ConceptsView from "./components/ConceptsView";
import DivinePowerView from "./components/DivinePowerView";
import AdminView from "./components/AdminView";
import GameArcadeView from "./components/GameArcadeView";
import ActivityHistoryView from "./components/ActivityHistoryView";
import YouTubeMusicPlayer from "./components/YouTubeMusicPlayer";
import LiveStreamModal from "./components/LiveStreamModal";
import InstagramView from "./components/InstagramView";
import FacebookModeView from "./components/FacebookModeView";
import ModeSwitcher from "./components/ModeSwitcher";
import WhisperCallModal from "./components/WhisperCallModal";
import { rememberAccount } from "./components/SavedAccountsPanel";
import { callClient } from "./utils/callClient";
import VideoPlayer from "./components/VideoPlayer";
import DemoSandbox from "./DemoSandbox";

const VALID_TABS = new Set(["DOMAIN", "HEAVENLY", "WORLDS", "GAMES", "ACTIVITY", "SOCIAL", "CONCEPTS", "DP", "ADMIN"]);

function parseHashRoute() {
  try {
    const raw = (window.location.hash || "").replace(/^#/, "");
    if (!raw) return { tab: "HEAVENLY", worldId: null, gameId: null, postId: null, commentId: null, godId: null };
    const params = new URLSearchParams(raw);
    const tab = (params.get("tab") || "HEAVENLY").toUpperCase();
    return {
      tab: VALID_TABS.has(tab) ? tab : "HEAVENLY",
      worldId: params.get("world") || null,
      gameId: params.get("game") || null,
      postId: params.get("post") || null,
      commentId: params.get("comment") || null,
      godId: params.get("god") || null
    };
  } catch {
    return { tab: "HEAVENLY", worldId: null, gameId: null, postId: null, commentId: null, godId: null };
  }
}

export default function App() {
  const initialRoute = useMemo(() => parseHashRoute(), []);
  const [sandboxMode, setSandboxMode] = useState(false);
  const [activeTab, setActiveTab] = useState(initialRoute.tab);
  const [heavenlySubModeReq, setHeavenlySubModeReq] = useState(null);
  const [selectedWorldId, setSelectedWorldId] = useState(initialRoute.worldId);
  const [selectedGameId, setSelectedGameId] = useState(initialRoute.gameId);
  const [profileModalGodId, setProfileModalGodId] = useState(initialRoute.godId);
  const [deepLinkPost, setDeepLinkPost] = useState(
    initialRoute.postId ? { postId: initialRoute.postId, commentId: initialRoute.commentId } : null
  );
  const [deepLinkData, setDeepLinkData] = useState({ loading: false, error: null, post: null, comments: [] });

  const [dashboard, setDashboard] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [bookmarks, setBookmarks] = useState([]);
  const [booting, setBooting] = useState(Boolean(getToken()));
  const [toast, setToast] = useState(null);
  const [liveSession, setLiveSession] = useState(null); // { streamId, mode: 'HOST'|'VIEWER', title, hostGod }
  const [callSession, setCallSession] = useState(null); // { call, direction: 'OUTGOING'|'INCOMING' }
  const [appMode, setAppMode] = useState(() => {
    const saved = localStorage.getItem("gods_tales_app_mode");
    if (saved && ["CLASSIC", "GRAM", "PANTHEON"].includes(saved)) return saved;
    return localStorage.getItem("gods_tales_instagram_mode") === "true" ? "GRAM" : "CLASSIC";
  });
  const instagramMode = appMode === "GRAM";

  const changeAppMode = (nextMode) => {
    if (!["CLASSIC", "GRAM", "PANTHEON"].includes(nextMode)) return;
    setAppMode(nextMode);
    localStorage.setItem("gods_tales_app_mode", nextMode);
    localStorage.setItem("gods_tales_instagram_mode", String(nextMode === "GRAM"));
    setActiveTab("HEAVENLY");
    notify(
      nextMode === "GRAM"
        ? "Switched to Gram Mode (photos, stories & reels)."
        : nextMode === "PANTHEON"
        ? "Switched to Pantheon Mode (social feed, friends & groups)."
        : "Switched to Classic GOD'S TALES."
    );
  };

  const toggleInstagramMode = () => {
    changeAppMode(appMode === "GRAM" ? "CLASSIC" : "GRAM");
  };

  const handleStartCall = async (peerGod, callType = "VIDEO") => {
    if (!peerGod?.god_id) return;
    try {
      const res = await api.createCall({ recipient_god_id: peerGod.god_id, call_type: callType });
      setCallSession({ call: res.call, direction: "OUTGOING" });
      if (res.busy) notify(`${peerGod.godname} is currently busy on another call.`);
    } catch (err) {
      notify(err.message || "Failed to place call.");
    }
  };

  const handleGoLive = async () => {
    const me = dashboard?.god;
    if (!me) return;
    try {
      // Request camera/mic permissions BEFORE creating a LIVE DB row so denied permissions never leave ghost streams
      if (navigator.mediaDevices?.getUserMedia) {
        const probe = await navigator.mediaDevices.getUserMedia({ video: true, audio: true }).catch(() =>
          navigator.mediaDevices.getUserMedia({ audio: true })
        );
        probe.getTracks().forEach((t) => t.stop());
      }
      const res = await api.startLiveStream({ title: `${me.godname}'s Live Broadcast` });
      setLiveSession({
        streamId: res.stream.stream_id,
        mode: "HOST",
        title: res.stream.title,
        hostGod: me
      });
    } catch (err) {
      notify(err.message || "Camera/microphone permission required to start live stream.");
    }
  };

  const handleWatchLive = (stream) => {
    setLiveSession({
      streamId: stream.stream_id,
      mode: "VIEWER",
      title: stream.title,
      hostGod: { god_id: stream.host_god_id, godname: stream.host_godname }
    });
  };

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4200);
  };

  const navigateTo = (tab, opts = {}) => {
    if (VALID_TABS.has(tab)) setActiveTab(tab);
    if (opts.worldId) setSelectedWorldId(opts.worldId);
    if (opts.gameId !== undefined) setSelectedGameId(opts.gameId || null);
    if (opts.postId) setDeepLinkPost({ postId: opts.postId, commentId: opts.commentId || null });
    if (opts.godId) setProfileModalGodId(opts.godId);
    if (opts.heavenlySubMode) setHeavenlySubModeReq({ mode: opts.heavenlySubMode, ts: Date.now() });
  };

  useEffect(() => {
    if (!deepLinkPost?.postId || !dashboard?.god) return;
    setDeepLinkData({ loading: true, error: null, post: null, comments: [] });
    api.getHeavenlyPost(deepLinkPost.postId)
      .then((res) => setDeepLinkData({ loading: false, error: null, post: res.post, comments: res.comments || [] }))
      .catch((err) => setDeepLinkData({ loading: false, error: err.message || "Content unavailable or private.", post: null, comments: [] }));
  }, [deepLinkPost?.postId, dashboard?.god?.god_id]);

  useEffect(() => {
    const params = new URLSearchParams();
    params.set("tab", activeTab);
    if (activeTab === "WORLDS" && selectedWorldId) {
      params.set("world", selectedWorldId);
    }
    if (activeTab === "GAMES" && selectedGameId) {
      params.set("game", selectedGameId);
    }
    if (deepLinkPost?.postId) {
      params.set("post", deepLinkPost.postId);
      if (deepLinkPost.commentId) params.set("comment", deepLinkPost.commentId);
    }
    if (profileModalGodId) {
      params.set("god", profileModalGodId);
    }
    const nextHash = `#${params.toString()}`;
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, "", nextHash);
    }
  }, [activeTab, selectedWorldId, selectedGameId, deepLinkPost, profileModalGodId]);

  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHashRoute();
      setActiveTab(parsed.tab);
      if (parsed.worldId) setSelectedWorldId(parsed.worldId);
      if (parsed.gameId) setSelectedGameId(parsed.gameId);
      if (parsed.godId) setProfileModalGodId(parsed.godId);
      if (parsed.postId) setDeepLinkPost({ postId: parsed.postId, commentId: parsed.commentId });
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const refreshAll = async () => {
    const [dash, notifs, bms] = await Promise.all([
      api.getDashboard(),
      api.getNotifications(),
      api.getBookmarks().catch(() => ({ bookmarks: [] }))
    ]);
    setDashboard(dash);
    if (dash?.god) rememberAccount(dash.god);
    setNotifications(notifs.notifications || []);
    setBookmarks(bms.bookmarks || []);
  };

  // Boot from either HttpOnly cookie session or legacy token
  useEffect(() => {
    refreshAll()
      .catch(() => {
        setToken(null);
        setDashboard(null);
      })
      .finally(() => setBooting(false));
  }, []);

  // Connect authenticated /ws/calls signaling socket for global incoming calls & presence
  useEffect(() => {
    if (!dashboard?.god) {
      callClient.disconnect();
      return undefined;
    }
    callClient.connect();
    const unsub = callClient.subscribe((msg) => {
      if (msg?.type === "CALL_INVITE" && msg.call) {
        setCallSession((prev) => {
          if (prev) {
            callClient.send({ type: "CALL_BUSY", callId: msg.call.call_id });
            api.updateCallStatus(msg.call.call_id, { status: "BUSY", end_reason: "BUSY" }).catch(() => {});
            return prev;
          }
          return { call: msg.call, direction: "INCOMING" };
        });
      }
    });
    return () => {
      unsub();
    };
  }, [dashboard?.god?.god_id]);

  // Poll notifications in the background so whispers/approvals show up live
  useEffect(() => {
    if (!dashboard?.god) return undefined;
    const id = setInterval(() => {
      api.getNotifications()
        .then((res) => setNotifications(res.notifications || []))
        .catch(() => {});
    }, 15000);
    return () => clearInterval(id);
  }, [dashboard?.god?.god_id]);

  const savedBookmarkKeys = useMemo(() => {
    const set = new Set();
    for (const b of bookmarks) {
      set.add(`${b.target_type}:${b.target_id}`);
    }
    return set;
  }, [bookmarks]);

  const handleAuthSuccess = async (token, godObj = null) => {
    // Store non-secret account profile only; active Web session is backed by HttpOnly cookie.
    // Keep Bearer token only in memory/api if needed for cross-origin dev.
    setToken(token);
    if (godObj) rememberAccount(godObj);
    setBooting(true);
    try {
      await refreshAll();
      setActiveTab("HEAVENLY");
    } finally {
      setBooting(false);
    }
  };

  const handleLogout = async () => {
    try { await api.logout(); } catch {}
    callClient.disconnect();
    setToken(null);
    setDashboard(null);
    setNotifications([]);
    setBookmarks([]);
    setCallSession(null);
    setLiveSession(null);
    setActiveTab("HEAVENLY");
  };

  if (sandboxMode) {
    return <DemoSandbox onExitSandbox={() => setSandboxMode(false)} />;
  }

  if (booting) {
    return (
      <div style={{ textAlign: "center", marginTop: "6rem", color: "var(--gold)" }}>
        <h2>Entering Domain…</h2>
      </div>
    );
  }

  if (!dashboard?.god) {
    return (
      <>
        <AuthView
          onAuthSuccess={handleAuthSuccess}
          onOpenDemoSandbox={() => setSandboxMode(true)}
          notify={notify}
        />
        {toast && <div className="toast">{toast}</div>}
      </>
    );
  }

  const activeGod = dashboard.god;
  const followCostDp = dashboard.policies?.["OD-03_ANGEL_FOLLOW_COST"]?.dp_cost ?? 50;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div>
          <h2 className="brand-title">GOD'S TALES</h2>
          <div style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
            {activeGod.godname} • <span style={{ color: "var(--gold)" }}>{Number(activeGod.dp_balance).toFixed(1)} DP</span>
          </div>
        </div>

        <hr style={{ borderColor: "var(--border-subtle)", width: "100%" }} />

        <button className={`nav-btn ${activeTab === "DOMAIN" ? "active" : ""}`} onClick={() => setActiveTab("DOMAIN")}>
          <Crown size={18} /> Domain (Home)
        </button>
        <button className={`nav-btn ${activeTab === "HEAVENLY" ? "active" : ""}`} onClick={() => setActiveTab("HEAVENLY")}>
          <Compass size={18} /> Heavenly Realm
        </button>
        <button className={`nav-btn ${activeTab === "WORLDS" ? "active" : ""}`} onClick={() => setActiveTab("WORLDS")}>
          <Globe size={18} /> Worlds & Avatars
        </button>
        <button className={`nav-btn ${activeTab === "GAMES" ? "active" : ""}`} onClick={() => setActiveTab("GAMES")}>
          <Gamepad2 size={18} /> Game PaaS Arcade
        </button>
        <button className={`nav-btn ${activeTab === "SOCIAL" ? "active" : ""}`} onClick={() => setActiveTab("SOCIAL")}>
          <Users size={18} /> Neighbors & Angels
        </button>
        <button className={`nav-btn ${activeTab === "CONCEPTS" ? "active" : ""}`} onClick={() => setActiveTab("CONCEPTS")}>
          <Sparkles size={18} /> Concept Dictionary
        </button>
        <button className={`nav-btn ${activeTab === "DP" ? "active" : ""}`} onClick={() => setActiveTab("DP")}>
          <Coins size={18} /> Divine Power (10:100)
        </button>
        <button className={`nav-btn ${activeTab === "ACTIVITY" ? "active" : ""}`} onClick={() => setActiveTab("ACTIVITY")}>
          <History size={18} /> Activity History
        </button>
        {activeGod.is_admin && (
          <button className={`nav-btn ${activeTab === "ADMIN" ? "active" : ""}`} onClick={() => setActiveTab("ADMIN")}>
            <Shield size={18} /> Admin Governance
          </button>
        )}

        <div style={{ padding: "0.2rem 0" }}>
          <ModeSwitcher appMode={appMode} onChangeMode={changeAppMode} compact />
        </div>

        <div style={{ marginTop: "auto" }}>
          <button className="nav-btn" onClick={handleLogout}>
            <LogOut size={18} /> Leave Domain
          </button>
        </div>
      </aside>

      <main className="main-area">
        <TopUtilityBar
          god={activeGod}
          notifications={notifications}
          onRefreshNotifications={refreshAll}
          onOpenGod={(godId) => setProfileModalGodId(godId)}
          onOpenWorld={(worldId) => navigateTo("WORLDS", { worldId })}
          onNavigate={navigateTo}
          onGoLive={handleGoLive}
          notify={notify}
          onLogout={handleLogout}
        />

        {activeTab === "DOMAIN" && (
          <DomainView
            dashboard={dashboard}
            bookmarks={bookmarks}
            instagramMode={instagramMode}
            onToggleInstagramMode={toggleInstagramMode}
            onRefresh={refreshAll}
            onOpenWorld={(wId) => navigateTo("WORLDS", { worldId: wId })}
            onOpenGames={() => navigateTo("GAMES")}
            notify={notify}
          />
        )}

        {activeTab === "HEAVENLY" && appMode === "GRAM" && (
          <InstagramView
            activeGod={activeGod}
            dashboard={dashboard}
            savedBookmarkKeys={savedBookmarkKeys}
            onOpenGod={(gId) => setProfileModalGodId(gId)}
            onOpenWorld={(wId) => navigateTo("WORLDS", { worldId: wId })}
            onGoLive={handleGoLive}
            onWatchLive={handleWatchLive}
            onOpenWhispers={() => { changeAppMode("CLASSIC"); navigateTo("HEAVENLY", { heavenlySubMode: "WHISPERS" }); }}
            onOpenShorts={() => { changeAppMode("CLASSIC"); navigateTo("HEAVENLY", { heavenlySubMode: "SHORTS" }); }}
            onToggleInstagramMode={toggleInstagramMode}
            onRefreshDashboard={refreshAll}
            notify={notify}
          />
        )}

        {activeTab === "HEAVENLY" && appMode === "PANTHEON" && (
          <FacebookModeView
            activeGod={activeGod}
            dashboard={dashboard}
            savedBookmarkKeys={savedBookmarkKeys}
            onOpenGod={(gId) => setProfileModalGodId(gId)}
            onOpenWorld={(wId) => navigateTo("WORLDS", { worldId: wId })}
            onOpenWhispers={() => { changeAppMode("CLASSIC"); navigateTo("HEAVENLY", { heavenlySubMode: "WHISPERS" }); }}
            onOpenSettings={() => navigateTo("DOMAIN")}
            onOpenNotifications={() => notify("Check the bell icon in the top bar for live notifications.")}
            onGoLive={handleGoLive}
            onRefreshDashboard={refreshAll}
            notify={notify}
          />
        )}

        {activeTab === "HEAVENLY" && appMode === "CLASSIC" && (
          <HeavenlyView
            activeGod={activeGod}
            dashboard={dashboard}
            savedBookmarkKeys={savedBookmarkKeys}
            subModeRequest={heavenlySubModeReq}
            followCostDp={followCostDp}
            onOpenGod={(gId) => setProfileModalGodId(gId)}
            onOpenWorld={(wId) => navigateTo("WORLDS", { worldId: wId })}
            onOpenGames={() => navigateTo("GAMES")}
            onOpenDomain={() => navigateTo("DOMAIN")}
            onStartCall={handleStartCall}
            onRefreshDashboard={refreshAll}
            notify={notify}
          />
        )}

        {activeTab === "WORLDS" && (
          <WorldsView
            activeGod={activeGod}
            dashboard={dashboard}
            selectedWorldId={selectedWorldId}
            setSelectedWorldId={setSelectedWorldId}
            onRefreshDashboard={refreshAll}
            notify={notify}
          />
        )}

        {activeTab === "SOCIAL" && (
          <SocialView
            dashboard={dashboard}
            onOpenGod={(gId) => setProfileModalGodId(gId)}
            onRefreshDashboard={refreshAll}
            notify={notify}
          />
        )}

        {activeTab === "CONCEPTS" && (
          <ConceptsView onRefreshDashboard={refreshAll} notify={notify} />
        )}

        {activeTab === "GAMES" && (
          <GameArcadeView activeGod={activeGod} initialGameId={selectedGameId} onRefreshDashboard={refreshAll} notify={notify} />
        )}

        {activeTab === "ACTIVITY" && (
          <ActivityHistoryView
            onOpenGod={(gId) => setProfileModalGodId(gId)}
            onOpenWorld={(wId) => navigateTo("WORLDS", { worldId: wId })}
            onOpenGames={(gameId) => navigateTo("GAMES", { gameId })}
            onOpenPost={(postId, commentId) => setDeepLinkPost({ postId, commentId: commentId || null })}
            onOpenHeavenly={() => navigateTo("HEAVENLY")}
            notify={notify}
          />
        )}

        {activeTab === "DP" && (
          <DivinePowerView activeGod={activeGod} onRefreshDashboard={refreshAll} notify={notify} />
        )}

        {activeTab === "ADMIN" && activeGod.is_admin && (
          <AdminView notify={notify} onRefreshDashboard={refreshAll} />
        )}
      </main>

      <GodProfileModal
        godId={profileModalGodId}
        onClose={() => setProfileModalGodId(null)}
        onOpenWorld={(wId) => {
          setProfileModalGodId(null);
          navigateTo("WORLDS", { worldId: wId });
        }}
        onWatchLive={handleWatchLive}
        onRefreshDashboard={refreshAll}
        notify={notify}
      />

      {deepLinkPost && (
        <div className="modal-backdrop" onClick={() => setDeepLinkPost(null)}>
          <div className="card modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.6rem" }}>
              <h3 style={{ margin: 0 }}>Post Destination</h3>
              <button className="btn" onClick={() => setDeepLinkPost(null)}>Close</button>
            </div>
            {deepLinkData.loading && <p style={{ color: "var(--text-muted)" }}>Loading post…</p>}
            {deepLinkData.error && <p style={{ color: "var(--rose)" }}>{deepLinkData.error}</p>}
            {deepLinkData.post && (
              <div>
                <div style={{ display: "flex", gap: "0.4rem", alignItems: "center", marginBottom: "0.4rem" }}>
                  <span className="badge badge-gold">{deepLinkData.post.post_type}</span>
                  <strong
                    style={{ cursor: "pointer", color: "var(--cyan)" }}
                    onClick={() => { setDeepLinkPost(null); setProfileModalGodId(deepLinkData.post.author_god_id); }}
                  >
                    @{deepLinkData.post.author_godname}
                  </strong>
                </div>
                {deepLinkData.post.title && <h4 style={{ margin: "0.25rem 0" }}>{deepLinkData.post.title}</h4>}
                {deepLinkData.post.body && <p style={{ lineHeight: 1.55 }}>{deepLinkData.post.body}</p>}
                {deepLinkData.post.media_url && deepLinkData.post.post_type === "VIDEO" && (
                  <div style={{ width: "100%", height: "min(60vh, 420px)", borderRadius: 12, overflow: "hidden", background: "#000" }}>
                    <VideoPlayer
                      url={deepLinkData.post.media_url}
                      title={deepLinkData.post.title || "Video"}
                      description={deepLinkData.post.body || ""}
                      variant="theater"
                      muted={false}
                    />
                  </div>
                )}
                {deepLinkData.post.media_url && deepLinkData.post.post_type === "IMAGE" && (
                  <img src={resolveMediaUrl(deepLinkData.post.media_url)} alt={deepLinkData.post.title || "Post media"} style={{ width: "100%", borderRadius: 10, maxHeight: 340, objectFit: "contain", background: "#000" }} />
                )}
                <div style={{ marginTop: "0.85rem" }}>
                  <strong>Comments ({deepLinkData.comments.length})</strong>
                  {deepLinkData.comments.map((cm) => {
                    const isTarget = deepLinkPost.commentId && cm.comment_id === deepLinkPost.commentId;
                    return (
                      <div
                        key={cm.comment_id}
                        style={{
                          padding: "0.45rem 0.65rem",
                          marginTop: "0.35rem",
                          borderRadius: 8,
                          background: isTarget ? "rgba(250,206,21,0.16)" : "var(--bg-elevated)",
                          border: isTarget ? "1px solid var(--gold)" : "1px solid transparent"
                        }}
                      >
                        <strong style={{ fontSize: "0.82rem", color: isTarget ? "var(--gold)" : "var(--cyan)" }}>@{cm.author_label}</strong>
                        <div style={{ fontSize: "0.84rem" }}>{cm.body}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        <button className={`mobile-nav-item ${activeTab === "HEAVENLY" ? "active" : ""}`} onClick={() => setActiveTab("HEAVENLY")}>
          <Compass size={18} /> Feed
        </button>
        <button className={`mobile-nav-item ${activeTab === "WORLDS" ? "active" : ""}`} onClick={() => setActiveTab("WORLDS")}>
          <Globe size={18} /> Worlds
        </button>
        <button className={`mobile-nav-item ${activeTab === "GAMES" ? "active" : ""}`} onClick={() => setActiveTab("GAMES")}>
          <Gamepad2 size={18} /> Games
        </button>
        <button className={`mobile-nav-item ${activeTab === "SOCIAL" ? "active" : ""}`} onClick={() => setActiveTab("SOCIAL")}>
          <Users size={18} /> Social
        </button>
        <button className={`mobile-nav-item ${activeTab === "DOMAIN" ? "active" : ""}`} onClick={() => setActiveTab("DOMAIN")}>
          <Crown size={18} /> Domain
        </button>
      </nav>

      <YouTubeMusicPlayer notify={notify} />
      {liveSession && (
        <LiveStreamModal
          streamId={liveSession.streamId}
          mode={liveSession.mode}
          streamTitle={liveSession.title}
          hostGod={liveSession.hostGod}
          currentGod={activeGod}
          onClose={() => setLiveSession(null)}
          notify={notify}
        />
      )}
      {callSession && (
        <WhisperCallModal
          callSession={callSession}
          activeGod={activeGod}
          onClose={() => setCallSession(null)}
          notify={notify}
        />
      )}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
