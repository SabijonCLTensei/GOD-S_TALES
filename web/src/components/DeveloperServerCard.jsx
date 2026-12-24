import React, { useState } from "react";
import { Server, CheckCircle2, AlertCircle, RotateCcw, Globe } from "lucide-react";
import {
  getApiOrigin,
  getDefaultApiOrigin,
  isCustomApiOrigin,
  normalizeApiOrigin,
  setApiOrigin,
  resetApiOrigin,
  testApiOrigin
} from "../api";

export default function DeveloperServerCard({ notify, onApplied, compact = false }) {
  const [activeOrigin, setActiveOrigin] = useState(() => getApiOrigin());
  const [isCustom, setIsCustom] = useState(() => isCustomApiOrigin());
  const [draftUrl, setDraftUrl] = useState(() => getApiOrigin());
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState(null); // { ok: boolean, text: string }

  const handleTest = async () => {
    setTesting(true);
    setStatus(null);
    try {
      const res = await testApiOrigin(draftUrl);
      if (res.ok) {
        setDraftUrl(res.origin);
        setStatus({
          ok: true,
          text: `ONLINE • ${res.latencyMs}ms • ${res.mode}${res.version ? ` • v${res.version}` : ""}`
        });
      } else {
        setStatus({ ok: false, text: res.error || "Could not reach server." });
      }
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async (e) => {
    e?.preventDefault?.();
    let normalized;
    try {
      normalized = normalizeApiOrigin(draftUrl);
    } catch (err) {
      setStatus({ ok: false, text: err.message });
      return;
    }

    setTesting(true);
    setStatus(null);
    try {
      const check = await testApiOrigin(normalized);
      setApiOrigin(normalized);
      setActiveOrigin(normalized);
      setDraftUrl(normalized);
      setIsCustom(true);

      if (check.ok) {
        setStatus({
          ok: true,
          text: `Saved & connected • ${check.latencyMs}ms • ${check.mode}`
        });
        notify?.(`Server switched to ${normalized}`);
      } else {
        setStatus({
          ok: false,
          text: `Saved, but health check failed: ${check.error}`
        });
        notify?.(`Saved ${normalized} (currently unreachable).`);
      }
      onApplied?.(normalized, check.ok);
    } catch (err) {
      setStatus({ ok: false, text: err?.message || "Failed to save server URL." });
    } finally {
      setTesting(false);
    }
  };

  const handleUseCurrentSite = () => {
    if (typeof window !== "undefined" && window.location?.origin) {
      setDraftUrl(window.location.origin);
      setStatus(null);
    }
  };

  const handleReset = () => {
    const def = resetApiOrigin();
    setActiveOrigin(def);
    setDraftUrl(def);
    setIsCustom(false);
    setStatus({ ok: true, text: `Reset to default: ${def}` });
    notify?.(`Server reset to default (${def}).`);
    onApplied?.(def, true);
  };

  return (
    <div className="card" style={{ padding: compact ? "0.9rem" : undefined, marginBottom: compact ? 0 : undefined }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", marginBottom: "0.45rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", fontWeight: 700, fontSize: compact ? "0.86rem" : "0.95rem" }}>
          <Server size={16} color="var(--cyan)" />
          Developer • Server Link
        </div>
        <span className={`badge ${isCustom ? "badge-gold" : "badge-cyan"}`}>
          {isCustom ? "Custom" : "Auto"}
        </span>
      </div>

      <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginBottom: "0.65rem", wordBreak: "break-all" }}>
        Active: <code style={{ color: "var(--text-high)" }}>{activeOrigin}</code>
      </div>

      <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: "0.55rem" }}>
        <input
          className="input"
          value={draftUrl}
          onChange={(e) => setDraftUrl(e.target.value)}
          placeholder="https://your-tunnel.trycloudflare.com or http://192.168.1.107:4000"
          spellCheck={false}
          autoCapitalize="none"
          style={{ marginTop: 0, fontSize: "0.84rem" }}
        />

        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
          <button type="button" className="btn" onClick={handleTest} disabled={testing} style={{ fontSize: "0.8rem" }}>
            {testing ? "Checking…" : "Test"}
          </button>
          <button type="submit" className="btn btn-primary" disabled={testing} style={{ fontSize: "0.8rem" }}>
            Save & Apply
          </button>
          {typeof window !== "undefined" && window.location?.origin && draftUrl !== window.location.origin && (
            <button type="button" className="btn" onClick={handleUseCurrentSite} disabled={testing} style={{ fontSize: "0.78rem" }}>
              <Globe size={13} /> Current Site
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={handleReset} disabled={testing} style={{ fontSize: "0.78rem" }} title={`Default: ${getDefaultApiOrigin()}`}>
            <RotateCcw size={13} /> Reset
          </button>
        </div>
      </form>

      {status && (
        <div
          style={{
            marginTop: "0.6rem",
            padding: "0.45rem 0.65rem",
            borderRadius: 10,
            fontSize: "0.78rem",
            display: "flex",
            alignItems: "center",
            gap: "0.4rem",
            background: status.ok ? "rgba(16, 185, 129, 0.14)" : "rgba(254, 44, 85, 0.14)",
            border: `1px solid ${status.ok ? "rgba(16, 185, 129, 0.35)" : "rgba(254, 44, 85, 0.35)"}`,
            color: status.ok ? "#6ee7b7" : "#fda4af"
          }}
        >
          {status.ok ? <CheckCircle2 size={14} style={{ flexShrink: 0 }} /> : <AlertCircle size={14} style={{ flexShrink: 0 }} />}
          <span>{status.text}</span>
        </div>
      )}
    </div>
  );
}
