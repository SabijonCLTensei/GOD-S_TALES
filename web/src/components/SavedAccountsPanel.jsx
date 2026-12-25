import React from "react";
import { UserPlus, X } from "lucide-react";
import { resolveMediaUrl } from "../api";
import { getConceptGradient, getInitials } from "../utils/cosmicArt";

const SAVED_ACCOUNTS_KEY = "gods_tales_saved_accounts";

// Non-secret account metadata ONLY — never store passwords or JWTs in localStorage!
export function getSavedAccounts() {
  try {
    const raw = localStorage.getItem(SAVED_ACCOUNTS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function rememberAccount(god) {
  if (!god?.god_id || !god?.godname) return;
  const entry = {
    god_id: String(god.god_id),
    godname: String(god.godname),
    domain_name: String(god.domain_name || ""),
    avatar_url: String(god.avatar_url || ""),
    last_used_at: new Date().toISOString()
  };
  const existing = getSavedAccounts().filter((a) => a.god_id !== entry.god_id);
  localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify([entry, ...existing].slice(0, 8)));
}

export function removeSavedAccount(godId) {
  const next = getSavedAccounts().filter((a) => a.god_id !== String(godId));
  localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(next));
  return next;
}

export default function SavedAccountsPanel({ accounts, onSelect, onRemove, onAddAnother }) {
  if (!accounts || accounts.length === 0) return null;

  return (
    <div style={{ marginBottom: "1rem" }}>
      <div style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--text-muted)", marginBottom: "0.55rem", textTransform: "uppercase", letterSpacing: "0.04em" }}>
        Recently Used on This Browser
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(112px, 1fr))", gap: "0.55rem" }}>
        {accounts.map((acc) => {
          const av = resolveMediaUrl(acc.avatar_url);
          return (
            <div
              key={acc.god_id}
              style={{
                position: "relative",
                background: "var(--bg-elevated)",
                border: "1px solid var(--border-subtle)",
                borderRadius: 12,
                padding: "0.75rem 0.5rem 0.6rem",
                textAlign: "center",
                cursor: "pointer"
              }}
              onClick={() => onSelect(acc)}
              title={`Sign in as ${acc.godname}`}
            >
              <button
                type="button"
                aria-label={`Remove ${acc.godname}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onRemove(acc.god_id);
                }}
                style={{
                  position: "absolute",
                  top: 4,
                  right: 4,
                  width: 20,
                  height: 20,
                  borderRadius: "999px",
                  border: "none",
                  background: "rgba(0,0,0,0.55)",
                  color: "#cbd5e1",
                  cursor: "pointer",
                  display: "grid",
                  placeItems: "center",
                  padding: 0
                }}
              >
                <X size={11} />
              </button>
              <div className="avatar-orb" style={{ width: 46, height: 46, margin: "0 auto 0.45rem", background: getConceptGradient("Time").background }}>
                {av ? <img src={av} alt={acc.godname} className="avatar-img" /> : getInitials(acc.godname)}
              </div>
              <div style={{ fontSize: "0.8rem", fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {acc.godname}
              </div>
              <div style={{ fontSize: "0.68rem", color: "var(--text-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {acc.domain_name || "Saved"}
              </div>
            </div>
          );
        })}
        <button
          type="button"
          onClick={onAddAnother}
          style={{
            background: "transparent",
            border: "1px dashed var(--border-subtle)",
            borderRadius: 12,
            padding: "0.75rem 0.5rem",
            color: "var(--cyan)",
            cursor: "pointer",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "0.35rem",
            fontSize: "0.76rem",
            fontWeight: 600
          }}
        >
          <UserPlus size={20} />
          Add Account
        </button>
      </div>
    </div>
  );
}
