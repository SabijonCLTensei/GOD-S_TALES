import React, { useState, useMemo } from "react";
import {
  Crown, Globe, Sparkles, Users, Coins, Compass,
  MessageSquare, BookOpen, Image, Shield, Eye, Plus,
  Send, CheckCircle, XCircle, Lock, LogOut, ArrowLeft
} from "lucide-react";

const INITIAL_CONCEPTS = [
  { id: "c-time", name: "Time", category: "COSMIC", type: "BASE", desc: "Dominion over chronology, dilation, and foresight." },
  { id: "c-fire", name: "Fire", category: "ELEMENTAL", type: "BASE", desc: "Primordial flame, forge-craft, and transformation." },
  { id: "c-water", name: "Water", category: "ELEMENTAL", type: "BASE", desc: "Tides, deep memory, adaptation, and storms." },
  { id: "c-space", name: "Space", category: "COSMIC", type: "BASE", desc: "Distance, gravity wells, portals, and starlight." },
  { id: "c-speed", name: "Speed", category: "KINETIC", type: "BASE", desc: "Velocity, momentum, and lightning reflexes." },
  { id: "c-light", name: "Light", category: "CELESTIAL", type: "BASE", desc: "Illumination, truth, and radiant revelation." },
  { id: "c-shadow", name: "Shadow", category: "UMBRAL", type: "BASE", desc: "Concealment, mystery, and quiet vigilance." },
  { id: "c-steam", name: "Steam", category: "COMBINED", type: "COMBINED", desc: "Synthesized from Fire + Water: pressure and mist." },
  { id: "c-chronowarp", name: "Chrono-Warp", category: "EVOLVED", type: "COMBINED", desc: "Synthesized from Time + Space: bending era and distance." }
];

const INITIAL_GODS = [
  { id: "g-chronos", godname: "Chronos Prime", domainName: "Hourglass Citadel", primaryConcept: "Time", bio: "Weaver of timelines and chronicler of the Kingdom of Eternal Winter.", dp: 5400, angels: 512, isAdmin: false },
  { id: "g-ignis", godname: "Ignis Sol", domainName: "Cinder Spire", primaryConcept: "Fire", bio: "Forger of stars and sovereign of the Ashen Expanse.", dp: 850, angels: 68, isAdmin: false },
  { id: "g-nerissa", godname: "Nerissa Tide", domainName: "Abyssal Mirror", primaryConcept: "Water", bio: "Keeper of tidal memory and wandering Avatar across distant Worlds.", dp: 620, angels: 41, isAdmin: false },
  { id: "g-admin", godname: "GOD", domainName: "Origin Sanctum", primaryConcept: "Creation", secondaryConcepts: ["Destruction", "Modification"], bio: "Platform Administrator governing Creation, Destruction, and Modification.", dp: 99999, angels: 9999, isAdmin: true }
];

const INITIAL_WORLDS = [
  {
    id: "w-winter",
    creatorGodId: "g-chronos",
    creatorGodname: "Chronos Prime",
    name: "The Kingdom of Eternal Winter",
    mainScenario: "When the Solstice Bell froze mid-stroke, five royal houses claimed fragments of the Sun-Hearth while anonymous Avatars alter the fate of the realm.",
    primaryConcept: "Time",
    roles: ["Villager", "Noble", "King / Archon"],
    members: [
      { avatarId: "av-1", avatarName: "Kaelen the Lantern-Bearer", role: "Noble", concept: "Water", godId: "g-nerissa", godname: "Nerissa Tide", revealed: false, bio: "A wanderer carrying a flame that never melts snow." },
      { avatarId: "av-2", avatarName: "Sister Vespera", role: "Villager", concept: "Shadow", godId: "g-ignis", godname: "Ignis Sol", revealed: true, bio: "Archivist of the Frost Cathedral." }
    ],
    pendingRequests: [
      { reqId: "req-101", avatarName: "Riven Ashcloak", concept: "Fire", bio: "A blacksmith seeking the Sun-Hearth.", message: "Swear fealty to the winter throne." }
    ],
    tales: [
      {
        id: "t-1",
        title: "Chronicle I: The Shattered Solstice",
        author: "Chronos Prime (Creator)",
        canonStatus: "CANON",
        chapterTitle: "Chapter 1: Ashen Snow at Boreal Gate",
        content: "Beneath the pale aurora, the watchmen of Boreal Gate spotted a lone traveler wearing no house crest..."
      }
    ],
    media: [{ id: "m-1", title: "Map of the Five Frost Thrones", category: "MAP", uploader: "Chronos Prime (Creator)", desc: "Cartography of Boreal Gate and the Pale Sea." }],
    convo: [{ id: "cm-1", sender: "Kaelen the Lantern-Bearer", role: "Noble", isIdea: false, body: "Strange auroras gather above the Pale Sea." }]
  }
];

