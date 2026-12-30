import React, { Suspense, lazy, useEffect, useMemo, useState } from "react";
import {
  Crown, Globe, Sparkles, Users, Coins, Compass, Shield, LogOut, Gamepad2, History, Settings
} from "lucide-react";
import { api, setToken, resolveMediaUrl } from "./api";
import { formatDPText } from "./utils/format";
import SkeletonCard from "./components/SkeletonCard";
import AuthView from "./components/AuthView";
import CookieNotice from "./components/CookieNotice";
import TopUtilityBar from "./components/TopUtilityBar";
import HeavenlyView from "./components/HeavenlyView";
import ModeSwitcher from "./components/ModeSwitcher";
import SavedAccountsPanel, { getSavedAccounts, rememberAccount, removeSavedAccount } from "./components/SavedAccountsPanel";
import { LiveStatusContext } from "./utils/liveStatusContext";
import { getInitials } from "./utils/cosmicArt";
import { callClient } from "./utils/callClient";
import { registerServiceWorker, showLocalBrowserNotification } from "./utils/pushNotifications";

// Lazy-load non-initial views & modals to keep Slow-3G initial JS small
const GodProfileModal = lazy(() => import("./components/GodProfileModal"));
const DomainView = lazy(() => import("./components/DomainView"));
const WorldsView = lazy(() => import("./components/WorldsView"));
const SocialView = lazy(() => import("./components/SocialView"));
const ConceptsView = lazy(() => import("./components/ConceptsView"));
const DivinePowerView = lazy(() => import("./components/DivinePowerView"));
const AdminView = lazy(() => import("./components/AdminView"));
const GameArcadeView = lazy(() => import("./components/GameArcadeView"));
const ActivityHistoryView = lazy(() => import("./components/ActivityHistoryView"));
const YouTubeMusicPlayer = lazy(() => import("./components/YouTubeMusicPlayer"));
const LiveStreamModal = lazy(() => import("./components/LiveStreamModal"));
const InstagramView = lazy(() => import("./components/InstagramView"));
const FacebookModeView = lazy(() => import("./components/FacebookModeView"));
const WhisperCallModal = lazy(() => import("./components/WhisperCallModal"));
const VideoPlayer = lazy(() => import("./components/VideoPlayer"));
const DemoSandbox = lazy(() => import("./DemoSandbox"));

