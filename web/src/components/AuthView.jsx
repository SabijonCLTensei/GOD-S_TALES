import React, { useEffect, useState } from "react";
import { Crown, Sparkles, Server } from "lucide-react";
import { api } from "../api";
import DeveloperServerCard from "./DeveloperServerCard";
import SavedAccountsPanel, { getSavedAccounts, removeSavedAccount } from "./SavedAccountsPanel";

export default function AuthView({ onAuthSuccess, onOpenDemoSandbox, notify }) {
  const [authMode, setAuthMode] = useState("LOGIN");
  const [loading, setLoading] = useState(false);
  const [concepts, setConcepts] = useState([]);
  const [showDevServer, setShowDevServer] = useState(false);
  const [savedAccounts, setSavedAccounts] = useState(() => getSavedAccounts());
  const [selectedAccount, setSelectedAccount] = useState(null);

  const loadConcepts = () => {
    api.getConcepts()
      .then((res) => {
        const eligible = (res.concepts || []).filter((c) => !c.is_admin_only && c.concept_type === "BASE");
        setConcepts(eligible);
        if (eligible.length > 0) setRegConceptId((prev) => prev || eligible[0].concept_id);
      })
      .catch(() => {});
  };

  const [loginName, setLoginName] = useState("");
  const [loginWeakness, setLoginWeakness] = useState("");
  const [touched, setTouched] = useState({});
  const markTouched = (field) => setTouched((prev) => ({ ...prev, [field]: true }));

  const [regEmail, setRegEmail] = useState("");
  const [regGodname, setRegGodname] = useState("");
  const [regWeakness, setRegWeakness] = useState("");
  const [regDomain, setRegDomain] = useState("");
  const [regConceptId, setRegConceptId] = useState("");
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [privacyConsent, setPrivacyConsent] = useState(false);
  const [termsConsent, setTermsConsent] = useState(false);

  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(regEmail.trim());
  const regEmailError = touched.regEmail && !isEmailValid ? "Please enter a valid email" : "";
  const loginNameError = touched.loginName && !loginName.trim() ? "Please enter your Godname or Email" : "";
  const loginPassError = touched.loginWeakness && !loginWeakness ? "Please enter your password" : "";
  const regNameError = touched.regGodname && !regGodname.trim() ? "Please enter a Godname" : "";
  const passwordStrength = (() => {
    const p = regWeakness || "";
    if (!p) return null;
    if (p.length < 6) return { label: "Too short (min 6 chars)", color: "#ff6b7a" };
    const score = (p.length >= 10 ? 1 : 0) + (/[A-Z]/.test(p) ? 1 : 0) + (/\d/.test(p) ? 1 : 0) + (/[^A-Za-z0-9]/.test(p) ? 1 : 0);
    if (score >= 3) return { label: "Strong password", color: "#6ef7c8" };
    if (score >= 1) return { label: "Medium password", color: "#fde68a" };
    return { label: "Weak password", color: "#ff99ab" };
  })();

  useEffect(() => {
    loadConcepts();
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await api.login({ godname: loginName, weakness: loginWeakness });
      onAuthSuccess(res.token, res.god);
      notify(`Entered Domain: ${res.god.domain_name}`);
    } catch (err) {
      notify(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setTouched({ regEmail: true, regGodname: true, regWeakness: true });
    if (!isEmailValid || !regGodname.trim() || regWeakness.length < 6) {
      return;
    }
    setLoading(true);
    try {
      const res = await api.register({
        email: regEmail,
        godname: regGodname,
        weakness: regWeakness,
        domain_name: regDomain,
        concept_id: regConceptId || undefined,
        concept_name: regConceptId ? undefined : "Time",
        age_confirmed: ageConfirmed,
        privacy_consent: privacyConsent,
        terms_consent: termsConsent
      });
      onAuthSuccess(res.token, res.god);
      notify(`Ascension complete! Welcome, ${res.god.godname}.`);
    } catch (err) {
      notify(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: 440, margin: "4rem auto", padding: "1rem" }}>
      <div style={{ textAlign: "center", marginBottom: "1.5rem" }}>
        <div style={{ width: 52, height: 52, borderRadius: "999px", background: "var(--gold-dim)", display: "inline-flex", alignItems: "center", justifyContent: "center", marginBottom: "0.65rem" }}>
          <Crown size={26} color="#face15" />
        </div>
        <h1 className="brand-title" style={{ fontSize: "1.7rem", margin: 0 }}>GOD'S TALES</h1>
        <p style={{ color: "var(--text-secondary)", fontSize: "0.88rem", margin: "0.4rem 0 0" }}>
          Every God creates Worlds. Every Avatar enters a new story.
        </p>
      </div>

      <div className="card" style={{ padding: "1.35rem" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.25rem", background: "var(--bg-elevated)", padding: "3px", borderRadius: "999px", marginBottom: "1rem" }}>
          <button
            type="button"
            className="btn"
            style={{ border: "none", background: authMode === "LOGIN" ? "var(--bg-card)" : "transparent", color: authMode === "LOGIN" ? "#fff" : "var(--text-muted)" }}
            onClick={() => setAuthMode("LOGIN")}
          >
            Enter Domain
          </button>
          <button
            type="button"
            className="btn"
            style={{ border: "none", background: authMode === "REGISTER" ? "var(--bg-card)" : "transparent", color: authMode === "REGISTER" ? "#fff" : "var(--text-muted)" }}
            onClick={() => setAuthMode("REGISTER")}
          >
            Register
          </button>
        </div>

        {authMode === "LOGIN" ? (
          <form onSubmit={handleLogin}>
            <SavedAccountsPanel
              accounts={savedAccounts}
              onSelect={(acc) => {
                setSelectedAccount(acc);
                setLoginName(acc.godname);
                setLoginWeakness("");
                notify(`Enter Weakness to securely sign in as ${acc.godname}.`);
              }}
              onRemove={(godId) => {
                setSavedAccounts(removeSavedAccount(godId));
                if (selectedAccount?.god_id === godId) setSelectedAccount(null);
              }}
              onAddAnother={() => {
                setSelectedAccount(null);
                setLoginName("");
                setLoginWeakness("");
              }}
            />

            {selectedAccount && (
              <div className="badge badge-cyan" style={{ marginBottom: "0.5rem" }}>
                Switching to {selectedAccount.godname} — re-authenticate to continue
              </div>
            )}

            <label className="label">Godname or Email</label>
            <input className="input" value={loginName} onChange={(e) => setLoginName(e.target.value)} onBlur={() => markTouched("loginName")} placeholder="Godname or Email" required />
            {loginNameError && <div className="field-error" role="alert">{loginNameError}</div>}

            <label className="label">Weakness (Password)</label>
            <input className="input" type="password" value={loginWeakness} onChange={(e) => setLoginWeakness(e.target.value)} onBlur={() => markTouched("loginWeakness")} required autoFocus={Boolean(selectedAccount)} />
            {loginPassError && <div className="field-error" role="alert">{loginPassError}</div>}

            <button className="btn btn-primary" type="submit" disabled={loading} style={{ width: "100%", marginTop: "1.2rem", minHeight: 44 }}>
              {loading ? "Opening Gate..." : "Enter Domain"}
            </button>
            <p style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: "0.85rem" }}>
              Seeded Gods: <strong>Chronos Prime</strong>, <strong>Ignis Sol</strong>, <strong>Nerissa Tide</strong>, or <strong>GOD</strong> (Admin) — Weakness: <code>password1234</code>
            </p>
          </form>
        ) : (
          <form onSubmit={handleRegister} noValidate>
            <label className="label">Email Address</label>
            <input className="input" type="email" value={regEmail} onChange={(e) => setRegEmail(e.target.value)} onBlur={() => markTouched("regEmail")} placeholder="sovereign@universe.org" required />
            {regEmailError && <div className="field-error" role="alert">{regEmailError}</div>}

            <label className="label">Godname</label>
            <input className="input" value={regGodname} onChange={(e) => setRegGodname(e.target.value)} onBlur={() => markTouched("regGodname")} placeholder="Choose your unique Godname" required />
            {regNameError && <div className="field-error" role="alert">{regNameError}</div>}

            <label className="label">Weakness (Password, min 6 chars)</label>
            <input className="input" type="password" value={regWeakness} onChange={(e) => setRegWeakness(e.target.value)} onBlur={() => markTouched("regWeakness")} required minLength={6} />
            {touched.regWeakness && passwordStrength && (
              <div className="password-strength" style={{ color: passwordStrength.color }}>{passwordStrength.label}</div>
            )}

            <label className="label">Domain Name</label>
            <input className="input" value={regDomain} onChange={(e) => setRegDomain(e.target.value)} placeholder="e.g. Astral Observatory" />

            <label className="label">Primary Concept (Validated Dictionary)</label>
            <select className="select" value={regConceptId} onChange={(e) => setRegConceptId(e.target.value)}>
              {concepts.length === 0 ? (
                <option value="">Time (Default)</option>
              ) : (
                concepts.map((c) => (
                  <option key={c.concept_id} value={c.concept_id}>{c.name} — {c.category}</option>
                ))
              )}
            </select>

            <div style={{ display: "grid", gap: "0.55rem", marginTop: "0.9rem", fontSize: "0.78rem" }}>
              <label style={{ display: "flex", gap: "0.5rem", alignItems: "flex-start" }}>
                <input type="checkbox" checked={ageConfirmed} onChange={(e) => setAgeConfirmed(e.target.checked)} required />
                <span>I confirm that I am 18 or older. GOD'S TALES currently does not accept users under 18.</span>
              </label>
              <label style={{ display: "flex", gap: "0.5rem", alignItems: "flex-start" }}>
                <input type="checkbox" checked={privacyConsent} onChange={(e) => setPrivacyConsent(e.target.checked)} required />
                <span>I agree to the <a href="/legal/privacy.html" target="_blank" rel="noopener noreferrer">Privacy Policy</a>.</span>
              </label>
              <label style={{ display: "flex", gap: "0.5rem", alignItems: "flex-start" }}>
                <input type="checkbox" checked={termsConsent} onChange={(e) => setTermsConsent(e.target.checked)} required />
                <span>I agree to the <a href="/legal/terms.html" target="_blank" rel="noopener noreferrer">Terms of Service</a>.</span>
              </label>
            </div>

            <button className="btn btn-primary" type="submit" disabled={loading} style={{ width: "100%", marginTop: "1.2rem" }}>
              {loading ? "Ascending..." : "Ascend & Enter New Domain"}
            </button>
          </form>
        )}

        <hr style={{ borderColor: "var(--border-subtle)", margin: "1.25rem 0" }} />
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginBottom: "0.5rem" }}>
            Running without the backend server?
          </div>
          <button className="btn" type="button" onClick={onOpenDemoSandbox} style={{ width: "100%" }}>
            <Sparkles size={15} /> Open Separate Offline Demo Sandbox
          </button>
          <button
            className="btn btn-ghost"
            type="button"
            onClick={() => setShowDevServer((v) => !v)}
            style={{ width: "100%", marginTop: "0.55rem", fontSize: "0.8rem", color: "var(--cyan)" }}
          >
            <Server size={14} /> {showDevServer ? "Hide Developer Server Link" : "Developer: Change Server Link"}
          </button>
          {showDevServer && (
            <div style={{ marginTop: "0.65rem", textAlign: "left" }}>
              <DeveloperServerCard compact notify={notify} onApplied={() => loadConcepts()} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