export default function DemoSandbox({ onExitSandbox }) {
  const [currentUser, setCurrentUser] = useState(INITIAL_GODS[0]);
  const [activeTab, setActiveTab] = useState("DOMAIN");
  const [gods, setGods] = useState(INITIAL_GODS);
  const [worlds, setWorlds] = useState(INITIAL_WORLDS);
  const [selectedWorldId, setSelectedWorldId] = useState("w-winter");
  const [worldSubTab, setWorldSubTab] = useState("TALES");
  const [toast, setToast] = useState(null);
  const [giftTargetId, setGiftTargetId] = useState("g-nerissa");
  const [giftSpend, setGiftSpend] = useState(10);
  const [ledger, setLedger] = useState([{ id: "tx-1", type: "GENESIS_GRANT", note: "Initial grant", debit: 0, credit: 200, issued: 200 }]);

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const activeGod = useMemo(() => gods.find((g) => g.id === currentUser.id), [gods, currentUser]);
  const selectedWorld = useMemo(() => worlds.find((w) => w.id === selectedWorldId) || worlds[0], [worlds, selectedWorldId]);

  const handleGift10x = () => {
    const spend = Number(giftSpend);
    if (spend <= 0 || activeGod.dp < spend) return notify("Invalid or insufficient DP.");
    const credit = spend * 10;
    const issued = credit - spend;
    setGods((prev) =>
      prev.map((g) => {
        if (g.id === activeGod.id) return { ...g, dp: g.dp - spend };
        if (g.id === giftTargetId) return { ...g, dp: g.dp + credit };
        return g;
      })
    );
    setLedger((prev) => [{ id: `tx-${Date.now()}`, type: "GIFT_10X", note: `10:100 gift (${spend} -> ${credit})`, debit: spend, credit, issued }, ...prev]);
    notify(`Gifted ${spend} DP -> Recipient received +${credit} DP (${issued} DP newly issued).`);
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div>
          <span className="badge badge-rose">OFFLINE SANDBOX</span>
          <h2 className="brand-title" style={{ marginTop: "0.4rem" }}>GOD'S TALES</h2>
          <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
            {activeGod.godname} • <span style={{ color: "var(--gold)" }}>{activeGod.dp} DP</span>
          </div>
          <select
            className="select"
            style={{ marginTop: "0.5rem" }}
            value={activeGod.id}
            onChange={(e) => setCurrentUser(gods.find((g) => g.id === e.target.value))}
          >
            {gods.map((g) => <option key={g.id} value={g.id}>Switch to: {g.godname}</option>)}
          </select>
        </div>

        <hr style={{ borderColor: "var(--border-subtle)", width: "100%" }} />

        <button className={`nav-btn ${activeTab === "DOMAIN" ? "active" : ""}`} onClick={() => setActiveTab("DOMAIN")}><Crown size={18} /> Domain</button>
        <button className={`nav-btn ${activeTab === "WORLDS" ? "active" : ""}`} onClick={() => setActiveTab("WORLDS")}><Globe size={18} /> Worlds & Avatars</button>
        <button className={`nav-btn ${activeTab === "DP" ? "active" : ""}`} onClick={() => setActiveTab("DP")}><Coins size={18} /> DP (10:100)</button>
        <button className={`nav-btn ${activeTab === "CONCEPTS" ? "active" : ""}`} onClick={() => setActiveTab("CONCEPTS")}><Sparkles size={18} /> Concepts</button>

        <div style={{ marginTop: "auto" }}>
          <button className="nav-btn" onClick={onExitSandbox}><ArrowLeft size={18} /> Back to Live Login</button>
        </div>
      </aside>

      <main className="main-area">
        {activeTab === "DOMAIN" && (
          <div className="card">
            <span className="badge badge-gold">SANDBOX DOMAIN: {activeGod.domainName}</span>
            <h1>{activeGod.godname}</h1>
            <p style={{ color: "var(--text-muted)" }}>{activeGod.bio}</p>
            <div className="grid-3">
              <div className="card"><strong>Concept:</strong> {activeGod.primaryConcept}</div>
              <div className="card"><strong>Divine Power:</strong> {activeGod.dp} DP</div>
              <div className="card"><strong>Angels:</strong> {activeGod.angels}</div>
            </div>
          </div>
        )}

        {activeTab === "WORLDS" && (
          <div className="card">
            <h2>{selectedWorld.name}</h2>
            <p style={{ color: "var(--text-muted)" }}>{selectedWorld.mainScenario}</p>
            <div className="tab-bar">
              <button className={`btn ${worldSubTab === "TALES" ? "btn-primary" : ""}`} onClick={() => setWorldSubTab("TALES")}><BookOpen size={15} /> Tales</button>
              <button className={`btn ${worldSubTab === "AVATARS" ? "btn-primary" : ""}`} onClick={() => setWorldSubTab("AVATARS")}><Eye size={15} /> Avatars</button>
            </div>
            {worldSubTab === "TALES" && selectedWorld.tales.map((t) => (
              <div key={t.id} className="card" style={{ background: "var(--bg-elevated)" }}>
                <span className="badge badge-emerald">{t.canonStatus}</span>
                <h4>{t.title}</h4>
                <p>{t.content}</p>
              </div>
            ))}
            {worldSubTab === "AVATARS" && selectedWorld.members.map((m) => (
              <div key={m.avatarId} className="card" style={{ background: "var(--bg-elevated)" }}>
                <strong>{m.avatarName}</strong> ({m.role}) — {m.revealed ? `Revealed: ${m.godname}` : "Anonymous God Identity"}
              </div>
            ))}
          </div>
        )}

        {activeTab === "DP" && (
          <div className="grid-2">
            <div className="card">
              <h3>10:100 DP Gifting (Offline Sandbox)</h3>
              <select className="select" value={giftTargetId} onChange={(e) => setGiftTargetId(e.target.value)}>
                {gods.filter((g) => g.id !== activeGod.id).map((g) => <option key={g.id} value={g.id}>{g.godname} ({g.dp} DP)</option>)}
              </select>
              <input className="input" type="number" min={1} max={100} value={giftSpend} onChange={(e) => setGiftSpend(e.target.value)} />
              <button className="btn btn-primary" style={{ marginTop: "0.75rem" }} onClick={handleGift10x}>Send 10:100 Gift</button>
            </div>
            <div className="card">
              <h3>Sandbox Ledger</h3>
              {ledger.map((tx) => (
                <div key={tx.id} style={{ padding: "0.4rem 0", borderBottom: "1px solid var(--border-subtle)", fontSize: "0.85rem" }}>
                  <strong>{tx.type}</strong> — {tx.note} (Issued: {tx.issued})
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === "CONCEPTS" && (
          <div className="grid-3">
            {INITIAL_CONCEPTS.map((c) => (
              <div key={c.id} className="card">
                <span className="badge badge-gold">{c.category}</span>
                <h4>{c.name}</h4>
                <p style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>{c.desc}</p>
              </div>
            ))}
          </div>
        )}
      </main>
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
