import React, { useEffect, useMemo, useState } from "react";
import {
  Crown, Globe, Sparkles, Users, Coins, Compass, Shield, LogOut, Gamepad2, History
} from "lucide-react";
import { api, getToken, setToken } from "./api";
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
import DemoSandbox from "./DemoSandbox";

const VALID_TABS = new Set(["DOMAIN", "HEAVENLY", "WORLDS", "GAMES", "ACTIVITY", "SOCIAL", "CONCEPTS", "DP", "ADMIN"]);

function parseHashRoute() {
  try {
    const raw = (window.location.hash || "").replace(/^#/, "");
    if (!raw) return { tab: "HEAVENLY", worldId: null };
    const params = new URLSearchParams(raw);
    const tab = (params.get("tab") || "HEAVENLY").toUpperCase();
    const worldId = params.get("world") || null;
    return {
      tab: VALID_TABS.has(tab) ? tab : "HEAVENLY",
      worldId
    };
  } catch {
    return { tab: "HEAVENLY", worldId: null };
  }
}

export default function App() {
  const initialRoute = useMemo(() => parseHashRoute(), []);
  const [sandboxMode, setSandboxMode] = useState(false);
  const [activeTab, setActiveTab] = useState(initialRoute.tab);
  const [heavenlySubModeReq, setHeavenlySubModeReq] = useState(null);
  const [selectedWorldId, setSelectedWorldId] = useState(initialRoute.worldId);
  const [profileModalGodId, setProfileModalGodId] = useState(null);

  const [dashboard, setDashboard] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [bookmarks, setBookmarks] = useState([]);
  const [booting, setBooting] = useState(Boolean(getToken()));
  const [toast, setToast] = useState(null);
  const [liveSession, setLiveSession] = useState(null); // { streamId, mode: 'HOST'|'VIEWER', title, hostGod }
  const [instagramMode, setInstagramMode] = useState(() => localStorage.getItem("gods_tales_instagram_mode") === "true");

  const toggleInstagramMode = () => {
    setInstagramMode((prev) => {
      const next = !prev;
      localStorage.setItem("gods_tales_instagram_mode", String(next));
      notify(next ? "Instagram-style Gram Mode turned ON!" : "Switched back to Classic GOD'S TALES layout.");
      return next;
    });
  };

  const handleGoLive = async () => {
    const me = dashboard?.god;
    if (!me) return;
    try {
      const res = await api.startLiveStream({ title: `${me.godname}'s Live Broadcast` });
      setLiveSession({
        streamId: res.stream.stream_id,
        mode: "HOST",
        title: res.stream.title,
        hostGod: me
      });
    } catch (err) {
      notify(err.message || "Failed to start live stream.");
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
    if (opts.heavenlySubMode) setHeavenlySubModeReq({ mode: opts.heavenlySubMode, ts: Date.now() });
  };

  useEffect(() => {
    const params = new URLSearchParams();
    params.set("tab", activeTab);
    if (activeTab === "WORLDS" && selectedWorldId) {
      params.set("world", selectedWorldId);
    }
    const nextHash = `#${params.toString()}`;
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, "", nextHash);
    }
  }, [activeTab, selectedWorldId]);

  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHashRoute();
      setActiveTab(parsed.tab);
      if (parsed.worldId) setSelectedWorldId(parsed.worldId);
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
    setNotifications(notifs.notifications || []);
    setBookmarks(bms.bookmarks || []);
  };

  useEffect(() => {
    if (!getToken()) return;
    refreshAll()
      .catch(() => {
        setToken(null);
        setDashboard(null);
      })
      .finally(() => setBooting(false));
  }, []);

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

  const handleAuthSuccess = async (token) => {
    setToken(token);
    setBooting(true);
    try {
      await refreshAll();
      setActiveTab("HEAVENLY");
    } finally {
      setBooting(false);
    }
  };

  const handleLogout = () => {
    setToken(null);
    setDashboard(null);
    setNotifications([]);
    setBookmarks([]);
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

        <button className="nav-btn" onClick={toggleInstagramMode}>
          <Sparkles size={18} /> Gram Mode: {instagramMode ? "ON" : "OFF"}
        </button>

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

        {activeTab === "HEAVENLY" && instagramMode && (
          <InstagramView
            activeGod={activeGod}
            dashboard={dashboard}
            savedBookmarkKeys={savedBookmarkKeys}
            onOpenGod={(gId) => setProfileModalGodId(gId)}
            onOpenWorld={(wId) => navigateTo("WORLDS", { worldId: wId })}
            onGoLive={handleGoLive}
            onWatchLive={handleWatchLive}
            onOpenWhispers={() => { toggleInstagramMode(); navigateTo("HEAVENLY", { heavenlySubMode: "WHISPERS" }); }}
            onOpenShorts={() => { toggleInstagramMode(); navigateTo("HEAVENLY", { heavenlySubMode: "SHORTS" }); }}
            onToggleInstagramMode={toggleInstagramMode}
            onRefreshDashboard={refreshAll}
            notify={notify}
          />
        )}

        {activeTab === "HEAVENLY" && !instagramMode && (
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
          <GameArcadeView activeGod={activeGod} onRefreshDashboard={refreshAll} notify={notify} />
        )}

        {activeTab === "ACTIVITY" && (
          <ActivityHistoryView
            onOpenGod={(gId) => setProfileModalGodId(gId)}
            onOpenWorld={(wId) => navigateTo("WORLDS", { worldId: wId })}
            onOpenGames={() => navigateTo("GAMES")}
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
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
