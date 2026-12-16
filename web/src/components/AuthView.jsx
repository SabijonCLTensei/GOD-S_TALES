import React, { useEffect, useState } from "react";
import { Crown, Sparkles } from "lucide-react";
import { api } from "../api";

export default function AuthView({ onAuthSuccess, onOpenDemoSandbox, notify }) {
  const [authMode, setAuthMode] = useState("LOGIN");
  const [loading, setLoading] = useState(false);
  const [concepts, setConcepts] = useState([]);

  const [loginName, setLoginName] = useState("Chronos Prime");
  const [loginWeakness, setLoginWeakness] = useState("dev1234");

  const [regEmail, setRegEmail] = useState("");
  const [regGodname, setRegGodname] = useState("");
  const [regWeakness, setRegWeakness] = useState("");
  const [regDomain, setRegDomain] = useState("");
  const [regConceptId, setRegConceptId] = useState("");

  useEffect(() => {
    api.getConcepts()
      .then((res) => {
        const eligible = (res.concepts || []).filter((c) => !c.is_admin_only && c.concept_type === "BASE");
        setConcepts(eligible);
        if (eligible.length > 0) setRegConceptId(eligible[0].concept_id);
      })
      .catch(() => {});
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
    setLoading(true);
    try {
      const res = await api.register({
        email: regEmail,
        godname: regGodname,
        weakness: regWeakness,
        domain_name: regDomain,
        concept_id: regConceptId || undefined,
        concept_name: regConceptId ? undefined : "Time"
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
    <div style={{ maxWidth: 500, margin: "3.5rem auto", padding: "1rem" }}>
      <div className="card" style={{ borderColor: "rgba(245,196,81,0.45)" }}>
        <div style={{ textAlign: "center", marginBottom: "1.25rem" }}>
          <Crown size={36} color="#f5c451" />
          <h1 className="brand-title" style={{ fontSize: "1.65rem", marginTop: "0.4rem" }}>GOD'S TALES</h1>
          <p style={{ color: "var(--text-muted)", fontSize: "0.9rem", margin: 0 }}>
            An interconnected universe of Gods, Worlds, Avatars, Concepts, and collaborative Tales.
          </p>
        </div>

        <div className="tab-bar" style={{ justifyContent: "center" }}>
          <button className={`btn ${authMode === "LOGIN" ? "btn-primary" : ""}`} onClick={() => setAuthMode("LOGIN")}>
            Enter Domain
          </button>
          <button className={`btn ${authMode === "REGISTER" ? "btn-primary" : ""}`} onClick={() => setAuthMode("REGISTER")}>
            Register as God
          </button>
        </div>

        {authMode === "LOGIN" ? (
          <form onSubmit={handleLogin}>
            <label className="label">Godname or Email</label>
            <input className="input" value={loginName} onChange={(e) => setLoginName(e.target.value)} placeholder="Chronos Prime or GOD" required />

            <label className="label">Weakness (Password)</label>
            <input className="input" type="password" value={loginWeakness} onChange={(e) => setLoginWeakness(e.target.value)} required />

            <button className="btn btn-primary" type="submit" disabled={loading} style={{ width: "100%", marginTop: "1.2rem" }}>
              {loading ? "Opening Gate..." : "Enter Domain"}
            </button>
            <p style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: "0.85rem" }}>
              Seeded Gods: <strong>Chronos Prime</strong>, <strong>Ignis Sol</strong>, <strong>Nerissa Tide</strong>, or <strong>GOD</strong> (Admin) — Weakness: <code>dev1234</code>
            </p>
          </form>
        ) : (
          <form onSubmit={handleRegister}>
            <label className="label">Email Address</label>
            <input className="input" type="email" value={regEmail} onChange={(e) => setRegEmail(e.target.value)} placeholder="sovereign@universe.org" required />

            <label className="label">Godname</label>
            <input className="input" value={regGodname} onChange={(e) => setRegGodname(e.target.value)} placeholder="Choose your unique Godname" required />

            <label className="label">Weakness (Password, min 6 chars)</label>
            <input className="input" type="password" value={regWeakness} onChange={(e) => setRegWeakness(e.target.value)} required minLength={6} />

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
        </div>
      </div>
    </div>
  );
}
