import React from "react";
import { Compass, Camera, LayoutGrid } from "lucide-react";

export const APP_MODES = [
  { id: "CLASSIC", label: "Classic", icon: Compass, desc: "Original GOD'S TALES" },
  { id: "GRAM", label: "Gram", icon: Camera, desc: "Visual photos, stories & reels" },
  { id: "PANTHEON", label: "Pantheon", icon: LayoutGrid, desc: "Social feed, friends & groups" }
];

export default function ModeSwitcher({ appMode, onChangeMode, compact = false }) {
  return (
    <div
      style={{
        display: "inline-flex",
        gap: "0.2rem",
        background: "var(--bg-elevated)",
        border: "1px solid var(--border-subtle)",
        padding: "3px",
        borderRadius: "999px"
      }}
      role="tablist"
      aria-label="Platform Mode"
    >
      {APP_MODES.map((m) => {
        const Icon = m.icon;
        const active = appMode === m.id;
        return (
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={active}
            title={m.desc}
            onClick={() => onChangeMode(m.id)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "0.3rem",
              padding: compact ? "0.28rem 0.55rem" : "0.34rem 0.72rem",
              borderRadius: "999px",
              border: "none",
              cursor: "pointer",
              fontSize: compact ? "0.72rem" : "0.78rem",
              fontWeight: 700,
              background: active ? "var(--gold)" : "transparent",
              color: active ? "#090b14" : "var(--text-muted)",
              transition: "all 0.15s ease"
            }}
          >
            <Icon size={compact ? 12 : 14} />
            <span>{m.label}</span>
          </button>
        );
      })}
    </div>
  );
}
