import React from "react";

export default function CookieNotice({ onContinue }) {
  return (
    <div
      role="dialog"
      aria-label="Essential cookies and browser storage notice"
      style={{
        position: "fixed",
        left: "1rem",
        right: "1rem",
        bottom: "5.5rem",
        zIndex: 3600,
        margin: "0 auto",
        maxWidth: 620,
        background: "#111827",
        border: "1px solid rgba(250,206,21,0.45)",
        borderRadius: 14,
        padding: "0.75rem",
        boxShadow: "0 12px 32px rgba(0,0,0,0.55)"
      }}
    >
      <div style={{ fontSize: "0.82rem", marginBottom: "0.6rem" }}>
        GOD'S TALES uses an essential session cookie and browser storage for login, security, preferences, and drafts. No optional analytics or advertising trackers are enabled.
        <a href="/legal/cookies.html" target="_blank" rel="noopener noreferrer" style={{ color: "var(--cyan)", marginLeft: 6 }}>Cookie Policy</a>
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <button className="btn btn-primary" type="button" onClick={onContinue}>Continue</button>
      </div>
    </div>
  );
}
