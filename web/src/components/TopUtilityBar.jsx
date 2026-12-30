import React, { useEffect, useRef, useState } from "react";
import { Bell, Search, CheckCheck, Coins, Flame, Settings, LogOut } from "lucide-react";
import { api, resolveMediaUrl } from "../api";
import { formatRelativeTime, getConceptGradient, getInitials } from "../utils/cosmicArt";
import { dpToPeso, formatDP, formatPeso, DP_PER_PESO_DEFAULT } from "../utils/format";
import { fetchDinagatWeather } from "../utils/weather";
import NotificationSettingsModal from "./NotificationSettingsModal";

export default function TopUtilityBar({
  god,
  notifications,
  variant = "DEFAULT", // "DEFAULT" | "CLASSIC_FEED" | "DOMAIN"
  onRefreshNotifications,
  onOpenGod,
  onOpenWorld,
  onNavigate,
  onGoLive,
  onOpenAccountSwitcher,
  notify,
  onLogout
}) {
  const [query, setQuery] = useState("");
  const [searchExpanded, setSearchExpanded] = useState(false);
  const [searchResults, setSearchResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const [showNotifSettings, setShowNotifSettings] = useState(false);
  const [checkin, setCheckin] = useState({ streak_count: 0, claimed_today: false });
  const [weatherLabel, setWeatherLabel] = useState("");
  const containerRef = useRef(null);

  useEffect(() => {
    api.getCheckinStatus().then(setCheckin).catch(() => { });
  }, [god?.god_id]);

  useEffect(() => {
    let active = true;
    fetchDinagatWeather().then((res) => {
      if (active && res?.label) setWeatherLabel(res.label);
    }).catch(() => {
      if (active) setWeatherLabel("Weather unavailable");
    });
    return () => { active = false; };
  }, []);

  // Debounced live search-as-you-type
  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setSearchResults(null);
      return undefined;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await api.searchUniverse(q);
        setSearchResults(res);
      } catch {
        // Ignore transient search errors while typing
      } finally {
        setSearching(false);
      }
    }, 260);
    return () => clearTimeout(timer);
  }, [query]);

  // Esc key & outside click dismissal
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        setSearchResults(null);
        setShowNotifs(false);
        if (variant === "CLASSIC_FEED") {
          setSearchExpanded(false);
          setQuery("");
        }
      }
    };
    const onClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setSearchResults(null);
        setShowNotifs(false);
        if (variant === "CLASSIC_FEED") {
          setSearchExpanded(false);
          setQuery("");
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onClickOutside);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onClickOutside);
    };
  }, [variant]);

  const handleDailyCheckin = async () => {
    try {
      const res = await api.claimDailyCheckin();
      setCheckin({ streak_count: res.streak_count, claimed_today: true });
      notify(res.message);
      await onRefreshNotifications();
    } catch (err) {
      notify(err.message);
    }
  };

  const unreadCount = (notifications || []).filter((n) => !n.is_read).length;

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!query.trim()) {
      setSearchResults(null);
      return;
    }
    try {
      const res = await api.searchUniverse(query.trim());
      setSearchResults(res);
    } catch (err) {
      notify(err.message);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.markNotificationsRead({ all: true });
      await onRefreshNotifications();
    } catch (err) {
      notify(err.message);
    }
  };

  const handleClickNotification = async (n) => {
    try {
      if (!n.is_read) {
        await api.markNotificationsRead({ notification_id: n.notification_id });
        onRefreshNotifications();
      }
    } catch (_) { }
    setShowNotifs(false);
    if (!onNavigate) return;

    const cat = String(n.category || "").toUpperCase();
    if (cat === "PRIVATE_MESSAGE" || cat === "MISSED_CALL" || cat === "INCOMING_CALL") {
      onNavigate("HEAVENLY", { heavenlySubMode: "WHISPERS" });
    } else if (cat === "PAAS_GAME") {
      onNavigate(god?.is_admin && String(n.title || "").includes("Pending") ? "ADMIN" : "GAMES");
    } else if (cat === "DIVINE_POWER") {
      onNavigate("DP");
    } else if (cat.includes("NEIGHBOR") || cat.includes("ANGEL")) {
      onNavigate("SOCIAL");
    } else if (n.target_tab) {
      onNavigate(n.target_tab, n.target_id && n.target_tab === "WORLDS" ? { worldId: n.target_id } : {});
    } else {
      onNavigate("HEAVENLY");
    }
  };

  const [showAccountSwitcher, setShowAccountSwitcher] = useState(false);
  const avatarSrc = resolveMediaUrl(god?.avatar_url);

  return (
    <div
      ref={containerRef}
      className={`top-utility-bar${variant === "CLASSIC_FEED" ? " top-utility-bar-feed" : ""}`}
    >
      <header className="tux-topbar" style={variant === "CLASSIC_FEED" ? { justifyContent: "flex-end", background: "transparent", border: "none", padding: 0 } : undefined}>
        {variant === "DOMAIN" ? (
          <>
            <strong style={{ fontSize: "1.1rem", color: "var(--gold)", marginRight: "auto", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {god?.domain_name || `${god?.godname || "My"}'s Domain`}
            </strong>
            {onOpenAccountSwitcher && (
              <button type="button" className="btn btn-pill" onClick={onOpenAccountSwitcher} title="Switch or add account" style={{ height: 32, flexShrink: 0, fontSize: "0.75rem" }}>
                Switch Account
              </button>
            )}
            <button type="button" className="tux-icon-btn" onClick={() => setShowNotifs((v) => !v)} aria-label="Notifications" title="Alerts">
              <Bell size={19} />
              {unreadCount > 0 && <span className="tux-notif-dot">{unreadCount > 99 ? "99+" : unreadCount}</span>}
            </button>
            <button className="topbar-logout-btn" onClick={onLogout} title="Leave Domain" aria-label="Log out">
              <LogOut size={18} />
            </button>
          </>
        ) : variant === "CLASSIC_FEED" ? (
          searchExpanded ? (
            <form onSubmit={handleSearch} className="tux-search-pill heavenly-feed-search-expanded">
              <Search size={15} color="rgba(255,255,255,0.6)" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searching ? "Searching…" : "Search Gods, Worlds, #Tags…"}
                aria-label="Search Gods, Worlds, and Tags"
              />
              <button
                type="button"
                className="heavenly-feed-search-close"
                onClick={() => { setSearchExpanded(false); setQuery(""); setSearchResults(null); }}
                aria-label="Close search"
              >
                ×
              </button>
            </form>
          ) : (
            <button
              type="button"
              className="tux-icon-btn heavenly-feed-search-toggle"
              onClick={() => setSearchExpanded(true)}
              aria-label="Open search"
              title="Search"
            >
              <Search size={17} />
            </button>
          )
        ) : (
          <>
            <button
              type="button"
              className="avatar-orb"
              style={{ width: 34, height: 34, border: "1.5px solid var(--gold)", background: getConceptGradient("Time").background, padding: 0, cursor: "pointer" }}
              onClick={() => onNavigate && onNavigate("DOMAIN")}
              onContextMenu={(e) => {
                e.preventDefault();
                if (onOpenAccountSwitcher) onOpenAccountSwitcher();
                else setShowAccountSwitcher(true);
              }}
              title={`${god?.godname} — Left click to open Domain, Right click to switch account`}
            >
              {avatarSrc ? <img src={avatarSrc} alt={god?.godname} width={32} height={32} decoding="async" className="avatar-img avatar-home" /> : getInitials(god?.godname)}
            </button>

            <form onSubmit={handleSearch} className="tux-search-pill">
              <Search size={15} color="rgba(255,255,255,0.5)" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searching ? "Searching…" : "Search Gods, Worlds, #Tags…"}
              />
            </form>

            {(() => {
              const dp = formatDP(god?.dp_balance || 0);
              const pesoVal = formatPeso(dpToPeso(god?.dp_balance || 0));
              const rateTip = `${(DP_PER_PESO_DEFAULT * 100).toLocaleString("en-PH")} DP = ${formatPeso(100)} (${DP_PER_PESO_DEFAULT} DP = ${formatPeso(1)})`;
              return (
                <div className="dp-badge-wrap" title={`${dp.full} · ${rateTip}`}>
                  <span className="dp-badge" aria-label={`Balance ${dp.full}`}>
                    <Coins size={13} aria-hidden="true" /> {dp.text}
                  </span>
                  <span className="dp-value-hint">{pesoVal} value</span>
                </div>
              );
            })()}

            {weatherLabel && (
              <span className="badge badge-cyan" title="Dinagat Islands live weather (cached 30 min)" style={{ height: 32, padding: "0 0.65rem", flexShrink: 0 }}>
                {weatherLabel}
              </span>
            )}

            <button
              type="button"
              className={`btn btn-pill ${checkin.claimed_today ? "btn-ghost" : "btn-primary"}`}
              onClick={handleDailyCheckin}
              title="Claim +5 DP Daily Celestial Blessing"
              style={{ height: 32, flexShrink: 0 }}
            >
              <Flame size={13} /> {checkin.claimed_today ? `${checkin.streak_count}d` : "+5 DP"}
            </button>

            <button
              type="button"
              className="btn btn-primary btn-pill"
              onClick={() => onGoLive && onGoLive()}
              title="Start Live Broadcast"
              style={{ height: 32, flexShrink: 0, background: "#fe2c55", color: "#fff", display: "flex", alignItems: "center", gap: "0.3rem" }}
            >
              🔴 Live
            </button>

            <button
              type="button"
              className="tux-icon-btn"
              onClick={() => setShowNotifs((v) => !v)}
              aria-label="Notifications"
              title="Alerts"
            >
              <Bell size={19} />
              {unreadCount > 0 && <span className="tux-notif-dot">{unreadCount > 99 ? "99+" : unreadCount}</span>}
            </button>

            <button
              className="topbar-logout-btn"
              onClick={onLogout}
              title="Leave Domain"
              aria-label="Log out"
            >
              <LogOut size={18} />
            </button>
          </>
        )}
      </header>

      {/* SEARCH DROPDOWN */}
      {searchResults && (
        <div className="card" style={{ marginTop: "0.5rem", borderColor: "var(--cyan)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
            <strong>Search Results for "{query}"</strong>
            <button className="btn" onClick={() => setSearchResults(null)}>Close</button>
          </div>
          <div className="grid-2">
            <div>
              <div className="label" style={{ marginTop: 0 }}>Gods ({(searchResults.gods || []).length})</div>
              {(searchResults.gods || []).map((g) => (
                <div key={g.god_id} style={{ padding: "0.35rem 0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span>{g.godname} <span className="badge badge-cyan">{g.primary_concept_name || "Cosmos"}</span></span>
                  <button className="btn" onClick={() => { setSearchResults(null); onOpenGod(g.god_id); }}>View</button>
                </div>
              ))}

              <div className="label">Worlds ({(searchResults.worlds || []).length})</div>
              {(searchResults.worlds || []).map((w) => (
                <div key={w.world_id} style={{ padding: "0.35rem 0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span>{w.name}</span>
                  <button className="btn" onClick={() => { setSearchResults(null); onOpenWorld(w.world_id); }}>Open</button>
                </div>
              ))}
            </div>
            <div>
              <div className="label" style={{ marginTop: 0 }}>Concepts, Tales & Dispatches</div>
              {(searchResults.concepts || []).map((c) => (
                <div key={c.concept_id} style={{ padding: "0.25rem 0", fontSize: "0.85rem" }}>
                  <span className="badge badge-gold">{c.name}</span> {c.category}
                </div>
              ))}
              {(searchResults.tales || []).map((t) => (
                <div key={t.tale_id} style={{ padding: "0.25rem 0", fontSize: "0.85rem" }}>
                  <a href="#tale" onClick={(e) => { e.preventDefault(); setSearchResults(null); onOpenWorld(t.world_id); }} style={{ color: "var(--cyan)" }}>
                    {t.title}
                  </a>{" "}
                  ({t.world_name})
                </div>
              ))}
              {(searchResults.heavenly_posts || []).map((p) => (
                <div key={p.post_id} style={{ padding: "0.25rem 0", fontSize: "0.85rem" }}>
                  <a href="#post" onClick={(e) => { e.preventDefault(); setSearchResults(null); onOpenGod(p.author_god_id); }} style={{ color: "var(--gold)" }}>
                    {p.title || p.body?.slice(0, 48)}
                  </a>{" "}
                  <span style={{ color: "var(--text-muted)" }}>by {p.author_godname}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* NOTIFICATIONS PANEL */}
      {showNotifs && (
        <div className="card" style={{ marginTop: "0.5rem", borderColor: "var(--gold)", maxHeight: 340, overflowY: "auto" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.6rem" }}>
            <strong>Notifications (Click to open)</strong>
            <div style={{ display: "flex", gap: "0.4rem" }}>
              <button className="btn" onClick={() => { setShowNotifs(false); setShowNotifSettings(true); }} title="Notification Preferences">
                <Settings size={14} /> Settings
              </button>
              <button className="btn" onClick={handleMarkAllRead}><CheckCheck size={14} /> Mark All Read</button>
              <button className="btn" onClick={() => setShowNotifs(false)}>Close</button>
            </div>
          </div>
          {notifications.length === 0 ? (
            <p style={{ color: "var(--text-muted)", margin: 0 }}>No celestial alerts yet.</p>
          ) : (
            notifications.map((n) => (
              <div
                key={n.notification_id}
                onClick={() => handleClickNotification(n)}
                style={{
                  padding: "0.55rem 0.45rem",
                  borderBottom: "1px solid var(--border-subtle)",
                  opacity: n.is_read ? 0.65 : 1,
                  cursor: "pointer",
                  borderRadius: 8
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
                  <strong>{n.is_read ? "" : "● "}{n.title}</strong>
                  <span className="badge">{n.category} • {formatRelativeTime(n.created_at)}</span>
                </div>
                <div style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>{n.body}</div>
              </div>
            ))
          )}
        </div>
      )}

      {showNotifSettings && (
        <NotificationSettingsModal
          onClose={() => setShowNotifSettings(false)}
          notify={notify}
        />
      )}
    </div>
  );
}
