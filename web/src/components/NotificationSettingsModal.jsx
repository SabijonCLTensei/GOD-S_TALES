import React, { useEffect, useState } from "react";
import { Bell, X, ShieldCheck, AlertTriangle } from "lucide-react";
import { api } from "../api";
import { getPermissionState, isPushSupported, requestAndSubscribePush } from "../utils/pushNotifications";

export default function NotificationSettingsModal({ onClose, notify }) {
  const [loading, setLoading] = useState(true);
  const [prefs, setPrefs] = useState({});
  const [meta, setMeta] = useState([]);
  const [pushStatus, setPushStatus] = useState(() => getPermissionState());
  const [serverPush, setServerPush] = useState({ webPushEnabled: false, fcmEnabled: false });
  const [savingKey, setSavingKey] = useState(null);

  useEffect(() => {
    api.getNotificationPreferences()
      .then((res) => {
        setPrefs(res.preferences || {});
        setMeta(res.categoryMeta || []);
        if (res.push) setServerPush(res.push);
      })
      .catch((err) => notify?.(err.message || "Failed to load notification settings."))
      .finally(() => setLoading(false));
  }, []);

  const handleToggle = async (category) => {
    const next = !(prefs[category] !== false);
    setSavingKey(category);
    setPrefs((prev) => ({ ...prev, [category]: next }));
    try {
      await api.updateNotificationPreference(category, next);
    } catch (err) {
      setPrefs((prev) => ({ ...prev, [category]: !next }));
      notify?.(err.message || "Failed to update preference.");
    } finally {
      setSavingKey(null);
    }
  };

  const handleEnablePush = async () => {
    const result = await requestAndSubscribePush();
    setPushStatus(getPermissionState());
    notify?.(result.message);
  };

  return (
    <div className="modal-backdrop" onClick={onClose} style={{ zIndex: 3200 }}>
      <div
        className="card modal-card"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: 520, width: "92vw", maxHeight: "84vh", overflowY: "auto" }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.9rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <Bell size={18} color="var(--gold)" />
            <strong style={{ fontSize: "1.05rem" }}>Notification Settings</strong>
          </div>
          <button className="btn btn-pill" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        {/* Browser Push Permission Banner */}
        <div
          style={{
            padding: "0.75rem",
            borderRadius: 12,
            marginBottom: "1rem",
            background: "var(--bg-elevated)",
            border: "1px solid var(--border-subtle)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "0.75rem",
            flexWrap: "wrap"
          }}
        >
          <div style={{ flex: 1, minWidth: 200 }}>
            <div style={{ fontWeight: 700, fontSize: "0.88rem", display: "flex", alignItems: "center", gap: "0.35rem" }}>
              {pushStatus === "granted" ? (
                <>
                  <ShieldCheck size={15} color="#22c55e" /> Browser Notifications Enabled
                </>
              ) : pushStatus === "denied" ? (
                <>
                  <AlertTriangle size={15} color="#f59e0b" /> Browser Notifications Blocked
                </>
              ) : (
                "System Notifications Outside App"
              )}
            </div>
            <div style={{ fontSize: "0.76rem", color: "var(--text-muted)", marginTop: "0.2rem" }}>
              {!isPushSupported()
                ? "Your browser does not support desktop/background notifications."
                : pushStatus === "denied"
                  ? "Allow notifications for this site in your browser settings to receive alerts."
                  : serverPush.webPushEnabled
                    ? "Receive real-time calls, whispers, and social alerts even when the tab is in the background."
                    : "Enable browser alerts for background tabs (configure VAPID keys on server for closed-tab push)."}
            </div>
          </div>
          {isPushSupported() && pushStatus === "default" && (
            <button type="button" className="btn btn-primary btn-pill" onClick={handleEnablePush}>
              Enable Alerts
            </button>
          )}
        </div>

        {loading ? (
          <p style={{ color: "var(--text-muted)" }}>Loading notification preferences…</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem" }}>
            {meta.map((item) => {
              const enabled = prefs[item.key] !== false;
              return (
                <label
                  key={item.key}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "0.75rem",
                    padding: "0.55rem 0.65rem",
                    borderRadius: 10,
                    background: "rgba(255,255,255,0.03)",
                    border: "1px solid var(--border-subtle)",
                    cursor: "pointer"
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: "0.86rem" }}>{item.label}</div>
                    <div style={{ fontSize: "0.74rem", color: "var(--text-muted)" }}>{item.description}</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={enabled}
                    disabled={savingKey === item.key}
                    onChange={() => handleToggle(item.key)}
                    style={{ width: 18, height: 18, accentColor: "var(--gold)", cursor: "pointer" }}
                  />
                </label>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
