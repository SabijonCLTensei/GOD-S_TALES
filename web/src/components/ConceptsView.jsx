import React, { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { api } from "../api";

export default function ConceptsView({ onRefreshDashboard, notify }) {
  const [concepts, setConcepts] = useState([]);
  const [relations, setRelations] = useState([]);
  const [synthA, setSynthA] = useState("");
  const [synthB, setSynthB] = useState("");
  const [propName, setPropName] = useState("");
  const [propCategory, setPropCategory] = useState("ELEMENTAL");
  const [propDesc, setPropDesc] = useState("");

  const loadConcepts = async () => {
    try {
      const res = await api.getConcepts();
      const list = (res.concepts || []).filter((c) => !c.is_admin_only);
      setConcepts(list);
      setRelations(res.relations || []);
      if (list.length >= 2 && !synthA) {
        const fire = list.find((c) => c.name === "Fire") || list[0];
        const water = list.find((c) => c.name === "Water") || list[1];
        setSynthA(fire.concept_id);
        setSynthB(water.concept_id);
      }
    } catch (err) {
      notify(err.message);
    }
  };

  useEffect(() => {
    loadConcepts();
  }, []);

  const handleSynthesize = async () => {
    if (!synthA) return;
    try {
      const res = await api.combineConcepts({
        concept_a_id: synthA,
        concept_b_id: synthB || undefined
      });
      notify(res.message);
      await onRefreshDashboard();
    } catch (err) {
      notify(err.message);
    }
  };

  const handlePropose = async (e) => {
    e.preventDefault();
    if (!propName.trim()) return;
    try {
      const res = await api.proposeConcept({
        name: propName.trim(),
        category: propCategory,
        description: propDesc.trim()
      });
      setPropName("");
      setPropDesc("");
      notify(res.message);
    } catch (err) {
      notify(err.message);
    }
  };

  return (
    <div>
      <div className="grid-2">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Controlled Concept Evolution & Combination</h3>
          <p style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
            Combine or evolve approved dictionary concepts (e.g., Fire + Water → Steam, Time + Space → Chrono-Warp, or Time alone → Time Dilation).
          </p>
          <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", alignItems: "center" }}>
            <select className="select" style={{ width: 170, marginTop: 0 }} value={synthA} onChange={(e) => setSynthA(e.target.value)}>
              {concepts.map((c) => <option key={c.concept_id} value={c.concept_id}>{c.name}</option>)}
            </select>
            <span>+</span>
            <select className="select" style={{ width: 170, marginTop: 0 }} value={synthB} onChange={(e) => setSynthB(e.target.value)}>
              <option value="">(Solo Evolution)</option>
              {concepts.map((c) => <option key={c.concept_id} value={c.concept_id}>{c.name}</option>)}
            </select>
            <button className="btn btn-primary" onClick={handleSynthesize}>
              <Sparkles size={15} /> Synthesize
            </button>
          </div>

          <h4 style={{ marginTop: "1rem" }}>Approved Lineage Recipes</h4>
          {relations.map((r) => (
            <div key={r.relation_id} style={{ fontSize: "0.85rem", padding: "0.3rem 0", color: "var(--text-muted)" }}>
              <strong>{r.source_name}</strong>
              {r.secondary_input_name ? ` + ${r.secondary_input_name}` : ""} →{" "}
              <span style={{ color: "var(--gold)" }}>{r.target_name}</span> ({r.relation_type})
            </div>
          ))}
        </div>

        <form onSubmit={handlePropose} className="card">
          <h3 style={{ marginTop: 0 }}>Propose New Concept to Dictionary</h3>
          <label className="label">Concept Name</label>
          <input className="input" value={propName} onChange={(e) => setPropName(e.target.value)} placeholder="e.g. Gravity" required />
          <label className="label">Category</label>
          <select className="select" value={propCategory} onChange={(e) => setPropCategory(e.target.value)}>
            <option value="COSMIC">COSMIC</option>
            <option value="ELEMENTAL">ELEMENTAL</option>
            <option value="KINETIC">KINETIC</option>
            <option value="CELESTIAL">CELESTIAL</option>
            <option value="UMBRAL">UMBRAL</option>
          </select>
          <label className="label">Description</label>
          <textarea className="textarea" rows={2} value={propDesc} onChange={(e) => setPropDesc(e.target.value)} placeholder="Explain what this concept governs..." />
          <button className="btn btn-primary" type="submit" style={{ marginTop: "0.85rem" }}>Submit for Guardian Review</button>
        </form>
      </div>

      <div className="grid-3">
        {concepts.map((c) => (
          <div key={c.concept_id} className="card">
            <span className="badge badge-gold">{c.category}</span>{" "}
            <span className="badge">{c.god_holders} Gods</span>
            <h4 style={{ margin: "0.5rem 0 0.25rem" }}>{c.name}</h4>
            <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", margin: 0 }}>{c.description}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