const LazyFallback = () => <SkeletonCard variant="list" count={2} />;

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
  const [serviceUnavailable, setServiceUnavailable] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [bookmarks, setBookmarks] = useState([]);
  const [booting, setBooting] = useState(true);
  const [toast, setToast] = useState(null);
  const [liveSession, setLiveSession] = useState(null); // { streamId, mode: 'HOST'|'VIEWER', title, hostGod }
  const [callSession, setCallSession] = useState(null); // { call, direction: 'OUTGOING'|'INCOMING' }
  const [liveGodMap, setLiveGodMap] = useState({}); // { [godId]: streamId }
  const [showAccountSwitcher, setShowAccountSwitcher] = useState(false);
  const [showAccountSettings, setShowAccountSettings] = useState(false);
  const [showDeletionOptions, setShowDeletionOptions] = useState(false);
  const [deletionConfirmation, setDeletionConfirmation] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [cookieConsent, setCookieConsent] = useState(() => {
    try {
      return localStorage.getItem("gods_tales_cookie_consent") !== null;
    } catch (_) {
      return false;
    }
  });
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
    setServiceUnavailable(false);
    if (dash?.god) rememberAccount(dash.god);
    setNotifications(notifs.notifications || []);
    setBookmarks(bms.bookmarks || []);
  };

  // Restore the web session from its HttpOnly cookie.
  useEffect(() => {
    refreshAll()
      .catch((err) => {
        setToken(null);
        setDashboard(null);
        setServiceUnavailable(err.status !== 401);
      })
      .finally(() => setBooting(false));
  }, []);

  const retryServerConnection = async () => {
    setBooting(true);
    try {
      await refreshAll();
    } catch (err) {
      setToken(null);
      setDashboard(null);
      setServiceUnavailable(err.status !== 401);
    } finally {
      setBooting(false);
    }
  };

  // Connect authenticated /ws/calls signaling socket for global incoming calls, presence & OS notifications
  useEffect(() => {
    if (!dashboard?.god) {
      callClient.disconnect();
      return undefined;
    }
    registerServiceWorker();
    callClient.connect();
    // Hydrate authoritative live status on mount/login
    api.getLiveStatusMap()
      .then((r) => {
        const next = {};
        Object.entries(r?.live_map || {}).forEach(([gid, info]) => {
          if (info?.active_stream_id) next[gid] = info.active_stream_id;
        });
        setLiveGodMap(next);
        callClient.liveGodMap = { ...next };
      })
      .catch(() => {});

    const unsub = callClient.subscribe((msg) => {
      if (msg?.type === "CALL_WS_READY" && msg.liveGodMap) {
        setLiveGodMap({ ...msg.liveGodMap });
      } else if (msg?.type === "LIVE_STATUS_CHANGE" && msg.godId) {
        setLiveGodMap((prev) => {
          const next = { ...prev };
          if (msg.live_status === "LIVE" && msg.active_stream_id) {
            next[String(msg.godId)] = String(msg.active_stream_id);
          } else {
            delete next[String(msg.godId)];
          }
          return next;
        });
      } else if (msg?.type === "CALL_INVITE" && msg.call) {
        if (document.visibilityState !== "visible") {
          showLocalBrowserNotification({
            title: `Incoming ${String(msg.call.call_type || "VIDEO").toUpperCase() === "AUDIO" ? "Voice" : "Video"} Call`,
            body: `${msg.call.caller_godname || "Someone"} is calling you on Whisper.`,
            tag: `call:${msg.call.call_id}`,
            targetTab: "HEAVENLY"
          });
        }
        setCallSession((prev) => {
          if (prev) {
            callClient.send({ type: "CALL_BUSY", callId: msg.call.call_id });
            api.updateCallStatus(msg.call.call_id, { status: "BUSY", end_reason: "BUSY" }).catch(() => {});
            return prev;
          }
          return { call: msg.call, direction: "INCOMING" };
        });
      } else if (msg?.type === "NOTIFICATION_CREATED" && msg.notification) {
        setNotifications((prev) => {
          const exists = prev.some((n) => n.notification_id && n.notification_id === msg.notification.notification_id);
          return exists ? prev : [msg.notification, ...prev];
        });
        showLocalBrowserNotification({
          title: msg.notification.title,
          body: msg.notification.body,
          tag: msg.tag || msg.notification.notification_id,
          targetTab: msg.notification.target_tab,
          targetId: msg.notification.target_id
        });
      }
    });

    const onSwMessage = (event) => {
      if (event.data?.type === "GT_NOTIFICATION_CLICK") {
        const { targetTab, targetId } = event.data.payload || {};
        if (targetTab === "WHISPERS") {
          navigateTo("HEAVENLY", { heavenlySubMode: "WHISPERS" });
        } else if (targetTab === "WORLDS" && targetId) {
          navigateTo("WORLDS", { worldId: targetId });
        } else if (targetTab && VALID_TABS.has(targetTab)) {
          navigateTo(targetTab);
        }
      }
    };
    const onLocalNotifClick = (e) => {
      const { targetTab, targetId } = e.detail || {};
      if (targetTab === "WHISPERS") {
        navigateTo("HEAVENLY", { heavenlySubMode: "WHISPERS" });
      } else if (targetTab === "WORLDS" && targetId) {
        navigateTo("WORLDS", { worldId: targetId });
      } else if (targetTab && VALID_TABS.has(targetTab)) {
        navigateTo(targetTab);
      }
    };
    navigator.serviceWorker?.addEventListener?.("message", onSwMessage);
    window.addEventListener("gt:notification-click", onLocalNotifClick);

    return () => {
      unsub();
      navigator.serviceWorker?.removeEventListener?.("message", onSwMessage);
      window.removeEventListener("gt:notification-click", onLocalNotifClick);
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

  // Reconcile authoritative live status while connected, including after WebSocket reconnects.
  useEffect(() => {
    if (!dashboard?.god) return undefined;
    const refreshLiveStatus = () => {
      api.getLiveStatusMap()
        .then((r) => {
          const next = {};
          Object.entries(r?.live_map || {}).forEach(([gid, info]) => {
            if (info?.active_stream_id) next[String(gid)] = String(info.active_stream_id);
          });
          setLiveGodMap(next);
          callClient.liveGodMap = { ...next };
        })
        .catch(() => {});
    };
    refreshLiveStatus();
    const id = setInterval(refreshLiveStatus, 30000);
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
    // Keep the short-lived bearer token in memory only; the browser session cookie is HttpOnly.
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

  const acknowledgeCookieNotice = () => {
    try {
      localStorage.setItem("gods_tales_cookie_consent", "acknowledged");
    } catch (err) {
      console.error("Could not save cookie notice preference:", err);
    }
    setCookieConsent(true);
  };

  const handleDeleteAccount = async () => {
    if (deletionConfirmation !== "DELETE MY ACCOUNT" || deletingAccount) return;
    setDeletingAccount(true);
    try {
      const result = await api.deleteAccount(deletionConfirmation);
      removeSavedAccount(activeGod.god_id);
      callClient.disconnect();
      setToken(null);
      setDashboard(null);
      setNotifications([]);
      setBookmarks([]);
      setShowAccountSettings(false);
      setDeletionConfirmation("");
      notify(result.message || "Your account deletion request was completed.");
    } catch (err) {
      notify(err.message || "Account deletion failed.");
    } finally {
      setDeletingAccount(false);
    }
  };

  const liveContextValue = useMemo(() => ({
    liveGodMap,
    isGodLive: (gid) => Boolean(gid && liveGodMap[String(gid)]),
    getLiveStreamId: (gid) => (gid ? liveGodMap[String(gid)] || null : null),
    onWatchLive: handleWatchLive
  }), [liveGodMap]);

  if (sandboxMode) {
    return (
      <Suspense fallback={<LazyFallback />}>
        <DemoSandbox onExitSandbox={() => setSandboxMode(false)} />
      </Suspense>
    );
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
        {serviceUnavailable ? (
          <div className="card" role="alert" style={{ maxWidth: 560, margin: "5rem auto", padding: "1.5rem" }}>
            <h1 style={{ marginTop: 0 }}>GOD'S TALES is temporarily unavailable</h1>
            <p>The app server may be offline or your connection may have dropped. Your account data has not been changed by this screen. Try again when the server is reachable.</p>
            <button className="btn btn-primary" type="button" onClick={retryServerConnection}>Try Again</button>
          </div>
        ) : (
          <AuthView
            onAuthSuccess={handleAuthSuccess}
            onOpenDemoSandbox={() => setSandboxMode(true)}
            notify={notify}
          />
        )}
        {!cookieConsent && <CookieNotice onContinue={acknowledgeCookieNotice} />}
        {toast && <div className="toast">{toast}</div>}
      </>
    );
  }

  const activeGod = dashboard.god;
  const followCostDp = dashboard.policies?.["OD-03_ANGEL_FOLLOW_COST"]?.dp_cost ?? 50;
  const isAlternateMode = activeTab === "HEAVENLY" && (appMode === "GRAM" || appMode === "PANTHEON");
  const topBarVariant = activeTab === "DOMAIN"
    ? "DOMAIN"
    : (activeTab === "HEAVENLY" && appMode === "CLASSIC")
      ? "CLASSIC_FEED"
      : "DEFAULT";
  const myAvatarSrc = resolveMediaUrl(activeGod?.avatar_url);
  const topUtilityBar = (
    <TopUtilityBar
      god={activeGod}
      notifications={notifications}
      variant={topBarVariant}
      onRefreshNotifications={refreshAll}
      onOpenGod={(godId) => setProfileModalGodId(godId)}
      onOpenWorld={(worldId) => navigateTo("WORLDS", { worldId })}
      onNavigate={navigateTo}
      onGoLive={handleGoLive}
      onOpenAccountSwitcher={() => setShowAccountSwitcher(true)}
      notify={notify}
      onLogout={handleLogout}
    />
  );

  return (
    <LiveStatusContext.Provider value={liveContextValue}>
    <div className="app-shell" style={isAlternateMode ? { display: "block" } : undefined}>
      {!isAlternateMode && (
      <aside className="sidebar">
        <div>
          <h2 className="brand-title">GOD'S TALES</h2>
          <div style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
            {activeGod.godname} • <span className="tabular-nums">{formatDPText(activeGod.dp_balance)}</span>
          </div>
        </div>

        <hr style={{ borderColor: "var(--border-subtle)", width: "100%" }} />

        <button className={`nav-btn ${activeTab === "DOMAIN" ? "active" : ""}`} onClick={() => setActiveTab("DOMAIN")} onContextMenu={(e) => { e.preventDefault(); setShowAccountSwitcher(true); }} title="Right-click to switch accounts">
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
          <button className="nav-btn" onClick={() => setShowAccountSettings(true)}>
            <Settings size={18} /> Settings
          </button>
          <button className="nav-btn" onClick={handleLogout}>
            <LogOut size={18} /> Leave Domain
          </button>
        </div>
      </aside>
      )}

      <main className="main-area" style={isAlternateMode ? { padding: "0.5rem 0.5rem 4.5rem", maxWidth: "100%" } : undefined}>
        {isAlternateMode ? (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", padding: "0.25rem 0.5rem 0.6rem", flexWrap: "wrap" }}>
            <strong style={{ fontSize: "0.95rem", color: "var(--gold)", letterSpacing: "0.04em" }}>
              {appMode === "GRAM" ? "GOD'S TALES • GRAM" : "GOD'S TALES • PANTHEON"}
            </strong>
            <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
              <button className="btn btn-ghost" onClick={() => setShowAccountSettings(true)} aria-label="Open account settings">
                <Settings size={16} /> Settings
              </button>
              <ModeSwitcher appMode={appMode} onChangeMode={changeAppMode} compact />
            </div>
          </div>
        ) : (
          topBarVariant === "CLASSIC_FEED" ? null : topUtilityBar
        )}

        <Suspense fallback={<LazyFallback />}>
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
            feedTopBar={topUtilityBar}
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
        </Suspense>
      </main>

      {profileModalGodId && (
      <Suspense fallback={null}>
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
      </Suspense>
      )}

      {deepLinkPost && (
        <div className="modal-backdrop" onClick={() => setDeepLinkPost(null)}>
          <div className="card modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.6rem" }}>
              <h3 style={{ margin: 0 }}>Post Destination</h3>
              <button className="btn" onClick={() => setDeepLinkPost(null)}>Close</button>
            </div>
            {deepLinkData.loading && <SkeletonCard variant="detail" />}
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
                    <Suspense fallback={<LazyFallback />}>
                    <VideoPlayer
                      url={deepLinkData.post.media_url}
                      title={deepLinkData.post.title || "Video"}
                      description={deepLinkData.post.body || ""}
                      variant="theater"
                      muted={false}
                    />
                    </Suspense>
                  </div>
                )}
                {deepLinkData.post.media_url && deepLinkData.post.post_type === "IMAGE" && (
                  <img src={resolveMediaUrl(deepLinkData.post.media_url)} alt={deepLinkData.post.title || "Post media"} width={640} height={340} loading="lazy" decoding="async" style={{ width: "100%", borderRadius: 10, maxHeight: 340, objectFit: "contain", background: "#000" }} />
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

      {!isAlternateMode && (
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
        <button
          className={`mobile-nav-item ${activeTab === "DOMAIN" ? "active" : ""}`}
          onClick={() => setActiveTab("DOMAIN")}
          onContextMenu={(e) => {
            e.preventDefault();
            setShowAccountSwitcher(true);
          }}
          title="Tap for Domain, right-click/hold to switch accounts"
        >
          <span
            className="avatar-orb"
            style={{
              width: 24,
              height: 24,
              fontSize: "0.62rem",
              border: activeTab === "DOMAIN" ? "2px solid var(--gold)" : "1.5px solid var(--border-subtle)"
            }}
          >
            {myAvatarSrc ? <img src={myAvatarSrc} alt="Domain" width={24} height={24} loading="lazy" decoding="async" className="avatar-img" /> : getInitials(activeGod.godname)}
          </span>
          Domain
        </button>
      </nav>
      )}

      {showAccountSwitcher && (
        <div className="modal-backdrop" onClick={() => setShowAccountSwitcher(false)} style={{ zIndex: 3400 }}>
          <div className="card modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
              <strong>Switch Account</strong>
              <button className="btn btn-pill" onClick={() => setShowAccountSwitcher(false)}>Close</button>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", padding: "0.5rem 0.65rem", borderRadius: 10, background: "var(--bg-elevated)", marginBottom: "0.75rem" }}>
              <div className="avatar-orb" style={{ width: 36, height: 36 }}>
                {myAvatarSrc ? <img src={myAvatarSrc} alt={activeGod.godname} width={36} height={36} loading="lazy" decoding="async" className="avatar-img" /> : getInitials(activeGod.godname)}
              </div>
              <div>
                <strong>{activeGod.godname}</strong>
                <div style={{ fontSize: "0.74rem", color: "#22c55e" }}>Active Session • {activeGod.domain_name || "Domain"}</div>
              </div>
            </div>
            <SavedAccountsPanel
              accounts={getSavedAccounts()}
              onSelect={(acc) => {
                setShowAccountSwitcher(false);
                if (acc?.god_id === activeGod.god_id) return;
                handleLogout();
                notify(`Sign in to switch to ${acc.godname}.`);
              }}
              onRemove={(id) => {
                removeSavedAccount(id);
                setShowAccountSwitcher(false);
                notify("Removed saved account.");
              }}
              onAddAnother={() => {
                setShowAccountSwitcher(false);
                handleLogout();
              }}
            />
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: "100%", marginTop: "0.75rem" }}
              onClick={() => {
                setShowAccountSwitcher(false);
                handleLogout();
              }}
            >
              Add / Sign In to Another Account
            </button>
          </div>
        </div>
      )}

      <Suspense fallback={null}>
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
      </Suspense>
      {showAccountSettings && (
        <div className="modal-backdrop" onClick={() => {
          if (deletingAccount) return;
          setShowAccountSettings(false);
          setShowDeletionOptions(false);
          setDeletionConfirmation("");
        }}>
          <div className="card modal-card" role="dialog" aria-modal="true" aria-labelledby="account-settings-title" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem" }}>
              <h3 id="account-settings-title" style={{ margin: 0 }}>Account Settings</h3>
              <button className="btn" type="button" onClick={() => {
                if (deletingAccount) return;
                setShowAccountSettings(false);
                setShowDeletionOptions(false);
                setDeletionConfirmation("");
              }}>Close</button>
            </div>
            <p style={{ color: "var(--text-secondary)" }}>Signed in as <strong>{activeGod.godname}</strong>.</p>
            <p style={{ fontSize: "0.84rem", color: "var(--text-muted)" }}>
              Review the <a href="/legal/privacy.html" target="_blank" rel="noopener noreferrer">Privacy Policy</a> and
              <a href="/legal/data-deletion.html" target="_blank" rel="noopener noreferrer" style={{ marginLeft: 4 }}>data deletion instructions</a>.
              <a href="/legal/faq.html" target="_blank" rel="noopener noreferrer" style={{ marginLeft: 4 }}>Help FAQ</a>.
            </p>
            <div style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: "0.9rem", marginTop: "1rem" }}>
              <h4 style={{ color: "#ff6b6b", margin: "0 0 0.5rem" }}>Danger Zone</h4>
              {!showDeletionOptions ? (
                <button className="btn" type="button" onClick={() => setShowDeletionOptions(true)}>Show account deletion options</button>
              ) : (
                <div>
                  <p style={{ fontSize: "0.84rem", lineHeight: 1.5 }}>
                    This permanently removes your account and account-linked database records, including stories, posts, messages, DP records, and sessions. Unshared uploaded files in active storage are also removed when possible. It cannot be undone. Copies in manual backups or previous storage folders may remain until those folders are separately removed.
                  </p>
                  <label className="label" htmlFor="delete-account-confirmation">Type DELETE MY ACCOUNT to continue</label>
                  <input
                    id="delete-account-confirmation"
                    className="input"
                    autoComplete="off"
                    value={deletionConfirmation}
                    onChange={(e) => setDeletionConfirmation(e.target.value)}
                    disabled={deletingAccount}
                  />
                  <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem", marginTop: "0.8rem" }}>
                    <button className="btn" type="button" disabled={deletingAccount} onClick={() => {
                      setShowDeletionOptions(false);
                      setDeletionConfirmation("");
                    }}>Cancel Payment</button>
                    <button
                      className="btn"
                      type="button"
                      disabled={deletingAccount || deletionConfirmation !== "DELETE MY ACCOUNT"}
                      onClick={handleDeleteAccount}
                      style={{ color: "#ff6b6b", borderColor: "#ff6b6b" }}
                    >
                      {deletingAccount ? "Deleting…" : "Permanently Delete Account"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {toast && <div className="toast">{toast}</div>}
      {!cookieConsent && <CookieNotice onContinue={acknowledgeCookieNotice} />}
    </div>
    </LiveStatusContext.Provider>
  );
}
